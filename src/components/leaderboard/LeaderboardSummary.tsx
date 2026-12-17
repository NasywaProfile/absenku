import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/**
 * Ringkasan sederhana peringkat leaderboard bulan ini untuk Beranda karyawan.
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

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-slate-300 sm:px-6"
    >
      <div>
        <p className="text-xs font-medium text-slate-500">Peringkat kamu · {MONTH_NAMES[new Date().getMonth()]}</p>
        <p className="mt-1 flex items-baseline gap-3">
          <span className="text-4xl font-bold leading-none text-[#1E3A8A]">#{mine.rank}</span>
          <span className="text-base font-semibold text-slate-700">{mine.total_poin.toLocaleString('id-ID')} poin</span>
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-[#1E3A8A]">
        <span className="hidden sm:inline">Lihat leaderboard</span>
        <ChevronRight className="h-5 w-5" />
      </span>
    </button>
  );
}
