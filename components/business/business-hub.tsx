"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BookOpenText, Building2, CheckCircle2, GraduationCap, HardDrive, Megaphone, Percent, Send } from "lucide-react";

import { B2B_PRICES, B2B_TITLE, BUSINESS_TYPES, WILAYAS, dzd, upfrontPrice, type B2BKind, type PromoDay } from "@/lib/b2b";
import { submitB2BRequest } from "@/app/business/actions";
import { EarningsCalculator } from "@/components/business/earnings-calculator";
import { PromoCalendar } from "@/components/business/promo-calendar";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/utils";

const ICON: Record<B2BKind, typeof GraduationCap> = { instructor: GraduationCap, ebook: BookOpenText, promote: Megaphone, academy: Building2 };
const TONE: Record<B2BKind, string> = {
  instructor: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  ebook: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  promote: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  academy: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};
const ORDER: B2BKind[] = ["instructor", "ebook", "promote", "academy"];

function offerLines(kind: B2BKind): { icon: typeof Percent; text: string; vars?: Record<string, string | number> }[] {
  if (kind === "instructor")
    return [
      { icon: HardDrive, text: "{price} per course · {gb} GB of storage", vars: { price: dzd(B2B_PRICES.instructor.perUnit), gb: B2B_PRICES.instructor.storageGb } },
      { icon: Percent, text: "We keep {pct}% of your sales", vars: { pct: B2B_PRICES.instructor.sharePct } },
    ];
  if (kind === "ebook")
    return [
      { icon: BookOpenText, text: "{price} per ebook", vars: { price: dzd(B2B_PRICES.ebook.perUnit) } },
      { icon: Percent, text: "We keep {pct}% of your sales", vars: { pct: B2B_PRICES.ebook.sharePct } },
    ];
  if (kind === "promote")
    return [
      { icon: Megaphone, text: "{price} per day", vars: { price: dzd(B2B_PRICES.promote.day) } },
      { icon: Megaphone, text: "{price} per exam day (students use the exam calculator)", vars: { price: dzd(B2B_PRICES.promote.examDay) } },
    ];
  return [
    { icon: HardDrive, text: "{price} · {gb} GB of storage", vars: { price: dzd(B2B_PRICES.academy.flat), gb: B2B_PRICES.academy.storageGb } },
    { icon: Percent, text: "We keep {pct}% of your sales", vars: { pct: B2B_PRICES.academy.sharePct } },
    { icon: GraduationCap, text: "At least {n} courses", vars: { n: B2B_PRICES.academy.minCourses } },
  ];
}

const input = "mt-1 h-11 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

