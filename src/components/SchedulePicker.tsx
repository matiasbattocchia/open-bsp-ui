import { useState } from "react";
import { Popover } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { CalendarClock } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

/** A time as the date-time field takes it, in the browser's zone. */
const FIELD = "YYYY-MM-DDTHH:mm";

/** At nine in the morning of that day. */
const atNine = (day: Dayjs) => day.hour(9).minute(0).second(0).millisecond(0);

/**
 * The composer's clock: when its next message goes out. Its menu offers a
 * few times, or any one ahead; with one chosen, it is the primary color.
 */
export default function SchedulePicker({
  at,
  onChange,
  disabled,
  title,
}: {
  at?: string;
  onChange: (at: string) => void;
  disabled?: boolean;
  // What is scheduled, when it is not a message.
  title?: string;
}) {
  const { translate: t } = useTranslation();
  const heading = title ?? t("Programar envío");
  const [open, setOpen] = useState(false);
  const [field, setField] = useState("");

  const now = dayjs();
  // Next Monday: tomorrow on a Sunday, else the one after this week's.
  const monday = now.day() === 0 ? now.day(1) : now.day(8);
  // On a Sunday tomorrow is Monday: one of them is enough.
  const presets = [
    { label: t("En 1 hora"), at: now.add(1, "hour").second(0).millisecond(0) },
    { label: t("Mañana a las 9"), at: atNine(now.add(1, "day")) },
    { label: t("El lunes a las 9"), at: atNine(monday) },
  ].filter(
    (preset, i, all) => all.findIndex((p) => p.at.isSame(preset.at)) === i,
  );

  const chosen = dayjs(field);
  const ahead = !!field && chosen.isValid() && chosen.isAfter(now);

  const pick = (time: Dayjs) => {
    onChange(time.toISOString());
    setOpen(false);
  };

  return (
    <Popover
      trigger={["click"]}
      open={open && !disabled}
      onOpenChange={(next) => {
        setOpen(next);
        // The field starts at the time chosen, else in an hour.
        if (next) {
          setField(
            (at ? dayjs(at) : now.add(1, "hour").minute(0)).format(FIELD),
          );
        }
      }}
      placement="topRight"
      content={
        <div className="flex flex-col gap-[10px] w-[240px]">
          <div className="text-[14px] font-medium">{heading}</div>
          <div className="flex flex-wrap gap-[6px]">
            {presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="chip !px-[12px] !py-[4px] !text-[13px]"
                onClick={() => pick(preset.at)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <input
            type="datetime-local"
            className="w-full rounded-md border border-border bg-background px-[8px] py-[6px] text-[14px]"
            value={field}
            min={now.format(FIELD)}
            onChange={(event) => setField(event.target.value)}
          />
          <button
            type="button"
            className="primary !text-[14px] !py-[6px]"
            disabled={!ahead}
            onClick={() => pick(chosen)}
          >
            {t("Programar")}
          </button>
        </div>
      }
    >
      <button
        type="button"
        disabled={disabled}
        title={heading}
        className={
          "p-[8px] rounded-full shrink-0" +
          (disabled ? " opacity-50" : " cursor-pointer hover:bg-accent") +
          (at ? " text-primary" : "")
        }
      >
        <CalendarClock className="w-[24px] h-[24px]" />
      </button>
    </Popover>
  );
}
