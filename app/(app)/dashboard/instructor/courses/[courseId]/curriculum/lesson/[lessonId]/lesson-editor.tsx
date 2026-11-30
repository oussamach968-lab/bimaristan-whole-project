"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Eye, FileText, Film, ListChecks, Pencil, Plus, Trash2, Type, Upload, X } from "lucide-react";

import { resumableUpload, type UploadProgress } from "@/lib/resumable-upload";
import { UploadProgressBar } from "@/components/shared/upload-progress";
import { LETTERS, MAX_PDF_MB, prettySize } from "@/lib/lesson-format";
import { toVideoEmbed } from "@/lib/video-embed";
import {
  addQuizQuestion,
  deleteLessonFile,
  deleteQuizQuestion,
  finishPdfUpload,
  moveQuizQuestion,
  saveLessonBasics,
  startPdfUpload,
  updateQuizQuestion,
} from "../../lesson-actions";

type FileItem = { id: string; name: string; sizeBytes: number | null; isLink: boolean };
type Q = { id: string; question: string; options: string[]; correct: number[]; explanation: string | null };

const box = "rounded-2xl border border-qcm-line bg-card p-5 dark:border-white/10";
const field =
  "mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15";
const primary =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-qcm-blue px-4 py-2 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60";
const ghost =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-qcm-line px-3 py-2 text-sm font-medium text-foreground hover:bg-qcm-tintbg disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5";

function Msg({ m, testId }: { m: { ok: boolean; text: string } | null; testId: string }) {
  if (!m) return null;
  return (
    <p role="status" data-testid={testId} className={`mt-3 text-sm font-medium ${m.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
      {m.text}
    </p>
  );
}

export function LessonEditor({
  lessonId,
  previewHref,
  initial,
  files,
  quiz,
}: {
  lessonId: string;
  previewHref: string | null;
  initial: { title: string; videoUrl: string; body: string; isFreePreview: boolean };
  files: FileItem[];
  quiz: Q[];
}) {
  return (
    <div className="space-y-6">
      <p className="text-sm text-qcm-muted dark:text-muted-foreground">
        A lesson can have a video, a text, PDF files and a quiz. Students see them together on one page.
        {previewHref ? (
          <>
            {" "}
            <a href={previewHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-qcm-blue underline">
              <Eye className="size-3.5" aria-hidden /> See it as a student
            </a>
          </>
        ) : null}
      </p>
      <Basics lessonId={lessonId} initial={initial} />
      <Files lessonId={lessonId} files={files} />
      <Quiz lessonId={lessonId} quiz={quiz} />
    </div>
  );
}

/* --------------------------------- basics --------------------------------- */

function Basics({ lessonId, initial }: { lessonId: string; initial: { title: string; videoUrl: string; body: string; isFreePreview: boolean } }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [videoUrl, setVideoUrl] = useState(initial.videoUrl);
  const [body, setBody] = useState(initial.body);
  const [free, setFree] = useState(initial.isFreePreview);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const showPreview = /^https:\/\/\S+$/i.test(videoUrl.trim());

  return (
    <form
      className={box}
      data-testid="lesson-basics"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const res = await saveLessonBasics(lessonId, { title, videoUrl, body, isFreePreview: free });
          setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
          if (res.ok) router.refresh();
        });
      }}
    >
      <label className="block text-sm font-semibold text-foreground">
        Lesson title
        <input value={title} onChange={(e) => setTitle(e.target.value)} name="title" className={`${field} h-11`} data-testid="lesson-title" />
      </label>

      <label className="mt-5 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Film className="size-4 text-qcm-blue" aria-hidden /> Video
      </label>
      <input
        value={videoUrl}
        onChange={(e) => setVideoUrl(e.target.value)}
        placeholder="Bunny Stream, YouTube or Vimeo link (leave empty for no video)"
        className={`${field} h-11`}
        data-testid="lesson-video"
        inputMode="url"
      />
      {showPreview && (
        <div className="mt-3 aspect-video overflow-hidden rounded-xl bg-black">
          <iframe src={toVideoEmbed(videoUrl)} title="Video preview" className="size-full" allow="encrypted-media; picture-in-picture" allowFullScreen />
        </div>
      )}

      <label className="mt-5 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Type className="size-4 text-qcm-blue" aria-hidden /> Text
      </label>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={10}
        placeholder="Lesson notes, summary, key points… (line breaks are kept)"
        className={`${field} py-2`}
        data-testid="lesson-body"
      />

      <label className="mt-4 flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} data-testid="lesson-free" />
        Free preview (visible without enrolling)
      </label>

      <div className="mt-4">
        <button type="submit" disabled={pending} className={primary} data-testid="lesson-save">
          {pending ? "Saving…" : "Save title, video and text"}
        </button>
      </div>
      <Msg m={msg} testId="lesson-save-msg" />
    </form>
  );
}

/* ---------------------------------- files ---------------------------------- */

function Files({ lessonId, files }: { lessonId: string; files: FileItem[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [up, setUp] = useState<{ name: string; progress: UploadProgress | null; index: number; count: number } | null>(null);

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setMsg(null);
    let added = 0;
    const files = Array.from(list);
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) {
        setMsg({ ok: false, text: `"${file.name}" is not a PDF. Only PDF files can be added.` });
        continue;
      }
      if (file.size > MAX_PDF_MB * 1024 * 1024) {
        setMsg({ ok: false, text: `"${file.name}" is bigger than ${MAX_PDF_MB} MB. Compress it first.` });
        continue;
      }
      setBusy(`Uploading ${file.name}…`);
      const s = await startPdfUpload(lessonId, file.name, file.size);
      if (!s.ok) {
        setMsg({ ok: false, text: s.error });
        continue;
      }
      setUp({ name: file.name, progress: null, index: i + 1, count: files.length });
      const upl = await resumableUpload({
        bucket: "lesson-files",
        path: s.path,
        token: s.token,
        file,
        contentType: "application/pdf",
        onProgress: (progress) => setUp({ name: file.name, progress, index: i + 1, count: files.length }),
      });
      if (!upl.ok) {
        setMsg({ ok: false, text: `"${file.name}": ${upl.error}` });
        continue;
      }
      const f = await finishPdfUpload(lessonId, upl.path, file.name, file.size);
      if (!f.ok) setMsg({ ok: false, text: f.error });
      else added += 1;
    }
    setBusy(null);
    setUp(null);
    if (input.current) input.current.value = "";
    if (added) {
      setMsg((m) => (m && !m.ok ? m : { ok: true, text: added === 1 ? "PDF added." : `${added} PDFs added.` }));
      router.refresh();
    }
  }

  return (
    <section className={box} data-testid="lesson-files">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <FileText className="size-4 text-qcm-blue" aria-hidden /> PDF files ({files.length})
        </p>
        <button type="button" className={primary} disabled={!!busy} onClick={() => input.current?.click()} data-testid="pdf-pick">
          <Upload className="size-4" aria-hidden /> {busy ? "Uploading…" : "Add PDF"}
        </button>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="hidden" data-testid="pdf-input" onChange={(e) => upload(e.target.files)} />
      </div>
      <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">Up to {MAX_PDF_MB} MB each. Only enrolled students can open them.</p>
      {busy && !up && <p className="mt-3 text-sm text-qcm-muted dark:text-muted-foreground" data-testid="pdf-busy">{busy}</p>}
      {up && <UploadProgressBar name={up.name} progress={up.progress} index={up.index} count={up.count} />}
      {files.length > 0 && (
        <ul className="mt-4 divide-y divide-qcm-line rounded-xl border border-qcm-line dark:divide-white/10 dark:border-white/10">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 p-3" data-testid="pdf-row">
              <FileText className="size-5 shrink-0 text-red-600" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{f.name}</p>
                <p className="text-xs text-qcm-muted dark:text-muted-foreground">{f.isLink ? "Link from before" : prettySize(f.sizeBytes)}</p>
              </div>
              <a href={`/dashboard/courses/lesson-file/${f.id}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-qcm-blue underline">
                Open
              </a>
              <button
                type="button"
                aria-label={`Delete ${f.name}`}
                data-testid="pdf-delete"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(`Delete "${f.name}"?`)) return;
                  start(async () => {
                    const r = await deleteLessonFile(f.id);
                    setMsg(r.ok ? { ok: true, text: "File deleted." } : { ok: false, text: r.error });
                    if (r.ok) router.refresh();
                  });
                }}
                className="text-qcm-muted hover:text-red-600 dark:text-muted-foreground"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Msg m={msg} testId="pdf-msg" />
    </section>
  );
}

