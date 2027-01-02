import { type TemplateData } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { InMessage, TextMessage, sentHeader } from "./Message/Message";
import { templateButtons } from "./Message/SentInteractive";
import TemplateCards from "./Message/TemplateCards";
import {
  type TEMPLATE_MEDIA,
  headerFileKind,
  headerPart,
} from "@/utils/TemplateMedia";
import {
  templateExamples,
  templateMarkdown,
  templateSegments,
  templateVariables,
} from "@/utils/TemplateVariables";
import {
  pieceParts,
  type TemplatePiece,
  templatePieces,
} from "@/utils/TemplateValues";

type Part = TemplatePiece[number];

/** A part's text with each variable's example, or as written without one. */
function withExamples(part: Extract<Part, { type: "HEADER" | "BODY" }>) {
  const variables = templateVariables(part.text);
  const examples = templateExamples(part, variables);

  return templateSegments(part.text ?? "", variables.names)
    .map((segment) =>
      typeof segment === "number"
        ? examples[segment] || `{{${variables.names[segment]}}}`
        : segment,
    )
    .join("");
}

/** A template's message, or one of its cards, with its samples. */
function sample(piece: TemplatePiece) {
  const { head, body, foot, buttons } = pieceParts(piece);
  const kind = headerFileKind(piece);

  return {
    file:
      kind && head && head.format !== "TEXT"
        ? headerPart({
            type: kind,
            [kind]: { link: head.example?.header_handle?.[0] },
          })
        : undefined,
    header:
      head?.text === undefined
        ? head && {
            type: head.format.toLowerCase() as keyof typeof TEMPLATE_MEDIA,
          }
        : withExamples(head),
    body: body ? templateMarkdown(withExamples(body)) : "",
    footer: foot?.text,
    buttons: buttons.map(({ type, text }) => ({
      type: type.toLowerCase(),
      title: text,
    })),
  };
}

/** A template as its contact sees it, its samples in place of what it takes. */
export default function TemplatePreview({
  template,
}: {
  template: TemplateData;
}) {
  const { translate: t } = useTranslation();
  const [own, ...cards] = templatePieces(template).map(sample);

  return (
    <div className="relative mx-[16px]">
      <InMessage first text>
        <TextMessage
          {...sentHeader(own.file, own.header, true, t)}
          body={own.body}
          footer={own.footer}
          buttons={templateButtons(own.buttons)}
          direction="outgoing"
          fixedWidth={cards.length > 0}
        />
        {cards.length > 0 && (
          <TemplateCards cards={cards} load direction="outgoing" />
        )}
      </InMessage>
    </div>
  );
}
