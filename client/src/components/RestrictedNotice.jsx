import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

// Shown when the active profile's parental controls block a title.
export default function RestrictedNotice({ isKids }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <ShieldCheck size={52} className="text-brand-400" />
      <h1 className="mt-4 text-2xl font-bold text-white">This content is not available for this profile</h1>
      <p className="mt-2 max-w-md text-slate-400">This title is hidden by parental controls. Switch to another profile to watch it.</p>
      <div className="mt-6 flex gap-3">
        <Link to={isKids ? '/kids' : '/'} className="rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">
          {isKids ? 'Kids Zone' : 'Home'}
        </Link>
        <Link to="/profiles" className="rounded-md bg-white/10 px-5 py-2.5 font-semibold text-white hover:bg-white/20">Switch profile</Link>
      </div>
    </div>
  );
}
