import {
  createRootRoute,
  ErrorComponent,
  Outlet,
} from "@tanstack/react-router";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import SessionLoading from "@/components/SessionLoading";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeSubscription } from "@/hooks/useRealtimeSubscription";
import { useInitialDataFetch } from "@/hooks/useInitalDataFetch";
import useBoundStore from "@/stores/useBoundStore";
import { redirect } from "@tanstack/react-router";
import { returnPath, supabase } from "@/supabase/client";
import { useSetActiveOrg } from "@/hooks/useSetActiveOrg";
import { IG_REDIRECT_PATH } from "@/hooks/useInstagramConnect";
import { TT_REDIRECT_PATH } from "@/hooks/useTikTokConnect";

// Pages that open without a session: an onboarding link's, and the OAuth
// return pages it comes back to.
const PUBLIC_PATHS = ["/login", "/onboard", IG_REDIRECT_PATH, TT_REDIRECT_PATH];

function RootLayout() {
  useAuth();
  useSetActiveOrg();
  useRealtimeSubscription();
  useInitialDataFetch();

  return <Outlet />;
}

export const Route = createRootRoute({
  validateSearch: (search): { redirect?: string } => ({
    redirect: (search.redirect as string) || undefined,
  }),
  beforeLoad: async ({ search, location }) => {
    let user = useBoundStore.getState().ui.user;
    const isPublic = PUBLIC_PATHS.some((path) =>
      location.pathname.startsWith(path),
    );

    if (!user) {
      const { data, error } = await supabase.auth.getSession();
      user = data?.session?.user ?? null;

      // The session is still there, but could not be renewed now: that is not
      // being signed out. The error component offers to try again.
      if (!isPublic && isAuthRetryableFetchError(error)) throw error;
    }

    if (user && location.pathname.startsWith("/login")) {
      throw redirect({
        to: search.redirect || "/",
      });
    }

    if (!user && !isPublic) {
      throw redirect({
        to: "/login",
        search: {
          redirect: returnPath(location.href),
        },
      });
    }
  },
  component: RootLayout,
  // Renewing an expired session waits for the auth server. A normal start is
  // over before this, and shows no loading state.
  pendingMs: 500,
  pendingComponent: SessionLoading,
  // Any route's error ends up here.
  errorComponent: ({ error }) =>
    isAuthRetryableFetchError(error) ? (
      <SessionLoading failed />
    ) : (
      <ErrorComponent error={error} />
    ),
});
