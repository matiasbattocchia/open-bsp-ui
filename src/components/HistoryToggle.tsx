import { useTranslation } from "@/hooks/useTranslation";
import PillToggle from "./PillToggle";

export const DEFAULT_HISTORY_DAYS = 30;

/**
 * How many days of past messages an account brings when it connects, 0 being
 * none and 180 all that Meta hands over of a number. `appOnly` is the Cloud
 * API's, where only a number of the WhatsApp Business app has any. Not a
 * `<label>`: a click on its text would pick the first pill.
 */
export default function HistoryToggle({
  value,
  onChange,
  appOnly,
}: {
  value: number;
  onChange: (days: number) => void;
  appOnly?: boolean;
}) {
  const { translate: t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t("Historial a importar")}
      className="text-left"
    >
      <div className="label">{t("Historial a importar")}</div>
      <PillToggle
        value={String(value)}
        onChange={(days) => onChange(Number(days))}
        options={[
          { value: "0", label: t("Nada") },
          { value: "30", label: t("1 mes") },
          { value: "90", label: t("3 meses") },
          { value: "180", label: t("6 meses") },
        ]}
      />
      <p className="hint">
        {appOnly &&
          t("Solo para números que ya usan la app WhatsApp Business.") + " "}
        {t(
          "Se elige al conectar: para traer más después hay que desconectar y volver a conectar.",
        )}{" "}
        {t("Menos historial ocupa menos almacenamiento.")}
      </p>
    </div>
  );
}
