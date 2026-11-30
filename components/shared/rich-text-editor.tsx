"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bold, Eraser, Highlighter, Italic, List, ListOrdered, Palette, Type, Underline } from "lucide-react";

import { cn } from "@/lib/utils";
import { isRichHtml, richToHtml, richToText } from "@/lib/rich-text";

import { T, useT } from "@/components/i18n/lang-provider";
const TEXT_COLORS = [
  { label: "red", value: "#dc2626" },
  { label: "orange", value: "#ea580c" },
  { label: "green", value: "#16a34a" },
  { label: "blue", value: "#2563eb" },
  { label: "purple", value: "#9333ea" },
  { label: "gray", value: "#6b7280" },
];
const MARKERS = [
  { label: "yellow", value: "#fde047" },
  { label: "green", value: "#86efac" },
  { label: "pink", value: "#f9a8d4" },
  { label: "blue", value: "#93c5fd" },
];
const SIZES = [
  { label: "Small", cmd: "2" },
  { label: "Large", cmd: "4" },
  { label: "Huge", cmd: "5" },
];

type Menu = null | "color" | "marker" | "size";

/**
 * Small formatting editor for students: bold / italic / underline, text colour,
 * highlighter, bullet and numbered lists, text size, clear formatting.
 * It reports HTML through onChange ("" when there is no visible text).
 * The server cleans the HTML again before saving.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write here…",
  minHeight = 160,
  maxChars,
  ariaLabel = "Text",
  testId = "rich-editor",
  autoFocus = false,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  maxChars?: number;
  ariaLabel?: string;
  testId?: string;
  autoFocus?: boolean;
}) {
  const tUi = useT();
  const ref = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  // The initial content is rendered once; later edits live in the DOM so the cursor never jumps.
  const [initial] = useState(() => richToHtml(value));
  const [menu, setMenu] = useState<Menu>(null);
  const [count, setCount] = useState(() => richToText(value).length);

  // Fill the editor once. It is NOT rendered with dangerouslySetInnerHTML because React would
  // rewrite the content on every re-render and wipe what the student is typing.
  useLayoutEffect(() => {
    if (ref.current) ref.current.innerHTML = initial;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  function emit() {
    const html = ref.current?.innerHTML ?? "";
    const text = richToText(html);
    setCount(text.length);
    const hasList = /<(ul|ol)\b/i.test(html);
    if (!text && !hasList) return onChange("");
    // Plain typing has no tags, but its characters are HTML-encoded (&amp; &lt; &nbsp;).
    // Wrap it so it is always read back as HTML and never mistaken for old plain text.
    onChange(isRichHtml(html) ? html : `<div>${html}</div>`);
  }

  function run(cmd: string, arg?: string, css = false) {
    ref.current?.focus();
    try {
      document.execCommand("styleWithCSS", false, css ? "true" : "false");
    } catch {
      /* ignore */
    }
    document.execCommand(cmd, false, arg);
    setMenu(null);
    emit();
  }

  // Keep the text selection when a toolbar button is pressed.
  const keep = (e: React.MouseEvent) => e.preventDefault();

  const btn =
    "inline-flex size-8 items-center justify-center rounded-md text-foreground hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qcm-blue dark:hover:bg-white/10";

  return (
    <div ref={wrapRef} data-testid={testId} className="overflow-visible rounded-lg border border-qcm-line bg-card dark:border-white/15">
      <div role="toolbar" aria-label={tUi("Text formatting")} className="relative flex flex-wrap items-center gap-0.5 border-b border-qcm-line bg-black/[0.02] px-1.5 py-1 dark:border-white/10 dark:bg-white/5">
        <button type="button" className={btn} aria-label={tUi("Bold")} title={tUi("Bold")} onMouseDown={keep} onClick={() => run("bold")}>
          <Bold className="size-4" />
        </button>
        <button type="button" className={btn} aria-label={tUi("Italic")} title={tUi("Italic")} onMouseDown={keep} onClick={() => run("italic")}>
          <Italic className="size-4" />
        </button>
        <button type="button" className={btn} aria-label={tUi("Underline")} title={tUi("Underline")} onMouseDown={keep} onClick={() => run("underline")}>
          <Underline className="size-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-qcm-line dark:bg-white/15" aria-hidden />

        <div className="relative">
          <button type="button" className={btn} aria-label={tUi("Text color")} title={tUi("Text color")} aria-expanded={menu === "color"} onMouseDown={keep} onClick={() => setMenu(menu === "color" ? null : "color")}>
            <Palette className="size-4" />
          </button>
          {menu === "color" && (
            <div className="absolute left-0 top-full z-20 mt-1 flex gap-1.5 rounded-lg border border-qcm-line bg-card p-2 shadow-lg dark:border-white/15">
              {TEXT_COLORS.map((c) => (
                <button key={c.value} type="button" aria-label={`Text color ${c.label}`} title={c.label} onMouseDown={keep} onClick={() => run("foreColor", c.value, true)} className="size-6 rounded-full border border-black/10 dark:border-white/30" style={{ backgroundColor: c.value }} />
              ))}
            </div>
          )}
        </div>
        <div className="relative">
          <button type="button" className={btn} aria-label={tUi("Highlight")} title={tUi("Highlight")} aria-expanded={menu === "marker"} onMouseDown={keep} onClick={() => setMenu(menu === "marker" ? null : "marker")}>
            <Highlighter className="size-4" />
          </button>
          {menu === "marker" && (
            <div className="absolute left-0 top-full z-20 mt-1 flex gap-1.5 rounded-lg border border-qcm-line bg-card p-2 shadow-lg dark:border-white/15">
              {MARKERS.map((c) => (
                <button key={c.value} type="button" aria-label={`Highlight ${c.label}`} title={c.label} onMouseDown={keep} onClick={() => run("hiliteColor", c.value, true)} className="size-6 rounded-full border border-black/10 dark:border-white/30" style={{ backgroundColor: c.value }} />
              ))}
            </div>
          )}
        </div>
        <div className="relative">
          <button type="button" className={btn} aria-label={tUi("Text size")} title={tUi("Text size")} aria-expanded={menu === "size"} onMouseDown={keep} onClick={() => setMenu(menu === "size" ? null : "size")}>
            <Type className="size-4" />
          </button>
          {menu === "size" && (
            <div className="absolute left-0 top-full z-20 mt-1 flex flex-col rounded-lg border border-qcm-line bg-card p-1 shadow-lg dark:border-white/15">
              {SIZES.map((s) => (
                <button key={s.cmd} type="button" aria-label={`Size ${s.label}`} onMouseDown={keep} onClick={() => run("fontSize", s.cmd, true)} className="rounded-md px-3 py-1.5 text-left text-sm text-foreground hover:bg-black/10 dark:hover:bg-white/10">
                  <T>{s.label}</T>
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="mx-1 h-5 w-px bg-qcm-line dark:bg-white/15" aria-hidden />

        <button type="button" className={btn} aria-label={tUi("Bulleted list")} title={tUi("Bulleted list")} onMouseDown={keep} onClick={() => run("insertUnorderedList")}>
          <List className="size-4" />
        </button>
        <button type="button" className={btn} aria-label={tUi("Numbered list")} title={tUi("Numbered list")} onMouseDown={keep} onClick={() => run("insertOrderedList")}>
          <ListOrdered className="size-4" />
        </button>
        <button type="button" className={btn} aria-label={tUi("Clear formatting")} title={tUi("Clear formatting")} onMouseDown={keep} onClick={() => run("removeFormat")}>
          <Eraser className="size-4" />
        </button>
      </div>

      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        data-placeholder={placeholder}
        data-testid={`${testId}-area`}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          // Paste as plain text so copied web pages do not bring their own styles.
          e.preventDefault();
          const t = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, t);
        }}
        style={{ minHeight }}
        className="rich-content max-h-[70vh] w-full resize-y overflow-auto bg-card p-3 text-base leading-relaxed text-foreground outline-none empty:before:pointer-events-none empty:before:text-qcm-muted empty:before:content-[attr(data-placeholder)] dark:empty:before:text-foreground/50"
      />

      {maxChars ? (
        <p className={cn("border-t border-qcm-line px-3 py-1 text-right text-xs dark:border-white/10", count > maxChars ? "font-semibold text-destructive" : "text-qcm-muted dark:text-foreground/60")}>
          {count} / {maxChars}
        </p>
      ) : null}
    </div>
  );
}
