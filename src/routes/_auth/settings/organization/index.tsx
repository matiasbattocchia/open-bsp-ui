import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionFooter from "@/components/SectionFooter";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useCurrentOrganization,
  useUpdateCurrentOrganization,
  useDeleteCurrentOrganization,
} from "@/queries/useOrganizations";
import { useCurrentAgent } from "@/queries/useAgents";
import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { useMemo } from "react";
import useBoundStore from "@/stores/useBoundStore";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import { type OrganizationUpdate } from "@/supabase/client";
import FieldError from "@/components/FieldError";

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

export const Route = createFileRoute("/_auth/settings/organization/")({
  beforeLoad: () => {
    const activeOrgId = useBoundStore.getState().ui.activeOrgId;
    if (!activeOrgId) {
      throw redirect({
        to: "/settings/organization/new",
      });
    }
  },
  component: EditOrganization,
});

function EditOrganization() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: org } = useCurrentOrganization();
  const { data: agent } = useCurrentAgent();
  // Admins run the organization — the whole row, name included. Deleting it is
  // the owner's, like every other way of taking control.
  const isAdmin = ["admin", "owner"].includes(agent?.role || "");
  const isOwner = agent?.role === "owner";
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);
  const updateOrg = useUpdateCurrentOrganization();
  const deleteOrg = useDeleteCurrentOrganization();

  const normalizedOrg = useMemo(() => {
    if (!org) return undefined;
    return {
      ...org,
      extra: {
        ...org.extra,
        error_messages_direction:
          org.extra?.error_messages_direction || "internal",
      },
    };
  }, [org]);

  const { register, handleSubmit, control, getFieldState, formState } =
    useForm<OrganizationUpdate>({
      values: normalizedOrg,
      // The submit button is off while the form is invalid, so a field says
      // what is wrong as soon as it is left.
      mode: "onTouched",
    });
  const { isValid, isDirty, errors } = formState;
  // With formState as an argument: the React Compiler would otherwise keep the
  // first answer.
  const retentionError = getFieldState("extra.retention_days", formState).error;

  return (
    <>
      <SectionHeader
        title={t("Editar organización")}
        onDelete={() =>
          deleteOrg.mutate(undefined, {
            onSuccess: () => {
              setActiveOrg(null);
              void navigate({ to: "/conversations" });
            },
          })
        }
        deleteDisabled={!isOwner}
        deleteDisabledReason={t("Requiere permisos de propietario")}
        deleteLoading={deleteOrg.isPending}
        deleteConfirmName={org?.name}
      />

      <SectionBody>
        <form
          id="org-form"
          onSubmit={handleSubmit((data) =>
            // The vault's markers are not written back.
            updateOrg.mutate({ ...data, vault: undefined }),
          )}
        >
          <label>
            <div className="label">{t("Nombre")}</div>
            <input
              className="text"
              placeholder={t("Nombre de la organización")}
              disabled={!isAdmin}
              {...register("name", { required: true })}
            />
          </label>

          <label>
            <div className="label">{t("Dominio")}</div>
            <input
              className="text"
              placeholder="acme.com"
              disabled={!isAdmin}
              {...register("domain", {
                setValueAs: normalizeDomain,
                validate: (value) =>
                  !value || DOMAIN_PATTERN.test(value) || t("Dominio inválido"),
              })}
            />
            <FieldError error={errors.domain} />
          </label>

          <SelectField
            control={control}
            name="extra.error_messages_direction"
            label={t("Mensajes de error")}
            options={[
              { value: "internal", label: t("Solo en la UI") },
              { value: "outgoing", label: t("Visible desde WhatsApp") },
            ]}
            disabled={!isAdmin}
          />

          <label>
            <div className="label">{t("Retención de mensajes (días)")}</div>
            <input
              type="number"
              className="text"
              min={1}
              max={3650}
              step={1}
              placeholder={t("Siempre")}
              disabled={!isOwner}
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
                  "Los mensajes y registros más antiguos se borran, con sus archivos. Vacío los conserva siempre. Solo el propietario lo cambia.",
                )}
              </p>
            )}
          </label>
        </form>
      </SectionBody>

      <SectionFooter>
        <Button
          form="org-form"
          type="submit"
          disabled={!isAdmin}
          invalid={!isValid || !isDirty}
          loading={updateOrg.isPending}
          disabledReason={t("Requiere permisos de administrador")}
          className="primary"
        >
          {t("Actualizar")}
        </Button>
      </SectionFooter>
    </>
  );
}
