import type { ReactNode } from "react";
import useBoundStore from "@/stores/useBoundStore";
import ChatListItem from "./ChatListItem";
import { timestampDescending } from "@/stores/chatSlice";
import { Filters } from "@/stores/uiSlice";
import { type ChatRow, useChatRows } from "@/hooks/useChatRows";
import Fuse from "fuse.js";
import { useTranslation } from "@/hooks/useTranslation";
import { contactsHolding, useContacts } from "@/queries/useContacts";
import { peerAddress } from "@/supabase/client";

export type ConvMetadata = ChatRow;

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
  const setSearchPattern = useBoundStore((state) => state.ui.setSearchPattern);

  const { rows, account, type, inFilter } = useChatRows();
  const { data: contacts } = useContacts();
  let items: ConvMetadata[] = rows.filter((row) => inFilter(row, filterName));

  if (searchPattern) {
    // A direct chat is also found by the name of the contact who holds it.
    const fuse = new Fuse(items, {
      threshold: 0.4,
      keys: [
        "conv.name",
        "conv.address",
        {
          name: "contact",
          getFn: ({ conv }) => {
            const peer = peerAddress(conv);
            return peer
              ? (contactsHolding(contacts, {
                  service: conv.service,
                  address: peer,
                })[0]?.name ?? "")
              : "";
          },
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

  return (
    <div className="overflow-y-auto [scrollbar-gutter:stable] w-full h-full pt-[10px] px-[10px] flex flex-col">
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
          {t("Nada por aquí")}
          {(searchPattern || filterName !== Filters.ALL || account || type) && (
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
    </div>
  );
};

export default ChatList;
