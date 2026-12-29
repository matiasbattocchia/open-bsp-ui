import dayjs from "dayjs";
import type { OutgoingStatus } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useMark } from "./MessageContext";
import StatusIcon from "./StatusIcon";

/** A bubble's time, after what became of the message since ("edited 7:40"),
 * and how far one of ours got: `status` is an outgoing message's. */
export default function MessageTime({
  timestamp,
  status,
}: {
  timestamp?: string;
  status?: OutgoingStatus | null;
}) {
  const mark = useMark();
  const { currentLanguage } = useTranslation();

  return (
    <>
      <span
        title={
          mark &&
          `${mark.word} ${dayjs(mark.at).locale(currentLanguage).format("lll")}`
        }
      >
        {mark && `${mark.word} `}
        {dayjs(timestamp).format("HH:mm")}
      </span>
      {!!status && <StatusIcon {...status} />}
    </>
  );
}
