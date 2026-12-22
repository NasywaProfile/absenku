/**
 * Time Utilities & Attendance Calculation
 * Mengkalkulasi status ketepatan waktu (Tepat Waktu / Terlambat / Pulang Cepat),
 * durasi jam kerja, dan toleransi keterlambatan (grace period).
 */

import { AttendanceStatus } from '../types/index.ts';

/**
 * Parsing string waktu "HH:mm" atau "HH:mm:ss" menjadi total menit sejak tengah malam (00:00)
 */
export function timeStringToMinutes(timeStr: string): number {
  const parts = timeStr.split(':');
  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  return hours * 60 + minutes;
}

/**
 * Hitung status keterlambatan absensi masuk (Clock In)
 * 
 * Aturan Logika:
 * - Jam masuk kantor: Misal 08:30 (510 menit)
 * - Toleransi keterlambatan (Grace Period): Misal 15 menit (sehingga batas maksimal 08:45)
 * - Jika karyawan absen <= 08:45: Dianggap ON_TIME (Tepat Waktu)
 * - Jika karyawan absen > 08:45: Dihitung TERLAMBAT, dengan selisih menit dihitung dari jam masuk awal (08:30)
 * 
 * @param clockInTimeStr Waktu absensi masuk dalam format "HH:mm:ss" atau "HH:mm"
 * @param workStartTimeStr Jam masuk wajib kantor, misal "08:30"
 * @param gracePeriodMinutes Menit toleransi keterlambatan, misal 15 menit
 */
export function calculateClockInPunctuality(
  clockInTimeStr: string,
  workStartTimeStr: string = '08:00',
  gracePeriodMinutes: number = 0
): {
  status: AttendanceStatus;
  lateMinutes: number;
  remarks: string;
} {
  const actualMinutes = timeStringToMinutes(clockInTimeStr);
  const scheduledMinutes = timeStringToMinutes(workStartTimeStr || '08:00');
  const cutoffMinutes = scheduledMinutes + (gracePeriodMinutes || 0);

  // Absen sebelum atau tepat pada jam masuk (atau batas toleransi)
  if (actualMinutes <= cutoffMinutes) {
    return {
      status: 'ON_TIME',
      lateMinutes: 0,
      remarks: 'Tepat Waktu',
    };
  }

  // Absen melewati batas jam masuk -> Dihitung terlambat terhadap jam masuk kantor
  const lateMinutes = actualMinutes - scheduledMinutes;
  return {
    status: 'LATE',
    lateMinutes,
    remarks: `Terlambat ${formatDurationHuman(lateMinutes)}`,
  };
}

/**
 * Hitung durasi jam kerja antara Clock In dan Clock Out dalam menit
 */
export function calculateWorkDurationMinutes(
  clockInTimeStr: string,
  clockOutTimeStr: string
): number {
  const inMinutes = timeStringToMinutes(clockInTimeStr);
  const outMinutes = timeStringToMinutes(clockOutTimeStr);
  if (outMinutes < inMinutes) {
    // Lewat tengah malam / shift malam
    return 1440 - inMinutes + outMinutes;
  }
  return Math.max(0, outMinutes - inMinutes);
}

/**
 * Format durasi menit ke tampilan jam dan menit ramah pengguna
 * Contoh: 75 menit -> "1 Jam 15 Menit", 120 menit -> "2 Jam", 25 menit -> "25 Menit"
 */
export function formatDurationHuman(minutes: number): string {
  if (!minutes || minutes <= 0) return '0 Menit';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} Menit`;
  if (m === 0) return `${h} Jam`;
  return `${h} Jam ${m} Menit`;
}

/**
 * Format tanggal format Indonesia (WIB)
 * Contoh: "Kamis, 1 Okt 2026"
 */
export function formatIndonesianDate(dateString: string): string {
  if (!dateString) return '';
  try {
    const parts = dateString.split('-');
    let date: Date;
    if (parts.length === 3) {
      date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    } else {
      date = new Date(dateString);
    }
    const formatted = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
    // Replace non-breaking spaces, multiple spaces, and normalize comma spacing
    return formatted.replace(/[\u202f\u00a0\s]+/g, ' ').replace(/\s*,\s*/g, ', ').trim();
  } catch {
    return dateString;
  }
}

/**
 * Format tanggal lengkap (bulan tidak disingkat)
 * Contoh: "Jumat, 18 Desember 2026"
 */
export function formatIndonesianDateLong(dateString: string): string {
  if (!dateString) return '';
  try {
    const parts = dateString.split('-');
    const date =
      parts.length === 3
        ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
        : new Date(dateString);
    const formatted = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return formatted.replace(/[\u202f\u00a0\s]+/g, ' ').replace(/\s*,\s*/g, ', ').trim();
  } catch {
    return dateString;
  }
}

/**
 * Format tanggal ringkas tanpa nama hari
 * Contoh: "26 Okt 2026"
 */
export function formatIndonesianDateShort(dateString: string): string {
  if (!dateString) return '';
  try {
    const parts = dateString.split('-');
    let date: Date;
    if (parts.length === 3) {
      date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    } else {
      date = new Date(dateString);
    }
    const formatted = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
    return formatted.replace(/[\u202f\u00a0\s]+/g, ' ').trim();
  } catch {
    return dateString;
  }
}

/**
 * Ambil waktu saat ini dalam format "HH:mm:ss"
 */
export function getCurrentTimeString(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/**
 * Ambil tanggal saat ini dalam format "YYYY-MM-DD"
 */
export function getCurrentDateString(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Hitung label singkat tanggal deadline ("17 Des") dan status melewati deadline
 */
export function getDeadlineMeta(
  dueDate?: string,
  isCompleted = false
): { label: string; isOverdue: boolean; overdueDays: number } {
  if (!dueDate) return { label: '-', isOverdue: false, overdueDays: 0 };
  const dateOnly = dueDate.slice(0, 10);
  const parts = dateOnly.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { label: dueDate, isOverdue: false, overdueDays: 0 };
  }
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const label = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' })
    .format(target)
    .replace(/[\u202f\u00a0\s]+/g, ' ')
    .trim();

  if (isCompleted) {
    return { label, isOverdue: false, overdueDays: 0 };
  }

  const todayParts = getCurrentDateString().split('-').map(Number);
  const today = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);
  const diffDays = Math.floor((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  return {
    label,
    isOverdue: diffDays > 0,
    overdueDays: diffDays > 0 ? diffDays : 0,
  };
}
