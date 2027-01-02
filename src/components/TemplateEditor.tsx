import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { type TemplateData } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { LANGUAGES } from "@/i18n/translations";
import { PlusIcon } from "lucide-react";
import { Controller, useForm, useFieldArray } from "react-hook-form";
import TemplateButtonFields from "./TemplateButtonFields";
import { TemplateFileInput } from "./TemplateForm";
import TemplatePreview from "./TemplatePreview";
import FieldError from "./FieldError";
import FormError from "./FormError";
import SectionBody from "./SectionBody";
import SectionFooter from "./SectionFooter";
import Button from "./Button";
import SelectField from "./SelectField";
import { useNavigate } from "@tanstack/react-router";
import { useCreateTemplate, useUpdateTemplate } from "@/queries/useTemplates";
import { useCurrentAgent } from "@/queries/useAgents";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import useBoundStore from "@/stores/useBoundStore";
import { uploadAttachment } from "@/utils/MessageUtils";
import {
  fromWritten,
  toWrite,
  type WrittenButton,
} from "@/utils/TemplateButtons";
import {
  headerFileKind,
  sampleMedia,
  TEMPLATE_MEDIA,
} from "@/utils/TemplateMedia";
import { templateExamples, templateVariables } from "@/utils/TemplateVariables";

type Component = TemplateData["components"][number];
type Header = Extract<Component, { type: "HEADER" }>;
type Body = Extract<Component, { type: "BODY" }>;

export interface TemplateFormData {
  name: string;
  language: string;
  category: "MARKETING" | "UTILITY";
  variables: "NAMED" | "POSITIONAL";
  headerFormat: Header["format"];
  header: string;
  headerVariable: string;
  // A picture, a video or a document, chosen here: the header's sample.
  file: File | null;
  body: string;
  bodyVariables: { value: string }[];
  footer: string;
  buttons: WrittenButton[];
}

/** The headers that are written here; a location or a product, kept. */
const HEADER_FORMATS: Header["format"][] = [
  "TEXT",
  "IMAGE",
  "VIDEO",
  "DOCUMENT",
];

function headerLabel(format: Header["format"], t: (key: string) => string) {
  if (format === "TEXT") return t("Texto");
  const [icon, label] =
    TEMPLATE_MEDIA[format.toLowerCase() as keyof typeof TEMPLATE_MEDIA];
  return `${icon} ${t(label)}`;
}

// The name for a new named variable: lowercase, spaces as underscores.
function VariableName({
  onAdd,
  onCancel,
}: {
  onAdd: (name: string) => void;
  onCancel: () => void;
}) {
  const { translate: t } = useTranslation();
  const [name, setName] = useState("");
  const valid = /^[a-z][a-z0-9_]*$/.test(name);

  return (
    <div className="self-end flex items-center gap-[8px] mt-[6px]">
      <input
        type="text"
        className="text"
        autoFocus
        placeholder={t("nombre_de_variable")}
        value={name}
        onChange={(e) =>
          setName(e.target.value.toLowerCase().replace(/ /g, "_"))
        }
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (valid) onAdd(name);
          } else if (e.key === "Escape") {
            onCancel();
          }
        }}
      />
      <button
        type="button"
        className="link"
        disabled={!valid}
        onClick={() => onAdd(name)}
      >
        {t("Agregar")}
      </button>
      <button type="button" className="link muted" onClick={onCancel}>
        {t("Cancelar")}
      </button>
    </div>
  );
}

