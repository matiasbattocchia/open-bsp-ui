import { createContext, useContext } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import type { MessageRow } from "@/supabase/client";

/** The message a bubble shows, for what deep inside it needs the row (the
 * status icon's retry, the mark by its time). */
export const MessageContext = createContext<MessageRow | undefined>(undefined);

/** What became of the message since it was written, on any service: its word
 * goes before the time. A deleted message keeps its content. */
export function useMark(): { word: string; at: string } | undefined {
  const message = useContext(MessageContext);
  const { translate: t } = useTranslation();

  const status = message?.status as
    | { edited?: string; deleted?: string }
    | null
    | undefined;

  if (status?.deleted) return { word: t("eliminado"), at: status.deleted };
  if (status?.edited) return { word: t("editado"), at: status.edited };
}
