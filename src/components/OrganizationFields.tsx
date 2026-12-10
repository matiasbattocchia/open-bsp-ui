import type {
  Control,
  FormState,
  UseFormGetFieldState,
  UseFormRegister,
} from "react-hook-form";
import { useTranslation } from "@/hooks/useTranslation";
import type { OrganizationInsert } from "@/supabase/client";
import FieldError from "./FieldError";
import SelectField from "./SelectField";

/** What an organization is created and edited with. */
export type OrganizationFormValues = Pick<
  OrganizationInsert,
  "name" | "domain" | "extra"
>;

// The bare hostname the database takes (organizations_domain_check).
const DOMAIN_PATTERN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

// What people paste — "https://www.Acme.com/about" — as that hostname; empty
// clears it.
function normalizeDomain(raw: string | null): string | null {
  const host = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .replace(/^www\./, "");
  return host || null;
}

/**
 * An organization's fields, the same on the page that creates one and the one
 * that edits it.
 */
export default function OrganizationFields({
  register,
  control,
  getFieldState,
  formState,
  disabled,
}: {
  register: UseFormRegister<OrganizationFormValues>;
  control: Control<OrganizationFormValues>;
  getFieldState: UseFormGetFieldState<OrganizationFormValues>;
  // The page's: a new one each time the form changes, so the errors below
  // follow it.
  formState: FormState<OrganizationFormValues>;
  disabled?: boolean;
}) {
  const { translate: t } = useTranslation();
  const domainError = getFieldState("domain", formState).error;
  const retentionError = getFieldState("extra.retention_days", formState).error;

  return (
    <>
      <label>
        <div className="label">{t("Nombre")}</div>
        <input
          className="text"
          placeholder={t("Nombre de la organización")}
          disabled={disabled}
          {...register("name", { required: true })}
        />
      </label>

      <label>
        <div className="label">{t("Dominio")}</div>
        <input
          className="text"
          placeholder="acme.com"
          disabled={disabled}
          {...register("domain", {
            setValueAs: normalizeDomain,
            validate: (value) =>
              !value || DOMAIN_PATTERN.test(value) || t("Dominio inválido"),
          })}
        />
        <FieldError error={domainError} />
      </label>

      <SelectField
        control={control}
        name="extra.error_messages_direction"
        label={t("Mensajes de error")}
        options={[
          { value: "internal", label: t("Solo en la UI") },
          { value: "outgoing", label: t("Visible desde WhatsApp") },
        ]}
        disabled={disabled}
      />

      <label>
        <div className="label">{t("Retención de datos (días)")}</div>
        <input
          type="number"
          className="text"
          min={1}
          max={3650}
          step={1}
          placeholder={t("Siempre")}
          disabled={disabled}
          {...register("extra.retention_days", {
            // Empty keeps them: null removes the setting.
            setValueAs: (value) =>
              value === "" || value == null ? null : Number(value),
            validate: (value) =>
              value == null ||
              (Number.isInteger(value) && value >= 1 && value <= 3650) ||
              t("Entre 1 y 3650 días"),
          })}
        />
        {retentionError ? (
          <FieldError error={retentionError} />
        ) : (
          <p className="hint">
            {t(
              "Pasados estos días se borran los mensajes, sus archivos, las conversaciones que quedan vacías y los registros.",
            )}
          </p>
        )}
      </label>
    </>
  );
}
