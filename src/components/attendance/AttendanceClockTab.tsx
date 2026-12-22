import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Trash2,
  Check,
  Clock,
  ShieldCheck,
  Eye,
  Users,
  AlertCircle,
  AlertTriangle,
  MapPin,
  CalendarDays,
  PenLine,
} from 'lucide-react';
import { AttendanceRecord, OfficeConfig, User, WorkMode } from '../../types/index.ts';
import { GeolocationWidget } from './GeolocationWidget.tsx';
import { Coordinates } from '../../lib/geo-utils.ts';
import {
  calculateClockInPunctuality,
  getCurrentDateString,
  getCurrentTimeString,
  formatIndonesianDate,
  formatIndonesianDateLong,
} from '../../lib/time-utils.ts';
import { AppStorage } from '../../lib/storage.ts';
import { ApiClient } from '../../lib/api-client.ts';
import {
  getApprovedLeaveForDate,
  isOffCategory,
  getDailyStatus,
  getCalendarCell,
} from '../../lib/attendance-status.ts';
import { Tooltip } from '../ui/tooltip.tsx';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import { showAppToast } from '../leaderboard/PointNotifier.tsx';

interface AttendanceClockTabProps {
  currentUser: User;
  officeConfig: OfficeConfig;
  todayRecord?: AttendanceRecord | null;
  onRefreshData: () => void;
}

