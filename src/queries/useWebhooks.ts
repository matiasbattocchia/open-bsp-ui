import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Database, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { type CachedResponse, queryKeys } from "./queryKeys";

export type WebhookRow = Database["public"]["Tables"]["webhooks"]["Row"];
export type WebhookInsert = Database["public"]["Tables"]["webhooks"]["Insert"];
export type WebhookUpdate = Database["public"]["Tables"]["webhooks"]["Update"];

/** A webhook as its forms edit it: the token as a field, kept in the vault. */
export type WebhookForm<T extends WebhookInsert | WebhookUpdate> = Omit<
  T,
  "token" | "vault"
> & { token?: string };

/** The urls OpenBSP takes (webhooks_url_https): https, or http to this
 * machine. */
export const WEBHOOK_URL_PATTERN =
  /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|\[::1\]|[^/:?#]+\.localhost|host\.docker\.internal)(:\d+)?([/?#]|$))/i;

export function useWebhooks() {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.webhooks.all(orgId),
    queryFn: async () =>
      await supabase
        .from("webhooks")
        .select()
        .eq("organization_id", orgId!)
        .throwOnError(),
    enabled: !!userId && !!orgId,
    select: (data) => data.data as WebhookRow[],
  });
}

/** A webhook with its secrets (decrypted_vault), which owners read. */
export function useWebhook(id: string) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.webhooks.detail(orgId, id),
    queryFn: async () =>
      await supabase
        .from("webhooks")
        .select("*, decrypted_vault")
        .eq("id", id)
        .eq("organization_id", orgId!)
        .single()
        .throwOnError(),
    enabled: !!userId && !!orgId,
    select: (data) => data.data as WebhookRow,
    experimental_prefetchInRender: true,
  });
}

export function useCreateWebhook() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (data: WebhookInsert) => {
      if (!orgId) throw new Error("No active organization");

      const { data: webhook } = await supabase
        .from("webhooks")
        .insert({ ...data, organization_id: orgId })
        .select()
        .single()
        .throwOnError();

      return webhook;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.webhooks.all(orgId),
      });
      queryClient.setQueryData<CachedResponse<WebhookRow>>(
        queryKeys.webhooks.detail(orgId, data.id),
        (old) => (old ? { ...old, data } : { data, error: null }),
      );
      // A write can't return decrypted_vault beside `*`: read it again.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.webhooks.detail(orgId, data.id),
      });
    },
  });
}

export function useUpdateWebhook() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (data: WebhookUpdate) => {
      if (!orgId) throw new Error("No active organization");
      if (!data.id) throw new Error("No webhook id");

      const { data: webhook } = await supabase
        .from("webhooks")
        .update(data)
        .eq("id", data.id)
        .select()
        .single()
        .throwOnError();

      return webhook;
    },
    onSuccess: (data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.webhooks.all(orgId),
      });
      // A write can't return decrypted_vault beside `*`: the secrets held
      // until it is read again.
      queryClient.setQueryData<CachedResponse<WebhookRow>>(
        queryKeys.webhooks.detail(orgId, variables.id),
        (old) =>
          old
            ? {
                ...old,
                data: { ...data, decrypted_vault: old.data.decrypted_vault },
              }
            : old,
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.webhooks.detail(orgId, variables.id),
      });
    },
  });
}

export function useDeleteWebhook() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (id: string) => {
      if (!orgId) throw new Error("No active organization");

      await supabase.from("webhooks").delete().eq("id", id).throwOnError();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.webhooks.all(orgId),
      });
    },
  });
}

/** A new signing secret; the old one signs beside it for 24 hours. */
export function useRotateWebhookSecret() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .rpc("rotate_webhook_secret", { webhook_id: id })
        .throwOnError();
    },
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.webhooks.detail(orgId, id),
      });
    },
  });
}
