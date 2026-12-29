import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ContactAddressRow, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { fetchContactAddress } from "./contactAddressBatch";
import { queryKeys } from "./queryKeys";
import { formatPhoneNumber } from "@/utils/FormatUtils";
import type { Database } from "@/supabase/db_types";
import type {
  InstagramContactAddressExtra,
  SlackContactAddressExtra,
  TelegramContactAddressExtra,
  TikTokContactAddressExtra,
  WhatsAppContactAddressExtra,
} from "@/supabase/types/extra_types";

type Service = Database["public"]["Enums"]["service"];

// A contacts_addresses row is an entry in ONE connection's address book: the
// PK is (organization_id, organization_address, service, address), so every
// lookup names the connection too. Its display name resolves from extra via
// contactName() — there is no contacts table to join.
export function useContactAddress(
  orgAddress: string | null | undefined,
  service: Service | null | undefined,
  address: string | null | undefined,
) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contactsAddresses.addressDetail(
      orgId,
      orgAddress,
      service,
      address,
    ),
    queryFn: () =>
      fetchContactAddress(
        { orgId: orgId!, orgAddress: orgAddress!, service: service! },
        address!,
      ),
    enabled: !!userId && !!orgId && !!orgAddress && !!service && !!address,
    experimental_prefetchInRender: true,
  });
}

/**
 * A contact's picture: a stored file (internal://) or the service's link.
 * WhatsApp Web and Telegram keep it in the profile the bridge read; Instagram
 * and TikTok in `picture`, their own expiring link standing in until a profile
 * read stores one; Slack links it. Undefined when the service gives none.
 */
export function contactPicture(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  switch (row?.service) {
    case "whatsapp-web":
    case "telegram":
      return (
        (
          row.extra as
            | WhatsAppContactAddressExtra
            | TelegramContactAddressExtra
            | null
        )?.profile?.picture || undefined
      );
    case "instagram":
    case "tiktok": {
      const extra = row.extra as
        | InstagramContactAddressExtra
        | TikTokContactAddressExtra
        | null;
      return extra?.picture ?? extra?.profile_picture_url;
    }
    case "slack":
      return (row.extra as SlackContactAddressExtra | null)?.picture;
  }
}

/** A contact's username on its service, as "@name"; undefined without one. */
export function contactUsername(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  const username = (row?.extra as { username?: string } | null)?.username;
  return username ? `@${username}` : undefined;
}

/**
 * A contact's number, its digits. On WhatsApp, the address they are filed
 * under, unless that is their BSUID (a user with a username whose number
 * WhatsApp hides), then the number WhatsApp sent beside it, if any. On
 * Telegram, the number it shows of them, or the one the account wrote to
 * first, which is their address.
 */
export function contactPhone(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  if (row?.service === "telegram") {
    return (
      (row.extra as TelegramContactAddressExtra | null)?.phone_number ||
      /^\+(\d+)$/.exec(row.address)?.[1]
    );
  }
  if (row?.service !== "whatsapp" && row?.service !== "whatsapp-web") return;
  const extra = row.extra as WhatsAppContactAddressExtra | null;
  return extra?.address_type === "bsuid"
    ? extra.phone_number || undefined
    : row.address;
}

/**
 * What a contact says of themself: WhatsApp's or Telegram's about, as the
 * bridge reads it, or an Instagram biography. Undefined when the service
 * gives none (the Cloud API, TikTok and Slack never do).
 */
export function contactBio(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  switch (row?.service) {
    case "whatsapp-web":
    case "telegram":
      return (
        (
          row.extra as
            | WhatsAppContactAddressExtra
            | TelegramContactAddressExtra
            | null
        )?.profile?.about || undefined
      );
    case "instagram":
      return (
        (row.extra as InstagramContactAddressExtra | null)?.biography ||
        undefined
      );
  }
}

/**
 * A contact as a list reads them, after their name: their number, else their
 * username, else their address.
 */
