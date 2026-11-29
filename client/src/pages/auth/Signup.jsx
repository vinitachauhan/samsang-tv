import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthCard from '../../components/AuthCard';
import { FormAlert, LANGUAGES, PasswordField, SelectField, SubmitButton, TextField } from '../../components/form/Fields';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../services/api';
import { BRAND } from '../../config/brand';
import { usePublicSettings } from '../../context/SettingsContext';

function validate({ name, email, password, confirm }) {
  const e = {};
  if (name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Enter a valid email';
  if (password.length < 8) e.password = 'At least 8 characters';
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) e.password = 'Use both a letter and a number';
  if (confirm !== password) e.confirm = 'The passwords do not match';
  return e;
}

export default function Signup() {
  const { register } = useAuth();
  const { settings } = usePublicSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', preferredLanguage: 'Hindi' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;
    setError('');
    setLoading(true);
    try {
      const { confirm, ...body } = form;
      const d = await register(body);
      toast.success('Account created! Please verify your email.');
      navigate(from, { replace: true, state: { devVerifyLink: d.devLink } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title={`Create your ${BRAND.name} account`}
      subtitle={BRAND.headerKicker}
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-brand-300 hover:text-brand-400">Log in</Link></>}
    >
      {settings.allowSignups === false ? (
        <FormAlert>New sign-ups are closed right now. Please try again later.</FormAlert>
      ) : (
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert>{error}</FormAlert>
        <TextField label="Full name" name="name" autoComplete="name" value={form.name} onChange={onChange} error={errors.name} />
        <TextField label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={onChange} error={errors.email} />
        <PasswordField name="password" autoComplete="new-password" value={form.password} onChange={onChange} error={errors.password} hint="At least 8 characters, with a letter and a number" />
        <PasswordField label="Confirm password" name="confirm" autoComplete="new-password" value={form.confirm} onChange={onChange} error={errors.confirm} />
        <SelectField label="Pasandida bhasha" name="preferredLanguage" value={form.preferredLanguage} onChange={onChange} options={LANGUAGES} />
        <SubmitButton loading={loading} className="w-full">Create account</SubmitButton>
      </form>
      )}
    </AuthCard>
  );
}
