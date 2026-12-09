// Thin helpers over the D1 API. D1 has no interactive transactions, so all
// state changes use conditional UPDATEs (compare-and-set) and atomic batch().
export type Db = D1Database;
export type Stmt = D1PreparedStatement;

export async function one<T>(db: Db, sql: string, ...args: unknown[]): Promise<T | null> {
  return (await db.prepare(sql).bind(...args).first<T>()) ?? null;
}
export async function all<T>(db: Db, sql: string, ...args: unknown[]): Promise<T[]> {
  return (await db.prepare(sql).bind(...args).all<T>()).results ?? [];
}
export async function run(db: Db, sql: string, ...args: unknown[]): Promise<number> {
  const r = await db.prepare(sql).bind(...args).run();
  return r.meta?.changes ?? 0;
}
export function stmt(db: Db, sql: string, ...args: unknown[]): Stmt {
  return db.prepare(sql).bind(...args);
}
export async function batch(db: Db, stmts: Stmt[]): Promise<number[]> {
  const res = await db.batch(stmts);
  return res.map((r) => r.meta?.changes ?? 0);
}
export function isUniqueViolation(e: unknown): boolean {
  return /UNIQUE constraint failed/i.test(String((e as Error)?.message ?? e));
}
