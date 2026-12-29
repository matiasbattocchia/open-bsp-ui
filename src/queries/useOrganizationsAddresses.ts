import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";
import type { OrganizationAddressRow } from "@/supabase/types/database_types";
import type {
  InstagramOrganizationAddressExtra,
  TelegramOrganizationAddressExtra,
  TikTokOrganizationAddressExtra,
  WhatsAppOrganizationAddressExtra,
} from "@/supabase/types/extra_types";

export function useOrganizationsAddresses() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.organizations.addresses(orgId),
    queryFn: async () =>
      await supabase
        .from("organizations_addresses")
        .select("*")
        .eq("organization_id", orgId!)
        .throwOnError(),
    enabled: !!orgId,
    select: (data) => data.data,
  });
}

/**
 * Deletes a disconnected account (admins): it is gone from the list at once,
 * and its history goes in the background.
 */
export function useDeleteOrganizationAddress() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (
      row: Pick<OrganizationAddressRow, "service" | "address">,
    ) =>
      await supabase
        .from("organizations_addresses")
        .delete()
        .eq("organization_id", orgId!)
        .eq("service", row.service)
        .eq("address", row.address)
        .throwOnError(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.addresses(orgId),
      }),
  });
}

/** An account, with its credentials for an owner (decrypted_vault). */
export function useOrganizationAddress(address: string | null | undefined) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.organizations.addressDetail(orgId, address),
    queryFn: async () =>
      await supabase
        .from("organizations_addresses")
        .select("*, decrypted_vault")
        .eq("organization_id", orgId!)
        .eq("address", address!)
        .single()
        .throwOnError(),
    enabled: !!orgId && !!address,
    select: (data) => data.data,
  });
}

/**
 * An account's own picture, as stored (internal://): Instagram and TikTok keep
 * it in `picture`, WhatsApp and Telegram in the profile they read. Undefined
 * until a profile read stores one, and when the account has none.
 */
export function accountPicture(
  row: OrganizationAddressRow | null | undefined,
): string | undefined {
  switch (row?.service) {
    case "whatsapp":
    case "whatsapp-web":
      return (
        (row.extra as WhatsAppOrganizationAddressExtra | null)?.profile
          ?.picture || undefined
      );
    case "telegram":
      return (
        (row.extra as TelegramOrganizationAddressExtra | null)?.profile
          ?.picture || undefined
      );
    case "instagram":
    case "tiktok":
      return (
        (
          row.extra as
            | InstagramOrganizationAddressExtra
            | TikTokOrganizationAddressExtra
            | null
        )?.picture || undefined
      );
  }
}
