import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Megaphone, Search } from 'lucide-react';
import { api } from '../../services/api';

export default function NoticesPage() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.announcements
      .getAnnouncements()
      .then((rows) => {
        if (active) setItems(Array.isArray(rows) ? rows : []);
      })
      .catch((e) => {
        if (active) setError(e.message || 'Unable to load notices.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const visible = useMemo(
    () =>
      items.filter((item) =>
        `${item.title || ''} ${item.message || ''} ${item.category || ''}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [items, search]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <header className="border-b border-[#DCE3F5] pb-6">
        <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
          Placement Cell Updates
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-[#102B50]">
          Notices &amp; Announcements
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#667A98]">
          Official placement notices, recruitment announcements and preparation updates published by the Placement Cell.
        </p>
      </header>

      <label className="relative block max-w-xl">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notices by title or content"
          className="w-full rounded-xl border border-[#DCE3F5] bg-white py-3 pl-9 pr-3 text-sm outline-none focus:border-[#3154B8]"
        />
      </label>

      {loading ? (
        <p className="rounded-xl border border-[#DCE3F5] bg-white p-8 text-center text-sm text-slate-500">
          Loading notices…
        </p>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      ) : visible.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((item) => (
            <article
              key={item._id}
              className="rounded-2xl border border-[#DCE3F5] bg-white p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#3154B8]">
                <Megaphone size={14} />
                <span className="uppercase">
                  {String(item.category || 'general').replaceAll('_', ' ')}
                </span>
                {item.isPinned && (
                  <span className="rounded-full bg-blue-50 px-2 py-1">Pinned</span>
                )}
              </div>
              <h2 className="mt-3 text-lg font-bold text-[#102B50]">{item.title}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#667A98]">
                {item.message}
              </p>
              <div className="mt-4 flex items-center gap-2 border-t border-[#EDF2F8] pt-3 text-xs text-[#8AA0BE]">
                <CalendarDays size={14} />
                {item.createdAt
                  ? new Date(item.createdAt).toLocaleDateString()
                  : item.startsAt
                  ? new Date(item.startsAt).toLocaleDateString()
                  : 'Placement Cell'}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#C9D5EC] bg-white p-10 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-bold text-[#16345C]">No notices available</h2>
          <p className="mt-1 text-sm text-[#6B85A8]">
            New published placement announcements will appear here.
          </p>
        </div>
      )}
    </div>
  );
}

