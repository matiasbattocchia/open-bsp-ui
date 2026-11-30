import useBoundStore from "@/stores/useBoundStore";
import { useTranslation } from "@/hooks/useTranslation";
import type { ConversationRow } from "@/supabase/client";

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
      if (m.content.kind === "post") return m.content.text ?? "";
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
