import dayjs from "dayjs";
import { User } from "lucide-react";
import Avatar from "../Avatar";
import StatusIcon from "./StatusIcon";
import { sharedContactName } from "./media";
import { formatPhoneNumber, nameInitials } from "@/utils/FormatUtils";
import { useTranslation } from "@/hooks/useTranslation";
import type { Direction, OutgoingStatus } from "@/supabase/client";
import type { Contact } from "@/supabase/types/whatsapp_webhook_message_types";

/** The contact cards someone shared: each one's name and phone numbers. */
export default function ContactsMessage({
  contacts,
  timestamp,
  status,
  direction,
}: {
  contacts: Contact[];
  timestamp: string;
  status?: OutgoingStatus;
  direction: Direction;
}) {
  const { translate: t } = useTranslation();

  return (
    <div className="w-[280px]">
      {contacts.map((contact, index) => {
        const name = sharedContactName(contact);
        return (
          <div
            key={index}
            className={
              "flex items-center gap-3 px-[6px] py-[8px]" +
              (index > 0 ? " border-t border-border" : "")
            }
          >
            <Avatar
              fallback={
                name ? (
                  nameInitials(name)
                ) : (
                  <User className="w-[20px] h-[20px]" />
                )
              }
              size={40}
              className="shrink-0 bg-black/10 dark:bg-white/10 text-muted-foreground"
            />
            <div className="min-w-0">
              <div className="text-[15px] font-medium">
                {name || t("Contacto")}
              </div>
              {contact.phones?.map((phone, i) => (
                <div key={i} className="text-[13px] text-muted-foreground">
                  {phone.wa_id ? formatPhoneNumber(phone.wa_id) : phone.phone}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {/* A line of its own for the time. */}
      <div className="h-[14px]" />
      <div className="text-[11px] text-muted-foreground absolute bottom-[0px] right-[7px] flex items-center">
        {dayjs(timestamp).format("HH:mm")}
        {direction === "outgoing" && !!status && <StatusIcon {...status} />}
      </div>
    </div>
  );
}
