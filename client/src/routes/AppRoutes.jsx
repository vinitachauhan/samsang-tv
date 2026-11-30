import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import ProtectedRoute, { GuestOnly } from './ProtectedRoute';
import { ConfirmProvider } from '../components/admin/ui';
import { Navigate } from 'react-router-dom';
import { ADMIN_NAV, RequirePerm } from '../layouts/AdminLayout';
import { useAuth } from '../context/AuthContext';

// Code splitting: each page is its own chunk
const Home = lazy(() => import('../pages/Home'));
const Login = lazy(() => import('../pages/auth/Login'));
const Signup = lazy(() => import('../pages/auth/Signup'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/auth/ResetPassword'));
const VerifyEmail = lazy(() => import('../pages/auth/VerifyEmail'));
const Account = lazy(() => import('../pages/account/Account'));
const Profiles = lazy(() => import('../pages/account/Profiles'));
const Search = lazy(() => import('../pages/Search'));
const NotFound = lazy(() => import('../pages/NotFound'));
const TitleDetail = lazy(() => import('../pages/TitleDetail'));
const Watch = lazy(() => import('../pages/Watch'));
const Watchlist = lazy(() => import('../pages/Watchlist'));
const BrowsePage = lazy(() => import('../pages/browse/BrowsePage'));
const KidsZone = lazy(() => import('../pages/kids/KidsZone'));
const LiveTV = lazy(() => import('../pages/LiveTV'));
const AdminLayout = lazy(() => import('../layouts/AdminLayout'));
const AdminDashboard = lazy(() => import('../pages/admin/Dashboard'));
const TitlesList = lazy(() => import('../pages/admin/TitlesList'));
const TitleEditor = lazy(() => import('../pages/admin/TitleEditor'));
const AdminVideos = lazy(() => import('../pages/admin/Videos'));
const UsersAdmin = lazy(() => import('../pages/admin/UsersAdmin'));
const Taxonomy = lazy(() => import('../pages/admin/Resources').then((m) => ({ default: m.Taxonomy })));
const LiveChannelsAdmin = lazy(() => import('../pages/admin/Resources').then((m) => ({ default: m.LiveChannelsAdmin })));
const AdsAdmin = lazy(() => import('../pages/admin/Resources').then((m) => ({ default: m.AdsAdmin })));
const NotificationsAdmin = lazy(() => import('../pages/admin/Resources').then((m) => ({ default: m.NotificationsAdmin })));
const ReviewsAdmin = lazy(() => import('../pages/admin/Moderation').then((m) => ({ default: m.ReviewsAdmin })));
const ReportsAdmin = lazy(() => import('../pages/admin/Moderation').then((m) => ({ default: m.ReportsAdmin })));
const Approvals = lazy(() => import('../pages/admin/Approvals'));
const named = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const superPages = () => import('../pages/super/SystemPages');
const SuperDashboard = named(superPages, 'SuperDashboard');
const StoragePage = named(superPages, 'StoragePage');
const BackupsPage = named(superPages, 'BackupsPage');
const ActivityPage = named(superPages, 'ActivityPage');
const HealthPage = named(superPages, 'HealthPage');
const AnalyticsPage = named(superPages, 'AnalyticsPage');
const AdminsPage = named(() => import('../pages/super/AdminsRoles'), 'AdminsPage');
const RolesPage = named(() => import('../pages/super/AdminsRoles'), 'RolesPage');
const SettingsPage = lazy(() => import('../pages/super/SettingsPage'));

const BROWSE = [
  { path: 'movies', type: 'movie', title: 'Movies', subtitle: 'Free movies from Bollywood, Hollywood, South India and around the world', emptyText: 'Licensed content for this category is coming soon.' },
  { path: 'tv-shows', type: 'tv', title: 'TV Shows', subtitle: 'Serials, comedy, drama and classic shows', emptyText: 'Serials for this category are coming soon.' },
  { path: 'web-series', type: 'web-series', title: 'Web Series', subtitle: 'Hindi and English web series with multiple seasons', emptyText: 'Licensed web series are coming soon.' },
];


const CONTENT = ['content:manage', 'content:publish'];
const P = RequirePerm;

// /admin → dashboard if allowed, else the first module this admin may open
function AdminHome() {
  const { can } = useAuth();
  if (can('dashboard:view')) return <AdminDashboard />;
  const first = ADMIN_NAV.find((i) => i.perm.some(can));
  if (first) return <Navigate to={first.to} replace />;
  return <P perm={['dashboard:view']}><AdminDashboard /></P>;
}

function Loader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
    </div>
  );
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="signup" element={<GuestOnly><Signup /></GuestOnly>} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route element={<ProtectedRoute />}>
            <Route path="profile" element={<Account />} />
            <Route path="profiles" element={<Profiles />} />
          </Route>
          <Route path="title/:id" element={<TitleDetail />} />
          <Route path="watchlist" element={<Watchlist />} />
          {BROWSE.map(({ path, ...b }) => (
            <Route key={path} path={path} element={<BrowsePage key={path} {...b} />} />
          ))}
          <Route path="kids" element={<KidsZone />} />
          <Route path="live-tv" element={<LiveTV />} />
          <Route path="search" element={<Search />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>

        <Route path="watch/:id" element={<Watch />} />
        <Route path="watch/:id/:season/:episode" element={<Watch />} />

        <Route path="admin" element={<ProtectedRoute roles={['admin']}><ConfirmProvider><AdminLayout /></ConfirmProvider></ProtectedRoute>}>
          <Route index element={<AdminHome />} />
          {[['movies', 'movie'], ['tv-shows', 'tv'], ['web-series', 'web-series']].map(([path, type]) => [
            <Route key={path} path={path} element={<P perm={CONTENT}><TitlesList key={type} type={type} /></P>} />,
            <Route key={`${path}-edit`} path={`${path}/:id`} element={<P perm={CONTENT}><TitleEditor key={type} type={type} /></P>} />,
          ])}
          <Route path="approvals" element={<P perm={['content:publish']}><Approvals /></P>} />
          <Route path="videos" element={<P perm={['videos:manage']}><AdminVideos /></P>} />
          <Route path="taxonomy" element={<P perm={['taxonomy:manage']}><Taxonomy /></P>} />
          <Route path="live" element={<P perm={['live:manage']}><LiveChannelsAdmin /></P>} />
          <Route path="users" element={<P perm={['users:view', 'users:manage']}><UsersAdmin /></P>} />
          <Route path="ads" element={<P perm={['ads:manage']}><AdsAdmin /></P>} />
          <Route path="notifications" element={<P perm={['notifications:manage']}><NotificationsAdmin /></P>} />
          <Route path="reviews" element={<P perm={['reviews:moderate']}><ReviewsAdmin /></P>} />
          <Route path="reports" element={<P perm={['reports:manage']}><ReportsAdmin /></P>} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="super-admin" element={<ProtectedRoute roles={['superadmin']}><ConfirmProvider><AdminLayout variant="super" /></ConfirmProvider></ProtectedRoute>}>
          <Route index element={<SuperDashboard />} />
          <Route path="admins" element={<AdminsPage />} />
          <Route path="roles" element={<RolesPage />} />
          <Route path="users" element={<UsersAdmin />} />
          <Route path="approvals" element={<Approvals />} />
          <Route path="categories" element={<Taxonomy />} />
          <Route path="settings/:section" element={<SettingsPage />} />
          <Route path="storage" element={<StoragePage />} />
          <Route path="backups" element={<BackupsPage />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="health" element={<HealthPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
