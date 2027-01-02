import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAgent,
  useDeleteAgent,
  useUpdateAgent,
  useCurrentAgent,
} from "@/queries/useAgents";
import { useForm, useWatch } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import useBoundStore from "@/stores/useBoundStore";
import { type AIAgentRow, type AIAgentUpdate } from "@/supabase/client";
import { openLocalDirect } from "@/utils/ConversationUtils";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import SectionFooter from "@/components/SectionFooter";
import { protocols, protocolLabels, apiKeyInstructions } from "./new";
import { useCreditModels } from "@/queries/useBilling";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import TextAreaField from "@/components/TextAreaField";
import SectionField from "@/components/SectionField";
import ToolsSection from "@/components/ToolsSection";
import { AgentIssueCard, agentIssue } from "@/components/AgentIssue";
import ApiKeyWarning from "@/components/ApiKeyWarning";
import FormError from "@/components/FormError";
import { agentRefusal, secretsApart, withSecrets } from "@/utils/AgentUtils";

export const Route = createFileRoute("/_auth/agents/$agentId")({
  component: AgentDetail,
});

function AgentDetail() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { agentId } = Route.useParams();
  const { data: agent } = useAgent<AIAgentRow>(agentId);
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = ["admin", "owner"].includes(currentAgent?.role || "");
  const deleteAgent = useDeleteAgent();
  const updateAgent = useUpdateAgent();
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const [provider, setProvider] = useState<keyof typeof protocols>("openai");
  const { data: creditModels } = useCreditModels("agents");

  const localAddress = useOrganizationsAddresses().data?.find(
    (address) => address.service === "local",
  );

  // The form edits the secrets in their places in extra; they are kept in
  // the agent's vault. The provider agent-client gives one that names none is
  // the form's, so what is saved beside it (a key, a model) is that provider's.
  const normalizedAgent = useMemo(() => {
    if (!agent) return undefined;
    const { api_url, model, protocol } = agent.extra ?? {};
    const onOpenAI = model || agent.vault?.api_key || protocol === "responses";
    return {
      ...agent,
      extra: {
        ...withSecrets(agent.extra, agent.decrypted_vault),
        api_url: api_url || (onOpenAI ? "openai" : "anthropic"),
      },
    };
  }, [agent]);

  useEffect(() => {
    if (!normalizedAgent) return;
    const { api_url } = normalizedAgent.extra;
    const isKnown = ["openai", "anthropic", "groq", "google"].includes(api_url);
    setProvider(isKnown ? api_url : "custom");
  }, [normalizedAgent]);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { isDirty, isValid },
  } = useForm<AIAgentUpdate>({ values: normalizedAgent });

  const model = useWatch({ control, name: "extra.model" });
  const apiKey = useWatch({ control, name: "extra.api_key" });

  const handleChat = async () => {
    if (!activeOrgId || !localAddress || !currentAgent) return;

    // A local DM with the AI agent: a direct is DEFINED by its roster, so the
    // address IS the participant list — no per-conversation agent override
    // exists any more. Which also means there is only ever ONE of these, so
    // this opens the room rather than starting a new one.
    const convId = await openLocalDirect({
      organization_id: activeOrgId,
      organization_address: localAddress.address,
      roster: [currentAgent.id, agentId],
      name: agent?.name,
    });

    void navigate({ hash: convId });
  };

  return (
    agent && (
      <>
        <SectionHeader
          title={agent.name}
          onDelete={() => {
            deleteAgent.mutate(agentId, {
              onSuccess: () =>
                navigate({ to: "..", hash: (prevHash) => prevHash! }),
            });
          }}
          deleteDisabled={!isAdmin}
          deleteDisabledReason={t("Requiere permisos de administrador")}
          deleteLoading={deleteAgent.isPending}
        />

        <SectionBody>
          {agentIssue(agent) && (
            <div className="mb-[12px]">
              <AgentIssueCard agent={agent} />
            </div>
          )}
          <form
            id="agent-form"
            onSubmit={handleSubmit((data) =>
              updateAgent.mutate({
                ...data,
                ...secretsApart(data.extra, agent.vault),
              }),
            )}
          >
            {/* Root view fields */}
            <label>
              <div className="label">{t("Nombre")}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Nombre del agente")}
                {...register("name", { required: true })}
              />
            </label>

            <SelectField
              name="extra.mode"
              control={control}
              label={t("Estado")}
              options={[
                { value: "active", label: t("Activo") },
                { value: "inactive", label: t("Inactivo") },
              ]}
            />

            <div className="border-t border-border" />

            <TextAreaField
              name="extra.instructions"
              control={control}
              label={t("Instrucciones")}
              help={t(
                "Puedes indicarle al agente cuándo no responder, por ejemplo, si no sabe la respuesta. El chat mostrará que eligió no hacerlo.",
              )}
              placeholder={t("Eres un asistente útil...")}
            />

            {/* Tools Section */}
            <ToolsSection
              control={control}
              register={register}
              setValue={setValue}
            />

            {/* AI Section */}
            <SectionField
              label={t("Modelo de IA")}
              description={model || t("Ninguno")}
            >
              <SelectField
                value={provider}
                modalClassName="bottom-0"
                onChange={(val) => {
                  setProvider(val);
                  setValue("extra.model", creditModels?.[val]?.[0] || "");

                  const availableProtocols =
                    protocols[val as keyof typeof protocols];
                  setValue("extra.protocol", availableProtocols[0]);

                  setValue("extra.api_url", val === "custom" ? "" : val, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                }}
                label={t("Proveedor")}
                options={[
                  { value: "openai", label: "OpenAI" },
                  { value: "anthropic", label: "Anthropic" },
                  { value: "groq", label: "Groq" },
                  { value: "google", label: "Google" },
                  { value: "custom", label: t("Personalizado") },
                ]}
              />

              <SelectField
                name="extra.protocol"
                control={control}
                modalClassName="bottom-0"
                label={t("Protocolo")}
                options={(
                  protocols[provider as keyof typeof protocols] || []
                ).map((p) => ({
                  value: p,
                  label: protocolLabels[p] || p,
                }))}
              />

              {provider === "custom" && (
                <label>
                  <div className="label">{t("API URL")}</div>
                  <input
                    type="url"
                    className="text"
                    placeholder="https://api.example.com/v1"
                    {...register("extra.api_url", { required: true })}
                  />
                </label>
              )}

              <label>
                <div className="label">{t("Clave API")}</div>
                <input
                  type="text"
                  className="text"
                  placeholder={t("Clave API del proveedor")}
                  {...register("extra.api_key")}
                />
                <ApiKeyWarning provider={provider} apiKey={apiKey} />
                {provider !== "custom" && apiKeyInstructions[provider] && (
                  <div className="hint">
                    <p>
                      {t(
                        "Usar una clave API propia no consume créditos locales y permite usar cualquier modelo.",
                      )}
                    </p>
                    <p>
                      <strong>
                        {apiKeyInstructions[provider].free
                          ? t("Obtené una clave gratuita:")
                          : t("Obtené una clave:")}
                      </strong>{" "}
                      <a
                        href={apiKeyInstructions[provider].url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {apiKeyInstructions[provider].label}
                      </a>
                      {" > "}
                      {apiKeyInstructions[provider].steps}
                    </p>
                  </div>
                )}

                {provider === "custom" && (
                  <div className="hint">
                    <p>
                      {t(
                        "Se envían los siguientes encabezados HTTP con cada solicitud:",
                      )}
                    </p>
                    <ul>
                      <li>
                        <code>organization-id</code>
                      </li>
                      <li>
                        <code>organization-address</code>
                      </li>
                      <li>
                        <code>conversation-id</code>
                      </li>
                      <li>
                        <code>agent-id</code>
                      </li>
                      <li>
                        <code>contact-id</code>
                      </li>
                      <li>
                        <code>contact-address</code>
                      </li>
                    </ul>
                  </div>
                )}
              </label>

              <label>
                <div className="label">{t("Modelo")}</div>
                <input
                  type="text"
                  className="text"
                  placeholder={t("Nombre del modelo")}
                  {...register("extra.model")}
                />
                {provider !== "custom" &&
                  !!creditModels?.[provider]?.length && (
                    <div className="hint">
                      <p>
                        {t(
                          "Los siguientes modelos funcionan con créditos de IA:",
                        )}
                      </p>
                      <ul>
                        {creditModels[provider].map((m) => (
                          <li key={m}>
                            <code>{m}</code>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </label>

              <label>
                <div className="label">
                  {t("Demora de respuesta (segundos)")}
                </div>
                <input
                  type="number"
                  className="text"
                  min={0}
                  placeholder="3"
                  {...register("extra.response_delay_seconds", {
                    valueAsNumber: true,
                  })}
                />
              </label>

              <TextAreaField
                control={control}
                name="extra.welcome_message"
                label={t("Mensaje de bienvenida")}
                placeholder={t(
                  "Hola! Soy un agente virtual. ¿En qué puedo ayudarte?",
                )}
              />

              <label>
                <div className="label">{t("Mensajes máximos")}</div>
                <input
                  type="number"
                  className="text"
                  min={1}
                  placeholder="50"
                  {...register("extra.max_messages", { valueAsNumber: true })}
                />
              </label>
            </SectionField>
          </form>
        </SectionBody>

        <SectionFooter>
          {!isDirty ? (
            <button
              type="button"
              className="primary"
              onClick={() => void handleChat()}
            >
              {t("Chatea con este agente")}
            </button>
          ) : (
            <>
              {updateAgent.error && (
                <FormError>{agentRefusal(updateAgent.error, t)}</FormError>
              )}
              <Button
                form="agent-form"
                type="submit"
                disabled={!isAdmin}
                invalid={!isValid}
                loading={updateAgent.isPending}
                disabledReason={t("Requiere permisos de administrador")}
                className="primary"
              >
                {t("Actualizar")}
              </Button>
            </>
          )}
        </SectionFooter>
      </>
    )
  );
}
