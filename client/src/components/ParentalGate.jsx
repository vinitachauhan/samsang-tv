import { useState } from 'react';
import { Lock } from 'lucide-react';
import Modal from './Modal';
import { FormAlert, PasswordField, SubmitButton } from './form/Fields';
import { authApi } from '../services/authService';
import { errorMessage } from '../services/api';

// Asks for the account password before leaving a Kids profile (parental control).
export default function ParentalGate({ open, onClose, onSuccess }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const close = () => {
    setPassword('');
    setError('');
    onClose();
  };

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authApi.verifyPassword(password);
      setPassword('');
      onSuccess();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={close} title="Parental control" size="max-w-sm">
      <form onSubmit={onSubmit} className="space-y-4 p-6">
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-brand-500/20 p-2.5 text-brand-300"><Lock size={20} /></span>
          <div>
            <h2 className="font-display text-lg font-bold text-white">Grown-ups only</h2>
            <p className="text-sm text-slate-400">Enter the account password to leave the Kids profile.</p>
          </div>
        </div>
        <FormAlert>{error}</FormAlert>
        <PasswordField label="Account password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        <div className="flex justify-end gap-3">
          <button type="button" onClick={close} className="rounded-md px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button>
          <SubmitButton loading={loading} disabled={!password}>Unlock</SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
