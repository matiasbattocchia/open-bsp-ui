import { Popover } from "antd";
import { SlidersHorizontal } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { PostKind, PostOptions } from "@/supabase/types/message_types";

type Toggle = {
  option: keyof PostOptions;
  label: string;
  // Allowing is the service's default, so the option turns it off.
  allows?: boolean;
};

/**
 * The on/off options a post takes on its service, in its API's own names
 * (PostOptions): those that are a switch. Comments and the rest are allowed
 * unless turned off.
 */
function toggles(
  service: string,
  kind: PostKind,
  video: boolean,
  t: (key: string) => string,
): Toggle[] {
  if (service === "instagram") {
    return [
      ...(kind !== "story"
        ? [
            {
              option: "comment_enabled",
              label: t("Permitir comentarios"),
              allows: true,
            } as Toggle,
          ]
        : []),
      ...(kind === "reel"
        ? [
            {
              option: "share_to_feed",
              label: t("Mostrar también en el feed"),
              allows: true,
            } as Toggle,
          ]
        : []),
      { option: "is_ai_generated", label: t("Hecho con IA") },
    ];
  }
  if (service === "tiktok") {
    return [
      { option: "disable_comment", label: t("Permitir comentarios") },
      ...(video
        ? ([
            { option: "disable_duet", label: t("Permitir dúos") },
            { option: "disable_stitch", label: t("Permitir stitch") },
          ] as Toggle[])
        : []),
      { option: "is_brand_organic", label: t("Contenido promocional") },
      { option: "is_branded_content", label: t("Colaboración pagada") },
      { option: "is_ai_generated", label: t("Hecho con IA") },
    ];
  }
  return [];
}

/** TikTok names what turns a default off `disable_*`; Instagram names it
 * `comment_enabled` and `share_to_feed`, set false. */
function isOn(toggle: Toggle, options: PostOptions): boolean {
  const value = options[toggle.option];
  if (toggle.option.startsWith("disable_")) return value !== true;
  if (toggle.allows) return value !== false;
  return value === true;
}

function turned(toggle: Toggle, on: boolean): boolean | undefined {
  if (toggle.option.startsWith("disable_")) return on ? undefined : true;
  if (toggle.allows) return on ? undefined : false;
  return on || undefined;
}

/**
 * A post's options, kept to what differs from the service's defaults (see
 * `pick`), behind a button beside the post's kind.
 */
export default function PostOptionsPicker({
  service,
  kind,
  video,
  options,
  onChange,
}: {
  service: string;
  kind: PostKind;
  video: boolean;
  options: PostOptions;
  onChange: (options: PostOptions) => void;
}) {
  const { translate: t } = useTranslation();
  const list = toggles(service, kind, video, t);

  if (!list.length) return null;

  return (
    <Popover
      trigger={["click"]}
      placement="bottomRight"
      content={
        <div className="flex flex-col gap-[8px] text-[14px]">
          {list.map((toggle) => (
            <label
              key={toggle.option}
              className="flex items-center gap-[8px] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={isOn(toggle, options)}
                onChange={(event) => {
                  const next = { ...options };
                  const value = turned(toggle, event.target.checked);
                  if (value === undefined) delete next[toggle.option];
                  else (next as Record<string, boolean>)[toggle.option] = value;
                  onChange(next);
                }}
              />
              {toggle.label}
            </label>
          ))}
        </div>
      }
    >
      <button
        type="button"
        title={t("Opciones")}
        className="p-[8px] rounded-full hover:bg-muted cursor-pointer"
      >
        <SlidersHorizontal className="w-[22px] h-[22px]" />
      </button>
    </Popover>
  );
}

/** The options that still apply once the kind or media change. */
export function pick(
  service: string,
  kind: PostKind,
  video: boolean,
  options: PostOptions,
): PostOptions {
  const allowed = new Set(
    toggles(service, kind, video, (key) => key).map((toggle) => toggle.option),
  );
  return Object.fromEntries(
    Object.entries(options).filter(([option]) =>
      allowed.has(option as keyof PostOptions),
    ),
  ) as PostOptions;
}
