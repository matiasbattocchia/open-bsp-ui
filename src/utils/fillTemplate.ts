import type { TemplateData } from "@/supabase/client";
import { buttonInput, buttonValue } from "./TemplateButtons";
import type { TEMPLATE_MEDIA } from "./TemplateMedia";
import {
  pieceParts,
  templatePieces,
  type TemplatePiece,
  type TemplateValues,
} from "./TemplateValues";
import { templateSegments, type TemplateVariables } from "./TemplateVariables";

/** What a piece of a template says once filled in. */
type FilledPiece = {
  text?: string;
  header?: string | { type: keyof typeof TEMPLATE_MEDIA };
  footer?: string;
  buttons?: { type: string; title: string; url?: string }[];
};

/** What a template says once filled in, as a message's content keeps it. */
type FilledTemplate = FilledPiece & { text: string; cards?: FilledPiece[] };

function fill(text: string, { names }: TemplateVariables, values: string[]) {
  return templateSegments(text, names)
    .map((segment) => (typeof segment === "number" ? values[segment] : segment))
    .join("");
}

function fillPiece(piece: TemplatePiece, values: TemplateValues): FilledPiece {
  const { head, body, foot, buttons, headVars, bodyVars } = pieceParts(piece);

  return {
    ...(body && { text: fill(body.text, bodyVars, values.body) }),
    ...(head && {
      header:
        head.text !== undefined
          ? fill(head.text, headVars, values.header)
          : {
              type: head.format.toLowerCase() as keyof typeof TEMPLATE_MEDIA,
            },
    }),
    ...(foot && { footer: foot.text }),
    ...(buttons.length > 0 && {
      buttons: buttons.map((button, place) => {
        const open = buttonInput(button);
        return {
          type: button.type.toLowerCase(),
          title: button.text,
          ...(button.type === "URL" && {
            url: open
              ? open.prefix + buttonValue(button, values.buttons[place])
              : button.url,
          }),
        };
      }),
    }),
  };
}

/**
 * A template as its contact sees it, for the bubble shown until the message
 * is stored: the database fills it in then (fill_whatsapp_template), the same
 * way. The values are each piece's, in the pieces' order.
 */
export function fillTemplate(
  template: TemplateData,
  values: TemplateValues[],
): FilledTemplate {
  const [own, ...cards] = templatePieces(template).map((piece, i) =>
    fillPiece(piece, values[i]),
  );

  return { ...own, text: own.text ?? "", ...(cards.length > 0 && { cards }) };
}
