import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import Button from "@/components/Button";
import Spinner from "@/components/Spinner";
import FieldError from "@/components/FieldError";
import FormError from "@/components/FormError";
import HistoryToggle, {
  DEFAULT_HISTORY_DAYS,
} from "@/components/HistoryToggle";
import PillToggle from "@/components/PillToggle";
import ScopeToggle from "@/components/ScopeToggle";
import AccountLimitAlert from "@/components/usage/AccountLimitAlert";
import { useConnectionScope } from "@/hooks/useConnectionScope";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import { useCanConnectAccount } from "@/queries/useBilling";
import {
  type BridgeRefusal,
  type PairingStep,
  usePairing,
  usePairingStep,
  useStartPairing,
} from "@/queries/useBridge";
import { useOrganizationAddress } from "@/queries/useOrganizationsAddresses";
import type { TelegramOrganizationAddressExtra } from "@/supabase/client";
import { formatPhoneNumber, isValidPhoneNumber } from "@/utils/FormatUtils";

export const Route = createFileRoute("/_auth/integrations/telegram/new")({
  // `reconnect` names a disconnected account to pair again, for the owner it
  // had: no scope to choose.
  validateSearch: (search): { reconnect?: string } => ({
    // An address of digits alone, which the URL reads as a number.
    reconnect:
      typeof search.reconnect === "string" ||
      typeof search.reconnect === "number"
        ? String(search.reconnect)
        : undefined,
  }),
  component: TelegramNew,
});

type Method = "qr" | "phone";
type Translate = (s: string) => string;

/**
 * What a pairing that ended without the account, or a step Telegram did not
 * take, says to do: by the bridge's reason or code for it.
 */
function whatWentWrong(reason: string | undefined, t: Translate) {
  switch (reason) {
    case "code_invalid":
      return t("El código no es correcto.");
    case "password_invalid":
      return t("La contraseña no es correcta.");
    case "phone_invalid":
      return t("Número inválido");
    case "timeout":
    case "code_expired":
    case "unknown_pairing":
      return t("La vinculación venció. Empezá de nuevo.");
    case "flood":
    case "rate_limited":
      return t("Se pidieron demasiados códigos. Intentá de nuevo más tarde.");
    case "banned":
      return t("Telegram bloqueó la cuenta.");
    case "email_code_unsupported":
    case "email_setup_required":
    case "payment_required":
    case "code_type_unsupported":
      return t(
        "Telegram no puede mandar el código de esta cuenta. Vinculala con el código QR.",
      );
    default:
      return t("Error al vincular. Intentá de nuevo.");
  }
}

