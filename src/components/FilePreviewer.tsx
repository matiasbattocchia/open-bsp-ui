import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";
import { X, Plus } from "lucide-react";
import PillToggle, { type PillOption } from "@/components/PillToggle";
import PostOptionsPicker, { pick } from "@/components/PostOptionsPicker";
import type {
  OutgoingMessage,
  PostKind,
  PostOptions,
} from "@/supabase/types/message_types";

import useBoundStore from "@/stores/useBoundStore";
import { type FileDraft } from "@/stores/chatSlice";
import {
  isImage,
  extension,
  iconName,
  fileSize,
} from "@/components/Message/DocumentMessage";
import {
  attachmentUri,
  cancelPublication,
  newMessage,
  pushMessageToDb,
  pushMessageToStore,
  uploadAttachment,
} from "@/utils/MessageUtils";
import {
  POST_MEDIA,
  pushConversationToDb,
  saveDraft,
} from "@/utils/ConversationUtils";
import { useCurrentAgent } from "@/queries/useAgents";
import { textLength, useTextLength } from "@/queries/useTextLimit";
import { moveCursorToEnd } from "@/utils/UtilityFunctions";
import { htmlToMarkdown } from "@/utils/htmlToMarkdown";
import { replyRef } from "@/utils/ReplyUtils";
import { useReplyTo } from "@/hooks/useReplyTo";
import SchedulePicker from "./SchedulePicker";
import dayjs from "dayjs";

const isVideo = (type: string) => type.startsWith("video/");

