import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock, Plus, X } from "lucide-react";
import dayjs from "dayjs";
import {
  cancelPublication,
  cancelScheduled,
  newMessage,
  postOf,
  pushMessageToDb,
  pushMessageToStore,
  rewritten,
} from "@/utils/MessageUtils";
import useBoundStore from "@/stores/useBoundStore";
import {
  pushConversationToDb,
  saveDraft,
  startPublication,
} from "@/utils/ConversationUtils";
import { type FileDraft } from "@/stores/chatSlice";
import {
  type Draft,
  isAdminsOnly,
  type MessageInsert,
  type MessageRow,
  type TemplateMessage,
} from "@/supabase/client";
import { TickContext } from "@/contexts/useTick";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import {
  isQuotaError,
  useQuotaReached,
  useRefreshUsage,
} from "@/queries/useBilling";
import { useTextLength } from "@/queries/useTextLimit";
import { moveCursorToEnd } from "@/utils/UtilityFunctions";
import { htmlToMarkdown } from "@/utils/htmlToMarkdown";
import { replyRef } from "@/utils/ReplyUtils";
import { useReplyTo } from "@/hooks/useReplyTo";
import { useServiceWindow } from "@/hooks/useServiceWindow";
import { usePublication } from "@/hooks/usePublication";
import TemplatePicker from "./TemplatePicker";
import {
  templateExamples,
  templateSegments,
  templateVariables,
} from "@/utils/TemplateVariables";
import {
  HEADER_ACCEPTS,
  headerFileKind,
  type HeaderMedia,
  TEMPLATE_MEDIA,
  uploadHeader,
} from "@/utils/TemplateMedia";
import Quote from "./Message/Quote";
import SchedulePicker from "./SchedulePicker";
import { useStoredTemplate } from "@/queries/useTemplates";
import type { TemplateDraft } from "@/stores/uiSlice";
import { fillTemplate } from "@/utils/fillTemplate";
import {
  buttonComponent,
  buttonInput,
  buttonValue,
  sentButtonValue,
} from "@/utils/TemplateButtons";

function TemplateVarInput({
  placeholder,
  value,
  onChange,
  onEnter,
  autoFocus,
  maxLength,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  const measureRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState<number | undefined>();

  useEffect(() => {
    if (measureRef.current) {
      setWidth(measureRef.current.offsetWidth);
    }
  }, [value, placeholder]);

  return (
    <>
      <span
        ref={measureRef}
        className="absolute invisible whitespace-pre text-[14px] px-[12px]"
        aria-hidden
      >
        {value || placeholder}
      </span>
      <input
        type="text"
        className="inline-block bg-primary/10 border border-primary/30 rounded-full px-[12px] py-[1px] mx-[2px] text-[14px] leading-[18px] outline-none focus:border-primary"
        style={{ width: width ? `${width + 4}px` : undefined }}
        placeholder={placeholder}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onEnter();
          }
        }}
        autoFocus={autoFocus}
      />
    </>
  );
}

/** A template's file, where its header goes: chosen, and changed, here. */
function TemplateFileInput({
  kind,
  file,
  disabled,
  error,
  onChange,
}: {
  kind: HeaderMedia["type"];
  file: File | HeaderMedia | undefined;
  disabled: boolean;
  /** Why it didn't upload. */
  error: string | undefined;
  onChange: (file: File) => void;
}) {
  const { translate: t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [icon, label] = TEMPLATE_MEDIA[kind];

  const name =
    file instanceof File
      ? file.name
      : file?.type === "document"
        ? file.document.filename
        : undefined;

  return (
    <div className="mb-[6px]">
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={HEADER_ACCEPTS[kind]}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) onChange(chosen);
          // The same file can be chosen again.
          event.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={disabled}
        title={file ? t("Cambiar archivo") : t("Adjuntar")}
        className="inline-flex items-center gap-[4px] max-w-full bg-primary/10 border border-primary/30 rounded-full px-[12px] py-[1px] mx-[2px] text-[14px] leading-[18px] cursor-pointer disabled:opacity-50"
        onClick={() => input.current?.click()}
      >
        {file ? (
          <span>{icon}</span>
        ) : (
          <Plus className="w-[14px] h-[14px] shrink-0" />
        )}
        <span className={"truncate" + (file ? "" : " text-muted-foreground")}>
          {name ?? t(label)}
        </span>
      </button>
      {file && error && (
        <span className="ml-[6px] text-[13px] text-destructive">
          {t("No se pudo subir el archivo")}: {error}
        </span>
      )}
    </div>
  );
}

