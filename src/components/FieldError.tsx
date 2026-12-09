import type { FieldError as RHFFieldError } from "react-hook-form";

/** What's wrong with one field: its hint in red, last in its <label>. */
export default function FieldError({
  error,
}: {
  error?: RHFFieldError | string;
}) {
  const message = typeof error === "string" ? error : error?.message;
  if (!message) return null;
  return <p className="mt-[6px] text-[14px] text-destructive">{message}</p>;
}
