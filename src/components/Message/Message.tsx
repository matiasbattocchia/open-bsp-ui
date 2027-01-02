import {
  type FilePart,
  type IncomingStatus,
  type MessageRow,
  type OutgoingStatus,
  type ToolInfo,
  type Direction,
  contactName,
  isTeamChat,
  messageDirection,
} from "@/supabase/client";
import AudioMessage from "./AudioMessage";
import DocumentMessage from "./DocumentMessage";
import ImageMessage from "./ImageMessage";
import VideoMessage from "./VideoMessage";
import PartsMessage, { PartsMedia } from "./PartsMessage";
import ContactsMessage from "./ContactsMessage";
import LocationMessage from "./LocationMessage";
import { blankCommentLabel, mediaCategory, unsupportedLabel } from "./media";
import MessageTime from "./MessageTime";
import { MessageContext, useMark } from "./MessageContext";
import Quote, { PostQuote, type PostQuoteData } from "./Quote";
import dayjs from "dayjs";
import { md } from "@/utils/markdown";
import { postFile, postImage, publicationKind } from "@/utils/chatTypes";
import {
  type FormEventHandler,
  type PropsWithChildren,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { BotOff, ExternalLink, Reply } from "lucide-react";
import { prettyPrintJson } from "pretty-print-json";
import { useTranslation } from "@/hooks/useTranslation";
import AvatarComponent from "@/components/Avatar";
import { useAgent } from "@/queries/useAgents";
import useBoundStore from "@/stores/useBoundStore";
import {
  senderHandle,
  useContactAddress,
} from "@/queries/useContactsAddresses";
import { useContactName } from "@/queries/useContacts";
import { sentInteractive, tapText } from "@/components/Message/interactive";
import { sentInteractiveButtons, templateButtons } from "./SentInteractive";
import { whatsappToMarkdown } from "@/utils/whatsappToMarkdown";
import { AVATAR_BG_COLORS, AVATAR_TEXT_COLORS } from "@/utils/colors";
import type { Json } from "@/supabase/db_types";
import { useQuotedMessage } from "@/queries/useQuotedMessage";
import { replyRef } from "@/utils/ReplyUtils";
import {
  LIKE,
  type Reaction,
  needsWindow,
  ownReactor,
  react as sendReaction,
  reactRef,
} from "@/utils/ReactionUtils";
import { LikeButton, ReactButton, ReactionPill } from "./Reactions";
import ScheduledActions from "./ScheduledActions";
import { postOf } from "@/utils/MessageUtils";
import {
  TEMPLATE_MEDIA,
  givenHeaderPart,
  sentHeaderPart,
} from "@/utils/TemplateMedia";
import { sentCard } from "@/utils/TemplateValues";
import TemplateCards from "./TemplateCards";
import PostMetrics from "@/components/metrics/PostMetrics";
import { isScheduled } from "@/stores/chatSlice";
import type { MessageRow as PostRow } from "@/supabase/client";
import {
  POST_KINDS,
  type PostKind,
  type SharePart,
} from "@/supabase/types/message_types";

/**
 * A publication's post as a comment quotes it: its link, caption and cover
 * (the stored one, or its image when published from here).
 */
export function postQuoteOf(row: PostRow): PostQuoteData {
  const content = row.content as { data?: { url?: string }; text?: string };
  const file = postFile(row);
  const video =
    publicationKind(row) === "reel" || file?.mime_type?.startsWith("video/");
  const thumbnail = postImage(row);
  return {
    type:
      row.service === "tiktok" ? "tiktok_post" : video ? "ig_reel" : "ig_post",
    item_id: row.external_id ?? row.id,
    ...(content.data?.url && { url: content.data.url }),
    ...(content.text && { title: content.text }),
    // The file's image: the post's, or its cover.
    ...(thumbnail && { thumbnail }),
  };
}

/** Text as stored, in standard markdown (see md), rendered. */
export function Markdown({
  content,
  direction,
  onInput,
  withoutEndingSpace,
}: {
  content: string;
  direction: Direction;
  onInput?: FormEventHandler<HTMLDivElement>;
  withoutEndingSpace?: boolean;
}) {
  const mark = useMark();

  // Hack to induce some space to not to overwrite the timestamp.
  if (!withoutEndingSpace) {
    content += "&emsp;&emsp;&emsp;";

    if (direction === "outgoing") {
      content += "&emsp;";
    }

    // The mark's letters are some 6px wide, and an em space 14.
    if (mark) {
      content += "&emsp;".repeat(Math.ceil((mark.word.length * 6) / 14));
    }
  }

  const renderedHTML = md.render(content);

  return (
    <div
      className="markdown"
      dangerouslySetInnerHTML={{ __html: renderedHTML }}
      onInput={onInput}
    />
  );
}

// TextMessage puts its header in as HTML: the template picker edits the
// values inside it. A stored header is text, values included.
function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
}

