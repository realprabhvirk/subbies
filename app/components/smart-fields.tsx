"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
} from "react";
import { CalendarDays } from "lucide-react";

import { Field, fieldClasses, type FieldSize } from "./input";
import { reformatWithCaret } from "@/lib/input/caret";
import {
  formatPhoneAsYouType,
  isPhoneSignificant,
  parsePhone,
} from "@/lib/input/phone";
import { formatAbnAsYouType, isAbnSignificant } from "@/lib/input/abn";
import { cleanEmailInput } from "@/lib/input/email";
import { describeDate, isoToInput, parseDateInput } from "@/lib/input/date";
import { parseDurationMonths } from "@/lib/input/number";
import { formatAbn, normalizeAbn } from "@/lib/contractor-details-logic";
import { isEmailShaped } from "@/lib/security/email-shape";

/**
 * Forgiving form fields (Postel's law): type it however you like, the field
 * tidies it, says back how it read it, and flags a problem the moment you
 * leave the box rather than after submit.
 *
 * Every one of these is a convenience layer only. The server action parses
 * the submitted text again with the same pure function (lib/input/*) and that
 * answer is the one that counts.
 *
 * Inline errors follow "reward early, punish late": nothing is flagged while
 * someone is still typing for the first time; after they've left the field
 * once, the check re-runs on every keystroke so the error clears the moment
 * it's fixed. No check here talks to the server, so nothing about whether an
 * account exists can leak through them.
 *
 * Each works controlled (`value` + `onValueChange`) or uncontrolled
 * (`defaultValue`, submitted by `name` in a <form action>).
 */

type BaseProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "size" | "type"
> & {
  id: string;
  label?: React.ReactNode;
  hint?: string;
  /** From the server. Shown when there's no local problem to report. */
  error?: string;
  fieldSize?: FieldSize;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

function useMaybeControlled(props: { value?: string; defaultValue?: string; onValueChange?: (v: string) => void }) {
  const [inner, setInner] = useState(props.defaultValue ?? "");
  const controlled = props.value !== undefined;
  const value = controlled ? props.value! : inner;
  const setValue = (next: string) => {
    if (!controlled) setInner(next);
    props.onValueChange?.(next);
  };
  return [value, setValue] as const;
}

/** Re-spaces the value on each keystroke and keeps the caret where it was. */
function useCaretFormatter(
  value: string,
  setValue: (v: string) => void,
  format: (raw: string) => string,
  isSig: (ch: string) => boolean,
) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const inputType = (e.nativeEvent as InputEvent).inputType;
    const next = reformatWithCaret(value, el.value, el.selectionStart ?? el.value.length, inputType, format, isSig);
    caret.current = next.caret;
    setValue(next.value);
  };

  return { ref, onChange };
}

// --- phone ------------------------------------------------------------------

/**
 * 0412345678 becomes "0412 345 678" as it's typed. Leaving the field settles
 * whatever was typed or pasted ("+61 (0) 412…", "Mob: 0412…") into the same
 * display form. A number read as overseas is said back ("Reads as +1 604 555
 * 0142") so a wrong guess is visible before saving.
 */
export function PhoneField({
  id,
  label,
  hint,
  error,
  fieldSize = "md",
  value: valueProp,
  defaultValue,
  onValueChange,
  onBlur,
  className = "",
  ...rest
}: BaseProps) {
  const [value, setValue] = useMaybeControlled({ value: valueProp, defaultValue, onValueChange });
  const [touched, setTouched] = useState(false);
  const { ref, onChange } = useCaretFormatter(value, setValue, formatPhoneAsYouType, isPhoneSignificant);

  const parsed = parsePhone(value);
  const localError = touched && !parsed.ok ? parsed.error : undefined;
  // Say back how it was read whenever that differs from what's in the box
  // (+61 412… -> 0412…, 6045550142 -> +1 604 555 0142).
  const readsAs =
    parsed.ok && parsed.value !== null
      ? parsed.display !== value.trim()
        ? `Reads as ${parsed.display}`
        : parsed.kind === "intl"
          ? "Overseas number"
          : undefined
      : undefined;
  const shownError = localError ?? error;

  return (
    <Field label={label} htmlFor={id} hint={readsAs ?? hint} error={shownError} size={fieldSize}>
      <input
        {...rest}
        ref={ref}
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete={rest.autoComplete ?? "tel"}
        value={value}
        onChange={onChange}
        onBlur={(e) => {
          setTouched(true);
          if (parsed.ok && parsed.value !== null && parsed.display !== value) setValue(parsed.display);
          onBlur?.(e);
        }}
        aria-invalid={shownError ? true : undefined}
        className={fieldClasses(Boolean(shownError), `font-mono ${className}`, fieldSize)}
      />
    </Field>
  );
}

