import { createRootRoute, Outlet } from "@tanstack/react-router";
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

    if (!user) {
      const { data } = await supabase.auth.getSession();
      user = data?.session?.user ?? null;
    }

    if (user && location.pathname.startsWith("/login")) {
      throw redirect({
        to: search.redirect || "/",
      });
    }

    if (
      !user &&
      !PUBLIC_PATHS.some((path) => location.pathname.startsWith(path))
    ) {
      throw redirect({
        to: "/login",
        search: {
          redirect: returnPath(location.href),
        },
      });
    }
  },
  component: RootLayout,
});
