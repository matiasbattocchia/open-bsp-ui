import useBoundStore from "@/stores/useBoundStore";
import {
  type ConversationAgentExtra,
  type ConversationInsert,
  type ConversationRow,
  supabase,
} from "@/supabase/client";

function pushConversationToStore(record: ConversationInsert) {
  // TODO: optimistic insert lacks some fields that the store considers as present - cabra 2024/07/28
  useBoundStore.getState().chat.pushConversations([record as ConversationRow]);
}

// Only `local` conversations and publications may be inserted directly: on
// every other service the conversation row is minted by the first message's
// insert trigger, so this is a no-op there. A publication addresses itself:
// the database sets its address to its id.
//
// Safe to call twice only because openLocalDirect below guarantees the roster
// is not already taken — the id here is ours, but the IDENTITY is the address.
export async function pushConversationToDb(record: ConversationInsert) {
  if (record.service !== "local" && record.type !== "publication") return;

  const insertQuery = await supabase.from("conversations").insert(record);

  if (insertQuery.error) {
    throw insertQuery.error;
  }
}

export function startConversation(conv: ConversationInsert): string {
  const id = crypto.randomUUID();

  pushConversationToStore({ ...conv, id });

  return id;
}

/**
 * What a post's media may be, as each service's publishing API takes them:
 * Instagram a JPEG image or a video, TikTok a JPEG or WebP photo or a video.
 */
export const POST_MEDIA: Record<string, string> = {
  instagram: "image/jpeg,video/mp4,video/quicktime",
  tiktok: "image/jpeg,image/webp,video/mp4,video/quicktime,video/webm",
};

/**
 * Starts a publication on an Instagram or TikTok account: a conversation of
 * type `publication`, which its post writes to the database. Its files, if
 * given, open in the file previewer, where the post is written. Returns its
 * id to navigate to.
 */
export function startPublication(
  account: {
    organization_id: string;
    service: ConversationRow["service"];
    address: string;
  },
  files: File[] = [],
): string {
  const id = crypto.randomUUID();

  pushConversationToStore({
    id,
    organization_id: account.organization_id,
    organization_address: account.address,
    service: account.service,
    type: "publication",
    address: id,
  });

  if (files.length) {
    useBoundStore.getState().chat.setConversationFileDrafts(
      id,
      files.map((file) => ({ file })),
    );
  }

  return id;
}

/**
 * Opens the conversation with an address on an account, starting one only if
 * there is none. Returns the conversation id to navigate to.
 *
 * A conversation is identified by (organization, account, service, address):
 * conversations_identity_idx is unique on it. So minting an id every time asks
 * for a second conversation with the same peer, which the index refuses.
 *
 * The store answers first, the DB second. Both are needed — the initial fetch
 * is windowed (init_data, by recency), so a conversation nobody has written in
 * lately is perfectly visible and simply not loaded.
 */
export async function openConversation(conv: {
  organization_id: string;
  organization_address: string;
  service: ConversationRow["service"];
  address: string;
  name?: string | null;
}): Promise<string> {
  for (const loaded of useBoundStore.getState().chat.conversations.values()) {
    if (
      loaded.service === conv.service &&
      loaded.organization_id === conv.organization_id &&
      loaded.organization_address === conv.organization_address &&
      loaded.address === conv.address
    ) {
      return loaded.id;
    }
  }

  const { data: existing, error } = await supabase
    .from("conversations")
    .select()
    .eq("organization_id", conv.organization_id)
    .eq("organization_address", conv.organization_address)
    .eq("service", conv.service)
    .eq("address", conv.address)
    .maybeSingle();

  if (error) throw error;

  if (existing) {
    // Outside the window, so the store has never seen it.
    pushConversationToStore(existing);
    return existing.id;
  }

  return startConversation(conv);
}

/**
 * Opens the `local` direct between these people (see openConversation).
 *
 * A local direct is identified by its ROSTER, not by the id we mint:
 * before_insert_on_conversations canonicalises the address to the sorted agent
 * ids. Sorting here agrees with the trigger's `order by a.id`: agent ids
 * render as lowercase hex, where lexicographic order is byte order.
 */
export function openLocalDirect(conv: {
  organization_id: string;
  organization_address: string;
  roster: string[];
  name?: string | null;
}): Promise<string> {
  return openConversation({
    organization_id: conv.organization_id,
    organization_address: conv.organization_address,
    service: "local",
    address: [...conv.roster].sort().join(":"),
    name: conv.name,
  });
}

// Per-member conversation state (archived/pinned/draft) lives on the caller's
// own conversations_agents row — members hold no UPDATE on conversations
// outside `local`. Upserted so the row is created the first time a preference
// is set on a conversation the member is not a participant of.
//
// ROUGH EDGE — this upsert is REFUSED on a restricted conversation, so drafts,
// archive and pin silently do nothing on a `local` direct (the agent DM, the
// test conversation) or a Slack chat our bot is not in.
//
// Postgres evaluates the INSERT policy's WITH CHECK even when ON CONFLICT takes
// the UPDATE path, and 05-12 only lets a member CREATE a membership row on a
// conversation that is visible WITHOUT it — a row there GRANTS visibility, so
// creating one at will would be a way into any private chat. A restricted
// conversation is visible only BY participating, so the with-check fails and
// the statement errors even though the member already owns the row it meant to
// update. Splitting it into UPDATE-then-INSERT sidesteps that, but this table
// is the wrong home for UI state either way: a dedicated table is coming, and
// it can carry its own policy instead of borrowing one written for
// participation.
export const updateConvExtra = async (
  conversation: ConversationRow,
  extra: ConversationAgentExtra,
) => {
  const { ownAgentId, setMembershipExtra } = useBoundStore.getState().chat;

  if (!ownAgentId) {
    throw new Error("No agent for the current user in this organization");
  }

  setMembershipExtra(conversation.id, extra);

  const { error } = await supabase.from("conversations_agents").upsert(
    {
      organization_id: conversation.organization_id,
      service: conversation.service,
      organization_address: conversation.organization_address,
      conversation_id: conversation.id,
      agent_id: ownAgentId,
      extra,
    },
    { onConflict: "conversation_id,agent_id" },
  );

  if (error) {
    throw error;
  }
};

export async function saveDraft(conv: ConversationRow, text: string | null) {
  await updateConvExtra(conv, {
    draft: text
      ? {
          text,
          timestamp: new Date().toISOString(),
        }
      : null,
  });
}
