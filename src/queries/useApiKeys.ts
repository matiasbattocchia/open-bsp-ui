import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ApiKeyInsert, type ApiKeyRow, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { type CachedResponse, queryKeys } from "./queryKeys";

// Every column but the deprecated `key`: the key is read from decrypted_vault.
// Named, since a write's return takes decrypted_vault beside named columns
// only, not beside `*`.
const API_KEY_COLUMNS =
  "id, organization_id, role, name, key_hash, vault, created_at, updated_at";

/** An API key's key, which owners read. */
export async function readApiKey(id: string): Promise<string | undefined> {
  const { data } = await supabase
    .from("api_keys")
    .select("decrypted_vault")
    .eq("id", id)
    .single()
    .throwOnError();

  return (data as Pick<ApiKeyRow, "decrypted_vault">).decrypted_vault?.key;
}

export function useApiKeys() {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.apiKeys.all(orgId),
    queryFn: async () =>
      await supabase
        .from("api_keys")
        .select(API_KEY_COLUMNS)
        .eq("organization_id", orgId!)
        .order("created_at", { ascending: false })
        .throwOnError(),
    enabled: !!userId && !!orgId,
    select: (data) => data.data as ApiKeyRow[],
  });
}

/** An API key with the key itself (decrypted_vault), which owners read. */
export function useApiKey(id: string) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.apiKeys.detail(orgId, id),
    queryFn: async () =>
      await supabase
        .from("api_keys")
        .select(`${API_KEY_COLUMNS}, decrypted_vault`)
        .eq("id", id)
        .eq("organization_id", orgId!)
        .single()
        .throwOnError(),
    enabled: !!userId && !!orgId,
    select: (data) => data.data as ApiKeyRow,
    experimental_prefetchInRender: true,
  });
}

export function useCreateApiKey() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (data: Omit<ApiKeyInsert, "key" | "organization_id">) => {
      if (!orgId) throw new Error("No active organization");

      // The key is OpenBSP's, made at insert.
      const { data: apiKey } = await supabase
        .from("api_keys")
        .insert({ ...data, organization_id: orgId })
        .select(`${API_KEY_COLUMNS}, decrypted_vault`)
        .single()
        .throwOnError();

      return apiKey as ApiKeyRow;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.apiKeys.all(orgId),
      });
      queryClient.setQueryData<CachedResponse<ApiKeyRow>>(
        queryKeys.apiKeys.detail(orgId, data.id),
        (old) => (old ? { ...old, data } : { data, error: null }),
      );
    },
  });
}

export function useDeleteApiKey() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (id: string) => {
      if (!orgId) throw new Error("No active organization");

      await supabase.from("api_keys").delete().eq("id", id).throwOnError();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.apiKeys.all(orgId),
      });
    },
  });
}
