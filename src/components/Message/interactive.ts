import type {
  ButtonMessage,
  InteractiveMessage,
} from "@/supabase/types/whatsapp_webhook_message_types";

/**
 * An interactive reply as markdown, so the text bubble renders it instead of
 * the JSON fallback printing its shape at whoever is reading the
 * conversation.
 *
 * WhatsApp shows the option the user tapped as an ordinary message, so the
 * title alone is the faithful rendering; a list row's description, when it
 * has one, goes on a second line.
 *
 * The webhook stores `message.interactive` unchanged, so types we don't model
 * reach this too (a Flow's `nfm_reply`, a `call_permission_reply`, …): null
 * for those, which keep the JSON fallback.
 */
export function interactiveToMarkdown(
  data: InteractiveMessage["interactive"],
): string | null {
  switch (data?.type) {
    case "button_reply":
      return data.button_reply.title;
    case "list_reply": {
      const { title, description } = data.list_reply;
      return description ? `${title}\n${description}` : title;
    }
    default:
      return null;
  }
}

/**
 * What a contact tapped, as text: a reply button or a list row
 * (`interactive`), or a template's quick reply (`button`, its text). Null for
 * anything else.
 */
export function tapText(content: {
  type: string;
  kind: string;
  data?: unknown;
}): string | null {
  if (content.type !== "data") return null;
  if (content.kind === "interactive") {
    return interactiveToMarkdown(
      content.data as InteractiveMessage["interactive"],
    );
  }
  if (content.kind === "button") {
    return (content.data as ButtonMessage["button"] | undefined)?.text || null;
  }
  return null;
}
