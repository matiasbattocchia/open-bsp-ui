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

/** A button as a form writes it, each of its fields a text. */
export type WrittenButton = {
  type: TemplateDataButton["type"];
  text: string;
  url: string;
  /** A value for a link's variable, which Meta reviews it with. */
  example: string;
  phone_number: string;
  /** The button as its template has it, with what isn't written here. */
  kept?: TemplateDataButton;
};

/** The buttons a form adds, and how many of each Meta takes. */
export const BUTTON_LIMITS = { QUICK_REPLY: 10, URL: 2, PHONE_NUMBER: 1 };

/** How many it takes in all. */
export const MAX_BUTTONS = 10;

/** A button to write: one its template has, or a new one. */
export function toWrite(
  button: TemplateDataButton | keyof typeof BUTTON_LIMITS,
): WrittenButton {
  const empty = { text: "", url: "", example: "", phone_number: "" };
  if (typeof button === "string") return { ...empty, type: button };

  return {
    ...empty,
    type: button.type,
    text: button.text,
    ...(button.type === "URL" && {
      url: button.url,
      example: buttonInput(button)?.example ?? "",
    }),
    ...(button.type === "PHONE_NUMBER" && {
      phone_number: button.phone_number,
    }),
    kept: button,
  };
}

/** A written button as its template has it. */
export function fromWritten({
  kept,
  type,
  ...written
}: WrittenButton): TemplateDataButton {
  const text = written.text.trim();

  switch (type) {
    case "QUICK_REPLY":
      return { ...kept, type, text };
    case "PHONE_NUMBER":
      return {
        ...kept,
        type,
        text,
        phone_number: written.phone_number.replace(/[^\d+]/g, ""),
      };
    case "URL": {
      const url = written.url.trim();
      // A whole link as the example keeps its end.
      const example = buttonInput({
        type,
        text,
        url,
        example: [written.example.trim()],
      })?.example;
      const button = { ...kept, type, text, url, example: undefined };
      return example === undefined
        ? button
        : { ...button, example: [buttonValue(button, example)] };
    }
    default:
      return kept!;
  }
}

/**
 * Where a new button goes: after the last of its group. Meta takes the quick
 * replies together, before or after the rest.
 */
export function newButtonPlace(
  buttons: { type: string }[],
  type: string,
): number {
  const quick = type === "QUICK_REPLY";
  const last = buttons
    .map((button) => (button.type === "QUICK_REPLY") === quick)
    .lastIndexOf(true);
  return last < 0 ? buttons.length : last + 1;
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
