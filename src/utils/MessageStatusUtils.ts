import { type OutgoingStatus } from "@/supabase/client";
// @ts-expect-error no type declarations for the core-js-pure submodule
import toReversedUntyped from "core-js-pure/actual/array/to-reversed";

// Array.prototype.toReversed, polyfilled — not in the ES2022 lib we target.
const toReversed = toReversedUntyped as <T>(items: readonly T[]) => T[];

const outgoingStatusHierarchy = [
  "pending",
  "held_for_quality_assessment",
  "accepted",
  "sent",
  "delivered",
  "read",
  "played",
  "failed",
] as const;

/** A status as shown: the hierarchy's levels, and `scheduled` for a message
 * waiting for a later time (pending, its timestamp or `rescheduled` ahead). */
export type DisplayStatus =
  | (typeof outgoingStatusHierarchy)[number]
  | "scheduled";

/**
 * The highest of the hierarchy's levels a status holds; `scheduled` for one
 * still pending whose message's `timestamp` (written to go out later) or
 * `rescheduled` is ahead.
 */
export function getHighestStatus(
  status: OutgoingStatus,
  timestamp?: string,
): DisplayStatus {
  if (!status) {
    return "pending";
  }

  for (const level of toReversed(outgoingStatusHierarchy)) {
    if (level in status) {
      const later = status.rescheduled ?? timestamp;
      return level === "pending" && later && Date.parse(later) > Date.now()
        ? "scheduled"
        : level;
    }
  }

  return "pending";
}

/**
 * One line for an error kept in `status.errors`, whatever wrote it: a string
 * (a dispatcher's own), a service's error object (WhatsApp's webhook errors,
 * a Graph `{error: {...}}`, Slack's `{error: "..."}`) or a refused insert
 * (`message`, `details`, `hint`).
 */
export function describeError(error: unknown): string {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return String(error);

  const e = error as Record<string, unknown>;
  if (e.error && typeof e.error === "object") return describeError(e.error);

  const lines = [
    e.title,
    e.message,
    (e.error_data as { details?: unknown } | undefined)?.details,
    e.details,
    e.hint,
    typeof e.error === "string" ? e.error : undefined,
  ].filter((line): line is string => typeof line === "string" && !!line);

  const text = [...new Set(lines)].join(" ");
  const code =
    typeof e.code === "number" || typeof e.code === "string"
      ? ` (${e.code})`
      : "";

  return text ? text + code : JSON.stringify(error);
}

/**
 * For a given status string return the corresponding icon and color to be applied
 * @param status
 * @returns { icon: string, color: string }
 */
export function getStatusIcon(status: DisplayStatus): {
  icon: string;
  color: string;
} {
  switch (status) {
    case "pending":
    case "held_for_quality_assessment":
      return {
        icon: "clock",
        color: "",
      };
    case "scheduled":
      return {
        icon: "calendar",
        color: "",
      };
    case "accepted":
    case "sent":
      return {
        icon: "check",
        color: "",
      };
    case "delivered":
      return {
        icon: "double-check",
        color: "",
      };
    case "read":
    case "played":
      return {
        icon: "double-check",
        color: "text-primary",
      };
    case "failed":
      return {
        icon: "x",
        color: "text-destructive",
      };
    default:
      return { icon: "", color: "" };
  }
}

/*
const markMessagesAsRead = async (ids: string[]) => {
  const promises = ids.map(async (id) => {
    const { error } = await MessageService.updateIncomingMessage(id, {
      status: {
        read: dayjs().toISOString(),
      },
    });

    if (error) {
      console.error(`Could not mark as read incoming message with id ${id}`);
      throw error;
    }
  });

  const responses = await Promise.all(promises);
};
*/
