import NoticeCard from "@/components/NoticeCard";
import ServiceIcon from "@/components/ServiceIcon";
import { useTranslation } from "@/hooks/useTranslation";
import type { OrganizationAddressRow } from "@/supabase/client";
import { features, newScopes } from "@/utils/scopes";

/**
 * The note on an account OpenBSP asks more of now than when it connected: what
 * the new permissions do, and that connecting again grants them. A note, not a
 * warning: the account works as it did. Nothing for an account with none.
 */
export default function NewScopesCard({
  row,
}: {
  row: OrganizationAddressRow;
}) {
  const { translate: t } = useTranslation();
  const scopes = newScopes(row);
  if (!scopes.length) return null;

  return (
    <NoticeCard
      className="bg-primary/10"
      icon={<ServiceIcon service={row.service} size={24} />}
      title={`${t("Permisos nuevos")}: ${features(scopes, t).join(", ")}`}
    >
      <p>
        {t(
          "OpenBSP los sumó después de que se conectó la cuenta. Volvé a conectarla para darlos.",
        )}
      </p>
    </NoticeCard>
  );
}
