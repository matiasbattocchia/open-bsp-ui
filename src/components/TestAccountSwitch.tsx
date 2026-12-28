import { useTranslation } from "@/hooks/useTranslation";
import { features } from "@/utils/scopes";
import Switch from "./Switch";

/**
 * Connects a test account of our app on the service's side: its login asks
 * also for the permissions the app isn't approved for, which the service
 * grants to no other. `scopes` are those, when the login knows them.
 */
export default function TestAccountSwitch({
  checked,
  onChange,
  scopes = [],
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  scopes?: string[];
}) {
  const { translate: t } = useTranslation();

  return (
    <label className="flex items-center gap-[12px] cursor-pointer justify-between">
      <div className="flex flex-col gap-[2px]">
        <div className="text-foreground">{t("Cuenta de prueba")}</div>
        <p>
          {t(
            "Pide también los permisos que la app no tiene aprobados, que solo sus cuentas de prueba pueden dar",
          )}
          {scopes.length > 0 ? `: ${features(scopes, t).join(", ")}.` : "."}
        </p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
