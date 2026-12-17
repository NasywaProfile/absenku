import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/**
 * Ringkasan peringkat leaderboard bulan ini untuk Beranda karyawan: hanya posisi akun sendiri.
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

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl bg-[#FBE7A1] p-5 sm:p-6">
      <span className="font-display flex h-20 min-w-20 shrink-0 items-center justify-center rounded-full bg-[#1E3A8A] px-5 text-4xl font-extrabold text-white">
        #{mine.rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#1E3A8A]/80">Peringkat kamu · {MONTH_NAMES[new Date().getMonth()]}</p>
        <p className="font-display text-3xl font-extrabold leading-tight text-[#10224F]">
          {mine.total_poin.toLocaleString('id-ID')} poin
        </p>
        <p className="text-sm font-medium text-[#1E3A8A]/80">
          dari {ranking.length} karyawan
          {change !== null && change !== 0 && (
            <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-[#1E3A8A]">
              {change > 0 ? '▲' : '▼'} {Math.abs(change)} dari minggu lalu
            </span>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172554]"
      >
        Lihat leaderboard
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
