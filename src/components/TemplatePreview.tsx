import { type FormEventHandler, useEffect, useMemo, useState } from "react";
import { type TemplateData } from "@/supabase/client";
import { InMessage, OutMessage, TextMessage } from "./Message/Message";
import { whatsappToMarkdown } from "@/utils/whatsappToMarkdown";
import { templateExamples, templateVariables } from "@/utils/TemplateVariables";

export default function TemplatePreview({
  template: { components },
  editMode = false,
}: {
  template: TemplateData;
  editMode?: boolean;
}) {
  "use no memo";

  const headMemo = useMemo(
    () => components.find((c) => c.type === "HEADER"),
    [components],
  );
  const bodyMemo = useMemo(
    () => components.find((c) => c.type === "BODY")!,
    [components],
  );
  const footMemo = useMemo(
    () => components.find((c) => c.type === "FOOTER"),
    [components],
  );
  const buttMemo = useMemo(
    () => components.find((c) => c.type === "BUTTONS"),
    [components],
  );

  // In editMode, bypass memos to always reflect latest form values
  const head = editMode
    ? components.find((c) => c.type === "HEADER")
    : headMemo;
  const body = editMode ? components.find((c) => c.type === "BODY")! : bodyMemo;
  const foot = editMode
    ? components.find((c) => c.type === "FOOTER")
    : footMemo;
  const butt = editMode
    ? components.find((c) => c.type === "BUTTONS")
    : buttMemo;

  let headPlaceholders = head?.text;
  let bodyPlaceholders = body.text;

  // Numbered ({{1}}) or named ({{first_name}}): an example per variable.
  const headVars = templateVariables(head?.text);
  const bodyVars = templateVariables(body.text);
  const headExamples = templateExamples(head, headVars);
  const bodyExamplesMemo = useMemo(
    () => templateExamples(body, templateVariables(body.text)),
    [body],
  );
  const bodyExamples = editMode
    ? templateExamples(body, bodyVars)
    : bodyExamplesMemo;

  const buttons = butt?.buttons;

  const [headValues, setHeadValues] = useState(headExamples);
  const [bodyValues, setBodyValues] = useState(bodyExamples);

  useEffect(() => {
    if (!editMode) setBodyValues(bodyExamples);
  }, [bodyExamples]);

  // In editMode, use examples directly from props (no internal state needed)
  const effectiveHeadValues = editMode ? headExamples : headValues;
  const effectiveBodyValues = editMode ? bodyExamples : bodyValues;

  for (const [i, value] of effectiveHeadValues.entries()) {
    headPlaceholders = headPlaceholders?.replaceAll(
      `{{${headVars.names[i]}}}`,
      editMode
        ? value
        : `<span id="${i + 1}" class="templateField templateHeader" contentEditable>${value}</span>`,
    );
  }

  for (const [i, value] of effectiveBodyValues.entries()) {
    bodyPlaceholders = bodyPlaceholders.replaceAll(
      `{{${bodyVars.names[i]}}}`,
      editMode
        ? value
        : `<span id="${i + 1}" class="templateField templateBody" contentEditable>${value}</span>`,
    );
  }

  const onInputHandler: FormEventHandler<HTMLDivElement> = (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const idx = Number(event.target.id) - 1;

    if (event.target.className.includes("templateHeader")) {
      headValues[idx] = event.target.textContent || "???";
      setHeadValues(headValues);
    } else {
      bodyValues[idx] = event.target.textContent || "???";
      setBodyValues(bodyValues);
    }
  };

  const Message = editMode ? InMessage : OutMessage;

  return (
    <div className="relative mx-[16px]">
      <Message first text>
        <TextMessage
          header={headPlaceholders}
          body={whatsappToMarkdown(bodyPlaceholders)}
          footer={foot?.text}
          buttons={buttons?.map((b) => b.text)}
          direction="outgoing"
          onInput={onInputHandler}
        />
      </Message>
    </div>
  );
}
