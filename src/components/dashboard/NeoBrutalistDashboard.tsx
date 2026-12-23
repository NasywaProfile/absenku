import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  Check,
  Smile,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Trash2,
  CalendarCheck,
  Calendar,
  CalendarDays,
  ListTodo,
  ClipboardList,
  LayoutGrid,
  List,
  CheckCircle2,
  X,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  Send,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  MessageSquare,
  ArrowLeftRight,
  MapPin,
  PenLine,
} from 'lucide-react';
import { User, OfficeConfig, AttendanceRecord, LeaveRequest, TaskItem, TaskStatus, TaskPriority, getPriorityLabel, ChatTopic } from '../../types/index.ts';
import { AppStorage } from '../../lib/storage.ts';
import { ApiClient } from '../../lib/api-client.ts';
import { isChatTopicVisibleToUser } from '../../lib/chat-visibility.ts';
import { getDailyStatus, getCalendarCell, isOffCategory } from '../../lib/attendance-status.ts';
import { getCurrentDateString, formatIndonesianDate, formatIndonesianDateLong, calculateClockInPunctuality, getDeadlineMeta } from '../../lib/time-utils.ts';
import { TaskDetailModal } from '../tasks/TaskDetailModal.tsx';
import { EmptyStateTaskIllustration } from '../common/Illustrations.tsx';
import { Tooltip } from '../ui/tooltip.tsx';
import { LeaderboardSummary } from '../leaderboard/LeaderboardSummary.tsx';
import { showAppToast } from '../leaderboard/PointNotifier.tsx';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import { ChatTopicModal } from '../chat/ChatTopicModal.tsx';
import { DropdownMenu } from '../ui/dropdown-menu.tsx';

interface NeoBrutalistDashboardProps {
  currentUser: User;
  users: User[];
  officeConfig: OfficeConfig;
  todayRecord?: AttendanceRecord | null;
  records: AttendanceRecord[];
  leaves: LeaveRequest[];
  tasks?: any;
  onOpenClockModal: () => void;
  onNavigateTab: (tabId: string) => void;
  onSwitchUser?: (userId: string) => void;
  onResetTodayAttendance?: () => void;
  onRefreshData?: () => void;
}

