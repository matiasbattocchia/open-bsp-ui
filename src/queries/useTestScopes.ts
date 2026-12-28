import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";

/**
 * The permissions a service's login asks only test accounts for: the ones the
 * deployment says its app isn't approved for (the API's README, Test
 * accounts). None until known.
 */
export function useTestScopes(service: "instagram" | "tiktok"): string[] {
  const { data } = useQuery({
    queryKey: queryKeys.testScopes(service),
    queryFn: async () => {
      const url = new URL(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${service}-management/authorize-url`,
      );
      url.searchParams.set("redirect_uri", window.location.origin);

      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
      });

      if (!res.ok) throw new Error(`Could not get ${service}'s test scopes`);

      const { test_scopes } = (await res.json()) as { test_scopes?: string[] };
      return test_scopes ?? [];
    },
  });

  return data ?? [];
}
