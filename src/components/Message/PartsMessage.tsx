import { useEffect, useState } from "react";
import { Image } from "antd";
import { FileText, ImageOff, Play } from "lucide-react";
import MessageTime from "./MessageTime";
import { Markdown } from "./Message";
import { bundleMedia, bundleText, type BundleMedium } from "./media";
import { fileSize } from "./DocumentMessage";
import {
  isStored,
  useMediaUrl,
  useStoredMediaUrls,
} from "@/queries/useStoredImage";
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
  // A link whose file is gone, or never was one.
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const broken = !!url && url === brokenUrl;
  const shown = url && !broken;

  return (
    <div
      className={
        "relative overflow-hidden rounded-md bg-black/10 dark:bg-white/10 flex items-center justify-center " +
        className +
        (shown ? " cursor-pointer" : "")
      }
      onClick={shown ? onOpen : undefined}
    >
      {(tile.kind === "missing" || broken) && (
        <div className="flex flex-col items-center gap-1 text-[12px] text-muted-foreground">
          <ImageOff className="w-[20px] h-[20px]" />
          {t("No disponible")}
        </div>
      )}
      {tile.kind === "image" && shown && (
        <img
          src={url}
          alt={tile.part.text ?? ""}
          className="w-full h-full object-cover"
          onError={() => setBrokenUrl(url)}
        />
      )}
      {tile.kind === "video" && shown && (
        <>
          <video
            src={url}
            muted
            preload="metadata"
            className="w-full h-full object-cover"
            onError={() => setBrokenUrl(url)}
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
 * A message's media: the photos and videos in a grid that opens as a gallery,
 * any other file below it.
 */
export function PartsMedia({
  parts,
  load: loadByDefault,
}: {
  parts: Part[];
  /** Download the media right away (a recent message), or on a click. */
  load: boolean;
}) {
  const [clicked, setClicked] = useState(false);
  const [gallery, setGallery] = useState<number>();

  const media = bundleMedia(parts);
  const tiles = media.filter((m): m is Tile => m.kind !== "file");
  const visuals = tiles.filter((m): m is Visual => m.kind !== "missing");
  const files = media.flatMap((m) => (m.kind === "file" ? [m.part] : []));

  // A link has nothing to download: the browser shows it.
  const load =
    loadByDefault ||
    clicked ||
    !visuals.some((visual) => isStored(visual.part.file.uri));

  const urls = useStoredMediaUrls(
    visuals.map((visual) => visual.part.file.uri),
    load,
  );
  const urlOf = (tile: Tile) =>
    tile.kind === "missing" ? undefined : urls[visuals.indexOf(tile)];

  const shown = tiles.slice(0, MAX_TILES);
  const size = visuals.reduce((sum, v) => sum + (v.part.file.size ?? 0), 0);

  return (
    <div style={{ width: WIDTH, maxWidth: "100%" }}>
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
              onClick={() => setClicked(true)}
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
    </div>
  );
}

/**
 * Several media in one message: a contact's Instagram attachments, or a
 * carousel the account posted. The media, then the words and each medium's
 * description.
 */
export default function PartsMessage({
  content,
  timestamp,
  status,
  direction,
  load,
}: {
  content: { text?: string; parts: Part[] };
  timestamp: string;
  status?: OutgoingStatus;
  direction: Direction;
  /** Download the media right away (a recent message), or on a click. */
  load: boolean;
}) {
  const { translate: t } = useTranslation();
  const [showDescriptions, setShowDescriptions] = useState(false);

  const text = bundleText(content);

  // Each medium's description, numbered as its tile.
  const descriptions = bundleMedia(content.parts)
    .filter((m) => m.kind !== "file")
    .flatMap((medium, index) => {
      if (medium.kind === "missing") return [];
      const description = medium.part.artifacts?.find(
        (a) => a.type === "text" && a.kind === "description",
      );
      return description?.type === "text" && description.text
        ? [`${index + 1}. ${description.text}`]
        : [];
    });

  return (
    <div style={{ width: WIDTH, maxWidth: "100%" }}>
      <PartsMedia parts={content.parts} load={load} />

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
        <MessageTime
          timestamp={timestamp}
          status={direction === "outgoing" ? status : undefined}
        />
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