export function AttendanceClockTab({
  currentUser,
  officeConfig,
  todayRecord,
  onRefreshData,
}: AttendanceClockTabProps) {
  if (currentUser.role === 'SUPER_ADMIN') {
    return (
      <div className="max-w-4xl mx-auto space-y-6 py-4 sm:py-6 font-sans antialiased">
        <div className="bg-[#1E3A8A] rounded-3xl p-6 sm:p-8 text-white  ">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center shrink-0 text-amber-300 shadow-md">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <span className="px-3 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/30 inline-block">
                  Akses Direksi / Super Admin
                </span>
                <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                  Mode Pengawasan Direksi (Bebas Absen)
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl">
                  Sebagai Super Admin, akun Anda memiliki wewenang tertinggi untuk memantau kehadiran dan kinerja seluruh tim tanpa diwajibkan melakukan presensi harian.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="p-2.5 rounded-xl bg-blue-50 text-[#1E3A8A]">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Fungsi Pemantauan Super Admin</h3>
              <p className="text-xs text-slate-500">Gunakan menu navigasi untuk memantau data operasional kantor</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="font-bold text-slate-800 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>Rekap Presensi Seluruh Staf</span>
              </div>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Pantau log kedatangan, lokasi GPS, selfie presensi, dan keterlambatan staf di menu <strong>Rekap Presensi</strong>.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="font-bold text-slate-800 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1E3A8A]" />
                <span>Kelola &amp; Terbitkan Tugas Tim</span>
              </div>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Super Admin dapat menerbitkan tugas ke anggota tim dan menyetujui hasil kerja di menu <strong>Memberikan Tugas</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const [currentCoords, setCurrentCoords] = useState<Coordinates | null>(null);
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [isWithinRadius, setIsWithinRadius] = useState<boolean>(false);
  const [workMode, setWorkMode] = useState<WorkMode>('WFO');
  const [clockInNotes, setClockInNotes] = useState('');
  const [isEditingLateReason, setIsEditingLateReason] = useState(false);
  const [editReasonText, setEditReasonText] = useState('');
  const [isSubmittingClockIn, setIsSubmittingClockIn] = useState(false);
  const [isSavingLateReason, setIsSavingLateReason] = useState(false);

  // Calendar State (Exact same as Beranda Kalender Presensi)
  const todayDateStr = getCurrentDateString();
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayDateStr);

  // Single Simple Text Box for Logbook
  const [logbookText, setLogbookText] = useState('');
  const [isExistingLog, setIsExistingLog] = useState(false);

  // Modern dialog confirmation state (no browser alert/confirm popup)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    variant?: 'warning' | 'danger' | 'info' | 'success';
    confirmText?: string;
    cancelText?: string;
    hideCancel?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Sync / refresh triggers
  const [dataVersion, setDataVersion] = useState(0);

  const calYear = calendarDate.getFullYear();
  const calMonth = calendarDate.getMonth();
  const currentMonthName = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(calendarDate);

  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay(); // 0 = Minggu (Min)
  const totalDaysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayDateNum = new Date().getDate();
  const isCurrentMonthAndYear =
    new Date().getMonth() === calMonth && new Date().getFullYear() === calYear;

  const isClockedIn = !!todayRecord;

  // Load all attendance and daily tasks for calendar markers
  const allAttendance = useMemo(() => {
    return AppStorage.getAttendanceRecords().filter((r) => r.userId === currentUser.id);
  }, [currentUser.id, dataVersion, todayRecord]);

  const isSelectedToday = selectedDate === todayDateStr;
  const selectedRecord = useMemo(() => {
    const found = allAttendance.find((a) => a.date === selectedDate);
    if (isSelectedToday) {
      return todayRecord || found || null;
    }
    return found || null;
  }, [allAttendance, selectedDate, isSelectedToday, todayRecord]);

  const allDailyTasks = useMemo(() => {
    return AppStorage.getDailyTasks().filter((t) => t.userId === currentUser.id);
  }, [currentUser.id, dataVersion]);

  const loadedDateRef = useRef<string | null>(null);

  // When selectedDate changes, load existing logbook into the single text box
  useEffect(() => {
    setIsEditingLateReason(false);
    setEditReasonText('');

    if (loadedDateRef.current === selectedDate) {
      return;
    }
    loadedDateRef.current = selectedDate;

    const existingLog = AppStorage.getDailyTaskForDate(currentUser.id, selectedDate);
    if (existingLog && ((existingLog.tasks && existingLog.tasks.length > 0) || existingLog.notes)) {
      const text = existingLog.tasks && existingLog.tasks.length > 0
        ? existingLog.tasks.join('\n')
        : existingLog.notes || '';
      setLogbookText(text);
      setIsExistingLog(true);
    } else {
      // Check if attendance record on that date had tasks summary
      const attRecord = allAttendance.find((a) => a.date === selectedDate);
      if (attRecord && attRecord.tasksDoneSummary && attRecord.tasksDoneSummary.length > 0) {
        setLogbookText(attRecord.tasksDoneSummary.join('\n'));
        setIsExistingLog(true);
      } else {
        setLogbookText('');
        setIsExistingLog(false);
      }
    }
  }, [selectedDate, currentUser.id]);

  const handleLocationUpdate = (coords: Coordinates, dist: number, within: boolean) => {
    setCurrentCoords(coords);
    setDistanceMeters(dist);
    setIsWithinRadius(within);
  };

  // Perizinan disetujui hari ini (prioritas: Sakit > Cuti/Izin > Dinas Luar > WFH)
  const userLeaves = useMemo(() => AppStorage.getLeaveRequests(), [dataVersion]);
  const todayApprovedLeave = useMemo(
    () =>
      getApprovedLeaveForDate(
        userLeaves,
        { id: currentUser.id, name: currentUser.name },
        todayDateStr
      ),
    [userLeaves, currentUser, todayDateStr]
  );
  const isWfhApproved = todayApprovedLeave?.category === 'WFH';
  const isBusinessTripApproved = todayApprovedLeave?.category === 'BUSINESS_TRIP';
  // Cuti/Izin & Sakit = OFF & bebas presensi. WFH & Dinas Luar tetap wajib presensi.
  const isOffToday = Boolean(todayApprovedLeave && isOffCategory(todayApprovedLeave.category));

  const selectedDateApprovedLeave = useMemo(
    () =>
      getApprovedLeaveForDate(
        userLeaves,
        { id: currentUser.id, name: currentUser.name },
        selectedDate
      ),
    [userLeaves, currentUser, selectedDate]
  );
  const isWfhSelectedDate = selectedDateApprovedLeave?.category === 'WFH';
  const isBusinessTripSelectedDate = selectedDateApprovedLeave?.category === 'BUSINESS_TRIP';
  const isOffSelectedDate = Boolean(
    selectedDateApprovedLeave && isOffCategory(selectedDateApprovedLeave.category)
  );
  const hasRemoteApproval = isWfhApproved || isBusinessTripApproved;
  const isFreelance = currentUser.employmentType === 'FREELANCE';
  const effectiveWorkMode = isBusinessTripApproved
    ? 'DINAS'
    : isWfhApproved
    ? 'WFH'
    : isFreelance
    ? (isWithinRadius ? 'WFO' : 'WFH')
    : workMode;

  const currentPunctuality = calculateClockInPunctuality(
    getCurrentTimeString(),
    officeConfig.workStartHour || '08:00',
    officeConfig.gracePeriodMinutes || 0
  );
  const isCurrentlyLate = currentPunctuality.status === 'LATE';

  const handleClockIn = async () => {
    if (isSubmittingClockIn || isOffToday) {
      return;
    }
    if (!currentCoords) {
      setConfirmModal({
        isOpen: true,
        title: 'Sinyal GPS Belum Terdeteksi',
        message: 'Presensi wajib menggunakan koordinat GPS nyata dari perangkat Anda. Aktifkan izin lokasi browser lalu klik Segarkan GPS.',
        variant: 'warning',
        confirmText: 'Mengerti',
        hideCancel: true,
        onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
      });
      return;
    }

    setIsSubmittingClockIn(true);
    const today = getCurrentDateString();
    const time = getCurrentTimeString();
    const punctuality = calculateClockInPunctuality(
      time,
      officeConfig.workStartHour || '08:00',
      officeConfig.gracePeriodMinutes || 0
    );
    const isLate = punctuality.status === 'LATE';
    const isFreelance = currentUser.employmentType === 'FREELANCE';
    const effectiveWorkMode = isBusinessTripApproved
      ? 'DINAS'
      : isWfhApproved
      ? 'WFH'
      : isFreelance
      ? (isWithinRadius ? 'WFO' : 'WFH')
      : workMode;
    const locationStatus = isBusinessTripApproved
      ? 'DINAS_APPROVED'
      : isWfhApproved
      ? 'WFH_APPROVED'
      : isWithinRadius
      ? 'IN_OFFICE'
      : isFreelance
      ? 'WFH_APPROVED'
      : 'OUT_OF_RANGE';

    let newRecord: AttendanceRecord = {
      id: `att_${Date.now()}`,
      userId: currentUser.id,
      userName: currentUser.name,
      userAvatar: currentUser.avatar,
      department: currentUser.department,
      employmentType: currentUser.employmentType,
      date: today,
      clockInTime: time,
      clockInLat: currentCoords.latitude,
      clockInLng: currentCoords.longitude,
      clockInDistanceMeter: distanceMeters !== null ? distanceMeters : 0,
      clockInLocationStatus: locationStatus,
      clockInStatus: isLate ? 'LATE' : 'ON_TIME',
      clockInLateMinutes: isLate ? punctuality.lateMinutes : 0,
      workMode: effectiveWorkMode,
      notes: clockInNotes.trim() || undefined,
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
        setIsSubmittingClockIn(false);
        if (apiErr?.status === 401) {
          setConfirmModal({
            isOpen: true,
            title: 'Sesi Login Berakhir',
            message: 'Sesi login Anda telah berakhir. Silakan login kembali agar presensi masuk tersimpan ke server.',
            variant: 'warning',
            confirmText: 'Mengerti',
            hideCancel: true,
            onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
          });
          return;
        }
        if (apiErr?.status === 403 || apiErr?.status === 422) {
          setConfirmModal({
            isOpen: true,
            title: 'Validasi Presensi Server',
            message: apiErr.message || 'Presensi ditolak oleh server.',
            variant: 'warning',
            confirmText: 'Mengerti',
            hideCancel: true,
            onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
          });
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
            setConfirmModal({
              isOpen: true,
              title: 'Presensi Hari Ini',
              message: apiErr.message || 'Presensi masuk hari ini sudah pernah tercatat.',
              variant: 'warning',
              confirmText: 'Mengerti',
              hideCancel: true,
              onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
            });
            return;
          }
        } else {
          // Kendala jaringan: simpan lokal dengan status PENDING_SYNC
          newRecord.syncStatus = 'PENDING_SYNC';
        }
      }
    } else {
      newRecord.syncStatus = 'PENDING_SYNC';
    }

    AppStorage.recordClockIn(newRecord);
    setIsSubmittingClockIn(false);
    setDataVersion((v) => v + 1);
    onRefreshData();
  };

  // Tampilkan feedback apabila server menolak catatan presensi (mis. duplikat 409 / GPS tidak valid 422)
  useEffect(() => {
    const onAttendanceErr = (e: Event) => {
      const msg = (e as CustomEvent<{ message?: string }>)?.detail?.message;
      if (msg) {
        setConfirmModal({
          isOpen: true,
          title: 'Validasi Presensi Server',
          message: msg,
          variant: 'warning',
          confirmText: 'Mengerti',
          hideCancel: true,
          onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
        });
        setDataVersion((v) => v + 1);
        onRefreshData();
      }
    };
    window.addEventListener('absenku:attendance_error', onAttendanceErr);
    return () => window.removeEventListener('absenku:attendance_error', onAttendanceErr);
  }, [onRefreshData]);

  // Auto-detect pergantian hari (setelah lewat 23:59:59) agar absensi otomatis ter-reset untuk hari baru
  useEffect(() => {
    let lastKnownDate = getCurrentDateString();
    const interval = setInterval(() => {
      const nowFormatted = getCurrentDateString();
      if (nowFormatted !== lastKnownDate) {
        lastKnownDate = nowFormatted;
        setSelectedDate(nowFormatted);
        onRefreshData(); // Hari baru dimulai, absensi otomatis ter-reset setelah 23.59
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [onRefreshData]);

  const handleSaveLogbook = () => {
    if (!logbookText.trim()) {
      setConfirmModal({
        isOpen: true,
        title: 'Catatan Masih Kosong',
        message: 'Silakan ketik pekerjaan atau catatan logbook terlebih dahulu sebelum menyimpan.',
        variant: 'warning',
        confirmText: 'Mengerti',
        hideCancel: true,
        onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
      });
      return;
    }

    const tasks = logbookText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    AppStorage.upsertDailyTaskForDate(
      currentUser,
      selectedDate,
      tasks.length > 0 ? tasks : [logbookText.trim()],
      ''
    );

    setIsExistingLog(true);
    setDataVersion((v) => v + 1);
    onRefreshData();

    showAppToast('Logbook tersimpan di tanggal ini!');
  };

  const handleDeleteLogbook = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Catatan Logbook',
      message: 'Apakah Anda yakin ingin menghapus catatan logbook untuk tanggal ini?',
      variant: 'danger',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      hideCancel: false,
      onConfirm: () => {
        AppStorage.deleteDailyTaskForDate(currentUser.id, selectedDate);
        setLogbookText('');
        setIsExistingLog(false);
        setDataVersion((v) => v + 1);
        onRefreshData();
        showAppToast('Catatan logbook berhasil dihapus.');
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handlePrevMonth = () => {
    setCalendarDate(new Date(calYear, calMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarDate(new Date(calYear, calMonth + 1, 1));
  };

  // Selected date info
  const selectedAttRecord = allAttendance.find((a) => a.date === selectedDate);
  const isSelectedDateToday = selectedDate === todayDateStr;

  return (
    <div className="w-full space-y-6 font-sans pb-8">
      {/* 2-Column Grid: Kalender Presensi di sebelah KIRI, Status Geofence Radar di sebelah KANAN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        
        {/* CARD KIRI: KALENDER PRESENSI (Desain Sama Persis seperti di Beranda) */}
        <div className="bg-white rounded-3xl p-6 flex flex-col justify-between h-full">
          <div>
            {/* Header Kalender */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-2 pb-3.5 mb-4 border-b border-slate-100 min-h-[44px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  Kalender Presensi
                </h2>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-1 w-full sm:w-auto bg-slate-50/90 sm:bg-transparent border border-slate-200/70 sm:border-0 rounded-xl sm:rounded-none px-2 py-1 sm:p-0 shrink-0">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 sm:p-1 hover:bg-white sm:hover:bg-slate-100 text-slate-500 sm:text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                  title="Bulan Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-slate-700 px-2 sm:px-1 capitalize whitespace-nowrap">
                  {currentMonthName}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 sm:p-1 hover:bg-white sm:hover:bg-slate-100 text-slate-500 sm:text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                  title="Bulan Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Minimalist Grid Calendar (Sama persis dengan Beranda) */}
            <div>
              <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-semibold uppercase tracking-wider mb-2">
                {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                  <div key={i} className={i === 0 || i === 6 ? 'text-rose-400' : 'text-slate-400'}>
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
                {[
                  ...Array(firstDayOfWeek).fill(null),
                  ...Array.from({ length: totalDaysInMonth }, (_, i) => i + 1),
                ].map((day, i) => {
                  if (!day) {
                    return (
                      <div key={i} className="py-1.5 text-transparent pointer-events-none" />
                    );
                  }

                  const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const isSelected = selectedDate === dateStr;
                  const isToday = day === todayDateNum && isCurrentMonthAndYear;
                  const dayOfWeek = i % 7; // 0 = Min (Minggu), 6 = Sab (Sabtu)
                  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

                  const att = allAttendance.find((a) => a.date === dateStr);
                  const log = allDailyTasks.find((t) => t.date === dateStr);
                  const dayStatus = getDailyStatus({
                    user: { id: currentUser.id, name: currentUser.name },
                    date: dateStr,
                    records: allAttendance,
                    leaves: userLeaves,
                    today: todayDateStr,
                  });
                  const dayCell = getCalendarCell(dayStatus);
                  const hasAtt = !!att;
                  const hasLog =
                    (log?.tasks && log.tasks.length > 0) ||
                    (att?.tasksDoneSummary && att.tasksDoneSummary.length > 0);
                  const isPendingLog = hasAtt && !hasLog;

                  // Tentukan warna background dan status tanggal secara dinamis sesuai kehadiran & perizinan
                  const statusLabel = dayCell.label;
                  const isQuietWeekend = isWeekend && !hasAtt;
                  const bgClass = isQuietWeekend ? 'bg-white' : dayCell.bg;
                  const borderClass = isQuietWeekend ? 'border-slate-100' : dayCell.isPlanned ? ` border-dashed` : dayCell.border;
                  const textClass = isQuietWeekend ? 'text-rose-400' : dayCell.text;

                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      title={`${formatIndonesianDate(dateStr)} • ${statusLabel}`}
                      className={`py-2 rounded-lg font-semibold transition-all relative flex flex-col items-center justify-center cursor-pointer border ${bgClass} ${borderClass} ${textClass} ${
                        isSelected
                          ? 'ring-2 ring-[#1E3A8A] ring-offset-2 z-10'
                          : 'hover:brightness-95'
                      }`}
                    >
                      <span>{day}</span>

                      {/* Penanda Logbook */}
                      <div className="flex items-center gap-0.5 justify-center mt-0.5 min-h-[4px]">
                        {hasLog ? (
                          <span
                            title="Logbook Terisi"
                            className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A]"
                          />
                        ) : isPendingLog ? (
                          <span
                            title="Belum Isi Logbook"
                            className="w-1.5 h-1.5 rounded-full bg-amber-500"
                          />
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status Penanda Logbook */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] text-slate-500 pt-2.5">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A]" />
                <span>Titik Biru: Logbook Terisi</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>Titik Kuning: Belum Isi Logbook</span>
              </span>
            </div>

            {/* Button Absen Masuk di Bawah Kalender Presensi (Sesuai Tanggal Terpilih) */}
            <div className="pt-3">
              {isOffSelectedDate ? (
                <Tooltip
                  content={
                    isSelectedToday
                      ? `Anda berstatus OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}) hari ini — Bebas Presensi`
                      : `Status pada ${formatIndonesianDate(selectedDate)} adalah OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}) — Bebas Presensi`
                  }
                  position="top"
                  className="w-full"
                >
                  <div
                    className={`w-full rounded-2xl px-3 py-2.5 select-none ${
                      selectedDateApprovedLeave?.category === 'SICK' ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    <span className="block text-[10px] font-medium opacity-70 mb-0.5">Status</span>
                    <b className="block text-sm font-extrabold leading-snug">
                      OFF: {selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}
                    </b>
                  </div>
                </Tooltip>
              ) : selectedRecord?.clockInTime ? (
                (() => {
                  const isWfh = isWfhSelectedDate || selectedRecord.workMode === 'WFH' || selectedRecord.clockInLocationStatus === 'WFH_APPROVED';
                  const isDinas = isBusinessTripSelectedDate || selectedRecord.workMode === 'DINAS' || selectedRecord.clockInLocationStatus === 'DINAS_APPROVED';

                  const punctuality = calculateClockInPunctuality(
                    selectedRecord.clockInTime,
                    officeConfig?.workStartHour || '08:00',
                    officeConfig?.gracePeriodMinutes || 0
                  );
                  const isLate = selectedRecord.clockInStatus === 'LATE' || punctuality.status === 'LATE' || (selectedRecord.clockInLateMinutes !== undefined && selectedRecord.clockInLateMinutes > 0);
                  const lateMin = (selectedRecord.clockInLateMinutes !== undefined && selectedRecord.clockInLateMinutes > 0)
                    ? selectedRecord.clockInLateMinutes
                    : punctuality.lateMinutes;

                  let formattedLate = `${lateMin}m`;
                  if (lateMin >= 60) {
                    const hours = Math.floor(lateMin / 60);
                    const mins = lateMin % 60;
                    formattedLate = mins > 0 ? `${hours}j ${mins}m` : `${hours}j`;
                  }

                  const rawTime = (selectedRecord.clockInTime || '').replace(/\s*WIB/i, '').trim();
                  const timeParts = rawTime.split(':');
                  const timeShort = timeParts.length >= 2 ? `${timeParts[0]}:${timeParts[1]}` : rawTime;

                  const distanceLabel =
                    selectedRecord.clockInDistanceMeter !== undefined && selectedRecord.clockInDistanceMeter !== null
                      ? `${Math.round(selectedRecord.clockInDistanceMeter).toLocaleString('id-ID')}m`
                      : null;

                  const locationMain = isWfh
                    ? 'WFH'
                    : isDinas
                    ? 'Dinas Luar'
                    : selectedRecord.clockInLocationStatus === 'OUT_OF_RANGE'
                    ? 'Luar Kantor'
                    : 'Di Kantor';

                  const locationSub = isWfh
                    ? 'Rumah'
                    : isDinas
                    ? 'Di Lokasi'
                    : selectedRecord.clockInLocationStatus === 'OUT_OF_RANGE'
                    ? distanceLabel || 'Luar Radius'
                    : distanceLabel || 'Dalam Radius';

                  const statusMain = isLate ? 'Terlambat' : 'Tepat Waktu';
                  const statusSub = isLate
                    ? lateMin > 0
                      ? formattedLate
                      : 'Lewat jam'
                    : isWfh
                    ? 'Mode WFH'
                    : 'On-time';

                  const statusBg = isLate
                    ? 'bg-amber-50/60'
                    : isWfh
                    ? 'bg-[#E3EBFB]/55'
                    : 'bg-emerald-50/60';
                  const statusLabelClass = isLate
                    ? 'text-amber-700/80'
                    : isWfh
                    ? 'text-[#1E3A8A]/80'
                    : 'text-emerald-700/80';
                  const statusDotClass = isLate
                    ? 'bg-amber-500'
                    : isWfh
                    ? 'bg-[#1E3A8A]'
                    : 'bg-emerald-500';
                  const statusValueClass = isLate
                    ? 'text-amber-900'
                    : isWfh
                    ? 'text-[#1E3A8A]'
                    : 'text-emerald-900';
                  const statusSubClass = isLate
                    ? 'text-amber-700 font-bold'
                    : isWfh
                    ? 'text-[#1E3A8A]/80 font-semibold'
                    : 'text-emerald-700 font-semibold';

                  return (
                    <div className="w-full text-left">
                      <div className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
                        <div className="grid grid-cols-3 divide-x divide-slate-200/80">
                          <div className="p-2.5 sm:p-3 min-w-0">
                            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>Masuk</span>
                            </div>
                            <p className="mt-1 text-sm sm:text-base font-extrabold tracking-tight text-slate-900 leading-none">
                              {timeShort}
                            </p>
                            <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-slate-400">WIB</p>
                          </div>
                          <div className="p-2.5 sm:p-3 min-w-0">
                            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>Lokasi</span>
                            </div>
                            <p className="mt-1 text-[11px] sm:text-xs font-extrabold text-slate-900 leading-tight truncate" title={locationMain}>
                              {locationMain}
                            </p>
                            <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                              {locationSub}
                            </p>
                          </div>
                          <div className={`p-2.5 sm:p-3 min-w-0 ${statusBg}`}>
                            <div className={`flex items-center gap-1 text-[10px] sm:text-[11px] font-medium ${statusLabelClass}`}>
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusDotClass}`} />
                              <span>Status</span>
                            </div>
                            <p className={`mt-1 text-[11px] sm:text-xs font-extrabold leading-tight truncate ${statusValueClass}`}>
                              {statusMain}
                            </p>
                            <p className={`mt-1 text-[10px] sm:text-[11px] truncate ${statusSubClass}`}>
                              {statusSub}
                            </p>
                          </div>
                        </div>

                        {/* Dropdown Alasan Keterlambatan Menyatu di Bawah Kartu (Opsi 3 + Opsional gaya Opsi 1) */}
                        {isLate && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingLateReason) {
                                  setIsEditingLateReason(false);
                                } else {
                                  setEditReasonText(selectedRecord.notes || '');
                                  setIsEditingLateReason(true);
                                }
                              }}
                              className="w-full border-t border-slate-200/80 bg-slate-50/60 hover:bg-slate-100/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                                  <span>Alasan keterlambatan</span>
                                </span>
                                {selectedRecord.notes && !isEditingLateReason && (
                                  <p className="mt-0.5 pl-3 text-[11px] font-medium text-slate-500 truncate">
                                    {selectedRecord.notes}
                                  </p>
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 shrink-0">
                                <span>{selectedRecord.notes ? 'Ubah' : 'Opsional'}</span>
                                <ChevronDown
                                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                                    isEditingLateReason ? 'rotate-180' : ''
                                  }`}
                                />
                              </span>
                            </button>

                            {isEditingLateReason && (
                              <div className="border-t border-slate-100 bg-slate-50/40 p-3 space-y-2.5 text-left animate-in fade-in duration-150">
                                <textarea
                                  value={editReasonText}
                                  onChange={(e) => setEditReasonText(e.target.value)}
                                  placeholder="Contoh: Terjebak macet di jalan, kendala teknis..."
                                  rows={2}
                                  maxLength={300}
                                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/10 resize-none leading-relaxed"
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    disabled={isSavingLateReason || (!selectedRecord.notes && !editReasonText.trim())}
                                    onClick={async () => {
                                      if (!selectedRecord.notes) {
                                        setEditReasonText('');
                                        setIsEditingLateReason(false);
                                        return;
                                      }
                                      setIsSavingLateReason(true);
                                      const updated: AttendanceRecord = {
                                        ...selectedRecord,
                                        notes: undefined,
                                      };
                                      AppStorage.saveAttendanceRecord(updated);
                                      try {
                                        await ApiClient.clockIn({
                                          id: updated.id,
                                          user_id: updated.userId,
                                          pengguna_id: updated.userId,
                                          date: updated.date,
                                          clock_in_time: updated.clockInTime,
                                          clock_in_lat: updated.clockInLat,
                                          clock_in_lng: updated.clockInLng,
                                          clock_in_distance_meter: updated.clockInDistanceMeter,
                                          clock_in_location_status: updated.clockInLocationStatus,
                                          clock_in_status: updated.clockInStatus,
                                          clock_in_late_minutes: updated.clockInLateMinutes,
                                          work_mode: updated.workMode,
                                          notes: '',
                                        });
                                      } catch (e) {
                                        // Fallback offline
                                      } finally {
                                        setEditReasonText('');
                                        setIsSavingLateReason(false);
                                        setIsEditingLateReason(false);
                                        setDataVersion((v) => v + 1);
                                        onRefreshData();
                                        showAppToast('Alasan keterlambatan dihapus.');
                                      }
                                    }}
                                    className="px-2 py-1 text-xs font-semibold text-rose-500 hover:text-rose-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingLateReason}
                                    onClick={async () => {
                                      setIsSavingLateReason(true);
                                      const trimmed = editReasonText.trim();
                                      const updated: AttendanceRecord = {
                                        ...selectedRecord,
                                        notes: trimmed || undefined,
                                      };
                                      AppStorage.saveAttendanceRecord(updated);
                                      try {
                                        await ApiClient.clockIn({
                                          id: updated.id,
                                          user_id: updated.userId,
                                          pengguna_id: updated.userId,
                                          date: updated.date,
                                          clock_in_time: updated.clockInTime,
                                          clock_in_lat: updated.clockInLat,
                                          clock_in_lng: updated.clockInLng,
                                          clock_in_distance_meter: updated.clockInDistanceMeter,
                                          clock_in_location_status: updated.clockInLocationStatus,
                                          clock_in_status: updated.clockInStatus,
                                          clock_in_late_minutes: updated.clockInLateMinutes,
                                          work_mode: updated.workMode,
                                          notes: trimmed,
                                        });
                                      } catch (e) {
                                        // Fallback offline
                                      } finally {
                                        setIsSavingLateReason(false);
                                        setIsEditingLateReason(false);
                                        setDataVersion((v) => v + 1);
                                        onRefreshData();
                                        showAppToast(trimmed ? 'Alasan keterlambatan tersimpan.' : 'Alasan keterlambatan dihapus.');
                                      }
                                    }}
                                    className="rounded-full bg-[#1E3A8A] hover:bg-[#172554] px-3.5 py-1 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
                                  >
                                    {isSavingLateReason ? 'Menyimpan...' : 'Simpan'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : isSelectedToday ? (
                <div className="w-full space-y-2.5">
                  {/* Input Alasan Keterlambatan (Opsional saat terdeteksi terlambat) */}
                  {isCurrentlyLate && (
                    <div className="w-full p-3 bg-amber-50/80 border border-amber-200/90 rounded-2xl space-y-1.5 text-left animate-in fade-in duration-200 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-amber-950 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Alasan Keterlambatan ({currentPunctuality.remarks})</span>
                        </label>
                        <span className="text-[10px] text-amber-700 font-medium bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200/80">
                          Opsional
                        </span>
                      </div>
                      <textarea
                        value={clockInNotes}
                        onChange={(e) => setClockInNotes(e.target.value)}
                        placeholder="Tulis alasan terlambat jika ada (misal: terjebak macet, kendala kendaraan, dll)..."
                        rows={2}
                        maxLength={300}
                        className="w-full text-xs p-2.5 bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 placeholder:text-slate-400 text-slate-800 transition-all resize-none leading-relaxed"
                      />
                    </div>
                  )}

                  <Tooltip content="Catat presensi kehadiran masuk kerja hari ini dengan verifikasi GPS" position="top" className="w-full">
                    <button
                      type="button"
                      onClick={handleClockIn}
                      disabled={isSubmittingClockIn}
                      className="w-full py-3 px-4 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.99] text-white text-xs font-semibold rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {isSubmittingClockIn ? (
                        <>
                          <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Menyimpan Presensi ke Server...</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 text-white" />
                          <span>Presensi Masuk Sekarang</span>
                        </>
                      )}
                    </button>
                  </Tooltip>
                </div>
              ) : (
                (() => {
                  const selDayOfWeek = new Date(`${selectedDate}T00:00:00`).getDay();
                  const isSelWeekend = selDayOfWeek === 0 || selDayOfWeek === 6;
                  const isFuture = selectedDate > todayDateStr;
                  const emptyLabel = isFuture
                    ? `Belum Memasuki Tanggal (${formatIndonesianDate(selectedDate)})`
                    : isSelWeekend
                    ? `Hari Libur / Akhir Pekan (${formatIndonesianDate(selectedDate)})`
                    : `Tidak Ada Data Presensi (${formatIndonesianDate(selectedDate)})`;

                  return (
                    <div className="w-full py-3 px-4 bg-slate-50 border border-slate-200 text-slate-500 text-xs font-semibold rounded-2xl flex items-center justify-center gap-2 select-none">
                      <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{emptyLabel}</span>
                    </div>
                  );
                })()
              )}
            </div>
          </div>

          {/* BAGIAN LOGBOOK HARIAN (Sama dengan Beranda) */}
          <div className="pt-5 mt-5">
            <div className="rounded-3xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <label htmlFor="clock-logbook-textarea" className="block text-base font-extrabold text-slate-900 leading-tight">
                  Logbook Harian
                </label>
                <p className="text-xs font-semibold text-slate-500 text-right">{formatIndonesianDateLong(selectedDate)}</p>
              </div>

              <textarea
                id="clock-logbook-textarea"
                value={logbookText}
                onChange={(e) => setLogbookText(e.target.value)}
                disabled={isOffSelectedDate}
                placeholder={
                  isOffSelectedDate
                    ? `Status tanggal ini OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}) — Tidak perlu mengisi logbook.`
                    : "Tulis ringkasan aktivitas / tugas pekerjaan Anda untuk tanggal terpilih..."
                }
                className={`w-full h-28 p-3 text-sm leading-relaxed text-slate-800 bg-white rounded-2xl border border-slate-200 focus:ring-2 focus:ring-[#1E3A8A] resize-none outline-none placeholder:text-slate-400 ${
                  isOffSelectedDate ? 'opacity-60 cursor-not-allowed text-slate-500 bg-slate-100' : ''
                }`}
              />

              <div className="mt-3">
                {isOffSelectedDate ? (
                  <Tooltip
                    content={`Status tanggal ini OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}). Pengisian logbook dinonaktifkan.`}
                    position="top"
                    className="w-full"
                  >
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 bg-slate-100 text-slate-400 text-xs font-bold rounded-full cursor-not-allowed select-none opacity-70"
                    >
                      Logbook Tidak Aktif (OFF)
                    </button>
                  </Tooltip>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      {isExistingLog && (
                        <button
                          type="button"
                          onClick={handleDeleteLogbook}
                          className="text-rose-500 hover:text-rose-700 transition-colors cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveLogbook}
                      className="py-2.5 px-7 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.99] text-white text-xs font-bold rounded-full transition-all cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CARD KANAN: STATUS GEOFENCE RADAR (Mengisi 100% tinggi penuh sama dengan Kalender) */}
        <div className="h-full flex flex-col min-h-[340px] sm:min-h-[440px] lg:min-h-0">
          <GeolocationWidget
            officeConfig={officeConfig}
            onLocationVerified={handleLocationUpdate}
            currentUser={currentUser}
            workMode={effectiveWorkMode}
            isWfhApproved={isWfhApproved}
            isBusinessTripApproved={isBusinessTripApproved}
          />
        </div>

      </div>

      {/* Pop Up Dialog Konfirmasi Simpel (Tanpa default browser alert/confirm localhost) */}
      <ModernConfirmDialog
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        variant={confirmModal.variant}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
        hideCancel={confirmModal.hideCancel}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
