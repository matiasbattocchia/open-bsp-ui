import { UserRound } from "lucide-react";
import Avatar from "./Avatar";
import ServiceIcon from "./ServiceIcon";
import { useSeen } from "@/hooks/useSeen";
import { useMediaUrl } from "@/queries/useStoredImage";
import {
  contactPicture,
  contactUsername,
} from "@/queries/useContactsAddresses";
import { contactName, type ContactAddressRow } from "@/supabase/client";
import { nameInitials } from "@/utils/FormatUtils";

/** The initials a contact shows without a picture: their name's, else their
 * username's, "?" with neither. */
function contactInitials(row: ContactAddressRow) {
  return nameInitials(
    contactName(row.extra) || contactUsername(row)?.slice(1) || "?",
  );
}

/** The service's icon at an avatar's bottom right. */
function Badge({ service, size }: { service: string; size: "list" | "page" }) {
  return size === "list" ? (
    <div className="absolute -bottom-[1px] -right-[1px] rounded-full bg-surface p-[1px] leading-none">
      <ServiceIcon service={service} size={14} />
    </div>
  ) : (
    <div className="absolute bottom-[2px] right-[2px] rounded-full bg-surface p-[3px] leading-none">
      <ServiceIcon service={service} size={24} />
    </div>
  );
}

/** A contact with a picture, downloaded once it is on screen. */
function ListPicture({ row, uri }: { row: ContactAddressRow; uri: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const picture = useMediaUrl(uri, seen);

  return (
    <div ref={ref} className="relative">
      <Avatar
        src={picture}
        fallback={contactInitials(row)}
        size={40}
        className="bg-accent text-accent-foreground border border-border text-[14px]"
      />
      <Badge service={row.service} size="list" />
    </div>
  );
}

/**
 * A contact as a list shows them, as an account is shown: their picture or
 * initials, the service's icon at the bottom right. Most have no picture (a
 * WhatsApp number shows none): those watch nothing on screen.
 */
export default function ContactAvatar({ row }: { row: ContactAddressRow }) {
  const uri = contactPicture(row);
  if (uri) return <ListPicture row={row} uri={uri} />;

  return (
    <div className="relative">
      <Avatar
        fallback={contactInitials(row)}
        size={40}
        className="bg-accent text-accent-foreground border border-border text-[14px]"
      />
      <Badge service={row.service} size="list" />
    </div>
  );
}

/** A contact large, atop their page. */
export function ContactPicture({ row }: { row: ContactAddressRow }) {
  const picture = useMediaUrl(contactPicture(row), true);

  return (
    <div className="flex justify-center mb-[12px]">
      <div className="relative">
        <Avatar
          src={picture}
          fallback={contactInitials(row)}
          size={96}
          className="bg-accent text-accent-foreground border border-border text-[32px]"
        />
        <Badge service={row.service} size="page" />
      </div>
    </div>
  );
}

/** A person's picture, downloaded once it is on screen (at once, large). */
function PersonPicture({
  name,
  uri,
  size,
  className,
}: {
  name: string;
  uri: string;
  size: 40 | 96;
  className: string;
}) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const picture = useMediaUrl(uri, size === 96 || seen);

  return (
    <div ref={ref}>
      <Avatar
        src={picture}
        fallback={nameInitials(name || "?")}
        size={size}
        className={className}
      />
    </div>
  );
}

/**
 * A contact, a person or an entity the members keep: the picture of one of
 * their addresses (`row`), else their initials.
 */
export function PersonAvatar({
  name,
  row,
  size = 40,
}: {
  name: string;
  row?: ContactAddressRow;
  size?: 40 | 96;
}) {
  const uri = contactPicture(row);
  // A name being written shows as it goes; none yet, a person's outline.
  const initials = nameInitials(name.trim().replace(/\s+/g, " "));
  const className =
    "bg-primary/10 text-primary border border-border " +
    (size === 96 ? "text-[32px]" : "text-[14px]");

  return (
    <div className={size === 96 ? "flex justify-center mb-[12px]" : ""}>
      {uri ? (
        <PersonPicture
          name={name}
          uri={uri}
          size={size}
          className={className}
        />
      ) : (
        <Avatar
          fallback={
            initials || (
              <UserRound
                className={
                  size === 96 ? "w-[40px] h-[40px]" : "w-[18px] h-[18px]"
                }
              />
            )
          }
          size={size}
          className={className}
        />
      )}
    </div>
  );
}
