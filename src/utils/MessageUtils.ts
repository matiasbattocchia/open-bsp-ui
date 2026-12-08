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
    // A conversation that never hit the DB (no updated_at) cannot be named on
    // an external service — its row is minted by this very message's insert
    // trigger from the addressing below. `local` conversations are inserted
    // directly, so their id is valid.
    conversation_id:
      conv.updated_at || conv.service === "local" ? conv.id : undefined,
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

  // Create the optimistic record with temporary values
  const optimisticRecord = {
    ...record,
    timestamp: now,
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

export async function pushMessageToDb(
  record: MessageInsert,
  ignoreDuplicates = true,
) {
  const insertQuery = await supabase.from("messages").upsert(record, {
    ignoreDuplicates,
  });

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
