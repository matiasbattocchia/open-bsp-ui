import { type ReactNode, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";

/** What few need when connecting an account, folded until asked for. */
export default function AdvancedOptions({ children }: { children: ReactNode }) {
  const { translate: t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="link self-start"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? t("Ocultar opciones avanzadas") : t("Opciones avanzadas")}
      </button>

      {open && children}
    </>
  );
}
