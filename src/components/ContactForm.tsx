import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useForm, useWatch } from "react-hook-form";
import { Phone, Plus, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useDebounced } from "@/hooks/useDebounced";
import {
  contactPictures,
  contactsWith,
  entryKey,
  entryOf,
  handleOf,
  useContacts,
  useCreateContact,
  useEntryAddresses,
  useUpdateContact,
  whatsappNumber,
} from "@/queries/useContacts";
import {
  contactHandle,
  useContactsAddresses,
} from "@/queries/useContactsAddresses";
import {
  type ContactAddressRow,
  type ContactEntry,
  type ContactRow,
  contactName,
} from "@/supabase/client";
import type { Database } from "@/supabase/db_types";
import { formatPhoneNumber, isValidPhoneNumber } from "@/utils/FormatUtils";
import { accountKey } from "@/hooks/useChatRows";
import { keyTitle, useAccountsByKey } from "./AccountFilter";
import ContactAvatar, { PersonAvatar } from "./ContactAvatar";
import ServiceIcon from "./ServiceIcon";
import SectionBody from "./SectionBody";
import SectionFooter from "./SectionFooter";
import SectionItem from "./SectionItem";
import Button from "./Button";

type Service = Database["public"]["Enums"]["service"];

export const SERVICE_NAMES: Record<Service, string> = {
  whatsapp: "WhatsApp",
  "whatsapp-web": "WhatsApp Web",
  instagram: "Instagram",
  tiktok: "TikTok",
  slack: "Slack",
  local: "OpenBSP",
  discord: "Discord",
  teams: "Teams",
};

// The services whose people have a handle (@username) of their own.
const HANDLE_SERVICES: Service[] = ["instagram", "tiktok", "whatsapp"];

/**
 * An entry as a member reads it: the number, the handle, and for an id the
 * name its address goes by where one of the accounts has seen it, given the
 * addresses (`rows`). Without them an id reads as its service, as a list
 * shows it.
 */
export function entryLabel(
  entry: ContactEntry,
  rows?: ContactAddressRow[],
): string {
  if ("phone" in entry) return formatPhoneNumber(entry.phone);
  if ("username" in entry) return `@${entry.username}`;
  if (!rows) return SERVICE_NAMES[entry.service];
  const row = rows.find(
    (row) => row.service === entry.service && row.address === entry.address,
  );
  return (
    (row && (contactName(row.extra) || contactHandle(row))) ||
    `${SERVICE_NAMES[entry.service]} ${entry.address}`
  );
}

/** A number for WhatsApp, a service's icon for the rest. */
export function EntryIcon({ entry }: { entry: ContactEntry }) {
  return "phone" in entry ? (
    <Phone className="w-[20px] h-[20px] text-muted-foreground shrink-0" />
  ) : (
    <ServiceIcon service={entry.service} size={20} />
  );
}

type ContactFormValues = {
  name: string;
  notes: string;
  addresses: ContactEntry[];
};

/**
 * A contact's name, addresses and notes, to create one (`initial`) or edit
 * one (`contact`). Below the form, the addresses as the accounts have seen
 * them, each opening its page.
 */
