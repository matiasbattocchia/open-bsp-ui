import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import { useTranslation } from "@/hooks/useTranslation";
import { useCreateOnboardingToken } from "@/queries/useOnboardingTokens";
import { useCurrentAgent } from "@/queries/useAgents";
import { useForm } from "react-hook-form";

export const Route = createFileRoute(
  "/_auth/integrations/instagram/onboarding/new",
)({
  component: NewOnboardingToken,
});

type FormValues = {
  name: string;
  expires_in_days: string;
};

function NewOnboardingToken() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const createToken = useCreateOnboardingToken("instagram");
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = ["admin", "owner"].includes(currentAgent?.role || "");

  const { control, register, handleSubmit } = useForm<FormValues>({
    defaultValues: {
      name: "",
      expires_in_days: "7",
    },
  });

  return (
    <>
      <SectionHeader
        title={t("Generar enlace")}
        back="/integrations/instagram"
      />

      <SectionBody>
        <form
          id="create-onboarding-token-form"
          onSubmit={handleSubmit((data) =>
            createToken.mutate(
              {
                name: data.name,
                expiresInDays: Number(data.expires_in_days),
              },
              {
                onSuccess: (token) =>
                  navigate({
                    to: "/integrations/instagram/onboarding/$tokenId",
                    params: { tokenId: token.id },
                    hash: (prevHash) => prevHash!,
                  }),
              },
            ),
          )}
        >
          <fieldset disabled={!isAdmin} className="contents">
            <div className="instructions">
              <p>
                {t(
                  "Generá un enlace para que un tercero conecte su cuenta de Instagram a tu organización. No necesita tener cuenta en OpenBSP ni ser miembro de tu organización.",
                )}
              </p>
            </div>

            <label>
              <div className="label">{t("Nombre")}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Nombre del enlace")}
                {...register("name", { required: true })}
              />
            </label>

            <SelectField
              name="expires_in_days"
              control={control}
              label={t("Expiración")}
              options={[
                { value: "1", label: t("1 día") },
                { value: "3", label: t("3 días") },
                { value: "7", label: t("7 días") },
                { value: "30", label: t("30 días") },
              ]}
              required
            />
          </fieldset>
        </form>
      </SectionBody>

      <SectionFooter>
        <Button
          form="create-onboarding-token-form"
          type="submit"
          disabled={!isAdmin}
          loading={createToken.isPending}
          disabledReason={t("Requiere permisos de administrador")}
          className="primary"
        >
          {t("Generar")}
        </Button>
      </SectionFooter>
    </>
  );
}
