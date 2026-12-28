import { useCallback } from "react";
import useBoundStore from "@/stores/useBoundStore";
import type { OlderChats } from "@/stores/chatSlice";
import { datesChat } from "@/hooks/useChatRows";
import {
  type ConversationRow,
  type MessageRow,
  supabase,
} from "@/supabase/client";

type InitDataResponse = {
  conversations: ConversationRow[];
  messages: MessageRow[];
};

const PAGE_SIZE = 200;
const PER_CONVERSATION = 5;

// A window can bring only chats already listed (a busy one has messages in
// every window), so a page is as many windows as it takes to add some.
const MIN_NEW_CHATS = 10;
const MAX_WINDOWS = 5;

/**
 * Loads the messages before `until` (the newest ones without it), at most
 * `perConversation` of each, with their conversations. Fewer than asked for
 * means none is older.
 */
async function loadWindow(
  orgId: string,
  perConversation: number,
  until?: string,
) {
  const { data } = await supabase
    .rpc("init_data", {
      p_organization_id: orgId,
      p_limit: PAGE_SIZE,
      p_per_conversation: perConversation,
      p_until: until,
    })
    .throwOnError();

  const { conversations, messages } = data as unknown as InitDataResponse;
  const { chat } = useBoundStore.getState();
  chat.pushConversations(conversations);
  chat.pushMessages(messages);

  // They come in no order to rely on: init_data sorts them, then aggregates
  // them along with a distinct, which may sort them again by conversation.
  const oldest = messages.reduce<string | undefined>(
    (min, { timestamp }) =>
      min && Date.parse(min) <= Date.parse(timestamp) ? min : timestamp,
    undefined,
  );

  return {
    until: oldest ?? until,
    done: messages.length < PAGE_SIZE,
    chats: conversations.map((c) => c.id),
  };
}

/** The chats of a window that the list didn't show: those with nothing since
 * `until`. The store may hold them already (another organization was open, or
 * a search found them). */
function countAdded(chats: string[], until?: string) {
  const { messages } = useBoundStore.getState().chat;
  return chats.filter((id) => {
    const latest = [...(messages.get(id)?.values() ?? [])].find(datesChat);
    return (
      !until || !latest || Date.parse(latest.timestamp) < Date.parse(until)
    );
  }).length;
}

/** Just after a timestamp: `p_until` leaves its own out. */
function including(timestamp: string) {
  return new Date(Date.parse(timestamp) + 1).toISOString();
}

/** Loads the chats after the last ones loaded, in the list's order. */
export async function loadOlderChats(orgId: string) {
  const { olderChats, setOlderChats } = useBoundStore.getState().chat;
  const current = olderChats.get(orgId);
  if (!current || current.status === "loading" || current.done) return;

  let { until } = current;
  let done = false;
  let added = 0;
  const loading: OlderChats = { until, status: "loading" };
  setOlderChats(orgId, loading);
  // Another organization was opened meanwhile: this one's list starts again.
  const isStale = () =>
    useBoundStore.getState().chat.olderChats.get(orgId) !== loading;

  try {
    for (let i = 0; i < MAX_WINDOWS && !done && added < MIN_NEW_CHATS; i++) {
      // Timestamps tie (WhatsApp's are whole seconds), and a window can end
      // among those: the next one starts with them, unless they fill it.
      let window = await loadWindow(
        orgId,
        PER_CONVERSATION,
        until && including(until),
      );
      if (!window.done && window.until === until) {
        window = await loadWindow(orgId, PER_CONVERSATION, until);
      }
      if (isStale()) return;
      added += countAdded(window.chats, until);
      ({ until, done } = window);
    }
    setOlderChats(orgId, { until, done, status: "idle" });
  } catch (error) {
    console.error(error);
    if (isStale()) return;
    setOlderChats(orgId, { until, status: "error" });
  }
}

/** App init: the latest chats with some context, then the ones after them. */
export async function loadLatestChats(orgId: string) {
  const { until, done } = await loadWindow(orgId, 10);
  const { chat, ui } = useBoundStore.getState();
  const { olderChats, setOlderChats } = chat;
  // Left meanwhile, or asked for twice (the user is known after the
  // organization): the first answer is the one the list goes on from.
  if (ui.activeOrgId !== orgId || olderChats.has(orgId)) return;
  setOlderChats(orgId, { until, done, status: "idle" });
  await loadOlderChats(orgId);
}

/** The active organization's older chats: what is left, and its next page. */
export function useOlderChats() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const older = useBoundStore((state) =>
    state.chat.olderChats.get(orgId || ""),
  );
  const loadMore = useCallback(() => {
    if (orgId) void loadOlderChats(orgId);
  }, [orgId]);

  return { older, loadMore };
}
