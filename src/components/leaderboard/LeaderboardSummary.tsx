import React, { useEffect, useState } from 'react';
import { ChevronRight, Coins } from 'lucide-react';
import { ApiClient, LeaderboardRow } from '../../lib/api-client.ts';
import { Avatar } from './Leaderboard.tsx';

/**
 * Ringkasan peringkat leaderboard bulan ini untuk Beranda karyawan (Opsi 1A).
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

  const myIndex = ranking ? ranking.findIndex((row) => row.user_id === userId) : -1;
  const mine = myIndex >= 0 && ranking ? ranking[myIndex] : null;
  if (!ranking || !mine) return null;

  const change = mine.perubahan;
  const above = myIndex > 0 ? ranking[myIndex - 1] : null;
  const below = myIndex >= 0 && myIndex + 1 < ranking.length ? ranking[myIndex + 1] : null;

  const rankBadgeClass =
    mine.rank === 1
      ? 'bg-amber-500 text-white'
      : mine.rank === 2
      ? 'bg-sky-600 text-white'
      : mine.rank === 3
      ? 'bg-violet-500 text-white'
      : 'bg-[#1E3A8A] text-white';

  const avatarToneClass =
    mine.rank === 1
      ? 'bg-amber-100 text-amber-800'
      : mine.rank === 2
      ? 'bg-sky-100 text-sky-700'
      : mine.rank === 3
      ? 'bg-violet-100 text-violet-700'
      : 'bg-blue-50 text-[#1E3A8A]';

  let progressLabel = 'Peringkat teratas bulan ini';
  let progressDetail = below
    ? `Unggul ${Math.max(0, mine.total_poin - below.total_poin).toLocaleString('id-ID')} poin`
    : 'Pertahankan posisimu';
  let progressPercent = 100;

  if (above) {
    const diff = Math.max(1, above.total_poin - mine.total_poin);
    progressLabel = `Menuju peringkat #${above.rank}`;
    progressDetail = `${diff.toLocaleString('id-ID')} poin lagi`;
    progressPercent =
      above.total_poin > 0
        ? Math.min(96, Math.max(8, Math.round((mine.total_poin / above.total_poin) * 100)))
        : 10;
  }

  return (
    <div className="rounded-3xl bg-white border border-slate-200/80 shadow-2xs px-4 py-3.5 sm:px-5">
      <div className="flex items-center justify-between gap-3 sm:gap-5">
        {/* Kiri: Avatar Squircle + Badge Peringkat + Poin */}
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <Avatar
              name={mine.nama}
              photo={mine.foto}
              shapeClass="rounded-2xl"
              toneClass={avatarToneClass}
              className="h-11 w-11 sm:h-12 sm:w-12 text-sm border-2 border-white shadow-sm"
            />
            <span
              className={`absolute -bottom-1 -right-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none border-2 border-white shadow-2xs tabular-nums ${rankBadgeClass}`}
            >
              #{mine.rank}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[11px] font-bold text-slate-400">
                Peringkat kamu
              </p>
              {change !== null && change !== 0 && (
                <span
                  className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full leading-none shrink-0 ${
                    change > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'
                  }`}
                >
                  {change > 0 ? '▲' : '▼'} {Math.abs(change)}
                </span>
              )}
            </div>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-base sm:text-lg font-extrabold leading-tight text-slate-900 tabular-nums">
              <Coins className="h-4 w-4 text-amber-500 shrink-0" />
              <span>{mine.total_poin.toLocaleString('id-ID')} poin</span>
            </p>
          </div>
        </div>

        {/* Tengah (Desktop/Tablet): Progress Bar Menuju Peringkat di Atasnya */}
        <div className="hidden md:block flex-1 max-w-xs mx-auto min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold mb-1.5">
            <span className="text-slate-500 truncate">{progressLabel}</span>
            <span className="text-slate-900 shrink-0 tabular-nums">{progressDetail}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                mine.rank === 1
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                  : 'bg-gradient-to-r from-sky-400 to-[#1E3A8A]'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Kanan: Tombol Lihat Leaderboard */}
        <button
          type="button"
          onClick={onOpen}
          className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#1E3A8A] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#172554] active:scale-[0.98] transition-all shadow-2xs"
        >
          <span className="hidden sm:inline">Lihat leaderboard</span>
          <span className="sm:hidden">Lihat</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Progress Bar Ringkas Khusus Mobile (< md) */}
      <div className="md:hidden mt-3 pt-2.5 border-t border-slate-100">
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold mb-1.5">
          <span className="text-slate-500 truncate">{progressLabel}</span>
          <span className="text-slate-900 shrink-0 tabular-nums">{progressDetail}</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              mine.rank === 1
                ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                : 'bg-gradient-to-r from-sky-400 to-[#1E3A8A]'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
