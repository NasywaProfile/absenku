import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coins, X } from 'lucide-react';
import { ApiClient, POINTS_CHECK_EVENT } from '../../lib/api-client.ts';
import { User } from '../../types/index.ts';

interface PointToast {
  id: string;
  total: number;
  lines: { keterangan: string; poin: number }[];
}

interface StatusToast {
  id: string;
  message: string;
}

const CHECK_INTERVAL_MS = 20000;
const TOAST_DURATION_MS = 8000;
const STATUS_TOAST_DURATION_MS = 3500;
const TIMESTAMP_OVERLAP_MS = 2000;
export const APP_TOAST_EVENT = 'app:toast';

export function showAppToast(message: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(APP_TOAST_EVENT, { detail: { message } }));
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function shiftSinceBack(sinceIso: string): string {
  const parsed = Date.parse(sinceIso);
  if (Number.isNaN(parsed)) return sinceIso;
  return new Date(parsed - TIMESTAMP_OVERLAP_MS).toISOString();
}

/**
 * Memeriksa poin baru milik karyawan secara berkala / setelah aksi (presensi, logbook, tugas)
 * dan menampilkannya sebagai pop-up toast di pojok kanan bawah.
 * Juga menampung toast status ringan (mis. simpan logbook) agar tersusun rapi tanpa saling menumpuk.
 */
export function PointNotifier({ currentUser }: { currentUser: User }) {
  const [pointToasts, setPointToasts] = useState<PointToast[]>([]);
  const [statusToasts, setStatusToasts] = useState<StatusToast[]>([]);
  const isChecking = useRef(false);
  const pendingCheck = useRef(false);
  const canReceivePointNotifications =
    currentUser.role === 'EMPLOYEE' || currentUser.role === 'ADMIN';
  const sinceKey = `leaderboard_seen_since_${currentUser.id}`;
  const idsKey = `leaderboard_seen_ids_${currentUser.id}`;

  const dismissPoint = useCallback((id: string) => {
    setPointToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const dismissStatus = useCallback((id: string) => {
    setStatusToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const check = useCallback(async () => {
    if (!canReceivePointNotifications) return;
    if (isChecking.current) {
      pendingCheck.current = true;
      return;
    }
    isChecking.current = true;
    try {
      const since = localStorage.getItem(sinceKey);
      const querySince = since ? shiftSinceBack(since) : undefined;
      const result = await ApiClient.getLeaderboardNotifications(querySince);
      localStorage.setItem(sinceKey, result.sekarang);
      if (!since) return;

      const seenIds = readJson<string[]>(idsKey, []);
      const fresh = result.poin_baru.filter((entry) => !seenIds.includes(entry.id));
      if (fresh.length === 0) return;

      localStorage.setItem(idsKey, JSON.stringify([...seenIds, ...fresh.map((entry) => entry.id)].slice(-100)));
      const toast: PointToast = {
        id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        total: fresh.reduce((sum, entry) => sum + entry.poin, 0),
        lines: fresh.map((entry) => ({ keterangan: entry.keterangan, poin: entry.poin })),
      };
      setPointToasts((current) => [...current, toast].slice(-3));
      window.setTimeout(() => dismissPoint(toast.id), TOAST_DURATION_MS);
    } catch {
      // Gagal memeriksa tidak perlu mengganggu pengguna; dicoba lagi pada pemeriksaan berikutnya.
    } finally {
      isChecking.current = false;
      if (pendingCheck.current) {
        pendingCheck.current = false;
        window.setTimeout(check, 300);
      }
    }
  }, [canReceivePointNotifications, dismissPoint, idsKey, sinceKey]);

  useEffect(() => {
    const onAppToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      if (!detail?.message) return;
      const id = `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setStatusToasts((current) => [...current.slice(-1), { id, message: detail.message! }]);
      window.setTimeout(() => dismissStatus(id), STATUS_TOAST_DURATION_MS);
    };
    window.addEventListener(APP_TOAST_EVENT, onAppToast);
    return () => {
      window.removeEventListener(APP_TOAST_EVENT, onAppToast);
    };
  }, [dismissStatus]);

  useEffect(() => {
    if (!canReceivePointNotifications) return;
    check();
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    const onPointsMayChange = () => window.setTimeout(check, 400);
    window.addEventListener(POINTS_CHECK_EVENT, onPointsMayChange);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(POINTS_CHECK_EVENT, onPointsMayChange);
      window.removeEventListener('focus', check);
    };
  }, [canReceivePointNotifications, check]);

  if (pointToasts.length === 0 && statusToasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-[60] flex max-w-[calc(100vw-2rem)] sm:max-w-sm flex-col items-end gap-2.5">
      {pointToasts.map((toast) => {
        const isPositive = toast.total >= 0;
        const isSingle = toast.lines.length === 1;
        return (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto flex w-full ${
              isSingle ? 'items-center' : 'items-start'
            } gap-3 rounded-2xl border bg-white px-4 py-3.5 text-slate-800 shadow-xl shadow-slate-900/10 animate-in fade-in slide-in-from-bottom-4 duration-300 ${
              isPositive ? 'border-amber-200/80' : 'border-rose-200/80'
            }`}
          >
            <div
              className={`${
                isSingle ? '' : 'mt-0.5'
              } flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                isPositive
                  ? 'bg-amber-50 text-amber-600 ring-amber-200/60'
                  : 'bg-rose-50 text-rose-600 ring-rose-200/60'
              }`}
            >
              <Coins className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm font-extrabold leading-tight ${
                  isPositive ? 'text-slate-900' : 'text-rose-700'
                }`}
              >
                {toast.total > 0 ? '+' : ''}
                {toast.total} Poin
              </p>
              {isSingle ? (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {toast.lines[0].keterangan}
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {toast.lines.map((line, index) => (
                    <li
                      key={index}
                      className="flex items-center justify-between gap-3 text-[11px] leading-snug text-slate-500"
                    >
                      <span className="min-w-0 truncate">{line.keterangan}</span>
                      <span
                        className={`shrink-0 font-bold ${
                          line.poin >= 0 ? 'text-emerald-600' : 'text-rose-500'
                        }`}
                      >
                        {line.poin >= 0 ? '+' : ''}
                        {line.poin}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissPoint(toast.id)}
              aria-label="Tutup notifikasi poin"
              className={`${
                isSingle ? '' : '-mt-0.5'
              } -mr-1 shrink-0 cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600`}
              title="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}

      {statusToasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-xs font-bold text-slate-800 shadow-lg shadow-slate-900/10 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissStatus(toast.id)}
            aria-label="Tutup notifikasi"
            className="ml-1 cursor-pointer text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
