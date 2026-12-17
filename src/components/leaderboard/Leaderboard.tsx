import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  Crown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Loader2,
  AlertCircle,
  RefreshCw,
  Info,
  History,
  Plus,
  X,
  Lock,
  Flame,
  CalendarCheck,
  NotebookPen,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import { User } from '../../types/index.ts';
import {
  ApiClient,
  LeaderboardCategory,
  LeaderboardPointHistory,
  LeaderboardResponse,
  LeaderboardRow,
  LeaderboardWinnerGroup,
} from '../../lib/api-client.ts';

interface LeaderboardProps {
  currentUser: User;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const CATEGORIES: LeaderboardCategory[] = ['PRESENSI', 'BONUS', 'LOGBOOK', 'TUGAS', 'KOREKSI'];

const CATEGORY_META: Record<LeaderboardCategory, { label: string; bar: string; dot: string; chip: string; icon: React.ElementType }> = {
  PRESENSI: { label: 'Presensi', bar: 'bg-blue-500', dot: 'bg-blue-500', chip: 'bg-blue-50 text-blue-700', icon: CalendarCheck },
  BONUS: { label: 'Bonus', bar: 'bg-amber-400', dot: 'bg-amber-400', chip: 'bg-amber-50 text-amber-700', icon: Flame },
  LOGBOOK: { label: 'Logbook', bar: 'bg-emerald-500', dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700', icon: NotebookPen },
  TUGAS: { label: 'Tugas', bar: 'bg-violet-500', dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-700', icon: ListChecks },
  KOREKSI: { label: 'Koreksi', bar: 'bg-slate-400', dot: 'bg-slate-400', chip: 'bg-slate-100 text-slate-600', icon: Sparkles },
};

function currentPeriod(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' })
    .formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${year}-${month}`;
}

function shiftPeriod(period: string, delta: number): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function periodLabel(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return `${MONTH_NAMES[month - 1] ?? ''} ${year}`;
}

function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${(MONTH_NAMES[month - 1] ?? '').slice(0, 3)} ${year}`;
}

function formatPoints(points: number): string {
  return points.toLocaleString('id-ID');
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function Avatar({ name, photo, className }: { name: string; photo: string | null; className: string }) {
  const [hasError, setHasError] = useState(false);
  if (photo && !hasError) {
    return (
      <img
        src={photo}
        alt={name}
        onError={() => setHasError(true)}
        className={`${className} rounded-full object-cover bg-slate-100`}
      />
    );
  }
  return (
    <div className={`${className} rounded-full bg-gradient-to-br from-slate-100 to-slate-200 text-slate-600 font-bold flex items-center justify-center`}>
      {initials(name) || '?'}
    </div>
  );
}

function RankChange({ change }: { change: number | null }) {
  const base = 'inline-flex items-center justify-center gap-0.5 h-6 min-w-[2.25rem] px-1.5 rounded-full text-[11px] font-bold';
  if (change === null) {
    return <span className={`${base} bg-blue-50 text-blue-600`}>Baru</span>;
  }
  if (change > 0) {
    return (
      <span className={`${base} bg-emerald-50 text-emerald-600`} title={`Naik ${change} peringkat dari minggu lalu`}>
        <ChevronUp className="w-3.5 h-3.5" />
        {change}
      </span>
    );
  }
  if (change < 0) {
    return (
      <span className={`${base} bg-rose-50 text-rose-500`} title={`Turun ${Math.abs(change)} peringkat dari minggu lalu`}>
        <ChevronDown className="w-3.5 h-3.5" />
        {Math.abs(change)}
      </span>
    );
  }
  return <span className={`${base} bg-slate-100 text-slate-400`} title="Peringkat tetap">–</span>;
}

const PODIUM_STYLE: Record<number, { card: string; badge: string; ring: string; avatar: string; height: string; points: string }> = {
  1: {
    card: 'bg-gradient-to-b from-amber-50 via-white to-white border-amber-200 shadow-[0_12px_40px_-12px_rgba(245,158,11,0.35)]',
    badge: 'bg-amber-400 text-white',
    ring: 'ring-amber-300',
    avatar: 'w-20 h-20 sm:w-28 sm:h-28 text-xl sm:text-3xl',
    height: 'sm:min-h-[290px]',
    points: 'text-2xl sm:text-4xl text-amber-600',
  },
  2: {
    card: 'bg-gradient-to-b from-slate-50 via-white to-white border-slate-200 shadow-sm',
    badge: 'bg-slate-400 text-white',
    ring: 'ring-slate-300',
    avatar: 'w-14 h-14 sm:w-20 sm:h-20 text-base sm:text-xl',
    height: 'sm:min-h-[245px]',
    points: 'text-xl sm:text-3xl text-slate-700',
  },
  3: {
    card: 'bg-gradient-to-b from-orange-50/70 via-white to-white border-orange-200/80 shadow-sm',
    badge: 'bg-orange-400 text-white',
    ring: 'ring-orange-300',
    avatar: 'w-14 h-14 sm:w-20 sm:h-20 text-base sm:text-xl',
    height: 'sm:min-h-[225px]',
    points: 'text-xl sm:text-3xl text-orange-600',
  },
};

function PodiumCard({ row, place, isMe, onSelect }: { row: LeaderboardRow | undefined; place: number; isMe: boolean; onSelect?: () => void }) {
  const style = PODIUM_STYLE[place];

  if (!row) {
    return (
      <div className={`rounded-3xl border border-dashed border-slate-200 bg-white/60 flex flex-col items-center justify-center text-center p-3 min-h-[150px] ${style.height}`}>
        <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center">{place}</div>
        <p className="mt-2 text-[11px] sm:text-xs font-medium text-slate-400">Belum ada</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      className={`relative rounded-3xl border flex flex-col items-center justify-center text-center px-2 sm:px-4 pt-6 pb-4 sm:pb-6 transition-transform duration-200 ${style.card} ${style.height} ${onSelect ? 'cursor-pointer hover:-translate-y-0.5' : 'cursor-default'}`}
    >
      {place === 1 && <Crown className="w-6 h-6 sm:w-8 sm:h-8 text-amber-400 fill-amber-300 mb-1 sm:mb-2" />}
      <div className="relative">
        <Avatar name={row.nama} photo={row.foto} className={`${style.avatar} ring-4 ${style.ring} ring-offset-2 ring-offset-white`} />
        <span className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-6 min-w-6 px-1.5 rounded-full border-2 border-white text-xs font-extrabold flex items-center justify-center ${style.badge}`}>
          {place}
        </span>
      </div>
      <p className="mt-4 w-full truncate text-xs sm:text-sm font-bold text-slate-900">
        {row.nama}
      </p>
      <p className="w-full truncate text-[10px] sm:text-xs text-slate-500">
        {isMe ? 'Kamu' : row.divisi || row.jabatan || 'Karyawan'}
      </p>
      <p className={`mt-2 sm:mt-3 font-extrabold tabular-nums leading-none ${style.points}`}>{formatPoints(row.total_poin)}</p>
      <p className="mt-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">poin</p>
    </button>
  );
}

function BreakdownBar({ breakdown }: { breakdown: Record<LeaderboardCategory, number> }) {
  const positiveTotal = CATEGORIES.reduce((sum, category) => sum + Math.max(0, breakdown[category]), 0);
  return (
    <div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/15">
        {positiveTotal > 0 &&
          CATEGORIES.map((category) => {
            const value = Math.max(0, breakdown[category]);
            return value > 0 ? (
              <div key={category} className={CATEGORY_META[category].bar} style={{ width: `${(value / positiveTotal) * 100}%` }} />
            ) : null;
          })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {CATEGORIES.map((category) => (
          <div key={category} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-blue-100">
              <span className={`w-2 h-2 rounded-full ${CATEGORY_META[category].dot}`} />
              {CATEGORY_META[category].label}
            </span>
            <span className="font-bold text-white tabular-nums">{breakdown[category]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Leaderboard({ currentUser }: LeaderboardProps) {
  const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const thisPeriod = useMemo(() => currentPeriod(), []);
  const [period, setPeriod] = useState(thisPeriod);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [winners, setWinners] = useState<LeaderboardWinnerGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(isAdmin ? null : currentUser.id);
  const [pointHistory, setPointHistory] = useState<LeaderboardPointHistory | null>(null);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showAdjustment, setShowAdjustment] = useState(false);

  const loadBoard = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [boardResponse, winnersResponse] = await Promise.all([
        ApiClient.getLeaderboard(period),
        ApiClient.getLeaderboardWinners().catch(() => [] as LeaderboardWinnerGroup[]),
      ]);
      setBoard(boardResponse);
      setWinners(winnersResponse);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal memuat leaderboard.');
    } finally {
      setIsLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    if (!selectedUserId) {
      setPointHistory(null);
      return;
    }
    let isCancelled = false;
    setIsHistoryLoading(true);
    ApiClient.getLeaderboardPoints(period, selectedUserId)
      .then((history) => {
        if (!isCancelled) setPointHistory(history);
      })
      .catch(() => {
        if (!isCancelled) setPointHistory(null);
      })
      .finally(() => {
        if (!isCancelled) setIsHistoryLoading(false);
      });
    return () => {
      isCancelled = true;
    };
  }, [period, selectedUserId, board]);

  const ranking = board?.peringkat ?? [];
  const rankedWithPoints = ranking.filter((row) => row.total_poin > 0);
  const topScore = Math.max(1, ...ranking.map((row) => row.total_poin));
  const myRow = ranking.find((row) => row.user_id === currentUser.id);
  const pastWinners = winners.filter((group) => group.periode !== period).slice(0, 6);
  const canInspect = (row: LeaderboardRow) => isAdmin || row.user_id === currentUser.id;

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 border border-amber-100 rounded-full px-2.5 py-1">
            <Trophy className="w-3.5 h-3.5" />
            Leaderboard
          </div>
          <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Peringkat {periodLabel(period)}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Kumpulkan poin dari presensi, logbook, dan tugas. Tiga terbaik jadi pemenang bulan ini.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center rounded-full bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setPeriod((p) => shiftPeriod(p, -1))}
              className="h-8 w-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-white hover:shadow-sm cursor-pointer transition"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 min-w-[130px] text-center text-sm font-bold text-slate-800">{periodLabel(period)}</span>
            <button
              type="button"
              onClick={() => setPeriod((p) => shiftPeriod(p, 1))}
              disabled={period >= thisPeriod}
              className="h-8 w-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-white hover:shadow-sm disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:shadow-none disabled:cursor-not-allowed cursor-pointer transition"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className={`h-10 px-4 rounded-full text-sm font-semibold flex items-center gap-2 cursor-pointer transition ${
              showRules ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Info className="w-4 h-4" />
            Cara dapat poin
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdjustment(true)}
              className="h-10 px-4 rounded-full bg-[#1E3A8A] hover:bg-[#172b6b] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              Koreksi poin
            </button>
          )}
        </div>
      </div>

      {showRules && board && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Cara mendapatkan poin</h3>
            <button type="button" onClick={() => setShowRules(false)} className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer" aria-label="Tutup">
              <X className="w-4 h-4 text-slate-500" />
            </button>
          </div>
          <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {board.aturan_poin.map((rule) => (
              <div key={rule.aktivitas} className="flex items-start justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                <span className="text-[13px] leading-snug text-slate-600">{rule.aktivitas}</span>
                <span className="text-[13px] font-bold text-amber-600 whitespace-nowrap">{rule.poin}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Periode dihitung per bulan kalender (WIB) dan direset tiap tanggal 1. Hanya karyawan (bukan Admin) yang masuk peringkat.
            Jika poin sama, yang lebih banyak hari tepat waktu menang, lalu yang lebih dulu mencapai poin tersebut.
          </p>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#1E3A8A]" />
          <span className="text-sm font-medium">Memuat leaderboard...</span>
        </div>
      ) : errorMessage ? (
        <div className="rounded-3xl border border-rose-200 bg-white p-10 flex flex-col items-center justify-center gap-3 text-center">
          <AlertCircle className="w-8 h-8 text-rose-500" />
          <p className="text-sm font-semibold text-slate-700">{errorMessage}</p>
          <button
            type="button"
            onClick={loadBoard}
            className="h-10 px-4 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Coba lagi
          </button>
        </div>
      ) : (
        <>
          {/* Podium */}
          <section className="relative overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-b from-blue-50/80 via-white to-white p-4 sm:p-8">
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-[36rem] max-w-full rounded-full bg-amber-200/30 blur-3xl" />
            <div className="relative grid grid-cols-3 items-end gap-2.5 sm:gap-5 max-w-3xl mx-auto">
              {[2, 1, 3].map((place) => {
                const row = rankedWithPoints[place - 1];
                return (
                  <PodiumCard
                    key={place}
                    place={place}
                    row={row}
                    isMe={row?.user_id === currentUser.id}
                    onSelect={row && canInspect(row) ? () => setSelectedUserId(row.user_id) : undefined}
                  />
                );
              })}
            </div>
            <p className="relative mt-5 flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
              {board?.pemenang.length ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Pemenang {periodLabel(period)} sudah dikunci
                </>
              ) : board?.periode_berjalan ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  Peringkat sementara · pemenang dikunci otomatis tanggal 1 bulan depan
                </>
              ) : (
                'Pemenang belum dikunci untuk periode ini'
              )}
            </p>
          </section>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
            {/* Daftar peringkat */}
            <section className="rounded-3xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Semua peringkat</h3>
                <span className="text-xs font-medium text-slate-400">{ranking.length} karyawan</span>
              </div>
              {ranking.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-500">Belum ada karyawan aktif.</p>
              ) : (
                <ul className="p-2 sm:p-3 space-y-1">
                  {ranking.map((row) => {
                    const isMe = row.user_id === currentUser.id;
                    const isSelected = selectedUserId === row.user_id;
                    const clickable = canInspect(row);
                    const top = row.rank <= 3 && row.total_poin > 0;
                    return (
                      <li key={row.user_id}>
                        <button
                          type="button"
                          disabled={!clickable}
                          onClick={() => setSelectedUserId(row.user_id)}
                          className={`w-full flex items-center gap-3 sm:gap-4 rounded-2xl px-3 sm:px-4 py-3 text-left transition ${
                            isSelected ? 'bg-blue-50 ring-1 ring-blue-200' : isMe ? 'bg-amber-50/60' : ''
                          } ${clickable ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default'} ${isSelected ? 'hover:bg-blue-50' : ''}`}
                        >
                          <span
                            className={`w-7 h-7 shrink-0 rounded-full text-xs font-extrabold flex items-center justify-center ${
                              top ? 'bg-amber-100 text-amber-700' : 'text-slate-400'
                            }`}
                          >
                            {row.rank}
                          </span>
                          <Avatar name={row.nama} photo={row.foto} className="w-10 h-10 text-xs shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-slate-900 truncate">{row.nama}</p>
                              {isMe && <span className="shrink-0 text-[10px] font-bold uppercase text-blue-600 bg-blue-100 rounded-full px-2 py-0.5">Kamu</span>}
                            </div>
                            <div className="mt-1.5 flex items-center gap-3">
                              <div className="h-1.5 flex-1 max-w-[240px] rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${top ? 'bg-amber-400' : 'bg-slate-300'}`}
                                  style={{ width: `${Math.max(2, (row.total_poin / topScore) * 100)}%` }}
                                />
                              </div>
                              <span className="hidden sm:block text-[11px] text-slate-400 whitespace-nowrap">
                                {row.hari_tepat_waktu} hari tepat waktu
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-base font-extrabold text-slate-900 tabular-nums leading-none">{formatPoints(row.total_poin)}</p>
                            <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">poin</p>
                          </div>
                          <span className="shrink-0 hidden xs:flex sm:flex w-10 justify-center">
                            <RankChange change={row.perubahan} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="px-5 sm:px-6 py-3 border-t border-slate-100 text-[11px] text-slate-400">
                Panah menunjukkan perubahan peringkat dibanding minggu lalu.
              </p>
            </section>

            {/* Panel samping */}
            <aside className="space-y-5 lg:sticky lg:top-4">
              {myRow && (
                <section className="rounded-3xl bg-gradient-to-br from-[#1E3A8A] to-[#2F52B8] text-white p-5 sm:p-6 shadow-lg shadow-blue-900/15">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">Posisi kamu</p>
                      <p className="mt-1 text-4xl font-black tracking-tight">#{myRow.rank}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">Total poin</p>
                      <p className="mt-1 text-3xl font-extrabold tabular-nums">{formatPoints(myRow.total_poin)}</p>
                    </div>
                  </div>
                  <div className="mt-5">
                    <BreakdownBar breakdown={myRow.rincian} />
                  </div>
                </section>
              )}

              <section className="rounded-3xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
                  <h3 className="text-base font-bold text-slate-900">Rincian poin</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {pointHistory ? pointHistory.nama : 'Pilih karyawan di daftar peringkat'}
                  </p>
                </div>
                {!selectedUserId ? (
                  <p className="p-8 text-center text-sm text-slate-400">Klik salah satu karyawan untuk melihat dari mana poinnya berasal.</p>
                ) : isHistoryLoading ? (
                  <div className="p-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#1E3A8A]" /></div>
                ) : !pointHistory || pointHistory.riwayat.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-400">Belum ada poin pada periode ini.</p>
                ) : (
                  <ul className="max-h-[26rem] overflow-y-auto divide-y divide-slate-50">
                    {pointHistory.riwayat.map((event, index) => {
                      const meta = CATEGORY_META[event.kategori];
                      const Icon = meta.icon;
                      return (
                        <li key={`${event.tanggal}-${index}`} className="flex items-center gap-3 px-5 sm:px-6 py-3">
                          <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${meta.chip}`}>
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-medium text-slate-800 leading-snug break-words">{event.keterangan}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">{meta.label} · {formatDate(event.tanggal)}</p>
                          </div>
                          <span className={`text-sm font-extrabold tabular-nums ${event.poin >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                            {event.poin >= 0 ? '+' : ''}{event.poin}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-400" />
                  <h3 className="text-base font-bold text-slate-900">Pemenang sebelumnya</h3>
                </div>
                {pastWinners.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-400">Belum ada pemenang yang dikunci.</p>
                ) : (
                  <ul className="divide-y divide-slate-50">
                    {pastWinners.map((group) => (
                      <li key={group.periode} className="px-5 sm:px-6 py-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">{periodLabel(group.periode)}</p>
                        <div className="space-y-2.5">
                          {group.pemenang.map((winner) => (
                            <div key={winner.peringkat} className="flex items-center gap-3">
                              <span
                                className={`w-6 h-6 shrink-0 rounded-full text-[11px] font-extrabold flex items-center justify-center text-white ${
                                  winner.peringkat === 1 ? 'bg-amber-400' : winner.peringkat === 2 ? 'bg-slate-400' : 'bg-orange-400'
                                }`}
                              >
                                {winner.peringkat}
                              </span>
                              <Avatar name={winner.nama_karyawan} photo={winner.foto_karyawan} className="w-8 h-8 text-[10px] shrink-0" />
                              <span className="flex-1 text-sm font-semibold text-slate-800 truncate">{winner.nama_karyawan}</span>
                              <span className="text-sm font-bold text-slate-500 tabular-nums">{formatPoints(winner.total_poin)}</span>
                            </div>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </>
      )}

      {showAdjustment && (
        <AdjustmentModal
          employees={ranking}
          onClose={() => setShowAdjustment(false)}
          onSaved={() => {
            setShowAdjustment(false);
            loadBoard();
          }}
        />
      )}
    </div>
  );
}

function AdjustmentModal({
  employees,
  onClose,
  onSaved,
}: {
  employees: LeaderboardRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [userId, setUserId] = useState(employees[0]?.user_id ?? '');
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const pointValue = Number(points);
    if (!userId || !Number.isInteger(pointValue) || pointValue === 0 || Math.abs(pointValue) > 100) {
      setErrorMessage('Poin harus bilangan bulat antara -100 dan 100 (bukan 0).');
      return;
    }
    if (reason.trim().length < 3) {
      setErrorMessage('Alasan koreksi wajib diisi.');
      return;
    }
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await ApiClient.createLeaderboardAdjustment({ user_id: userId, poin: pointValue, keterangan: reason.trim() });
      onSaved();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal menyimpan koreksi.');
    } finally {
      setIsSaving(false);
    }
  };

  const fieldClass =
    'mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none transition focus:border-[#1E3A8A] focus:bg-white focus:ring-4 focus:ring-blue-100';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Koreksi poin</h3>
            <p className="text-xs text-slate-500 mt-0.5">Tambah atau kurangi poin karyawan, lengkap dengan alasannya.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer" aria-label="Tutup">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Karyawan</span>
          <select value={userId} onChange={(e) => setUserId(e.target.value)} className={`${fieldClass} h-11`}>
            {employees.map((employee) => (
              <option key={employee.user_id} value={employee.user_id}>{employee.nama}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Poin (+ / −)</span>
          <input
            type="number"
            min={-100}
            max={100}
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            placeholder="contoh: 20 atau -10"
            className={`${fieldClass} h-11`}
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Alasan</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={255}
            rows={3}
            placeholder="contoh: Membantu persiapan event kantor"
            className={`${fieldClass} py-3 resize-none`}
          />
        </label>
        {errorMessage && <p className="text-xs font-semibold text-rose-600">{errorMessage}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-10 px-5 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving || employees.length === 0}
            className="h-10 px-5 rounded-full bg-[#1E3A8A] hover:bg-[#172b6b] text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-2 cursor-pointer"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
}
