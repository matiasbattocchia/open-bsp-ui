import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import ServiceIcon from "@/components/ServiceIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { COMMUNITY_URL, ISSUES_URL, SUPPORT_EMAIL } from "@/utils/help";
import { GithubOutlined } from "@ant-design/icons";
import { createFileRoute } from "@tanstack/react-router";
import { Mail } from "lucide-react";

export const Route = createFileRoute("/_auth/help")({
  component: Help,
});

function Help() {
  const { translate: t } = useTranslation();

  return (
    <>
      <SectionHeader title={t("Ayuda")} />

      <SectionBody>
        <SectionItem
          title={t("Comunidad de WhatsApp")}
          description={t("Preguntas y novedades, con otros usuarios")}
          aside={
            <div className="p-[8px]">
              <ServiceIcon service="whatsapp" size={24} />
            </div>
          }
          href={COMMUNITY_URL}
        />
        <SectionItem
          title="GitHub Issues"
          description={t("Errores e ideas, a la vista de todos")}
          aside={
            <div className="p-[8px]">
              <GithubOutlined className="text-[24px] text-muted-foreground" />
            </div>
          }
          href={ISSUES_URL}
        />
        <SectionItem
          title={SUPPORT_EMAIL}
          description={t("Escribinos por email, en privado")}
          aside={
            <div className="p-[8px]">
              <Mail className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          href={`mailto:${SUPPORT_EMAIL}`}
        />
      </SectionBody>
    </>
  );
}
