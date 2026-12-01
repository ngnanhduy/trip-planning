import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { FUND_ID, MAX_MEMBERS, type Deposits, type Member, type Plan } from '../data/types';
import { newId } from '../lib/format';
import { memberColor, memberInUseMessage } from '../lib/split';
import { Icon } from './Icon';

export const MAX_MEMBER_NAME = 40;

/** Adds the names in `text` (separated by commas or new lines), skipping ones already on the list. */
export function addMemberNames(
  members: Member[],
  text: string,
): { members: Member[]; duplicates: string[]; tooMany: boolean } {
  const next = [...members];
  const duplicates: string[] = [];
  let tooMany = false;
  const taken = new Set(members.map((m) => m.name.trim().toLocaleLowerCase()));
  for (const raw of text.split(/[,\n]/)) {
    const name = raw.trim().slice(0, MAX_MEMBER_NAME);
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (taken.has(key)) duplicates.push(name);
    else if (next.length >= MAX_MEMBERS) tooMany = true;
    else {
      taken.add(key);
      next.push({ id: newId('m_'), name });
    }
  }
  return { members: next, duplicates, tooMany };
}

export function MemberAvatar({ member, size = 26 }: { member: Member; size?: number }) {
  return (
    <span
      className="avatar"
      style={{ '--c': memberColor(member.id), '--size': `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      {member.id === FUND_ID ? '💰' : (Array.from(member.name.trim())[0]?.toLocaleUpperCase() ?? '?')}
    </span>
  );
}

interface MembersFieldProps {
  members: Member[];
  onChange: (members: Member[]) => void;
  /** Text typed in the "add" box but not added yet (the form adds it when saving). */
  draft: string;
  onDraftChange: (draft: string) => void;
  /** The trip's plans and deposits: members who paid for or share a plan, or have a deposit, can't be removed. */
  plans: Plan[];
  deposits?: Deposits;
  autoFocus?: boolean;
}

export function MembersField({ members, onChange, draft, onDraftChange, plans, deposits, autoFocus }: MembersFieldProps) {
  const [notice, setNotice] = useState<string | null>(null);

  function add() {
    const result = addMemberNames(members, draft);
    onChange(result.members);
    onDraftChange('');
    setNotice(
      result.tooMany
        ? `A trip can have up to ${MAX_MEMBERS} members.`
        : result.duplicates.length
          ? `Already on the list: ${result.duplicates.join(', ')}.`
          : null,
    );
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // don't submit the form
    if (draft.trim()) add();
  }

  function remove(member: Member) {
    const blocked = memberInUseMessage(member, plans, deposits);
    setNotice(blocked);
    if (!blocked) onChange(members.filter((m) => m.id !== member.id));
  }

  function rename(id: string, name: string) {
    setNotice(null);
    onChange(members.map((m) => (m.id === id ? { ...m, name } : m)));
  }

  return (
    <div className="field">
      <span>
        Members <small className="muted">who's coming; costs are split between them</small>
      </span>
      {members.length > 0 && (
        <ul className="member-edit-list">
          {members.map((m, i) => (
            <li key={m.id} className="member-edit">
              <MemberAvatar member={m} size={24} />
              <input
                value={m.name}
                onChange={(e) => rename(m.id, e.target.value)}
                aria-label={`Member ${i + 1} name`}
                maxLength={MAX_MEMBER_NAME}
              />
              <button
                type="button"
                className="icon-btn danger"
                onClick={() => remove(m)}
                aria-label={`Remove ${m.name || `member ${i + 1}`}`}
                title="Remove"
              >
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {members.length < MAX_MEMBERS && (
        <div className="member-add">
          <input
            autoFocus={autoFocus}
            value={draft}
            onChange={(e) => {
              setNotice(null);
              onDraftChange(e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={members.length ? 'Add someone else' : 'Names, e.g. An, Bình, Chi'}
            aria-label="Add members"
            maxLength={600}
          />
          <button type="button" className="btn sm" onClick={add} disabled={!draft.trim()}>
            <Icon name="plus" size={16} /> Add
          </button>
        </div>
      )}
      {notice && <p className="field-note">{notice}</p>}
    </div>
  );
}
