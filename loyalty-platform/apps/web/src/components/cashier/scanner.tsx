"use client";
import { useEffect, useRef, useState } from "react";
import type QrScannerType from "qr-scanner";
import { Camera, CameraOff } from "lucide-react";
import { Button } from "@/components/ui";
import type { Dict } from "./i18n";

/** Camera QR scanner (qr-scanner: BarcodeDetector when available, WebWorker fallback). */
export function Scanner({ t, onResult, paused }: { t: Dict; onResult: (value: string) => void; paused: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScannerType | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<{ v: string; at: number }>({ v: "", at: 0 });
  const cb = useRef(onResult);
  useEffect(() => { cb.current = onResult; }, [onResult]);

  async function start() {
    setError(null);
    try {
      const QrScanner = (await import("qr-scanner")).default;
      if (!(await QrScanner.hasCamera())) throw new Error("no camera");
      scanner.current?.destroy();
      scanner.current = new QrScanner(video.current!, (res) => {
        const now = Date.now();
        if (res.data === last.current.v && now - last.current.at < 3000) return; // debounce repeated frames
        last.current = { v: res.data, at: now };
        cb.current(res.data);
      }, {
        preferredCamera: "environment", highlightScanRegion: true, highlightCodeOutline: true, maxScansPerSecond: 8, returnDetailedScanResult: true,
        // Scan 90% of the frame (default is 2/3), so a phone held close to the camera is not clipped.
        calculateScanRegion: (v) => {
          const size = Math.round(Math.min(v.videoWidth, v.videoHeight) * 0.9);
          return { x: Math.round((v.videoWidth - size) / 2), y: Math.round((v.videoHeight - size) / 2), width: size, height: size, downScaledWidth: 640, downScaledHeight: 640 };
        },
      });
      await scanner.current.start();
      setActive(true);
    } catch {
      setError(t.cameraUnavailable);
      setActive(false);
    }
  }

  function stop() {
    scanner.current?.stop();
    setActive(false);
  }

  useEffect(() => {
    if (paused) scanner.current?.pause();
    else if (active) scanner.current?.start().catch(() => {});
  }, [paused, active]);

  useEffect(() => () => scanner.current?.destroy(), []);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-brand/95">
        <video ref={video} className="size-full object-cover" muted playsInline />
        {!active && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/80">
            <div className="flex flex-col items-center gap-3">
              <Camera className="size-10 opacity-70" aria-hidden />
              <p className="text-sm">{t.scanHint}</p>
            </div>
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {active ? (
        <Button variant="secondary" onClick={stop}><CameraOff className="size-4" />{t.stopCamera}</Button>
      ) : (
        <Button variant="primary" size="lg" onClick={start}><Camera className="size-5" />{t.startCamera}</Button>
      )}
    </div>
  );
}
