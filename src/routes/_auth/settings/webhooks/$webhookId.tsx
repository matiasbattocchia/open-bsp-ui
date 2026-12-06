import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useWebhook,
  useUpdateWebhook,
  useDeleteWebhook,
  useRotateWebhookSecret,
  WEBHOOK_URL_PATTERN,
  type WebhookRow,
  type WebhookUpdate,
} from "@/queries/useWebhooks";
import { Controller, useForm } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import { useCurrentAgent } from "@/queries/useAgents";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import Switch from "@/components/Switch";
import { useState } from "react";
import { Copy, Check } from "lucide-react";

export const Route = createFileRoute("/_auth/settings/webhooks/$webhookId")({
  component: EditWebhook,
});

function EditWebhook() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { webhookId } = Route.useParams();
  const { data: webhook } = useWebhook(webhookId);
  const { data: currentAgent } = useCurrentAgent();
  const isOwner = currentAgent?.role === "owner";
  const updateWebhook = useUpdateWebhook();
  const deleteWebhook = useDeleteWebhook();

  const {
    register,
    handleSubmit,
    control,
    formState: { isValid, isDirty },
  } = useForm<WebhookUpdate>({
    values: webhook && {
      ...webhook,
      // Edited as the token, read from the vault.
      vault: undefined,
      token: webhook.decrypted_vault?.token ?? "",
    },
  });

  return (
    webhook && (
      <>
        <SectionHeader
          title={t("Editar webhook")}
          onDelete={() =>
            deleteWebhook.mutate(webhookId, {
              onSuccess: () =>
                navigate({ to: "..", hash: (prevHash) => prevHash! }),
            })
          }
          deleteDisabled={!isOwner}
          deleteDisabledReason={t("Requiere permisos de propietario")}
          deleteLoading={deleteWebhook.isPending}
        />

        <SectionBody>
          <form
            id="webhook-form"
            onSubmit={handleSubmit((data) =>
              // The health columns are OpenBSP's, and table_name follows tables.
              // The token goes to the vault, when changed.
              updateWebhook.mutate({
                id: webhookId,
                url: data.url,
                tables: data.tables,
                operations: data.operations,
                paused_at: data.paused_at,
                ...(data.token !== (webhook.decrypted_vault?.token ?? "") && {
                  vault: { token: data.token || null },
                }),
              }),
            )}
          >
            <Controller
              control={control}
              name="paused_at"
              render={({ field }) => (
                <label className="flex items-center gap-[12px] cursor-pointer justify-between">
                  <div className="flex flex-col gap-[2px]">
                    <div className="text-foreground">{t("Activo")}</div>
                    <div className="text-muted-foreground text-[14px]">
                      {t(
                        "Pausado, no envía nada. Al reanudarlo, lo que no se pudo enviar en 12 horas no se reenvía.",
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={!field.value}
                    onCheckedChange={(checked) =>
                      field.onChange(checked ? null : new Date().toISOString())
                    }
                    disabled={!isOwner}
                    className="mt-[4px]"
                  />
                </label>
              )}
            />

            <Health webhook={webhook} />

            <label>
              <div className="label">{t("URL")}</div>
              <input
                type="url"
                className="text"
                placeholder={t("https://ejemplo.com/webhook")}
                {...register("url", {
                  required: true,
                  pattern: WEBHOOK_URL_PATTERN,
                })}
              />
            </label>

            <SelectField
              name="tables"
              control={control}
              label={t("Tablas")}
              multiple
              options={[
                { value: "messages", label: t("Mensajes") },
                { value: "conversations", label: t("Conversaciones") },
                { value: "organizations_addresses", label: t("Cuentas") },
                {
                  value: "contacts_addresses",
                  label: t("Direcciones de contacto"),
                },
                { value: "logs", label: t("Registros") },
              ]}
              required
            />

            <SelectField
              name="operations"
              control={control}
              label={t("Operaciones")}
              multiple
              options={[
                { value: "insert", label: t("Insertar") },
                { value: "update", label: t("Actualizar") },
              ]}
            />

            <label>
              <div className="label">{t("Token (opcional)")}</div>
              <input
                className="text"
                type="text"
                placeholder={t("Token de autenticación")}
                {...register("token")}
              />
            </label>

            <SigningSecret webhook={webhook} isOwner={isOwner} />
          </form>
        </SectionBody>

        <SectionFooter>
          <Button
            form="webhook-form"
            type="submit"
            disabled={!isOwner}
            invalid={!isValid || !isDirty}
            loading={updateWebhook.isPending}
            disabledReason={t("Requiere permisos de propietario")}
            className="primary"
          >
            {t("Actualizar")}
          </Button>
        </SectionFooter>
      </>
    )
  );
}

/** How the endpoint has been answering, as the deliverer last saw it. */
function Health({ webhook }: { webhook: WebhookRow }) {
  const { translate: t } = useTranslation();

  const status = webhook.paused_at
    ? `${t("Pausado")} · ${new Date(webhook.paused_at).toLocaleString()}`
    : webhook.failing_since
      ? `${t("Fallando desde")} ${new Date(webhook.failing_since).toLocaleString()}`
      : webhook.last_delivered_at
        ? t("Funcionando")
        : t("Sin entregas todavía");

  return (
    <>
      <label>
        <div className="label">{t("Estado")}</div>
        <div className="text-[16px] text-foreground">{status}</div>
      </label>

      {webhook.last_delivered_at && (
        <label>
          <div className="label">{t("Última entrega")}</div>
          <div className="text-[16px] text-foreground">
            {new Date(webhook.last_delivered_at).toLocaleString()}
          </div>
        </label>
      )}

      {webhook.last_error && (
        <label>
          <div className="label">{t("Último error")}</div>
          <div className="text-[16px] text-foreground break-words">
            {webhook.last_error}
            {webhook.last_failed_at &&
              ` · ${new Date(webhook.last_failed_at).toLocaleString()}`}
          </div>
        </label>
      )}
    </>
  );
}

/** The secret that signs every delivery, to copy into the endpoint, and its
 * rotation. */
function SigningSecret({
  webhook,
  isOwner,
}: {
  webhook: WebhookRow;
  isOwner: boolean;
}) {
  const { translate: t } = useTranslation();
  const rotate = useRotateWebhookSecret();
  const [copied, setCopied] = useState(false);
  const secret = webhook.decrypted_vault?.signing_secret ?? "";

  function copySecret() {
    navigator.clipboard
      .writeText(secret)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(console.error);
  }

  return (
    <label>
      <div className="label">{t("Secreto de firma")}</div>
      <div className="flex items-center gap-2">
        <input type="text" className="text font-mono" readOnly value={secret} />
        <button
          type="button"
          className="p-[8px] hover:bg-muted rounded-full shrink-0"
          title={t("Copiar secreto")}
          onClick={copySecret}
        >
          {copied ? (
            <Check className="w-[20px] h-[20px] text-primary" />
          ) : (
            <Copy className="w-[20px] h-[20px] text-muted-foreground" />
          )}
        </button>
        <Button
          type="button"
          className="shrink-0"
          disabled={!isOwner}
          disabledReason={t("Requiere permisos de propietario")}
          loading={rotate.isPending}
          confirm={t("¿Rotar?")}
          onClick={() => rotate.mutate(webhook.id)}
        >
          {t("Rotar")}
        </Button>
      </div>
      <div className="text-muted-foreground text-[14px] mt-[4px]">
        {t(
          "Firma cada entrega (Standard Webhooks), para que tu endpoint compruebe que viene de OpenBSP. Al rotarlo, el anterior sigue firmando 24 horas.",
        )}
        {webhook.decrypted_vault?.previous_signing_secret &&
          webhook.signing_secret_rotated_at &&
          Date.now() - Date.parse(webhook.signing_secret_rotated_at) <
            24 * 60 * 60 * 1000 &&
          ` ${t("Rotado")}: ${new Date(webhook.signing_secret_rotated_at).toLocaleString()}`}
      </div>
    </label>
  );
}
