import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ImagePlus, MessageCircle } from "lucide-react";
import {
  type CountryCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";
import useBoundStore from "@/stores/useBoundStore";
import { useTranslation } from "@/hooks/useTranslation";
import { useDebounced } from "@/hooks/useDebounced";
import { openConversation, startPublication } from "@/utils/ConversationUtils";
import { formatPhoneNumber, isIncludedIn } from "@/utils/FormatUtils";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import SectionItem from "@/components/SectionItem";
import SearchBar from "@/components/SearchBar";
import ContactAvatar, { PersonAvatar } from "@/components/ContactAvatar";
import AccountFilter, {
  keyTitle,
  useAccountsByKey,
} from "@/components/AccountFilter";
import { accountLabel, isWorking } from "@/components/ConnectionIssue";
import { entryLabel, SERVICE_NAMES } from "@/components/ContactForm";
import {
  ADDRESSES_LIMIT,
  contactHandle,
  useContactsAddresses,
} from "@/queries/useContactsAddresses";
import {
  addressKeys,
  contactPictures,
  contactsHolding,
  entryKey,
  entryMatches,
  useContacts,
  whatsappNumber,
} from "@/queries/useContacts";
import {
  type ContactEntry,
  type ContactRow,
  type OrganizationAddressRow,
  contactName,
} from "@/supabase/client";

export const Route = createFileRoute("/_auth/conversations/new")({
  component: NewChat,
});

/**
 * The services where an account can write first: WhatsApp's, to a number.
 * Instagram and TikTok only answer whoever wrote to them.
 */
const WRITES_FIRST: OrganizationAddressRow["service"][] = [
  "whatsapp",
  "whatsapp-web",
];

/** The services an account publishes posts on. */
const PUBLISHES: OrganizationAddressRow["service"][] = ["instagram", "tiktok"];

/** Where the account's own number is from: a number written without its
 * country code is read as one from there. */
function countryOf(
  row: OrganizationAddressRow | undefined,
): CountryCode | undefined {
  const phone = (row?.extra as { phone_number?: string } | null)?.phone_number;
  return phone ? parsePhoneNumberFromString(`+${phone}`)?.country : undefined;
}

/** A search that is a number, as WhatsApp names its user (whatsappNumber);
 * undefined when it isn't one. */
function typedNumber(
  term: string,
  country: CountryCode | undefined,
): string | undefined {
  if (!/^[\d\s()+.-]+$/.test(term)) return;
  const parsed = parsePhoneNumberFromString(term, country);
  return parsed?.isValid() ? whatsappNumber(parsed.number.slice(1)) : undefined;
}

/**
 * Who to write to, from one of the accounts that can write first: a contact,
 * an address the account has seen, or a number never written to. Opens the
 * chat there is, else a new one, which its first message starts. Or a new
 * publication, on an account that publishes, which its post starts.
 */
function NewChat() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const listed = useBoundStore((state) => state.ui.accountFilter);
  const byKey = useAccountsByKey();
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const [chosen, setChosen] = useState<string | null>(null);

  // The connected accounts that write first: WhatsApp's numbers before
  // WhatsApp Web's, each by name.
  const titleOf = (key: string) => keyTitle(key, byKey.get(key));
  const accounts = [...byKey.entries()]
    .filter(([, row]) => WRITES_FIRST.includes(row.service) && isWorking(row))
    .sort(
      ([a, rowA], [b, rowB]) =>
        WRITES_FIRST.indexOf(rowA.service) -
          WRITES_FIRST.indexOf(rowB.service) ||
        titleOf(a).localeCompare(titleOf(b)),
    )
    .map(([key]) => key);
  // The one chosen, else the one the chat list shows, else the first.
  const account =
    [chosen, listed].find((key) => !!key && accounts.includes(key)) ??
    accounts[0] ??
    null;
  const accountRow = account ? byKey.get(account) : undefined;

  // The connected accounts that publish, by name.
  const publishing = [...byKey.values()]
    .filter((row) => PUBLISHES.includes(row.service) && isWorking(row))
    .sort((a, b) => accountLabel(a).localeCompare(accountLabel(b)));

  const { data: contacts = [] } = useContacts();
  const { data: rows = [] } = useContactsAddresses({
    search: term,
    account: accountRow,
    enabled: !!accountRow,
  });
  // The account's addresses unsearched: where a contact's entry finds the
  // address its chat is filed under.
  const { data: accountRows = [] } = useContactsAddresses({
    search: "",
    account: accountRow,
    enabled: !!accountRow,
  });
  const known = [...rows, ...accountRows];
  const pictureOf = contactPictures(known);

  // Where an entry reaches the person on the account: the address the
  // account files them under, else their number; nowhere for a handle or
  // another service's id.
  const addressOf = (entry: ContactEntry): string | undefined => {
    if (!accountRow) return;
    const key = entryKey(entry);
    const row = known.find((row) => addressKeys(row).includes(key));
    if (row) return row.address;
    if ("phone" in entry) return entry.phone;
    if ("address" in entry && entry.service === accountRow.service) {
      return entry.address;
    }
  };

  // The contacts the search names, by their name or an entry, or that hold
  // an address it found: one line for each address that reaches them.
  const holdingFound = new Set(
    rows.flatMap((row) =>
      contactsHolding(contacts, row).map((contact) => contact.id),
    ),
  );
  const people = contacts
    .filter(
      (contact) =>
        !term ||
        isIncludedIn(term, contact.name) ||
        contact.addresses.some((entry) => entryMatches(entry, term)) ||
        holdingFound.has(contact.id),
    )
    .flatMap((contact) => {
      const seen = new Set<string>();
      return contact.addresses.flatMap((entry) => {
        const address = addressOf(entry);
        if (!address || seen.has(address)) return [];
        seen.add(address);
        return [{ contact, entry, address }];
      });
    });

  // The account's addresses no contact holds. Named ones first, by name; the
  // nameless after them, by number.
  const addresses = rows
    .filter((row) => !contactsHolding(contacts, row).length)
    .map((row) => ({
      row,
      name: contactName(row.extra),
      handle: contactHandle(row),
    }))
    .sort(
      (a, b) =>
        Number(!a.name) - Number(!b.name) ||
        (a.name || a.handle).localeCompare(b.name || b.handle),
    );

  // A number written in full that nothing above is.
  const number = typedNumber(term, countryOf(accountRow));
  const isNew =
    !!number &&
    !people.some((person) => person.address === number) &&
    !known.some((row) => addressKeys(row).includes(`phone:${number}`));
  const numberLike = /^[\d\s()+.-]+$/.test(term);

  const open = async (address: string, name: string) => {
    if (!activeOrgId || !accountRow) return;
    const convId = await openConversation({
      organization_id: activeOrgId,
      organization_address: accountRow.address,
      service: accountRow.service,
      address,
      name,
    });
    void navigate({ to: "/conversations", hash: convId });
  };

  const personKey = (contact: ContactRow, address: string) =>
    `${contact.id}:${address}`;

  return (
    <>
      <SectionHeader title={t("Nueva conversación")} />

      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t("Buscar nombre o número de teléfono")}
        autoFocus
      />

      <SectionBody>
        {!term &&
          publishing.map((row) => (
            <SectionItem
              key={`${row.service}:${row.address}`}
              title={t("Nueva publicación")}
              description={`${SERVICE_NAMES[row.service]} · ${accountLabel(row)}`}
              aside={
                <div className="p-[8px] bg-primary/10 rounded-full">
                  <ImagePlus className="w-[24px] h-[24px] text-primary" />
                </div>
              }
              onClick={() =>
                navigate({
                  to: "/conversations",
                  hash: startPublication(row),
                })
              }
            />
          ))}

        {/* The account that writes, when there is more than one. */}
        {accounts.length > 1 && (
          <div className="px-[10px] py-[6px] flex items-center gap-[8px] text-[14px] text-muted-foreground">
            {t("Desde")}
            <AccountFilter
              accounts={accounts}
              account={account}
              onChange={setChosen}
              all={false}
            />
          </div>
        )}

        {!accountRow && (
          <div className="instructions px-[10px] py-[8px]">
            <p>
              {t(
                "Para escribir primero hace falta un número de WhatsApp conectado: Instagram y TikTok solo responden a quien les escribe.",
              )}
            </p>
            <button
              type="button"
              className="chip"
              onClick={() =>
                navigate({
                  to: "/integrations/new",
                  hash: (prevHash) => prevHash!,
                })
              }
            >
              {t("Conectar una cuenta")}
            </button>
          </div>
        )}

        {number && isNew && (
          <SectionItem
            title={formatPhoneNumber(number)}
            description={t("Número nuevo")}
            aside={
              <div className="p-[8px] bg-primary/10 rounded-full">
                <MessageCircle className="w-[24px] h-[24px] text-primary" />
              </div>
            }
            onClick={() => void open(number, formatPhoneNumber(number))}
          />
        )}

        {people.map(({ contact, entry, address }) => (
          <SectionItem
            key={personKey(contact, address)}
            title={contact.name}
            description={entryLabel(entry, known)}
            aside={
              <PersonAvatar name={contact.name} row={pictureOf(contact)} />
            }
            onClick={() => void open(address, contact.name)}
          />
        ))}

        {people.length > 0 && addresses.length > 0 && (
          <div className="mx-[10px] my-[8px] border-t border-border" />
        )}

        {addresses.map(({ row, name, handle }) => (
          <SectionItem
            key={row.address}
            title={name || t("Sin nombre")}
            description={handle}
            aside={<ContactAvatar row={row} />}
            onClick={() => void open(row.address, name || handle)}
          />
        ))}

        {accountRow &&
          term &&
          !isNew &&
          !people.length &&
          !addresses.length && (
            <div className="py-[32px] text-center text-muted-foreground text-[14px]">
              {numberLike && !number
                ? t("Escribí el número con su código de país.")
                : `${t("Sin resultados para")} "${term}"`}
            </div>
          )}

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
