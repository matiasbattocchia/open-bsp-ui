import type { TemplateData, TemplateMessage } from "@/supabase/client";
import {
  buttonComponent,
  buttonInput,
  buttonValue,
  sentButtonValue,
} from "./TemplateButtons";
import { type HeaderMedia, headerFileKind } from "./TemplateMedia";
import { type TemplateVariables, templateVariables } from "./TemplateVariables";

type Template = TemplateMessage["template"];

/** A template's message, or one of its cards: a header, a text, buttons. */
export type TemplatePiece = TemplateData["components"];

/** What a message gives one of its template's pieces, as Meta takes it. */
export type GivenComponent = Exclude<
  NonNullable<Template["components"]>[number],
  { type: "carousel" }
>;

/** What is written for a piece each time its template is sent. */
export type TemplateValues = {
  // In the order of the text's variables.
  header: string[];
  body: string[];
  // A link's end or a coupon's code, in its button's place.
  buttons: string[];
  // The header's file, if it takes one: chosen here, or what the scheduled
  // message being edited already sends.
  file?: File | HeaderMedia;
};

export const NO_VALUES: TemplateValues = { header: [], body: [], buttons: [] };

/** A template's pieces: the message, then each of a carousel's cards. */
export function templatePieces({ components }: TemplateData): TemplatePiece[] {
  const cards = components.find((c) => c.type === "CAROUSEL")?.cards ?? [];
  return [components, ...cards.map((card) => card.components)];
}

/** What a piece is made of, and the variables of its texts. */
export function pieceParts(piece: TemplatePiece) {
  const head = piece.find((c) => c.type === "HEADER");
  const body = piece.find((c) => c.type === "BODY");

  return {
    head,
    body,
    foot: piece.find((c) => c.type === "FOOTER"),
    buttons: piece.find((c) => c.type === "BUTTONS")?.buttons ?? [],
    headVars: templateVariables(head?.text),
    bodyVars: templateVariables(body?.text),
  };
}

/** Whether a piece asks for something to be written. */
export function takesText(piece: TemplatePiece) {
  const { headVars, bodyVars, buttons } = pieceParts(piece);
  return (
    headVars.names.length > 0 ||
    bodyVars.names.length > 0 ||
    buttons.some(buttonInput)
  );
}

/** Whether a piece has all it takes. */
export function isComplete(piece: TemplatePiece, values: TemplateValues) {
  const { headVars, bodyVars, buttons } = pieceParts(piece);
  const all = ({ names }: TemplateVariables, written: string[]) =>
    names.every((_, i) => written[i]?.trim());

  return (
    (!headerFileKind(piece) || !!values.file) &&
    all(headVars, values.header) &&
    all(bodyVars, values.body) &&
    buttons.every(
      (button, place) =>
        !buttonInput(button) || buttonValue(button, values.buttons[place]),
    )
  );
}

/** A piece's values as Meta takes them; `card` is a card's place, from 0. */
function given(
  piece: TemplatePiece,
  values: TemplateValues,
  card: number | undefined,
): GivenComponent[] {
  const { headVars, bodyVars, buttons } = pieceParts(piece);

  // A named variable's value carries its name.
  const parameters = ({ names, named }: TemplateVariables, written: string[]) =>
    names.map((name, i) => ({
      type: "text" as const,
      text: written[i] ?? "",
      ...(named && { parameter_name: name }),
    }));

  const components: GivenComponent[] = [];

  if (headerFileKind(piece) && values.file && !(values.file instanceof File)) {
    components.push({ type: "header", parameters: [values.file] });
  } else if (headVars.names.length) {
    components.push({
      type: "header",
      parameters: parameters(headVars, values.header),
    });
  }

  if (bodyVars.names.length) {
    components.push({
      type: "body",
      parameters: parameters(bodyVars, values.body),
    });
  }

  buttons.forEach((button, place) => {
    const component = buttonComponent(
      button,
      place,
      buttonValue(button, values.buttons[place]),
      card,
    );
    if (component) components.push(component);
  });

  return components;
}

/**
 * A template as it is sent: what Meta needs, the values of each of its pieces.
 * Their files are uploaded by now.
 */
export function templateToSend(
  template: TemplateData,
  values: TemplateValues[],
): Template {
  const [own, ...cards] = templatePieces(template).map((piece, i) =>
    given(piece, values[i], i > 0 ? i - 1 : undefined),
  );
  const components: Template["components"] = cards.length
    ? [
        ...own,
        {
          type: "carousel",
          cards: cards.map((components, card_index) => ({
            card_index,
            components,
          })),
        },
      ]
    : own;

  return {
    name: template.name,
    language: { code: template.language, policy: "deterministic" },
    ...(components.length > 0 && { components }),
  };
}

/** The values a sent template gives each of its pieces, to change them. */
export function sentValues(
  template: TemplateData,
  sent: Template,
): TemplateValues[] {
  return templatePieces(template).map((piece, i) => {
    const components = i > 0 ? sentCard(sent, i - 1) : sent.components;
    const { headVars, bodyVars, buttons } = pieceParts(piece);
    const parametersOf = (type: "header" | "body") => {
      const component = components?.find((c) => c.type === type);
      return (
        (component && "parameters" in component && component.parameters) || []
      );
    };

    // A named variable's value is found by its name, a numbered one's by
    // its place.
    const written = (
      type: "header" | "body",
      { names, named }: TemplateVariables,
    ) => {
      const parameters = parametersOf(type);
      return names.map((name, place) => {
        const parameter = named
          ? parameters.find(
              (p) => "parameter_name" in p && p.parameter_name === name,
            )
          : parameters[place];
        return parameter && "text" in parameter ? parameter.text : "";
      });
    };

    const kind = headerFileKind(piece);

    return {
      header: written("header", headVars),
      body: written("body", bodyVars),
      buttons: buttons.map((_, place) => sentButtonValue(components, place)),
      file: parametersOf("header").find(
        (parameter): parameter is HeaderMedia => parameter.type === kind,
      ),
    };
  });
}

/** What a sent template gives the card at `place`, from 0. */
export function sentCard(
  sent: Template,
  place: number,
): GivenComponent[] | undefined {
  if (!Array.isArray(sent.components)) return;
  return sent.components
    .find((c) => c.type === "carousel")
    ?.cards.find((card) => card.card_index === place)?.components;
}

/** A carousel of products: each card takes one of the account's catalog. */
export function showsProducts(template: TemplateData) {
  return templatePieces(template).some(
    (piece) => pieceParts(piece).head?.format === "PRODUCT",
  );
}
