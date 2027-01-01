import { Bot, TriangleAlert } from "lucide-react";
import NoticeCard from "@/components/NoticeCard";
import WarningBadge from "@/components/WarningBadge";
import { useTranslation } from "@/hooks/useTranslation";
import type { AgentRow } from "@/supabase/client";

/** Fewer failures in a row than these, any provider has now and then. */
const FAILURES = 3;

/**
 * What stops an AI agent from answering: its provider failed its last
 * answers, on the organization's own key. Null while it works.
 */
export function agentIssue(agent: AgentRow) {
  if (agent.user_id !== null || !agent.issue) return null;
  return agent.issue.failures >= FAILURES ? agent.issue : null;
}

/**
 * The warning card for an AI agent that isn't answering, shaped like a broken
 * account's (ConnectionIssueCard): what happened, in its provider's words,
 * and where it's fixed. Nothing for one that works.
 */
export function AgentIssueCard({
  agent,
  showIcon,
  onClick,
}: {
  agent: AgentRow;
  /**
   * The agents' icon, badged, for a list of cards of several kinds. On the
   * agent's own page a warning sign stands in.
   */
  showIcon?: boolean;
  onClick?: () => void;
}) {
  const { translate: t } = useTranslation();
  const issue = agentIssue(agent);
  if (!issue) return null;

  return (
    <NoticeCard
      className="bg-surface [--surface:color-mix(in_oklab,var(--color-destructive)_10%,var(--color-background))]"
      icon={
        showIcon ? (
          <WarningBadge show>
            <Bot className="w-[24px] h-[24px]" />
          </WarningBadge>
        ) : (
          <TriangleAlert className="w-[24px] h-[24px] text-destructive" />
        )
      }
      title={`${agent.name}: ${t("Fallando")}`}
      onClick={onClick}
    >
      <p>
        {t(
          "No pudo contestar los últimos mensajes: su proveedor de IA devolvió un error.",
        )}
      </p>
      {/* A provider's words can carry a link or an id: they wrap anywhere. */}
      <p className="wrap-anywhere">“{issue.error}”</p>
      <p>
        {t(
          "Usa tu propia clave API: revisá el crédito, la clave y el modelo en tu cuenta del proveedor.",
        )}
      </p>
    </NoticeCard>
  );
}
