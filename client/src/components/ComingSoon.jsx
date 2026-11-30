import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, RefreshCw, WifiOff } from 'lucide-react';

const btn = 'rounded-md px-5 py-2.5 text-sm font-semibold';

// Shown instead of a 404 when a title or episode is not available (yet).
// With `homeIn`, it takes the viewer to the Home page after that many seconds.
export function ComingSoon({ heading, message, backTo, backLabel, homeIn }) {
  const navigate = useNavigate();
  const [left, setLeft] = useState(homeIn);

  useEffect(() => {
    if (!homeIn) return undefined;
    if (left <= 0) {
      navigate('/', { replace: true });
      return undefined;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [homeIn, left, navigate]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center">
      <Clock size={44} className="text-brand-400" aria-hidden />
      <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">{heading}</h1>
      {message && <p className="mt-2 max-w-md text-slate-400">{message}</p>}
      {homeIn ? <p className="mt-2 text-sm text-slate-500">Taking you to Home in {left}s…</p> : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {backTo && <Link to={backTo} className={`${btn} bg-brand-500 text-white hover:bg-brand-600`}>{backLabel}</Link>}
        <Link to="/" className={`${btn} bg-white/10 text-white hover:bg-white/20`}>Go to Home</Link>
      </div>
    </div>
  );
}

// Shown when the server could not be reached; retries on its own every few seconds.
export function LoadError({ onRetry, every = 10 }) {
  useEffect(() => {
    const t = setTimeout(onRetry, every * 1000);
    return () => clearTimeout(t);
  }, [onRetry, every]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center">
      <WifiOff size={44} className="text-amber-400" aria-hidden />
      <h1 className="mt-4 font-display text-2xl font-bold text-white">Could not load right now</h1>
      <p className="mt-2 max-w-md text-slate-400">Please check your connection. Trying again automatically…</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onRetry} className={`${btn} inline-flex items-center gap-2 bg-brand-500 text-white hover:bg-brand-600`}>
          <RefreshCw size={16} /> Retry now
        </button>
        <Link to="/" className={`${btn} bg-white/10 text-white hover:bg-white/20`}>Go to Home</Link>
      </div>
    </div>
  );
}
