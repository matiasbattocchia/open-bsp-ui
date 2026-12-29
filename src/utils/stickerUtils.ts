/** A Lottie animation, as far as we read it. */
type Layer = { ty?: number };
export type Animation = {
  layers: Layer[];
  assets?: { p?: string; layers?: Layer[] }[];
  fonts?: unknown;
};

// The most an animation unpacks to: theirs are under 2 MB, and the file is a
// stranger's.
const MAX_BYTES = 8 * 1024 * 1024;

// Layers that draw a picture, a text or a sound: a sticker is shapes alone,
// and these would load what they name from anywhere.
const LOADING_LAYERS = [2, 5, 6];

async function unpack(
  bytes: Uint8Array<ArrayBuffer>,
  format: CompressionFormat,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream(format))
    .getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("The sticker's animation is too large.");
    }
    chunks.push(value);
  }

  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** The animation in a zip, found through the zip's own list of its files. */
async function animationInZip(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const view = new DataView(bytes.buffer);

  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("The sticker's file is cut short.");

  let entry = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    const nameLength = view.getUint16(entry + 28, true);
    const name = new TextDecoder().decode(
      bytes.subarray(entry + 46, entry + 46 + nameLength),
    );

    if (name.endsWith("animation.json")) {
      const method = view.getUint16(entry + 10, true);
      const size = view.getUint32(entry + 20, true);
      const file = view.getUint32(entry + 42, true);
      const start =
        file +
        30 +
        view.getUint16(file + 26, true) +
        view.getUint16(file + 28, true);
      const data = bytes.slice(start, start + size);
      return method === 0 ? data : unpack(data, "deflate-raw");
    }

    entry +=
      46 +
      nameLength +
      view.getUint16(entry + 30, true) +
      view.getUint16(entry + 32, true);
  }

  throw new Error("The sticker's file has no animation.");
}

/**
 * The animation a sticker's file holds: Telegram's is gzipped (.tgs),
 * WhatsApp's in a zip (.was). Without what would load anything else.
 */
export async function stickerAnimation(blob: Blob): Promise<Animation> {
  const packed = new Uint8Array(await blob.arrayBuffer());
  const bytes =
    packed[0] === 0x1f && packed[1] === 0x8b
      ? await unpack(packed, "gzip")
      : packed[0] === 0x50 && packed[1] === 0x4b
        ? await animationInZip(packed)
        : packed;

  const animation = JSON.parse(new TextDecoder().decode(bytes)) as Animation;
  const drawn = (layers: Layer[]) =>
    layers.filter((layer) => !LOADING_LAYERS.includes(layer.ty ?? -1));

  return {
    ...animation,
    fonts: undefined,
    layers: drawn(animation.layers),
    assets: animation.assets
      ?.filter((asset) => asset.p === undefined)
      .map((asset) =>
        asset.layers ? { ...asset, layers: drawn(asset.layers) } : asset,
      ),
  };
}
