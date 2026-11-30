"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookX, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Layers, Loader2, Lock, Plus, Trash2 } from "lucide-react";

import { addMistakeToDeck, removeAllMistakes, removeMistake } from "@/app/(app)/dashboard/mistakes/actions";
import { FlagQuestion } from "@/components/dashboard/qcm/flag-question";
import { BookmarkButton } from "@/components/dashboard/qcm/bookmark-button";
import { bookmarkedAmong } from "@/app/(app)/dashboard/bookmarks/actions";
import { LANG_KEY, LangToggle } from "@/components/dashboard/lang-toggle";
import { btn, btnGhost, btnSmall, card, heading, muted } from "@/components/flashcards/styles";
import { sanitizeBasicHtml } from "@/lib/exam-format";
import { MISTAKES_PAGE_SIZE, type MistakeEntry, type MistakeOption, type MistakesPage } from "@/lib/mistakes-types";

import { T, useT } from "@/components/i18n/lang-provider";
type DeckChoice = { id: string; title: string };

function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Item({ m, en, decks, canFlashcards, bookmarked = false }: { m: MistakeEntry; en: boolean; decks: DeckChoice[]; canFlashcards: boolean; bookmarked?: boolean }) {
  const tUi = useT();
  const pick = (fr: string | null, enText: string | null) => (en && enText?.trim() ? enText : (fr ?? enText ?? ""));
  const optText = (o: MistakeOption) => pick(o.text, o.textEn);
  const question = pick(m.questionText, m.questionTextEn) || "Question";
  const explanation = pick(m.explanation, m.explanationEn);

  const [showExpl, setShowExpl] = useState(false);
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<string>(decks[0]?.id ?? "new");
  const [added, setAdded] = useState<{ id: string; title: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [removed, setRemoved] = useState(false);
  const [removing, startRemove] = useTransition();
  const router = useRouter();

  function remove() {
    if (!window.confirm(tUi("Remove this question from your Mistakes notebook?"))) return;
    setError(null);
    startRemove(async () => {
      const res = await removeMistake(m.questionId);
      if (!res.ok) return setError(res.error);
      setRemoved(true);
      router.refresh();
    });
  }

  const context = [m.facultyName, m.yearLabel, m.moduleTitle, m.lessonTitle].filter((x): x is string => Boolean(x && x.trim())).join(" · ");
  // Union by deck id: after a save the server also reports the new deck, which must not count twice.
  const inDecks = new Set([...m.deckIds, ...added.map((a) => a.id)]).size;

  function add() {
    setError(null);
    setNotice(null);
    start(async () => {
      const res = await addMistakeToDeck(m.questionId, target);
      if (!res.ok) return setError(res.error);
      setAdded((a) => [...a, { id: res.deckId, title: res.deckTitle }]);
      setNotice(`Added to ${res.deckTitle}.`);
      setAdding(false);
    });
  }

  if (removed) return null;

  return (
    <li className={`${card} !p-4 sm:!p-5`} data-testid="mistake-item">
      <p className="break-words text-[11px] text-qcm-muted dark:text-muted-foreground">
        <T>{context}</T>
        <T>{context ? " · " : ""}</T>
        <T>{fmtDay(m.answeredAt)}</T>
      </p>
      <p className="mt-1.5 whitespace-pre-wrap break-words text-base font-medium text-ink dark:text-foreground">{question}</p>

      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-qcm-danger"><T>Your answer</T></dt>
          <dd className="mt-1 flex flex-wrap gap-1.5">
            {m.selected.length ? (
              m.selected.map((o, i) => (
                <span key={i} className="rounded-md border border-red-300 bg-red-50 px-2 py-1 text-ink dark:border-red-400/40 dark:bg-red-500/10 dark:text-foreground">
                  {optText(o)}
                </span>
              ))
            ) : (
              <span className="text-qcm-muted dark:text-muted-foreground"><T>Not answered</T></span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-qcm-teal"><T>Correct answer</T></dt>
          <dd className="mt-1 flex flex-wrap gap-1.5">
            {m.correct.length ? (
              m.correct.map((o, i) => (
                <span key={i} className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-ink dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-foreground">
                  {optText(o)}
                </span>
              ))
            ) : (
              <span className="text-qcm-muted dark:text-muted-foreground">—</span>
            )}
          </dd>
        </div>
      </dl>

      {showExpl && explanation ? (
        <div
          className="mt-3 rounded-lg bg-qcm-tintbg p-3 text-sm text-foreground dark:bg-tint"
          dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(explanation) }}
        />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-black/10 pt-3 dark:border-white/10">
        {explanation ? (
          <button type="button" className={btnSmall} onClick={() => setShowExpl((s) => !s)} aria-expanded={showExpl}>
            <ChevronDown className={`size-3.5 transition-transform ${showExpl ? "rotate-180" : ""}`} aria-hidden />
            {showExpl ? <T>{"Hide explanation"}</T> : <T>{"Explanation"}</T>}
          </button>
        ) : null}
        {canFlashcards ? (
          <button type="button" className={btnSmall} onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
            <Layers className="size-3.5" aria-hidden /> <T>Add to flashcards</T>
          </button>
        ) : (
          <Link href="/dashboard/subscribe" className={btnSmall} data-testid="flashcards-subscribe-link" title={tUi("Flashcards need an active subscription")}>
            <Lock className="size-3.5" aria-hidden /> <T>Flashcards: subscribe to use</T>
          </Link>
        )}
        <BookmarkButton key={`${m.questionId}-${bookmarked}`} questionId={m.questionId} on={bookmarked} className="ml-auto" />
        <button
          type="button"
          className={`${btnSmall} !text-qcm-danger`}
          onClick={remove}
          disabled={removing}
          data-testid="mistake-delete"
          title={tUi("Remove from the notebook")}
        >
          {removing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />} <T>Delete</T>
        </button>
        {inDecks > 0 ? (
          <span className="inline-flex items-center gap-1 text-xs text-qcm-teal">
            <CheckCircle2 className="size-3.5" aria-hidden /> <T>In </T>{inDecks} <T>deck</T><T>{inDecks === 1 ? "" : "s"}</T>
          </span>
        ) : null}
      </div>

      {adding ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-qcm-line p-3 dark:border-white/15">
          <label className="block min-w-[200px] flex-1 text-sm">
            <span className="mb-1 block text-qcm-muted dark:text-muted-foreground"><T>Deck</T></span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="h-10 w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
              <option value="new">{tUi("New deck: Mistakes")}</option>
            </select>
          </label>
          <button type="button" className={btn} onClick={add} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} <T>Add</T>
          </button>
          <button type="button" className={btnGhost} onClick={() => setAdding(false)} disabled={pending}>
            <T>Cancel</T>
          </button>
          {error ? (
            <p role="alert" className="basis-full text-sm text-qcm-danger">
              <T>{error}</T>
            </p>
          ) : null}
        </div>
      ) : null}
      {error && !adding ? (
        <p role="alert" className="mt-2 text-sm text-qcm-danger" data-testid="mistake-error">
          <T>{error}</T>
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-2 text-sm text-qcm-teal">
          <T>{notice}</T>
        </p>
      ) : null}
      <FlagQuestion questionId={m.questionId} className="mt-3" />
    </li>
  );
}

function DeleteAll({ moduleId, count }: { moduleId: string | null; count: number }) {
  const tUi = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (count === 0) return null;
  return (
    <>
      <button
        type="button"
        className={`${btnGhost} !text-qcm-danger`}
        disabled={pending}
        data-testid="mistakes-delete-all"
        onClick={() => {
          const q = moduleId
            ? tUi("Remove the {0} mistakes of this module from your notebook?").replace("{0}", String(count))
            : tUi("Remove all {0} mistakes from your notebook?").replace("{0}", String(count));
          if (!window.confirm(`${q}\n\n${tUi("Your answers and stats are kept. A question comes back if you get it wrong again.")}`)) return;
          setError(null);
          start(async () => {
            const res = await removeAllMistakes(moduleId);
            if (!res.ok) return setError(res.error);
            router.push("/dashboard/mistakes");
            router.refresh();
          });
        }}
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />} <T>Delete all</T>
      </button>
      {error ? <p role="alert" className="basis-full text-sm text-qcm-danger"><T>{error}</T></p> : null}
    </>
  );
}

