import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthCard from '../../components/AuthCard';
import { FormAlert, PasswordField, SubmitButton, TextField } from '../../components/form/Fields';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../services/api';
import { BRAND } from '../../config/brand';
import { safePath } from '../../utils/safePath';

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const from = safePath(useLocation().state?.from);
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const d = await login(form);
      toast.success(`Welcome back, ${d.user.name.split(' ')[0]}!`);
      // Several profiles: ask "Who's watching?" first
      navigate(d.profiles.length > 1 ? `/profiles?next=${encodeURIComponent(from)}` : from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title={`Log in to ${BRAND.name}`}
      subtitle="Log in to watch movies, serials and web series"
      footer={<>New here? <Link to="/signup" state={{ from }} className="font-semibold text-brand-300 hover:text-brand-400">Sign up</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert>{error}</FormAlert>
        <TextField label="Email" name="email" type="email" autoComplete="email" required value={form.email} onChange={onChange} placeholder="you@example.com" />
        <PasswordField name="password" autoComplete="current-password" required value={form.password} onChange={onChange} />
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm text-brand-300 hover:text-brand-400">Forgot password?</Link>
        </div>
        <SubmitButton loading={loading} className="w-full" disabled={!form.email || !form.password}>Login</SubmitButton>
      </form>
    </AuthCard>
  );
}
