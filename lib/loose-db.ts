import { createClient } from "@/lib/supabase/server";

/**
 * A small, loosely-typed view of the Supabase client for tables that are not
 * in the generated types yet. Same pattern the rest of the app uses, written
 * once. Row-level security still applies: this is the signed-in user's client.
 */
export type DbError = { message: string; code?: string } | null;
export type DbResult = { data: unknown; error: DbError; count?: number | null };

export interface LooseQuery extends PromiseLike<DbResult> {
  select(columns?: string, opts?: { count?: "exact"; head?: boolean }): LooseQuery;
  insert(values: unknown): LooseQuery;
  upsert(values: unknown, opts?: { onConflict?: string; ignoreDuplicates?: boolean }): LooseQuery;
  update(values: unknown): LooseQuery;
  delete(): LooseQuery;
  eq(column: string, value: unknown): LooseQuery;
  is(column: string, value: null | boolean): LooseQuery;
  gte(column: string, value: unknown): LooseQuery;
  lte(column: string, value: unknown): LooseQuery;
  lt(column: string, value: unknown): LooseQuery;
  gt(column: string, value: unknown): LooseQuery;
  neq(column: string, value: unknown): LooseQuery;
  in(column: string, values: unknown[]): LooseQuery;
  order(column: string, opts?: { ascending?: boolean }): LooseQuery;
  limit(n: number): LooseQuery;
  single(): LooseQuery;
  maybeSingle(): LooseQuery;
}

export interface LooseDb {
  from(table: string): LooseQuery;
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<DbResult>;
}

export async function looseClient(): Promise<LooseDb> {
  return (await createClient()) as unknown as LooseDb;
}
