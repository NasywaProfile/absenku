import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  MessageSquare,
  Link2,
  Trash2,
  Paperclip,
  ArrowRight,
  Calendar,
  Plus,
  ExternalLink,
  Check,
  RotateCcw,
  Globe,
  CheckCircle2,
  ArrowUp,
  AlertCircle,
  Send,
  Clock,
} from 'lucide-react';
import { TaskItem, TaskStatus, TaskAttachment, TaskActivity, User as UserType } from '../../types/index.ts';
import { AppStorage } from '../../lib/storage.ts';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import { uploadHybridFile } from '../../lib/file-uploader.ts';
import { openExternalLink, openAttachmentDirectly, isImageFile } from '../../lib/open-media.ts';
import { isTaskCreatedByUser } from '../../lib/task-sync.ts';
import { MediaPreviewModal, MediaPreviewData } from '../common/MediaPreviewModal.tsx';

interface TaskDetailModalProps {
  task: TaskItem | null;
  onClose: () => void;
  currentUser: UserType;
  users: UserType[];
  onRefresh: () => void;
}

function getLocalTimestampMinute(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function normalizeTimestampMinute(ts?: string): string {
  if (!ts) return '';
  return ts
    .replace('T', ' ')
    .replace(/(\d{2})\.(\d{2})/, '$1:$2')
    .substring(0, 16);
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function sanitizeNoteText(note?: string): string {
  if (!note) return '';
  if (note.trim() === 'Disahkan oleh Admin.' || note.trim() === 'Disahkan oleh Admin') {
    return 'Penugasan Selesai';
  }
  return note;
}

function formatIndonesianDateShort(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const raw = dateStr.includes('T')
      ? dateStr.split('T')[0]
      : dateStr.includes(' ')
      ? dateStr.split(' ')[0]
      : dateStr;
    const parts = raw.split('-');
    let d: Date;
    if (parts.length === 3) {
      d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    } else {
      d = new Date(dateStr);
    }
    if (isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
      .format(d)
      .replace(/[\u202f\u00a0\s]+/g, ' ')
      .trim();
  } catch {
    return dateStr;
  }
}

function formatActivityDateDivider(ts?: string): string {
  if (!ts) return 'Hari ini';
  try {
    const rawDate = ts.includes(' ') ? ts.split(' ')[0] : ts.includes('T') ? ts.split('T')[0] : ts;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (rawDate === today) return 'Hari ini';

    const yesterdayObj = new Date(now);
    yesterdayObj.setDate(yesterdayObj.getDate() - 1);
    const yesterday = `${yesterdayObj.getFullYear()}-${String(yesterdayObj.getMonth() + 1).padStart(2, '0')}-${String(yesterdayObj.getDate()).padStart(2, '0')}`;
    if (rawDate === yesterday) return 'Kemarin';

    const parts = rawDate.split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      }
    }
    return rawDate;
  } catch {
    return 'Hari ini';
  }
}

function extractActivityTime(ts?: string): string {
  if (!ts) return '';
  if (ts.includes(' ')) {
    const parts = ts.split(' ');
    const last = parts[parts.length - 1];
    if (/^\d{1,2}:\d{2}/.test(last)) {
      return last.substring(0, 5);
    }
  }
  if (ts.includes('T')) {
    const timePart = ts.split('T')[1];
    if (timePart) return timePart.substring(0, 5);
  }
  const match = ts.match(/(\d{1,2}:\d{2})/);
  if (match) return match[1];
  return ts;
}

function isDueDateOverdue(dueDate?: string, status?: TaskStatus): boolean {
  if (!dueDate || status === 'DONE' || status === 'REVIEWED') return false;
  const raw = dueDate.includes('T')
    ? dueDate.split('T')[0]
    : dueDate.includes(' ')
    ? dueDate.split(' ')[0]
    : dueDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return raw < today;
}

function getAttachmentBadge(att: TaskAttachment): { label: string; cls: string } {
  if (att.type === 'LINK') {
    return { label: 'LINK', cls: 'bg-blue-50 text-[#1E3A8A]' };
  }
  const lower = (att.name || '').toLowerCase();
  if (lower.endsWith('.pdf')) return { label: 'PDF', cls: 'bg-rose-50 text-rose-600' };
  if (/\.(png|jpe?g|gif|webp|svg)$/.test(lower)) return { label: 'IMG', cls: 'bg-emerald-50 text-emerald-700' };
  if (/\.(zip|rar|7z)$/.test(lower)) return { label: 'ZIP', cls: 'bg-amber-50 text-amber-700' };
  if (/\.(xlsx?|csv)$/.test(lower)) return { label: 'XLS', cls: 'bg-emerald-50 text-emerald-700' };
  if (/\.(docx?|txt)$/.test(lower)) return { label: 'DOC', cls: 'bg-sky-50 text-sky-700' };
  return { label: 'FILE', cls: 'bg-slate-100 text-slate-600' };
}

function getTaskActivities(task: TaskItem, users: UserType[]): TaskActivity[] {
  const list: TaskActivity[] = Array.isArray(task.activities) ? [...task.activities] : [];

  const adminUser = users.find((u) => u.id === task.createdBy || u.role === 'ADMIN') || {
    id: task.createdBy || 'admin',
    name: 'Administrator',
    role: 'ADMIN' as const,
    avatar: '',
  };
  const empUser = users.find((u) => u.id === task.assignedTo) || {
    id: task.assignedTo || 'employee',
    name: task.assignedName || 'Karyawan',
    role: 'EMPLOYEE' as const,
    avatar: task.assignedAvatar,
  };

  if (task.submissionNotes) {
    const hasSub = list.some(
      (a) => a.type === 'SUBMITTED' || (a.notes && a.notes.trim() === task.submissionNotes?.trim())
    );
    if (!hasSub) {
      const empAtts = (task.attachments || []).filter(
        (a) => a.uploadedBy !== task.createdBy && a.stage !== 'TODO'
      );
      list.push({
        id: `act-sub-${task.id}`,
        type: 'SUBMITTED',
        userId: empUser.id,
        userName: empUser.name,
        userAvatar: empUser.avatar,
        userRole: 'EMPLOYEE',
        timestamp: task.updatedAt ? `${task.updatedAt} 16:30` : `${task.createdAt || 'Hari ini'} 16:30`,
        notes: task.submissionNotes,
        attachments: empAtts,
      });
    }
  }

  if (task.reviewNotes) {
    const isApproved = task.status === 'REVIEWED';
    const hasRev = list.some(
      (a) =>
        a.type === 'REVISION_REQUESTED' ||
        a.type === 'APPROVED' ||
        (a.notes && a.notes.trim() === task.reviewNotes?.trim())
    );
    if (!hasRev) {
      list.push({
        id: isApproved ? `act-app-${task.id}` : `act-rev-${task.id}`,
        type: isApproved ? 'APPROVED' : 'REVISION_REQUESTED',
        userId: adminUser.id,
        userName: adminUser.name,
        userAvatar: adminUser.avatar,
        userRole: 'ADMIN',
        timestamp: task.updatedAt ? `${task.updatedAt} 17:15` : `${task.createdAt || 'Hari ini'} 17:15`,
        notes: task.reviewNotes,
        attachments: [],
      });
    }
  }

  const cleaned = list.filter((act) => {
    if (act.type === 'CREATED') return false;
    if (act.id?.startsWith('act-init-')) return false;
    if (act.id?.startsWith('act-ack-')) return false;
    return true;
  });

  return cleaned.map((act) => ({
    ...act,
    notes: sanitizeNoteText(act.notes),
  }));
}

