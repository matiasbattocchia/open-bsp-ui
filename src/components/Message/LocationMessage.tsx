import dayjs from "dayjs";
import { ExternalLink, MapPin } from "lucide-react";
import StatusIcon from "./StatusIcon";
import { locationUrl } from "./media";
import { useTranslation } from "@/hooks/useTranslation";
import type { Direction, OutgoingStatus } from "@/supabase/client";
import type { Location } from "@/supabase/types/whatsapp_webhook_message_types";

/** A shared location: its name and address, or its coordinates, and a link
 * to it on a map. */
export default function LocationMessage({
  location,
  timestamp,
  status,
  direction,
}: {
  location: Location;
  timestamp: string;
  status?: OutgoingStatus;
  direction: Direction;
}) {
  const { translate: t } = useTranslation();

  return (
    <div className="w-[280px]">
      <div className="flex items-center gap-3 px-[6px] py-[8px]">
        <div className="w-[40px] h-[40px] shrink-0 rounded-full flex items-center justify-center bg-black/10 dark:bg-white/10 text-muted-foreground">
          <MapPin className="w-[20px] h-[20px]" />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-medium">
            {location.name || t("Ubicación")}
          </div>
          {/* A dropped pin has neither name nor address. */}
          <div className="text-[13px] text-muted-foreground">
            {location.address || `${location.latitude}, ${location.longitude}`}
          </div>
        </div>
      </div>

      <a
        href={locationUrl(location)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 px-[6px] pt-[3px] pb-[5px] text-[13px] text-primary hover:underline w-fit"
      >
        <ExternalLink className="w-[14px] h-[14px]" />
        {t("Ver en el mapa")}
      </a>

      <div className="text-[11px] text-muted-foreground absolute bottom-[0px] right-[7px] flex items-center">
        {dayjs(timestamp).format("HH:mm")}
        {direction === "outgoing" && !!status && <StatusIcon {...status} />}
      </div>
    </div>
  );
}
