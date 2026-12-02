/** Plan categories. Their names are translated: `t.categories[id]` (src/i18n). */
export const CATEGORIES = [
  { id: 'sightseeing', emoji: '📸', color: '#2f7d5b' },
  { id: 'food', emoji: '🍜', color: '#d9622b' },
  { id: 'cafe', emoji: '☕', color: '#9a6a46' },
  { id: 'activity', emoji: '🧗', color: '#3a6fd8' },
  { id: 'transport', emoji: '🚌', color: '#5b6b7a' },
  { id: 'stay', emoji: '🏡', color: '#8b5cf6' },
  { id: 'shopping', emoji: '🛍️', color: '#d63d7a' },
  { id: 'other', emoji: '📝', color: '#6b7280' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];
export type Category = (typeof CATEGORIES)[number];

export function getCategory(id: string): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

/** A person on the trip. Plans refer to members by id, so renaming someone keeps their costs. */
export interface Member {
  id: string;
  name: string;
}

export const MAX_MEMBERS = 50;

/** `paidBy` value for a plan paid from the deposit fund (the money members put in up front). */
export const FUND_ID = '@fund';

/** The group fund: what each member deposited, and who holds the money. */
export interface Deposits {
  /** Member id of the person holding the deposited money, or ''. */
  holder: string;
  /** Amount each member put in, by member id. Missing = nothing. */
  amounts: Record<string, number>;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  /** YYYY-MM-DD or '' */
  startDate: string;
  /** YYYY-MM-DD or '' */
  endDate: string;
  description: string;
  /** The people sharing the costs. */
  members: Member[];
  deposits: Deposits;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}

export interface Plan {
  id: string;
  tripId: string;
  /** YYYY-MM-DD, or '' for an unscheduled idea */
  date: string;
  /** HH:mm or '' */
  time: string;
  title: string;
  location: string;
  category: CategoryId;
  /** Total cost for the group (not per person). */
  cost: number | null;
  /** Member id of who paid, FUND_ID when paid from the deposits, or '' when nobody has paid yet. */
  paidBy: string;
  /** Member ids sharing the cost. Empty = everyone on the trip (including people added later). */
  splitWith: string[];
  notes: string;
  /** Photo URLs (receipts, bills, bank QR codes…) */
  images: string[];
  /** Ticked off: the group has been there. */
  visited: boolean;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}

/** Someone wants to go to an idea. */
export interface Vote {
  id: string;
  planId: string;
  /** The voter's name (the name they set in the app). */
  voter: string;
  createdAt: string;
}

/** Names are typed by hand, so "duy " and "Duy" are the same person. */
export const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
