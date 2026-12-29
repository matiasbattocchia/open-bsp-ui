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
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { useMemo } from "react";
import useBoundStore from "@/stores/useBoundStore";
import Button from "@/components/Button";
import OrganizationFields, {
  type OrganizationFormValues,
} from "@/components/OrganizationFields";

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
  // The database refuses to delete an organization while one of its accounts
  // is connected: each is disconnected through its service first.
  const { data: addresses } = useOrganizationsAddresses();
  const connected = addresses?.some(
    (a) => a.service !== "local" && a.status === "connected",
  );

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
    useForm<OrganizationFormValues>({
      values: normalizedOrg,
      // The submit button is off while the form is invalid, so a field says
      // what is wrong as soon as it is left.
      mode: "onTouched",
    });
  const { isValid, isDirty } = formState;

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
        deleteDisabled={!isOwner || connected}
        deleteDisabledReason={
          isOwner
            ? t("Desconectá sus cuentas primero")
            : t("Requiere permisos de propietario")
        }
        deleteLoading={deleteOrg.isPending}
        deleteConfirmName={org?.name}
        deleteWarning={t(
          "Se borra todo: cuentas, mensajes, contactos, métricas, agentes y miembros. No se puede deshacer.",
        )}
      />

      <SectionBody>
        <form
          id="org-form"
          onSubmit={handleSubmit((data) =>
            // The vault's markers are not written back.
            updateOrg.mutate({ ...data, vault: undefined }),
          )}
        >
          <OrganizationFields
            register={register}
            control={control}
            getFieldState={getFieldState}
            formState={formState}
            disabled={!isAdmin}
          />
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
