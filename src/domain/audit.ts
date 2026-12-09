import { stmt, type Db } from '../lib/db';
import { shortId } from '../lib/crypto';
export function auditStmt(db: Db, now: number, actor: string, action: string, target: string | null, detail?: unknown) {
  return stmt(db, 'INSERT INTO audit_log (id,actor,action,target,detail,created_at) VALUES (?,?,?,?,?,?)',
    shortId('AU'), actor, action, target, detail === undefined ? null : JSON.stringify(detail), now);
}