export default function ContactForm({
  contact,
  initial,
}: {
  contact?: ContactRow;
  initial?: { name: string; addresses: ContactEntry[] };
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const createContact = useCreateContact();
  const updateContact = useUpdateContact();
  const { data: contacts } = useContacts();
  const byKey = useAccountsByKey();

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { isValid, isDirty },
  } = useForm<ContactFormValues>({
    mode: "onChange",
    values: contact
      ? {
          name: contact.name,
          notes: contact.notes ?? "",
          addresses: contact.addresses,
        }
      : {
          name: initial?.name ?? "",
          notes: "",
          addresses: initial?.addresses ?? [],
        },
  });
  const addresses = useWatch({ control, name: "addresses" });
  const name = useWatch({ control, name: "name" });
  const { data: rows = [] } = useEntryAddresses(addresses);
  const picture = contactPictures(rows)({ addresses });

  const setAddresses = (next: ContactEntry[]) =>
    setValue("addresses", next, { shouldDirty: true });

  const save = handleSubmit((data) => {
    const values = {
      name: data.name.trim(),
      notes: data.notes.trim() || null,
      addresses: data.addresses,
    };
    if (contact) {
      updateContact.mutate({ id: contact.id, ...values });
    } else {
      createContact.mutate(values, {
        onSuccess: (created) =>
          navigate({
            to: "/contacts/people/$contactId",
            params: { contactId: created.id },
            hash: (prevHash) => prevHash!,
            replace: true,
          }),
      });
    }
  });

  return (
    <>
      <SectionBody>
        {(contact || picture) && (
          <PersonAvatar name={name} row={picture} size={96} />
        )}
        <form id="contact-form" onSubmit={(e) => void save(e)}>
          <label>
            <div className="label">{t("Nombre")}</div>
            <input
              type="text"
              className="text"
              placeholder={t("Nombre del contacto")}
              maxLength={200}
              {...register("name", {
                validate: (value) => value.trim().length > 0,
              })}
            />
          </label>

          <div>
            <div className="label">{t("Direcciones")}</div>
            <div className="flex flex-col">
              {addresses.map((entry) => {
                const others = contactsWith(contacts, entry).filter(
                  (other) => other.id !== contact?.id,
                );
                return (
                  <div
                    key={entryKey(entry)}
                    className="flex items-center gap-[12px] min-h-[40px]"
                  >
                    <EntryIcon entry={entry} />
                    <div className="flex flex-col min-w-0 grow">
                      <span className="text-[16px] text-foreground truncate">
                        {entryLabel(entry, rows)}
                      </span>
                      {others.length > 0 && (
                        <span className="text-[13px] text-amber-600 truncate">
                          {t("También en")}{" "}
                          {others.map((other) => other.name).join(", ")}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="p-[8px] hover:bg-muted rounded-full shrink-0"
                      title={t("Quitar")}
                      onClick={() =>
                        setAddresses(
                          addresses.filter(
                            (other) => entryKey(other) !== entryKey(entry),
                          ),
                        )
                      }
                    >
                      <X className="w-[16px] h-[16px] text-muted-foreground" />
                    </button>
                  </div>
                );
              })}
              {addresses.length < 50 && (
                <AddressPicker
                  entries={addresses}
                  onAdd={(entry) => setAddresses([...addresses, entry])}
                />
              )}
            </div>
          </div>

          <label>
            <div className="label">{t("Notas")}</div>
            <textarea
              className="text"
              placeholder={t("Lo que el equipo debería saber")}
              maxLength={4000}
              rows={2}
              {...register("notes")}
            />
          </label>
        </form>

        {rows.length > 0 && (
          <div className="mt-[24px]">
            <div className="label pl-[10px]">{t("En las cuentas")}</div>
            {rows.map((row) => (
              <SectionItem
                key={`${row.service}~${row.organization_address}~${row.address}`}
                title={contactName(row.extra) || contactHandle(row)}
                description={`${contactHandle(row)} · ${keyTitle(
                  accountKey(row),
                  byKey.get(accountKey(row)),
                )}`}
                aside={<ContactAvatar row={row} />}
                onClick={() =>
                  navigate({
                    to: "/contacts/$addressId",
                    params: {
                      addressId: [
                        row.service,
                        row.organization_address,
                        row.address,
                      ].join("~"),
                    },
                    hash: (prevHash) => prevHash!,
                  })
                }
              />
            ))}
          </div>
        )}
      </SectionBody>

      <SectionFooter>
        <Button
          form="contact-form"
          type="submit"
          invalid={!isValid || (!!contact && !isDirty)}
          loading={createContact.isPending || updateContact.isPending}
          className="primary"
        >
          {contact ? t("Actualizar") : t("Crear")}
        </Button>
      </SectionFooter>
    </>
  );
}

/**
 * Where an address is added: typed as a number or a @handle, or found among
 * the accounts' contact addresses by name, number or handle.
 */
function AddressPicker({
  entries,
  onAdd,
}: {
  entries: ContactEntry[];
  onAdd: (entry: ContactEntry) => void;
}) {
  const { translate: t } = useTranslation();
  const byKey = useAccountsByKey();
  const [term, setTerm] = useState("");
  const search = useDebounced(term.trim());
  const {
    data: found = [],
    isPlaceholderData,
    isFetching,
  } = useContactsAddresses({
    search,
    limit: 5,
    enabled: search.length >= 2,
  });

  const taken = new Set(entries.map(entryKey));
  const typed = term.trim();

  // A number, typed with its country code.
  const phone = /^\+?[\d\s().-]{7,}$/.test(typed)
    ? `+${typed.replace(/\D/g, "")}`
    : undefined;
  const phoneEntry: ContactEntry | undefined =
    phone && isValidPhoneNumber(phone)
      ? { phone: whatsappNumber(phone.slice(1)) }
      : undefined;

  // A handle, on the services the organization has accounts on (else all).
  const handle = typed.startsWith("@") ? handleOf(typed) : "";
  const connected = HANDLE_SERVICES.filter((service) =>
    [...byKey.values()].some((account) => account.service === service),
  );
  const handleEntries: ContactEntry[] =
    handle && /^[^\s@]{1,64}$/.test(handle)
      ? (connected.length ? connected : HANDLE_SERVICES).map((service) => ({
          service,
          username: handle,
        }))
      : [];

  const options: { entry: ContactEntry; label: string }[] = [
    ...(phoneEntry
      ? [
          {
            entry: phoneEntry,
            label: `${t("Agregar el número")} ${formatPhoneNumber(phoneEntry.phone)}`,
          },
        ]
      : []),
    ...handleEntries.map((entry) => ({
      entry,
      label: `${t("Agregar")} @${handle} ${t("en")} ${SERVICE_NAMES[(entry as { service: Service }).service]}`,
    })),
  ].filter((option) => !taken.has(entryKey(option.entry)));

  // What the search found, unless the contact already has it; nothing from
  // an earlier search while this one runs.
  const settled = search === typed && search.length >= 2;
  const rows =
    settled && !isPlaceholderData
      ? found.filter((row) => !taken.has(entryKey(entryOf(row))))
      : [];

  const add = (entry: ContactEntry) => {
    onAdd(entry);
    setTerm("");
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-[12px] min-h-[40px]">
        {/* On the text's line: the input's underline lies below it. */}
        <Plus className="w-[20px] h-[20px] mb-[4px] text-muted-foreground shrink-0" />
        <input
          type="text"
          className="text"
          placeholder={t("Agregar: un número, un @usuario o un nombre")}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            // Enter takes the first suggestion, never the form.
            if (e.key !== "Enter") return;
            e.preventDefault();
            const first = options[0]?.entry ?? (rows[0] && entryOf(rows[0]));
            if (first) add(first);
          }}
        />
      </div>

      {options.map(({ entry, label }) => (
        <button
          key={entryKey(entry)}
          type="button"
          className="flex items-center gap-[12px] min-h-[40px] pl-[32px] text-left text-[15px] text-primary hover:bg-accent rounded-lg"
          onClick={() => add(entry)}
        >
          <EntryIcon entry={entry} />
          {label}
        </button>
      ))}

      {rows.map((row) => (
        <SectionItem
          key={`${row.service}~${row.organization_address}~${row.address}`}
          title={contactName(row.extra) || contactHandle(row)}
          description={`${contactHandle(row)} · ${keyTitle(
            accountKey(row),
            byKey.get(accountKey(row)),
          )}`}
          aside={<ContactAvatar row={row} />}
          onClick={() => add(entryOf(row))}
        />
      ))}

      {settled && !isFetching && !options.length && !rows.length && (
        <div className="pl-[32px] py-[8px] text-[14px] text-muted-foreground">
          {t("Sin resultados para")} "{typed}"
        </div>
      )}
    </div>
  );
}
