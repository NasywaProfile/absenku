import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, X } from 'lucide-react';
import { ApiClient } from '../../lib/api-client.ts';
import { User } from '../../types/index.ts';

// Jendela perayaan: ubah CELEBRATION_START_DAY ke 1 setelah selesai uji coba dummy
// (saat ini disetel ke 23 agar langsung tampil di tanggal 23 untuk demo).
const CELEBRATION_START_DAY = 23;
const CELEBRATION_WINDOW_DAYS = 7;

interface PodiumEntry {
  rank: number;
  userId: string;
  name: string;
  avatar: string | null;
  department: string | null;
  totalPoints: number;
}

interface CelebrationData {
  periode: string;
  top3: PodiumEntry[];
}

interface ConfettiParticle {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
}

interface WinnerCelebrationModalProps {
  currentUser: User;
  users: User[];
  onOpenLeaderboard: () => void;
}

function formatPeriodMonthYear(period: string): string {
  const [yearStr, monthStr] = period.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return period;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(year, month - 1, 1));
  } catch {
    return period;
  }
}

function getInitials(name: string): string {
  return (name || 'K')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

function getShortName(name: string): string {
  const parts = (name || '').trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[1][0]}.`;
}

function isWithinCelebrationWindow(): boolean {
  const day = new Date().getDate();
  return day >= CELEBRATION_START_DAY && day < CELEBRATION_START_DAY + CELEBRATION_WINDOW_DAYS;
}

export function WinnerCelebrationModal({
  currentUser,
  users,
  onOpenLeaderboard,
}: WinnerCelebrationModalProps) {
  const [data, setData] = useState<CelebrationData | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);
  const animRef = useRef<number | null>(null);

  const stopConfetti = useCallback(() => {
    if (animRef.current !== null) {
      window.cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    particlesRef.current = [];
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const fireConfetti = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colors = ['#F59E0B', '#FBBF24', '#FDE68A', '#60A5FA', '#10B981', '#F43F5E'];
    for (let i = 0; i < 115; i++) {
      particlesRef.current.push({
        x: window.innerWidth * (0.16 + Math.random() * 0.68),
        y: -10 - Math.random() * 140,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        vx: (Math.random() - 0.5) * 5,
        vy: 2.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.18,
        life: 1,
      });
    }

    const loop = () => {
      const c = canvasRef.current;
      if (!c) {
        animRef.current = null;
        return;
      }
      const context = c.getContext('2d');
      if (!context) {
        animRef.current = null;
        return;
      }
      context.clearRect(0, 0, c.width, c.height);
      particlesRef.current = particlesRef.current.filter(
        (p) => p.y < c.height + 30 && p.life > 0.02
      );
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.rot += p.vrot;
        if (p.y > c.height * 0.72) p.life -= 0.02;
        context.save();
        context.globalAlpha = Math.max(0, p.life);
        context.translate(p.x, p.y);
        context.rotate(p.rot);
        context.fillStyle = p.color;
        context.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        context.restore();
      }
      if (particlesRef.current.length > 0) {
        animRef.current = window.requestAnimationFrame(loop);
      } else {
        animRef.current = null;
      }
    };

    if (animRef.current === null) {
      animRef.current = window.requestAnimationFrame(loop);
    }
  }, []);

  useEffect(() => {
    if (!currentUser?.id) return;
    if (!isWithinCelebrationWindow()) return;

    let cancelled = false;

    const loadWinners = async () => {
      try {
        const groups = await ApiClient.getLeaderboardWinners();
        let resolved: CelebrationData | null = null;

        if (Array.isArray(groups) && groups.length > 0) {
          for (const group of groups) {
            const valid = (group.pemenang || [])
              .filter((w) => w.total_poin > 0)
              .sort((a, b) => a.peringkat - b.peringkat)
              .slice(0, 3);
            if (valid.length > 0) {
              resolved = {
                periode: group.periode || valid[0].periode,
                top3: valid.map((w) => ({
                  rank: w.peringkat,
                  userId: w.pengguna_id,
                  name: w.nama_karyawan,
                  avatar: w.foto_karyawan,
                  department: w.divisi,
                  totalPoints: w.total_poin,
                })),
              };
              break;
            }
          }
        }

        if (!resolved) {
          const currentBoard = await ApiClient.getLeaderboard().catch(() => null);
          const rows = (currentBoard?.peringkat || []).filter((r) => r.total_poin > 0).slice(0, 3);
          if (rows.length > 0 && currentBoard) {
            resolved = {
              periode: currentBoard.periode,
              top3: rows.map((r) => ({
                rank: r.rank,
                userId: r.user_id,
                name: r.nama,
                avatar: r.foto,
                department: r.divisi,
                totalPoints: r.total_poin,
              })),
            };
          }
        }

        if (cancelled || !resolved || resolved.top3.length === 0) return;

        const seenKey = `winner_celebration_v3_seen_${currentUser.id}_${resolved.periode}`;
        if (localStorage.getItem(seenKey) === '1') return;

        setData(resolved);
        setIsOpen(true);
      } catch {
        // Abaikan bila offline atau gagal mengambil data pemenang
      }
    };

    loadWinners();

    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => fireConfetti(), 120);
    const onResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      stopConfetti();
    };
  }, [fireConfetti, isOpen, stopConfetti]);

  const markAsSeenAndClose = () => {
    if (data) {
      try {
        localStorage.setItem(`winner_celebration_v3_seen_${currentUser.id}_${data.periode}`, '1');
      } catch {
        // ignore storage quota errors
      }
    }
    stopConfetti();
    setIsOpen(false);
  };

  if (!isOpen || !data || data.top3.length === 0) return null;

  const first = data.top3.find((e) => e.rank === 1) || data.top3[0];
  const second = data.top3.find((e) => e.rank === 2) || data.top3[1] || null;
  const third = data.top3.find((e) => e.rank === 3) || data.top3[2] || null;

  const resolveAvatar = (entry: PodiumEntry) =>
    entry.avatar || users.find((u) => u.id === entry.userId)?.avatar || '';

  const isMeFirst = first.userId === currentUser.id;
  const periodLabel = formatPeriodMonthYear(data.periode);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-[120]"
      />
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 animate-in fade-in duration-200 font-sans">
        <div
          className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs cursor-pointer"
          onClick={markAsSeenAndClose}
        />

        {/* CLEAN WHITE PODIUM CARD WITH SOFT SHADOW */}
        <div
          className="relative z-10 w-full max-w-md bg-white rounded-3xl border border-slate-200/90 shadow-2xl shadow-slate-900/15 overflow-hidden text-slate-900 px-6 pt-7 pb-6 text-center space-y-5 animate-in zoom-in-95 duration-300"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.16) 0%, rgba(251, 191, 36, 0) 58%)',
          }}
        >
          <button
            type="button"
            onClick={markAsSeenAndClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Tutup"
            aria-label="Tutup perayaan"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header */}
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-700 text-[11px] font-bold">
              <span>{periodLabel}</span>
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {isMeFirst ? 'Selamat, Kamu Juara #1!' : 'Juara #1 Bulan Ini!'}
            </h2>
            <p className="text-xs text-slate-500">
              {isMeFirst
                ? `Terima kasih atas performa terbaikmu di ${periodLabel}.`
                : `Apresiasi untuk para peraih poin tertinggi di ${periodLabel}.`}
            </p>
          </div>

          {/* Tangga Podium 3 Besar (#2 - #1 - #3) */}
          <div className="grid grid-cols-3 items-end gap-2.5 pt-2">
            {/* KIRI: #2 */}
            <div className="flex flex-col items-center min-w-0">
              {second ? (
                <>
                  {resolveAvatar(second) ? (
                    <img
                      src={resolveAvatar(second)}
                      alt={second.name}
                      className="w-11 h-11 rounded-full object-cover ring-2 ring-slate-200 shadow-xs"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-slate-700 text-white text-xs font-extrabold flex items-center justify-center ring-2 ring-slate-200 shadow-xs">
                      {getInitials(second.name)}
                    </div>
                  )}
                  <p className="text-[11px] font-bold text-slate-700 mt-1.5 truncate max-w-full px-0.5" title={second.name}>
                    {getShortName(second.name)}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400 mb-2">
                    {second.totalPoints} poin
                  </p>
                  <div className="w-full h-20 rounded-t-2xl bg-slate-100 border border-b-0 border-slate-200/90 flex flex-col items-center justify-center">
                    <span className="text-base font-extrabold text-slate-500">#2</span>
                  </div>
                </>
              ) : (
                <div className="w-full h-20 rounded-t-2xl bg-slate-50 border border-b-0 border-slate-200/70 flex items-center justify-center">
                  <span className="text-sm font-bold text-slate-300">#2</span>
                </div>
              )}
            </div>

            {/* TENGAH: #1 (HIGHLIGHTED GOLD) */}
            <div className="flex flex-col items-center min-w-0">
              <Crown className="w-5 h-5 text-amber-500 fill-amber-400/35 mb-1 drop-shadow-xs" />
              {resolveAvatar(first) ? (
                <img
                  src={resolveAvatar(first)}
                  alt={first.name}
                  className="w-14 h-14 rounded-full object-cover ring-4 ring-amber-300/80 shadow-md shadow-amber-500/20"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#1E3A8A] text-white text-base font-extrabold flex items-center justify-center ring-4 ring-amber-300/80 shadow-md shadow-amber-500/20">
                  {getInitials(first.name)}
                </div>
              )}
              <p className="text-xs font-extrabold text-slate-900 mt-1.5 truncate max-w-full px-0.5" title={first.name}>
                {first.name}
              </p>
              <p className="text-[11px] font-extrabold text-amber-600 mb-2">
                {first.totalPoints} poin
              </p>
              <div className="w-full h-28 rounded-t-2xl bg-gradient-to-b from-amber-400 to-amber-500 text-white shadow-md shadow-amber-500/25 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold leading-none">#1</span>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-50 mt-1">
                  Terbaik
                </span>
              </div>
            </div>

            {/* KANAN: #3 */}
            <div className="flex flex-col items-center min-w-0">
              {third ? (
                <>
                  {resolveAvatar(third) ? (
                    <img
                      src={resolveAvatar(third)}
                      alt={third.name}
                      className="w-11 h-11 rounded-full object-cover ring-2 ring-slate-200 shadow-xs"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-slate-600 text-white text-xs font-extrabold flex items-center justify-center ring-2 ring-slate-200 shadow-xs">
                      {getInitials(third.name)}
                    </div>
                  )}
                  <p className="text-[11px] font-bold text-slate-700 mt-1.5 truncate max-w-full px-0.5" title={third.name}>
                    {getShortName(third.name)}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400 mb-2">
                    {third.totalPoints} poin
                  </p>
                  <div className="w-full h-14 rounded-t-2xl bg-slate-50 border border-b-0 border-slate-200/90 flex flex-col items-center justify-center">
                    <span className="text-sm font-extrabold text-slate-400">#3</span>
                  </div>
                </>
              ) : (
                <div className="w-full h-14 rounded-t-2xl bg-slate-50 border border-b-0 border-slate-200/70 flex items-center justify-center">
                  <span className="text-xs font-bold text-slate-300">#3</span>
                </div>
              )}
            </div>
          </div>

          {/* CTA */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                markAsSeenAndClose();
                onOpenLeaderboard();
              }}
              className="w-full h-11 rounded-full bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs active:scale-[0.98]"
            >
              Lihat Leaderboard
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
