import { useMemo } from 'react';
import type { AuditLog, Branch } from '../../types/index';
import { formatDateTimeWIB } from '../../utils/format';

interface AuditLogPageProps {
  logs: AuditLog[];
  branches: Branch[];
}

export function AuditLogPage({ logs, branches }: AuditLogPageProps) {
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b.nama])), [branches]);

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <h2 className="text-lg font-extrabold text-[#222222]">Belum ada aktivitas tercatat</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Aktivitas penting seperti login, perubahan menu, pembatalan transaksi, dan kelola karyawan akan tampil di sini.
        </p>
      </div>
    );
  }

  return (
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
            {logs.map((log) => (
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
  );
}
