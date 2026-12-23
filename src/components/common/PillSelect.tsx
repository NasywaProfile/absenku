import React from 'react';
import { ChevronDown } from 'lucide-react';

interface PillSelectProps<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  /** Warna & bentuk pil (latar, border, teks) */
  className?: string;
}

/**
 * Dropdown kecil berbentuk pil. Teks yang terlihat dipisah dari <select> transparan di atasnya,
 * supaya ukurannya tetap ringkas di ponsel walau <select> dipaksa 16px (pencegah zoom otomatis iOS).
 */
export function PillSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  className = 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800',
}: PillSelectProps<T>) {
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;

  return (
    <span
      className={`relative inline-flex items-center gap-1.5 h-8 pl-3 pr-2.5 rounded-full border text-xs font-bold whitespace-nowrap transition-colors focus-within:border-[#1E3A8A] focus-within:ring-2 focus-within:ring-blue-100 ${className}`}
    >
      <span aria-hidden="true">{selectedLabel}</span>
      <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-label={label}
        title={label}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-slate-900"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}
