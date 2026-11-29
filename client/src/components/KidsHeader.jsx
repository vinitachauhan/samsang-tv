import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Search, Users } from 'lucide-react';
import { BRAND } from '../config/brand';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Avatar from './Avatar';
import ParentalGate from './ParentalGate';

// Bright, simple header used in the Kids Zone and whenever a Kids profile is active.
export default function KidsHeader() {
  const { activeProfile, profiles, selectProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [gate, setGate] = useState(false);
  const isKids = activeProfile?.type === 'kids';

  const exitKids = () => {
    const adult = profiles.find((p) => p.isDefault) ?? profiles.find((p) => p.type !== 'kids');
    if (adult) selectProfile(adult.id);
    setGate(false);
    toast.info('Kids mode off');
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-[#ffb703] via-[#fb5607] to-[#ff006e] shadow-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link to="/kids" className="flex items-center gap-2 font-display font-extrabold" aria-label="Kids home">
          <span className="text-lg text-white drop-shadow sm:text-xl">{BRAND.logoWord}</span>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-sm text-[#fb5607] sm:text-base">Kids</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/search" className="rounded-full bg-white/20 p-2 text-white hover:bg-white/30" aria-label="Search"><Search size={18} /></Link>
          {isKids ? (
            <>
              <span className="hidden items-center gap-2 rounded-full bg-white/20 py-1 pl-1 pr-3 text-sm font-semibold text-white sm:flex">
                <Avatar name={activeProfile.name} color={activeProfile.avatarColor} size="sm" /> {activeProfile.name}
              </span>
              {profiles.filter((p) => p.type === 'kids').length > 1 && (
                <Link to="/profiles" className="rounded-full bg-white/20 p-2 text-white hover:bg-white/30" aria-label="Switch kids profile"><Users size={18} /></Link>
              )}
              <button type="button" onClick={() => setGate(true)} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#fb5607] hover:bg-white/90">
                <LogOut size={16} /> Exit Kids
              </button>
            </>
          ) : (
            <Link to="/" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#fb5607] hover:bg-white/90">
              <LogOut size={16} /> Exit Kids Zone
            </Link>
          )}
        </div>
      </div>
      <ParentalGate open={gate} onClose={() => setGate(false)} onSuccess={exitKids} />
    </header>
  );
}
