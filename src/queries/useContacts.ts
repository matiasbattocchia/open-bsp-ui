import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ContactAddressRow,
  type ContactEntry,
  type ContactInsert,
  type ContactRow,
  type ContactUpdate,
  type Json,
  supabase,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { type CachedResponse, queryKeys } from "./queryKeys";
import { contactPhone, contactPicture, quoted } from "./useContactsAddresses";
import type { Database } from "@/supabase/db_types";
import { isIncludedIn } from "@/utils/FormatUtils";

type Service = Database["public"]["Enums"]["service"];

/** The most contacts the app reads, by name. */
export const CONTACTS_LIMIT = 1000;

const WHATSAPP: Service[] = ["whatsapp", "whatsapp-web"];

/**
 * A WhatsApp number as WhatsApp names its user: an Argentine mobile written
 * without its 9 (54 and ten digits, the area code starting with 1, 2 or 3)
 * gets it, as the API files it (whatsapp_number).
 */
export function whatsappNumber(digits: string): string {
  return /^54[123]\d{9}$/.test(digits) ? `549${digits.slice(2)}` : digits;
}

/** A number as Telegram names its user: an Argentine mobile without the 9
 * that WhatsApp, and a contact, keep (whatsappNumber). */
export function telegramNumber(digits: string): string {
  return digits.replace(/^549(?=[123]\d{9}$)/, "54");
}

/** A handle as a contact keeps it: no @, lowercase. */
export function handleOf(username: string): string {
  return username.trim().replace(/^@/, "").toLowerCase();
}

/** Whether a search names an entry: a number by its digits, a handle with or
 * without its @, an id as it is. */
export function entryMatches(entry: ContactEntry, term: string): boolean {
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

/** What an entry is, as a key: the addresses that are it share it. */
export function entryKey(entry: ContactEntry): string {
  if ("phone" in entry) return `phone:${entry.phone}`;
  if ("username" in entry) return `${entry.service}:user:${entry.username}`;
  return `${entry.service}:id:${entry.address}`;
}

/**
 * The keys an address answers to: its id on its service, its handle there,
 * and on WhatsApp its number (filed under it, or beside a BSUID), which the
 * number reaches on whatsapp and whatsapp-web alike.
 */
export function addressKeys(row: {
  service: Service;
  address: string;
  extra?: Json | null;
}): string[] {
  const extra = row.extra as {
    username?: string;
    phone_number?: string;
  } | null;
  const keys = [`${row.service}:id:${row.address}`];
  if (WHATSAPP.includes(row.service)) {
    for (const phone of [row.address, extra?.phone_number]) {
      if (phone && /^\d+$/.test(phone)) {
        keys.push(`phone:${whatsappNumber(phone)}`);
      }
    }
  }
  if (extra?.username) {
    keys.push(`${row.service}:user:${handleOf(extra.username)}`);
  }
  return keys;
}

/**
 * The entry a contact address becomes in a contact: a WhatsApp number when
 * there is one, which reaches the person on both services; else its id,
 * which, unlike a handle, never changes.
 */
export function entryOf(row: ContactAddressRow): ContactEntry {
  const phone = WHATSAPP.includes(row.service) && contactPhone(row);
  return phone
    ? { phone: whatsappNumber(phone) }
    : { service: row.service, address: row.address };
}

export function useContacts() {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.all(orgId),
    queryFn: async () =>
      await supabase
        .from("contacts")
        .select()
        .eq("organization_id", orgId!)
        .order("name", { ascending: true })
        .limit(CONTACTS_LIMIT)
        .throwOnError(),
    enabled: !!userId && !!orgId,
    select: (data) => data.data as ContactRow[],
  });
}

export function useContact(id: string | undefined) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.detail(orgId, id),
    queryFn: async () =>
      await supabase
        .from("contacts")
        .select()
        .eq("organization_id", orgId!)
        .eq("id", id!)
        .single()
        .throwOnError(),
    enabled: !!userId && !!orgId && !!id,
    select: (data) => data.data as ContactRow,
    experimental_prefetchInRender: true,
  });
}

// Each list of contacts, indexed by its entries' keys once.
const indexes = new WeakMap<ContactRow[], Map<string, ContactRow[]>>();

function indexOf(contacts: ContactRow[]): Map<string, ContactRow[]> {
  let index = indexes.get(contacts);
  if (!index) {
    index = new Map();
    for (const contact of contacts) {
      for (const entry of contact.addresses) {
        const key = entryKey(entry);
        index.set(key, [...(index.get(key) ?? []), contact]);
      }
    }
    indexes.set(contacts, index);
  }
  return index;
}

/** The contacts that hold an address, by name. */
export function contactsHolding(
  contacts: ContactRow[] | undefined,
  row: { service: Service; address: string; extra?: Json | null } | null,
): ContactRow[] {
  if (!contacts || !row) return [];
  const index = indexOf(contacts);
  const found = new Set<ContactRow>();
  for (const key of addressKeys(row)) {
    for (const contact of index.get(key) ?? []) found.add(contact);
  }
  return [...found];
}

/** The contacts that hold an entry, by name. */
export function contactsWith(
  contacts: ContactRow[] | undefined,
  entry: ContactEntry,
): ContactRow[] {
  return (contacts && indexOf(contacts).get(entryKey(entry))) ?? [];
}

/**
 * The address whose picture a contact shows, among `rows`: the most recently
 * active of its addresses that has one. Undefined when none does.
 */
