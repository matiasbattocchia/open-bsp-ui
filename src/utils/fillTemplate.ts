import type { TemplateData } from "@/supabase/client";
import { buttonInput } from "./TemplateButtons";
import type { TEMPLATE_MEDIA } from "./TemplateMedia";
import { templateSegments, templateVariables } from "./TemplateVariables";

/** What a template says once filled in, as a message's content keeps it. */
type FilledTemplate = {
  text: string;
  header?: string | { type: keyof typeof TEMPLATE_MEDIA };
  footer?: string;
  buttons?: { type: string; title: string; url?: string }[];
};

function fill(text: string, values: string[]) {
  return templateSegments(text, templateVariables(text).names)
    .map((segment) => (typeof segment === "number" ? values[segment] : segment))
    .join("");
}

/**
 * A template as its contact sees it, for the bubble shown until the message
 * is stored: the database fills it in then (fill_whatsapp_template), the same
 * way. Values go in their variables' order; a button's, in its place.
 */
export function fillTemplate(
  { components }: TemplateData,
  values: { header: string[]; body: string[]; buttons: string[] },
): FilledTemplate {
  const head = components.find((c) => c.type === "HEADER");
  const body = components.find((c) => c.type === "BODY");
  const foot = components.find((c) => c.type === "FOOTER");
  const buttons = components.find((c) => c.type === "BUTTONS")?.buttons;

  return {
    text: fill(body?.text ?? "", values.body),
    ...(head && {
      header:
        head.text !== undefined
          ? fill(head.text, values.header)
          : {
              type: head.format.toLowerCase() as keyof typeof TEMPLATE_MEDIA,
            },
    }),
    ...(foot && { footer: foot.text }),
    ...(buttons && {
      buttons: buttons.map((button, place) => {
        const open = buttonInput(button);
        return {
          type: button.type.toLowerCase(),
          title: button.text,
          ...(button.type === "URL" && {
            url: open ? open.prefix + values.buttons[place] : button.url,
          }),
        };
      }),
    }),
  };
}
