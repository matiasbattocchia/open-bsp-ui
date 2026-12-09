import useBoundStore from "@/stores/useBoundStore";
import { filters, type Filters } from "@/stores/uiSlice";
import type {
  ConversationAgentExtra,
  ConversationRow,
  MessageRow,
} from "@/supabase/client";
import { isReaction } from "@/utils/ReactionUtils";

/** A conversation as the list reads it. */
export type ChatRow = {
  convId: string;
  conv: ConversationRow;
  /** The latest row, a reaction included: what dates and sorts it. */
  mostRecentMsg?: MessageRow;
  /** The latest message, no reaction: who spoke last. */
  said?: MessageRow;
  extra?: ConversationAgentExtra;
};

/** An account as the list filters by it: its service and address. */
export function accountKey(row: {
  service: string;
  organization_address: string;
}) {
  return `${row.service}:${row.organization_address}`;
}

/**
 * A campaign's message (content.campaign_id) dates no chat: a chat keeps its
 * place when one lands in it, and one only a campaign wrote to waits for the
 * contact's answer. It still shows inside the chat.
 */
function datesChat(msg: MessageRow) {
  const content = msg.content as { campaign_id?: string } | null;
  return !content?.campaign_id;
}

/**
 * The active organization's conversations the list can show — those with a
 * message that dates them (datesChat) — of the account chosen, while it is
 * one of theirs; the accounts they are on, to choose from; and whether a row
 * is in a filter.
 */
export function useChatRows() {
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const conversations = useBoundStore((state) => state.chat.conversations);
  const messages = useBoundStore((state) => state.chat.messages);
  const membershipExtras = useBoundStore(
    (state) => state.chat.membershipExtras,
  );
  const ownAgentId = useBoundStore((state) => state.chat.ownAgentId);
  const chosen = useBoundStore((state) => state.ui.accountFilter);

  const all: ChatRow[] = [];
  for (const [convId, conv] of conversations) {
    if (conv.organization_id !== activeOrgId) continue;
    const rows = messages.get(convId)?.values();
    let mostRecentMsg: MessageRow | undefined;
    for (const row of rows ?? []) {
      if (datesChat(row)) {
        mostRecentMsg = row;
        break;
      }
    }
    if (!mostRecentMsg) continue;
    let said = isReaction(mostRecentMsg) ? undefined : mostRecentMsg;
    if (!said) {
      for (const row of rows!) {
        if (datesChat(row) && !isReaction(row)) {
          said = row;
          break;
        }
      }
    }
    all.push({
      convId,
      conv,
      mostRecentMsg,
      said,
      extra: membershipExtras.get(convId),
    });
  }

  // Test chats are on no account of a service.
  const accounts = [
    ...new Set(
      all
        .filter(({ conv }) => conv.service !== "local")
        .map(({ conv }) => accountKey(conv)),
    ),
  ];
  const account = chosen && accounts.includes(chosen) ? chosen : null;
  const rows = account
    ? all.filter(({ conv }) => accountKey(conv) === account)
    : all;

  const inFilter = (row: ChatRow, filter: Filters) =>
    filters[filter](
      row.conv,
      row.mostRecentMsg,
      row.extra,
      ownAgentId,
      row.said,
    );

  return { rows, accounts, account, inFilter };
}
