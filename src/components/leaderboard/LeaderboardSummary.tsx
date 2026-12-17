import React, { useEffect, useState } from 'react';
import { ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function Avatar({ row }: { row: LeaderboardRow }) {
  const initials = row.nama.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return row.foto ? (
    <img src={row.foto} alt={row.nama} className="h-8 w-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-[#1E3A8A]">
      {initials || '?'}
    </span>
  );
}

/**
 * Ringkasan peringkat leaderboard bulan ini untuk Beranda karyawan:
 * posisi sendiri, tiga teratas, dan selisih poin ke peringkat di atasnya.
 */
export function LeaderboardSummary({ userId, onOpen }: { userId: string; onOpen: () => void }) {
  const [ranking, setRanking] = useState<LeaderboardRow[] | null>(null);

  useEffect(() => {
    let isCancelled = false;
    ApiClient.getLeaderboard()
      .then((result) => !isCancelled && setRanking(result.peringkat))
      .catch(() => !isCancelled && setRanking([]));
    return () => {
      isCancelled = true;
    };
  }, []);

  const mine = ranking?.find((row) => row.user_id === userId);
  if (!ranking || !mine) return null;

  const month = MONTH_NAMES[new Date().getMonth()];
  const change = mine.perubahan;
  const above = mine.rank > 1 ? ranking[mine.rank - 2] : null;
  const below = ranking[mine.rank] ?? null;

  const visibleRows = ranking.slice(0, 3);
  const showMineSeparately = !visibleRows.some((row) => row.user_id === userId);

  const gapText = above
    ? `Kurang ${Math.max(above.total_poin - mine.total_poin, 0) + 1} poin lagi untuk naik ke #${above.rank}.`
    : below
    ? `Kamu di puncak, unggul ${mine.total_poin - below.total_poin} poin dari #${below.rank}.`
    : 'Kamu di puncak leaderboard bulan ini.';

  return (
    <section className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-[15rem_1fr_16rem]">
      {/* Posisi kamu */}
      <div className="flex flex-col justify-between gap-6 bg-[#1E3A8A] p-6 text-white">
        <p className="text-xs font-medium text-blue-200">Peringkat kamu · {month}</p>
        <div>
          <p className="text-6xl font-bold leading-none tracking-tight">#{mine.rank}</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-blue-100">
            dari {ranking.length} karyawan
            {change !== null && change !== 0 && (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${change > 0 ? 'bg-emerald-400/20 text-emerald-200' : 'bg-rose-400/20 text-rose-200'}`}>
                {Math.abs(change)}
                {change > 0 ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Papan teratas */}
      <ul className="divide-y divide-slate-100 p-2 md:p-3">
        {[...visibleRows, ...(showMineSeparately ? [mine] : [])].map((row) => {
          const isMe = row.user_id === userId;
          return (
            <li
              key={row.user_id}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${isMe ? 'bg-blue-50' : ''}`}
            >
              <span className="w-5 text-center text-sm font-bold text-slate-400">{row.rank}</span>
              <Avatar row={row} />
              <span className={`min-w-0 flex-1 truncate text-sm ${isMe ? 'font-bold text-[#1E3A8A]' : 'font-semibold text-slate-800'}`}>
                {row.nama}
              </span>
              <span className="text-sm font-bold tabular-nums text-slate-900">
                {row.total_poin.toLocaleString('id-ID')} <span className="text-xs font-medium text-slate-400">poin</span>
              </span>
            </li>
          );
        })}
      </ul>

      {/* Selisih dan tautan */}
      <div className="flex flex-col justify-between gap-4 border-t border-slate-100 p-6 md:border-l md:border-t-0">
        <div>
          <p className="text-xs font-medium text-slate-500">Poin kamu</p>
          <p className="text-3xl font-bold tabular-nums text-slate-900">{mine.total_poin.toLocaleString('id-ID')}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">{gapText}</p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex w-fit cursor-pointer items-center gap-1 text-sm font-semibold text-[#1E3A8A] hover:text-[#172554]"
        >
          Lihat leaderboard
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
