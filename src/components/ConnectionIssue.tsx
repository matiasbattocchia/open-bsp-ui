import { TriangleAlert } from "lucide-react";
import NoticeCard from "@/components/NoticeCard";
import ServiceIcon from "@/components/ServiceIcon";
import WarningBadge from "@/components/WarningBadge";
import { useTranslation } from "@/hooks/useTranslation";
import type {
  InstagramOrganizationAddressExtra,
  OrganizationAddressRow,
  TikTokOrganizationAddressExtra,
  SlackOrganizationAddressExtra,
  TelegramOrganizationAddressExtra,
  WhatsAppOrganizationAddressExtra,
  WhatsAppWebProfile,
} from "@/supabase/client";
import { formatPhoneNumber } from "@/utils/FormatUtils";
import { newScopes } from "@/utils/scopes";

type Translate = (s: string) => string;

/** Where to ask OpenBSP about a decision on an account. */
const COMMUNITY = "https://chat.whatsapp.com/Ch6AwZizSDt5quzHodcYh5";

/** Where Meta reviews what it decided on a WhatsApp Business account. */
const BUSINESS_SUPPORT = "https://business.facebook.com/business-support-home";

/**
 * Where a WhatsApp Business account's billing is set at Meta: its payment
 * method, what it owes. Templates are charged to it, and Meta refuses them
 * without one (the `payment` issue, whose url says the same). OpenBSP can't
 * read it: only a refusal tells.
 */
export function metaBillingUrl(
  extra: WhatsAppOrganizationAddressExtra | null | undefined,
) {
  if (!extra?.business_id || !extra.waba_id) {
    return "https://business.facebook.com/billing_hub/accounts";
  }
  const params = new URLSearchParams({
    business_id: extra.business_id,
    asset_id: extra.waba_id,
    account_type: "whatsapp-business-account",
  });
  return `https://business.facebook.com/billing_hub/accounts/details/?${params}`;
}

/** The account's issue while it lasts: one whose `until` has passed is over. */
export function activeIssue(row: OrganizationAddressRow) {
  const issue = row.issue;
  if (!issue) return null;
  return issue.until && new Date(issue.until) < new Date() ? null : issue;
}

/**
 * Whether Meta holds the WhatsApp Business account: reported or disabled, it
 * can't be connected again until Meta reinstates it.
 */
export function isHeldByMeta(row: OrganizationAddressRow) {
  return (
    row.service === "whatsapp" &&
    ["violation", "banned"].includes(row.issue?.reason ?? "")
  );
}

/**
 * Whether the account works. Facing the user an account is connected or not;
 * an issue (the service's doing) makes it disconnected whatever the row says
 * — an Instagram token that died keeps its row connected, yet it can't send.
 * A restriction and a refused payment are the exceptions: they limit the
 * account, which still works.
 */
export function isWorking(row: OrganizationAddressRow) {
  const issue = activeIssue(row);
  return (
    row.status === "connected" &&
    (!issue || issue.reason === "restricted" || issue.reason === "payment")
  );
}

/**
 * Whether the account takes a place under the plan's connections cap, as
 * billing counts it: connected with a live token. A dead token gives its
 * place back until the account is reconnected.
 */
export function holdsPlace(row: OrganizationAddressRow) {
  return row.status === "connected" && row.issue?.reason !== "expired";
}

/**
 * The account's state in a word: connected, restricted, locked, a payment
 * pending, or not.
 */
export function statusLabel(row: OrganizationAddressRow, t: Translate) {
  const reason = row.status === "connected" && activeIssue(row)?.reason;
  if (reason === "restricted") return t("Restringido");
  if (reason === "payment") return t("Pago pendiente");
  if (reason === "locked") return t("Bloqueado");
  return isWorking(row) ? t("Conectado") : t("Desconectado");
}

/** How the account reads: its number, or its @username. */
export function accountLabel(row: OrganizationAddressRow) {
  if (row.service === "instagram" || row.service === "tiktok") {
    const extra = row.extra as
      | InstagramOrganizationAddressExtra
      | TikTokOrganizationAddressExtra
      | null;
    return extra?.username ? `@${extra.username}` : extra?.name || row.address;
  }
  if (row.service === "slack") {
    const extra = row.extra as SlackOrganizationAddressExtra | null;
    return extra?.team_name || "Slack";
  }
  if (row.service === "telegram") {
    // Its address is the account's id, no number to format.
    const extra = row.extra as TelegramOrganizationAddressExtra | null;
    return extra?.phone_number
      ? formatPhoneNumber(extra.phone_number)
      : row.address;
  }
  const extra = row.extra as { phone_number?: string } | null;
  return formatPhoneNumber(extra?.phone_number || row.address);
}

/**
 * What the account is called on its service, beside what it reads as (see
 * accountLabel): a WhatsApp number's verified name (on WhatsApp Web, else the
 * name its person goes by), an Instagram, TikTok or Telegram profile's name.
 * Undefined while the service names it nothing.
 */
