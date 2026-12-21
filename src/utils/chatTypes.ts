import {
  CircleDashed,
  Clapperboard,
  Image,
  type LucideIcon,
  User,
  Users,
} from "lucide-react";
import {
  type ConversationRow,
  type MessageRow,
  isMultiParty,
} from "@/supabase/client";

/**
 * What a chat is, as the list tells chats apart: with one person, with more
 * than one, or a publication by what its post is on its service.
 */
export const CHAT_TYPES = ["direct", "group", "post", "reel", "story"] as const;
export type ChatType = (typeof CHAT_TYPES)[number];
export type PublicationKind = Extract<ChatType, "post" | "reel" | "story">;

export function chatTypeLabel(
  type: ChatType,
  t: (text: string) => string,
): string {
  switch (type) {
    case "direct":
      return t("Directo");
    case "group":
      return t("Grupo");
    case "post":
      return t("Publicación");
    case "reel":
      return t("Reel");
    case "story":
      return t("Historia");
  }
}

export const CHAT_TYPE_ICONS: Record<ChatType, LucideIcon> = {
  direct: User,
  group: Users,
  post: Image,
  reel: Clapperboard,
  story: CircleDashed,
};

type PostContent = {
  type?: string;
  kind?: string;
  data?: { cover?: boolean; options?: { photo_cover_index?: number } };
  file?: { mime_type?: string; uri?: string };
  parts?: { file?: { mime_type?: string; uri?: string } }[];
};

/**
 * The file that stands for a post: its own, or its cover; of a carousel its
 * first image, and of a TikTok photo post the photo published as its cover.
 */
export function postFile(post: MessageRow) {
  const content = post.content as PostContent;
  const coverIndex =
    post.service === "tiktok"
      ? content.data?.options?.photo_cover_index
      : undefined;
  return (
    content.file ??
    (coverIndex !== undefined
      ? content.parts?.[coverIndex]?.file
      : undefined) ??
    content.parts?.find((p) => p.file?.mime_type?.startsWith("image/"))?.file ??
    content.parts?.[0]?.file
  );
}

/** The image a post shows as: its file's, when that is an image. */
export function postImage(post: MessageRow): string | undefined {
  const file = postFile(post);
  return file?.mime_type?.startsWith("image/") ? file.uri : undefined;
}

/**
 * What a post is on its service: a story, a reel, or a feed post. Instagram
 * makes a reel of a feed post's video, so one published from here as `post`
 * with a video is a reel; a cover says nothing of the medium.
 */
export function publicationKind(post: MessageRow): PublicationKind {
  const content = post.content as PostContent;
  if (content.kind === "story") return "story";
  if (content.kind === "reel") return "reel";
  if (
    post.service === "instagram" &&
    content.type === "file" &&
    !content.data?.cover &&
    content.file?.mime_type?.startsWith("video/")
  ) {
    return "reel";
  }
  return "post";
}

/** A chat's type; a publication's needs its post, a post until it is read. */
export function chatType(
  conversation: Pick<ConversationRow, "type" | "address" | "service" | "extra">,
  post: MessageRow | undefined,
): ChatType {
  if (conversation.type === "publication") {
    return post ? publicationKind(post) : "post";
  }
  return isMultiParty(conversation) ? "group" : "direct";
}