function TelegramNew() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { reconnect } = Route.useSearch();
  const { data: previous } = useOrganizationAddress(reconnect);
  const { data: agent } = useCurrentAgent();
  const connectionScope = useConnectionScope();
  const { scope, setScope, isAdmin } = connectionScope;
  const canConnect = useCanConnectAccount();

  // A reconnect keeps the account's owner, which the member may manage when it
  // is theirs, and an admin always.
  const agentId = reconnect
    ? (previous?.agent_id ?? undefined)
    : connectionScope.agentId;
  const allowed = reconnect
    ? isAdmin || (!!previous?.agent_id && previous.agent_id === agent?.id)
    : connectionScope.allowed;

  // The number of the account connected again, until another is written.
  const previousPhone = (
    previous?.extra as TelegramOrganizationAddressExtra | null | undefined
  )?.phone_number;

  const [method, setMethod] = useState<Method>("qr");
  const [written, setWritten] = useState<string | null>(null);
  const phone = written ?? (previousPhone ? `+${previousPhone}` : "");
  const [historyDays, setHistoryDays] = useState(DEFAULT_HISTORY_DAYS);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);

  const start = useStartPairing("telegram");
  const poll = usePairing("telegram", sessionId);
  const step = usePairingStep("telegram", sessionId);

  // Latest pairing state: polled value once available, else the start response.
  const pairing = sessionId ? (poll.data ?? start.data) : undefined;
  const status = pairing?.status;
  const waiting =
    status === "pending" ||
    status === "needs_code" ||
    status === "needs_password";

  // Paired, the account's row follows within moments; hand off.
  const pairedAddress = status === "paired" ? pairing?.address : undefined;
  useEffect(() => {
    if (pairedAddress) {
      void navigate({
        to: "/integrations/telegram/$orgAddressId",
        params: { orgAddressId: pairedAddress },
        hash: (prevHash) => prevHash!,
      });
    }
  }, [pairedAddress, navigate]);

  const reset = () => {
    setSessionId(null);
    setCode("");
    setPassword("");
    start.reset();
    step.reset();
  };

  const beginPairing = () => {
    reset();
    start.mutate(
      {
        ...(method === "phone" ? { phone_number: phone } : {}),
        // Absent pairs the organization's account.
        ...(agentId ? { agent_id: agentId } : {}),
        history_days: historyDays,
      },
      { onSuccess: (data) => setSessionId(data.session_id) },
    );
  };

  const send = (next: PairingStep) => step.mutate(next);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step.isPending) return;
    if (status === "needs_code" && code.trim()) send({ code: code.trim() });
    if (status === "needs_password" && password) send({ password });
  };

  const errorMessage =
    status === "error"
      ? whatWentWrong(pairing?.reason, t)
      : start.isError
        ? t("Error al vincular. Intentá de nuevo.")
        : poll.isError && !poll.data
          ? t("No se pudo contactar el puente. Intentá de nuevo.")
          : undefined;

  const stepError = step.error
    ? whatWentWrong((step.error.cause as BridgeRefusal | undefined)?.code, t)
    : undefined;

  const choosing = !waiting && !start.isPending && status !== "paired";

  return (
    <>
      <SectionHeader
        title={reconnect ? t("Volver a conectar") : t("Vincular dispositivo")}
        back={
          reconnect
            ? `/integrations/telegram/${reconnect}`
            : "/integrations/new"
        }
      />

      <SectionBody>
        <AccountLimitAlert />
        <form id="telegram-pairing" onSubmit={submit}>
          {choosing && (
            <div className="instructions">
              <p>
                {t("Vinculá tu cuenta como un dispositivo más de Telegram.")}
              </p>
              <p>
                <strong>{t("Importante")}</strong>
              </p>
              <FormError>
                {t(
                  "Telegram puede bloquear para siempre las cuentas que mandan spam o mensajes masivos.",
                )}
              </FormError>
            </div>
          )}

          {/* Whose account this is, settled already for a reconnect */}
          {!reconnect && choosing && (
            <label>
              <div className="label">{t("Cuenta")}</div>
              <ScopeToggle
                value={scope}
                onChange={setScope}
                isAdmin={isAdmin}
                feminine
              />
            </label>
          )}

          {choosing && (
            <HistoryToggle value={historyDays} onChange={setHistoryDays} />
          )}

          {choosing && (
            <PillToggle
              value={method}
              onChange={(next) => {
                setMethod(next);
                reset();
              }}
              options={[
                { value: "qr", label: t("Código QR") },
                { value: "phone", label: t("Vincular con número") },
              ]}
            />
          )}

          {errorMessage && <FormError>{errorMessage}</FormError>}

          {method === "phone" && choosing && (
            <label>
              <div className="label">{t("Número de teléfono")}</div>
              <input
                type="tel"
                className="text"
                placeholder="+549..."
                value={phone}
                onChange={(e) => setWritten(e.target.value)}
              />
            </label>
          )}

          {status === "pending" && pairing?.qr_code && (
            <div className="flex flex-col items-center gap-[12px]">
              <div className="bg-white p-[12px] rounded-[12px] border border-border">
                <QRCodeSVG value={pairing.qr_code} size={220} />
              </div>
              <div className="instructions text-center">
                <p>
                  {t(
                    "Abrí Telegram → Ajustes → Dispositivos → Vincular un dispositivo y escaneá el código.",
                  )}
                </p>
              </div>
              <div className="flex items-center justify-center gap-[8px] text-muted-foreground text-[14px]">
                <Spinner size={16} />
                {t("Esperando vinculación...")}
              </div>
            </div>
          )}

          {(start.isPending ||
            (status === "pending" && !pairing?.qr_code) ||
            status === "paired") && (
            <div className="flex items-center gap-[8px] text-muted-foreground">
              <Spinner size={20} />
              {status === "paired"
                ? t("Esperando vinculación...")
                : t("Generando...")}
            </div>
          )}

          {status === "needs_code" && (
            <>
              <div className="instructions">
                <p>
                  <strong>{formatPhoneNumber(phone.replace(/\D/g, ""))}</strong>
                </p>
                <p>
                  {pairing?.code?.type === "app"
                    ? t(
                        "Telegram te mandó un código en un mensaje, en la app donde ya tenés la cuenta abierta.",
                      )
                    : t("Telegram te mandó un código por SMS o por llamada.")}
                </p>
              </div>
              <label>
                <div className="label">{t("Código")}</div>
                <input
                  type="text"
                  // By SMS it may be words, which come with no length.
                  inputMode={pairing?.code?.length ? "numeric" : "text"}
                  autoComplete="one-time-code"
                  autoFocus
                  className="text"
                  maxLength={pairing?.code?.length}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <FieldError error={stepError} />
              </label>
              {pairing?.code?.next_type && (
                <button
                  type="button"
                  className="chip"
                  disabled={step.isPending}
                  onClick={() => {
                    setCode("");
                    send({ resend: true });
                  }}
                >
                  {t("Mandar el código de otra forma")}
                </button>
              )}
            </>
          )}

          {status === "needs_password" && (
            <>
              <div className="instructions">
                <p>
                  {t(
                    "La cuenta tiene verificación en dos pasos. Ingresá su contraseña de Telegram.",
                  )}
                </p>
              </div>
              <label>
                <div className="label">{t("Contraseña")}</div>
                <input
                  type="password"
                  // Another service's: the browser must not offer OpenBSP's.
                  autoComplete="off"
                  autoFocus
                  className="text"
                  // The hint its owner left, where Telegram's app shows it.
                  placeholder={pairing?.password_hint}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {stepError ? (
                  <FieldError error={stepError} />
                ) : (
                  <p className="hint">
                    {t("Se usa para esta conexión y no se guarda.")}
                  </p>
                )}
              </label>
            </>
          )}
        </form>
      </SectionBody>

      <SectionFooter>
        {(status === "needs_code" || status === "needs_password") && (
          <Button
            type="submit"
            form="telegram-pairing"
            className="primary"
            disabled={status === "needs_code" ? !code.trim() : !password}
            loading={step.isPending}
          >
            {t("Continuar")}
          </Button>
        )}
        {waiting ? (
          <Button type="button" className="destructive" onClick={reset}>
            {t("Cancelar")}
          </Button>
        ) : (
          <Button
            type="button"
            className="primary"
            disabled={
              !allowed ||
              !canConnect ||
              status === "paired" ||
              (method === "phone" && (!phone || !isValidPhoneNumber(phone)))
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
        )}
      </SectionFooter>
    </>
  );
}
