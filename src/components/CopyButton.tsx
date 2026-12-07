import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

/** Copies a value, and says so for two seconds. */
export default function CopyButton({
  value,
  title,
}: {
  value: string;
  title?: string;
}) {
  const { translate: t } = useTranslation();
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(console.error);
  }

  return (
    <button
      type="button"
      className="p-[8px] hover:bg-muted rounded-full shrink-0"
      title={title ?? t("Copiar")}
      onClick={copy}
    >
      {copied ? (
        <Check className="w-[20px] h-[20px] text-primary" />
      ) : (
        <Copy className="w-[20px] h-[20px] text-muted-foreground" />
      )}
    </button>
  );
}
