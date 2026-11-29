import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthCard from '../../components/AuthCard';
import { FormAlert, PasswordField, SubmitButton } from '../../components/form/Fields';
import { authApi } from '../../services/authService';
import { errorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function ResetPassword() {
  const token = useSearchParams()[0].get('token') || '';
  const navigate = useNavigate();
  const toast = useToast();
  const { isAuthenticated, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    if (password !== confirm) return setError('The passwords do not match');
    setError('');
    setLoading(true);
    try {
      const r = await authApi.resetPassword(token, password);
      if (isAuthenticated) await logout().catch(() => {});
      toast.success(r.message);
      navigate('/login', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <AuthCard title="Incomplete link" footer={<Link to="/forgot-password" className="font-semibold text-brand-300">Request a new reset link</Link>}>
        <FormAlert>The reset link has no token. Open the full link from the email.</FormAlert>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Set a new password" footer={<Link to="/login" className="font-semibold text-brand-300 hover:text-brand-400">← Back to login</Link>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert>{error}</FormAlert>
        <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters, with a letter and a number" />
        <PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <SubmitButton loading={loading} className="w-full" disabled={!password || !confirm}>Change password</SubmitButton>
      </form>
    </AuthCard>
  );
}
