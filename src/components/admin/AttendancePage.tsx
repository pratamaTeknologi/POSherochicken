import { Clock } from 'lucide-react';

export function AttendancePage() {
  return (
    <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-8 sm:p-12 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B]">
        <Clock className="h-7 w-7 text-[#222222]" />
      </div>
      <h2 className="text-xl font-extrabold text-[#222222]">Absensi Karyawan</h2>
      <p className="mt-2 text-sm font-medium text-neutral-600">
        Sedang dalam pengembangan
      </p>
    </div>
  );
}
