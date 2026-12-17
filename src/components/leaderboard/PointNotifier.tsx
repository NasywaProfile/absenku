import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { ApiClient, POINTS_CHECK_EVENT } from '../../lib/api-client.ts';
import { User } from '../../types/index.ts';

interface PointToast {
  id: string;
  total: number;
  lines: { keterangan: string; poin: number }[];
}

const CHECK_INTERVAL_MS = 30000;
const TOAST_DURATION_MS = 8000;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Memeriksa poin baru milik karyawan secara berkala dan menampilkannya sebagai
 * notifikasi kecil di kanan bawah, dengan gaya yang sama seperti notifikasi simpan biodata.
 */
export function PointNotifier({ currentUser }: { currentUser: User }) {
  const [toasts, setToasts] = useState<PointToast[]>([]);
  const isChecking = useRef(false);
  const isEmployee = currentUser.role === 'EMPLOYEE';
  const sinceKey = `leaderboard_seen_since_${currentUser.id}`;
  const idsKey = `leaderboard_seen_ids_${currentUser.id}`;

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const check = useCallback(async () => {
    if (!isEmployee || isChecking.current) return;
    isChecking.current = true;
    try {
      const since = localStorage.getItem(sinceKey);
      const result = await ApiClient.getLeaderboardNotifications(since ?? undefined);
      localStorage.setItem(sinceKey, result.sekarang);
      if (!since) return;

      const seenIds = readJson<string[]>(idsKey, []);
      const fresh = result.poin_baru.filter((entry) => !seenIds.includes(entry.id));
      if (fresh.length === 0) return;

      localStorage.setItem(idsKey, JSON.stringify([...seenIds, ...fresh.map((entry) => entry.id)].slice(-100)));
      const toast: PointToast = {
        id: `${Date.now()}`,
        total: fresh.reduce((sum, entry) => sum + entry.poin, 0),
        lines: fresh.map((entry) => ({ keterangan: entry.keterangan, poin: entry.poin })),
      };
      setToasts((current) => [...current, toast].slice(-3));
      window.setTimeout(() => dismiss(toast.id), TOAST_DURATION_MS);
    } catch {
      // Gagal memeriksa tidak perlu mengganggu pengguna; dicoba lagi pada pemeriksaan berikutnya.
    } finally {
      isChecking.current = false;
    }
  }, [dismiss, idsKey, isEmployee, sinceKey]);

  useEffect(() => {
    if (!isEmployee) return;
    check();
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    const onPointsMayChange = () => window.setTimeout(check, 1200);
    window.addEventListener(POINTS_CHECK_EVENT, onPointsMayChange);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(POINTS_CHECK_EVENT, onPointsMayChange);
      window.removeEventListener('focus', check);
    };
  }, [check, isEmployee]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex max-w-sm flex-col gap-3 sm:max-w-md">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-white p-4 text-slate-800 shadow-xl animate-in fade-in slide-in-from-bottom-5 duration-300"
        >
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <Trophy className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 pr-1">
            <p className="text-xs font-bold leading-snug text-slate-900">
              {toast.total >= 0 ? `Kamu dapat ${toast.total > 0 ? '+' : ''}${toast.total} poin!` : `Poin kamu berkurang ${Math.abs(toast.total)}`}
            </p>
            <ul className="mt-1 space-y-0.5">
              {toast.lines.map((line, index) => (
                <li key={index} className="flex justify-between gap-3 text-[11px] leading-snug text-slate-600">
                  <span className="min-w-0 truncate">{line.keterangan}</span>
                  <span className={`shrink-0 font-bold ${line.poin >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {line.poin >= 0 ? '+' : ''}{line.poin}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="-mr-1 -mt-1 shrink-0 cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:text-slate-700"
            title="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
