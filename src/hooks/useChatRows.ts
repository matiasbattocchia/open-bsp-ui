import useBoundStore from "@/stores/useBoundStore";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import { filters, type Filters } from "@/stores/uiSlice";
import type {
  ConversationAgentExtra,
  ConversationRow,
  MessageRow,
} from "@/supabase/client";
import { isReaction } from "@/utils/ReactionUtils";
import { postOf } from "@/utils/MessageUtils";
import { CHAT_TYPES, type ChatType, chatType } from "@/utils/chatTypes";

/** A conversation as the list reads it. */
export type ChatRow = {
  convId: string;
  conv: ConversationRow;
  /** The latest row, a reaction included: what dates and sorts it. */
  mostRecentMsg?: MessageRow;
  /** The latest message, no reaction: who spoke last. */
  said?: MessageRow;
  /** The soonest of its messages waiting for their time. */
  scheduled?: MessageRow;
  type: ChatType;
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
export function datesChat(msg: MessageRow) {
  const content = msg.content as { campaign_id?: string } | null;
  return !content?.campaign_id;
}

/**
 * The active organization's conversations the list can show — those with a
 * message that dates them (datesChat) or one waiting for its time, on an
 * account it still has — of the account chosen, while it is one of theirs, and
 * of the type chosen, while one of those is it; the accounts they are on and
 * the types the account's are, to choose from; and whether a row is in a
 * filter.
 */
export function useChatRows() {
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const conversations = useBoundStore((state) => state.chat.conversations);
  const messages = useBoundStore((state) => state.chat.messages);
  const scheduled = useBoundStore((state) => state.chat.scheduled);
  const membershipExtras = useBoundStore(
    (state) => state.chat.membershipExtras,
  );
  const ownAgentId = useBoundStore((state) => state.chat.ownAgentId);
  const chosen = useBoundStore((state) => state.ui.accountFilter);
  const chosenType = useBoundStore((state) => state.ui.typeFilter);
  // A deleted account is gone from these at once, its chats in the store until
  // reap_data deletes them, and a delete reaches no open list: they go with
  // it. Until the accounts load, every chat shows.
  const { data: addresses } = useOrganizationsAddresses();
  const held = addresses
    ? new Set(
        addresses.map((row) =>
          accountKey({
            service: row.service,
            organization_address: row.address,
          }),
        ),
      )
    : undefined;

  // A chat a search brought may be older than those the list has loaded, with
  // others missing in between: outside a search, it waits for its page.
  const older = useBoundStore((state) =>
    state.chat.olderChats.get(activeOrgId || ""),
  );
  const isSearching = useBoundStore((state) => !!state.ui.searchPattern);
  const since =
    !isSearching && older?.until && !older.done
      ? Date.parse(older.until)
      : -Infinity;

  const all: ChatRow[] = [];
  for (const [convId, conv] of conversations) {
    if (conv.organization_id !== activeOrgId) continue;
    if (held && !held.has(accountKey(conv))) continue;
    const rows = messages.get(convId)?.values();
    let mostRecentMsg: MessageRow | undefined;
    for (const row of rows ?? []) {
      if (datesChat(row)) {
        mostRecentMsg = row;
        break;
      }
    }
    const next = scheduled.get(convId)?.values().next().value;
    if (mostRecentMsg && Date.parse(mostRecentMsg.timestamp) < since) {
      mostRecentMsg = undefined;
    }
    if (!mostRecentMsg && !next) continue;
    let said =
      mostRecentMsg && !isReaction(mostRecentMsg) ? mostRecentMsg : undefined;
    if (mostRecentMsg && !said) {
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
      scheduled: next,
      type: chatType(
        conv,
        conv.type === "publication"
          ? postOf([
              ...(messages.get(convId)?.values() ?? []),
              ...(scheduled.get(convId)?.values() ?? []),
            ])
          : undefined,
      ),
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
  const ofAccount = account
    ? all.filter(({ conv }) => accountKey(conv) === account)
    : all;

  // The types the account's chats are, in their order; a type chosen holds
  // while one of them is it.
  const types = CHAT_TYPES.filter((type) =>
    ofAccount.some((row) => row.type === type),
  );
  const type = chosenType && types.includes(chosenType) ? chosenType : null;
  const rows = type ? ofAccount.filter((row) => row.type === type) : ofAccount;

  const inFilter = (row: ChatRow, filter: Filters) =>
    filters[filter](
      row.conv,
      row.mostRecentMsg,
      row.extra,
      ownAgentId,
      row.said,
      row.scheduled,
    );

  return { rows, accounts, account, types, type, inFilter };
}
