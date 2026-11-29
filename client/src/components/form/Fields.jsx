import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

const inputClass =
  'w-full rounded-md border border-white/10 bg-ink-800 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:opacity-60';

export const TextField = forwardRef(function TextField({ label, error, hint, className = '', ...props }, ref) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-300">{label}</label>
      <input ref={ref} id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} className={inputClass} {...props} />
      {error ? <p id={`${id}-err`} className="mt-1 text-xs text-red-400">{error}</p> : hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
});

export function PasswordField({ label = 'Password', error, hint, ...props }) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-300">{label}</label>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} aria-invalid={!!error} className={`${inputClass} pr-11`} {...props} />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-white"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error ? <p className="mt-1 text-xs text-red-400">{error}</p> : hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, options, className = '', ...props }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-300">{label}</label>
      <select id={id} className={inputClass} {...props}>
        {options.map((o) => {
          const [value, text] = Array.isArray(o) ? o : [o, o];
          return <option key={value} value={value}>{text}</option>;
        })}
      </select>
    </div>
  );
}

export function SubmitButton({ loading, children, className = '', variant = 'primary', ...props }) {
  const styles = variant === 'primary'
    ? 'bg-brand-500 text-white hover:bg-brand-600'
    : variant === 'danger' ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25' : 'bg-white/10 text-white hover:bg-white/20';
  return (
    <button
      type="submit"
      disabled={loading || props.disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${styles} ${className}`}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function FormAlert({ type = 'error', children }) {
  if (!children) return null;
  const color = type === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  return <div role="alert" className={`rounded-md border px-3.5 py-2.5 text-sm ${color}`}>{children}</div>;
}

export const LANGUAGES = ['Hindi', 'English', 'Tamil', 'Telugu', 'Bengali', 'Punjabi', 'Bhojpuri', 'Marathi', 'Kannada', 'Malayalam', 'Gujarati'];