// --- ABN --------------------------------------------------------------------

/** Groups 2-3-3-3 as it's typed; a pasted "ABN: 12-345-…" settles on blur. */
export function AbnField({
  id,
  label,
  hint,
  error,
  fieldSize = "md",
  value: valueProp,
  defaultValue,
  onValueChange,
  onBlur,
  className = "",
  ...rest
}: BaseProps) {
  const [value, setValue] = useMaybeControlled({ value: valueProp, defaultValue, onValueChange });
  const [touched, setTouched] = useState(false);
  const { ref, onChange } = useCaretFormatter(value, setValue, formatAbnAsYouType, isAbnSignificant);

  const checked = normalizeAbn(value);
  const localError = touched && !checked.ok ? checked.error : undefined;
  const shownError = localError ?? error;

  return (
    <Field label={label} htmlFor={id} hint={hint} error={shownError} size={fieldSize}>
      <input
        {...rest}
        ref={ref}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={onChange}
        onBlur={(e) => {
          setTouched(true);
          if (checked.ok && checked.value && formatAbn(checked.value) !== value) {
            setValue(formatAbn(checked.value));
          }
          onBlur?.(e);
        }}
        aria-invalid={shownError ? true : undefined}
        className={fieldClasses(Boolean(shownError), `font-mono ${className}`, fieldSize)}
      />
    </Field>
  );
}

// --- email ------------------------------------------------------------------

/**
 * A text box with the email keyboard, rather than type="email": the browser's
 * own check refuses a pasted "Jo <jo@x.com>" before we get the chance to
 * tidy it. Leaving the field trims, lowercases and unwraps it. The only check
 * is the address's shape, done locally.
 */
