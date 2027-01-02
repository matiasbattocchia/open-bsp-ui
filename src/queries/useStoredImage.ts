import { useEffect, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { supabase } from "@/supabase/client";
import { queryKeys } from "./queryKeys";

const BASE_URI = "internal://media/";

/** Whether a file is stored here, and not a link of the service's. */
export const isStored = (uri: string) => uri.startsWith(BASE_URI);

async function download(uri: string): Promise<Blob> {
  const { data, error } = await supabase.storage
    .from("media")
    .download(uri.slice(BASE_URI.length));

  if (error) throw error;

  return data;
}

/**
 * A stored file (a post's cover, a bundle's photo or video) as a URL an
 * element shows: downloaded once, then kept. Undefined until it is there, and
 * when it can't be. With `enabled` false it is only what was downloaded
 * already.
 */
export function useStoredMedia(
  uri: string | undefined,
  enabled = true,
): string | undefined {
  const { data: blob } = useQuery({
    queryKey: queryKeys.media.file(uri),
    queryFn: () => download(uri!),
    enabled: enabled && !!uri?.startsWith(BASE_URI),
    staleTime: Infinity,
  });

  return useObjectUrl(blob);
}

/**
 * A stored file's URL: an internal one is downloaded (once `load`), a link is
 * the service's and shown as it is.
 */
export function useMediaUrl(
  uri: string | undefined,
  load: boolean,
): string | undefined {
  const stored = useStoredMedia(uri, load);
  return uri?.startsWith(BASE_URI) ? stored : uri;
}

/** A stored image (a post's cover), downloaded as soon as it is asked for. */
export function useStoredImage(uri: string | undefined): string | undefined {
  return useStoredMedia(uri);
}

// Outside the hook: react-query keeps what it returns while the downloads
// stay the same, which a function made each render would not let it.
const blobsOf = (results: { data?: Blob }[]) =>
  results.map((result) => result.data);

/**
 * Several files as URLs, in order, as useStoredMedia gives each (the same
 * downloads): a link (http, https) is the service's, and stands as it is.
 */
export function useStoredMediaUrls(
  uris: string[],
  enabled: boolean,
): (string | undefined)[] {
  const blobs = useQueries({
    queries: uris.map((uri) => ({
      queryKey: queryKeys.media.file(uri),
      queryFn: () => download(uri),
      enabled: enabled && uri.startsWith(BASE_URI),
      staleTime: Infinity,
    })),
    combine: blobsOf,
  });

  const [urls, setUrls] = useState<(string | undefined)[]>([]);

  useEffect(() => {
    const made = blobs.map((blob) => blob && URL.createObjectURL(blob));
    setUrls(made);

    return () => made.forEach((url) => url && URL.revokeObjectURL(url));
  }, [blobs]);

  return uris.map((uri, index) =>
    uri.startsWith(BASE_URI) ? urls[index] : uri,
  );
}
