import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function FullPageSpinner() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
    </div>
  );
}

// Wrap routes that need login. `roles` restricts by role (superadmin always allowed).
// The server enforces the same rules on every API call; this only controls the UI.
export default function ProtectedRoute({ roles, children }) {
  const { booting, isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (booting) return <FullPageSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;

  if (roles && user.role !== 'superadmin' && !roles.includes(user.role)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <ShieldAlert size={48} className="text-red-400" />
        <h1 className="mt-4 text-2xl font-bold text-white">Access denied</h1>
        <p className="mt-2 text-slate-400">Your account does not have access to this page.</p>
        <Link to="/" className="mt-6 rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">Go to Home</Link>
      </div>
    );
  }

  return children ?? <Outlet />;
}

// For login/signup pages: logged-in users are sent home.
export function GuestOnly({ children }) {
  const { booting, isAuthenticated } = useAuth();
  if (booting) return <FullPageSpinner />;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return children;
}
