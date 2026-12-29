import { useQuery } from "@tanstack/react-query";
import {
  type ConversationRow,
  type MessageRow,
  supabase,
} from "@/supabase/client";
import type { Database } from "@/supabase/db_types";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";
import { type MetricRow, lastRead } from "@/utils/metrics";

type Service = Database["public"]["Enums"]["service"];

/** An account whose metrics are asked for. */
export type MetricsAccount = { service: Service; address: string };

// The most rows PostgREST answers with at once.
const PAGE = 1000;
const DAY_MS = 86_400_000;
// A metric changes once a day at most: no need to ask again sooner.
const STALE_MS = 5 * 60_000;
// An account that just connected is read in the background, in seconds: while
// it has nothing, it is asked for again, for about a minute.
const FIRST_READ_MS = 5_000;
const FIRST_READ_TRIES = 12;
// Far more than one read of an account's audience (Instagram's cities, the
// most of its parts, are some fifty).
const AUDIENCE_ROWS = 600;
const POST_KINDS = ["post", "reel", "story"];

/**
 * Where a range of the last days starts: that many days before today, as the
 * services count days, in UTC.
 */
export function rangeStart(days: number): string {
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  return new Date(today - days * DAY_MS).toISOString();
}

type Page = PromiseLike<{
  data: MetricRow[] | null;
  error: { message: string } | null;
}>;

/** Every row a query matches, a page at a time. */
async function every(page: (from: number, to: number) => Page) {
  const rows: MetricRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

/** An account's values from a time on, each as last read. */
function newestMetrics(orgId: string, account: MetricsAccount, since: string) {
  return supabase.rpc("newest_metrics", {
    p_organization_id: orgId,
    p_service: account.service,
    p_address: account.address,
    p_since: since,
  });
}

/** When to ask again for what a first read may still be bringing. */
const untilRead =
  <T>(isEmpty: (data: T) => boolean) =>
  ({ state }: { state: { data?: T; dataUpdateCount: number } }) =>
    state.data !== undefined &&
    isEmpty(state.data) &&
    state.dataUpdateCount < FIRST_READ_TRIES
      ? FIRST_READ_MS
      : false;

const keyOf = (account: MetricsAccount | undefined) =>
  account && `${account.service}:${account.address}`;

/**
 * An account's values over its last days: each day's totals, its own totals
 * as read each day (followers, posts), and on TikTok when its audience was on,
 * hour by hour.
 */
export function useAccountMetrics(
  account: MetricsAccount | undefined,
  days: number,
) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const since = rangeStart(days);

  return useQuery({
    queryKey: queryKeys.metrics.account(orgId, keyOf(account), "days", since),
    queryFn: async () => {
      const [daily, totals, activity] = await Promise.all([
        every((from, to) =>
          newestMetrics(orgId!, account!, since)
            .is("conversation_id", null)
            .eq("period", "day")
            .is("dimension", null)
            .order("timestamp")
            .order("id")
            .range(from, to),
        ),
        every((from, to) =>
          newestMetrics(orgId!, account!, since)
            .is("conversation_id", null)
            .eq("period", "lifetime")
            .is("dimension", null)
            .order("timestamp")
            .order("id")
            .range(from, to),
        ),
        account!.service === "tiktok"
          ? every((from, to) =>
              newestMetrics(orgId!, account!, since)
                .is("conversation_id", null)
                .eq("metric", "audience_activity")
                .order("timestamp")
                .order("id")
                .range(from, to),
            )
          : Promise.resolve([]),
      ]);
      return { daily, totals, activity };
    },
    enabled: !!orgId && !!account,
    staleTime: STALE_MS,
    refetchInterval: untilRead(
      ({ daily, totals }) => !daily.length && !totals.length,
    ),
    placeholderData: (previous) => previous,
  });
}

/**
 * Who follows an account, as last read: each breakdown's parts (age, gender,
 * country, city), counts on Instagram, shares of 1 on TikTok.
 */
