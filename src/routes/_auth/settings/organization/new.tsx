import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useCreateOrganization } from "@/queries/useOrganizations";
import useBoundStore from "@/stores/useBoundStore";
import { useForm } from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import OrganizationFields, {
  type OrganizationFormValues,
} from "@/components/OrganizationFields";
import SectionFooter from "@/components/SectionFooter";
import Button from "@/components/Button";

export const Route = createFileRoute("/_auth/settings/organization/new")({
  component: NewOrganization,
});

// As a new organization starts in the database: 90 days of retention.
const NEW_ORGANIZATION: OrganizationFormValues = {
  name: "",
  domain: null,
  extra: { error_messages_direction: "internal", retention_days: 90 },
};

function NewOrganization() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const createOrg = useCreateOrganization();
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);

  const { register, handleSubmit, control, getFieldState, formState } =
    useForm<OrganizationFormValues>({
      values: NEW_ORGANIZATION,
      mode: "onTouched",
    });
  const { isValid } = formState;

  return (
    <>
      <SectionHeader title={t("Nueva organización")} closeButton={true} />

      <SectionBody>
        <form
          id="create-organization-form"
          onSubmit={handleSubmit((data) =>
            createOrg.mutate(data, {
              onSuccess: (org) => {
                setActiveOrg(org.id);
                void navigate({ to: "/conversations" });
              },
            }),
          )}
        >
          <div className="instructions">
            <p>
              {t(
                "Tu organización es el espacio de trabajo donde colaboras con tu equipo.",
              )}
            </p>
          </div>

          <OrganizationFields
            register={register}
            control={control}
            getFieldState={getFieldState}
            formState={formState}
          />
        </form>
      </SectionBody>

      <SectionFooter>
        <Button
          form="create-organization-form"
          type="submit"
          invalid={!isValid}
          loading={createOrg.isPending}
          className="primary"
        >
          {createOrg.isPending ? "..." : t("Crear")}
        </Button>
      </SectionFooter>
    </>
  );
}