/* ----------------------------------- quiz ----------------------------------- */

function Quiz({ lessonId, quiz }: { lessonId: string; quiz: Q[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(quiz.length === 0 ? null : null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <section className={box} data-testid="lesson-quiz">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <ListChecks className="size-4 text-qcm-blue" aria-hidden /> Quiz ({quiz.length} question{quiz.length === 1 ? "" : "s"})
        </p>
        {editing !== "new" && (
          <button type="button" className={primary} onClick={() => { setMsg(null); setEditing("new"); }} data-testid="quiz-add">
            <Plus className="size-4" aria-hidden /> Add question
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-qcm-muted dark:text-muted-foreground">
        2 to 5 options, one or more correct. Students see the correct answers and your explanation after they submit.
      </p>

      {editing === "new" && (
        <QuestionForm
          key="new"
          initial={null}
          onCancel={() => setEditing(null)}
          onSave={async (v) => {
            const r = await addQuizQuestion(lessonId, v);
            if (r.ok) {
              setEditing(null);
              setMsg({ ok: true, text: "Question added." });
              router.refresh();
            }
            return r;
          }}
        />
      )}

      {quiz.length > 0 && (
        <ol className="mt-4 space-y-3">
          {quiz.map((q, i) =>
            editing === q.id ? (
              <li key={q.id}>
                <QuestionForm
                  initial={q}
                  onCancel={() => setEditing(null)}
                  onSave={async (v) => {
                    const r = await updateQuizQuestion(q.id, v);
                    if (r.ok) {
                      setEditing(null);
                      setMsg({ ok: true, text: "Question saved." });
                      router.refresh();
                    }
                    return r;
                  }}
                />
              </li>
            ) : (
              <li key={q.id} className="rounded-xl border border-qcm-line p-4 dark:border-white/10" data-testid="quiz-row">
                <div className="flex items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-qcm-tintbg text-xs font-bold text-qcm-blue dark:bg-tint">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-line break-words text-sm font-medium text-foreground">{q.question}</p>
                    <ul className="mt-2 space-y-1">
                      {q.options.map((o, k) => (
                        <li key={k} className={`flex items-start gap-2 text-sm ${q.correct.includes(k) ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-foreground/80"}`}>
                          <span className="w-4 shrink-0">{LETTERS[k]}.</span>
                          <span className="min-w-0 break-words">{o}</span>
                          {q.correct.includes(k) && <Check className="mt-0.5 size-4 shrink-0" aria-label="correct" />}
                        </li>
                      ))}
                    </ul>
                    {q.explanation && <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-qcm-tintbg p-2 text-xs text-foreground dark:bg-tint">{q.explanation}</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={ghost} onClick={() => { setMsg(null); setEditing(q.id); }} data-testid="quiz-edit">
                    <Pencil className="size-3.5" aria-hidden /> Edit
                  </button>
                  <button type="button" className={ghost} disabled={pending || i === 0} aria-label="Move up" onClick={() => start(async () => { await moveQuizQuestion(q.id, -1); router.refresh(); })}>
                    <ArrowUp className="size-3.5" aria-hidden />
                  </button>
                  <button type="button" className={ghost} disabled={pending || i === quiz.length - 1} aria-label="Move down" onClick={() => start(async () => { await moveQuizQuestion(q.id, 1); router.refresh(); })}>
                    <ArrowDown className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`${ghost} text-red-700 dark:text-red-300`}
                    disabled={pending}
                    data-testid="quiz-delete"
                    onClick={() => {
                      if (!window.confirm("Delete this question?")) return;
                      start(async () => {
                        const r = await deleteQuizQuestion(q.id);
                        setMsg(r.ok ? { ok: true, text: "Question deleted." } : { ok: false, text: r.error });
                        if (r.ok) router.refresh();
                      });
                    }}
                  >
                    <Trash2 className="size-3.5" aria-hidden /> Delete
                  </button>
                </div>
              </li>
            )
          )}
        </ol>
      )}
      <Msg m={msg} testId="quiz-msg" />
    </section>
  );
}

function QuestionForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: Q | null;
  onSave: (v: { question: string; options: string[]; correct: number[]; explanation: string }) => Promise<{ ok: boolean; error?: string }>;
  onCancel: () => void;
}) {
  const [question, setQuestion] = useState(initial?.question ?? "");
  const [options, setOptions] = useState<string[]>(() => {
    const o = [...(initial?.options ?? [])];
    while (o.length < 5) o.push("");
    return o.slice(0, 5);
  });
  const [correct, setCorrect] = useState<Set<number>>(() => new Set(initial?.correct ?? []));
  const [explanation, setExplanation] = useState(initial?.explanation ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="mt-4 rounded-xl border-2 border-qcm-blue/40 p-4"
      data-testid="quiz-form"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await onSave({ question, options, correct: [...correct], explanation });
          if (!r.ok) setError(r.error ?? "Could not save.");
        });
      }}
    >
      <label className="block text-sm font-semibold text-foreground">
        Question
        <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} className={`${field} py-2`} data-testid="quiz-question" />
      </label>
      <p className="mt-4 text-sm font-semibold text-foreground">Options <span className="font-normal text-qcm-muted dark:text-muted-foreground">(tick the correct ones; leave extra lines empty)</span></p>
      <div className="mt-2 space-y-2">
        {options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <label className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-foreground">
              <input
                type="checkbox"
                checked={correct.has(i)}
                aria-label={`Option ${LETTERS[i]} is correct`}
                data-testid={`quiz-correct-${i}`}
                onChange={(e) => {
                  const n = new Set(correct);
                  if (e.target.checked) n.add(i);
                  else n.delete(i);
                  setCorrect(n);
                }}
              />
              {LETTERS[i]}
            </label>
            <input
              value={o}
              onChange={(e) => setOptions(options.map((x, k) => (k === i ? e.target.value : x)))}
              placeholder={`Option ${LETTERS[i]}`}
              className={`${field} mt-0 h-10 min-w-0 flex-1`}
              data-testid={`quiz-option-${i}`}
            />
          </div>
        ))}
      </div>
      <label className="mt-4 block text-sm font-semibold text-foreground">
        Explanation <span className="font-normal text-qcm-muted dark:text-muted-foreground">(shown after the student answers)</span>
        <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={3} className={`${field} py-2`} data-testid="quiz-explanation" />
      </label>
      {error && <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300" data-testid="quiz-form-error">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button type="submit" className={primary} disabled={pending} data-testid="quiz-save">
          {pending ? "Saving…" : "Save question"}
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
          <X className="size-4" aria-hidden /> Cancel
        </button>
      </div>
    </form>
  );
}
