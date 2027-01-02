import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { TemplateDraft } from "@/stores/uiSlice";
import { buttonInput } from "@/utils/TemplateButtons";
import {
  HEADER_ACCEPTS,
  headerFileKind,
  type HeaderMedia,
  TEMPLATE_MEDIA,
} from "@/utils/TemplateMedia";
import {
  pieceParts,
  takesText,
  type TemplatePiece,
  templatePieces,
  type TemplateValues,
} from "@/utils/TemplateValues";
import { templateExamples, templateSegments } from "@/utils/TemplateVariables";
import { CardRow } from "./Message/TemplateCards";

function TemplateVarInput({
  placeholder,
  value,
  onChange,
  onEnter,
  autoFocus,
  maxLength,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  const measureRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState<number | undefined>();

  useEffect(() => {
    if (measureRef.current) {
      setWidth(measureRef.current.offsetWidth);
    }
  }, [value, placeholder]);

  return (
    <>
      <span
        ref={measureRef}
        className="absolute invisible whitespace-pre text-[14px] px-[12px]"
        aria-hidden
      >
        {value || placeholder}
      </span>
      <input
        type="text"
        className="inline-block max-w-full bg-primary/10 border border-primary/30 rounded-full px-[12px] py-[1px] mx-[2px] text-[14px] leading-[18px] outline-none focus:border-primary"
        style={{ width: width ? `${width + 4}px` : undefined }}
        placeholder={placeholder}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onEnter();
          }
        }}
        autoFocus={autoFocus}
      />
    </>
  );
}

/** A template's file, where its header goes: chosen, and changed, here. */
export function TemplateFileInput({
  kind,
  file,
  disabled,
  error,
  onChange,
}: {
  kind: HeaderMedia["type"];
  file: File | HeaderMedia | undefined;
  disabled: boolean;
  /** Why it didn't upload. */
  error: string | undefined;
  onChange: (file: File) => void;
}) {
  const { translate: t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [icon, label] = TEMPLATE_MEDIA[kind];

  const name =
    file instanceof File
      ? file.name
      : file?.type === "document"
        ? file.document.filename
        : undefined;

  return (
    <div className="mb-[6px]">
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={HEADER_ACCEPTS[kind]}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) onChange(chosen);
          // The same file can be chosen again.
          event.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={disabled}
        title={file ? t("Cambiar archivo") : t("Adjuntar")}
        className="inline-flex items-center gap-[4px] max-w-full bg-primary/10 border border-primary/30 rounded-full px-[12px] py-[1px] mx-[2px] text-[14px] leading-[18px] cursor-pointer disabled:opacity-50"
        onClick={() => input.current?.click()}
      >
        {file ? (
          <span>{icon}</span>
        ) : (
          <Plus className="w-[14px] h-[14px] shrink-0" />
        )}
        <span className={"truncate" + (file ? "" : " text-muted-foreground")}>
          {name ?? t(label)}
        </span>
      </button>
      {file && error && (
        <span className="ml-[6px] text-[13px] text-destructive">
          {t("No se pudo subir el archivo")}: {error}
        </span>
      )}
    </div>
  );
}

/** A template's message, or one of its cards, with a field for each value. */
function PieceForm({
  piece,
  values,
  uploading,
  error,
  autoFocus,
  onChange,
  onEnter,
}: {
  piece: TemplatePiece;
  values: TemplateValues;
  uploading: boolean;
  /** Why its file didn't upload. */
  error: string | undefined;
  /** Whether its first field takes the focus. */
  autoFocus: boolean;
  onChange: (values: TemplateValues) => void;
  onEnter: () => void;
}) {
  const { head, body, foot, buttons, headVars, bodyVars } = pieceParts(piece);
  const kind = headerFileKind(piece);

  const write = (
    part: "header" | "body" | "buttons",
    i: number,
    to: string,
  ) => {
    const next = [...values[part]];
    next[i] = to;
    onChange({ ...values, [part]: next });
  };

  const texts = [
    { part: head, key: "header" as const, vars: headVars },
    { part: body, key: "body" as const, vars: bodyVars },
  ];
  const firstText = texts.find(({ vars }) => vars.names.length > 0)?.key;
  const firstButton = firstText ? -1 : buttons.findIndex(buttonInput);

  return (
    <div>
      {kind && (
        <TemplateFileInput
          kind={kind}
          file={values.file}
          disabled={uploading}
          error={error}
          onChange={(file) => onChange({ ...values, file })}
        />
      )}
      {texts.map(({ part, key, vars }) => {
        if (!part?.text) return null;
        const examples = templateExamples(part, vars);
        const segments = templateSegments(part.text, vars.names);
        const first = segments.findIndex((s) => typeof s === "number");

        // A variable that appears twice is one value, in two inputs.
        return (
          <div key={key} className="whitespace-pre-wrap">
            {segments.map((segment, i) =>
              typeof segment === "string" ? (
                <span key={i}>{segment}</span>
              ) : (
                <TemplateVarInput
                  key={i}
                  placeholder={
                    examples[segment] || `{{${vars.names[segment]}}}`
                  }
                  value={values[key][segment] ?? ""}
                  onChange={(value) => write(key, segment, value)}
                  onEnter={onEnter}
                  autoFocus={autoFocus && key === firstText && i === first}
                />
              ),
            )}
          </div>
        );
      })}
      {foot?.text && <div>{foot.text}</div>}
      {/* The buttons that take a value: a link's end, a coupon's code. */}
      {buttons.map((button, place) => {
        const input = buttonInput(button);
        if (!input) return null;
        return (
          <div key={place} className="mt-[6px]">
            <span>{button.text}: </span>
            <span className="text-muted-foreground break-all">
              {input.prefix}
            </span>
            <TemplateVarInput
              placeholder={input.example || "…"}
              value={values.buttons[place] ?? ""}
              maxLength={button.type === "COPY_CODE" ? 20 : undefined}
              onChange={(value) =>
                write(
                  "buttons",
                  place,
                  // A whole link pasted in keeps its end.
                  value.startsWith(input.prefix)
                    ? value.slice(input.prefix.length)
                    : value,
                )
              }
              onEnter={onEnter}
              autoFocus={autoFocus && place === firstButton}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * A template in the composer, a field where each of its values goes: in the
 * message, and in each of a carousel's cards under it.
 */
export default function TemplateForm({
  draft: { template, values },
  uploading,
  failed,
  onChange,
  onEnter,
}: {
  draft: TemplateDraft;
  uploading: boolean;
  /** The piece whose file didn't upload, and why. */
  failed: { piece: number; error: string } | undefined;
  onChange: (values: TemplateValues[]) => void;
  onEnter: () => void;
}) {
  const pieces = templatePieces(template);
  const focused = pieces.findIndex(takesText);

  const [own, ...cards] = pieces.map((piece, i) => (
    <PieceForm
      key={i}
      piece={piece}
      values={values[i]}
      uploading={uploading}
      error={failed?.piece === i ? failed.error : undefined}
      autoFocus={i === focused}
      onChange={(next) =>
        onChange(values.map((was, j) => (j === i ? next : was)))
      }
      onEnter={onEnter}
    />
  ));

  return (
    <div
      className={
        "mx-[5px] py-[10px] min-h-[40px] overflow-y-auto text-[15px] leading-[20px] break-words" +
        (cards.length ? " max-h-[50dvh]" : " max-h-40")
      }
    >
      {own}
      {cards.length > 0 && (
        <CardRow
          className="mt-[8px]"
          cards={cards.map((card) => (
            <div className="p-[8px] text-[14px]">{card}</div>
          ))}
        />
      )}
    </div>
  );
}
