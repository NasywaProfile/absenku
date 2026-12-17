import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Crown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Loader2,
  AlertCircle,
  Info,
  Plus,
  X,
  Clock,
  BookOpen,
  ListChecks,
  CalendarCheck,
  Sparkles,
} from 'lucide-react';
import { User } from '../../types/index.ts';
import {
  ApiClient,
  LeaderboardCategory,
  LeaderboardPointHistory,
  LeaderboardResponse,
  LeaderboardRow,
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
  LOGBOOK: 'Logbook',
  TUGAS: 'Tugas',
  KOREKSI: 'Koreksi',
};

function currentPeriod(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' })
    .formatToParts(new Date());
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}`;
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
  const [, month, day] = date.split('-').map(Number);
  return `${day} ${(MONTH_NAMES[month - 1] ?? '').slice(0, 3)}`;
}

function Avatar({ name, photo, className }: { name: string; photo: string | null; className: string }) {
  const [hasError, setHasError] = useState(false);
  if (photo && !hasError) {
    return <img src={photo} alt={name} onError={() => setHasError(true)} className={`${className} rounded-full object-cover bg-slate-100`} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return (
    <div className={`${className} rounded-full bg-gradient-to-br from-blue-100 to-indigo-200 text-[#1E3A8A] font-bold flex items-center justify-center`}>
      {initials || '?'}
    </div>
  );
}

const RULE_STYLES: { match: RegExp; icon: React.ElementType; tone: string }[] = [
  { match: /hadir/i, icon: Clock, tone: 'bg-emerald-50 text-emerald-600' },
  { match: /logbook/i, icon: BookOpen, tone: 'bg-sky-50 text-sky-600' },
  { match: /tanpa revisi/i, icon: Sparkles, tone: 'bg-violet-50 text-violet-600' },
  { match: /tenggat/i, icon: CalendarCheck, tone: 'bg-rose-50 text-rose-500' },
  { match: /acc/i, icon: ListChecks, tone: 'bg-orange-50 text-orange-500' },
];

