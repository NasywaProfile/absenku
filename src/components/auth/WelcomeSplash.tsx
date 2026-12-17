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
    <svg className="welcome-splash__mascot" viewBox="0 0 320 360" width="280" height="315" aria-hidden="true">
      <path d="M196 56c12-18 44-20 50-2 4 14-14 18-18 6-2-9 10-12 14-5" fill="none" stroke="#10224F" strokeWidth="5" strokeLinecap="round" />
      <rect x="112" y="226" width="46" height="84" rx="20" fill="#2A86FF" />
      <rect x="162" y="226" width="46" height="84" rx="20" fill="#1260E0" />
      <ellipse cx="134" cy="312" rx="36" ry="13" fill="#2A86FF" />
      <ellipse cx="186" cy="312" rx="36" ry="13" fill="#1260E0" />
      <g>
        <path d="M100 190c-26 8-44 30-42 56 1 10 16 12 20 2 6-18 16-28 34-38z" fill="#1260E0" />
        <path d="M60 250l-6 12m14-10l-2 13m12-14l2 12" stroke="#10224F" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <g fill="#0F75F0">
        <circle cx="160" cy="150" r="66" />
        <circle cx="106" cy="158" r="52" />
        <circle cx="214" cy="158" r="52" />
        <circle cx="122" cy="102" r="48" />
        <circle cx="198" cy="102" r="48" />
        <circle cx="160" cy="84" r="42" />
        <circle cx="104" cy="206" r="34" />
        <circle cx="216" cy="206" r="34" />
      </g>
      <ellipse cx="116" cy="152" rx="10" ry="6" fill="#6FA8FF" opacity="0.65" />
      <ellipse cx="204" cy="152" rx="10" ry="6" fill="#6FA8FF" opacity="0.65" />
      <circle cx="132" cy="128" r="7" fill="#10224F" />
      <circle cx="188" cy="128" r="7" fill="#10224F" />
      <circle cx="134" cy="125" r="2.5" fill="#fff" />
      <circle cx="190" cy="125" r="2.5" fill="#fff" />
      <path d="M138 148c10 14 34 14 44 0" fill="none" stroke="#10224F" strokeWidth="5" strokeLinecap="round" />
      <g className="welcome-splash__wave">
        <path d="M222 190c34-14 56-44 58-80 1-14-18-16-22-2-6 28-22 48-50 62z" fill="#1260E0" />
        <circle cx="270" cy="96" r="20" fill="#1260E0" />
        <path d="M262 74l-3-12m11 14l1-14m9 16l5-11" stroke="#10224F" strokeWidth="3.5" strokeLinecap="round" />
      </g>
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
