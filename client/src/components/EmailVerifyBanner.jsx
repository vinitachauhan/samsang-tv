import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MailWarning, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authApi } from '../services/authService';
import { errorMessage } from '../services/api';
import { DevLink } from './AuthCard';

export default function EmailVerifyBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [hidden, setHidden] = useState(false);
  const [sending, setSending] = useState(false);
  const [devLink, setDevLink] = useState(null);

  if (!user || user.isEmailVerified || hidden || location.pathname === '/verify-email') return null;
  const link = devLink || location.state?.devVerifyLink;

  async function resend() {
    setSending(true);
    try {
      const r = await authApi.resendVerification();
      toast.success(r.message);
      setDevLink(r.devLink || null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="border-b border-amber-500/20 bg-amber-500/10">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm text-amber-100 sm:px-6">
        <MailWarning size={18} className="shrink-0 text-amber-300" />
        <span className="flex-1">
          <b>{user.email}</b> is not verified yet. Open the link we sent to your email.
        </span>
        <button type="button" onClick={resend} disabled={sending} className="font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-60">
          {sending ? 'Sending…' : 'Resend link'}
        </button>
        <button type="button" onClick={() => setHidden(true)} aria-label="Dismiss" className="text-amber-300/70 hover:text-amber-200">
          <X size={16} />
        </button>
        {link && <div className="w-full"><DevLink href={link} label="Open verify link" /></div>}
      </div>
    </div>
  );
}
