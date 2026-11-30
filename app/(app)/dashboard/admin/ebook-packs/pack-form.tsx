"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createBookPack, deleteBookPack, updateBookPack } from "./actions";

type Plan = "exam" | "yearly" | "lifetime";
const PLANS: { plan: Plan; label: string; hint: string }[] = [
  { plan: "exam", label: "Exam access", hint: "each book's exam length" },
  { plan: "yearly", label: "1 Year", hint: "365 days" },
  { plan: "lifetime", label: "Lifetime", hint: "forever" },
];
type BookOpt = { id: string; title: string; author: string; status: string; price: Record<string, number | null> };
const input = "mt-1 h-10 w-full rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15";
const dzd = (n: number) => `${Math.round(n).toLocaleString("en-US")} DZD`;

export function PackForm({
  books,
  pack,
}: {
  books: BookOpt[];
  pack?: { id: string; title: string; description: string | null; prices: Partial<Record<Plan, number>>; active: boolean; bookIds: string[] };
}) {
  const router = useRouter();
  const [title, setTitle] = useState(pack?.title ?? "");
  const [description, setDescription] = useState(pack?.description ?? "");
  const [prices, setPrices] = useState<Record<Plan, string>>({
    exam: pack?.prices.exam !== undefined ? String(pack.prices.exam) : "",
    yearly: pack?.prices.yearly !== undefined ? String(pack.prices.yearly) : "",
    lifetime: pack?.prices.lifetime !== undefined ? String(pack.prices.lifetime) : "",
  });
  const [active, setActive] = useState(pack?.active ?? true);
  const [picked, setPicked] = useState<string[]>(pack?.bookIds ?? []);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();

  // what the chosen books cost one by one, for each option
  const separate = useMemo(() => {
    const out: Record<Plan, number> = { exam: 0, yearly: 0, lifetime: 0 };
    for (const pl of ["exam", "yearly", "lifetime"] as Plan[]) {
      out[pl] = picked.reduce((s, id) => {
        const b = books.find((x) => x.id === id);
        if (!b) return s;
        const own = b.price[pl];
        const vals = Object.values(b.price).filter((x): x is number => x !== null);
        return s + (own ?? (vals.length ? Math.max(...vals) : 0));
      }, 0);
    }
    return out;
  }, [picked, books]);
  const shown = books.filter((b) => !q || `${b.title} ${b.author}`.toLowerCase().includes(q.toLowerCase()));

  function save() {
    setMsg(null);
    start(async () => {
      const v = { title, description, prices, active, bookIds: picked };
      const r = pack ? await updateBookPack(pack.id, v) : await createBookPack(v);
      if (!r.ok) return setMsg({ ok: false, t: r.error });
      setMsg({ ok: true, t: "Saved." });
      if (!pack) router.push(`/dashboard/admin/ebook-packs/${r.id}`);
      else router.refresh();
    });
  }

  return (
    <form
      className="grid max-w-4xl gap-4 rounded-xl border border-qcm-line bg-card p-5 dark:border-white/10"
      data-testid="bpack-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="text-sm font-medium">Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={input} data-testid="bpack-title" /></label>
      <label className="text-sm font-medium">Description (optional)
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={3000} rows={3} className="mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 py-2 text-sm dark:border-white/15" />
      </label>
      <div>
        <p className="text-sm font-medium">Prices (DZD)</p>
        <p className="text-xs text-qcm-muted">Like a single ebook: set a price for each option you want to sell. Leave it empty if the pack isn&apos;t sold with that option.</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {PLANS.map((p) => (
            <label key={p.plan} className="text-sm font-medium">
              {p.label} <span className="font-normal text-qcm-muted">· {p.hint}</span>
              <input
                type="number"
                min={0}
                value={prices[p.plan]}
                onChange={(e) => setPrices((x) => ({ ...x, [p.plan]: e.target.value }))}
                placeholder="Not sold"
                className={input}
                data-testid={`bpack-price-${p.plan}`}
              />
              {picked.length > 0 && (
                <span className="mt-1 block text-xs font-normal text-qcm-muted" data-testid={`bpack-separate-${p.plan}`}>
                  One by one: {dzd(separate[p.plan])}
                  {prices[p.plan].trim() !== "" && separate[p.plan] > Number(prices[p.plan]) ? ` · saves ${dzd(separate[p.plan] - Number(prices[p.plan]))}` : ""}
                </span>
              )}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} data-testid="bpack-active" /> On sale</label>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-sm font-medium">Books in the pack ({picked.length})</p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a book" className="h-9 w-56 rounded-lg border border-qcm-line bg-card px-3 text-sm dark:border-white/15" />
        </div>
        <ul className="mt-2 max-h-80 overflow-y-auto rounded-lg border border-qcm-line dark:border-white/10">
          {shown.map((b) => (
            <li key={b.id} className="border-b border-qcm-line last:border-0 dark:border-white/10">
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked.includes(b.id)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, b.id] : p.filter((x) => x !== b.id)))}
                  data-testid="bpack-book"
                  data-title={b.title}
                />
                <span className="min-w-0 flex-1"><span className="font-medium">{b.title}</span> <span className="text-qcm-muted">· {b.author}</span></span>
                {b.status !== "published" && <span className="rounded bg-amber-500/10 px-1.5 text-xs text-amber-700">{b.status}</span>}
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-qcm-muted">Only published books are shown to students. Each author gets his share of the pack price, in proportion to his book&apos;s own price for the same option.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-qcm-blue px-5 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="bpack-save">Save the pack</button>
        {pack && (
          <button
            type="button"
            disabled={pending}
            className="text-sm font-semibold text-red-700"
            data-testid="bpack-delete"
            onClick={() => {
              if (!window.confirm("Delete this pack? Students who bought it keep their books.")) return;
              start(async () => {
                const r = await deleteBookPack(pack.id);
                if (!r.ok) return setMsg({ ok: false, t: r.error });
                router.push("/dashboard/admin/ebook-packs");
              });
            }}
          >
            Delete
          </button>
        )}
        {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-qcm-teal" : "text-red-700"}`} data-testid="bpack-msg">{msg.t}</p>}
      </div>
    </form>
  );
}
