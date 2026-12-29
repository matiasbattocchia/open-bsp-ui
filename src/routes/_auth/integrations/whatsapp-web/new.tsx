import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import Button from "@/components/Button";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";
import ScopeToggle from "@/components/ScopeToggle";
import { useConnectionScope } from "@/hooks/useConnectionScope";
import AccountLimitAlert from "@/components/usage/AccountLimitAlert";
import { useCanConnectAccount } from "@/queries/useBilling";
import { useOrganizationAddress } from "@/queries/useOrganizationsAddresses";
import { useCurrentAgent } from "@/queries/useAgents";
import { usePairing, useStartPairing } from "@/queries/useBridge";
import { isValidPhoneNumber } from "@/utils/FormatUtils";
import FormError from "@/components/FormError";
import PillToggle from "@/components/PillToggle";
import HistoryToggle, {
  DEFAULT_HISTORY_DAYS,
} from "@/components/HistoryToggle";

export const Route = createFileRoute("/_auth/integrations/whatsapp-web/new")({
  // `reconnect` names a disconnected number to pair again, for the owner it
  // had: no scope to choose.
  validateSearch: (search): { reconnect?: string } => ({
    reconnect: (search.reconnect as string) || undefined,
  }),
  component: WhatsAppWebNew,
});

type Method = "qr" | "code";

// What a pairing whose code nobody used in time ends with: the QR codes ran
// out, the bridge's own time for it did, or the bridge no longer holds it.
const EXPIRED = ["timeout", "pairing timed out", "unknown_pairing"];

