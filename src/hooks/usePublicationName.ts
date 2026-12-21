import useBoundStore from "@/stores/useBoundStore";
import { useTranslation } from "@/hooks/useTranslation";
import type { ConversationRow } from "@/supabase/client";
import { POST_KINDS } from "@/supabase/types/message_types";
import { plainText } from "@/utils/markdown";

/**
 * What a publication is called: its post's caption's first line, its words
 * without marks, or "Post" when it has none. Undefined for any other
 * conversation. Uncut: where it shows, the room it has cuts it.
 */
export function usePublicationName(
  conversation: ConversationRow | undefined,
): string | undefined {
  const { translate: t } = useTranslation();

  const caption = useBoundStore((state) => {
    if (conversation?.type !== "publication") return undefined;
    // A post not published yet waits among the scheduled.
    for (const m of [
      ...(state.chat.messages.get(conversation.id)?.values() || []),
      ...(state.chat.scheduled.get(conversation.id)?.values() || []),
    ]) {
      if (
        m.sender_address === null &&
        (POST_KINDS as readonly string[]).includes(m.content.kind)
      ) {
        return (m.content as { text?: string }).text ?? "";
      }
    }
    return "";
  });

  if (caption === undefined) return undefined;

  return plainText(caption.split("\n")[0]) || t("Publicación");
}