export function MistakesView({
  data,
  decks,
  moduleId,
  page,
  canUseFlashcards = true,
}: {
  data: MistakesPage;
  decks: DeckChoice[];
  moduleId: string | null;
  page: number;
  /** False without an active QCM subscription: the add-to-flashcards button becomes a link to the plans. */
  canUseFlashcards?: boolean;
}) {
  const tUi = useT();
  const router = useRouter();
  const [en, setEn] = useState(false);
  const hasEnglish = data.items.some((m) => m.questionTextEn?.trim() || m.explanationEn?.trim());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  useEffect(() => {
    bookmarkedAmong(data.items.map((m) => m.questionId))
      .then((ids) => setSaved(new Set(ids)))
      .catch(() => {});
  }, [data.items]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(LANG_KEY) === "en") setEn(true);
    } catch {
      /* storage can be blocked: stay on French */
    }
  }, []);
  function changeLang(next: boolean) {
    setEn(next);
    try {
      window.localStorage.setItem(LANG_KEY, next ? "en" : "fr");
    } catch {
      /* ignore */
    }
  }

  const pages = Math.max(1, Math.ceil(data.total / MISTAKES_PAGE_SIZE));
  const href = (p: number, mod: string | null) => {
    const q = new URLSearchParams();
    if (mod) q.set("module", mod);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return `/dashboard/mistakes${s ? `?${s}` : ""}`;
  };

  if (data.totalAll === 0) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-dashed border-qcm-line p-12 text-center dark:border-white/15">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-qcm-teal/10 text-qcm-teal">
          <BookX className="size-7" aria-hidden />
        </div>
        <h2 className="mt-5 text-xl font-semibold text-foreground"><T>No mistakes to review</T></h2>
        <p className="mt-2 text-qcm-muted dark:text-foreground/70">
          <T>Questions you do not answer fully correctly appear here. Get them right later and they leave the list on their own.</T>
        </p>
        <Link href="/dashboard/qcm/new" className={`${btn} mt-6`}>
          <T>Start a session</T>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div className="min-w-0">
          <h2 className={heading}>
            {data.totalAll} <T>to review</T>
            {moduleId ? <span className="font-normal text-qcm-muted dark:text-muted-foreground"> <T>· showing </T>{data.total}</span> : null}
          </h2>
          <p className={`${muted} mt-1`}>
            <T>Questions whose latest answer was not fully correct. Answer one fully correctly later and it leaves the list on its own.</T>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasEnglish ? <LangToggle en={en} onChange={changeLang} /> : null}
          <Link href="/dashboard/qcm/new" className={btn}>
            <T>Practice</T>
          </Link>
          <DeleteAll moduleId={moduleId} count={moduleId ? data.total : data.totalAll} />
        </div>
      </section>

      {data.modules.length > 1 ? (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-qcm-muted dark:text-muted-foreground"><T>Module</T></span>
          <select
            value={moduleId ?? ""}
            onChange={(e) => router.push(href(1, e.target.value || null))}
            className="h-10 min-w-[220px] max-w-full rounded-btn border border-qcm-line bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-white/15 dark:text-foreground"
          >
            <option value="">{tUi("All modules ({0})").replace("{0}", String(data.totalAll))}</option>
            {data.modules
              .filter((m) => m.id)
              .map((m) => (
                <option key={m.id} value={m.id ?? ""}>
                  {m.title} ({m.count})
                </option>
              ))}
          </select>
        </label>
      ) : null}

      {data.items.length === 0 ? (
        <p className={muted}><T>No mistakes on this page. </T><Link href={href(1, moduleId)} className="text-qcm-blue underline"><T>Go to the first page</T></Link>.</p>
      ) : (
        <ul className="space-y-3">
          {data.items.map((m) => (
            <Item key={m.questionId} m={m} en={en} decks={decks} canFlashcards={canUseFlashcards} bookmarked={saved.has(m.questionId)} />
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label={tUi("Pages")} className="flex items-center justify-between gap-3 pt-1">
          {page > 1 ? (
            <Link href={href(page - 1, moduleId)} className={btnGhost}>
              <ChevronLeft className="size-4" aria-hidden /> <T>Previous</T>
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-qcm-muted dark:text-muted-foreground">
            <T>Page </T>{page} <T>of </T>{pages}
          </span>
          {page < pages ? (
            <Link href={href(page + 1, moduleId)} className={btnGhost}>
              <T>Next </T><ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
