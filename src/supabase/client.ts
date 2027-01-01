import {
  createClient,
  type FunctionInvokeOptions,
  FunctionsHttpError,
  type Session,
} from "@supabase/supabase-js";
import useBoundStore from "@/stores/useBoundStore";
import type { Database } from "./types/database_types";
import type { IncomingMessage, OutgoingMessage } from "./types/message_types";
import type { IncomingStatus, OutgoingStatus } from "./types/status_types";

//===================================
// Shared types — mirrored from open-bsp-api/.../_shared/types/*.
// Re-exported here so existing `@/supabase/client` imports keep working.
//===================================

export * from "./types/whatsapp_webhook_payload_types";
export * from "./types/whatsapp_endpoint_types";
export * from "./types/whatsapp_template_types";
export * from "./types/whatsapp_webhook_message_types";
export * from "./types/instagram_webhook_payload_types";
export * from "./types/status_types";
export * from "./types/message_types";
export * from "./types/extra_types";
export * from "./types/ui_types";
export * from "./types/database_types";

//===================================
// Supabase client (UI-only)
//===================================

/** Where the browser keeps the session: the client's own default, which
 * `signOut` needs to know. */
const SESSION_KEY = `sb-${new URL(import.meta.env.VITE_SUPABASE_URL!).hostname.split(".")[0]}-auth-token`;

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL!,
  import.meta.env.VITE_SUPABASE_ANON_KEY!,
  {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: true,
      storageKey: SESSION_KEY,
    },
    global: {
      fetch: async (input, init) => {
        const response = await fetch(input, init);
        // Not awaited: the client may hold its session's lock for this request.
        if (response.status === 401) void signOutIfSessionLost();
        return isRefusedForNow(input, response)
          ? new Response(response.body, { status: 503 })
          : response;
      },
    },
  },
);

/**
 * Whether the auth server failed to renew the session for a reason that passes:
 * too many requests, or an error of its own. The client only takes 502, 503 and
 * 504 as such, and on any other answer it deletes the session.
 */
function isRefusedForNow(
  input: RequestInfo | URL,
  { status }: Response,
): boolean {
  const url = input instanceof Request ? input.url : input.toString();
  return (
    url.includes("/auth/v1/token?grant_type=refresh_token") &&
    (status === 429 || status >= 500)
  );
}

/**
 * Signs out of this device only: the client's default signs out all of them.
 * The session leaves the browser first, and then the server is told. The client
 * does it the other way around, and stays signed in if the server fails.
 */
export async function signOut(): Promise<void> {
  const stored = localStorage.getItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
  await supabase.auth.signOut({ scope: "local" });

  const session = JSON.parse(stored ?? "null") as Session | null;
  if (session) await supabase.auth.admin.signOut(session.access_token, "local");
}

/**
 * A browser can lose the session while the app is open (its site data cleared),
 * and the client tells nobody: requests go out as nobody's and are refused,
 * under an app that still shows who was signed in. Signing out is what tells:
 * `useAuth` hears it and goes to the login page.
 */
async function signOutIfSessionLost(): Promise<void> {
  if (!useBoundStore.getState().ui.user) return;

  // An error is a session that could not be renewed now, not a lost one.
  const { data, error } = await supabase.auth.getSession();
  if (!data.session && !error) await supabase.auth.signOut({ scope: "local" });
}

/**
 * Where to come back to after signing in: the path and query of `href`,
 * without what an OAuth return leaves in the URL (the PKCE `code`, an `error`)
 * and without the fragment. A return URL that kept a failed attempt's `error`
 * fails every later sign-in: the client reads the error and never exchanges
 * the new code.
 */
export function returnPath(href: string): string {
  const url = new URL(href, window.location.origin);
  for (const key of ["code", "error", "error_code", "error_description"]) {
    url.searchParams.delete(key);
  }
  return url.pathname + url.search;
}

supabase.realtime.reconnectAfterMs = (attempt: number) => {
  return Math.min(10 * 1000, attempt * 1000);
};

/**
 * What a function's refusal says. Its message is why: the sentence Meta writes
 * for people when the refusal is Meta's, else the function's own. Its cause is
 * the refusal of the service behind the function, as the function passes it on.
 */
async function refusal(error: FunctionsHttpError) {
  const body = (await (error.context as Response).json().catch(() => null)) as {
    message?: string;
    cause?: { error?: { error_user_msg?: string } };
  } | null;

  return {
    message: body?.cause?.error?.error_user_msg || body?.message,
    cause: body?.cause,
  };
}

/**
 * `functions.invoke` defaults its response body to `any` and types its failure
 * branch as `{ error: any }`, so every caller that destructures it inherits an
 * `any`. This is the one place that touches it: give it the body type you
 * expect, and get either that body or a thrown error, whose message and cause
 * are the refusal's (see refusal).
 */
export async function invokeFunction<T>(
  name: string,
  options?: FunctionInvokeOptions,
): Promise<T | null> {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- supabase-js types `error` as `any`
  const { data, error } = await supabase.functions.invoke<T>(name, options);

  if (error instanceof FunctionsHttpError) {
    const { message, cause } = await refusal(error);
    error.message = message || error.message;
    error.cause = cause;
  }

  if (error) throw error;

  return data;
}

export type Status = IncomingStatus & OutgoingStatus;
export type MessageTypes = (IncomingMessage | OutgoingMessage)["type"];
export type Draft = { text: string; timestamp: string };
