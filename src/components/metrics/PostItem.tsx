import dayjs from "dayjs";
import "dayjs/locale/es";
import "dayjs/locale/pt";
import { useTranslation } from "@/hooks/useTranslation";
import { useMediaUrl } from "@/queries/useStoredImage";
import type { PostWithMetrics } from "@/queries/useMetrics";
import {
  CHAT_TYPE_ICONS,
  chatTypeLabel,
  postImage,
  publicationKind,
} from "@/utils/chatTypes";
import { plainText } from "@/utils/markdown";
import { postMetrics } from "@/utils/metrics";
import MetricValues from "./MetricValues";

/**
 * A post in an account's list: its cover, its caption's first line (its date
 * without one), what it is, and its values as last read. Opens its chat.
 */
export default function PostItem({
  item,
  onOpen,
}: {
  item: PostWithMetrics;
  onOpen: () => void;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const { post, values } = item;
  const kind = publicationKind(post);
  const Icon = CHAT_TYPE_ICONS[kind];
  const cover = useMediaUrl(postImage(post), true);
  const caption = plainText(
    ((post.content as { text?: string }).text ?? "").split("\n")[0],
  );
  const date = dayjs(post.timestamp)
    .locale(currentLanguage)
    .format("D MMM, HH:mm");

  return (
    <div
      className="flex gap-[12px] px-[10px] py-[8px] rounded-xl cursor-pointer hover:bg-accent"
      onClick={onOpen}
    >
      <div className="w-[48px] h-[48px] shrink-0 rounded-[22%] overflow-hidden bg-accent border border-border flex items-center justify-center">
        {cover ? (
          <img src={cover} className="w-full h-full object-cover" alt="" />
        ) : (
          <Icon className="w-[20px] h-[20px] text-muted-foreground" />
        )}
      </div>
      <div className="flex flex-col min-w-0 grow gap-[2px]">
        <div className="truncate text-[15px] text-foreground">
          {caption || date}
        </div>
        <div className="flex items-center gap-[4px] text-[13px] text-muted-foreground">
          <Icon className="w-[13px] h-[13px] shrink-0" />
          <span className="truncate">
            {chatTypeLabel(kind, t)}
            {caption && ` · ${date}`}
          </span>
        </div>
        {values.size ? (
          <MetricValues
            metrics={postMetrics(post.service, post.content.kind)}
            values={values}
            posted={post.timestamp}
          />
        ) : (
          <span className="text-[12px] text-muted-foreground">
            {post.content.kind === "story"
              ? t("Métricas a las 23 horas de publicada")
              : t("Métricas a los 2 días de publicada")}
          </span>
        )}
      </div>
    </div>
  );
}
