import { useState } from "react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  contactHandle,
  useContactsAddresses,
} from "@/queries/useContactsAddresses";
import SectionItem from "@/components/SectionItem";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
// import { Plus } from "lucide-react";
import ContactAvatar from "@/components/ContactAvatar";
import AccountFilter, {
  keyTitle,
  useAccountsByKey,
} from "@/components/AccountFilter";
import SearchBar from "@/components/SearchBar";
import Fuse from "fuse.js";
import { contactName } from "@/supabase/client";
import { accountKey } from "@/hooks/useChatRows";
import useBoundStore from "@/stores/useBoundStore";
import { addressId } from "./$addressId";

export const Route = createFileRoute("/_auth/contacts/")({
  component: ListContacts,
});

function ListContacts() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: rows } = useContactsAddresses();
  const [search, setSearch] = useState("");
  const chosen = useBoundStore((state) => state.ui.contactsAccountFilter);
  const setChosen = useBoundStore((state) => state.ui.setContactsAccountFilter);
  const byKey = useAccountsByKey();

  // An entry is one account's address-book row; its name lives in extra
  // (saved name over push name, see contactName). Test chats' contacts are on
  // no service: the list leaves them out. Named contacts come first, by name;
  // the nameless after them, by number or username.
  const contacts = (rows ?? [])
    .filter((row) => row.service !== "local")
    .map((row) => ({
      row,
      name: contactName(row.extra),
      handle: contactHandle(row),
      account: accountKey(row),
    }))
    .sort(
      (a, b) =>
        Number(!a.name) - Number(!b.name) ||
        (a.name || a.handle).localeCompare(b.name || b.handle),
    );

  // The accounts the contacts are on, by name, to choose from.
  const titleOf = (key: string) => keyTitle(key, byKey.get(key));
  const accounts = [...new Set(contacts.map((contact) => contact.account))]
    .map((key) => ({ key, title: titleOf(key) }))
    .sort((a, b) => a.title.localeCompare(b.title))
    .map(({ key }) => key);
  const account = chosen && accounts.includes(chosen) ? chosen : null;

  // With more than one account, an entry says which it is on, unless the
  // filter already does.
  const sayAccount = accounts.length > 1 && !account;

  let filtered = account
    ? contacts.filter((contact) => contact.account === account)
    : contacts;
  if (search) {
    const fuse = new Fuse(filtered, {
      threshold: 0.4,
      keys: ["name", "handle", "row.address"],
    });
    filtered = fuse.search(search).map((r) => r.item);
  }

  return (
    <>
      <SectionHeader title={t("Contactos")} />

      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t("Buscar contactos")}
      />

      {accounts.length > 1 && (
        <div className="px-[20px] pb-[5px] flex shrink-0">
          <AccountFilter
            accounts={accounts}
            account={account}
            onChange={setChosen}
          />
        </div>
      )}

      <SectionBody>
        {/* Members only read contacts: the services file them
            (contacts_addresses is read only). Adding one waits for the
            contacts table.
        <SectionItem
          title={t("Agregar contacto")}
          aside={
            <div className="p-[8px] bg-primary/10 rounded-full">
              <Plus className="w-[24px] h-[24px] text-primary" />
            </div>
          }
          onClick={() =>
            navigate({
              to: "/contacts/new",
              hash: (prevHash) => prevHash!,
            })
          }
        /> */}
        {search && filtered.length === 0 && (
          <div className="py-[32px] text-center text-muted-foreground text-[14px]">
            {t("Sin resultados para")} "{search}"
          </div>
        )}
        {filtered.map(({ row, name, handle, account }) => (
          <SectionItem
            key={addressId(row)}
            title={name || t("Sin nombre")}
            description={
              sayAccount ? `${handle} · ${titleOf(account)}` : handle
            }
            aside={<ContactAvatar row={row} />}
            onClick={() =>
              navigate({
                to: "/contacts/$addressId",
                params: { addressId: addressId(row) },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        ))}
      </SectionBody>
    </>
  );
}
