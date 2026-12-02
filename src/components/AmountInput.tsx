import type { InputHTMLAttributes } from 'react';
import { MONEY_DECIMALS, cleanAmount } from '../lib/format';

type AmountInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  value: string;
  onChange: (value: string) => void;
};

/** A money box that only takes numbers: anything else typed or pasted is dropped (see cleanAmount). */
export function AmountInput({ value, onChange, ...rest }: AmountInputProps) {
  return (
    <input
      {...rest}
      type="text"
      // Phones show a number pad, with a decimal key only when the currency has decimals.
      inputMode={MONEY_DECIMALS > 0 ? 'decimal' : 'numeric'}
      value={value}
      onChange={(e) => {
        const input = e.target;
        const raw = input.value;
        const cleaned = cleanAmount(raw);
        if (cleaned !== raw) {
          // Keep the cursor where it was, less the characters dropped before it (it would jump to the end).
          const caret = cleanAmount(raw.slice(0, input.selectionStart ?? raw.length)).length;
          requestAnimationFrame(() => {
            if (document.activeElement === input) input.setSelectionRange(caret, caret);
          });
        }
        onChange(cleaned);
      }}
    />
  );
}