export function TaskDetailModal({
  task,
  onClose,
  currentUser,
  users,
  onRefresh,
}: TaskDetailModalProps) {
  if (!task) return null;

  const [activeTask, setActiveTask] = useState<TaskItem>(task);
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Diskusi input state
  const [commentText, setCommentText] = useState('');
  const [commentAttachments, setCommentAttachments] = useState<TaskAttachment[]>([]);
  const [showCommentAddLink, setShowCommentAddLink] = useState(false);
  const [commentLinkTitle, setCommentLinkTitle] = useState('');
  const [commentLinkUrl, setCommentLinkUrl] = useState('');

  // Tugas Anda (direct upload / link) state
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showDirectAddLink, setShowDirectAddLink] = useState(false);
  const [directLinkTitle, setDirectLinkTitle] = useState('');
  const [directLinkUrl, setDirectLinkUrl] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [taskUploadError, setTaskUploadError] = useState<string | null>(null);

  // PIC revision note & attachments inline prompt
  const [showRevisionBox, setShowRevisionBox] = useState(false);
  const [revisionNote, setRevisionNote] = useState('');
  const [revisionAttachments, setRevisionAttachments] = useState<TaskAttachment[]>([]);
  const [showRevisionAddLink, setShowRevisionAddLink] = useState(false);
  const [revisionLinkTitle, setRevisionLinkTitle] = useState('');
  const [revisionLinkUrl, setRevisionLinkUrl] = useState('');
  const [isUploadingRevisionFile, setIsUploadingRevisionFile] = useState(false);

  const [taskToDelete, setTaskToDelete] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MediaPreviewData | null>(null);

  const directFileInputRef = useRef<HTMLInputElement>(null);
  const revisionFileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveTask(task);
    setIsFullScreen(false);
    setShowAddMenu(false);
    setShowDirectAddLink(false);
    setShowRevisionBox(false);
    setRevisionNote('');
    setRevisionAttachments([]);
    setShowRevisionAddLink(false);
    setRevisionLinkTitle('');
    setRevisionLinkUrl('');
  }, [task]);

  const handleModalClose = () => {
    setIsFullScreen(false);
    onClose();
  };

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdmin = currentUser.role === 'ADMIN' || isSuperAdmin;
  const userRole = currentUser.role;

  const refreshCurrentTask = (taskId: string) => {
    onRefresh();
    const updated = AppStorage.getTasks().find((t) => t.id === taskId);
    if (updated) {
      setActiveTask(updated);
    }
  };

  // Lampiran dari pemberi tugas (brief / referensi awal penugasan)
  const giverAttachments: TaskAttachment[] = useMemo(() => {
    if (!Array.isArray(activeTask.attachments)) return [];
    return activeTask.attachments.filter(
      (att) => att.stage === 'TODO' || (!att.stage && Boolean(activeTask.createdBy) && att.uploadedBy === activeTask.createdBy)
    );
  }, [activeTask.attachments, activeTask.createdBy]);

  // Lampiran hasil pengerjaan dari pelaksana (tampil di kartu "Tugas Anda")
  const taskWorkAttachments: TaskAttachment[] = useMemo(() => {
    if (!Array.isArray(activeTask.attachments)) return [];
    const giverIds = new Set(giverAttachments.map((a) => a.id));
    return activeTask.attachments.filter((att) => !giverIds.has(att.id));
  }, [activeTask.attachments, giverAttachments]);

  const handleUpdateStatus = (
    targetStatus: TaskStatus,
    notes?: { submissionNotes?: string; reviewNotes?: string; newAttachments?: TaskAttachment[] }
  ) => {
    AppStorage.updateTaskStatus(activeTask.id, targetStatus, {
      ...notes,
      activityUser: {
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        role: userRole,
        avatar: currentUser.avatar,
      },
    });
    refreshCurrentTask(activeTask.id);
  };

  // Unggah berkas langsung ke kartu "Tugas Anda"
  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setTaskUploadError(null);
    setIsUploadingFile(true);
    setShowAddMenu(false);

    const newItems: TaskAttachment[] = [];
    for (const file of Array.from(files)) {
      try {
        const uploadRes = await uploadHybridFile(file, { folder: 'absenku/tasks' });
        newItems.push({
          id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: uploadRes.name,
          type: 'FILE',
          url: uploadRes.url,
          fileType: uploadRes.type,
          fileSize: formatBytes(uploadRes.size),
          uploadedBy: currentUser.id,
          uploadedByName: currentUser.name,
          uploadedAt: getLocalTimestampMinute(),
          stage: 'DONE',
        });
      } catch (err: any) {
        setTaskUploadError(err.message || 'Gagal mengunggah berkas.');
        setTimeout(() => setTaskUploadError(null), 4000);
      }
    }

    if (newItems.length > 0) {
      const updatedAttachments = [...(activeTask.attachments || []), ...newItems];
      AppStorage.updateTask(activeTask.id, { attachments: updatedAttachments });
      refreshCurrentTask(activeTask.id);
    }
    setIsUploadingFile(false);
    e.target.value = '';
  };

  // Tambah tautan langsung ke kartu "Tugas Anda"
  const handleDirectAddLink = () => {
    if (!directLinkUrl.trim()) return;
    let formattedUrl = directLinkUrl.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const newAtt: TaskAttachment = {
      id: `att-link-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: directLinkTitle.trim() || directLinkUrl.trim(),
      type: 'LINK',
      url: formattedUrl,
      uploadedBy: currentUser.id,
      uploadedByName: currentUser.name,
      uploadedAt: getLocalTimestampMinute(),
      stage: 'DONE',
    };

    const updatedAttachments = [...(activeTask.attachments || []), newAtt];
    AppStorage.updateTask(activeTask.id, { attachments: updatedAttachments });
    refreshCurrentTask(activeTask.id);

    setDirectLinkTitle('');
    setDirectLinkUrl('');
    setShowDirectAddLink(false);
  };

  const handleRemoveTaskAttachment = (attId?: string) => {
    if (!attId) return;
    const updatedAttachments = (activeTask.attachments || []).filter((a) => a.id !== attId);
    AppStorage.updateTask(activeTask.id, { attachments: updatedAttachments });
    refreshCurrentTask(activeTask.id);
  };

  // Unggah lampiran di bar komentar diskusi
  const handleCommentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setTaskUploadError(null);
    setIsUploadingFile(true);

    for (const file of Array.from(files)) {
      try {
        const uploadRes = await uploadHybridFile(file, { folder: 'absenku/tasks' });
        const newAtt: TaskAttachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: uploadRes.name,
          type: 'FILE',
          url: uploadRes.url,
          fileType: uploadRes.type,
          fileSize: formatBytes(uploadRes.size),
          uploadedBy: currentUser.id,
          uploadedByName: currentUser.name,
          uploadedAt: getLocalTimestampMinute(),
          stage: 'DONE',
        };
        setCommentAttachments((prev) => [...prev, newAtt]);
      } catch (err: any) {
        setTaskUploadError(err.message || 'Gagal mengunggah berkas.');
        setTimeout(() => setTaskUploadError(null), 4000);
      }
    }
    setIsUploadingFile(false);
    e.target.value = '';
  };

  const handleAddCommentLink = () => {
    if (!commentLinkUrl.trim()) return;
    let formattedUrl = commentLinkUrl.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const newAtt: TaskAttachment = {
      id: `att-link-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: commentLinkTitle.trim() || commentLinkUrl.trim(),
      type: 'LINK',
      url: formattedUrl,
      uploadedBy: currentUser.id,
      uploadedByName: currentUser.name,
      uploadedAt: getLocalTimestampMinute(),
      stage: 'DONE',
    };

    setCommentAttachments((prev) => [...prev, newAtt]);
    setCommentLinkTitle('');
    setCommentLinkUrl('');
    setShowCommentAddLink(false);
  };

  const handleSendComment = () => {
    if (!commentText.trim() && commentAttachments.length === 0) return;

    const activity: TaskActivity = {
      id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: 'COMMENT_ADDED',
      userId: currentUser.id,
      userName: currentUser.name,
      userAvatar: currentUser.avatar,
      userRole: userRole,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
      notes: commentText.trim(),
      attachments: commentAttachments,
    };
    AppStorage.addTaskActivity(activeTask.id, activity);
    refreshCurrentTask(activeTask.id);

    setCommentText('');
    setCommentAttachments([]);
    setShowCommentAddLink(false);
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleStartTask = () => {
    handleUpdateStatus('IN_PROGRESS');
  };

  const handleSubmitTaskWork = () => {
    handleUpdateStatus('DONE', {
      submissionNotes: '',
    });
  };

  const handleApproveTask = () => {
    handleUpdateStatus('REVIEWED', {
      reviewNotes: '',
    });
  };

  const handleRevisionFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setTaskUploadError(null);
    setIsUploadingRevisionFile(true);

    for (const file of Array.from(files)) {
      try {
        const uploadRes = await uploadHybridFile(file, { folder: 'absenku/tasks' });
        const newAtt: TaskAttachment = {
          id: `att-rev-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: uploadRes.name,
          type: 'FILE',
          url: uploadRes.url,
          fileType: uploadRes.type,
          fileSize: formatBytes(uploadRes.size),
          uploadedBy: currentUser.id,
          uploadedByName: currentUser.name,
          uploadedAt: getLocalTimestampMinute(),
          stage: 'REVIEWED',
        };
        setRevisionAttachments((prev) => [...prev, newAtt]);
      } catch (err: any) {
        setTaskUploadError(err.message || 'Gagal mengunggah berkas revisi.');
        setTimeout(() => setTaskUploadError(null), 4000);
      }
    }
    setIsUploadingRevisionFile(false);
    e.target.value = '';
  };

  const handleAddRevisionLink = () => {
    if (!revisionLinkUrl.trim()) return;
    let formattedUrl = revisionLinkUrl.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const newAtt: TaskAttachment = {
      id: `att-rev-link-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: revisionLinkTitle.trim() || revisionLinkUrl.trim(),
      type: 'LINK',
      url: formattedUrl,
      uploadedBy: currentUser.id,
      uploadedByName: currentUser.name,
      uploadedAt: getLocalTimestampMinute(),
      stage: 'REVIEWED',
    };

    setRevisionAttachments((prev) => [...prev, newAtt]);
    setRevisionLinkTitle('');
    setRevisionLinkUrl('');
    setShowRevisionAddLink(false);
  };

  const handleRemoveRevisionAttachment = (attId?: string) => {
    if (!attId) return;
    setRevisionAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const handleRequestRevision = () => {
    handleUpdateStatus('IN_PROGRESS', {
      reviewNotes: revisionNote.trim(),
      newAttachments: revisionAttachments,
    });
    setRevisionNote('');
    setRevisionAttachments([]);
    setShowRevisionAddLink(false);
    setRevisionLinkTitle('');
    setRevisionLinkUrl('');
    setShowRevisionBox(false);
  };

  const executeDeleteTask = (taskId: string) => {
    AppStorage.deleteTask(taskId);
    onRefresh();
    onClose();
  };

  const handleDeleteActivity = (actId: string) => {
    const targetAct = activities.find((a) => a.id === actId);
    if (targetAct && targetAct.userId !== currentUser.id) return;
    AppStorage.deleteTaskActivity(activeTask.id, actId);
    refreshCurrentTask(activeTask.id);
  };

  const shortDueDate = formatIndonesianDateShort(activeTask.dueDate);
  const overdue = isDueDateOverdue(activeTask.dueDate, activeTask.status);

  const isPICActive = isSuperAdmin || isTaskCreatedByUser(activeTask, currentUser);
  const isMyTaskActive =
    activeTask.assignedTo === currentUser.id ||
    (Boolean(currentUser.email) && activeTask.assignedTo === currentUser.email) ||
    Boolean(
      activeTask.assignees?.some(
        (a) =>
          a.id === currentUser.id ||
          (currentUser.email && a.id === currentUser.email) ||
          (currentUser.name &&
            a.name?.toLowerCase().trim() === currentUser.name.toLowerCase().trim())
      )
    ) ||
    (Boolean(currentUser.name) &&
      activeTask.assignedName?.toLowerCase().trim() ===
        currentUser.name.toLowerCase().trim());
  // Super Admin hanya berperan sebagai pemberi tugas & peninjau, bukan pelaksana "Tugas Anda"
  const isTaskExecutor = !isSuperAdmin && isMyTaskActive;
  // Icon sampah hanya tampil saat status tugas sudah Selesai (REVIEWED)
  const canDeleteActive = activeTask.status === 'REVIEWED' && (isPICActive || isMyTaskActive);
  const canUploadWork =
    activeTask.status !== 'DONE' && activeTask.status !== 'REVIEWED' && isTaskExecutor;

  const activities = getTaskActivities(activeTask, users);
  // Diskusi Tugas murni hanya pesan chat yang diketik manual (bukan log status / hasil pengumpulan)
  const discussionMessages = activities.filter((a) => a.type === 'COMMENT_ADDED');
  const latestRevisionActivity = activities
    .slice()
    .reverse()
    .find((a) => a.type === 'REVISION_REQUESTED');
  const latestRevisionNote = activeTask.reviewNotes || latestRevisionActivity?.notes || '';
  const latestRevisionAttachments: TaskAttachment[] = latestRevisionActivity?.attachments || [];
  const latestRevisionTimestamp = latestRevisionActivity?.timestamp || '';
  const isRevisedInProgress =
    activeTask.status === 'IN_PROGRESS' &&
    (Boolean(latestRevisionActivity) || Boolean(latestRevisionNote) || latestRevisionAttachments.length > 0);

  const openAttachmentWithPreview = (att: TaskAttachment) => {
    if (att.type === 'LINK') {
      openExternalLink(att.url);
      return;
    }
    const isImg = isImageFile(att.url, att.fileType) || isImageFile(att.name, att.fileType);
    if (isImg && att.url) {
      setPreviewMedia({
        name: att.name,
        url: att.url,
        type: att.type,
        fileType: att.fileType,
        fileSize: att.fileSize,
      });
      return;
    }
    openAttachmentDirectly(att);
  };

  // Status badge meta (konsisten dengan Papan Tugas)
  const statusMeta = useMemo(() => {
    switch (activeTask.status) {
      case 'REVIEWED':
        return {
          label: 'Selesai',
          pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
          dot: 'bg-emerald-500',
        };
      case 'DONE':
        return {
          label: 'Tinjauan Tugas',
          pill: 'bg-amber-50 text-amber-700 border-amber-200/80',
          dot: 'bg-amber-500',
        };
      case 'IN_PROGRESS':
        return {
          label: 'Dalam Proses',
          pill: 'bg-sky-50 text-sky-700 border-sky-200/80',
          dot: 'bg-sky-500',
        };
      default:
        return {
          label: 'Penugasan',
          pill: 'bg-slate-100 text-slate-700 border-slate-200/80',
          dot: 'bg-slate-400',
        };
    }
  }, [activeTask.status]);

  // Priority badge meta (Bahasa Indonesia)
  const priorityMeta = useMemo(() => {
    switch (activeTask.priority) {
      case 'URGENT':
        return { label: 'Mendesak', pill: 'bg-rose-50 text-rose-700 border-rose-200/80' };
      case 'HIGH':
        return { label: 'Tinggi', pill: 'bg-amber-50 text-amber-700 border-amber-200/80' };
      case 'MEDIUM':
        return { label: 'Sedang', pill: 'bg-blue-50 text-[#1E3A8A] border-blue-200/80' };
      default:
        return { label: 'Rendah', pill: 'bg-slate-100 text-slate-600 border-slate-200/80' };
    }
  }, [activeTask.priority]);

  // Lampiran dari Pemberi Tugas (Opsi C: lebar penuh di dalam kartu Detail)
  const renderGiverAttachments = () => {
    if (giverAttachments.length === 0) return null;
    return (
      <div className="pt-3 border-t border-slate-100 space-y-2">
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          Lampiran Pemberi Tugas
        </p>
        <div className="space-y-2">
          {giverAttachments.map((att) => {
            const isLink = att.type === 'LINK';
            const badge = getAttachmentBadge(att);
            return (
              <button
                key={att.id}
                type="button"
                onClick={() => (isLink ? openExternalLink(att.url) : openAttachmentDirectly(att))}
                className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200/80 text-left transition-colors group cursor-pointer"
                title={`Buka ${att.name}`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800 truncate group-hover:text-[#1E3A8A] transition-colors">
                      {att.name}
                    </p>
                    {att.fileSize && (
                      <p className="text-[10px] text-slate-400">{att.fileSize}</p>
                    )}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] shrink-0">
                  <span className="hidden sm:inline">Buka</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Kartu "Tugas Anda" (Pelaksana) / "Hasil Pengumpulan" (Pemberi Tugas / Super Admin saat ada pengumpulan atau tinjauan)
  const renderTugasAndaCard = (isFull = false) => {
    const hasReviewOrSubmission =
      activeTask.status === 'DONE' ||
      activeTask.status === 'REVIEWED' ||
      taskWorkAttachments.length > 0 ||
      isRevisedInProgress;

    // Untuk Super Admin / pemberi tugas yang bukan pelaksana: tidak tampilkan kartu "Tugas Anda"
    if (!isTaskExecutor && !hasReviewOrSubmission) {
      return null;
    }

    const showActionRow =
      canUploadWork ||
      (isTaskExecutor && (activeTask.status === 'TODO' || activeTask.status === 'IN_PROGRESS')) ||
      (activeTask.status === 'DONE' && ((isPICActive && !showRevisionBox) || (!isPICActive && isTaskExecutor))) ||
      activeTask.status === 'REVIEWED';

    return (
      <div
        className={`bg-white rounded-2xl border border-slate-200/80 shadow-[0_4px_18px_-4px_rgba(15,23,42,0.07)] ${
          isFull ? 'p-5 sm:p-6 space-y-4' : 'p-4 sm:p-5 space-y-3.5'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-slate-900">
            {isTaskExecutor ? 'Tugas Anda' : 'Hasil Pengumpulan'}
          </h4>
          <span className="text-xs text-slate-400 font-medium">
            {taskWorkAttachments.length > 0
              ? `${taskWorkAttachments.length} lampiran`
              : isTaskExecutor
              ? 'Belum ada lampiran'
              : 'Belum ada lampiran staf'}
          </span>
        </div>

        {/* Catatan & Lampiran Revisi PIC (tampil halus jika tugas sedang diminta revisi) */}
        {isRevisedInProgress && (latestRevisionNote || latestRevisionAttachments.length > 0) && (
          <div className="border-l-2 border-rose-400 pl-3 py-0.5 space-y-1.5">
            <p className="text-[11px] font-bold text-rose-600">Catatan Revisi</p>
            {latestRevisionNote && (
              <p className="text-xs text-slate-600 leading-relaxed">"{latestRevisionNote}"</p>
            )}
            {latestRevisionAttachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {latestRevisionAttachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => openAttachmentWithPreview(att)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-[11px] font-semibold text-rose-700 transition cursor-pointer max-w-full"
                    title={`Buka ${att.name}`}
                  >
                    {att.type === 'LINK' ? (
                      <Link2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <Paperclip className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate max-w-[180px]">{att.name}</span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-75" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Daftar Lampiran — Opsi 3 Timeline Versi Vertikal saat ada riwayat revisi */}
        {taskWorkAttachments.length > 0 && (() => {
          const revNorm = normalizeTimestampMinute(latestRevisionTimestamp);

          const revisedNewAttachments = revNorm
            ? taskWorkAttachments.filter((att) => {
                if (!att.uploadedAt) return true;
                return normalizeTimestampMinute(att.uploadedAt) >= revNorm;
              })
            : [];

          const previousAttachments = revNorm
            ? taskWorkAttachments.filter((att) => {
                if (!att.uploadedAt) return false;
                return normalizeTimestampMinute(att.uploadedAt) < revNorm;
              })
            : [];

          const renderAttachmentRow = (att: TaskAttachment, variant: 'latest' | 'previous' | 'normal') => {
            const isLink = att.type === 'LINK';
            const isImg =
              !isLink &&
              Boolean(att.url) &&
              (isImageFile(att.url, att.fileType) || isImageFile(att.name, att.fileType));
            const badge = getAttachmentBadge(att);
            const canRemoveAtt =
              isTaskExecutor &&
              activeTask.status !== 'REVIEWED' &&
              att.uploadedBy === currentUser.id;
            const uploadedDateShort = att.uploadedAt
              ? `${formatIndonesianDateShort(att.uploadedAt)} · ${extractActivityTime(att.uploadedAt)}`
              : '';

            const containerCls =
              variant === 'latest'
                ? 'flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-blue-50/40 border border-[#1E3A8A]/25 hover:border-[#1E3A8A]/50 transition-colors group'
                : variant === 'previous'
                ? 'flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/60 opacity-75 hover:opacity-100 transition-all group'
                : 'flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 hover:border-slate-300 transition-colors group';

            const badgeCls =
              variant === 'previous'
                ? 'bg-slate-200/80 text-slate-500'
                : badge.cls;

            const titleCls =
              variant === 'latest'
                ? 'text-xs font-bold text-slate-900 truncate group-hover:text-[#1E3A8A] transition-colors'
                : variant === 'previous'
                ? 'text-xs font-medium text-slate-600 truncate group-hover:text-slate-900 transition-colors'
                : 'text-xs font-semibold text-slate-800 truncate group-hover:text-[#1E3A8A] transition-colors';

            return (
              <div key={att.id} className={containerCls}>
                <button
                  type="button"
                  onClick={() => openAttachmentWithPreview(att)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  title={`Pratinjau ${att.name}`}
                >
                  {isImg ? (
                    <img
                      src={att.url}
                      alt={att.name}
                      className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                    />
                  ) : (
                    <span className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 ${badgeCls}`}>
                      {badge.label}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={titleCls}>{att.name}</p>
                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                      {variant === 'normal'
                        ? [att.fileSize, uploadedDateShort].filter(Boolean).join(' · ') || (isLink ? 'Tautan' : 'Berkas')
                        : att.fileSize || (isLink ? 'Tautan' : 'Berkas')}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openAttachmentWithPreview(att)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      variant === 'latest'
                        ? 'text-[#1E3A8A] hover:bg-blue-100/70'
                        : 'text-slate-400 hover:text-[#1E3A8A] hover:bg-slate-100'
                    }`}
                    title="Pratinjau / Buka"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  {canRemoveAtt && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTaskAttachment(att.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Hapus lampiran"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          };

          if (revNorm && (revisedNewAttachments.length > 0 || previousAttachments.length > 0)) {
            const latestTs = revisedNewAttachments[revisedNewAttachments.length - 1]?.uploadedAt;
            const prevTs = previousAttachments[previousAttachments.length - 1]?.uploadedAt;

            return (
              <div className="relative pl-6 space-y-4">
                {/* Garis vertikal timeline eksplisit */}
                <div
                  aria-hidden="true"
                  className="absolute left-[6px] top-2.5 bottom-3 w-[2px] bg-slate-200 rounded-full"
                />

                {/* Node Atas: Revisi Terbaru */}
                {revisedNewAttachments.length > 0 && (
                  <div className="relative space-y-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#1E3A8A] ring-4 ring-blue-50 absolute -left-[24px] top-0.5 z-10" />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-extrabold text-[#1E3A8A]">Revisi Terbaru</span>
                      {latestTs && (
                        <span className="text-[10px] text-slate-400">
                          · {formatIndonesianDateShort(latestTs)}, {extractActivityTime(latestTs)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {revisedNewAttachments.map((att) => renderAttachmentRow(att, 'latest'))}
                    </div>
                  </div>
                )}

                {/* Node Bawah: Pengumpulan Sebelumnya */}
                {previousAttachments.length > 0 && (
                  <div className="relative space-y-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 ring-4 ring-white absolute -left-[22px] top-1 z-10" />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-slate-400">Sebelumnya</span>
                      {prevTs && (
                        <span className="text-[10px] text-slate-400">
                          · {formatIndonesianDateShort(prevTs)}, {extractActivityTime(prevTs)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {previousAttachments.map((att) => renderAttachmentRow(att, 'previous'))}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          return (
            <div className="space-y-2">
              {taskWorkAttachments.map((att) => renderAttachmentRow(att, 'normal'))}
            </div>
          );
        })()}

      {/* Inline Form Tambah Tautan */}
      {showDirectAddLink && (
        <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2 animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
              Tambah Tautan
            </span>
            <button
              type="button"
              onClick={() => setShowDirectAddLink(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            placeholder="Judul tautan (opsional)"
            value={directLinkTitle}
            onChange={(e) => setDirectLinkTitle(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:bg-white focus:border-[#1E3A8A] text-slate-800"
          />
          <input
            type="url"
            placeholder="https://drive.google.com/..."
            value={directLinkUrl}
            onChange={(e) => setDirectLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleDirectAddLink();
              }
            }}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:bg-white focus:border-[#1E3A8A] text-slate-800"
          />
          <div className="flex justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setShowDirectAddLink(false)}
              className="px-3 py-1 rounded-full text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDirectAddLink}
              disabled={!directLinkUrl.trim()}
              className="px-3.5 py-1 rounded-full bg-[#1E3A8A] hover:bg-[#172E6E] disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </div>
      )}

      {/* Inline Form Catatan Revisi (PIC saat status DONE — menggantikan tombol ACC & Revisi agar tidak dobel) */}
      {showRevisionBox && isPICActive && activeTask.status === 'DONE' && (
        <div className="p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-2xl space-y-2.5 animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800">
              Catatan Revisi <span className="font-normal text-slate-400">(Opsional)</span>
            </p>
            <div className="flex items-center gap-1.5">
              <input
                ref={revisionFileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleRevisionFileUpload}
              />
              <button
                type="button"
                disabled={isUploadingRevisionFile}
                onClick={() => revisionFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600 hover:text-[#1E3A8A] disabled:opacity-50 transition cursor-pointer"
                title="Lampirkan berkas revisi"
              >
                <Paperclip className="w-3 h-3" />
                <span>{isUploadingRevisionFile ? 'Mengunggah...' : 'Berkas'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRevisionAddLink((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
                  showRevisionAddLink
                    ? 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
                    : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-[#1E3A8A]'
                }`}
                title="Tambahkan tautan referensi revisi"
              >
                <Link2 className="w-3 h-3" />
                <span>Tautan</span>
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            value={revisionNote}
            onChange={(e) => setRevisionNote(e.target.value)}
            placeholder="Tulis bagian yang perlu diperbaiki..."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-rose-400 resize-none"
          />

          {/* Inline Input Tautan Revisi */}
          {showRevisionAddLink && (
            <div className="p-2.5 bg-white border border-slate-200 rounded-xl space-y-2 animate-in fade-in duration-150">
              <input
                type="text"
                placeholder="Judul tautan (opsional)"
                value={revisionLinkTitle}
                onChange={(e) => setRevisionLinkTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:bg-white focus:border-[#1E3A8A] text-slate-800"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  placeholder="https://figma.com/... atau https://drive.google.com/..."
                  value={revisionLinkUrl}
                  onChange={(e) => setRevisionLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddRevisionLink();
                    }
                  }}
                  className="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:bg-white focus:border-[#1E3A8A] text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddRevisionLink}
                  disabled={!revisionLinkUrl.trim()}
                  className="px-3 py-1.5 rounded-full bg-[#1E3A8A] hover:bg-[#172E6E] disabled:opacity-40 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                >
                  Tambah
                </button>
              </div>
            </div>
          )}

          {/* Daftar Lampiran Revisi yang akan dikirim */}
          {revisionAttachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {revisionAttachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 max-w-full"
                >
                  {att.type === 'LINK' ? (
                    <Link2 className="w-3 h-3 text-[#1E3A8A] shrink-0" />
                  ) : (
                    <Paperclip className="w-3 h-3 text-[#1E3A8A] shrink-0" />
                  )}
                  <span className="truncate max-w-[160px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveRevisionAttachment(att.id)}
                    className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                    title="Hapus lampiran"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setShowRevisionBox(false);
                setRevisionNote('');
                setRevisionAttachments([]);
                setShowRevisionAddLink(false);
                setRevisionLinkTitle('');
                setRevisionLinkUrl('');
              }}
              className="h-9 px-4 rounded-full bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-600 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isUploadingRevisionFile}
              onClick={handleRequestRevision}
              className="h-9 px-4 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Kirim Revisi</span>
            </button>
          </div>
        </div>
      )}

      {/* Error upload */}
      {taskUploadError && (
        <div className="flex items-center gap-2 px-3 py-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
          <span className="font-medium">{taskUploadError}</span>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={directFileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleDirectFileUpload}
      />

        {/* Baris Tombol Aksi */}
        {showActionRow && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            {canUploadWork && (
              <div className="relative w-full sm:flex-1">
                <button
                  type="button"
                  disabled={isUploadingFile}
                  onClick={() => setShowAddMenu((prev) => !prev)}
                  className="w-full h-10 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-bold text-[#1E3A8A] transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>{isUploadingFile ? 'Mengunggah...' : 'Tambah Lampiran'}</span>
                </button>

                {showAddMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setShowAddMenu(false)}
                    />
                    <div className="absolute left-0 right-0 sm:right-auto sm:w-56 top-full mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl p-1.5 z-30 animate-in fade-in zoom-in-95 duration-150">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddMenu(false);
                          directFileInputRef.current?.click();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                        <span>Unggah Berkas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddMenu(false);
                          setShowDirectAddLink(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>Tambah Tautan</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Primary CTA berdasarkan Status & Peran */}
            {activeTask.status === 'TODO' && isTaskExecutor && (
              <button
                type="button"
                onClick={handleStartTask}
                className="w-full sm:flex-1 h-10 px-4 rounded-full bg-[#1E3A8A] hover:bg-[#172E6E] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>Mulai Mengerjakan</span>
              </button>
            )}

            {activeTask.status === 'IN_PROGRESS' && isTaskExecutor && (
              <button
                type="button"
                onClick={handleSubmitTaskWork}
                className={`w-full sm:flex-1 h-10 px-4 rounded-full text-white text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  isRevisedInProgress
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#1E3A8A] hover:bg-[#172E6E]'
                }`}
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>{isRevisedInProgress ? 'Kirim Revisi' : 'Kirim Tugas'}</span>
              </button>
            )}

            {activeTask.status === 'DONE' && isPICActive && !showRevisionBox && (
              <div className="w-full sm:flex-1 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleApproveTask}
                  className="flex-1 h-10 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>ACC</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRevisionBox(true)}
                  className="flex-1 h-10 px-4 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Revisi</span>
                </button>
              </div>
            )}

            {activeTask.status === 'DONE' && !isPICActive && isTaskExecutor && (
              <div className="w-full sm:flex-1 h-10 px-4 rounded-full bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Menunggu Tinjauan</span>
              </div>
            )}

            {activeTask.status === 'REVIEWED' && (
              <div className="w-full sm:flex-1 h-10 flex items-center justify-center gap-1.5 px-4 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Tugas Selesai</span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Diskusi Tugas (Opsi C: Bubble Chat bersih — slate-100 rekan, navy #1E3A8A sendiri)
  const renderDiskusiSection = (showHeader = true) => (
    <div className="space-y-3.5">
      {showHeader && (
        <div className="flex items-center justify-between">
          <p className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
            <span>Diskusi Tugas ({discussionMessages.length})</span>
          </p>
        </div>
      )}

      {discussionMessages.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-xs text-slate-400">
            Belum ada pesan diskusi untuk tugas ini.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {(() => {
            let lastDateKey = '';
            return discussionMessages.map((act, index) => {
              const isMe = act.userId === currentUser.id;
              const dateKey = formatActivityDateDivider(act.timestamp);
              const showDateDivider = dateKey !== lastDateKey;
              if (showDateDivider) lastDateKey = dateKey;
              const timeOnly = extractActivityTime(act.timestamp) || act.timestamp;

              return (
                <React.Fragment key={act.id || index}>
                  {showDateDivider && (
                    <div className="flex items-center gap-3 py-1 select-none">
                      <div className="h-px bg-slate-100 flex-1" />
                      <span className="text-[10px] font-semibold text-slate-400">{dateKey}</span>
                      <div className="h-px bg-slate-100 flex-1" />
                    </div>
                  )}

                  {isMe ? (
                    <div className="flex flex-col items-end group">
                      <div className="flex items-end gap-1.5 max-w-[85%]">
                        <button
                          type="button"
                          onClick={() => handleDeleteActivity(act.id)}
                          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer mb-1 shrink-0"
                          title="Hapus pesan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="bg-[#1E3A8A] text-white rounded-2xl rounded-br-md px-3.5 py-2.5 shadow-2xs min-w-0">
                          {act.notes && (
                            <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                              {act.notes}
                            </p>
                          )}
                          {act.attachments && act.attachments.length > 0 && (
                            <div className={`${act.notes ? 'mt-2' : ''} flex flex-wrap gap-1.5`}>
                              {act.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() =>
                                    att.type === 'LINK'
                                      ? openExternalLink(att.url)
                                      : openAttachmentDirectly(att)
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded-xl text-[11px] font-semibold text-white transition cursor-pointer"
                                  title={`Buka ${att.name}`}
                                >
                                  {att.type === 'LINK' ? (
                                    <Globe className="w-3 h-3" />
                                  ) : (
                                    <Paperclip className="w-3 h-3" />
                                  )}
                                  <span className="truncate max-w-[150px]">{att.name}</span>
                                  <ExternalLink className="w-2.5 h-2.5 opacity-80" />
                                </button>
                              ))}
                            </div>
                          )}
                          <p className="text-[10px] text-blue-200 mt-1 text-right">{timeOnly}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-end gap-2 max-w-[85%]">
                      <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold bg-slate-200 text-slate-700">
                        {act.userAvatar ? (
                          <img
                            src={act.userAvatar}
                            alt={act.userName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (act.userName || 'U').substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="bg-slate-100 rounded-2xl rounded-bl-md px-3.5 py-2.5 min-w-0">
                        <p className="text-[11px] font-bold text-slate-600 mb-0.5 truncate">
                          {act.userName || 'Pengguna'}
                        </p>
                        {act.notes && (
                          <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                            {act.notes}
                          </p>
                        )}
                        {act.attachments && act.attachments.length > 0 && (
                          <div className={`${act.notes ? 'mt-2' : ''} flex flex-wrap gap-1.5`}>
                            {act.attachments.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() =>
                                  att.type === 'LINK'
                                    ? openExternalLink(att.url)
                                    : openAttachmentDirectly(att)
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200/80 rounded-xl text-[11px] font-semibold text-[#1E3A8A] transition cursor-pointer"
                                title={`Buka ${att.name}`}
                              >
                                {att.type === 'LINK' ? (
                                  <Globe className="w-3 h-3" />
                                ) : (
                                  <Paperclip className="w-3 h-3" />
                                )}
                                <span className="truncate max-w-[150px]">{att.name}</span>
                                <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                              </button>
                            ))}
                          </div>
                        )}
                        <p className="text-[10px] text-slate-400 mt-1">{timeOnly}</p>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            });
          })()}
          <div ref={messagesEndRef} />
        </div>
      )}
    </div>
  );

  // Sticky Bottom Comment Composer (Murni untuk Diskusi — tidak mengubah status tugas)
  const renderCommentComposer = (isFull = false) => (
    <div className="border-t border-slate-100 bg-white shrink-0">
      <div className={`${isFull ? 'px-6 sm:px-9 py-3.5' : 'px-4 sm:px-5 py-3'} space-y-2.5`}>
        {/* Draft lampiran komentar */}
        {commentAttachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {commentAttachments.map((att) => (
              <div
                key={att.id}
                className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-full flex items-center gap-1.5 text-[11px] text-slate-700"
              >
                {att.type === 'LINK' ? (
                  <Link2 className="w-3 h-3 text-[#1E3A8A]" />
                ) : (
                  <Paperclip className="w-3 h-3 text-slate-500" />
                )}
                <span className="truncate max-w-[130px] font-medium">{att.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setCommentAttachments((prev) => prev.filter((a) => a.id !== att.id))
                  }
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Inline link form komentar */}
        {showCommentAddLink && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Sematkan Tautan di Komentar</span>
              <button
                type="button"
                onClick={() => setShowCommentAddLink(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              placeholder="Judul tautan (opsional)"
              value={commentLinkTitle}
              onChange={(e) => setCommentLinkTitle(e.target.value)}
              className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none text-slate-800"
            />
            <input
              type="url"
              placeholder="https://..."
              value={commentLinkUrl}
              onChange={(e) => setCommentLinkUrl(e.target.value)}
              className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none text-slate-800"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddCommentLink}
                disabled={!commentLinkUrl.trim()}
                className="px-3.5 py-1 bg-[#1E3A8A] hover:bg-[#172E6E] disabled:opacity-40 text-white font-bold rounded-full text-xs cursor-pointer"
              >
                Tambah
              </button>
            </div>
          </div>
        )}

        {/* Pill Input Bar (Opsi C: soft slate-100 pill) */}
        <div className="flex items-center gap-1.5 bg-slate-100/90 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1E3A8A]/20 border border-transparent focus-within:border-[#1E3A8A]/40 rounded-full px-2.5 py-1.5 transition-all">
          <label
            className="w-7 h-7 rounded-full hover:bg-white text-slate-500 hover:text-[#1E3A8A] flex items-center justify-center transition cursor-pointer shrink-0"
            title="Lampirkan berkas di diskusi"
          >
            <Paperclip className="w-3.5 h-3.5" />
            <input
              type="file"
              multiple
              className="hidden"
              onChange={handleCommentFileUpload}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowCommentAddLink((prev) => !prev)}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
              showCommentAddLink
                ? 'bg-white text-[#1E3A8A] shadow-2xs'
                : 'hover:bg-white text-slate-500 hover:text-[#1E3A8A]'
            }`}
            title="Sematkan tautan"
          >
            <Globe className="w-3.5 h-3.5" />
          </button>

          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendComment();
              }
            }}
            placeholder="Tulis pesan diskusi..."
            className="flex-1 bg-transparent text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none px-1.5 min-w-0"
          />

          <button
            type="button"
            disabled={!commentText.trim() && commentAttachments.length === 0}
            onClick={handleSendComment}
            className="w-8 h-8 rounded-full bg-[#1E3A8A] hover:bg-[#172E6E] disabled:opacity-35 text-white flex items-center justify-center transition cursor-pointer shrink-0"
            title="Kirim pesan"
          >
            <ArrowUp className="w-4 h-4 stroke-[2.4]" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`fixed inset-0 z-[100] flex animate-in fade-in duration-200 ${
        isFullScreen
          ? 'items-center justify-center p-0'
          : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
      }`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer z-[100]"
        onClick={handleModalClose}
      />

      {/* Dialog Card Container */}
      <div
        className={`relative z-[101] bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
          isFullScreen
            ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
            : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
        }`}
      >
        {/* TOP BAR: Status + Prioritas di sebelah kiri, Aksi jendela di kanan */}
        <div className="px-5 py-3.5 border-b border-slate-100 bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {isFullScreen && (
              <button
                type="button"
                onClick={() => setIsFullScreen(false)}
                className="inline-flex items-center gap-1.5 mr-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
                title="Perkecil Tampilan"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Kecilkan</span>
              </button>
            )}

            {/* Status Pill */}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusMeta.pill}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
              <span>{statusMeta.label}</span>
            </span>

            {/* Priority Pill tepat di sebelah Status */}
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${priorityMeta.pill}`}
            >
              {priorityMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canDeleteActive && (
              <button
                type="button"
                onClick={() => setTaskToDelete(activeTask.id)}
                className="w-8 h-8 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                title={isPICActive ? 'Hapus Tugas' : 'Hapus Tugas Selesai'}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            {!isFullScreen && (
              <button
                type="button"
                onClick={() => setIsFullScreen(true)}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                title="Perbesar Layar Penuh"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleModalClose}
              className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MAIN BODY (Opsi C): Layar Penuh = Kiri #F5F7FB + 2 Kartu Putih, Kanan Panel Chat Putih | Pop-up = #F5F7FB + 3 Kartu Putih */}
        {isFullScreen ? (
          <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-0 overflow-hidden">
            {/* SISI KIRI (7 kol): Canvas #F5F7FB + 2 Kartu Putih Mengambang */}
            <div className="lg:col-span-7 flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-[#F5F7FB] p-5 sm:p-7 space-y-5">
              {/* Kartu 1: Judul, Subjudul, Tenggat & Lampiran Pemberi Tugas */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-[0_4px_18px_-4px_rgba(15,23,42,0.07)] space-y-3">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-snug">
                  {activeTask.title}
                </h1>

                {activeTask.description && (
                  <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {activeTask.description}
                  </p>
                )}

                {activeTask.dueDate && (
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                        overdue
                          ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                          : 'bg-blue-50 text-[#1E3A8A] border-blue-200/80'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>Tenggat: {shortDueDate}</span>
                      {overdue && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-rose-400" />
                          <span>Terlambat</span>
                        </>
                      )}
                    </span>
                  </div>
                )}

                {renderGiverAttachments()}
              </div>

              {/* Kartu 2: Tugas Anda */}
              {renderTugasAndaCard(true)}
            </div>

            {/* SISI KANAN (5 kol): Panel Chat Putih Bersih */}
            <div className="lg:col-span-5 flex-1 lg:flex-none flex flex-col min-h-0 overflow-hidden border-t lg:border-t-0 lg:border-l border-slate-200/70 bg-white">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                <span className="text-xs font-extrabold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                  <span>Diskusi Tugas</span>
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {discussionMessages.length} pesan
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-5 sm:px-6 py-5">
                {renderDiskusiSection(false)}
              </div>

              {/* Sticky Comment Composer di Sisi Kanan */}
              {renderCommentComposer(false)}
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-[#F5F7FB]">
              <div className="p-4 space-y-3.5">
                {/* Kartu 1: Judul, Subjudul, Tenggat & Lampiran Pemberi Tugas */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_18px_-4px_rgba(15,23,42,0.07)] space-y-2.5">
                  <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-snug">
                    {activeTask.title}
                  </h1>

                  {activeTask.description && (
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {activeTask.description}
                    </p>
                  )}

                  {activeTask.dueDate && (
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                          overdue
                            ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                            : 'bg-blue-50 text-[#1E3A8A] border-blue-200/80'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>Tenggat: {shortDueDate}</span>
                        {overdue && (
                          <>
                            <span className="w-1 h-1 rounded-full bg-rose-400" />
                            <span>Terlambat</span>
                          </>
                        )}
                      </span>
                    </div>
                  )}

                  {renderGiverAttachments()}
                </div>

                {/* Kartu 2: Tugas Anda */}
                {renderTugasAndaCard(false)}

                {/* Kartu 3: Diskusi Tugas */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_18px_-4px_rgba(15,23,42,0.07)]">
                  {renderDiskusiSection(true)}
                </div>
              </div>
            </div>

            {/* STICKY COMMENT COMPOSER */}
            {renderCommentComposer(false)}
          </>
        )}
      </div>

      {/* Media Preview Modal untuk pratinjau gambar lampiran */}
      <MediaPreviewModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
      />

      {/* Confirm Dialog Hapus Tugas */}
      <ModernConfirmDialog
        isOpen={Boolean(taskToDelete)}
        title="Hapus Tugas Permanen?"
        message="Tugas ini beserta seluruh riwayat percakapan dan lampiran akan dihapus secara permanen dari sistem."
        confirmText="Hapus Permanen"
        cancelText="Batal"
        type="danger"
        onConfirm={() => {
          if (taskToDelete) executeDeleteTask(taskToDelete);
          setTaskToDelete(null);
        }}
        onCancel={() => setTaskToDelete(null)}
      />
    </div>
  );
}
