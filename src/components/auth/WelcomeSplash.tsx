import React from 'react';
import { createRoot } from 'react-dom/client';

const SPLASH_DURATION_MS = 1900;

function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

function WelcomeSplash({ firstName }: { firstName: string }) {
  return (
    <div className="welcome-splash" role="status" aria-live="polite">
      <div className="welcome-splash__content">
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
