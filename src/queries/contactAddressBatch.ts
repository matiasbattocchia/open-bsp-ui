import { type ContactAddressRow, supabase } from "@/supabase/client";
import type { Database } from "@/supabase/db_types";

/** The address book a contact is in: one connection's. */
type AddressBook = {
  orgId: string;
  orgAddress: string;
  service: Database["public"]["Enums"]["service"];
};

type Batch = {
  addresses: Set<string>;
  rows: Promise<Map<string, ContactAddressRow>>;
};

/** How long the first one asked for waits for others. */
const GATHER_MS = 10;

/** Addresses in one request: they go in its URL. */
const REQUEST_SIZE = 100;

const gathering = new Map<string, Batch>();

/** The entries of an address book, a request at a time. */
async function fetchRows(
  { orgId, orgAddress, service }: AddressBook,
  addresses: string[],
): Promise<Map<string, ContactAddressRow>> {
  const rows = new Map<string, ContactAddressRow>();

  for (let i = 0; i < addresses.length; i += REQUEST_SIZE) {
    const { data } = await supabase
      .from("contacts_addresses")
      .select()
      .eq("organization_id", orgId)
      .eq("organization_address", orgAddress)
      .eq("service", service)
      .in("address", addresses.slice(i, i + REQUEST_SIZE))
      .throwOnError();

    for (const row of data) rows.set(row.address, row);
  }

  return rows;
}

/**
 * A contact's entry in an address book, null when it has none. Those asked for
 * together, one by each row of the chat list, are read together: hundreds of
 * requests at once, each time the tab is looked at again, hold up the database
 * for everyone.
 */
export async function fetchContactAddress(
  book: AddressBook,
  address: string,
): Promise<ContactAddressRow | null> {
  const key = [book.orgId, book.service, book.orgAddress].join(":");
  let batch = gathering.get(key);

  if (!batch) {
    const addresses = new Set<string>();
    const rows = new Promise((resolve) => setTimeout(resolve, GATHER_MS)).then(
      () => {
        gathering.delete(key);
        return fetchRows(book, [...addresses]);
      },
    );
    batch = { addresses, rows };
    gathering.set(key, batch);
  }

  batch.addresses.add(address);

  return (await batch.rows).get(address) ?? null;
}
