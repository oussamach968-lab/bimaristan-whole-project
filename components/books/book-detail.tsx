"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Check, CheckCircle2, CloudDownload, Loader2, Lock, Send, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { T, useT } from "@/components/i18n/lang-provider";
import { BuyerCount } from "@/components/shared/buyer-count";
import { OfflineInstallHint } from "@/components/pwa/offline-install-hint";
import { PdfReader } from "@/components/dashboard/courses/pdf-reader";
import { PromoCodeField, type AppliedPromo } from "@/components/dashboard/promo/promo-code-field";
import { getBookFree, payBookWithCard, payBookWithWallet } from "@/app/(app)/dashboard/books/actions";
import { startManualBookPayment } from "@/app/(app)/dashboard/payments/actions";
import { previewPromo } from "@/app/(app)/dashboard/promo-actions";
import { isMobileDevice, listSaved, offlineSupported, removeSaved, saveChapter } from "@/lib/offline-books";

type Plan = "exam" | "yearly" | "lifetime";
export type BookView = {
  id: string;
  slug: string;
  title: string;
  author: string;
  description: string | null;
  cover: string | null;
  year: string | null;
  kind: string;
  language: string;
  examDays: number;
  plans: { plan: Plan; price: number }[];
  free: boolean;
  published: boolean;
};
type ChapterView = { id: string; title: string; free: boolean; hasFile: boolean; sizeBytes: number | null };

const PLAN_NAME: Record<Plan, string> = { exam: "Exam Access", yearly: "Yearly", lifetime: "Lifetime" };
/** dd/mm/yyyy in Algeria time (written by hand so server and phone show the same). */
const algiersDay = (d: Date) => {
  const a = new Date(d.getTime() + 3_600_000).toISOString();
  return `${a.slice(8, 10)}/${a.slice(5, 7)}/${a.slice(0, 4)}`;
};
const dz = (n: number) => `${Math.round(n).toLocaleString("en-US")} DZD`;

/** A book cover drawn as a real book: spine, page edges, a soft shadow. */
export function BookCover({ src, title, author, className }: { src: string | null; title: string; author: string; className?: string }) {
  return (
    <div className={cn("relative [perspective:1200px]", className)}>
      <div className="relative aspect-[3/4] w-full origin-left rounded-r-md rounded-l-sm shadow-[12px_16px_30px_-10px_rgba(60,40,10,0.55)] transition-transform duration-500 [transform:rotateY(-14deg)] hover:[transform:rotateY(-4deg)]">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={title} className="absolute inset-0 size-full rounded-r-md rounded-l-sm object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col justify-between rounded-r-md rounded-l-sm bg-gradient-to-br from-[#7a3b1d] to-[#3d1d0e] p-4 text-[#f6e7c8]">
            <p className="font-serif text-lg font-bold leading-tight">{title}</p>
            <p className="text-xs opacity-80">{author}</p>
          </div>
        )}
        {/* spine */}
        <span aria-hidden className="absolute inset-y-0 left-0 w-3 rounded-l-sm bg-gradient-to-r from-black/40 via-black/10 to-transparent" />
        {/* page edges */}
        <span aria-hidden className="absolute -right-1.5 bottom-1 top-1 w-1.5 rounded-r-sm bg-[repeating-linear-gradient(0deg,#fdf8ee_0px,#fdf8ee_1px,#e8dcc4_2px)]" />
      </div>
    </div>
  );
}

