import React, { useState } from 'react';
import { X, MapPin, Save } from 'lucide-react';
import { OfficeConfig } from '../../types/index.ts';

interface OfficeSettingsModalProps {
  currentConfig: OfficeConfig;
  onSave: (newConfig: OfficeConfig) => Promise<void> | void;
  onClose: () => void;
}

export function OfficeSettingsModal({ currentConfig, onSave, onClose }: OfficeSettingsModalProps) {
  const [config, setConfig] = useState<OfficeConfig>({ ...currentConfig });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onSave(config);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal menyimpan konfigurasi kantor ke server backend.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-center p-2.5 sm:p-4 md:p-5 animate-in fade-in duration-200 font-sans">
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={onClose}
      />
      <div className="relative z-10 bg-white shadow-2xl flex flex-col min-h-0 overflow-hidden transition-all duration-300 font-sans w-full max-w-md sm:max-w-lg h-full max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] rounded-3xl border border-slate-200/80 animate-in slide-in-from-right duration-300 ease-out">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight leading-snug truncate">
              Pengaturan Kantor
            </h2>
            <p className="text-slate-400 text-[11px] sm:text-xs font-medium mt-0.5 truncate">
              Atur lokasi, radius GPS, dan jam masuk.
            </p>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Nama Kantor / Lokasi */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">
                Nama Kantor / Lokasi
              </label>
              <input
                type="text"
                required
                value={config.name}
                onChange={(e) => setConfig({ ...config, name: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] focus:bg-white transition-all"
              />
            </div>

            {/* Alamat Kantor */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">
                Alamat Kantor
              </label>
              <textarea
                rows={2}
                value={config.address || ''}
                onChange={(e) => setConfig({ ...config, address: e.target.value })}
                placeholder="Contoh: Jl. Soekarno Hatta No. 9, Malang, Jawa Timur"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] focus:bg-white transition-all resize-none"
              />
            </div>

            {/* Lokasi (Latitude, Longitude, Geofence) */}
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <p className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                Titik Koordinat &amp; Geofence
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={config.latitude}
                    onChange={(e) => setConfig({ ...config, latitude: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={config.longitude}
                    onChange={(e) => setConfig({ ...config, longitude: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Batas Radius Geofence (Meter)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="30"
                    max="500"
                    step="10"
                    value={config.geofenceRadiusMeter}
                    onChange={(e) => setConfig({ ...config, geofenceRadiusMeter: parseInt(e.target.value, 10) || 50 })}
                    className="flex-1 accent-[#1E3A8A]"
                  />
                  <span className="font-bold text-xs bg-blue-50 text-[#1E3A8A] px-3 py-1.5 rounded-full border border-blue-200/60 min-w-[70px] text-center">
                    {config.geofenceRadiusMeter} m
                  </span>
                </div>
              </div>
            </div>

            {/* Jam Masuk Kantor */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <p className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                Jam Masuk Kantor
              </p>
              <input
                type="time"
                required
                value={config.workStartHour}
                onChange={(e) => setConfig({ ...config, workStartHour: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-[#1E3A8A] focus:bg-white"
              />
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-end shrink-0 bg-white">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 text-white font-bold rounded-full text-xs shadow-xs transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
