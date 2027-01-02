import type { TemplateDataButton } from "@/supabase/types/whatsapp_template_types";
import type { GivenComponent } from "./TemplateValues";

type Sent = Extract<GivenComponent, { type: "button" }>;

/**
 * What a button takes each time its template is sent, if it takes anything: a
 * link that ends in a variable, its end, after `prefix`; a coupon, its code.
 */
export function buttonInput(
  button: TemplateDataButton,
): { prefix: string; example: string } | undefined {
  if (button.type === "COPY_CODE") {
    return { prefix: "", example: button.example?.[0] ?? "" };
  }
  if (button.type !== "URL" || !button.url.includes("{{")) return;

  const prefix = button.url.split("{{")[0];
  const example = button.example?.[0] ?? "";
  return {
    prefix,
    // Meta takes as the example the link's end, or the whole link.
    example: example.startsWith(prefix)
      ? example.slice(prefix.length)
      : example.startsWith("http")
        ? ""
        : example,
  };
}

/** The value written for a button, as Meta takes it: a link's, encoded. */
export function buttonValue(button: TemplateDataButton, written = "") {
  const value = written.trim();
  return button.type === "URL"
    ? value.replace(/[^\x21-\x7e]+/g, encodeURIComponent)
    : value;
}

/**
 * A button as its template is sent with it: undefined for one as it is.
 * `card` is its card's place in a carousel, from 0.
 */
export function buttonComponent(
  button: TemplateDataButton,
  place: number,
  value: string,
  card?: number,
): Sent | undefined {
  const index = place.toString();

  if (button.type === "QUICK_REPLY") {
    // What a tap on it answers. A carousel's cards have the same buttons: the
    // card's number tells which one was tapped.
    const payload =
      button.text.toLowerCase().replaceAll(" ", "_") +
      (card === undefined ? "" : `_${card + 1}`);
    return {
      type: "button",
      sub_type: "quick_reply",
      index,
      parameters: [{ type: "payload", payload }],
    };
  }
  if (!buttonInput(button)) return;

  return button.type === "COPY_CODE"
    ? {
        type: "button",
        sub_type: "copy_code",
        index,
        parameters: [{ type: "coupon_code", coupon_code: value }],
      }
    : {
        type: "button",
        sub_type: "url",
        index,
        parameters: [{ type: "text", text: value }],
      };
}

/** The value a sent template, or a card of it, gives the button at `place`. */
export function sentButtonValue(
  components: { type: string }[] | undefined,
  place: number,
): string {
  const parameter = components?.find(
    (c): c is Sent =>
      c.type === "button" && (c as Sent).index === place.toString(),
  )?.parameters[0];

  switch (parameter?.type) {
    case "text":
      return parameter.text;
    case "coupon_code":
      return parameter.coupon_code;
    default:
      return "";
  }
}
