import { TYPE_LABEL, episodeCount, metaLine } from '../utils/format';

// Metadata block used by the quick-view modal and the title detail page.
export default function TitleInfo({ item }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-slate-500">Type</dt>
      <dd className="text-slate-200">{TYPE_LABEL[item.type]} · {metaLine(item)}{episodeCount(item) ? ` · ${episodeCount(item)} Episodes` : ''}</dd>
      <dt className="text-slate-500">Genres</dt>
      <dd className="text-slate-200">{item.genres.join(', ')}</dd>
      <dt className="text-slate-500">Language</dt>
      <dd className="text-slate-200">{item.languages.join(', ')}</dd>
      {item.director && (
        <>
          <dt className="text-slate-500">Director</dt>
          <dd className="text-slate-200">{item.director}</dd>
        </>
      )}
      {item.cast?.length > 0 && (
        <>
          <dt className="text-slate-500">Cast</dt>
          <dd className="text-slate-200">{item.cast.join(', ')}</dd>
        </>
      )}
      <dt className="text-slate-500">Licence</dt>
      <dd className="text-slate-200">{item.license}</dd>
    </dl>
  );
}
