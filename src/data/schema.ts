import { normalizeDate, normalizeTime } from '../lib/dates';
import { parseCost } from '../lib/format';
import { parseImageList, serializeImageList, type Row } from './tables';
import { getCategory, type Deposits, type Member, type Plan, type Trip, type Vote } from './types';

// Table/column definitions live in tables.ts so the server can share them.
export * from './tables';

const str = (v: unknown) => (v == null ? '' : String(v)).trim();

function parseJsonArray(value: string): unknown[] | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Reads a members value: a JSON list of {id, name}, or (if edited by hand in the database)
 * names separated by commas or new lines. A hand-typed name is also its id, so
 * `paidBy` / `splitWith` can use the same names.
 */
export function parseMembers(value: string | undefined): Member[] {
  const v = str(value);
  if (!v) return [];
  const items = parseJsonArray(v) ?? v.split(/[,\n]/);
  const members: Member[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
    const name = str(obj ? obj.name : item);
    const id = str(obj ? obj.id : item) || name;
    if (!name || seen.has(id)) continue;
    seen.add(id);
    members.push({ id, name });
  }
  return members;
}

export function serializeMembers(members: Member[]): string {
  return members.length ? JSON.stringify(members.map(({ id, name }) => ({ id, name }))) : '';
}

export const emptyDeposits = (): Deposits => ({ holder: '', amounts: {} });

/** Reads a deposits value: JSON {holder, amounts: {memberId: amount}}. Anything else counts as no deposits. */
export function parseDeposits(value: string | undefined): Deposits {
  const deposits = emptyDeposits();
  try {
    const parsed: unknown = JSON.parse(str(value) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return deposits;
    const obj = parsed as Record<string, unknown>;
    deposits.holder = str(obj.holder);
    if (obj.amounts && typeof obj.amounts === 'object') {
      for (const [id, raw] of Object.entries(obj.amounts as Record<string, unknown>)) {
        const amount = typeof raw === 'number' ? raw : parseCost(str(raw));
        if (amount != null && Number.isFinite(amount) && amount > 0) deposits.amounts[id] = amount;
      }
    }
  } catch {
    /* not JSON */
  }
  return deposits;
}

export function serializeDeposits(d: Deposits): string {
  const amounts = Object.fromEntries(Object.entries(d.amounts).filter(([, v]) => v > 0));
  return d.holder || Object.keys(amounts).length ? JSON.stringify({ holder: d.holder, amounts }) : '';
}

/** Reads a list of member ids: a JSON list, or ids/names separated by commas or new lines. */
export function parseIdList(value: string | undefined): string[] {
  const v = str(value);
  if (!v) return [];
  const items = parseJsonArray(v) ?? v.split(/[,\n]/);
  return [...new Set(items.map(str).filter(Boolean))];
}

export function serializeIdList(ids: string[]): string {
  return ids.length ? JSON.stringify(ids) : '';
}

/** Reads a yes/no value: empty, "0", "false" or "no" is no; anything else (e.g. "1", "x", "yes") is yes. */
export function parseFlag(value: string | undefined): boolean {
  return !/^(0|false|no)?$/i.test(str(value));
}

export function serializeFlag(on: boolean): string {
  return on ? '1' : '';
}

export function rowToTrip(r: Row): Trip {
  return {
    id: str(r.id),
    name: str(r.name) || 'Untitled trip',
    destination: str(r.destination),
    startDate: normalizeDate(str(r.startDate)),
    endDate: normalizeDate(str(r.endDate)),
    description: str(r.description),
    members: parseMembers(r.members),
    deposits: parseDeposits(r.deposits),
    createdBy: str(r.createdBy),
    createdAt: str(r.createdAt),
    updatedBy: str(r.updatedBy),
    updatedAt: str(r.updatedAt),
  };
}

export function tripToRow(t: Trip): Row {
  return {
    id: t.id,
    name: t.name,
    destination: t.destination,
    startDate: t.startDate,
    endDate: t.endDate,
    description: t.description,
    members: serializeMembers(t.members),
    deposits: serializeDeposits(t.deposits),
    createdBy: t.createdBy,
    createdAt: t.createdAt,
    updatedBy: t.updatedBy,
    updatedAt: t.updatedAt,
  };
}

export function rowToPlan(r: Row): Plan {
  return {
    id: str(r.id),
    tripId: str(r.tripId),
    date: normalizeDate(str(r.date)),
    time: normalizeTime(str(r.time)),
    title: str(r.title) || 'Untitled plan',
    location: str(r.location),
    category: getCategory(str(r.category).toLowerCase()).id,
    cost: parseCost(str(r.cost)),
    paidBy: str(r.paidBy),
    splitWith: parseIdList(r.splitWith),
    notes: str(r.notes),
    images: parseImageList(r.images),
    visited: parseFlag(r.visited),
    createdBy: str(r.createdBy),
    createdAt: str(r.createdAt),
    updatedBy: str(r.updatedBy),
    updatedAt: str(r.updatedAt),
  };
}

export function planToRow(p: Plan): Row {
  return {
    id: p.id,
    tripId: p.tripId,
    date: p.date,
    time: p.time,
    title: p.title,
    location: p.location,
    category: p.category,
    cost: p.cost == null ? '' : String(p.cost),
    paidBy: p.paidBy,
    splitWith: serializeIdList(p.splitWith),
    notes: p.notes,
    images: serializeImageList(p.images),
    visited: serializeFlag(p.visited),
    createdBy: p.createdBy,
    createdAt: p.createdAt,
    updatedBy: p.updatedBy,
    updatedAt: p.updatedAt,
  };
}

export function rowToVote(r: Row): Vote {
  return { id: str(r.id), planId: str(r.planId), voter: str(r.voter), createdAt: str(r.createdAt) };
}

export function voteToRow(v: Vote): Row {
  return { id: v.id, planId: v.planId, voter: v.voter, createdAt: v.createdAt };
}

/** Sort by date (unscheduled last), then time (no time last), then creation time. */
export function comparePlans(a: Plan, b: Plan): number {
  if (a.date !== b.date) return !a.date ? 1 : !b.date ? -1 : a.date.localeCompare(b.date);
  if (a.time !== b.time) return !a.time ? 1 : !b.time ? -1 : a.time.localeCompare(b.time);
  return a.createdAt.localeCompare(b.createdAt);
}
