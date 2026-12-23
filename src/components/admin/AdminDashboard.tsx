import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Building2,
  FileCheck,
  Check,
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  ClipboardCopy,
  CalendarDays,
  UserCheck,
  Plus,
  Smile,
  ListTodo,
  ClipboardList,
  LayoutGrid,
  List,
  Paperclip,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Trash2,
  MoreVertical,
  RotateCcw,
  Send,
  AlertTriangle,
  AlertCircle,
  Calendar,
  ArrowRight,
  ArrowUpRight,
  MessageSquare,
  MapPin,
  ExternalLink,
  Edit3,
  Lock,
  Laptop,
} from 'lucide-react';
import { AttendanceRecord, LeaveRequest, OfficeConfig, User, UserRole, EmploymentType, TaskItem, TaskStatus, TaskPriority, getPriorityLabel, ChatTopic } from '../../types/index.ts';
import { showAppToast } from '../leaderboard/PointNotifier.tsx';
import { formatIndonesianDate, formatIndonesianDateShort, formatIndonesianDateLong, getCurrentDateString, calculateClockInPunctuality, getDeadlineMeta } from '../../lib/time-utils.ts';
import { isChatTopicVisibleToUser } from '../../lib/chat-visibility.ts';
import { TaskDetailModal } from '../tasks/TaskDetailModal.tsx';
import {
  generateWhatsAppAttendanceRecap,
  copyTextToClipboard,
  EMPLOYMENT_TYPE_LABELS,
} from '../../lib/whatsapp-recap.ts';
import { EmployeeDetailDrawer } from './EmployeeDetailDrawer.tsx';
import { EditAttendanceModal } from './EditAttendanceModal.tsx';
import { AppStorage, isEmployeeSubmittedLeave } from '../../lib/storage.ts';
import { getDailyStatus, getCalendarCell, isOffCategory, getApprovedLeaveForDate } from '../../lib/attendance-status.ts';
import { EmptyStateTaskIllustration } from '../common/Illustrations.tsx';
import { Tooltip } from '../ui/tooltip.tsx';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import { SimpleProfileModal, SimpleProfileData } from '../common/SimpleProfileModal.tsx';
import { MediaPreviewModal, MediaPreviewData } from '../common/MediaPreviewModal.tsx';
import { openAttachmentDirectly, openExternalLink, isImageFile } from '../../lib/open-media.ts';
import { ChatTopicModal } from '../chat/ChatTopicModal.tsx';
import { LeaderboardSummary } from '../leaderboard/LeaderboardSummary.tsx';
import { ApiClient } from '../../lib/api-client.ts';
import { DropdownMenu } from '../ui/dropdown-menu.tsx';
import { isTaskCreatedByUser } from '../../lib/task-sync.ts';

interface AdminDashboardProps {
  currentUser: User;
  users: User[];
  attendanceRecords?: AttendanceRecord[];
  records?: AttendanceRecord[];
  todayRecord?: AttendanceRecord | null;
  leaves: LeaveRequest[];
  tasks?: any;
  officeConfig: OfficeConfig;
  onApproveLeave: (leaveId: string) => void;
  onRejectLeave: (leaveId: string, reason: string) => void;
  onApproveRegistration?: (userId: string, role?: UserRole) => void;
  onRejectRegistration?: (userId: string) => void;
  onUpdateRole?: (userId: string, newRole: UserRole) => void;
  onUpdateType?: (userId: string, newType: EmploymentType) => void;
  onToggleStatus?: (userId: string) => void;
  onOpenClockModal?: () => void;
  onNavigateTab: (tabId: string) => void;
  onOpenSettingsModal: () => void;
  onApproveTask?: any;
  onRequestTaskRevision?: any;
  onDeleteTask?: any;
  onUpdateUser?: any;
  onUpdateAttendanceRecord?: any;
  onRefreshData?: () => void;
}

