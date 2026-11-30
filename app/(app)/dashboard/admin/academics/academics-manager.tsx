"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

import {
  createDiscipline,
  createProgram,
  createProgramYear,
  createUniversity,
  renameDiscipline,
  setDisciplineActive,
  setProgramActive,
  setProgramFaculty,
  setProgramYearActive,
  setUniversityActive,
  updateProgramYear,
  updateUniversity,
  type AcademicAdminResult,
} from "./actions";

export type AdminCatalog = {
  disciplines: { id: string; name: string; isActive: boolean }[];
  universities: { id: string; name: string; city: string; isActive: boolean }[];
  programs: {
    id: string;
    disciplineId: string;
    universityId: string;
    qcmFacultyId: string | null;
    isActive: boolean;
  }[];
  years: {
    id: string;
    programId: string;
    label: string;
    yearNumber: number | null;
    qcmYearId: string | null;
    isActive: boolean;
  }[];
  faculties: { id: string; name: string }[];
  qcmYears: { id: string; label: string; facultyId: string }[];
};

const inputCls =
  "h-10 min-w-0 rounded-lg border border-qcm-line bg-card px-3 text-sm text-foreground outline-none focus:border-qcm-blue focus-visible:ring-2 focus-visible:ring-qcm-blue/40 dark:border-white/15";
const btnCls =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-qcm-blue px-4 text-sm font-medium text-white hover:bg-qcm-blue/90 disabled:opacity-60";
const cardCls = "rounded-xl border border-qcm-line bg-card p-4 dark:border-white/10";

/** Runs a server action, refreshes data, and keeps one error line per control group. */
function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(fn: () => Promise<AcademicAdminResult>, after?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error);
      else {
        after?.();
        router.refresh();
      }
    });
  }
  return { run, pending, error };
}

function Err({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="mt-2 text-sm font-medium text-destructive">
      {text}
    </p>
  ) : null;
}