export function contactHandle(row: ContactAddressRow): string {
  const phone = contactPhone(row);
  return (
    (phone && formatPhoneNumber(phone)) || contactUsername(row) || row.address
  );
}

/**
 * Someone who wrote, when nothing names them: contactHandle once their row is
 * read; until then their number on WhatsApp, or the one a Telegram account
 * wrote to first, else their address.
 */
export function senderHandle(
  service: string,
  address: string,
  row: ContactAddressRow | null | undefined,
): string {
  if (row) return contactHandle(row);
  const phone =
    service === "whatsapp" || service === "whatsapp-web"
      ? address
      : service === "telegram"
        ? /^\+(\d+)$/.exec(address)?.[1]
        : undefined;
  return phone ? formatPhoneNumber(phone) : address;
}

/** The most addresses the list reads: the most recently active first. */
export const ADDRESSES_LIMIT = 1000;

/** A value as a PostgREST filter takes it, quoted: it may hold , . ( ). */
export function quoted(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * The organization's contact addresses, the most recently active first, up to
 * ADDRESSES_LIMIT (or `limit`): those of one account, and those a search finds by name,
 * username, number or id. The search runs on the server, so it reaches past
 * what the list shows. Test chats' addresses (local) are left out.
 */
export function useContactsAddresses({
  search,
  account,
  limit = ADDRESSES_LIMIT,
  enabled = true,
}: {
  search: string;
  account?: { service: Service; address: string } | null;
  limit?: number;
  enabled?: boolean;
}) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const term = search.trim();
  const accountService = account?.service;
  const accountAddress = account?.address;

  return useQuery({
    queryKey: queryKeys.contactsAddresses.list(
      orgId,
      term,
      accountService && `${accountService}:${accountAddress}`,
      limit,
    ),
    queryFn: async () => {
      let query = supabase
        .from("contacts_addresses")
        .select()
        .eq("organization_id", orgId!)
        .neq("service", "local");

      if (accountService && accountAddress) {
        query = query
          .eq("service", accountService)
          .eq("organization_address", accountAddress);
      }

      if (term) {
        // A number as it is written (+54 9 11 …) is searched by its digits,
        // and an Argentine mobile both with its 9 and without it: WhatsApp
        // keeps it, Telegram doesn't.
        const digits = /^[\d\s()+.-]+$/.test(term)
          ? term.replace(/\D/g, "")
          : "";
        const values = digits
          ? [
              ...new Set([
                digits,
                digits.replace(/^54(?=[123])/, "549"),
                digits.replace(/^549(?=[123])/, "54"),
              ]),
            ]
          : [term];
        query = query.or(
          values
            .flatMap((value) => {
              const like = quoted(`*${value}*`);
              // Usernames are kept without their @.
              const handle = quoted(`*${value.replace(/^@/, "")}*`);
              return [
                `extra->>name.ilike.${like}`,
                `extra->synced->>name.ilike.${like}`,
                `extra->>username.ilike.${handle}`,
                `extra->>phone_number.ilike.${like}`,
                `address.ilike.${like}`,
              ];
            })
            .join(","),
        );
      }

      return await query
        .order("updated_at", { ascending: false })
        .limit(limit)
        .throwOnError();
    },
    enabled: enabled && !!userId && !!orgId,
    select: (data) => data.data,
    placeholderData: (previous) => previous,
  });
}

/**
 * An admin's request to erase a contact: the row is marked (deleted_at) and
 * its messages with them on that account go in the background.
 */
export function useDeleteContactAddress() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (
      row: Pick<
        ContactAddressRow,
        "organization_address" | "service" | "address"
      >,
    ) =>
      await supabase
        .from("contacts_addresses")
        .delete()
        .eq("organization_id", orgId!)
        .eq("organization_address", row.organization_address)
        .eq("service", row.service)
        .eq("address", row.address)
        .throwOnError(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.contactsAddresses.all(orgId),
      }),
  });
}
