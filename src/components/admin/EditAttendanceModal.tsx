import { useState, useMemo, useEffect } from 'react';
import {
  MapPin,
  Save,
  X,
  Maximize2,
  Minimize2,
  Laptop,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import {
  AttendanceRecord,
  LocationStatus,
  AttendanceStatus,
  LeaveCategory,
} from '../../types/index.ts';
import { AppStorage } from '../../lib/storage.ts';
import { getApprovedLeaveForDate } from '../../lib/attendance-status.ts';
import { formatIndonesianDate } from '../../lib/time-utils.ts';

interface EditAttendanceModalProps {
  record: AttendanceRecord;
  isOpen: boolean;
  onClose: () => void;
  currentUserId?: string;
  currentUserName?: string;
  onSave: (updatedRecord: AttendanceRecord, leaveCategory?: LeaveCategory | 'NONE') => void;
}

const LEAVE_CATEGORIES: { id: LeaveCategory | 'NONE'; label: string }[] = [
  { id: 'NONE', label: 'Hadir' },
  { id: 'WFH', label: 'WFH' },
  { id: 'BUSINESS_TRIP', label: 'Dinas Luar' },
  { id: 'LEAVE', label: 'Cuti / Izin' },
  { id: 'SICK', label: 'Sakit' },
];

export function EditAttendanceModal({
  record,
  isOpen,
  onClose,
  currentUserId,
  currentUserName,
  onSave,
}: EditAttendanceModalProps) {
  if (!isOpen || !record) return null;

  const isSelf = Boolean(
    currentUserId !== 'usr_super_admin' && (
      (currentUserId && record.userId === currentUserId) ||
      (currentUserName && record.userName.toLowerCase() === currentUserName.toLowerCase())
    )
  );

  // Cek perizinan aktif yang disetujui pada tanggal ini
  const existingLeave = useMemo(() => {
    const leaves = AppStorage.getLeaveRequests();
    return getApprovedLeaveForDate(leaves, { id: record.userId, name: record.userName }, record.date);
  }, [record.userId, record.userName, record.date]);

  const [leaveCategory, setLeaveCategory] = useState<LeaveCategory | 'NONE'>(() => {
    if (existingLeave) return existingLeave.category;
    if (record.clockInLocationStatus === 'WFH_APPROVED' || record.workMode === 'WFH') return 'WFH';
    if (record.clockInLocationStatus === 'DINAS_APPROVED' || record.workMode === 'DINAS') return 'BUSINESS_TRIP';
    return 'NONE';
  });

  const [locationStatus, setLocationStatus] = useState<LocationStatus>(() =>
    record.clockInLocationStatus === 'OUT_OF_RANGE' ? 'OUT_OF_RANGE' : 'IN_OFFICE'
  );

  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>(
    record.clockInStatus || 'ON_TIME'
  );

  const [lateMinutes, setLateMinutes] = useState<number>(record.clockInLateMinutes || 0);
  const [notes, setNotes] = useState<string>(record.notes || existingLeave?.reason || '');
  const [clockInTime, setClockInTime] = useState<string>(() => {
    const raw = record.clockInTime || '08:00';
    const clean = raw.replace(/\s*WIB/i, '').trim();
    return clean.length >= 4 ? clean.substring(0, 5) : '08:00';
  });
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    if (!isOpen || !record) return;
    const leaves = AppStorage.getLeaveRequests();
    const l = getApprovedLeaveForDate(leaves, { id: record.userId, name: record.userName }, record.date);
    if (l) {
      setLeaveCategory(l.category);
    } else if (record.clockInLocationStatus === 'WFH_APPROVED' || record.workMode === 'WFH') {
      setLeaveCategory('WFH');
    } else if (record.clockInLocationStatus === 'DINAS_APPROVED' || record.workMode === 'DINAS') {
      setLeaveCategory('BUSINESS_TRIP');
    } else {
      setLeaveCategory('NONE');
    }

    setLocationStatus(record.clockInLocationStatus === 'OUT_OF_RANGE' ? 'OUT_OF_RANGE' : 'IN_OFFICE');
    setAttendanceStatus(record.clockInStatus || 'ON_TIME');
    setLateMinutes(record.clockInLateMinutes || 0);
    setNotes(record.notes || l?.reason || '');

    const raw = record.clockInTime || '08:00';
    const clean = raw.replace(/\s*WIB/i, '').trim();
    setClockInTime(clean.length >= 4 ? clean.substring(0, 5) : '08:00');
  }, [record, isOpen]);

  const isOffSelected = leaveCategory === 'LEAVE' || leaveCategory === 'SICK';
  const isRemoteSelected = leaveCategory === 'WFH' || leaveCategory === 'BUSINESS_TRIP';

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isSelf) {
      alert('Admin tidak diizinkan mengubah catatan presensi miliknya sendiri.');
      return;
    }

    AppStorage.setLeaveCategoryForDate(
      {
        id: record.userId,
        name: record.userName,
        avatar: record.userAvatar,
        department: record.department,
        employmentType: record.employmentType,
      },
      record.date,
      leaveCategory,
      { reason: notes, reviewerName: 'Administrator' }
    );

    const effectiveLocationStatus: LocationStatus =
      leaveCategory === 'WFH'
        ? 'WFH_APPROVED'
        : leaveCategory === 'BUSINESS_TRIP'
        ? 'DINAS_APPROVED'
        : locationStatus;

    const cleanClockInTime = isOffSelected
      ? '08:00'
      : clockInTime
      ? clockInTime.replace(/\s*wib/i, '').trim()
      : '08:00';

    const updated: AttendanceRecord = {
      ...record,
      clockInLocationStatus: effectiveLocationStatus,
      clockInStatus: isOffSelected ? 'ON_TIME' : attendanceStatus,
      clockInTime: cleanClockInTime,
      clockInLateMinutes: !isOffSelected && attendanceStatus === 'LATE' ? Math.max(1, lateMinutes) : 0,
      clockInDistanceMeter: isOffSelected
        ? 0
        : effectiveLocationStatus === 'IN_OFFICE'
        ? 15
        : effectiveLocationStatus === 'WFH_APPROVED' || effectiveLocationStatus === 'DINAS_APPROVED'
        ? record.clockInDistanceMeter ?? 0
        : Math.max(101, record.clockInDistanceMeter || 500),
      workMode:
        leaveCategory === 'WFH' ? 'WFH' : leaveCategory === 'BUSINESS_TRIP' ? 'DINAS' : 'WFO',
      notes:
        notes.trim() ||
        (isOffSelected
          ? `OFF (${leaveCategory === 'SICK' ? 'Sakit' : 'Cuti / Izin'})`
          : undefined),
      syncStatus: 'SYNCED',
    };

    onSave(updated, leaveCategory);
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 font-sans ${
        isFullScreen
          ? 'items-center justify-center p-0'
          : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
      }`}
    >
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={onClose}
      />
      <div
        className={`relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
          isFullScreen
            ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
            : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
        }`}
      >
        {/* Header Modal (Opsi E1: Rata Kiri + Close di Kanan) */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="min-w-0">
            <h3 className="font-extrabold text-slate-900 text-sm sm:text-base tracking-tight truncate">
              Edit Status Presensi
            </h3>
            <p className="text-slate-400 text-[11px] sm:text-xs font-medium truncate mt-0.5">
              {record.userName} · {formatIndonesianDate(record.date)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body (Opsi E1: Kompak 1 Layar) */}
        <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col min-h-0">
          <div
            className={`flex-1 overflow-y-auto p-5 space-y-4 text-xs ${
              isFullScreen ? 'max-w-xl mx-auto w-full py-7' : ''
            }`}
          >
            {isSelf && (
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-600 flex items-center gap-2 text-xs font-medium">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Admin tidak dapat mengubah catatan presensi miliknya sendiri.</span>
              </div>
            )}

            {/* 1. Kategori Kehadiran (Pill Navy) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-500">Kategori Kehadiran</label>
                <span className="text-[10px] text-slate-400">Hanya tanggal ini</span>
              </div>
              <div className="flex gap-1 sm:gap-1.5">
                {LEAVE_CATEGORIES.map((cat) => {
                  const active = leaveCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setLeaveCategory(cat.id)}
                      className={`flex-auto px-1 xs:px-1.5 sm:px-3 py-2 sm:py-1.5 rounded-full text-[11px] xs:text-xs text-center whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? 'bg-[#1E3A8A] text-white font-bold shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 font-semibold'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {isOffSelected && (
                <div className="px-3 py-2 rounded-xl bg-amber-50/80 border border-amber-200/80 text-amber-900 text-[11px] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    <b>{leaveCategory === 'SICK' ? 'Sakit:' : 'Cuti / Izin:'}</b> Bebas presensi &amp; tidak dihitung hadir.
                  </span>
                </div>
              )}

              {isRemoteSelected && (
                <div className="px-3 py-2 rounded-xl bg-blue-50/80 border border-blue-200/80 text-[#1E3A8A] text-[11px] flex items-center gap-2">
                  {leaveCategory === 'WFH' ? (
                    <Laptop className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    Karyawan tetap presensi; lokasi dicatat sebagai <b>{leaveCategory === 'WFH' ? 'WFH (Dari Rumah)' : 'Dinas Luar'}</b>.
                  </span>
                </div>
              )}
            </div>

            {/* 2. Lokasi Presensi (Segmented Capsule — khusus Hadir biasa) */}
            {leaveCategory === 'NONE' && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-500">Lokasi Presensi</label>
                <div className="grid grid-cols-2 p-1 rounded-full bg-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => setLocationStatus('IN_OFFICE')}
                    className={`py-1.5 rounded-full transition-all cursor-pointer ${
                      locationStatus === 'IN_OFFICE'
                        ? 'bg-white text-emerald-700 font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-semibold'
                    }`}
                  >
                    Area Kantor
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationStatus('OUT_OF_RANGE')}
                    className={`py-1.5 rounded-full transition-all cursor-pointer ${
                      locationStatus === 'OUT_OF_RANGE'
                        ? 'bg-white text-rose-600 font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-semibold'
                    }`}
                  >
                    Luar Radius
                  </button>
                </div>
              </div>
            )}

            {/* 3. Status Waktu Masuk (Segmented Capsule — hilang jika OFF) */}
            {!isOffSelected && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-500">Status Waktu Masuk</label>
                <div className="grid grid-cols-2 p-1 rounded-full bg-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAttendanceStatus('ON_TIME');
                      setLateMinutes(0);
                    }}
                    className={`py-1.5 rounded-full transition-all cursor-pointer ${
                      attendanceStatus === 'ON_TIME'
                        ? 'bg-white text-emerald-700 font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-semibold'
                    }`}
                  >
                    Tepat Waktu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttendanceStatus('LATE');
                      if (lateMinutes === 0) setLateMinutes(15);
                    }}
                    className={`py-1.5 rounded-full transition-all cursor-pointer ${
                      attendanceStatus === 'LATE'
                        ? 'bg-white text-amber-700 font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-semibold'
                    }`}
                  >
                    Terlambat
                  </button>
                </div>
              </div>
            )}

            {/* 4. Jam Masuk & Durasi Terlambat (Sejajar 2 Kolom) */}
            {!isOffSelected && (
              <div className={`grid gap-3 ${attendanceStatus === 'LATE' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-500">Jam Masuk (WIB)</label>
                  <input
                    type="time"
                    value={clockInTime}
                    onChange={(e) => setClockInTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-bold text-slate-800 outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 transition-all"
                  />
                </div>

                {attendanceStatus === 'LATE' && (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-amber-700">Terlambat (Menit)</label>
                    <input
                      type="number"
                      min={1}
                      value={lateMinutes}
                      onChange={(e) => setLateMinutes(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/50 focus:bg-white text-xs font-bold text-amber-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    />
                  </div>
                )}
              </div>
            )}

            {/* 5. Catatan (Opsional) */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-500">
                Catatan <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tulis catatan perizinan atau alasan perubahan status..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 resize-none transition-all"
              />
            </div>
          </div>

          {/* Footer Actions (Opsi E1 — tanpa tombol Batal karena sudah ada ikon silang) */}
          {!isSelf && (
            <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end shrink-0">
              <button
                type="submit"
                className="px-5 py-2 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] text-white font-bold rounded-full text-xs transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
