import { FunctionRegion } from "@supabase/supabase-js";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invokeFunction, type OrganizationAddressRow } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";

const FUNCTIONS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

/**
 * Where the functions that call TikTok run. Left to itself, a function runs in
 * the region nearest the person, and TikTok refuses the ones in India (403).
 */
export const TIKTOK_REGION = FunctionRegion.UsEast1;

/**
 * Builds the TikTok account holder authorize URL server-side (the client_key
 * and scopes live in the backend). `state` carries CSRF protection / the
 * onboarding token. The endpoint is public, so the anon key is enough — used by
 * both the in-app connect and the public onboarding-link flows. `test` is a
 * test account's login (see useTestScopes).
 */
export async function getTikTokAuthorizeUrl(
  redirect_uri: string,
  state: string,
  test = false,
): Promise<string> {
  const url = new URL(`${FUNCTIONS_URL}/tiktok-management/authorize-url`);
  url.searchParams.set("redirect_uri", redirect_uri);
  url.searchParams.set("state", state);
  if (test) url.searchParams.set("test", "true");

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
    },
  });

  if (!res.ok) throw new Error("Could not get TikTok authorize URL");

  const data = (await res.json()) as { url: string };
  return data.url;
}

export type TikTokSignupPayload = {
  code: string;
  redirect_uri: string;
  /** Connects the account as this member's own; absent is the organization's. */
  agent_id?: string;
};

export function useTikTokSignup() {
  const queryClient = useQueryClient();
  const organization_id = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (payload: TikTokSignupPayload) => {
      if (!organization_id) throw new Error("No active organization");

      return await invokeFunction<OrganizationAddressRow>(
        "tiktok-management/signup",
        {
          method: "POST",
          region: TIKTOK_REGION,
          body: { organization_id, ...payload },
        },
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.addresses(organization_id),
      });
    },
  });
}

export function useTikTokDisconnect() {
  const queryClient = useQueryClient();
  const organization_id = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (payload: { open_id: string }) => {
      if (!organization_id) throw new Error("No active organization");

      return await invokeFunction<unknown>("tiktok-management/signup", {
        method: "DELETE",
        region: TIKTOK_REGION,
        body: { organization_id, ...payload },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.addresses(organization_id),
      });
    },
  });
}
