import { useContext } from "react";
import { Popover } from "antd";
import dayjs from "dayjs";
import { type OutgoingStatus } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import {
  describeError,
  getHighestStatus,
  getStatusIcon,
} from "@/utils/MessageStatusUtils";
import { retrySend, wasRefused } from "@/utils/MessageUtils";
import { MessageContext } from "./MessageContext";

export default function StatusIcon(status: OutgoingStatus) {
  const message = useContext(MessageContext);
  const { translate: t, currentLanguage } = useTranslation();
  const level = getHighestStatus(status, message?.timestamp);
  const { icon, color } = getStatusIcon(level);

  const svg = (
    <svg
      className={
        `w-[16px] ml-[3px] ${color}` +
        (icon === "clock" || icon === "calendar" ? " h-[15px]" : " h-[11px]")
      }
    >
      <use href={`/icons.svg#msg-${icon}`} />
    </svg>
  );

  // What the icon alone can't say: why a message failed, why it is still
  // trying, when a scheduled or held-back one goes.
  const errors = ((status.errors ?? []) as unknown[]).map(describeError);
  const retry = level === "failed" && !!message && wasRefused(message.id);

  const title =
    level === "failed"
      ? t(retry ? "No se envió" : "No se pudo enviar")
      : level === "scheduled"
        ? `${t(status.rescheduled ? "Reprogramado para" : "Programado para")} ${dayjs(
            status.rescheduled ?? message?.timestamp,
          )
            .locale(currentLanguage)
            .format("lll")}`
        : level === "pending" && errors.length
          ? t("Reintentando")
          : undefined;

  if (!title) return svg;

  return (
    <Popover
      trigger={["hover", "click"]}
      title={title}
      content={
        <div className="max-w-[280px] text-[13px] flex flex-col gap-1">
          {errors.map((error, idx) => (
            <p key={idx}>{error}</p>
          ))}
          {retry && (
            <button
              className="self-start text-primary"
              onClick={() => void retrySend(message.id)}
            >
              {t("Reintentar")}
            </button>
          )}
        </div>
      }
    >
      <span className="inline-flex cursor-pointer">{svg}</span>
    </Popover>
  );
}
