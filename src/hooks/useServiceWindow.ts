import { useContext } from "react";
import dayjs from "dayjs";
import useBoundStore from "@/stores/useBoundStore";
import { TickContext } from "@/contexts/useTick";
import { isIncoming, isInternal, isTeamChat } from "@/supabase/client";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How a conversation can be written to now. WhatsApp (Cloud API) and
 * Instagram give a window of 24 hours from the contact's last message, TikTok
 * one of 48; `local` (internal testing) and `whatsapp-web` (unofficial bridge)
 * none. Only what the contact writes in private opens it; on Instagram, a
 * comment opens it for one DM, within 7 days of it. With the window closed,
 * the contact's latest comment's is `privately`, until it is sent: a plain
 * DM, which the dispatcher addresses to the comment. A publication has no
 * window: what is written there is a comment on the post, in public.
 */
export function useServiceWindow(convId: string | null | undefined) {
  const id = convId || "";

  const tick = useContext(TickContext); // one-minute ticks

  const service = useBoundStore(
    (store) => store.chat.conversations.get(id)?.service,
  );
  const publication = useBoundStore(
    (store) => store.chat.conversations.get(id)?.type === "publication",
  );
  const lastWord = useBoundStore((store) => {
    const teamChat = isTeamChat(store.chat.conversations.get(id));

    for (const msg of store.chat.messages.get(id)?.values() || []) {
      if (
        isIncoming(msg, store.chat.ownAgentId, teamChat) &&
        msg.content.kind !== "comment"
      ) {
        return msg.timestamp;
      }
    }
  });
  const comment = useBoundStore((store) => {
    if (service !== "instagram") return;

    const teamChat = isTeamChat(store.chat.conversations.get(id));

    for (const msg of store.chat.messages.get(id)?.values() || []) {
      if (
        isIncoming(msg, store.chat.ownAgentId, teamChat) &&
        msg.content.kind === "comment"
      ) {
        return msg;
      }
    }
  });
  // The DM that went out through it: one of ours after it, written with the
  // window closed. A failed one did not.
  const spent = useBoundStore((store) => {
    if (!comment?.external_id) return false;

    const teamChat = isTeamChat(store.chat.conversations.get(id));
    const since = Date.parse(comment.timestamp);

    // One pass, newest first, as this runs on every change of the store. A
    // message of ours went out with the window open if the contact's last word
    // before it was within 24 hours; the newest of ours since that word tells
    // for the others.
    let sent: number | undefined;
    let wordAt: number | undefined;
    for (const msg of store.chat.messages.get(id)?.values() || []) {
      const at = Date.parse(msg.timestamp);
      if (at <= since && sent === undefined) return false;
      if (msg.content.kind === "comment") continue;

      if (isIncoming(msg, store.chat.ownAgentId, teamChat)) {
        if (sent !== undefined && sent >= at + DAY_MS) return true;
        sent = undefined;
        wordAt = at;
      } else if (
        sent === undefined &&
        at > since &&
        at !== wordAt &&
        msg.sender_address === null &&
        !isInternal(msg) &&
        msg.content.kind !== "reaction" &&
        !(msg.status as { failed?: string } | null)?.failed
      ) {
        sent = at;
      }
    }

    return sent !== undefined;
  });

  // A publication has none, though its service gives one to a chat: with no
  // contact's message to count from, it would end 24 hours after 1970.
  const hours = publication
    ? undefined
    : service === "whatsapp" || service === "instagram"
      ? 24
      : service === "tiktok"
        ? 48
        : undefined;
  const end = dayjs(lastWord || 0).add(hours ?? 0, "hour");
  const open = hours === undefined || tick.isBefore(end);

  const privateEnd = dayjs(comment?.timestamp || 0).add(7, "day");
  const privately =
    !open && comment?.external_id && !spent && tick.isBefore(privateEnd)
      ? { end: privateEnd }
      : undefined;

  return { hours, end, open, privately };
}
