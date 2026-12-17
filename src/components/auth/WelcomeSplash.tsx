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
    <svg className="welcome-splash__mascot" viewBox="0 0 300 340" width="260" height="295" aria-hidden="true">
      <path d="M196 62c18-22 52-22 58-4 4 14-14 18-18 6-2-9 10-12 14-6" fill="none" stroke="#10224F" strokeWidth="5" strokeLinecap="round" />
      <path d="M112 200h40v78c0 14-8 20-20 20s-20-6-20-20z" fill="#2A86FF" />
      <path d="M154 200h40v78c0 14-8 20-20 20s-20-6-20-20z" fill="#1260E0" />
      <ellipse cx="132" cy="298" rx="30" ry="12" fill="#2A86FF" />
      <ellipse cx="174" cy="298" rx="30" ry="12" fill="#1260E0" />
      <path d="M74 176c-14 10-22 28-16 44 6 8 16 2 18-8l14-22z" fill="#1260E0" />
      <g fill="#0F75F0">
        <circle cx="150" cy="140" r="64" />
        <circle cx="100" cy="150" r="50" />
        <circle cx="200" cy="150" r="52" />
        <circle cx="118" cy="96" r="46" />
        <circle cx="184" cy="96" r="46" />
        <circle cx="150" cy="78" r="40" />
        <circle cx="96" cy="196" r="34" />
        <circle cx="206" cy="196" r="34" />
      </g>
      <circle cx="128" cy="124" r="5" fill="#10224F" />
      <circle cx="172" cy="124" r="5" fill="#10224F" />
      <path d="M134 144c10 10 26 10 34 0" fill="none" stroke="#10224F" strokeWidth="5" strokeLinecap="round" />
      <g transform="rotate(-8 210 200)">
        <rect x="150" y="186" width="110" height="68" rx="8" fill="#16335B" />
        <circle cx="205" cy="220" r="9" fill="#6FA8FF" />
        <path d="M140 258h130l-6 10H146z" fill="#0B1E3F" />
      </g>
      <circle cx="146" cy="236" r="20" fill="#0F75F0" />
      <path d="M136 232l4 8m6-10l4 10m6-10l2 8" stroke="#10224F" strokeWidth="3" strokeLinecap="round" />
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
