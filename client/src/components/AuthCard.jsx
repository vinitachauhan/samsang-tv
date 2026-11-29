import Logo from './Logo';
import { BRAND } from '../config/brand';

// Shared shell for Login, Signup, Forgot / Reset password and Verify email pages.
export default function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="relative flex min-h-[80vh] items-center justify-center px-4 py-12">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,var(--color-brand-700),transparent_55%)] opacity-50" />
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-ink-900/95 p-6 shadow-2xl sm:p-8">
        <div className="text-center">
          <Logo size="lg" />
          <p className="mt-1 text-xs text-slate-500">{BRAND.tagline}</p>
          <h1 className="mt-5 font-display text-2xl font-bold text-white">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
        </div>
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 border-t border-white/5 pt-5 text-center text-sm text-slate-400">{footer}</div>}
      </div>
    </div>
  );
}

// Development helper: when SMTP isn't configured the API returns the email link directly.
export function DevLink({ href, label }) {
  if (!href) return null;
  const path = (() => {
    try {
      const u = new URL(href);
      return u.pathname + u.search;
    } catch {
      return href;
    }
  })();
  return (
    <p className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
      Dev mode (email is not set up): <a href={path} className="font-semibold underline">{label}</a>
    </p>
  );
}
