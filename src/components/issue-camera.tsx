"use client";
import { useEffect, useRef, useState } from "react";

export type CapturedLocation = { latitude: number; longitude: number; accuracy: number };

export function IssueCamera({ onCapture, disabled }: {
  onCapture: (file: File, location: CapturedLocation) => void; disabled: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stop = () => {
    generation.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setOpen(false);
    setBusy(false);
  };
  useEffect(() => () => {
    generation.current++;
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);
  useEffect(() => {
    if (open && video.current && stream.current) video.current.srcObject = stream.current;
  }, [open]);

  const start = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires HTTPS or localhost and a supported browser."); return;
    }
    setBusy(true);
    const current = ++generation.current;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (current !== generation.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      setOpen(true);
    } catch { setError("Camera access was unavailable or denied. You can still upload a photo."); }
    finally { if (current === generation.current) setBusy(false); }
  };
  const capture = async () => {
    setError("");
    if (!navigator.geolocation) { setError("Location is unavailable on this device."); return; }
    if (!video.current?.videoWidth) { setError("The camera is still starting. Try again."); return; }
    setBusy(true);
    const current = generation.current;
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }));
      if (current !== generation.current) return;
      const frame = video.current;
      if (!frame?.videoWidth) throw new Error("Camera frame unavailable.");
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1600 / Math.max(frame.videoWidth, frame.videoHeight));
      canvas.width = Math.round(frame.videoWidth * scale);
      canvas.height = Math.round(frame.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image capture unavailable.");
      context.drawImage(frame, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        value => value ? resolve(value) : reject(new Error("Image capture failed.")), "image/jpeg", 0.85));
      if (current !== generation.current) return;
      onCapture(new File([blob], "issue-camera.jpg", { type: "image/jpeg" }), {
        latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy,
      });
      stop();
    } catch {
      if (current === generation.current) setError("Capture needs camera and location permission. Check permissions and retry.");
    } finally { if (current === generation.current) setBusy(false); }
  };
  return <div className="space-y-2">
    {!open && <button type="button" disabled={disabled || busy} onClick={start}
      className="min-h-11 rounded-lg border border-emerald-800 px-4 font-semibold text-emerald-900">
      {busy ? "Opening camera…" : "Open camera with location"}
    </button>}
    {open && <>
      <video ref={video} autoPlay playsInline muted aria-label="Live camera preview" className="max-h-80 w-full rounded-xl bg-stone-900 object-contain" />
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={disabled || busy} onClick={capture} className="min-h-11 rounded-lg bg-emerald-800 px-4 font-semibold text-white">
          {busy ? "Getting location…" : "Capture and geotag"}
        </button>
        <button type="button" onClick={stop} className="min-h-11 rounded-lg border px-4">Close camera</button>
      </div>
    </>}
    {error && <p role="alert" className="text-sm text-red-900">{error}</p>}
    <p className="text-xs text-stone-600">Camera capture requests your device location. Coordinates are attached to the report.</p>
  </div>;
}
