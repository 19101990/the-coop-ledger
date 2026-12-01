import { parseMoney } from '../utils/money';

interface MoneyInputProps {
  /** The text as typed; read it with parseMoney. */
  value: string;
  onChange: (text: string) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  /** True on the grey page background or in a sheet rather than in a white card: makes it white. */
  onPage?: boolean;
}

/**
 * Euro amount. A text field, because number fields drop or misread a comma in some browsers and
 * accept negatives. Anything but digits and separators is left out while typing.
 */
export default function MoneyInput({ value, onChange, label, placeholder, disabled = false, onPage = false }: MoneyInputProps) {
  const invalid = !disabled && value !== '' && parseMoney(value) === null;

  return (
    <label
      className={`flex h-11 items-center gap-px rounded-lg border px-3 ${onPage ? 'bg-surface' : 'bg-app'} ${
        invalid ? 'border-expense' : 'border-edge focus-within:border-ink'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <span className="font-mono text-muted">€</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={invalid}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        // A minus is kept so the amount shows as invalid, instead of turning -5 into 5.
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,-]/g, ''))}
        className="min-w-0 flex-1 border-0 bg-transparent font-mono text-[15px] text-ink outline-none"
      />
    </label>
  );
}
