import {
  type ConversationRow,
  type IncomingMessage,
  type InternalMessage,
  type MessageInsert,
  type MessageRow,
  type OutgoingMessage,
  supabase,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { idNow } from "@/stores/chatSlice";
import { POST_KINDS } from "@/supabase/types/message_types";

/**
 * Where a file is stored to be sent: named by the SHA-256 of its bytes
 * (base64url), as the API names a contact's files, so the same file is always
 * the same path and is uploaded once.
 */
export async function attachmentUri(
  organizationId: string,
  file: Blob,
): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
  );
  const name = btoa(String.fromCharCode(...hash))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return `internal://media/organizations/${organizationId}/attachments/${name}`;
}

/**
 * Stores a file to send and returns its uri (attachmentUri): uploaded unless
 * it is there already, as the same bytes are the same path. A post's media go
 * up before its row, all of them in one message.
 */
export async function uploadAttachment(
  organizationId: string,
  file: File,
): Promise<string> {
  const uri = await attachmentUri(organizationId, file);
  const path = uri.replace("internal://media/", "");
  const media = supabase.storage.from("media");

  const { data: stored } = await media.exists(path);
  if (!stored) {
    const { error } = await media.upload(path, file, {
      contentType: file.type,
    });
    // Another upload of the same file got there first.
    if (error && (error as { statusCode?: string }).statusCode !== "409") {
      throw error;
    }
  }

  return uri;
}

export function newMessage(
  conv: ConversationRow,
  content: OutgoingMessage | IncomingMessage | InternalMessage,
  agentId?: string,
  file?: File,
): MessageInsert {
  // If a file is provided, update the FilePart with file metadata
  if (file && content.type === "file") {
    content.file = {
      ...content.file,
      mime_type: file.type,
      size: file.size,
      name: file.name,
    };
  }

  // TypeScript needs help with the union types, so we use type assertions
  return {
    id: crypto.randomUUID(),
    organization_id: conv.organization_id,
    conversation_id: conv.id,
    service: conv.service,
    organization_address: conv.organization_address,
    // The peer the conversation is with — groups included. The UI only ever
    // authors on our own side, so sender_address is always null: that IS what
    // makes the row outgoing now that `direction` is gone.
    conversation_address: conv.address,
    sender_address: null,
    content,
    agent_id: agentId || null,
  } as MessageInsert;
}

export function pushMessageToStore(record: MessageInsert): MessageRow {
  // Let's provide a temporary timestamp so the message can be sorted.
  // We do not trust the client's time for setting the `timestamp` and `updated_at` fields. That's why.
  const now = new Date().toISOString();

  // Create the optimistic record with temporary values; a scheduled one keeps
  // its time, ahead of updated_at, which files it among the scheduled.
  const optimisticRecord = {
    ...record,
    timestamp: record.timestamp ?? now,
    created_at: now,
    updated_at: now, // important because of timestamp <= updated_at filter in chatSlice.ts
    status: { pending: now },
  };

  // TODO: optimistic insert (MessageInsert) lacks some fields that the store considers as present (MessageRow) - cabra 2024/07/28
  useBoundStore.getState().chat.pushMessages([optimisticRecord as MessageRow]);

  return optimisticRecord as MessageRow;
}

/** Inserts the database refused, by message id: what a retry sends again.
 * Only this session's: a refused row was never stored, so a reload drops it. */
const refused = new Map<string, MessageInsert>();

export function wasRefused(messageId: string): boolean {
  return refused.has(messageId);
}

function findInStore(messageId: string): MessageRow | undefined {
  for (const messages of useBoundStore.getState().chat.messages.values()) {
    const message = messages.get(messageId);
    if (message) return message;
  }
}

/** Shows a message's bubble with a new status, keeping its updated_at so the
 * row the database sends later still wins. */
function restatus(message: MessageRow, status: MessageRow["status"]) {
  useBoundStore.getState().chat.pushMessages([{ ...message, status }]);
}

/**
 * The conversation a message names in the database. One that never hit it (no
 * updated_at) cannot be named on an external service: its row is minted by
 * this very message's insert trigger, from the message's addressing. `local`
 * conversations and publications are inserted directly, so their id is valid.
 */
