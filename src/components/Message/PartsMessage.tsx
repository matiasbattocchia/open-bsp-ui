import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Image } from "antd";
import { FileText, ImageOff, Play } from "lucide-react";
import StatusIcon from "./StatusIcon";
import { Markdown } from "./Message";
import { bundleMedia, bundleText, type BundleMedium } from "./media";
import { fileSize } from "./DocumentMessage";
import { useStoredMedia, useStoredMediaUrls } from "@/queries/useStoredImage";
import { useTranslation } from "@/hooks/useTranslation";
import type {
  Direction,
  FilePart,
  OutgoingStatus,
  Part,
} from "@/supabase/client";

const WIDTH = 320;

/** A grid shows four tiles at most: the last says how many more there are. */
const MAX_TILES = 4;

type Visual = Extract<BundleMedium, { kind: "image" | "video" }>;
type Tile = Visual | Extract<BundleMedium, { kind: "missing" }>;

/**
 * A stored file's URL: an internal one is downloaded (once `load`), a link is
 * the service's and shown as it is.
 */
function useMediaUrl(uri: string | undefined, load: boolean) {
  const stored = useStoredMedia(uri, load);
  return uri?.startsWith("internal://") ? stored : uri;
}

/** Where each tile goes: one alone, two side by side, three under a wide one. */
function tileClass(count: number, index: number) {
  const wide = count === 1 || (count === 3 && index === 0);
  const height =
    count === 1 ? "h-[240px]" : count === 2 ? "h-[200px]" : "h-[159px]";
  return `${wide ? "col-span-2" : ""} ${height}`;
}

function GridTile({
  tile,
  url,
  more,
  onOpen,
  className,
}: {
  tile: Tile;
  url: string | undefined;
  more: number;
  onOpen: () => void;
  className: string;
}) {
  const { translate: t } = useTranslation();

  return (
    <div
      className={
        "relative overflow-hidden rounded-md bg-black/10 dark:bg-white/10 flex items-center justify-center " +
        className +
        (url ? " cursor-pointer" : "")
      }
      onClick={url ? onOpen : undefined}
    >
      {tile.kind === "missing" && (
        <div className="flex flex-col items-center gap-1 text-[12px] text-muted-foreground">
          <ImageOff className="w-[20px] h-[20px]" />
          {t("No disponible")}
        </div>
      )}
      {tile.kind === "image" && url && (
        <img
          src={url}
          alt={tile.part.text ?? ""}
          className="w-full h-full object-cover"
        />
      )}
      {tile.kind === "video" && url && (
        <>
          <video
            src={url}
            muted
            preload="metadata"
            className="w-full h-full object-cover"
          />
          <div className="absolute rounded-full bg-[rgba(11,20,26,.35)] p-[10px] text-white">
            <Play className="w-[20px] h-[20px] fill-white" />
          </div>
        </>
      )}
      {more > 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white text-[26px]">
          +{more}
        </div>
      )}
    </div>
  );
}

