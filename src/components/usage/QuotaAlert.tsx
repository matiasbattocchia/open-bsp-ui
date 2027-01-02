import { useNavigate } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import NoticeCard from "@/components/NoticeCard";
import { useTranslation } from "@/hooks/useTranslation";
import type { Quota } from "@/queries/useBilling";
import {
  quotaAmount,
  quotaStatus,
  statusColors,
  translateProductName,
} from "./quota";

type Translate = (s: string) => string;

/** What stops working once the quota is capped, by the trigger that caps it. */
function consequence(productId: string, t: Translate) {
  switch (productId) {
    case "messages":
      return t("No se envían más mensajes; los recibidos siguen llegando.");
    case "conversations":
      return t("No se crean conversaciones nuevas.");
    case "storage":
      return t("No se pueden subir más archivos.");
    case "organizations_addresses":
      return t("No se pueden conectar más cuentas.");
    case "ai_credits":
      return t("Los agentes de IA sin clave propia dejan de responder.");
    default:
      return t("No se puede usar más.");
  }
}

/** When a cycle's quota starts over: the day the billing cycle ends, in UTC. */
function renewal(day: string, language: string, t: Translate) {
  return `${t("Se renueva el")} ${new Date(day).toLocaleDateString(language, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })}`;
}

/**
 * A warning card, shaped like the invitation card, for a quota about to meet
 * its cap or capped already. Near, it says how far along it is; capped, what
 * stopped working. A cycle's quota also says when it starts over, and with
 * `solve` it links to the way out: the plans, or for AI credits, which no plan
 * brings more of, the agents and their own keys. Nothing for a quota with room
 * to spare.
 */
export default function QuotaAlert({
  quota,
  onClick,
  solve,
}: {
  quota: Quota;
  onClick?: () => void;
  solve?: boolean;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const ownKeys = quota.id === "ai_credits";
  const status = quotaStatus(quota);
  if (status === "ok") return null;

  const amount = quotaAmount(quota, t);
  const colors = statusColors[status];

  return (
    <NoticeCard
      className={colors.background}
      icon={<TriangleAlert className={`w-[24px] h-[24px] ${colors.icon}`} />}
      title={`${translateProductName(quota.name, t)}: ${
        status === "capped" ? t("Límite alcanzado") : t("Cerca del límite")
      }`}
      actions={
        solve && (
          <button
            onClick={() =>
              navigate({
                to: ownKeys ? "/agents" : "/settings/plans",
                hash: (prevHash) => prevHash!,
              })
            }
            className="link"
          >
            {ownKeys ? t("Ver agentes") : t("Mejorar plan")}
          </button>
        )
      }
      onClick={onClick}
    >
      <p>
        {status === "capped"
          ? consequence(quota.id, t)
          : amount.used + amount.rest}
      </p>
      {ownKeys && (
        <p>
          {t(
            "Agrega a cada agente una clave API de tu proveedor de IA y seguirá respondiendo, con cualquier plan.",
          )}
        </p>
      )}
      {quota.renews && <p>{renewal(quota.renews, currentLanguage, t)}</p>}
    </NoticeCard>
  );
}
