import { Link } from 'react-router-dom';
import { BRAND } from '../config/brand';

export default function Logo({ to = '/', size = 'md' }) {
  const text = size === 'lg' ? 'text-3xl' : 'text-xl';
  return (
    <Link to={to} aria-label={`${BRAND.name} home`} className="inline-flex items-center gap-1.5 font-display font-extrabold tracking-tight">
      <span className={`${text} text-white`}>{BRAND.logoWord}</span>
      <span className={`${text} rounded-md bg-brand-500 px-1.5 leading-tight text-white`}>{BRAND.logoBadge}</span>
    </Link>
  );
}
