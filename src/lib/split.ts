import { FUND_ID, type Deposits, type Member, type Plan } from '../data/types';
import { messages } from '../i18n';
import { formatMoney, MONEY_DECIMALS } from './format';

/**
 * Cost splitting. Every plan with a cost is split equally between the members ticked on it
 * (everyone by default). Each person's exact total is rounded once, to whole currency units
 * (đồng, cents…), in a way that keeps the sum equal to the trip total, so nothing goes missing
 * and nobody ends up with odd amounts like 1,189,998 from many small roundings.
 *
 * Deposits: members can put money into a group fund up front, and plans can be paid from it.
 * When there is a fund, everyone settles with the fund: deposit + what they paid − their share,
 * counting every plan (plans not paid yet are expected to be paid from the fund).
 */

const SCALE = 10 ** MONEY_DECIMALS;
const toUnits = (amount: number) => Math.round(amount * SCALE);
const fromUnits = (units: number) => units / SCALE;

/** Stands in for the deposit fund as a payer, or as one side of a payment. */
export const FUND: Member = { id: FUND_ID, name: 'Deposit fund' };
export const isFund = (m: Member | null | undefined) => m?.id === FUND_ID;

export interface PlanSplit {
  /** Who paid: a member, FUND, or null when nobody has paid yet (or the payer is no longer a member). */
  payer: Member | null;
  /** Who shares the cost. All members when `everyone` is true. */
  participants: Member[];
  everyone: boolean;
}

export function resolvePlanSplit(plan: Plan, members: Member[]): PlanSplit {
  const payer = plan.paidBy === FUND_ID ? FUND : (plan.paidBy && members.find((m) => m.id === plan.paidBy)) || null;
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
  /** What they put into the deposit fund. */
  deposit: number;
  /** What they paid for the group themselves (not from the fund). */
  paid: number;
  /**
   * Positive: gets money back. Negative: still has to pay.
   * With a fund: deposit + paid − share. Without: paid − their part of the plans someone has paid for.
   */
  balance: number;
}

export interface Transfer {
  from: Member;
  to: Member;
  amount: number;
}

export interface FundSummary {
  holder: Member | null;
  /** All deposits. */
  collected: number;
  /** Plans paid from the fund. */
  spent: number;
  /** collected − spent: the money the holder should have now. */
  left: number;
}

export interface SplitSummary {
  expenses: Expense[];
  people: PersonTotals[];
  /**
   * Without a fund: the fewest payments that make everyone even for what has been paid so far.
   * With a fund: each person settles with the fund (puts in what they still owe, or gets their refund).
   */
  transfers: Transfer[];
  /** Present when anyone made a deposit or a plan was paid from the fund. */
  fund: FundSummary | null;
  total: number;
  /** Costs already paid, by members or from the fund. */
  paid: number;
  unpaid: number;
  unpaidCount: number;
}

export function computeSplit(plans: Plan[], members: Member[], deposits?: Deposits): SplitSummary {
  // Exact (unrounded) amounts per member, in currency units.
  const exact = new Map(members.map((m) => [m.id, { share: 0, paidShare: 0, paid: 0 }]));
  const expenses: Expense[] = [];
  let total = 0;
  let paid = 0;
  let spent = 0;
  let unpaidCount = 0;

  for (const plan of plans) {
    const amount = plan.cost == null ? 0 : toUnits(plan.cost);
    if (amount === 0) continue;
    const split = resolvePlanSplit(plan, members);
    const part = amount / split.participants.length;
    for (const m of split.participants) {
      const t = exact.get(m.id)!;
      t.share += part;
      if (split.payer) t.paidShare += part;
    }
    if (isFund(split.payer)) spent += amount;
    else if (split.payer) exact.get(split.payer.id)!.paid += amount;
    if (split.payer) paid += amount;
    else unpaidCount++;
    total += amount;
    expenses.push({ ...split, plan, amount: fromUnits(amount) });
  }

  const list = members.map((m) => exact.get(m.id)!);
  const deposit = members.map((m) => toUnits(deposits?.amounts[m.id] ?? 0));
  const collected = deposit.reduce((sum, d) => sum + d, 0);
  const hasFund = collected > 0 || spent > 0;
  // With members, every plan's cost is fully shared out, so shares add up to the total.
  const shares = roundToTotal(list.map((t) => t.share), members.length ? total : 0);
  const balances = hasFund
    ? list.map((t, i) => deposit[i] + t.paid - shares[i])
    : roundToTotal(list.map((t) => t.paid - t.paidShare), 0); // adds up to zero
  const people = members.map((member, i) => ({
    member,
    share: fromUnits(shares[i]),
    deposit: fromUnits(deposit[i]),
    paid: fromUnits(list[i].paid),
    balance: fromUnits(balances[i]),
  }));

  let transfers: Transfer[];
  if (hasFund) {
    const owe = people.filter((p) => p.balance < 0).map((p) => ({ from: p.member, to: FUND, amount: -p.balance }));
    const refunds = people.filter((p) => p.balance > 0).map((p) => ({ from: FUND, to: p.member, amount: p.balance }));
    transfers = [...owe, ...refunds];
  } else {
    transfers = settleUp(members.map((m, i) => ({ member: m, units: balances[i] })));
  }

  return {
    expenses,
    people,
    transfers,
    fund: hasFund
      ? {
          holder: members.find((m) => m.id === deposits?.holder) ?? null,
          collected: fromUnits(collected),
          spent: fromUnits(spent),
          left: fromUnits(collected - spent),
        }
      : null,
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

const joinAnd = (parts: string[], and: string) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`;

/** Explains why a member can't be removed (plans or deposits refer to them), or returns null when they can. */
export function memberInUseMessage(member: Member, plans: Plan[], deposits?: Deposits): string | null {
  const { common, members } = messages();
  const t = members.inUse;
  const { paid, split } = plansUsingMember(member.id, plans);
  const all = [...paid, ...split];
  const reasons: string[] = [];
  const fixes: string[] = [];
  if (all.length) {
    const titles = all.slice(0, 2).map((p) => `"${p.title}"`);
    const more = all.length > 2 ? t.more(all.length - 2) : '';
    const role = paid.length ? (split.length ? t.paidOrShares : t.paid) : t.shares;
    reasons.push(`${role} ${titles.join(', ')}${more}`);
    fixes.push(t.fixPlans(all.length));
  }
  const deposit = deposits?.amounts[member.id] ?? 0;
  if (deposit > 0) {
    reasons.push(t.deposit(formatMoney(deposit)));
    fixes.push(t.fixDeposit);
  }
  if (deposits?.holder === member.id) {
    reasons.push(t.holder);
    fixes.push(t.fixHolder);
  }
  if (reasons.length === 0) return null;
  return t.sentence(member.name, joinAnd(reasons, common.and), joinAnd(fixes, common.and));
}

/** Stable colour for a member's avatar. */
const AVATAR_COLORS = ['#2f7d5b', '#d9622b', '#3a6fd8', '#8b5cf6', '#d63d7a', '#9a6a46', '#0e7c86', '#b45309'];
export function memberColor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}
