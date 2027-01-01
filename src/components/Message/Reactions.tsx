import { useState } from "react";
import { Popover } from "antd";
import { Heart, SmilePlus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgents } from "@/queries/useAgents";
import {
  senderHandle,
  useContactAddress,
} from "@/queries/useContactsAddresses";
import { useContactName } from "@/queries/useContacts";
import { contactName } from "@/supabase/client";
import type { Reaction } from "@/utils/ReactionUtils";

// The quick six, as WhatsApp offers them.
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

/** Who left a reaction: a member by name, a contact as the chat names them. */
function ReactorName({ reaction }: { reaction: Reaction }) {
  const { translate: t } = useTranslation();
  const { data: agents } = useCurrentAgents();
  const { row } = reaction;

  const contact = row.agent_id ? undefined : row.sender_address;
  const { data: address } = useContactAddress(
    row.organization_address,
    row.service,
    contact,
  );
  const personName = useContactName(
    contact
      ? { service: row.service, address: contact, extra: address?.extra }
      : null,
  );

  if (row.agent_id) {
    return <>{agents?.find((a) => a.id === row.agent_id)?.name || "?"}</>;
  }
  if (!contact) {
    // Reacted from outside OpenBSP: the account's phone or device.
    return <>{t("Esta cuenta")}</>;
  }
  return (
    <>
      {personName ||
        contactName(address?.extra) ||
        senderHandle(row.service, contact, address)}
    </>
  );
}

/**
 * A message's reactions, on its bubble's bottom edge: the emojis left most,
 * how many reactors where more than one, who left which on hover.
 */
export function ReactionPill({
  reactions,
  side,
}: {
  reactions: Reaction[];
  side: "left" | "right";
}) {
  const counts = new Map<string, number>();
  for (const { emoji } of reactions) {
    counts.set(emoji, (counts.get(emoji) ?? 0) + 1);
  }
  const emojis = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([emoji]) => emoji);

  return (
    <Popover
      trigger={["hover", "click"]}
      content={
        <div className="flex flex-col gap-[6px] text-[13px] max-w-[240px]">
          {reactions.map((reaction) => (
            <div
              key={`${reaction.reactor}:${reaction.emoji}`}
              className="flex items-center gap-[8px]"
            >
              <span className="text-[16px] leading-none">{reaction.emoji}</span>
              <span className="truncate">
                <ReactorName reaction={reaction} />
              </span>
            </div>
          ))}
        </div>
      }
    >
      <div
        className={
          "absolute -bottom-[20px] z-10 flex items-center gap-[2px] h-[24px] px-[6px] rounded-full bg-incoming-chat-bubble border border-border shadow-sm text-[14px] leading-none cursor-pointer select-none" +
          (side === "left" ? " left-[8px]" : " right-[8px]")
        }
      >
        {emojis.map((emoji) => (
          <span key={emoji}>{emoji}</span>
        ))}
        {reactions.length > 1 && (
          <span className="text-[12px] text-muted-foreground ml-[2px]">
            {reactions.length}
          </span>
        )}
      </div>
    </Popover>
  );
}

// Beside the bubble, as Reply is: shown on hover.
const actionClasses =
  "p-[6px] rounded-full bg-incoming-chat-bubble text-muted-foreground shadow cursor-pointer transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-foreground";

/** A comment's like, given or taken back. */
export function LikeButton({
  liked,
  onLike,
}: {
  liked: boolean;
  onLike: () => void;
}) {
  const { translate: t } = useTranslation();

  return (
    <button
      type="button"
      title={liked ? t("Quitar me gusta") : t("Dar me gusta")}
      aria-pressed={liked}
      onClick={onLike}
      className={actionClasses + " opacity-0"}
    >
      <Heart
        className={
          "w-[16px] h-[16px]" + (liked ? " fill-red-500 text-red-500" : "")
        }
      />
    </button>
  );
}

/**
 * Beside the bubble on hover, as Reply is: the quick six to react with. One
 * of the viewer's own, chosen again, takes it away.
 */
export function ReactButton({
  mine,
  onReact,
}: {
  mine: Reaction[];
  onReact: (emoji: string) => void;
}) {
  const { translate: t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="top"
      arrow={false}
      styles={{ container: { padding: 4, borderRadius: 9999 } }}
      content={
        <div className="flex gap-[2px]">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setOpen(false);
                onReact(emoji);
              }}
              className={
                "w-[36px] h-[36px] rounded-full text-[22px] leading-none cursor-pointer transition-transform hover:scale-125" +
                (mine.some((reaction) => reaction.emoji === emoji)
                  ? " bg-accent"
                  : "")
              }
            >
              {emoji}
            </button>
          ))}
        </div>
      }
    >
      <button
        type="button"
        title={t("Reaccionar")}
        className={actionClasses + (open ? " opacity-100" : " opacity-0")}
      >
        <SmilePlus className="w-[16px] h-[16px]" />
      </button>
    </Popover>
  );
}
