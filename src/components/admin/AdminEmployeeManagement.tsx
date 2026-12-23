import React, { useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Search,
  Mail,
  Phone,
  Calendar,
  CreditCard,
  Shield,
  CheckCircle2,
  XCircle,
  MoreVertical,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  UserCheck,
  LayoutGrid,
  List,
  Lock,
  X,
  Check,
  Eye,
  Trash2,
  Filter,
} from 'lucide-react';
import { User, EmploymentType, UserRole } from '../../types/index.ts';
import { EMPLOYMENT_TYPE_LABELS } from '../../lib/whatsapp-recap.ts';
import { PillSelect } from '../common/PillSelect.tsx';
import { EmployeeDetailDrawer } from './EmployeeDetailDrawer.tsx';
import { AppStorage } from '../../lib/storage.ts';
import { ApiClient } from '../../lib/api-client.ts';
import { Tooltip } from '../ui/tooltip.tsx';
import { ModernConfirmDialog } from '../common/ModernConfirmDialog.tsx';

interface AdminEmployeeManagementProps {
  currentUser?: User;
  users: User[];
  leaves?: any;
  initialSubTab?: 'EMPLOYEES' | 'APPROVALS';
  onAddUser: (user: User) => void;
  onUpdateUser?: (user: User) => void;
  onDeleteUser?: (userId: string) => void;
  onUpdateRole?: (userId: string, newRole: UserRole) => void;
  onUpdateType?: (userId: string, newType: EmploymentType) => void;
  onToggleStatus?: (userId: string) => void;
  onApproveRegistration?: (userId: string, role?: UserRole) => void;
  onRejectRegistration?: (userId: string) => void;
  onPurgeAllExceptSuperAdmin?: () => void;
}