const FilePreviewer = () => {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const { data: agent } = useCurrentAgent();
  const agentId = agent?.id;
  const activeConvId = useBoundStore((store) => store.ui.activeConvId);
  const conv = useBoundStore((store) =>
    store.chat.conversations.get(store.ui.activeConvId || ""),
  );
  const drafts = useBoundStore((store) =>
    store.chat.fileDrafts.get(store.ui.activeConvId || ""),
  );
  const textDraft = useBoundStore((store) =>
    store.chat.textDrafts.get(store.ui.activeConvId || ""),
  );
  const setConversationFileDrafts = useBoundStore(
    (store) => store.chat.setConversationFileDrafts,
  );
  const setConversationFileDraftCaption = useBoundStore(
    (store) => store.chat.setConversationFileDraftCaption,
  );
  const setConversationTextDraft = useBoundStore(
    (store) => store.chat.setConversationTextDraft,
  );
  const draft = useBoundStore((store) =>
    store.chat.membershipExtras.get(store.ui.activeConvId || ""),
  )?.draft;
  const setMediaLoad = useBoundStore((store) => store.chat.setMediaLoad);
  const removeConversation = useBoundStore(
    (store) => store.chat.removeConversation,
  );
  const removeMessage = useBoundStore((store) => store.chat.removeMessage);
  // The time the composer schedules its next message for: the files go then.
  const at = useBoundStore(
    (store) => store.chat.scheduleDrafts.get(store.ui.activeConvId || "")?.at,
  );
  const setScheduleDraft = useBoundStore(
    (store) => store.chat.setConversationScheduleDraft,
  );
  const { replyTo, clear: clearReply } = useReplyTo(activeConvId);

  const [previewIndex, setPreviewIndex] = useState(0);
  // In a publication the files are its post: one caption, the first file's,
  // and an order, which dragging a thumbnail changes.
  const posting = conv?.type === "publication";
  const captionIndex = posting ? 0 : previewIndex;
  // What was chosen for each post being written, by its publication.
  const [choices, setChoices] = useState<
    Record<string, { kind?: PostKind; options?: PostOptions }>
  >({});
  const chosen = choices[activeConvId || ""] ?? {};
  const choose = (choice: typeof chosen) =>
    setChoices({ ...choices, [activeConvId || ""]: { ...chosen, ...choice } });
  const [dragged, setDragged] = useState<number>();
  const [sending, setSending] = useState(false);
  // Why the post didn't go: its media didn't upload, or the database refused it.
  const [failed, setFailed] = useState<string>();
  // Closing a post with a caption asks first.
  const [discarding, setDiscarding] = useState(false);

  const editableDiv = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPreviewIndex(0);
    setFailed(undefined);
    setDiscarding(false);
  }, [activeConvId]);

  useEffect(() => {
    if (!editableDiv.current || !drafts) {
      return;
    }

    editableDiv.current.textContent = drafts[captionIndex].caption || "";
    moveCursorToEnd(editableDiv.current);
    editableDiv.current.focus();
  }, [drafts?.length, captionIndex]);

  const unloadDrafts = () => {
    if (!activeConvId || !drafts) {
      return;
    }

    const textDraft = drafts
      .map((draft) => draft.caption)
      .filter((caption) => !!caption)
      .join("\n\n");

    setConversationTextDraft(activeConvId, textDraft || "");
  };

  const resetFiles = () => {
    if (!activeConvId) {
      return;
    }

    setPreviewIndex(0);
    setConversationFileDrafts(activeConvId, []);
  };

  // TODO: should be able to quit pressing ESC - cabra 01/06/2024
  const quitPreviewer = () => {
    // First unload, then reset to populate the textDraft
    unloadDrafts();
    resetFiles();
  };

  // A post is its files: closing them discards it, back to where it started.
  // One the database refused may have left its publication there.
  const discardPost = async () => {
    if (!activeConvId || sending) return;
    await navigate({ to: "/conversations/new" });
    setConversationFileDrafts(activeConvId, []);
    setScheduleDraft(activeConvId);
    if (!failed || !(await cancelPublication(activeConvId))) {
      removeConversation(activeConvId);
    }
  };

  const close = () => {
    if (!posting) quitPreviewer();
    else if (drafts?.[0].caption) setDiscarding(true);
    else discardPost().catch(console.error);
  };

  const removeFile = (index: number) => {
    if (!activeConvId || !drafts) {
      return;
    }

    if (drafts.length === 1) {
      quitPreviewer();
      return;
    }

    const draftsCopy = Array.from(drafts);
    draftsCopy.splice(index, 1); // or just use Array.toSpliced instead of shallow copying
    if (posting) {
      // The caption is the post's, on whatever file is first.
      draftsCopy[0] = { ...draftsCopy[0], caption: drafts[0].caption };
    }

    setConversationFileDrafts(activeConvId, draftsCopy);

    if (index <= previewIndex && previewIndex > 0) {
      setPreviewIndex(previewIndex - 1);
    }
  };

  const addFiles = (files: FileList | null) => {
    if (!files || !activeConvId || !drafts) {
      return;
    }

    // Published, a publication takes no more files.
    if (posting && !drafts.length) {
      return;
    }

    const newDrafts = Array.from(files).map<FileDraft>((file) => ({ file }));

    if (!drafts.length) {
      newDrafts[0].caption = textDraft;
    }

    setConversationFileDrafts(activeConvId, drafts.concat(newDrafts));
    setPreviewIndex(drafts.length); // set the index on the first of the new files
  };

  // Handle paste events
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const files = e.clipboardData?.files;

      if (!activeConvId || !files?.length) {
        return;
      }

      e.preventDefault();
      addFiles(files);
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [activeConvId, addFiles]);

  const previewDraft = drafts && drafts[previewIndex];

  // What the post is published as. Instagram's kinds always show, those its
  // files can't be with why; several files make a carousel, a post. TikTok has
  // no kinds.
  const single = drafts?.length === 1;
  const video = !!drafts?.some((draft) => isVideo(draft.file.type));
  const carousel = `${t("Carrusel")} · ${drafts?.length}`;
  const kinds: PillOption<PostKind>[] =
    conv?.service === "instagram"
      ? [
          {
            value: "post",
            label: single ? t("Publicación") : carousel,
            ...(single &&
              video && {
                disabled: true,
                title: t("Instagram publica un solo video como reel"),
              }),
          },
          {
            value: "reel",
            label: t("Reel"),
            ...(!(single && video) && {
              disabled: true,
              title: t("Un reel es un solo video"),
            }),
          },
          {
            value: "story",
            label: t("Historia"),
            ...(!single && {
              disabled: true,
              title: t("Una historia es una sola foto o un solo video"),
            }),
          },
        ]
      : [];
  const possible = kinds.filter((kind) => !kind.disabled);
  const kind =
    (possible.find(({ value }) => value === chosen.kind) ?? possible[0])
      ?.value ?? "post";
  // Instagram publishes no text on a story: what was written stays for a
  // post, should the kind change back.
  const captioned = !(posting && kind === "story");
  const options = pick(conv?.service ?? "", kind, video, chosen.options ?? {});

  // Dropped on another thumbnail, a file takes its place.
  const move = (from: number, to: number) => {
    if (!activeConvId || !drafts || from === to) return;
    const reordered = Array.from(drafts);
    const [file] = reordered.splice(from, 1);
    reordered.splice(to, 0, file);
    // The caption stays the post's, on whatever file is first.
    const caption = drafts[0].caption;
    setConversationFileDrafts(
      activeConvId,
      reordered.map((draft, i) => ({
        ...draft,
        caption: i === 0 ? caption : undefined,
      })),
    );
    setPreviewIndex(to);
  };

  // A caption past the service's limit is refused by the database, and so is
  // every file after it: none go out until each fits.
  const caption = useTextLength(
    conv?.service,
    "file",
    drafts?.[captionIndex]?.caption,
  );
  const captionsOver =
    captioned &&
    caption.limit != null &&
    !!drafts?.some((draft) => textLength(draft.caption) > caption.limit!);

  const sendMediaMessages = async () => {
    if (!activeConvId || !conv || !drafts || captionsOver) {
      return;
    }

    // If the conv has the `updated_at` unset, it means it has not been pushed to the DB yet.
    !conv.updated_at && (await pushConversationToDb(conv));

    // The first file answers what the composer was answering; a comment is
    // answered with text only.
    let re_message_id =
      replyTo && replyTo.message.content.kind !== "comment"
        ? replyRef(replyTo.message)
        : undefined;

    for (const draft of drafts) {
      const fileKind = isImage(draft.file.type) ? "image" : "document";

      const record = newMessage(
        conv,
        {
          version: "1",
          type: "file",
          kind: fileKind,
          file: {
            uri: await attachmentUri(conv.organization_id, draft.file),
            mime_type: draft.file.type,
            name: draft.file.name,
            size: draft.file.size,
          },
          text: draft.caption, // caption
          ...(re_message_id && { re_message_id }),
        },
        agentId,
        draft.file,
      );

      setMediaLoad(record.id!, {
        type: "upload",
        status: "pending",
        blob: draft.file,
      });

      pushMessageToStore(at ? { ...record, timestamp: at } : record);
      re_message_id = undefined;
    }

    setScheduleDraft(activeConvId);

    if (replyTo && replyTo.message.content.kind !== "comment") clearReply();

    setConversationTextDraft(activeConvId, "");
    draft && saveDraft(conv, "").catch(console.error);
    resetFiles();
  };

  // The post, one row: a medium of its kind, or several in a bundle. Its
  // media go up first; the publication is written with it.
  const sendPost = async () => {
    if (!activeConvId || !conv || !drafts?.length || captionsOver || sending) {
      return;
    }

    setSending(true);
    setFailed(undefined);
    try {
      const uris = await Promise.all(
        drafts.map((draft) =>
          uploadAttachment(conv.organization_id, draft.file),
        ),
      );
      const fileOf = (i: number) => ({
        uri: uris[i],
        mime_type: drafts[i].file.type,
        name: drafts[i].file.name,
        size: drafts[i].file.size,
      });
      const text = (captioned && drafts[0].caption) || undefined;
      const data = Object.keys(options).length ? { options } : {};

      const content = single
        ? { version: "1", type: "file", kind, file: fileOf(0), text, data }
        : {
            version: "1",
            type: "parts",
            kind: "post",
            text,
            data,
            parts: drafts.map((draft, i) => ({
              type: "file",
              kind: isVideo(draft.file.type) ? "video" : "image",
              file: fileOf(i),
            })),
          };

      !conv.updated_at && (await pushConversationToDb(conv));

      const record = newMessage(conv, content as OutgoingMessage, agentId);
      const stamped = at ? { ...record, timestamp: at } : record;
      pushMessageToStore(stamped);
      try {
        await pushMessageToDb(stamped);
      } catch (error) {
        // Refused, it is still being written.
        removeMessage(stamped.id!);
        throw error;
      }

      setScheduleDraft(activeConvId);
      setConversationTextDraft(activeConvId, "");
      resetFiles();
    } catch (error) {
      // The database's errors are plain objects.
      setFailed((error as { message?: string }).message ?? String(error));
      throw error;
    } finally {
      setSending(false);
    }
  };

  const send = () =>
    (posting ? sendPost() : sendMediaMessages()).catch(console.error);

  /**
   * File Picker TODO
   *
   * 2. Contención de la previsualización (ahora atado con alambre)
   * 3. Badge botón enviar
   * 4. Placeholder caption ("escribe un mensaje")
   * 7. Cartel de previsualización no disponible
   * 8. Borrador en ChatListItem (si guarda borrador y se cierra, el borrador permanece y escribe el mensaje)
   * 9. Títulos (tooltips) botones?
   */
  return (
    activeConvId &&
    previewDraft && (
      <div className="flex flex-col bg-background text-foreground z-50 absolute top-[60px] h-[calc(100dvh-60px)] w-full">
        {/* Close button - Filename */}
        <div className="py-[8px] px-[16px] min-h-[60px] flex justify-between items-center">
          {discarding ? (
            <button
              className="shrink-0 px-[14px] py-[6px] rounded-full border border-destructive text-destructive text-[14px]"
              onMouseLeave={() => setDiscarding(false)}
              onClick={() => void discardPost().catch(console.error)}
            >
              {t("¿Descartar publicación?")}
            </button>
          ) : (
            <button
              className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px] disabled:opacity-50"
              title={t("Cerrar")}
              // On its way out, a post can't be discarded.
              disabled={sending}
              onClick={close}
            >
              <X className="w-[24px] h-[24px]" />
            </button>
          )}

          <div
            className={
              "grow justify-center items-center md:mx-[16px] md:pr-[24px]" +
              // On a phone there is no room for both.
              (discarding ? " hidden md:flex" : " flex")
            }
          >
            {posting && kinds.length ? (
              <PillToggle
                options={kinds}
                value={kind}
                onChange={(kind) => choose({ kind })}
              />
            ) : posting && !single ? (
              <span className="text-[14px]">{carousel}</span>
            ) : (
              <span className="text-[14px]">{previewDraft.file.name}</span>
            )}
          </div>

          {posting && conv && (
            <PostOptionsPicker
              service={conv.service}
              kind={kind}
              video={video}
              options={options}
              onChange={(options) => choose({ options })}
            />
          )}
        </div>

        {/* Preview area */}
        <div className="grow flex flex-col items-center justify-center m-[16px]">
          {isImage(previewDraft.file.type) ? (
            <img
              src={URL.createObjectURL(previewDraft.file)}
              className="max-h-[25vw] max-w-[25hw] shadow"
            /> // TODO: not to memoize URL.createObjectURL could be potentially *stupid* - cabra 30/05/2024
          ) : isVideo(previewDraft.file.type) ? (
            <video
              src={URL.createObjectURL(previewDraft.file)}
              className="max-h-[40vh] max-w-full shadow"
              controls
            />
          ) : (
            <>
              <img
                src={iconName(previewDraft.file.name)}
                height={90}
                className="shadow"
              />

              <div className="text-gray-dark py-[3px] text-[12px]">
                <span className="uppercase">
                  {extension(previewDraft.file.name)}
                </span>
                <span className="mx-[3px]">•</span>
                <span>{fileSize(previewDraft.file.size)}</span>
              </div>
            </>
          )}
        </div>

        {/* Caption input */}
        <div className="shrink-0 py-[8px] mx-[16px] md:mx-[80px] flex justify-center items-center">
          {!captioned && (
            <div className="grow max-w-[650px] py-[10px] px-[16px] text-[15px] leading-[24px] text-center text-muted-foreground">
              {t("Instagram no publica texto en las historias")}
            </div>
          )}
          <div
            className={
              "relative grow max-w-[650px]" + (captioned ? "" : " hidden")
            }
          >
            <div
              ref={editableDiv}
              contentEditable
              className="w-full py-[10px] px-[16px] bg-incoming-chat-bubble rounded-lg outline-none max-h-20 overflow-y-auto text-[17px] leading-[24px] break-words"
              onInput={(event) => {
                if (!(event.target instanceof Element)) {
                  return;
                }

                setConversationFileDraftCaption(
                  activeConvId,
                  captionIndex,
                  htmlToMarkdown(event.currentTarget.innerHTML),
                );
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            {!drafts[captionIndex].caption && (
              <div
                className="absolute top-[10px] left-[16px] text-[17px] leading-[24px] text-muted-foreground pointer-events-none"
                onClick={() => editableDiv.current?.focus()}
              >
                {posting
                  ? t("Escribe el texto de la publicación")
                  : t("Escribe un mensaje")}
              </div>
            )}
          </div>
          {failed && (
            <span className="shrink-0 ml-[8px] text-[13px] text-destructive">
              {t("No se pudo publicar")}: {failed}
            </span>
          )}
          {captioned && caption.near && (
            <span
              className={
                "shrink-0 ml-[8px] text-[12px] tabular-nums" +
                (caption.over ? " text-destructive" : " text-muted-foreground")
              }
            >
              {caption.length}/{caption.limit}
            </span>
          )}
        </div>

        {/* Carousel */}
        <div className="flex justify-between items-center mx-[16px] py-[16px]">
          {/* Files */}
          <div className="grow flex justify-center items-center md:mx-[16px] mt-[4px] min-w-0 md:pl-[60px]">
            <div className="flex justify-center items-center overflow-x-auto">
              {drafts.map((draft, index) => {
                return (
                  <div
                    className={
                      "w-[52px] h-[52px] mx-[5px] mt-[8px] mb-[10px] shrink-0 rounded-sm flex justify-center items-center relative cursor-pointer group hover:after:content-[''] hover:after:absolute hover:after:inset-0 hover:after:bg-gradient-to-b hover:after:from-black/50 hover:after:to-transparent hover:after:rounded-sm" +
                      (previewIndex === index
                        ? " ring ring-[3px] ring-primary"
                        : " border border-border")
                    }
                    key={index}
                    onClick={() => {
                      setPreviewIndex(index);
                    }}
                    draggable={posting && !single}
                    onDragStart={() => setDragged(index)}
                    onDragOver={(event) => posting && event.preventDefault()}
                    onDrop={() => {
                      if (dragged !== undefined) move(dragged, index);
                      setDragged(undefined);
                    }}
                  >
                    {/* A post keeps one file at least. */}
                    {!(posting && single) && (
                      <button
                        className="top-[1px] right-[1px] absolute z-10 hidden group-hover:block cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation(); // prevent image being deleted from being selected
                          removeFile(index);
                        }}
                      >
                        <X className="w-[14px] h-[14px] text-white" />
                      </button>
                    )}

                    {isImage(draft.file.type) ? (
                      <img
                        src={URL.createObjectURL(draft.file)} // TODO: this is potentially *stupid* - cabra 30/05/2024
                        className="object-cover w-[50px] h-[50px] rounded-sm"
                      />
                    ) : isVideo(draft.file.type) ? (
                      <video
                        src={URL.createObjectURL(draft.file)}
                        className="object-cover w-[50px] h-[50px] rounded-sm"
                        muted
                      />
                    ) : (
                      <img
                        src={iconName(draft.file.name)}
                        width={26}
                        height={30}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div>
              {/* Add files */}
              <div>
                <input
                  ref={fileInput}
                  type="file"
                  multiple={true}
                  accept={
                    (posting && conv && POST_MEDIA[conv.service]) || "*/*"
                  }
                  className="hidden"
                  onChange={(event) => {
                    addFiles(event.target.files);
                  }}
                />
                <button
                  className="border border-foreground mx-[5px] mt-[8px] mb-[10px] w-[52px] h-[52px] rounded-sm flex justify-center items-center cursor-pointer"
                  onClick={() => fileInput.current?.click()}
                >
                  <Plus className="w-[24px] h-[24px]" />
                </button>
              </div>
            </div>
          </div>

          {/* When they go, and the send button */}
          <div className="mx-4 mt-1 flex items-center gap-[8px]">
            {conv && conv.service !== "local" && activeConvId && (
              <SchedulePicker
                at={at}
                onChange={(at) => setScheduleDraft(activeConvId, { at })}
                title={posting ? t("Programar publicación") : undefined}
              />
            )}
            <button
              onClick={() => void send()}
              disabled={captionsOver || sending}
              className={
                "h-[60px] w-[60px] bg-primary rounded-full flex justify-center items-center shadow-lg disabled:opacity-50" +
                (captionsOver || sending ? "" : " cursor-pointer")
              }
              title={
                captionsOver
                  ? t("Demasiado largo: divídelo en varios mensajes")
                  : at
                    ? `${t("Programado para")} ${dayjs(at)
                        .locale(currentLanguage)
                        .format("ddd D MMM, HH:mm")}`
                    : posting
                      ? t("Publicar")
                      : undefined
              }
            >
              <svg className="mb-[1px] ml-[4px] w-[24px] h-[24px] text-primary-foreground transition">
                <use href="/icons.svg#send" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    )
  );
};

export default FilePreviewer;
