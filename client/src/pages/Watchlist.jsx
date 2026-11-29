import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import ContentCard from '../components/ContentCard';
import { useWatchlist } from '../context/WatchlistContext';
import { getTitlesByIds } from '../services/catalogService';
import useMaturity from '../hooks/useMaturity';

export default function Watchlist() {
  const { ids } = useWatchlist();
  const [items, setItems] = useState([]);
  const { maxAge } = useMaturity();

  useEffect(() => {
    getTitlesByIds(ids).then(setItems).catch(() => setItems([]));
  }, [ids, maxAge]);

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">My Watchlist</h1>
      {items.length ? (
        <div className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {items.map((item) => (
            <ContentCard key={item.id} item={item} className="w-full" />
          ))}
        </div>
      ) : (
        <div className="mt-16 flex flex-col items-center text-center">
          <Bookmark size={48} className="text-slate-600" />
          <p className="mt-4 text-lg font-semibold text-white">Your watchlist is empty</p>
          <p className="mt-1 text-sm text-slate-400">Press + on any card to save movies and shows.</p>
          <Link to="/" className="mt-6 rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">
            Browse
          </Link>
        </div>
      )}
    </div>
  );
}