export function AdminEmployeeManagement({
  currentUser: propCurrentUser,
  users,
  leaves,
  initialSubTab,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onUpdateRole = (userId, newRole) => AppStorage.updateUserRole(userId, newRole),
  onUpdateType = (userId, newType) => AppStorage.updateEmploymentType(userId, newType),
  onToggleStatus = (userId) => AppStorage.toggleUserActiveStatus(userId),
  onApproveRegistration,
  onRejectRegistration,
  onPurgeAllExceptSuperAdmin,
}: AdminEmployeeManagementProps) {
  const currentUser = propCurrentUser || AppStorage.getCurrentUser() || users[0];
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const hasActiveFilters = filterType !== 'ALL' || filterStatus !== 'ALL';
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isAddModalFullScreen, setIsAddModalFullScreen] = useState(false);
  const [dialogMessage, setDialogMessage] = useState<{ title: string; message: string; variant: 'warning' | 'danger' | 'info' | 'success' } | null>(null);
  // Form Tambah Karyawan Baru
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDept, setNewDept] = useState('Teknologi & Engineering');
  const [newPosition, setNewPosition] = useState('Software Engineer');
  const [newType, setNewType] = useState<EmploymentType>('CONTRACT');
  const [newRole, setNewRole] = useState<UserRole>('EMPLOYEE');
  const [newBankName, setNewBankName] = useState('BCA (Bank Central Asia)');
  const [newBankAccount, setNewBankAccount] = useState('');
  const [newEmergencyName, setNewEmergencyName] = useState('');
  const [newEmergencyPhone, setNewEmergencyPhone] = useState('');

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const [userToDelete, setUserToDelete] = useState<User | null>(null);

  const handleUpdateRole = (userId: string, newRole: UserRole) => {
    AppStorage.updateUserRole(userId, newRole);
    if (onUpdateRole) onUpdateRole(userId, newRole);
    const updated = AppStorage.getUserById(userId);
    if (updated) {
      if (onUpdateUser) onUpdateUser(updated);
      setSelectedUser(updated);
    }
  };

  const handleUpdateType = (userId: string, newType: EmploymentType) => {
    AppStorage.updateEmploymentType(userId, newType);
    const updated = AppStorage.getUserById(userId);
    if (updated) {
      if (onUpdateUser) onUpdateUser(updated);
      setSelectedUser(updated);
    }
  };

  const handleToggleStatus = (userId: string) => {
    AppStorage.toggleUserActiveStatus(userId);
    const updated = AppStorage.getUserById(userId);
    if (updated) {
      if (onUpdateUser) onUpdateUser(updated);
      setSelectedUser(updated);
    }
  };

  const filteredUsers = users.filter((u) => {
    // Permintaan akun baru (PENDING_APPROVAL) belum di-ACC, jadi BELUM masuk ke Data Karyawan
    if (u.status === 'PENDING_APPROVAL') return false;

    if (filterType !== 'ALL' && u.employmentType !== filterType) return false;
    if (filterStatus !== 'ALL' && u.status !== filterStatus) return false;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = u.name.toLowerCase().includes(q);
      const matchEmail = u.email.toLowerCase().includes(q);
      const matchDept = u.department?.toLowerCase().includes(q);
      const matchPos = u.position?.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchDept && !matchPos) return false;
    }

    return true;
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;

    const pwd = newPassword.trim();
    if (pwd.length < 8) {
      setDialogMessage({
        title: 'Kata Sandi Terlalu Lemah',
        message: 'Harap isi kata sandi awal minimal 8 karakter.',
        variant: 'warning',
      });
      return;
    }

    // 1. Simpan ke database MySQL backend server
    try {
      const apiRes = await ApiClient.register({
        name: newName.trim(),
        email: newEmail.trim(),
        password: pwd,
        department: newDept,
        position: newPosition,
        employment_type: newType,
        phone: newPhone,
      });
      if (apiRes && apiRes.user) {
        await ApiClient.approveUser(apiRes.user.id, newRole).catch(() => {});
        await ApiClient.updateUserRole(apiRes.user.id, newRole).catch(() => {});
      }
    } catch (err) {
      console.warn('Gagal mendaftarkan karyawan ke server backend, menggunakan penyimpanan lokal:', err);
    }

    // 2. Simpan ke local AppStorage
    const res = AppStorage.registerNewUser({
      name: newName,
      email: newEmail,
      password: pwd,
      phone: newPhone,
      department: newDept,
      position: newPosition,
      employmentType: newType,
      bankName: newBankName,
      bankAccountNumber: newBankAccount,
      bankAccountHolder: newName,
      emergencyContactName: newEmergencyName,
      emergencyContactPhone: newEmergencyPhone,
    });

    if (res.success && res.user) {
      // Auto-approve if created directly from Admin panel with chosen role
      AppStorage.approveRegistration(res.user.id, currentUser.name, newRole);
      AppStorage.updateUserRole(res.user.id, newRole);
      if (onUpdateRole) onUpdateRole(res.user.id, newRole);
      const updatedUser = AppStorage.getUserById(res.user.id) || { ...res.user, role: newRole, status: 'ACTIVE' as const };
      onAddUser(updatedUser);
      setShowAddModal(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewPhone('');
      setNewRole('EMPLOYEE');
      setNewBankAccount('');
      setNewEmergencyName('');
      setNewEmergencyPhone('');
    } else {
      setDialogMessage({
        title: 'Pendaftaran Gagal',
        message: res.message || 'Gagal menambahkan data karyawan.',
        variant: 'warning',
      });
    }
  };

  const pendingUsers = React.useMemo(() => {
    const activeEmails = new Set<string>();
    const activeIds = new Set<string>();

    (users || []).forEach((u) => {
      if (u.status === 'ACTIVE') {
        if (u.id) activeIds.add(u.id);
        if (u.email) activeEmails.add(u.email.toLowerCase().trim());
      }
    });

    if (currentUser?.id) activeIds.add(currentUser.id);
    if (currentUser?.email) activeEmails.add(currentUser.email.toLowerCase().trim());

    return users
      .filter((u) => {
        if (u.status !== 'PENDING_APPROVAL') return false;
        if (u.id && activeIds.has(u.id)) return false;
        const uEmail = u.email?.toLowerCase().trim();
        if (uEmail && activeEmails.has(uEmail)) return false;
        return true;
      })
      .sort((a, b) => {
        const dateA = a.registeredAt || a.id || '';
        const dateB = b.registeredAt || b.id || '';
        return dateB.localeCompare(dateA);
      });
  }, [users, currentUser]);
  const [activeSubTab, setActiveSubTab] = useState<'EMPLOYEES' | 'APPROVALS'>(
    initialSubTab || 'EMPLOYEES'
  );
  // State per-user role selection sebelum di-ACC (Karyawan, Admin, Superadmin)
  const [selectedApprovalRoles, setSelectedApprovalRoles] = useState<Record<string, UserRole>>({});

  // Pagination Persetujuan Akun Baru (10 data per halaman)
  const [approvalPage, setApprovalPage] = useState<number>(1);
  const APPROVAL_ITEMS_PER_PAGE = 10;
  const totalApprovalPages = Math.ceil(pendingUsers.length / APPROVAL_ITEMS_PER_PAGE) || 1;
  const paginatedPendingUsers = React.useMemo(() => {
    const start = (approvalPage - 1) * APPROVAL_ITEMS_PER_PAGE;
    return pendingUsers.slice(start, start + APPROVAL_ITEMS_PER_PAGE);
  }, [pendingUsers, approvalPage]);

  React.useEffect(() => {
    if (approvalPage > totalApprovalPages) {
      setApprovalPage(Math.max(1, totalApprovalPages));
    }
  }, [totalApprovalPages, approvalPage]);

  const handleApprovalRoleChange = (userId: string, role: UserRole) => {
    setSelectedApprovalRoles((prev) => ({ ...prev, [userId]: role }));
    AppStorage.updateUserRole(userId, role);
    if (onUpdateRole) onUpdateRole(userId, role);
    const updated = AppStorage.getUserById(userId);
    if (updated && onUpdateUser) onUpdateUser(updated);
  };

  React.useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleApprove = (userId: string) => {
    const targetUser = users.find((u) => u.id === userId);
    const chosenRole = selectedApprovalRoles[userId] || targetUser?.role || 'EMPLOYEE';
    if (onApproveRegistration) {
      onApproveRegistration(userId, chosenRole);
    } else {
      AppStorage.approveRegistration(userId, currentUser.name, chosenRole);
      AppStorage.updateUserRole(userId, chosenRole);
      if (onUpdateRole) {
        onUpdateRole(userId, chosenRole);
      }
    }
    if (onUpdateUser) {
      const allFresh = AppStorage.getUsers();
      const updated = allFresh.find((u) => u.id === userId);
      if (updated) onUpdateUser(updated);
    }
  };

  const handleReject = (userId: string) => {
    AppStorage.rejectRegistration(userId);
    if (onRejectRegistration) {
      onRejectRegistration(userId);
    } else if (onDeleteUser) {
      onDeleteUser(userId);
    }
  };

  return (
    <div className="space-y-5 font-sans antialiased">
      {activeSubTab === 'EMPLOYEES' && (
        <div className="space-y-4">
          {/* Filter & Search Toolbar (1 Baris Menyatu — Senada Kelola Izin & Papan Tugas) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_8px_28px_-8px_rgba(15,23,42,0.08)] p-3.5 sm:p-4 flex items-center gap-2.5">
            <div className="flex-1 min-w-0 flex items-center h-10 bg-slate-50 hover:bg-white focus-within:bg-white border border-slate-200 focus-within:border-[#1E3A8A] focus-within:ring-2 focus-within:ring-blue-100 rounded-full pl-3.5 pr-1.5 transition-all">
              <div className="relative flex items-center flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 shrink-0 mr-2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, email, divisi, jabatan..."
                  className="w-full bg-transparent text-xs text-slate-900 placeholder-slate-400 outline-none font-medium pr-6"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    title="Hapus pencarian"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <span className="w-px h-5 bg-slate-200 mx-2 shrink-0" />

              {/* Filter Popover */}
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
                  {hasActiveFilters && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#1E3A8A] text-white text-[10px] leading-none font-bold">
                      {(filterType !== 'ALL' ? 1 : 0) + (filterStatus !== 'ALL' ? 1 : 0)}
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
                        <span className="font-bold text-slate-900 text-xs">Filter Karyawan</span>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={() => {
                              setFilterType('ALL');
                              setFilterStatus('ALL');
                            }}
                            className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-500">Tipe Karyawan</label>
                        <div className="relative">
                          <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            className="w-full h-9 appearance-none pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white cursor-pointer"
                          >
                            <option value="ALL">Semua Tipe Karyawan</option>
                            <option value="INTERN">Magang</option>
                            <option value="CONTRACT">Karyawan Kontrak</option>
                            <option value="PERMANENT">Karyawan Tetap</option>
                            <option value="FREELANCE">Freelance</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-500">Status Akun</label>
                        <div className="relative">
                          <select
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value)}
                            className="w-full h-9 appearance-none pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 text-xs focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white cursor-pointer"
                          >
                            <option value="ALL">Semua Status</option>
                            <option value="ACTIVE">Aktif</option>
                            <option value="INACTIVE">Tidak Aktif</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Employee Cards Grid (Tetap dengan Banner Biru & Avatar Tengah — Dirapikan) */}
          {filteredUsers.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center shadow-[0_8px_28px_-8px_rgba(15,23,42,0.08)] space-y-2">
              <UserCheck className="w-10 h-10 mx-auto text-slate-300" />
              <h3 className="font-bold text-slate-800 text-sm">Belum Ada Data Karyawan</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Tidak ada karyawan yang sesuai filter atau pencarian saat ini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredUsers.map((user) => {
                const initials = (user.name || 'K')
                  .trim()
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase();
                const hasAvatar = Boolean(user.avatar && user.avatar.trim() !== '');
                const canDeleteCard =
                  isSuperAdmin &&
                  user.id !== currentUser.id &&
                  user.email.toLowerCase() !== currentUser.email.toLowerCase();

                const roleLabel =
                  user.role === 'SUPER_ADMIN'
                    ? 'Superadmin'
                    : user.role === 'ADMIN'
                      ? 'Admin'
                      : 'Karyawan';

                return (
                  <div
                    key={user.id}
                    className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.1)] hover:shadow-[0_16px_36px_-10px_rgba(15,23,42,0.14)] hover:-translate-y-0.5 transition-all flex flex-col justify-between font-sans overflow-hidden group"
                  >
                    <div>
                      {/* Banner Full-Bleed + Glass Status (Kiri) + Role & Hapus (Kanan) */}
                      <div
                        className="h-24 relative bg-[#1E3A8A] bg-cover bg-center"
                        style={{
                          backgroundImage: `url('/assets/bgcard.jpg')`,
                        }}
                      >
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/35 via-transparent to-black/10" />

                        {/* Status Glass Pill (Kiri Atas) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleStatus(user.id);
                          }}
                          title="Klik untuk mengubah status (Aktif / Tidak Aktif)"
                          className={`absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 hover:bg-white backdrop-blur-xs text-[10px] font-bold shadow-xs transition cursor-pointer active:scale-95 ${
                            user.status === 'ACTIVE' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              user.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          <span>{user.status === 'ACTIVE' ? 'Aktif' : 'Tidak Aktif'}</span>
                        </button>

                        {/* Role Glass Badge + Hapus (Kanan Atas) */}
                        <div className="absolute top-3 right-3 flex items-center gap-1.5">
                          <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs text-white text-[10px] font-bold">
                            {roleLabel}
                          </span>
                          {canDeleteCard && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUserToDelete(user);
                              }}
                              className="w-7 h-7 rounded-full bg-white/15 hover:bg-rose-500 text-white backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer"
                              title={`Hapus Akun ${user.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Avatar Tengah dengan Ring Putih */}
                      <div className="flex justify-center -mt-10 relative z-10">
                        {hasAvatar ? (
                          <img
                            src={user.avatar}
                            alt={user.name}
                            className="w-20 h-20 rounded-full object-cover bg-slate-50 ring-4 ring-white shadow-md shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-full bg-[#1E3A8A] text-white text-xl font-extrabold flex items-center justify-center ring-4 ring-white shadow-md shrink-0">
                            {initials}
                          </div>
                        )}
                      </div>

                      {/* Area Tengah Super Bersih: Nama, Divisi · Tipe & Email */}
                      <div className="text-center px-5 pt-3.5 pb-5 space-y-1">
                        <h3 className="font-extrabold text-slate-900 text-base leading-snug truncate group-hover:text-[#1E3A8A] transition-colors">
                          {user.name}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium truncate">
                          {(user.department || user.position || 'Staf')} · {EMPLOYMENT_TYPE_LABELS[user.employmentType] || user.employmentType}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {user.email}
                        </p>
                      </div>
                    </div>

                    {/* Tombol Aksi Pill Utama */}
                    <div className="px-4 pb-4">
                      <button
                        type="button"
                        onClick={() => setSelectedUser(user)}
                        className="w-full h-10 bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-full font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                      >
                        <span>Kelola Staf</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBFOLDER TAB 2: PERSETUJUAN AKUN BARU (Opsi 1 — Tabel Minimalis Modern) */}
      {activeSubTab === 'APPROVALS' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_8px_28px_-8px_rgba(15,23,42,0.08)] overflow-hidden">
          {/* Header */}
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 bg-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1E3A8A] flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm xs:text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                Persetujuan Akun Baru
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-bold whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>{pendingUsers.length}<span className="hidden sm:inline"> Menunggu</span></span>
            </span>
          </div>

          {/* Table */}
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-xs border-collapse min-w-[640px] table-cards table-cards-detail">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-5">Pendaftar</th>
                  <th className="py-3 px-4">Divisi &amp; Tipe</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-5 text-left w-[1%] whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-14 text-center text-slate-400">
                      <UserCheck className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
                      <p className="font-bold text-xs text-slate-600">Tidak Ada Permohonan Akun Baru</p>
                      <p className="text-[11px] text-slate-400 pt-0.5">
                        Semua pendaftaran staf sudah ditinjau.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedPendingUsers.map((user) => {
                    const currentChosenRole = selectedApprovalRoles[user.id] || user.role || 'EMPLOYEE';
                    const hasAvatar = Boolean(user.avatar && user.avatar.trim() !== '');
                    const initials = (user.name || 'K')
                      .trim()
                      .split(/\s+/)
                      .map((p) => p[0])
                      .join('')
                      .substring(0, 2)
                      .toUpperCase();

                    return (
                      <tr
                        key={user.id}
                        className="hover:bg-blue-50/25 transition-colors"
                      >
                        {/* 1. Pendaftar */}
                        <td className="cell-full py-3.5 px-5 xl:whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            {hasAvatar ? (
                              <img
                                src={user.avatar}
                                alt={user.name}
                                className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-[#1E3A8A] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                                {initials}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 text-xs">{user.name}</p>
                              <p className="text-[11px] text-slate-400 [overflow-wrap:anywhere]">{user.email}</p>
                            </div>
                          </div>
                        </td>

                        {/* 2. Divisi & Tipe */}
                        <td data-label="Divisi" className="cell-row py-3.5 px-4 whitespace-nowrap">
                          <p className="font-semibold text-slate-800 text-xs">
                            {user.department || 'Operasional'}
                          </p>
                          <p className="max-md:hidden text-[11px] text-slate-400">
                            {EMPLOYMENT_TYPE_LABELS[user.employmentType] || user.employmentType}
                          </p>
                        </td>

                        {/* Khusus ponsel: tipe karyawan punya baris sendiri (di desktop menyatu dengan divisi) */}
                        <td data-label="Tipe karyawan" className="cell-row md:hidden font-semibold text-slate-800">
                          {EMPLOYMENT_TYPE_LABELS[user.employmentType] || user.employmentType}
                        </td>

                        {/* 3. Peran */}
                        <td data-label="Jadikan sebagai" className="cell-row py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <PillSelect<UserRole>
                            value={currentChosenRole}
                            onChange={(role) => handleApprovalRoleChange(user.id, role)}
                            label="Pilih peran akun"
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
                        </td>

                        {/* 4. Aksi */}
                        <td className="cell-actions py-3.5 px-5 text-left whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex md:inline-flex items-center justify-end gap-2 md:gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleReject(user.id)}
                              className="flex-1 md:flex-none px-4 md:px-3.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 text-xs font-bold transition-colors cursor-pointer active:scale-95"
                              title="Tolak pendaftaran akun"
                            >
                              Tolak
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprove(user.id)}
                              className="flex-1 md:flex-none px-4 md:px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs active:scale-95"
                              title={`Setujui akun sebagai ${currentChosenRole === 'SUPER_ADMIN' ? 'Superadmin' : currentChosenRole === 'ADMIN' ? 'Admin' : 'Karyawan'}`}
                            >
                              Setujui
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer Persetujuan Akun Baru (Desain Sesuai Riwayat Presensi) */}
          <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-end gap-2 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setApprovalPage((p) => Math.max(p - 1, 1))}
                disabled={approvalPage <= 1}
                aria-label="Halaman Sebelumnya"
                title="Halaman Sebelumnya"
                className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${
                  approvalPage <= 1
                    ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs hover:shadow-xs cursor-pointer active:scale-95'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="px-3 py-1 bg-slate-100 rounded-lg font-bold text-slate-700 text-xs">
                {approvalPage} / {totalApprovalPages}
              </div>

              <button
                type="button"
                onClick={() => setApprovalPage((p) => Math.min(p + 1, totalApprovalPages))}
                disabled={approvalPage >= totalApprovalPages}
                aria-label="Halaman Selanjutnya"
                title="Halaman Selanjutnya"
                className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${
                  approvalPage >= totalApprovalPages
                    ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                    : 'bg-[#1E3A8A] hover:bg-[#172554] text-white border-[#1E3A8A] shadow-2xs hover:shadow-xs cursor-pointer active:scale-95'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Detail Profil Drawer */}
      <EmployeeDetailDrawer
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        employee={selectedUser}
        currentUser={currentUser}
        attendanceHistory={AppStorage.getAttendanceRecords()}
        dailyTasks={AppStorage.getDailyTasks()}
        onUpdateRole={handleUpdateRole}
        onUpdateType={handleUpdateType}
        onToggleStatus={handleToggleStatus}
        onDeleteUser={(userId) => {
          setSelectedUser(null);
          if (onDeleteUser) {
            onDeleteUser(userId);
          } else {
            AppStorage.deleteUser(userId);
          }
        }}
      />

      {/* Modal Tambah Karyawan Baru */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200 font-sans">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setShowAddModal(false)}
          />
          <div className="relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out">
            <div className="px-6 py-5 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-base text-slate-900 tracking-tight">
                  Pendaftaran Karyawan Baru
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lengkapi data profil dan akun kerja karyawan baru.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full border border-slate-200 transition-colors cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: Pratama Arhan"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Email Kantor
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="nama@kantor.id"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    No. WhatsApp / Telepon
                  </label>
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="081234567890"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Password Awal
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter yang kuat"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Tipe Kepegawaian
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as EmploymentType)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 font-bold"
                  >
                    <option value="INTERN">Magang</option>
                    <option value="CONTRACT">Karyawan Kontrak</option>
                    <option value="PERMANENT">Karyawan Tetap</option>
                    <option value="FREELANCE">Freelance</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Peran / Role Akun
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 font-bold"
                  >
                    <option value="EMPLOYEE">Karyawan</option>
                    {isSuperAdmin && <option value="ADMIN">Admin</option>}
                    {isSuperAdmin && <option value="SUPER_ADMIN">Superadmin</option>}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Divisi / Departemen
                  </label>
                  <input
                    type="text"
                    required
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Jabatan / Posisi
                  </label>
                  <input
                    type="text"
                    required
                    value={newPosition}
                    onChange={(e) => setNewPosition(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                </div>
              </div>

              {/* Data Finansial */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Data Finansial Rekening
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Nama Bank</label>
                    <select
                      value={newBankName}
                      onChange={(e) => setNewBankName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    >
                      <option value="BCA (Bank Central Asia)">BCA</option>
                      <option value="Bank Mandiri">Mandiri</option>
                      <option value="Bank BNI">BNI</option>
                      <option value="Bank BRI">BRI</option>
                      <option value="Bank Jago">Bank Jago</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Nomor Rekening</label>
                    <input
                      type="text"
                      value={newBankAccount}
                      onChange={(e) => setNewBankAccount(e.target.value)}
                      placeholder="Contoh: 5220819234"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Kontak Darurat */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Kontak Darurat
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Nama Kerabat</label>
                    <input
                      type="text"
                      value={newEmergencyName}
                      onChange={(e) => setNewEmergencyName(e.target.value)}
                      placeholder="Contoh: Budi (Orang Tua)"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Nomor Telepon Darurat</label>
                    <input
                      type="tel"
                      value={newEmergencyPhone}
                      onChange={(e) => setNewEmergencyPhone(e.target.value)}
                      placeholder="081299887766"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              </div>

              <div className="px-6 py-4.5 border-t border-slate-100 bg-white flex items-center justify-end gap-3 shrink-0">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold rounded-full text-xs shadow-xs cursor-pointer transition-all active:scale-95"
                >
                  Simpan &amp; Aktifkan Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Dialog Konfirmasi Hapus Akun oleh Super Admin */}
      {userToDelete && (
        <ModernConfirmDialog
          isOpen={!!userToDelete}
          title="Hapus Akun Pengguna?"
          message={`Apakah Anda yakin ingin menghapus akun "${userToDelete.name}"? Seluruh data riwayat presensi, perizinan, dan tugas akun ini akan dihapus secara permanen.`}
          variant="danger"
          confirmText="Ya, Hapus Akun"
          cancelText="Batal"
          onConfirm={() => {
            const id = userToDelete.id;
            setUserToDelete(null);
            if (onDeleteUser) {
              onDeleteUser(id);
            } else {
              AppStorage.deleteUser(id);
            }
          }}
          onCancel={() => setUserToDelete(null)}
        />
      )}

      {/* Pop Up Dialog Pesan Simpel */}
      <ModernConfirmDialog
        isOpen={!!dialogMessage}
        title={dialogMessage?.title || ''}
        message={dialogMessage?.message || ''}
        variant={dialogMessage?.variant || 'warning'}
        confirmText="Mengerti"
        hideCancel={true}
        onConfirm={() => setDialogMessage(null)}
        onCancel={() => setDialogMessage(null)}
      />
    </div>
  );
}
