import { FunctionsHttpError } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invokeFunction } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";

// Backend contract: the <service>-management edge function of a service that
// a bridge of ours holds as one more device of the account: whatsapp-web
// (whatsmeow) and telegram (gotd). All routes take the user JWT
// (supabase.functions.invoke attaches it). Pairing and disconnecting the
// ORGANIZATION'S account are admin+; a member does both for a personal one —
// the address row whose agent_id is theirs.
export type BridgeService = "whatsapp-web" | "telegram";

export type Pairing = {
  session_id: string;
  status: "pending" | "needs_code" | "needs_password" | "paired" | "error";
  // By QR: rotates, so each poll may bring another.
  qr_code?: string;
  // WhatsApp Web by phone: the code to type on the phone.
  pairing_code?: string;
  // Telegram by phone (needs_code): how the code Telegram sent was sent, how
  // long it is, and the way another would go.
  code?: { type: string; next_type?: string; length?: number };
  // needs_password: the hint the account's owner left for themself.
  password_hint?: string;
  // paired
  address?: string;
  // error
  reason?: string;
  error?: string;
  retry_after?: number; // seconds, beside `flood`
};

/** What a pairing waits for: Telegram's code or password, or another code. */
export type PairingStep =
  | { code: string }
  | { password: string }
  | { resend: true };

/** The bridge's refusal, as the function passes it on (an error's `cause`). */
export type BridgeRefusal = { code?: string; retry_after?: number };

export type BridgeHealth = {
  address: string;
  connected: boolean;
  logged_in: boolean;
};

async function invoke<T>(
  service: BridgeService,
  path: string,
  method: "GET" | "POST" | "DELETE",
  body?: unknown,
): Promise<T> {
  const data = await invokeFunction<T>(`${service}-management/${path}`, {
    method,
    ...(body ? { body } : {}),
  });

  if (!data) throw new Error(`Empty response from ${path}`);

  return data;
}

// Start pairing — QR (no phone) or by phone number. `agent_id` makes the
// account personal; absent pairs the organization's. The bridge stores it in
// the session mapping and echoes it back on every connected event, so a
// reconnect cannot quietly turn a personal account into a shared one.
// `history_days` is how much of the past the account brings, 0 for none.
export function useStartPairing(service: BridgeService) {
  const organization_id = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (payload: {
      phone_number?: string;
      agent_id?: string;
      history_days?: number;
    }) => {
      if (!organization_id) throw new Error("No active organization");

      return invoke<Pairing>(service, "sessions", "POST", {
        organization_id,
        ...payload,
      });
    },
  });
}

// Poll a pairing every ~4s until it ends. The backend upserts the
// organizations_addresses row on "paired" (arrives via Realtime), so callers
// just stop polling and close.
export function usePairing(service: BridgeService, sessionId: string | null) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.bridge.pairing(orgId, service, sessionId),
    queryFn: async (): Promise<Pairing> => {
      try {
        return await invoke<Pairing>(
          service,
          `sessions/pending/${sessionId}?organization_id=${orgId}`,
          "GET",
        );
      } catch (error) {
        // The bridge holds a pairing until it restarts, or drops it as too
        // old: one it doesn't know has ended, and its code is worth nothing.
        if (
          error instanceof FunctionsHttpError &&
          (error.context as Response).status === 404
        ) {
          return {
            session_id: sessionId!,
            status: "error",
            reason: "unknown_pairing",
          };
        }

        throw error;
      }
    },
    enabled: !!orgId && !!sessionId,
    refetchInterval: (query) =>
      ["paired", "error"].includes(query.state.data?.status ?? "")
        ? false
        : 4000,
    gcTime: 0,
    staleTime: 0,
  });
}

// Give a pairing what it waits for. The answer is the pairing's new state,
// ahead of the next poll. A refused one leaves it as it was: the error's
// `cause` is the bridge's (BridgeRefusal).
export function usePairingStep(
  service: BridgeService,
  sessionId: string | null,
) {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (step: PairingStep) => {
      if (!orgId || !sessionId) throw new Error("No pairing under way");

      return invoke<Pairing>(
        service,
        `sessions/pending/${sessionId}?organization_id=${orgId}`,
        "POST",
        step,
      );
    },
    onSuccess: async (pairing) => {
      const queryKey = queryKeys.bridge.pairing(orgId, service, sessionId);
      // A poll under way asked before the step was taken: its answer, which can
      // come later, is of the state the step left behind.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, pairing);
    },
    // It holds the code or the password: gone with the page.
    gcTime: 0,
  });
}

// Live socket state from the bridge for a connected account (any member).
// Callers pass no address for one that isn't connected: the bridge has no
// session for it. The next poll is the retry.
export function useBridgeHealth(
  service: BridgeService,
  address: string | null | undefined,
) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.bridge.health(orgId, service, address),
    queryFn: () =>
      invoke<BridgeHealth>(
        service,
        `sessions/${address}?organization_id=${orgId}`,
        "GET",
      ),
    enabled: !!orgId && !!address,
    refetchInterval: 15000,
    retry: false,
  });
}

// Log the device out, delete the session, mark the row disconnected.
export function useDisconnectBridge(service: BridgeService) {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (address: string) => {
      if (!orgId) throw new Error("No active organization");

      return invoke<unknown>(
        service,
        `sessions/${address}?organization_id=${orgId}`,
        "DELETE",
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.addresses(orgId),
      });
    },
  });
}
