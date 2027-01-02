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
  product: ["🛍️", "Producto"],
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

/**
 * The kind of file a template, or a card of it, needs each time it is sent,
 * if it does.
 */
export function headerFileKind(
  components: TemplateData["components"],
): FileKind | undefined {
  const header = components.find((c) => c.type === "HEADER");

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
  // A blob: is a file chosen here, not stored yet.
  if (!file?.link || !/^(https?:\/\/|internal:\/\/|blob:)/.test(file.link)) {
    return;
  }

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

/** The file a sent template, or a card of it, gives its header. */
export function givenHeaderPart(
  components: { type: string }[] | undefined,
): FilePart | undefined {
  if (!Array.isArray(components)) return;
  const header = components.find((c) => c.type === "header") as
    | { parameters?: { type: string }[] }
    | undefined;
  return headerPart(header?.parameters?.[0]);
}

/** The file atop a template or an interactive message we sent, if it has one. */
export function sentHeaderPart(content: {
  type: string;
  kind: string;
  data?: unknown;
}): FilePart | undefined {
  if (content.type !== "data") return;

  if (content.kind === "template") {
    return givenHeaderPart(
      (content.data as TemplateMessage["template"]).components,
    );
  }

  const sent = sentInteractive(content);
  return sent && "header" in sent ? headerPart(sent.header) : undefined;
}

function headerMedia(
  kind: FileKind,
  link: string,
  filename?: string,
): HeaderMedia {
  switch (kind) {
    case "image":
      return { type: "image", image: { link } };
    case "video":
      return { type: "video", video: { link } };
    case "document":
      return { type: "document", document: { link, filename } };
  }
}

/** The file Meta reviewed a template, or a card of it, with. */
export function sampleMedia(
  components: TemplateData["components"],
): HeaderMedia | undefined {
  const kind = headerFileKind(components);
  const header = components.find((c) => c.type === "HEADER");
  if (!kind || !header || header.format === "TEXT") return;

  const link = header.example?.header_handle?.[0];
  return link ? headerMedia(kind, link) : undefined;
}

/** Stores a file to send as a header, a document under its own name. */
export async function uploadHeader(
  organizationId: string,
  kind: FileKind,
  file: File,
): Promise<HeaderMedia> {
  const link = await uploadAttachment(organizationId, file);
  return headerMedia(kind, link, file.name);
}
