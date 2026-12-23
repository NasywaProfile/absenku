import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  User as UserIcon,
  Paperclip,
  ExternalLink,
  ClipboardList,
} from 'lucide-react';
import { openAttachmentDirectly } from '../../lib/open-media.ts';

export interface TeamMemberItem {
  id?: string;
  name: string;
  avatar?: string;
  role?: string;
  department?: string;
  clockInTime?: string;
  statusBadge?: string;
  statusColor?: 'emerald' | 'amber' | 'blue' | 'rose' | 'slate' | 'indigo' | 'purple';
  locationBadge?: string;
  locationColor?: 'emerald' | 'amber' | 'indigo' | 'purple' | 'slate';
  attachmentName?: string;
  attachmentData?: string;
  attachmentType?: string;
  logbookTasks?: string[];
  notes?: string;
  lateReason?: string;
}

export interface TeamMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  members: TeamMemberItem[];
  isAdmin?: boolean;
  currentUserId?: string;
  currentUserName?: string;
  onEditMember?: (member: TeamMemberItem) => void;
}

function formatClockInShort(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.replace(/\s*WIB/i, '').trim();
  const parts = cleaned.split(':');
  if (parts.length >= 2) {
    return `${parts[0]}:${parts[1]} WIB`;
  }
  return raw;
}

function formatLateDuration(rawBadge?: string): string {
  if (!rawBadge) return 'Terlambat';
  const minMatch = rawBadge.match(/(\d+)\s*(?:m|mnt|menit)/i);
  if (minMatch) {
    const totalMin = parseInt(minMatch[1], 10);
    if (!isNaN(totalMin) && totalMin > 0) {
      if (totalMin >= 60) {
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        return m > 0 ? `Terlambat ${h}j ${m}m` : `Terlambat ${h}j`;
      }
      return `Terlambat ${totalMin}m`;
    }
  }
  const hmMatch = rawBadge.match(/(\d+j(?:\s*\d+m)?)/i);
  if (hmMatch) {
    return `Terlambat ${hmMatch[1]}`;
  }
  return 'Terlambat';
}