function storedConversation(record: MessageInsert): string | undefined {
  if (!record.conversation_id) return;
  const { chat } = useBoundStore.getState();
  const id = idNow(chat, record.conversation_id);
  const conv = chat.conversations.get(id);
  const unstored =
    conv &&
    !conv.updated_at &&
    conv.service !== "local" &&
    conv.type !== "publication";
  return unstored ? undefined : id;
}

export async function pushMessageToDb(
  record: MessageInsert,
  ignoreDuplicates = true,
) {
  const insertQuery = await supabase
    .from("messages")
    .upsert(
      { ...record, conversation_id: storedConversation(record) },
      { ignoreDuplicates },
    );

  if (insertQuery.error) {
    // The bubble already shows the message: it fails, saying why, and the
    // status icon offers to send it again.
    const message = record.id ? findInStore(record.id) : undefined;
    if (message) {
      refused.set(message.id, record);
      const { message: text, details, hint } = insertQuery.error;
      restatus(message, {
        failed: new Date().toISOString(),
        errors: [{ message: text, details, hint }] as never,
      });
    }
    throw insertQuery.error;
  }

  if (record.id) refused.delete(record.id);
}

/** Sends a refused message again, its bubble back to pending meanwhile. */
export async function retrySend(messageId: string) {
  const record = refused.get(messageId);
  const message = findInStore(messageId);
  if (!record || !message) return;

  restatus(message, { pending: new Date().toISOString() });
  await pushMessageToDb(record).catch(console.error);
}

/**
 * Cancels a scheduled message by deleting it, which the database allows only
 * before its time. False when that had passed: it went out, or is going.
 */
export async function cancelScheduled(message: MessageRow): Promise<boolean> {
  const { data } = await supabase
    .from("messages")
    .delete()
    .eq("id", message.id)
    .select("id")
    .throwOnError();

  if (!data.length) return false;

  useBoundStore.getState().chat.removeMessage(message.id);
  return true;
}

/**
 * Opens a scheduled message in the conversation's composer to change it: its
 * time, and its text or caption (a story has none: Instagram publishes none).
 * A template's values the composer fills in from its template; whatever else
 * it is goes again as it was. Sending cancels it and writes the new one (see
 * ScheduleDraft).
 */
export function editScheduled(convId: string, message: MessageRow) {
  const chat = useBoundStore.getState().chat;
  const { content } = message;

  chat.setConversationScheduleDraft(convId, {
    at: message.timestamp,
    replaces: message,
  });
  chat.setConversationTextDraft(
    convId,
    "text" in content &&
      typeof content.text === "string" &&
      content.kind !== "story"
      ? content.text
      : "",
  );
  chat.setConversationReplyDraft(convId);
}

/** A scheduled message's content with the composer's text: a text's, a
 * caption or a comment's; the rest as it was. The account wrote it, so it is
 * outgoing. */
export function rewritten(
  content: MessageRow["content"],
  text: string,
): OutgoingMessage {
  if (content.type === "text") return { ...content, text } as OutgoingMessage;
  // A story has no caption: Instagram publishes none.
  if (content.type === "file") {
    return {
      ...content,
      text: (content.kind !== "story" && text) || undefined,
    } as OutgoingMessage;
  }
  if (content.type === "data" && content.kind === "comment") {
    return { ...content, text } as OutgoingMessage;
  }
  // A post of several media: its one caption.
  if (content.type === "parts") {
    return { ...content, text: text || undefined } as OutgoingMessage;
  }
  return content as OutgoingMessage;
}

/** A publication's post: its first row, the account's, of a post's kind. */
export function postOf(
  messages: Iterable<MessageRow> | undefined,
): MessageRow | undefined {
  for (const m of messages ?? []) {
    if (
      m.sender_address === null &&
      (POST_KINDS as readonly string[]).includes(m.content.kind)
    ) {
      return m;
    }
  }
}

/**
 * Cancels a publication not published yet by deleting it, its post with it:
 * what the database allows until the platform names the post. False when it
 * had published.
 */
export async function cancelPublication(convId: string): Promise<boolean> {
  const { data } = await supabase
    .from("conversations")
    .delete()
    .eq("id", convId)
    .select("id")
    .throwOnError();

  if (!data.length) return false;

  useBoundStore.getState().chat.removeConversation(convId);
  return true;
}
