import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  Clock,
  ChevronDown,
  ChevronUp,
  Paperclip,
  Globe,
  ExternalLink,
  Download,
  Send,
  ArrowUp,
  MessageSquare,
  Calendar,
  Trash2,
  AlertCircle,
  Sparkles,
  Tag,
  Users,
  Check,
  CheckCircle2,
  FolderArchive,
  FileText,
  Upload,
  CheckSquare,
  Link2,
  UserPlus,
  Search,
} from 'lucide-react';
import {
  ChatTopic,
  ChatComment,
  ChatTopicStatus,
  User as UserType,
  UserRole,
  TaskAttachment,
  safeParseJsonArray,
} from '../../types/index.ts';
import { AppStorage } from '../../lib/storage.ts';
import {
  applyUserTagToggleToTopic,
  isUserActivelyTaggedInTopic,
  resolveActiveTaggedUsers,
} from '../../lib/chat-visibility.ts';
import {
  Bubble,
  BubbleContent,
  BubbleGroup,
  BubbleReactions,
  DateDivider,
} from '@/components/ui/bubble';
import { uploadHybridFile } from '../../lib/file-uploader.ts';
import { openExternalLink, openAttachmentDirectly, isImageFile } from '../../lib/open-media.ts';
import { MediaPreviewModal, MediaPreviewData } from '../common/MediaPreviewModal.tsx';
import { TeamMembersModal, TeamMemberItem } from '../common/TeamMembersModal.tsx';

interface ChatTopicModalProps {
  topic: ChatTopic | null;
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserType;
  users: UserType[];
  onNavigateToFullChat?: () => void;
  onTopicUpdated?: (topic: ChatTopic) => void;
}

function formatChipName(fullName?: string): string {
  if (!fullName) return 'User';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0];
  return `${parts[0]} ${parts[1][0]}.`;
}

function formatIndonesianDateFull(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    let d: Date;
    const parts = dateStr.includes(' ') ? dateStr.split(' ')[0].split('-') : dateStr.split('-');
    if (parts.length === 3) {
      d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    } else {
      d = new Date(dateStr);
    }
    if (isNaN(d.getTime())) return dateStr;
    const formatted = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
    return formatted.replace(/[\u202f\u00a0\s]+/g, ' ').trim();
  } catch {
    return dateStr;
  }
}

function formatDateTimeFull(dateStr?: string): string {
  return formatIndonesianDateFull(dateStr);
}

