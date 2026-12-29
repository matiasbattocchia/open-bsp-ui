import { supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { loadLatestChats } from "@/hooks/useOlderChats";
import { useEffect, useRef } from "react";

export const useInitialDataFetch = () => {
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const userId = useBoundStore((state) => state.ui.user?.id);

  const lastVisibleAt = useRef<Date | null>(null);

  const pushConversations = useBoundStore(
    (state) => state.chat.pushConversations,
  );
  const pushMessages = useBoundStore((state) => state.chat.pushMessages);
  const setOwnAgentId = useBoundStore((state) => state.chat.setOwnAgentId);
  const pushMembershipExtras = useBoundStore(
    (state) => state.chat.pushMembershipExtras,
  );

  // The caller's own agent id and per-conversation state
  // (conversations_agents.extra: archived/pinned/draft).
  const loadMemberships = async () => {
    if (!activeOrgId || !userId) return;

    const { data: agent } = await supabase
      .from("agents")
      .select("id")
      .eq("organization_id", activeOrgId)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .maybeSingle()
      .throwOnError();

    setOwnAgentId(agent?.id || null);

    if (!agent) return;

    const { data: memberships } = await supabase
      .from("conversations_agents")
      .select("conversation_id, extra")
      .eq("organization_id", activeOrgId)
      .eq("agent_id", agent.id)
      .throwOnError();

    pushMembershipExtras(memberships);
  };

  // Tab-visibility recovery: flat queries (updated_at-based)
  const loadConvs = async (since: Date) => {
    if (!activeOrgId) return;
    const { data: conversations } = await supabase
      .from("conversations")
      .select()
      .eq("organization_id", activeOrgId)
      .gt("updated_at", since.toISOString())
      .order("updated_at", { ascending: false })
      .limit(999)
      .throwOnError();

    pushConversations(conversations);
  };

  const loadMsgs = async (since: Date) => {
    if (!activeOrgId) return;
    const { data: messages } = await supabase
      .from("messages")
      .select()
      .eq("organization_id", activeOrgId)
      .gt("updated_at", since.toISOString())
      .order("updated_at", { ascending: false })
      .limit(999)
      .throwOnError();

    pushMessages(messages);
  };

  useEffect(() => {
    if (activeOrgId) loadLatestChats(activeOrgId).catch(console.error);
    loadMemberships().catch(console.error);

    lastVisibleAt.current = new Date();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrgId, userId]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        lastVisibleAt.current = new Date();
      } else if (
        document.visibilityState === "visible" &&
        lastVisibleAt.current
      ) {
        loadConvs(lastVisibleAt.current).catch(console.error);
        loadMsgs(lastVisibleAt.current).catch(console.error);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};
