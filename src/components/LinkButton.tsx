import { Link } from "@tanstack/react-router";
import { type ReactNode } from "react";

interface LinkButtonProps {
  to: string;
  title: string;
  children: ReactNode;
  isActive?: boolean;
  className?: string; // For margin tops etc
  solid?: boolean; // The page's main action
}

export function LinkButton({
  to,
  title,
  children,
  isActive,
  className = "",
  solid,
}: LinkButtonProps) {
  className = className + (isActive ? " bg-muted" : "");

  return (
    <Link to={to} hash={(prevHash) => prevHash!} title={title}>
      <div
        className={
          "p-[8px] rounded-full " +
          (solid
            ? "bg-primary text-primary-foreground hover:bg-primary/90 "
            : "hover:bg-muted ") +
          className
        }
      >
        {children}
      </div>
    </Link>
  );
}