export function EmailField({
  id,
  label,
  hint,
  error,
  fieldSize = "md",
  value: valueProp,
  defaultValue,
  onValueChange,
  onBlur,
  className = "",
  ...rest
}: BaseProps) {
  const [value, setValue] = useMaybeControlled({ value: valueProp, defaultValue, onValueChange });
  const [touched, setTouched] = useState(false);

  const cleaned = cleanEmailInput(value);
  const localError =
    touched && !rest.readOnly && cleaned !== "" && !isEmailShaped(cleaned)
      ? "That doesn't look like an email address. Check for a typo."
      : undefined;
  const shownError = localError ?? error;

  return (
    <Field label={label} htmlFor={id} hint={hint} error={shownError} size={fieldSize}>
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="email"
        autoComplete={rest.autoComplete ?? "email"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={(e) => {
          setTouched(true);
          if (cleaned !== value) setValue(cleaned);
          onBlur?.(e);
        }}
        aria-invalid={shownError ? true : undefined}
        className={fieldClasses(Boolean(shownError), className, fieldSize)}
      />
    </Field>
  );
}

// --- date -------------------------------------------------------------------

type DateFieldProps = Omit<BaseProps, "value" | "defaultValue" | "onValueChange" | "min" | "max"> & {
  /** ISO yyyy-mm-dd. */
  value?: string | null;
  defaultValue?: string | null;
  /** Called with ISO yyyy-mm-dd, or null while the box is empty or unreadable. */
  onValueChange?: (iso: string | null) => void;
  /** ISO bounds for the calendar picker. */
  min?: string;
  max?: string;
  /** An extra rule on a readable date (e.g. "not in the past"); return the message. */
  validate?: (iso: string) => string | null;
};

/**
 * Type a date the Australian way (3/6/27, 03062027, 3 Jun 2027…) or pick it
 * from the calendar button. Under the box: "Reads as Thu 3 Jun 2027", so the
 * day/month order is never a guess. With `name`, the typed text is what's
 * submitted: the server parses it with the same function.
 */
export function DateField({
  id,
  label,
  hint,
  error,
  fieldSize = "md",
  value: valueProp,
  defaultValue,
  onValueChange,
  min,
  max,
  validate,
  onBlur,
  className = "",
  name,
  ...rest
}: DateFieldProps) {
  const [text, setText] = useState(() => isoToInput(valueProp ?? defaultValue ?? null));
  const [touched, setTouched] = useState(false);
  const pickerRef = useRef<HTMLInputElement>(null);

  // A controlled value changed from outside (e.g. a reset): show it.
  const [seen, setSeen] = useState(valueProp);
  if (valueProp !== seen) {
    setSeen(valueProp);
    const current = parseDateInput(text);
    const currentIso = current.ok ? current.iso : null;
    if ((valueProp ?? null) !== currentIso) setText(isoToInput(valueProp ?? null));
  }

  const parsed = parseDateInput(text);
  const ruleError = parsed.ok && parsed.iso && validate ? validate(parsed.iso) : null;
  const localError = touched ? (!parsed.ok ? parsed.error : ruleError ?? undefined) : undefined;
  const readsAs = parsed.ok && parsed.iso ? `Reads as ${describeDate(parsed.iso)}` : undefined;
  const shownError = localError ?? error;

  const update = (next: string) => {
    setText(next);
    const r = parseDateInput(next);
    onValueChange?.(r.ok ? r.iso : null);
  };

  const openPicker = () => {
    const el = pickerRef.current;
    if (!el) return;
    el.value = parsed.ok && parsed.iso ? parsed.iso : "";
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  };

  return (
    <Field label={label} htmlFor={id} hint={readsAs ?? hint} error={shownError} size={fieldSize}>
      <div className="relative">
        <input
          {...rest}
          id={id}
          name={name}
          type="text"
          inputMode="text"
          autoComplete="off"
          placeholder={rest.placeholder ?? "d/m/yyyy"}
          value={text}
          onChange={(e) => update(e.target.value)}
          onBlur={(e) => {
            setTouched(true);
            if (parsed.ok && parsed.iso && isoToInput(parsed.iso) !== text) setText(isoToInput(parsed.iso));
            onBlur?.(e);
          }}
          aria-invalid={shownError ? true : undefined}
          className={fieldClasses(Boolean(shownError), `pr-12 font-mono ${className}`, fieldSize)}
        />
        <button
          type="button"
          onClick={openPicker}
          disabled={rest.disabled}
          aria-label="Pick from a calendar"
          className="pressable absolute inset-y-0 right-0 flex min-w-11 items-center justify-center rounded-r-md px-3 text-ink-muted hover:text-ink disabled:opacity-50"
        >
          <CalendarDays className="h-4.5 w-4.5" strokeWidth={2} aria-hidden />
        </button>
        {/* The browser's own calendar, opened by the button. Never focused or
            submitted itself: what it picks is written into the text box. */}
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden
          min={min}
          max={max}
          onChange={(e) => {
            if (e.target.value) {
              update(isoToInput(e.target.value));
              setTouched(true);
            }
          }}
          className="pointer-events-none absolute bottom-0 left-0 h-px w-full opacity-0"
        />
      </div>
    </Field>
  );
}

// --- duration ---------------------------------------------------------------

/**
 * A number of months: "12", "12 months", "1 year", "18m", "1 year 6 months".
 * Says back what it read ("Reads as 18 months") when that isn't just the
 * number typed. `min`/`max` are the same range the server enforces.
 */
export function MonthsField({
  id,
  label,
  hint,
  error,
  fieldSize = "md",
  value: valueProp,
  defaultValue,
  onValueChange,
  onBlur,
  className = "",
  min,
  max,
  ...rest
}: Omit<BaseProps, "min" | "max"> & { min: number; max: number }) {
  const [value, setValue] = useMaybeControlled({ value: valueProp, defaultValue, onValueChange });
  const [touched, setTouched] = useState(false);

  const parsed = parseDurationMonths(value);
  const months = parsed.ok ? parsed.value : null;
  const inRange = months !== null && months >= min && months <= max;
  const localError =
    touched && (!parsed.ok || months === null || !inRange)
      ? `Enter a number of months between ${min} and ${max}, e.g. 12 or "1 year".`
      : undefined;
  const readsAs =
    months !== null && inRange && String(months) !== value.trim()
      ? `Reads as ${months} ${months === 1 ? "month" : "months"}`
      : undefined;
  const shownError = localError ?? error;

  return (
    <Field label={label} htmlFor={id} hint={readsAs ?? hint} error={shownError} size={fieldSize}>
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={(e) => {
          setTouched(true);
          onBlur?.(e);
        }}
        aria-invalid={shownError ? true : undefined}
        className={fieldClasses(Boolean(shownError), className, fieldSize)}
      />
    </Field>
  );
}
