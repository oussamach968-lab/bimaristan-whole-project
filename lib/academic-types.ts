/**
 * Shared (client + server safe) types for the academic profile feature.
 * Pure types and one helper — no server imports.
 */

export type CatalogDiscipline = { id: string; name: string; slug: string };

/** A discipline at a university (e.g. Medicine @ Constantine). */
export type CatalogProgram = {
  id: string;
  disciplineId: string;
  universityId: string;
  universityName: string;
  city: string | null;
};

export type CatalogYear = {
  id: string;
  programId: string;
  label: string;
  yearNumber: number | null;
};

/** Only ACTIVE entries — what a student is allowed to pick. */
export type AcademicCatalog = {
  disciplines: CatalogDiscipline[];
  programs: CatalogProgram[];
  years: CatalogYear[];
};

export type AcademicSelection = {
  disciplineId: string | null;
  programId: string | null;
  yearId: string | null;
};

/** What the profile currently says, with display names resolved. */
export type AcademicSummary = {
  programId: string;
  yearId: string;
  disciplineName: string;
  universityName: string;
  yearLabel: string;
};

/**
 * complete   — profile confirmed
 * incomplete — student must run onboarding
 * unknown    — could not be read (e.g. migration not applied yet). Callers
 *              must FAIL OPEN on this so a database problem never locks
 *              every student out of the app.
 */
export type AcademicStatus =
  | { state: "complete"; summary: AcademicSummary | null }
  | { state: "incomplete" }
  | { state: "unknown" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}
