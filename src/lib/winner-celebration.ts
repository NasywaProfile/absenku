/** Pop-up perayaan pemenang bulan lalu tampil pada tanggal 1 s/d 7 (WIB, sama dengan zona waktu leaderboard di server). */
const CELEBRATION_START_DAY = 1;
const CELEBRATION_END_DAY = 7;

/**
 * Periode (YYYY-MM) pemenang yang dirayakan hari ini, yaitu bulan lalu.
 * Mengembalikan null bila di luar tanggal 1-7.
 */
export function getCelebrationPeriod(now: Date = new Date()): string | null {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);

  if (day < CELEBRATION_START_DAY || day > CELEBRATION_END_DAY) return null;

  const previousYear = month === 1 ? year - 1 : year;
  const previousMonth = month === 1 ? 12 : month - 1;
  return `${previousYear}-${String(previousMonth).padStart(2, '0')}`;
}

function seenKey(userId: string, period: string): string {
  return `winner_celebration_v4_seen_${userId}_${period}`;
}

export function hasSeenCelebration(userId: string, period: string): boolean {
  try {
    return localStorage.getItem(seenKey(userId, period)) === '1';
  } catch {
    return false;
  }
}

export function markCelebrationSeen(userId: string, period: string): void {
  try {
    localStorage.setItem(seenKey(userId, period), '1');
  } catch {
    // Abaikan bila penyimpanan browser penuh atau diblokir
  }
}