export default function ChatFooter() {
  const activeConvId = useBoundStore((store) => store.ui.activeConvId);
  const conv = useBoundStore((store) =>
    store.chat.conversations.get(store.ui.activeConvId || ""),
  );
  const conversations = useBoundStore((store) => store.chat.conversations);
  const draft: Draft | null | undefined = useBoundStore((store) =>
    store.chat.membershipExtras.get(store.ui.activeConvId || ""),
  )?.draft;
  const toggle = useBoundStore((store) => store.ui.toggle);
  const templatePicker = useBoundStore((store) => store.ui.templatePicker);
  const templateDraftEntry = useBoundStore((store) =>
    store.ui.templateDrafts.get(store.ui.activeConvId || ""),
  );
  const setTemplateDraft = useBoundStore((store) => store.ui.setTemplateDraft);
  const message = useBoundStore((store) =>
    store.chat.textDrafts.get(store.ui.activeConvId || ""),
  );
  const setConversationTextDraft = useBoundStore(
    (store) => store.chat.setConversationTextDraft,
  );
  const setMessage = (message: string) =>
    setConversationTextDraft(activeConvId || "", message);

  const fileDrafts = useBoundStore((store) =>
    store.chat.fileDrafts.get(store.ui.activeConvId || ""),
  );
  const setConversationFileDrafts = useBoundStore(
    (store) => store.chat.setConversationFileDrafts,
  );
  const setFileDrafts = (fileDrafts: FileDraft[]) =>
    setConversationFileDrafts(activeConvId || "", fileDrafts);

  const { data: agent } = useCurrentAgent();
  const agentId = agent?.id;

  const [timer, setTimer] = useState<ReturnType<typeof setTimeout>>();

  const editableDiv = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const { translate: t, currentLanguage } = useTranslation();

  const tick = useContext(TickContext); // one-minute ticks

  const serviceWindow = useServiceWindow(activeConvId);

  // When the next message goes out, if not now, and the scheduled message it
  // replaces while one is being edited (see ScheduleDraft).
  const schedule = useBoundStore((store) =>
    store.chat.scheduleDrafts.get(store.ui.activeConvId || ""),
  );
  const setScheduleDraft = useBoundStore(
    (store) => store.chat.setConversationScheduleDraft,
  );
  const at = schedule?.at;
  const editing = schedule?.replaces;
  // The chat where an edit came too late: the message had gone, and what was
  // written goes as a new one.
  const [lateIn, setLateIn] = useState<string>();
  const late = lateIn === activeConvId && !editing;

  const {
    replyTo: proposed,
    clear: clearReply,
    close: closeReply,
  } = useReplyTo(activeConvId);
  // An edited message answers what it answered.
  const replyTo = editing ? undefined : proposed;
  // A comment is answered in public, under it, whatever the window. In a
  // publication, anything written is a comment: on the post, or under one.
  const comment =
    replyTo?.message.content.kind === "comment" ? replyTo.message : undefined;
  const inPublication = conv?.type === "publication";
  const publication = usePublication(conv);
  const editingPost = inPublication && !!editing && !!postOf([editing]);
  // A story takes no comments: a reply to it comes as a DM. Nor text: one
  // being edited changes its time only.
  const story = publication?.kind === "story" && !editingPost;
  const editingStory = editingPost && editing?.content.kind === "story";
  const publicly = !!comment || editing?.content.kind === "comment";
  // Written for later, the window counts at that time.
  const windowOpen = at
    ? serviceWindow.hours === undefined || dayjs(at).isBefore(serviceWindow.end)
    : serviceWindow.open;
  // Anything else, with the window closed, is the one DM an Instagram comment
  // opens it for.
  const privately =
    publicly ||
    (at &&
      serviceWindow.privately &&
      !dayjs(at).isBefore(serviceWindow.privately.end))
      ? undefined
      : serviceWindow.privately;

  const inCSWindow = publicly || windowOpen || !!privately;
  // A file or a post being edited keeps going without a caption.
  const captionOnly = editing?.content.type === "file" || editingPost;

  // Templates count too: at the messages cap nothing more goes out, whatever
  // the window.
  const quotaReached = useQuotaReached("messages");
  const adminsOnly = isAdminsOnly(conv);
  const canSend = inCSWindow && !quotaReached && !story && !adminsOnly;
  const refreshUsage = useRefreshUsage();
  // Past the service's limit the database refuses the message: it has to go
  // out as several.
  const text = useTextLength(
    conv?.service,
    editingPost || editing?.content.type === "file"
      ? "file"
      : publicly || inPublication
        ? "comment"
        : "text",
    message,
  );
  const navigate = useNavigate();

  // A send the database refused for the cap: the usage catches up, and the
  // footer locks.
  const onSendError = (error: unknown) => {
    console.error(error);
    if (isQuotaError(error)) void refreshUsage();
  };

  // A locked input leads to what unlocks it: the messages usage at the cap,
  // a template once WhatsApp's window closed. Only its admins unlock a group.
  const onLockedClick = () => {
    if (adminsOnly) return;
    if (quotaReached) {
      void navigate({
        to: "/usage/$productId",
        params: { productId: "messages" },
        hash: (prevHash) => prevHash!,
      });
    } else if (!inCSWindow && conv?.service === "whatsapp") {
      toggle("templatePicker");
    }
  };

  // What's left of the customer service window, or of the comment's.
  const remaining = tick
    .locale(currentLanguage)
    .to(privately?.end ?? serviceWindow.end, true);

  // Template mode: derive from per-conv store
  const templateDraft = templateDraftEntry?.template;
  const bodyVarValues = templateDraftEntry?.bodyVarValues || [];
  const headVarValues = templateDraftEntry?.headVarValues || [];

  const templateBody = templateDraft?.components.find((c) => c.type === "BODY");
  const templateHead = templateDraft?.components.find(
    (c) => c.type === "HEADER",
  );
  const templateFoot = templateDraft?.components.find(
    (c) => c.type === "FOOTER",
  );
  const templateButtons =
    templateDraft?.components.find((c) => c.type === "BUTTONS")?.buttons ?? [];
  const buttonValues = templateButtons.map((button, place) =>
    buttonValue(button, templateDraftEntry?.buttonValues[place]),
  );

  // Numbered ({{1}}) or named ({{first_name}}): a value per variable, in
  // the order of `names`.
  const bodyVars = templateVariables(templateBody?.text);
  const headVars = templateVariables(templateHead?.text);
  const bodyExamples = templateExamples(templateBody, bodyVars);
  const headExamples = templateExamples(templateHead, headVars);
  const bodyVarCount = bodyVars.names.length;
  const headVarCount = headVars.names.length;

  const filled = (values: string[], count: number) =>
    Array.from({ length: count }, (_, i) => values[i] ?? "").every(
      (v) => v.trim() !== "",
    );
  // A header that is a file takes one each time the template is sent.
  const headKind = headerFileKind(templateDraft);
  const headFile = templateDraftEntry?.headFile;
  const [uploading, setUploading] = useState(false);
  // The chat whose template didn't go, and why its file didn't upload.
  const [failedUpload, setFailedUpload] = useState<{
    in: string;
    error: string;
  }>();

  const templateReady =
    templateDraft &&
    !uploading &&
    (!headKind || headFile) &&
    filled(bodyVarValues, bodyVarCount) &&
    filled(headVarValues, headVarCount) &&
    templateButtons.every(
      (button, place) => !buttonInput(button) || buttonValues[place],
    );

  function updateTemplateDraft(change: Partial<TemplateDraft>) {
    if (!activeConvId || !templateDraftEntry) return;
    setTemplateDraft(activeConvId, { ...templateDraftEntry, ...change });
  }

  useEffect(() => {
    if (!editableDiv.current) {
      return;
    }

    if (!canSend) {
      editableDiv.current.textContent = "";
      return;
    }

    editableDiv.current.textContent = message || "";

    // do not steal the focus from the file previewer
    if (
      !fileDrafts?.length &&
      window.matchMedia("(min-width: 768px)").matches
    ) {
      moveCursorToEnd(editableDiv.current);
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId, fileDrafts, canSend, editing?.id]);

  // Editing a scheduled template, its values go back into it, once its
  // template is read.
  const sent =
    editing?.content.type === "data" && editing.content.kind === "template"
      ? (editing.content.data as TemplateMessage["template"])
      : undefined;
  const { data: template } = useStoredTemplate(sent?.name, sent?.language.code);
  useEffect(() => {
    if (!activeConvId || !sent || !template) return;

    // A named variable's value is found by its name, a numbered one's by
    // its place.
    const valuesOf = (type: "HEADER" | "BODY") => {
      const component = template.components.find((c) => c.type === type);
      const { names, named } = templateVariables(
        component && "text" in component ? component.text : undefined,
      );
      const given = sent.components?.find(
        (component) => component.type === type.toLowerCase(),
      );
      const parameters =
        (given && "parameters" in given ? given.parameters : undefined) ?? [];
      return names.map((name, i) => {
        const parameter = named
          ? parameters.find(
              (p) => "parameter_name" in p && p.parameter_name === name,
            )
          : parameters[i];
        return parameter && "text" in parameter ? parameter.text : "";
      });
    };

    setTemplateDraft(activeConvId, {
      template,
      bodyVarValues: valuesOf("BODY"),
      headVarValues: valuesOf("HEADER"),
      buttonValues: (
        template.components.find((c) => c.type === "BUTTONS")?.buttons ?? []
      ).map((_, place) => sentButtonValue(sent, place)),
      headFile: sent.components
        ?.find((component) => component.type === "header")
        ?.parameters?.find(
          (parameter): parameter is HeaderMedia =>
            parameter.type === headerFileKind(template),
        ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id, template]);

  // The next message's time, if it is scheduled.
  const scheduled = (record: MessageInsert): MessageInsert =>
    at ? { ...record, timestamp: at } : record;

  // Sending an edit cancels the scheduled message first; from then on what is
  // written is a new message, one a refused insert leaves to send again. One
  // already gone leaves what was written to go as a new message too, at the
  // time chosen if it is still ahead.
  const replaced = async (old: MessageRow) => {
    if (await cancelScheduled(old)) {
      setScheduleDraft(activeConvId!, at ? { at } : undefined);
      return true;
    }
    setScheduleDraft(
      activeConvId!,
      at && dayjs(at).isAfter(dayjs()) ? { at } : undefined,
    );
    setLateIn(activeConvId!);
    return false;
  };

  // A post changes by cancelling its publication and writing a new one: the
  // same media and options, the caption and time from here. One already
  // published stays, and the edit is dropped.
  const replacePost = async (old: MessageRow) => {
    if (!activeConvId || !conv) return;
    const account = {
      organization_id: conv.organization_id,
      service: conv.service,
      address: conv.organization_address,
    };
    const content = rewritten(old.content, message || "");

    if (!(await cancelPublication(conv.id))) {
      stopEditing();
      return;
    }
    setScheduleDraft(activeConvId);
    setMessage("");

    const id = startPublication(account);
    const publication = useBoundStore.getState().chat.conversations.get(id)!;
    await pushConversationToDb(publication);
    const record = scheduled(newMessage(publication, content, agentId));
    pushMessageToStore(record);
    void navigate({ to: "/conversations", hash: id });
    await pushMessageToDb(record);
  };

  // Drops the edit: the scheduled message stays as it was.
  const stopEditing = () => {
    if (!activeConvId) return;
    setScheduleDraft(activeConvId);
    setMessage("");
    if (editableDiv.current) editableDiv.current.textContent = "";
    if (editing?.content.kind === "template") {
      setTemplateDraft(activeConvId, null);
    }
  };

  // Load the stored draft
  useEffect(() => {
    if (!activeConvId || !conv) {
      return;
    }

    // Note: draft is the DB stored draft; message (textDraft) is just an UI buffer
    const shouldLoadDraft = canSend && draft?.text && !message; // do not overwrite a current message

    if (shouldLoadDraft) {
      clearTimeout(timer);

      setMessage(draft.text);

      if (editableDiv.current) {
        editableDiv.current.textContent = draft.text;
        if (window.matchMedia("(min-width: 768px)").matches) {
          moveCursorToEnd(editableDiv.current);
        }
      }
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId, draft]);

  // Choosing what to answer is starting to write.
  useEffect(() => {
    if (
      replyTo &&
      canSend &&
      editableDiv.current &&
      window.matchMedia("(min-width: 768px)").matches
    ) {
      editableDiv.current.focus();
      moveCursorToEnd(editableDiv.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replyTo?.message.id]);

  const sendTextMessage = async () => {
    if (!activeConvId || !conv || (!message && !captionOnly) || text.over) {
      return;
    }

    clearTimeout(timer);

    if (editingPost) {
      await replacePost(editing!);
      return;
    }

    // If the conv has the `updated_at` unset, it means it has not been pushed to the DB yet.
    !conv.updated_at && (await pushConversationToDb(conv));

    if (editing && !(await replaced(editing))) return;
    setLateIn(undefined);

    const written = message || "";

    const re_message_id = replyTo && replyRef(replyTo.message);

    // An edited message stays where it was. A comment is answered with a
    // comment under it, filed with it in its post's publication; in a
    // publication, the rest is a comment on the post. Anything else is a
    // text naming what it answers.
    const filedIn =
      (editing && conversations.get(editing.conversation_id)) ||
      (comment && conversations.get(comment.conversation_id)) ||
      conv;
    const record = newMessage(
      filedIn,
      editing
        ? rewritten(editing.content, written)
        : comment || inPublication
          ? {
              version: "1",
              type: "data",
              kind: "comment",
              data: {},
              text: written,
              ...(re_message_id && { re_message_id }),
            }
          : {
              version: "1",
              type: "text",
              kind: "text",
              text: written,
              ...(re_message_id && { re_message_id }),
            },
      agentId,
    );

    pushMessageToStore(scheduled(record));
    await pushMessageToDb(scheduled(record));

    clearReply();
    setScheduleDraft(activeConvId);
    setMessage("");
    // TODO: optimization: combine with the updateConvExtra call - cabra 2025-01-16
    draft && saveDraft(conv, "").catch(console.error);

    if (editableDiv.current) {
      editableDiv.current.textContent = "";
    }
  };

  const sendTemplateMessage = async () => {
    if (!activeConvId || !conv || !templateDraft || !templateBody) {
      return;
    }

    // Its file goes up first: one that can't leaves everything as it was.
    let media = headFile;
    if (headKind && media instanceof File) {
      setUploading(true);
      setFailedUpload(undefined);
      try {
        media = await uploadHeader(conv.organization_id, headKind, media);
      } catch (error) {
        setFailedUpload({
          in: activeConvId,
          error: (error as { message?: string }).message ?? String(error),
        });
        throw error;
      } finally {
        setUploading(false);
      }
    }

    // If the conv has the `updated_at` unset, it means it has not been pushed to the DB yet.
    !conv.updated_at && (await pushConversationToDb(conv));

    if (editing && !(await replaced(editing))) return;
    setLateIn(undefined);

    // What Meta needs: the values.
    const components: TemplateMessage["template"]["components"] = [];

    // A named variable's value carries its name.
    const parameters = (values: string[], { names, named }: typeof bodyVars) =>
      names.map((name, i) => ({
        type: "text" as const,
        text: values[i] ?? "",
        ...(named && { parameter_name: name }),
      }));

    if (headKind && media) {
      components.push({
        type: "header",
        parameters: [media as HeaderMedia],
      });
    } else if (headVarCount > 0) {
      components.push({
        type: "header",
        parameters: parameters(headVarValues, headVars),
      });
    }

    if (bodyVarCount > 0) {
      components.push({
        type: "body",
        parameters: parameters(bodyVarValues, bodyVars),
      });
    }

    templateButtons.forEach((button, place) => {
      const component = buttonComponent(button, place, buttonValues[place]);
      if (component) components.push(component);
    });

    const template: TemplateMessage["template"] = {
      name: templateDraft.name,
      language: {
        code: templateDraft.language,
        policy: "deterministic" as const,
      },
    };

    if (components.length) {
      template.components = components;
    }

    const record = newMessage(
      conv,
      {
        version: "1",
        type: "data",
        kind: "template",
        data: template,
        // As the contact sees it, which the database fills in again.
        ...fillTemplate(templateDraft, {
          header: headVarValues,
          body: bodyVarValues,
          buttons: buttonValues,
        }),
      },
      agentId,
    );

    pushMessageToStore(scheduled(record));
    await pushMessageToDb(scheduled(record));

    setTemplateDraft(activeConvId, null);
    setScheduleDraft(activeConvId);
  };

  function debounce(fn: () => void, ms: number) {
    clearTimeout(timer);
    setTimer(setTimeout(fn, ms));
  }

  // Render template body with inline inputs for variables
  function renderTemplateBody() {
    if (!templateBody) return null;

    const parts: (string | { varIndex: number; isHeader: boolean })[] = [];

    // A variable that appears twice is one value, in two inputs.
    if (templateHead?.text) {
      for (const seg of templateSegments(templateHead.text, headVars.names)) {
        parts.push(
          typeof seg === "number" ? { varIndex: seg, isHeader: true } : seg,
        );
      }
      parts.push("\n");
    }

    for (const seg of templateSegments(templateBody.text, bodyVars.names)) {
      parts.push(
        typeof seg === "number" ? { varIndex: seg, isHeader: false } : seg,
      );
    }

    // Render footer if present
    if (templateFoot?.text) {
      parts.push("\n" + templateFoot.text);
    }

    const onEnter = () => {
      if (templateReady && window.matchMedia("(min-width: 768px)").matches) {
        sendTemplateMessage().catch(onSendError);
      }
    };
    const firstPart = parts.findIndex((part) => typeof part !== "string");
    const firstButton =
      firstPart < 0 ? templateButtons.findIndex(buttonInput) : -1;

    return (
      <div className="mx-[5px] py-[10px] min-h-[40px] max-h-40 overflow-y-auto text-[15px] leading-[20px] break-words">
        {headKind && (
          <TemplateFileInput
            kind={headKind}
            file={headFile}
            disabled={uploading}
            error={
              failedUpload?.in === activeConvId
                ? failedUpload?.error
                : undefined
            }
            onChange={(headFile) => {
              setFailedUpload(undefined);
              updateTemplateDraft({ headFile });
            }}
          />
        )}
        {parts.map((part, i) =>
          typeof part === "string" ? (
            <span key={i}>{part}</span>
          ) : (
            <TemplateVarInput
              key={i}
              placeholder={
                part.isHeader
                  ? headExamples[part.varIndex] ||
                    `{{${headVars.names[part.varIndex]}}}`
                  : bodyExamples[part.varIndex] ||
                    `{{${bodyVars.names[part.varIndex]}}}`
              }
              value={
                part.isHeader
                  ? headVarValues[part.varIndex] || ""
                  : bodyVarValues[part.varIndex] || ""
              }
              onChange={(value) => {
                if (part.isHeader) {
                  const next = [...headVarValues];
                  next[part.varIndex] = value;
                  updateTemplateDraft({ headVarValues: next });
                } else {
                  const next = [...bodyVarValues];
                  next[part.varIndex] = value;
                  updateTemplateDraft({ bodyVarValues: next });
                }
              }}
              onEnter={onEnter}
              autoFocus={i === firstPart}
            />
          ),
        )}
        {/* The buttons that take a value: a link's end, a coupon's code. */}
        {templateButtons.map((button, place) => {
          const input = buttonInput(button);
          if (!input) return null;
          return (
            <div key={place} className="mt-[6px]">
              <span>{button.text}: </span>
              <span className="text-muted-foreground">{input.prefix}</span>
              <TemplateVarInput
                placeholder={input.example || "…"}
                value={templateDraftEntry?.buttonValues[place] ?? ""}
                maxLength={button.type === "COPY_CODE" ? 20 : undefined}
                onChange={(value) => {
                  const next = templateButtons.map(
                    (_, i) => templateDraftEntry?.buttonValues[i] ?? "",
                  );
                  // A whole link pasted in keeps its end.
                  next[place] = value.startsWith(input.prefix)
                    ? value.slice(input.prefix.length)
                    : value;
                  updateTemplateDraft({ buttonValues: next });
                }}
                onEnter={onEnter}
                autoFocus={place === firstButton}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    activeConvId &&
    conv && (
      <div className="relative mx-[12px] mb-[12px] mt-[4px] lg:mt-[0px] z-10">
        {templatePicker && <TemplatePicker />}
        <div
          className={
            "text-foreground p-[5px] shadow-[0_0_4px_0px_rgba(0,0,0,0.1)]" +
            // Replying, editing or scheduling, the top corners are a
            // bubble's: they wrap what heads the composer.
            ((replyTo && !templateDraft) || editing || at || late
              ? " rounded-t-lg rounded-b-[24px]"
              : " rounded-[24px]") +
            (templateDraft
              ? " bg-incoming-chat-bubble"
              : !canSend
                ? " bg-background"
                : " bg-incoming-chat-bubble")
          }
        >
          {replyTo && !templateDraft && (
            <div className="mb-[4px]">
              <Quote message={replyTo.message} onClose={closeReply} />
            </div>
          )}
          {editing && (
            <div className="mb-[4px]">
              <Quote message={editing} onClose={stopEditing} />
            </div>
          )}
          {(at || late) && (
            <div className="flex items-center gap-[6px] px-[8px] pt-[2px] pb-[4px] text-[13px] text-muted-foreground">
              <CalendarClock className="w-[14px] h-[14px] text-primary shrink-0" />
              <span className="truncate">
                {late
                  ? t(
                      "Ya se había enviado: lo que escribiste va como un mensaje nuevo.",
                    )
                  : `${t(editing ? "Editando, programado para" : "Programado para")} ${dayjs(
                      at,
                    )
                      .locale(currentLanguage)
                      .format("ddd D MMM, HH:mm")}`}
              </span>
              {at && !editing && (
                <button
                  type="button"
                  title={t("Enviar ahora")}
                  className="cursor-pointer hover:text-foreground"
                  onClick={() => setScheduleDraft(activeConvId)}
                >
                  <X className="w-[14px] h-[14px]" />
                </button>
              )}
            </div>
          )}
          <div className="flex items-end">
            <div className="shrink-0">
              {templateDraft ? (
                <button
                  className="p-[8px] rounded-full cursor-pointer hover:bg-accent disabled:opacity-50"
                  // On its way out, a template can't be discarded.
                  disabled={uploading}
                  onClick={() => setTemplateDraft(activeConvId, null)}
                  title={t("Descartar plantilla")}
                >
                  <X className="w-[24px] h-[24px]" />
                </button>
              ) : (
                <button
                  // A comment is answered with text only, and the DM a comment
                  // opens the window for is one; so is a comment on a post. An
                  // edit keeps its files.
                  disabled={
                    !canSend ||
                    publicly ||
                    !!privately ||
                    !!editing ||
                    inPublication
                  }
                  className={
                    "p-[8px] rounded-full" +
                    (publicly || privately || editing || inPublication
                      ? " opacity-50"
                      : !canSend
                        ? ""
                        : " cursor-pointer hover:bg-accent")
                  }
                  onClick={() => fileInput.current?.click()}
                  title={t("Adjuntar")}
                >
                  <Plus className="w-[24px] h-[24px]" />
                </button>
              )}
            </div>

            <input
              disabled={!canSend}
              ref={fileInput}
              type="file"
              multiple={true}
              className="hidden"
              // TikTok sends JPG and PNG images, nothing else.
              accept={
                conv?.service === "tiktok" ? "image/jpeg,image/png" : "*/*"
              }
              onChange={(event) => {
                if (!event.target.files?.length) {
                  return;
                }

                const drafts = Array.from(event.target.files).map<FileDraft>(
                  (file) => ({
                    file,
                  }),
                );

                drafts[0].caption = message;

                setFileDrafts(drafts);
              }}
            />

            {/* Text input or template mode */}
            <div className="relative grow">
              {templateDraft ? (
                renderTemplateBody()
              ) : (
                <>
                  <div
                    ref={editableDiv}
                    contentEditable={canSend && !editingStory}
                    className={`${
                      !canSend ? "cursor-pointer" : ""
                    } outline-none mx-[5px] py-[10px] min-h-[40px] max-h-40 overflow-y-auto text-[15px] leading-[20px] break-words`}
                    onInput={(event) => {
                      if (!(event.target instanceof Element)) {
                        return;
                      }

                      // Use secure utility to sanitize and convert HTML to Markdown
                      const message = htmlToMarkdown(
                        event.currentTarget.innerHTML,
                      );

                      setMessage(message);

                      if (conv.created_at !== conv.updated_at) {
                        // no drafts for new convs, sorry!
                        debounce(() => saveDraft(conv, message), 3000); // milliseconds
                      }
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        window.matchMedia("(min-width: 768px)").matches
                      ) {
                        event.preventDefault();
                        sendTextMessage().catch(onSendError);
                      }
                    }}
                    onClick={onLockedClick}
                    title={
                      adminsOnly
                        ? t("Tu cuenta no es administradora de este grupo.")
                        : quotaReached
                          ? t(
                              "No se envían más mensajes; los recibidos siguen llegando.",
                            )
                          : privately
                            ? t(
                                "Instagram permite un mensaje privado por comentario, dentro de los 7 días. Para responder en público, responde al comentario.",
                              )
                            : inCSWindow
                              ? undefined
                              : conv.service === "whatsapp"
                                ? t(
                                    "WhatsApp cierra la conversación a las 24 horas del último mensaje recibido. Para abrir la conversación debes utilizar una plantilla.",
                                  )
                                : conv.service === "tiktok"
                                  ? t(
                                      "La conversación se cerró 48 horas después del último mensaje del contacto. Esperá a que te escriba de nuevo para responder.",
                                    )
                                  : t(
                                      "La conversación se cerró 24 horas después del último mensaje del contacto. Esperá a que te escriba de nuevo para responder.",
                                    )
                    }
                  />
                  {(!message || !canSend) && (
                    <div
                      className={
                        "absolute bottom-[1px] py-[10px] mx-[5px] max-h-[40px] text-[15px] text-muted-foreground" +
                        (canSend ? "" : " cursor-pointer")
                      }
                      onClick={() =>
                        canSend ? editableDiv.current?.focus() : onLockedClick()
                      }
                    >
                      {adminsOnly ? (
                        <span>
                          {t("Solo los administradores pueden enviar mensajes")}
                        </span>
                      ) : quotaReached ? (
                        <>
                          <span className="lg:hidden">
                            {t("Límite de mensajes alcanzado")}
                          </span>
                          <span className="hidden lg:inline">
                            {t(
                              "Límite de mensajes alcanzado, mejora el plan para seguir enviando",
                            )}
                          </span>
                        </>
                      ) : !inCSWindow && at && serviceWindow.open ? (
                        // Open now, closed by the time chosen.
                        conv.service === "whatsapp" ? (
                          <>
                            <span className="lg:hidden">
                              {t("Cerrada a esa hora")}
                            </span>
                            <span className="hidden lg:inline">
                              {t(
                                "A esa hora la conversación estará cerrada: usa una plantilla",
                              )}
                            </span>
                          </>
                        ) : (
                          <span>{t("Cerrada a esa hora")}</span>
                        )
                      ) : !inCSWindow ? (
                        conv.service === "whatsapp" ? (
                          <>
                            <span className="lg:hidden">
                              {t("Conversación cerrada")}
                            </span>
                            <span className="hidden lg:inline">
                              {t(
                                "Conversación cerrada, abre la conversación con una plantilla",
                              )}
                            </span>
                          </>
                        ) : (
                          <span>{t("Conversación cerrada")}</span>
                        )
                      ) : comment ? (
                        <span>{t("Responder en público al comentario")}</span>
                      ) : editingStory ? (
                        <span>
                          {t("Instagram no publica texto en las historias")}
                        </span>
                      ) : editingPost ? (
                        <span>{t("Escribe el texto de la publicación")}</span>
                      ) : story ? (
                        <>
                          <span className="lg:hidden">
                            {t("Las historias no reciben comentarios")}
                          </span>
                          <span className="hidden lg:inline">
                            {t(
                              "Las historias no reciben comentarios: las respuestas llegan como mensajes directos",
                            )}
                          </span>
                        </>
                      ) : inPublication ? (
                        <span>{t("Comentar en público la publicación")}</span>
                      ) : privately ? (
                        <>
                          <span className="lg:hidden">
                            {t("Mensaje privado, cerrará en")}
                          </span>
                          <span className="hidden lg:inline">
                            {t(
                              "Un mensaje privado a quien comentó, cerrará en",
                            )}
                          </span>{" "}
                          <span>{remaining}</span>
                        </>
                      ) : serviceWindow.hours !== undefined ? (
                        <>
                          <span className="lg:hidden">{t("Cerrará en")}</span>
                          <span className="hidden lg:inline">
                            {t("La conversación cerrará en")}
                          </span>{" "}
                          <span>{remaining}</span>
                        </>
                      ) : (
                        <span>{t("Escribe un mensaje")}</span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {!templateDraft && canSend && text.near && (
              <span
                className={
                  "shrink-0 self-end mx-[6px] py-[12px] text-[12px] leading-[16px] tabular-nums" +
                  (text.over ? " text-destructive" : " text-muted-foreground")
                }
              >
                {text.length}/{text.limit}
              </span>
            )}

            {/* When it goes: anywhere a service sends it later. */}
            {conv.service !== "local" && !quotaReached && !story && (
              <SchedulePicker
                at={at}
                onChange={(at) =>
                  setScheduleDraft(activeConvId, { ...schedule, at })
                }
                title={editingPost ? t("Programar publicación") : undefined}
              />
            )}

            {/* Send button */}
            <button
              disabled={
                quotaReached ||
                (templateDraft ? !templateReady : !canSend || text.over)
              }
              className={
                "p-[8px] rounded-full bg-primary disabled:opacity-50" +
                (quotaReached
                  ? ""
                  : templateDraft
                    ? templateReady
                      ? " cursor-pointer"
                      : ""
                    : !canSend || text.over
                      ? ""
                      : " cursor-pointer")
              }
              onClick={() => {
                if (quotaReached) {
                  return;
                } else if (templateDraft) {
                  templateReady && sendTemplateMessage().catch(onSendError);
                } else if (message || captionOnly) {
                  sendTextMessage().catch(onSendError);
                }
              }}
              title={
                at
                  ? t("Programar")
                  : templateDraft
                    ? t("Enviar plantilla")
                    : text.over
                      ? comment
                        ? t("Demasiado largo para un comentario")
                        : t("Demasiado largo: divídelo en varios mensajes")
                      : t("Enviar mensaje")
              }
            >
              <svg className="w-[24px] h-[24px] transition text-primary-foreground">
                <use href="/icons.svg#send" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    )
  );
}
