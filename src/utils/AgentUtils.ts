import type {
  AgentToolVault,
  AgentVault,
  AIAgentExtra,
  ToolConfig,
  VaultKeys,
  VaultWrite,
} from "@/supabase/client";

// An AI agent's secrets live in its vault: the provider key, and each tool's
// headers, password and token under the tool's label. The agent's form edits
// them in their places in extra (extra.api_key, a tool's config), so the
// editors read and write one config; these move them in and out.

const SECRETS = ["headers", "password", "token"];

function withoutSecrets(tool: ToolConfig): ToolConfig {
  if (!("label" in tool)) return tool;
  const config = Object.fromEntries(
    Object.entries(tool.config).filter(([key]) => !SECRETS.includes(key)),
  );
  return { ...tool, config } as ToolConfig;
}

function filled(values: Record<string, string> | undefined) {
  return Object.fromEntries(
    Object.entries(values ?? {}).filter(([, value]) => value),
  );
}

/** The agent as its form edits it: extra with the vault's secrets in it. */
export function withSecrets(
  extra: AIAgentExtra | null | undefined,
  vault: AgentVault | null | undefined,
): AIAgentExtra {
  const rest = { ...extra };
  delete rest.api_key;
  return {
    ...rest,
    api_key: vault?.api_key ?? "",
    tools: (extra?.tools ?? []).map((tool) => {
      if (!("label" in tool)) return tool;
      const bare = withoutSecrets(tool) as typeof tool;
      return {
        ...bare,
        config: { ...bare.config, ...vault?.tools?.[tool.label] },
      } as ToolConfig;
    }),
  };
}

/**
 * What a save of the agent's form writes: extra without the secrets, and the
 * vault with them. An update passes `held`, the vault as the row was read
 * (`true` for each value held, null for none): a value it held that the form
 * emptied is removed. An insert holds nothing, and passes nothing.
 */
export function secretsApart(
  extra: AIAgentExtra | null | undefined,
  held?: VaultKeys<AgentVault> | null,
): { extra: AIAgentExtra; vault: VaultWrite<AgentVault> } {
  const apiKey = extra?.api_key;
  const rest = { ...extra };
  delete rest.api_key;
  const tools: Record<string, VaultWrite<AgentToolVault>> = {};

  for (const tool of extra?.tools ?? []) {
    if (!("label" in tool) || !tool.label) continue;
    const config = tool.config as AgentToolVault;
    tools[tool.label] = {
      headers: {
        ...Object.fromEntries(
          Object.keys(held?.tools?.[tool.label]?.headers ?? {}).map((name) => [
            name,
            null,
          ]),
        ),
        ...filled(config.headers),
      },
      password: config.password || null,
      token: config.token || null,
    };
  }

  return {
    extra: {
      ...rest,
      tools: extra?.tools?.map(withoutSecrets),
    },
    vault: { api_key: apiKey || null, tools },
  };
}

/**
 * Why an AI agent was not saved. The database holds its settings to a size,
 * which only the instructions get to.
 */
export function agentRefusal(error: Error, t: (text: string) => string) {
  return error.message.includes("agents_extra_size")
    ? t("El agente supera los 128 KB. Acortá las instrucciones.")
    : t("No se pudo guardar el agente. Intentá de nuevo.");
}
