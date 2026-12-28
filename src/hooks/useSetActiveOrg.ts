import { useOrganizations } from "@/queries/useOrganizations";
import useBoundStore from "@/stores/useBoundStore";
import { useEffect } from "react";

export const useSetActiveOrg = () => {
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data } = useOrganizations();

  // Select the most recent organization if none is selected or the current one is stale
  useEffect(() => {
    if (!data) return;

    // Keep the current org if it still exists
    if (activeOrgId && data.some((org) => org.id === activeOrgId)) return;

    // A copy: the menu lists these same rows, by name
    const latest = [...data]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .at(0);

    setActiveOrg(latest?.id ?? null);
  }, [data]);
};
