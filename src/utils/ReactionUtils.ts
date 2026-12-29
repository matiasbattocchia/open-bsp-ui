import dayjs from "dayjs";
import {
  type ConversationRow,
  type Direction,
  type MessageRow,
  type ReactionPart,
  isInternal,
  messageDirection,
} from "@/supabase/client";
import { POST_KINDS } from "@/supabase/types/message_types";
import {
  newMessage,
  pushMessageToDb,
  pushMessageToStore,
} from "./MessageUtils";

/**
 * One reactor's reaction on a message, as it stands: the latest event of
 * theirs, from the row that made it.
 */
export type Reaction = {
  /** Who: `us` for the account (one reaction for all its members and AI),
   * a contact by their address, a Slack member by their agent. */
  reactor: string;
  /** What shows: the Unicode emoji, else the service's name for it. */
  emoji: string;
  name?: string;
  unicode?: string;
  row: MessageRow;
};

type ReactionData = ReactionPart["data"];

/**
 * A reaction row's event: what was added or removed. Legacy rows are text,
 * the emoji their text, a removal empty.
 */
function reactionEvent(row: MessageRow): ReactionData | undefined {
  const content = row.content;
  if (content.kind !== "reaction") return;
  if (content.type === "data") return content.data as ReactionData;
  if (content.type === "text") {
    return content.text
      ? { action: "added", name: content.text, unicode: content.text }
      : { action: "removed" };
  }
}

export function isReaction(row: MessageRow): boolean {
  return row.content.kind === "reaction";
}

/** A reaction row that takes one away: nothing to show for it. */
export function isRemoval(row: MessageRow): boolean {
  return reactionEvent(row)?.action === "removed";
}

/**
 * An emoji in its color form. Telegram sends some bare ("❤", "❤‍🔥", "🤷‍♂"),
 * which reads as a text symbol, and as another emoji than "❤️".
 */
function colorEmoji(emoji: string): string {
  return emoji.replace(
    /(?!\p{Emoji_Presentation})\p{Extended_Pictographic}(?!\ufe0e|\ufe0f|\p{Emoji_Modifier})/gu,
    "$&\ufe0f",
  );
}

/** What a reaction row shows: its emoji, or nothing for a removal. */
export function reactionEmoji(row: MessageRow): string | undefined {
  const event = reactionEvent(row);
  if (!event || event.action === "removed") return;
  if (event.unicode) return colorEmoji(event.unicode);
  return event.name && `:${event.name}:`;
}

/**
 * Who reacted: the account is one reactor on every service but Slack, where
 * each member reacts as themselves.
 */
function reactorOf(row: MessageRow, direction: Direction): string | undefined {
  if (direction === "incoming") return row.sender_address ?? undefined;
  if (row.service === "slack") return row.agent_id ?? undefined;
  return "us";
}

/** Which reactor is the viewer: see reactorOf. */
export function ownReactor(
  service: string,
  ownAgentId: string | null | undefined,
) {
  return service === "slack" ? ownAgentId || undefined : "us";
}

/**
 * The reactions on each message, by the service id of the message they name.
 * Each reactor's latest event counts; a removal leaves them none, and a send
 * that failed changed nothing. `rows` is most recent first, as the store
 * keeps it.
 */
export function foldReactions(
  rows: MessageRow[],
  ownAgentId: string | null | undefined,
  teamChat: boolean,
): Map<string, Reaction[]> {
  const seen = new Set<string>();
  const reactions = new Map<string, Reaction[]>();

  for (const row of rows) {
    const target = row.content.re_message_id;
    if (!isReaction(row) || !target) continue;
    if ((row.status as { failed?: string } | null)?.failed) continue;

    const event = reactionEvent(row);
    const reactor = reactorOf(row, messageDirection(row, ownAgentId, teamChat));
    if (!event || !reactor) continue;

    // One reaction per reactor; on Slack, one per reactor and emoji.
    const key = [
      target,
      reactor,
      ...(row.service === "slack" ? [event.name || event.unicode] : []),
    ].join("\u0000");
    if (seen.has(key)) continue;
    seen.add(key);

    const emoji = reactionEmoji(row);
    if (!emoji) continue;

    const list = reactions.get(target) ?? [];
    list.push({
      reactor,
      emoji,
      name: event.name,
      unicode: event.unicode,
      row,
    });
    reactions.set(target, list);
  }

  return reactions;
}

// What a reaction can't be put on: another reaction or a vote, or a post.
const UNREACTABLE = ["reaction", "poll_vote", ...POST_KINDS];

/** The one reaction a comment takes: its like. */
export const LIKE = "❤️";

/**
 * The id a reaction to a message names, where the service takes one from
 * us: WhatsApp on what the contact sent, within 30 days; Instagram, WhatsApp
 * Web, Slack and Telegram on either side's. TikTok takes none on a message,
 * and is the one that takes a comment's like. A service with a window
 * (WhatsApp, Instagram) takes it only while it is open: see needsWindow.
 */
export function reactRef(
  message: MessageRow,
  direction: Direction,
): string | undefined {
  if (isInternal(message) || !message.external_id) return;
  if (UNREACTABLE.includes(message.content.kind)) return;

  if (message.content.kind === "comment") {
    return message.service === "tiktok" && direction === "incoming"
      ? message.external_id
      : undefined;
  }

  switch (message.service) {
    case "whatsapp":
      if (direction !== "incoming") return;
      if (dayjs(message.timestamp).isBefore(dayjs().subtract(30, "day"))) {
        return;
      }
      return message.external_id;
    case "instagram":
    case "whatsapp-web":
    case "slack":
    case "telegram":
      return message.external_id;
  }
}

/** Whether a reaction is sent as a message is: only while the window is. */
export function needsWindow(service: string): boolean {
  return service === "whatsapp" || service === "instagram";
}

/**
 * Reacts to a message with an emoji, or takes it away: choosing one of the
 * viewer's own reactions again removes it, naming what it removes, which
 * Slack needs. Another emoji replaces the viewer's reaction where a reactor
 * has one, and adds to them on Slack.
 */
export async function react(
  conversation: ConversationRow,
  target: string,
  emoji: string,
  mine: Reaction[],
  agentId: string | undefined,
) {
  const same = mine.find((reaction) => reaction.emoji === emoji);
  const data: ReactionData = same
    ? {
        action: "removed",
        ...(same.name && { name: same.name }),
        ...(same.unicode && { unicode: same.unicode }),
      }
    : { action: "added", unicode: emoji };

  const record = newMessage(
    conversation,
    {
      version: "1",
      type: "data",
      kind: "reaction",
      data,
      re_message_id: target,
    },
    agentId,
  );

  pushMessageToStore(record);
  await pushMessageToDb(record);
}
