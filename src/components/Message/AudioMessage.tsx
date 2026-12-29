import { useEffect, useState } from "react";
import MessageTime from "./MessageTime";
import { useMedia } from "@/hooks/useMedia";
import Avatar from "../Avatar";
// COMMENTED OUT: react-audio-visualize is not compatible with React 19
// import { AudioVisualizer } from "react-audio-visualize";
import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
import { nameInitials } from "@/utils/FormatUtils";
import {
  type MessageRow,
  type OutgoingStatus,
  isTeamChat,
  messageDirection,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
dayjs.extend(duration);

export default function AudioMessage({
  message,
  orgName,
  convName,
}: {
  message: MessageRow;
  orgName: string;
  convName: string;
}) {
  if (
    !(
      messageDirection(message) === "incoming" ||
      messageDirection(message) === "outgoing"
    )
  ) {
    throw new Error(`Message with id ${message.id} is not a BaseMessage.`);
  }

  // Which side the bubble lands on is viewer-relative; see messageDirection.
  const ownAgentId = useBoundStore((state) => state.chat.ownAgentId);
  const teamChat = useBoundStore((state) =>
    isTeamChat(state.chat.conversations.get(message.conversation_id)),
  );
  const direction = messageDirection(message, ownAgentId, teamChat);

  const content = message.content;
  if (content.type !== "file" || content.kind !== "audio") {
    throw new Error(`Message with id ${message.id} is not an audio message.`);
  }

  const { load, startLoad, cancelLoad } = useMedia(message);
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);
  const [paused, setPaused] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekTime, setSeekTime] = useState(0);

  useEffect(() => {
    // Start the upload right away.
    if (load.type === "upload" && load.status === "pending") {
      startLoad();
    }

    if (load.blob) {
      // TODO: initialize a zeroed audio blob as a placeholder - cabra 05/06/2024
      const audio = new Audio(URL.createObjectURL(load.blob));

      audio.ondurationchange = () => setDuration(audio.duration);
      audio.ontimeupdate = () => setTime(audio.currentTime);
      audio.onpause = () => setPaused(true);
      audio.onplay = () => setPaused(false);
      audio.onended = () => {
        audio.currentTime = 0;
        setTime(0);
      };

      setAudio(audio);
    }
  }, [load.blob]);

  return (
    <div className={"w-[320px]"}>
      {/* Audio player */}
      <div
        className={
          "py-[3px] flex items-center" +
          (direction === "incoming"
            ? " pl-[11px] pr-[7px]"
            : " pr-[11px] pl-[7px]")
        }
      >
        {/* Controls */}
        <div
          className={
            "grow flex items-center pb-[5px]" +
            (direction === "incoming" ? " mr-[11px]" : " ml-[11px]")
          }
        >
          {/* Load/Play/Pause button */}
          <button
            className="mr-[12px] -mt-[1px]"
            onClick={() => {
              if (load.status === "done") {
                if (audio && paused) {
                  void audio.play();
                }
                if (audio && !paused) {
                  audio.pause();
                }
              } else if (load.status === "loading") {
                cancelLoad();
              } else {
                startLoad();
              }
            }}
          >
            {(load.status === "pending" || load.status === "error") && (
              <svg
                className={
                  "w-[34px] h-[34px] text-gray-light transition" +
                  (load.type === "upload" ? " -scale-y-100" : "")
                }
              >
                <use href="/icons.svg#download" />
              </svg>
            )}
            {load.status === "loading" && (
              <svg className="w-[34px] h-[34px]">
                <use className="text-gray-light" href="/icons.svg#cancel" />
                <use className="text-gray-light spin" href="/icons.svg#spin" />
              </svg>
            )}
            {load.status === "done" && (
              <>
                {paused && (
                  <svg className="w-[34px] h-[34px]">
                    <use className="text-primary" href="/icons.svg#play" />
                  </svg>
                )}
                {!paused && (
                  <svg className="w-[34px] h-[34px]">
                    <use className="text-primary" href="/icons.svg#pause" />
                  </svg>
                )}
              </>
            )}
          </button>

          {/* Progress bar: its place is kept while there is no audio, for the
          time below it. */}
          <div className="relative px-[12px] min-w-[190px] min-h-[24px]">
            {audio && (
              <input
                className="left-[6px] h-full absolute cursor-pointer [&::-moz-range-thumb]:bg-primary [&::-webkit-slider-thumb]::bg-primary"
                type="range"
                min={0}
                max={duration}
                step={0.01}
                value={seekTime || time}
                onInput={(event) => {
                  setSeekTime(Number(event.currentTarget.value));
                }}
                onMouseUp={(event) => {
                  if (!audio) {
                    return;
                  }
                  audio.currentTime = Number(event.currentTarget.value);
                  setTime(Number(event.currentTarget.value));
                  setSeekTime(0);
                }}
              />
            )}
            {/* REPLACED: AudioVisualizer with simple progress bar for React 19 compatibility */}
            {load.blob && (
              <div className="relative w-[166px] h-[24px] bg-black/10 dark:bg-white/10 rounded-sm overflow-hidden">
                {/* Progress indicator */}
                <div
                  className="absolute top-0 left-0 h-full bg-primary transition-all duration-100"
                  style={{
                    width:
                      duration > 0
                        ? `${((seekTime || time) / duration) * 100}%`
                        : "0%",
                  }}
                />
                {/* Simple waveform-like bars */}
                <div className="absolute top-0 left-0 w-full h-full flex items-center justify-around px-1">
                  {Array.from({ length: 40 }).map((_, i) => (
                    <div
                      key={i}
                      className="w-[2px] bg-primary/50 rounded-full"
                      style={{
                        height: `${Math.random() * 60 + 40}%`,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
            {/* ORIGINAL CODE (commented out for reference):
            {load.blob && (
              <AudioVisualizer
                blob={load.blob}
                width={166}
                height={24}
                barWidth={2.5}
                gap={1.5}
                barColor={"#b0ceae"}
                barPlayedColor={"#728977"}
                currentTime={seekTime || time}
              />
            )}
            */}
            {duration > 0 && (
              <div className="absolute left-0 -bottom-[22px] text-[11px] text-muted-foreground">
                {dayjs.duration(time || duration, "seconds").format("m:ss")}
              </div>
            )}
            {/* Timestamp */}
            <div
              className={
                "text-[11px] text-muted-foreground absolute -bottom-[22px] flex items-center" +
                (direction === "incoming" ? " right-0" : " -right-[7px]")
              }
            >
              <MessageTime
                timestamp={message.timestamp}
                status={
                  direction === "outgoing"
                    ? (message.status as OutgoingStatus)
                    : undefined
                }
              />
            </div>
          </div>
        </div>

        {/* Avatar */}
        <div
          className={
            "relative" +
            (direction === "incoming" ? " order-last" : " order-first")
          }
        >
          <Avatar
            // TODO: use agent name and pic - cabra 16/01/2025
            fallback={nameInitials(
              (direction === "incoming" ? convName : orgName) || "?",
            )}
            size={55}
            className="bg-primary text-xl"
          />
          <svg
            className={
              "w-[19px] h-[26px] absolute -bottom-[2px]" +
              (direction === "incoming" ? " left-0" : " right-0")
            }
          >
            {/* TODO: out message mic background should match the green background of the message - cabra 05/06/2024 */}
            <use className="text-primary" href="/icons.svg#mic" />
          </svg>
        </div>
      </div>

      {/* Caption */}
      {content.text && (
        <div className="pl-[6px] pt-[6px] pb-[5px] pr-[4px] text-muted-foreground">
          {content.text}
        </div>
      )}

      {/* Transcription - from artifacts with kind "transcription" */}
      {content.artifacts &&
        content.artifacts.some(
          (a) => a.type === "text" && a.kind === "transcription",
        ) && (
          <div className="pl-[6px] pt-[6px] pb-[5px] pr-[4px] text-muted-foreground text-[13px] italic">
            {(() => {
              const transcription = content.artifacts.find(
                (a) => a.type === "text" && a.kind === "transcription",
              );
              return transcription?.type === "text" ? transcription.text : "";
            })()}
          </div>
        )}
    </div>
  );
}