export function accountName(row: OrganizationAddressRow): string | undefined {
  switch (row.service) {
    case "whatsapp":
      return (
        (row.extra as WhatsAppOrganizationAddressExtra | null)?.verified_name ||
        undefined
      );
    case "whatsapp-web": {
      const extra = row.extra as WhatsAppOrganizationAddressExtra | null;
      const profile = extra?.profile as WhatsAppWebProfile | undefined;
      return profile?.verified_name || extra?.name || undefined;
    }
    case "instagram":
    case "tiktok":
    case "telegram":
      return (
        (
          row.extra as
            | InstagramOrganizationAddressExtra
            | TikTokOrganizationAddressExtra
            | TelegramOrganizationAddressExtra
            | null
        )?.name || undefined
      );
  }
}

/**
 * An account as one line names it: what the service calls it (accountName),
 * else what it reads as (accountLabel).
 */
export function accountTitle(row: OrganizationAddressRow): string {
  return accountName(row) || accountLabel(row);
}

/**
 * A list item's status: connected, or not. A working account OpenBSP asks
 * more of since it connected says so instead: its page tells what, and
 * connects it again. A broken one is asked to connect again already.
 */
export function ConnectionStatus({ row }: { row: OrganizationAddressRow }) {
  const { translate: t } = useTranslation();
  if (!isWorking(row) || activeIssue(row)) return <>{statusLabel(row, t)}</>;
  return (
    <span className="text-primary">
      {newScopes(row).length ? t("Permisos nuevos") : t("Conectado")}
    </span>
  );
}

/** What a restriction stops, by Meta's name for it. */
function restriction(type: string, t: Translate) {
  switch (type) {
    case "RESTRICTED_BIZ_INITIATED_MESSAGING":
      return t(
        "no puede iniciar conversaciones, solo responder a quien escribe primero",
      );
    case "RESTRICTED_CUSTOMER_INITIATED_MESSAGING":
      return t("no puede responder a los clientes");
    case "RESTRICTED_ADD_PHONE_NUMBER_ACTION":
      return t("no se le pueden agregar números");
    default:
      return type.toLowerCase().replaceAll("_", " ");
  }
}

