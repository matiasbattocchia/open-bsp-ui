import { Dropdown } from "antd";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { accountKey } from "@/hooks/useChatRows";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import {
  accountLabel,
  accountName,
  accountTitle,
} from "@/components/ConnectionIssue";
import ServiceIcon from "@/components/ServiceIcon";
import type { OrganizationAddressRow } from "@/supabase/client";
import { formatPhoneNumber } from "@/utils/FormatUtils";

/** A filter's chip, as a list's filters show it. */
export function chipClass(active: boolean) {
  return (
    "flex items-center gap-[6px] text-[14px] text-nowrap px-[12px] py-[6px] rounded-full" +
    (active
      ? " text-foreground bg-primary/10 hover:bg-primary/20 border border-primary"
      : " text-foreground bg-background hover:bg-accent border border-border")
  );
}

/** The organization's accounts by their key (see accountKey). */
export function useAccountsByKey(): Map<string, OrganizationAddressRow> {
  const { data: addresses } = useOrganizationsAddresses();
  return new Map(
    (addresses ?? []).map((row) => [
      accountKey({ service: row.service, organization_address: row.address }),
      row,
    ]),
  );
}

/**
 * An account by its key, as one line names it (see accountTitle): its number
 * while the organization's accounts are not at hand.
 */
export function keyTitle(key: string, row: OrganizationAddressRow | undefined) {
  return row
    ? accountTitle(row)
    : formatPhoneNumber(key.slice(key.indexOf(":") + 1));
}

const serviceOf = (key: string) => key.slice(0, key.indexOf(":"));

/**
 * The chip that picks one of the accounts (their keys, see accountKey) or,
 * as a filter, all of them; `all` false makes it a choice of one. The menu
 * adds what each account reads as beside its name: two numbers can be
 * verified with the same one.
 */
export default function AccountFilter({
  accounts,
  account,
  onChange,
  all = true,
}: {
  accounts: string[];
  account: string | null;
  onChange: (account: string | null) => void;
  all?: boolean;
}) {
  const { translate: t } = useTranslation();
  const byKey = useAccountsByKey();

  const title = (key: string) => keyTitle(key, byKey.get(key));
  const aside = (key: string) => {
    const row = byKey.get(key);
    return row && accountName(row) ? accountLabel(row) : undefined;
  };

  return (
    <Dropdown
      trigger={["click"]}
      menu={{
        selectable: true,
        selectedKeys: [account ?? "all"],
        onClick: ({ key }) => onChange(key === "all" ? null : key),
        items: [
          ...(all ? [{ key: "all", label: t("Todas las cuentas") }] : []),
          ...accounts.map((key) => ({
            key,
            label: (
              <span className="flex items-center gap-[8px]">
                <ServiceIcon service={serviceOf(key)} size={14} />
                {title(key)}
                {aside(key) && (
                  <span className="text-muted-foreground">{aside(key)}</span>
                )}
              </span>
            ),
          })),
        ],
      }}
    >
      <button className={chipClass(all && !!account)}>
        {account ? (
          <>
            <ServiceIcon service={serviceOf(account)} size={14} />
            <span className="max-w-[160px] truncate">{title(account)}</span>
          </>
        ) : (
          t("Cuentas")
        )}
        <ChevronDown className="w-[14px] h-[14px] text-muted-foreground" />
      </button>
    </Dropdown>
  );
}