export const TeamMembersModal: React.FC<TeamMembersModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  members,
  isAdmin = false,
  currentUserId,
  currentUserName,
  onEditMember,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredMembers = members.filter((m) => {
    if (!m || !m.name || m.name.toLowerCase().includes('rekan tim')) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      (m.department && m.department.toLowerCase().includes(q)) ||
      (m.role && m.role.toLowerCase().includes(q)) ||
      (m.statusBadge && m.statusBadge.toLowerCase().includes(q)) ||
      (m.locationBadge && m.locationBadge.toLowerCase().includes(q))
    );
  });

  const getStatusTone = (member: TeamMemberItem): { dot: string; text: string } => {
    const badgeLower = (member.statusBadge || '').toLowerCase();
    if (member.statusColor === 'amber' || badgeLower.includes('terlambat')) {
      return { dot: 'bg-amber-500', text: 'text-amber-700' };
    }
    if (member.statusColor === 'indigo' || badgeLower.includes('wfh')) {
      return { dot: 'bg-indigo-500', text: 'text-indigo-700' };
    }
    if (member.statusColor === 'purple' || badgeLower.includes('dinas')) {
      return { dot: 'bg-purple-500', text: 'text-purple-700' };
    }
    if (member.statusColor === 'rose' || badgeLower.includes('sakit') || badgeLower.includes('alpha')) {
      return { dot: 'bg-rose-500', text: 'text-rose-600' };
    }
    if (member.statusColor === 'blue' || badgeLower.includes('cuti') || badgeLower.includes('izin')) {
      return { dot: 'bg-sky-500', text: 'text-sky-700' };
    }
    if (member.statusColor === 'emerald' || member.clockInTime) {
      return { dot: 'bg-emerald-500', text: 'text-emerald-700' };
    }
    return { dot: 'bg-slate-400', text: 'text-slate-600' };
  };

  const getLocationTextClass = (badge?: string): string => {
    const text = (badge || '').toLowerCase();
    if (text.includes('luar') || text.includes('radius') || text.includes('sakit')) {
      return 'text-rose-600';
    }
    if (text.includes('wfh') || text.includes('rumah')) {
      return 'text-indigo-600';
    }
    if (text.includes('dinas')) {
      return 'text-purple-600';
    }
    return 'text-slate-500';
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex justify-end items-center p-2.5 sm:p-4 md:p-5 bg-slate-950/50 backdrop-blur-xs animate-in fade-in duration-200 font-sans"
      onClick={onClose}
    >
      <div
        className="relative z-10 bg-[#F5F7FB] shadow-2xl flex flex-col min-h-0 overflow-hidden w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Putih: Judul + Subtitle + Pencarian (Opsi 2) */}
        <div className="bg-white px-5 pt-4 pb-3.5 border-b border-slate-100 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight truncate">
                {title || 'Daftar Staf'}
              </h3>
              {(() => {
                const cleanSubtitle = (subtitle || '')
                  .replace(/\s*[•·-]\s*\d+\s*(?:karyawan|staf|orang)[^•·]*$/i, '')
                  .trim();
                return cleanSubtitle ? (
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">{cleanSubtitle}</p>
                ) : null;
              })()}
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

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau departemen..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200/90 rounded-full text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-[#1E3A8A] transition-colors"
            />
          </div>
        </div>

        {/* Body Two-Tone (#F5F7FB + Kartu Putih Mengambang Opsi 2) */}
        <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
          {filteredMembers.length === 0 ? (
            <div className="py-14 text-center text-slate-400 flex flex-col items-center justify-center space-y-2 bg-white rounded-2xl border border-slate-200/80">
              <UserIcon className="w-8 h-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">Tidak ada anggota yang cocok</p>
              <p className="text-xs text-slate-400">Coba ubah kata kunci pencarian Anda.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMembers.map((member, idx) => {
                const initials = (member.name || 'K')
                  .trim()
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase();

                const isSelf = Boolean(
                  (currentUserId && member.id === currentUserId) ||
                  (currentUserName && member.name.toLowerCase() === currentUserName.toLowerCase())
                );

                const isLate =
                  member.statusColor === 'amber' ||
                  Boolean(member.statusBadge && member.statusBadge.toLowerCase().includes('terlambat'));

                const isOff = Boolean(
                  member.statusBadge &&
                    (member.statusBadge.toLowerCase().includes('sakit') ||
                      member.statusBadge.toLowerCase().includes('cuti') ||
                      member.statusBadge.toLowerCase().includes('izin'))
                );

                const tone = getStatusTone(member);
                const shortTime = formatClockInShort(member.clockInTime);

                let statusSummary = '';
                if (shortTime) {
                  if (isLate) {
                    statusSummary = `${shortTime} · ${formatLateDuration(member.statusBadge)}`;
                  } else if (
                    member.statusBadge &&
                    (member.statusBadge.toLowerCase().includes('wfh') ||
                      member.statusBadge.toLowerCase().includes('dinas'))
                  ) {
                    statusSummary = `${shortTime} · ${member.statusBadge}`;
                  } else {
                    statusSummary = `${shortTime} · Tepat Waktu`;
                  }
                } else if (member.statusBadge) {
                  statusSummary = member.statusBadge;
                }

                const showLocation = !isOff && Boolean(member.locationBadge);
                const showStatusStrip = Boolean(statusSummary || showLocation);
                const reasonText =
                  member.lateReason?.trim() ||
                  (isLate && member.notes?.trim() ? member.notes.trim() : undefined);

                return (
                  <div
                    key={member.id || `${member.name}-${idx}`}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-2.5"
                  >
                    {/* Baris Atas: Profil + Tombol Ubah */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {member.avatar && member.avatar.trim() !== '' ? (
                          <img
                            src={member.avatar}
                            alt={member.name}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-sm text-slate-900 truncate leading-snug">
                            {member.name}
                          </h4>
                          {(member.department || member.role) && (
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {member.department || member.role}
                            </p>
                          )}
                        </div>
                      </div>

                      {isAdmin && onEditMember && !isSelf && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditMember(member);
                          }}
                          className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-[11px] font-bold text-slate-600 hover:text-[#1E3A8A] transition-colors cursor-pointer shrink-0"
                          title={`Ubah status kehadiran & lokasi ${member.name}`}
                        >
                          Ubah
                        </button>
                      )}
                    </div>

                    {/* Baris Bawah: Strip Ringkas Status & Lokasi */}
                    {showStatusStrip && (
                      <div className="px-3 py-2 rounded-xl bg-slate-50/90 border border-slate-100 flex items-center justify-between gap-2 text-[11px] flex-wrap">
                        {statusSummary ? (
                          <span className={`font-bold inline-flex items-center gap-1.5 ${tone.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tone.dot}`} />
                            <span>{statusSummary}</span>
                          </span>
                        ) : (
                          <span />
                        )}
                        {showLocation && (
                          <span className={`font-semibold ${getLocationTextClass(member.locationBadge)}`}>
                            {member.locationBadge}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Alasan Keterlambatan (Jika Ada) */}
                    {isLate && reasonText && (
                      <div className="border-l-2 border-amber-400 pl-3 py-0.5 space-y-0.5">
                        <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">
                          Alasan Keterlambatan
                        </p>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{reasonText}</p>
                      </div>
                    )}

                    {/* Dokumen / Surat Lampiran (Jika Ada) */}
                    {member.attachmentName && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openAttachmentDirectly({
                            url: member.attachmentData,
                            name: member.attachmentName,
                            type: member.attachmentType || 'FILE',
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 hover:bg-blue-50/50 border border-slate-200/80 hover:border-blue-200 flex items-center justify-between gap-2 text-[11px] font-bold text-[#1E3A8A] transition-colors cursor-pointer"
                        title={`Buka surat / dokumen: ${member.attachmentName}`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Paperclip className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{member.attachmentName}</span>
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                      </button>
                    )}

                    {/* Logbook / Daftar Tugas Harian (Jika Ada) */}
                    {member.logbookTasks && member.logbookTasks.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                          <ClipboardList className="w-3 h-3" />
                          <span>Logbook Harian</span>
                        </p>
                        <ul className="space-y-0.5 pl-4 list-disc text-[11px] text-slate-600">
                          {member.logbookTasks.map((task, tIdx) => (
                            <li key={tIdx}>{task}</li>
                          ))}
                        </ul>
                        {member.notes &&
                          member.notes.trim() &&
                          !member.statusBadge?.toLowerCase().includes('terlambat') &&
                          member.notes !== member.lateReason && (
                            <p className="text-[10px] text-slate-400 italic pt-0.5">
                              Catatan: {member.notes}
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
