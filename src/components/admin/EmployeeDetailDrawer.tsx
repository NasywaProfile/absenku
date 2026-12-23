import React, { useState, useEffect } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  User as UserIcon,
  Mail,
  Phone,
  Building2,
  Calendar,
  CreditCard,
  MapPin,
  ShieldCheck,
  Check,
  Copy,
  Briefcase,
  HeartHandshake,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { User, EmploymentType, UserRole, AttendanceRecord, DailyTaskLog } from '../../types/index.ts';
import { EMPLOYMENT_TYPE_LABELS, copyTextToClipboard } from '../../lib/whatsapp-recap.ts';
import { formatIndonesianDateShort } from '../../lib/time-utils.ts';
import { PillSelect } from '../common/PillSelect.tsx';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';
import { ApiClient } from '../../lib/api-client.ts';
import { AppStorage } from '../../lib/storage.ts';

interface EmployeeDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  employee: User | null;
  currentUser?: User;
  attendanceHistory?: AttendanceRecord[];
  dailyTasks?: DailyTaskLog[];
  onUpdateRole?: (userId: string, newRole: UserRole) => void;
  onUpdateType?: (userId: string, newType: EmploymentType) => void;
  onToggleStatus?: (userId: string) => void;
  onDeleteUser?: (userId: string) => void;
}