export function BookDetail({
  book,
  chapters,
  access,
  payment,
  watermark,
  buyers = 0,
}: {
  book: BookView;
  chapters: ChapterView[];
  access: { full: boolean; editor: boolean; plan: string | null; expiresAt: string | null; expired: boolean };
  payment: { slickpay: boolean; wallet: boolean; manual: ("baridimob" | "ccp")[]; openPaymentId: string | null };
  watermark: string | null;
  /** How many students already have this book. */
  buyers?: number;
}) {
  const tUi = useT();
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>(book.plans.find((p) => p.plan === "yearly")?.plan ?? book.plans[0]?.plan ?? "yearly");
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [reading, setReading] = useState<ChapterView | null>(null);
  const [mobile, setMobile] = useState(false);
  const [desktopTab, setDesktopTab] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<string | null>(null);
  const [offMsg, setOffMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const price = book.plans.find((p) => p.plan === plan)?.price ?? 0;
  const final = promo ? promo.final : price;
  const owned = access.full;

  useEffect(() => {
    setMobile(isMobileDevice() && offlineSupported());
    setDesktopTab(!isMobileDevice() && offlineSupported());
    void listSaved().then((rows) => setSaved(new Set(rows.map((r) => r.chapterId))));
  }, []);

  const afterBuy = (res: { ok: boolean; error?: string; paymentUrl?: string }) => {
    if (!res.ok) setError(res.error ?? "Something went wrong.");
    else if (res.paymentUrl) window.location.href = res.paymentUrl;
    else router.refresh();
  };
  const buy = (fn: () => Promise<{ ok: boolean; error?: string } & Record<string, unknown>>) => {
    setError(null);
    start(async () => afterBuy((await fn()) as { ok: boolean; error?: string; paymentUrl?: string }));
  };
  const payManual = (method: "baridimob" | "ccp") => {
    setError(null);
    start(async () => {
      const r = await startManualBookPayment(book.id, plan, method, promo?.code ?? null);
      if (!r.ok) setError(r.error);
      else router.push(`/dashboard/payments/${r.paymentId}`);
    });
  };

  async function saveOne(c: ChapterView) {
    setOffMsg(null);
    setSaving(c.id);
    const r = await saveChapter(c.id);
    setSaving(null);
    if (!r.ok) setOffMsg({ ok: false, text: r.error });
    else setSaved((s) => new Set(s).add(c.id));
    return r.ok;
  }
  async function saveAll() {
    let n = 0;
    for (const c of chapters) if (c.hasFile && !saved.has(c.id) && (await saveOne(c))) n++;
    if (n) setOffMsg({ ok: true, text: `${n} chapter(s) saved on this device.` });
  }

  const canRead = (c: ChapterView) => c.hasFile && (owned || (c.free && book.published));
  const expires = access.expiresAt ? new Date(access.expiresAt) : null;
  const planSub = (p: Plan) => (p === "exam" ? `${book.examDays} days` : p === "yearly" ? "1 year" : "Forever");

  return (
    <div className="-mx-4 -my-7 min-h-[calc(100vh-55px)] bg-[#f7f1e6] px-4 py-8 text-[#2b2118] sm:-mx-6 sm:px-6 lg:-mx-[57px] lg:-my-10 lg:px-[57px] lg:py-12 dark:bg-[#17130f] dark:text-[#f3e9d8]" data-testid="book-page">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* the book */}
        <div className="min-w-0">
          <div className="flex flex-col gap-8 sm:flex-row">
            <BookCover src={book.cover} title={book.title} author={book.author} className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-52" />
            <div className="min-w-0">
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-[#7a3b1d] px-3 py-1 text-[#f6e7c8]" data-testid="book-kind"><T>{book.kind}</T></span>
                {book.year && <span className="rounded-full border border-[#c9b89a] px-3 py-1"><T>{book.year}</T></span>}
                <span className="rounded-full border border-[#c9b89a] px-3 py-1 uppercase">{book.language}</span>
              </div>
              <h1 className="mt-4 font-serif text-3xl font-bold leading-tight sm:text-4xl" data-testid="book-title">{book.title}</h1>
              <p className="mt-2 font-serif text-lg italic opacity-80">
                <T>by</T> <span data-testid="book-author">{book.author}</span>
              </p>
              {book.description && <p className="mt-5 whitespace-pre-line leading-relaxed opacity-90">{book.description}</p>}
              <p className="mt-4 text-sm opacity-70">
                {chapters.length} <T>chapter</T>{chapters.length === 1 ? "" : "s"} · <T>Read inside Bimaristan only, with your notes and highlights</T>
              </p>
            </div>
          </div>

          {/* table of contents */}
          <section className="mt-10 rounded-2xl bg-[#fffaf0] p-5 shadow-[0_1px_0_#e7dcc8,0_10px_30px_-20px_rgba(60,40,10,0.5)] dark:bg-white/5 sm:p-7" data-testid="toc">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-2xl font-bold"><T>Contents</T></h2>
              {owned && mobile && chapters.length > 1 && (
                <button type="button" onClick={() => void saveAll()} disabled={!!saving} className="inline-flex items-center gap-2 rounded-full border border-[#7a3b1d] px-4 py-1.5 text-xs font-semibold text-[#7a3b1d] disabled:opacity-60 dark:border-[#e7c9a0] dark:text-[#e7c9a0]" data-testid="save-all">
                  <CloudDownload className="size-4" aria-hidden /> <T>Save the whole book offline</T>
                </button>
              )}
            </div>
            {owned && mobile && (
              <p className="mt-2 flex items-center gap-2 text-xs opacity-70">
                <CloudDownload className="size-3.5" aria-hidden /> <T>Saved chapters stay inside the app (not in your device's files) and open without internet. Your access is checked again every 3 days.</T>
              </p>
            )}
            {owned && desktopTab && !access.editor && chapters.some((c) => c.hasFile) && <OfflineInstallHint what="books" compact className="mt-2 opacity-70" />}
            {offMsg && <p role={offMsg.ok ? "status" : "alert"} className={cn("mt-3 text-sm", offMsg.ok ? "text-emerald-800 dark:text-emerald-300" : "text-red-700 dark:text-red-300")} data-testid="offline-msg"><T>{offMsg.text}</T></p>}
            {chapters.length === 0 ? (
              <p className="mt-4 text-sm opacity-70"><T>No chapters yet.</T></p>
            ) : (
              <ol className="mt-4 flex flex-col">
                {chapters.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-3 border-b border-dashed border-[#e2d5bd] py-3 last:border-0 dark:border-white/10" data-testid="toc-row">
                    <span className="w-7 shrink-0 font-serif text-lg font-bold opacity-60">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.title}</span>
                      {c.free && !owned && <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300"><T>Free preview</T></span>}
                    </span>
                    {canRead(c) ? (
                      <>
                        {owned && mobile && (
                          saved.has(c.id) ? (
                            <button type="button" aria-label={tUi("Remove from this device")} title={tUi("Remove from this device")} onClick={async () => { await removeSaved(c.id); setSaved((s) => { const n = new Set(s); n.delete(c.id); return n; }); }} className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-900" data-testid="saved-chip">
                              <Check className="size-3.5" aria-hidden /> <T>Offline</T> <Trash2 className="size-3" aria-hidden />
                            </button>
                          ) : (
                            <button type="button" onClick={() => void saveOne(c)} disabled={!!saving} aria-label={tUi("Save offline")} title={tUi("Save offline")} className="rounded-full p-1.5 text-[#7a3b1d] hover:bg-[#7a3b1d]/10 disabled:opacity-50 dark:text-[#e7c9a0]" data-testid="save-offline">
                              {saving === c.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CloudDownload className="size-4" aria-hidden />}
                            </button>
                          )
                        )}
                        <button type="button" onClick={() => setReading(c)} className="inline-flex items-center gap-1.5 rounded-full bg-[#7a3b1d] px-4 py-1.5 text-xs font-semibold text-[#f6e7c8] hover:bg-[#62301a]" data-testid="toc-read">
                          <BookOpen className="size-3.5" aria-hidden /> <T>Read</T>
                        </button>
                      </>
                    ) : (
                      <Lock className="size-4 opacity-50" aria-label={tUi("Locked")} />
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* buying box */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="relative overflow-hidden rounded-2xl bg-[#fffaf0] p-6 shadow-[0_10px_40px_-20px_rgba(60,40,10,0.6)] dark:bg-white/5" data-testid="buy-box">
            <span aria-hidden className="absolute right-6 top-0 h-14 w-7 bg-[#a3402b] [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]" />
            {owned ? (
              <div data-testid="owned">
                <p className="flex items-center gap-2 font-serif text-xl font-bold"><CheckCircle2 className="size-5 text-emerald-700" aria-hidden /> {access.editor ? <T>Your book</T> : <T>In your library</T>}</p>
                {!access.editor && (
                  <p className="mt-2 text-sm opacity-80">
                    {expires ? <><T>Access until</T> {algiersDay(expires)}</> : <T>Access for life</T>}
                  </p>
                )}
                {chapters.some((c) => c.hasFile) && (
                  <button type="button" onClick={() => setReading(chapters.find((c) => c.hasFile) ?? null)} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#f6e7c8] hover:bg-[#62301a]" data-testid="start-reading">
                    <BookOpen className="size-4" aria-hidden /> <T>Start reading</T>
                  </button>
                )}
                <Link href="/dashboard/books" className="mt-3 block text-center text-sm font-semibold underline underline-offset-4"><T>My books</T></Link>
              </div>
            ) : !book.published ? (
              <p className="text-sm opacity-80"><T>This book is not on sale yet.</T></p>
            ) : book.free ? (
              <div>
                <p className="font-serif text-3xl font-bold"><T>Free</T></p>
                <BuyerCount count={buyers} kind="enrolled" className="mt-2 opacity-80" />
                <button type="button" disabled={pending} onClick={() => buy(() => getBookFree(book.id, plan, null))} className="mt-5 w-full rounded-xl bg-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#f6e7c8] disabled:opacity-60" data-testid="get-free">
                  <T>Add to my library</T>
                </button>
              </div>
            ) : (
              <div>
                {access.expired && <p className="mb-3 rounded-lg bg-amber-100 px-3 py-2 text-xs font-medium text-amber-900"><T>Your access has ended. Choose a plan to read it again.</T></p>}
                <BuyerCount count={buyers} className="mb-3 opacity-80" />
                <p className="font-serif text-lg font-bold"><T>Choose your access</T></p>
                <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label={tUi("Plans")}>
                  {book.plans.map((p) => (
                    <button
                      key={p.plan}
                      type="button"
                      role="radio"
                      aria-checked={plan === p.plan}
                      onClick={() => setPlan(p.plan)}
                      data-testid={`plan-${p.plan}`}
                      className={cn(
                        "flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left transition-colors",
                        plan === p.plan ? "border-[#7a3b1d] bg-[#7a3b1d]/5" : "border-[#e2d5bd] hover:border-[#c9b89a] dark:border-white/15"
                      )}
                    >
                      <span>
                        <span className="block text-sm font-semibold"><T>{PLAN_NAME[p.plan]}</T></span>
                        <span className="block text-xs opacity-70"><T>{planSub(p.plan)}</T></span>
                      </span>
                      <span className="font-serif text-lg font-bold">{p.price > 0 ? dz(p.price) : <T>Free</T>}</span>
                    </button>
                  ))}
                </div>

                {price > 0 && (
                  <div className="mt-4">
                    <PromoCodeField watch={plan} onChange={setPromo} check={(code) => previewPromo(code, { kind: "book", refId: book.id, plan })} />
                  </div>
                )}

                <div className="mt-4 flex items-baseline justify-between border-t border-dashed border-[#e2d5bd] pt-4 dark:border-white/10">
                  <span className="text-sm opacity-80"><T>Total</T></span>
                  <span className="font-serif text-2xl font-bold" data-testid="book-total">{final > 0 ? dz(final) : <T>Free</T>}</span>
                </div>

                {payment.openPaymentId ? (
                  <Link href={`/dashboard/payments/${payment.openPaymentId}`} className="mt-4 block rounded-xl bg-amber-100 px-4 py-3 text-center text-sm font-semibold text-amber-900">
                    <T>You have a BaridiMob / CCP payment in progress. Continue</T>
                  </Link>
                ) : final <= 0 ? (
                  <button type="button" disabled={pending} onClick={() => buy(() => getBookFree(book.id, plan, promo?.code ?? null))} className="mt-4 w-full rounded-xl bg-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#f6e7c8] disabled:opacity-60" data-testid="get-free">
                    <T>Get it free with this code</T>
                  </button>
                ) : (
                  <div className="mt-4 flex flex-col gap-2">
                    {payment.wallet && (
                      <button type="button" disabled={pending} onClick={() => buy(() => payBookWithWallet(book.id, plan, promo?.code ?? null))} className="w-full rounded-xl bg-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#f6e7c8] hover:bg-[#62301a] disabled:opacity-60" data-testid="pay-wallet">
                        <T>Pay with wallet</T>
                      </button>
                    )}
                    {payment.slickpay && (
                      <button type="button" disabled={pending} onClick={() => buy(() => payBookWithCard(book.id, plan, promo?.code ?? null))} className="w-full rounded-xl border-2 border-[#7a3b1d] px-4 py-3 text-sm font-semibold text-[#7a3b1d] disabled:opacity-60 dark:border-[#e7c9a0] dark:text-[#e7c9a0]" data-testid="pay-card">
                        <T>Pay with card (SATIM)</T>
                      </button>
                    )}
                    {payment.manual.map((m) => (
                      <button key={m} type="button" disabled={pending} onClick={() => payManual(m)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#c9b89a] px-4 py-3 text-sm font-semibold disabled:opacity-60 dark:border-white/20" data-testid={`pay-${m}`}>
                        <Send className="size-4" aria-hidden /> {m === "baridimob" ? <T>Pay with BaridiMob</T> : <T>Pay with CCP</T>}
                      </button>
                    ))}
                  </div>
                )}
                {pending && <p className="mt-3 flex items-center gap-2 text-xs opacity-70"><Loader2 className="size-3.5 animate-spin" aria-hidden /> <T>Processing…</T></p>}
              </div>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300" data-testid="buy-error"><T>{error}</T></p>}
          </div>
        </aside>
      </div>

      {reading && <PdfReader doc={{ kind: "book", id: reading.id }} name={`${book.title} — ${reading.title}`} watermark={watermark} onClose={() => setReading(null)} />}
    </div>
  );
}
