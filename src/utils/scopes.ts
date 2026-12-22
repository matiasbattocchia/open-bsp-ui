import type {
  InstagramOrganizationAddressExtra,
  OrganizationAddressRow,
  TikTokOrganizationAddressExtra,
} from "@/supabase/client";

type Translate = (s: string) => string;

type ScopesExtra =
  | InstagramOrganizationAddressExtra
  | TikTokOrganizationAddressExtra;

/**
 * What a permission lets OpenBSP do, as the account's page names it. Several
 * of a service's permissions can do one thing (TikTok's profile takes four);
 * one this doesn't know goes by its name.
 */
function feature(scope: string, t: Translate): string {
  switch (scope) {
    case "instagram_business_basic":
    case "user.info.basic":
    case "user.info.username":
    case "user.info.profile":
    case "user.account.type":
      return t("Perfil");
    case "instagram_business_manage_messages":
      return t("Mensajes directos");
    case "instagram_business_manage_comments":
    case "comment.list":
      return t("Comentarios");
    case "comment.list.manage":
      return t("Responder comentarios");
    case "instagram_business_content_publish":
    case "video.publish":
    case "video.upload":
      return t("Publicar");
    case "instagram_business_manage_insights":
    case "user.info.stats":
    case "user.insights":
    case "video.insights":
      return t("Métricas");
    case "video.list":
      return t("Publicaciones");
    case "biz.spark.auth":
      return "Spark Ads";
    case "discovery.search.words":
      return t("Búsquedas");
    default:
      return scope;
  }
}

/** What the permissions let OpenBSP do, each thing once. */
export function features(scopes: string[], t: Translate): string[] {
  return [...new Set(scopes.map((scope) => feature(scope, t)))];
}

/**
 * The permissions OpenBSP asks for now and did not ask the account for when
 * it connected: a feature added since, which connecting again grants. None for
 * an account that isn't connected: connecting it asks for everything.
 */
export function newScopes(row: OrganizationAddressRow): string[] {
  if (row.status !== "connected") return [];
  return (row.extra as ScopesExtra | null)?.new_scopes ?? [];
}

/**
 * The permissions the account was asked for and declined: what it chose, so
 * nothing asks for them again. None known for an account connected before
 * what it was asked for was kept.
 */
export function declinedScopes(row: OrganizationAddressRow): string[] {
  const extra = row.extra as ScopesExtra | null;
  const granted = extra?.scopes ?? [];
  return (extra?.requested_scopes ?? []).filter(
    (scope) => !granted.includes(scope),
  );
}
