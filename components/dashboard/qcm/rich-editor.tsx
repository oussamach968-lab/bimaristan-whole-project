"use client";

import { useRef, useState, useEffect } from "react";
import {
  Bold, Italic, Underline, ImagePlus, Loader2, Palette,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

import { T, useT } from "@/components/i18n/lang-provider";
const COLORS = [
  { label: "Default", value: "inherit" },
  { label: "Blue", value: "#3b82f6" },
  { label: "Green", value: "#22c55e" },
  { label: "Red", value: "#ef4444" },
  { label: "Orange", value: "#f97316" },
  { label: "Purple", value: "#a855f7" },
  { label: "Teal", value: "#14b8a6" },
];

interface RichEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minRows?: number;
}

export function RichEditor({
  value,
  onChange,
  placeholder = "Write here…",
  minRows = 3,
}: RichEditorProps) {
  const tUi = useT();
  const editorRef = useRef<HTMLDivElement>(null);
  const [showColors, setShowColors] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const didInit = useRef(false);
  const savedRange = useRef<Range | null>(null);

  useEffect(() => {
    if (!didInit.current && editorRef.current && value) {
      editorRef.current.innerHTML = value;
      didInit.current = true;
    }
  }, [value]);

  function saveRange() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreRange() {
    const sel = window.getSelection();
    if (sel && savedRange.current) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
  }

  function exec(cmd: string, val?: string) {
    restoreRange();
    document.execCommand(cmd, false, val);
    editorRef.current?.focus();
    fire();
  }

  function fire() {
    onChange(editorRef.current?.innerHTML ?? "");
  }

  async function uploadImage(file: File) {
    if (!file.type.startsWith("image/")) { setUploadError("Please pick an image file."); return; }
    if (file.size > 5 * 1024 * 1024) { setUploadError("Image must be under 5 MB."); return; }
    setUploadError(null);
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `explanations/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from("qcm-images").upload(path, file, { upsert: false });
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from("qcm-images").getPublicUrl(path);
      exec("insertHTML", `<img src="${publicUrl}" alt="" style="max-width:100%;border-radius:8px;margin:6px 0;display:block;" />`);
    } catch (e) {
      setUploadError(`Upload failed: ${String(e)}`);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-qcm-line dark:border-white/15">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-qcm-line bg-black/[0.02] px-2 py-1.5 dark:border-white/10 dark:bg-white/5">
        <ToolBtn title={tUi("Bold")} onClick={() => exec("bold")}><Bold className="size-3.5" /></ToolBtn>
        <ToolBtn title={tUi("Italic")} onClick={() => exec("italic")}><Italic className="size-3.5" /></ToolBtn>
        <ToolBtn title={tUi("Underline")} onClick={() => exec("underline")}><Underline className="size-3.5" /></ToolBtn>

        <div className="relative">
          <ToolBtn title={tUi("Text color")} onClick={() => { saveRange(); setShowColors((p) => !p); }}>
            <Palette className="size-3.5" />
          </ToolBtn>
          {showColors && (
            <div className="absolute left-0 top-full z-10 mt-1 flex gap-1.5 rounded-lg border border-qcm-line bg-card p-2 shadow-lg dark:border-white/15">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  title={c.label}
                  type="button"
                  onClick={() => { exec("foreColor", c.value); setShowColors(false); }}
                  className="size-5 rounded-full border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: c.value === "inherit" ? "#888" : c.value }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="mx-1 h-4 w-px bg-qcm-line dark:bg-white/15" />

        <ToolBtn title={tUi("Insert image")} onClick={() => { saveRange(); fileRef.current?.click(); }} disabled={uploading}>
          {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
        </ToolBtn>
        <input ref={fileRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f); e.target.value = ""; }} />
      </div>

      {/* Editable area */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={fire}
        onBlur={fire}
        onMouseUp={saveRange}
        onKeyUp={saveRange}
        data-placeholder={placeholder}
        style={{ minHeight: `${minRows * 1.75}rem` }}
        className="w-full bg-card p-3 text-sm text-foreground outline-none [&_img]:max-w-full [&_img]:rounded-lg empty:before:pointer-events-none empty:before:text-qcm-muted empty:before:content-[attr(data-placeholder)]"
      />

      {uploadError && (
        <p className="border-t border-qcm-line px-3 py-1 text-xs text-destructive dark:border-white/10"><T>{uploadError}</T></p>
      )}
    </div>
  );
}

function ToolBtn({ children, title, onClick, disabled }: {
  children: React.ReactNode; title: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" title={title} onClick={onClick} disabled={disabled}
      className="flex size-7 items-center justify-center rounded-md text-foreground hover:bg-black/10 disabled:opacity-50 dark:hover:bg-white/10">
      {children}
    </button>
  );
}
