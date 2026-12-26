"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderStatus = "idle" | "requesting" | "recording" | "error";

const MAX_SECONDS = 28;

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const options = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const m of options) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

export function useRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopResolveRef = useRef<((blob: Blob | null) => void) | null>(null);
  const cancelledRef = useRef(false);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setSeconds(0);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        cleanup();
        stopResolveRef.current?.(null);
        stopResolveRef.current = null;
        setStatus("idle");
      }
    }
  }, [cleanup]);

  const start = useCallback(async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording is not supported in this browser. Use the sample voice notes below.");
      setStatus("error");
      return false;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser. Use the sample voice notes below.");
      setStatus("error");
      return false;
    }

    setStatus("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setError("Microphone permission was blocked. Allow mic access or use the sample voice notes.");
      setStatus("error");
      return false;
    }

    streamRef.current = stream;
    chunksRef.current = [];
    cancelledRef.current = false;
    const mime = pickMime();

    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = cancelledRef.current
        ? null
        : new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      cleanup();
      stopResolveRef.current?.(blob);
      stopResolveRef.current = null;
      setStatus("idle");
    };
    recorder.onerror = () => {
      setError("Something went wrong while recording. Please try again.");
      cleanup();
      stopResolveRef.current?.(null);
      stopResolveRef.current = null;
      setStatus("error");
    };

    recorder.start(250);
    setStatus("recording");
    setSeconds(0);
    timerRef.current = setInterval(() => {
      setSeconds((s) => {
        const next = s + 1;
        if (next >= MAX_SECONDS) {
          setTimeout(() => stop(), 0);
        }
        return next;
      });
    }, 1000);
    return true;
  }, [cleanup, stop]);

  const stopAndGet = useCallback(() => {
    return new Promise<Blob | null>((resolve) => {
      const rec = recorderRef.current;
      if (!rec || rec.state === "inactive") {
        resolve(null);
        return;
      }
      stopResolveRef.current = resolve;
      try {
        rec.stop();
      } catch {
        cleanup();
        resolve(null);
      }
    });
  }, [cleanup]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        cleanup();
      }
    } else {
      cleanup();
    }
    setStatus("idle");
  }, [cleanup]);

  const resetError = useCallback(() => setError(null), []);

  return {
    status,
    seconds,
    error,
    start,
    stop,
    stopAndGet,
    cancel,
    resetError,
    recording: status === "recording",
    maxSeconds: MAX_SECONDS,
  };
}
