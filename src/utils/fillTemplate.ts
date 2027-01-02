import type { TemplateData, TemplateMessage } from "@/supabase/client";
import type { TEMPLATE_MEDIA } from "./TemplateMedia";
import { templateSegments, templateVariables } from "./TemplateVariables";

type Sent = TemplateMessage["template"];
type Parameter = NonNullable<
  NonNullable<Sent["components"]>[number]["parameters"]
>[number];

/** What a template says once filled in, as a message's content keeps it. */
export type FilledTemplate = {
  text: string;
  header?: string | { type: keyof typeof TEMPLATE_MEDIA };
  footer?: string;
  buttons?: { type: string; title: string }[];
};

// A currency or a date is the fallback WhatsApp prints.
function valueText(value: Parameter | undefined): string | undefined {
  switch (value?.type) {
    case "text":
      return value.text;
    case "currency":
      return value.currency.fallback_value;
    case "date_time":
      return value.date_time.fallback_value;
  }
}

/** A part's text with its values in it; undefined when one is missing. */
function fill(text: string, parameters: Parameter[] = []) {
  const { names, named } = templateVariables(text);
  const values = names.map((name, index) =>
    valueText(
      named
        ? parameters.find(
            (value) =>
              "parameter_name" in value && value.parameter_name === name,
          )
        : parameters[index],
    ),
  );
  if (values.includes(undefined)) return;

  return templateSegments(text, names)
    .map((segment) => (typeof segment === "number" ? values[segment] : segment))
    .join("");
}

/**
 * A template as its contact sees it, from the template and the values it is
 * sent with. Mirrors fill_whatsapp_template in the database, which does it
 * when the message is stored: this is for the bubble shown before that, and
 * for a message stored without it. Undefined when the values don't fit.
 */
export function fillTemplate(
  { components }: TemplateData,
  sent: Sent,
): FilledTemplate | undefined {
  const given = Array.isArray(sent.components) ? sent.components : [];
  const parameters = (type: "header" | "body") =>
    given.find((c) => c.type === type)?.parameters as Parameter[] | undefined;

  const head = components.find((c) => c.type === "HEADER");
  const body = components.find((c) => c.type === "BODY");
  const foot = components.find((c) => c.type === "FOOTER");
  const buttons = components.find((c) => c.type === "BUTTONS")?.buttons;

  const text = body && fill(body.text, parameters("body"));
  if (!text) return;

  const header =
    head?.text !== undefined
      ? fill(head.text, parameters("header"))
      : head && {
          type: head.format.toLowerCase() as keyof typeof TEMPLATE_MEDIA,
        };

  return {
    text,
    ...(header && { header }),
    ...(foot && { footer: foot.text }),
    ...(buttons && {
      buttons: buttons.map((button) => ({
        type: button.type.toLowerCase(),
        title: button.text,
      })),
    }),
  };
}
