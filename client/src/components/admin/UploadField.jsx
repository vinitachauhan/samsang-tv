import { useRef, useState } from 'react';
import { Button, inputClass, useAction } from './ui';

// URL input + "Upload" button. `upload(file)` must resolve to the stored file's URL.
export default function UploadField({ value, onChange, upload, accept, placeholder = 'https://… or upload a file' }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const run = useAction();
  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    const url = await run(() => upload(file), 'Uploaded');
    setBusy(false);
    if (typeof url === 'string') onChange(url);
  }
  return (
    <div className="flex gap-2">
      <input className={inputClass} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <Button variant="secondary" loading={busy} onClick={() => ref.current?.click()}>Upload</Button>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={onFile} />
    </div>
  );
}