function when(iso: string, language: string) {
  return new Date(iso).toLocaleString(language, {
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Why Meta took a WhatsApp Business account away, as far as it says. */
function removed(detail: string | undefined, t: Translate) {
  switch (detail) {
    case "ACCOUNT_DISCONNECTED":
      return t(
        "El número se desconectó de OpenBSP desde la app WhatsApp Business.",
      );
    case "CHANGE_NUMBER":
      return t("Se cambió el número en la app WhatsApp Business.");
    case "PRIMARY_INACTIVITY":
      return t(
        "La app WhatsApp Business pasó demasiado tiempo sin abrirse en el teléfono.",
      );
    case "USER_RE_REGISTERED":
      return t("El número se volvió a registrar en WhatsApp.");
    default:
      return t(
        "Se quitó desde Meta el acceso de OpenBSP a la cuenta de WhatsApp Business.",
      );
  }
}

/** What the service did and what it stopped, by the issue's reason. */
function cause(
  row: OrganizationAddressRow,
  t: Translate,
  language: string,
): string[] {
  const issue = row.issue!;
  const reinstated = t(
    "Se vuelve a conectar sola si Meta restablece la cuenta.",
  );
  switch (issue.reason) {
    case "logged_out":
      if (row.service === "telegram") {
        return [t("Se cerró la sesión desde la app de Telegram.")];
      }
      return [
        t(
          "WhatsApp desvinculó el dispositivo: se cerró la sesión desde el teléfono, o el teléfono estuvo demasiado tiempo sin conectarse.",
        ),
      ];
    case "banned":
      if (row.service === "whatsapp") {
        return [
          t(
            "Meta deshabilitó la cuenta de WhatsApp Business por infringir sus políticas.",
          ),
          reinstated,
        ];
      }
      if (row.service === "telegram") {
        return [t("Telegram bloqueó la cuenta.")];
      }
      return [
        issue.until
          ? `${t("WhatsApp bloqueó el número temporalmente, hasta el")} ${when(
              issue.until,
              language,
            )}.`
          : t("WhatsApp bloqueó el número temporalmente."),
        t("Volvé a conectar el número cuando se levante el bloqueo."),
      ];
    case "violation":
      return [
        `${t(
          "Meta reportó una infracción de sus políticas en la cuenta de WhatsApp Business. Para proteger la plataforma, OpenBSP la desconectó.",
        )}${issue.detail ? ` (${issue.detail.toLowerCase().replaceAll("_", " ")})` : ""}`,
        reinstated,
      ];
    case "restricted":
      if (row.service === "telegram") {
        return [
          t(
            "Telegram congeló la cuenta: recibe mensajes, pero no puede mandar. La app de Telegram dice por qué.",
          ),
        ];
      }
      return [
        `${
          issue.until
            ? `${t("Meta restringió la cuenta de WhatsApp Business hasta el")} ${when(issue.until, language)}`
            : t("Meta restringió la cuenta de WhatsApp Business")
        }: ${(issue.detail ?? "")
          .split(",")
          .filter(Boolean)
          .map((type) => restriction(type, t))
          .join("; ")}.`,
        t("Lo demás sigue funcionando, y la restricción se levanta sola."),
      ];
    case "locked":
      return [
        t(
          "Meta bloqueó la cuenta de WhatsApp Business, por infringir sus políticas o porque el PIN de verificación en dos pasos no coincide.",
        ),
        t("Vuelve a funcionar cuando Meta la desbloquee."),
      ];
    case "expired":
      return [
        row.service === "instagram"
          ? t(
              "El acceso a Instagram expiró o fue revocado, como pasa al cambiar la contraseña.",
            )
          : t(
              "El acceso que la cuenta le dio a OpenBSP expiró o fue revocado.",
            ),
      ];
    case "removed":
      return [
        row.service === "instagram"
          ? t(
              "OpenBSP fue quitado de la configuración de la cuenta de Instagram.",
            )
          : row.service === "slack"
            ? t(
                "OpenBSP fue quitado del espacio de trabajo de Slack, o se revocó su acceso.",
              )
            : removed(issue.detail, t),
      ];
    case "offboarded":
      return [
        t(
          "La app WhatsApp Business dejó de compartir el número con OpenBSP, por un cambio de teléfono o porque el número se volvió a registrar.",
        ),
        t("Se vuelve a conectar sola cuando se configure la app de nuevo."),
      ];
    case "deleted":
      return [
        t("El número o su cuenta de WhatsApp Business se eliminó en Meta."),
      ];
    case "replaced":
      return [
        t("Otra conexión tomó la sesión de WhatsApp Web."),
        t("Se vuelve a conectar sola cuando se reinicie el puente."),
      ];
    case "outdated":
      return [
        t(
          "WhatsApp dejó de aceptar el cliente del puente hasta que se actualice.",
        ),
        t("Se vuelve a conectar sola cuando se actualice el puente."),
      ];
    case "payment":
      return [
        t("Meta rechaza las plantillas de la cuenta por su facturación."),
        t(
          "Las respuestas dentro de las 24 horas siguen saliendo; las plantillas fallan hasta resolverlo en Meta.",
        ),
      ];
    case "moved":
      return [
        t(
          "Se conectó a otra organización en OpenBSP. Una cuenta funciona en una organización a la vez: la última que la conectó.",
        ),
        t(
          "Sus conversaciones hasta ahora quedan acá. Si pertenece a esta organización, volvé a conectarla.",
        ),
      ];
  }
}

/**
 * Where to take a decision Meta made on a WhatsApp Business account: a review
 * at Meta, questions to OpenBSP.
 */
export function MetaReview() {
  const { translate: t } = useTranslation();
  return (
    <p>
      {t("Si creés que es un error, pedí una revisión a Meta en")}{" "}
      <a href={BUSINESS_SUPPORT} target="_blank" rel="noreferrer">
        Business Support Home
      </a>
      . {t("Para consultas a OpenBSP, escribinos en la")}{" "}
      <a href={COMMUNITY} target="_blank" rel="noreferrer">
        {t("comunidad")}
      </a>
      .
    </p>
  );
}

/**
 * The warning card for an account the service broke, shaped like a quota's:
 * the account, what happened, what it stopped, and for a refused payment the
 * way to Meta's billing, where it's fixed. Nothing for an account with no
 * issue, or one that's over — working, or disconnected by a member.
 */
export function ConnectionIssueCard({
  row,
  showService,
  onClick,
}: {
  row: OrganizationAddressRow;
  /**
   * Its service's icon, badged, for a list of several accounts' cards. On the
   * account's own page a warning sign stands in.
   */
  showService?: boolean;
  onClick?: () => void;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const issue = activeIssue(row);
  if (!issue) return null;

  return (
    <NoticeCard
      // The destructive tint over the page, solid: the warning badge on its
      // icon takes the same color (see bg-surface).
      className="bg-surface [--surface:color-mix(in_oklab,var(--color-destructive)_10%,var(--color-background))]"
      icon={
        showService ? (
          <WarningBadge show>
            <ServiceIcon service={row.service} size={24} />
          </WarningBadge>
        ) : (
          <TriangleAlert className="w-[24px] h-[24px] text-destructive" />
        )
      }
      title={`${accountLabel(row)}: ${statusLabel(row, t)}`}
      actions={
        issue.reason === "payment" && (
          <a
            href={
              issue.url ||
              metaBillingUrl(row.extra as WhatsAppOrganizationAddressExtra)
            }
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="link"
          >
            {t("Resolver en Meta")}
          </a>
        )
      }
      onClick={onClick}
    >
      {/* A provider's words can carry a link or an id: they wrap anywhere. */}
      {cause(row, t, currentLanguage).map((line) => (
        <p key={line} className="wrap-anywhere">
          {line}
        </p>
      ))}
    </NoticeCard>
  );
}