function RuleCard({ activity, points }: { activity: string; points: string }) {
  const [title, ...rest] = activity.split(/\s(?=\()/);
  const detail = rest.join(' ').replace(/^\(|\)$/g, '');
  const style = RULE_STYLES.find((item) => item.match.test(activity)) ?? RULE_STYLES[RULE_STYLES.length - 1];
  const Icon = style.icon;
  const tiers = points.split(' / ');
  const tierNames = detail.split(' / ');
  const hasTiers = tiers.length > 1 && tierNames.length === tiers.length;

  return (
    <div className="flex items-start gap-3 rounded-2xl bg-slate-50/80 p-3.5">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.tone}`}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-bold leading-snug text-slate-800">{title}</p>
          {!hasTiers && <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-sm font-extrabold text-orange-500 shadow-sm">{points}</span>}
        </div>
        {hasTiers ? (
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {tiers.map((value, index) => (
              <div key={tierNames[index]} className="rounded-lg bg-white px-1 py-1 text-center shadow-sm">
                <p className="text-sm font-extrabold text-orange-500">{value}</p>
                <p className="text-[10px] text-slate-400">{tierNames[index]}</p>
              </div>
            ))}
          </div>
        ) : (
          detail && <p className="mt-0.5 text-xs leading-snug text-slate-400">{detail}</p>
        )}
      </div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const PODIUM: Record<number, { block: string; height: string; avatar: string }> = {
  1: { block: 'from-orange-400 to-orange-500', height: 'h-28 sm:h-36', avatar: 'w-20 h-20 sm:w-24 sm:h-24 text-2xl' },
  2: { block: 'from-sky-300 to-blue-400', height: 'h-20 sm:h-28', avatar: 'w-16 h-16 sm:w-[4.5rem] sm:h-[4.5rem] text-lg' },
  3: { block: 'from-amber-200 to-yellow-300', height: 'h-14 sm:h-20', avatar: 'w-16 h-16 sm:w-[4.5rem] sm:h-[4.5rem] text-lg' },
};

export function Leaderboard({ currentUser }: LeaderboardProps) {
  const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const thisPeriod = useMemo(() => currentPeriod(), []);
  const [period, setPeriod] = useState(thisPeriod);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [openUserId, setOpenUserId] = useState<string | null>(isAdmin ? null : currentUser.id);
  const [history, setHistory] = useState<LeaderboardPointHistory | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [modal, setModal] = useState<'adjust' | null>(null);

  const loadBoard = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      setBoard(await ApiClient.getLeaderboard(period));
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
    setHistory(null);
    if (!openUserId) return;
    let isCancelled = false;
    ApiClient.getLeaderboardPoints(period, openUserId)
      .then((result) => !isCancelled && setHistory(result))
      .catch(() => {});
    return () => {
      isCancelled = true;
    };
  }, [period, openUserId, board]);

  const ranking = board?.peringkat ?? [];
  const podiumRows = ranking.filter((row) => row.total_poin > 0).slice(0, 3);

  return (
    <div className="w-full pb-8">
      <div className="relative overflow-hidden rounded-[2rem] border border-orange-100/70 bg-gradient-to-b from-amber-50 via-orange-50/50 to-white shadow-sm">
        {/* Bar atas */}
        <div className="flex items-start justify-between px-5 pt-5">
          <button
            type="button"
            onClick={() => setShowRules((open) => !open)}
            aria-expanded={showRules}
            className="flex h-10 items-center gap-1.5 rounded-full bg-white/80 px-3.5 text-sm font-semibold text-orange-500 shadow-sm hover:bg-white cursor-pointer"
          >
            <Info className="h-4 w-4" />
            Poin
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showRules ? 'rotate-180' : ''}`} />
          </button>
          <div className="text-center">
            <h2 className="text-lg font-extrabold text-slate-900">Leaderboard</h2>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-sm font-medium text-slate-500">
              <button type="button" onClick={() => setPeriod((p) => shiftPeriod(p, -1))} aria-label="Bulan sebelumnya" className="p-1 rounded-full hover:bg-white/80 cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[8.5rem]">{periodLabel(period)}</span>
              <button
                type="button"
                onClick={() => setPeriod((p) => shiftPeriod(p, 1))}
                disabled={period >= thisPeriod}
                aria-label="Bulan berikutnya"
                className="p-1 rounded-full hover:bg-white/80 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setModal('adjust')}
              aria-label="Koreksi poin"
              className="h-10 w-10 rounded-full bg-[#1E3A8A] text-white shadow-sm flex items-center justify-center hover:bg-[#172b6b] cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          ) : (
            <span className="h-10 w-10" />
          )}
        </div>

        {showRules && (
          <>
            <div aria-hidden="true" onClick={() => setShowRules(false)} className="fixed inset-0 z-10" />
            <div className="absolute inset-x-4 top-[5.75rem] z-20 rounded-3xl border border-orange-100 bg-white p-5 shadow-2xl">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Cara dapat poin</h3>
                  <p className="text-xs text-slate-400">Poin dihitung tiap bulan dan mulai dari nol lagi tanggal 1.</p>
                </div>
                <button type="button" onClick={() => setShowRules(false)} aria-label="Tutup" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {(board?.aturan_poin ?? []).map((rule) => (
                  <RuleCard key={rule.aktivitas} activity={rule.aktivitas} points={rule.poin} />
                ))}
              </div>

              <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-2.5 text-xs leading-relaxed text-amber-800">
                Terlambat tidak dapat poin, tapi juga tidak mengurangi poin. Kalau poin sama, urutan ditentukan poin tugas, lalu jumlah hari tepat waktu.
              </p>
            </div>
          </>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 bg-white mt-10 py-20 text-sm text-slate-500 rounded-t-[2rem]">
            <Loader2 className="w-5 h-5 animate-spin text-[#1E3A8A]" />
            Memuat...
          </div>
        ) : errorMessage ? (
          <div className="flex flex-col items-center gap-3 bg-white mt-10 py-16 text-center rounded-t-[2rem]">
            <AlertCircle className="w-7 h-7 text-rose-500" />
            <p className="text-sm font-medium text-slate-600">{errorMessage}</p>
            <button type="button" onClick={loadBoard} className="h-9 px-4 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              Coba lagi
            </button>
          </div>
        ) : (
          <>
            {/* Podium */}
            <div className="flex items-end px-5 sm:px-12 pt-12">
              {[2, 1, 3].map((place) => {
                const row = podiumRows[place - 1];
                const style = PODIUM[place];
                return (
                  <div key={place} className="flex min-w-0 flex-1 flex-col items-center">
                    <div className="relative">
                      {place === 1 && <Crown className="absolute -top-7 left-1/2 h-7 w-7 -translate-x-1/2 fill-amber-300 text-amber-400" />}
                      {row ? (
                        <Avatar name={row.nama} photo={row.foto} className={`${style.avatar} ring-4 ring-white shadow-md`} />
                      ) : (
                        <div className={`${style.avatar} rounded-full border-2 border-dashed border-slate-200 bg-white/60`} />
                      )}
                    </div>
                    <p className="mt-2 w-full truncate text-center text-xs sm:text-sm font-bold text-slate-900">{row ? row.nama : '—'}</p>
                    <span className="mt-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-500 shadow-sm">
                      {row ? row.total_poin.toLocaleString('id-ID') : 0} poin
                    </span>
                    <div className={`mt-3 flex w-full items-start justify-center rounded-t-2xl bg-gradient-to-b pt-2 ${style.block} ${style.height}`}>
                      <span className="text-4xl font-black text-white/90">{place}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Daftar */}
            <div className="relative -mt-4 rounded-t-[2rem] bg-white px-3 pb-3 pt-4 shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.15)]">
              {ranking.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">Belum ada karyawan aktif.</p>
              ) : (
                <ul className="space-y-1">
                  {ranking.map((row) => (
                    <LeaderboardItem
                      key={row.user_id}
                      row={row}
                      isMe={row.user_id === currentUser.id}
                      isOpen={openUserId === row.user_id}
                      canOpen={isAdmin || row.user_id === currentUser.id}
                      history={openUserId === row.user_id ? history : null}
                      onToggle={() => setOpenUserId((id) => (id === row.user_id ? null : row.user_id))}
                    />
                  ))}
                </ul>
              )}
              <p className="px-3 pb-1 pt-3 text-center text-[11px] text-slate-400">
                {board?.pemenang.length
                  ? 'Pemenang bulan ini sudah dikunci.'
                  : board?.periode_berjalan
                  ? 'Peringkat sementara. Pemenang dikunci otomatis tiap tanggal 1.'
                  : 'Pemenang belum dikunci untuk bulan ini.'}
              </p>
            </div>
          </>
        )}
      </div>

      {modal === 'adjust' && (
        <Modal title="Koreksi poin" onClose={() => setModal(null)}>
          <AdjustmentForm
            employees={ranking}
            onSaved={() => {
              setModal(null);
              loadBoard();
            }}
          />
        </Modal>
      )}
    </div>
  );
}