export function NeoBrutalistDashboard({
  currentUser,
  users = [currentUser],
  officeConfig,
  todayRecord,
  records: propRecords,
  leaves: propLeaves,
  tasks: propTasks,
  onOpenClockModal,
  onNavigateTab,
  onSwitchUser,
  onResetTodayAttendance,
  onRefreshData,
}: NeoBrutalistDashboardProps) {
  // Mode tampilan Tugas Saya: 'CARDS' | 'TABLE'
  const [taskViewMode, setTaskViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<TaskItem | null>(null);
  const [selectedChatTopic, setSelectedChatTopic] = useState<ChatTopic | null>(null);

  const [chatTopicsList, setChatTopicsList] = useState<ChatTopic[]>(() => AppStorage.getChatTopics());
  const [isEditingLateReason, setIsEditingLateReason] = useState(false);
  const [isSavingLateReason, setIsSavingLateReason] = useState(false);
  const [editReasonText, setEditReasonText] = useState('');

  useEffect(() => {
    const syncChat = () => {
      setChatTopicsList(AppStorage.getChatTopics());
    };
    window.addEventListener('absenku:chat_updated', syncChat);
    window.addEventListener('storage', syncChat);
    const interval = setInterval(syncChat, 2000);
    return () => {
      window.removeEventListener('absenku:chat_updated', syncChat);
      window.removeEventListener('storage', syncChat);
      clearInterval(interval);
    };
  }, []);

  // Sekilas Ruang Obrolan (Hanya topik di mana akun terdaftar di Assignees / pembuat)
  const chatTopics = useMemo(() => {
    if (!Array.isArray(chatTopicsList)) return [];
    const localHiddenIds = AppStorage.getHiddenChatTopicIds(currentUser?.id);
    return chatTopicsList.filter((t) =>
      isChatTopicVisibleToUser(t, currentUser, users, localHiddenIds)
    );
  }, [chatTopicsList, currentUser, users]);

  // Calendar & Logbook state
  const todayDateStr = getCurrentDateString();
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayDateStr);
  const [logbookText, setLogbookText] = useState('');
  const [isExistingLog, setIsExistingLog] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const todayApprovedLeave = useMemo(() => {
    const leavesList = propLeaves || AppStorage.getLeaves();
    return leavesList.find(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        todayDateStr >= l.startDate &&
        todayDateStr <= l.endDate
    );
  }, [currentUser, todayDateStr, dataVersion, propLeaves]);

  const isOffToday = Boolean(
    todayApprovedLeave && isOffCategory(todayApprovedLeave.category)
  );

  const isApprovedWfhToday = todayApprovedLeave?.category === 'WFH' || (todayApprovedLeave as any)?.type === 'WFH';

  const selectedDateApprovedLeave = useMemo(() => {
    const leavesList = propLeaves || AppStorage.getLeaves();
    return leavesList.find(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        selectedDate >= l.startDate &&
        selectedDate <= l.endDate
    );
  }, [currentUser, selectedDate, dataVersion, propLeaves]);

  const isOffSelectedDate = Boolean(
    selectedDateApprovedLeave && isOffCategory(selectedDateApprovedLeave.category)
  );

  const isApprovedWfhSelectedDate =
    selectedDateApprovedLeave?.category === 'WFH' || (selectedDateApprovedLeave as any)?.type === 'WFH';

  const isApprovedBusinessTripToday = useMemo(() => {
    const leavesList = propLeaves || AppStorage.getLeaves();
    return leavesList.some(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        (l.category === 'BUSINESS_TRIP' || (l as any).type === 'BUSINESS_TRIP' || (l as any).category === 'DINAS' || (l as any).type === 'DINAS') &&
        todayDateStr >= l.startDate &&
        todayDateStr <= l.endDate
    );
  }, [currentUser, todayDateStr, dataVersion, propLeaves]);

  const isApprovedBusinessTripSelectedDate = useMemo(() => {
    const leavesList = propLeaves || AppStorage.getLeaves();
    return leavesList.some(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        (l.category === 'BUSINESS_TRIP' || (l as any).type === 'BUSINESS_TRIP' || (l as any).category === 'DINAS' || (l as any).type === 'DINAS') &&
        selectedDate >= l.startDate &&
        selectedDate <= l.endDate
    );
  }, [currentUser, selectedDate, dataVersion, propLeaves]);

  const allLeaves = useMemo(() => propLeaves || AppStorage.getLeaves(), [dataVersion, propLeaves]);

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

  const calYear = calendarDate.getFullYear();
  const calMonth = calendarDate.getMonth();
  const isCurrentMonthAndYear =
    new Date().getMonth() === calMonth && new Date().getFullYear() === calYear;
  const todayDateNum = new Date().getDate();

  const currentMonthName = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(calendarDate);

  const totalDaysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();

  // Load all attendance and daily tasks for calendar markers
  const allAttendance = useMemo(() => {
    const list = propRecords || AppStorage.getAttendanceRecords();
    return list.filter((r) => r.userId === currentUser.id);
  }, [currentUser.id, dataVersion, todayRecord, propRecords]);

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

  // Load existing logbook on selectedDate change
  useEffect(() => {
    setIsEditingLateReason(false);
    setEditReasonText('');

    if (loadedDateRef.current === selectedDate) {
      return;
    }
    loadedDateRef.current = selectedDate;

    const existingLog = AppStorage.getDailyTaskForDate(currentUser.id, selectedDate);
    if (existingLog && ((existingLog.tasks && existingLog.tasks.length > 0) || existingLog.notes)) {
      const text =
        existingLog.tasks && existingLog.tasks.length > 0
          ? existingLog.tasks.join('\n')
          : existingLog.notes || '';
      setLogbookText(text);
      setIsExistingLog(true);
    } else {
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

  const handleSaveLogbook = () => {
    if (isOffSelectedDate) {
      setConfirmModal({
        isOpen: true,
        title: 'Status OFF (Bebas Presensi)',
        message: `Status tanggal ini adalah OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}) yang telah disetujui. Pengisian logbook tidak aktif.`,
        variant: 'info',
        confirmText: 'Mengerti',
        hideCancel: true,
        onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
      });
      return;
    }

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

  // Task Items State untuk update toggle Today's
  const [tasksState, setTasksState] = useState<TaskItem[]>(() =>
    Array.isArray(propTasks) && propTasks.length > 0 ? propTasks : AppStorage.getTasks()
  );

  const handleToggleTodays = (taskId: string) => {
    AppStorage.toggleTaskTodays(taskId);
    setTasksState((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, isTodays: !t.isTodays } : t))
    );
  };

  const handleUpdateTaskStatus = (
    taskId: string,
    targetStatus: TaskStatus,
    notes?: { submissionNotes?: string; reviewNotes?: string; newAttachments?: any[] }
  ) => {
    AppStorage.updateTaskStatus(taskId, targetStatus, {
      ...notes,
      activityUser: {
        id: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        avatar: currentUser.avatar,
      },
    });
    setTasksState(AppStorage.getTasks());
  };

  const firstName = currentUser.name.split(' ')[0];

  const getPriorityBadge = (priority: TaskPriority) => {
    switch (priority) {
      case 'URGENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
            Mendesak
          </span>
        );
      case 'HIGH':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-50 text-orange-800 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
            Tinggi
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Sedang
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            Rendah
          </span>
        );
    }
  };

  // Helper: periksa apakah tugas benar-benar ditugaskan ke pengguna yang sedang login
  const isTaskAssignedToMe = (t: TaskItem): boolean => {
    if (t.assignedTo === currentUser.id) return true;
    if (t.assignees && t.assignees.some((a) => a.id === currentUser.id)) return true;
    return false;
  };

  // Tasks Data Filtering (Hanya tugas yang ditugaskan ke pengguna ini):
  const myActiveTasksList = tasksState.filter(
    (t) => isTaskAssignedToMe(t) && t.status !== 'REVIEWED'
  );

  return (
    <div className="w-full space-y-6 pb-8">
      {/* 1. TOP HEADER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans break-words text-2xl sm:text-4xl font-medium text-slate-500 tracking-tight">
            {(() => {
              const hour = new Date().getHours();
              let greeting = 'Selamat pagi';
              if (hour >= 11 && hour < 15) greeting = 'Selamat siang';
              else if (hour >= 15 && hour < 19) greeting = 'Selamat sore';
              else if (hour >= 19 || hour < 5) greeting = 'Selamat malam';
              return greeting;
            })()}, <span className="font-extrabold text-[#1E3A8A]">{firstName}</span>
          </h1>
        </div>

      </div>

      <LeaderboardSummary userId={currentUser.id} onOpen={() => onNavigateTab('leaderboard')} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        
        {/* CARD KALENDER PRESENSI DENGAN LOGBOOK INTEGRASI */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 flex flex-col justify-between h-full">
          <div>
            {/* Header Kalender */}
            <div className="@container pb-3.5 mb-4 border-b border-slate-100">
            <div className="flex flex-col @sm:flex-row @sm:items-center justify-between gap-2.5 @sm:gap-2 min-h-[44px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight whitespace-nowrap">
                  Kalender Presensi
                </h2>
              </div>
              <div className="flex items-center justify-between @sm:justify-end gap-1 w-full @sm:w-auto bg-slate-50/90 @sm:bg-transparent border border-slate-200/70 @sm:border-0 rounded-xl @sm:rounded-none px-2 py-1 @sm:p-0 shrink-0">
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
            </div>

            {/* Minimalist Grid Calendar */}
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

                  const att = allAttendance.find((a: AttendanceRecord) => a.date === dateStr);
                  const log = allDailyTasks.find((t: any) => t.date === dateStr);
                  const dayStatus = getDailyStatus({
                    user: { id: currentUser.id, name: currentUser.name },
                    date: dateStr,
                    records: allAttendance,
                    leaves: allLeaves,
                    today: todayDateStr,
                  });
                  const dayCell = getCalendarCell(dayStatus);
                  const hasAtt = !!att;
                  const hasLog = (log?.tasks && log.tasks.length > 0) || (att?.tasksDoneSummary && att.tasksDoneSummary.length > 0);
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
                      title={`${dateStr} • ${statusLabel}`}
                      className={`py-2 rounded-lg font-semibold transition-all relative flex flex-col items-center justify-center cursor-pointer border ${bgClass} ${borderClass} ${textClass} ${
                        isSelected
                          ? 'ring-2 ring-[#1E3A8A] ring-offset-2 z-10'
                          : 'hover:brightness-95'
                      }`}
                    >
                      <span>{day}</span>

                      {/* Penanda Kehadiran & Logbook */}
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
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span>Titik Kuning: Belum Isi Logbook</span>
              </span>
            </div>

            {/* Indicator / Status Bawah Presensi (Sesuai Tanggal Terpilih) */}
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
                  const isWfh = isApprovedWfhSelectedDate || selectedRecord.workMode === 'WFH' || selectedRecord.clockInLocationStatus === 'WFH_APPROVED';
                  const isDinas = isApprovedBusinessTripSelectedDate || selectedRecord.workMode === 'DINAS' || selectedRecord.clockInLocationStatus === 'DINAS_APPROVED';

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
                                        if (onRefreshData) onRefreshData();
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
                                        if (onRefreshData) onRefreshData();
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
                <Tooltip content="Buka modal presensi untuk presensi masuk kantor hari ini" position="top" className="w-full">
                  <button
                    type="button"
                    onClick={() => onOpenClockModal()}
                    className="w-full py-3 px-4 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.99] text-white text-xs font-semibold rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-white" />
                    <span>Presensi Masuk Sekarang</span>
                  </button>
                </Tooltip>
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

          {/* Form Quick Logbook per Tanggal Terpilih */}
          <div className="pt-5 mt-5">
            <div className="rounded-3xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
                <label htmlFor="logbook-textarea" className="block text-base font-extrabold text-slate-900 leading-tight">
                  Logbook Harian
                </label>
                <p className="text-xs font-semibold text-slate-500 text-right">{formatIndonesianDateLong(selectedDate)}</p>
              </div>

              <textarea
                id="logbook-textarea"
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

        {/* CARD RUANG OBROLAN */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 flex flex-col justify-between h-full md:min-h-[480px]">
          <div>
            {/* Header Ruang Obrolan */}
            <div className="flex items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100 min-h-[44px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <h2 className="text-lg xl:text-xl font-extrabold text-slate-900 tracking-tight whitespace-nowrap">
                  Ruang Obrolan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('chat')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] hover:text-[#172554] bg-blue-50/80 hover:bg-blue-100/80 px-2.5 py-1 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                title="Buka Ruang Obrolan Lengkap"
                aria-label="Lihat semua Ruang Obrolan"
              >
                <span className="hidden xs:inline">Lihat Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* List Topik Diskusi Terkini */}
            <div className="space-y-3">
              {chatTopics.length === 0 ? (
                <div className="text-center py-12 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-slate-700">Belum ada obrolan tim</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Mulai topik diskusi pertama bersama rekan kerja Anda.</p>
                </div>
              ) : (
                chatTopics.slice(0, 4).map((topic) => {
                  const commentsCount = topic.comments?.length || 0;
                  const latestComment = commentsCount > 0 ? topic.comments[commentsCount - 1] : null;

                  const statusBadge = (() => {
                    switch (topic.status) {
                      case 'NEED_COMMENTS':
                        return {
                          label: 'Perlu Tanggapan',
                          classes: 'bg-amber-50 text-amber-700 border-amber-200',
                          dot: 'bg-amber-500',
                        };
                      case 'IN_PROGRESS':
                        return {
                          label: 'Sedang Berjalan',
                          classes: 'bg-sky-50 text-sky-700 border-sky-200',
                          dot: 'bg-sky-500',
                        };
                      case 'CLOSED':
                        return {
                          label: 'Selesai',
                          classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                          dot: 'bg-emerald-500',
                        };
                      case 'OPEN':
                      default:
                        return {
                          label: 'Terbuka',
                          classes: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
                          dot: 'bg-[#1E3A8A]',
                        };
                    }
                  })();

                  const participantNames = Array.from(
                    new Set(
                      [
                        topic.createdByName,
                        ...(topic.comments || []).map((c) => c.userName),
                      ].filter((name): name is string => Boolean(name && name.trim()))
                    )
                  );
                  const visibleParticipants = participantNames.slice(0, 2);
                  const avatarPalette = ['bg-[#1E3A8A]', 'bg-teal-600', 'bg-slate-600'];

                  return (
                    <div
                      key={topic.id}
                      onClick={() => setSelectedChatTopic(topic)}
                      className="group p-4 rounded-2xl bg-white hover:bg-blue-50/30 border border-slate-200/80 hover:border-blue-200 shadow-2xs transition-all duration-200 cursor-pointer space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <h3 className="text-[13px] font-bold text-slate-900 group-hover:text-[#1E3A8A] transition-colors leading-snug line-clamp-2 flex-1">
                          {topic.title}
                        </h3>
                        <span className="w-7 h-7 rounded-full bg-slate-100 group-hover:bg-[#1E3A8A] text-slate-500 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center -space-x-1.5">
                          {visibleParticipants.map((name, idx) => (
                            <span
                              key={`${topic.id}-av-${idx}`}
                              title={name}
                              className={`w-6 h-6 rounded-full ${avatarPalette[idx % avatarPalette.length]} text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white`}
                            >
                              {name.trim().charAt(0).toUpperCase()}
                            </span>
                          ))}
                          {commentsCount > 0 && (
                            <span
                              title={`${commentsCount} balasan`}
                              className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold flex items-center justify-center ring-2 ring-white"
                            >
                              +{commentsCount}
                            </span>
                          )}
                        </div>

                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${statusBadge.classes}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                          {statusBadge.label}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Tombol Aksi Bawah: Buka Ruang Obrolan */}
          <div className="pt-4 mt-4 border-t border-slate-100">
            <Tooltip content="Buka ruang diskusi lengkap untuk bertukar pesan dan kolaborasi tim" position="top" className="w-full">
              <button
                type="button"
                onClick={() => onNavigateTab('chat')}
                className="w-full py-3 px-4 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.99] text-white text-xs font-semibold rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-white" />
                <span>Buka Ruang Obrolan Tim</span>
                <ArrowRight className="w-3.5 h-3.5 text-white/80 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </Tooltip>
          </div>
        </div>

      </div>

      {/* 3. ROW 2: CARD TUGAS SAYA (Desain Kartu & Tabel Detail Sesuai Gambar Referensi) */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
              Tugas Saya
            </h2>
          </div>

          <div className="flex items-center shrink-0">
            {/* Unified Toolbar: Ikon Switcher + Lihat Semua */}
            <div className="inline-flex items-center bg-slate-50 border border-slate-200/90 rounded-full p-1 shrink-0">
              <button
                type="button"
                onClick={() => setTaskViewMode('CARDS')}
                title="Tampilan Kartu"
                aria-label="Tampilan Kartu"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  taskViewMode === 'CARDS'
                    ? 'bg-white text-[#1E3A8A] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setTaskViewMode('TABLE')}
                title="Tampilan Tabel"
                aria-label="Tampilan Tabel"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  taskViewMode === 'TABLE'
                    ? 'bg-white text-[#1E3A8A] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-4 h-4" />
              </button>

              <span className="hidden sm:block w-px h-4 bg-slate-200 mx-1.5" />

              <button
                type="button"
                onClick={() => onNavigateTab('tasks_my')}
                title="Buka Tugas Saya"
                className="hidden sm:inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 text-xs font-bold text-[#1E3A8A] hover:text-[#172554] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Lihat Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* TAMPILAN 1: 4 KOLOM PROSES (Desain Kartu & Papan Sesuai Halaman Tugas Saya) */}
        {taskViewMode === 'CARDS' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-3 xl:gap-5 items-start">
            {[
              {
                id: 'TODO' as TaskStatus,
                label: 'Penugasan',
                headerStyle: 'bg-slate-100 text-slate-700 border-slate-200 font-bold',
              },
              {
                id: 'IN_PROGRESS' as TaskStatus,
                label: 'Dalam Proses',
                headerStyle: 'bg-sky-100 text-sky-800 border-sky-200 font-bold shadow-2xs',
              },
              {
                id: 'DONE' as TaskStatus,
                label: 'Preview Tugas',
                headerStyle: 'bg-amber-100 text-amber-800 border-amber-200 font-bold shadow-2xs',
              },
              {
                id: 'REVIEWED' as TaskStatus,
                label: 'Selesai',
                headerStyle: 'bg-emerald-100 text-emerald-800 border-emerald-200 font-bold shadow-2xs',
              },
            ].map((col) => {
              const allColumnTasks = tasksState.filter(
                (t) => isTaskAssignedToMe(t) && t.status === col.id
              );
              const sortedTasks = [...allColumnTasks].sort((a, b) => {
                const dateA = a.updatedAt || a.createdAt || '';
                const dateB = b.updatedAt || b.createdAt || '';
                return dateB.localeCompare(dateA);
              });
              const displayedTasks = sortedTasks.slice(0, 1);

              return (
                <div key={col.id} className="flex flex-col space-y-3">
                  {/* Judul Proses & Angka Bersatu dalam 1 Container Ber-BG & Beradius (100% Mirip Halaman Tugas Saya) */}
                  <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border shadow-2xs shrink-0 font-bold text-xs tracking-tight ${col.headerStyle}`}>
                    <span>{col.label}</span>
                    <span className="w-5 h-5 rounded-full bg-white text-slate-800 font-extrabold text-[11px] flex items-center justify-center shadow-2xs border border-white/80 shrink-0">
                      {allColumnTasks.length}
                    </span>
                  </div>

                  {/* Tasks List */}
                  <div className="space-y-3">
                    {displayedTasks.length === 0 ? (
                      <div className="py-8 px-4 text-center text-slate-400 text-xs border border-dashed border-slate-200/90 rounded-2xl bg-slate-50/50 flex flex-col items-center justify-center gap-2">
                        <EmptyStateTaskIllustration className="w-12 h-12 opacity-75" />
                        <span className="font-semibold text-slate-500">Belum ada tugas di kolom ini</span>
                      </div>
                    ) : (
                      displayedTasks.map((task) => {
                        const isMyTask = task.assignedTo === currentUser.id || Boolean(task.assignees?.some((a) => a.id === currentUser.id));
                        const isPIC = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN' || task.createdBy === currentUser.id;

                        const deadlineMeta = getDeadlineMeta(task.dueDate, task.status === 'REVIEWED');
                        const revNote = task.reviewNotes || task.activities?.slice().reverse().find((a) => a.type === 'REVISION_REQUESTED')?.notes;
                        const isRevisedInProgress = task.status === 'IN_PROGRESS' && Boolean(revNote);
                        const avatarPalette = ['bg-[#1E3A8A]', 'bg-teal-600', 'bg-indigo-600'];

                        // Variasi 2: Soft Tinted Border per Status (+ merah lembut saat Lewat Deadline / Revisi)
                        const cardProcessBorder = deadlineMeta.isOverdue
                          ? 'border-rose-300 bg-rose-50/20 hover:border-rose-400 hover:shadow-rose-500/10'
                          : isRevisedInProgress
                          ? 'border-rose-200 bg-white hover:border-rose-300 hover:shadow-rose-500/10'
                          : task.status === 'REVIEWED'
                          ? 'border-emerald-200 bg-white hover:border-emerald-300 hover:shadow-emerald-500/10'
                          : task.status === 'DONE'
                          ? 'border-amber-200 bg-white hover:border-amber-300 hover:shadow-amber-500/10'
                          : task.status === 'IN_PROGRESS'
                          ? 'border-blue-200 bg-white hover:border-blue-300 hover:shadow-blue-500/10'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-slate-500/5';

                        return (
                          <div
                            key={task.id}
                            onClick={() => {
                              if (task.status === 'TODO') return;
                              setSelectedTaskForDetail(task);
                            }}
                            className={`rounded-2xl p-4 sm:p-5 lg:p-3 xl:p-5 border ${cardProcessBorder} shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] hover:shadow-[0_10px_24px_-6px_rgba(15,23,42,0.12)] transition-all duration-200 ${
                              task.status === 'TODO' ? 'cursor-default' : 'cursor-pointer'
                            } space-y-3 group`}
                          >
                            {/* Baris Atas: Priority Badge & Ikon Sampah (khusus status Selesai) — tanpa titik tiga */}
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                {getPriorityBadge(task.priority)}
                              </div>

                              {task.status === 'REVIEWED' && (isPIC || isMyTask) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    AppStorage.deleteTask(task.id);
                                    setTasksState(AppStorage.getTasks());
                                    if (onRefreshData) onRefreshData();
                                  }}
                                  className="w-7 h-7 rounded-full bg-rose-50 text-rose-500 hover:text-rose-700 hover:bg-rose-100 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                                  title="Hapus Tugas Selesai"
                                  aria-label="Hapus Tugas Selesai"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Judul Tugas */}
                            <h3 className="font-bold text-sm text-slate-900 leading-snug">
                              {task.title}
                            </h3>

                            {/* Deskripsi Singkat */}
                            {task.description && (
                              <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                {task.description}
                              </p>
                            )}

                            {/* Catatan Revisi (Opsi 1: Garis Kutipan Tipis) */}
                            {isRevisedInProgress && revNote && (
                              <div className="border-l-2 border-rose-400 pl-3 py-0.5 my-1">
                                <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                                  "{revNote}"
                                </p>
                              </div>
                            )}

                            {/* Hairline Divider */}
                            <div className={`border-t pt-2 ${deadlineMeta.isOverdue ? 'border-rose-100' : 'border-slate-100'}`} />

                            {/* Footer: Overlapping Assignee Avatars (Kiri) & Deadline Date berikon Kalender (Kanan) */}
                            <div className="flex items-center justify-between gap-2 text-xs">
                              {task.assignees && task.assignees.length > 0 ? (
                                <div className="flex items-center -space-x-2">
                                  {task.assignees.slice(0, 3).map((a, idx) => (
                                    a.avatar ? (
                                      <img
                                        key={idx}
                                        src={a.avatar}
                                        alt={a.name}
                                        className="w-7 h-7 rounded-full object-cover border-2 border-white shadow-2xs"
                                        title={`Pelaksana: ${a.name}`}
                                      />
                                    ) : (
                                      <div
                                        key={idx}
                                        className={`w-7 h-7 rounded-full ${avatarPalette[idx % avatarPalette.length]} text-white border-2 border-white font-bold text-[10px] flex items-center justify-center shadow-2xs`}
                                        title={`Pelaksana: ${a.name}`}
                                      >
                                        {a.name.substring(0, 2).toUpperCase()}
                                      </div>
                                    )
                                  ))}
                                  {task.assignees.length > 3 && (
                                    <div
                                      className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 border-2 border-white font-bold text-[10px] flex items-center justify-center shadow-2xs"
                                      title={`${task.assignees.length - 3} pelaksana lainnya`}
                                    >
                                      +{task.assignees.length - 3}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center -space-x-2">
                                  <div className="w-7 h-7 rounded-full bg-[#1E3A8A] text-white border-2 border-white font-bold text-[10px] flex items-center justify-center shadow-2xs" title={`Pelaksana: ${task.assignedName}`}>
                                    {task.assignedName ? task.assignedName.substring(0, 2).toUpperCase() : 'AU'}
                                  </div>
                                  {task.assignedAvatar && (
                                    <img
                                      src={task.assignedAvatar}
                                      alt={task.assignedName}
                                      className="w-7 h-7 rounded-full object-cover border-2 border-white shadow-2xs"
                                      title={`Pelaksana: ${task.assignedName}`}
                                    />
                                  )}
                                </div>
                              )}

                              {deadlineMeta.isOverdue ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10.5px] font-extrabold shrink-0 whitespace-nowrap"
                                  title={`Melewati deadline ${deadlineMeta.overdueDays} hari (${task.dueDate})`}
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>Terlambat</span>
                                </span>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                                    task.status === 'REVIEWED' ? 'text-slate-400' : 'text-slate-500'
                                  }`}
                                  title={`Deadline: ${task.dueDate}`}
                                >
                                  <Calendar className="w-3.5 h-3.5 shrink-0 opacity-80" />
                                  <span>{deadlineMeta.label}</span>
                                </span>
                              )}
                            </div>

                            {/* Tombol Aksi Sesuai Flow Penugasan */}
                            <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs">
                              {/* 1. TO-DO: Mulai Mengerjakan */}
                              {task.status === 'TODO' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateTaskStatus(task.id, 'IN_PROGRESS');
                                  }}
                                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold rounded-full text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                                >
                                  <span>Mulai Mengerjakan</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* 2. IN_PROGRESS: Kirim Preview */}
                              {task.status === 'IN_PROGRESS' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTaskForDetail(task);
                                  }}
                                  className="w-full py-2 bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold rounded-full text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                                  title="Buka Chat untuk Upload Bukti & Kirim Preview"
                                >
                                  <Send className="w-3.5 h-3.5 text-white" />
                                  <span>Kirim Preview</span>
                                </button>
                              )}

                              {/* 3. PREVIEW (DONE): Otoritas PIC vs Karyawan */}
                              {task.status === 'DONE' && (
                                isPIC ? (
                                  <div className="grid grid-cols-2 gap-2 w-full">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleUpdateTaskStatus(task.id, 'REVIEWED');
                                      }}
                                      className="py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-full text-xs text-center transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
                                      title="Setujui Hasil Kerja (ACC)"
                                    >
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                      <span>ACC</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedTaskForDetail(task);
                                      }}
                                      className="py-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-full text-xs text-center transition-all cursor-pointer flex items-center justify-center gap-1.5"
                                      title="Revisi"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                      <span>Revisi</span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedTaskForDetail(task);
                                    }}
                                    className="w-full py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-full text-center text-xs flex items-center justify-center gap-1.5 border border-amber-200/90 cursor-pointer shadow-2xs"
                                    title="Menunggu Review PIC"
                                  >
                                    <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                                    <span>Menunggu Review</span>
                                  </button>
                                )
                              )}

                              {/* 4. APPROVED (REVIEWED): Tugas Selesai */}
                              {task.status === 'REVIEWED' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTaskForDetail(task);
                                  }}
                                  className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-full text-center text-xs flex items-center justify-center gap-1.5 border border-emerald-200/90 cursor-pointer shadow-2xs"
                                  title="Tugas Selesai"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Tugas Selesai</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}

                    {/* Indikator Jika Ada Tugas Lain di Proses Ini */}
                    {allColumnTasks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('tasks_my')}
                        className="w-full py-2 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-[11px] font-bold text-slate-700 hover:text-[#1E3A8A] flex items-center justify-center transition-colors cursor-pointer text-center"
                      >
                        +{allColumnTasks.length - 1} tugas lainnya
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TAMPILAN 2: TABEL DETAIL (Sesuai Halaman Tugas Saya) */
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[650px] table-cards">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-700 font-bold">
                    <th className="py-3 px-4 font-bold">Tugas</th>
                    <th className="py-3 px-3.5 font-bold">Penanggung Jawab</th>
                    <th className="py-3 px-3.5 font-bold">Tahapan Tugas</th>
                    <th className="py-3 px-3.5 font-bold">Tenggat Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {myActiveTasksList.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400 font-medium">
                        Tidak ada data tugas yang tersedia.
                      </td>
                    </tr>
                  ) : (
                    myActiveTasksList.map((task) => {
                      const normalizedStatus = String(task.status || 'TODO').trim().toUpperCase();
                      const stageMeta =
                        normalizedStatus === 'TODO'
                          ? {
                              label: 'Penugasan',
                              color: 'bg-slate-100 text-slate-700 border border-slate-200',
                            }
                          : normalizedStatus === 'IN_PROGRESS'
                          ? {
                              label: 'Dalam Proses',
                              color: 'bg-sky-100 text-sky-800 border border-sky-200',
                            }
                          : normalizedStatus === 'DONE'
                          ? {
                              label: 'Tinjauan Tugas',
                              color: 'bg-amber-100 text-amber-800 border border-amber-200',
                            }
                          : {
                              label: 'Selesai',
                              color: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
                            };
                      const stageLabel = stageMeta.label;
                      const stageBadgeColor = stageMeta.color;

                      return (
                        <tr
                          key={task.id}
                          onClick={() => {
                            if (task.status === 'TODO') return;
                            setSelectedTaskForDetail(task);
                          }}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            task.status === 'TODO' ? 'cursor-default' : 'cursor-pointer'
                          } group`}
                        >
                          <td className="cell-full py-3.5 px-4 max-w-[280px]">
                            <div className="font-bold text-slate-900 leading-snug group-hover:text-indigo-600 transition-colors">
                              {task.title}
                            </div>
                            {task.description && (
                              <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                {task.description}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="flex items-center gap-2">
                              <div className="flex items-center -space-x-1.5 shrink-0">
                                <div className="w-6 h-6 rounded-full bg-amber-400 text-slate-900 border-2 border-white font-extrabold text-[10px] flex items-center justify-center shadow-2xs">
                                  {task.assignedName ? task.assignedName.substring(0, 2).toUpperCase() : 'AU'}
                                </div>
                                {task.assignedAvatar && (
                                  <img
                                    src={task.assignedAvatar}
                                    alt={task.assignedName}
                                    className="w-6 h-6 rounded-full object-cover border-2 border-white shadow-2xs"
                                  />
                                )}
                              </div>
                              <span className="font-semibold text-slate-800 text-xs truncate max-w-[120px]">
                                {task.assignedName}
                              </span>
                            </div>
                          </td>
                          <td className="cell-end py-3 px-3.5 whitespace-nowrap">
                            <span className={`inline-block text-[10px] font-bold px-2.5 py-1 rounded-full ${stageBadgeColor}`}>
                              {stageLabel}
                            </span>
                          </td>
                          <td className="cell-full cell-label py-3 px-3.5 text-slate-700 text-xs whitespace-nowrap" data-label="Tenggat Waktu">
                            {task.dueDate || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Di ponsel, "Lihat Semua" pindah ke bawah kartu supaya judul dan tombol tampilan muat sebaris */}
        <button
          type="button"
          onClick={() => onNavigateTab('tasks_my')}
          className="sm:hidden w-full min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200/90 text-xs font-bold text-[#1E3A8A] active:bg-slate-100 transition-colors cursor-pointer"
        >
          <span>Lihat Semua</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {selectedTaskForDetail && (
        <TaskDetailModal
          task={selectedTaskForDetail}
          onClose={() => setSelectedTaskForDetail(null)}
          currentUser={currentUser}
          users={users}
          onRefresh={() => setTasksState(AppStorage.getTasks())}
        />
      )}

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

      {/* Pop Up Detail & Diskusi Topik Ruang Obrolan */}
      <ChatTopicModal
        isOpen={!!selectedChatTopic}
        topic={selectedChatTopic}
        onClose={() => setSelectedChatTopic(null)}
        currentUser={currentUser}
        users={users}
        onNavigateToFullChat={() => onNavigateTab('chat')}
        onTopicUpdated={(updatedTopic) => {
          setSelectedChatTopic(updatedTopic);
        }}
      />
    </div>
  );
}
