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
    setHistory(convId, { before, status: "loading" });

    try {
      const page = await fetchPage(orgId, convId, before);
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
      setHistory(convId, { before, status: "error" });
    }
  }, [orgId, convId]);

  const started = !!history;
  useEffect(() => {
    if (!started) void loadOlder();
  }, [started, loadOlder]);

  return { history, loadOlder };
}
