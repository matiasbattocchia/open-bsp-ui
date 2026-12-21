import useBoundStore from "@/stores/useBoundStore";
import { filters, Filters } from "@/stores/uiSlice";
import { useTranslation } from "@/hooks/useTranslation";
import { useChatRows } from "@/hooks/useChatRows";
import AccountFilter, { chipClass } from "@/components/AccountFilter";
import TypeFilter from "@/components/TypeFilter";

// The filters that say how many conversations they hold.
const COUNTED: Filters[] = [Filters.UNREAD, Filters.H24, Filters.SCHEDULED];

export default function ChatFilter() {
  const appliedFilter = useBoundStore((state) => state.ui.filter);
  const setFilter = useBoundStore((state) => state.ui.setFilter);
  const setAccountFilter = useBoundStore((state) => state.ui.setAccountFilter);
  const setTypeFilter = useBoundStore((state) => state.ui.setTypeFilter);
  const { rows, accounts, account, types, type, inFilter } = useChatRows();

  const { translate: t } = useTranslation();

  const filterNames: { [key in Filters]: string } = {
    todas: t("todas"),
    pendientes: t("pendientes"),
    "24h": t("24h"),
    programadas: t("programadas"),
    archivadas: t("archivadas"),
  };

  return (
    <div className="px-[20px] pb-[5px] flex gap-3 w-full overflow-x-auto scrollbar-hide shrink-0">
      {(Object.keys(filters) as Filters[]).map((filter) => {
        const count = COUNTED.includes(filter)
          ? rows.filter((row) => inFilter(row, filter)).length
          : 0;
        return (
          <button
            key={filter}
            className={chipClass(filter === appliedFilter) + " capitalize"}
            onClick={() => {
              setFilter(filter);
            }}
          >
            {filterNames[filter]}
            {count > 0 && (
              <span className="text-[12px] text-muted-foreground">{count}</span>
            )}
          </button>
        );
      })}
      {accounts.length > 1 && (
        <AccountFilter
          accounts={accounts}
          account={account}
          onChange={setAccountFilter}
        />
      )}
      {types.length > 1 && (
        <TypeFilter types={types} type={type} onChange={setTypeFilter} />
      )}
    </div>
  );
}
