import { useEffect, useLayoutEffect, useRef } from "react";
import dayjs from "dayjs";
import localizedFormat from "dayjs/plugin/localizedFormat";
dayjs.extend(localizedFormat);
import useBoundStore from "@/stores/useBoundStore";
import Message from "./Message/Message";
import {
  type IncomingStatus,
  type MessageRow,
  isInternal,
  isMultiParty,
  isTeamChat,
  messageDirection,
} from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentOrganization } from "@/queries/useOrganizations";
import { useCurrentAgent } from "@/queries/useAgents";
import { AVATAR_COLORS } from "@/utils/colors";
import { foldReactions, isReaction } from "@/utils/ReactionUtils";
import { useServiceWindow } from "@/hooks/useServiceWindow";
import { useChatHistory } from "@/hooks/useChatHistory";
import Spinner from "./Spinner";

// How close to the top the reader gets before older messages load.
const LOAD_AHEAD = 600;

// How far from the bottom still counts as being there.
const AT_BOTTOM = 80;

type EnvelopeType = { message: MessageRow; first: boolean; last: boolean };
type SeparatorType = { text: string; first: true; last: true };

function Separator({ text }: { text: string }) {
  // TODO: just a placeholder
  const type: string = "date";

  return (
    <div
      className={
        "flex justify-center mb-[12px]" +
        (type === "unread" ? " py-[5px] bg-incoming-chat-bubble/25" : "")
      }
    >
      {/* unreads has rounded-16px px-22px py-0 but I prefer to keep the date style */}
      <div
        className={
          "px-[12px] pt-[4px] pb-[5px] capitalize text-[12px] bg-incoming-chat-bubble rounded-lg text-foreground" +
          (type === "unread" ? "" : " shadow")
        }
      >
        {text}
      </div>
    </div>
  );
}

