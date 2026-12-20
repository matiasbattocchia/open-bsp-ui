import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import type { MessageRow } from "@/supabase/client";
import { cancelScheduled, editScheduled } from "@/utils/MessageUtils";

const action =
  "p-[6px] rounded-full bg-incoming-chat-bubble text-muted-foreground shadow cursor-pointer opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-foreground";

/**
 * Beside a scheduled message, on hover: Edit opens it in the composer, and
 * Cancel, asked twice, deletes it. Either way only until its time.
 */
export default function ScheduledActions({ message }: { message: MessageRow }) {
  const { translate: t } = useTranslation();
  const activeConvId = useBoundStore((state) => state.ui.activeConvId);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <button
        type="button"
        title={t("Editar")}
        className={action}
        onClick={() =>
          editScheduled(activeConvId || message.conversation_id, message)
        }
      >
        <Pencil className="w-[16px] h-[16px]" />
      </button>
      {confirming ? (
        <button
          type="button"
          className="px-[10px] py-[3px] rounded-full bg-incoming-chat-bubble border border-destructive text-destructive text-[13px] text-nowrap shadow cursor-pointer"
          onMouseLeave={() => setConfirming(false)}
          onClick={() => {
            setConfirming(false);
            cancelScheduled(message).catch(console.error);
          }}
        >
          {t("¿Cancelar envío?")}
        </button>
      ) : (
        <button
          type="button"
          title={t("Cancelar envío")}
          className={action}
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="w-[16px] h-[16px]" />
        </button>
      )}
    </>
  );
}
