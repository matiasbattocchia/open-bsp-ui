import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import ServiceIcon from "@/components/ServiceIcon";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";

export const Route = createFileRoute("/_auth/integrations/new")({
  component: NewIntegration,
});

function NewIntegration() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();

  // Each service's next step: connecting an account here, or a link for
  // someone else to connect theirs. WhatsApp Web and Telegram have no links:
  // they connect.
  const services = [
    {
      service: "whatsapp",
      title: "WhatsApp",
      description: t("Conexión oficial vía API de Meta"),
      to: "/integrations/whatsapp",
    },
    {
      service: "whatsapp-web",
      title: "WhatsApp Web",
      description: t("Conexión no oficial vía WhatsApp Web"),
      to: "/integrations/whatsapp-web/new",
    },
    {
      service: "instagram",
      title: "Instagram",
      description: t("Conexión oficial vía API de Meta"),
      to: "/integrations/instagram",
    },
    {
      service: "tiktok",
      title: "TikTok",
      description: t("Conexión oficial vía API de TikTok"),
      to: "/integrations/tiktok",
    },
    {
      service: "telegram",
      title: "Telegram",
      description: t("Conexión oficial vía API de Telegram"),
      to: "/integrations/telegram/new",
    },
  ] as const;

  return (
    <>
      <SectionHeader title={t("Agregar integración")} />
      <SectionBody>
        {services.map(({ service, title, description, to }) => (
          <SectionItem
            key={service}
            aside={
              <div className="p-[8px]">
                <ServiceIcon service={service} size={24} />
              </div>
            }
            title={title}
            description={description}
            onClick={() => navigate({ to, hash: (prevHash) => prevHash! })}
          />
        ))}
      </SectionBody>
    </>
  );
}
