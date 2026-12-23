import { useState } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  AlertTriangle,
  ShieldCheck,
  CheckCircle,
  MapPin,
  Building2,
  Lock,
} from 'lucide-react';
import { GeolocationWidget } from './GeolocationWidget.tsx';
import { User, OfficeConfig, AttendanceType, AttendanceRecord } from '../../types/index.ts';
import { Coordinates, formatDistanceDisplay } from '../../lib/geo-utils.ts';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import {
  calculateClockInPunctuality,
  getCurrentTimeString,
  getCurrentDateString,
} from '../../lib/time-utils.ts';
import { AppStorage } from '../../lib/storage.ts';
import { ApiClient } from '../../lib/api-client.ts';
import { getApprovedLeaveForDate, isOffCategory } from '../../lib/attendance-status.ts';
import { saveAttendanceWithOfflineSupport } from '../../lib/offline-sync.ts';
import { GeofenceIllustration } from '../common/Illustrations.tsx';

interface ClockInOutModalProps {
  type?: AttendanceType;
  currentUser: User;
  officeConfig: OfficeConfig;
  existingTodayRecord?: AttendanceRecord;
  onClose: () => void;
  onSuccess: (record: AttendanceRecord) => void;
}

export function ClockInOutModal({
  currentUser,
  officeConfig,
  existingTodayRecord,
  onClose,
  onSuccess,
}: ClockInOutModalProps) {
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [distanceMeter, setDistanceMeter] = useState<number>(0);
  const [isWithinRadius, setIsWithinRadius] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showLocationDialog, setShowLocationDialog] = useState<boolean>(false);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);

  const currentTime = getCurrentTimeString();
  const currentDate = getCurrentDateString();

  // Cek perizinan yang disetujui hari ini (prioritas: Sakit > Cuti/Izin > Dinas Luar > WFH)
  const userLeaves = AppStorage.getLeaveRequests();
  const todayApprovedLeave = getApprovedLeaveForDate(
    userLeaves,
    { id: currentUser.id, name: currentUser.name },
    currentDate
  );
  const isWfhApproved = todayApprovedLeave?.category === 'WFH';
  const isBusinessTripApproved = todayApprovedLeave?.category === 'BUSINESS_TRIP';
  // WFH & Dinas Luar tetap wajib presensi, hanya lokasinya boleh di luar radius kantor
  const hasRemoteApproval = isWfhApproved || isBusinessTripApproved;
  // Cuti/Izin & Sakit = OFF, bebas presensi
  const isOffToday = Boolean(todayApprovedLeave && isOffCategory(todayApprovedLeave.category));

  // Hitung ketepatan waktu untuk Clock In berdasarkan konfigurasi Super Admin
  const punctuality = calculateClockInPunctuality(
    currentTime,
    officeConfig.workStartHour || '08:00',
    officeConfig.gracePeriodMinutes || 0
  );

  const handleLocationVerified = (
    c: Coordinates,
    distance: number,
    withinRadius: boolean
  ) => {
    const isGeofenceActive = officeConfig.isGeofenceActive ?? true;
    setCoords(c);
    setDistanceMeter(distance);
    setIsWithinRadius(isGeofenceActive ? withinRadius : true);
  };

  const handleActionSubmit = () => {
    setSubmitError(null);

    if (isOffToday) {
      setSubmitError('Hari ini Anda berstatus OFF (' + (todayApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin') + ') sehingga tidak perlu presensi.');
      return;
    }

    if (!coords) {
      setSubmitError('Sinyal GPS lokasi belum terdeteksi. Pastikan izin lokasi browser aktif atau klik tombol Segarkan GPS.');
      return;
    }

    const isFreelance = currentUser.employmentType === 'FREELANCE';

    // Jika di luar radius dan tidak ada izin WFH/Dinas Luar yang disetujui, beri peringatan
    // Pengecualian: Karyawan Freelance bersifat hybrid/fleksibel (tidak wajib ke kantor)
    if (!isWithinRadius && !hasRemoteApproval && !isFreelance) {
      setShowLocationDialog(true);
      return;
    }

    executeModalSubmit();
  };

  const executeModalSubmit = async () => {
    if (!coords) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const isFreelance = currentUser.employmentType === 'FREELANCE';
      const locationStatus = isBusinessTripApproved
        ? 'DINAS_APPROVED'
        : isWfhApproved
        ? 'WFH_APPROVED'
        : isWithinRadius
        ? 'IN_OFFICE'
        : isFreelance
        ? 'WFH_APPROVED'
        : 'OUT_OF_RANGE';

      const effectiveWorkMode =
        locationStatus === 'DINAS_APPROVED'
          ? 'DINAS'
          : locationStatus === 'WFH_APPROVED'
          ? 'WFH'
          : isFreelance
          ? (isWithinRadius ? 'WFO' : 'WFH')
          : 'WFO';

      // Ketepatan waktu presensi dihitung murni dari jam masuk kerja (bukan dipaksa terlambat karena radius)
      const isLateClockIn = punctuality.status === 'LATE';
      const clockInStatusResult = isLateClockIn ? 'LATE' : 'ON_TIME';
      const lateMinutesResult = isLateClockIn ? punctuality.lateMinutes : 0;

      let newRecord: AttendanceRecord = {
        id: `att-${Date.now()}`,
        userId: currentUser.id,
        userName: currentUser.name,
        userAvatar: currentUser.avatar,
        department: currentUser.department,
        employmentType: currentUser.employmentType || 'CONTRACT',
        workMode: effectiveWorkMode,
        date: currentDate,
        clockInTime: currentTime,
        clockInLat: coords.latitude,
        clockInLng: coords.longitude,
        clockInDistanceMeter: distanceMeter,
        clockInLocationStatus: locationStatus,
        clockInStatus: clockInStatusResult,
        clockInLateMinutes: lateMinutesResult,
        notes: notes.trim() || undefined,
        syncStatus: 'SYNCED',
      };

      // Sinkronisasi otoritatif langsung ke Laravel Backend & MySQL
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (isOnline) {
        try {
          const res = await ApiClient.clockIn({
            id: newRecord.id,
            user_id: newRecord.userId,
            pengguna_id: newRecord.userId,
            date: newRecord.date,
            clock_in_time: newRecord.clockInTime,
            clock_in_lat: newRecord.clockInLat,
            clock_in_lng: newRecord.clockInLng,
            clock_in_distance_meter: newRecord.clockInDistanceMeter,
            clock_in_location_status: newRecord.clockInLocationStatus,
            clock_in_status: newRecord.clockInStatus,
            clock_in_late_minutes: newRecord.clockInLateMinutes,
            work_mode: newRecord.workMode,
            notes: newRecord.notes,
          });

          const srv = res?.record;
          if (srv) {
            newRecord = {
              ...newRecord,
              id: srv.id || newRecord.id,
              clockInTime: srv.jam_masuk || srv.clock_in_time || newRecord.clockInTime,
              clockInDistanceMeter: srv.jarak_meter ?? srv.clock_in_distance_meter ?? newRecord.clockInDistanceMeter,
              clockInLocationStatus: (srv.status_lokasi || srv.clock_in_location_status || newRecord.clockInLocationStatus) as any,
              clockInStatus: (srv.status_kehadiran || srv.clock_in_status || newRecord.clockInStatus) as any,
              clockInLateMinutes: srv.menit_keterlambatan ?? srv.clock_in_late_minutes ?? newRecord.clockInLateMinutes,
              workMode: (srv.mode_kerja || srv.work_mode || newRecord.workMode) as any,
              syncStatus: 'SYNCED',
            };
          }
        } catch (apiErr: any) {
          if (apiErr?.status === 401) {
            setSubmitError('Sesi login Anda telah berakhir. Silakan login kembali agar presensi masuk tersimpan ke server.');
            setIsSubmitting(false);
            return;
          }
          if (apiErr?.status === 403 || apiErr?.status === 422) {
            setSubmitError(apiErr.message || 'Presensi ditolak oleh server.');
            setIsSubmitting(false);
            return;
          }
          if (apiErr?.status === 409) {
            const srv = apiErr.data?.record;
            if (srv) {
              newRecord = {
                ...newRecord,
                id: srv.id || newRecord.id,
                clockInTime: srv.jam_masuk || srv.clock_in_time || newRecord.clockInTime,
                clockInDistanceMeter: srv.jarak_meter ?? srv.clock_in_distance_meter ?? newRecord.clockInDistanceMeter,
                clockInLocationStatus: (srv.status_lokasi || srv.clock_in_location_status || newRecord.clockInLocationStatus) as any,
                clockInStatus: (srv.status_kehadiran || srv.clock_in_status || newRecord.clockInStatus) as any,
                clockInLateMinutes: srv.menit_keterlambatan ?? srv.clock_in_late_minutes ?? newRecord.clockInLateMinutes,
                workMode: (srv.mode_kerja || srv.work_mode || newRecord.workMode) as any,
                syncStatus: 'SYNCED',
              };
            } else {
              setSubmitError(apiErr.message || 'Presensi masuk hari ini sudah pernah tercatat.');
              setIsSubmitting(false);
              return;
            }
          } else {
            // Kendala jaringan: simpan lokal dengan status PENDING_SYNC untuk diunggah otomatis saat koneksi pulih
            newRecord.syncStatus = 'PENDING_SYNC';
          }
        }
      } else {
        newRecord.syncStatus = 'PENDING_SYNC';
      }

      const { record } = saveAttendanceWithOfflineSupport(newRecord, 'CLOCK_IN');
      onSuccess(record);
    } catch (err: unknown) {
      setSubmitError((err as Error).message || 'Gagal menyimpan presensi.');
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 font-sans overflow-hidden ${
        isFullScreen
          ? 'items-center justify-center p-0'
          : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
      }`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div
        className={`relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
          isFullScreen
            ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
            : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
        }`}
      >
        
        {/* Header Modal */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-start justify-between shrink-0 bg-white gap-3">
          {/* Top-Left Zoom Button */}
          <div className="w-9 shrink-0 flex items-start">
            <button
              type="button"
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200/80 transition-colors cursor-pointer shrink-0 mt-0.5"
              title={isFullScreen ? "Perkecil Tampilan" : "Perbesar Layar Penuh"}
            >
              {isFullScreen ? (
                <Minimize2 className="w-4 h-4 text-slate-600" />
              ) : (
                <Maximize2 className="w-4 h-4 text-slate-600" />
              )}
            </button>
          </div>

          {/* Judul & Subjudul diposisikan di tengah persis */}
          <div className="flex-1 min-w-0 text-center px-1 sm:px-3 space-y-0.5 flex flex-col items-center justify-center pt-0.5">
            <h3 className="font-bold text-base sm:text-lg text-slate-900 tracking-tight leading-snug">
              Presensi Masuk Kerja
            </h3>
            <p className="text-xs text-slate-500 font-medium leading-normal truncate">
              {currentUser.name}
            </p>
          </div>

          {/* Container Tombol Tutup Panel di pojok kanan atas */}
          <div className="w-9 shrink-0 flex items-start justify-end">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full border border-slate-200 transition-colors cursor-pointer shrink-0 mt-0.5"
              title="Tutup"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
          {/* Feedback Error */}
          {submitError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Status Waktu & Ketepatan (Center di Tampilan Mobile, Flex-Row di Desktop) */}
          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl flex flex-col items-center justify-center text-center sm:flex-row sm:items-center sm:justify-between sm:text-left gap-3">
            <div className="space-y-1 flex flex-col items-center sm:items-start text-center sm:text-left w-full sm:w-auto">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <span className="text-slate-500">Waktu Presensi:</span>
                <span className="font-bold text-slate-900 text-sm">{currentTime} WIB</span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium text-center sm:text-left">
                Jam Masuk Wajib: <strong className="text-slate-800">{officeConfig.workStartHour || '08:00'} WIB</strong>
              </p>
            </div>

            <div className="flex justify-center sm:justify-end w-full sm:w-auto">
              <span
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
                  punctuality.status === 'ON_TIME'
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-orange-100 text-orange-900 border border-orange-300'
                }`}
              >
                {punctuality.status === 'ON_TIME' ? (
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-700 shrink-0" />
                )}
                {punctuality.status === 'ON_TIME' ? (isWfhApproved ? 'Hadir (WFH)' : isBusinessTripApproved ? 'Hadir (Dinas Luar)' : 'Hadir (Masuk)') : punctuality.remarks}
              </span>
            </div>
          </div>

          {/* Input Alasan Keterlambatan (Hanya tampil jika terdeteksi terlambat & sifatnya opsional) */}
          {punctuality.status === 'LATE' && (
            <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl space-y-2 animate-in fade-in duration-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Alasan Keterlambatan</span>
                </label>
                <span className="text-[10px] text-amber-700 font-medium bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200/80">
                  Opsional
                </span>
              </div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tulis alasan terlambat jika ada (misal: terjebak macet, ban bocor, kendala di perjalanan, dll)..."
                rows={2}
                maxLength={300}
                className="w-full text-xs p-2.5 bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 placeholder:text-slate-400 text-slate-800 transition-all resize-none leading-relaxed"
              />
            </div>
          )}

          {/* Snapshot Geofence Radar Widget (Mengisi card secara proporsional dan penuh) */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs h-[420px] sm:h-[450px] flex flex-col">
            <GeolocationWidget
              officeConfig={officeConfig}
              onLocationVerified={handleLocationVerified}
              currentUser={currentUser}
              isWfhApproved={isWfhApproved}
              isBusinessTripApproved={isBusinessTripApproved}
            />
          </div>
        </div>

        {/* Modal Footer (Action Button Full-Width) */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-100 flex items-center shrink-0 bg-white">
          <button
            type="button"
            onClick={handleActionSubmit}
            disabled={isSubmitting || !coords || isOffToday}
            className="w-full py-3 px-6 text-white font-bold rounded-2xl shadow-xs transition-all duration-200 active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs sm:text-sm flex items-center justify-center gap-2 bg-[#1E3A8A] hover:bg-[#172554]"
          >
            <ShieldCheck className="w-4.5 h-4.5 text-white shrink-0" />
            <span>
              {isSubmitting
                ? 'Memproses Presensi...'
                : isOffToday
                ? `Tidak Aktif (Status OFF: ${todayApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'})`
                : isWfhApproved
                ? 'Presensi Masuk (WFH) Sekarang'
                : isBusinessTripApproved
                ? 'Presensi Masuk (Dinas Luar) Sekarang'
                : 'Presensi Masuk Sekarang'}
            </span>
          </button>
        </div>

      </div>

      {/* Modern Dialog Konfirmasi Luar Radius */}
      <ModernConfirmDialog
        isOpen={showLocationDialog}
        variant="location"
        title="Konfirmasi Presensi Luar Radius"
        message={`Posisi GPS Anda saat ini berjarak ${formatDistanceDisplay(distanceMeter)} dari kantor (di luar batas radius kantor ${officeConfig.geofenceRadiusMeter}m).\n\nTetap lanjutkan presensi? Catatan presensi akan ditandai dengan status "Luar Radius".`}
        confirmText="Lanjutkan Presensi"
        cancelText="Batal"
        onConfirm={() => {
          setShowLocationDialog(false);
          executeModalSubmit();
        }}
        onCancel={() => setShowLocationDialog(false)}
      />
    </div>
  );
}
