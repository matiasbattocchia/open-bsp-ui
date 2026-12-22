import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FileText, Link, Plus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import AccountAvatar from "@/components/AccountAvatar";
import ConnectionOwner from "@/components/ConnectionOwner";
import {
  accountLabel,
  accountName,
  activeIssue,
  ConnectionStatus,
  isWorking,
} from "@/components/ConnectionIssue";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import { useOnboardingTokens } from "@/queries/useOnboardingTokens";
import { newScopes } from "@/utils/scopes";

export const Route = createFileRoute("/_auth/integrations/")({
  component: IntegrationsIndex,
});

// The services with an account page, in the order they are listed.
const ACCOUNT_PAGES = {
  whatsapp: "/integrations/whatsapp/$orgAddressId",
  "whatsapp-web": "/integrations/whatsapp-web/$orgAddressId",
  instagram: "/integrations/instagram/$orgAddressId",
  tiktok: "/integrations/tiktok/$orgAddressId",
} as const;

const SERVICES = Object.keys(ACCOUNT_PAGES);

const LINK_PAGES = {
  whatsapp: "/integrations/whatsapp/onboarding/$tokenId",
  instagram: "/integrations/instagram/onboarding/$tokenId",
  tiktok: "/integrations/tiktok/onboarding/$tokenId",
} as const;

const SERVICE_NAMES = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  tiktok: "TikTok",
} as const;

function IntegrationsIndex() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: addresses } = useOrganizationsAddresses();
  const { data: whatsappLinks } = useOnboardingTokens("whatsapp");
  const { data: instagramLinks } = useOnboardingTokens("instagram");
  const { data: tiktokLinks } = useOnboardingTokens("tiktok");

  const accounts = (addresses ?? [])
    .filter((row) => row.service in ACCOUNT_PAGES)
    .sort((a, b) => SERVICES.indexOf(a.service) - SERVICES.indexOf(b.service));

  // Only the links someone can still open: a used one is its account now.
  const links = [
    ...(whatsappLinks ?? []),
    ...(instagramLinks ?? []),
    ...(tiktokLinks ?? []),
  ].filter(
    (token) =>
      token.status === "active" && new Date(token.expires_at) > new Date(),
  );

  return (
    <>
      <SectionHeader title={t("Integraciones")} />
      <SectionBody>
        <SectionItem
          title={t("Agregar integración")}
          aside={
            <div className="p-[8px] bg-primary/10 rounded-full">
              <Plus className="w-[24px] h-[24px] text-primary" />
            </div>
          }
          onClick={() =>
            navigate({
              to: "/integrations/new",
              hash: (prevHash) => prevHash!,
            })
          }
        />
        <SectionItem
          className="bg-accent"
          aside={
            <div className="p-[8px]">
              <FileText className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          title={t("Pre-procesamiento de media")}
          description={t("Interpreta audios, imágenes y documentos")}
          onClick={() =>
            navigate({
              to: "/integrations/media-preprocessing",
              hash: (prevHash) => prevHash!,
            })
          }
        />
        {accounts.map((row) => (
          <SectionItem
            key={`${row.service}:${row.address}`}
            aside={<AccountAvatar row={row} warning={!!activeIssue(row)} />}
            title={accountLabel(row)}
            description={
              // One run of text: spaces at a flex item's edge are dropped.
              <span className="truncate">
                {accountName(row) && `${accountName(row)} · `}
                <ConnectionStatus row={row} />
                {/* A broken account says so already, and connecting it again
                    grants these too. */}
                {isWorking(row) &&
                  newScopes(row).length > 0 &&
                  ` · ${t("Permisos nuevos")}`}
                <ConnectionOwner agentId={row.agent_id} />
              </span>
            }
            onClick={() =>
              navigate({
                to: ACCOUNT_PAGES[row.service as keyof typeof ACCOUNT_PAGES],
                params: { orgAddressId: row.address },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        ))}
        {links.map((token) => {
          const service = token.service as keyof typeof LINK_PAGES;
          return (
            <SectionItem
              key={token.id}
              aside={
                <div className="p-[8px]">
                  <Link className="w-[24px] h-[24px] text-muted-foreground" />
                </div>
              }
              title={token.name}
              description={
                <span>
                  {SERVICE_NAMES[service]}
                  {" · "}
                  {t("Expira")}{" "}
                  {new Date(token.expires_at).toLocaleDateString()}
                </span>
              }
              onClick={() =>
                navigate({
                  to: LINK_PAGES[service],
                  params: { tokenId: token.id },
                  hash: (prevHash) => prevHash!,
                })
              }
            />
          );
        })}
      </SectionBody>
    </>
  );
}
