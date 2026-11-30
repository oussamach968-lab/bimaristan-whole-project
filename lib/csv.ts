/**
 * Tiny CSV writer for admin exports.
 *  - Text cells that start with = + - @ (or a tab / CR) get a leading ' so a
 *    spreadsheet never runs them as a formula (CSV injection).
 *  - Numbers are written as they are (a negative number is not "text").
 *  - A UTF-8 BOM is added so Excel shows French / Arabic names correctly.
 */
export type CsvCell = string | number | null | undefined;

export function csvCell(v: CsvCell, sep: string): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (s.includes('"') || s.includes("\n") || s.includes("\r") || s.includes(sep)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function csvLine(cells: CsvCell[], sep: string): string {
  return cells.map((c) => csvCell(c, sep)).join(sep);
}

export const CSV_BOM = "﻿";
