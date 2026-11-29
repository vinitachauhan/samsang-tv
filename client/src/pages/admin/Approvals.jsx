import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X, Pencil } from 'lucide-react';
import Modal from '../../components/Modal';
import Poster from '../../components/Poster';
import { Badge, Button, Card, Field, PageHeader, inputClass, useAction } from '../../components/admin/ui';
import { adminApi, formatDate } from '../../services/adminApi';
import { TYPE_INFO } from './TitlesList';

export default function Approvals() {
  const [items, setItems] = useState(null);
  const [deciding, setDeciding] = useState(null); // { item, approve }
  const [note, setNote] = useState('');
  const run = useAction();

  const load = useCallback(() => adminApi.approvals().then(setItems).catch(() => setItems([])), []);
  useEffect(() => { load(); }, [load]);

  async function decide() {
    const { item, approve } = deciding;
    const fn = approve ? adminApi.approve : adminApi.reject;
    if (await run(() => fn(item.type, item._id, note), approve ? `"${item.title}" is now published` : 'Sent back to draft')) {
      setDeciding(null);
      load();
    }
  }

  return (
    <>
      <PageHeader title="Content Approval" subtitle="Content from admins without publish permission is approved here" />
      {items && !items.length && <Card className="p-10 text-center text-sm text-slate-500">Nothing is waiting for approval. 🎉</Card>}
      {!items && <p className="text-slate-500">Loading…</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {items?.map((t) => (
          <Card key={t._id} className="flex gap-4 p-4">
            <div className="w-36 shrink-0 overflow-hidden rounded-md">
              <Poster item={{ ...t, palette: undefined, image: t.image || undefined }} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-semibold text-white">{t.title}</h2>
                <Badge value="pending" />
              </div>
              <p className="text-xs text-slate-400">{t.typeLabel} · {t.year} · {t.ageRating} · {t.genres.join(', ')}</p>
              <p className="mt-1 line-clamp-2 text-sm text-slate-300">{t.description || <span className="text-slate-500">(no description)</span>}</p>
              <p className="mt-1 text-xs text-slate-500">Licence: {t.license}</p>
              <p className="mt-1 text-xs text-slate-500">Bheja: {t.submittedBy ? `${t.submittedBy.name} (${t.submittedBy.email})` : '-'} · {formatDate(t.submittedAt)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => { setNote(''); setDeciding({ item: t, approve: true }); }}><Check size={14} /> Approve & publish</Button>
                <Button size="sm" variant="danger" onClick={() => { setNote(''); setDeciding({ item: t, approve: false }); }}><X size={14} /> Reject</Button>
                <Link to={`/admin/${TYPE_INFO[t.type].path}/${t._id}`}><Button size="sm" variant="ghost"><Pencil size={14} /> Review / edit</Button></Link>
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={!!deciding} onClose={() => setDeciding(null)} title="Decision" size="max-w-md">
        {deciding && (
          <div className="space-y-4 p-6">
            <h2 className="font-display text-lg font-bold text-white">{deciding.approve ? 'Approve' : 'Reject'}: {deciding.item.title}</h2>
            <Field label={deciding.approve ? 'Note (optional)' : 'What needs to be fixed?'}>
              <textarea className={`${inputClass} min-h-20`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </Field>
            <p className="text-xs text-slate-500">The submitting admin will be notified.</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDeciding(null)}>Cancel</Button>
              <Button variant={deciding.approve ? 'primary' : 'danger'} onClick={decide}>{deciding.approve ? 'Approve' : 'Reject'}</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
