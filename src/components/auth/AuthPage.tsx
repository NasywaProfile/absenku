import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ArrowLeft,
} from 'lucide-react';
import { AppStorage } from '../../lib/storage.ts';
import { ApiClient } from '../../lib/api-client.ts';
import { User as UserType } from '../../types/index.ts';
import { hashPassword, verifyPassword } from '../../lib/crypto-utils.ts';
import { InteractiveDoodleScene } from '../common/InteractiveDoodleScene.tsx';

interface AuthPageProps {
  onLoginSuccess: (user: UserType, isRegistration?: boolean) => void;
}

const EXIT_ANIMATION_MS = 450;

export function AuthPage({ onLoginSuccess }: AuthPageProps) {
  const [isExiting, setIsExiting] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  /** Setelah login berhasil, halaman transisi fade-out halus sebelum masuk ke Beranda. */
  const finishLogin = (user: UserType) => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onLoginSuccess(user, false);
      return;
    }
    setIsExiting(true);
    window.setTimeout(() => onLoginSuccess(user, false), EXIT_ANIMATION_MS);
  };

  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER' | 'FORGOT_PASSWORD'>('LOGIN');

  // Login form state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regDepartment, setRegDepartment] = useState('');

  // Forgot password form state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotCode, setForgotCode] = useState('');
  const [isForgotCodeSent, setIsForgotCodeSent] = useState(false);
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [showForgotConfirmPassword, setShowForgotConfirmPassword] = useState(false);

  // Feedback states
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!loginIdentifier.trim() || !loginPassword) {
      setErrorMsg('Harap masukkan email/username dan password.');
      return;
    }

    setIsLoading(true);

    try {
      // 1. Coba login melalui API Laravel Backend & MySQL
      const res = await ApiClient.login(loginIdentifier.trim(), loginPassword);
      if (res && res.user) {
        const localMatched = AppStorage.getUsers().find(
          (u) => u.id === res.user.id || u.email.toLowerCase() === res.user.email.toLowerCase()
        );
        const apiUser: UserType = {
          id: res.user.id,
          name: res.user.name || res.user.nama || localMatched?.name || '',
          email: res.user.email,
          role: res.user.role || res.user.peran || localMatched?.role || 'EMPLOYEE',
          status: res.user.status || localMatched?.status || 'ACTIVE',
          employmentType: res.user.employment_type || res.user.employmentType || res.user.tipe_kepegawaian || localMatched?.employmentType || 'CONTRACT',
          department: res.user.department || res.user.divisi || localMatched?.department || 'Operasional',
          position: res.user.position || res.user.jabatan || localMatched?.position || 'Staf',
          avatar: res.user.avatar || res.user.foto_profil || localMatched?.avatar || '',
          phone: res.user.phone || res.user.nomor_telepon || localMatched?.phone || '',
          gender: (res.user.gender || res.user.jenis_kelamin || localMatched?.gender || 'L') as 'L' | 'P',
          birthDate: res.user.birthDate || res.user.birth_date || res.user.tanggal_lahir || localMatched?.birthDate || '2000-01-01',
          joinDate: res.user.join_date || res.user.tanggal_bergabung || localMatched?.joinDate || '',
          leaveBalance: res.user.leave_balance ?? res.user.sisa_cuti ?? localMatched?.leaveBalance ?? 12,
          bankName: res.user.bank_name || res.user.nama_bank || localMatched?.bankName || '',
          bankAccountNumber: res.user.bank_account_number || res.user.nomor_rekening || localMatched?.bankAccountNumber || '',
          bankAccountHolder: res.user.bank_account_holder || res.user.nama_pemilik_rekening || localMatched?.bankAccountHolder || '',
          emergencyContactName: res.user.emergency_contact_name || res.user.nama_kontak_darurat || localMatched?.emergencyContactName || '',
          emergencyContactPhone: res.user.emergency_contact_phone || res.user.nomor_kontak_darurat || localMatched?.emergencyContactPhone || '',
          address: res.user.address || res.user.alamat || localMatched?.address || '',
          registeredAt: res.user.registered_at || res.user.waktu_daftar || localMatched?.registeredAt || '',
          isProfileComplete: Boolean(res.user.is_profile_complete ?? res.user.profil_lengkap ?? localMatched?.isProfileComplete),
          password: hashPassword(loginPassword.trim()),
        };

        AppStorage.updateUser(apiUser);
        AppStorage.setSessionUser(apiUser.id);
        setIsLoading(false);
        finishLogin(apiUser);
        return;
      }
    } catch (apiErr: any) {
      if (apiErr.status === 403) {
        if (apiErr.data?.token) {
          ApiClient.setToken(apiErr.data.token);
        }

        // Cek jika akun berstatus PENDING_APPROVAL dari respon login terverifikasi atau lokal
        const pendingServerUser = apiErr.data?.status === 'PENDING_APPROVAL' ? apiErr.data?.user : null;
        if (pendingServerUser) {
          const cleanEmail = loginIdentifier.trim().toLowerCase();
          const localMatched = AppStorage.getUsers().find((u) => u.email?.toLowerCase() === cleanEmail) || (pendingServerUser.id ? AppStorage.getUserById(pendingServerUser.id) : null);
          const pendingUser: UserType = {
            id: pendingServerUser.id || localMatched?.id || `usr_${Date.now()}`,
            name: pendingServerUser.name || pendingServerUser.nama || localMatched?.name || loginIdentifier.split('@')[0],
            email: pendingServerUser.email || localMatched?.email || loginIdentifier.trim().toLowerCase(),
            role: (pendingServerUser.role || pendingServerUser.peran || localMatched?.role || 'EMPLOYEE') as any,
            status: 'PENDING_APPROVAL',
            employmentType: pendingServerUser.employment_type || pendingServerUser.tipe_kepegawaian || localMatched?.employmentType || 'CONTRACT',
            department: pendingServerUser.department || pendingServerUser.divisi || localMatched?.department || 'Operasional',
            position: pendingServerUser.position || pendingServerUser.jabatan || localMatched?.position || 'Staf',
            avatar: pendingServerUser.avatar || pendingServerUser.foto_profil || localMatched?.avatar || '',
            phone: pendingServerUser.phone || pendingServerUser.nomor_telepon || localMatched?.phone || '',
            gender: pendingServerUser.gender || pendingServerUser.jenis_kelamin || localMatched?.gender || 'L',
            birthDate: pendingServerUser.birthDate || pendingServerUser.birth_date || pendingServerUser.tanggal_lahir || localMatched?.birthDate || '2000-01-01',
            joinDate: pendingServerUser.join_date || pendingServerUser.tanggal_bergabung || localMatched?.joinDate || new Date().toISOString().substring(0, 10),
            leaveBalance: pendingServerUser.leave_balance ?? pendingServerUser.sisa_cuti ?? localMatched?.leaveBalance ?? 12,
            bankName: pendingServerUser.bank_name || pendingServerUser.nama_bank || localMatched?.bankName || 'BCA',
            bankAccountNumber: pendingServerUser.bank_account_number || pendingServerUser.nomor_rekening || localMatched?.bankAccountNumber || '',
            bankAccountHolder: pendingServerUser.bank_account_holder || pendingServerUser.nama_pemilik_rekening || localMatched?.bankAccountHolder || '',
            emergencyContactName: pendingServerUser.emergency_contact_name || pendingServerUser.nama_kontak_darurat || localMatched?.emergencyContactName || '',
            emergencyContactPhone: pendingServerUser.emergency_contact_phone || pendingServerUser.nomor_kontak_darurat || localMatched?.emergencyContactPhone || '',
            address: pendingServerUser.address || pendingServerUser.alamat || localMatched?.address || '',
            registeredAt: pendingServerUser.registered_at || pendingServerUser.waktu_daftar || localMatched?.registeredAt || '',
            isProfileComplete: Boolean(
              pendingServerUser.profil_lengkap ??
              pendingServerUser.is_profile_complete ??
              localMatched?.isProfileComplete ??
              false
            ),
            password: hashPassword(loginPassword.trim()),
          };
          AppStorage.updateUser(pendingUser);
          AppStorage.setSessionUser(pendingUser.id);
          setIsLoading(false);
          finishLogin(pendingUser);
          return;
        }

        const localUser = AppStorage.authenticate(loginIdentifier, loginPassword);
        if (localUser && localUser.status === 'PENDING_APPROVAL') {
          AppStorage.setSessionUser(localUser.id);
          setIsLoading(false);
          finishLogin(localUser);
          return;
        }

        setIsLoading(false);
        const msg =
          apiErr.message && !apiErr.message.toLowerCase().includes('fetch')
            ? apiErr.message
            : 'Akun tidak diizinkan masuk atau belum disetujui.';
        setErrorMsg(msg);
        return;
      }

      // HANYA gunakan fallback autentikasi lokal jika server offline / gangguan koneksi (network error)
      if (apiErr?.isNetworkError || apiErr?.status === 0) {
        const localUser = AppStorage.authenticate(loginIdentifier, loginPassword);
        if (localUser) {
          AppStorage.setSessionUser(localUser.id);
          setIsLoading(false);
          finishLogin(localUser);
          return;
        }
      }

      // Tangani rate limit (HTTP 429 Too Many Attempts)
      if (apiErr?.status === 429) {
        setIsLoading(false);
        setErrorMsg('Terlalu banyak percobaan masuk dalam 1 menit terakhir. Harap tunggu sekitar 1 menit sebelum mencoba login kembali.');
        return;
      }

      // Deteksi jika password cocok di lokal namun server MySQL VPS belum terupdate
      if (apiErr?.status === 401) {
        const localUser = AppStorage.authenticate(loginIdentifier, loginPassword);
        if (localUser) {
          setErrorMsg('Kata sandi cocok secara lokal, namun server database VPS belum sinkron. Harap jalankan "git pull" & "php artisan route:clear" pada backend VPS.');
          setIsLoading(false);
          return;
        }
      }

      setIsLoading(false);
      setErrorMsg(apiErr?.message || 'Email/username atau password tidak sesuai.');
      return;
    }

    // Fallback autentikasi lokal
    const user = AppStorage.authenticate(loginIdentifier, loginPassword);
    if (!user) {
      setIsLoading(false);
      setErrorMsg('Email/username atau password tidak sesuai.');
      return;
    }

    AppStorage.setSessionUser(user.id);
    setIsLoading(false);
    finishLogin(user);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!regName.trim() || !regEmail.trim() || !regPassword) {
      setErrorMsg('Harap lengkapi semua bidang yang wajib diisi.');
      return;
    }

    if (regPassword.length < 6) {
      setErrorMsg('Password minimal terdiri dari 6 karakter.');
      return;
    }

    setIsLoading(true);

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanName = regName.trim();
    const now = new Date();
    const localYear = now.getFullYear();
    const localMonth = String(now.getMonth() + 1).padStart(2, '0');
    const localDay = String(now.getDate()).padStart(2, '0');
    const localDateStr = `${localYear}-${localMonth}-${localDay}`;
    const localTimeStr = `${localDateStr} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    try {
      const regRes = await ApiClient.register({
        name: cleanName,
        email: cleanEmail,
        password: regPassword,
        department: regDepartment.trim() || 'Operasional',
        position: 'Staf',
      });

      const resUser = regRes?.user || regRes?.data;
      const assignedId = resUser?.id || `usr_${Date.now()}`;

      if (regRes?.token) {
        ApiClient.setToken(regRes.token);
      }

      const newUser: UserType = {
        id: assignedId,
        name: cleanName,
        email: cleanEmail,
        password: hashPassword(regPassword),
        role: 'EMPLOYEE',
        status: 'PENDING_APPROVAL',
        employmentType: (resUser?.tipe_kepegawaian || resUser?.employment_type || 'CONTRACT') as any,
        department: resUser?.divisi || resUser?.department || regDepartment.trim() || 'Operasional',
        position: resUser?.jabatan || resUser?.position || 'Staf',
        avatar: resUser?.foto_profil || resUser?.avatar || '',
        phone: resUser?.nomor_telepon || resUser?.phone || '',
        joinDate: resUser?.tanggal_bergabung || resUser?.join_date || localDateStr,
        leaveBalance: 12,
        registeredAt: resUser?.waktu_daftar || resUser?.registered_at || localTimeStr,
        isProfileComplete: false,
      };

      AppStorage.updateUser(newUser);
      AppStorage.setSessionUser(newUser.id);
      setIsLoading(false);
      // PENTING: Pendaftaran akun baru langsung mengarahkan ke form isi detail biodata diri (isRegistration: true)
      onLoginSuccess(newUser, true);
      return;
    } catch (apiErr: any) {
      // Jika email sudah terdaftar dalam status PENDING_APPROVAL
      const localMatched = AppStorage.getUsers().find((u) => u.email?.toLowerCase() === cleanEmail);
      if (localMatched && localMatched.status === 'PENDING_APPROVAL') {
        const isPwMatch = !localMatched.password || verifyPassword(regPassword, localMatched.password);
        if (isPwMatch) {
          AppStorage.setSessionUser(localMatched.id);
          setIsLoading(false);
          onLoginSuccess(localMatched, true);
          return;
        }
      }

      if (apiErr.status === 422 || apiErr.status === 400) {
        setIsLoading(false);
        setErrorMsg(apiErr.message || 'Gagal mendaftarkan akun. Email mungkin sudah terdaftar.');
        return;
      }
    }

    // Fallback pendaftaran lokal jika server offline
    const res = AppStorage.registerEmployee({
      name: cleanName,
      email: cleanEmail,
      password: regPassword,
      department: regDepartment.trim() || 'Operasional',
      position: 'Staf',
    });

    setIsLoading(false);

    if (!res.success || !res.user) {
      setErrorMsg(res.error || 'Gagal mendaftarkan akun.');
      return;
    }

    AppStorage.setSessionUser(res.user.id);
    onLoginSuccess(res.user, true);
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const email = forgotEmail.trim();
    const code = forgotCode.trim();
    const newPassword = forgotNewPassword;
    const confirmPassword = forgotConfirmPassword;

    if (!email) {
      setErrorMsg('Harap masukkan email terdaftar.');
      return;
    }

    // Langkah 1: minta kode verifikasi dikirim ke email terdaftar
    if (!isForgotCodeSent) {
      setIsLoading(true);
      try {
        const res = await ApiClient.requestPasswordResetCode(email);
        setIsForgotCodeSent(true);
        setSuccessMsg(res?.message || 'Jika email terdaftar, kode verifikasi telah dikirim ke email Anda.');
      } catch (apiErr: any) {
        if (apiErr?.status === 429) {
          setErrorMsg('Terlalu banyak permintaan kode. Harap tunggu sekitar 1 menit sebelum mencoba kembali.');
        } else if (apiErr?.isNetworkError || apiErr?.status === 0) {
          setErrorMsg('Gagal terhubung ke server. Reset kata sandi memerlukan koneksi internet.');
        } else {
          setErrorMsg(apiErr?.data?.message || apiErr?.message || 'Gagal mengirim kode verifikasi.');
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Langkah 2: verifikasi kode + simpan kata sandi baru
    if (!/^\d{6}$/.test(code) || !newPassword || !confirmPassword) {
      setErrorMsg('Harap isi kode verifikasi 6 digit dan kata sandi baru.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal terdiri dari 6 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok dengan kata sandi baru.');
      return;
    }

    setIsLoading(true);
    try {
      // 1. Eksekusi reset kata sandi langsung ke backend API & database MySQL VPS
      await ApiClient.forgotPassword({
        email,
        code,
        password: newPassword,
      });

      // Jika sukses di server database, sinkronkan juga ke AppStorage lokal
      AppStorage.resetPasswordSelfService(email, undefined, newPassword);

      // Reset form, isi email di form login, dan beralih ke login
      setForgotEmail('');
      setForgotCode('');
      setIsForgotCodeSent(false);
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setLoginIdentifier(email);
      setLoginPassword('');
      setSuccessMsg('Kata sandi berhasil diperbarui! Silakan masuk menggunakan kata sandi baru Anda.');
      setAuthMode('LOGIN');
    } catch (apiErr: any) {
      if (apiErr?.isNetworkError || apiErr?.status === 0) {
        setErrorMsg('Gagal terhubung ke server. Reset kata sandi memerlukan koneksi internet.');
      } else if (apiErr?.status === 429) {
        setErrorMsg('Terlalu banyak percobaan. Harap tunggu sekitar 1 menit sebelum mencoba kembali.');
      } else {
        setErrorMsg(apiErr?.data?.message || apiErr?.message || 'Kode verifikasi tidak valid atau sudah kedaluwarsa.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const shouldLookLeft =
    isPasswordFocused &&
    ((authMode === 'LOGIN' && !showLoginPassword) ||
      (authMode === 'REGISTER' && !showRegPassword) ||
      (authMode === 'FORGOT_PASSWORD' && (!showForgotNewPassword || !showForgotConfirmPassword)));

  const modernInputClass =
    'w-full h-11 px-4 rounded-2xl bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#1E3A8A] focus:ring-4 focus:ring-[#1E3A8A]/10 focus:outline-hidden text-sm text-slate-900 font-medium placeholder:text-slate-400 transition-all duration-200';

  return (
    <div
      className={`min-h-screen lg:h-screen w-full bg-[#F5F7FB] p-3.5 sm:p-5 lg:p-4 flex items-center lg:items-stretch justify-center font-sans text-slate-900 antialiased selection:bg-[#1E3A8A] selection:text-white overflow-x-hidden lg:overflow-hidden transition-all duration-400 ${
        isExiting ? 'opacity-0 scale-[0.985]' : 'opacity-100 scale-100'
      }`}
    >
      {/* OPSI D1 — PAS 1 LAYAR PENUH DI DESKTOP, KARTU PROPORSIONAL DI MOBILE & TABLET */}
      <div className="w-full max-w-[430px] sm:max-w-[460px] lg:max-w-7xl lg:h-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch animate-in fade-in zoom-in-95 duration-300">
        {/* Kiri (Desktop): Pure Pastel Doodle Stage (Tanpa Teks) */}
        <div className="hidden lg:flex lg:col-span-6 relative rounded-[28px] bg-gradient-to-b from-[#EAF1FF] via-[#F5F8FF] to-white border border-slate-200/80 shadow-xs items-end justify-center overflow-hidden">
          <InteractiveDoodleScene
            className="w-full h-full"
            viewBox="0 40 800 710"
            preserveAspectRatio="xMidYMax slice"
            isExiting={isExiting}
            isLookingLeft={shouldLookLeft}
          />
        </div>

        {/* Kanan (Desktop) / Full Card (Mobile & Tablet) */}
        <div className="lg:col-span-6 bg-white rounded-[28px] border border-slate-200/80 shadow-sm lg:shadow-xs overflow-hidden flex flex-col min-h-0">
          {/* Top Doodle Stage khusus Mobile & Tablet: rasio sama dengan viewBox supaya semua karakter tampil utuh */}
          <div className="lg:hidden aspect-[900/555] w-full bg-gradient-to-b from-[#EAF1FF] to-white border-b border-slate-100 relative overflow-hidden shrink-0">
            <InteractiveDoodleScene
              className="w-full h-full"
              viewBox="-50 115 900 555"
              preserveAspectRatio="xMidYMax slice"
              isExiting={isExiting}
              isLookingLeft={shouldLookLeft}
            />
          </div>

          <div className="p-5 sm:p-8 lg:p-10 flex flex-col flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            <div className="w-full max-w-sm mx-auto my-auto space-y-5">
              {/* Brand Logo & Subtitle */}
              <div className="text-center space-y-1.5 flex flex-col items-center">
                <img
                  src="/assets/in-time-logo.png"
                  alt="in-Time indekraf presence system"
                  className="h-11 sm:h-12 w-auto object-contain select-none"
                />
                <p className="text-xs sm:text-sm text-slate-500 font-normal">
                  {authMode === 'LOGIN'
                    ? 'Silakan masukkan detail akun Anda'
                    : authMode === 'REGISTER'
                    ? 'Silakan isi data diri untuk membuat akun baru'
                    : 'Atur ulang kata sandi akun Anda'}
                </p>
              </div>

          {/* Feedback Banners */}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200/80 text-rose-700 rounded-2xl text-xs flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>
                {errorMsg.toLowerCase().includes('failed to fetch') || errorMsg.toLowerCase().includes('network')
                  ? 'Email/username atau password tidak sesuai.'
                  : errorMsg}
              </span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200/80 text-emerald-800 rounded-2xl text-xs flex items-center gap-2 font-medium animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 1. FORM LOGIN */}
          {authMode === 'LOGIN' && (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5 animate-in fade-in duration-200">
              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-bold text-slate-700">
                  Email
                </label>
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="email@contoh.com"
                  autoComplete="username"
                  className={modernInputClass}
                />
              </div>

              <div className="space-y-1.5 text-left">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('FORGOT_PASSWORD');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-[11px] sm:text-xs text-[#1E3A8A] hover:underline font-bold transition-colors cursor-pointer"
                  >
                    Lupa password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    onFocus={() => setIsPasswordFocused(true)}
                    onBlur={() => setIsPasswordFocused(false)}
                    placeholder="••••••••••••"
                    autoComplete="current-password"
                    className={`${modernInputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1E3A8A] p-1 cursor-pointer transition-colors"
                    title={showLoginPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1.5">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 px-6 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] disabled:opacity-50 text-white font-bold rounded-full text-sm shadow-md shadow-blue-950/15 transition-all duration-200 cursor-pointer"
                >
                  {isLoading ? 'Memverifikasi...' : 'Masuk'}
                </button>
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('REGISTER');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-xs text-slate-500 font-normal hover:text-[#1E3A8A] transition-colors cursor-pointer"
                >
                  Belum punya akun?{' '}
                  <span className="font-bold text-[#1E3A8A] hover:underline">
                    Daftar
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* 2. FORM REGISTER */}
          {authMode === 'REGISTER' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5 animate-in fade-in duration-200">
              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-bold text-slate-700">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Contoh: Pratama Arhan"
                  className={modernInputClass}
                />
              </div>

              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-bold text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="email@contoh.com"
                  className={modernInputClass}
                />
              </div>

              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-bold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    onFocus={() => setIsPasswordFocused(true)}
                    onBlur={() => setIsPasswordFocused(false)}
                    placeholder="Minimal 6 karakter"
                    className={`${modernInputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword(!showRegPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1E3A8A] p-1 cursor-pointer transition-colors"
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1.5">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 px-6 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] disabled:opacity-50 text-white font-bold rounded-full text-sm shadow-md shadow-blue-950/15 transition-all duration-200 cursor-pointer"
                >
                  {isLoading ? 'Mendaftarkan...' : 'Daftar Akun Baru'}
                </button>
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-xs text-slate-500 font-normal hover:text-[#1E3A8A] transition-colors cursor-pointer"
                >
                  Sudah punya akun?{' '}
                  <span className="font-bold text-[#1E3A8A] hover:underline">
                    Masuk
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* 3. FORM LUPA PASSWORD */}
          {authMode === 'FORGOT_PASSWORD' && (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-3.5 animate-in fade-in duration-200">
              <div className="space-y-1.5 text-left">
                <label className="block text-xs font-bold text-slate-700">
                  Email Terdaftar
                </label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  readOnly={isForgotCodeSent}
                  placeholder="nama@email.com"
                  autoComplete="email"
                  className={modernInputClass}
                />
              </div>

              {isForgotCodeSent && (
                <>
                  <div className="space-y-1.5 text-left">
                    <label className="block text-xs font-bold text-slate-700">
                      Kode Verifikasi
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={forgotCode}
                      onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6 digit dari email"
                      autoComplete="one-time-code"
                      className={`${modernInputClass} tracking-[0.25em] placeholder:tracking-normal`}
                    />
                    <p className="text-[11px] text-slate-400">
                      Kode berlaku 15 menit.{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setIsForgotCodeSent(false);
                          setForgotCode('');
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className="font-bold text-[#1E3A8A] hover:underline cursor-pointer"
                      >
                        Ganti email / kirim ulang kode
                      </button>
                    </p>
                  </div>

                  <div className="space-y-1.5 text-left">
                    <label className="block text-xs font-bold text-slate-700">
                      Kata Sandi Baru
                    </label>
                    <div className="relative">
                      <input
                        type={showForgotNewPassword ? 'text' : 'password'}
                        required
                        value={forgotNewPassword}
                        onChange={(e) => setForgotNewPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        autoComplete="new-password"
                        className={`${modernInputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotNewPassword(!showForgotNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1E3A8A] p-1 cursor-pointer transition-colors"
                        title={showForgotNewPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                      >
                        {showForgotNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-left">
                    <label className="block text-xs font-bold text-slate-700">
                      Konfirmasi Kata Sandi Baru
                    </label>
                    <div className="relative">
                      <input
                        type={showForgotConfirmPassword ? 'text' : 'password'}
                        required
                        value={forgotConfirmPassword}
                        onChange={(e) => setForgotConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi baru"
                        autoComplete="new-password"
                        className={`${modernInputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotConfirmPassword(!showForgotConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1E3A8A] p-1 cursor-pointer transition-colors"
                        title={showForgotConfirmPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                      >
                        {showForgotConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="pt-1.5">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 px-6 bg-[#1E3A8A] hover:bg-[#172554] active:scale-[0.98] disabled:opacity-50 text-white font-bold rounded-full text-sm shadow-md shadow-blue-950/15 transition-all duration-200 cursor-pointer"
                >
                  {isLoading
                    ? 'Memproses...'
                    : isForgotCodeSent
                      ? 'Simpan Kata Sandi Baru'
                      : 'Kirim Kode Verifikasi'}
                </button>
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium hover:text-[#1E3A8A] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Halaman Masuk</span>
                </button>
              </div>
            </form>
          )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
