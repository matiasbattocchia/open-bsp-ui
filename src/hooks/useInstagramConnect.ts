import { useState } from "react";
import { getInstagramAuthorizeUrl } from "@/queries/useInstagramSignup";

// Where Instagram redirects back to after the account authorizes — the app's
// one redirect URI registered in the Meta app dashboard, so the in-app connect
// and the public onboarding links both come back here. It's a standalone route
// (not under `_auth`) so the return page is a bare "connecting" screen rather
// than the whole app shell.
export const IG_REDIRECT_PATH = "/oauth/instagram";

// The in-app flow's CSRF state, read back on return.
export const IG_OAUTH_STATE_KEY = "ig_oauth_state";

// The scope is chosen before the redirect but spent on the way back, after a
// round trip through Instagram — so it waits in localStorage beside the CSRF
// state.
export const IG_OAUTH_AGENT_KEY = "ig_oauth_agent_id";

// An onboarding link's `state`: this prefix, then the onboarding token. The
// return page tells the two flows apart by it.
export const IG_ONBOARD_STATE_PREFIX = "onboard:";

/**
 * Connects an Instagram account, or connects one again: Instagram Business
 * Login is a plain redirect OAuth (no SDK/popup like WhatsApp). The whole tab
 * goes to Instagram so the token exchange happens back in this same tab —
 * scoped to the active org — with no fragile cross-tab handoff (which COOP +
 * background-tab throttling make unreliable). `agentId` makes the account
 * personal; absent is the organization's. `test` is a test account's login.
 */
export function useInstagramConnect() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const connect = (agentId: string | undefined, test = false) => {
    setError(false);
    setLoading(true);

    const state = crypto.randomUUID();
    const redirect_uri = `${window.location.origin}${IG_REDIRECT_PATH}`;
    localStorage.setItem(IG_OAUTH_STATE_KEY, state);

    if (agentId) {
      localStorage.setItem(IG_OAUTH_AGENT_KEY, agentId);
    } else {
      localStorage.removeItem(IG_OAUTH_AGENT_KEY);
    }

    getInstagramAuthorizeUrl(redirect_uri, state, test)
      .then((url) => window.location.assign(url))
      .catch(() => {
        setLoading(false);
        setError(true);
      });
  };

  return { connect, loading, error };
}
