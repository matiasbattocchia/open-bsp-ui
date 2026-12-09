import type { ReactNode } from "react";

/**
 * What went wrong with a whole form or page (a refused connection, a plan
 * that didn't change), or a warning as serious: at the text's size, in red.
 */
export default function FormError({ children }: { children: ReactNode }) {
  return <p className="text-[14px] text-destructive font-medium">{children}</p>;
}
