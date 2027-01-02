import type { ReactNode } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import Fold from "./Fold";

/** What few need when connecting an account. */
export default function AdvancedOptions({ children }: { children: ReactNode }) {
  const { translate: t } = useTranslation();

  return (
    <Fold
      label={t("Opciones avanzadas")}
      openLabel={t("Ocultar opciones avanzadas")}
    >
      {children}
    </Fold>
  );
}
