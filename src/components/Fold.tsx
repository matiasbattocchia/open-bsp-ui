import { type ReactNode, useState } from "react";

/** What few need in a form or a page, folded under a link until asked for. */
export default function Fold({
  label,
  openLabel = label,
  children,
}: {
  label: string;
  /** What the link says while it is open. */
  openLabel?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="link self-start text-left"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? openLabel : label}
      </button>

      {open && children}
    </>
  );
}
