import useBoundStore from "@/stores/useBoundStore";
import { useTranslation } from "@/hooks/useTranslation";
import type { ConversationRow } from "@/supabase/client";
import { POST_KINDS } from "@/supabase/types/message_types";

/**
 * What a publication is called: its post's caption, cut short, or "Post"
 * when it has none. Undefined for any other conversation.
 */
export function usePublicationName(
  conversation: ConversationRow | undefined,
): string | undefined {
  const { translate: t } = useTranslation();

  const caption = useBoundStore((state) => {
    if (conversation?.type !== "publication") return undefined;
    for (const m of state.chat.messages.get(conversation.id)?.values() || []) {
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

  const line = caption.split("\n")[0].trim();
  return line
    ? line.length > 60
      ? `${line.slice(0, 59)}…`
      : line
    : t("Publicación");
}
