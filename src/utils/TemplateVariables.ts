import type { TemplateData } from "@/supabase/client";
import { whatsappToMarkdown } from "./whatsappToMarkdown";

type Part = TemplateData["components"][number];

export type TemplateVariables = {
  /** In the order their values go: a number's, or first appearance. */
  names: string[];
  /** Named ({{first_name}}): each value goes with its name. */
  named: boolean;
};

/**
 * A template part's variables: named ({{first_name}}), or numbered ({{1}}),
 * whose values go in the numbers' order. A template uses one kind or the
 * other, and a variable may appear more than once.
 */
export function templateVariables(text: string | undefined): TemplateVariables {
  const named = [
    ...new Set(
      [...(text ?? "").matchAll(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g)].map(
        (match) => match[1],
      ),
    ),
  ];
  if (named.length) return { names: named, named: true };

  const numbered = [
    ...new Set(
      [...(text ?? "").matchAll(/\{\{(\d+)\}\}/g)].map((match) => match[1]),
    ),
  ].sort((a, b) => Number(a) - Number(b));
  return { names: numbered, named: false };
}

/** The example Meta keeps for each of a part's variables, in their order. */
export function templateExamples(
  part: Part | undefined,
  { names, named }: TemplateVariables,
): string[] {
  if (part?.type !== "HEADER" && part?.type !== "BODY") return [];

  const positional =
    part.type === "HEADER"
      ? part.example?.header_text
      : part.example?.body_text?.[0];
  const byName =
    part.type === "HEADER"
      ? part.example?.header_text_named_params
      : part.example?.body_text_named_params;

  return names.map((name, index) =>
    named
      ? (byName?.find((param) => param.param_name === name)?.example ?? "")
      : (positional?.[index] ?? ""),
  );
}

/**
 * A part's text in markdown, the variables still in it left as written: the
 * underscores of {{first_name}} are not WhatsApp's italics.
 */
export function templateMarkdown(text: string): string {
  const variables: string[] = [];
  const held = text.replace(/\{\{[A-Za-z0-9_]+\}\}/g, (variable) => {
    variables.push(variable);
    return "\uE000";
  });
  return whatsappToMarkdown(held).replace(/\uE000/g, () => variables.shift()!);
}

/**
 * A part's text cut into what is written and where each variable goes: a
 * number is the variable's index in `names`.
 */
export function templateSegments(
  text: string,
  names: string[],
): (string | number)[] {
  return text
    .split(/(\{\{[A-Za-z0-9_]+\}\})/)
    .filter(Boolean)
    .map((segment) => {
      const index = names.indexOf(
        segment.match(/^\{\{([A-Za-z0-9_]+)\}\}$/)?.[1] ?? "",
      );
      return index >= 0 ? index : segment;
    });
}
