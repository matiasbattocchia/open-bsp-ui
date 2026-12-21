/**
 * One of an account's figures over the range, a button that charts it below:
 * what it is, its value, and a note on how to read it.
 */
export default function MetricTile({
  label,
  value,
  note,
  selected,
  onClick,
}: {
  label: string;
  value: string;
  note?: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      className={
        "flex flex-col items-start min-w-0 gap-[2px] px-[12px] py-[10px] rounded-xl border text-left cursor-pointer " +
        (selected
          ? "border-primary bg-primary/5"
          : "border-border hover:bg-accent")
      }
    >
      <span className="w-full truncate text-[12px] text-muted-foreground">
        {label}
      </span>
      <span className="text-[18px] leading-[24px] font-medium tabular-nums">
        {value}
      </span>
      {note && (
        <span className="w-full truncate text-[12px] text-muted-foreground tabular-nums">
          {note}
        </span>
      )}
    </button>
  );
}
