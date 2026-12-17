import React, { useEffect, useState } from 'react';
import { ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/**
 * Ringkasan satu kartu peringkat leaderboard bulan ini untuk Beranda karyawan.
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

  const change = mine.perubahan;
  const above = mine.rank > 1 ? ranking[mine.rank - 2] : null;
  const below = ranking[mine.rank] ?? null;
  const progress = above && above.total_poin > 0 ? Math.min(100, Math.round((mine.total_poin / above.total_poin) * 100)) : 100;
  const hint = above
    ? `Kurang ${Math.max(above.total_poin - mine.total_poin, 0) + 1} poin lagi untuk naik ke #${above.rank}`
    : below
    ? `Unggul ${mine.total_poin - below.total_poin} poin dari #${below.rank}`
    : 'Kamu di puncak leaderboard';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-slate-300 sm:flex-row sm:items-center sm:gap-6 sm:p-5"
    >
      <div className="flex items-center gap-4 sm:shrink-0">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Peringkat {MONTH_NAMES[new Date().getMonth()]}</p>
          <p className="flex items-baseline gap-1.5 text-[#1E3A8A]">
            <span className="text-4xl font-bold leading-none">#{mine.rank}</span>
            <span className="text-sm font-medium text-slate-400">dari {ranking.length}</span>
            {change !== null && change !== 0 && (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${change > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}>
                {Math.abs(change)}
                {change > 0 ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="hidden h-10 w-px bg-slate-200 sm:block" />

      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <p className="text-base font-bold text-slate-900">{mine.total_poin.toLocaleString('id-ID')} poin</p>
          <p className="truncate text-xs text-slate-500">{hint}</p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-[#1E3A8A]" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <span className="hidden shrink-0 items-center gap-0.5 text-xs font-semibold text-[#1E3A8A] sm:flex">
        Lihat leaderboard
        <ChevronRight className="h-4 w-4" />
      </span>
    </button>
  );
}
