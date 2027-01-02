import { type ReactNode } from "react";
import { ExternalLink, X } from "lucide-react";
import { interactiveText } from "./interactive";
import {
  type MessageRow,
  contactName,
  isMultiParty,
  isTeamChat,
  messageDirection,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgents } from "@/queries/useAgents";
import {
  senderHandle,
  useContactAddress,
} from "@/queries/useContactsAddresses";
import { useContactName } from "@/queries/useContacts";
import { useCurrentOrganization } from "@/queries/useOrganizations";
import { useMediaUrl, useStoredImage } from "@/queries/useStoredImage";
import { scrollToMessage } from "@/utils/ReplyUtils";
import { plainText } from "@/utils/markdown";
import { sentHeaderPart } from "@/utils/TemplateMedia";
import { whatsappToMarkdown } from "@/utils/whatsappToMarkdown";
import { mediaPreview } from "../ChatListItem";
import {
  blankCommentLabel,
  bundleMedia,
  contactsLabel,
  isAnimatedSticker,
  locationLabel,
  mediaCategory,
  shareLabel,
  unsupportedLabel,
} from "./media";

type Translate = (text: string) => string;

/** What a quote shows of a message: its words, or what it is. */
function summary(
  message: MessageRow,
  t: Translate,
): { icon?: ReactNode; text: ReactNode } {
  const { content } = message;

  if (
    content.type === "file" ||
    content.type === "parts" ||
    (content.type === "data" && content.kind === "media_placeholder")
  ) {
    const { mediaIcon, mediaPreviewContent } = mediaPreview(t, message);
    return {
      icon: mediaIcon,
      text:
        (content.type !== "parts" && content.text && plainText(content.text)) ||
        mediaPreviewContent,
    };
  }

  if (content.type === "text") return { text: plainText(content.text) };

  if (content.kind === "comment") {
    return {
      text: content.text
        ? `${t("Comentario")}: ${plainText(content.text)}`
        : blankCommentLabel(t),
    };
  }
  if (content.kind === "share") {
    return {
      icon: (
        <ExternalLink className="w-[14px] h-[14px] mt-[2px] mr-[3px] shrink-0" />
      ),
      text: shareLabel(content.data.type, t),
    };
  }
  if (content.kind === "poll") return { text: `📊 ${content.data.question}` };
  if (content.kind === "contacts") {
    return { text: contactsLabel(content.data, t) };
  }
  if (content.kind === "location") {
    return { text: locationLabel(content.data, t) };
  }
  if (content.kind === "unsupported") {
    return { text: unsupportedLabel(content, t) };
  }
  if (content.kind === "template") {
    return {
      text: content.text
        ? plainText(whatsappToMarkdown(content.text))
        : content.data.name,
    };
  }
  const interactive = interactiveText(content);
  if (interactive !== null) return { text: interactive };

  return {
    text:
      "text" in content && typeof content.text === "string"
        ? plainText(content.text)
        : "",
  };
}

/**
 * A message as a reply shows it: who said it and a line of it, in the bubble
 * that answers it and in the composer while answering. Clicking it goes to
 * the message.
 */
