import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  Crown,
  Coins,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Minus,
  Loader2,
  AlertCircle,
  RefreshCw,
  Info,
  History,
  Plus,
  X,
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

const CATEGORY_LABEL: Record<LeaderboardCategory, string> = {
  PRESENSI: 'Presensi',
  BONUS: 'Bonus',
  LOGBOOK: 'Logbook',
  TUGAS: 'Tugas',
  KOREKSI: 'Koreksi',
};

const CATEGORY_COLOR: Record<LeaderboardCategory, string> = {
  PRESENSI: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  BONUS: 'bg-amber-50 text-amber-700 border-amber-200',
  LOGBOOK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TUGAS: 'bg-violet-50 text-violet-700 border-violet-200',
  KOREKSI: 'bg-slate-100 text-slate-700 border-slate-200',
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
    <div className={`${className} rounded-full bg-gradient-to-br from-blue-100 to-indigo-200 text-[#1E3A8A] font-extrabold flex items-center justify-center`}>
      {initials(name) || '?'}
    </div>
  );
}

function PointsPill({ points, size = 'sm' }: { points: number; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-extrabold ${
        size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs'
      }`}
    >
      <Coins className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      {points.toLocaleString('id-ID')}
    </span>
  );
}

function RankChange({ change }: { change: number | null }) {
  if (change === null) {
    return <span className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 rounded-full px-1.5 py-0.5">BARU</span>;
  }
  if (change > 0) {
    return (
      <span className="inline-flex items-center text-emerald-600 text-xs font-bold" title={`Naik ${change} peringkat dari minggu lalu`}>
        <ChevronUp className="w-4 h-4" />
        {change}
      </span>
    );
  }
  if (change < 0) {
    return (
      <span className="inline-flex items-center text-rose-500 text-xs font-bold" title={`Turun ${Math.abs(change)} peringkat dari minggu lalu`}>
        <ChevronDown className="w-4 h-4" />
        {Math.abs(change)}
      </span>
    );
  }
  return <Minus className="w-4 h-4 text-slate-400" aria-label="Peringkat tetap" />;
}

const PODIUM_STYLE: Record<number, { ring: string; base: string; height: string; avatar: string; label: string }> = {
  1: { ring: 'ring-amber-400', base: 'from-amber-300 to-amber-500', height: 'h-28 sm:h-32', avatar: 'w-20 h-20 sm:w-24 sm:h-24 text-2xl', label: 'text-amber-900' },
  2: { ring: 'ring-slate-300', base: 'from-slate-200 to-slate-400', height: 'h-20 sm:h-24', avatar: 'w-16 h-16 sm:w-20 sm:h-20 text-xl', label: 'text-slate-800' },
  3: { ring: 'ring-orange-300', base: 'from-orange-200 to-orange-400', height: 'h-14 sm:h-16', avatar: 'w-16 h-16 sm:w-20 sm:h-20 text-xl', label: 'text-orange-900' },
};

function PodiumSpot({ row, place, isMe }: { row: LeaderboardRow | undefined; place: number; isMe: boolean }) {
  const style = PODIUM_STYLE[place];
  return (
    <div className="flex flex-col items-center justify-end flex-1 min-w-0">
      {row ? (
        <>
          <div className="relative mb-2">
            {place === 1 && (
              <Crown className="absolute -top-6 left-1/2 -translate-x-1/2 w-8 h-8 text-amber-400 fill-amber-300 drop-shadow" />
            )}
            <Avatar name={row.nama} photo={row.foto} className={`${style.avatar} ring-4 ${style.ring} shadow-md`} />
            <span className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-gradient-to-br ${style.base} text-white text-xs font-extrabold flex items-center justify-center border-2 border-white`}>
              {place}
            </span>
          </div>
          <p className={`mt-2 text-xs sm:text-sm font-bold text-slate-800 text-center truncate max-w-full px-1 ${isMe ? 'text-[#1E3A8A]' : ''}`}>
            {row.nama}{isMe ? ' (Saya)' : ''}
          </p>
          <div className="mt-1 mb-2">
            <PointsPill points={row.total_poin} />
          </div>
        </>
      ) : (
        <div className="mb-2 text-[11px] text-slate-400 font-semibold">Belum ada</div>
      )}
      <div className={`w-full ${style.height} rounded-t-2xl bg-gradient-to-b ${style.base} flex items-start justify-center pt-2 shadow-inner`}>
        <span className={`text-2xl sm:text-3xl font-black ${style.label} opacity-80`}>{place}</span>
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
  const podium = [2, 1, 3].map((place) => ({ place, row: rankedWithPoints[place - 1] }));
  const myRow = ranking.find((row) => row.user_id === currentUser.id);
  const pastWinners = winners.filter((group) => group.periode !== period).slice(0, 6);

  return (
    <div className="space-y-4 sm:space-y-5 pb-6">
      {/* Header: judul, pemilih bulan, aksi */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Trophy className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">Leaderboard Poin</h2>
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
              Top 3 dengan poin terbanyak menjadi pemenang bulan ini
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <button
              type="button"
              onClick={() => setPeriod((p) => shiftPeriod(p, -1))}
              className="h-9 w-9 flex items-center justify-center hover:bg-slate-50 text-slate-600 cursor-pointer"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-bold text-slate-800 min-w-[120px] text-center">{periodLabel(period)}</span>
            <button
              type="button"
              onClick={() => setPeriod((p) => shiftPeriod(p, 1))}
              disabled={period >= thisPeriod}
              className="h-9 w-9 flex items-center justify-center hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              showRules ? 'bg-blue-50 border-blue-300 text-[#1E3A8A]' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            Cara Dapat Poin
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdjustment(true)}
              className="h-9 px-3 rounded-xl bg-[#1E3A8A] hover:bg-[#1e3a8a]/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Koreksi Poin
            </button>
          )}
        </div>
      </div>

      {showRules && board && (
        <div className="bg-white rounded-2xl border border-blue-200 shadow-2xs p-4">
          <h3 className="text-sm font-extrabold text-slate-900 mb-3">Cara Mendapatkan Poin</h3>
          <div className="grid sm:grid-cols-2 gap-2">
            {board.aturan_poin.map((rule) => (
              <div key={rule.aktivitas} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                <span className="text-xs text-slate-700 font-medium">{rule.aktivitas}</span>
                <span className="text-xs font-extrabold text-amber-700 whitespace-nowrap">{rule.poin}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Periode dihitung per bulan kalender (WIB) dan direset tiap tanggal 1. Hanya karyawan (bukan Admin) yang masuk peringkat.
            Jika poin sama, yang lebih banyak hari tepat waktu menang, lalu yang lebih dulu mencapai poin tersebut.
          </p>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#1E3A8A]" />
          <span className="text-xs font-semibold">Memuat leaderboard...</span>
        </div>
      ) : errorMessage ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 flex flex-col items-center justify-center gap-3 text-center">
          <AlertCircle className="w-7 h-7 text-rose-500" />
          <p className="text-sm font-semibold text-slate-700">{errorMessage}</p>
          <button
            type="button"
            onClick={loadBoard}
            className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Coba Lagi
          </button>
        </div>
      ) : (
        <>
          {/* Podium Top 3 */}
          <div className="bg-gradient-to-b from-[#1E3A8A] to-[#2B4BA8] rounded-3xl p-4 sm:p-6 pt-10 sm:pt-12 shadow-md overflow-hidden relative">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_20%_20%,white_1px,transparent_1px)] [background-size:18px_18px]" />
            <div className="relative bg-white rounded-2xl px-3 sm:px-8 pt-10 pb-0 max-w-2xl mx-auto">
              <div className="flex items-end gap-2 sm:gap-5">
                {podium.map(({ place, row }) => (
                  <PodiumSpot key={place} place={place} row={row} isMe={row?.user_id === currentUser.id} />
                ))}
              </div>
            </div>
            <p className="relative text-center text-[11px] text-blue-100 font-semibold mt-3">
              {board?.pemenang.length
                ? `Pemenang ${periodLabel(period)} sudah dikunci`
                : board?.periode_berjalan
                ? 'Peringkat sementara — pemenang dikunci otomatis tanggal 1 bulan depan'
                : 'Pemenang belum dikunci untuk periode ini'}
            </p>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-4 sm:gap-5 items-start">
            {/* Daftar peringkat */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Peringkat Karyawan</h3>
                <span className="text-[11px] text-slate-500 font-semibold">Panah = perubahan vs minggu lalu</span>
              </div>
              {ranking.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">Belum ada karyawan aktif.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {ranking.map((row) => {
                    const isMe = row.user_id === currentUser.id;
                    const canInspect = isAdmin || isMe;
                    const isSelected = selectedUserId === row.user_id;
                    return (
                      <li key={row.user_id}>
                        <button
                          type="button"
                          disabled={!canInspect}
                          onClick={() => setSelectedUserId(row.user_id)}
                          className={`w-full flex items-center gap-3 px-3 sm:px-4 py-2.5 text-left transition-colors ${
                            isSelected ? 'bg-blue-50/80' : isMe ? 'bg-amber-50/40' : ''
                          } ${canInspect ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default'}`}
                        >
                          <span className={`w-7 text-center text-sm font-black ${row.rank <= 3 && row.total_poin > 0 ? 'text-amber-500' : 'text-slate-400'}`}>
                            {row.rank}
                          </span>
                          <Avatar name={row.nama} photo={row.foto} className="w-9 h-9 text-xs shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-bold truncate ${isMe ? 'text-[#1E3A8A]' : 'text-slate-800'}`}>
                              {row.nama}{isMe ? ' (Saya)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {[row.jabatan, row.divisi].filter(Boolean).join(' · ') || 'Karyawan'} · {row.hari_tepat_waktu} hari tepat waktu
                            </p>
                          </div>
                          <PointsPill points={row.total_poin} />
                          <span className="w-8 flex justify-center">
                            <RankChange change={row.perubahan} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Panel samping: poin saya / rincian & riwayat pemenang */}
            <div className="space-y-4">
              {myRow && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Posisi Saya</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-2xl font-black text-[#1E3A8A]">#{myRow.rank}</span>
                    <PointsPill points={myRow.total_poin} size="lg" />
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 mt-3">
                    {(Object.keys(CATEGORY_LABEL) as LeaderboardCategory[]).map((category) => (
                      <div key={category} className={`rounded-lg border px-1 py-1.5 text-center ${CATEGORY_COLOR[category]}`}>
                        <p className="text-[9px] font-bold uppercase">{CATEGORY_LABEL[category]}</p>
                        <p className="text-xs font-extrabold">{myRow.rincian[category]}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Rincian Poin{pointHistory ? ` — ${pointHistory.nama}` : ''}
                  </h3>
                </div>
                {!selectedUserId ? (
                  <p className="p-5 text-xs text-slate-500 text-center">Pilih karyawan di daftar untuk melihat rincian poinnya.</p>
                ) : isHistoryLoading ? (
                  <div className="p-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#1E3A8A]" /></div>
                ) : !pointHistory || pointHistory.riwayat.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500 text-center">Belum ada poin pada periode ini.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {pointHistory.riwayat.map((event, index) => (
                      <li key={`${event.tanggal}-${index}`} className="px-4 py-2.5 flex items-start gap-3">
                        <span className={`mt-0.5 text-[9px] font-bold uppercase rounded-md border px-1.5 py-0.5 ${CATEGORY_COLOR[event.kategori]}`}>
                          {CATEGORY_LABEL[event.kategori]}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-slate-700 font-medium break-words">{event.keterangan}</p>
                          <p className="text-[10px] text-slate-400">{formatDate(event.tanggal)}</p>
                        </div>
                        <span className={`text-xs font-extrabold ${event.poin >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {event.poin >= 0 ? '+' : ''}{event.poin}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  <h3 className="text-sm font-extrabold text-slate-900">Pemenang Bulan Sebelumnya</h3>
                </div>
                {pastWinners.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500 text-center">Belum ada pemenang yang dikunci.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {pastWinners.map((group) => (
                      <li key={group.periode} className="px-4 py-3">
                        <p className="text-[11px] font-bold text-slate-500 mb-2">{periodLabel(group.periode)}</p>
                        <div className="space-y-1.5">
                          {group.pemenang.map((winner) => (
                            <div key={winner.peringkat} className="flex items-center gap-2">
                              <span className="w-4 text-xs font-black text-amber-500">{winner.peringkat}</span>
                              <Avatar name={winner.nama_karyawan} photo={winner.foto_karyawan} className="w-6 h-6 text-[9px]" />
                              <span className="flex-1 text-xs font-semibold text-slate-700 truncate">{winner.nama_karyawan}</span>
                              <PointsPill points={winner.total_poin} />
                            </div>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl w-full max-w-md shadow-xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900">Koreksi Poin Karyawan</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label="Tutup">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        <label className="block">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Karyawan</span>
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            {employees.map((employee) => (
              <option key={employee.user_id} value={employee.user_id}>{employee.nama}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Poin (+ / −)</span>
          <input
            type="number"
            min={-100}
            max={100}
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            placeholder="contoh: 20 atau -10"
            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Alasan</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={255}
            rows={3}
            placeholder="contoh: Membantu persiapan event kantor"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm resize-none"
          />
        </label>
        {errorMessage && <p className="text-xs text-rose-600 font-semibold">{errorMessage}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving || employees.length === 0}
            className="h-9 px-4 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Simpan Koreksi
          </button>
        </div>
      </form>
    </div>
  );
}
