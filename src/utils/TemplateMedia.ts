import type {
  FilePart,
  TemplateData,
  TemplateMessage,
} from "@/supabase/client";
import { sentInteractive } from "@/components/Message/interactive";
import type {
  OutgoingDocument,
  OutgoingImage,
  OutgoingVideo,
} from "@/supabase/types/whatsapp_endpoint_types";
import { uploadAttachment } from "./MessageUtils";

/** What a template's header may carry in place of a text. */
export const TEMPLATE_MEDIA = {
  image: ["📷", "Foto"],
  video: ["🎥", "Video"],
  document: ["📄", "Documento"],
  location: ["📍", "Ubicación"],
} as const;

/** A header's file, as its template takes it. */
export type HeaderMedia = OutgoingImage | OutgoingVideo | OutgoingDocument;

type FileKind = HeaderMedia["type"];

/** The files WhatsApp takes as each, in a template. */
export const HEADER_ACCEPTS: Record<FileKind, string> = {
  image: "image/jpeg,image/png",
  video: "video/mp4,video/3gpp",
  document: "application/pdf",
};

/** The kind of file a template needs each time it is sent, if it does. */
export function headerFileKind(
  template: TemplateData | undefined,
): FileKind | undefined {
  const header = template?.components.find((c) => c.type === "HEADER");

  switch (header?.format) {
    case "IMAGE":
      return "image";
    case "VIDEO":
      return "video";
    case "DOCUMENT":
      return "document";
  }
}

/**
 * A header's file as a message's file is, to show it as one. Undefined when
 * it has no link: sent by the id of an upload of Meta's, which only Meta
 * opens.
 */
export function headerPart(
  header: { type: string } | undefined,
): FilePart | undefined {
  const kind = header?.type;
  if (kind !== "image" && kind !== "video" && kind !== "document") return;

  const file = (
    header as Partial<Record<FileKind, { link?: string; filename?: string }>>
  )[kind];
  if (!file?.link || !/^(https?|internal):\/\//.test(file.link)) return;

  return {
    type: "file",
    kind,
    file: {
      uri: file.link,
      mime_type: "",
      ...(file.filename && { name: file.filename }),
    },
  };
}

/** The file atop a template or an interactive message we sent, if it has one. */
export function sentHeaderPart(content: {
  type: string;
  kind: string;
  data?: unknown;
}): FilePart | undefined {
  if (content.type !== "data") return;

  if (content.kind === "template") {
    const { components } = content.data as TemplateMessage["template"];
    return Array.isArray(components)
      ? headerPart(components.find((c) => c.type === "header")?.parameters?.[0])
      : undefined;
  }

  const sent = sentInteractive(content);
  return sent && "header" in sent ? headerPart(sent.header) : undefined;
}

/** Stores a file to send as a header, a document under its own name. */
export async function uploadHeader(
  organizationId: string,
  kind: FileKind,
  file: File,
): Promise<HeaderMedia> {
  const link = await uploadAttachment(organizationId, file);

  switch (kind) {
    case "image":
      return { type: "image", image: { link } };
    case "video":
      return { type: "video", video: { link } };
    case "document":
      return { type: "document", document: { link, filename: file.name } };
  }
}