export function AdminDashboard({
  currentUser,
  users,
  attendanceRecords: propAttendanceRecords,
  records: propRecords,
  todayRecord: propTodayRecord,
  leaves,
  tasks: propTasks,
  officeConfig,
  onApproveLeave,
  onRejectLeave,
  onApproveRegistration = (userId, role) => {
    AppStorage.approveRegistration(userId, currentUser.name, role);
    if (role) AppStorage.updateUserRole(userId, role);
  },
  onRejectRegistration = (userId) => AppStorage.rejectRegistration(userId),
  onUpdateRole = (userId, newRole) => AppStorage.updateUserRole(userId, newRole),
  onUpdateType = (userId, newType) => AppStorage.updateEmploymentType(userId, newType),
  onToggleStatus = (userId) => AppStorage.toggleUserActiveStatus(userId),
  onOpenClockModal,
  onNavigateTab,
  onOpenSettingsModal,
  onUpdateUser,
  onUpdateAttendanceRecord,
  onRefreshData,
}: AdminDashboardProps) {
  const attendanceRecords = propAttendanceRecords || propRecords || [];
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const [selectedEmployee, setSelectedEmployee] = useState<User | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<TaskItem | null>(null);

  // View Mode untuk Kartu Grid vs Tabel Detail pada Tugas
  const [taskViewMode, setTaskViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [simpleProfilePopup, setSimpleProfilePopup] = useState<SimpleProfileData | null>(null);

  // Detail Modal untuk Presensi Masuk & Persetujuan Perizinan
  const [selectedAttendanceDetail, setSelectedAttendanceDetail] = useState<AttendanceRecord | null>(null);
  const [editingAttendanceRecord, setEditingAttendanceRecord] = useState<AttendanceRecord | null>(null);
  const [returnToAttendanceDetailOnClose, setReturnToAttendanceDetailOnClose] = useState<AttendanceRecord | null>(null);
  const [isAttendanceModalFullScreen, setIsAttendanceModalFullScreen] = useState(false);
  const [selectedLeaveDetail, setSelectedLeaveDetail] = useState<LeaveRequest | null>(null);
  const [isLeaveModalFullScreen, setIsLeaveModalFullScreen] = useState(false);

  // Sekilas Ruang Obrolan
  const [chatTopics, setChatTopics] = useState<ChatTopic[]>(() => AppStorage.getChatTopics());
  const [selectedChatTopic, setSelectedChatTopic] = useState<ChatTopic | null>(null);

  useEffect(() => {
    const syncChat = () => {
      setChatTopics(AppStorage.getChatTopics());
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

  // Topik yang terlihat: hanya jika akun terdaftar di Assignees (taggedTeammateIds) atau pembuat
  const visibleChatTopics = useMemo(() => {
    if (!Array.isArray(chatTopics)) return [];
    const localHiddenIds = AppStorage.getHiddenChatTopicIds(currentUser?.id);
    return chatTopics.filter((t) =>
      isChatTopicVisibleToUser(t, currentUser, users, localHiddenIds)
    );
  }, [chatTopics, currentUser, users]);

  // Calendar & Logbook state
  const todayDateStr = getCurrentDateString();
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayDateStr);
  const [isEditingLateReason, setIsEditingLateReason] = useState(false);
  const [editReasonText, setEditReasonText] = useState('');
  const [isSavingLateReason, setIsSavingLateReason] = useState(false);

  useEffect(() => {
    setIsEditingLateReason(false);
  }, [selectedDate]);
  const [logbookText, setLogbookText] = useState('');
  const [isExistingLog, setIsExistingLog] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [mediaPreview, setMediaPreview] = useState<MediaPreviewData | null>(null);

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

  // Load all attendance and daily tasks for calendar markers for admin user
  const adminAttendance = useMemo(() => {
    const list = attendanceRecords.length > 0 ? attendanceRecords : AppStorage.getAttendanceRecords();
    return list.filter((r) => r.userId === currentUser.id);
  }, [currentUser.id, dataVersion, attendanceRecords, propTodayRecord]);

  const adminDailyTasks = useMemo(() => {
    return AppStorage.getDailyTasks().filter((t) => t.userId === currentUser.id);
  }, [currentUser.id, dataVersion]);

  const loadedDateRef = useRef<string | null>(null);

  // Load existing logbook on selectedDate change
  useEffect(() => {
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
      const attRecord = adminAttendance.find((a) => a.date === selectedDate);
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

  // Tasks state
  const [tasksState, setTasksState] = useState<TaskItem[]>(() =>
    Array.isArray(propTasks) && propTasks.length > 0 ? propTasks : AppStorage.getTasks()
  );

  useEffect(() => {
    if (Array.isArray(propTasks)) {
      setTasksState(propTasks);
    }
  }, [propTasks]);

  // Admin: hanya tugas yang ditugaskan kepadanya (sama dengan halaman Tugas Saya).
  // Super Admin tidak menerima tugas pribadi, jadi melihat tugas tim yang dibuatnya.
  const dashboardTasks = useMemo(() => {
    if (!Array.isArray(tasksState)) return [];
    if (isSuperAdmin) return tasksState.filter((t) => isTaskCreatedByUser(t, currentUser));
    return tasksState.filter(
      (t) =>
        t.assignedTo === currentUser.id ||
        Boolean(t.assignees?.some((a) => a.id === currentUser.id))
    );
  }, [tasksState, currentUser, isSuperAdmin]);

  const handleToggleTodays = (taskId: string) => {
    AppStorage.toggleTaskTodays(taskId);
    setTasksState((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, isTodays: !t.isTodays } : t))
    );
  };

  const handleUpdateTaskStatus = (
    taskId: string,
    targetStatus: TaskStatus,
    notes?: { submissionNotes?: string; reviewNotes?: string }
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

  // Reject Prompt State
  const [rejectDialog, setRejectDialog] = useState<{
    isOpen: boolean;
    leaveId: string;
    userName: string;
    reason: string;
  }>({
    isOpen: false,
    leaveId: '',
    userName: '',
    reason: '',
  });
  const [isRejectModalFullScreen, setIsRejectModalFullScreen] = useState(false);

  const todayStr = getCurrentDateString();
  const todayAttendance = attendanceRecords
    .filter((r) => r.date === todayStr)
    .sort((a, b) => (b.clockInTime || '').localeCompare(a.clockInTime || ''));
  const pendingLeaves = leaves.filter((l) => l.status === 'PENDING' && isEmployeeSubmittedLeave(l));
  const pendingRegistrations = users.filter((u) => u.status === 'PENDING_APPROVAL');

  const todayRecord =
    propTodayRecord !== undefined
      ? propTodayRecord
      : attendanceRecords.find((r) => r.userId === currentUser.id && r.date === todayStr);

  const isApprovedWfhToday = useMemo(() => {
    return leaves.some(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        (l.category === 'WFH' || (l as any).type === 'WFH') &&
        todayStr >= l.startDate &&
        todayStr <= l.endDate
    );
  }, [currentUser, todayStr, leaves]);

  const isApprovedBusinessTripToday = useMemo(() => {
    return leaves.some(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        (l.category === 'BUSINESS_TRIP' || (l as any).type === 'BUSINESS_TRIP' || (l as any).category === 'DINAS' || (l as any).type === 'DINAS') &&
        todayStr >= l.startDate &&
        todayStr <= l.endDate
    );
  }, [currentUser, todayStr, leaves]);

  const todayApprovedLeave = useMemo(() => {
    return leaves.find(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        todayStr >= l.startDate &&
        todayStr <= l.endDate
    );
  }, [currentUser, todayStr, leaves]);

  const isOffToday = Boolean(
    todayApprovedLeave && isOffCategory(todayApprovedLeave.category)
  );

  const selectedDateApprovedLeave = useMemo(() => {
    return leaves.find(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        selectedDate >= l.startDate &&
        selectedDate <= l.endDate
    );
  }, [currentUser, selectedDate, leaves]);

  const isOffSelectedDate = Boolean(
    selectedDateApprovedLeave && isOffCategory(selectedDateApprovedLeave.category)
  );

  const isSelectedToday = selectedDate === todayStr;
  const selectedRecord = useMemo(() => {
    const found = adminAttendance.find((a) => a.date === selectedDate);
    if (isSelectedToday) {
      return todayRecord || found || null;
    }
    return found || null;
  }, [adminAttendance, selectedDate, isSelectedToday, todayRecord]);

  const isApprovedWfhSelectedDate = useMemo(() => {
    return leaves.some(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        (l.category === 'WFH' || (l as any).type === 'WFH') &&
        selectedDate >= l.startDate &&
        selectedDate <= l.endDate
    );
  }, [currentUser, selectedDate, leaves]);

  const isApprovedBusinessTripSelectedDate = useMemo(() => {
    return leaves.some(
      (l) =>
        (l.userId === currentUser.id || l.userName?.toLowerCase() === currentUser.name.toLowerCase()) &&
        l.status === 'APPROVED' &&
        (l.category === 'BUSINESS_TRIP' || (l as any).type === 'BUSINESS_TRIP' || (l as any).category === 'DINAS' || (l as any).type === 'DINAS') &&
        selectedDate >= l.startDate &&
        selectedDate <= l.endDate
    );
  }, [currentUser, selectedDate, leaves]);

  const handleCopyWA = async (record: AttendanceRecord) => {
    const userObj = users.find((u) => u.id === record.userId) || currentUser;
    const taskLog = AppStorage.getTodayDailyTask(record.userId);

    const waText = generateWhatsAppAttendanceRecap({
      attendance: record,
      dailyTask: taskLog,
      user: userObj,
      dateStr: record.date,
    });

    const success = await copyTextToClipboard(waText);
    if (success) {
      setCopiedId(record.id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const handleOpenDrawer = (userId: string) => {
    const targetUser = users.find((u) => u.id === userId) || null;
    if (targetUser) {
      setSelectedEmployee(targetUser);
    }
  };

  const handleUpdateRole = (userId: string, newRole: UserRole) => {
    onUpdateRole(userId, newRole);
    const updated = AppStorage.getUserById(userId);
    if (updated) {
      if (onUpdateUser) onUpdateUser(updated);
      setSelectedEmployee(updated);
    }
  };

  const handleUpdateType = (userId: string, newType: EmploymentType) => {
    onUpdateType(userId, newType);
    const updated = AppStorage.getUserById(userId);
    if (updated) {
      if (onUpdateUser) onUpdateUser(updated);
      setSelectedEmployee(updated);
    }
  };

  const handleToggleStatus = (userId: string) => {
    onToggleStatus(userId);
    const updated = AppStorage.getUserById(userId);
    if (updated) {
      if (onUpdateUser) onUpdateUser(updated);
      setSelectedEmployee(updated);
    }
  };

  const categoryLabels = {
    LEAVE: 'Izin / Cuti',
    WFH: 'WFH',
    SICK: 'Sakit',
    BUSINESS_TRIP: 'Dinas Luar',
  };

  const categoryBadgeColors = {
    LEAVE: 'bg-[#DCFCE7] text-[#15803D] border-emerald-200',
    WFH: 'bg-[#FEF3C7] text-[#B45309] border-amber-200',
    SICK: 'bg-[#FFEDD5] text-[#C2410C] border-orange-200',
    BUSINESS_TRIP: 'bg-[#E0E7FF] text-[#4338CA] border-purple-200',
  };

  const firstName = currentUser.name.split(' ')[0];

  const getTimeGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 11 && hour < 15) return 'Selamat siang';
    if (hour >= 15 && hour < 19) return 'Selamat sore';
    if (hour >= 19 || hour < 5) return 'Selamat malam';
    return 'Selamat pagi';
  };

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

  return (
    <div className="w-full space-y-6 pb-8">
      {/* 1. TOP HEADER HERO (SESUAI FORMAT SAMBUTAN & TOOLBAR HARI INI) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans break-words text-2xl sm:text-4xl font-medium text-slate-500 tracking-tight">
            {getTimeGreeting()}, <span className="font-extrabold text-[#1E3A8A]">{firstName}</span>
          </h1>
        </div>
      </div>

      {/* Leaderboard Summary Strip (Khusus Admin Operasional — sama dengan Beranda Karyawan; Super Admin tidak ikut leaderboard) */}
      {!isSuperAdmin && (
        <LeaderboardSummary userId={currentUser.id} onOpen={() => onNavigateTab('leaderboard')} />
      )}

      {/* 2. BARIS 1: 2-COLUMN EQUAL GRID (Sekilas Ruang Obrolan & Kalender Presensi) - 100% SAMA DENGAN BERANDA KARYAWAN */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        
        {/* CARD 1: SEKILAS RUANG OBROLAN (Menggantikan To Do List) */}
        <div className={`bg-white rounded-3xl p-4 sm:p-6 flex flex-col justify-between h-full md:min-h-[480px] ${isSuperAdmin ? 'order-2' : 'md:order-2'}`}>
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
              {visibleChatTopics.length === 0 ? (
                <div className="text-center py-12 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-slate-700">Belum ada obrolan tim</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Mulai topik diskusi pertama bersama rekan kerja Anda.</p>
                </div>
              ) : (
                visibleChatTopics.slice(0, 4).map((topic) => {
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

        {/* CARD 2: KALENDER PRESENSI DENGAN LOGBOOK INTEGRASI (Sama Persis dengan Presensi Sekarang) / KALENDER KERJA (SUPER ADMIN) */}
        <div className={`bg-white rounded-3xl p-4 sm:p-6 flex flex-col justify-between h-full ${isSuperAdmin ? 'order-1' : 'md:order-1'}`}>
          <div>
            {/* Header Kalender */}
            <div className="@container pb-3.5 mb-4 border-b border-slate-100">
            <div className="flex flex-col @sm:flex-row @sm:items-center justify-between gap-2.5 @sm:gap-2 min-h-[44px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight whitespace-nowrap">
                  {isSuperAdmin ? 'Kalender Kerja' : 'Kalender Presensi'}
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
            <div className="p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wider mb-2">
                {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                  <div key={i} className={i === 0 || i === 6 ? 'text-rose-400' : 'text-slate-400'}>
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs">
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
                  const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6) && dateStr !== todayDateStr;

                  const att = adminAttendance.find((a) => a.date === dateStr);
                  const log = adminDailyTasks.find((t) => t.date === dateStr);
                  const dayStatus = getDailyStatus({
                    user: { id: currentUser.id, name: currentUser.name },
                    date: dateStr,
                    records: adminAttendance,
                    leaves: leaves,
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
                      title={`${dateStr} • ${statusLabel}`}
                      className={`py-1.5 rounded-xl font-bold transition-all relative flex flex-col items-center justify-center cursor-pointer border ${bgClass} ${borderClass} ${textClass} ${
                        isSelected
                          ? isWeekend
                            ? 'ring-2 ring-[#1E3A8A] ring-offset-2 z-10'
                            : 'ring-2 ring-[#1E3A8A] ring-offset-2 z-10'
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
                            className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"
                          />
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status Penanda Logbook */}
            {!isSuperAdmin && (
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
            )}

            {/* Button Absen Masuk: Khusus Admin Operasional / Karyawan (Super Admin tidak perlu presensi masuk), sesuai tanggal terpilih */}
            {!isSuperAdmin && (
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
                      className={`w-full rounded-2xl px-3.5 py-2.5 select-none ${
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

                          {/* Seamless Dropdown Alasan Keterlambatan (Opsi 3 + Opsional Opsi 1) */}
                          {isLate && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isEditingLateReason) {
                                    setEditReasonText(selectedRecord.notes || '');
                                  }
                                  setIsEditingLateReason((prev) => !prev);
                                }}
                                className="w-full border-t border-slate-100 bg-slate-50/70 hover:bg-slate-100/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  <span className="text-xs font-semibold text-slate-700 truncate">
                                    {selectedRecord.notes
                                      ? selectedRecord.notes
                                      : 'Alasan keterlambatan'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[11px] font-semibold text-slate-400">
                                    {selectedRecord.notes ? 'Ubah' : 'Opsional'}
                                  </span>
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                                      isEditingLateReason ? 'rotate-180' : ''
                                    }`}
                                  />
                                </div>
                              </button>

                              {isEditingLateReason && (
                                <div className="border-t border-slate-100 bg-white px-3.5 py-3 space-y-2.5 animate-in fade-in duration-150">
                                  <textarea
                                    rows={2}
                                    value={editReasonText}
                                    onChange={(e) => setEditReasonText(e.target.value)}
                                    placeholder="Contoh: Terjebak macet di jalan, ban bocor, kendala teknis..."
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 resize-none transition-all"
                                  />
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      disabled={isSavingLateReason || (!selectedRecord.notes && !editReasonText.trim())}
                                      onClick={async () => {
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
                  <Tooltip content="Buka modal presensi untuk presensi masuk kantor hari ini dengan verifikasi GPS & Peta" position="top" className="w-full">
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenClockModal) {
                          onOpenClockModal();
                        } else {
                          onNavigateTab('clock');
                        }
                      }}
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
                    const isFuture = selectedDate > todayStr;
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
            )}
          </div>

          {/* BAGIAN BAWAH: AGENDA & PENGAWASAN (SUPER ADMIN) vs LOGBOOK (ADMIN) */}
          {isSuperAdmin ? (
            <div className="pt-4 mt-4 border-t border-slate-100 space-y-3">
              {(() => {
                const selDateObj = new Date(selectedDate);
                const dayNum = selDateObj.getDay();
                const isSelWeekend = dayNum === 0 || dayNum === 6;
                return (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">
                        {formatIndonesianDate(selectedDate)}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isSelWeekend ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-blue-50 text-[#1E3A8A] border border-blue-200'
                      }`}>
                        {isSelWeekend ? 'Libur Akhir Pekan' : 'Hari Kerja Aktif'}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="mt-4 rounded-3xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
              {/* Header Tanggal Terpilih */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="block text-base font-extrabold text-slate-900 leading-tight">Logbook Harian</span>
                <span className="block text-xs font-semibold text-slate-500 text-right">{formatIndonesianDateLong(selectedDate)}</span>
              </div>

              {/* Satu Text Box Simpel Saja */}
              <textarea
                rows={4}
                value={logbookText}
                onChange={(e) => setLogbookText(e.target.value)}
                disabled={isOffSelectedDate}
                placeholder={
                  isOffSelectedDate
                    ? `Status tanggal ini OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}) — Tidak perlu mengisi logbook.`
                    : "Tulis apa yang dikerjakan pada tanggal ini..."
                }
                className={`w-full p-3 bg-white border border-slate-200 rounded-2xl text-sm leading-relaxed text-slate-800 outline-hidden focus:ring-2 focus:ring-[#1E3A8A] resize-none placeholder:text-slate-400 ${
                  isOffSelectedDate ? 'opacity-60 cursor-not-allowed text-slate-500 bg-slate-100' : ''
                }`}
              />

              {/* Tombol Aksi Logbook: Sama Ukuran & Tanpa Space Kosong */}
              <div className="space-y-2 pt-1 w-full">
                {isOffSelectedDate ? (
                  <Tooltip
                    content={`Status tanggal ini OFF (${selectedDateApprovedLeave?.category === 'SICK' ? 'Sakit' : 'Cuti / Izin'}). Pengisian logbook dinonaktifkan.`}
                    position="top"
                    className="w-full"
                  >
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 bg-slate-100 text-slate-400 text-xs font-bold rounded-xl border border-slate-200 cursor-not-allowed select-none flex items-center justify-center gap-1.5 opacity-70"
                    >
                      <Check className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Simpan Logbook Tidak Aktif (OFF)</span>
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
          )}
        </div>

      </div>

      {/* 2. TABEL OPERASIONAL: REKAP PRESENSI HARI INI & PERSETUJUAN PERIZINAN (Ukuran Tetap & Sempurna Simetris h-[450px]) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pt-1 items-stretch">
        
        {/* Kolom Kiri: Presensi Masuk Hari Ini (Opsi 2) */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 flex flex-col max-h-[450px] lg:h-[450px]">
          <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm xs:text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                Presensi Masuk Hari Ini
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              title="Lihat Rekap"
              className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#1E3A8A] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span className="hidden sm:inline">Lihat Rekap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar pt-3.5">
            {todayAttendance.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center py-10 px-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                <Clock className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-semibold text-slate-600">Belum ada karyawan yang presensi masuk hari ini</p>
                <p className="text-[11px] text-slate-400">Data presensi akan otomatis masuk secara realtime saat staf melakukan presensi.</p>
              </div>
            ) : (
              todayAttendance.map((rec) => {
                const rawTime = (rec.clockInTime || '').replace(/\s*WIB/i, '').trim();
                const timeParts = rawTime.split(':');
                const timeShort = timeParts.length >= 2 ? `${timeParts[0]}:${timeParts[1]}` : rawTime;
                const initials = (rec.userName || 'K')
                  .trim()
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase();

                return (
                  <div
                    key={rec.id}
                    onClick={() => setSelectedAttendanceDetail(rec)}
                    className="p-3.5 rounded-2xl bg-slate-50/70 hover:bg-blue-50/30 border border-slate-200/80 hover:border-blue-200 transition-all text-xs flex flex-wrap items-center justify-between gap-x-3 gap-y-2 cursor-pointer group/card"
                    title="Klik untuk melihat detail presensi masuk"
                  >
                    {/* Kiri: Avatar Inisial / Foto + Nama + Divisi & Jam Masuk */}
                    <div className="flex items-center gap-3 min-w-0 flex-1 basis-28">
                      <div
                        className="shrink-0 cursor-pointer group/prof"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSimpleProfilePopup({ name: rec.userName, avatar: rec.userAvatar });
                        }}
                        title="Lihat Foto Profil"
                      >
                        {rec.userAvatar ? (
                          <img
                            src={rec.userAvatar}
                            alt={rec.userName}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0 group-hover/prof:ring-2 group-hover/prof:ring-blue-300 transition-all"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center shrink-0 group-hover/prof:ring-2 group-hover/prof:ring-blue-300 transition-all">
                            {initials}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 text-xs sm:text-sm truncate group-hover/card:text-[#1E3A8A] transition-colors leading-snug">
                          {rec.userName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          <strong className="text-slate-700">{timeShort} WIB</strong> · {rec.department || 'Tim'}
                        </p>
                      </div>
                    </div>

                    {/* Kanan: Badge Status Kehadiran Presisi Pas di Tengah Kartu */}
                    <div className="shrink-0 my-auto ml-auto self-center">
                      {(() => {
                        const isRecWfh = rec.workMode === 'WFH' || rec.clockInLocationStatus === 'WFH_APPROVED';
                        const isRecDinas = rec.workMode === 'DINAS' || rec.clockInLocationStatus === 'DINAS_APPROVED' || (rec as any).workMode === 'BUSINESS_TRIP';

                        const punctuality = calculateClockInPunctuality(
                          rec.clockInTime,
                          officeConfig?.workStartHour || '08:00',
                          officeConfig?.gracePeriodMinutes || 0
                        );
                        const isRecLate = rec.clockInStatus === 'LATE' || punctuality.status === 'LATE' || (rec.clockInLateMinutes !== undefined && rec.clockInLateMinutes > 0);
                        const recLateMin = (rec.clockInLateMinutes !== undefined && rec.clockInLateMinutes > 0)
                          ? rec.clockInLateMinutes
                          : punctuality.lateMinutes;

                        let formattedLate = `${recLateMin}m`;
                        if (recLateMin >= 60) {
                          const hours = Math.floor(recLateMin / 60);
                          const mins = recLateMin % 60;
                          formattedLate = mins > 0 ? `${hours}j ${mins}m` : `${hours}j`;
                        }

                        let stText = 'Hadir';
                        let stClass = 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]';
                        let stIcon = <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />;

                        if (isRecWfh) {
                          if (isRecLate && recLateMin > 0) {
                            stText = `WFH • Terlambat (${formattedLate})`;
                            stClass = 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';
                            stIcon = <Clock className="w-3.5 h-3.5 text-[#B45309]" />;
                          } else {
                            stText = 'WFH';
                            stClass = 'bg-indigo-50 text-indigo-800 border-indigo-200';
                            stIcon = <Laptop className="w-3.5 h-3.5 text-indigo-600" />;
                          }
                        } else if (isRecDinas) {
                          if (isRecLate && recLateMin > 0) {
                            stText = `Dinas Luar • Terlambat (${formattedLate})`;
                            stClass = 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';
                            stIcon = <Clock className="w-3.5 h-3.5 text-[#B45309]" />;
                          } else {
                            stText = 'Dinas Luar';
                            stClass = 'bg-purple-50 text-purple-800 border-purple-200';
                            stIcon = <MapPin className="w-3.5 h-3.5 text-purple-600" />;
                          }
                        } else if (isRecLate) {
                          stText = recLateMin > 0 ? `Terlambat (${formattedLate})` : 'Terlambat';
                          stClass = 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';
                          stIcon = <Clock className="w-3.5 h-3.5 text-[#B45309]" />;
                        }

                        return (
                          <span className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold border inline-flex items-center gap-1.5 ${stClass}`}>
                            <span className="hidden sm:inline-flex">{stIcon}</span>
                            <span className="sm:hidden">{stText.replace(/Terlambat \((.+)\)/, 'Telat $1')}</span>
                            <span className="hidden sm:inline">{stText}</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Kolom Kanan: Persetujuan Perizinan (Card A — Simetris Presensi Masuk, tanpa total hari) */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 flex flex-col max-h-[450px] lg:h-[450px]">
          <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                <FileCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm xs:text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                Persetujuan Perizinan
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('leaves_approval')}
              title="Kelola Izin"
              className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#1E3A8A] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span className="hidden sm:inline">Kelola Izin</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar pt-3.5">
            {pendingLeaves.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center py-10 px-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                <FileCheck className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-semibold text-slate-600">
                  Tidak ada permohonan perizinan yang menunggu persetujuan
                </p>
                <p className="text-[11px] text-slate-400">Semua pengajuan cuti, sakit, dan WFH staf sudah ditinjau.</p>
              </div>
            ) : (
              pendingLeaves.map((leave) => {
                const formattedDate =
                  leave.startDate === leave.endDate
                    ? formatIndonesianDateShort(leave.startDate)
                    : `${formatIndonesianDateShort(leave.startDate)} – ${formatIndonesianDateShort(leave.endDate)}`;
                const initials = (leave.userName || 'K')
                  .trim()
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase();

                return (
                  <div
                    key={leave.id}
                    onClick={() => setSelectedLeaveDetail(leave)}
                    className="p-3.5 rounded-2xl bg-slate-50/70 hover:bg-blue-50/30 border border-slate-200/80 hover:border-blue-200 transition-all text-xs flex items-center justify-between gap-3 cursor-pointer group/card"
                    title="Klik untuk meninjau detail permohonan perizinan"
                  >
                    {/* Kiri: Avatar Inisial / Foto + Nama & Tanggal */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="shrink-0 cursor-pointer group/prof"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSimpleProfilePopup({ name: leave.userName, avatar: leave.userAvatar });
                        }}
                        title="Lihat Foto Profil"
                      >
                        {leave.userAvatar ? (
                          <img
                            src={leave.userAvatar}
                            alt={leave.userName}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0 group-hover/prof:ring-2 group-hover/prof:ring-blue-300 transition-all"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center shrink-0 group-hover/prof:ring-2 group-hover/prof:ring-blue-300 transition-all">
                            {initials}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 text-xs sm:text-sm truncate group-hover/card:text-[#1E3A8A] transition-colors leading-snug">
                          {leave.userName}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                          <span className="xs:truncate">{formattedDate}</span>
                          {leave.attachmentName && (
                            <span title={`Lampiran: ${leave.attachmentName}`} className="inline-flex items-center shrink-0">
                              <Paperclip className="w-3 h-3 text-[#1E3A8A]" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Kanan: Badge Kategori + Chevron */}
                    <div className="flex items-center gap-2 shrink-0 my-auto self-center">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold border shrink-0 ${
                          categoryBadgeColors[leave.category]
                        }`}
                      >
                        {categoryLabels[leave.category] || leave.category}
                      </span>
                      <ChevronRight className="hidden sm:block w-4 h-4 text-slate-300 group-hover/card:text-[#1E3A8A] transition-colors shrink-0" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* 3. CARD TUGAS SAYA (Admin) / TUGAS TIM (Super Admin) */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <h2 className="text-base xs:text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
              {isSuperAdmin ? 'Tugas Tim' : 'Tugas Saya'}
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
                onClick={() => onNavigateTab(isSuperAdmin ? 'tasks_team' : 'tasks_my')}
                title={isSuperAdmin ? 'Buka Tugas Tim' : 'Buka Tugas Saya'}
                className="hidden sm:inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 text-xs font-bold text-[#1E3A8A] hover:text-[#172554] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Lihat Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* TAMPILAN 1: 4 KOLOM PROSES (Hanya 1 Tugas Terbaru dari Tiap-Tiap Proses) */}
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
              const allColumnTasks = dashboardTasks.filter((t) => t.status === col.id);
              const sortedTasks = [...allColumnTasks].sort((a, b) => {
                const dateA = a.updatedAt || a.createdAt || '';
                const dateB = b.updatedAt || b.createdAt || '';
                return dateB.localeCompare(dateA);
              });
              const displayedTasks = sortedTasks.slice(0, 1);

              return (
                <div key={col.id} className="flex flex-col space-y-3">
                  {/* Judul Proses & Angka Bersatu dalam 1 Container Ber-BG & Beradius */}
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
                        const isPIC = isSuperAdmin; // Admin hanya pelaksana di sini; ACC/Revisi dilakukan di halaman Tugas Tim

                        const deadlineMeta = getDeadlineMeta(task.dueDate, task.status === 'REVIEWED');
                        const isRevisedInProgress = task.status === 'IN_PROGRESS' && Boolean(task.reviewNotes);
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
                            {/* Baris Atas: Priority Badge, Revisi Badge & Ikon Sampah (khusus status Selesai) */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {getPriorityBadge(task.priority)}
                                {isRevisedInProgress && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600">
                                    <RotateCcw className="w-3 h-3 stroke-[2.2]" />
                                    Revisi
                                  </span>
                                )}
                              </div>

                              {task.status === 'REVIEWED' && (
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
                            {isRevisedInProgress && task.reviewNotes && (
                              <div className="border-l-2 border-rose-400 pl-3 py-0.5">
                                <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                                  "{task.reviewNotes}"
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
                              {/* 1. TO-DO: Mulai Mengerjakan (Jika tugas ini ditugaskan ke admin/karyawan saat ini) */}
                              {task.status === 'TODO' && isMyTask && (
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

                              {/* 2. IN_PROGRESS: Kirim Hasil Tugas / Kirim Revisi */}
                              {task.status === 'IN_PROGRESS' && isMyTask && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTaskForDetail(task);
                                  }}
                                  className={`w-full py-2 text-white font-bold rounded-full text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs ${
                                    isRevisedInProgress
                                      ? 'bg-rose-600 hover:bg-rose-700'
                                      : 'bg-[#1E3A8A] hover:bg-[#172554]'
                                  }`}
                                  title={isRevisedInProgress ? 'Buka Detail untuk Lihat Arahan Revisi & Kirim Revisi' : 'Buka Detail untuk Upload Bukti & Kirim Hasil'}
                                >
                                  <Send className="w-3.5 h-3.5 text-white" />
                                  <span>{isRevisedInProgress ? 'Kirim Revisi' : 'Kirim Hasil Tugas'}</span>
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
                  {dashboardTasks.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400 font-medium">
                        Tidak ada data tugas yang tersedia.
                      </td>
                    </tr>
                  ) : (
                    dashboardTasks.map((task) => {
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
          onClick={() => onNavigateTab(isSuperAdmin ? 'tasks_team' : 'tasks_my')}
          className="sm:hidden w-full min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200/90 text-xs font-bold text-[#1E3A8A] active:bg-slate-100 transition-colors cursor-pointer"
        >
          <span>Lihat Semua</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Detail View Karyawan Drawer */}
      <EmployeeDetailDrawer
        isOpen={!!selectedEmployee}
        onClose={() => setSelectedEmployee(null)}
        employee={selectedEmployee}
        currentUser={currentUser}
        attendanceHistory={attendanceRecords}
        dailyTasks={AppStorage.getDailyTasks()}
        onUpdateRole={handleUpdateRole}
        onUpdateType={handleUpdateType}
        onToggleStatus={handleToggleStatus}
      />

      {/* Modal Tolak Izin */}
      {rejectDialog.isOpen && (
        <div
          className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 ${
            isRejectModalFullScreen
              ? 'items-center justify-center p-0'
              : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
          }`}
        >
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setRejectDialog({ isOpen: false, leaveId: '', userName: '', reason: '' })}
          />
          <div
            className={`relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
              isRejectModalFullScreen
                ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
                : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
            }`}
          >
            <div className="px-6 py-5 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {/* Zoom Button di pojok kiri atas */}
                <button
                  type="button"
                  onClick={() => setIsRejectModalFullScreen(!isRejectModalFullScreen)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200/80 transition-colors cursor-pointer shrink-0"
                  title={isRejectModalFullScreen ? "Perkecil Tampilan" : "Perbesar Layar Penuh"}
                >
                  {isRejectModalFullScreen ? (
                    <Minimize2 className="w-4 h-4 text-slate-600" />
                  ) : (
                    <Maximize2 className="w-4 h-4 text-slate-600" />
                  )}
                </button>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Tolak Permohonan Izin
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Karyawan: <strong className="text-slate-800 font-semibold">{rejectDialog.userName}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectDialog({ isOpen: false, leaveId: '', userName: '', reason: '' })}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full border border-slate-200 transition-colors cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1.5 text-xs">Alasan Penolakan Permohonan *</label>
                <textarea
                  rows={4}
                  value={rejectDialog.reason}
                  onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
                  placeholder="Berikan alasan penolakan yang jelas bagi karyawan..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-rose-500 resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4.5 border-t border-slate-100 bg-white flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onRejectLeave(rejectDialog.leaveId, rejectDialog.reason || 'Ditolak');
                  setRejectDialog({ isOpen: false, leaveId: '', userName: '', reason: '' });
                }}
                className="px-6 py-2.5 bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold rounded-full text-xs shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                Tolak Izin
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedTaskForDetail && (
        <TaskDetailModal
          task={selectedTaskForDetail}
          onClose={() => setSelectedTaskForDetail(null)}
          currentUser={currentUser}
          users={users}
          onRefresh={() => setTasksState(AppStorage.getTasks())}
        />
      )}

      {/* MODAL RINCIAN PRESENSI MASUK HARI INI (Opsi R1: Two-Tone Drawer #F5F7FB, Ukuran Seragam) */}
      {selectedAttendanceDetail && (() => {
        const leavesList = AppStorage.getLeaveRequests();
        const approvedLeave = getApprovedLeaveForDate(
          leavesList,
          { id: selectedAttendanceDetail.userId, name: selectedAttendanceDetail.userName },
          selectedAttendanceDetail.date
        );
        const isSick = approvedLeave?.category === 'SICK';
        const isLeave = approvedLeave?.category === 'LEAVE';
        const isOff = isSick || isLeave;

        const isWfh = !isOff && (selectedAttendanceDetail.workMode === 'WFH' || selectedAttendanceDetail.clockInLocationStatus === 'WFH_APPROVED' || approvedLeave?.category === 'WFH');
        const isDinas = !isOff && (selectedAttendanceDetail.workMode === 'DINAS' || selectedAttendanceDetail.clockInLocationStatus === 'DINAS_APPROVED' || approvedLeave?.category === 'BUSINESS_TRIP');
        const isLate = !isOff && selectedAttendanceDetail.clockInStatus === 'LATE';
        const lateMin = selectedAttendanceDetail.clockInLateMinutes || 0;

        let formattedLate = `${lateMin}m`;
        if (lateMin >= 60) {
          const hours = Math.floor(lateMin / 60);
          const mins = lateMin % 60;
          formattedLate = mins > 0 ? `${hours}j ${mins}m` : `${hours}j`;
        }

        const rawTime = (selectedAttendanceDetail.clockInTime || '').replace(/\s*WIB/i, '').trim();
        const timeParts = rawTime.split(':');
        const timeShort = timeParts.length >= 2 ? `${timeParts[0]}:${timeParts[1]}` : rawTime;

        const initials = (selectedAttendanceDetail.userName || 'K')
          .trim()
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .substring(0, 2)
          .toUpperCase();

        const distanceLabel =
          selectedAttendanceDetail.clockInDistanceMeter > 0
            ? `${Math.round(selectedAttendanceDetail.clockInDistanceMeter).toLocaleString('id-ID')} m`
            : null;

        const statusPill = isSick
          ? { label: 'Sakit', cls: 'bg-rose-50 text-rose-700 border-rose-200/80', dot: 'bg-rose-500' }
          : isLeave
          ? { label: 'Cuti / Izin', cls: 'bg-sky-50 text-sky-700 border-sky-200/80', dot: 'bg-sky-500' }
          : isLate
          ? { label: 'Terlambat', cls: 'bg-amber-50 text-amber-700 border-amber-200/80', dot: 'bg-amber-500' }
          : { label: 'Tepat Waktu', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', dot: 'bg-emerald-500' };

        const locBadge = isOff
          ? null
          : isWfh
          ? { label: 'WFH', cls: 'bg-blue-50 text-[#1E3A8A] border-blue-200/80' }
          : isDinas
          ? { label: 'Dinas Luar', cls: 'bg-purple-50 text-purple-700 border-purple-200/80' }
          : selectedAttendanceDetail.clockInLocationStatus === 'IN_OFFICE'
          ? { label: 'Di Kantor', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' }
          : { label: 'Luar Kantor', cls: 'bg-rose-50 text-rose-600 border-rose-200/80' };

        const locationMain = isOff
          ? 'Bebas Presensi'
          : isWfh
          ? 'Rumah / WFH'
          : isDinas
          ? 'Dinas Luar'
          : selectedAttendanceDetail.clockInLocationStatus === 'IN_OFFICE'
          ? 'Dalam Radius'
          : 'Luar Radius';

        const locationSub = isOff
          ? 'OFF'
          : distanceLabel || (selectedAttendanceDetail.clockInLocationStatus === 'IN_OFFICE' ? 'Area Kantor' : 'Di Lokasi');

        const statusMain = isSick
          ? 'Sakit'
          : isLeave
          ? 'Cuti / Izin'
          : isLate
          ? 'Terlambat'
          : 'Tepat Waktu';

        const statusSub = isOff
          ? 'Disetujui'
          : isLate
          ? lateMin > 0
            ? formattedLate
            : 'Lewat jam'
          : isWfh
          ? 'Mode WFH'
          : 'On-time';

        const statusBg = isOff
          ? 'bg-sky-50/60'
          : isLate
          ? 'bg-amber-50/60'
          : 'bg-emerald-50/60';
        const statusLabelCls = isOff
          ? 'text-sky-700/80'
          : isLate
          ? 'text-amber-700/80'
          : 'text-emerald-700/80';
        const statusValCls = isOff
          ? 'text-sky-900'
          : isLate
          ? 'text-amber-900'
          : 'text-emerald-900';
        const statusSubCls = isOff
          ? 'text-sky-700'
          : isLate
          ? 'text-amber-700 font-bold'
          : 'text-emerald-700 font-semibold';

        const staffLog = AppStorage.getDailyTasks().find(
          (t) =>
            (t.userId === selectedAttendanceDetail.userId ||
              t.userName.toLowerCase() === selectedAttendanceDetail.userName.toLowerCase()) &&
            t.date === selectedAttendanceDetail.date
        );
        const dailyTasksList: string[] =
          staffLog?.tasks && staffLog.tasks.length > 0
            ? staffLog.tasks
            : selectedAttendanceDetail.tasksDoneSummary && selectedAttendanceDetail.tasksDoneSummary.length > 0
            ? selectedAttendanceDetail.tasksDoneSummary
            : [];

        return (
          <div
            className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 ${
              isAttendanceModalFullScreen
                ? 'items-center justify-center p-0'
                : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
            }`}
          >
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
              onClick={() => setSelectedAttendanceDetail(null)}
            />
            <div
              className={`relative z-10 bg-[#F5F7FB] shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
                isAttendanceModalFullScreen
                  ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
                  : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
              }`}
            >
              {/* Top Bar (Opsi R1: Status + Lokasi Pill di kiri, Expand & Close di kanan) */}
              <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${statusPill.cls}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
                    <span>{statusPill.label}</span>
                  </span>
                  {locBadge && (
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold ${locBadge.cls}`}>
                      {locBadge.label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAttendanceModalFullScreen(!isAttendanceModalFullScreen)}
                    className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                    title={isAttendanceModalFullScreen ? 'Perkecil Tampilan' : 'Perbesar Layar Penuh'}
                  >
                    {isAttendanceModalFullScreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAttendanceDetail(null)}
                    className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                    title="Tutup"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Body Two-Tone (#F5F7FB + Kartu Putih Mengambang) */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className={`${isAttendanceModalFullScreen ? 'max-w-2xl mx-auto p-6 sm:p-8' : 'p-4'} space-y-3.5`}>
                  {/* Kartu 1: Profil + Strip 3 Kolom */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-4">
                    <div
                      className="flex items-center gap-3 cursor-pointer group"
                      onClick={() => setSimpleProfilePopup({ name: selectedAttendanceDetail.userName, avatar: selectedAttendanceDetail.userAvatar })}
                      title="Klik untuk melihat foto profil"
                    >
                      {selectedAttendanceDetail.userAvatar ? (
                        <img
                          src={selectedAttendanceDetail.userAvatar}
                          alt={selectedAttendanceDetail.userName}
                          className="w-11 h-11 rounded-2xl object-cover border border-slate-200 shrink-0 group-hover:ring-2 group-hover:ring-blue-200 transition-all"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-2xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#1E3A8A] transition-colors truncate">
                          {selectedAttendanceDetail.userName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {selectedAttendanceDetail.department || 'Divisi Tim'} · {EMPLOYMENT_TYPE_LABELS[selectedAttendanceDetail.employmentType] || selectedAttendanceDetail.employmentType || 'Karyawan'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {formatIndonesianDateLong(selectedAttendanceDetail.date)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-slate-200/80 rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
                      <div className="p-3 min-w-0">
                        <p className="text-[10px] font-medium text-slate-400">Masuk</p>
                        <p className="text-sm sm:text-base font-extrabold text-slate-900 mt-1 leading-none">
                          {isOff ? 'OFF' : timeShort}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {isOff ? 'Bebas presensi' : 'WIB'}
                        </p>
                      </div>
                      <div className="p-3 min-w-0">
                        <p className="text-[10px] font-medium text-slate-400">Lokasi</p>
                        <p className="text-[11px] sm:text-xs font-extrabold text-slate-900 mt-1 truncate" title={locationMain}>
                          {locationMain}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1 truncate">
                          {locationSub}
                        </p>
                      </div>
                      <div className={`p-3 min-w-0 ${statusBg}`}>
                        <p className={`text-[10px] font-medium ${statusLabelCls}`}>Status</p>
                        <p className={`text-[11px] sm:text-xs font-extrabold mt-1 truncate ${statusValCls}`}>
                          {statusMain}
                        </p>
                        <p className={`text-[10px] mt-1 truncate ${statusSubCls}`}>
                          {statusSub}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Kartu 2: Catatan Keterlambatan / Presensi (Jika Ada) */}
                  {selectedAttendanceDetail.notes && (
                    <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        {selectedAttendanceDetail.clockInStatus === 'LATE' ? 'Catatan Keterlambatan' : 'Catatan Presensi'}
                      </p>
                      <div className="border-l-2 border-amber-400 pl-3 py-0.5">
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {selectedAttendanceDetail.notes}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Kartu 3: Logbook Harian (Jika Ada) */}
                  {dailyTasksList.length > 0 && (
                    <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-2">
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Logbook Harian
                      </p>
                      <ul className="space-y-1 pl-4 list-disc text-xs text-slate-600">
                        {dailyTasksList.map((tsk: string, i: number) => (
                          <li key={i}>{tsk}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Kartu 4: Foto Bukti Presensi (Jika Ada) */}
                  {selectedAttendanceDetail.clockInPhoto && (
                    <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Foto Bukti Presensi</p>
                        <span className="text-[10px] text-[#1E3A8A] font-semibold">Klik perbesar</span>
                      </div>
                      <div
                        onClick={() => setMediaPreview({
                          url: selectedAttendanceDetail.clockInPhoto!,
                          name: `Foto Bukti Presensi - ${selectedAttendanceDetail.userName}`,
                          type: 'FILE',
                          fileType: 'image/jpeg',
                        })}
                        className="rounded-xl overflow-hidden border border-slate-200 max-h-60 bg-black flex items-center justify-center cursor-pointer group relative"
                        title="Klik untuk melihat foto ukuran penuh"
                      >
                        <img
                          src={selectedAttendanceDetail.clockInPhoto}
                          alt={`Foto Bukti ${selectedAttendanceDetail.userName}`}
                          className="w-full h-full max-h-60 object-contain group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-slate-950/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1">
                          <Maximize2 className="w-4 h-4 text-white" />
                          <span>Buka Foto Penuh</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Putih Sticky (Hanya tampil jika tombol Edit Status Presensi tersedia — tanpa tombol Tutup karena sudah ada ikon silang) */}
              {!(selectedAttendanceDetail.userId === currentUser.id ||
                 selectedAttendanceDetail.userName.toLowerCase() === currentUser.name.toLowerCase()) && (
                <div className="px-5 py-3.5 bg-white border-t border-slate-100 flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReturnToAttendanceDetailOnClose(selectedAttendanceDetail);
                      setEditingAttendanceRecord(selectedAttendanceDetail);
                      setSelectedAttendanceDetail(null);
                    }}
                    className="px-5 py-2 bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold rounded-full text-xs cursor-pointer shadow-xs active:scale-95 transition-all inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Status Presensi</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* MODAL RINCIAN PERSETUJUAN PERIZINAN (Opsi P1 — Senada Rincian Presensi Masuk, tanpa total hari) */}
      {selectedLeaveDetail && (() => {
        const initials = (selectedLeaveDetail.userName || 'K')
          .trim()
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .substring(0, 2)
          .toUpperCase();

        const leaveStatus = selectedLeaveDetail.status || 'PENDING';
        const statusPillClass =
          leaveStatus === 'APPROVED'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
            : leaveStatus === 'REJECTED'
              ? 'bg-rose-50 text-rose-700 border-rose-200/80'
              : 'bg-amber-50 text-amber-800 border-amber-200/80';
        const statusDotClass =
          leaveStatus === 'APPROVED'
            ? 'bg-emerald-500'
            : leaveStatus === 'REJECTED'
              ? 'bg-rose-500'
              : 'bg-amber-500';
        const statusLabel =
          leaveStatus === 'APPROVED'
            ? 'Disetujui'
            : leaveStatus === 'REJECTED'
              ? 'Ditolak'
              : 'Menunggu';

        const formattedPeriod =
          selectedLeaveDetail.startDate === selectedLeaveDetail.endDate
            ? formatIndonesianDateLong(selectedLeaveDetail.startDate)
            : `${formatIndonesianDate(selectedLeaveDetail.startDate)} – ${formatIndonesianDate(selectedLeaveDetail.endDate)}`;

        return (
          <div
            className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 ${
              isLeaveModalFullScreen
                ? 'items-center justify-center p-0'
                : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
            }`}
          >
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
              onClick={() => setSelectedLeaveDetail(null)}
            />
            <div
              className={`relative z-10 bg-[#F5F7FB] shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
                isLeaveModalFullScreen
                  ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
                  : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
              }`}
            >
              {/* Top Bar Putih (Status + Kategori di kiri, Expand & Close di kanan) */}
              <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${statusPillClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
                    <span>{statusLabel}</span>
                  </span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${categoryBadgeColors[selectedLeaveDetail.category]}`}>
                    {categoryLabels[selectedLeaveDetail.category] || selectedLeaveDetail.category}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLeaveDetail(null)}
                  className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body Two-Tone (#F5F7FB + Kartu Putih Mengambang) */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className={`${isLeaveModalFullScreen ? 'max-w-2xl mx-auto p-6 sm:p-8' : 'p-4'} space-y-3.5`}>
                  {/* Kartu 1: Profil Pemohon + Periode Izin */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-4">
                    <div
                      className="flex items-center justify-between gap-3 cursor-pointer group"
                      onClick={() => setSimpleProfilePopup({ name: selectedLeaveDetail.userName, avatar: selectedLeaveDetail.userAvatar })}
                      title="Klik untuk melihat foto profil"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {selectedLeaveDetail.userAvatar ? (
                          <img
                            src={selectedLeaveDetail.userAvatar}
                            alt={selectedLeaveDetail.userName}
                            className="w-11 h-11 rounded-2xl object-cover border border-slate-200 shrink-0 group-hover:ring-2 group-hover:ring-blue-200 transition-all"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-2xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#1E3A8A] transition-colors truncate">
                            {selectedLeaveDetail.userName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {selectedLeaveDetail.department || 'Divisi Tim'} · {EMPLOYMENT_TYPE_LABELS[selectedLeaveDetail.employmentType] || selectedLeaveDetail.employmentType || 'Karyawan'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/60 space-y-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Periode Izin</p>
                      <p className="text-xs sm:text-sm font-extrabold text-slate-900">{formattedPeriod}</p>
                    </div>
                  </div>

                  {/* Kartu 2: Alasan Pengajuan (+ Lampiran jika ada) */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-3.5">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Alasan Pengajuan</p>
                      <div className="border-l-2 border-[#1E3A8A]/40 pl-3 py-0.5">
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {selectedLeaveDetail.reason}
                        </p>
                      </div>
                    </div>

                    {selectedLeaveDetail.attachmentName && (
                      <div className="pt-3 border-t border-slate-100 space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Lampiran Dokumen</p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const pdfSource = selectedLeaveDetail.attachmentData;
                            if (pdfSource) {
                              openAttachmentDirectly({
                                url: pdfSource,
                                name: selectedLeaveDetail.attachmentName,
                                type: 'FILE',
                              });
                            }
                          }}
                          className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/50 border border-slate-200/80 hover:border-blue-200 flex items-center justify-between gap-2 text-xs font-bold text-[#1E3A8A] transition-colors cursor-pointer group"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Paperclip className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                            <span className="truncate">{selectedLeaveDetail.attachmentName}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#1E3A8A]/70 group-hover:text-[#1E3A8A] shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer Putih Sticky (Hanya saat status PENDING, tanpa tombol Tutup) */}
              {leaveStatus === 'PENDING' && (
                <div className="px-5 py-3.5 bg-white border-t border-slate-100 grid grid-cols-2 gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const lId = selectedLeaveDetail.id;
                      const uName = selectedLeaveDetail.userName;
                      setSelectedLeaveDetail(null);
                      setRejectDialog({
                        isOpen: true,
                        leaveId: lId,
                        userName: uName,
                        reason: '',
                      });
                    }}
                    className="h-10 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 font-bold text-xs transition-colors cursor-pointer active:scale-95 inline-flex items-center justify-center gap-1.5"
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Tolak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApproveLeave(selectedLeaveDetail.id);
                      setSelectedLeaveDetail(null);
                    }}
                    className="h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-xs active:scale-95 inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Setujui</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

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

      {/* Pop Up Profil Singkat (Nama & Foto Orang) */}
      <SimpleProfileModal
        isOpen={!!simpleProfilePopup}
        onClose={() => setSimpleProfilePopup(null)}
        profile={simpleProfilePopup}
      />

      {/* Modal Pratinjau Berkas, Gambar, dan Foto Presensi */}
      <MediaPreviewModal
        media={mediaPreview}
        onClose={() => setMediaPreview(null)}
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
          setChatTopics((prev) => prev.map((t) => (t.id === updatedTopic.id ? updatedTopic : t)));
        }}
      />

      {/* Modal Edit Status Presensi & Lokasi (Admin) */}
      {editingAttendanceRecord && (
        <EditAttendanceModal
          isOpen={!!editingAttendanceRecord}
          record={editingAttendanceRecord}
          currentUserId={currentUser.id}
          currentUserName={currentUser.name}
          onClose={() => {
            setEditingAttendanceRecord(null);
            if (returnToAttendanceDetailOnClose) {
              setSelectedAttendanceDetail(returnToAttendanceDetailOnClose);
              setReturnToAttendanceDetailOnClose(null);
            }
          }}
          onSave={(updated) => {
            AppStorage.saveAttendanceRecord(updated);
            if (onUpdateAttendanceRecord) {
              onUpdateAttendanceRecord(updated);
            }
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('absenku:attendance_updated', { detail: updated }));
              window.dispatchEvent(new CustomEvent('absenku:leaves_updated'));
            }
            setEditingAttendanceRecord(null);
            if (returnToAttendanceDetailOnClose) {
              setSelectedAttendanceDetail(updated);
              setReturnToAttendanceDetailOnClose(null);
            } else if (selectedAttendanceDetail && selectedAttendanceDetail.id === updated.id) {
              setSelectedAttendanceDetail(updated);
            }
          }}
        />
      )}
    </div>
  );
}
