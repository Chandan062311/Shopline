"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

export function QRScanner({
  onResult,
  onClose,
}: {
  onResult: (code: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const onResultRef = useRef(onResult);

  const [manual, setManual] = useState("");
  const [cameraState, setCameraState] = useState<"starting" | "ready" | "error">("starting");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let raf: number | null = null;

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera not supported on this device/browser.");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setCameraState("ready");

        const jsQR = (await import("jsqr")).default;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d", { willReadFrequently: true });

        const tick = () => {
          if (cancelled) return;
          const el = videoRef.current;
          if (
            el &&
            el.readyState >= el.HAVE_ENOUGH_DATA &&
            el.videoWidth > 0 &&
            canvas &&
            ctx
          ) {
            const scale = Math.min(1, 960 / Math.max(el.videoWidth, el.videoHeight));
            canvas.width = Math.max(1, Math.round(el.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(el.videoHeight * scale));
            ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const found = jsQR(image.data, image.width, image.height, {
              inversionAttempts: "dontInvert",
            });
            const code = found?.data?.trim();
            if (code) {
              onResultRef.current(code);
              return;
            }
          }
          raf = requestAnimationFrame(tick);
          rafRef.current = raf;
        };
        raf = requestAnimationFrame(tick);
        rafRef.current = raf;
      } catch (err) {
        if (!cancelled) {
          setCameraState("error");
          setError(
            err instanceof Error && err.message.includes("Camera")
              ? "Camera unavailable — enter the QR / barcode manually below."
              : "Camera permission unavailable — enter the QR / barcode manually below."
          );
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      if (raf != null) cancelAnimationFrame(raf);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      stream?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/60 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Scan product QR"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[420px] rounded-[24px] border-2 border-ink bg-white p-4 shadow-[5px_5px_0_0_var(--ink)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink bg-mustard text-ink">
              <Icon name="box" size={16} />
            </span>
            <div>
              <h3 className="text-[15px] font-extrabold text-ink">Scan product QR</h3>
              <p className="text-[11px] text-ink/50">Point the camera at a Shopline QR label.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="grid h-8 w-8 place-items-center rounded-full border border-ink/20 text-ink/60 hover:border-ink hover:text-ink"
          >
            <Icon name="x" size={14} />
          </button>
        </div>

        <div className="relative mt-3 overflow-hidden rounded-2xl border-2 border-ink bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-[260px] w-full object-cover"
            aria-label="Camera preview"
          />
          <canvas ref={canvasRef} className="hidden" />
          {cameraState !== "ready" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/85 p-5 text-center text-paper">
              {cameraState === "starting" ? (
                <>
                  <span className="typing-dot" />
                  <span className="text-[12px] font-bold">Opening camera…</span>
                </>
              ) : (
                <>
                  <Icon name="mic" size={22} />
                  <span className="text-[12px] font-semibold leading-snug">{error}</span>
                </>
              )}
            </div>
          )}
          {cameraState === "ready" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-[160px] w-[160px] rounded-2xl border-2 border-mustard shadow-[0_0_0_999px_rgba(21,32,25,0.35)]">
                <span className="absolute left-2 top-2 h-4 w-4 border-l-4 border-t-4 border-mustard" />
                <span className="absolute right-2 top-2 h-4 w-4 border-r-4 border-t-4 border-mustard" />
                <span className="absolute bottom-2 left-2 h-4 w-4 border-b-4 border-l-4 border-mustard" />
                <span className="absolute bottom-2 right-2 h-4 w-4 border-b-4 border-r-4 border-mustard" />
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = manual.trim();
            if (code) onResult(code);
          }}
          className="mt-3"
        >
          <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-ink/45">
            Or enter QR code / barcode manually
          </label>
          <div className="flex items-center gap-2">
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Scan result or product barcode"
              className="h-10 min-w-0 flex-1 rounded-xl border-2 border-ink/15 bg-cream px-3 text-[13px] font-medium text-ink outline-none placeholder:text-ink/35 focus:border-ink"
            />
            <button
              type="submit"
              disabled={!manual.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink bg-ink px-3.5 text-[12px] font-extrabold text-paper disabled:opacity-40"
            >
              Find <Icon name="arrow" size={13} />
            </button>
          </div>
        </form>
        <p className="mt-2 text-[11px] leading-relaxed text-ink/45">
          Tip: Print QR labels from the Stock tab and stick them on your shelves or product packs.
        </p>
      </div>
    </div>
  );
}
