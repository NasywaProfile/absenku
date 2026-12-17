import React from 'react';
import { createRoot } from 'react-dom/client';

const SPLASH_DURATION_MS = 2600;

function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

function Mascot() {
  return (
    <svg className="welcome-splash__mascot" viewBox="0 0 340 400" width="290" height="341" style={{ overflow: "visible" }} aria-hidden="true">
      <path d="M252 52c18-22 56-24 62-6 5 15-16 20-20 6-3-9 10-13 15-6" fill="none" stroke="#10224F" strokeWidth="5" strokeLinecap="round" />
      <rect x="112" y="240" width="86" height="124" rx="30" fill="#1E86FF" />
      <rect x="192" y="240" width="68" height="124" rx="28" fill="#1262E8" />
      <ellipse cx="152" cy="368" rx="50" ry="15" fill="#1E86FF" />
      <ellipse cx="228" cy="368" rx="44" ry="14" fill="#1262E8" />
      <g fill="#0A72F0">
        <circle cx="192" cy="196" r="92" />
        <circle cx="120" cy="178" r="60" />
        <circle cx="272" cy="188" r="62" />
        <circle cx="150" cy="108" r="62" />
        <circle cx="244" cy="108" r="62" />
        <circle cx="196" cy="84" r="48" />
        <circle cx="124" cy="236" r="46" />
        <circle cx="252" cy="240" r="50" />
      </g>
      <g className="welcome-splash__wave">
        <path d="M262 214c34 12 64 44 70 90 2 12-16 16-20 4-8-26-28-46-56-54z" fill="#1262E8" />
        <ellipse cx="322" cy="316" rx="22" ry="20" fill="#1262E8" />
        <path d="M312 336l-4 14m16-12l1 14m11-18l6 12" stroke="#10224F" strokeWidth="4" strokeLinecap="round" />
      </g>
      <circle cx="176" cy="124" r="7" fill="#10224F" />
      <path d="M170 138c14 16 34 14 44-2" fill="none" stroke="#10224F" strokeWidth="5" strokeLinecap="round" />
      <g transform="rotate(-6 110 216)">
        <rect x="40" y="158" width="150" height="86" rx="9" fill="#16335B" />
        <circle cx="100" cy="200" r="11" fill="#5BA8FF" />
        <circle cx="100" cy="200" r="5" fill="#16335B" />
        <rect x="76" y="238" width="124" height="9" rx="4.5" fill="#0E2347" />
      </g>
      <ellipse cx="52" cy="226" rx="38" ry="30" fill="#0B64E8" />
      <path d="M72 206l14 10m-14 4l16 6m-14 6l14 4" stroke="#10224F" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function WelcomeSplash({ firstName }: { firstName: string }) {
  return (
    <div className="welcome-splash" role="status" aria-live="polite">
      <div className="welcome-splash__content">
        <Mascot />
        <p className="welcome-splash__greeting">{getGreeting(new Date())},</p>
        <p className="welcome-splash__name">{firstName}</p>
        <span className="welcome-splash__bar" />
      </div>
    </div>
  );
}

/**
 * Menampilkan layar sapaan singkat di atas aplikasi setelah login berhasil,
 * lalu menghapus dirinya sendiri. Dilewati bila pengguna memilih kurangi gerakan.
 */
export function showWelcomeSplash(fullName: string): void {
  if (typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const firstName = fullName.trim().split(/\s+/)[0] || 'kembali';
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(<WelcomeSplash firstName={firstName} />);

  window.setTimeout(() => {
    root.unmount();
    host.remove();
  }, SPLASH_DURATION_MS);
}
