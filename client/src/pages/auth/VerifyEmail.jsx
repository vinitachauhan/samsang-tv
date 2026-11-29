import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import AuthCard from '../../components/AuthCard';
import { authApi } from '../../services/authService';
import { errorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function VerifyEmail() {
  const token = useSearchParams()[0].get('token') || '';
  const { user, setUser } = useAuth();
  const [state, setState] = useState({ status: token ? 'loading' : 'error', message: token ? '' : 'The link has no token.' });
  const sent = useRef(false); // StrictMode runs effects twice in dev; the token is single-use

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    authApi
      .verifyEmail(token)
      .then((r) => setState({ status: 'success', message: r.message }))
      .catch((err) => setState({ status: 'error', message: errorMessage(err) }));
  }, [token]);

  // Update the logged-in user so the "verify your email" banner disappears
  useEffect(() => {
    if (state.status === 'success' && user && !user.isEmailVerified) setUser({ ...user, isEmailVerified: true });
  }, [state.status, user, setUser]);

  return (
    <AuthCard title="Email verification">
      <div className="flex flex-col items-center text-center">
        {state.status === 'loading' && <Loader2 size={44} className="animate-spin text-brand-400" />}
        {state.status === 'success' && <CheckCircle2 size={48} className="text-emerald-400" />}
        {state.status === 'error' && <XCircle size={48} className="text-red-400" />}
        <p className="mt-4 text-slate-300">{state.status === 'loading' ? 'Verifying…' : state.message}</p>
        {state.status !== 'loading' && (
          <Link to={user ? '/' : '/login'} className="mt-6 rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">
            {user ? 'Start watching' : 'Log in'}
          </Link>
        )}
      </div>
    </AuthCard>
  );
}
