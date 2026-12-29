import { supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { Filters } from "@/stores/uiSlice";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Route } from "@/routes/__root";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Hook to manage authentication state
 * Syncs Supabase auth session with the app's global store
 * Redirects to login when user logs out
 */
export function useAuth() {
  const setUser = useBoundStore((state) => state.ui.setUser);
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const queryClient = useQueryClient();

  useEffect(() => {
    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      console.log("Auth event:", event);

      // There is a SIGNED_IN event at tab focus. Checking if the user is
      // already logged in to avoid navigating to "/" or "/login".
      const loggedUser = useBoundStore.getState().ui.user;

      const user = session?.user ?? null;
      setUser(user);

      // Signed in
      if (!loggedUser && user && event === "SIGNED_IN") {
        void navigate({
          to: redirect || "/",
        });
      }

      // Signed out
      if (
        loggedUser &&
        !user &&
        !window.location.pathname.startsWith("/login")
      ) {
        // Clear all queries and org state
        queryClient.clear();
        setActiveOrg(null);

        // And the search and filters: the browser keeps them, and whoever signs
        // in next would find them applied
        const { ui } = useBoundStore.getState();
        ui.setSearchPattern("");
        ui.setFilter(Filters.ALL);
        ui.setAccountFilter(null);
        ui.setTypeFilter(null);
        ui.setContactsAccountFilter(null);

        void navigate({
          to: "/login",
          search: { redirect: window.location.pathname + window.location.hash },
        });
      }
    });

    return () => subscription.unsubscribe();
  }, [redirect]);
}
