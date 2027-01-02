import type { TemplateData } from "@/supabase/client";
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
