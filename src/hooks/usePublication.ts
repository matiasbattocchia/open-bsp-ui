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
   * What it is called: its caption's first line, its words without marks, or
   * its kind when it has none. Uncut: where it shows, the room it has cuts it.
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
  const { translate: t } = useTranslation();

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
    name: plainText((content?.text ?? "").split("\n")[0]) || label,
    image: post && postImage(post),
    url: content?.data?.url,
  };
}
