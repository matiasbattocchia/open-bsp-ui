import { PlusIcon, X } from "lucide-react";
import {
  type Control,
  type FieldErrors,
  useFieldArray,
  type UseFormRegister,
  type UseFormSetValue,
  useWatch,
} from "react-hook-form";
import { useTranslation } from "@/hooks/useTranslation";
import {
  BUTTON_LIMITS,
  MAX_BUTTONS,
  newButtonPlace,
  toWrite,
} from "@/utils/TemplateButtons";
import FieldError from "./FieldError";
import type { TemplateFormData } from "./TemplateEditor";

/** The buttons that are written here; any other kind stays as it is. */
const KINDS = {
  QUICK_REPLY: "Respuesta rápida",
  URL: "Enlace",
  PHONE_NUMBER: "Teléfono",
} as const;

/** A link, which may end in the variable. */
const LINK = /^https?:\/\/[^\s{}]+(\{\{1\}\})?$/i;

/** The buttons under a template's message: added, written and removed. */
export default function TemplateButtonFields({
  control,
  register,
  setValue,
  errors,
}: {
  control: Control<TemplateFormData>;
  register: UseFormRegister<TemplateFormData>;
  setValue: UseFormSetValue<TemplateFormData>;
  errors: FieldErrors<TemplateFormData>["buttons"];
}) {
  "use no memo";
  const { translate: t } = useTranslation();
  const { fields, insert, remove } = useFieldArray({
    control,
    name: "buttons",
  });
  const buttons = useWatch({ control, name: "buttons" });

  return (
    <div>
      <div className="label">
        {t("Botones")} ({t("opcional")})
      </div>

      <div className="flex flex-col gap-[16px]">
        {fields.map((field, i) => {
          const { type, text, url } = buttons[i] ?? field;
          const error = errors?.[i];

          return (
            <div key={field.id} className="flex items-start gap-[8px]">
              <div className="grow min-w-0 flex flex-col gap-[12px]">
                {type in KINDS ? (
                  <label>
                    <div className="label">
                      {t(KINDS[type as keyof typeof KINDS])}
                    </div>
                    <input
                      type="text"
                      className="text"
                      placeholder={t("Texto del botón")}
                      maxLength={40}
                      {...register(`buttons.${i}.text`, {
                        validate: (value) =>
                          !value.trim()
                            ? t("El texto del botón es obligatorio")
                            : value.includes("{{")
                              ? t("El texto de un botón no lleva variables")
                              : true,
                      })}
                    />
                    <FieldError error={error?.text} />
                  </label>
                ) : (
                  <div className="text-[16px]">{text}</div>
                )}

                {type === "URL" && (
                  <div className="flex flex-col">
                    <label>
                      <input
                        type="text"
                        inputMode="url"
                        className="text"
                        aria-label={t("Enlace")}
                        placeholder="https://"
                        maxLength={2000}
                        {...register(`buttons.${i}.url`, {
                          validate: (value) =>
                            LINK.test(value.trim()) ||
                            t(
                              "Ingresá un enlace completo, con {{1}} solo al final",
                            ),
                        })}
                      />
                      <FieldError error={error?.url} />
                    </label>
                    {!url.includes("{{") && (
                      <button
                        type="button"
                        className="link self-end flex items-center gap-[3px] mt-[6px]"
                        onClick={() =>
                          setValue(`buttons.${i}.url`, `${url.trim()}{{1}}`, {
                            shouldDirty: true,
                            shouldValidate: !!url,
                          })
                        }
                      >
                        <PlusIcon className="w-[16px] h-[16px]" />
                        {t("Agregar variable")}
                      </button>
                    )}
                  </div>
                )}

                {type === "URL" && url.includes("{{") && (
                  <label>
                    <div className="label">{"{{1}}"}</div>
                    <input
                      type="text"
                      className="text"
                      placeholder={t("Ejemplo: Juan, #1234...")}
                      {...register(`buttons.${i}.example`, {
                        validate: (value) =>
                          !!value.trim() ||
                          t("Ingresá un ejemplo para la variable"),
                      })}
                    />
                    <FieldError error={error?.example} />
                  </label>
                )}

                {type === "PHONE_NUMBER" && (
                  <label>
                    <input
                      type="tel"
                      className="text"
                      aria-label={t("Número de teléfono")}
                      placeholder="+54 9 11 1234-5678"
                      maxLength={25}
                      {...register(`buttons.${i}.phone_number`, {
                        validate: (value) =>
                          /^\+?[\d\s().-]{8,}$/.test(value.trim()) ||
                          t("Ingresá el número con código de país"),
                      })}
                    />
                    <FieldError error={error?.phone_number} />
                  </label>
                )}
              </div>

              <button
                type="button"
                className="p-[8px] hover:bg-muted rounded-full shrink-0"
                title={t("Quitar")}
                onClick={() => remove(i)}
              >
                <X className="w-[16px] h-[16px] text-muted-foreground" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-end gap-x-[16px] gap-y-[6px] mt-[6px]">
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => (
          <button
            key={kind}
            type="button"
            className="link flex items-center gap-[3px]"
            disabled={
              buttons.length >= MAX_BUTTONS ||
              buttons.filter(({ type }) => type === kind).length >=
                BUTTON_LIMITS[kind]
            }
            onClick={() => insert(newButtonPlace(buttons, kind), toWrite(kind))}
          >
            <PlusIcon className="w-[16px] h-[16px]" />
            {t(KINDS[kind])}
          </button>
        ))}
      </div>
    </div>
  );
}
