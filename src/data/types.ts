export const CATEGORIES = [
  { id: 'sightseeing', label: 'Sightseeing', emoji: '📸', color: '#2f7d5b' },
  { id: 'food', label: 'Food', emoji: '🍜', color: '#d9622b' },
  { id: 'cafe', label: 'Café', emoji: '☕', color: '#9a6a46' },
  { id: 'activity', label: 'Activity', emoji: '🧗', color: '#3a6fd8' },
  { id: 'transport', label: 'Transport', emoji: '🚌', color: '#5b6b7a' },
  { id: 'stay', label: 'Stay', emoji: '🏡', color: '#8b5cf6' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#d63d7a' },
  { id: 'other', label: 'Other', emoji: '📝', color: '#6b7280' },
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
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}
