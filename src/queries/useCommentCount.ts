import { useQuery } from "@tanstack/react-query";
import { supabase, type ConversationRow } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";

/**
 * How many comments a publication has, the account's answers among them:
 * counted by the database, as the store holds only a chat's latest rows. It
 * counts again when the store gets another.
 */
export function useCommentCount(conversation: ConversationRow | undefined) {
  const publication = conversation?.type === "publication";
  const held = useBoundStore((state) => {
    if (!publication) return 0;
    let count = 0;
    for (const m of state.chat.messages.get(conversation.id)?.values() || []) {
      if (m.content.kind === "comment") count++;
    }
    return count;
  });

  return useQuery({
    queryKey: queryKeys.commentCount(
      conversation?.organization_id,
      conversation?.id,
      held,
    ),
    queryFn: async () => {
      const { count } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", conversation!.organization_id)
        .eq("conversation_id", conversation!.id)
        .eq("content->>kind", "comment")
        .throwOnError();
      return count ?? 0;
    },
    enabled: publication,
    placeholderData: (previous) => previous,
  });
}
