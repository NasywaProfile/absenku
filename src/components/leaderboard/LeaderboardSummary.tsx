import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';
import { LeaderboardItem } from './Leaderboard.tsx';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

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
  const rows = mine.rank > 3 ? [...topThree, mine] : topThree;

  return (
    <div className="rounded-3xl bg-[#BCD0FB] p-4 sm:p-6">
      <div className="mb-2 flex items-center justify-between gap-3 px-1">
        <div>
          <p className="text-xl font-extrabold text-slate-900">Peringkat {MONTH_NAMES[new Date().getMonth()]}</p>
          <p className="text-xs font-medium text-slate-700">Kamu di posisi #{mine.rank} dari {ranking.length} karyawan</p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172554]"
        >
          Lihat leaderboard
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <ul className="mt-3 space-y-1.5">
        {rows.map((row) => (
          <LeaderboardItem key={row.user_id} row={row} isMe={row.user_id === userId} />
        ))}
      </ul>
    </div>
  );
}
