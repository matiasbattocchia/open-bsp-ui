import type { ReactNode } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import type { Direction, FilePart } from "@/supabase/client";
import type { TEMPLATE_MEDIA } from "@/utils/TemplateMedia";
import { TextMessage, sentHeader } from "./Message";
import { templateButtons } from "./SentInteractive";

/** Cards side by side, as tall as the tallest; the row scrolls sideways. */
export function CardRow({
  cards,
  className = "",
}: {
  cards: ReactNode[];
  className?: string;
}) {
  return (
    <div className={"flex gap-[6px] overflow-x-auto snap-x " + className}>
      {cards.map((card, place) => (
        <div
          key={place}
          className="w-[240px] shrink-0 snap-start flex flex-col first:*:grow rounded-md border border-border"
        >
          {card}
        </div>
      ))}
    </div>
  );
}

/**
 * A carousel's cards under its message, each as a message is shown: its
 * picture or video, its text and its buttons.
 */
export default function TemplateCards({
  cards,
  load,
  direction,
}: {
  cards: {
    file?: FilePart;
    header?: string | { type: keyof typeof TEMPLATE_MEDIA };
    /** In markdown. */
    body?: string;
    buttons?: { type: string; title: string; url?: string }[];
  }[];
  /** Download the media right away, or on a click. */
  load: boolean;
  direction: Direction;
}) {
  const { translate: t } = useTranslation();

  return (
    <CardRow
      className="w-[320px] max-w-full pt-[6px]"
      cards={cards.map(({ file, header, body, buttons }) => (
        <TextMessage
          {...sentHeader(file, header, load, t)}
          body={body ?? ""}
          buttons={templateButtons(buttons)}
          direction={direction}
          timeless
        />
      ))}
    />
  );
}
