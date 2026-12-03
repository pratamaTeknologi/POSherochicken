import { useMemo, useState } from 'react';
import type { AuditLog, Branch } from '../../types/index';
import {
  formatDateTimeWIB,
  getWIBDatePresetRange,
  getWIBISODate,
  getWIBMonthStartISO,
  isTimestampInWIBDateRange,
  type DatePreset,
} from '../../utils/format';
import {
  buildFilterSummaryText,
  formatFilterDateRangeSummary,
  getDatePresetLabel,
} from '../../utils/filterUi';
import { DatePresetSelector } from '../DatePresetSelector';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';

interface AuditLogPageProps {
  logs: AuditLog[];
  branches: Branch[];
}

export function AuditLogPage({ logs, branches }: AuditLogPageProps) {
  const todayIso = getWIBISODate(new Date());
  const monthStartIso = getWIBMonthStartISO(new Date());

  const [preset, setPreset] = useState<DatePreset>('month');
  const [startDate, setStartDate] = useState<string>(monthStartIso);
  const [endDate, setEndDate] = useState<string>(todayIso);

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const range = getWIBDatePresetRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b.nama])), [branches]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => isTimestampInWIBDateRange(log.createdAt, startDate, endDate));
  }, [logs, startDate, endDate]);

  return (
    <div className="space-y-5">
      {/* Date Filter Bar */}
      <ExpandableFilterPanel
        title="Filter Log"
        ariaLabel="Filter Log Aktivitas"
        summary={buildFilterSummaryText([
          getDatePresetLabel(preset),
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={preset !== 'month' ? 1 : 0}
        onReset={() => handleSelectPreset('month')}
        headerActions={
          <div className="text-xs font-bold text-neutral-600 px-1">
            Menampilkan {filteredLogs.length} aktivitas
          </div>
        }
        quickSlot={<DatePresetSelector value={preset} onChange={handleSelectPreset} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="log-filter-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="log-filter-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label htmlFor="log-filter-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="log-filter-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>
      </ExpandableFilterPanel>

      {filteredLogs.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">
            {logs.length === 0 ? 'Belum ada aktivitas tercatat' : 'Tidak ada aktivitas pada periode ini'}
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            {logs.length === 0
              ? 'Aktivitas penting seperti login, perubahan menu, pembatalan transaksi, dan kelola karyawan akan tampil di sini.'
              : 'Ubah pilihan tanggal untuk melihat log aktivitas pada periode lainnya.'}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Waktu (WIB)</th>
                  <th className="px-4 py-3 font-bold">Aksi</th>
                  <th className="px-4 py-3 font-bold">Oleh</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FFFDF5]">
                    <td className="px-4 py-3 font-mono-num text-xs text-neutral-700 whitespace-nowrap">
                      {formatDateTimeWIB(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-[#222222] whitespace-nowrap">
                      {log.aksi}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#222222]">{log.oleh}</td>
                    <td className="px-4 py-3 text-neutral-700">
                      {log.branchId === 'PUSAT'
                        ? 'Pusat'
                        : branchMap.get(log.branchId) || log.branchId}
                    </td>
                    <td className="px-4 py-3 text-neutral-800">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
