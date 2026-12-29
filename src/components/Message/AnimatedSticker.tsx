import { useEffect, useRef, useState } from "react";
import type { AnimationItem } from "lottie-web";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { useTranslation } from "@/hooks/useTranslation";
import { stickerAnimation } from "@/utils/stickerUtils";

/** A sticker that isn't an image (see isAnimatedSticker): a video, or a
 * drawing that moves, played by a library fetched with the first one. */
export default function AnimatedSticker({
  blob,
  mime,
}: {
  blob: Blob;
  mime: string;
}) {
  return mime.startsWith("video/") ? (
    <VideoSticker blob={blob} />
  ) : (
    <DrawnSticker blob={blob} />
  );
}

function VideoSticker({ blob }: { blob: Blob }) {
  const url = useObjectUrl(blob);

  return (
    <video
      src={url}
      autoPlay
      loop
      muted
      playsInline
      className="w-full h-full object-contain"
    />
  );
}

function DrawnSticker({ blob }: { blob: Blob }) {
  const { translate: t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    let animation: AnimationItem | undefined;

    Promise.all([
      import("lottie-web/build/player/lottie_light"),
      stickerAnimation(blob),
    ])
      .then(([{ default: lottie }, animationData]) => {
        if (gone || !container.current) return;
        animation = lottie.loadAnimation({
          container: container.current,
          renderer: "svg",
          loop: true,
          autoplay: true,
          animationData,
        });
      })
      .catch((error) => {
        console.error(error);
        if (!gone) setFailed(true);
      });

    return () => {
      gone = true;
      animation?.destroy();
    };
  }, [blob]);

  if (failed) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted-foreground">
        {t("Pegatina")}
      </div>
    );
  }

  return <div ref={container} className="w-full h-full" />;
}
