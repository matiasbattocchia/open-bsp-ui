import { useState } from "react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useDebounced } from "@/hooks/useDebounced";
import {
  ADDRESSES_LIMIT,
  contactHandle,
  useContactsAddresses,
} from "@/queries/useContactsAddresses";
import {
  CONTACTS_LIMIT,
  contactPictures,
  contactsHolding,
  useContacts,
} from "@/queries/useContacts";
import SectionItem from "@/components/SectionItem";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import ContactAvatar, { PersonAvatar } from "@/components/ContactAvatar";
import AccountFilter, {
  keyTitle,
  useAccountsByKey,
} from "@/components/AccountFilter";
import { entryLabel } from "@/components/ContactForm";
import SearchBar from "@/components/SearchBar";
import {
  type ContactEntry,
  type ContactRow,
  contactName,
} from "@/supabase/client";
import { accountKey } from "@/hooks/useChatRows";
import useBoundStore from "@/stores/useBoundStore";
import { isIncludedIn } from "@/utils/FormatUtils";
import { addressId } from "./$addressId";

export const Route = createFileRoute("/_auth/contacts/")({
  component: ListContacts,
});

/** Whether a search names an entry: a number by its digits, a handle with or
 * without its @, an id as it is. */
function entryMatches(entry: ContactEntry, term: string): boolean {
  if ("phone" in entry) {
    // An Argentine mobile written without its 9 is kept with it.
    const digits = term.replace(/\D/g, "");
    return (
      /^[\d\s()+.-]+$/.test(term) &&
      [digits, digits.replace(/^54(?=[123])/, "549")].some((value) =>
        entry.phone.includes(value),
      )
    );
  }
  if ("username" in entry) {
    return isIncludedIn(term.replace(/^@/, ""), entry.username);
  }
  return entry.address.includes(term);
}

function ListContacts() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const chosen = useBoundStore((state) => state.ui.contactsAccountFilter);
  const setChosen = useBoundStore((state) => state.ui.setContactsAccountFilter);
  const byKey = useAccountsByKey();

  // The accounts contact addresses are on, by name, to choose from. Test
  // chats' (local) have none worth listing.
  const titleOf = (key: string) => keyTitle(key, byKey.get(key));
  const accounts = [...byKey.entries()]
    .filter(([, row]) => row.service !== "local")
    .map(([key]) => key)
    .sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
  const account = chosen && accounts.includes(chosen) ? chosen : null;
  const accountRow = account ? byKey.get(account) : null;

  const { data: contacts = [] } = useContacts();
  const { data: rows = [] } = useContactsAddresses({
    search: term,
    account: accountRow,
  });
  // The account's addresses as the list reads them unsearched: the contacts
  // holding one are the account's.
  const { data: accountRows = [] } = useContactsAddresses({
    search: "",
    account: accountRow,
    enabled: !!accountRow,
  });

  // The addresses as the list reads them unfiltered, where a contact finds
  // its picture whatever the search or the account.
  const { data: allRows = [] } = useContactsAddresses({ search: "" });
  const known = [...rows, ...accountRows, ...allRows];
  const pictureOf = contactPictures(known);
  const byId = new Map(
    known.map((row) => [`${row.service}:${row.address}`, row]),
  );

  const holdingAny = (some: typeof rows) =>
    new Set(
      some.flatMap((row) =>
        contactsHolding(contacts, row).map((contact) => contact.id),
      ),
    );
  const onAccount = account ? holdingAny([...accountRows, ...rows]) : null;
  const holdingFound = holdingAny(rows);

  // The account's contacts, if one is chosen; those the search names, by
  // their name or an address, or that hold an address it found.
  const shown = contacts.filter(
    (contact) =>
      (!onAccount || onAccount.has(contact.id)) &&
      (!term ||
        isIncludedIn(term, contact.name) ||
        contact.addresses.some((entry) => entryMatches(entry, term)) ||
        holdingFound.has(contact.id)),
  );

  // Addresses a contact holds are read under it. Named addresses first, by
  // name; the nameless after them, by number or username.
  const addresses = rows
    .filter((row) => !contactsHolding(contacts, row).length)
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

  // With more than one account, an address says which it is on, unless the
  // filter already does.
  const sayAccount = accounts.length > 1 && !account;

  // An entry as the list reads it: an id as the handle (else the name) of
  // the address it is, when the list has read that address; else its service.
  const label = (entry: ContactEntry) => {
    const row =
      "address" in entry && byId.get(`${entry.service}:${entry.address}`);
    if (!row) return entryLabel(entry);
    const handle = contactHandle(row);
    return (
      (handle !== row.address && handle) ||
      contactName(row.extra) ||
      entryLabel(entry)
    );
  };

  // A contact's main address, its first number or handle (else its first),
  // and how many more it has.
  const summary = (contact: ContactRow) => {
    const main =
      contact.addresses.find((entry) => !("address" in entry)) ??
      contact.addresses[0];
    if (!main) return undefined;
    const more = contact.addresses.length - 1;
    return more > 0 ? `${label(main)} · ${more} ${t("más")}` : label(main);
  };

  const openContact = (contact: ContactRow) =>
    navigate({
      to: "/contacts/people/$contactId",
      params: { contactId: contact.id },
      hash: (prevHash) => prevHash!,
    });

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
        />

        {shown.map((contact) => (
          <SectionItem
            key={contact.id}
            title={contact.name}
            description={summary(contact)}
            aside={
              <PersonAvatar name={contact.name} row={pictureOf(contact)} />
            }
            onClick={() => void openContact(contact)}
          />
        ))}
        {contacts.length === CONTACTS_LIMIT && (
          <p className="px-[10px] py-[8px]">
            {t("Se muestran los primeros")} {CONTACTS_LIMIT}.
          </p>
        )}

        {shown.length > 0 && addresses.length > 0 && (
          <div className="mx-[10px] my-[8px] border-t border-border" />
        )}

        {term && !shown.length && !addresses.length && (
          <div className="py-[32px] text-center text-muted-foreground text-[14px]">
            {t("Sin resultados para")} "{term}"
          </div>
        )}
        {addresses.map(({ row, name, handle, account }) => (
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
        {rows.length === ADDRESSES_LIMIT && (
          <p className="px-[10px] py-[8px]">
            {t(
              "Se muestran las más recientes: buscá para encontrar las demás.",
            )}
          </p>
        )}
      </SectionBody>
    </>
  );
}
