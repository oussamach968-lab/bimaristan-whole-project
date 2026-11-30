"use client";

import { useRef, useState } from "react";
import { ImagePlus, X, Loader2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

import { T, useT } from "@/components/i18n/lang-provider";
interface ImageUploadProps {
  value: string | null;
  onChange: (url: string | null) => void;
}

export function ImageUpload({ value, onChange }: ImageUploadProps) {
  const tUi = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Please pick an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `questions/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from("qcm-images")
        .upload(path, file, { upsert: false });

      if (upErr) throw new Error(upErr.message);

      const { data } = supabase.storage.from("qcm-images").getPublicUrl(path);
      onChange(data.publicUrl);
    } catch (e) {
      setError(String(e));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-4">
      <label className="block text-sm font-medium text-foreground">
        <T>Question image (optional)</T>
      </label>
      <p className="mt-0.5 text-xs text-qcm-muted dark:text-foreground/60">
        <T>Attach a diagram, drawing, or photo. Max 5 MB. Shown above the question text.</T>
      </p>

      {value ? (
        <div className="relative mt-2 inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Question image"
            className="max-h-48 rounded-lg border border-qcm-line object-contain dark:border-white/15"
          />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-destructive text-white shadow hover:bg-destructive/90"
            aria-label={tUi("Remove image")}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="mt-2 flex items-center gap-2 rounded-lg border border-dashed border-qcm-line bg-card px-4 py-3 text-sm text-qcm-muted transition-colors hover:border-qcm-blue hover:text-qcm-blue disabled:opacity-60 dark:border-white/20 dark:text-muted-foreground"
        >
          {uploading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ImagePlus className="size-4" />
          )}
          {uploading ? <T>{"Uploading…"}</T> : <T>{"Upload image"}</T>}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />

      {error && <p className="mt-1.5 text-xs font-medium text-destructive"><T>{error}</T></p>}
    </div>
  );
}
