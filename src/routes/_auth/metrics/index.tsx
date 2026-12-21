import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import SectionItem from "@/components/SectionItem";
import AccountAvatar from "@/components/AccountAvatar";
import { accountLabel } from "@/components/ConnectionIssue";
import { accountKey } from "@/hooks/useChatRows";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber } from "@/i18n/numbers";
import { useFollowers } from "@/queries/useMetrics";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import type { OrganizationAddressRow } from "@/supabase/client";
import {
  METRICS_SERVICES,
  followersMetric,
  readsMetrics,
} from "@/utils/metrics";

export const Route = createFileRoute("/_auth/metrics/")({
  component: MetricsIndex,
});

/** The accounts whose metrics the services give: Instagram's and TikTok's. */
function MetricsIndex() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: addresses } = useOrganizationsAddresses();

  const accounts = (addresses ?? [])
    .filter(
      (row) =>
        (METRICS_SERVICES as readonly string[]).includes(row.service) &&
        !row.deleted_at,
    )
    .sort((a, b) => accountLabel(a).localeCompare(accountLabel(b)));

  return (
    <>
      <SectionHeader title={t("Métricas")} />
      <SectionBody>
        {accounts.map((row) => (
          <AccountItem
            key={accountKey({
              service: row.service,
              organization_address: row.address,
            })}
            row={row}
            onClick={() =>
              navigate({
                to: "/metrics/$account",
                params: {
                  account: accountKey({
                    service: row.service,
                    organization_address: row.address,
                  }),
                },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        ))}
        {addresses && !accounts.length && (
          <div className="text-muted-foreground text-center py-[40px] px-[20px]">
            {t(
              "Conecta una cuenta de Instagram o TikTok para ver sus métricas.",
            )}
          </div>
        )}
      </SectionBody>
    </>
  );
}

/** An account, with its followers as last read. */
function AccountItem({
  row,
  onClick,
}: {
  row: OrganizationAddressRow;
  onClick: () => void;
}) {
  const { translate: t } = useTranslation();
  const reads = readsMetrics(row);
  const { data: followers } = useFollowers(
    reads ? { service: row.service, address: row.address } : undefined,
    followersMetric(row.service)?.metric,
  );

  return (
    <SectionItem
      aside={<AccountAvatar row={row} warning={false} />}
      title={accountLabel(row)}
      description={
        !reads
          ? t("Sin acceso a sus métricas")
          : followers === undefined
            ? undefined
            : followers === null
              ? t("Aún sin métricas")
              : `${formatNumber(followers)} ${t("seguidores")}`
      }
      onClick={onClick}
    />
  );
}