function WhatsAppWebNew() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { reconnect } = Route.useSearch();
  const { data: previous } = useOrganizationAddress(reconnect);
  const { data: agent } = useCurrentAgent();
  const connectionScope = useConnectionScope();
  const { scope, setScope, isAdmin } = connectionScope;
  const canConnect = useCanConnectAccount();

  // A reconnect keeps the number's owner, which the member may manage when it
  // is theirs, and an admin always.
  const agentId = reconnect
    ? (previous?.agent_id ?? undefined)
    : connectionScope.agentId;
  const allowed = reconnect
    ? isAdmin || (!!previous?.agent_id && previous.agent_id === agent?.id)
    : connectionScope.allowed;

  const [method, setMethod] = useState<Method>("qr");
  const [phone, setPhone] = useState(reconnect ? `+${reconnect}` : "");
  const [historyDays, setHistoryDays] = useState(DEFAULT_HISTORY_DAYS);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const start = useStartPairing("whatsapp-web");
  const poll = usePairing("whatsapp-web", sessionId);

  // Latest pairing state: polled value once available, else the start response.
  const live = poll.data ?? start.data;
  const qrCode = live?.qr_code;
  const pairingCode = live?.pairing_code;

  // On "paired" the backend has already upserted the channel row; hand off.
  useEffect(() => {
    if (poll.data?.status === "paired" && poll.data.address) {
      void navigate({
        to: "/integrations/whatsapp-web/$orgAddressId",
        params: { orgAddressId: poll.data.address },
        hash: (prevHash) => prevHash!,
      });
    }
  }, [poll.data?.status, poll.data?.address, navigate]);

  const beginPairing = () => {
    setSessionId(null);
    start.mutate(
      {
        ...(method === "code" ? { phone_number: phone } : {}),
        // Absent pairs the organization's number.
        ...(agentId ? { agent_id: agentId } : {}),
        history_days: historyDays,
      },
      { onSuccess: (data) => setSessionId(data.session_id) },
    );
  };

  const reset = () => {
    setSessionId(null);
    start.reset();
  };

  const switchMethod = (next: Method) => {
    setMethod(next);
    reset();
  };

  const failure =
    poll.data?.status === "error"
      ? (poll.data.reason ?? poll.data.error ?? "")
      : undefined;

  const errorMessage =
    failure !== undefined
      ? EXPIRED.includes(failure)
        ? t("La vinculación venció. Empezá de nuevo.")
        : failure || t("Error al vincular. Intentá de nuevo.")
      : start.isError
        ? t("Error al vincular. Intentá de nuevo.")
        : poll.isError
          ? t("No se pudo contactar el puente. Intentá de nuevo.")
          : undefined;

  const started = !!sessionId || start.isPending;
  const pairedPending = live?.status === "pending" && started;

  return (
    <>
      <SectionHeader
        title={reconnect ? t("Volver a conectar") : t("Vincular dispositivo")}
        back={
          reconnect
            ? `/integrations/whatsapp-web/${reconnect}`
            : "/integrations/new"
        }
      />

      <SectionBody>
        <AccountLimitAlert />
        <form>
          <div className="instructions">
            <p>
              {t(
                "Vinculá tu número escaneando un código QR o ingresando un código en tu teléfono, como un dispositivo más de WhatsApp.",
              )}
            </p>
            <p>
              <strong>{t("Importante")}</strong>
            </p>
            <FormError>
              {t(
                "El uso de este método de conexión infringe los términos y condiciones de WhatsApp y tu cuenta podría ser baneada.",
              )}
            </FormError>
          </div>

          {/* Whose number this is - hidden once pairing is under way, and
              settled already for a reconnect */}
          {!reconnect && !pairedPending && !start.isPending && (
            <label>
              <div className="label">{t("Número")}</div>
              <ScopeToggle
                value={scope}
                onChange={setScope}
                isAdmin={isAdmin}
              />
            </label>
          )}

          {/* The phone hears it as the pairing starts */}
          {!pairedPending && !start.isPending && (
            <HistoryToggle value={historyDays} onChange={setHistoryDays} />
          )}

          {/* Method toggle - hidden while a pairing session is in progress */}
          {!pairedPending && !start.isPending && (
            <PillToggle
              value={method}
              onChange={switchMethod}
              options={[
                { value: "qr", label: t("Código QR") },
                { value: "code", label: t("Vincular con número") },
              ]}
            />
          )}

          {errorMessage && <FormError>{errorMessage}</FormError>}

          {/* Phone input (code method, before start) */}
          {method === "code" && !pairedPending && (
            <label>
              <div className="label">{t("Número de teléfono")}</div>
              <input
                type="tel"
                className="text"
                placeholder="+549..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
          )}

          {/* Pairing artifact */}
          {pairedPending && method === "qr" && qrCode && (
            <div className="flex flex-col items-center gap-[12px]">
              <div className="bg-white p-[12px] rounded-[12px] border border-border">
                <QRCodeSVG value={qrCode} size={220} />
              </div>
              <div className="instructions text-center">
                <p>
                  {t(
                    "Abrí WhatsApp → Dispositivos vinculados → Vincular un dispositivo y escaneá el código.",
                  )}
                </p>
              </div>
            </div>
          )}

          {pairedPending && method === "code" && pairingCode && (
            <div className="flex flex-col items-center gap-[12px]">
              <div className="text-[28px] font-mono tracking-[0.3em] bg-accent px-[16px] py-[12px] rounded-[12px]">
                {pairingCode}
              </div>
              <div className="instructions text-center">
                <p>
                  {t(
                    "Abrí WhatsApp → Dispositivos vinculados → Vincular con número de teléfono e ingresá el código.",
                  )}
                </p>
              </div>
            </div>
          )}

          {pairedPending && !qrCode && !pairingCode && (
            <div className="flex items-center gap-[8px] text-muted-foreground">
              <Spinner size={20} />
              {t("Generando...")}
            </div>
          )}

          {/* Waiting indicator, under the QR / pairing code */}
          {pairedPending && (qrCode || pairingCode) && (
            <div className="flex items-center justify-center gap-[8px] text-muted-foreground text-[14px]">
              <Spinner size={16} />
              {t("Esperando vinculación...")}
            </div>
          )}
        </form>
      </SectionBody>

      <SectionFooter>
        {!pairedPending ? (
          <Button
            type="button"
            className="primary bg-[#00ADD8] hover:bg-[#00ADD8]/90 text-white w-full"
            disabled={
              !allowed ||
              !canConnect ||
              (method === "code" && !isValidPhoneNumber(phone))
            }
            disabledReason={
              !canConnect
                ? t("No se pueden conectar más cuentas.")
                : !allowed
                  ? t("Requiere permisos de administrador")
                  : undefined
            }
            loading={start.isPending}
            onClick={beginPairing}
          >
            {method === "qr" ? t("Generar código QR") : t("Obtener código")}
          </Button>
        ) : (
          <Button type="button" className="destructive w-full" onClick={reset}>
            {t("Cancelar")}
          </Button>
        )}
      </SectionFooter>
    </>
  );
}