function formatIndonesianDateShort(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    let d: Date;
    const parts = dateStr.includes(' ') ? dateStr.split(' ')[0].split('-') : dateStr.split('T')[0].split('-');
    if (parts.length === 3 && parts[0].length === 4) {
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

function formatCommentTimeShort(timestamp?: string): string {
  if (!timestamp) return '';
  const match = timestamp.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return timestamp;
}

function formatCommentDateDivider(timestamp?: string): string {
  if (!timestamp) return 'Hari Ini';
  const datePart = timestamp.includes(' ')
    ? timestamp.split(' ')[0]
    : timestamp.includes('T')
    ? timestamp.split('T')[0]
    : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return 'Hari Ini';

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (datePart === todayStr) return 'Hari Ini';

  return formatIndonesianDateShort(datePart);
}

function getAttachmentBadge(name: string, kind: 'file' | 'link'): { label: string; cls: string } {
  if (kind === 'link') {
    return { label: 'LINK', cls: 'bg-blue-50 text-[#1E3A8A]' };
  }
  const lower = (name || '').toLowerCase();
  if (lower.endsWith('.pdf')) return { label: 'PDF', cls: 'bg-rose-50 text-rose-600' };
  if (/\.(png|jpe?g|gif|webp|svg)$/.test(lower)) return { label: 'IMG', cls: 'bg-emerald-50 text-emerald-700' };
  if (/\.(zip|rar|7z)$/.test(lower)) return { label: 'ZIP', cls: 'bg-amber-50 text-amber-700' };
  if (/\.(xlsx?|csv)$/.test(lower)) return { label: 'XLS', cls: 'bg-emerald-50 text-emerald-700' };
  if (/\.(docx?|txt)$/.test(lower)) return { label: 'DOC', cls: 'bg-sky-50 text-sky-700' };
  return { label: 'FILE', cls: 'bg-slate-100 text-slate-600' };
}

const AVATAR_TONES = ['bg-[#1E3A8A]', 'bg-teal-600', 'bg-indigo-600', 'bg-sky-600', 'bg-slate-700'];
function getAvatarTone(seed?: string): string {
  if (!seed) return AVATAR_TONES[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function ChatTopicModal({
  topic,
  isOpen,
  onClose,
  currentUser,
  users,
  onNavigateToFullChat,
  onTopicUpdated,
}: ChatTopicModalProps) {
  const [activeTopic, setActiveTopic] = useState<ChatTopic | null>(topic);
  const [isTopicFullScreen, setIsTopicFullScreen] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<'chat' | 'files'>('chat');
  const [showMobileTopicInfo, setShowMobileTopicInfo] = useState(false);
  const [isAttachmentsExpanded, setIsAttachmentsExpanded] = useState(false);

  // Comments & input state
  const [commentText, setCommentText] = useState('');
  const [commentAttachments, setCommentAttachments] = useState<TaskAttachment[]>([]);
  const [commentUploadError, setCommentUploadError] = useState<string | null>(null);
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionCursorIndex, setMentionCursorIndex] = useState<number | null>(null);
  const [showCommentAddLink, setShowCommentAddLink] = useState(false);
  const [commentLinkTitle, setCommentLinkTitle] = useState('');
  const [commentLinkUrl, setCommentLinkUrl] = useState('');
  const [isUploadingCommentFile, setIsUploadingCommentFile] = useState(false);

  // Direct Attachment Links state for topic header
  const [showDirectTopicLink, setShowDirectTopicLink] = useState(false);
  const [directTopicLinkTitle, setDirectTopicLinkTitle] = useState('');
  const [directTopicLinkUrl, setDirectTopicLinkUrl] = useState('');

  // Sub-modals state
  const [previewModalData, setPreviewModalData] = useState<MediaPreviewData | null>(null);
  const [taggedMembersModalData, setTaggedMembersModalData] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    members: TeamMemberItem[];
  }>({
    isOpen: false,
    title: '',
    members: [],
  });
  const [showTagTeammatesModal, setShowTagTeammatesModal] = useState(false);
  const [tagSearchQuery, setTagSearchQuery] = useState('');

  const commentsEndRef = useRef<HTMLDivElement>(null);
  const commentInputRef = useRef<HTMLTextAreaElement>(null);
  const currentTopicIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!topic) {
      currentTopicIdRef.current = null;
      return;
    }

    // Hanya reset teks ketikan jika BERGANTI TOPIK (id berbeda)
    // Jangan hapus commentText saat background sync 2 detik berjalan!
    if (currentTopicIdRef.current !== topic.id) {
      currentTopicIdRef.current = topic.id;
      setActiveTopic(topic);
      setActiveModalTab('chat');
      setIsAttachmentsExpanded(false);
      setShowCommentAddLink(false);
      setShowDirectTopicLink(false);
      setCommentAttachments([]);
      setCommentText('');
    } else {
      // Pertahankan apa yang sedang diketik user, hanya perbarui metadata/komentar baru
      setActiveTopic((prev) => {
        if (!prev) return topic;
        return {
          ...prev,
          ...topic,
          comments: topic.comments || prev.comments,
        };
      });
    }
  }, [topic]);

  useEffect(() => {
    if (isOpen && activeTopic && activeModalTab === 'chat') {
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  }, [isOpen, activeTopic?.comments?.length, activeModalTab]);

  if (!isOpen || !activeTopic) return null;

  // Handle status update
  const handleUpdateTopicStatus = (status: ChatTopicStatus) => {
    const updated: ChatTopic = { ...activeTopic, status };
    AppStorage.updateChatTopic(updated);
    setActiveTopic(updated);
    if (onTopicUpdated) onTopicUpdated(updated);
  };

  // Upload file additional to topic
  const handleUploadToActiveTopic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const uploadedFiles: TaskAttachment[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const uploadRes = await uploadHybridFile(file, { folder: 'absenku/chat' });
        uploadedFiles.push({
          id: `att-${Date.now()}-${i}`,
          name: uploadRes.name,
          url: uploadRes.url,
          type: 'FILE',
          fileType: uploadRes.type,
          fileSize: `${Math.round(uploadRes.size / 1024)} KB`,
          uploadedBy: currentUser.id,
          uploadedByName: currentUser.name,
          uploadedAt: new Date().toISOString(),
        });
      } catch (uploadErr: any) {
        setCommentUploadError(uploadErr.message || 'Gagal mengunggah berkas.');
        setTimeout(() => setCommentUploadError(null), 4000);
      }
    }

    const updatedTopic: ChatTopic = {
      ...activeTopic,
      files: [...(activeTopic.files || []), ...uploadedFiles],
    };
    AppStorage.updateChatTopic(updatedTopic);
    setActiveTopic(updatedTopic);
    if (onTopicUpdated) onTopicUpdated(updatedTopic);
    e.target.value = '';
  };

  const handleAddDirectTopicLink = () => {
    if (!directTopicLinkUrl.trim()) return;
    let url = directTopicLinkUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    const newLink = {
      title: directTopicLinkTitle.trim() || url,
      url,
    };
    const updatedTopic: ChatTopic = {
      ...activeTopic,
      links: [...(activeTopic.links || []), newLink],
    };
    AppStorage.updateChatTopic(updatedTopic);
    setActiveTopic(updatedTopic);
    if (onTopicUpdated) onTopicUpdated(updatedTopic);
    setDirectTopicLinkTitle('');
    setDirectTopicLinkUrl('');
    setShowDirectTopicLink(false);
  };

  // Upload file to comment
  const handleCommentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingCommentFile(true);
    try {
      const uploaded: TaskAttachment[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const uploadRes = await uploadHybridFile(file, { folder: 'absenku/chat' });
          uploaded.push({
            id: `att-comm-${Date.now()}-${i}`,
            name: uploadRes.name,
            url: uploadRes.url,
            type: 'FILE',
            fileType: uploadRes.type,
            fileSize: `${Math.round(uploadRes.size / 1024)} KB`,
            uploadedBy: currentUser.id,
            uploadedByName: currentUser.name,
          });
        } catch (uploadErr: any) {
          setCommentUploadError(uploadErr.message || 'Gagal mengunggah berkas.');
          setTimeout(() => setCommentUploadError(null), 4000);
        }
      }
      setCommentAttachments((prev) => [...prev, ...uploaded]);
    } finally {
      setIsUploadingCommentFile(false);
      e.target.value = '';
    }
  };

  const handleAddCommentLink = () => {
    if (!commentLinkUrl.trim()) return;
    const newAtt: TaskAttachment = {
      id: `att-link-${Date.now()}`,
      name: commentLinkTitle.trim() || commentLinkUrl.trim(),
      url: commentLinkUrl.trim().startsWith('http') ? commentLinkUrl.trim() : `https://${commentLinkUrl.trim()}`,
      type: 'LINK',
      uploadedBy: currentUser.id,
      uploadedByName: currentUser.name,
    };
    setCommentAttachments((prev) => [...prev, newAtt]);
    setCommentLinkTitle('');
    setCommentLinkUrl('');
    setShowCommentAddLink(false);
  };

  // Send comment
  const handleSendComment = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeTopic) return;
    if (!commentText.trim() && commentAttachments.length === 0) return;

    const textToSend = commentText.trim();
    const attachmentsToSend = [...commentAttachments];

    // Detect @mentions
    const textLower = textToSend.toLowerCase();
    const mentionedUsers = (users || []).filter((u) => {
      const fullNameLower = (u.name || '').toLowerCase();
      const firstNameLower = (u.name || '').split(' ')[0].toLowerCase();
      return (
        Boolean(fullNameLower && textLower.includes(`@${fullNameLower}`)) ||
        Boolean(firstNameLower && textLower.includes(`@${firstNameLower}`)) ||
        Boolean(u.id && textLower.includes(`@${u.id.toLowerCase()}`))
      );
    });

    const genericMatches = textToSend.match(/@([a-zA-Z0-9_\u00C0-\u017F]+)/g) || [];
    const genericMentions = genericMatches.map((m) => m.substring(1));
    const allMentionLabels = Array.from(
      new Set([...mentionedUsers.map((u) => u.name), ...genericMentions])
    );

    const existingTagged = safeParseJsonArray(
      activeTopic.taggedTeammateIds ?? (activeTopic as any).id_anggota_ditandai ?? (activeTopic as any).tagged_teammate_ids
    );

    const newlyTaggedIds = mentionedUsers
      .map((u) => u.id)
      .filter((id) => id && !existingTagged.includes(id));

    let updatedTopic: ChatTopic = activeTopic;
    if (newlyTaggedIds.length > 0) {
      const reinvitedSet = new Set(newlyTaggedIds.map((id) => String(id).trim()));
      updatedTopic = {
        ...activeTopic,
        taggedTeammateIds: [...existingTagged, ...newlyTaggedIds],
        hiddenByIds: (activeTopic.hiddenByIds || []).filter((id) => !reinvitedSet.has(String(id).trim())),
      };
      AppStorage.updateChatTopic(updatedTopic);
    }

    try {
      const newComment = AppStorage.addTopicComment(activeTopic.id, {
        userId: currentUser?.id || 'usr_super_admin',
        userName: currentUser?.name || 'Pengguna',
        userAvatar: currentUser?.avatar || '',
        userRole: currentUser?.role || 'EMPLOYEE',
        notes: textToSend,
        attachments: attachmentsToSend,
        mentions: allMentionLabels,
        type: 'COMMENT',
      });

      const refreshedTopic: ChatTopic = {
        ...updatedTopic,
        comments: [...(updatedTopic.comments || []), newComment],
      };

      setActiveTopic(refreshedTopic);
      setCommentText('');
      setCommentAttachments([]);
      setShowMentionDropdown(false);
      if (onTopicUpdated) onTopicUpdated(refreshedTopic);

      window.dispatchEvent(new CustomEvent('absenku:chat_updated'));

      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err) {
      console.error('Gagal mengirim komentar:', err);
    }
  };

  const handleDeleteComment = (commentId: string) => {
    if (!activeTopic) return;
    const targetComm = activeTopic.comments?.find((c) => c.id === commentId);
    if (targetComm && targetComm.userId !== currentUser.id) return;
    AppStorage.deleteTopicComment(activeTopic.id, commentId);
    const updated = AppStorage.getChatTopics().find((t) => t.id === activeTopic.id);
    if (updated) {
      setActiveTopic(updated);
      if (onTopicUpdated) onTopicUpdated(updated);
    }
  };

  // Open Tagged Members Modal (Hapus dummy "Rekan Tim" & peserta yang sudah keluar/hapus room)
  const handleOpenTaggedMembersModal = (topicItem: ChatTopic, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const members: TeamMemberItem[] = resolveActiveTaggedUsers(topicItem, users || []).map((u) => ({
      id: u.id,
      name: u.name,
      avatar: u.avatar,
      role: u.role === 'ADMIN' ? 'Administrator' : u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Karyawan',
      department: u.department || (u.role === 'ADMIN' ? 'Administrator' : 'Karyawan'),
      statusBadge: 'Ditag',
      statusColor: 'blue',
    }));

    setTaggedMembersModalData({
      isOpen: true,
      title: 'Rekan Tim yang Ditag',
      subtitle: `Topik: "${topicItem.title}"`,
      members,
    });
  };

  // Filter rekan tim untuk penambahan tag ke topik obrolan
  const tagFilteredUsers = (users || []).filter((u) => {
    if (!u || (u.status && u.status !== 'ACTIVE') || !u.name || u.name.toLowerCase().includes('rekan tim') || u.name === 'User') return false;
    if (!tagSearchQuery.trim()) return true;
    const q = tagSearchQuery.toLowerCase().trim();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.department && u.department.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  });

  // Tambah / Cabut / Undang kembali rekan tim pada topik yang sudah dibuat
  const handleToggleTagUser = (userId: string) => {
    if (!activeTopic) return;
    const targetUser = (users || []).find((u) => u.id === userId) || { id: userId };
    const { nextTopic } = applyUserTagToggleToTopic(activeTopic, targetUser, users || []);

    setActiveTopic(nextTopic);
    AppStorage.updateChatTopic(nextTopic);
    window.dispatchEvent(new CustomEvent('absenku:chat_updated'));
    if (onTopicUpdated) onTopicUpdated(nextTopic);
  };

  // Render User Avatars Stack (Hapus dummy & keluarkan akun yang sudah menghapus/keluar room)
  const renderTeammateAvatars = (topicItem: ChatTopic) => {
    const taggedUsers = resolveActiveTaggedUsers(topicItem, users || []);
    if (taggedUsers.length === 0) {
      return <span className="text-xs text-slate-400 font-medium">-</span>;
    }

    return (
      <div className="flex items-center -space-x-1.5 overflow-hidden">
        {taggedUsers.slice(0, 4).map((u) => (
          <div
            key={u.id}
            className="relative w-6 h-6 rounded-full border-2 border-white bg-slate-200 overflow-hidden shrink-0"
            title={u.name}
          >
            {u.avatar ? (
              <img src={u.avatar} alt={u.name} className="w-full h-full object-cover" />
            ) : (
              <span className="w-full h-full flex items-center justify-center font-bold text-[10px] text-slate-700 bg-purple-100">
                {u.name.charAt(0)}
              </span>
            )}
          </div>
        ))}
        {taggedUsers.length > 4 && (
          <div className="w-6 h-6 rounded-full border-2 border-white bg-[#1E3A8A] text-white flex items-center justify-center text-[9px] font-bold shrink-0">
            +{taggedUsers.length - 4}
          </div>
        )}
      </div>
    );
  };

  // Mention filtered users
  const mentionFilteredUsers = users.filter((u) => {
    if (u.id === currentUser.id) return false;
    if (!mentionQuery) return true;
    return (
      u.name.toLowerCase().includes(mentionQuery.toLowerCase()) ||
      u.department?.toLowerCase().includes(mentionQuery.toLowerCase())
    );
  });

  const handleSelectMention = (user: UserType) => {
    const firstName = user.name.split(' ')[0];
    const mentionTag = `@${firstName} `;
    if (mentionCursorIndex !== null) {
      const before = commentText.slice(0, mentionCursorIndex);
      const after = commentText.slice(mentionCursorIndex);
      setCommentText(before + mentionTag + after);
    } else {
      setCommentText((prev) => (prev ? `${prev} ${mentionTag}` : mentionTag));
    }
    setShowMentionDropdown(false);
    commentInputRef.current?.focus();
  };

  // Gabungkan semua lampiran: dari topik + semua berkas/tautan yang diunggah di obrolan
  type UnifiedAttachment = {
    id: string;
    kind: 'file' | 'link';
    name: string;
    url: string;
    fileType?: string;
    fileSize?: string;
    uploaderName: string;
    uploadedAt?: string;
  };

  const allTopicAttachments: UnifiedAttachment[] = (() => {
    const items: UnifiedAttachment[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: UnifiedAttachment) => {
      const key = (item.url || item.id || '').trim().toLowerCase();
      if (key && seen.has(key)) return;
      if (key) seen.add(key);
      items.push(item);
    };

    // 1. Lampiran dari pesan obrolan (terbaru lebih dulu di tab Lampiran)
    const commentsList = activeTopic.comments || [];
    for (let i = commentsList.length - 1; i >= 0; i--) {
      const comm = commentsList[i];
      if (!comm.attachments || comm.attachments.length === 0) continue;
      for (const att of comm.attachments) {
        pushUnique({
          id: att.id || `comm-att-${comm.id}-${att.name}`,
          kind: att.type === 'LINK' ? 'link' : 'file',
          name: att.name || att.url,
          url: att.url,
          fileType: att.fileType,
          fileSize: att.fileSize,
          uploaderName: att.uploadedByName || comm.userName || activeTopic.createdByName,
          uploadedAt: att.uploadedAt || comm.timestamp,
        });
      }
    }

    // 2. Lampiran berkas langsung di topik
    (activeTopic.files || []).forEach((f, idx) => {
      pushUnique({
        id: f.id || `topic-file-${idx}`,
        kind: 'file',
        name: f.name,
        url: f.url,
        fileType: f.fileType,
        fileSize: f.fileSize,
        uploaderName: f.uploadedByName || activeTopic.createdByName,
        uploadedAt: f.uploadedAt || activeTopic.createdAt,
      });
    });

    // 3. Lampiran tautan langsung di topik
    (activeTopic.links || []).forEach((l, idx) => {
      pushUnique({
        id: `topic-link-${idx}`,
        kind: 'link',
        name: l.title || l.url,
        url: l.url,
        uploaderName: activeTopic.createdByName,
        uploadedAt: activeTopic.createdAt,
      });
    });

    return items;
  })();

  const activeTaggedUsers = resolveActiveTaggedUsers(activeTopic, users || []);

  // Status Dropdown Pill (Bahasa Indonesia, warna lembut seragam)
  const renderStatusPill = () => (
    <div className="relative inline-flex items-center">
      <select
        value={activeTopic.status}
        onChange={(e) => handleUpdateTopicStatus(e.target.value as ChatTopicStatus)}
        className={`appearance-none pl-6 pr-7 py-1 rounded-full text-[11px] font-bold outline-none cursor-pointer transition-all border ${
          activeTopic.status === 'CLOSED'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/70'
            : activeTopic.status === 'NEED_COMMENTS'
            ? 'bg-purple-50 text-purple-700 border-purple-200/80 hover:bg-purple-100/70'
            : 'bg-sky-50 text-sky-700 border-sky-200/80 hover:bg-sky-100/70'
        }`}
      >
        <option value="NEED_COMMENTS">Perlu Tanggapan</option>
        <option value="IN_PROGRESS">Sedang Berjalan</option>
        <option value="CLOSED">Selesai</option>
      </select>
      <span
        className={`w-1.5 h-1.5 rounded-full absolute left-2.5 pointer-events-none ${
          activeTopic.status === 'CLOSED'
            ? 'bg-emerald-500'
            : activeTopic.status === 'NEED_COMMENTS'
            ? 'bg-purple-500'
            : 'bg-sky-500'
        }`}
      />
      <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 pointer-events-none" />
    </div>
  );

  // Panel Tab Lampiran (otomatis mengumpulkan semua berkas & tautan dari diskusi + topik)
  const renderTopicAttachmentsPanel = (isFull: boolean) => (
    <div className={`flex-1 bg-[#F5F7FB] overflow-y-auto ${isFull ? 'px-7 py-5' : 'px-4 py-4'} space-y-3`}>
      <p className="text-[11px] sm:text-xs text-slate-500">
        Berkas &amp; tautan dari obrolan tersimpan di sini.
      </p>

      {allTopicAttachments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/80 p-8 text-center space-y-1.5">
          <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Paperclip className="w-4 h-4" />
          </div>
          <p className="text-xs font-bold text-slate-700">Belum ada lampiran</p>
          <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
            Unggah berkas atau kirim tautan melalui kotak pesan di tab Diskusi agar muncul di halaman ini.
          </p>
        </div>
      ) : (
        <div className={isFull ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-2.5'}>
          {allTopicAttachments.map((item) => {
            const badge = getAttachmentBadge(item.name, item.kind);
            const openItem = () => {
              if (item.kind === 'link') {
                openExternalLink(item.url);
              } else {
                openAttachmentDirectly({
                  url: item.url,
                  name: item.name,
                  type: 'FILE',
                  fileType: item.fileType,
                });
              }
            };
            const dateLabel = item.uploadedAt
              ? `${formatIndonesianDateShort(item.uploadedAt)}${
                  formatCommentTimeShort(item.uploadedAt) ? `, ${formatCommentTimeShort(item.uploadedAt)}` : ''
                }`
              : '';

            return (
              <div
                key={item.id}
                onClick={openItem}
                className="rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 p-3.5 flex items-center justify-between gap-3 transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`h-9 w-9 rounded-xl text-[10px] font-extrabold flex items-center justify-center shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate group-hover:text-[#1E3A8A] transition-colors">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {formatChipName(item.uploaderName)}
                      {dateLabel ? ` • ${dateLabel}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openItem();
                  }}
                  className="rounded-full bg-slate-100 group-hover:bg-[#1E3A8A] group-hover:text-white px-3 py-1 text-[11px] font-bold text-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  {item.kind === 'link' ? 'Kunjungi' : 'Buka'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Panel Tab Diskusi (Bubble Chat Gaya Opsi 1)
  const renderTopicCommentsStream = (isFull: boolean) => {
    const commentsList = activeTopic.comments || [];
    let lastDateLabel = '';

    return (
      <div className={`flex-1 bg-[#F5F7FB] overflow-y-auto ${isFull ? 'px-7 py-5' : 'px-4 py-4'} space-y-3.5`}>
        {commentsList.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
              <MessageSquare className="w-4 h-4" />
            </div>
            <p className="text-xs font-bold text-slate-700">Belum ada obrolan</p>
            <p className="text-[11px] text-slate-400">
              Tulis pesan di bawah untuk memulai diskusi di topik ini.
            </p>
          </div>
        ) : (
          commentsList.map((comm) => {
            const isMe = comm.userId === currentUser.id;
            const dateLabel = formatCommentDateDivider(comm.timestamp);
            const showDateDivider = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;
            const timeShort = formatCommentTimeShort(comm.timestamp);

            return (
              <React.Fragment key={comm.id}>
                {showDateDivider && (
                  <div className="flex justify-center pt-1">
                    <span className="rounded-full bg-white border border-slate-200/80 px-3 py-0.5 text-[10px] font-semibold text-slate-500">
                      {dateLabel}
                    </span>
                  </div>
                )}

                {isMe ? (
                  /* Pesan dari Diri Sendiri (Kanan - Navy Bubble Opsi 1) */
                  <div className="flex justify-end items-end gap-1.5 group animate-in fade-in duration-150">
                    {comm.userId === currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comm.id)}
                        className="h-7 w-7 rounded-full bg-white border border-slate-200/80 text-rose-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 flex items-center justify-center shadow-2xs transition-colors cursor-pointer shrink-0 mb-0.5"
                        title="Hapus pesan"
                        aria-label="Hapus pesan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <div className={`flex flex-col items-end ${isFull ? 'max-w-[72%]' : 'max-w-[82%]'}`}>
                      <div className="rounded-2xl rounded-br-md bg-[#1E3A8A] px-3.5 py-2.5 text-xs text-white leading-relaxed shadow-2xs">
                        {comm.notes && (
                          <div className="whitespace-pre-wrap break-words">
                            {comm.notes.split(' ').map((word, idx) =>
                              word.startsWith('@') ? (
                                <span
                                  key={idx}
                                  className="text-amber-200 font-semibold bg-white/15 px-1 py-0.5 rounded-md mr-0.5"
                                >
                                  {word}{' '}
                                </span>
                              ) : (
                                word + ' '
                              )
                            )}
                          </div>
                        )}

                        {comm.attachments && comm.attachments.length > 0 && (
                          <div className={`${comm.notes ? 'mt-2' : ''} space-y-1.5`}>
                            {comm.attachments.map((att) => {
                              const badge = getAttachmentBadge(att.name, att.type === 'LINK' ? 'link' : 'file');
                              return (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => openAttachmentDirectly(att)}
                                  className="w-full flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1.5 text-left transition-colors cursor-pointer"
                                  title={`Buka ${att.name}`}
                                >
                                  <span className="h-6 w-6 rounded-lg bg-white/20 text-white text-[9px] font-extrabold flex items-center justify-center shrink-0">
                                    {badge.label}
                                  </span>
                                  <span className="truncate text-[11px] font-semibold text-white flex-1">
                                    {att.name}
                                  </span>
                                  <ExternalLink className="w-3 h-3 text-blue-200 shrink-0" />
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="mt-1 flex items-center justify-end gap-1.5">
                          <span className="text-[10px] text-blue-200">{timeShort}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Pesan dari Rekan (Kiri - Clean White Bubble Opsi 1) */
                  <div className="flex items-end gap-2 animate-in fade-in duration-150">
                    <div className="h-7 w-7 rounded-full overflow-hidden shrink-0">
                      {comm.userAvatar ? (
                        <img
                          src={comm.userAvatar}
                          alt={comm.userName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span
                          className={`w-full h-full flex items-center justify-center font-bold text-[10px] text-white ${getAvatarTone(
                            comm.userName
                          )}`}
                        >
                          {(comm.userName || 'U').charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className={`min-w-0 ${isFull ? 'max-w-[72%]' : 'max-w-[82%]'}`}>
                      <p className="text-[11px] font-semibold text-slate-500 mb-1 ml-1">
                        {comm.userName}
                      </p>
                      <div className="rounded-2xl rounded-bl-md bg-white border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-800 leading-relaxed shadow-2xs">
                        {comm.notes && (
                          <div className="whitespace-pre-wrap break-words">
                            {comm.notes.split(' ').map((word, idx) =>
                              word.startsWith('@') ? (
                                <span
                                  key={idx}
                                  className="text-[#1E3A8A] font-bold bg-blue-50 px-1 py-0.5 rounded-md mr-0.5"
                                >
                                  {word}{' '}
                                </span>
                              ) : (
                                word + ' '
                              )
                            )}
                          </div>
                        )}

                        {comm.attachments && comm.attachments.length > 0 && (
                          <div className={`${comm.notes ? 'mt-2' : ''} space-y-1.5`}>
                            {comm.attachments.map((att) => {
                              const badge = getAttachmentBadge(att.name, att.type === 'LINK' ? 'link' : 'file');
                              return (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => openAttachmentDirectly(att)}
                                  className="w-full flex items-center gap-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/70 px-2.5 py-1.5 text-left transition-colors cursor-pointer"
                                  title={`Buka ${att.name}`}
                                >
                                  <span
                                    className={`h-6 w-6 rounded-lg text-[9px] font-extrabold flex items-center justify-center shrink-0 ${badge.cls}`}
                                  >
                                    {badge.label}
                                  </span>
                                  <span className="truncate text-[11px] font-semibold text-slate-700 flex-1">
                                    {att.name}
                                  </span>
                                  <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <span className="block mt-1 text-[10px] text-slate-400 text-right">
                          {timeShort}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })
        )}
        <div ref={commentsEndRef} />
      </div>
    );
  };

  // Composer Kapsul Menyatu (Upload berkas & tautan dari sini otomatis masuk ke tab Lampiran)
  const renderTopicCommentInput = (isFull: boolean) => (
    <div className={`${isFull ? 'px-6 py-3.5' : 'p-3'} bg-white border-t border-slate-200/70 shrink-0`}>
      <div className="space-y-2">
        {showCommentAddLink && (
          <div className="p-2.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 animate-in fade-in duration-150 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 text-[11px]">Sematkan Tautan Link</span>
              <button
                type="button"
                onClick={() => setShowCommentAddLink(false)}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={commentLinkTitle}
              onChange={(e) => setCommentLinkTitle(e.target.value)}
              placeholder="Judul tautan (misal: Figma / Google Drive)..."
              className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commentLinkUrl}
                onChange={(e) => setCommentLinkUrl(e.target.value)}
                placeholder="URL (https://...)"
                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
              />
              <button
                type="button"
                onClick={handleAddCommentLink}
                disabled={!commentLinkUrl.trim()}
                className="px-3.5 py-1.5 bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-40 text-white font-bold rounded-full text-xs cursor-pointer"
              >
                Tambah
              </button>
            </div>
          </div>
        )}

        {commentAttachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {commentAttachments.map((att, idx) => (
              <div
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-full text-[11px] font-semibold text-slate-700"
              >
                {att.type === 'LINK' ? (
                  <Globe className="w-3 h-3 text-[#1E3A8A]" />
                ) : (
                  <Paperclip className="w-3 h-3 text-slate-500" />
                )}
                <span className="truncate max-w-[140px]">{att.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setCommentAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendComment(e);
          }}
          className="relative flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/80 pl-2 pr-1.5 py-1 focus-within:bg-white focus-within:border-[#1E3A8A] transition-colors"
        >
          <label
            className="h-7 w-7 rounded-full text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Unggah berkas (otomatis masuk ke Lampiran)"
          >
            <Paperclip className="w-4 h-4" />
            <input
              type="file"
              multiple
              onChange={handleCommentFileUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowCommentAddLink(!showCommentAddLink)}
            title="Kirim tautan (otomatis masuk ke Lampiran)"
            className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              showCommentAddLink
                ? 'bg-[#1E3A8A]/10 text-[#1E3A8A]'
                : 'text-slate-400 hover:bg-slate-200/60 hover:text-slate-700'
            }`}
          >
            <Globe className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowMentionDropdown((prev) => !prev);
              setMentionQuery('');
              setMentionCursorIndex(commentText.length);
              setTimeout(() => commentInputRef.current?.focus(), 50);
            }}
            title="Sebut rekan tim (@)"
            className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              showMentionDropdown
                ? 'bg-[#1E3A8A] text-white'
                : 'text-slate-400 hover:bg-slate-200/60 hover:text-slate-700'
            }`}
          >
            @
          </button>

          <div className="relative flex-1 min-w-0">
            <textarea
              ref={commentInputRef}
              rows={1}
              value={commentText}
              onChange={(e) => {
                const val = e.target.value;
                setCommentText(val);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 96)}px`;

                const cursor = e.target.selectionStart || val.length;
                const textBeforeCursor = val.slice(0, cursor);
                const lastAt = textBeforeCursor.lastIndexOf('@');

                if (lastAt !== -1 && !textBeforeCursor.slice(lastAt).includes(' ')) {
                  setShowMentionDropdown(true);
                  setMentionQuery(textBeforeCursor.slice(lastAt + 1));
                  setMentionCursorIndex(lastAt);
                } else if (!val.includes('@')) {
                  setShowMentionDropdown(false);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendComment();
                }
              }}
              placeholder={
                isUploadingCommentFile
                  ? 'Mengunggah berkas...'
                  : isFull
                  ? 'Tulis pesan atau lampirkan berkas/tautan...'
                  : 'Tulis pesan...'
              }
              className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 px-1.5 py-1.5 outline-none resize-none max-h-24 overflow-y-auto leading-snug block"
            />

            {showMentionDropdown && (
              <div className="absolute bottom-full left-0 mb-3 w-64 max-w-[calc(100vw-3rem)] bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-30 animate-in fade-in zoom-in-95 duration-150">
                <div className="p-2 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                  <span>Pilih Rekan Tim</span>
                  <button
                    type="button"
                    onClick={() => setShowMentionDropdown(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto custom-scrollbar p-1">
                  {mentionFilteredUsers.length === 0 ? (
                    <div className="p-2 text-xs text-slate-400 text-center">
                      Rekan tidak ditemukan
                    </div>
                  ) : (
                    mentionFilteredUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleSelectMention(u)}
                        className="w-full text-left p-2 hover:bg-slate-50 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        {u.avatar ? (
                          <img
                            src={u.avatar}
                            alt={u.name}
                            className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <span className={`w-6 h-6 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(u.name)}`}>
                            {u.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-800 truncate">{u.name}</p>
                          <p className="text-[10px] text-slate-400 truncate">{u.department || 'Staf'}</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              handleSendComment(e);
            }}
            disabled={isUploadingCommentFile || (!commentText.trim() && commentAttachments.length === 0)}
            className="h-8 w-8 rounded-full bg-[#1E3A8A] hover:bg-[#172554] active:scale-95 disabled:opacity-40 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
            title="Kirim Pesan"
          >
            <ArrowUp className="w-4 h-4 stroke-[2.4]" />
          </button>
        </form>

        {commentUploadError && (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-rose-700 bg-rose-50 border border-rose-200/90 rounded-xl animate-in fade-in duration-200">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
            <span className="font-medium">{commentUploadError}</span>
          </div>
        )}
      </div>
    </div>
  );

  // Underline Tabs (Diskusi | Lampiran)
  const renderUnderlineTabs = (isFull: boolean) => (
    <div className={`flex items-center ${isFull ? 'gap-6' : 'gap-2 xs:gap-5'} text-xs`}>
      <button
        type="button"
        onClick={() => setActiveModalTab('chat')}
        className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
          activeModalTab === 'chat'
            ? 'font-bold text-[#1E3A8A] border-[#1E3A8A]'
            : 'font-semibold text-slate-500 hover:text-slate-800 border-transparent'
        }`}
      >
        Diskusi
        <span
          className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
            activeModalTab === 'chat'
              ? 'bg-[#1E3A8A]/10 text-[#1E3A8A]'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          {activeTopic.comments?.length || 0}
        </span>
      </button>
      <button
        type="button"
        onClick={() => setActiveModalTab('files')}
        className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
          activeModalTab === 'files'
            ? 'font-bold text-[#1E3A8A] border-[#1E3A8A]'
            : 'font-semibold text-slate-500 hover:text-slate-800 border-transparent'
        }`}
      >
        Lampiran
        <span
          className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
            activeModalTab === 'files'
              ? 'bg-[#1E3A8A]/10 text-[#1E3A8A]'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          {allTopicAttachments.length}
        </span>
      </button>
    </div>
  );

  // Opsi 1: Inline Popover Dropdown untuk Kelola Rekan yang Ditag (Peserta)
  const renderTeammatesPopover = (align: 'left' | 'right') => (
    <>
      <div
        className="fixed inset-0 z-30"
        onClick={() => setShowTagTeammatesModal(false)}
      />
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute ${
          align === 'right' ? 'right-0' : 'left-0'
        } top-full mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-slate-200/90 shadow-xl shadow-slate-900/10 overflow-hidden z-40 animate-in fade-in zoom-in-95 duration-150 text-left`}
      >
        <div className="p-2.5 border-b border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tagSearchQuery}
              onChange={(e) => setTagSearchQuery(e.target.value)}
              placeholder="Cari rekan tim..."
              autoFocus
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#1E3A8A] transition-colors"
            />
          </div>
        </div>

        <div className="p-1.5 max-h-56 overflow-y-auto custom-scrollbar space-y-0.5">
          {tagFilteredUsers.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-xs">
              Rekan tidak ditemukan.
            </div>
          ) : (
            tagFilteredUsers.map((u) => {
              const isTagged = isUserActivelyTaggedInTopic(activeTopic, u, users || []);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleToggleTagUser(u.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isTagged
                      ? 'bg-blue-50/70 hover:bg-blue-50'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {u.avatar ? (
                      <img
                        src={u.avatar}
                        alt={u.name}
                        className="h-7 w-7 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <span
                        className={`h-7 w-7 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(
                          u.name
                        )}`}
                      >
                        {u.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">{u.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {u.department || (u.role === 'ADMIN' ? 'Administrator' : 'Karyawan')}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isTagged
                        ? 'bg-[#1E3A8A] text-white'
                        : 'border border-slate-300 bg-white'
                    }`}
                  >
                    {isTagged && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </>
  );

  return (
    <>
      <div
        className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 ${
          isTopicFullScreen
            ? 'items-center justify-center p-0'
            : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
        }`}
      >
        {/* Backdrop Blur */}
        <div
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
          onClick={onClose}
        />

        {/* Dialog Card */}
        <div
          className={`relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
            isTopicFullScreen
              ? 'w-full h-[100dvh] max-w-none max-h-none rounded-none border-0'
              : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
          }`}
        >
          {isTopicFullScreen ? (
            /* =================== MODE LAYAR PENUH (Informasi Topik di KIRI) =================== */
            <>
              {/* Topbar tipis */}
              <div className="h-12 px-4 sm:px-5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-white">
                <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                  <button
                    type="button"
                    onClick={() => setIsTopicFullScreen(false)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 px-3 py-1 font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Kecilkan</span>
                  </button>
                  <span className="hidden sm:inline text-slate-300">/</span>
                  <span className="hidden sm:inline font-semibold text-slate-600 truncate">Ruang Obrolan</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowMobileTopicInfo((prev) => !prev)}
                    className={`lg:hidden inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      showMobileTopicInfo
                        ? 'bg-[#1E3A8A]/10 text-[#1E3A8A]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    <span>Info Topik</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        showMobileTopicInfo ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setIsAttachmentsExpanded(false);
                    }}
                    className="h-8 w-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                    title="Tutup Panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 2 Kolom: KIRI Informasi Topik (4 kol, collapsible di mobile) | KANAN Hero + Diskusi/Lampiran (8 kol) */}
              <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-0 overflow-hidden">
                {/* SIDEBAR KIRI: Informasi Topik */}
                <aside
                  className={`${
                    showMobileTopicInfo ? 'block' : 'hidden'
                  } lg:block lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-slate-50/50 p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto max-h-[42vh] lg:max-h-none shrink-0 text-xs`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Informasi Topik
                  </p>

                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Status</span>
                      {renderStatusPill()}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Dibuat oleh</span>
                      <span className="font-bold text-slate-800 truncate">{activeTopic.createdByName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Tanggal dibuat</span>
                      <span className="font-bold text-slate-800">
                        {formatIndonesianDateShort(activeTopic.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-200/70 pt-4">
                    <div className="relative flex items-center justify-between mb-2.5">
                      <span className="text-slate-500 font-semibold">
                        Peserta ({activeTaggedUsers.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTagTeammatesModal((prev) => !prev)}
                        className="text-[11px] font-bold text-[#1E3A8A] hover:underline cursor-pointer"
                      >
                        + Undang
                      </button>
                      {showTagTeammatesModal && renderTeammatesPopover('right')}
                    </div>
                    {activeTaggedUsers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">Belum ada peserta ditag</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {activeTaggedUsers.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setShowTagTeammatesModal((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 hover:border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                            title={u.name}
                          >
                            {u.avatar ? (
                              <img
                                src={u.avatar}
                                alt={u.name}
                                className="h-4 w-4 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <span
                                className={`h-4 w-4 rounded-full text-white text-[9px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(
                                  u.name
                                )}`}
                              >
                                {u.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span>{u.name.split(' ')[0]}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>

                {/* AREA UTAMA KANAN: Hero + Underline Tabs + Diskusi/Lampiran */}
                <main className="flex-1 lg:col-span-8 flex flex-col min-h-0 overflow-hidden">
                  <div className="px-6 sm:px-7 pt-5 border-b border-slate-200/80 bg-white shrink-0">
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                      {activeTopic.title}
                    </h2>
                    {(activeTopic.longNotes || activeTopic.shortNotes) && (
                      <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed whitespace-pre-wrap">
                        {activeTopic.longNotes || activeTopic.shortNotes}
                      </p>
                    )}
                    <div className="mt-4">{renderUnderlineTabs(true)}</div>
                  </div>

                  {activeModalTab === 'chat'
                    ? renderTopicCommentsStream(true)
                    : renderTopicAttachmentsPanel(true)}

                  {activeModalTab === 'chat' && renderTopicCommentInput(true)}
                </main>
              </div>
            </>
          ) : (
            /* =================== MODE POP-UP (Drawer Kanan) =================== */
            <>
              {/* Topbar Pop-up: Status Pill kiri + Expand & Close kanan */}
              <div className="px-5 pt-3.5 pb-2 flex items-center justify-between shrink-0 bg-white">
                {renderStatusPill()}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsTopicFullScreen(true)}
                    className="h-8 w-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                    title="Perbesar Layar Penuh"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setIsAttachmentsExpanded(false);
                    }}
                    className="h-8 w-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                    title="Tutup Panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Hero + Underline Tabs + Avatar Peserta */}
              <div className="px-5 pt-1 border-b border-slate-200/80 bg-white shrink-0">
                <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                  {activeTopic.title}
                </h3>
                {(activeTopic.longNotes || activeTopic.shortNotes) && (
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {activeTopic.longNotes || activeTopic.shortNotes}
                  </p>
                )}
                <div className="mt-3 flex items-center justify-between gap-2">
                  {renderUnderlineTabs(false)}
                  <div className="relative flex items-center -space-x-2.5 xs:-space-x-1.5 pb-2 shrink-0">
                    {activeTaggedUsers.slice(0, 3).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setShowTagTeammatesModal((prev) => !prev)}
                        title={u.name}
                        className="h-6 w-6 rounded-full overflow-hidden ring-2 ring-white cursor-pointer shrink-0"
                      >
                        {u.avatar ? (
                          <img src={u.avatar} alt={u.name} className="w-full h-full object-cover" />
                        ) : (
                          <span
                            className={`w-full h-full flex items-center justify-center text-[10px] font-bold text-white ${getAvatarTone(
                              u.name
                            )}`}
                          >
                            {u.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </button>
                    ))}
                    {activeTaggedUsers.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowTagTeammatesModal((prev) => !prev)}
                        className="h-6 w-6 rounded-full bg-slate-200 text-slate-700 text-[9px] font-bold flex items-center justify-center ring-2 ring-white cursor-pointer shrink-0"
                        title="Lihat semua peserta"
                      >
                        +{activeTaggedUsers.length - 3}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowTagTeammatesModal((prev) => !prev)}
                      className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center ring-2 ring-white transition-colors cursor-pointer shrink-0 ${
                        showTagTeammatesModal
                          ? 'bg-[#1E3A8A] text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                      }`}
                      title="Kelola atau undang peserta"
                    >
                      +
                    </button>
                    {showTagTeammatesModal && renderTeammatesPopover('right')}
                  </div>
                </div>
              </div>

              {activeModalTab === 'chat'
                ? renderTopicCommentsStream(false)
                : renderTopicAttachmentsPanel(false)}

              {activeModalTab === 'chat' && renderTopicCommentInput(false)}
            </>
          )}
        </div>
      </div>

      {/* Modal Preview Media / Gambar / Dokumen */}
      <MediaPreviewModal
        media={previewModalData}
        onClose={() => setPreviewModalData(null)}
      />

      {/* Modal Daftar Rekan Tim yang Ditag */}
      <TeamMembersModal
        isOpen={taggedMembersModalData.isOpen}
        onClose={() => setTaggedMembersModalData((prev) => ({ ...prev, isOpen: false }))}
        title={taggedMembersModalData.title}
        subtitle={taggedMembersModalData.subtitle}
        members={taggedMembersModalData.members}
      />
    </>
  );
}