export default function TemplateEditor({
  existingTemplate,
  organizationAddress,
}: {
  existingTemplate?: TemplateData;
  organizationAddress: string;
}) {
  "use no memo";
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();

  const createMutation = useCreateTemplate();
  const updateMutation = useUpdateTemplate();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const refusal = createMutation.error ?? updateMutation.error;
  // Members read templates; admin+ sends them to Meta.
  const { data: agent } = useCurrentAgent();
  const isAdmin = ["admin", "owner"].includes(agent?.role || "");

  const existingHeader = existingTemplate?.components.find(
    (c) => c.type === "HEADER",
  );
  const existingBody = existingTemplate?.components.find(
    (c) => c.type === "BODY",
  );
  const existingHeaderVars = templateVariables(existingHeader?.text);
  const existingBodyVars = templateVariables(existingBody?.text);
  // Its cards have the headers and the buttons: the message is a body alone.
  const isCarousel = !!existingTemplate?.components.some(
    (c) => c.type === "CAROUSEL",
  );
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const [uploadError, setUploadError] = useState<string>();

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { isDirty, isValid, isSubmitting, errors },
  } = useForm<TemplateFormData>({
    mode: "onTouched",
    defaultValues: {
      name: existingTemplate?.name || "",
      language: existingTemplate?.language || currentLanguage || "es",
      category: existingTemplate?.category || "MARKETING",
      // New templates name their variables; one that exists keeps its kind.
      variables: existingTemplate
        ? (existingTemplate.parameter_format ??
          (existingBodyVars.named || existingHeaderVars.named
            ? "NAMED"
            : "POSITIONAL"))
        : "NAMED",
      headerFormat: existingHeader?.format || "TEXT",
      header: existingHeader?.text || "",
      headerVariable:
        templateExamples(existingHeader, existingHeaderVars)[0] || "",
      file: null,
      body: existingBody?.text || "",
      bodyVariables: templateExamples(existingBody, existingBodyVars).map(
        (value) => ({ value }),
      ),
      footer:
        existingTemplate?.components.find((c) => c.type === "FOOTER")?.text ||
        "",
      buttons: (
        existingTemplate?.components.find((c) => c.type === "BUTTONS")
          ?.buttons ?? []
      ).map(toWrite),
    },
  });

  const { fields, replace } = useFieldArray({
    control,
    name: "bodyVariables",
  });

  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const headerRef = useRef<HTMLInputElement | null>(null);

  const bodyText = watch("body");
  const headerFormat = watch("headerFormat");
  const headerText = watch("header");
  const fileUrl = useObjectUrl(watch("file") ?? undefined);
  const footerText = watch("footer");
  const buttonsValue = watch("buttons");
  const nameText = watch("name");
  const categoryValue = watch("category");
  const languageValue = watch("language");
  const headerVariableValue = watch("headerVariable");
  const bodyVariablesValue = watch("bodyVariables");
  const named = watch("variables") === "NAMED";

  // A named variable's name: lowercase letters, numbers and underscores.
  const NAME = /^[a-z][a-z0-9_]*$/;

  // A part's variables in order of first appearance, as they are written:
  // names, or numbers (renumbered 1..n when sent).
  function varLabels(text: string): string[] {
    if (!named) return getVarNumbers(text).map(String);
    const vars = templateVariables(text);
    return vars.named ? vars.names : [];
  }

  // The kind the selector says, or what the text should change.
  function kindError(text: string) {
    if (named && /\{\{\d+\}\}/.test(text)) {
      return t("Las variables deben tener nombre, como {{nombre}}");
    }
    if (!named && /\{\{[A-Za-z_][A-Za-z0-9_]*\}\}/.test(text)) {
      return t("Las variables deben ser números, como {{1}}");
    }
    if (named && varLabels(text).some((name) => !NAME.test(name))) {
      return t("Usá minúsculas, números y guiones bajos");
    }
    return true;
  }

  // Get unique variable numbers from text, in order of appearance
  function getVarNumbers(text: string): number[] {
    const seen = new Set<number>();
    const ordered: number[] = [];
    for (const m of text.matchAll(/\{\{(\d+)\}\}/g)) {
      const n = parseInt(m[1]);
      if (!seen.has(n)) {
        seen.add(n);
        ordered.push(n);
      }
    }
    return ordered;
  }

  // Renumber variables in text to contiguous 1..n, returns [newText, reorderMap]
  function renumberVars(text: string) {
    const matches = Array.from(text.matchAll(/\{\{(\d+)\}\}/g));
    const seen = new Set<number>();
    const ordered: number[] = [];
    for (const m of matches) {
      const n = parseInt(m[1]);
      if (!seen.has(n)) {
        seen.add(n);
        ordered.push(n);
      }
    }
    if (ordered.every((n, i) => n === i + 1)) return { text, ordered };
    const renumber = new Map<number, number>();
    ordered.forEach((old, i) => renumber.set(old, i + 1));
    let result = text;
    for (const [old, _new] of renumber) {
      result = result.replaceAll(`{{${old}}}`, `__VAR_${_new}__`);
    }
    for (let i = 1; i <= renumber.size; i++) {
      result = result.replaceAll(`__VAR_${i}__`, `{{${i}}}`);
    }
    return { text: result, ordered };
  }

  // Insert text at position with spaces on left/right as needed
  function insertAtPos(text: string, pos: number, insertion: string) {
    const before = text.slice(0, pos);
    const after = text.slice(pos);
    const needsSpaceBefore =
      before.length > 0 && !before.endsWith(" ") && !before.endsWith("\n");
    const needsSpaceAfter =
      after.length > 0 && !after.startsWith(" ") && !after.startsWith("\n");
    return (
      before +
      (needsSpaceBefore ? " " : "") +
      insertion +
      (needsSpaceAfter ? " " : "") +
      after
    );
  }

  // The body's variables, as written: names, or numbers
  const bodyVarLabels = varLabels(bodyText);
  const headerVarName = varLabels(headerText || "")[0];

  // Where a named variable goes while its name is asked for.
  const [naming, setNaming] = useState<{
    part: "header" | "body";
    pos: number;
  } | null>(null);

  // Writes a variable into a part at `pos`, and puts the cursor after it.
  function insertVariable(
    part: "header" | "body",
    token: string,
    pos?: number,
  ) {
    const el = part === "body" ? bodyRef.current : headerRef.current;
    const current = watch(part) || "";
    const at = pos ?? el?.selectionStart ?? current.length;
    const next = insertAtPos(current, at, token);
    setValue(part, next, { shouldDirty: true, shouldValidate: true });
    const cursorPos = next.indexOf(token, at > 0 ? at - 1 : 0) + token.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(cursorPos, cursorPos);
    });
  }

  // Named: ask for the name first. Numbered: the next number.
  function addVariable(part: "header" | "body") {
    const el = part === "body" ? bodyRef.current : headerRef.current;
    if (named) {
      setNaming({
        part,
        pos: el?.selectionStart ?? (watch(part) || "").length,
      });
      return;
    }
    const nums = getVarNumbers(watch(part) || "");
    const next =
      part === "header" ? 1 : nums.length ? Math.max(...nums) + 1 : 1;
    insertVariable(part, `{{${next}}}`);
  }

  function namingFor(part: "header" | "body") {
    return (
      naming?.part === part && (
        <VariableName
          onAdd={(name) => {
            insertVariable(part, `{{${name}}}`, naming.pos);
            setNaming(null);
          }}
          onCancel={() => setNaming(null)}
        />
      )
    );
  }

  // Sync bodyVariables field count with unique variables in body text
  useEffect(() => {
    const currentVars = bodyVariablesValue || [];
    if (bodyVarLabels.length !== currentVars.length) {
      const newFields = Array.from(
        { length: bodyVarLabels.length },
        (_, i) => ({
          value: currentVars[i]?.value || "",
        }),
      );
      replace(newFields);
    }
  }, [bodyText, named]);

  // Switching kinds rewrites what is written: {{1}} becomes {{variable_1}},
  // and names become numbers in the order they first appear.
  const lastKind = useRef(named);
  useEffect(() => {
    if (lastKind.current === named) return;
    lastKind.current = named;
    for (const field of ["header", "body"] as const) {
      const text = watch(field) || "";
      const converted = named
        ? text.replace(/\{\{(\d+)\}\}/g, "{{variable_$1}}")
        : templateVariables(text).names.reduce(
            (out, name, i) => out.replaceAll(`{{${name}}}`, `{{${i + 1}}}`),
            text,
          );
      if (converted !== text) {
        setValue(field, converted, { shouldDirty: true, shouldValidate: true });
      }
    }
  }, [named, setValue, watch]);

  // Examples as Meta takes them: in order for numbers (renumbered 1..n),
  // by name for names.
  function bodyExample(text: string, values: string[]) {
    if (named) {
      const labels = varLabels(text);
      return labels.length
        ? {
            example: {
              body_text_named_params: labels.map((param_name, i) => ({
                param_name,
                example: values[i] || "",
              })),
            },
          }
        : {};
    }
    return values.length
      ? { example: { body_text: [values] as [string[]] } }
      : {};
  }

  function headerExample(text: string, value: string) {
    const name = varLabels(text)[0];
    if (!name || !value) return {};
    return named
      ? {
          example: {
            header_text_named_params: [{ param_name: name, example: value }],
          },
        }
      : { example: { header_text: [value] as [string] } };
  }

  /**
   * The header as the form has it, `sample` being the link of the file chosen
   * for it. Without one it keeps the file it has.
   */
  function writtenHeader(
    format: Header["format"],
    text: string,
    variable: string,
    sample: string | undefined,
  ): Header | undefined {
    if (format === "TEXT") {
      return text
        ? { type: "HEADER", format, text, ...headerExample(text, variable) }
        : undefined;
    }
    if (!sample && existingHeader?.format === format) return existingHeader;

    return {
      type: "HEADER",
      format,
      ...(sample && { example: { header_handle: [sample] } }),
    };
  }

  /**
   * The template's components with what the form writes. Meta replaces them
   * all, so what the form doesn't write (a carousel) goes back as it was.
   */
  function writtenComponents(
    header: Header | undefined,
    body: Pick<Body, "text" | "example">,
    footer: string,
    buttons: WrittenButton[],
  ): TemplateData["components"] {
    const existing = existingTemplate?.components ?? [];
    const existingFooter = existing.find((c) => c.type === "FOOTER");

    return [
      ...(header ? [header] : []),
      { ...existingBody, type: "BODY", example: undefined, ...body },
      ...(footer
        ? [{ ...existingFooter, type: "FOOTER" as const, text: footer }]
        : []),
      ...(buttons.length
        ? [{ type: "BUTTONS" as const, buttons: buttons.map(fromWritten) }]
        : []),
      ...existing.filter(
        ({ type }) => !["HEADER", "BODY", "FOOTER", "BUTTONS"].includes(type),
      ),
    ];
  }

  // Build TemplateData from watched form values for preview
  // Renumber for preview so {{N}} indices match example array positions
  const previewBody = named ? bodyText : renumberVars(bodyText).text;
  const previewVars = bodyVarLabels.map(
    (_, i) => bodyVariablesValue?.[i]?.value || "",
  );

  const previewTemplate: TemplateData = {
    id: existingTemplate?.id || "",
    name: nameText,
    status: existingTemplate?.status || "PENDING",
    category: categoryValue,
    sub_category: "CUSTOM",
    language: languageValue,
    components: writtenComponents(
      writtenHeader(headerFormat, headerText, headerVariableValue, fileUrl),
      { text: previewBody, ...bodyExample(bodyText, previewVars) },
      footerText,
      buttonsValue.filter(({ text }) => text.trim()),
    ),
  };

  const fileKind = headerFileKind(previewTemplate.components);

  async function onSubmit(data: TemplateFormData) {
    setUploadError(undefined);
    let sample: string | undefined;
    if (data.file) {
      try {
        sample = await uploadAttachment(activeOrgId!, data.file);
      } catch (error) {
        setUploadError((error as { message?: string }).message);
        return;
      }
    }

    // Renumber variables to contiguous 1..n on submit; names stay
    const { text: renumberedBody, ordered } = named
      ? { text: data.body, ordered: varLabels(data.body) }
      : renumberVars(data.body);
    const reorderedVars = ordered.map(
      (_, i) => data.bodyVariables[i]?.value || "",
    );

    const template: TemplateData = {
      id: existingTemplate?.id || "",
      name: data.name,
      status: existingTemplate?.status || "PENDING",
      category: data.category,
      sub_category: "CUSTOM",
      language: data.language,
      parameter_format: data.variables,
      components: writtenComponents(
        writtenHeader(
          data.headerFormat,
          data.header,
          data.headerVariable,
          sample,
        ),
        { text: renumberedBody, ...bodyExample(data.body, reorderedVars) },
        data.footer,
        data.buttons,
      ),
    };

    const mutation = existingTemplate ? updateMutation : createMutation;
    mutation.mutate(
      { template, organizationAddress },
      {
        onSuccess: () => navigate({ to: "..", hash: (prevHash) => prevHash! }),
      },
    );
  }

  return (
    <>
      <SectionBody>
        <form id="template-form" onSubmit={handleSubmit(onSubmit)}>
          {/* Category */}
          <SelectField<TemplateFormData>
            name="category"
            control={control}
            label={t("Categoría")}
            disabled={!!existingTemplate}
            options={[
              { value: "MARKETING", label: t("Promoción") },
              { value: "UTILITY", label: t("Utilidad") },
            ]}
          />

          {/* Language */}
          <SelectField<TemplateFormData>
            name="language"
            control={control}
            label={t("Idioma")}
            disabled={!!existingTemplate}
            options={Object.entries(LANGUAGES).map(([value, label]) => ({
              value,
              label,
            }))}
          />

          {/* Variables: named or numbered, fixed once the template exists */}
          <SelectField<TemplateFormData>
            name="variables"
            control={control}
            label={t("Variables")}
            disabled={!!existingTemplate}
            options={[
              { value: "NAMED", label: t("Con nombre") },
              { value: "POSITIONAL", label: t("Numeradas") },
            ]}
          />

          {/* Name */}
          <label>
            <div className="label">{t("Nombre")}</div>
            <input
              type="text"
              className="text"
              placeholder={t("nombre_de_plantilla")}
              disabled={!!existingTemplate}
              {...register("name", {
                required: t("El nombre es obligatorio"),
                pattern: {
                  value: /^[a-z0-9_]+$/,
                  message: t(
                    "Solo minúsculas sin acentos, números y guiones bajos",
                  ),
                },
                onChange: (e: ChangeEvent<HTMLInputElement>) => {
                  e.target.value = e.target.value
                    .toLowerCase()
                    .replace(/ /g, "_");
                },
              })}
            />
            <FieldError error={errors.name} />
          </label>

          {/* Header: a text, or a file */}
          {!isCarousel && (
            <SelectField<TemplateFormData>
              name="headerFormat"
              control={control}
              label={`${t("Encabezado")} (${t("opcional")})`}
              options={[
                ...new Set([...HEADER_FORMATS, existingHeader?.format]),
              ].flatMap((format) =>
                format
                  ? [{ value: format, label: headerLabel(format, t) }]
                  : [],
              )}
              onValueChange={(format) => {
                if (format === headerFormat) return;
                setUploadError(undefined);
                setValue("file", null, { shouldValidate: true });
              }}
            />
          )}

          {fileKind && (
            <Controller
              name="file"
              control={control}
              rules={{
                validate: (file, written) =>
                  !!file ||
                  written.headerFormat === existingHeader?.format ||
                  t("Elegí un archivo de ejemplo"),
              }}
              render={({ field }) => (
                <div>
                  <TemplateFileInput
                    kind={fileKind}
                    file={
                      field.value ?? sampleMedia(previewTemplate.components)
                    }
                    disabled={isSubmitting || isPending}
                    error={uploadError}
                    onChange={(file) => {
                      setUploadError(undefined);
                      field.onChange(file);
                    }}
                  />
                  <div className="hint">
                    <p>
                      {t(
                        "Es un ejemplo para la revisión de Meta: en cada envío se elige el archivo.",
                      )}
                    </p>
                  </div>
                </div>
              )}
            />
          )}

          {headerFormat === "TEXT" && !isCarousel && (
            <div className="flex flex-col">
              <label>
                <input
                  type="text"
                  className="text"
                  aria-label={t("Encabezado")}
                  placeholder={
                    named ? t("Oferta para {{nombre}}") : t("Oferta para {{1}}")
                  }
                  maxLength={60}
                  {...register("header", {
                    maxLength: {
                      value: 60,
                      message: t("Máximo 60 caracteres"),
                    },
                    validate: (value) => {
                      const kind = kindError(value);
                      if (kind !== true) return kind;
                      if (varLabels(value).length > 1) {
                        return t("El encabezado admite una sola variable");
                      }
                      return true;
                    },
                  })}
                  ref={(e) => {
                    register("header").ref(e);
                    headerRef.current = e;
                  }}
                />
                <FieldError error={errors.header} />
              </label>

              {!headerVarName && !naming && (
                <button
                  type="button"
                  className="link self-end flex items-center gap-[3px] mt-[6px]"
                  onClick={() => addVariable("header")}
                >
                  <PlusIcon className="w-[16px] h-[16px]" />
                  {t("Agregar variable")}
                </button>
              )}
              {namingFor("header")}
            </div>
          )}

          {headerFormat === "TEXT" && headerVarName && (
            <label>
              <div className="label">
                {t("Variable de encabezado")} {`{{${headerVarName}}}`}
              </div>
              <input
                type="text"
                className="text"
                placeholder={t("Ejemplo: Juan, #1234...")}
                {...register("headerVariable", {
                  validate: (value) =>
                    headerVarName && !value
                      ? t("Ingresá un ejemplo para la variable")
                      : true,
                })}
              />
              <FieldError error={errors.headerVariable} />
            </label>
          )}

          {/* Body */}
          <div className="flex flex-col">
            <label>
              <div className="label">{t("Cuerpo")}</div>
              <textarea
                className="text"
                rows={4}
                maxLength={1024}
                placeholder={
                  named
                    ? t("Hola {{nombre}}, tu pedido está listo.")
                    : t("Hola {{1}}, tu pedido está listo.")
                }
                {...register("body", {
                  required: t("El cuerpo es obligatorio"),
                  maxLength: {
                    value: 1024,
                    message: t("Máximo 1024 caracteres"),
                  },
                  validate: (value) => {
                    const trimmed = value.trim();
                    if (/^\{\{[A-Za-z0-9_]+\}\}/.test(trimmed))
                      return t("El cuerpo no puede empezar con una variable");
                    if (/\{\{[A-Za-z0-9_]+\}\}$/.test(trimmed))
                      return t("El cuerpo no puede terminar con una variable");
                    return kindError(value);
                  },
                })}
                ref={(e) => {
                  register("body").ref(e);
                  bodyRef.current = e;
                }}
              />
              <FieldError error={errors.body} />
            </label>

            {naming?.part !== "body" && (
              <button
                type="button"
                className="link self-end flex items-center gap-[3px] mt-[6px]"
                onClick={() => addVariable("body")}
              >
                <PlusIcon className="w-[16px] h-[16px]" />
                {t("Agregar variable")}
              </button>
            )}
            {namingFor("body")}
          </div>

          {/* Body variables */}
          {fields.map((field, idx) => (
            <label key={field.id}>
              <div className="label">{`{{${bodyVarLabels[idx] ?? idx + 1}}}`}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Ejemplo: Juan, #1234...")}
                {...register(`bodyVariables.${idx}.value`, {
                  validate: (value) =>
                    !value ? t("Ingresá un ejemplo para la variable") : true,
                })}
              />
              <FieldError error={errors.bodyVariables?.[idx]?.value} />
            </label>
          ))}

          {/* Footer and buttons */}
          {!isCarousel && (
            <>
              <label>
                <div className="label">
                  {t("Pie")} ({t("opcional")})
                </div>
                <input
                  type="text"
                  className="text"
                  placeholder={t("Texto del pie")}
                  maxLength={60}
                  {...register("footer", {
                    maxLength: {
                      value: 60,
                      message: t("Máximo 60 caracteres"),
                    },
                  })}
                />
              </label>
              <TemplateButtonFields
                control={control}
                register={register}
                setValue={setValue}
                errors={errors.buttons}
              />
            </>
          )}

          {/* Preview */}
          <div>
            <div className="label">{t("Previsualización")}</div>
            <div className="py-[12px] bg-chat relative rounded-[7.5px] [&>div>div]:!px-0 [&>div>div>div]:!max-w-[85%]">
              <TemplatePreview template={previewTemplate} />
            </div>
          </div>
        </form>
      </SectionBody>

      <SectionFooter>
        {refusal && (
          <FormError>
            {t("No se pudo enviar la plantilla")}: {refusal.message}
          </FormError>
        )}
        <Button
          type="submit"
          form="template-form"
          invalid={!isValid || !isDirty}
          disabled={!isAdmin}
          disabledReason={t("Requiere permisos de administrador")}
          loading={isSubmitting || isPending}
          className="primary"
        >
          {t("Enviar a revisión")}
        </Button>
      </SectionFooter>
    </>
  );
}
