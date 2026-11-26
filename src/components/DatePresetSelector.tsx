import type { DatePreset } from '../utils/format';

interface DatePresetSelectorProps {
  value: DatePreset;
  onChange: (preset: DatePreset) => void;
}

const PRESET_OPTIONS: Array<{ id: DatePreset; label: string }> = [
  { id: 'today', label: 'Hari Ini' },
  { id: '7days', label: '7 Hari' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'custom', label: 'Range Tanggal' },
];

export function DatePresetSelector({ value, onChange }: DatePresetSelectorProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Pilih Rentang Tanggal"
    >
      {PRESET_OPTIONS.map((btn) => (
        <button
          key={btn.id}
          type="button"
          onClick={() => onChange(btn.id)}
          className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-sm font-extrabold whitespace-nowrap ${
            value === btn.id
              ? 'bg-[#FFEB2B] text-[#222222]'
              : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
          }`}
        >
          {btn.label}
        </button>
      ))}
    </div>
  );
}
