"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReportReceipt } from "@/lib/civicproof-types";
import { IssueCamera } from "./issue-camera";

const MapPicker = dynamic(() => import("./map-picker"), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-xl bg-stone-100" aria-label="Loading map" />,
});

const categoryLabels: Record<string, string> = {
  pothole: "Pothole",
  garbage: "Garbage",
  waterlogging: "Waterlogging or flooding",
  streetlight: "Streetlight",
  open_manhole: "Open manhole",
  live_wire: "Exposed live wire",
  other: "Other issue",
};

type SpeechAlternative = { transcript: string };
type SpeechResult = ArrayLike<SpeechAlternative> & { isFinal: boolean };
type SpeechEvent = { results: ArrayLike<SpeechResult> };
type SpeechError = { error: string };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};
const subscribeSpeech = () => () => {};
const speechSnapshot = () => typeof window !== "undefined" && Boolean((window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition);

export function ReportForm() {
  const [photo, setPhoto] = useState<File | null>(null);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locationSource, setLocationSource] = useState<"device" | "manual">("manual");
  const [note, setNote] = useState("");
  const [locale, setLocale] = useState("en-IN");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [speechMessage, setSpeechMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<ReportReceipt | null>(null);
  const previewUrl = useMemo(() => photo ? URL.createObjectURL(photo) : null, [photo]);
  const speechAvailable = useSyncExternalStore(subscribeSpeech, speechSnapshot, () => false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [listening, setListening] = useState(false);
  const requestId = useRef<string | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => recognition.current?.stop();
  }, []);

  useEffect(() => {
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); };
  }, [previewUrl]);

  const pickMapLocation = (lat: number, lng: number) => {
    setLatitude(Number(lat.toFixed(6)));
    setLongitude(Number(lng.toFixed(6)));
    setAccuracy(null);
    setLocationSource("manual");
    setGpsMessage("Manual map pin selected. Device accuracy is not available for this location.");
  };

  const requestGps = () => {
    setGpsMessage("");
    if (!navigator.geolocation) {
      setGpsMessage("This browser does not provide GPS. Choose a location on the map or enter coordinates.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(Number(position.coords.latitude.toFixed(6)));
        setLongitude(Number(position.coords.longitude.toFixed(6)));
        setAccuracy(Number(position.coords.accuracy.toFixed(1)));
        setLocationSource("device");
        setGpsMessage(`Device location captured with reported accuracy of ${Math.round(position.coords.accuracy)} m.`);
      },
      (geoError) => {
        const message = geoError.code === geoError.PERMISSION_DENIED
          ? "Location access was denied. Choose a manual map pin or enter coordinates."
          : "Device location could not be read. Choose a manual map pin or enter coordinates.";
        setGpsMessage(message);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  };

  const startDictation = () => {
    const Constructor = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
    if (!Constructor) {
      setError("Speech recognition is unavailable here. Type your note instead.");
      return;
    }
    setSpeechMessage("");
    const speech = new Constructor();
    const initialNote = note.trim();
    speech.lang = locale;
    speech.interimResults = true;
    speech.onresult = (event) => {
      const words = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join("").trim();
      if (words) setNote(`${initialNote} ${words}`.trim().slice(0, 500));
    };
    speech.onerror = (event) => {
      setListening(false);
      const messages: Record<string, string> = {
        "not-allowed": "Microphone access was denied. Allow it in your browser settings and try again.",
        "service-not-allowed": "Your browser blocked speech recognition. Try Chrome or Edge.",
        "audio-capture": "No microphone was detected. Check your microphone and try again.",
        network: "Speech recognition could not connect. Check your connection and try again.",
        "no-speech": "No speech was detected. Try dictating again.",
        aborted: "Dictation stopped.",
      };
      setSpeechMessage(messages[event.error] ?? "Dictation could not start. You can type your note instead.");
    };
    speech.onend = () => setListening(false);
    recognition.current = speech;
    setListening(true);
    try { speech.start(); }
    catch {
      setListening(false);
      setSpeechMessage("Dictation could not start. Try again or type your note.");
    }
  };

  const resetForm = () => {
    setReceipt(null);
    setError("");
    setPhoto(null);
    setFileInputKey((key) => key + 1);
    setLatitude(null);
    setLongitude(null);
    setAccuracy(null);
    setLocationSource("manual");
    setNote("");
    setSelectedCategory("");
    setSpeechMessage("");
    requestId.current = null;
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setReceipt(null);
    if (!photo) return setError("Choose a photo before submitting.");
    if (latitude === null || longitude === null) return setError("Choose a device location or place a manual map pin.");
    if (note.length > 500) return setError("Keep the note to 500 characters or fewer.");
    if (photo.size > 5 * 1024 * 1024) return setError("Choose an image smaller than 5 MB.");
    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) return setError("Choose a JPEG, PNG or WebP image.");

    const request = requestId.current ?? crypto.randomUUID();
    requestId.current = request;
    const data = new FormData();
    data.set("image", photo);
    data.set("requestId", request);
    data.set("latitude", String(latitude));
    data.set("longitude", String(longitude));
    data.set("accuracyM", locationSource === "device" && accuracy !== null ? String(accuracy) : "");
    data.set("locationSource", locationSource);
    data.set("note", note);
    data.set("locale", locale);
    data.set("selectedCategory", selectedCategory);
    data.set("consent", "true");

    setLoading(true);
    try {
      const response = await fetch("/api/reports", { method: "POST", body: data });
      const body = await response.json();
      if (!response.ok) {
        setError(typeof body.error === "string" ? body.error : "The report could not be submitted. Please retry.");
        return;
      }
      setReceipt(body as ReportReceipt);
    } catch {
      setError("The service could not be reached. Your form is still here; retry the same submission.");
    } finally {
      setLoading(false);
    }
  };

  if (receipt) {
    return (
      <section aria-live="polite" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-900">Report received</p>
        <h2 className="mt-2 text-2xl font-semibold text-stone-900">
          {receipt.alreadyReported ? "Your existing receipt" : "A real ticket has been created"}
        </h2>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-stone-600">Ticket reference</dt><dd className="font-mono font-semibold">{receipt.ticketId.slice(0, 8).toUpperCase()}</dd></div>
          <div><dt className="text-stone-600">Category</dt><dd className="font-semibold">{categoryLabels[receipt.category] ?? "Needs review"}</dd></div>
          <div><dt className="text-stone-600">Analysis</dt><dd className="font-semibold">{receipt.classifierStatus === "complete" ? "AI classification available" : "Officer review needed"}</dd></div>
          <div><dt className="text-stone-600">Priority</dt><dd className="font-semibold">{receipt.possibleCritical ? "Possible critical hazard" : receipt.severity}</dd></div>
          {receipt.evidenceScore && <div><dt className="text-stone-600">Photo evidence score</dt><dd className="font-semibold">{receipt.evidenceScore.score}/100</dd></div>}
        </dl>
        {receipt.summary && <p className="mt-4 text-sm text-stone-700">{receipt.summary}</p>}
        {receipt.evidenceScore && <p className="mt-2 text-sm text-stone-700">{receipt.evidenceScore.reasons.join(" · ")}. This score is a review aid.</p>}
        <p className="mt-3 text-sm text-stone-700">{receipt.reason}</p>
        {receipt.possibleCritical && <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm font-medium text-red-950">Possible life hazard: keep away and contact local emergency services. CivicProof does not dispatch responders.</p>}
        <button onClick={resetForm} className="mt-6 min-h-11 rounded-lg bg-emerald-800 px-5 py-2 font-semibold text-white hover:bg-emerald-900 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-800">
          Submit another report
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-7" noValidate>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">1. Add a photo</h2>
        <label htmlFor="report-photo" className="block text-sm font-medium text-stone-800">Issue photo (JPEG, PNG or WebP; up to 5 MB)</label>
        <input key={fileInputKey} id="report-photo" name="image" type="file" accept="image/jpeg,image/png,image/webp" disabled={loading} onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} className="block min-h-12 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm file:mr-4 file:min-h-9 file:rounded-md file:border-0 file:bg-stone-100 file:px-3 file:font-semibold" />
        <IssueCamera disabled={loading} onCapture={(file, location) => {
          setPhoto(file); setFileInputKey(key => key + 1);
          setLatitude(Number(location.latitude.toFixed(6))); setLongitude(Number(location.longitude.toFixed(6)));
          setAccuracy(Number(location.accuracy.toFixed(1))); setLocationSource("device");
          setGpsMessage(`Camera location captured with reported accuracy of ${Math.round(location.accuracy)} m.`);
        }} />
        {previewUrl && <Image src={previewUrl} alt="Selected issue preview" width={640} height={480} unoptimized className="max-h-64 w-auto rounded-xl border border-stone-200 object-contain" />}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">2. Set the issue location</h2>
        <button type="button" onClick={requestGps} disabled={loading} className="min-h-11 rounded-lg border border-emerald-800 px-4 py-2 font-semibold text-emerald-900 hover:bg-emerald-50 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-800">
          Use device location
        </button>
        {gpsMessage && <p role="status" className="text-sm text-stone-700">{gpsMessage}</p>}
        <p className="text-sm text-stone-600">Or click the map to place a manual pin. Manual pins have no device accuracy reading.</p>
        <MapPicker latitude={latitude} longitude={longitude} onPick={pickMapLocation} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="latitude" className="block text-sm font-medium">Latitude</label>
            <input id="latitude" type="number" min="-90" max="90" step="any" required value={latitude ?? ""} disabled={loading} onChange={(event) => { setLatitude(event.target.value === "" ? null : Number(event.target.value)); setAccuracy(null); setLocationSource("manual"); }} className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3" />
          </div>
          <div>
            <label htmlFor="longitude" className="block text-sm font-medium">Longitude</label>
            <input id="longitude" type="number" min="-180" max="180" step="any" required value={longitude ?? ""} disabled={loading} onChange={(event) => { setLongitude(event.target.value === "" ? null : Number(event.target.value)); setAccuracy(null); setLocationSource("manual"); }} className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3" />
          </div>
        </div>
        <p className="text-xs text-stone-600">Location source: {locationSource === "device" ? `device${accuracy === null ? "" : `, ±${Math.round(accuracy)} m`}` : "manual map pin or coordinates"}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">3. Describe the issue</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div>
            <label htmlFor="locale" className="block text-sm font-medium">Dictation language</label>
            <select id="locale" value={locale} disabled={loading} onChange={(event) => setLocale(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3">
              <option value="en-IN">English</option>
              <option value="hi-IN">हिन्दी</option>
              <option value="mr-IN">मराठी</option>
            </select>
          </div>
          {speechAvailable && <button type="button" onClick={() => listening ? recognition.current?.stop() : startDictation()} disabled={loading} className="mt-6 min-h-11 rounded-lg border border-stone-300 px-4 font-semibold hover:bg-stone-50">{listening ? "Stop dictation" : "Dictate note"}</button>}
        </div>
        {!speechAvailable && <p className="text-sm text-stone-600">Speech recognition is not available in this browser. You can type your note.</p>}
        {speechMessage && <p role="status" className="text-sm text-stone-600">{speechMessage}</p>}
        {listening && <p role="status" className="text-sm text-emerald-800">Listening… speak now.</p>}
        <label htmlFor="note" className="block text-sm font-medium">Issue note (up to 500 characters; any language)</label>
        <textarea id="note" rows={4} maxLength={500} value={note} disabled={loading} onChange={(event) => setNote(event.target.value)} className="w-full rounded-lg border border-stone-300 p-3" placeholder="Describe what you observed. Do not include names or contact details." />
        <p className="text-right text-xs text-stone-500">{note.length}/500</p>
        <label htmlFor="category" className="block text-sm font-medium">Best-known category (optional)</label>
        <select id="category" value={selectedCategory} disabled={loading} onChange={(event) => setSelectedCategory(event.target.value)} className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3">
          <option value="">Let the analysis suggest one</option>
          {Object.entries(categoryLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </section>

      <p className="text-sm text-stone-600">Submitting sends your photo and note to Google Gemini for analysis and stores the original privately. Avoid identifying details and unsafe locations.</p>

      {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      <button type="submit" disabled={loading} className="min-h-12 w-full rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900 disabled:cursor-wait disabled:opacity-70 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-800">
        {loading ? "Saving report and checking evidence…" : "Submit civic report"}
      </button>
    </form>
  );
}
