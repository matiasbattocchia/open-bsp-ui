import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import type { MessageRow } from "@/supabase/client";
import {
  cancelPublication,
  cancelScheduled,
  editScheduled,
} from "@/utils/MessageUtils";

const action =
  "p-[6px] rounded-full bg-incoming-chat-bubble text-muted-foreground shadow cursor-pointer opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-foreground";

/**
 * Beside a scheduled message, on hover: Edit opens it in the composer, and
 * Cancel, asked twice, deletes it. Either way only until its time. A
 * publication's post is cancelled with its publication, which closes.
 */
export default function ScheduledActions({
  message,
  publication,
}: {
  message: MessageRow;
  publication?: boolean;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const activeConvId = useBoundStore((state) => state.ui.activeConvId);
  const [confirming, setConfirming] = useState(false);

  const cancel = async () => {
    if (!publication) {
      await cancelScheduled(message);
    } else if (await cancelPublication(message.conversation_id)) {
      void navigate({ to: "/conversations" });
    }
  };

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
            cancel().catch(console.error);
          }}
        >
          {publication ? t("¿Cancelar publicación?") : t("¿Cancelar envío?")}
        </button>
      ) : (
        <button
          type="button"
          title={publication ? t("Cancelar publicación") : t("Cancelar envío")}
          className={action}
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="w-[16px] h-[16px]" />
        </button>
      )}
    </>
  );
}
