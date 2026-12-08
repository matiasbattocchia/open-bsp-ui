/**
 * WhatsApp's formatting as standard markdown: `*bold*`, `_italic_`, `~strike~`
 * become `**bold**`, `*italic*`, `~~strike~~`; code is left alone. Mirrors
 * whatsappToMarkdown in open-bsp-api/_shared/markdown.ts.
 *
 * Stored text is markdown already (the webhooks convert it), so this is only
 * for what is written in WhatsApp's formatting: a template's body, as Meta
 * holds it and as the database fills it in.
 */
export function whatsappToMarkdown(text: string): string {
  const parts = text.split(/(`{3}[\s\S]*?`{3})/);

  return parts
    .map((part) => {
      if (part.startsWith("```")) return part;

      const subParts = part.split(/(`[^`]+`)/);

      return subParts
        .map((subPart) => {
          if (subPart.startsWith("`")) return subPart;

          let processed = subPart;
          // Bold: *text* -> **text**
          processed = processed.replace(/\*([^*]+?)\*/g, "**$1**");
          // Italic: _text_ -> *text*
          processed = processed.replace(/_([^_]+?)_/g, "*$1*");
          // Strikethrough: ~text~ -> ~~text~~
          processed = processed.replace(/~([^~]+?)~/g, "~~$1~~");

          return processed;
        })
        .join("");
    })
    .join("");
}
