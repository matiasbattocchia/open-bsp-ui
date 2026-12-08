import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionFooter from "@/components/SectionFooter";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useCurrentOrganization,
  useCurrentOrganizationVault,
  useUpdateCurrentOrganization,
} from "@/queries/useOrganizations";
import { useCurrentAgent } from "@/queries/useAgents";
import { useCreditModels } from "@/queries/useBilling";
import Button from "@/components/Button";
import SelectField from "@/components/SelectField";
import TextAreaField from "@/components/TextAreaField";
import Switch from "@/components/Switch";
import { type OrganizationUpdate } from "@/supabase/client";
import { useForm, Controller } from "react-hook-form";
import { useMemo } from "react";

export const Route = createFileRoute("/_auth/integrations/media-preprocessing")(
  {
    component: MediaPreprocessingSettings,
  },
);

function MediaPreprocessingSettings() {
  const { translate: t } = useTranslation();
  const { data: org } = useCurrentOrganization();
  const { data: vault } = useCurrentOrganizationVault();
  const { data: agent } = useCurrentAgent();
  const updateOrg = useUpdateCurrentOrganization();
  const { data: creditModels } = useCreditModels();
  const googleModels = creditModels?.google;

  const isAdmin = ["admin", "owner"].includes(agent?.role || "");

  // The form edits the Google key in its place in extra; it is kept in the
  // organization's vault.
  const normalizedOrg = useMemo(() => {
    if (!org) return undefined;
    return {
      ...org,
      // Its markers are not written back: the key is, below.
      vault: undefined,
      extra: {
        ...org.extra,
        media_preprocessing: {
          mode: "inactive" as "active" | "inactive",
          // Google's cheapest model on credits, until one is picked.
          model: googleModels?.[0],
          ...org.extra?.media_preprocessing,
          api_key: vault?.media_preprocessing?.api_key ?? "",
        },
      },
    };
  }, [org, vault, googleModels]);

  // The org's own model stays listed even when it isn't offered on credits
  // (one picked for its own API key).
  const current = org?.extra?.media_preprocessing?.model;
  const modelOptions = [
    ...(current && !googleModels?.includes(current) ? [current] : []),
    ...(googleModels ?? []),
  ].map((m) => ({ value: m, label: m }));

  const {
    register,
    handleSubmit,
    control,
    formState: { isValid, isDirty },
  } = useForm<OrganizationUpdate>({ values: normalizedOrg });

  return (
    <>
      <SectionHeader title={t("Pre-procesamiento de media")} />

      <SectionBody>
        <form
          id="media-preprocessing-form"
          onSubmit={handleSubmit(({ extra, ...data }) => {
            const { api_key: apiKey, ...settings } =
              extra?.media_preprocessing ?? {};
            updateOrg.mutate({
              ...data,
              extra: {
                ...extra,
                // A key an older client left in extra leaves it. Written
                // with the vault, the null is not copied there.
                media_preprocessing: {
                  ...settings,
                  api_key: null as unknown as undefined,
                },
              },
              vault: { media_preprocessing: { api_key: apiKey || null } },
            });
          })}
        >
          <Controller
            control={control}
            name="extra.media_preprocessing.mode"
            render={({ field }) => (
              <label className="flex items-center gap-[12px] cursor-pointer justify-between">
                <div className="flex flex-col gap-[2px]">
                  <div className="text-foreground">{t("Estado")}</div>
                </div>
                <Switch
                  checked={field.value === "active"}
                  onCheckedChange={(checked) =>
                    field.onChange(checked ? "active" : "inactive")
                  }
                  disabled={!isAdmin}
                  className="mt-[4px]"
                />
              </label>
            )}
          />

          <SelectField
            control={control}
            name="extra.media_preprocessing.model"
            label={t("Modelo")}
            options={modelOptions}
            disabled={!isAdmin}
          />

          <label>
            <div className="label">{t("Clave API de Google")}</div>
            <input
              type="password"
              className="text"
              placeholder="AIza..."
              disabled={!isAdmin}
              {...register("extra.media_preprocessing.api_key")}
            />
          </label>

          <div className="instructions">
            <p>
              <strong>{t("Obtené una clave gratuita:")}</strong>{" "}
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                aistudio.google.com
              </a>
              {" > "}Get API key {" > "} Create API key
            </p>
          </div>

          <label>
            <div className="label">{t("Idioma")}</div>
            <input
              type="text"
              className="text"
              placeholder="Español"
              disabled={!isAdmin}
              {...register("extra.media_preprocessing.language")}
            />
          </label>

          <TextAreaField
            control={control}
            name="extra.media_preprocessing.extra_prompt"
            label={t("Instrucciones adicionales")}
            placeholder={t("Instrucciones adicionales para el modelo...")}
            disabled={!isAdmin}
          />
        </form>
      </SectionBody>

      <SectionFooter>
        <Button
          form="media-preprocessing-form"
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