export default function Quote({
  message,
  onClose,
}: {
  message: MessageRow;
  onClose?: () => void;
}) {
  const { translate: t } = useTranslation();

  const ownAgentId = useBoundStore((state) => state.chat.ownAgentId);
  const conversation = useBoundStore((state) =>
    state.chat.conversations.get(message.conversation_id),
  );
  const incoming =
    messageDirection(message, ownAgentId, isTeamChat(conversation)) ===
    "incoming";

  const { data: agents } = useCurrentAgents();
  const { data: org } = useCurrentOrganization();
  const { data: contact } = useContactAddress(
    message.organization_address,
    message.service,
    message.agent_id ? undefined : message.sender_address,
  );
  const personName = useContactName(
    !message.agent_id && message.sender_address
      ? {
          service: message.service,
          address: message.sender_address,
          extra: contact?.extra,
        }
      : null,
  );

  // Members by name, me as such; a contact by the name a member keeps, else
  // the one the address book gives, else the conversation's when it is with
  // them alone.
  const author =
    ownAgentId && message.agent_id === ownAgentId
      ? t("Tú")
      : message.agent_id
        ? agents?.find((agent) => agent.id === message.agent_id)?.name || "?"
        : message.sender_address
          ? personName ||
            contactName(contact?.extra) ||
            (conversation && !isMultiParty(conversation)
              ? conversation.name
              : undefined) ||
            senderHandle(message.service, message.sender_address, contact)
          : org?.name || "?";

  const { icon, text } = summary(message, t);

  // An image shows itself once the chat has it.
  const blob = useBoundStore(
    (state) => state.chat.mediaLoads.get(message.id)?.blob,
  );
  const image =
    message.content.type === "file" &&
    !isAnimatedSticker(message.content) &&
    mediaCategory(
      message.content.kind,
      message.content.file.mime_type || "",
    ) === "image";
  const picture = useObjectUrl(image ? blob : undefined);
  // A bundle's first photo, or a template's, once the bubble has it.
  const header = sentHeaderPart(message.content);
  const photo = useMediaUrl(
    bundleMedia(
      message.content.type === "parts"
        ? message.content.parts
        : header
          ? [header]
          : [],
    ).flatMap((m) => (m.kind === "image" ? [m.part.file.uri] : []))[0],
    false,
  );

  return (
    <QuoteFrame
      incoming={incoming}
      title={author}
      icon={icon}
      text={text}
      thumbnail={picture ?? photo}
      onClick={() => scrollToMessage(message.id)}
      onClose={onClose}
    />
  );
}

/**
 * The post a comment is on, atop the comment, as a reply quotes a message:
 * what it is, its caption and its cover, linking to the post.
 */
/** A post as a quote shows it: what it is, its link, caption and cover. */
export type PostQuoteData = {
  type: "ig_post" | "ig_reel" | "reel" | "tiktok_post";
  item_id: string;
  url?: string;
  title?: string;
  thumbnail?: string;
};

export function PostQuote({ post }: { post: PostQuoteData }) {
  const { translate: t } = useTranslation();

  const cover = useStoredImage(post.thumbnail);

  return (
    <QuoteFrame
      title={shareLabel(post.type, t)}
      text={post.title}
      thumbnail={cover}
      thumbnailPending={!!post.thumbnail}
      href={post.url}
    />
  );
}

/**
 * A quote's look: a bar in the color of who said it, their name over a line
 * of it, and a picture of it to the right. A link with `href`, opened apart.
 */
function QuoteFrame({
  incoming,
  title,
  icon,
  text,
  thumbnail,
  thumbnailPending,
  href,
  onClick,
  onClose,
}: {
  incoming?: boolean;
  title: ReactNode;
  icon?: ReactNode;
  text?: ReactNode;
  thumbnail?: string;
  // The picture is coming: its place is kept.
  thumbnailPending?: boolean;
  href?: string;
  onClick?: () => void;
  onClose?: () => void;
}) {
  const { translate: t } = useTranslation();

  const className =
    "flex min-w-0 overflow-hidden rounded-[7.5px] bg-black/5 dark:bg-white/10" +
    (href || onClick ? " cursor-pointer" : "");

  const body = (
    <>
      <div
        className={
          "w-[4px] shrink-0 " + (incoming ? "bg-sky-500" : "bg-primary")
        }
      />
      <div className="grow min-w-0 px-[8px] py-[5px]">
        <div
          className={
            "text-[12.8px] font-medium truncate " +
            (incoming ? "text-sky-600 dark:text-sky-400" : "text-primary")
          }
        >
          {title}
        </div>
        {text && (
          <div className="flex text-[13px] leading-[18px] text-muted-foreground">
            {icon}
            <span
              className={
                "break-words min-w-0 " +
                (onClose ? "line-clamp-2" : "line-clamp-3")
              }
            >
              {text}
            </span>
          </div>
        )}
      </div>
      {thumbnail ? (
        <img
          src={thumbnail}
          alt=""
          className="w-[60px] min-h-[60px] object-cover shrink-0"
        />
      ) : (
        thumbnailPending && (
          <div className="w-[60px] min-h-[60px] shrink-0 bg-black/5 dark:bg-white/10" />
        )
      )}
      {onClose && (
        <button
          type="button"
          className="self-start p-[8px] text-muted-foreground hover:text-foreground cursor-pointer"
          title={t("Cancelar respuesta")}
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        >
          <X className="w-[20px] h-[20px]" />
        </button>
      )}
    </>
  );

  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {body}
    </a>
  ) : (
    <div className={className} onClick={onClick}>
      {body}
    </div>
  );
}
