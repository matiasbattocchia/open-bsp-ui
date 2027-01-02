import { Remarkable } from "remarkable";
import { linkify } from "remarkable/linkify";
import DOMPurify from "isomorphic-dompurify";

/**
 * The parser a message's text goes through. Text is stored in standard
 * markdown: every service's webhook converts its own formatting on the way in
 * (WhatsApp's `*bold*`, Slack's mrkdwn), and the dispatchers convert it back
 * on the way out. A template's body is the one exception, written in
 * WhatsApp's formatting: see whatsappToMarkdown.
 */
const md = new Remarkable({
  breaks: true,
  html: false, // Security: Disabled to prevent XSS from untrusted WhatsApp messages
  typographer: true,
}).use(linkify);

// Links open apart, without handing the page to where they lead. Set once the
// rest is sanitized, so what was written can't change it.
DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

/**
 * HTML made from what others wrote, safe to put in the page. Whatever goes in
 * a dangerouslySetInnerHTML comes through here.
 */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

/**
 * A text's markdown as HTML. Remarkable escapes what it writes; a rule of our
 * own on its renderer has to as well (one that didn't let a link's title run
 * scripts).
 */
export function renderMarkdown(markdown: string): string {
  return sanitizeHtml(md.render(markdown));
}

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
