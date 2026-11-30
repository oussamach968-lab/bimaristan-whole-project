"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Copy, ImageUp, Loader2 } from "lucide-react";

import { cancelManualPayment, submitPaymentProof } from "../actions";

import { T } from "@/components/i18n/lang-provider";
/** Shrinks a phone photo to a small JPEG so it uploads fast on a slow connection. */
async function shrink(file: File): Promise<File> {
  try {
    if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
    const bmp = await createImageBitmap(file);
    const max = 1600;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file.size > 4 * 1024 * 1024 && blob ? new File([blob], "proof.jpg", { type: "image/jpeg" }) : file;
    return new File([blob], "proof.jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function fmt(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function Countdown({ expiresAt }: { expiresAt: string }) {
  const router = useRouter();
  const end = new Date(expiresAt).getTime();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(end - Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [end]);
  useEffect(() => {
    if (left !== null && left <= 0) router.refresh();
  }, [left, router]);
  const low = left !== null && left < 5 * 60_000;
  return (
    <span
      data-testid="countdown"
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tabular-nums ${low ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"}`}
    >
      <Clock className="size-4" aria-hidden /> <T>{left === null ? "--:--" : fmt(left)}</T>
    </span>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          /* clipboard blocked: the number is still on screen */
        }
      }}
      aria-label={`Copy ${label}`}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-qcm-line px-3 text-xs font-semibold text-foreground hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
    >
      {done ? <Check className="size-3.5 text-qcm-teal" /> : <Copy className="size-3.5" />} {done ? <T>{"Copied"}</T> : <T>{"Copy"}</T>}
    </button>
  );
}

export function ProofForm({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function submit() {
    if (!file) return setError("Choose the photo of your payment receipt first.");
    setError(null);
    startTransition(async () => {
      const small = await shrink(file);
      const fd = new FormData();
      fd.set("proof", small);
      const res = await submitPaymentProof(paymentId, fd);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  function cancel() {
    setError(null);
    startTransition(async () => {
      const res = await cancelManualPayment(paymentId);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <div data-testid="proof-form">
      <input
        ref={input}
        type="file"
        accept="image/*"
        data-testid="proof-input"
        className="sr-only"
        onChange={(e) => {
          setError(null);
          setFile(e.target.files?.[0] ?? null);
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        className="flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-qcm-line p-4 text-center hover:border-qcm-blue dark:border-white/20"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your payment receipt" className="max-h-64 rounded-lg object-contain" />
        ) : (
          <>
            <ImageUp className="size-8 text-qcm-muted dark:text-muted-foreground" aria-hidden />
            <span className="text-sm font-semibold text-foreground"><T>Add the photo or screenshot of your receipt</T></span>
            <span className="text-xs text-qcm-muted dark:text-muted-foreground"><T>It must show the amount, the date and the account</T></span>
          </>
        )}
      </button>
      {file && !pending && (
        <button type="button" onClick={() => input.current?.click()} className="mt-2 text-xs font-medium text-qcm-blue underline">
          <T>Choose another photo</T>
        </button>
      )}
      {error && (
        <p role="alert" data-testid="proof-error" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
          <T>{error}</T>
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={pending || !file}
        data-testid="proof-submit"
        className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-qcm-blue text-base font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-50"
      >
        {pending && <Loader2 className="size-5 animate-spin" />} {pending ? <T>{"Sending…"}</T> : <T>{"Submit"}</T>}
      </button>
      <button
        type="button"
        onClick={cancel}
        disabled={pending}
        data-testid="payment-cancel"
        className="mt-2 w-full rounded-xl py-2 text-sm font-medium text-qcm-muted hover:text-foreground dark:text-muted-foreground"
      >
        <T>Cancel this payment</T>
      </button>
    </div>
  );
}
