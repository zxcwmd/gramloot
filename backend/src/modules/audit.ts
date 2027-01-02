import { all, run } from '../db/database.js';
import { randomToken } from '../lib/crypto.js';
import type { UserRow } from './mappers.js';

export function logAudit(actorId: string | null, action: string, target?: string | null, payload?: unknown): void {
  run(
    'INSERT INTO admin_audit (id, actor_id, action, target, payload) VALUES (?, ?, ?, ?, ?)',
    `aud_${randomToken(8)}`,
    actorId,
    action,
    target ?? null,
    payload === undefined ? null : JSON.stringify(payload),
  );
}

export interface AuditEntry {
  id: string;
  action: string;
  target: string | null;
  payload: string | null;
  created_at: string;
  actor_name: string | null;
  actor_username: string | null;
}

export function listAudit(limit = 100): AuditEntry[] {
  return all<AuditEntry>(
    `SELECT a.id, a.action, a.target, a.payload, a.created_at,
            u.first_name AS actor_name, u.username AS actor_username
     FROM admin_audit a LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC, a.rowid DESC LIMIT ?`,
    Math.min(Math.max(1, limit), 300),
  );
}

export function toAuditView(entry: AuditEntry) {
  return {
    id: entry.id,
    action: entry.action,
    target: entry.target,
    payload: entry.payload ? safeParse(entry.payload) : null,
    createdAt: entry.created_at,
    actor: entry.actor_username ? `@${entry.actor_username}` : entry.actor_name ?? 'system',
  };
}

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export type { UserRow };
