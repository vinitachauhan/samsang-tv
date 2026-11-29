import { Link } from 'react-router-dom';
import Logo from './Logo';
import SystemStatus from './SystemStatus';
import { usePublicSettings } from '../context/SettingsContext';
import { BRAND } from '../config/brand';
import { NAV_ITEMS } from '../routes/navItems';

export default function Footer() {
  const { settings } = usePublicSettings();
  return (
    <footer className="mt-16 border-t border-white/5 bg-ink-900">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-slate-400">{BRAND.tagline}</p>
          <p className="mt-2 text-xs text-slate-500">Only legally licensed, Creative Commons and public-domain content.</p>
          {settings.supportEmail && <p className="mt-2 text-xs text-slate-400">Support: <a href={`mailto:${settings.supportEmail}`} className="text-brand-300 hover:underline">{settings.supportEmail}</a></p>}
          <div className="mt-4">
            <SystemStatus />
          </div>
        </div>
        <nav className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3" aria-label="Footer">
          {NAV_ITEMS.map((item) => (
            <Link key={item.path} to={item.path} className="text-slate-400 hover:text-white">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/5 py-4 text-center text-xs text-slate-500">{BRAND.footer}</div>
    </footer>
  );
}
