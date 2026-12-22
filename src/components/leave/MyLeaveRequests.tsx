import React, { useState, useMemo } from 'react';
import {
  CalendarDays,
  Plus,
  Maximize2,
  Minimize2,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  Upload,
  Check,
  X,
  Paperclip,
  ExternalLink,
  Mail,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar,
  FileSpreadsheet,
  Trash2,
  Loader2,
  Cloud,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { LeaveRequest, LeaveCategory, User } from '../../types/index.ts';
import { AppStorage } from '../../lib/storage.ts';
import { downloadLeaveSpreadsheet } from '../../lib/csv-export.ts';
import { LeaveRequestIllustration } from '../common/Illustrations.tsx';
import { uploadToCloudinary } from '../../lib/cloudinary.ts';
import { uploadHybridFile } from '../../lib/file-uploader.ts';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import { SimpleProfileModal, SimpleProfileData } from '../common/SimpleProfileModal.tsx';
import { openAttachmentDirectly } from '../../lib/open-media.ts';
import { findConflictingLeave, LEAVE_CATEGORY_LABEL, countWorkingDays } from '../../lib/attendance-status.ts';
import { EMPLOYMENT_TYPE_LABELS } from '../../lib/whatsapp-recap.ts';

interface MyLeaveRequestsProps {
  currentUser: User;
  leaves?: LeaveRequest[];
  leaveRequests?: LeaveRequest[];
  onRefresh?: () => void;
}

export function MyLeaveRequests({
  currentUser,
  leaves: propLeaves,
  leaveRequests: propLeaveRequests,
  onRefresh,
}: MyLeaveRequestsProps) {
  const leaves = propLeaves || propLeaveRequests || AppStorage.getLeaveRequests();

  const notifyUpdated = () => {
    if (onRefresh) onRefresh();
  };

  // Filter states
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [specificDateFilter, setSpecificDateFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'DESC' | 'ASC'>('DESC');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // Detail Modal & Cancel Modal
  const [selectedLeaveDetail, setSelectedLeaveDetail] = useState<LeaveRequest | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [isDetailModalFullScreen, setIsDetailModalFullScreen] = useState(false);
  const [simpleProfilePopup, setSimpleProfilePopup] = useState<SimpleProfileData | null>(null);

  // Form Modal Ajukan Izin Baru
  const [showModal, setShowModal] = useState(false);
  const [isFormModalFullScreen, setIsFormModalFullScreen] = useState(false);
  const [category, setCategory] = useState<LeaveCategory>('LEAVE');
  const [startDate, setStartDate] = useState(new Date().toISOString().substring(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().substring(0, 10));
  const [reason, setReason] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>();
  const [attachmentData, setAttachmentData] = useState<string | undefined>();
  const [attachmentType, setAttachmentType] = useState<string | undefined>();
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fileAlert, setFileAlert] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [emailDispatchedToast, setEmailDispatchedToast] = useState(false);

  // Format Tanggal Ringkas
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

  const formatCompactPeriod = (start: string, end: string) => {
    const s = formatShortDate(start);
    if (!end || start === end) return s;
    const e = formatShortDate(end);
    const sp = s.split(' ');
    const ep = e.split(' ');
    if (sp.length === 3 && ep.length === 3) {
      if (sp[1] === ep[1] && sp[2] === ep[2]) {
        return `${sp[0]}–${ep[0]} ${ep[1]} ${ep[2]}`;
      }
      if (sp[2] === ep[2]) {
        return `${sp[0]} ${sp[1]} – ${ep[0]} ${ep[1]} ${ep[2]}`;
      }
    }
    return `${s} – ${e}`;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileAlert(null);
      setIsUploadingAttachment(true);
      try {
        const result = await uploadHybridFile(file, { folder: 'absenku/perizinan' });
        setAttachmentName(result.name);
        setAttachmentType(result.type);
        setAttachmentData(result.url);
      } catch (err: any) {
        setFileAlert(err.message || 'Gagal mengunggah berkas lampiran.');
        setTimeout(() => setFileAlert(null), 4000);
      } finally {
        setIsUploadingAttachment(false);
      }
    }
  };

  const calculateDays = (start: string, end: string) => {
    return countWorkingDays(start, end);
  };

  const totalDays = calculateDays(startDate, endDate);

  // Deteksi tabrakan tanggal dengan pengajuan lain (menunggu / disetujui) secara langsung
  const liveConflict = showModal
    ? findConflictingLeave(
        AppStorage.getLeaveRequests(),
        { id: currentUser.id, name: currentUser.name },
        startDate,
        endDate
      )
    : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    if (liveConflict) return;
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      AppStorage.submitLeaveRequest(currentUser, {
        category,
        startDate,
        endDate,
        totalDays,
        reason,
        attachmentName,
        attachmentData,
        attachmentType,
      });
    } catch (err: any) {
      setIsSubmitting(false);
      setSubmitError(err?.message || 'Pengajuan gagal dikirim.');
      return;
    }

    setIsSubmitting(false);
    setSubmitError(null);
    setShowModal(false);
    setReason('');
    setAttachmentName(undefined);
    setAttachmentData(undefined);
    notifyUpdated();

    setEmailDispatchedToast(true);
    setTimeout(() => setEmailDispatchedToast(false), 4000);
  };

  const executeCancelLeave = (id: string) => {
    AppStorage.deleteLeaveRequest(id);
    setCancelTargetId(null);
    if (selectedLeaveDetail?.id === id) {
      setSelectedLeaveDetail(null);
    }
    notifyUpdated();
  };

  const handleOpenAttachment = (e: React.MouseEvent, req: LeaveRequest) => {
    e.stopPropagation();
    if (!req.attachmentData) {
      alert('Lampiran tidak tersedia atau berkas belum diunggah.');
      return;
    }
    openAttachmentDirectly({
      url: req.attachmentData,
      name: req.attachmentName || 'Dokumen_Lampiran_Perizinan.pdf',
      type: 'FILE',
    });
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
        return 'bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0]';
      case 'WFH':
        return 'bg-[#FEF3C7] text-[#B45309] hover:bg-[#FDE68A]';
      case 'SICK':
        return 'bg-[#FFEDD5] text-[#C2410C] hover:bg-[#FED7AA]';
      case 'BUSINESS_TRIP':
        return 'bg-[#E0E7FF] text-[#4338CA] hover:bg-[#C7D2FE]';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  // Filter perizinan (jika Super Admin, tampilkan seluruh tim untuk pemantauan)
  const myLeaves = useMemo(() => {
    if (currentUser.role === 'SUPER_ADMIN') {
      return leaves;
    }
    return leaves.filter((l) => l.userId === currentUser.id);
  }, [leaves, currentUser.id, currentUser.role]);

  const categoryCounts = useMemo(() => {
    let all = 0;
    let leave = 0;
    let wfh = 0;
    let sick = 0;
    let businessTrip = 0;

    myLeaves.forEach((l) => {
      all++;
      if (l.category === 'LEAVE' || (l.category as string) === 'ANNUAL') leave++;
      else if (l.category === 'WFH') wfh++;
      else if (l.category === 'SICK') sick++;
      else if (l.category === 'BUSINESS_TRIP') businessTrip++;
    });

    return { all, leave, wfh, sick, businessTrip };
  }, [myLeaves]);

  const filteredLeaves = useMemo(() => {
    let list = myLeaves.filter((l) => {
      if (
        filterCategory !== 'ALL' &&
        l.category !== filterCategory &&
        !(filterCategory === 'LEAVE' && (l.category as string) === 'ANNUAL')
      )
        return false;
      if (filterStatus !== 'ALL' && l.status !== filterStatus) return false;
      if (specificDateFilter) {
        const inRange =
          (l.startDate <= specificDateFilter && specificDateFilter <= l.endDate) ||
          (l.appliedAt && l.appliedAt.includes(specificDateFilter));
        if (!inRange) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const dateA = a.startDate || a.appliedAt || '';
      const dateB = b.startDate || b.appliedAt || '';
      return sortOrder === 'DESC' ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
    });

    return list;
  }, [myLeaves, filterCategory, filterStatus, specificDateFilter, sortOrder]);

  // Pagination 10 Teratas
  const [currentPage, setCurrentPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 10;

  React.useEffect(() => {
    setCurrentPage(1);
  }, [filterCategory, filterStatus, specificDateFilter, sortOrder]);

  const totalPages = Math.ceil(filteredLeaves.length / ITEMS_PER_PAGE) || 1;
  const paginatedLeaves = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredLeaves.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredLeaves, currentPage]);

  const handleExportSpreadsheet = () => {
    const categoryName =
      filterCategory === 'LEAVE'
        ? 'Izin / Cuti'
        : filterCategory === 'WFH'
        ? 'WFH'
        : filterCategory === 'SICK'
        ? 'Sakit'
        : filterCategory === 'BUSINESS_TRIP'
        ? 'Dinas Luar'
        : 'Semua Kategori';

    downloadLeaveSpreadsheet(filteredLeaves, categoryName);
  };

  return (
    <div className="space-y-4 font-sans antialiased">

      {currentUser.role === 'SUPER_ADMIN' && (
        <div className="bg-[#1E3A8A] rounded-2xl p-4 text-white shadow-2xs flex items-center gap-3">
          <div className="p-2 rounded-xl bg-amber-400/20 text-amber-300 shrink-0 border border-amber-400/30">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="font-extrabold text-xs sm:text-sm text-white">
              Mode Pemantauan Direksi (Super Admin)
            </p>
            <p className="text-[11px] text-slate-200">
              Super Admin tidak memerlukan pengajuan izin pribadi dan bertindak sebagai peninjau utama perizinan tim.
            </p>
          </div>
        </div>
      )}

      {/* HEADER ATAS: OPSI 7D — Ukuran card & kontrol disamakan dengan toolbar Tugas Saya */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs relative z-20 p-3 sm:p-3.5">
        {/* DESKTOP LAYOUT (lg:flex): 1 Baris h-10 seragam Tugas Saya */}
        <div className="hidden lg:flex items-center justify-between gap-3 w-full">
          {/* Kapsul 3 Filter (h-10 rounded-full) */}
          <div className="flex-1 min-w-0 flex items-center h-10 bg-[#F8FAFC] hover:bg-white border border-slate-200 rounded-full pl-3.5 pr-2 gap-1.5 transition-all">
            {/* Filter 1: Kategori */}
            <div className="relative flex items-center shrink-0">
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className={`h-8 pl-2.5 pr-7 rounded-full text-xs font-bold outline-none cursor-pointer appearance-none transition-colors ${
                  filterCategory !== 'ALL'
                    ? 'bg-blue-50 text-[#1E3A8A]'
                    : 'bg-transparent text-slate-700 hover:bg-slate-100'
                }`}
                title="Filter berdasarkan kategori"
              >
                <option value="ALL">Kategori: Semua ({categoryCounts.all})</option>
                <option value="LEAVE">Izin / Cuti ({categoryCounts.leave})</option>
                <option value="WFH">WFH ({categoryCounts.wfh})</option>
                <option value="SICK">Sakit ({categoryCounts.sick})</option>
                <option value="BUSINESS_TRIP">Dinas Luar ({categoryCounts.businessTrip})</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
            </div>

            <span className="w-px h-5 bg-slate-200 mx-1 shrink-0" />

            {/* Filter 2: Pilih Tanggal */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setDateFilterOpen(!dateFilterOpen)}
                className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  specificDateFilter
                    ? 'bg-blue-50 text-[#1E3A8A]'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                <span>
                  {specificDateFilter
                    ? specificDateFilter.split('-').reverse().join('/')
                    : 'Tanggal'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${
                    dateFilterOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {dateFilterOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDateFilterOpen(false)}
                  />
                  <div className="absolute left-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-lg p-3.5 z-40 text-xs animate-in fade-in zoom-in-95 duration-150 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Cari Berdasarkan Tanggal
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          value={specificDateFilter}
                          onChange={(e) => setSpecificDateFilter(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                        />
                        {specificDateFilter && (
                          <button
                            type="button"
                            onClick={() => setSpecificDateFilter('')}
                            className="px-2 py-1 text-[11px] font-bold text-[#1E3A8A] hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-1" />
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Urutan Tanggal
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSortOrder('DESC');
                        setDateFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        sortOrder === 'DESC'
                          ? 'bg-blue-50 text-[#1E3A8A] font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Terbaru ke Terlama
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSortOrder('ASC');
                        setDateFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        sortOrder === 'ASC'
                          ? 'bg-blue-50 text-[#1E3A8A] font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Terlama ke Terbaru
                    </button>
                  </div>
                </>
              )}
            </div>

            <span className="w-px h-5 bg-slate-200 mx-1 shrink-0" />

            {/* Filter 3: Status */}
            <div className="relative flex items-center shrink-0">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className={`h-8 pl-2.5 pr-7 rounded-full text-xs font-bold outline-none cursor-pointer appearance-none transition-colors ${
                  filterStatus !== 'ALL'
                    ? 'bg-blue-50 text-[#1E3A8A]'
                    : 'bg-transparent text-slate-700 hover:bg-slate-100'
                }`}
                title="Filter berdasarkan status"
              >
                <option value="ALL">Status: Semua</option>
                <option value="APPROVED">Disetujui</option>
                <option value="PENDING">Menunggu</option>
                <option value="REJECTED">Ditolak</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
            </div>
          </div>

          {/* Sisi Kanan: Export Pill Navy + Buat Pengajuan (h-10) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportSpreadsheet}
              title="Ekspor Laporan Spreadsheet (.XLS)"
              aria-label="Ekspor Laporan Spreadsheet"
              className="h-10 px-4 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] text-white font-bold text-xs rounded-full transition-all shadow-2xs cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="h-10 px-4 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] text-white font-bold text-xs rounded-full transition-all shadow-2xs cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span>Buat Pengajuan</span>
            </button>
          </div>
        </div>

        {/* MOBILE & TABLET LAYOUT (lg:hidden): 2 Baris */}
        <div className="lg:hidden space-y-2.5">
          {/* Row 1: Tombol Buat Pengajuan Baru & Export Pill */}
          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] text-white font-bold text-xs px-4 rounded-full transition-all cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Buat Pengajuan</span>
            </button>

            <button
              type="button"
              onClick={handleExportSpreadsheet}
              title="Ekspor Laporan Spreadsheet (.XLS)"
              aria-label="Ekspor Laporan Spreadsheet"
              className="h-10 px-4 bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold text-xs rounded-full transition-all shadow-xs cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 active:scale-95"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export</span>
            </button>
          </div>

          {/* Row 2: Filter Pilih Tanggal dan Semua Status di Bawah (Sejajar 2 Kolom) */}
          <div className="grid grid-cols-2 gap-2 w-full">
            {/* Tombol Pilih Tanggal Mobile */}
            <div className="relative w-full">
              <button
                type="button"
                onClick={() => setDateFilterOpen(!dateFilterOpen)}
                className={`w-full flex items-center justify-between gap-1.5 font-semibold text-xs px-3 h-11 rounded-xl transition-all cursor-pointer shadow-2xs border ${
                  specificDateFilter
                    ? 'bg-blue-50 border-blue-300 text-[#1E3A8A] font-bold ring-1 ring-blue-300/40'
                    : 'bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className={`w-3.5 h-3.5 shrink-0 ${specificDateFilter ? 'text-[#1E3A8A]' : 'text-slate-500'}`} />
                  <span className="truncate">
                    {specificDateFilter
                      ? `${specificDateFilter.split('-').reverse().join('/')}`
                      : 'Pilih Tanggal'}
                  </span>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                    dateFilterOpen ? 'rotate-180' : ''
                  } ${specificDateFilter ? 'text-[#1E3A8A]' : 'text-slate-500'}`}
                />
              </button>

              {dateFilterOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDateFilterOpen(false)}
                  />
                  <div className="absolute left-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200  p-3.5 z-40 text-xs animate-in fade-in zoom-in-95 duration-150 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Cari Berdasarkan Tanggal
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          value={specificDateFilter}
                          onChange={(e) => setSpecificDateFilter(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                        />
                        {specificDateFilter && (
                          <button
                            type="button"
                            onClick={() => setSpecificDateFilter('')}
                            className="px-2 py-1 text-[11px] font-bold text-[#1E3A8A] hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-1" />
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Urutan Tanggal
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSortOrder('DESC');
                        setDateFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        sortOrder === 'DESC'
                          ? 'bg-blue-50 text-[#1E3A8A] font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Terbaru ke Terlama
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSortOrder('ASC');
                        setDateFilterOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        sortOrder === 'ASC'
                          ? 'bg-blue-50 text-[#1E3A8A] font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Terlama ke Terbaru
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Filter Status Mobile */}
            <div
              className={`relative w-full flex items-center h-11 rounded-xl border transition-all shadow-2xs ${
                filterStatus !== 'ALL'
                  ? 'bg-blue-50 border-blue-300 text-[#1E3A8A] font-bold ring-1 ring-blue-300/40'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className={`w-full h-full pl-3 pr-8 bg-transparent text-xs font-semibold outline-none cursor-pointer appearance-none truncate ${
                  filterStatus !== 'ALL' ? 'text-[#1E3A8A] font-bold' : 'text-slate-800'
                }`}
                title="Filter berdasarkan status"
              >
                <option value="ALL">Semua Status</option>
                <option value="APPROVED">Disetujui</option>
                <option value="PENDING">Menunggu Persetujuan</option>
                <option value="REJECTED">Ditolak</option>
              </select>
              <ChevronDown
                className={`w-3.5 h-3.5 absolute right-3 pointer-events-none shrink-0 ${
                  filterStatus !== 'ALL' ? 'text-[#1E3A8A]' : 'text-slate-500'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* FILTER CATEGORY (Mobile) & LIST CONTAINER (Opsi 7D) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden select-none">
        {/* Pill Kategori khusus Mobile & Tablet (di Desktop >= lg sudah menyatu di kapsul atas) */}
        <div className="lg:hidden p-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar py-0.5 max-w-full">
            <button
              type="button"
              onClick={() => setFilterCategory('ALL')}
              className={`px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer shrink-0 ${
                filterCategory === 'ALL'
                  ? 'bg-[#1E3A8A] text-white font-bold shadow-2xs'
                  : 'bg-blue-50/80 text-[#1E3A8A] hover:bg-blue-100 font-semibold'
              }`}
            >
              Semua ({categoryCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory(filterCategory === 'LEAVE' ? 'ALL' : 'LEAVE')}
              className={`px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer shrink-0 ${
                filterCategory === 'LEAVE'
                  ? 'bg-[#1E3A8A] text-white font-bold shadow-2xs'
                  : 'bg-blue-50/80 text-[#1E3A8A] hover:bg-blue-100 font-semibold'
              }`}
            >
              Izin / Cuti ({categoryCounts.leave})
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory(filterCategory === 'WFH' ? 'ALL' : 'WFH')}
              className={`px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer shrink-0 ${
                filterCategory === 'WFH'
                  ? 'bg-[#1E3A8A] text-white font-bold shadow-2xs'
                  : 'bg-blue-50/80 text-[#1E3A8A] hover:bg-blue-100 font-semibold'
              }`}
            >
              WFH ({categoryCounts.wfh})
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory(filterCategory === 'SICK' ? 'ALL' : 'SICK')}
              className={`px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer shrink-0 ${
                filterCategory === 'SICK'
                  ? 'bg-[#1E3A8A] text-white font-bold shadow-2xs'
                  : 'bg-blue-50/80 text-[#1E3A8A] hover:bg-blue-100 font-semibold'
              }`}
            >
              Sakit ({categoryCounts.sick})
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory(filterCategory === 'BUSINESS_TRIP' ? 'ALL' : 'BUSINESS_TRIP')}
              className={`px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer shrink-0 ${
                filterCategory === 'BUSINESS_TRIP'
                  ? 'bg-[#1E3A8A] text-white font-bold shadow-2xs'
                  : 'bg-blue-50/80 text-[#1E3A8A] hover:bg-blue-100 font-semibold'
              }`}
            >
              Dinas Luar ({categoryCounts.businessTrip})
            </button>
          </div>
        </div>

        {/* LIST BARIS MINIMALIS (Opsi 7D: Soft Pill Kategori + Periode & Diajukan + Alasan + Status + Panah) */}
        <div className="px-3 py-2 sm:px-5 divide-y divide-slate-100">
          {filteredLeaves.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              <div className="flex flex-col items-center justify-center space-y-2">
                <LeaveRequestIllustration className="w-16 h-16 opacity-75" />
                <p className="font-semibold text-slate-600 text-xs">
                  Belum ada riwayat pengajuan izin pribadi.
                </p>
              </div>
            </div>
          ) : (
            paginatedLeaves.map((req) => {
              const isApproved = req.status === 'APPROVED';
              const isRejected = req.status === 'REJECTED';
              const appliedDateStr = formatShortDate(req.appliedAt ? req.appliedAt.substring(0, 10) : req.startDate);

              return (
                <div
                  key={req.id}
                  onClick={() => setSelectedLeaveDetail(req)}
                  className="group grid grid-cols-1 md:grid-cols-[124px_215px_1fr_118px_20px] items-start md:items-center gap-2 md:gap-3 py-3.5 px-2.5 rounded-2xl hover:bg-slate-50/90 transition-colors duration-150 cursor-pointer"
                >
                  {/* 1. Soft Pill Kategori */}
                  <div className="flex items-center justify-between md:block">
                    <span className={`px-3 py-1 rounded-full text-[11px] font-bold inline-block ${getCategoryBadgeClass(req.category)}`}>
                      {categoryLabels[req.category] || req.category}
                    </span>
                    {/* Status pada Mobile */}
                    <div className="md:hidden">
                      {isApproved ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                          Disetujui
                        </span>
                      ) : isRejected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700">
                          <X className="w-3 h-3 stroke-[2.5]" />
                          Ditolak
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700">
                          <Clock className="w-3 h-3" />
                          Menunggu
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 2. Periode + Subteks Diajukan */}
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-xs sm:text-[13px] leading-snug">
                      {formatCompactPeriod(req.startDate, req.endDate)}
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                      Diajukan {appliedDateStr}
                    </p>
                  </div>

                  {/* 3. Alasan & Lampiran */}
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-slate-600 font-medium line-clamp-1" title={req.reason}>
                      "{req.reason}"
                    </p>
                    {req.attachmentName && (
                      <button
                        type="button"
                        onClick={(e) => handleOpenAttachment(e, req)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1E3A8A] hover:text-[#172554] hover:underline cursor-pointer"
                        title={`Buka ${req.attachmentName}`}
                      >
                        <Paperclip className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[180px]">{req.attachmentName}</span>
                        <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
                      </button>
                    )}
                    {req.rejectionReason && (
                      <p className="text-[11px] text-rose-600 italic line-clamp-1">
                        Catatan Penolakan: "{req.rejectionReason}"
                      </p>
                    )}
                  </div>

                  {/* 4. Status Persetujuan (Desktop) */}
                  <div className="hidden md:flex justify-end">
                    {isApproved ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                        <Check className="w-3 h-3 stroke-[2.5]" />
                        <span>Disetujui</span>
                      </span>
                    ) : isRejected ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700">
                        <X className="w-3 h-3 stroke-[2.5]" />
                        <span>Ditolak</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700">
                        <Clock className="w-3 h-3" />
                        <span>Menunggu</span>
                      </span>
                    )}
                  </div>

                  {/* 5. Panah Detail */}
                  <div className="hidden md:flex justify-end text-slate-300 group-hover:text-[#1E3A8A] transition-colors">
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Pagination Ringkas */}
        <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-end gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage <= 1}
              aria-label="Halaman Sebelumnya"
              title="Halaman Sebelumnya"
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                currentPage <= 1
                  ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 cursor-pointer active:scale-95'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2.5 py-1 font-bold text-slate-600 text-xs tabular-nums">
              {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage >= totalPages}
              aria-label="Halaman Selanjutnya"
              title="Halaman Selanjutnya"
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                currentPage >= totalPages
                  ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                  : 'bg-[#1E3A8A] hover:bg-[#172554] text-white border-[#1E3A8A] cursor-pointer active:scale-95'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL BATALKAN / HAPUS PENGAJUAN */}
      {cancelTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setCancelTargetId(null)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Batalkan Pengajuan?
                </h3>
                <p className="text-xs text-slate-500 pt-1 leading-relaxed">
                  Pengajuan yang masih berstatus menunggu dapat dibatalkan dan akan langsung dihapus dari sistem.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelTargetId(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => executeCancelLeave(cancelTargetId)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs active:scale-95"
              >
                Ya, Batalkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL FORM PENGAJUAN BARU */}
      {showModal && (
        <div
          className={`fixed inset-0 z-50 flex animate-in fade-in duration-200 ${
            isFormModalFullScreen
              ? 'items-center justify-center p-0'
              : 'justify-end items-center p-2.5 sm:p-4 md:p-5'
          }`}
        >
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setShowModal(false)}
          />
          <div
            className={`relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans ${
              isFormModalFullScreen
                ? 'w-full h-full max-w-none max-h-none rounded-none border-0'
                : 'w-full max-w-md sm:max-w-lg h-full max-h-[calc(100vh-1.25rem)] sm:max-h-[calc(100vh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out'
            }`}
          >
            {/* Header Drawer */}
            <div className="px-5 py-4 border-b border-slate-100 bg-white shrink-0">
              <div className="flex items-start justify-between gap-3">
                {/* Zoom Button di pojok kiri atas */}
                <div className="w-9 shrink-0 flex items-start">
                  <button
                    type="button"
                    onClick={() => setIsFormModalFullScreen(!isFormModalFullScreen)}
                    className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200/80 transition-colors cursor-pointer shrink-0 mt-0.5"
                    title={isFormModalFullScreen ? "Perkecil Tampilan" : "Perbesar Layar Penuh"}
                  >
                    {isFormModalFullScreen ? (
                      <Minimize2 className="w-4 h-4 text-slate-600" />
                    ) : (
                      <Maximize2 className="w-4 h-4 text-slate-600" />
                    )}
                  </button>
                </div>

                {/* Judul & Subjudul diposisikan di tengah persis seperti di pop up card tugas */}
                <div className="flex-1 min-w-0 text-center px-1 sm:px-3 space-y-1 flex flex-col items-center justify-center pt-1.5 sm:pt-2">
                  <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 tracking-tight leading-snug max-w-2xl">
                    Formulir Pengajuan Perizinan Baru
                  </h2>
                  <p className="text-slate-500 text-[11px] sm:text-xs leading-relaxed font-normal whitespace-pre-wrap max-w-2xl">
                    Isi formulir berikut untuk mengajukan cuti, perizinan, sakit, atau dinas luar.
                  </p>
                </div>

                {/* Container Tombol Tutup Panel di pojok kanan atas */}
                <div className="w-9 shrink-0 flex items-start justify-end">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0 mt-0.5"
                    title="Tutup Panel"
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600" />
                  </button>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs sm:text-sm">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Kategori Perizinan *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LeaveCategory)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 text-xs sm:text-sm cursor-pointer outline-none focus:border-[#1E3A8A] focus:bg-white"
                  >
                    <option value="LEAVE">Izin / Cuti</option>
                    <option value="WFH">Work From Home (WFH)</option>
                    <option value="SICK">Sakit (Surat Dokter Opsional)</option>
                    <option value="BUSINESS_TRIP">Dinas Luar (Kunjungan Proyek/Klien)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Tanggal Mulai *</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        const v = e.target.value;
                        setStartDate(v);
                        if (v && endDate < v) setEndDate(v);
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 font-medium cursor-pointer outline-none focus:border-[#1E3A8A] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Tanggal Selesai *</label>
                    <input
                      type="date"
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 font-medium cursor-pointer outline-none focus:border-[#1E3A8A] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200/80 text-xs text-[#1E3A8A] font-medium">
                  Total durasi pengajuan: <strong className="text-[#172554] font-bold">{totalDays} Hari Kerja</strong>
                </div>

                {liveConflict && (
                  <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-800 font-medium leading-relaxed">
                    Tanggal ini bertabrakan dengan pengajuan{' '}
                    <strong>{LEAVE_CATEGORY_LABEL[liveConflict.category]}</strong> ({liveConflict.startDate}
                    {liveConflict.endDate !== liveConflict.startDate ? ` s/d ${liveConflict.endDate}` : ''}) yang{' '}
                    {liveConflict.status === 'APPROVED' ? 'sudah disetujui' : 'masih menunggu persetujuan'}. Batalkan
                    pengajuan tersebut atau pilih tanggal lain.
                  </div>
                )}
                {submitError && !liveConflict && (
                  <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-800 font-medium leading-relaxed">
                    {submitError}
                  </div>
                )}


                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Alasan &amp; Keterangan Lengkap *</label>
                  <textarea
                    rows={4}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Tuliskan alasan permohonan atau agenda dinas luar Anda..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:border-[#1E3A8A] focus:bg-white resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Lampiran Dokumen Surat (Opsional)</label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      isUploadingAttachment
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 cursor-pointer'
                    }`}>
                      {isUploadingAttachment ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
                      ) : (
                        <Upload className="w-4 h-4 text-slate-600" />
                      )}
                      <span>{isUploadingAttachment ? 'Mengunggah...' : 'Pilih Berkas'}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        disabled={isUploadingAttachment}
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>

                    {isUploadingAttachment && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1E3A8A] text-[11px] font-medium border border-blue-200 animate-pulse">
                        <Cloud className="w-3.5 h-3.5" />
                        Mengunggah ke Cloudinary...
                      </span>
                    )}

                    {!isUploadingAttachment && attachmentName && (
                      <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-medium border border-emerald-200 max-w-full">
                        <Paperclip className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate max-w-[200px]">{attachmentName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setAttachmentName(undefined);
                            setAttachmentData(undefined);
                            setAttachmentType(undefined);
                          }}
                          className="text-emerald-700 hover:text-emerald-950 p-0.5 rounded hover:bg-emerald-100"
                          title="Hapus berkas"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {!isUploadingAttachment && !attachmentName && (
                      <span className="text-xs text-slate-400">
                        Belum ada berkas dipilih (Maks 15MB, PDF/JPG/PNG)
                      </span>
                    )}
                  </div>
                  {fileAlert && (
                    <div className="flex items-center gap-2 mt-2 px-3 py-2 text-xs text-rose-700 bg-rose-50 border border-rose-200/90 rounded-xl animate-in fade-in duration-200 shadow-2xs">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                      <span className="font-medium">{fileAlert}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-end shrink-0">
                <button
                  type="submit"
                  disabled={isSubmitting || isUploadingAttachment || !!liveConflict}
                  className="px-6 py-2.5 bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold rounded-full text-xs shadow-xs cursor-pointer active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {(isSubmitting || isUploadingAttachment) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isUploadingAttachment ? 'Mengunggah Lampiran...' : isSubmitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DRAWER DETAIL PENGAJUAN IZIN (Opsi P1 — Two-Tone, Tanpa Ikon Fullscreen) */}
      {selectedLeaveDetail && (() => {
        const leaveStatus = selectedLeaveDetail.status;
        const statusPillClass =
          leaveStatus === 'APPROVED'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : leaveStatus === 'REJECTED'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-amber-50 text-amber-800 border-amber-200';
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
        const av = currentUser.avatar || selectedLeaveDetail.userAvatar;
        const initials = (currentUser.name || 'K')
          .trim()
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .substring(0, 2)
          .toUpperCase();
        const formatLongId = (dateStr: string) => {
          if (!dateStr) return '-';
          try {
            const [y, m, d] = dateStr.split('-').map(Number);
            return new Intl.DateTimeFormat('id-ID', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }).format(new Date(y, m - 1, d));
          } catch {
            return formatShortDate(dateStr);
          }
        };
        const cleanPeriod =
          selectedLeaveDetail.startDate === selectedLeaveDetail.endDate
            ? formatLongId(selectedLeaveDetail.startDate)
            : `${formatLongId(selectedLeaveDetail.startDate)} – ${formatLongId(selectedLeaveDetail.endDate)}`;

        return (
          <div className="fixed inset-0 z-50 flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200">
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
              onClick={() => setSelectedLeaveDetail(null)}
            />
            <div className="relative z-10 bg-[#F5F7FB] shadow-2xl flex flex-col min-h-0 overflow-hidden w-full max-w-md sm:max-w-lg h-full max-h-[calc(100vh-1.25rem)] sm:max-h-[calc(100vh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out font-sans">
              {/* Top Bar Putih (Status + Kategori + Tutup, tanpa ikon full-screen) */}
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
                    className="flex items-center gap-3 cursor-pointer group"
                    onClick={() => setSimpleProfilePopup({ name: currentUser.name, avatar: av })}
                    title="Klik untuk melihat foto profil"
                  >
                    {av ? (
                      <img
                        src={av}
                        alt={currentUser.name}
                        className="w-11 h-11 rounded-2xl object-cover border border-slate-200 shrink-0 group-hover:ring-2 group-hover:ring-blue-200 transition-all"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#1E3A8A] transition-colors truncate">
                        {currentUser.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {currentUser.department || 'Divisi Tim'} ·{' '}
                        {EMPLOYMENT_TYPE_LABELS[currentUser.employmentType] ||
                          currentUser.employmentType ||
                          'Karyawan'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/60 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Periode Izin</p>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-900">{cleanPeriod}</p>
                  </div>
                </div>

                {/* Kartu 2: Alasan Pengajuan + Catatan Penolakan / Lampiran */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-3.5">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Alasan Pengajuan</p>
                    <div className="border-l-2 border-[#1E3A8A]/40 pl-3 py-0.5">
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {selectedLeaveDetail.reason}
                      </p>
                    </div>
                  </div>

                  {leaveStatus === 'REJECTED' && selectedLeaveDetail.rejectionReason && (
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
                <div className="px-5 py-3.5 bg-white border-t border-slate-100 flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => executeCancelLeave(selectedLeaveDetail.id)}
                    className="w-full h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-xs active:scale-[0.98]"
                  >
                    Batalkan Pengajuan Ini
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {/* Toast Notifikasi Berkas (Otomatis Hilang 4 Detik, Tanpa Icon Silang) */}
      {fileAlert && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl  flex items-center gap-2.5 text-xs sm:text-sm font-semibold animate-in fade-in slide-in-from-top-3 duration-200">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{fileAlert}</span>
        </div>
      )}

      {/* Pop Up Profil Simpel (Foto dan Nama Saja) */}
      <SimpleProfileModal
        isOpen={!!simpleProfilePopup}
        onClose={() => setSimpleProfilePopup(null)}
        profile={simpleProfilePopup}
      />
    </div>
  );
}
