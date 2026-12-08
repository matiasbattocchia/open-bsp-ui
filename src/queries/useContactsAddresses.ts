import { useQuery } from "@tanstack/react-query";
import { type ContactAddressRow, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";
import { formatPhoneNumber } from "@/utils/FormatUtils";
import type { Database } from "@/supabase/db_types";
import type {
  InstagramContactAddressExtra,
  SlackContactAddressExtra,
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
    queryKey: queryKeys.contacts.addressDetail(
      orgId,
      orgAddress,
      service,
      address,
    ),
    queryFn: async () =>
      await supabase
        .from("contacts_addresses")
        .select()
        .eq("organization_id", orgId!)
        .eq("organization_address", orgAddress!)
        .eq("service", service!)
        .eq("address", address!)
        .maybeSingle()
        .throwOnError(),
    enabled: !!userId && !!orgId && !!orgAddress && !!service && !!address,
    select: (data) => data.data,
    experimental_prefetchInRender: true,
  });
}

/**
 * A contact's picture: a stored file (internal://) or the service's link.
 * WhatsApp Web keeps it in the profile the bridge read; Instagram and TikTok
 * in `picture`, their own expiring link standing in until a profile read
 * stores one; Slack links it. Undefined when the service gives none.
 */
export function contactPicture(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  switch (row?.service) {
    case "whatsapp-web":
      return (
        (row.extra as WhatsAppContactAddressExtra | null)?.profile?.picture ||
        undefined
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
 * A WhatsApp contact's number, its digits: the address they are filed under,
 * unless that is their BSUID (a user with a username whose number WhatsApp
 * hides), then the number WhatsApp sent beside it, if any.
 */
export function contactPhone(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  if (row?.service !== "whatsapp" && row?.service !== "whatsapp-web") return;
  const extra = row.extra as WhatsAppContactAddressExtra | null;
  return extra?.address_type === "bsuid"
    ? extra.phone_number || undefined
    : row.address;
}

/**
 * What a contact says of themself: WhatsApp's about, as the WhatsApp Web
 * bridge reads it, or an Instagram biography. Undefined when the service
 * gives none (the Cloud API, TikTok and Slack never do).
 */
export function contactBio(
  row: ContactAddressRow | null | undefined,
): string | undefined {
  switch (row?.service) {
    case "whatsapp-web":
      return (
        (row.extra as WhatsAppContactAddressExtra | null)?.profile?.about ||
        undefined
      );
    case "instagram":
      return (
        (row.extra as InstagramContactAddressExtra | null)?.biography ||
        undefined
      );
  }
}

/**
 * A contact as a list reads them, after their name: their number on WhatsApp,
 * else their username, else their address.
 */
export function contactHandle(row: ContactAddressRow): string {
  const phone = contactPhone(row);
  return (
    (phone && formatPhoneNumber(phone)) || contactUsername(row) || row.address
  );
}

export function useContactsAddresses() {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.all(orgId),
    queryFn: async () => {
      const PAGE_SIZE = 1000;
      let allData: ContactAddressRow[] = [];
      let offset = 0;

      while (true) {
        const { data: page } = await supabase
          .from("contacts_addresses")
          .select()
          .eq("organization_id", orgId!)
          .order("address", { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1)
          .throwOnError();

        allData = [...allData, ...page];
        if (page.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      return { data: allData };
    },
    enabled: !!userId && !!orgId,
    select: (data) => data.data,
  });
}

// Members only read contacts: the services file them (contacts_addresses is
// read only). The writes below wait for the contacts table; they import
// useMutation, useQueryClient and ContactAddressInsert.
/*
export function useCreateContactAddress() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (data: Omit<ContactAddressInsert, "organization_id">) => {
      if (!orgId) throw new Error("No active organization");

      const { data: row } = await supabase
        .from("contacts_addresses")
        .insert({ ...data, organization_id: orgId })
        .select()
        .single()
        .throwOnError();

      return row;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(orgId),
      });
    },
  });
}

// Only non-synced entries are the member's to write: a synced one mirrors the
// service's address book and RLS refuses the update.
export function useUpdateContactAddress() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (
      data: Pick<
        ContactAddressRow,
        "organization_address" | "service" | "address"
      > &
        Pick<ContactAddressInsert, "extra" | "status">,
    ) => {
      if (!orgId) throw new Error("No active organization");

      const { organization_address, service, address, ...patch } = data;

      const { data: row } = await supabase
        .from("contacts_addresses")
        .update(patch)
        .eq("organization_id", orgId)
        .eq("organization_address", organization_address)
        .eq("service", service)
        .eq("address", address)
        .select()
        .single()
        .throwOnError();

      return row;
    },
    onSuccess: (row) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(orgId),
      });
      queryClient.setQueryData(
        queryKeys.contacts.addressDetail(
          orgId,
          row.organization_address,
          row.service,
          row.address,
        ),
        { data: row },
      );
    },
  });
}

export function useDeleteContactAddress() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (
      data: Pick<
        ContactAddressRow,
        "organization_address" | "service" | "address"
      >,
    ) => {
      if (!orgId) throw new Error("No active organization");

      await supabase
        .from("contacts_addresses")
        .delete()
        .eq("organization_id", orgId)
        .eq("organization_address", data.organization_address)
        .eq("service", data.service)
        .eq("address", data.address)
        .throwOnError();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(orgId),
      });
    },
  });
}
*/
