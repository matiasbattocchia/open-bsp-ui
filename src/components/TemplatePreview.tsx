import { type TemplateData } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { InMessage, TextMessage, sentHeader } from "./Message/Message";
import { templateButtons } from "./Message/SentInteractive";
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

type Part = TemplateData["components"][number];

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

/** A template as its contact sees it, its samples in place of what it takes. */
export default function TemplatePreview({
  template,
}: {
  template: TemplateData;
}) {
  const { translate: t } = useTranslation();
  const { components } = template;

  const head = components.find((c) => c.type === "HEADER");
  const body = components.find((c) => c.type === "BODY");
  const foot = components.find((c) => c.type === "FOOTER");
  const buttons = components.find((c) => c.type === "BUTTONS")?.buttons;

  const file = headerFileKind(template);
  const sample =
    file && head && head.format !== "TEXT"
      ? headerPart({
          type: file,
          [file]: { link: head.example?.header_handle?.[0] },
        })
      : undefined;

  return (
    <div className="relative mx-[16px]">
      <InMessage first text>
        <TextMessage
          {...sentHeader(
            sample,
            head?.text === undefined
              ? head && {
                  type: head.format.toLowerCase() as keyof typeof TEMPLATE_MEDIA,
                }
              : withExamples(head),
            true,
            t,
          )}
          body={body ? templateMarkdown(withExamples(body)) : ""}
          footer={foot?.text}
          buttons={templateButtons(
            buttons?.map(({ type, text }) => ({
              type: type.toLowerCase(),
              title: text,
            })),
          )}
          direction="outgoing"
        />
      </InMessage>
    </div>
  );
}
