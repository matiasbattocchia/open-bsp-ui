import { Dropdown } from "antd";
import { ChevronDown } from "lucide-react";
import useBoundStore from "@/stores/useBoundStore";
import { filters, Filters } from "@/stores/uiSlice";
import { useTranslation } from "@/hooks/useTranslation";
import { accountKey, useChatRows } from "@/hooks/useChatRows";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import { accountLabel, accountName } from "@/components/ConnectionIssue";
import ServiceIcon from "@/components/ServiceIcon";
import type { OrganizationAddressRow } from "@/supabase/client";
import { formatPhoneNumber } from "@/utils/FormatUtils";

// The filters that say how many conversations they hold.
const COUNTED: Filters[] = [Filters.UNREAD, Filters.H24];

function chipClass(active: boolean) {
  return (
    "flex items-center gap-[6px] text-[14px] text-nowrap px-[12px] py-[6px] rounded-full" +
    (active
      ? " text-foreground bg-primary/10 hover:bg-primary/20 border border-primary"
      : " text-foreground bg-background hover:bg-accent border border-border")
  );
}

/**
 * An account as the filter names it: by its user — an @username, a
 * WhatsApp number's verified name — else its number.
 */
function filterLabel(key: string, row: OrganizationAddressRow | undefined) {
  if (!row) return formatPhoneNumber(key.slice(key.indexOf(":") + 1));
  if (row.service === "whatsapp" || row.service === "whatsapp-web") {
    return accountName(row) || accountLabel(row);
  }
  return accountLabel(row);
}

export default function ChatFilter() {
  const appliedFilter = useBoundStore((state) => state.ui.filter);
  const setFilter = useBoundStore((state) => state.ui.setFilter);
  const setAccountFilter = useBoundStore((state) => state.ui.setAccountFilter);
  const { rows, accounts, account, inFilter } = useChatRows();
  const { data: addresses } = useOrganizationsAddresses();

  const { translate: t } = useTranslation();

  const filterNames: { [key in Filters]: string } = {
    todas: t("todas"),
    pendientes: t("pendientes"),
    "24h": t("24h"),
    archivadas: t("archivadas"),
  };

  const rowOf = (key: string) =>
    addresses?.find(
      (address) =>
        key ===
        accountKey({ ...address, organization_address: address.address }),
    );
  const service = (key: string) => key.slice(0, key.indexOf(":"));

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
        <Dropdown
          trigger={["click"]}
          menu={{
            selectable: true,
            selectedKeys: [account ?? "all"],
            onClick: ({ key }) => setAccountFilter(key === "all" ? null : key),
            items: [
              { key: "all", label: t("Todas las cuentas") },
              ...accounts.map((key) => ({
                key,
                label: (
                  <span className="flex items-center gap-[8px]">
                    <ServiceIcon service={service(key)} size={14} />
                    {filterLabel(key, rowOf(key))}
                  </span>
                ),
              })),
            ],
          }}
        >
          <button className={chipClass(!!account)}>
            {account ? (
              <>
                <ServiceIcon service={service(account)} size={14} />
                <span className="max-w-[160px] truncate">
                  {filterLabel(account, rowOf(account))}
                </span>
              </>
            ) : (
              t("Cuentas")
            )}
            <ChevronDown className="w-[14px] h-[14px] text-muted-foreground" />
          </button>
        </Dropdown>
      )}
    </div>
  );
}
