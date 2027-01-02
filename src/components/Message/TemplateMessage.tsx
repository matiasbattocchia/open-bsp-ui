import { TextMessage, sentHeader } from "./Message";
import { templateButtons } from "./SentInteractive";
import { useStoredTemplate } from "@/queries/useTemplates";
import { useTranslation } from "@/hooks/useTranslation";
import { fillTemplate, type FilledTemplate } from "@/utils/fillTemplate";
import { sentHeaderPart } from "@/utils/TemplateMedia";
import { whatsappToMarkdown } from "@/utils/whatsappToMarkdown";
import type {
  Direction,
  OutgoingStatus,
  TemplateMessage as SentTemplate,
} from "@/supabase/client";

/**
 * A template as the contact saw it: its header, a picture too, its body, its
 * footer and its buttons. The database fills them in at insert; one stored
 * without them is filled in here from the account's copy of its template, as
 * it is now. Where there is no copy, or the values don't fit it, its name
 * shows, as code: names are snake_case, and underscores would read as italics.
 */
export default function TemplateMessage({
  content,
  timestamp,
  status,
  direction,
  load,
  fixedWidth,
}: {
  content: Partial<FilledTemplate> & {
    type: "data";
    kind: "template";
    data: SentTemplate["template"];
  };
  timestamp: string;
  status?: OutgoingStatus;
  direction: Direction;
  /** Download its file right away (a recent message), or on a click. */
  load: boolean;
  fixedWidth?: boolean;
}) {
  const { translate: t } = useTranslation();
  const { name, language } = content.data;
  const { data: template } = useStoredTemplate(
    content.text ? undefined : name,
    language?.code,
  );
  const filled: Partial<FilledTemplate> = content.text
    ? content
    : ((template && fillTemplate(template, content.data)) ?? content);

  return (
    <TextMessage
      {...sentHeader(sentHeaderPart(content), filled.header, load, t)}
      body={filled.text ? whatsappToMarkdown(filled.text) : `\`${name}\``}
      footer={filled.footer}
      buttons={templateButtons(filled.buttons)}
      type="markdown"
      direction={direction}
      timestamp={timestamp}
      status={status}
      fixedWidth={fixedWidth}
    />
  );
}