/** A template's header as HTML: its text, or the kind of media it carries. */
function templateHeader(
  header: string | { type: keyof typeof TEMPLATE_MEDIA } | undefined,
  t: (key: string) => string,
) {
  if (!header) return undefined;
  if (typeof header === "string") return escapeHtml(header);
  const [icon, label] = TEMPLATE_MEDIA[header.type] ?? ["📎", header.type];
  return `${icon} ${escapeHtml(t(label))}`;
}

/**
 * What a bubble shows atop a template or an interactive message we sent: its
 * file, where there is one to show, or its header in words.
 */
export function sentHeader(
  file: FilePart | undefined,
  header: Parameters<typeof templateHeader>[0],
  load: boolean,
  t: (key: string) => string,
): { media?: ReactNode; header?: string } {
  return file
    ? { media: <PartsMedia parts={[file]} load={load} /> }
    : { header: templateHeader(header, t) };
}

// A message taller than this (twelve lines) shows its first eight, the last
// fading out: a cut through a line reads as a broken message.
const COLLAPSE_ABOVE = 12 * 19;
const COLLAPSED_STYLE = {
  maxHeight: 8 * 19,
  maskImage: "linear-gradient(to bottom, black calc(100% - 38px), transparent)",
};

export function TextMessage({
  media,
  header,
  body,
  footer,
  buttons,
  timestamp,
  status,
  onInput,
  direction,
  type,
  fixedWidth,
  timeless,
}: {
  /** A file atop the words, as wide as a photo: the bubble takes its width. */
  media?: ReactNode;
  header?: string;
  body: string | Json;
  footer?: string;
  buttons?: ReactNode[];
  timestamp?: string;
  status?: OutgoingStatus;
  onInput?: FormEventHandler<HTMLDivElement>;
  direction: Direction;
  type?: "markdown" | "json";
  fixedWidth?: boolean;
  /** A carousel's card: the time is its message's. */
  timeless?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const { translate: t } = useTranslation();
  const mark = useMark();

  // Long is how tall it shows, not how many characters it holds: a link's
  // address is written but not shown, and a wide bubble fits more per line.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const measure = () => setLong(body.offsetHeight > COLLAPSE_ABOVE);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);
  const collapsed = long && !expanded;

  return (
    <>
      <div className="relative">
        {media}

        {/* Content */}
        <div
          className={
            "pl-[6px] pt-[6px] pb-[5px] pr-[4px]" +
            (fixedWidth || media ? " w-[320px] max-w-full" : "")
          }
        >
          {/* Header */}
          {header && (
            <div
              className="text-[15px] mb-3 font-semibold"
              dangerouslySetInnerHTML={{ __html: header }}
              onInput={onInput}
            />
          )}

          {/* Body */}
          {type === "json" ? (
            <>
              <div
                className={
                  "scrollbar-hide overflow-x-auto" +
                  (collapsed ? " overflow-y-hidden" : "")
                }
                style={collapsed ? COLLAPSED_STYLE : undefined}
              >
                <div ref={bodyRef}>
                  <pre
                    dangerouslySetInnerHTML={{
                      __html: prettyPrintJson.toHtml(body as Json, {
                        indent: 2,
                      }),
                    }}
                  />
                </div>
              </div>

              {/* This invisible inline element does not play well with Markdown block elements. */}
              {!!footer && (
                <span className="text-[11px] mx-[4px] invisible">
                  {mark && `${mark.word} `}
                  {dayjs(timestamp).format("HH:mm")}
                  {direction === "outgoing" && (
                    <span className="px-[8px] ml-[3px]"></span>
                  )}
                </span>
              )}
            </>
          ) : (
            <div
              className={
                "scrollbar-hide overflow-x-auto" +
                (collapsed ? " overflow-y-hidden" : "")
              }
              style={collapsed ? COLLAPSED_STYLE : undefined}
            >
              <div ref={bodyRef}>
                <Markdown
                  content={body as string}
                  direction={direction}
                  onInput={onInput}
                  withoutEndingSpace={!!footer || timeless}
                />
              </div>
            </div>
          )}

          {long && (
            <div
              className="text-primary cursor-pointer mt-1"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? t("ver menos...") : t("ver más...")}
            </div>
          )}

          {/* Footer */}
          {footer && (
            <div className="text-[13px] text-muted-foreground mt-1">
              {footer}
              <span className="text-[11px] mx-[4px] invisible">
                {mark && `${mark.word} `}
                {dayjs(timestamp).format("HH:mm")}
                {direction === "outgoing" && !!status && (
                  <span className="px-[8px] ml-[3px]"></span>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Timestamp */}
        {!timeless && (
          <div className="text-[11px] text-muted-foreground absolute bottom-[0px] right-[7px] flex items-center">
            <MessageTime
              timestamp={timestamp}
              status={direction === "outgoing" ? status : undefined}
            />
          </div>
        )}
      </div>

      {/* Actions */}
      {buttons?.map((text, idx) => (
        <div
          key={idx}
          className="py-3 border-t border-border text-center text-primary"
        >
          {text}
        </div>
      ))}
    </>
  );
}

function Avatar({
  agentId,
  color,
  display,
}: {
  agentId: string;
  color: string;
  display: "name" | "picture-left" | "picture-right";
}) {
  const { data: agent } = useAgent(agentId);

  if (display === "picture-left" || display === "picture-right") {
    return (
      <AvatarComponent
        src={agent?.picture}
        fallback={agent?.name.charAt(0) || "A"}
        size={28}
        className={
          `${
            (color && AVATAR_BG_COLORS[color]) || ""
          } absolute text-foreground border border-border -top-[0.25px]` +
          (display === "picture-left" ? " -left-[38px]" : " -right-[38px]")
        }
      />
    );
  }

  if (display === "name") {
    return (
      <div
        className={`text-[12.8px] truncate ${
          (color && AVATAR_TEXT_COLORS[color]) || ""
        }`}
      >
        {agent?.name || "?"}
      </div>
    );
  }
}

// Shared in/out message classes. I could not find a better way to do it. - cabra 15/05/2024
const msgRowClasses = "lg:px-[63px] px-[24px] flex";
const avatarMsgRowClasses = "lg:px-[calc(63px+38px)] px-[calc(24px+33px)] flex";

const msgBubbleClasses =
  "relative rounded-lg shadow break-words text-[14.2px] leading-[19px] p-[3px]";

const textMsgMaxWidth = " max-w-[90%] lg:max-w-[65%]";

const msgTailClasses = "w-[8px] h-[13px] absolute top-0";

// Beside the bubble, on the side away from the avatar: shown on hover. React
// nearest the bubble, Reply past it.
function MessageActions({
  onReply,
  react,
  manage,
  side,
}: {
  onReply?: () => void;
  react?: ReactNode;
  manage?: ReactNode;
  side: "left" | "right";
}) {
  const { translate: t } = useTranslation();

  if (!onReply && !react && !manage) return null;

  return (
    <div
      className={
        "absolute top-1/2 -translate-y-1/2 flex gap-[6px]" +
        (side === "right"
          ? " left-full ml-[8px]"
          : " right-full mr-[8px] flex-row-reverse")
      }
    >
      {manage}
      {react}
      {onReply && (
        <button
          type="button"
          title={t("Responder")}
          onClick={onReply}
          className="p-[6px] rounded-full bg-incoming-chat-bubble text-muted-foreground shadow cursor-pointer opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-foreground"
        >
          <Reply className="w-[16px] h-[16px]" />
        </button>
      )}
    </div>
  );
}

// Where a post is on the service, named by what it was published as: one of
// the account's shown as its media, or one a contact shared.
function PostLink({
  url,
  kind,
}: {
  url: string;
  kind: PostKind | SharePart["data"]["type"];
}) {
  const { translate: t } = useTranslation();
  const label =
    kind === "reel" || kind === "ig_reel"
      ? t("Ver reel")
      : kind === "story"
        ? t("Ver historia")
        : t("Ver publicación");

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="shrink-0 flex items-center gap-1 text-[13px] text-primary hover:underline w-fit"
    >
      <ExternalLink className="w-[14px] h-[14px]" />
      {label}
    </a>
  );
}

// What goes atop a bubble's content: the message answered, a post's link and
// values. A media bubble keeps its media's width, so what is atop fits in it.
function TopSlot({
  text,
  className = "",
  children,
}: PropsWithChildren<{ text?: boolean; className?: string }>) {
  return (
    <div className={className + (text ? "" : " w-0 min-w-full")}>
      {children}
    </div>
  );
}

// What a bubble carries beside its content: the button to react with, and
// the reactions it has, on its bottom edge.
type BubbleExtras = {
  react?: ReactNode;
  reactionPill?: ReactNode;
  // What the message's own side can do to it: a scheduled one's edit and cancel.
  manage?: ReactNode;
  // Where the account's post is on its service, beside who published it.
  postLink?: ReactNode;
};

// The space under a bubble: more after the last of a run, and room for its
// reactions, which hang below it.
function rowMargin(last: boolean | undefined, reactions: boolean) {
  if (reactions) return last ? " mb-[28px]" : " mb-[22px]";
  return last ? " mb-[12px]" : " mb-[2px]";
}

export function InMessage({
  text,
  first,
  last,
  avatar,
  senderName,
  messageId,
  quote,
  onReply,
  react,
  reactionPill,
  children,
}: PropsWithChildren<UIMessage & BubbleExtras>) {
  return (
    <div
      id={messageId && `message-${messageId}`}
      className={
        (avatar ? avatarMsgRowClasses : msgRowClasses) +
        " group justify-start" +
        rowMargin(last, !!reactionPill)
      }
    >
      <div
        className={
          // max-w-65% applies to text only but could not find a way to abstract it
          msgBubbleClasses +
          " bg-incoming-chat-bubble text-foreground" +
          (first ? " rounded-tl-none" : "") +
          (text ? textMsgMaxWidth : "")
        }
      >
        {first && (
          <>
            {avatar && <Avatar {...avatar} display="picture-left" />}
            <svg
              className={
                msgTailClasses + " text-incoming-chat-bubble -left-[8px]"
              }
            >
              <use href="/icons.svg#tail-in" />
            </svg>
          </>
        )}
        {avatar && first && (
          <div className="p-[6px] pb-0">
            <Avatar {...avatar} display="name" />
          </div>
        )}
        {first && senderName && (
          <div className="text-[12.8px] p-[6px] pb-0 text-primary font-medium">
            {senderName}
          </div>
        )}
        {quote && (
          <TopSlot text={text} className="mb-[2px]">
            {quote}
          </TopSlot>
        )}
        {children}
        <MessageActions onReply={onReply} react={react} side="right" />
        {reactionPill}
      </div>
    </div>
  );
}

export function OutMessage({
  text,
  first,
  last,
  children,
  avatar,
  internal,
  messageId,
  quote,
  onReply,
  react,
  reactionPill,
  manage,
  postLink,
}: PropsWithChildren<UIMessage & BubbleExtras>) {
  const name = !!avatar && first && <Avatar {...avatar} display="name" />;

  return (
    <div
      id={messageId && `message-${messageId}`}
      className={
        (avatar ? avatarMsgRowClasses : msgRowClasses) +
        " group justify-end" +
        rowMargin(last, !!reactionPill)
      }
    >
      <div
        className={
          // max-w-65% applies to text only but could not find a way to abstract it
          msgBubbleClasses +
          " text-foreground" +
          (first ? " rounded-tr-none" : "") +
          (text ? textMsgMaxWidth : "") +
          (internal ? " bg-incoming-chat-bubble" : " bg-outgoing-chat-bubble")
        }
      >
        {first && (
          <>
            {!!avatar && <Avatar {...avatar} display="picture-right" />}
            <svg
              className={
                msgTailClasses +
                " -right-[8px]" +
                (internal
                  ? " text-incoming-chat-bubble"
                  : " text-outgoing-chat-bubble")
              }
            >
              <use href="/icons.svg#tail-out" />
            </svg>
          </>
        )}
        {postLink ? (
          <TopSlot
            text={text}
            className="flex items-center gap-[5px] px-[6px] pt-[4px] pb-[5px]"
          >
            {name && (
              <>
                {name}
                <span className="text-muted-foreground">·</span>
              </>
            )}
            {postLink}
          </TopSlot>
        ) : (
          name && <div className="p-[6px] pb-0">{name}</div>
        )}
        {quote && (
          <TopSlot text={text} className="mb-[2px]">
            {quote}
          </TopSlot>
        )}
        {children}
        <MessageActions
          onReply={onReply}
          react={react}
          manage={manage}
          side="left"
        />
        {reactionPill}
      </div>
    </div>
  );
}

type UIMessage = {
  text?: boolean;
  first?: boolean;
  last?: boolean;
  orgName?: string;
  convName?: string;
  avatar?: { agentId: string; color: string };
  internal?: boolean;
  // Whether the conversation can hold more than one party on the peer's side
  // (see isMultiParty) — what decides if an incoming message is attributed.
  multiParty?: boolean;
  // Sender label for incoming messages from a contact, when there is more than
  // one contact it could be.
  senderName?: string;
  // What the row is found by, to go to it from a quote.
  messageId?: string;
  // The message this one answers.
  quote?: ReactNode;
  // Makes the next message answer this one, where the service can.
  onReply?: () => void;
};

// What the chat knows of a message beside the row: its reactions, and
// whether the conversation can be written to now (see useServiceWindow).
type ChatContext = {
  reactions?: Reaction[];
  windowOpen?: boolean;
};

export default function Message(
  props: UIMessage & ChatContext & { message: MessageRow },
) {
  return (
    <MessageContext.Provider value={props.message}>
      <MessageContent {...props} />
    </MessageContext.Provider>
  );
}

function MessageContent(
  props: UIMessage & ChatContext & { message: MessageRow },
) {
  const { translate: t } = useTranslation();

  const ownAgentId = useBoundStore((state) => state.chat.ownAgentId);
  const teamChat = useBoundStore((state) =>
    isTeamChat(state.chat.conversations.get(props.message.conversation_id)),
  );
  const direction = messageDirection(props.message, ownAgentId, teamChat);

  // Attribution in contact space. Where the peer's side can hold more than one
  // party, the incoming row carries its actual sender in sender_address while
  // conversation_address names the container — so resolve a friendly label for
  // it. Members are attributed by avatar instead (Chat.getAgentAvatar); this is
  // for the senders that have no agent row.
  const isGroupIncoming =
    !!props.multiParty &&
    direction === "incoming" &&
    !!props.message.sender_address;
  const { data: senderContact } = useContactAddress(
    props.message.organization_address,
    props.message.service,
    isGroupIncoming ? props.message.sender_address : undefined,
  );
  const personName = useContactName(
    isGroupIncoming
      ? {
          service: props.message.service,
          address: props.message.sender_address!,
          extra: senderContact?.extra,
        }
      : null,
  );
  const senderName = isGroupIncoming
    ? personName ||
      contactName(senderContact?.extra) ||
      senderHandle(
        props.message.service,
        props.message.sender_address!,
        senderContact,
      )
    : undefined;

  const quoted = useQuotedMessage(props.message);

  // A comment shows the post it is on, unless it answers one that shows it:
  // the one it carries (filed before publications), or read in a chat, its
  // publication's. In the publication the post heads it, and is not repeated.
  const publicationPost = useBoundStore((state) => {
    if (
      props.message.content.kind !== "comment" ||
      props.message.conversation_id === state.ui.activeConvId
    ) {
      return undefined;
    }
    for (const m of state.chat.messages
      .get(props.message.conversation_id)
      ?.values() || []) {
      if (
        m.sender_address === null &&
        (POST_KINDS as readonly string[]).includes(m.content.kind)
      ) {
        return m;
      }
    }
  });
  const post =
    props.message.content.kind === "comment"
      ? publicationPost && postQuoteOf(publicationPost)
      : props.message.content.kind === "post" &&
          props.message.content.type === "data"
        ? postQuoteOf(props.message)
        : undefined;
  const quote = quoted ? (
    <Quote message={quoted} />
  ) : (
    post && <PostQuote post={post} />
  );

  const setReplyDraft = useBoundStore(
    (state) => state.chat.setConversationReplyDraft,
  );
  // The chat it is read in, which a comment from a publication is not filed in.
  const activeConvId = useBoundStore((state) => state.ui.activeConvId);
  const onReply = replyRef(props.message)
    ? () =>
        setReplyDraft(activeConvId || props.message.conversation_id, {
          message: props.message,
        })
    : undefined;

  const reply = { messageId: props.message.id, quote, onReply };

  // Reacting, where the service takes it from us, or liking a comment; one of
  // the viewer's own, chosen again, is taken away.
  const conversation = useBoundStore((state) =>
    state.chat.conversations.get(props.message.conversation_id),
  );
  const reactTarget = reactRef(props.message, direction);
  const mine =
    props.reactions?.filter(
      (reaction) =>
        reaction.reactor === ownReactor(props.message.service, ownAgentId),
    ) ?? [];
  const onReact = (emoji: string) => {
    if (!conversation || !reactTarget) return;

    sendReaction(
      conversation,
      reactTarget,
      emoji,
      mine,
      ownAgentId || undefined,
    ).catch(console.error);
  };
  const react =
    reactTarget &&
    conversation &&
    (props.windowOpen || !needsWindow(props.message.service)) &&
    (props.message.content.kind === "comment" ? (
      <LikeButton liked={mine.length > 0} onLike={() => onReact(LIKE)} />
    ) : (
      <ReactButton mine={mine} onReact={onReact} />
    ));
  const reactionPill = !!props.reactions?.length && (
    <ReactionPill
      reactions={props.reactions}
      side={direction === "incoming" ? "left" : "right"}
    />
  );
  // A scheduled message the account wrote can be changed or cancelled until
  // its time (`local` never waits). In a publication that is its post, which
  // goes with the publication; a comment waits for the post to be out.
  const isPost =
    conversation?.type === "publication" && !!postOf([props.message]);
  const manage = isScheduled(props.message) &&
    props.message.sender_address === null &&
    props.message.service !== "local" &&
    (conversation?.type !== "publication" || isPost) && (
      <ScheduledActions message={props.message} publication={isPost} />
    );

  let content;
  let text = false;
  let fixedWidth = false;

  // A recent message's media is downloaded right away, an older one's on a
  // click.
  const recent = dayjs(props.message.timestamp).isAfter(
    dayjs().subtract(1, "day"),
  );

  let headerText: string | undefined = undefined;

  if ("tool" in props.message.content && props.message.content.tool) {
    const toolInfo = (props.message.content.tool as ToolInfo["tool"])!;

    const toolName = [
      "label" in toolInfo && toolInfo.label,
      "name" in toolInfo && toolInfo.name,
    ]
      .filter(Boolean)
      .join("__");

    if (toolInfo.event === "use") {
      headerText = `${t("Uso")}: ${toolName}`;
    } else if (toolInfo.event === "result") {
      headerText = `${t("Resultado")}: ${toolName}`;
    }

    fixedWidth = true;
  }

  if (props.message.content.type === "text") {
    content = (
      <TextMessage
        header={headerText}
        body={props.message.content.text}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "media_placeholder"
  ) {
    // A medium whose bytes were never stored, on any service. Ahead of the
    // captioned-data branch below, which would show the caption alone.
    content = (
      <TextMessage
        header={headerText}
        body={
          `_${t("Contenido multimedia no disponible")}_` +
          (props.message.content.text
            ? `\n\n${props.message.content.text}`
            : "")
        }
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "unsupported"
  ) {
    // A message the service delivered without its content, or of a type we
    // don't read: say so, in the reader's language.
    content = (
      <TextMessage
        header={headerText}
        body={`_${unsupportedLabel(props.message.content, t)}_`}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "share"
  ) {
    // A shared post is a link, not media: its url is a web page. Linked as
    // the account's own posts are, its caption below.
    const share = props.message.content.data;
    content = (
      <>
        <div className="px-[6px] pt-[3px] pb-[5px]">
          <PostLink url={share.url} kind={share.type} />
        </div>
        <TextMessage
          header={headerText}
          body={share.title ?? ""}
          type="markdown"
          direction={direction}
          timestamp={props.message.timestamp}
          status={direction === "outgoing" ? props.message.status : undefined}
          fixedWidth={fixedWidth}
        />
      </>
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "contacts"
  ) {
    content = (
      <ContactsMessage
        contacts={props.message.content.data}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        direction={direction}
      />
    );
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "location"
  ) {
    content = (
      <LocationMessage
        location={props.message.content.data}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        direction={direction}
      />
    );
  } else if (props.message.content.type === "parts") {
    // Several media in one message: a contact's attachments, or a carousel
    // the account posted. Downloaded at once while recent, as a photo is, and
    // a post always: it heads its publication.
    content = (
      <PartsMessage
        content={props.message.content}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        direction={direction}
        load={props.message.content.kind === "post" || recent}
      />
    );
  } else if (
    props.message.content.kind === "post" &&
    props.message.content.type === "data"
  ) {
    // A post known only by its id: its caption, its cover quoted atop. A post
    // with its media is a file or a bundle, shown as one.
    content = (
      <TextMessage
        header={headerText}
        body={props.message.content.text ?? ""}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "comment"
  ) {
    // What was said; the post it is on is quoted atop it.
    content = (
      <TextMessage
        header={headerText}
        body={props.message.content.text || `_${blankCommentLabel(t)}_`}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "template"
  ) {
    // A template as the contact saw it, filled in by the database at insert:
    // the body in text, beside its header, footer and buttons. An account
    // whose templates were never read sends them as written, with no text:
    // the name shows, as code, its underscores not being italics. A
    // carousel's cards go under it, each filled in the same way.
    const template = props.message.content;
    content = (
      <>
        <TextMessage
          {...sentHeader(sentHeaderPart(template), template.header, recent, t)}
          body={
            template.text
              ? whatsappToMarkdown(template.text)
              : `\`${template.data.name}\``
          }
          footer={template.footer}
          buttons={templateButtons(template.buttons)}
          type="markdown"
          direction={direction}
          timestamp={props.message.timestamp}
          status={direction === "outgoing" ? props.message.status : undefined}
          fixedWidth={fixedWidth || !!template.cards}
        />
        {template.cards && (
          <TemplateCards
            cards={template.cards.map(({ text, ...card }, place) => ({
              ...card,
              file: givenHeaderPart(sentCard(template.data, place)),
              body: text && whatsappToMarkdown(text),
            }))}
            load={recent}
            direction={direction}
          />
        )}
      </>
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.text
  ) {
    content = (
      <TextMessage
        header={headerText}
        body={props.message.content.text}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "poll"
  ) {
    const poll = props.message.content.data;
    content = (
      <TextMessage
        header={headerText}
        body={
          `📊 *${poll.question}*\n\n` +
          poll.options.map((option) => `- ${option}`).join("\n") +
          `\n\n_${
            poll.selectable_count === 1
              ? t("Selecciona una opción")
              : t("Selecciona una o más opciones")
          }_`
        }
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "poll_vote"
  ) {
    const vote = props.message.content.data;
    content = (
      <TextMessage
        header={headerText}
        body={
          `🗳️ ${vote.question}\n\n` +
          (vote.selected.length
            ? vote.selected.map((option) => `✓ *${option}*`).join("\n")
            : `_${t("Voto retirado")}_`) +
          (vote.results?.length
            ? "\n\n" +
              vote.results
                .map((result) => `${result.option} · ${result.votes}`)
                .join("\n")
            : "")
        }
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "order"
  ) {
    const order = props.message.content.data;
    content = (
      <TextMessage
        header={headerText}
        body={
          `🛒 *${t("Pedido")}*\n\n` +
          order.product_items
            .map(
              (item) =>
                `- ${item.quantity} × ${item.name ?? item.product_retailer_id} · ${item.item_price} ${item.currency}`,
            )
            .join("\n") +
          (order.text ? `\n\n_${order.text}_` : "")
        }
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (
    props.message.content.type === "data" &&
    props.message.content.kind === "group_invite"
  ) {
    const invite = props.message.content.data;
    content = (
      <TextMessage
        header={headerText}
        body={
          `👥 ${t("Invitación al grupo")} *${invite.name ?? invite.group}*` +
          (props.message.content.text
            ? `\n\n${props.message.content.text}`
            : "")
        }
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (tapText(props.message.content) !== null) {
    // A tap on a reply button, a list row or a template's quick reply reads
    // as what was tapped; an interactive type we don't model keeps the JSON.
    content = (
      <TextMessage
        header={headerText}
        body={tapText(props.message.content)!}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (sentInteractive(props.message.content)) {
    // An interactive message we sent, as the contact saw it: header, body and
    // footer, its buttons below, as a template's are. A media header shows
    // its file, as a template's does.
    const sent = sentInteractive(props.message.content)!;
    const header = "header" in sent ? sent.header : undefined;
    content = (
      <TextMessage
        {...sentHeader(
          sentHeaderPart(props.message.content),
          header?.type === "text" ? header.text : header,
          recent,
          t,
        )}
        body={sent.body?.text ?? ""}
        footer={"footer" in sent ? sent.footer?.text : undefined}
        buttons={sentInteractiveButtons(sent, t)}
        type="markdown"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (props.message.content.type === "data") {
    content = (
      <TextMessage
        header={headerText}
        body={props.message.content.data}
        type="json"
        direction={direction}
        timestamp={props.message.timestamp}
        status={direction === "outgoing" ? props.message.status : undefined}
        fixedWidth={fixedWidth}
      />
    );
    text = true;
  } else if (props.message.content.type === "file") {
    // Resolve the renderer by kind first, falling back to MIME (see
    // mediaCategory). This keeps the Instagram "native" kinds — a shared reel
    // (ig_reel/reel) is a video, a post/story is decided by MIME — rendering
    // correctly even when the stored MIME is wrong.
    const category = mediaCategory(
      props.message.content.kind,
      props.message.content.file.mime_type || "",
    );

    if (category === "audio") {
      content = (
        <AudioMessage
          {...{
            message: props.message,
            orgName: props.orgName || "",
            convName: props.convName || "",
          }}
        />
      );
    } else if (category === "video") {
      content = <VideoMessage {...props.message} />;
    } else if (category === "image") {
      content = <ImageMessage {...props.message} />;
    } else {
      content = <DocumentMessage {...props.message} />;
    }
  }

  // A post shown as its media links to itself atop them, as one known only by
  // its id does through its quote. In its publication, its values follow.
  const postUrl =
    props.message.sender_address === null &&
    (POST_KINDS as readonly string[]).includes(props.message.content.kind) &&
    props.message.content.type !== "data" &&
    (props.message.content as { data?: { url?: string } }).data?.url;
  const postLink = postUrl && (
    <PostLink url={postUrl} kind={props.message.content.kind as PostKind} />
  );
  if (isPost) {
    content = (
      <>
        <TopSlot text={text}>
          <PostMetrics post={props.message} />
        </TopSlot>
        {content}
      </>
    );
  }
  const extras = { react, reactionPill, manage, postLink };

  // What a deleted message said stays, faded: its time says it's deleted.
  if ((props.message.status as { deleted?: string } | null)?.deleted) {
    content = <div className="opacity-60">{content}</div>;
  }

  // Said once of what they wrote in a row, and not once they wrote again.
  const skipped =
    props.last && !!(props.message.status as IncomingStatus | null)?.skipped;
  const last = props.last && !skipped;

  return (
    <>
      {direction === "incoming" && (
        <InMessage
          {...{
            ...props,
            ...reply,
            ...extras,
            last,
            text,
            fixedWidth,
            senderName,
          }}
        >
          {content}
        </InMessage>
      )}
      {(direction === "outgoing" || direction === "internal") && (
        <OutMessage
          {...{
            ...props,
            ...reply,
            ...extras,
            last,
            text,
            internal: direction === "internal",
            fixedWidth,
          }}
        >
          {content}
        </OutMessage>
      )}
      {skipped && (
        <SkippedNote avatar={!!props.avatar} own={direction !== "incoming"} />
      )}
    </>
  );
}

// Under a message the AI agent chose not to answer: to the members, its silence
// looks like a failure.
function SkippedNote({ avatar, own }: { avatar: boolean; own: boolean }) {
  const { translate: t } = useTranslation();

  return (
    <div
      className={
        (avatar ? avatarMsgRowClasses : msgRowClasses) +
        " items-center gap-[5px] mt-[3px] mb-[12px] text-[12.8px] text-muted-foreground" +
        (own ? " justify-end" : "")
      }
    >
      <BotOff className="w-[14px] h-[14px] shrink-0" />
      {t("El agente eligió no responder")}
    </div>
  );
}
