import { Remarkable } from "remarkable";
import { linkify } from "remarkable/linkify";

/**
 * The parser a message's text goes through. Text is stored in standard
 * markdown: every service's webhook converts its own formatting on the way in
 * (WhatsApp's `*bold*`, Slack's mrkdwn), and the dispatchers convert it back
 * on the way out. A template's body is the one exception, written in
 * WhatsApp's formatting: see whatsappToMarkdown.
 */
export const md = new Remarkable({
  breaks: true,
  html: false, // Security: Disabled to prevent XSS from untrusted WhatsApp messages
  typographer: true,
}).use(linkify);

md.renderer.rules.link_open = function (tokens, idx) {
  const title = tokens[idx].title ? ` title="${tokens[idx].title}"` : "";
  return `<a href="${
    tokens[idx].href
  }"${title} target="_blank" rel="noopener noreferrer">`;
};

/**
 * A text's words without its marks, on one line: what a preview shows of what
 * a bubble renders.
 */
export function plainText(markdown: string): string {
  // The library's types don't narrow by `type`: tokens are read as this.
  type Token = { type: string; content?: string; children?: Token[] };
  const words: string[] = [];
  for (const token of md.parse(markdown, {}) as Token[]) {
    if (token.type === "inline") {
      for (const child of token.children ?? []) {
        if (child.type === "text" || child.type === "code") {
          words.push(child.content ?? "");
        } else if (child.type === "softbreak" || child.type === "hardbreak") {
          words.push(" ");
        }
      }
      words.push(" ");
    } else if (token.type === "code" || token.type === "fence") {
      words.push(token.content ?? "", " ");
    }
  }
  return words.join("").replace(/\s+/g, " ").trim();
}
