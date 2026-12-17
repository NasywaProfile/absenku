import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function Initials({ row, className }: { row: LeaderboardRow; className: string }) {
  const initials = row.nama.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return row.foto ? (
    <img src={row.foto} alt={row.nama} className={`${className} object-cover`} />
  ) : (
    <span className={`${className} flex items-center justify-center bg-slate-100 text-[11px] font-bold text-[#1E3A8A]`}>
      {initials || '?'}
    </span>
  );
}

/**
 * Ringkasan peringkat leaderboard bulan ini untuk Beranda karyawan: posisi sendiri dan tiga teratas.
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

  const topThree = ranking.slice(0, 3);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full cursor-pointer flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-slate-300 lg:flex-row lg:items-center lg:gap-8 lg:px-6"
    >
      {/* Posisi sendiri */}
      <div className="flex items-center gap-4 lg:min-w-[15rem]">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#1E3A8A] text-2xl font-bold text-white">
          #{mine.rank}
        </span>
        <div>
          <p className="text-xs font-medium text-slate-500">Peringkat kamu · {MONTH_NAMES[new Date().getMonth()]}</p>
          <p className="text-xl font-bold leading-tight text-slate-900">{mine.total_poin.toLocaleString('id-ID')} poin</p>
          <p className="text-xs text-slate-400">dari {ranking.length} karyawan</p>
        </div>
      </div>

      <div className="hidden h-12 w-px bg-slate-200 lg:block" />

      {/* Tiga teratas */}
      <div className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:gap-3">
        {topThree.map((row) => {
          const isMe = row.user_id === userId;
          return (
            <div
              key={row.user_id}
              className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 ${isMe ? 'border-[#1E3A8A] bg-blue-50/50' : 'border-slate-100 bg-slate-50'}`}
            >
              <span className="text-sm font-bold text-slate-400">{row.rank}</span>
              <Initials row={row} className="hidden h-8 w-8 shrink-0 rounded-full sm:flex" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-800 sm:text-sm">{row.nama.split(' ')[0]}</p>
                <p className="text-[11px] text-slate-500">{row.total_poin.toLocaleString('id-ID')} poin</p>
              </div>
            </div>
          );
        })}
      </div>

      <span className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-[#1E3A8A]">
        Lihat leaderboard
        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}
