import { createFileRoute } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useAccountDelete } from "@/hooks/useAccountDelete";
import CopyButton from "@/components/CopyButton";
import SectionBody from "@/components/SectionBody";
import Button from "@/components/Button";
import SectionFooter from "@/components/SectionFooter";
import AccountLimitAlert from "@/components/usage/AccountLimitAlert";
import { AccountPicture } from "@/components/AccountAvatar";
import { useInstagramConnect } from "@/hooks/useInstagramConnect";
import { useCanConnectAccount } from "@/queries/useBilling";
import {
  activeIssue,
  ConnectionIssueCard,
  holdsPlace,
  isWorking,
} from "@/components/ConnectionIssue";
import { useTranslation } from "@/hooks/useTranslation";
import { useOrganizationAddress } from "@/queries/useOrganizationsAddresses";
import { useInstagramDisconnect } from "@/queries/useInstagramSignup";
import { useCurrentAgent } from "@/queries/useAgents";
import type { InstagramOrganizationAddressExtra } from "@/supabase/client";
import FormError from "@/components/FormError";
import NewScopesCard from "@/components/NewScopesCard";
import { declinedScopes, features, newScopes } from "@/utils/scopes";

export const Route = createFileRoute(
  "/_auth/integrations/instagram/$orgAddressId/",
)({
  component: InstagramAddressDetail,
});

function InstagramAddressDetail() {
  const { translate: t } = useTranslation();
  const { orgAddressId } = Route.useParams();
  const { data: integration } = useOrganizationAddress(orgAddressId);
  const disconnect = useInstagramDisconnect();
  const { data: agent } = useCurrentAgent();
  // The account's name, typed back to delete it, as the header shows it.
  const username = (integration?.extra as { username?: string } | null)
    ?.username;
  const accountDelete = useAccountDelete(
    integration,
    username ? `@${username}` : (integration?.address ?? ""),
  );
  const reconnect = useInstagramConnect();
  const canConnect = useCanConnectAccount();

  if (!integration) return;

  // Admin+, or the member whose own account this is: a user-scoped address
  // carries their agent_id, the organization's carries none.
  const canManage =
    ["admin", "owner"].includes(agent?.role || "") ||
    (!!integration.agent_id && integration.agent_id === agent?.id);
  const extra = integration.extra as
    | InstagramOrganizationAddressExtra
    | undefined;

  const handleDisconnect = () => {
    disconnect.mutate({ ig_user_id: integration.address });
  };

  return (
    <>
      <SectionHeader
        back="/integrations"
        title={
          extra?.username
            ? `@${extra.username}`
            : extra?.name || t("Cuenta de Instagram")
        }
        {...accountDelete}
      />

      <SectionBody>
        <AccountPicture row={integration} />
        {/* What Instagram did; the footer reconnects */}
        {activeIssue(integration) && (
          <div className="mb-[12px]">
            <ConnectionIssueCard row={integration} />
          </div>
        )}
        {/* What OpenBSP asks for since it connected, on an account that
            works: a broken one is asked to connect again already, which
            grants these too. The footer reconnects. */}
        {isWorking(integration) && newScopes(integration).length > 0 && (
          <div className="mb-[12px]">
            <NewScopesCard row={integration} />
          </div>
        )}
        {/* Connecting again takes a place under the cap, which counts
            connected accounts with a live token. */}
        {!holdsPlace(integration) && <AccountLimitAlert />}
        <form>
          {extra?.name && (
            <label>
              <div className="label">{t("Nombre")}</div>
              <input type="text" className="text" value={extra.name} readOnly />
            </label>
          )}

          <label>
            <div className="label">{t("Usuario")}</div>
            <input
              type="text"
              className="text"
              value={extra?.username ? `@${extra.username}` : ""}
              readOnly
            />
          </label>

          {extra?.biography && (
            <label>
              <div className="label">{t("Biografía")}</div>
              <textarea className="text" value={extra?.biography} readOnly />
            </label>
          )}

          <label>
            <div className="label">{t("ID de cuenta")}</div>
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

          {extra?.token_expires_at && (
            <label>
              <div className="label">{t("El acceso expira")}</div>
              <input
                type="text"
                className="text"
                value={new Date(extra.token_expires_at).toLocaleString()}
                readOnly
              />
            </label>
          )}

          <label>
            <div className="label">{t("Estado")}</div>
            <input
              type="text"
              className="text capitalize"
              value={
                isWorking(integration) ? t("Conectado") : t("Desconectado")
              }
              readOnly
            />
          </label>

          {/* What the owner chose not to give: nothing asks for it again. */}
          {declinedScopes(integration).length > 0 && (
            <label>
              <div className="label">{t("Permisos no otorgados")}</div>
              <input
                type="text"
                className="text"
                value={features(declinedScopes(integration), t).join(", ")}
                readOnly
              />
            </label>
          )}

          {reconnect.error && (
            <FormError>
              {t("No se pudo conectar la cuenta de Instagram.")}
            </FormError>
          )}
        </form>
      </SectionBody>

      <SectionFooter>
        {/* Connecting again is Instagram's login again, for the same
            owner: a fresh token for a dead one, or the account back after a
            disconnect. Either takes a place under the cap again. A dead token
            has given its place back already: there is nothing to disconnect.
            A working account connects again for the permissions OpenBSP asks
            for since, in the place it holds. */}
        {(!isWorking(integration) || newScopes(integration).length > 0) && (
          <Button
            type="button"
            className="primary"
            onClick={() => reconnect.connect(integration.agent_id ?? undefined)}
            disabled={!canManage || (!holdsPlace(integration) && !canConnect)}
            disabledReason={
              !holdsPlace(integration) && !canConnect
                ? t("No se pueden conectar más cuentas.")
                : t("Requiere permisos de administrador")
            }
            loading={reconnect.loading}
          >
            {t("Volver a conectar")}
          </Button>
        )}
        {holdsPlace(integration) && (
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
