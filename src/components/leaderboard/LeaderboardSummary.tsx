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
  const hint = above
    ? `Kurang ${Math.max(above.total_poin - mine.total_poin, 0) + 1} poin lagi untuk naik ke #${above.rank}`
    : below
    ? `Unggul ${mine.total_poin - below.total_poin} poin dari #${below.rank}`
    : 'Kamu di puncak leaderboard';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-slate-300 sm:p-5"
    >
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#1E3A8A] text-xl font-bold text-white">
        #{mine.rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-base font-bold text-slate-900">
          {mine.total_poin.toLocaleString('id-ID')} poin
          {change !== null && change !== 0 && (
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${change > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}>
              {Math.abs(change)}
              {change > 0 ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </span>
          )}
        </p>
        <p className="text-xs leading-snug text-slate-500">
          Peringkat {MONTH_NAMES[new Date().getMonth()]} · {hint}
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[#1E3A8A]">
        <span className="hidden sm:inline">Lihat leaderboard</span>
        <ChevronRight className="h-4 w-4" />
      </span>
    </button>
  );
}
