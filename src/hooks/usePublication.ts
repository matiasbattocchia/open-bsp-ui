import dayjs from "dayjs";
import "dayjs/locale/es";
import "dayjs/locale/pt";
import useBoundStore from "@/stores/useBoundStore";
import { useTranslation } from "@/hooks/useTranslation";
import type { ConversationRow, MessageRow } from "@/supabase/client";
import { postOf } from "@/utils/MessageUtils";
import {
  type PublicationKind,
  chatTypeLabel,
  postImage,
  publicationKind,
} from "@/utils/chatTypes";
import { plainText } from "@/utils/markdown";

export type Publication = {
  /** Its post, once the store has it. */
  post?: MessageRow;
  kind: PublicationKind;
  /** What the kind reads as: Post, Reel, Story. */
  label: string;
  /**
   * What it is called: its caption's first line, its words without marks;
   * without one, when it goes out, as Instagram's archive dates stories; a new
   * post until it has one. Uncut: where it shows, the room it has cuts it.
   */
  name: string;
  /** The image it shows as (see postImage). */
  image?: string;
  /** Its permalink, once published. */
  url?: string;
};

/** A publication as the list and the header show it; undefined for a chat. */
export function usePublication(
  conversation: ConversationRow | undefined,
): Publication | undefined {
  const { translate: t, currentLanguage } = useTranslation();

  // A post not published yet waits among the scheduled.
  const post = useBoundStore((state) =>
    conversation?.type === "publication"
      ? postOf([
          ...(state.chat.messages.get(conversation.id)?.values() || []),
          ...(state.chat.scheduled.get(conversation.id)?.values() || []),
        ])
      : undefined,
  );

  if (conversation?.type !== "publication") return undefined;

  const kind = post ? publicationKind(post) : "post";
  const label = chatTypeLabel(kind, t);
  const content = post?.content as
    | { text?: string; data?: { url?: string } }
    | undefined;

  return {
    post,
    kind,
    label,
    name:
      plainText((content?.text ?? "").split("\n")[0]) ||
      (post
        ? dated(post.timestamp, currentLanguage)
        : conversation.updated_at
          ? label
          : t("Nueva publicación")),
    image: post && postImage(post),
    url: content?.data?.url,
  };
}

/** A moment as a title: its day and time, and its year when not this one. */
function dated(timestamp: string, language: string): string {
  const moment = dayjs(timestamp).locale(language);
  return moment.format(
    moment.isSame(dayjs(), "year") ? "D MMM, HH:mm" : "D MMM YYYY, HH:mm",
  );
}