export default function Chat() {
  const activeConvId = useBoundStore((store) => store.ui.activeConvId);
  const scroller = useRef<HTMLDivElement>(null);
  // How far from the bottom the reader is as older messages come in, to leave
  // them there: what loads above doesn't move what they are reading.
  const fromBottom = useRef<number | null>(null);
  const { history, loadOlder } = useChatHistory(activeConvId, () => {
    if (!scroller.current) return;
    fromBottom.current =
      scroller.current.scrollHeight - scroller.current.scrollTop;
  });
  const loaded = Array.from(
    useBoundStore((store) =>
      store.chat.messages.get(store.ui.activeConvId || ""),
    )?.values() || [],
  );
  // Messages older than what is loaded without holes wait for their page.
  const since =
    history?.before && !history.done
      ? Date.parse(history.before.timestamp)
      : -Infinity;
  const messages = loaded.filter((m) => Date.parse(m.timestamp) >= since);
  // What waits for its time follows the last message, soonest first.
  const scheduled = Array.from(
    useBoundStore((store) =>
      store.chat.scheduled.get(store.ui.activeConvId || ""),
    )?.values() || [],
  );

  const { data: org } = useCurrentOrganization();
  const orgName = org?.name || "?";

  const conversation = useBoundStore((store) =>
    store.chat.conversations.get(store.ui.activeConvId || ""),
  );
  const convName = conversation?.name || "?";
  const multiParty = !!conversation && isMultiParty(conversation);
  const teamChat = isTeamChat(conversation);

  const { data: agent } = useCurrentAgent();
  // From the store, not the query, so this and Message agree on the viewer
  // exactly — they decide the same message's side, one render apart otherwise.
  const activeAgentId = useBoundStore((store) => store.chat.ownAgentId);
  const isAdmin = ["admin", "owner"].includes(agent?.role || "");

  // What moves the scroll: a new message, not a reaction to one. One that
  // arrives late goes in above the last, so they are counted too.
  const saidRows = messages.filter((m) => !isReaction(m));
  const lastSaid = saidRows[0];
  const said = lastSaid?.id;
  const saidCount = saidRows.length;
  // So does the note that the agent chose not to answer it (see Message).
  const skipped = !!(lastSaid?.status as IncomingStatus | undefined)?.skipped;
  const shown = useRef<{ convId: string | null; said?: string }>(null);
  // Whether the reader is at the bottom, to be kept there: until they scroll
  // up, so that the scroll sliding down to a new message doesn't count.
  const atBottom = useRef(true);
  const lastTop = useRef(0);

  const { translate: t, currentLanguage } = useTranslation();

  function formatDate(timestamp: string): string {
    const dayjsTs = dayjs(timestamp).locale(currentLanguage);

    const days = dayjs().diff(dayjsTs.startOf("day"), "day", true);

    // A scheduled message's day is ahead.
    if (days < -1) {
      return days < -6 ? dayjsTs.format("l") : dayjsTs.format("dddd");
    }

    if (days < 0) return t("mañana");

    if (days < 1) return t("hoy");

    if (days < 2) return t("ayer");

    if (days < 7) return dayjsTs.format("dddd"); // Jueves

    return dayjsTs.format("l"); // 9/9/2024
  }

  function getUniqueAgentIds(messages: MessageRow[] | undefined): Set<string> {
    if (!messages) return new Set();

    const agentIds = new Set<string>();

    for (const message of messages) {
      if (message.agent_id) {
        agentIds.add(message.agent_id);
      }
    }

    return agentIds;
  }

  function assignAgentColors(agentIds: Set<string>): Map<string, string> {
    const colorMap = new Map<string, string>();
    let colorIndex = 0;

    // Ensure consistent color assignment by sorting agent IDs
    const sortedAgentIds = Array.from(agentIds).sort();

    for (const agentId of sortedAgentIds) {
      colorMap.set(agentId, AVATAR_COLORS[colorIndex % AVATAR_COLORS.length]);
      colorIndex++;
    }

    return colorMap;
  }

  const colorMap = assignAgentColors(getUniqueAgentIds(messages));

  // Who said this — shown only when it is a question.
  //
  // Outgoing side: a shared inbox has many possible senders, so a colleague's
  // (or the AI's) reply is attributed. Mine never is: my own bubbles are the
  // ones on the right that need no explaining.
  //
  // Incoming side: only where the peer's side can hold more than one party.
  // Contacts have no agent row and so no avatar — they get a sender name from
  // Message instead; this is the attribution for members, which is who the
  // other side is made of in a `local` room or a mirrored Slack channel.
  function getAgentAvatar(
    message: MessageRow,
  ): { agentId: string; color: string } | undefined {
    const agentId = message.agent_id;

    if (!agentId || agentId === activeAgentId) return undefined;

    if (
      messageDirection(message, activeAgentId, teamChat) === "incoming" &&
      !multiParty
    ) {
      return undefined;
    }

    return { agentId, color: colorMap.get(agentId)! };
  }

  // Whether two bubbles in a row read as one author's: on the same side, under
  // the same name, if any. On our side what I write here and what is written
  // on the account's phone, which no agent signs, are both nameless.
  function sameAuthor(a: MessageRow, b: MessageRow): boolean {
    const side = messageDirection(a, activeAgentId, teamChat);

    return (
      side === messageDirection(b, activeAgentId, teamChat) &&
      getAgentAvatar(a)?.agentId === getAgentAvatar(b)?.agentId &&
      (side === "outgoing" || a.sender_address === b.sender_address)
    );
  }

  function insertDateSeparators(
    chat: MessageRow[],
  ): (EnvelopeType | SeparatorType)[] {
    const _chat = [];

    let prevMsg: EnvelopeType | null = null;

    for (const env of chat.map(
      (message) => ({ message, first: false, last: false }) as EnvelopeType,
    )) {
      if (!prevMsg) {
        env.first = true;
        env.last = true;
      } else if (sameAuthor(prevMsg.message, env.message)) {
        prevMsg.last = false;
        env.last = true;
      } else {
        prevMsg.last = true;
        env.first = true;
        env.last = true;
      }

      if (
        !prevMsg ||
        dayjs(prevMsg.message.timestamp).isBefore(env.message.timestamp, "day")
      ) {
        _chat.push({
          text: formatDate(env.message.timestamp),
          first: true,
          last: true,
        } as SeparatorType);

        if (prevMsg) {
          prevMsg.last = true;
        }

        env.first = true;
      }

      _chat.push(env);

      prevMsg = env;
    }

    return _chat;
  }

  /* Actions that reset the unreads counter
   * ======================================
   *
   *   Inactive conversation
   *   ---------------------
   *   [x] Opening the conversation (conv goes active)
   *   [~] {X new messages} system message, it dissapears when conv goes inactive
   *   [ ] Scroll starts at system message
   *
   *   Active conversations
   *   --------------------
   *   [x] Sending a message
   *   [ ] Scrolling to bottom
   *
   * Scrolling behavior
   * ==================
   *
   * If at bottom, it sticks
   * New outgoing -> goes to bottom
   * New incoming -> stays at place
   *
   * Telegram:
   *   Remembers conv scroll position
   *   Re-activating the conv -> goes to bottom
   */

  useEffect(() => {
    const scrollerRef = scroller.current;

    if (!scrollerRef || !scroller.current) {
      return;
    }
  }, [said, activeConvId]);

  // Keep the scroll at the bottom when new messages are added
  // prevent the scroll from jumping when the user is reading old messages
  useEffect(() => {
    const scrollRef = scroller.current;
    if (!scrollRef) {
      return;
    }
    // A conversation opens at the bottom. What comes after slides in, unless
    // the reader is up in the history: only their own message takes them down.
    const open = shown.current?.convId === activeConvId && !!shown.current.said;
    // Older messages that load above change the count, not the last one.
    const own =
      !!activeAgentId &&
      lastSaid?.agent_id === activeAgentId &&
      shown.current?.said !== said;
    shown.current = { convId: activeConvId, said };
    if (!open || own || atBottom.current) {
      atBottom.current = true;
      scrollToBottom(open);
    }
    // At its bottom now, a chat too short to scroll asks for its next page.
    if (!open) loadNearTop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said, saidCount, skipped, activeConvId]);

  // The composer changes height (a draft, a closed window's notice): the last
  // message stays in sight.
  useEffect(() => {
    if (!scroller.current) return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) scrollToBottom(false);
    });
    observer.observe(scroller.current);
    return () => observer.disconnect();
  }, [activeConvId]);

  const loadNearTop = () => {
    // Until a chat is taken to its bottom, it is at the top only because it
    // just opened.
    const opened =
      shown.current?.convId === activeConvId && (!!shown.current.said || !said);
    if (opened && history?.status === "idle" && scroller.current) {
      if (scroller.current.scrollTop < LOAD_AHEAD) void loadOlder();
    }
  };

  const handleScroll = () => {
    const el = scroller.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < AT_BOTTOM) {
      atBottom.current = true;
    } else if (el.scrollTop < lastTop.current) {
      atBottom.current = false;
    }
    lastTop.current = el.scrollTop;
    loadNearTop();
  };

  // A page came in: the reader stays where they were, and if it left them near
  // the top still (few of its rows show), the next one follows.
  useLayoutEffect(() => {
    if (fromBottom.current !== null && scroller.current) {
      scroller.current.scrollTop =
        scroller.current.scrollHeight - fromBottom.current;
      fromBottom.current = null;
    }
    loadNearTop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, activeConvId]);

  // Adjust scroll when visual viewport resizes (e.g. mobile keyboard opens),
  // unless the reader is up in the history.
  useEffect(() => {
    const handleResize = () => {
      if (atBottom.current) scrollToBottom(false);
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", handleResize);
    }

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", handleResize);
      }
    };
  }, []);

  // Reactions are no bubbles of their own: each shows on the message it
  // names, and one whose message isn't here shows nowhere.
  const reactions = foldReactions(messages, activeAgentId, teamChat);
  const { open: windowOpen } = useServiceWindow(activeConvId);

  // If the role is not admin, then do not show internal messages (tool calls, etc).
  const envelopesAndSeparators = insertDateSeparators(
    messages
      .filter((m) => {
        if (isReaction(m)) return false;

        if (isAdmin) return true;

        // Hide internal messages for non-admin users
        if (isInternal(m)) return false;

        return true;
      })
      .reverse()
      .concat(scheduled),
  );

  const scrollToBottom = (isSmooth: boolean = true) => {
    if (scroller.current) {
      scroller.current.scrollTo({
        top: scroller.current.scrollHeight,
        behavior: isSmooth ? "smooth" : "instant",
      });
    }
  };

  return (
    activeConvId && (
      <div
        ref={scroller}
        onScroll={handleScroll}
        className="grow pb-[8px] overflow-y-auto [scrollbar-gutter:stable]"
      >
        <div className="min-h-[12px]" />
        {/* The same height whatever it shows, so it moves nothing. */}
        {history && !history.done && (
          <div className="h-[32px] flex items-center justify-center text-muted-foreground">
            {history.status === "loading" && <Spinner />}
            {history.status === "error" && (
              <button
                className="text-[13px] text-primary"
                onClick={() => void loadOlder()}
              >
                {t("Reintentar")}
              </button>
            )}
          </div>
        )}
        <div className="flex flex-col">
          {envelopesAndSeparators.map((envOrSep, index) =>
            "message" in envOrSep ? (
              <Message
                key={envOrSep.message.id}
                message={envOrSep.message}
                first={envOrSep.first}
                last={envOrSep.last}
                orgName={orgName}
                convName={convName}
                multiParty={multiParty}
                avatar={getAgentAvatar(envOrSep.message)}
                reactions={
                  envOrSep.message.external_id
                    ? reactions.get(envOrSep.message.external_id)
                    : undefined
                }
                windowOpen={windowOpen}
              />
            ) : (
              <Separator key={index} text={envOrSep.text} />
            ),
          )}
        </div>
        {/* (
          <button
            style={{
              width: "42px",
              height: "42px",
              position: "fixed",
              bottom: "75px",
              right: "20px",
              backgroundColor: "#FFFFFF",
              borderRadius: "50%",
              boxShadow: "0 2px 10px rgba(0, 0, 0, 0.1)",
            }}
            onClick={() => scrollToBottom()}
          >
            <ChevronDown className="w-8 h-8 pt-1 text-foreground" />
          </button>
        ) */}
      </div>
    )
  );
}