/** The 4 offers. Choosing one shows its prices, the calculator (or the calendar) and the form. */
export function BusinessHub({ days, initial }: { days: PromoDay[]; initial: B2BKind | null }) {
  const t = useT();
  const lang = useLang();
  const [kind, setKind] = useState<B2BKind | null>(initial);
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const [cal, setCal] = useState(days);
  const [sent, setSent] = useState<{ price: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initial) panel.current?.scrollIntoView({ block: "start" });
  }, [initial]);

  const choose = (k: B2BKind) => {
    setKind(k);
    setSent(null);
    setError(null);
    setQty(k === "academy" ? String(B2B_PRICES.academy.minCourses) : "1");
    try {
      history.replaceState(null, "", `?type=${k}`);
    } catch {
      /* ignore */
    }
    setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };

  const exam = picked.filter((d) => cal.find((x) => x.day === d)?.exam).length;
  const q = Math.max(1, Math.floor(Number(qty) || 1));
  const price = kind ? upfrontPrice(kind, { quantity: q, days: picked.length - exam, examDays: exam }) : 0;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!kind) return;
    const fd = new FormData(e.currentTarget);
    const g = (k: string) => String(fd.get(k) ?? "");
    start(async () => {
      setError(null);
      const r = await submitB2BRequest({
        kind,
        fullName: g("full_name"),
        email: g("email"),
        phone: g("phone"),
        wilaya: g("wilaya"),
        businessType: g("business_type"),
        socials: g("socials"),
        messenger: g("messenger"),
        message: g("message"),
        quantity: kind === "promote" ? null : q,
        days: kind === "promote" ? picked : [],
        website: g("website"),
      });
      if (!r.ok) {
        setError(t(r.error));
        if (r.takenDays?.length) {
          setCal((c) => c.map((d) => (r.takenDays!.includes(d.day) ? { ...d, taken: true } : d)));
          setPicked((p) => p.filter((d) => !r.takenDays!.includes(d)));
        }
        return;
      }
      setSent({ price: r.price });
      if (kind === "promote") {
        setCal((c) => c.map((d) => (picked.includes(d.day) ? { ...d, taken: true } : d)));
        setPicked([]);
      }
      panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="b2b-cards">
        {ORDER.map((k) => {
          const Icon = ICON[k];
          return (
            <li key={k}>
              <button
                type="button"
                onClick={() => choose(k)}
                aria-pressed={kind === k}
                className={cn("flex h-full w-full flex-col items-start rounded-2xl border bg-card p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md", kind === k ? "border-qcm-blue ring-2 ring-qcm-blue/30" : "border-qcm-line dark:border-white/10")}
                data-testid={`b2b-card-${k}`}
              >
                <span className={cn("flex size-11 items-center justify-center rounded-xl", TONE[k])}><Icon className="size-5" aria-hidden /></span>
                <span className="mt-3 text-lg font-bold text-foreground">{t(B2B_TITLE[k])}</span>
                <ul className="mt-2 space-y-1 text-sm text-qcm-muted dark:text-muted-foreground">
                  {offerLines(k).map((l) => <li key={l.text}>{t(l.text, l.vars)}</li>)}
                </ul>
                <span className="mt-auto pt-4 text-sm font-semibold text-qcm-blue">{t("Start")} →</span>
              </button>
            </li>
          );
        })}
      </ul>

      {kind && (
        <div ref={panel} className="mt-10 scroll-mt-24" data-testid="b2b-panel" data-kind={kind}>
          <h2 className="text-2xl font-extrabold text-foreground">{t(B2B_TITLE[kind])}</h2>
          {sent ? (
            <div className="mt-4 rounded-2xl border border-qcm-teal/40 bg-qcm-teal/10 p-6" role="status" data-testid="b2b-sent">
              <CheckCircle2 className="size-8 text-qcm-teal" aria-hidden />
              <p className="mt-2 text-lg font-semibold text-foreground">{t("Request sent!")}</p>
              <p className="mt-1 text-sm text-foreground">
                {t("We will contact you on your Telegram / WhatsApp or by email within 48 hours to finish everything.")}
                {sent.price > 0 ? ` ${t("Estimated price: {p}.", { p: dzd(sent.price) })}` : ""}
              </p>
              <button type="button" onClick={() => setSent(null)} className="mt-4 text-sm font-semibold text-qcm-blue">{t("Send another request")}</button>
            </div>
          ) : (
            <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="flex flex-col gap-4">
                {kind === "promote" ? (
                  <PromoCalendar days={cal} selected={picked} onChange={setPicked} lang={lang} />
                ) : (
                  <EarningsCalculator
                    key={kind}
                    pct={kind === "ebook" ? B2B_PRICES.ebook.sharePct : kind === "academy" ? B2B_PRICES.academy.sharePct : B2B_PRICES.instructor.sharePct}
                    what={kind === "ebook" ? "ebook" : "course"}
                    defaultPrice={kind === "ebook" ? 1500 : 3500}
                  />
                )}
              </div>

              <form onSubmit={submit} className="rounded-2xl border border-qcm-line bg-card p-4 dark:border-white/10 sm:p-5" data-testid="b2b-form">
                <p className="font-semibold text-foreground">{t("Your details")}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium text-foreground sm:col-span-2">{t("Full name")}<input name="full_name" required autoComplete="name" className={input} data-testid="b2b-name" /></label>
                  <label className="text-sm font-medium text-foreground">{t("Email")}<input name="email" type="email" required autoComplete="email" className={input} data-testid="b2b-email" /></label>
                  <label className="text-sm font-medium text-foreground">{t("Phone number")}<input name="phone" type="tel" required autoComplete="tel" placeholder="05 / 06 / 07 …" className={input} data-testid="b2b-phone" /></label>
                  <label className="text-sm font-medium text-foreground">{t("Wilaya")}
                    <select name="wilaya" required defaultValue="" className={input} data-testid="b2b-wilaya">
                      <option value="" disabled>{t("Choose…")}</option>
                      {WILAYAS.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-medium text-foreground">{t("Type of business")}
                    <select name="business_type" required defaultValue="" className={input} data-testid="b2b-type">
                      <option value="" disabled>{t("Choose…")}</option>
                      {BUSINESS_TYPES[kind].map((b) => <option key={b} value={b}>{t(b)}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-medium text-foreground sm:col-span-2">{t("Your business pages (Facebook, Instagram, website…)")}
                    <textarea name="socials" required rows={2} placeholder="https://facebook.com/… · https://instagram.com/…" className="mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 py-2 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15" data-testid="b2b-socials" />
                  </label>
                  <label className="text-sm font-medium text-foreground sm:col-span-2">{t("Your personal Telegram or WhatsApp")}
                    <input name="messenger" required placeholder="@username · 0555 …" className={input} data-testid="b2b-messenger" />
                  </label>
                  {kind !== "promote" && (
                    <label className="text-sm font-medium text-foreground">
                      {kind === "ebook" ? t("How many ebooks?") : t("How many courses?")}
                      <input type="number" min={kind === "academy" ? B2B_PRICES.academy.minCourses : 1} max={500} value={qty} onChange={(e) => setQty(e.target.value)} className={input} data-testid="b2b-qty" />
                    </label>
                  )}
                  <label className="text-sm font-medium text-foreground sm:col-span-2">{t("Message (optional)")}
                    <textarea name="message" rows={3} className="mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 py-2 text-base text-foreground outline-none focus:border-qcm-blue dark:border-white/15" />
                  </label>
                  {/* left empty by people; bots fill it */}
                  <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute left-[-9999px] h-0 w-0 opacity-0" />
                </div>
                <div className="mt-4 rounded-xl bg-black/[0.03] p-3 text-sm dark:bg-white/5" data-testid="b2b-price">
                  <span className="text-qcm-muted">{t("To pay")}: </span>
                  <span className="font-bold text-foreground">{kind === "promote" && picked.length === 0 ? "—" : dzd(price)}</span>
                  {kind === "academy" && q < B2B_PRICES.academy.minCourses && <span className="ml-2 text-red-700">{t("At least {n} courses", { n: B2B_PRICES.academy.minCourses })}</span>}
                  <span className="block text-xs text-qcm-muted">{t("Nothing is paid now: we contact you first.")}</span>
                </div>
                {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200" data-testid="b2b-error">{error}</p>}
                <button type="submit" disabled={pending || (kind === "promote" && picked.length === 0)} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-qcm-blue text-base font-semibold text-white disabled:opacity-50" data-testid="b2b-submit">
                  <Send className="size-4" aria-hidden /> {pending ? t("Sending…") : t("Send my request")}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
