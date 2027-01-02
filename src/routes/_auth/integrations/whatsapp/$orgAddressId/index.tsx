import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useAccountDelete } from "@/hooks/useAccountDelete";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useOrganizationAddress } from "@/queries/useOrganizationsAddresses";
import { useWhatsAppDisconnect } from "@/queries/useWhatsAppSignup";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import { formatPhoneNumber } from "@/utils/FormatUtils";
import type {
  WhatsAppBusinessProfile,
  WhatsAppOrganizationAddressExtra,
} from "@/supabase/client";
import Button from "@/components/Button";
import SectionFooter from "@/components/SectionFooter";
import SectionItem from "@/components/SectionItem";
import WhatsAppIntegration from "@/components/WhatsAppIntegration";
import CopyButton from "@/components/CopyButton";
import AccountLimitAlert from "@/components/usage/AccountLimitAlert";
import { AccountPicture } from "@/components/AccountAvatar";
import { useCanConnectAccount } from "@/queries/useBilling";
import { LayoutTemplate } from "lucide-react";
import {
  activeIssue,
  ConnectionIssueCard,
  holdsPlace,
  isHeldByMeta,
  MetaReview,
  metaBillingUrl,
  statusLabel,
} from "@/components/ConnectionIssue";

export const Route = createFileRoute(
  "/_auth/integrations/whatsapp/$orgAddressId/",
)({
  component: WhatsAppDetails,
});

