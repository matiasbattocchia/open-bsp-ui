import type { ReactNode } from "react";
import Avatar from "./Avatar";
import WarningBadge from "./WarningBadge";
import { useMediaUrl } from "@/queries/useStoredImage";
import { accountPicture } from "@/queries/useOrganizationsAddresses";
import type { OrganizationAddressRow } from "@/supabase/types/database_types";

/**
 * A connected account as a list shows it: its own picture, the service's icon
 * while it has none, with the warning badge when the service broke it.
 */
export default function AccountAvatar({
  row,
  icon,
  warning,
}: {
  row: OrganizationAddressRow;
  icon: ReactNode;
  warning: boolean;
}) {
  const picture = useMediaUrl(accountPicture(row), true);

  if (!picture) {
    return (
      <div className="p-[8px]">
        <WarningBadge show={warning}>{icon}</WarningBadge>
      </div>
    );
  }

  return (
    <WarningBadge show={warning}>
      <Avatar
        src={picture}
        fallback={icon}
        size={40}
        className="border border-border"
      />
    </WarningBadge>
  );
}

/** An account's own picture, large, atop its page; nothing while it has none. */
export function AccountPicture({ row }: { row: OrganizationAddressRow }) {
  const picture = useMediaUrl(accountPicture(row), true);

  if (!picture) return null;

  return (
    <div className="flex justify-center mb-[12px]">
      <Avatar
        src={picture}
        size={96}
        className="border border-border bg-accent"
      />
    </div>
  );
}