export function EmployeeDetailDrawer({
  isOpen,
  onClose,
  employee,
  currentUser,
  onUpdateRole,
  onUpdateType,
  onToggleStatus,
  onDeleteUser,
}: EmployeeDetailDrawerProps) {
  // Hanya menampilkan tab Data Diri dan Finansial sesuai permintaan
  const [activeTab, setActiveTab] = useState<'DATA_DIRI' | 'FINANSIAL'>('DATA_DIRI');
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isSelf = Boolean(
    employee &&
    currentUser &&
    (employee.id === currentUser.id || employee.email?.toLowerCase() === currentUser.email?.toLowerCase())
  );
  const canDelete = Boolean(isSuperAdmin && employee && !isSelf);
  const canResetPassword = Boolean(
    employee &&
    (isSuperAdmin || (currentUser?.role === 'ADMIN' && employee.role === 'EMPLOYEE'))
  );

  const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || adminNewPassword.trim().length < 6) {
      setResetError('Kata sandi baru minimal terdiri dari 6 karakter.');
      return;
    }
    setResetLoading(true);
    setResetError(null);
    setResetSuccess(null);
    try {
      const cleanNewPassword = adminNewPassword.trim();
      // 1. Eksekusi reset kata sandi ke backend server MySQL VPS
      await ApiClient.adminResetPassword(employee.id, cleanNewPassword, employee.email);

      // 2. Jika backend sukses, perbarui juga state lokal agar konsisten
      AppStorage.adminResetUserPassword(employee.id, cleanNewPassword);
      setResetSuccess(`Kata sandi untuk "${employee.name}" berhasil diatur ulang di server.`);
      setTimeout(() => {
        setShowResetPasswordModal(false);
        setResetSuccess(null);
        setAdminNewPassword('');
      }, 1500);
    } catch (err: any) {
      if (err?.isNetworkError || err?.status === 0) {
        // Fallback hanya saat offline (gangguan jaringan)
        AppStorage.adminResetUserPassword(employee.id, adminNewPassword.trim());
        setResetSuccess(`Mode offline: Kata sandi untuk "${employee.name}" berhasil diatur ulang secara lokal.`);
        setTimeout(() => {
          setShowResetPasswordModal(false);
          setResetSuccess(null);
          setAdminNewPassword('');
        }, 1500);
      } else if (err?.status === 401) {
        setResetError('Sesi login admin telah kedaluwarsa. Silakan logout lalu login kembali sebagai Super Admin.');
      } else {
        // Tampilkan error asli server (404, 403, 422, 500) ke Super Admin agar tidak terjadi false-success
        setResetError(err?.message || 'Gagal mengatur ulang kata sandi di server. Pastikan rute backend VPS aktif.');
      }
    } finally {
      setResetLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setActiveTab('DATA_DIRI');
      setCopiedBank(false);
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

  if (!isOpen || !employee) return null;

  const handleCopyAccount = async (text?: string) => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedBank(true);
      setTimeout(() => setCopiedBank(false), 2000);
    }
  };

  const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    employee.name
  )}&background=1E3A8A&color=ffffff&size=256&bold=true`;
  const avatarSrc = employee.avatar && employee.avatar.trim() !== '' ? employee.avatar : fallbackAvatar;

  // Tanggal bergabung selalu akurat mengikuti tanggal pembuatan akun
  const getDisplayJoinDate = () => {
    let dateStr = employee.joinDate;
    if (!dateStr || dateStr === '-' || (dateStr === '2024-01-01' && employee.id !== 'usr_super_admin')) {
      if (employee.registeredAt && employee.registeredAt.trim().length >= 10) {
        dateStr = employee.registeredAt.trim().substring(0, 10);
      } else if (employee.id && employee.id.startsWith('usr_')) {
        const ts = parseInt(employee.id.replace('usr_', ''), 10);
        if (!isNaN(ts) && ts > 1000000000000) {
          const d = new Date(ts);
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          dateStr = `${y}-${m}-${day}`;
        }
      }
    }
    if (!dateStr || dateStr === '-') return '-';
    return formatIndonesianDateShort(dateStr) || dateStr;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity duration-300 cursor-pointer"
        onClick={onClose}
      />

      <div className="relative z-10 bg-[#F5F7FB] shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out">
        {/* Header Putih + Pill Tabs (Opsi D1 — tanpa ikon layar penuh) */}
        <div className="bg-white px-5 pt-4 pb-3.5 border-b border-slate-100 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {employee.avatar && employee.avatar.trim() !== '' ? (
                <img
                  src={avatarSrc}
                  alt={employee.name}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = fallbackAvatar;
                  }}
                  className="w-11 h-11 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  {(employee.name || 'K')
                    .trim()
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="font-extrabold text-base text-slate-900 truncate leading-snug">
                  {employee.name}
                </h3>
                <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                  {employee.department || 'Operasional'} · {EMPLOYMENT_TYPE_LABELS[employee.employmentType] || employee.employmentType}
                </p>
              </div>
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

          {/* Segmented Pill Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-full">
            <button
              type="button"
              onClick={() => setActiveTab('DATA_DIRI')}
              className={`py-1.5 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'DATA_DIRI'
                  ? 'bg-white text-[#1E3A8A] shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Data Diri</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('FINANSIAL')}
              className={`py-1.5 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'FINANSIAL'
                  ? 'bg-white text-[#1E3A8A] shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Finansial</span>
            </button>
          </div>
        </div>

        {/* Drawer Body Two-Tone (#F5F7FB + Kartu Putih Mengambang) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 custom-scrollbar">
          {/* TAB 1: DATA DIRI */}
          {activeTab === 'DATA_DIRI' && (
            <div className="space-y-3.5 animate-in fade-in duration-200 text-xs">
              {/* Kartu 1: Informasi Pekerjaan */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-2.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Informasi Pekerjaan</p>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500 font-medium shrink-0 mr-3">Departemen / Divisi</span>
                  <span className="font-bold text-slate-900 text-right">{employee.department || '-'}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Tipe Kepegawaian</span>
                  <PillSelect<EmploymentType>
                    value={employee.employmentType}
                    onChange={(type) => onUpdateType && onUpdateType(employee.id, type)}
                    label="Ubah tipe kepegawaian staf"
                    options={[
                      { value: 'INTERN', label: 'Magang' },
                      { value: 'CONTRACT', label: 'Karyawan Kontrak' },
                      { value: 'PERMANENT', label: 'Karyawan Tetap' },
                      { value: 'FREELANCE', label: 'Freelance' },
                    ]}
                  />
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Peran Akun</span>
                  <PillSelect<UserRole>
                    value={employee.role}
                    onChange={(role) => onUpdateRole && onUpdateRole(employee.id, role)}
                    label="Ubah peran akun staf"
                    className="bg-blue-50 hover:bg-blue-100 border-blue-200/80 text-[#1E3A8A]"
                    options={[
                      { value: 'EMPLOYEE', label: 'Karyawan' },
                      ...(isSuperAdmin
                        ? [
                            { value: 'ADMIN' as UserRole, label: 'Admin' },
                            { value: 'SUPER_ADMIN' as UserRole, label: 'Superadmin' },
                          ]
                        : []),
                    ]}
                  />
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Tanggal Bergabung</span>
                  <span className="font-bold text-slate-900">{getDisplayJoinDate()}</span>
                </div>
                <div className="flex items-center justify-between pt-1.5">
                  <span className="text-slate-500 font-medium">Status Akun</span>
                  <button
                    type="button"
                    onClick={() => onToggleStatus && onToggleStatus(employee.id)}
                    className={`text-[11px] font-bold px-3 py-1 rounded-full border inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ${
                      employee.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    }`}
                    title="Klik untuk mengubah status aktif karyawan"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        employee.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    <span>{employee.status === 'ACTIVE' ? 'Aktif' : 'Tidak Aktif'}</span>
                  </button>
                </div>
              </div>

              {/* Kartu 2: Kontak & Alamat */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-2.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Kontak &amp; Alamat</p>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Email Kantor</span>
                  <span className="font-bold text-slate-900 truncate">{employee.email}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">WhatsApp / Telepon</span>
                  <span className="font-bold text-slate-900">{employee.phone || '-'}</span>
                </div>
                <div className="flex items-start justify-between pt-1.5 gap-4">
                  <span className="text-slate-500 font-medium shrink-0">Alamat Domisili</span>
                  <span className="font-bold text-slate-900 text-right leading-snug">
                    {employee.address || '-'}
                  </span>
                </div>
              </div>

              {/* Kartu 3: Reset Kata Sandi (Langsung tampil di Data Diri tanpa perlu klik tombol dulu) */}
              {canResetPassword && (
                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      <span>Reset Kata Sandi</span>
                    </p>
                  </div>

                  {resetError && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-[11px] font-semibold">
                      {resetError}
                    </div>
                  )}

                  {resetSuccess && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-[11px] font-semibold">
                      {resetSuccess}
                    </div>
                  )}

                  <form onSubmit={handleAdminResetPassword} className="space-y-2.5">
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        required
                        value={adminNewPassword}
                        onChange={(e) => setAdminNewPassword(e.target.value)}
                        placeholder="Kata sandi baru (minimal 6 karakter)"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium outline-none focus:bg-white focus:border-[#1E3A8A] pr-10 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword(!showAdminPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1E3A8A] cursor-pointer"
                        title={showAdminPassword ? 'Sembunyikan' : 'Tampilkan'}
                      >
                        {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading || adminNewPassword.trim().length < 6}
                      className="w-full h-9 rounded-full bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-45 text-white font-bold text-xs cursor-pointer transition"
                    >
                      {resetLoading ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FINANSIAL */}
          {activeTab === 'FINANSIAL' && (
            <div className="space-y-3.5 animate-in fade-in duration-200 text-xs">
              <div className="relative overflow-hidden rounded-2xl p-5 bg-gradient-to-br from-[#1E3A8A] to-[#172554] text-white shadow-md space-y-4">
                <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/10 blur-xl pointer-events-none" />
                <div className="flex items-center gap-3 relative z-10">
                  <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4 text-white" />
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] text-blue-200 uppercase tracking-wider block font-semibold">
                      Rekening Payroll
                    </span>
                    <p className="font-bold text-sm text-white leading-snug mt-0.5">
                      {employee.bankName || 'BCA (Bank Central Asia)'}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 relative z-10">
                  <span className="text-[10px] text-blue-200 uppercase tracking-wider block font-semibold">
                    Nomor Rekening
                  </span>
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 text-lg sm:text-xl font-extrabold tracking-wide sm:tracking-wider text-white break-all">
                      {employee.bankAccountNumber || 'Belum diisi'}
                    </p>
                    {employee.bankAccountNumber && (
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(employee.bankAccountNumber)}
                        className="px-3 py-1 bg-white/20 hover:bg-white/30 text-white rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition shrink-0"
                        title="Salin Nomor Rekening"
                      >
                        {copiedBank ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-300" />
                            <span className="text-emerald-300">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-3.5 border-t border-white/15 relative z-10">
                  <span className="text-[10px] text-blue-200 uppercase tracking-wider block font-semibold">
                    Atas Nama
                  </span>
                  <p className="font-bold text-sm text-white leading-snug mt-0.5">
                    {employee.bankAccountHolder || employee.name}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Putih Sticky: Hapus Akun (hanya tampil jika canDelete) */}
        {canDelete && (
          <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex justify-end items-center shrink-0">
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-full font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Akun</span>
            </button>
          </div>
        )}
      </div>

      {showDeleteConfirm && (
        <ModernConfirmDialog
          isOpen={showDeleteConfirm}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            onClose();
            if (onDeleteUser) {
              onDeleteUser(employee.id);
            }
          }}
          title="Hapus Akun?"
          message={`Apakah Anda yakin ingin menghapus akun "${employee.name}"? Seluruh riwayat presensi, perizinan, dan tugas akun ini akan dihapus secara permanen.`}
          confirmText="Ya, Hapus Akun"
          cancelText="Batal"
          variant="danger"
        />
      )}
    </div>
  );
}
