// Structured JSON logs. Never pass secrets or tokens here; known sensitive keys are redacted.
const SENSITIVE = /token|secret|password|authorization|cookie|contact/i;
export type Level = 'info' | 'warn' | 'error';
export const logSink: { lines: string[]; capture: boolean } = { lines: [], capture: false };
export function log(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) clean[k] = SENSITIVE.test(k) ? '[redacted]' : v;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...clean });
  if (logSink.capture) logSink.lines.push(line); else (level === 'error' ? console.error : console.log)(line);
}
