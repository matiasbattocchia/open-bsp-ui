import { TriangleAlert } from "lucide-react";
import Avatar from "./Avatar";
import ServiceIcon from "./ServiceIcon";
import { accountName } from "./ConnectionIssue";
import { useMediaUrl } from "@/queries/useStoredImage";
import { accountPicture } from "@/queries/useOrganizationsAddresses";
import type {
  InstagramOrganizationAddressExtra,
  OrganizationAddressRow,
  TikTokOrganizationAddressExtra,
} from "@/supabase/client";
import { nameInitials } from "@/utils/FormatUtils";

/**
 * The initials an account shows without a picture: its name's, an Instagram
 * or TikTok username's without one, "?" with neither. WhatsApp gives no
 * picture for a number, so most show these.
 */
function accountInitials(row: OrganizationAddressRow) {
  const username =
    row.service === "instagram" || row.service === "tiktok"
      ? (
          row.extra as
            | InstagramOrganizationAddressExtra
            | TikTokOrganizationAddressExtra
            | null
        )?.username
      : undefined;
  return nameInitials(accountName(row) || username || "?");
}

/**
 * A connected account as a list shows it, as a conversation shows its
 * contact: its picture or initials, the service's icon at the bottom right —
 * the warning sign in its place when the service broke it.
 */
export default function AccountAvatar({
  row,
  warning,
}: {
  row: OrganizationAddressRow;
  warning: boolean;
}) {
  const picture = useMediaUrl(accountPicture(row), true);

  return (
    <div className="relative">
      <Avatar
        src={picture}
        fallback={accountInitials(row)}
        size={40}
        className="bg-accent text-accent-foreground border border-border text-[14px]"
      />
      <div className="absolute -bottom-[1px] -right-[1px] rounded-full bg-background p-[1px] leading-none">
        {warning ? (
          <TriangleAlert className="w-[14px] h-[14px] text-amber-500" />
        ) : (
          <ServiceIcon service={row.service} size={14} />
        )}
      </div>
    </div>
  );
}

/** An account large, atop its page: as a list shows it, its issue apart. */
export function AccountPicture({ row }: { row: OrganizationAddressRow }) {
  const picture = useMediaUrl(accountPicture(row), true);

  return (
    <div className="flex justify-center mb-[12px]">
      <div className="relative">
        <Avatar
          src={picture}
          fallback={accountInitials(row)}
          size={96}
          className="bg-accent text-accent-foreground border border-border text-[32px]"
        />
        <div className="absolute bottom-[2px] right-[2px] rounded-full bg-background p-[3px] leading-none">
          <ServiceIcon service={row.service} size={24} />
        </div>
      </div>
    </div>
  );
}
