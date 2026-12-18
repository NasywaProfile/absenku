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

export function Avatar({ name, photo, className }: { name: string; photo: string | null; className: string }) {
  const [hasError, setHasError] = useState(false);
  if (photo && !hasError) {
    return <img src={photo} alt={name} onError={() => setHasError(true)} className={`${className} rounded-full object-cover bg-slate-100`} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return (
    <div className={`${className} rounded-full ${AVATAR_TONES[tone(name)]} text-[#1E3A8A] font-bold flex items-center justify-center`}>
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
        {detail && !hasTiers && <p className="text-xs text-slate-400">{detail}</p>}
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
  1: { block: 'bg-[#1E3A8A] text-white', height: 'h-28 sm:h-36', avatar: 'w-20 h-20 sm:w-24 sm:h-24 text-2xl' },
  2: { block: 'bg-[#93B1EE] text-[#1E3A8A]', height: 'h-20 sm:h-28', avatar: 'w-16 h-16 sm:w-[4.5rem] sm:h-[4.5rem] text-lg' },
  3: { block: 'bg-[#BFD2F7] text-[#1E3A8A]', height: 'h-14 sm:h-20', avatar: 'w-16 h-16 sm:w-[4.5rem] sm:h-[4.5rem] text-lg' },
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
      <div className="relative overflow-hidden rounded-[2rem] bg-[#DCE7FB]">
        {/* Bar atas */}
        <div className="grid grid-cols-2 items-start gap-y-2 px-4 pt-4 sm:grid-cols-[1fr_auto_1fr] sm:px-5 sm:pt-5">
          <button
            type="button"
            onClick={() => setShowRules((open) => !open)}
            aria-expanded={showRules}
            className="col-start-1 row-start-1 flex h-9 w-fit items-center gap-1.5 rounded-full bg-white/80 px-3 text-sm font-semibold text-[#1E3A8A] hover:bg-white cursor-pointer sm:h-10 sm:px-3.5"
          >
            <Info className="h-4 w-4" />
            Poin
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showRules ? 'rotate-180' : ''}`} />
          </button>
          <div className="col-span-2 row-start-2 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <h2 className="text-lg font-extrabold text-slate-900">Leaderboard</h2>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-sm font-medium text-slate-500">
              <button type="button" onClick={() => setPeriod((p) => shiftPeriod(p, -1))} aria-label="Bulan sebelumnya" className="p-1 rounded-full hover:bg-white/80 cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[7.5rem] sm:min-w-[8.5rem]">{periodLabel(period)}</span>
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
              className="col-start-2 row-start-1 h-9 w-9 justify-self-end rounded-full bg-[#1E3A8A] text-white shadow-sm flex items-center justify-center hover:bg-[#172b6b] cursor-pointer sm:col-start-3 sm:h-10 sm:w-10"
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
            <div className="fixed inset-x-3 bottom-20 z-30 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-2xl border border-slate-100 bg-white px-4 py-4 shadow-xl sm:absolute sm:inset-x-6 sm:bottom-auto sm:top-[5.75rem] sm:z-20 sm:max-h-none sm:overflow-visible sm:px-6 sm:py-5 sm:shadow-none">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Cara dapat poin</h3>
                  <p className="text-xs text-slate-400">Dihitung per bulan, mulai dari nol tiap tanggal 1.</p>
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

              <p className="mt-3 text-xs text-slate-400">
                Terlambat tidak dapat poin, tapi juga tidak mengurangi. Kalau poin sama, yang poin tugasnya lebih banyak ada di atas.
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
            <div className="flex items-end px-3 pt-10 sm:px-12 sm:pt-12">
              {[2, 1, 3].map((place) => {
                const row = podiumRows[place - 1];
                const style = PODIUM[place];
                return (
                  <div key={place} className="flex min-w-0 flex-1 flex-col items-center">
                    <div className="relative">
                      {place === 1 && <Crown className="absolute -top-7 left-1/2 h-7 w-7 -translate-x-1/2 fill-white text-white" />}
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
                    <div className={`mt-3 flex w-full items-start justify-center rounded-t-2xl pt-2 ${style.block} ${style.height}`}>
                      <span className="text-4xl font-extrabold">{place}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Daftar */}
            <div className="relative -mt-4 rounded-t-[2rem] bg-[#F5F7FB] px-3 pb-3 pt-4">
              {ranking.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">Belum ada karyawan aktif.</p>
              ) : (
                <ul className="space-y-1.5">
                  {ranking.map((row) => (
                    <LeaderboardItem key={row.user_id} row={row} isMe={row.user_id === currentUser.id} />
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

export function LeaderboardItem({ row, isMe }: { row: LeaderboardRow; isMe: boolean }) {
  const change = row.perubahan;
  return (
    <li
      className={`flex items-center gap-3 rounded-full px-3 py-2 ${
        isMe ? 'bg-[#D3E2FC] text-[#10224F]' : 'bg-white text-slate-900'
      }`}
    >
      <span className={`w-5 text-center text-sm font-bold ${isMe ? 'text-[#1E3A8A]/70' : 'text-slate-400'}`}>{row.rank}</span>
      <Avatar name={row.nama} photo={row.foto} className="h-11 w-11 shrink-0 text-sm" />
      <p className="min-w-0 flex-1 truncate text-[15px] font-bold">{row.nama}</p>
      <span
        className={`inline-flex w-9 shrink-0 items-center justify-end gap-0.5 text-xs font-bold ${
          change === null || change === 0 ? (isMe ? 'text-[#1E3A8A]/40' : 'text-slate-300') : change > 0 ? ('text-emerald-600') : ('text-rose-500')
        }`}
        title="Perubahan peringkat dibanding minggu lalu"
      >
        {change !== null && change > 0 && <ChevronUp className="h-3.5 w-3.5" />}
        {change !== null && change < 0 && <ChevronDown className="h-3.5 w-3.5" />}
        {change === null || change === 0 ? '–' : Math.abs(change)}
      </span>
      <p className="w-20 shrink-0 pr-2 text-right text-base font-bold">
        {row.total_poin.toLocaleString('id-ID')} <span className={`text-xs font-medium ${isMe ? 'text-[#1E3A8A]/70' : 'text-slate-400'}`}>poin</span>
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
