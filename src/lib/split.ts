import type { Member, Plan } from '../data/types';
import { MONEY_DECIMALS } from './format';

/**
 * Cost splitting. Every plan with a cost is split equally between the members ticked on it
 * (everyone by default). Each person's exact total is rounded once, to whole currency units
 * (đồng, cents…), in a way that keeps the sum equal to the trip total, so nothing goes missing
 * and nobody ends up with odd amounts like 1,189,998 from many small roundings.
 */

const SCALE = 10 ** MONEY_DECIMALS;
const toUnits = (amount: number) => Math.round(amount * SCALE);
const fromUnits = (units: number) => units / SCALE;

export interface PlanSplit {
  /** Who paid, or null when nobody has paid yet (or the payer is no longer a member). */
  payer: Member | null;
  /** Who shares the cost. All members when `everyone` is true. */
  participants: Member[];
  everyone: boolean;
}

export function resolvePlanSplit(plan: Plan, members: Member[]): PlanSplit {
  const payer = (plan.paidBy && members.find((m) => m.id === plan.paidBy)) || null;
  const chosen = new Set(plan.splitWith);
  const picked = members.filter((m) => chosen.has(m.id));
  // Ids that no longer match a member are ignored; if none are left the plan falls back to everyone.
  const everyone = picked.length === 0 || picked.length === members.length;
  return { payer, participants: everyone ? members : picked, everyone };
}

/**
 * Rounds each value to a whole number so that the results add up to `target` (largest remainder
 * method): round everything down, then give the missing units to the values that lost the most.
 */
function roundToTotal(values: number[], target: number): number[] {
  const rounded = values.map((v) => Math.floor(v + 1e-6)); // 1e-6: ignore float noise like 2.9999999
  if (rounded.length === 0) return rounded;
  const order = values.map((v, i) => ({ i, rest: v - rounded[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  const n = order.length;
  let missing = target - rounded.reduce((sum, v) => sum + v, 0);
  // Normally 0 ≤ missing < n; the second loop only handles float edge cases.
  for (let k = 0; missing > 0; k++, missing--) rounded[order[k % n].i]++;
  for (let k = 0; missing < 0; k++, missing++) rounded[order[n - 1 - (k % n)].i]--;
  return rounded;
}

export interface Expense extends PlanSplit {
  plan: Plan;
  amount: number;
}

export interface PersonTotals {
  member: Member;
  /** Their part of every plan with a cost: what the trip costs them. */
  share: number;
  /** What they paid for the group. */
  paid: number;
  /** paid − their part of the plans someone has paid for. Positive: gets money back. Negative: owes. */
  balance: number;
}

export interface Transfer {
  from: Member;
  to: Member;
  amount: number;
}

export interface SplitSummary {
  expenses: Expense[];
  people: PersonTotals[];
  /** The fewest payments that make everyone even, based on what has been paid so far. */
  transfers: Transfer[];
  total: number;
  paid: number;
  unpaid: number;
  unpaidCount: number;
}

export function computeSplit(plans: Plan[], members: Member[]): SplitSummary {
  // Exact (unrounded) amounts per member, in currency units.
  const exact = new Map(members.map((m) => [m.id, { share: 0, paid: 0, balance: 0 }]));
  const expenses: Expense[] = [];
  let total = 0;
  let paid = 0;
  let unpaidCount = 0;

  for (const plan of plans) {
    const amount = plan.cost == null ? 0 : toUnits(plan.cost);
    if (amount === 0) continue;
    const split = resolvePlanSplit(plan, members);
    const part = amount / split.participants.length;
    for (const m of split.participants) {
      const t = exact.get(m.id)!;
      t.share += part;
      if (split.payer) t.balance -= part;
    }
    if (split.payer) {
      const t = exact.get(split.payer.id)!;
      t.paid += amount;
      t.balance += amount;
      paid += amount;
    } else {
      unpaidCount++;
    }
    total += amount;
    expenses.push({ ...split, plan, amount: fromUnits(amount) });
  }

  const list = members.map((m) => exact.get(m.id)!);
  // With members, every plan's cost is fully shared out, so shares add up to the total and balances to zero.
  const shares = roundToTotal(list.map((t) => t.share), members.length ? total : 0);
  const balances = roundToTotal(list.map((t) => t.balance), 0);
  const people = members.map((member, i) => ({
    member,
    share: fromUnits(shares[i]),
    paid: fromUnits(list[i].paid),
    balance: fromUnits(balances[i]),
  }));

  return {
    expenses,
    people,
    transfers: settleUp(members.map((m, i) => ({ member: m, units: balances[i] }))),
    total: fromUnits(total),
    paid: fromUnits(paid),
    unpaid: fromUnits(total - paid),
    unpaidCount,
  };
}

/** Greedy matching of the biggest debtor with the biggest creditor: at most (people − 1) payments. */
function settleUp(balances: { member: Member; units: number }[]): Transfer[] {
  const creditors = balances.filter((b) => b.units > 0).sort((a, b) => b.units - a.units);
  const debtors = balances
    .filter((b) => b.units < 0)
    .map((b) => ({ member: b.member, units: -b.units }))
    .sort((a, b) => b.units - a.units);
  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < creditors.length && j < debtors.length) {
    const amount = Math.min(creditors[i].units, debtors[j].units);
    transfers.push({ from: debtors[j].member, to: creditors[i].member, amount: fromUnits(amount) });
    creditors[i] = { ...creditors[i], units: creditors[i].units - amount };
    debtors[j].units -= amount;
    if (creditors[i].units === 0) i++;
    if (debtors[j].units === 0) j++;
  }
  return transfers;
}

/** Plans that refer to a member. A member can only be removed when none do. */
export function plansUsingMember(memberId: string, plans: Plan[]): { paid: Plan[]; split: Plan[] } {
  return {
    paid: plans.filter((p) => p.paidBy === memberId),
    split: plans.filter((p) => p.paidBy !== memberId && p.splitWith.includes(memberId)),
  };
}

/** Explains why a member can't be removed, or returns null when they can. */
export function memberInUseMessage(member: Member, plans: Plan[]): string | null {
  const { paid, split } = plansUsingMember(member.id, plans);
  const all = [...paid, ...split];
  if (all.length === 0) return null;
  const titles = all.slice(0, 2).map((p) => `"${p.title}"`);
  const more = all.length > 2 ? ` and ${all.length - 2} more` : '';
  const role = paid.length ? (split.length ? 'paid for or shares' : 'paid for') : 'shares';
  return `${member.name} ${role} ${titles.join(', ')}${more}. Change ${all.length === 1 ? 'that plan' : 'those plans'} first, then remove them.`;
}

/** Stable colour for a member's avatar. */
const AVATAR_COLORS = ['#2f7d5b', '#d9622b', '#3a6fd8', '#8b5cf6', '#d63d7a', '#9a6a46', '#0e7c86', '#b45309'];
export function memberColor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}
