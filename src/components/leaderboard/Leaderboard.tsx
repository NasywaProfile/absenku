import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Coins,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Loader2,
  AlertCircle,
  Info,
  Plus,
  X,
} from 'lucide-react';
import { User } from '../../types/index.ts';
import {
  ApiClient,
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


const AVATAR_TONES = ['bg-[#DCE7FB]', 'bg-[#E8EEFC]'];
const tone = (name: string) => [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_TONES.length;

export function Avatar({
  name,
  photo,
  className,
  shapeClass = 'rounded-full',
  toneClass,
}: {
  name: string;
  photo: string | null;
  className: string;
  shapeClass?: string;
  toneClass?: string;
}) {
  const [hasError, setHasError] = useState(false);
  if (photo && !hasError) {
    return <img src={photo} alt={name} onError={() => setHasError(true)} className={`${className} ${shapeClass} object-cover bg-slate-100`} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return (
    <div className={`${className} ${shapeClass} ${toneClass || `${AVATAR_TONES[tone(name)]} text-[#1E3A8A]`} font-bold flex items-center justify-center`}>
      {initials || '?'}
    </div>
  );
}

function RuleRow({ activity, points }: { activity: string; points: string }) {
  const [title, ...rest] = activity.split(/\s(?=\()/);
  const detail = rest.join(' ').replace(/^\(|\)$/g, '');
  const tiers = points.split(' / ');
  const tierNames = detail.split(' / ');
  const hasTiers = tiers.length > 1 && tierNames.length === tiers.length;

  return (
    <li className={`flex justify-between gap-3 border-b border-slate-100 py-3 sm:items-center sm:gap-4 sm:py-3.5 ${hasTiers ? 'flex-col sm:flex-row' : 'items-center'}`}>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800">{title}</p>
      </div>
      {hasTiers ? (
        <div className="flex w-full shrink-0 justify-between gap-3 px-2 text-center sm:w-auto sm:justify-start sm:px-0">
          {tiers.map((value, index) => (
            <div key={tierNames[index]} className="w-10">
              <p className="text-sm font-bold text-slate-900">{value}</p>
              <p className="text-[10px] text-slate-400">{tierNames[index]}</p>
            </div>
          ))}
        </div>
      ) : (
        <span className="shrink-0 text-sm font-bold text-slate-900">{points}</span>
      )}
    </li>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl bg-white border border-slate-200/80 shadow-2xl flex flex-col min-h-0 overflow-hidden animate-in slide-in-from-right duration-300 ease-out"
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-base font-extrabold text-slate-900 tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5 custom-scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
}

const PODIUM: Record<
  number,
  {
    topGradient: string;
    frontGradient: string;
    height: string;
    avatarSize: string;
    avatarTone: string;
    pinClass: string;
  }
> = {
  1: {
    topGradient: 'linear-gradient(180deg, #fef08a 0%, #facc15 100%)',
    frontGradient: 'linear-gradient(180deg, #facc15 0%, #f59e0b 55%, #fef3c7 100%)',
    height: 'h-32 sm:h-40',
    avatarSize: 'w-16 h-16 sm:w-20 sm:h-20 text-lg sm:text-xl',
    avatarTone: 'bg-amber-100 text-amber-800',
    pinClass: 'border-amber-500 bg-amber-100',
  },
  2: {
    topGradient: 'linear-gradient(180deg, #bae6fd 0%, #7dd3fc 100%)',
    frontGradient: 'linear-gradient(180deg, #38bdf8 0%, #7dd3fc 58%, #e0f2fe 100%)',
    height: 'h-24 sm:h-32',
    avatarSize: 'w-14 h-14 sm:w-16 sm:h-16 text-base sm:text-lg',
    avatarTone: 'bg-sky-100 text-sky-700',
    pinClass: 'border-sky-300 bg-white',
  },
  3: {
    topGradient: 'linear-gradient(180deg, #ede9fe 0%, #ddd6fe 100%)',
    frontGradient: 'linear-gradient(180deg, #a78bfa 0%, #c4b5fd 58%, #f5f3ff 100%)',
    height: 'h-20 sm:h-28',
    avatarSize: 'w-14 h-14 sm:w-16 sm:h-16 text-base sm:text-lg',
    avatarTone: 'bg-violet-100 text-violet-700',
    pinClass: 'border-violet-300 bg-white',
  },
};

export function Leaderboard({ currentUser }: LeaderboardProps) {
  const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const thisPeriod = useMemo(() => currentPeriod(), []);
  const [period, setPeriod] = useState(thisPeriod);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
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


  const ranking = board?.peringkat ?? [];
  const podiumRows = ranking.filter((row) => row.total_poin > 0).slice(0, 3);

  return (
    <div className="w-full pb-8">
      <div className="relative overflow-hidden rounded-[2rem] bg-white border border-slate-200/80 shadow-xs">
        {/* Panggung Atas + Sunburst Rays */}
        <div className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-36 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, rgba(250, 204, 21, 0.11) 0deg 10deg, transparent 10deg 20deg)',
              maskImage: 'radial-gradient(circle, rgba(0,0,0,1) 15%, rgba(0,0,0,0) 68%)',
              WebkitMaskImage: 'radial-gradient(circle, rgba(0,0,0,1) 15%, rgba(0,0,0,0) 68%)',
            }}
          />

          {/* Bar atas */}
          <div className="relative z-10 grid grid-cols-2 items-start gap-y-2 px-4 pt-4 sm:grid-cols-[1fr_auto_1fr] sm:px-6 sm:pt-5">
            <button
              type="button"
              onClick={() => setShowRules((open) => !open)}
              aria-expanded={showRules}
              className="col-start-1 row-start-1 flex h-9 w-fit items-center gap-1.5 rounded-full bg-white border border-slate-200/90 px-3 text-sm font-semibold text-slate-700 hover:text-[#1E3A8A] hover:border-slate-300 shadow-2xs cursor-pointer sm:h-10 sm:px-3.5"
            >
              <Info className="h-4 w-4 text-[#1E3A8A]" />
              Poin
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showRules ? 'rotate-180' : ''}`} />
            </button>
            <div className="col-span-2 row-start-2 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">Leaderboard</h2>
              <div className="mt-0.5 flex items-center justify-center gap-1 text-sm font-medium text-slate-400">
                <button type="button" onClick={() => setPeriod((p) => shiftPeriod(p, -1))} aria-label="Bulan sebelumnya" className="p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="min-w-[7.5rem] sm:min-w-[8.5rem] text-slate-600 font-semibold">{periodLabel(period)}</span>
                <button
                  type="button"
                  onClick={() => setPeriod((p) => shiftPeriod(p, 1))}
                  disabled={period >= thisPeriod}
                  aria-label="Bulan berikutnya"
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-500 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer"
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
                className="col-start-2 row-start-1 h-9 w-9 justify-self-end rounded-full bg-white border border-slate-200/90 text-[#1E3A8A] shadow-2xs flex items-center justify-center hover:bg-blue-50 hover:border-blue-200 cursor-pointer sm:col-start-3 sm:h-10 sm:w-10"
              >
                <Plus className="w-5 h-5" />
              </button>
            ) : (
              <span className="hidden" />
            )}
          </div>

          {showRules && (
            <>
              <div aria-hidden="true" onClick={() => setShowRules(false)} className="fixed inset-0 z-30 bg-slate-900/25 sm:z-10 sm:bg-transparent" />
              <div className="fixed inset-x-3 bottom-20 z-30 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-xl sm:absolute sm:inset-x-6 sm:bottom-auto sm:top-[5.75rem] sm:z-20 sm:max-h-none sm:overflow-visible sm:px-6 sm:py-5">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Cara dapat poin</h3>
                    <p className="text-xs text-slate-400">Kumpulkan poinmu bulan ini, pemenang diumumkan tiap tanggal 1!</p>
                  </div>
                  <button type="button" onClick={() => setShowRules(false)} aria-label="Tutup" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <ul className="grid border-t border-slate-100 md:grid-cols-2 md:gap-x-10">
                  {(board?.aturan_poin ?? []).map((rule) => (
                    <RuleRow key={rule.aktivitas} activity={rule.aktivitas} points={rule.poin} />
                  ))}
                </ul>
              </div>
            </>
          )}

          {isLoading ? (
            <div className="relative z-10 flex items-center justify-center gap-2 py-24 text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#1E3A8A]" />
              Memuat...
            </div>
          ) : errorMessage ? (
            <div className="relative z-10 flex flex-col items-center gap-3 py-20 text-center">
              <AlertCircle className="w-7 h-7 text-rose-500" />
              <p className="text-sm font-medium text-slate-600">{errorMessage}</p>
              <button type="button" onClick={loadBoard} className="h-9 px-4 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                Coba lagi
              </button>
            </div>
          ) : (
            <>
              {/* Podium 3D Perspektif (Variasi D: Soft Sky, Warm Gold & Lavender — tanpa bintang/piala/daun) */}
              <div className="relative z-10 mx-auto grid max-w-2xl grid-cols-[1fr_1.12fr_1fr] items-end px-3 pt-8 sm:px-10 sm:pt-10">
                {[2, 1, 3].map((place) => {
                  const row = podiumRows[place - 1];
                  const style = PODIUM[place];
                  return (
                    <div key={place} className="flex min-w-0 flex-col items-center">
                      <div className="relative mb-2">
                        <span
                          aria-hidden="true"
                          className={`absolute -top-1.5 left-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 ${style.pinClass}`}
                        />
                        {row ? (
                          <Avatar
                            name={row.nama}
                            photo={row.foto}
                            shapeClass="rounded-2xl"
                            toneClass={style.avatarTone}
                            className={`${style.avatarSize} border-[3px] border-white shadow-md`}
                          />
                        ) : (
                          <div className={`${style.avatarSize} rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50`} />
                        )}
                      </div>

                      <p className="w-full truncate px-1 text-center text-xs sm:text-sm font-bold text-slate-900">
                        {row ? row.nama : '—'}
                      </p>
                      <span className="mt-0.5 mb-2.5 inline-flex items-center gap-1 text-xs font-bold tabular-nums text-slate-500">
                        <Coins className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span>{row ? row.total_poin.toLocaleString('id-ID') : 0}</span>
                      </span>

                      <div className="flex w-full flex-col items-stretch">
                        {/* Tutup atas 3D perspektif */}
                        <div
                          className="h-3.5 sm:h-4 w-full"
                          style={{
                            background: style.topGradient,
                            clipPath: 'polygon(10% 0%, 90% 0%, 100% 100%, 0% 100%)',
                          }}
                        />
                        {/* Sisi depan blok podium dengan fade lembut ke putih */}
                        <div
                          className={`relative flex w-full items-start justify-center pt-3 sm:pt-4 text-white ${style.height}`}
                          style={{ background: style.frontGradient }}
                        >
                          <span className="text-4xl sm:text-5xl font-black leading-none drop-shadow-xs">
                            {place}
                          </span>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-12"
                            style={{
                              background: 'linear-gradient(180deg, rgba(255,255,255,0) 0%, #ffffff 100%)',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Status periode */}
              <p className="relative z-10 px-4 pb-3 pt-1 text-center text-[11px] font-semibold text-slate-400">
                {board?.pemenang.length
                  ? 'Pemenang bulan ini sudah dikunci.'
                  : board?.periode_berjalan
                  ? 'Peringkat sementara hingga pemenang ditetapkan tiap tanggal 1.'
                  : 'Pemenang belum dikunci untuk bulan ini.'}
              </p>

              {/* Daftar Peringkat */}
              <div className="relative z-10 px-3 pb-5 pt-1 sm:px-6">
                {ranking.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-400">Belum ada karyawan aktif.</p>
                ) : (
                  <ul className="space-y-2">
                    {ranking.map((row) => (
                      <LeaderboardItem key={row.user_id} row={row} isMe={row.user_id === currentUser.id} />
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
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

export function LeaderboardItem({ row, isMe }: { row: LeaderboardRow; isMe: boolean }) {
  const change = row.perubahan;
  return (
    <li
      className={`flex items-center gap-2 sm:gap-3 rounded-2xl px-2.5 sm:px-3.5 py-2.5 transition-colors ${
        isMe
          ? 'bg-sky-50/90 border border-sky-200 text-slate-900'
          : 'bg-slate-50/80 hover:bg-slate-100/70 border border-transparent text-slate-900'
      }`}
    >
      <span className={`w-6 text-center text-sm font-extrabold tabular-nums ${isMe ? 'text-[#1E3A8A]' : 'text-slate-400'}`}>
        {row.rank}
      </span>
      <Avatar
        name={row.nama}
        photo={row.foto}
        shapeClass="rounded-xl"
        className="h-10 w-10 shrink-0 text-xs border border-white shadow-2xs"
      />
      <p className="min-w-0 flex-1 line-clamp-2 break-words leading-snug text-sm font-bold text-slate-900">{row.nama}</p>
      <span
        className={`hidden xs:inline-flex w-6 sm:w-9 shrink-0 items-center justify-end gap-0.5 text-xs font-bold ${
          change === null || change === 0 ? 'text-slate-300' : change > 0 ? 'text-emerald-600' : 'text-rose-500'
        }`}
        title="Perubahan peringkat dibanding minggu lalu"
      >
        {change !== null && change > 0 && <ChevronUp className="h-3.5 w-3.5" />}
        {change !== null && change < 0 && <ChevronDown className="h-3.5 w-3.5" />}
        {change === null || change === 0 ? '–' : Math.abs(change)}
      </span>
      <p className="inline-flex min-w-[3.5rem] sm:min-w-[4.5rem] shrink-0 items-center justify-end gap-1.5 pr-1 text-right text-sm font-extrabold tabular-nums text-slate-900">
        <Coins className="h-3.5 w-3.5 text-amber-500 shrink-0" />
        <span>{row.total_poin.toLocaleString('id-ID')}</span>
      </p>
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
