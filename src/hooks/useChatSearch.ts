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

/** The latest messages a chat found comes with: what dates it in the list. */
const PER_CONVERSATION = 5;

/** The digits of a search that is a number, as it is written (+54 9 11 …). */
export function searchedDigits(term: string): string {
  return /^[\d\s()+.-]+$/.test(term) ? term.replace(/\D/g, "") : "";
}

/**
 * The chats a search names, among all the organization's: by the chat's name,
 * by what the service calls the person (name, username, number) or by the
 * name of the contact who holds them. Those the store lacks are added to it.
 *
 * `found` is undefined until it is known, and for a search too short to send.
 */
export function useChatSearch(pattern: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const current = pattern.trim();
  const term = useDebounced(current);
  const enabled = term.length > 1;

  const addresses = useContactsAddresses({
    search: term,
    limit: LIMIT,
    enabled,
  });

  const { data: contacts } = useContacts();
  const entries = enabled
    ? (contacts ?? [])
        .filter((contact) => isIncludedIn(term, contact.name))
        .flatMap((contact) => contact.addresses)
        .concat(
          (contacts ?? [])
            .flatMap((contact) => contact.addresses)
            .filter((entry) => entryMatches(entry, term)),
        )
        .slice(0, LIMIT)
    : [];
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
      const digits = searchedDigits(term);
      const filters = [`name.ilike.${quoted(`*${term}*`)}`];
      if (digits) filters.push(`address.ilike.${quoted(`*${digits}*`)}`);
      if (peers.length) {
        filters.push(`address.in.(${peers.map(quoted).join(",")})`);
      }

      const { data: rows } = await supabase
        .from("conversations")
        .select("*, messages(*)")
        .eq("organization_id", orgId!)
        // The organization is in the index that serves the latest messages.
        .eq("messages.organization_id", orgId!)
        .or(filters.join(","))
        .order("updated_at", { ascending: false })
        .limit(LIMIT)
        .order("timestamp", { referencedTable: "messages", ascending: false })
        .limit(PER_CONVERSATION, { referencedTable: "messages" })
        .throwOnError();

      // A publication's address is an id of ours: no number to find it by.
      const chats: ConversationRow[] = [];
      const latest: MessageRow[] = [];
      for (const { messages, ...conv } of rows) {
        if (conv.type === "publication") continue;
        chats.push(conv);
        latest.push(...messages);
      }
      const { chat } = useBoundStore.getState();
      chat.pushConversations(chats);
      chat.pushMessages(latest);

      return chats.map((conv) => conv.id);
    },
    enabled: ready && !!orgId,
  });

  const settled = term === current;

  return {
    found: settled && enabled && data ? new Set(data) : undefined,
    isSearching:
      current.length > 1 &&
      !(settled && (data || isError || addresses.isError || held.isError)),
  };
}
