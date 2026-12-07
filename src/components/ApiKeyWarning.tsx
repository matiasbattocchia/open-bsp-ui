import { useTranslation } from "@/hooks/useTranslation";

const providerNames: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  groq: "Groq",
  google: "Google",
};

// How each provider's keys begin, the longer prefix first (Anthropic's keys
// begin with OpenAI's `sk-` too). A key pasted under the wrong provider goes
// to that provider anyway, and is refused.
const keyPrefixes: [string, string[]][] = [
  ["anthropic", ["sk-ant-"]],
  ["groq", ["gsk_"]],
  ["google", ["AIza", "AQ."]],
  ["openai", ["sk-"]],
];

export function keyProvider(key: string): string | undefined {
  return keyPrefixes.find(([, prefixes]) =>
    prefixes.some((prefix) => key.startsWith(prefix)),
  )?.[0];
}

export default function ApiKeyWarning({
  provider,
  apiKey,
}: {
  provider: string;
  apiKey?: string;
}) {
  const { translate: t } = useTranslation();
  const key = apiKey?.trim();

  if (!key || !(provider in providerNames)) return null;

  const detected = keyProvider(key);

  if (detected === provider) return null;

  return (
    <p className="text-destructive text-[12px]">
      {t("Esta clave no parece de este proveedor.")}
      {detected && (
        <>
          {" "}
          {t("Parece de")} {providerNames[detected]}.
        </>
      )}
    </p>
  );
}