function WhatsAppDetails() {
  const { orgAddressId } = Route.useParams();
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: integration } = useOrganizationAddress(orgAddressId);
  const disconnect = useWhatsAppDisconnect();
  const { data: agent } = useCurrentAgent();
  // The account's name, typed back to delete it: its verified name, else its
  // id.
  const accountDelete = useAccountDelete(
    integration,
    (integration?.extra as { verified_name?: string } | null)?.verified_name ||
      integration?.address ||
      "",
  );
  const canConnect = useCanConnectAccount();
  const [showAdvanced, setShowAdvanced] = useState<boolean>();

  if (!integration) return;

  // Admin+, or the member whose own account this is: a user-scoped address
  // carries their agent_id, the organization's carries none.
  const canManage =
    ["admin", "owner"].includes(agent?.role || "") ||
    (!!integration.agent_id && integration.agent_id === agent?.id);

  const extra = integration.extra as
    | WhatsAppOrganizationAddressExtra
    | undefined;
  const profile = extra?.profile as WhatsAppBusinessProfile | undefined;
  const flowType = extra?.flow_type;
  const isCoexistence = flowType === "existing_phone_number";
  const isConnected = integration.status === "connected";
  const issue = activeIssue(integration);
  // Meta holds it: the signup would be refused, a review at Meta is the way.
  const held = isHeldByMeta(integration);
  // A dead token keeps the account connected, and a signup replaces it.
  const needsSignup = !isConnected || issue?.reason === "expired";
  // Open while an override is set: messages then go past OpenBSP.
  const advanced =
    showAdvanced ?? !!(extra?.callback_url || extra?.verify_token);

  const flowTypeLabels: Record<string, string> = {
    new_phone_number: t("Nuevo número de WhatsApp"),
    existing_phone_number: t("Cuenta de WhatsApp Business existente"),
    only_waba: t("Solo WABA"),
  };

  const handleDisconnect = () => {
    disconnect.mutate({ phone_number_id: integration.address });
  };

  return (
    <>
      <SectionHeader
        title={extra?.verified_name || t("Cuenta de WhatsApp")}
        back="/integrations"
        {...accountDelete}
      />

      <SectionBody>
        <AccountPicture row={integration} />
        {/* What Meta did; the footer reconnects, or says where to appeal */}
        {issue && (
          <div className="mb-[12px]">
            <ConnectionIssueCard row={integration} />
          </div>
        )}
        {/* Connecting again takes a place under the cap, which counts
            connected accounts with a live token. */}
        {!holdsPlace(integration) && !held && <AccountLimitAlert />}
        {/* Set apart from the form by its field gap. Templates live at Meta,
            reached with the account's token: none while disconnected or
            while the token is dead. */}
        <div className="mb-[20px]">
          <SectionItem
            className="bg-accent"
            title={t("Plantillas de mensajes")}
            aside={
              <div className="p-[8px]">
                <LayoutTemplate className="w-[24px] h-[24px] text-muted-foreground" />
              </div>
            }
            disabled={needsSignup}
            disabledReason={t("La cuenta está desconectada")}
            onClick={() =>
              navigate({
                to: "/integrations/whatsapp/$orgAddressId/templates",
                params: { orgAddressId },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        </div>
        <form>
          <label>
            <div className="label">{t("Nombre verificado")}</div>
            <input
              type="text"
              className="text"
              value={extra?.verified_name || t("Sin nombre")}
              readOnly
            />
          </label>

          {profile?.about && (
            <label>
              <div className="label">{t("Acerca de")}</div>
              <textarea className="text" value={profile?.about} readOnly />
            </label>
          )}

          {profile?.description && (
            <label>
              <div className="label">{t("Descripción")}</div>
              <textarea
                className="text"
                value={profile?.description}
                readOnly
              />
            </label>
          )}

          <label>
            <div className="label">{t("Número de teléfono")}</div>
            <input
              type="tel"
              className="text"
              value={formatPhoneNumber(extra?.phone_number || "")}
              readOnly
            />
          </label>

          <label>
            <div className="label">{t("Tipo de integración")}</div>
            <input
              type="text"
              className="text"
              value={flowType ? flowTypeLabels[flowType] || flowType : ""}
              readOnly
            />
          </label>

          <label>
            <div className="label">{t("ID de número")}</div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                className="text"
                value={integration.address}
                readOnly
              />
              <CopyButton value={integration.address} />
            </div>
          </label>

          <label>
            <div className="label">{t("ID de WABA")}</div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                className="text"
                value={extra?.waba_id ?? ""}
                readOnly
              />
              {extra?.waba_id && <CopyButton value={extra.waba_id} />}
            </div>
          </label>

          {/* Meta charges templates to the WhatsApp Business account, and
              OpenBSP can't read whether it has a payment method: said up
              front, before a refusal says it (the payment issue). */}
          <label>
            <div className="label">{t("Facturación")}</div>
            <p>
              {t(
                "Meta cobra las plantillas a la cuenta de WhatsApp Business: sin un método de pago no se envían.",
              )}{" "}
              <a href={metaBillingUrl(extra)} target="_blank" rel="noreferrer">
                {t("Método de pago en Meta")}
              </a>
            </p>
          </label>

          <label>
            <div className="label">{t("Estado")}</div>
            <input
              type="text"
              className="text capitalize"
              value={statusLabel(integration, t)}
              readOnly
            />
          </label>

          {integration.decrypted_vault?.access_token && (
            <label>
              <div className="label">{t("Token de acceso de WABA")}</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  className="text"
                  value={integration.decrypted_vault.access_token}
                  readOnly
                />
                <CopyButton value={integration.decrypted_vault.access_token} />
              </div>
            </label>
          )}

          <button
            type="button"
            className="link self-start"
            onClick={() => setShowAdvanced(!advanced)}
          >
            {advanced
              ? t("Ocultar opciones avanzadas")
              : t("Opciones avanzadas")}
          </button>

          {advanced && (
            <>
              <div className="instructions">
                <p>
                  {t(
                    "Sobrescribir la URL de callback es útil para evadir OpenBSP y recibir los webhooks crudos en el endpoint que indiques. OpenBSP seguirá recibiendo los eventos de cuenta y plantillas (no se pueden redirigir), pero no recibirá los mensajes.",
                  )}
                </p>
              </div>

              <label>
                <div className="label">{t("URL de callback")}</div>
                <input
                  type="text"
                  className="text"
                  value={extra?.callback_url || ""}
                  placeholder={t("Sin sobrescribir")}
                  readOnly
                />
              </label>

              <label>
                <div className="label">{t("Token de verificación")}</div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    className="text"
                    value={extra?.verify_token || ""}
                    placeholder={t("Sin sobrescribir")}
                    readOnly
                  />
                  {extra?.verify_token && (
                    <CopyButton value={extra.verify_token} />
                  )}
                </div>
              </label>
            </>
          )}
        </form>
      </SectionBody>

      {/* A dead token can't disconnect (Meta refuses it), nor needs to: it
          has given its place back, and reconnecting is what it asks for. */}
      {holdsPlace(integration) && (
        <SectionFooter>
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
          {/* Meta lets only the business take a coexistence number off the
              platform: OpenBSP stops listening, and the app shows it
              connected until the business disconnects it there. */}
          {isCoexistence && (
            <p className="hint">
              {t(
                "La aplicación WhatsApp Business sigue mostrando OpenBSP hasta que lo desconectes en Ajustes > Cuenta > Aplicaciones y servicios comerciales.",
              )}
            </p>
          )}
        </SectionFooter>
      )}

      {/* Connecting again is Embedded Signup again: Meta hands over a fresh
          token, and the account keeps its owner and webhook overrides. */}
      {(held ||
        issue?.reason === "restricted" ||
        issue?.reason === "locked") && (
        <SectionFooter>
          <div className="instructions">
            <MetaReview />
          </div>
        </SectionFooter>
      )}

      {needsSignup && !held && (
        <SectionFooter>
          <WhatsAppIntegration
            label={t("Volver a conectar")}
            className="primary"
            allowed={canManage}
            canConnect={canConnect}
            signupOptions={{
              callback_url: extra?.callback_url ?? undefined,
              verify_token: extra?.verify_token ?? undefined,
              agent_id: integration.agent_id ?? undefined,
              history_days: extra?.history_days,
            }}
            onSuccess={(phone_number_id) =>
              navigate({
                to: "/integrations/whatsapp/$orgAddressId",
                params: { orgAddressId: phone_number_id || orgAddressId },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        </SectionFooter>
      )}
    </>
  );
}