export function contactPictures(
  rows: ContactAddressRow[],
): (contact: Pick<ContactRow, "addresses">) => ContactAddressRow | undefined {
  const byKey = new Map<string, ContactAddressRow>();
  for (const row of rows) {
    if (!contactPicture(row)) continue;
    for (const key of addressKeys(row)) {
      const held = byKey.get(key);
      if (!held || held.updated_at < row.updated_at) byKey.set(key, row);
    }
  }
  return (contact) => {
    let found: ContactAddressRow | undefined;
    for (const entry of contact.addresses) {
      const row = byKey.get(entryKey(entry));
      if (row && (!found || found.updated_at < row.updated_at)) found = row;
    }
    return found;
  };
}

/**
 * The name a member gave the person at an address, in a contact: it goes
 * before the names the services give. Undefined when no contact holds it.
 */
export function useContactName(
  row:
    | { service: Service; address: string; extra?: Json | null }
    | null
    | undefined,
): string | undefined {
  const { data: contacts } = useContacts();
  return contactsHolding(contacts, row ?? null)[0]?.name;
}

/** Entries in one request: each takes several filters, in its URL. */
const ENTRIES_PER_REQUEST = 20;

/** The contact addresses that may be some entries (see useEntryAddresses). */
async function fetchEntryAddresses(
  orgId: string,
  entries: ContactEntry[],
): Promise<ContactAddressRow[]> {
  const filters: string[] = [];

  // A number also finds an Argentine mobile filed without its 9.
  const phones = entries
    .flatMap((entry) =>
      "phone" in entry
        ? [entry.phone, entry.phone.replace(/^549(?=[123]\d{9}$)/, "54")]
        : [],
    )
    .map(quoted)
    .join(",");
  if (phones) {
    filters.push(
      `and(service.in.(whatsapp,whatsapp-web),address.in.(${phones}))`,
      `and(service.in.(whatsapp,whatsapp-web),extra->>phone_number.in.(${phones}))`,
    );
  }
  for (const entry of entries) {
    if ("address" in entry) {
      filters.push(
        `and(service.eq.${entry.service},address.eq.${quoted(entry.address)})`,
      );
    } else if ("username" in entry) {
      // Case aside, as the services tell handles; an exact match below.
      for (const handle of [entry.username, `@${entry.username}`]) {
        filters.push(
          `and(service.eq.${entry.service},extra->>username.ilike.${quoted(handle)})`,
        );
      }
    }
  }

  if (!filters.length) return [];

  const { data } = await supabase
    .from("contacts_addresses")
    .select()
    .eq("organization_id", orgId)
    .or(filters.join(","))
    .order("updated_at", { ascending: false })
    .limit(200)
    .throwOnError();

  return data;
}

/**
 * The contact addresses a contact's entries are, the most recently active
 * first: a number on whatsapp and whatsapp-web (filed under it, or beside a
 * BSUID), an id on its service, a handle there.
 */
export function useEntryAddresses(entries: ContactEntry[]) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const keys = entries.map(entryKey).sort();

  return useQuery({
    queryKey: queryKeys.contactsAddresses.matching(orgId, keys),
    queryFn: async () => {
      const requests = [];
      for (let i = 0; i < entries.length; i += ENTRIES_PER_REQUEST) {
        requests.push(
          fetchEntryAddresses(
            orgId!,
            entries.slice(i, i + ENTRIES_PER_REQUEST),
          ),
        );
      }
      const rows = (await Promise.all(requests)).flat();

      const wanted = new Set(keys);
      return rows
        .filter((row) => addressKeys(row).some((key) => wanted.has(key)))
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    },
    enabled: !!userId && !!orgId,
    placeholderData: (previous) => previous,
  });
}

function useContactsCache() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return {
    orgId,
    refresh: (contact?: ContactRow) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(orgId),
        exact: true,
      });
      if (contact) {
        queryClient.setQueryData<CachedResponse<ContactRow>>(
          queryKeys.contacts.detail(orgId, contact.id),
          (old) =>
            old ? { ...old, data: contact } : { data: contact, error: null },
        );
      }
    },
  };
}

export function useCreateContact() {
  const { orgId, refresh } = useContactsCache();

  return useMutation({
    mutationFn: async (data: Omit<ContactInsert, "organization_id">) => {
      if (!orgId) throw new Error("No active organization");

      const { data: contact } = await supabase
        .from("contacts")
        .insert({ ...data, organization_id: orgId })
        .select()
        .single()
        .throwOnError();

      return contact as ContactRow;
    },
    onSuccess: (contact) => refresh(contact),
  });
}

export function useUpdateContact() {
  const { orgId, refresh } = useContactsCache();

  return useMutation({
    mutationFn: async ({ id, ...data }: ContactUpdate & { id: string }) => {
      if (!orgId) throw new Error("No active organization");

      const { data: contact } = await supabase
        .from("contacts")
        .update(data)
        .eq("organization_id", orgId)
        .eq("id", id)
        .select()
        .single()
        .throwOnError();

      return contact as ContactRow;
    },
    onSuccess: (contact) => refresh(contact),
  });
}

export function useDeleteContact() {
  const { orgId, refresh } = useContactsCache();

  return useMutation({
    mutationFn: async (id: string) => {
      if (!orgId) throw new Error("No active organization");

      await supabase
        .from("contacts")
        .delete()
        .eq("organization_id", orgId)
        .eq("id", id)
        .throwOnError();
    },
    onSuccess: () => refresh(),
  });
}
