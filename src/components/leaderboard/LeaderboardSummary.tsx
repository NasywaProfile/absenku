import React, { useEffect, useState } from 'react';
import { Trophy, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function Avatar({ row }: { row: LeaderboardRow }) {
  const initials = row.nama.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return row.foto ? (
    <img src={row.foto} alt={row.nama} className="h-8 w-8 rounded-full object-cover ring-2 ring-white" />
  ) : (
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-[#1E3A8A] ring-2 ring-white">
      {initials || '?'}
    </span>
  );
}

/**
 * Ringkasan peringkat leaderboard bulan ini untuk Beranda karyawan.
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
  const topThree = ranking.filter((row) => row.total_poin > 0).slice(0, 3);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-center gap-4 rounded-[32px] border border-orange-100 bg-gradient-to-r from-amber-100/70 via-orange-50 to-white p-4 text-left shadow-[0_10px_40px_-18px_rgba(249,115,22,0.35)] transition hover:-translate-y-0.5 hover:border-orange-200 sm:p-5"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-400 text-white shadow-md">
        <Trophy className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-500">Peringkat kamu · {month}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-slate-900">
          <span className="text-2xl font-extrabold leading-tight">#{mine.rank}</span>
          <span className="text-sm font-semibold text-slate-600">{mine.total_poin.toLocaleString('id-ID')} poin</span>
          {change !== null && change !== 0 && (
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${change > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}>
              {Math.abs(change)}
              {change > 0 ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
          )}
        </p>
      </div>
      {topThree.length > 0 && (
        <div className="hidden items-center sm:flex">
          <div className="flex -space-x-1">
            {topThree.map((row) => (
              <Avatar key={row.user_id} row={row} />
            ))}
          </div>
        </div>
      )}
      <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-orange-500">
        <span className="hidden sm:inline">Lihat leaderboard</span>
        <ChevronRight className="h-4 w-4" />
      </span>
    </button>
  );
}
