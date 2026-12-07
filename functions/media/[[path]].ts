/**
 * Stored media, served from this app's domain: `/media/<path>?token=…` is
 * Storage's signed link `<VITE_SUPABASE_URL>/storage/v1/object/sign/media/<path>?token=…`,
 * fetched and passed on.
 *
 * For services that fetch media only from a domain they verified — TikTok,
 * publishing a post — when the app's domain is the verified one: the API's
 * dispatcher hands out this link (on its APP_URL) instead of Storage's. Only
 * signed links go through, so it serves nothing a dispatcher didn't sign.
 *
 * A Cloudflare Pages Function: Pages runs it beside the app, from this folder.
 */
type Context = {
  request: Request;
  env: { VITE_SUPABASE_URL: string };
};

export function onRequest({
  request,
  env,
}: Context): Promise<Response> | Response {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405 });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/media\//, "");

  // A dot segment, even encoded, would step out of the media bucket's sign
  // endpoint once the target URL is resolved.
  if (!url.searchParams.has("token") || /(^|\/)\.\.?(\/|$)|%2e/i.test(path)) {
    return new Response(null, { status: 404 });
  }

  const range = request.headers.get("range");

  return fetch(
    `${env.VITE_SUPABASE_URL}/storage/v1/object/sign/media/${path}${url.search}`,
    { method: request.method, headers: range ? { range } : {} },
  );
}
