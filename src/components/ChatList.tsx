import { type ReactNode, useEffect, useRef } from "react";
import useBoundStore from "@/stores/useBoundStore";
import ChatListItem from "./ChatListItem";
import { timestampDescending } from "@/stores/chatSlice";
import { Filters } from "@/stores/uiSlice";
import { type ChatRow, useChatRows } from "@/hooks/useChatRows";
import Fuse from "fuse.js";
import { useTranslation } from "@/hooks/useTranslation";
import { useOlderChats } from "@/hooks/useOlderChats";
import { searchedDigits, useChatSearch } from "@/hooks/useChatSearch";
import Spinner from "./Spinner";
import { contactsHolding, useContacts } from "@/queries/useContacts";
import { peerAddress } from "@/supabase/client";
import { isIncludedIn } from "@/utils/FormatUtils";

export type ConvMetadata = ChatRow;

// How close to the end of the list the reader gets before older chats load.
const LOAD_AHEAD = 400;

function pinnedAscending(
  aPin: string | null | undefined,
  bPin: string | null | undefined,
) {
  if (!aPin && !bPin) {
    return 0;
  }

  if (aPin && bPin) {
    return +new Date(aPin) > +new Date(bPin) ? 1 : -1;
  }

  return aPin && !bPin ? -1 : 1;
}

/** `header` heads the list, inside its scroll: cards that scroll with it. */
const ChatList = ({ header }: { header?: ReactNode }) => {
  const { translate: t } = useTranslation();
  const membershipExtras = useBoundStore(
    (state) => state.chat.membershipExtras,
  );
  const filterName = useBoundStore((state) => state.ui.filter);
  const setFilterName = useBoundStore((state) => state.ui.setFilter);
  const setAccountFilter = useBoundStore((state) => state.ui.setAccountFilter);
  const setTypeFilter = useBoundStore((state) => state.ui.setTypeFilter);
  const searchPattern = useBoundStore((state) => state.ui.searchPattern);
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const setSearchPattern = useBoundStore((state) => state.ui.setSearchPattern);

  const { rows, account, type, inFilter } = useChatRows();
  const { data: contacts } = useContacts();
  const { found, isCut, isSearching } = useChatSearch(searchPattern);
  let items: ConvMetadata[] = rows.filter((row) => inFilter(row, filterName));
  const numbers = searchedDigits(searchPattern);

  // The names of the contacts who hold a direct chat.
  const contactOf = (conv: ChatRow["conv"]) => {
    const peer = peerAddress(conv);
    return (
      (peer &&
        contactsHolding(contacts, { service: conv.service, address: peer })[0]
          ?.name) ||
      ""
    );
  };

  // What the search found, and what is here and matches too: the search may
  // be cut, and it tells accents apart.
  const term = searchPattern.trim();
  const matches = ({ convId, conv }: ChatRow) =>
    !!found?.has(convId) ||
    (conv.type !== "publication" &&
      (isIncludedIn(term, conv.name ?? "") ||
        isIncludedIn(term, contactOf(conv)) ||
        (conv.service !== "local" &&
          numbers.some((digits) => conv.address.includes(digits)))));

  // A number is that number, not one like it.
  if (term && (numbers.length || rows.some(matches))) {
    items = items
      .filter(matches)
      .sort((a, b) => timestampDescending(a.mostRecentMsg, b.mostRecentMsg));
  } else if (searchPattern) {
    // Until the search answers, and when it finds none: names like it, among
    // the chats loaded.
    const fuse = new Fuse(items, {
      threshold: 0.4,
      keys: [
        "conv.name",
        "conv.address",
        {
          name: "contact",
          getFn: ({ conv }) => contactOf(conv),
        },
      ],
    });
    items = fuse.search(searchPattern).map((r) => r.item);
  } else {
    // Scheduled ones by what goes out first.
    items.sort(
      (a, b) =>
        pinnedAscending(
          membershipExtras.get(a.convId)?.pinned,
          membershipExtras.get(b.convId)?.pinned,
        ) ||
        (filterName === Filters.SCHEDULED
          ? timestampDescending(b.scheduled, a.scheduled)
          : timestampDescending(a.mostRecentMsg, b.mostRecentMsg)),
    );
  }

  const itemIds = items.map((a) => a.convId);

  const scroller = useRef<HTMLDivElement>(null);
  const { older, loadMore } = useOlderChats();
  const narrowed = !!(
    searchPattern ||
    filterName !== Filters.ALL ||
    account ||
    type
  );

  const loadNearEnd = () => {
    const el = scroller.current;
    // Hidden (a chat open on a phone), it has no height and no end to reach.
    if (!el?.clientHeight || older?.status !== "idle" || older.done) return;
    // A search looks in every chat already.
    if (searchPattern) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < LOAD_AHEAD) {
      loadMore();
    }
  };

  // A page that doesn't fill the panel leaves nothing to scroll: the next one
  // follows, unless it added none to show (an archived chat doesn't), or this
  // could load them all. Nor while filtering, where few may match. There, the
  // button asks for more.
  const filledFrom = useRef<{ orgId: string | null; count: number }>(null);
  useEffect(() => {
    if (narrowed || older?.status !== "idle") return;
    const { orgId, count } = filledFrom.current ?? {};
    if (orgId === activeOrgId && count === items.length) return;
    filledFrom.current = { orgId: activeOrgId, count: items.length };
    loadNearEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [older, narrowed]);

  return (
    <div
      ref={scroller}
      onScroll={loadNearEnd}
      className="overflow-y-auto [scrollbar-gutter:stable] w-full h-full pt-[10px] px-[10px] flex flex-col"
    >
      {header && (
        <div className="flex flex-col gap-[4px] pb-[10px]">{header}</div>
      )}
      {itemIds.length ? (
        <div className="flex flex-col gap-[4px]">
          {itemIds.map((key) => (
            <ChatListItem key={key} itemId={key} />
          ))}
        </div>
      ) : (
        // Centered in the room the notices leave, and given its own when they
        // leave none: nudged up only in an empty panel, where it would
        // otherwise read low.
        <div
          className={
            "grow shrink-0 py-[24px] flex items-center justify-center flex-col text-foreground text-[15px]" +
            (header ? "" : " mt-[-24px]")
          }
        >
          {isSearching ? <Spinner /> : t("Nada por aquí")}
          {narrowed && !isSearching && (
            <button
              className="text-[13px] text-primary"
              onClick={() => {
                setSearchPattern("");
                setFilterName(Filters.ALL);
                setAccountFilter(null);
                setTypeFilter(null);
              }}
            >
              {t("remover filtros...")}
            </button>
          )}
        </div>
      )}
      {isCut && !!itemIds.length && (
        <div className="py-[12px] text-center text-[13px] text-muted-foreground">
          {t(
            "Puede haber más resultados. Escribí más para acotar la búsqueda.",
          )}
        </div>
      )}
      {older && !older.done && !searchPattern && (
        <div className="h-[48px] shrink-0 flex items-center justify-center text-muted-foreground">
          {older.status === "loading" ? (
            <Spinner />
          ) : (
            <button className="text-[13px] text-primary" onClick={loadMore}>
              {older.status === "error" ? t("Reintentar") : t("Cargar más")}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ChatList;
