import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import Button from "@/components/Button";
import FieldError from "@/components/FieldError";
import FormError from "@/components/FormError";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import SectionHeader from "@/components/SectionHeader";
import SelectField from "@/components/SelectField";
import { countryOptions, phoneCountry } from "@/components/billing/countries";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import {
  type AccountValues,
  useAccount,
  useUpdateAccount,
} from "@/queries/useBilling";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import type { WhatsAppOrganizationAddressExtra } from "@/supabase/types/extra_types";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute("/_auth/settings/billing/account")({
  component: BillingAccount,
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Blank is no value: the database keeps null, not "".
const blankToNull = (value: string | null) => value?.trim() || null;

/**
 * Who the invoices are made out to: its owners change it, the other members
 * read it. A change reaches the invoices issued after it, and an owner can
 * reissue an unpaid one with it.
 */
function BillingAccount() {
  const { translate: t } = useTranslation();
  const language = useBoundStore((state) => state.ui.language);
  const { data: account } = useAccount();
  const { data: agent } = useCurrentAgent();
  const isOwner = agent?.role === "owner";
  const { data: addresses } = useOrganizationsAddresses();
  const updateAccount = useUpdateAccount();
  const countries = useMemo(() => countryOptions(language), [language]);

  // Where the organization's connected WhatsApp number is from.
  const whatsappCountry = useMemo(
    () =>
      addresses
        ?.filter((a) => a.status === "connected")
        .map((a) =>
          a.service === "whatsapp"
            ? (a.extra as WhatsAppOrganizationAddressExtra | null)?.phone_number
            : a.service === "whatsapp-web"
              ? a.address
              : undefined,
        )
        .map((number) => number && phoneCountry(number))
        .find(Boolean),
    [addresses],
  );

  const values = useMemo<AccountValues | undefined>(
    () =>
      account
        ? {
            name: account.name,
            email: account.email,
            tax_id: account.tax_id,
            country: account.country,
          }
        : undefined,
    [account],
  );

  const {
    register,
    handleSubmit,
    control,
    getFieldState,
    formState,
    setValue,
  } = useForm<AccountValues>({ values, mode: "onTouched" });
  const { isValid, isDirty } = formState;
  // An account without a country starts with the WhatsApp number's, for an
  // owner to save like any change.
  useEffect(() => {
    if (isOwner && account && !account.country && whatsappCountry) {
      setValue("country", whatsappCountry, { shouldDirty: true });
    }
  }, [isOwner, account, whatsappCountry, setValue]);

  const nameError = getFieldState("name", formState).error;
  const emailError = getFieldState("email", formState).error;

  return (
    <>
      <SectionHeader title={t("Datos de facturación")} />

      <SectionBody>
        <form
          id="account-form"
          onSubmit={handleSubmit((data) => updateAccount.mutate(data))}
        >
          <fieldset disabled={!isOwner} className="contents">
            <label>
              <div className="label">{t("Nombre o razón social")}</div>
              <input
                className="text"
                {...register("name", {
                  setValueAs: (value: string) => value.trim(),
                  required: t("Requerido"),
                })}
              />
              <FieldError error={nameError} />
            </label>

            <label>
              <div className="label">{t("Correo electrónico")}</div>
              <input
                type="email"
                className="text"
                placeholder="facturas@acme.com"
                {...register("email", {
                  setValueAs: blankToNull,
                  validate: (value) =>
                    !value || EMAIL_PATTERN.test(value) || t("Correo inválido"),
                })}
              />
              {emailError ? (
                <FieldError error={emailError} />
              ) : (
                <p className="hint">{t("Adonde enviamos las facturas.")}</p>
              )}
            </label>

            <label>
              <div className="label">{t("Identificación fiscal")}</div>
              <input
                className="text"
                placeholder="CUIT, RFC, CNPJ, NIF, EIN…"
                {...register("tax_id", { setValueAs: blankToNull })}
              />
            </label>

            <SelectField
              control={control}
              name="country"
              label={t("País")}
              options={countries}
              searchable
              disabled={!isOwner}
            />
          </fieldset>

          {agent && !isOwner && (
            <p className="hint">
              {t("Solo los propietarios de la organización pueden cambiarlos.")}
            </p>
          )}
        </form>
      </SectionBody>

      {isOwner && (
        <SectionFooter>
          {updateAccount.error && (
            <FormError>{t("No se pudieron guardar los datos")}</FormError>
          )}
          <Button
            form="account-form"
            type="submit"
            invalid={!isValid || !isDirty}
            loading={updateAccount.isPending}
            className="primary"
          >
            {t("Actualizar")}
          </Button>
        </SectionFooter>
      )}
    </>
  );
}
