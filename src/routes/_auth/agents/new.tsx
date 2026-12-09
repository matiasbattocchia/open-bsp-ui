import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import SectionFooter from "@/components/SectionFooter";
import { useTranslation } from "@/hooks/useTranslation";
import { useCreateAgent, useCurrentAgent } from "@/queries/useAgents";
import { useCreditModels } from "@/queries/useBilling";
import { useForm, useWatch } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import { type AIAgentInsert, type AIAgentExtra } from "@/supabase/client";
import { useEffect, useState } from "react";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import TextAreaField from "@/components/TextAreaField";
import SectionField from "@/components/SectionField";
import ToolsSection from "@/components/ToolsSection";
import ApiKeyWarning from "@/components/ApiKeyWarning";
import { secretsApart } from "@/utils/AgentUtils";

export const Route = createFileRoute("/_auth/agents/new")({
  component: AddAgent,
});

export const protocols: Record<
  string,
  NonNullable<AIAgentExtra["protocol"]>[]
> = {
  // Responses API support: OpenAI (native), Groq (stateless), and any
  // conforming custom endpoint. Google's OpenAI-compat layer 404s on /responses
  // and Anthropic uses its own Messages API — chat_completions only. The first
  // is the one a provider starts on: OpenAI's GPT-6 models call tools only
  // through Responses.
  openai: ["responses", "chat_completions"],
  google: ["chat_completions"],
  anthropic: ["chat_completions"],
  groq: ["chat_completions", "responses"],
  custom: ["chat_completions", "responses"],
};

export const protocolLabels: Record<
  NonNullable<AIAgentExtra["protocol"]>,
  string
> = {
  chat_completions: "Chat Completions",
  responses: "Responses",
};

export const apiKeyInstructions: Record<
  string,
  { url: string; label: string; steps: string; free?: boolean }
> = {
  openai: {
    url: "https://platform.openai.com/api-keys",
    label: "platform.openai.com",
    steps: "API Keys > Create new secret key",
  },
  anthropic: {
    url: "https://console.anthropic.com/settings/keys",
    label: "console.anthropic.com",
    steps: "Settings > API Keys > Create Key",
  },
  google: {
    url: "https://aistudio.google.com/app/apikey",
    label: "aistudio.google.com",
    steps: "Get API key > Create API key",
    free: true,
  },
  groq: {
    url: "https://console.groq.com/keys",
    label: "console.groq.com",
    steps: "API Keys > Create API Key",
    free: true,
  },
};

function AddAgent() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const createAgent = useCreateAgent();
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = ["admin", "owner"].includes(currentAgent?.role || "");
  const [provider, setProvider] = useState<keyof typeof protocols>("anthropic");
  const { data: creditModels } = useCreditModels("agents");

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { isValid, isDirty },
  } = useForm<AIAgentInsert>({
    defaultValues: {
      extra: {
        mode: "active",
        api_url: "anthropic",
        protocol: "chat_completions",
        model: "",
        tools: [],
      },
    },
  });

  const model = useWatch({ control, name: "extra.model" });
  const apiKey = useWatch({ control, name: "extra.api_key" });

  // Anthropic's cheapest model on credits, once the offered models arrive.
  useEffect(() => {
    if (!getValues("extra.model") && creditModels?.anthropic?.[0]) {
      setValue("extra.model", creditModels.anthropic[0]);
    }
  }, [creditModels, getValues, setValue]);

  const onSubmit = (data: AIAgentInsert) => {
    createAgent.mutate(
      { ...data, ...secretsApart(data.extra) },
      {
        onSuccess: (agent) =>
          navigate({
            to: `/agents/${agent.id}`,
            hash: (prevHash) => prevHash!,
          }),
      },
    );
  };

  return (
    <>
      <SectionHeader title={t("Agregar agente")} />

      <SectionBody>
        <form id="create-agent-form" onSubmit={handleSubmit(onSubmit)}>
          <fieldset disabled={!isAdmin} className="contents">
            <div className="instructions">
              <p>
                {t(
                  "Configura un agente de IA que responderá automáticamente a tus conversaciones.",
                )}
              </p>
            </div>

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

                  if (val !== "custom") {
                    setValue("extra.api_url", val, { shouldDirty: true });
                  } else {
                    setValue("extra.api_url", "", { shouldDirty: true });
                  }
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
                options={protocols[provider as keyof typeof protocols].map(
                  (p) => ({
                    value: p,
                    label: protocolLabels[p] || p,
                  }),
                )}
              />

              {provider === "custom" && (
                <label>
                  <div className="label">{t("API URL")}</div>
                  <input
                    type="url"
                    className="text"
                    placeholder="https://api.example.com/v1"
                    {...register("extra.api_url")}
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
                <div className="label">{t("Mensajes máximos")}</div>
                <input
                  type="number"
                  className="text"
                  min={1}
                  placeholder="50"
                  {...register("extra.max_messages", { valueAsNumber: true })}
                />
              </label>

              <label>
                <div className="label">{t("Temperatura")}</div>
                <input
                  type="number"
                  className="text"
                  min={0}
                  max={2}
                  step={0.1}
                  placeholder="1.0"
                  {...register("extra.temperature", { valueAsNumber: true })}
                />
              </label>
            </SectionField>
          </fieldset>
        </form>
      </SectionBody>

      <SectionFooter>
        <Button
          form="create-agent-form"
          type="submit"
          disabled={!isAdmin}
          invalid={!isValid || !isDirty}
          loading={createAgent.isPending}
          disabledReason={t("Requiere permisos de administrador")}
          className="primary"
        >
          {t("Crear")}
        </Button>
      </SectionFooter>
    </>
  );
}
