import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';
import { Avatar } from './Leaderboard.tsx';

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
    <div className="flex items-center gap-3 rounded-3xl bg-[#DCE7FB] px-4 py-3 sm:gap-4 sm:px-5">
      <Avatar name={mine.nama} photo={mine.foto} className="h-12 w-12 shrink-0 text-sm ring-2 ring-white" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-[#1E3A8A]/70">
          Peringkat kamu · {MONTH_NAMES[new Date().getMonth()]}
        </p>
        <p className="font-display truncate text-xl font-extrabold leading-tight text-[#10224F]">
          #{mine.rank}
          <span className="ml-2 text-base font-bold text-[#1E3A8A]">{mine.total_poin.toLocaleString('id-ID')} poin</span>
          {change !== null && change !== 0 && (
            <span className={`ml-2 text-sm font-bold ${change > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
              {change > 0 ? '▲' : '▼'} {Math.abs(change)}
            </span>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172554]"
      >
        <span className="hidden sm:inline">Lihat leaderboard</span>
        <span className="sm:hidden">Lihat</span>
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