/** A file that is not a photo or a video: its name, downloaded on a click. */
function FileRow({ part }: { part: FilePart }) {
  const { translate: t } = useTranslation();
  const [requested, setRequested] = useState(false);
  const url = useMediaUrl(part.file.uri, requested);

  useEffect(() => {
    if (!requested || !url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = part.file.name || "";
    a.target = "_blank";
    a.click();
    setRequested(false);
  }, [requested, url, part.file.name]);

  return (
    <div
      className="flex items-center gap-2 rounded-md bg-black/5 dark:bg-white/10 px-[8px] py-[6px] mt-[3px] cursor-pointer"
      onClick={() => setRequested(true)}
    >
      <FileText className="w-[20px] h-[20px] shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <div className="truncate text-[14px]">
          {part.file.name || t("Documento")}
        </div>
        {part.file.size !== undefined && (
          <div className="text-[12px] text-muted-foreground">
            {fileSize(part.file.size)}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Several media in one message: a contact's Instagram attachments, or a
 * carousel the account posted. The photos and videos in a grid that opens as
 * a gallery, any other file below it, then the words and each medium's
 * description.
 */
export default function PartsMessage({
  content,
  timestamp,
  status,
  direction,
  load: loadByDefault,
}: {
  content: { text?: string; parts: Part[] };
  timestamp: string;
  status?: OutgoingStatus;
  direction: Direction;
  /** Download the media right away (a recent message), or on a click. */
  load: boolean;
}) {
  const { translate: t } = useTranslation();
  const [load, setLoad] = useState(loadByDefault);
  const [gallery, setGallery] = useState<number>();
  const [showDescriptions, setShowDescriptions] = useState(false);

  const media = bundleMedia(content.parts);
  const tiles = media.filter((m): m is Tile => m.kind !== "file");
  const visuals = tiles.filter((m): m is Visual => m.kind !== "missing");
  const files = media.flatMap((m) => (m.kind === "file" ? [m.part] : []));
  const text = bundleText(content);

  // Each medium's description, numbered as its tile.
  const descriptions = tiles.flatMap((tile, index) => {
    if (tile.kind === "missing") return [];
    const description = tile.part.artifacts?.find(
      (a) => a.type === "text" && a.kind === "description",
    );
    return description?.type === "text" && description.text
      ? [`${index + 1}. ${description.text}`]
      : [];
  });

  const urls = useStoredMediaUrls(
    visuals.map((visual) => visual.part.file.uri),
    load,
  );
  const urlOf = (tile: Tile) =>
    tile.kind === "missing" ? undefined : urls[visuals.indexOf(tile)];

  const shown = tiles.slice(0, MAX_TILES);
  const size = visuals.reduce((sum, v) => sum + (v.part.file.size ?? 0), 0);

  return (
    <div style={{ width: WIDTH }}>
      {tiles.length > 0 && (
        <div className="relative grid grid-cols-2 gap-[2px]">
          {shown.map((tile, index) => (
            <GridTile
              key={index}
              tile={tile}
              url={urlOf(tile)}
              more={index === MAX_TILES - 1 ? tiles.length - MAX_TILES : 0}
              className={tileClass(shown.length, index)}
              onOpen={() => {
                if (tile.kind !== "missing") {
                  setGallery(visuals.indexOf(tile));
                }
              }}
            />
          ))}

          {/* One download for the whole grid, as an older photo has. */}
          {!load && visuals.length > 0 && (
            <button
              type="button"
              className="absolute inset-0 m-auto h-[44px] w-fit pl-[13px] pr-[18px] rounded-full flex items-center text-white bg-[rgba(11,20,26,.35)] text-[13px] cursor-pointer"
              onClick={() => setLoad(true)}
            >
              <svg className="w-[24px] h-[24px]">
                <use href="/icons.svg#image-download" />
              </svg>
              {size > 0 && <span className="ml-[5px]">{fileSize(size)}</span>}
            </button>
          )}
        </div>
      )}

      {/* Rendered only while open: every item a URL the grid already has. */}
      {gallery !== undefined && (
        <Gallery
          visuals={visuals}
          urls={urls}
          current={gallery}
          onClose={() => setGallery(undefined)}
          onChange={setGallery}
        />
      )}

      {files.map((part, index) => (
        <FileRow key={index} part={part} />
      ))}

      {text && (
        <div className="pl-[6px] pt-[6px] pb-[5px] pr-[4px]">
          <Markdown content={text} direction={direction} />
        </div>
      )}

      {descriptions.length > 0 && (
        <div
          className={
            "pl-[6px] pb-[5px] pr-[4px] text-muted-foreground" +
            (text ? "" : " pt-[6px]")
          }
        >
          {showDescriptions && (
            <Markdown
              content={descriptions.join("\n\n")}
              direction={direction}
            />
          )}
          <div
            className="text-primary cursor-pointer"
            onClick={() => setShowDescriptions(!showDescriptions)}
          >
            {showDescriptions
              ? t("ocultar descripciones...")
              : t("ver descripciones...")}
          </div>
        </div>
      )}

      {/* A line of its own when nothing under the grid leaves room for it. */}
      {!text && !descriptions.length && <div className="h-[18px]" />}

      <div className="text-[11px] text-muted-foreground absolute bottom-[0px] right-[7px] flex items-center">
        {dayjs(timestamp).format("HH:mm")}
        {direction === "outgoing" && !!status && <StatusIcon {...status} />}
      </div>
    </div>
  );
}

/** The bundle's photos and videos one at a time, to page through. */
function Gallery({
  visuals,
  urls,
  current,
  onClose,
  onChange,
}: {
  visuals: Visual[];
  urls: (string | undefined)[];
  current: number;
  onClose: () => void;
  onChange: (current: number) => void;
}) {
  return (
    <Image.PreviewGroup
      items={urls.map((url, index) => ({
        src: url ?? "",
        alt: visuals[index].part.text ?? "",
      }))}
      preview={{
        open: true,
        current,
        onChange: (next) => onChange(next),
        onOpenChange: (open) => {
          if (!open) onClose();
        },
        imageRender: (original, info) =>
          visuals[info.current]?.kind === "video" ? (
            <video
              src={urls[info.current]}
              controls
              autoPlay
              className="max-w-[90vw] max-h-[85vh]"
            />
          ) : (
            original
          ),
      }}
    />
  );
}
