/** Which past papers a session draws from: some exam years and/or ordinary vs rattrapage. */
export type SessionFilter = {
  years: string[];
  type: "regular" | "rattrapage" | null;
};

const YEAR_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._\-/]{0,19}$/u;
export const MAX_FILTER_YEARS = 12;

/** Reads ?years=2024,2025&stype=regular|rattrapage. Anything odd is ignored. */
export function parseSessionFilter(years?: string | null, stype?: string | null): SessionFilter {
  const list = (years ?? "")
    .split(",")
    .map((y) => y.trim())
    .filter((y) => YEAR_RE.test(y));
  return {
    years: Array.from(new Set(list)).slice(0, MAX_FILTER_YEARS),
    type: stype === "regular" || stype === "rattrapage" ? stype : null,
  };
}

export const isFilterActive = (f: SessionFilter | null | undefined) =>
  !!f && (f.years.length > 0 || f.type !== null);
