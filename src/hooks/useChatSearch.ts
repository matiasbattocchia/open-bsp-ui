import { useQuery } from "@tanstack/react-query";
import { useDebounced } from "@/hooks/useDebounced";
import { queryKeys } from "@/queries/queryKeys";
import {
  entryMatches,
  useContacts,
  useEntryAddresses,
} from "@/queries/useContacts";
import { quoted, useContactsAddresses } from "@/queries/useContactsAddresses";
import useBoundStore from "@/stores/useBoundStore";
import {
  type ConversationRow,
  type MessageRow,
  supabase,
} from "@/supabase/client";
import { isIncludedIn } from "@/utils/FormatUtils";

/** The most chats a search finds. */
const LIMIT = 100;

/** Addresses in one request: they go in its URL. */
const PEERS_PER_REQUEST = 50;

/** The latest messages a chat found comes with: what dates it in the list. */
const PER_CONVERSATION = 5;

/** The digits of a search that is a number, as it is written (+54 9 11 …), and
 * with its 9 those of an Argentine mobile written without it. */
export function searchedDigits(term: string): string[] {
  const digits = /^[\d\s()+.-]+$/.test(term) ? term.replace(/\D/g, "") : "";
  return digits
    ? [...new Set([digits, digits.replace(/^54(?=[123])/, "549")])]
    : [];
}

/** The chats a filter finds, with their latest messages. */
async function fetchChats(orgId: string, filter: string) {
  const { data } = await supabase
    .from("conversations")
    .select("*, messages(*)")
    .eq("organization_id", orgId)
    // A publication has no person to find it by.
    .or("type.is.null,type.neq.publication")
    .or(filter)
    // The organization is in the index that serves the latest messages. A
    // campaign's date no chat (see useChatRows).
    .eq("messages.organization_id", orgId)
    .is("messages.content->>campaign_id", null)
    .order("updated_at", { ascending: false })
    .limit(LIMIT)
    .order("timestamp", { referencedTable: "messages", ascending: false })
    .limit(PER_CONVERSATION, { referencedTable: "messages" })
    .throwOnError();

  return data;
}

/**
 * The chats a search names, among all the organization's: by the chat's name,
 * by what the service calls the person (name, username, number) or by the
 * name of the contact who holds them. Those the store lacks are added to it.
 *
 * `found` is undefined until it is known, and for a search too short to send.
 * `isCut` says that there may be more: the server can't tell which chats are
 * the latest, so those left out may be.
 */
export function useChatSearch(pattern: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const current = pattern.trim();
  const term = useDebounced(current);
  // The list shows a handle with its @, and it is stored without it.
  const handle = term.replace(/^@/, "");
  const enabled = handle.length > 1;

  const addresses = useContactsAddresses({
    search: handle,
    limit: LIMIT,
    enabled,
  });

  const { data: contacts } = useContacts();
  const named = enabled
    ? (contacts ?? []).flatMap((contact) =>
        isIncludedIn(term, contact.name)
          ? contact.addresses
          : contact.addresses.filter((entry) => entryMatches(entry, term)),
      )
    : [];
  const entries = named.slice(0, LIMIT);
  const held = useEntryAddresses(entries);

  const ready =
    enabled &&
    addresses.isSuccess &&
    !addresses.isPlaceholderData &&
    held.isSuccess &&
    !held.isPlaceholderData;
  const people = ready ? [...addresses.data, ...held.data] : [];
  // A contact's own numbers and ids too: a chat we started may have no address
  // row yet. A number may be filed without the Argentine 9.
  const peers = [
    ...new Set([
      ...people.map((row) => row.address),
      ...entries.flatMap((entry) =>
        "phone" in entry
          ? [entry.phone, entry.phone.replace(/^549(?=[123]\d{9}$)/, "54")]
          : "address" in entry
            ? [entry.address]
            : [],
      ),
    ]),
  ].sort();

  const { data, isError } = useQuery({
    queryKey: queryKeys.chatSearch(orgId, term, peers),
    queryFn: async () => {
      // Test chats (local) go by ids of ours, whose digits name nobody.
      const filters = [
        [
          `name.ilike.${quoted(`*${term}*`)}`,
          ...searchedDigits(term).map(
            (digits) =>
              `and(service.neq.local,address.ilike.${quoted(`*${digits}*`)})`,
          ),
        ].join(","),
      ];
      for (let i = 0; i < peers.length; i += PEERS_PER_REQUEST) {
        const some = peers.slice(i, i + PEERS_PER_REQUEST);
        filters.push(`address.in.(${some.map(quoted).join(",")})`);
      }

      const results = await Promise.all(
        filters.map((filter) => fetchChats(orgId!, filter)),
      );

      const chats = new Map<string, ConversationRow>();
      const latest: MessageRow[] = [];
      for (const { messages, ...conv } of results.flat()) {
        if (chats.has(conv.id)) continue;
        chats.set(conv.id, conv);
        latest.push(...messages);
      }
      const { chat } = useBoundStore.getState();
      chat.pushConversations([...chats.values()]);
      chat.pushMessages(latest);

      return {
        ids: [...chats.keys()],
        isCut: results.some((rows) => rows.length >= LIMIT),
      };
    },
    enabled: ready && !!orgId,
  });

  const settled = term === current;

  return {
    found: settled && enabled && data ? new Set(data.ids) : undefined,
    isCut:
      settled &&
      enabled &&
      !!data &&
      (data.isCut ||
        named.length > LIMIT ||
        (addresses.data?.length ?? 0) >= LIMIT),
    isSearching:
      current.length > 1 &&
      !(settled && (data || isError || addresses.isError || held.isError)),
  };
}