function LeaderboardItem({
  row,
  isMe,
  isOpen,
  canOpen,
  history,
  onToggle,
}: {
  row: LeaderboardRow;
  isMe: boolean;
  isOpen: boolean;
  canOpen: boolean;
  history: LeaderboardPointHistory | null;
  onToggle: () => void;
}) {
  const change = row.perubahan;
  return (
    <li className={`rounded-2xl transition-colors ${isOpen ? 'bg-slate-50' : isMe ? 'bg-blue-50/60' : ''}`}>
      <button
        type="button"
        disabled={!canOpen}
        onClick={onToggle}
        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left ${canOpen ? 'cursor-pointer hover:bg-slate-50' : 'cursor-default'}`}
      >
        <span className="w-5 text-center text-sm font-bold text-slate-400">{row.rank}</span>
        <Avatar name={row.nama} photo={row.foto} className="h-11 w-11 shrink-0 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-slate-900">
            {row.nama}
            {isMe && <span className="ml-2 align-middle text-[10px] font-bold uppercase text-blue-600">Kamu</span>}
          </p>
          <p className="text-xs font-medium text-slate-400">{row.total_poin.toLocaleString('id-ID')} poin</p>
        </div>
        <span
          className={`inline-flex h-7 min-w-[3rem] items-center justify-center gap-0.5 rounded-full px-2.5 text-xs font-bold ${
            change === null ? 'bg-slate-100 text-slate-400' : change > 0 ? 'bg-emerald-50 text-emerald-600' : change < 0 ? 'bg-rose-50 text-rose-500' : 'bg-slate-100 text-slate-400'
          }`}
          title="Perubahan peringkat dibanding minggu lalu"
        >
          {change === null || change === 0 ? '–' : Math.abs(change)}
          {change !== null && change > 0 && <ChevronUp className="h-3.5 w-3.5" />}
          {change !== null && change < 0 && <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {isOpen && (
        <div className="px-4 pb-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(CATEGORY_LABEL) as LeaderboardCategory[]).map((category) => (
              <div key={category} className="rounded-xl bg-white px-3 py-2 text-center shadow-sm">
                <p className="text-sm font-extrabold tabular-nums text-slate-900">{row.rincian[category]}</p>
                <p className="text-[11px] text-slate-400">{CATEGORY_LABEL[category]}</p>
              </div>
            ))}
          </div>
          {history === null ? (
            <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin text-slate-400" /></div>
          ) : history.riwayat.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">Belum ada poin bulan ini.</p>
          ) : (
            <ul className="mt-2 max-h-56 space-y-0.5 overflow-y-auto">
              {history.riwayat.map((event, index) => (
                <li key={`${event.tanggal}-${index}`} className="flex items-center gap-3 py-1.5 text-xs">
                  <span className="w-9 shrink-0 text-slate-400">{formatDate(event.tanggal)}</span>
                  <span className="flex-1 text-slate-600">{event.keterangan}</span>
                  <span className={`font-bold tabular-nums ${event.poin >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {event.poin >= 0 ? '+' : ''}{event.poin}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function AdjustmentForm({ employees, onSaved }: { employees: LeaderboardRow[]; onSaved: () => void }) {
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

  const field = 'w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none transition focus:border-[#1E3A8A] focus:bg-white focus:ring-4 focus:ring-blue-100';

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <select value={userId} onChange={(e) => setUserId(e.target.value)} className={`${field} h-11`} aria-label="Karyawan">
        {employees.map((employee) => (
          <option key={employee.user_id} value={employee.user_id}>{employee.nama}</option>
        ))}
      </select>
      <input type="number" min={-100} max={100} value={points} onChange={(e) => setPoints(e.target.value)} placeholder="Poin, contoh: 20 atau -10" className={`${field} h-11`} />
      <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} rows={3} placeholder="Alasan koreksi" className={`${field} resize-none py-3`} />
      {errorMessage && <p className="text-xs font-semibold text-rose-600">{errorMessage}</p>}
      <button
        type="submit"
        disabled={isSaving || employees.length === 0}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1E3A8A] text-sm font-semibold text-white hover:bg-[#172b6b] disabled:opacity-50 cursor-pointer"
      >
        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
        Simpan koreksi
      </button>
    </form>
  );
}
