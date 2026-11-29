import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthCard, { DevLink } from '../../components/AuthCard';
import { FormAlert, SubmitButton, TextField } from '../../components/form/Fields';
import { authApi } from '../../services/authService';
import { errorMessage } from '../../services/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      setResult(await authApi.forgotPassword(email));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle="Enter your email and we will send a reset link"
      footer={<Link to="/login" className="font-semibold text-brand-300 hover:text-brand-400">← Back to login</Link>}
    >
      {result ? (
        <>
          <FormAlert type="success">{result.message}</FormAlert>
          <DevLink href={result.devLink} label="Open reset link" />
        </>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormAlert>{error}</FormAlert>
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <SubmitButton loading={loading} className="w-full" disabled={!email}>Send reset link</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
