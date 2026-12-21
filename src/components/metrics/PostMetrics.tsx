import { useTranslation } from "@/hooks/useTranslation";
import { useAccountsByKey } from "@/components/AccountFilter";
import { accountKey } from "@/hooks/useChatRows";
import { usePostMetrics } from "@/queries/useMetrics";
import type { MessageRow } from "@/supabase/client";
import { postMetrics, readsMetrics } from "@/utils/metrics";
import MetricValues from "./MetricValues";

/**
 * A published post's values, atop it in its publication, once its account's
 * metrics are read: when they come until the first read (2 days after it went
 * out, a story's at 23 hours, as the metrics crons read them).
 */
export default function PostMetrics({ post }: { post: MessageRow }) {
  const { translate: t } = useTranslation();
  const account = useAccountsByKey().get(
    accountKey({
      service: post.service,
      organization_address: post.organization_address,
    }),
  );
  const shown = !!post.external_id && !!account && readsMetrics(account);
  const { data: values } = usePostMetrics(
    shown ? post.conversation_id : undefined,
  );

  if (!shown || !values) return null;

  const kind = post.content.kind;

  return (
    <div className="px-[6px] pb-[5px]">
      {values.size ? (
        <MetricValues
          metrics={postMetrics(post.service, kind)}
          values={values}
          posted={post.timestamp}
        />
      ) : (
        <span className="text-[12px] text-muted-foreground">
          {kind === "story"
            ? t("Métricas a las 23 horas de publicada")
            : t("Métricas a los 2 días de publicada")}
        </span>
      )}
    </div>
  );
}
