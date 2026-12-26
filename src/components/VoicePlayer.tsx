"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

export function VoicePlayer({
  src,
  label = "Voice note",
  tone = "light",
  compact = false,
  autoPlayKey,
}: {
  src: string;
  label?: string;
  tone?: "light" | "dark";
  compact?: boolean;
  autoPlayKey?: string | number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const audio = new Audio(src);
    audio.preload = "metadata";
    audioRef.current = audio;
    const onLoaded = () => {
      if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    };
    const onTime = () => {
      if (audio.duration > 0) setProgress(audio.currentTime / audio.duration);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.pause();
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audioRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    if (autoPlayKey === undefined) return;
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio.play().catch(() => {
      // Autoplay may be blocked; the play button still works.
    });
  }, [autoPlayKey]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.currentTime = 0;
      audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  };

  const bars = compact ? 12 : 18;
  const dark = tone === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={playing ? "Pause audio" : "Play audio"}
      className={[
        "group inline-flex items-center gap-2 rounded-full border transition-colors",
        compact ? "px-2.5 py-1.5" : "px-3 py-2",
        dark
          ? "border-white/20 bg-white/10 text-paper hover:bg-white/20"
          : "border-line bg-cream text-ink hover:border-saffron/70 hover:bg-white",
      ].join(" ")}
    >
      <span
        className={[
          "grid place-items-center rounded-full",
          compact ? "h-6 w-6" : "h-7 w-7",
          dark ? "bg-saffron text-ink" : "bg-ink text-paper",
        ].join(" ")}
      >
        <Icon name={playing ? "pause" : "play"} size={compact ? 11 : 12} />
      </span>
      <span className="flex items-center gap-[2px]" aria-hidden="true">
        {Array.from({ length: bars }).map((_, i) => {
          const h = 4 + ((i * 7 + 3) % 9) + (i % 3 === 0 ? 3 : 0);
          const active = progress * bars >= i;
          return (
            <span
              key={i}
              className={[
                "w-[2px] rounded-full transition-all",
                playing ? "animate-[wave_0.9s_ease-in-out_infinite]" : "",
                dark
                  ? active
                    ? "bg-saffron"
                    : "bg-white/35"
                  : active
                  ? "bg-saffron"
                  : "bg-line",
              ].join(" ")}
              style={{
                height: `${h}px`,
                animationDelay: `${(i % 5) * 0.09}s`,
              }}
            />
          );
        })}
      </span>
      {!compact && (
        <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
          {label}
          {duration ? ` · ${Math.round(duration)}s` : ""}
        </span>
      )}
    </button>
  );
}
