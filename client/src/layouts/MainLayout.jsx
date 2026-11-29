import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import KidsHeader from '../components/KidsHeader';
import EmailVerifyBanner from '../components/EmailVerifyBanner';
import useMaturity from '../hooks/useMaturity';
import { useAuth } from '../context/AuthContext';
import { BRAND } from '../config/brand';
import AnnouncementBar from '../components/AnnouncementBar';

// Pages a Kids profile may open; everything else redirects to the Kids Zone.
const KIDS_ALLOWED = /^\/(kids|title|profiles|verify-email|search)(\/|$)/;

export default function MainLayout() {
  const { pathname } = useLocation();
  const { isKidsProfile } = useMaturity();
  const { booting } = useAuth();

  // Wait for the session check so a Kids profile never sees adult rows for a moment
  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  if (isKidsProfile && !KIDS_ALLOWED.test(pathname)) return <Navigate to="/kids" replace />;
  const kidsLook = isKidsProfile || pathname.startsWith('/kids');

  return (
    <div className="flex min-h-screen flex-col">
      {kidsLook ? <KidsHeader /> : <Navbar />}
      {!kidsLook && <AnnouncementBar />}
      {!kidsLook && <EmailVerifyBanner />}
      <main className="flex-1">
        <Outlet />
      </main>
      {kidsLook ? (
        <footer className="bg-[#10002b] py-4 text-center text-xs text-purple-200/60">{BRAND.footer}</footer>
      ) : (
        <Footer />
      )}
    </div>
  );
}
