import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useAccountDelete } from "@/hooks/useAccountDelete";
import Button from "@/components/Button";
import SectionFooter from "@/components/SectionFooter";
import { useNavigate } from "@tanstack/react-router";
import { useOrganizationAddress } from "@/queries/useOrganizationsAddresses";
import {
  type BridgeService,
  useBridgeHealth,
  useDisconnectBridge,
} from "@/queries/useBridge";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import { formatPhoneNumber } from "@/utils/FormatUtils";
import AccountLimitAlert from "@/components/usage/AccountLimitAlert";
import { AccountPicture } from "@/components/AccountAvatar";
import type {
  TelegramOrganizationAddressExtra,
  WhatsAppOrganizationAddressExtra,
} from "@/supabase/client";
import { useCanConnectAccount } from "@/queries/useBilling";
import {
  accountLabel,
  accountName,
  activeIssue,
  ConnectionIssueCard,
  isWorking,
  statusLabel,
} from "@/components/ConnectionIssue";

const PAIRING_PAGES = {
  "whatsapp-web": "/integrations/whatsapp-web/new",
  telegram: "/integrations/telegram/new",
} as const;

/** A birthday in words: "1990-05-17", or "--05-17" when it says no year. */
function birthdayText(birthday: string, language: string): string {
  const yearless = birthday.startsWith("--");
  // A leap year stands in, for February 29.
  const day = new Date(`${birthday.replace(/^--/, "2000-")}T00:00`);
  return day.toLocaleDateString(language, {
    day: "numeric",
    month: "long",
    ...(!yearless && { year: "numeric" }),
  });
}

/** The page of an account a bridge holds: WhatsApp Web's and Telegram's. */
export default function BridgeAccount({
  service,
  address,
}: {
  service: BridgeService;
  address: string;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const { data: integration } = useOrganizationAddress(address);
  // Live health exists only for a working account: a disconnected one has
  // no session on the bridge to ask.
  const { data: health } = useBridgeHealth(
    service,
    integration && isWorking(integration) ? integration.address : null,
  );
  const disconnect = useDisconnectBridge(service);
  const { data: agent } = useCurrentAgent();
  const extra = integration?.extra as
    | WhatsAppOrganizationAddressExtra
    | TelegramOrganizationAddressExtra
    | null
    | undefined;
  const telegram =
    service === "telegram"
      ? (extra as TelegramOrganizationAddressExtra | null | undefined)
      : undefined;
  // The account's number, by its digits: a WhatsApp Web address is one, a
  // Telegram address is an id, with the number beside it when it's known.
  const phone =
    service === "whatsapp-web" ? integration?.address : extra?.phone_number;
  // Typed back to delete the account.
  const accountDelete = useAccountDelete(
    integration,
    phone ?? integration?.address ?? "",
  );
  const canConnect = useCanConnectAccount();

  if (!integration) return;

  // Admin+, or the member whose own account this is: a user-scoped address
  // carries their agent_id, the organization's carries none.
  const canManage =
    ["admin", "owner"].includes(agent?.role || "") ||
    (!!integration.agent_id && integration.agent_id === agent?.id);
  const isConnected = integration.status === "connected";

  // Durable row status is the source of truth; live health refines the label.
  const reconnecting =
    isWorking(integration) &&
    !activeIssue(integration) &&
    health &&
    !(health.connected && health.logged_in);
  const statusText = reconnecting
    ? t("Reconectando...")
    : statusLabel(integration, t);

  const handleDisconnect = () => {
    disconnect.mutate(integration.address);
  };

  return (
    <>
      <SectionHeader
        title={accountLabel(integration)}
        back="/integrations"
        {...accountDelete}
      />

      <SectionBody>
        <AccountPicture row={integration} />
        {/* What the service did; the footer reconnects */}
        {activeIssue(integration) && (
          <div className="mb-[12px]">
            <ConnectionIssueCard row={integration} />
          </div>
        )}
        {/* Re-pairing a disconnected account connects it anew: the cap counts
            only connected accounts. */}
        {!isConnected && <AccountLimitAlert />}
        <form>
          {accountName(integration) && (
            <label>
              <div className="label">{t("Nombre")}</div>
              <input
                type="text"
                className="text"
                value={accountName(integration)}
                readOnly
              />
            </label>
          )}

          {telegram?.username && (
            <label>
              <div className="label">{t("Usuario")}</div>
              <input
                type="text"
                className="text"
                value={`@${telegram.username}`}
                readOnly
              />
            </label>
          )}

          {phone && (
            <label>
              <div className="label">{t("Número de teléfono")}</div>
              <input
                type="tel"
                className="text"
                value={formatPhoneNumber(phone)}
                readOnly
              />
            </label>
          )}

          {extra?.profile?.about && (
            <label>
              <div className="label">{t("Acerca de")}</div>
              <textarea className="text" value={extra.profile.about} readOnly />
            </label>
          )}

          {telegram?.profile?.birthday && (
            <label>
              <div className="label">{t("Cumpleaños")}</div>
              <input
                type="text"
                className="text"
                value={birthdayText(telegram.profile.birthday, currentLanguage)}
                readOnly
              />
            </label>
          )}

          <label>
            <div className="label">{t("Estado")}</div>
            <input
              type="text"
              className="text capitalize"
              value={statusText}
              readOnly
            />
          </label>
        </form>
      </SectionBody>

      <SectionFooter>
        {!isConnected ? (
          // Pairing again is the QR or code flow again, on its own page,
          // for the owner the account had.
          <Button
            type="button"
            className="primary"
            onClick={() =>
              navigate({
                to: PAIRING_PAGES[service],
                search: { reconnect: integration.address },
                hash: (prevHash) => prevHash!,
              })
            }
            disabled={!canManage || !canConnect}
            disabledReason={
              !canConnect
                ? t("No se pueden conectar más cuentas.")
                : t("Requiere permisos de administrador")
            }
          >
            {t("Volver a conectar")}
          </Button>
        ) : (
          <Button
            type="button"
            className="destructive"
            onClick={handleDisconnect}
            confirm={t("¿Desconectar?")}
            disabled={!canManage}
            disabledReason={t("Requiere permisos de administrador")}
            loading={disconnect.isPending}
          >
            {t("Desconectar")}
          </Button>
        )}
      </SectionFooter>
    </>
  );
}
