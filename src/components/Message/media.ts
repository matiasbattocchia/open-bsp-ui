import type { FilePart, Part } from "@/supabase/client";
import type {
  Contact,
  Location,
} from "@/supabase/types/whatsapp_webhook_message_types";

export type MediaCategory = "audio" | "image" | "video" | "document";

/**
 * Resolves a file part to the renderer category it should use.
 *
 * Some kinds are unambiguous and map directly regardless of MIME — a sticker is
 * always an image, and so is the picture a comment is. The rest (a story can be a photo or a video, and the generic
 * "media" kind has no fixed shape) are decided by the MIME type. The native IG
 * "file" kind (e.g. a shared pdf) and WhatsApp "document" are always documents.
 *
 * Shared posts/reels are not handled here: they are not files but `share` data
 * parts (a link card), since their url is a web permalink, not media.
 */
export function mediaCategory(
  kind: FilePart["kind"],
  mime: string,
): MediaCategory {
  switch (kind) {
    case "audio":
      return "audio";
    case "image":
    case "sticker":
    case "comment":
      return "image";
    case "video":
      return "video";
    case "file":
    case "document":
      return "document";
  }

  // Ambiguous kinds (media, story, ig_story, story_mention, story_reply) — fall
  // back to the MIME type.
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return "document";
}

/** Whether a file is a sticker an <img> can't show: a video (Telegram's), or
 * a Lottie animation (Telegram's .tgs, WhatsApp's .was). A WebP that moves is
 * an image. */
export function isAnimatedSticker(part: FilePart): boolean {
  const mime = part.file.mime_type;
  return part.kind === "sticker" && !!mime && !mime.startsWith("image/");
}

type Translate = (text: string) => string;

/** What a shared post is, by where it's from. */
export function shareLabel(type: string, t: Translate): string {
  switch (type) {
    case "tiktok_post":
      return t("Publicación de TikTok");
    case "ig_reel":
    case "reel":
      return t("Reel");
    default:
      return t("Publicación");
  }
}

/** A shared contact's name, if its card has one. */
export function sharedContactName(contact: Contact): string | undefined {
  return contact.name?.formatted_name || contact.name?.first_name || undefined;
}

/** Shared contacts in a line: the first one's name, and how many more. */
export function contactsLabel(contacts: Contact[], t: Translate): string {
  const name = (contacts[0] && sharedContactName(contacts[0])) || t("Contacto");
  return `👤 ${name}${contacts.length > 1 ? ` +${contacts.length - 1}` : ""}`;
}

/** A shared location in a line: its name, else its address. */
export function locationLabel(location: Location, t: Translate): string {
  return `📍 ${location.name || location.address || t("Ubicación")}`;
}

/** Where a shared location is on a map. By its coordinates: the `url` it may
 * carry is the sender's, often the place's own website. */
export function locationUrl({ latitude, longitude }: Location): string {
  const query = encodeURIComponent(`${latitude},${longitude}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/** Why a message can't be shown: the service's region rule, or its type. */
export function unsupportedLabel(
  content: { data?: { type?: string }; text?: string },
  t: Translate,
): string {
  if (content.data?.type === "region") {
    return t(
      "TikTok no comparte los mensajes del Espacio Económico Europeo, Suiza o el Reino Unido.",
    );
  }
  if (content.data?.type === "undecryptable") {
    return t("No se pudo descifrar el mensaje");
  }
  if (content.data?.type === "viewOnce") {
    return t("Foto o video de una sola vez: solo se ve en el teléfono");
  }
  if (content.data?.type === "senderDrop") {
    return t(
      "Mensaje de un grupo con chat restringido: solo se ve en el teléfono",
    );
  }

  return t("Mensaje no compatible");
}

/** What a comment with no text says: a sticker's comes that way from TikTok,
 * with nothing that tells what it was. */
export function blankCommentLabel(t: Translate): string {
  return t("Comentario sin texto (quizás un sticker)");
}

/**
 * What a bundle shows of each of its parts, in order: a photo or a video in
 * its grid, any other file below it, and a gap where a medium was not stored.
 */
export type BundleMedium =
  | { kind: "image"; part: FilePart }
  | { kind: "video"; part: FilePart }
  | { kind: "file"; part: FilePart }
  | { kind: "missing" };

export function bundleMedia(parts: Part[]): BundleMedium[] {
  return parts.flatMap((part): BundleMedium[] => {
    if (part.type === "file") {
      const category = mediaCategory(part.kind, part.file.mime_type || "");
      return [
        category === "image" || category === "video"
          ? { kind: category, part }
          : { kind: "file", part },
      ];
    }
    // A medium that was not stored (see withoutMedia): its place is kept.
    if (part.type === "data" && (part.kind as string) === "media_placeholder") {
      return [{ kind: "missing" }];
    }
    return [];
  });
}

/** A bundle's words: a carousel's caption, the text sent with attachments. */
export function bundleText(content: {
  text?: string;
  parts: Part[];
}): string | undefined {
  const texts = [
    content.text,
    ...content.parts.map((part) =>
      part.type === "text" ? part.text : undefined,
    ),
  ].filter(Boolean);
  return texts.length ? texts.join("\n\n") : undefined;
}

/** A bundle in a few words, and the icon it goes with: 3 photos, 2 videos. */
export function bundleLabel(
  media: BundleMedium[],
  t: Translate,
): { icon: "image" | "video" | "document"; text: string } {
  const visual = media.filter((m) => m.kind !== "file");
  const kinds = new Set(media.map((m) => m.kind));

  if (kinds.size === 1 && kinds.has("image")) {
    return { icon: "image", text: `${media.length} ${t("fotos")}` };
  }
  if (kinds.size === 1 && kinds.has("video")) {
    return { icon: "video", text: `${media.length} ${t("videos")}` };
  }
  return {
    icon: visual.length ? "image" : "document",
    text: `${media.length} ${t("adjuntos")}`,
  };
}
