// D1-compatible adapter over node:sqlite for local development and tests.
// Never used in production (Cloudflare provides the real D1 binding).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

class Stmt {
  args: unknown[] = [];
  constructor(private db: NodeD1, public sql: string) {}
  bind(...args: unknown[]) { const s = new Stmt(this.db, this.sql); s.args = args.map(norm); return s; }
  private st() { this.db.check(); return this.db.raw.prepare(this.sql); }
  async first<T>(col?: string): Promise<T | null> {
    const r = this.st().get(...(this.args as never[])) as Record<string, unknown> | undefined;
    if (!r) return null;
    return (col ? r[col] : { ...r }) as T;
  }
  async all<T>() { return { results: (this.st().all(...(this.args as never[])) as Record<string, unknown>[]).map((r) => ({ ...r })) as T[], success: true, meta: {} }; }
  async run() { return this.runSync(); }
  runSync() {
    const r = this.st().run(...(this.args as never[]));
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}
function norm(v: unknown) { return v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v; }

export class NodeD1 {
  raw: DatabaseSync;
  /** Test hook: simulate the database being unavailable. */
  down = false;
  constructor(path = ':memory:') { this.raw = new DatabaseSync(path); this.raw.exec('PRAGMA foreign_keys=ON'); }
  check() { if (this.down) throw new Error('D1_ERROR: database unavailable'); }
  prepare(sql: string) { return new Stmt(this, sql); }
  async batch(stmts: Stmt[]) {
    this.check();
    this.raw.exec('BEGIN');
    try { const out = stmts.map((s) => s.runSync()); this.raw.exec('COMMIT'); return out; }
    catch (e) { this.raw.exec('ROLLBACK'); throw e; }
  }
  async exec(sql: string) { this.raw.exec(sql); return { count: 0, duration: 0 }; }
  migrate(dir: string) {
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) this.raw.exec(readFileSync(join(dir, f), 'utf8'));
  }
}
export function createNodeD1(path?: string, migrationsDir = new URL('../../migrations', import.meta.url).pathname): D1Database {
  const d = new NodeD1(path); d.migrate(migrationsDir); return d as unknown as D1Database;
}
