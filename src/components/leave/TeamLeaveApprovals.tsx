import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  XCircle,
  Search,
  Check,
  X,
  Paperclip,
  ExternalLink,
  ClipboardCopy,
  Mail,
  Calendar,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  User as UserIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { LeaveRequest, LeaveCategory, User } from '../../types/index.ts';
import { AppStorage, isEmployeeSubmittedLeave } from '../../lib/storage.ts';
import { downloadLeaveSpreadsheet } from '../../lib/csv-export.ts';
import {
  generateWhatsAppLeaveRecap,
  copyTextToClipboard,
  EMPLOYMENT_TYPE_LABELS,
} from '../../lib/whatsapp-recap.ts';
import { LeaveRequestIllustration } from '../common/Illustrations.tsx';
import { Tooltip } from '../ui/tooltip.tsx';
import { SimpleProfileModal, SimpleProfileData } from '../common/SimpleProfileModal.tsx';
import { openAttachmentDirectly } from '../../lib/open-media.ts';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';

interface TeamLeaveApprovalsProps {
  currentUser: User;
  leaves?: LeaveRequest[];
  leaveRequests?: LeaveRequest[];
  onRefresh?: () => void;
  onDelete?: (id: string) => void;
}

export function TeamLeaveApprovals({
  currentUser,
  leaves: propLeaves,
  leaveRequests: propLeaveRequests,
  onRefresh,
  onDelete,
}: TeamLeaveApprovalsProps) {
  const rawLeaves = propLeaves || propLeaveRequests;
  // Hanya tampilkan izin yang benar-benar diajukan oleh pengguna/karyawan (mengecualikan perubahan status yang ditetapkan sepihak oleh admin di edit presensi)
  const leaves = useMemo(() => {
    const list = rawLeaves || AppStorage.getLeaveRequests();
    return list.filter(isEmployeeSubmittedLeave);
  }, [rawLeaves]);

  const notifyUpdated = () => {
    if (onRefresh) onRefresh();
  };

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL'); // Default to ALL (tanpa filter otomatis saat pertama kali dibuka)
  const [specificDateFilter, setSpecificDateFilter] = useState('');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [selectedLeaveDetail, setSelectedLeaveDetail] = useState<LeaveRequest | null>(null);

  const activeFilterCount =
    (filterCategory !== 'ALL' ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0) +
    (specificDateFilter !== '' ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0;

  // Delete & Reject Dialogs
  const [isRejectModalFullScreen, setIsRejectModalFullScreen] = useState(false);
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

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [simpleProfilePopup, setSimpleProfilePopup] = useState<SimpleProfileData | null>(null);
  const allUsers = useMemo(() => AppStorage.getUsers(), []);

  const formatShortDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }).format(d).replace(/[\u202f\u00a0\s]+/g, ' ').trim();
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const formatPeriodAndDuration = (start: string, end: string, days: number) => {
    const s = formatShortDate(start);
    if (!end || start === end) {
      return `${s} • ${days} Hari`;
    }
    const e = formatShortDate(end);
    return `${s} – ${e} • ${days} Hari`;
  };

  const handleApprove = (id: string) => {
    AppStorage.approveLeave(id, currentUser.name);
    notifyUpdated();
  };

  const handleReject = () => {
    if (rejectDialog.leaveId) {
      AppStorage.rejectLeave(
        rejectDialog.leaveId,
        rejectDialog.reason || 'Ditolak oleh Administrator',
        currentUser.name
      );
      setRejectDialog({ isOpen: false, leaveId: '', userName: '', reason: '' });
      notifyUpdated();
    }
  };



  const handleCopyWA = async (leave: LeaveRequest) => {
    const text = generateWhatsAppLeaveRecap(leave);
    const success = await copyTextToClipboard(text);
    if (success) {
      setCopiedId(leave.id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const categoryLabels: Record<string, string> = {
    LEAVE: 'Izin / Cuti',
    WFH: 'WFH',
    SICK: 'Sakit',
    BUSINESS_TRIP: 'Dinas Luar',
    ANNUAL: 'Izin / Cuti',
  };

  const getCategoryBadgeClass = (cat: string) => {
    switch (cat) {
      case 'LEAVE':
      case 'ANNUAL':
        return 'bg-[#DCFCE7] text-[#15803D]';
      case 'WFH':
        return 'bg-[#FEF3C7] text-[#B45309]';
      case 'SICK':
        return 'bg-[#FFEDD5] text-[#C2410C]';
      case 'BUSINESS_TRIP':
        return 'bg-[#E0E7FF] text-[#4338CA]';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  const pendingCount = useMemo(() => leaves.filter((l) => l.status === 'PENDING').length, [leaves]);
  const approvedCount = useMemo(() => leaves.filter((l) => l.status === 'APPROVED').length, [leaves]);
  const rejectedCount = useMemo(() => leaves.filter((l) => l.status === 'REJECTED').length, [leaves]);

  const filteredLeaves = useMemo(() => {
    return leaves.filter((l) => {
      // Filter search
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        (l.userName || '').toLowerCase().includes(q) ||
        (l.department && l.department.toLowerCase().includes(q)) ||
        (l.reason || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;

      // Filter Kategori
      if (filterCategory !== 'ALL' && l.category !== filterCategory) return false;

      // Filter Status
      if (filterStatus !== 'ALL' && l.status !== filterStatus) return false;

      // Filter Tanggal
      if (specificDateFilter) {
        const inRange =
          (l.startDate <= specificDateFilter && specificDateFilter <= l.endDate) ||
          (l.appliedAt && l.appliedAt.includes(specificDateFilter));
        if (!inRange) return false;
      }

      return true;
    }).sort((a, b) => (b.appliedAt || b.startDate).localeCompare(a.appliedAt || a.startDate));
  }, [leaves, searchTerm, filterCategory, filterStatus, specificDateFilter]);

  // Pagination Persetujuan Izin Tim (10 data per halaman)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterCategory, filterStatus, specificDateFilter]);

  const totalPages = Math.ceil(filteredLeaves.length / ITEMS_PER_PAGE) || 1;
  const paginatedLeaves = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredLeaves.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredLeaves, currentPage]);

  const handleExportSpreadsheet = () => {
    downloadLeaveSpreadsheet(filteredLeaves, 'Persetujuan Izin Tim');
  };


  const handleOpenAttachment = (e: React.MouseEvent, req: LeaveRequest) => {
    e.stopPropagation();
    // Jangan gunakan PDF dummy sebagai fallback — tampilkan error jika URL tidak tersedia
    if (!req.attachmentData) {
      alert('Lampiran tidak tersedia atau belum diunggah ke server.');
      return;
    }
    openAttachmentDirectly({
      url: req.attachmentData,
      name: req.attachmentName || 'Dokumen_Lampiran_Perizinan.pdf',
      type: 'FILE',
    });
  };

  return (
    <div className="space-y-4 font-sans antialiased">
      {/* FILTER & TABEL PENGAJUAN TIM (Opsi 3 — Minimalis Fokus Tinjau di Pop-up) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_8px_28px_-8px_rgba(15,23,42,0.08)] overflow-hidden">
        {/* Toolbar 1 Baris: Search + Popover Filter + Export */}
        <div className="p-4 sm:p-5 border-b border-slate-100 bg-white flex items-center gap-2.5">
          <div className="flex-1 min-w-0 flex items-center h-10 bg-slate-50 hover:bg-white focus-within:bg-white border border-slate-200 focus-within:border-[#1E3A8A] focus-within:ring-2 focus-within:ring-blue-100 rounded-full pl-3.5 pr-1.5 transition-all">
            <div className="relative flex items-center flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 shrink-0 mr-2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama karyawan, divisi, alasan..."
                className="w-full bg-transparent text-xs text-slate-900 placeholder-slate-400 outline-none font-medium pr-6"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-1 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  title="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="w-px h-5 bg-slate-200 mx-2 shrink-0" />

            {/* Filter Popover Trigger */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(!isMobileFilterOpen)}
                className={`h-7 px-3 inline-flex items-center gap-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isMobileFilterOpen || hasActiveFilters
                    ? 'bg-blue-50 text-[#1E3A8A]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Filter className="w-3.5 h-3.5 shrink-0" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#1E3A8A] text-white text-[10px] leading-none font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {isMobileFilterOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setIsMobileFilterOpen(false)}
                  />
                  <div className="absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-xl p-4 z-40 text-xs space-y-3.5 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="font-bold text-slate-900 text-xs">Filter Perizinan</span>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterCategory('ALL');
                            setFilterStatus('ALL');
                            setSpecificDateFilter('');
                          }}
                          className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-500">Kategori</label>
                      <div className="relative">
                        <select
                          value={filterCategory}
                          onChange={(e) => setFilterCategory(e.target.value)}
                          className="w-full h-9 appearance-none pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white cursor-pointer"
                        >
                          <option value="ALL">Semua Kategori</option>
                          <option value="LEAVE">Izin / Cuti</option>
                          <option value="WFH">WFH</option>
                          <option value="SICK">Sakit</option>
                          <option value="BUSINESS_TRIP">Dinas Luar</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-500">Status</label>
                      <div className="relative">
                        <select
                          value={filterStatus}
                          onChange={(e) => setFilterStatus(e.target.value)}
                          className="w-full h-9 appearance-none pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white cursor-pointer"
                        >
                          <option value="ALL">Semua Status</option>
                          <option value="PENDING">Menunggu Persetujuan</option>
                          <option value="APPROVED">Disetujui</option>
                          <option value="REJECTED">Ditolak</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-slate-500">Tanggal</label>
                        {specificDateFilter && (
                          <button
                            type="button"
                            onClick={() => setSpecificDateFilter('')}
                            className="text-[10px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                      <input
                        type="date"
                        value={specificDateFilter}
                        onChange={(e) => setSpecificDateFilter(e.target.value)}
                        className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white cursor-pointer"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Tombol Ekspor Rekap Spreadsheet */}
          <Tooltip content="Ekspor rekapitulasi daftar izin karyawan ke file spreadsheet (.XLS)" position="bottom">
            <button
              type="button"
              onClick={handleExportSpreadsheet}
              aria-label="Ekspor Rekap Spreadsheet"
              className="h-10 px-3 sm:px-4 bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-bold rounded-full transition-all shadow-xs cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 active:scale-95"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </Tooltip>
        </div>

        {/* TABEL MINIMALIS (Opsi 3: Klik baris untuk meninjau & memutuskan di drawer Opsi P1) */}
        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs border-collapse min-w-[640px] table-cards table-cards-detail">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Karyawan</th>
                <th className="py-3 px-3">Kategori</th>
                <th className="py-3 px-3">Periode</th>
                <th className="py-3 px-3 max-w-[160px] xl:max-w-[210px]">Alasan</th>
                <th className="py-3 px-4 text-center w-[1%] whitespace-nowrap">Status &amp; Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeaves.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-slate-400">
                    <LeaveRequestIllustration className="w-14 h-14 mx-auto opacity-75 mb-2" />
                    <p className="font-bold text-slate-600">Tidak ada pengajuan izin yang sesuai filter.</p>
                  </td>
                </tr>
              ) : (
                paginatedLeaves.map((req) => {
                  const isApproved = req.status === 'APPROVED';
                  const isRejected = req.status === 'REJECTED';
                  const matched = allUsers.find((u) => u.id === req.userId || u.name === req.userName);
                  const av = matched?.avatar || req.userAvatar;
                  const initials = (req.userName || 'K')
                    .trim()
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase();
                  const cleanPeriod =
                    req.startDate === req.endDate
                      ? formatShortDate(req.startDate)
                      : `${formatShortDate(req.startDate)} – ${formatShortDate(req.endDate)}`;

                  return (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedLeaveDetail(req)}
                      className="hover:bg-blue-50/30 transition-colors cursor-pointer group"
                      title="Klik untuk meninjau rincian permohonan izin"
                    >
                      <td className="cell-full py-3.5 px-4 xl:whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {av ? (
                            <img
                              src={av}
                              alt={req.userName}
                              className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 group-hover:text-[#1E3A8A] transition-colors text-xs">
                              {req.userName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {req.department || 'Staf Operasional'}
                            </p>
                          </div>
                          {/* Ponsel: status selalu di pojok kanan atas supaya susunan semua kartu sama */}
                          <span
                            className={`md:hidden ml-auto shrink-0 self-start px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
                              isApproved
                                ? 'bg-emerald-50 text-emerald-700'
                                : isRejected
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {isApproved ? 'Disetujui' : isRejected ? 'Ditolak' : 'Menunggu'}
                          </span>
                        </div>
                      </td>

                      <td data-label="Jenis izin" className="cell-row py-3.5 px-3 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-block ${getCategoryBadgeClass(req.category)}`}>
                          {categoryLabels[req.category]}
                        </span>
                      </td>

                      <td data-label="Tanggal" className="cell-row py-3.5 px-3 xl:whitespace-nowrap font-semibold text-slate-700">
                        {cleanPeriod}
                      </td>

                      <td data-label="Alasan" className="cell-stack py-3.5 px-3 max-w-[120px] xl:max-w-[210px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-slate-700 md:text-slate-600 line-clamp-3 md:line-clamp-1 md:truncate" title={req.reason}>
                            {req.reason}
                          </p>
                          {req.attachmentName && (
                            <button
                              type="button"
                              onClick={(e) => handleOpenAttachment(e, req)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E3A8A] hover:underline shrink-0 cursor-pointer"
                              title={`Buka ${req.attachmentName}`}
                            >
                              <Paperclip className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>

                      <td className={`${isApproved || isRejected ? 'cell-empty' : 'cell-actions'} py-3.5 px-4 text-center whitespace-nowrap`}>
                        <div className="flex md:inline-flex items-center justify-center gap-2">
                          {isApproved ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>Disetujui</span>
                              </span>
                              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E3A8A] transition-colors shrink-0" />
                            </>
                          ) : isRejected ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/80">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                <span>Ditolak</span>
                              </span>
                              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E3A8A] transition-colors shrink-0" />
                            </>
                          ) : (
                            <div
                              className="flex md:inline-flex w-full md:w-auto items-center justify-end md:justify-center gap-2 md:gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setRejectDialog({
                                    isOpen: true,
                                    leaveId: req.id,
                                    userName: req.userName,
                                    reason: '',
                                  })
                                }
                                className="flex-1 md:flex-none px-4 md:px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 text-xs font-bold transition-colors cursor-pointer active:scale-95"
                              >
                                Tolak
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApprove(req.id)}
                                className="flex-1 md:flex-none px-4 md:px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs active:scale-95"
                              >
                                Setujui
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer Persetujuan Izin Tim (Desain Sesuai Riwayat Presensi) */}
        <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-end gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage <= 1}
              aria-label="Halaman Sebelumnya"
              title="Halaman Sebelumnya"
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${
                currentPage <= 1
                  ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs hover:shadow-xs cursor-pointer active:scale-95'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="px-3 py-1 bg-slate-100 rounded-lg font-bold text-slate-700 text-xs">
              {currentPage} / {totalPages}
            </div>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage >= totalPages}
              aria-label="Halaman Selanjutnya"
              title="Halaman Selanjutnya"
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${
                currentPage >= totalPages
                  ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                  : 'bg-[#1E3A8A] hover:bg-[#172554] text-white border-[#1E3A8A] shadow-2xs hover:shadow-xs cursor-pointer active:scale-95'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL RINCIAN PERMOHONAN IZIN (Opsi P1 — Two-Tone Drawer, tanpa total hari) */}
      {selectedLeaveDetail && (() => {
        const matched = allUsers.find(
          (u) => u.id === selectedLeaveDetail.userId || u.name === selectedLeaveDetail.userName
        );
        const av = matched?.avatar || selectedLeaveDetail.userAvatar;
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

        const cleanPeriod =
          selectedLeaveDetail.startDate === selectedLeaveDetail.endDate
            ? formatShortDate(selectedLeaveDetail.startDate)
            : `${formatShortDate(selectedLeaveDetail.startDate)} – ${formatShortDate(selectedLeaveDetail.endDate)}`;

        return (
          <div className="fixed inset-0 z-50 flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200">
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
              onClick={() => setSelectedLeaveDetail(null)}
            />
            <div className="relative z-10 bg-[#F5F7FB] shadow-2xl flex flex-col min-h-0 overflow-hidden w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out font-sans">
              {/* Top Bar Putih */}
              <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${statusPillClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
                    <span>{statusLabel}</span>
                  </span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${getCategoryBadgeClass(selectedLeaveDetail.category)}`}>
                    {categoryLabels[selectedLeaveDetail.category]}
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

              {/* Body Two-Tone */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 custom-scrollbar">
                {/* Kartu 1: Profil Pemohon + Periode Izin */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-4">
                  <div
                    className="flex items-center justify-between gap-3 cursor-pointer group"
                    onClick={() => setSimpleProfilePopup({ name: selectedLeaveDetail.userName, avatar: av })}
                    title="Klik untuk melihat foto profil"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {av ? (
                        <img
                          src={av}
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
                          {selectedLeaveDetail.department || 'Divisi Tim'} ·{' '}
                          {EMPLOYMENT_TYPE_LABELS[selectedLeaveDetail.employmentType] ||
                            selectedLeaveDetail.employmentType ||
                            'Karyawan'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/60 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Periode Izin</p>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-900">{cleanPeriod}</p>
                  </div>
                </div>

                {/* Kartu 2: Alasan Pengajuan + Catatan Penolakan + Lampiran */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-3.5">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Alasan Pengajuan</p>
                    <div className="border-l-2 border-[#1E3A8A]/40 pl-3 py-0.5">
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {selectedLeaveDetail.reason}
                      </p>
                    </div>
                  </div>

                  {selectedLeaveDetail.rejectionReason && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-bold text-rose-500 uppercase tracking-wider">Catatan Penolakan</p>
                      <div className="border-l-2 border-rose-400 pl-3 py-0.5">
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {selectedLeaveDetail.rejectionReason}
                        </p>
                      </div>
                    </div>
                  )}

                  {selectedLeaveDetail.attachmentName && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Lampiran Dokumen</p>
                      <button
                        type="button"
                        onClick={(e) => handleOpenAttachment(e, selectedLeaveDetail)}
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

              {/* Footer Sticky (Hanya saat status PENDING) */}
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
                      handleApprove(selectedLeaveDetail.id);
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

      {/* MODAL TOLAK PENGAJUAN */}
      {rejectDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setRejectDialog({ isOpen: false, leaveId: '', userName: '', reason: '' })}
          />
          <div className="relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out font-sans">
            <div className="px-5 py-4 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-base text-slate-900 tracking-tight">
                  Tolak Pengajuan Izin
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Berikan alasan penolakan untuk {rejectDialog.userName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectDialog({ isOpen: false, leaveId: '', userName: '', reason: '' })}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Alasan Penolakan
                </label>
                <textarea
                  rows={4}
                  value={rejectDialog.reason}
                  onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
                  placeholder="Contoh: Jadwal bertabrakan dengan agenda proyek atau kuota perizinan divisi telah penuh..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:border-[#1E3A8A] focus:bg-white resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-100 bg-white flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={handleReject}
                className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-full text-xs shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                Konfirmasi Penolakan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pop Up Profil Singkat (Nama & Foto Orang) */}
      <SimpleProfileModal
        isOpen={!!simpleProfilePopup}
        onClose={() => setSimpleProfilePopup(null)}
        profile={simpleProfilePopup}
      />


    </div>
  );
}
