import { useCallback, useEffect, useRef } from "react";
import useBoundStore from "@/stores/useBoundStore";
import type { ChatHistory } from "@/stores/chatSlice";
import { supabase } from "@/supabase/client";

const PAGE_SIZE = 50;

/** The page of a conversation's messages that ends at `before`, newest first. */
async function fetchPage(
  orgId: string,
  convId: string,
  before: ChatHistory["before"],
) {
  let query = supabase
    .from("messages")
    .select()
    // The organization is in the index that serves this, not only in RLS.
    .eq("organization_id", orgId)
    .eq("conversation_id", convId);

  if (before) {
    // Timestamps tie (WhatsApp's are whole seconds): the id tells them apart,
    // so none is skipped where a page ends among them.
    query = query
      .lte("timestamp", before.timestamp)
      .or(
        `timestamp.lt."${before.timestamp}",and(timestamp.eq."${before.timestamp}",id.lt.${before.id})`,
      );
  }

  const { data } = await query
    .order("timestamp", { ascending: false })
    .order("id", { ascending: false })
    .limit(PAGE_SIZE)
    .throwOnError();

  return data;
}

/** The conversation's row, when the store lacks it: the initial fetch brings
 * only the latest, and a link or a reload can open any. */
async function loadConversation(orgId: string, convId: string) {
  if (useBoundStore.getState().chat.conversations.has(convId)) return;

  const { data } = await supabase
    .from("conversations")
    .select()
    .eq("organization_id", orgId)
    .eq("id", convId)
    .maybeSingle()
    .throwOnError();

  if (data) useBoundStore.getState().chat.pushConversations([data]);
}

/**
 * The open conversation's messages, a page at a time from the newest.
 *
 * The initial fetch (init_data) brings a few per conversation, in two windows
 * that can leave messages out between them. So the first page starts at the
 * newest message, not at the oldest loaded: from there on, what is shown has
 * no holes (see ChatHistory).
 *
 * `onPage` runs right before a page of the open conversation shows.
 */
export function useChatHistory(convId: string | null, onPage: () => void) {
  const beforeShowing = useRef(onPage);
  useEffect(() => {
    beforeShowing.current = onPage;
  });
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const history = useBoundStore((state) =>
    state.chat.histories.get(convId || ""),
  );

  const loadOlder = useCallback(async () => {
    if (!orgId || !convId) return;

    const { histories, setHistory, pushMessages } =
      useBoundStore.getState().chat;
    const current = histories.get(convId);
    if (current?.status === "loading" || current?.done) return;

    const before = current?.before;
    const loading: ChatHistory = { before, status: "loading" };
    setHistory(convId, loading);
    // Another organization was opened meanwhile: the history started again.
    const isStale = () =>
      useBoundStore.getState().chat.histories.get(convId) !== loading;

    try {
      const [page] = await Promise.all([
        fetchPage(orgId, convId, before),
        loadConversation(orgId, convId),
      ]);
      if (isStale()) return;
      const last = page[page.length - 1];

      if (useBoundStore.getState().ui.activeConvId === convId) {
        beforeShowing.current();
      }
      pushMessages(page);
      setHistory(convId, {
        before: last ? { timestamp: last.timestamp, id: last.id } : before,
        done: page.length < PAGE_SIZE,
        status: "idle",
      });
    } catch (error) {
      console.error(error);
      if (isStale()) return;
      setHistory(convId, { before, status: "error" });
    }
  }, [orgId, convId]);

  const started = !!history;
  useEffect(() => {
    if (!started) void loadOlder();
  }, [started, loadOlder]);

  return { history, loadOlder };
}
