import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <p className="font-display text-6xl font-extrabold text-brand-500">404</p>
      <h1 className="mt-4 text-2xl font-bold text-white">Page not found</h1>
      <Link to="/" className="mt-6 rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">
        Go to Home
      </Link>
    </div>
  );
}
