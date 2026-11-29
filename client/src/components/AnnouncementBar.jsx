import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, X } from 'lucide-react';
import { usePublicSettings } from '../context/SettingsContext';
import { safePath } from '../utils/safePath';

// Site-wide announcement set by the Super Admin (Website Settings). Dismissible per text.
export default function AnnouncementBar() {
  const { settings } = usePublicSettings();
  const text = settings.announcement;
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem('stv:ann') ?? ''; } catch { return ''; }
  });
  if (!text || hidden === text) return null;

  const dismiss = () => {
    setHidden(text);
    try { sessionStorage.setItem('stv:ann', text); } catch { /* ignore */ }
  };
  const link = settings.announcementLink;
  const content = <span className="font-medium">{text}</span>;

  return (
    <div className="bg-gradient-to-r from-brand-600 to-brand-500 text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 text-sm sm:px-6">
        <Megaphone size={16} className="shrink-0" />
        <span className="flex-1">
          {link ? (safePath(link, null) ? <Link to={link} className="underline-offset-2 hover:underline">{content}</Link> : <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline">{content}</a>) : content}
        </span>
        <button type="button" onClick={dismiss} aria-label="Dismiss announcement" className="text-white/80 hover:text-white"><X size={16} /></button>
      </div>
    </div>
  );
}
