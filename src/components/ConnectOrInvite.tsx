import { useNavigate } from "@tanstack/react-router";
import { Link, Plus } from "lucide-react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import type { OnboardingService } from "@/queries/useOnboardingTokens";

const SERVICES = {
  whatsapp: {
    title: "WhatsApp",
    connect: "Conectar número",
    connectTo: "/integrations/whatsapp/new",
    inviteTo: "/integrations/whatsapp/onboarding/new",
  },
  instagram: {
    title: "Instagram",
    connect: "Conectar cuenta",
    connectTo: "/integrations/instagram/new",
    inviteTo: "/integrations/instagram/onboarding/new",
  },
  tiktok: {
    title: "TikTok",
    connect: "Conectar cuenta",
    connectTo: "/integrations/tiktok/new",
    inviteTo: "/integrations/tiktok/onboarding/new",
  },
} as const;

/** A new integration's second step: an account of one's own, or a link. */
export default function ConnectOrInvite({
  service,
}: {
  service: OnboardingService;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = ["admin", "owner"].includes(currentAgent?.role || "");
  const { title, connect, connectTo, inviteTo } = SERVICES[service];

  return (
    <>
      <SectionHeader title={title} back="/integrations/new" />
      <SectionBody>
        <SectionItem
          title={t(connect)}
          aside={
            <div className="p-[8px] bg-primary/10 rounded-full">
              <Plus className="w-[24px] h-[24px] text-primary" />
            </div>
          }
          onClick={() =>
            navigate({ to: connectTo, hash: (prevHash) => prevHash! })
          }
        />
        <SectionItem
          title={t("Generar enlace")}
          description={t("Para que un tercero conecte su cuenta")}
          aside={
            <div className="p-[8px]">
              <Link className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={() =>
            navigate({ to: inviteTo, hash: (prevHash) => prevHash! })
          }
          disabled={!isAdmin}
          disabledReason={t("Requiere permisos de administrador")}
        />
      </SectionBody>
    </>
  );
}
