import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import SectionFooter from "@/components/SectionFooter";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useCreateWebhook,
  WEBHOOK_URL_PATTERN,
  type WebhookForm,
  type WebhookInsert,
} from "@/queries/useWebhooks";
import { useCurrentAgent } from "@/queries/useAgents";
import { useForm } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";

export const Route = createFileRoute("/_auth/settings/webhooks/new")({
  component: AddWebhook,
});

function AddWebhook() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const createWebhook = useCreateWebhook();
  const { data: currentAgent } = useCurrentAgent();
  const isOwner = currentAgent?.role === "owner";

  const {
    register,
    handleSubmit,
    control,
    formState: { isValid, isDirty },
  } = useForm<WebhookForm<WebhookInsert>>({
    defaultValues: {
      operations: ["insert", "update"],
      tables: ["messages"],
    },
  });

  return (
    <>
      <SectionHeader title={t("Agregar webhook")} />

      <SectionBody>
        <form
          id="create-webhook-form"
          onSubmit={handleSubmit(({ token, ...data }) =>
            // The token goes to the vault.
            createWebhook.mutate(token ? { ...data, vault: { token } } : data, {
              onSuccess: (webhook) =>
                navigate({
                  to: `/settings/webhooks/${webhook!.id}`,
                  hash: (prevHash) => prevHash!,
                }),
            }),
          )}
        >
          <fieldset disabled={!isOwner} className="contents">
            <div className="instructions">
              <p>
                {t(
                  "Los webhooks notifican a tu servidor cuando ocurren eventos. Selecciona las tablas y operaciones que quieres monitorear. Una organización tiene hasta 3 webhooks.",
                )}
              </p>
            </div>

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
          </fieldset>
        </form>
      </SectionBody>

      <SectionFooter>
        <Button
          form="create-webhook-form"
          type="submit"
          disabled={!isOwner}
          invalid={!isValid || !isDirty}
          loading={createWebhook.isPending}
          disabledReason={t("Requiere permisos de propietario")}
          className="primary"
        >
          {t("Crear")}
        </Button>
      </SectionFooter>
    </>
  );
}
