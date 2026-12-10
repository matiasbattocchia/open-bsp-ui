import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import { useDeleteOrganizationAddress } from "@/queries/useOrganizationsAddresses";
import type { OrganizationAddressRow } from "@/supabase/types/database_types";

/**
 * An account page's delete, as the header takes it: admins delete the account
 * once it is disconnected, its `name` typed back, and its history goes in the
 * background. Connected, the trash shows disabled and says to disconnect
 * first.
 */
export function useAccountDelete(
  row: OrganizationAddressRow | null | undefined,
  name: string,
) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: agent } = useCurrentAgent();
  const remove = useDeleteOrganizationAddress();
  const isAdmin = ["admin", "owner"].includes(agent?.role || "");

  return {
    onDelete: () =>
      row &&
      remove.mutate(row, {
        onSuccess: () =>
          navigate({ to: "/integrations", hash: (prevHash) => prevHash! }),
      }),
    deleteDisabled: !isAdmin || row?.status === "connected",
    deleteDisabledReason: isAdmin
      ? t("Desconectá la cuenta primero")
      : t("Requiere permisos de administrador"),
    deleteLoading: remove.isPending,
    deleteConfirmName: name,
    deleteWarning: t(
      "Sus conversaciones, mensajes, archivos, contactos y registros se borran en segundo plano.",
    ),
  };
}