export function useAccountAudience(account: MetricsAccount | undefined) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.metrics.account(orgId, keyOf(account), "audience"),
    queryFn: async () => {
      const { data } = await supabase
        .from("metrics")
        .select()
        .eq("organization_id", orgId!)
        .eq("service", account!.service)
        .eq("organization_address", account!.address)
        .is("conversation_id", null)
        .eq("period", "lifetime")
        .not("dimension", "is", null)
        .order("timestamp", { ascending: false })
        .limit(AUDIENCE_ROWS)
        .throwOnError();

      // Each breakdown as its last read gave it.
      const last = new Map<string, string>();
      for (const row of data) {
        const key = `${row.metric}|${row.dimension}`;
        if (!last.has(key)) last.set(key, row.timestamp);
      }
      return data.filter(
        (row) => last.get(`${row.metric}|${row.dimension}`) === row.timestamp,
      );
    },
    enabled: !!orgId && !!account,
    staleTime: STALE_MS,
    refetchInterval: untilRead((rows) => !rows.length),
  });
}

export type PostWithMetrics = {
  post: MessageRow;
  publication: ConversationRow;
  /** Its values as last read, by metric; none before its first read. */
  values: Map<string, MetricRow>;
};

/** An account's posts that went out over its last days, newest first. */
export function useAccountPosts(
  account: MetricsAccount | undefined,
  days: number,
) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const since = rangeStart(days);

  return useQuery({
    queryKey: queryKeys.metrics.account(orgId, keyOf(account), "posts", since),
    queryFn: async (): Promise<PostWithMetrics[]> => {
      const [{ data: posts }, values] = await Promise.all([
        supabase
          .from("messages")
          .select("*, conversations!inner(*)")
          .eq("organization_id", orgId!)
          .eq("service", account!.service)
          .eq("organization_address", account!.address)
          .is("sender_address", null)
          .in("content->>kind", POST_KINDS)
          .eq("conversations.type", "publication")
          .not("conversations.external_id", "is", null)
          .gte("timestamp", since)
          .order("timestamp", { ascending: false })
          .throwOnError(),
        every((from, to) =>
          newestMetrics(orgId!, account!, since)
            .not("conversation_id", "is", null)
            .is("dimension", null)
            .order("timestamp")
            .order("id")
            .range(from, to),
        ),
      ]);

      const byPublication = new Map<string, MetricRow[]>();
      for (const row of values) {
        const rows = byPublication.get(row.conversation_id!) ?? [];
        rows.push(row);
        byPublication.set(row.conversation_id!, rows);
      }

      return posts.map(({ conversations, ...post }) => ({
        post: post as MessageRow,
        publication: conversations as ConversationRow,
        values: lastRead(byPublication.get(post.conversation_id) ?? []),
      }));
    },
    enabled: !!orgId && !!account,
    staleTime: STALE_MS,
    placeholderData: (previous) => previous,
  });
}

/** A publication's post values as last read, by metric. */
export function usePostMetrics(conversationId: string | undefined) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.metrics.post(orgId, conversationId),
    queryFn: async () => {
      const { data } = await supabase
        .from("metrics")
        .select()
        .eq("organization_id", orgId!)
        .eq("conversation_id", conversationId!)
        .is("dimension", null)
        .throwOnError();
      return lastRead(data);
    },
    enabled: !!orgId && !!conversationId,
    staleTime: STALE_MS,
  });
}

/**
 * An account's followers as last read, for the list of accounts: Instagram
 * reads them as a total, TikTok as the day's.
 */
export function useFollowers(
  account: MetricsAccount | undefined,
  metric: string | undefined,
) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.metrics.account(orgId, keyOf(account), metric!),
    queryFn: async () => {
      const { data } = await supabase
        .from("metrics")
        .select("value")
        .eq("organization_id", orgId!)
        .eq("service", account!.service)
        .eq("organization_address", account!.address)
        .is("conversation_id", null)
        .eq("metric", metric!)
        .is("dimension", null)
        .order("timestamp", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .throwOnError();
      return data[0] ? Number(data[0].value) : null;
    },
    enabled: !!orgId && !!account && !!metric,
    staleTime: STALE_MS,
    refetchInterval: untilRead((followers) => followers === null),
  });
}