function ActiveToggle({
  active,
  label,
  onToggle,
  pending,
}: {
  active: boolean;
  label: string;
  onToggle: () => void;
  pending: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={`${label}: ${active ? "active" : "inactive"}`}
      onClick={onToggle}
      disabled={pending}
      className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold disabled:opacity-60 ${
        active
          ? "bg-qcm-teal/15 text-qcm-teal"
          : "bg-black/5 text-qcm-muted dark:bg-white/10 dark:text-foreground/60"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {hint && <p className="text-sm text-qcm-muted dark:text-foreground/60">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------

function DisciplineRow({ d }: { d: AdminCatalog["disciplines"][number] }) {
  const [name, setName] = useState(d.name);
  const { run, pending, error } = useRun();
  return (
    <li className={cardCls}>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Discipline name" value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} flex-1`} />
        <button type="button" disabled={pending || name.trim() === d.name} onClick={() => run(() => renameDiscipline(d.id, name))} className={btnCls}>
          Save
        </button>
        <ActiveToggle active={d.isActive} label={d.name} pending={pending} onToggle={() => run(() => setDisciplineActive(d.id, !d.isActive))} />
      </div>
      <Err text={error} />
    </li>
  );
}

function UniversityRow({ u }: { u: AdminCatalog["universities"][number] }) {
  const [name, setName] = useState(u.name);
  const [city, setCity] = useState(u.city);
  const { run, pending, error } = useRun();
  const dirty = name.trim() !== u.name || city.trim() !== u.city;
  return (
    <li className={cardCls}>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="University name" value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} min-w-[12rem] flex-1`} />
        <input aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className={`${inputCls} w-36`} />
        <button type="button" disabled={pending || !dirty} onClick={() => run(() => updateUniversity(u.id, name, city))} className={btnCls}>
          Save
        </button>
        <ActiveToggle active={u.isActive} label={u.name} pending={pending} onToggle={() => run(() => setUniversityActive(u.id, !u.isActive))} />
      </div>
      <Err text={error} />
    </li>
  );
}

function YearRow({
  y,
  contentYears,
}: {
  y: AdminCatalog["years"][number];
  contentYears: AdminCatalog["qcmYears"];
}) {
  const [label, setLabel] = useState(y.label);
  const [num, setNum] = useState(y.yearNumber?.toString() ?? "");
  const [link, setLink] = useState(y.qcmYearId ?? "");
  const { run, pending, error } = useRun();
  const dirty =
    label.trim() !== y.label || num !== (y.yearNumber?.toString() ?? "") || link !== (y.qcmYearId ?? "");
  return (
    <li className="rounded-lg bg-qcm-softbg p-3 dark:bg-white/5">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Year label" value={label} onChange={(e) => setLabel(e.target.value)} className={`${inputCls} min-w-[9rem] flex-1`} />
        <input aria-label="Year number" type="number" min={1} max={12} value={num} onChange={(e) => setNum(e.target.value)} placeholder="No." className={`${inputCls} w-20`} />
        <select aria-label="Linked QCM content year" value={link} onChange={(e) => setLink(e.target.value)} className={`${inputCls} w-44`}>
          <option value="">No QCM content</option>
          {contentYears.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <button type="button" disabled={pending || !dirty} onClick={() => run(() => updateProgramYear(y.id, label, num === "" ? null : num, link || null))} className={btnCls}>
          Save
        </button>
        <ActiveToggle active={y.isActive} label={y.label} pending={pending} onToggle={() => run(() => setProgramYearActive(y.id, !y.isActive))} />
      </div>
      <Err text={error} />
    </li>
  );
}

function AddYearForm({ programId, contentYears }: { programId: string; contentYears: AdminCatalog["qcmYears"] }) {
  const [label, setLabel] = useState("");
  const [num, setNum] = useState("");
  const [link, setLink] = useState("");
  const { run, pending, error } = useRun();
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="New year label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="New year, e.g. 4th year" className={`${inputCls} min-w-[9rem] flex-1`} />
        <input aria-label="New year number" type="number" min={1} max={12} value={num} onChange={(e) => setNum(e.target.value)} placeholder="No." className={`${inputCls} w-20`} />
        <select aria-label="Link to QCM content year" value={link} onChange={(e) => setLink(e.target.value)} className={`${inputCls} w-44`}>
          <option value="">No QCM content</option>
          {contentYears.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending || !label.trim()}
          onClick={() => run(() => createProgramYear(programId, label, num === "" ? null : num, link || null), () => { setLabel(""); setNum(""); setLink(""); })}
          className={btnCls}
        >
          <Plus className="size-4" aria-hidden /> Add year
        </button>
      </div>
      <Err text={error} />
    </div>
  );
}

function ProgramCard({
  p,
  catalog,
}: {
  p: AdminCatalog["programs"][number];
  catalog: AdminCatalog;
}) {
  const disc = catalog.disciplines.find((d) => d.id === p.disciplineId);
  const uni = catalog.universities.find((u) => u.id === p.universityId);
  const [faculty, setFaculty] = useState(p.qcmFacultyId ?? "");
  const { run, pending, error } = useRun();
  const years = catalog.years.filter((y) => y.programId === p.id);
  const contentYears = catalog.qcmYears.filter((c) => c.facultyId === (p.qcmFacultyId ?? ""));

  return (
    <li className={`${cardCls} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-foreground">
          {disc?.name ?? "—"} <span className="text-qcm-muted dark:text-muted-foreground">at</span> {uni?.name ?? "—"}
        </h3>
        <ActiveToggle active={p.isActive} label={`${disc?.name ?? ""} at ${uni?.name ?? ""}`} pending={pending} onToggle={() => run(() => setProgramActive(p.id, !p.isActive))} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-qcm-muted dark:text-foreground/60" htmlFor={`fac-${p.id}`}>QCM content faculty</label>
        <select id={`fac-${p.id}`} value={faculty} onChange={(e) => setFaculty(e.target.value)} className={`${inputCls} w-52`}>
          <option value="">None yet</option>
          {catalog.faculties.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
        <button type="button" disabled={pending || faculty === (p.qcmFacultyId ?? "")} onClick={() => run(() => setProgramFaculty(p.id, faculty || null))} className={btnCls}>
          Save link
        </button>
      </div>
      <Err text={error} />

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Academic years</p>
        {years.length === 0 ? (
          <p className="text-sm text-qcm-muted dark:text-foreground/60">
            No years yet. Students can&apos;t pick this program until it has at least one active year.
          </p>
        ) : (
          <ul className="space-y-2">
            {years.map((y) => (
              <YearRow key={y.id} y={y} contentYears={contentYears} />
            ))}
          </ul>
        )}
        <AddYearForm programId={p.id} contentYears={contentYears} />
        {!p.qcmFacultyId && (
          <p className="text-xs text-qcm-muted dark:text-foreground/60">
            Link a QCM content faculty above to connect years to existing question banks.
          </p>
        )}
      </div>
    </li>
  );
}

export function AcademicsManager({ catalog }: { catalog: AdminCatalog }) {
  const disc = useRun();
  const [discName, setDiscName] = useState("");
  const uni = useRun();
  const [uniName, setUniName] = useState("");
  const [uniCity, setUniCity] = useState("");
  const prog = useRun();
  const [pDisc, setPDisc] = useState("");
  const [pUni, setPUni] = useState("");
  const [pFac, setPFac] = useState("");

  return (
    <div className="max-w-4xl space-y-10">
      <Section title="Disciplines" hint="For example Medicine, Dentistry, Pharmacy.">
        <ul className="space-y-2">
          {catalog.disciplines.map((d) => (
            <DisciplineRow key={d.id} d={d} />
          ))}
        </ul>
        <div className={cardCls}>
          <div className="flex flex-wrap gap-2">
            <input aria-label="New discipline name" value={discName} onChange={(e) => setDiscName(e.target.value)} placeholder="New discipline" className={`${inputCls} flex-1`} />
            <button type="button" disabled={disc.pending || !discName.trim()} onClick={() => disc.run(() => createDiscipline(discName), () => setDiscName(""))} className={btnCls}>
              <Plus className="size-4" aria-hidden /> Add discipline
            </button>
          </div>
          <Err text={disc.error} />
        </div>
      </Section>

      <Section title="Universities">
        <ul className="space-y-2">
          {catalog.universities.map((u) => (
            <UniversityRow key={u.id} u={u} />
          ))}
        </ul>
        <div className={cardCls}>
          <div className="flex flex-wrap gap-2">
            <input aria-label="New university name" value={uniName} onChange={(e) => setUniName(e.target.value)} placeholder="University name" className={`${inputCls} min-w-[12rem] flex-1`} />
            <input aria-label="New university city" value={uniCity} onChange={(e) => setUniCity(e.target.value)} placeholder="City" className={`${inputCls} w-36`} />
            <button type="button" disabled={uni.pending || !uniName.trim()} onClick={() => uni.run(() => createUniversity(uniName, uniCity), () => { setUniName(""); setUniCity(""); })} className={btnCls}>
              <Plus className="size-4" aria-hidden /> Add university
            </button>
          </div>
          <Err text={uni.error} />
        </div>
      </Section>

      <Section
        title="Programs and academic years"
        hint="A program is a discipline taught at a university. Each program has its own academic years."
      >
        {catalog.programs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-qcm-line p-6 text-center text-sm text-qcm-muted dark:border-white/15 dark:text-muted-foreground">
            No programs yet. Add the first one below.
          </p>
        ) : (
          <ul className="space-y-4">
            {catalog.programs.map((p) => (
              <ProgramCard key={p.id} p={p} catalog={catalog} />
            ))}
          </ul>
        )}

        <div className={cardCls}>
          <p className="mb-3 text-sm font-semibold text-foreground">Add a program</p>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Discipline" value={pDisc} onChange={(e) => setPDisc(e.target.value)} className={`${inputCls} w-44`}>
              <option value="">Discipline</option>
              {catalog.disciplines.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select aria-label="University" value={pUni} onChange={(e) => setPUni(e.target.value)} className={`${inputCls} w-52`}>
              <option value="">University</option>
              {catalog.universities.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
            <select aria-label="QCM content faculty" value={pFac} onChange={(e) => setPFac(e.target.value)} className={`${inputCls} w-52`}>
              <option value="">No QCM content yet</option>
              {catalog.faculties.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <button type="button" disabled={prog.pending || !pDisc || !pUni} onClick={() => prog.run(() => createProgram(pDisc, pUni, pFac || null), () => { setPDisc(""); setPUni(""); setPFac(""); })} className={btnCls}>
              <Plus className="size-4" aria-hidden /> Add program
            </button>
          </div>
          <Err text={prog.error} />
        </div>
      </Section>
    </div>
  );
}
