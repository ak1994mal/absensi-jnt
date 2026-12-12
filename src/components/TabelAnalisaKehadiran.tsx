import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  Pencil,
  Printer,
  RefreshCw,
  Table as TableIcon,
  Wallet,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import {
  exportLaporanBulananPDF,
  exportPayrollBackupApi,
  getLaporanBulananMatriks,
  parseHHMMToMinutes,
  updateAbsensiMatriks
} from '../api';
import {
  MatrixBulananData,
  MatrixCellItem,
  MatrixPegawaiRow,
  MatrixStatusKode,
  PayrollBackupEmployeeItem
} from '../types/attendance';

interface TabelAnalisaKehadiranProps {
  gasUrlConfigured: boolean;
  defaultMonthStr: string;
  availableOutlets: string[];
  availablePositions: string[];
  onRequireOwnerReauth: () => void;
  onDataMutated?: () => void;
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' }
];

const STATUS_CHOICES: { value: MatrixStatusKode; label: string }[] = [
  { value: 'H', label: 'H (Hadir)' },
  { value: 'T', label: 'T (Terlambat)' },
  { value: 'S', label: 'S (Sakit)' },
  { value: 'I', label: 'I (Izin)' },
  { value: 'A', label: 'A (Alpa)' },
  { value: 'LIB', label: 'LIB (Libur)' },
  { value: '-', label: '- (Kosong)' }
];

function getCellBackgroundClass(
  statusKode: MatrixStatusKode,
  isSunday: boolean,
  backupKode?: 'BKP' | 'ROT' | ''
): string {
  if (statusKode === 'T') return 'bg-orange-100/90';
  if (backupKode && statusKode === 'H') {
    return backupKode === 'ROT' ? 'bg-indigo-50/90' : 'bg-purple-50/90';
  }
  if (statusKode === 'A') return 'bg-red-100/90';
  if (statusKode === 'S') return 'bg-sky-50';
  if (statusKode === 'I') return 'bg-amber-50';
  if (statusKode === 'LIB') return 'bg-slate-100';
  if (isSunday) return 'bg-gray-100';
  return 'bg-white';
}

function getStatusBadgeClass(statusKode: MatrixStatusKode): string {
  switch (statusKode) {
    case 'H':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'T':
      return 'bg-orange-200/80 text-orange-900 border-orange-300';
    case 'S':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'I':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'A':
      return 'bg-red-200/80 text-red-900 border-red-300';
    case 'LIB':
      return 'bg-slate-200 text-slate-700 border-slate-300';
    default:
      return 'bg-neutral-50 text-neutral-400 border-neutral-200';
  }
}

function formatStatusChipText(cell: MatrixCellItem): string {
  if (cell.statusKode === 'T' && cell.menitTelat > 0) {
    return `T(${cell.menitTelat}m)`;
  }
  return cell.statusKode;
}

const OUTLET_COLOR_PALETTES = [
  {
    badge: 'bg-purple-100 text-purple-800 border-purple-300 hover:bg-purple-200/80 focus-visible:ring-purple-500',
    clear: 'border-purple-300 bg-purple-100/90 text-purple-700 hover:bg-red-100 hover:text-red-700 hover:border-red-300 focus-visible:ring-red-500',
    chip: 'bg-purple-50 text-purple-800 border-purple-200'
  },
  {
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300 hover:bg-indigo-200/80 focus-visible:ring-indigo-500',
    clear: 'border-indigo-300 bg-indigo-100/90 text-indigo-700 hover:bg-red-100 hover:text-red-700 hover:border-red-300 focus-visible:ring-red-500',
    chip: 'bg-indigo-50 text-indigo-800 border-indigo-200'
  },
  {
    badge: 'bg-pink-100 text-pink-800 border-pink-300 hover:bg-pink-200/80 focus-visible:ring-pink-500',
    clear: 'border-pink-300 bg-pink-100/90 text-pink-700 hover:bg-red-100 hover:text-red-700 hover:border-red-300 focus-visible:ring-red-500',
    chip: 'bg-pink-50 text-pink-800 border-pink-200'
  },
  {
    badge: 'bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-200/80 focus-visible:ring-sky-500',
    clear: 'border-sky-300 bg-sky-100/90 text-sky-700 hover:bg-red-100 hover:text-red-700 hover:border-red-300 focus-visible:ring-red-500',
    chip: 'bg-sky-50 text-sky-800 border-sky-200'
  },
  {
    badge: 'bg-teal-100 text-teal-800 border-teal-300 hover:bg-teal-200/80 focus-visible:ring-teal-500',
    clear: 'border-teal-300 bg-teal-100/90 text-teal-700 hover:bg-red-100 hover:text-red-700 hover:border-red-300 focus-visible:ring-red-500',
    chip: 'bg-teal-50 text-teal-800 border-teal-200'
  },
  {
    badge: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200/80 focus-visible:ring-amber-500',
    clear: 'border-amber-300 bg-amber-100/90 text-amber-700 hover:bg-red-100 hover:text-red-700 hover:border-red-300 focus-visible:ring-red-500',
    chip: 'bg-amber-50 text-amber-800 border-amber-200'
  }
] as const;

function getOutletBadgePalette(outletKode?: string) {
  const clean = String(outletKode || '').trim().toUpperCase();
  if (!clean) return OUTLET_COLOR_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return OUTLET_COLOR_PALETTES[hash % OUTLET_COLOR_PALETTES.length];
}

export default function TabelAnalisaKehadiran({
  gasUrlConfigured,
  defaultMonthStr,
  availableOutlets,
  availablePositions,
  onRequireOwnerReauth,
  onDataMutated
}: TabelAnalisaKehadiranProps) {
  const initialParts = useMemo(() => {
    const m = String(defaultMonthStr || '').match(/^(\d{4})-(\d{2})$/);
    if (m) {
      return { tahun: parseInt(m[1], 10), bulan: parseInt(m[2], 10) };
    }
    const now = new Date();
    return { tahun: now.getFullYear(), bulan: now.getMonth() + 1 };
  }, [defaultMonthStr]);

  const [bulan, setBulan] = useState<number>(initialParts.bulan);
  const [tahun, setTahun] = useState<number>(initialParts.tahun);
  const [filterOutlet, setFilterOutlet] = useState<string>('ALL');
  const [filterPosisi, setFilterPosisi] = useState<string>('ALL');

  const [matrixData, setMatrixData] = useState<MatrixBulananData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [savingCount, setSavingCount] = useState<number>(0);
  const [exportingPayroll, setExportingPayroll] = useState<boolean>(false);

  // Active inline time editing target: `${empKey}|${day}|masuk|pulang`
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');

  // Pending confirmation when editing Jam Masuk while Jam Pulang already exists
  const [pendingMasukConfirm, setPendingMasukConfirm] = useState<{
    emp: MatrixPegawaiRow;
    cell: MatrixCellItem;
    newJamMasuk: string;
  } | null>(null);

  // Pending confirmation/reason modal when changing status to S / I / A
  const [pendingAbsenceModal, setPendingAbsenceModal] = useState<{
    emp: MatrixPegawaiRow;
    cell: MatrixCellItem;
    nextStatus: 'S' | 'I' | 'A';
    alasan: string;
  } | null>(null);

  // Last hovered date (YYYY-MM-DD) for position override modal default
  const [hoveredTanggalYmd, setHoveredTanggalYmd] = useState<string>('');

  // Inline Position Override modal ("Ubah Penugasan Posisi")
  const [positionModal, setPositionModal] = useState<{
    emp: MatrixPegawaiRow;
    newPosisi: string;
    tanggalYmd: string;
    applyWholeMonth: boolean;
    alasan: string;
    submitting: boolean;
    progressText: string;
  } | null>(null);

  const fetchSeqRef = useRef<number>(0);

  const yearOptions = useMemo(() => {
    const cur = new Date().getFullYear();
    const list: number[] = [];
    for (let y = cur - 2; y <= cur + 1; y++) {
      list.push(y);
    }
    if (!list.includes(tahun)) list.push(tahun);
    return list.sort((a, b) => a - b);
  }, [tahun]);

  const mergedOutlets = useMemo(() => {
    const set = new Set<string>(availableOutlets.filter(Boolean));
    (matrixData?.filterOptions?.outlets || []).forEach((o) => o && set.add(o));
    return Array.from(set).sort();
  }, [availableOutlets, matrixData?.filterOptions?.outlets]);

  const mergedPositions = useMemo(() => {
    const set = new Set<string>(availablePositions.filter(Boolean));
    (matrixData?.filterOptions?.positions || []).forEach((p) => p && set.add(p));
    return Array.from(set).sort();
  }, [availablePositions, matrixData?.filterOptions?.positions]);

  const fetchMatrix = useCallback(async (silent = false) => {
    if (!gasUrlConfigured) {
      setErrorMsg('URL Google Apps Script belum terkonfigurasi.');
      return;
    }
    const isSilent = silent === true;
    const seq = ++fetchSeqRef.current;
    if (!isSilent) {
      setLoading(true);
      setErrorMsg('');
    }
    try {
      const res = await getLaporanBulananMatriks({
        bulan,
        tahun,
        outlet: filterOutlet,
        posisi: filterPosisi
      });
      if (seq !== fetchSeqRef.current) return;
      if (res?.authRequired) {
        onRequireOwnerReauth();
        toast.error(res.message || 'Sesi Owner berakhir. Silakan login ulang.');
        return;
      }
      if (res?.status === 'success' && res?.data) {
        setMatrixData(res.data);
      } else if (!isSilent) {
        setErrorMsg(res?.message || 'Gagal memuat tabel analisa kehadiran.');
      }
    } catch (err: any) {
      if (seq !== fetchSeqRef.current) return;
      if (!isSilent) {
        setErrorMsg(err?.message || 'Koneksi gagal saat memuat matriks kehadiran.');
      }
    } finally {
      if (seq === fetchSeqRef.current && !isSilent) {
        setLoading(false);
      }
    }
  }, [bulan, tahun, filterOutlet, filterPosisi, gasUrlConfigured, onRequireOwnerReauth]);

  useEffect(() => {
    fetchMatrix();
  }, [fetchMatrix]);

  const commitCellMutation = async (params: {
    emp: MatrixPegawaiRow;
    cell: MatrixCellItem;
    field: 'masuk' | 'pulang' | 'status';
    value: string;
    alasan?: string;
    confirmRecalculate?: boolean;
  }) => {
    const { emp, cell, field, value, alasan, confirmRecalculate } = params;
    if (!matrixData) return;

    const prevData = matrixData;
    // Optimistic preview update
    const nextPegawai = matrixData.pegawai.map((p) => {
      if (p.nama !== emp.nama || p.idPegawai !== emp.idPegawai) return p;
      const dayIdx = cell.day - 1;
      const updatedCells = [...p.cells];
      const targetCell = { ...updatedCells[dayIdx] };
      const updatedMasuk = [...p.barisMasuk];
      const updatedPulang = [...p.barisPulang];
      const updatedStatus = [...p.statusPerTanggal];

      if (field === 'masuk') {
        const cleanVal = value.trim() || '-';
        targetCell.jamMasuk = cleanVal;
        updatedMasuk[dayIdx] = cleanVal;
        if (cleanVal === '-') {
          targetCell.statusKode = '-';
          updatedStatus[dayIdx] = '-';
        }
      } else if (field === 'pulang') {
        const cleanVal = value.trim() || '-';
        targetCell.jamPulang = cleanVal;
        updatedPulang[dayIdx] = cleanVal;
      } else if (field === 'status') {
        const kode = value as MatrixStatusKode;
        targetCell.statusKode = kode;
        updatedStatus[dayIdx] = kode;
        if (kode !== 'H' && kode !== 'T') {
          targetCell.jamMasuk = '-';
          targetCell.jamPulang = '-';
          updatedMasuk[dayIdx] = '-';
          updatedPulang[dayIdx] = '-';
        }
      }
      updatedCells[dayIdx] = targetCell;
      return {
        ...p,
        barisMasuk: updatedMasuk,
        barisPulang: updatedPulang,
        statusPerTanggal: updatedStatus,
        cells: updatedCells
      };
    });
    setMatrixData({ ...matrixData, pegawai: nextPegawai });
    setSavingCount((c) => c + 1);

    try {
      const res = await updateAbsensiMatriks({
        idPegawai: emp.idPegawai,
        nama: emp.nama,
        tanggal: cell.tanggalDmy,
        field,
        value,
        alasan,
        confirmRecalculate,
        filterOutlet,
        filterPosisi
      });

      if (res?.authRequired) {
        setMatrixData(prevData);
        onRequireOwnerReauth();
        toast.error(res.message || 'Sesi Owner berakhir. Silakan login ulang.');
        return;
      }

      if (res?.status !== 'success') {
        setMatrixData(prevData);
        toast.error(res?.message || 'Gagal menyimpan perubahan sel.');
        return;
      }

      const returnedRow = res?.data?.employeeRow as MatrixPegawaiRow | null | undefined;
      const returnedGrand = res?.data?.grandTotal;
      if (returnedRow) {
        setMatrixData((cur) => {
          if (!cur) return cur;
          return {
            ...cur,
            pegawai: cur.pegawai.map((p) =>
              p.nama === emp.nama && p.idPegawai === emp.idPegawai ? returnedRow : p
            ),
            grandTotal: returnedGrand || cur.grandTotal
          };
        });
      } else {
        await fetchMatrix();
      }
      onDataMutated?.();
    } catch (err: any) {
      setMatrixData(prevData);
      toast.error(err?.message || 'Koneksi gagal; perubahan dibatalkan.');
    } finally {
      setSavingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleStartTimeEdit = (emp: MatrixPegawaiRow, cell: MatrixCellItem, rowType: 'masuk' | 'pulang') => {
    if (rowType === 'pulang' && (!cell.jamMasuk || cell.jamMasuk === '-')) {
      toast.error('Isi Jam Masuk terlebih dahulu sebelum mengisi Jam Pulang.');
      return;
    }
    const key = `${emp.idPegawai || emp.nama}|${cell.day}|${rowType}`;
    const current = rowType === 'masuk' ? cell.jamMasuk : cell.jamPulang;
    setEditingKey(key);
    setEditingValue(current && current !== '-' ? current : '');
  };

  const handleCommitTimeEdit = (emp: MatrixPegawaiRow, cell: MatrixCellItem, rowType: 'masuk' | 'pulang') => {
    const nextVal = editingValue.trim() || '-';
    const prevVal = (rowType === 'masuk' ? cell.jamMasuk : cell.jamPulang) || '-';
    setEditingKey(null);

    if (nextVal === prevVal) return;

    if (rowType === 'masuk') {
      if (nextVal === '-' && cell.jamPulang && cell.jamPulang !== '-') {
        toast.error(`Kosongkan Jam Pulang (${cell.jamPulang}) terlebih dahulu sebelum menghapus Jam Masuk.`);
        return;
      }
      if (nextVal !== '-' && cell.jamPulang && cell.jamPulang !== '-') {
        const mIn = parseHHMMToMinutes(nextVal);
        const mOut = parseHHMMToMinutes(cell.jamPulang);
        if (mIn !== null && mOut !== null && mOut < mIn) {
          toast.error(`Jam Masuk (${nextVal}) tidak boleh melebihi Jam Pulang (${cell.jamPulang}).`);
          return;
        }
        // Konfirmasi wajib bila Jam Pulang sudah terisi (sesuai pilihan Owner)
        setPendingMasukConfirm({ emp, cell, newJamMasuk: nextVal });
        return;
      }
      commitCellMutation({ emp, cell, field: 'masuk', value: nextVal });
      return;
    }

    // rowType === 'pulang'
    if (nextVal !== '-' && cell.jamMasuk && cell.jamMasuk !== '-') {
      const mIn = parseHHMMToMinutes(cell.jamMasuk);
      const mOut = parseHHMMToMinutes(nextVal);
      if (mIn !== null && mOut !== null && mOut < mIn) {
        toast.error(`Jam Pulang (${nextVal}) tidak boleh lebih awal dari Jam Masuk (${cell.jamMasuk}).`);
        return;
      }
    }
    commitCellMutation({ emp, cell, field: 'pulang', value: nextVal });
  };

  const handleStatusChange = (emp: MatrixPegawaiRow, cell: MatrixCellItem, nextStatus: MatrixStatusKode) => {
    if (nextStatus === cell.statusKode) return;

    if (nextStatus === 'S' || nextStatus === 'I' || nextStatus === 'A') {
      const defaults: Record<'S' | 'I' | 'A', string> = {
        S: 'Sakit (Dicatat via Tabel Analisa)',
        I: 'Izin (Dicatat via Tabel Analisa)',
        A: 'Alpa (Dicatat via Tabel Analisa)'
      };
      setPendingAbsenceModal({
        emp,
        cell,
        nextStatus,
        alasan: defaults[nextStatus]
      });
      return;
    }

    commitCellMutation({ emp, cell, field: 'status', value: nextStatus });
  };

  const toYmdFromDmy = (dmy: string): string => {
    const m = String(dmy || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
  };

  const toDmyFromYmd = (ymd: string): string => {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  };

  const openPositionModal = (emp: MatrixPegawaiRow, targetCell?: MatrixCellItem) => {
    const attended = emp.cells.filter(
      (c) => c.jamMasuk !== '-' && (c.statusKode === 'H' || c.statusKode === 'T')
    );
    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const mm = String(bulan).padStart(2, '0');
    const monthPrefix = `${tahun}-${mm}-`;

    const targetCellYmd = targetCell ? toYmdFromDmy(targetCell.tanggalDmy) : '';
    let defaultYmd = `${monthPrefix}01`;
    if (targetCellYmd) {
      defaultYmd = targetCellYmd;
    } else if (hoveredTanggalYmd && hoveredTanggalYmd.startsWith(monthPrefix)) {
      defaultYmd = hoveredTanggalYmd;
    } else if (todayYmd.startsWith(monthPrefix)) {
      defaultYmd = todayYmd;
    } else if (attended.length > 0) {
      defaultYmd = toYmdFromDmy(attended[attended.length - 1].tanggalDmy) || defaultYmd;
    }

    const findMergedPos = (candidates: string[]) => {
      for (const cand of candidates) {
        const hit = mergedPositions.find((p) => p.toLowerCase().trim() === cand);
        if (hit) return hit;
      }
      return undefined;
    };
    const isAlreadyMarkedBackup =
      targetCell?.backupKode === 'BKP' || targetCell?.backupKode === 'ROT';
    const alternatePos = mergedPositions.find(
      (p) => p.toLowerCase().trim() !== emp.posisi.toLowerCase().trim()
    );
    const preferredBackupPos =
      emp.posisi.toLowerCase().trim() === 'admin (backup)'
        ? findMergedPos(['admin'])
        : findMergedPos(['admin (backup)', 'admin']);
    const defaultNewPosisi = isAlreadyMarkedBackup
      ? findMergedPos([emp.posisi.toLowerCase().trim()]) || emp.posisi
      : preferredBackupPos || alternatePos || emp.posisi || mergedPositions[0] || 'Admin';

    setPositionModal({
      emp,
      newPosisi: defaultNewPosisi,
      tanggalYmd: defaultYmd,
      applyWholeMonth: false,
      alasan: '',
      submitting: false,
      progressText: ''
    });
  };

  const handleSubmitPositionOverride = async () => {
    if (!positionModal || !matrixData) return;
    const { emp, newPosisi, tanggalYmd, applyWholeMonth, alasan } = positionModal;
    if (!newPosisi.trim()) {
      toast.error('Pilih posisi baru terlebih dahulu.');
      return;
    }

    const attendedCells = emp.cells.filter(
      (c) => c.jamMasuk !== '-' && (c.statusKode === 'H' || c.statusKode === 'T')
    );

    if (applyWholeMonth) {
      if (attendedCells.length === 0) {
        toast.error(`${emp.nama} belum memiliki absensi hadir pada bulan ini.`);
        return;
      }
      setPositionModal((prev) =>
        prev ? { ...prev, submitting: true, progressText: `Menyimpan 1 dari ${attendedCells.length} hari...` } : prev
      );
      setSavingCount((c) => c + 1);
      let latestRow: MatrixPegawaiRow | null = null;
      let latestGrand = matrixData.grandTotal;
      let updatedCount = 0;

      try {
        for (let i = 0; i < attendedCells.length; i++) {
          const targetCell = attendedCells[i];
          setPositionModal((prev) =>
            prev ? { ...prev, progressText: `Memproses ${i + 1}/${attendedCells.length} (${targetCell.tanggalDmy})...` } : prev
          );
          const res = await updateAbsensiMatriks({
            idPegawai: emp.idPegawai,
            nama: emp.nama,
            tanggal: targetCell.tanggalDmy,
            field: 'posisi',
            value: newPosisi,
            alasan: alasan.trim() || undefined,
            filterOutlet,
            filterPosisi
          });
          if (res?.authRequired) {
            onRequireOwnerReauth();
            toast.error(res.message || 'Sesi Owner berakhir. Silakan login ulang.');
            setPositionModal(null);
            return;
          }
          if (res?.status !== 'success') {
            toast.error(res?.message || `Gagal memperbarui tanggal ${targetCell.tanggalDmy}.`);
            if (updatedCount > 0) await fetchMatrix();
            setPositionModal((prev) => (prev ? { ...prev, submitting: false, progressText: '' } : prev));
            return;
          }
          updatedCount += 1;
          if (res?.data?.employeeRow) latestRow = res.data.employeeRow;
          if (res?.data?.grandTotal) latestGrand = res.data.grandTotal;
        }

        if (latestRow) {
          setMatrixData((cur) => {
            if (!cur) return cur;
            return {
              ...cur,
              pegawai: cur.pegawai.map((p) =>
                p.nama === emp.nama && p.idPegawai === emp.idPegawai ? (latestRow as MatrixPegawaiRow) : p
              ),
              grandTotal: latestGrand || cur.grandTotal
            };
          });
        }
        await fetchMatrix(true);
        onDataMutated?.();
        toast.success(`Posisi berhasil diubah menjadi ${newPosisi} (${updatedCount} hari hadir).`);
        setPositionModal(null);
      } catch (err: any) {
        if (updatedCount > 0) await fetchMatrix(true);
        toast.error(err?.message || 'Koneksi gagal saat memperbarui posisi.');
        setPositionModal((prev) => (prev ? { ...prev, submitting: false, progressText: '' } : prev));
      } finally {
        setSavingCount((c) => Math.max(0, c - 1));
      }
      return;
    }

    // Single-date override
    const targetDmy = toDmyFromYmd(tanggalYmd);
    if (!targetDmy) {
      toast.error('Pilih tanggal yang valid terlebih dahulu.');
      return;
    }
    const matchedCell = emp.cells.find((c) => c.tanggalDmy === targetDmy);
    if (!matchedCell || matchedCell.jamMasuk === '-' || (matchedCell.statusKode !== 'H' && matchedCell.statusKode !== 'T')) {
      toast.error(`Pegawai belum memiliki absensi hadir pada tanggal ${targetDmy}. Perubahan posisi hanya dapat dilakukan pada tanggal yang sudah absen.`);
      return;
    }

    setPositionModal((prev) => (prev ? { ...prev, submitting: true, progressText: 'Menyimpan...' } : prev));
    setSavingCount((c) => c + 1);
    try {
      const res = await updateAbsensiMatriks({
        idPegawai: emp.idPegawai,
        nama: emp.nama,
        tanggal: targetDmy,
        field: 'posisi',
        value: newPosisi,
        alasan: alasan.trim() || undefined,
        filterOutlet,
        filterPosisi
      });
      if (res?.authRequired) {
        onRequireOwnerReauth();
        toast.error(res.message || 'Sesi Owner berakhir. Silakan login ulang.');
        setPositionModal(null);
        return;
      }
      if (res?.status !== 'success') {
        toast.error(res?.message || 'Gagal mengubah posisi.');
        setPositionModal((prev) => (prev ? { ...prev, submitting: false, progressText: '' } : prev));
        return;
      }
      const returnedRow = res?.data?.employeeRow as MatrixPegawaiRow | null | undefined;
      const returnedGrand = res?.data?.grandTotal;
      if (returnedRow) {
        setMatrixData((cur) => {
          if (!cur) return cur;
          return {
            ...cur,
            pegawai: cur.pegawai.map((p) =>
              p.nama === emp.nama && p.idPegawai === emp.idPegawai ? returnedRow : p
            ),
            grandTotal: returnedGrand || cur.grandTotal
          };
        });
      }
      await fetchMatrix(true);
      onDataMutated?.();
      toast.success(`Posisi berhasil diubah menjadi ${newPosisi} (${targetDmy}).`);
      setPositionModal(null);
    } catch (err: any) {
      toast.error(err?.message || 'Koneksi gagal saat mengubah posisi.');
      setPositionModal((prev) => (prev ? { ...prev, submitting: false, progressText: '' } : prev));
    } finally {
      setSavingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleClearBackup = async (
    emp: MatrixPegawaiRow,
    targetDmy: string,
    alasan?: string,
    closeModalOnSuccess = false
  ) => {
    if (!targetDmy) return;
    if (closeModalOnSuccess) {
      setPositionModal((prev) => (prev ? { ...prev, submitting: true, progressText: 'Menghapus label BKP...' } : prev));
    }
    setSavingCount((c) => c + 1);
    try {
      const res = await updateAbsensiMatriks({
        idPegawai: emp.idPegawai,
        nama: emp.nama,
        tanggal: targetDmy,
        field: 'clear_backup',
        value: '',
        alasan: alasan?.trim() || undefined,
        filterOutlet,
        filterPosisi
      });
      if (res?.authRequired) {
        onRequireOwnerReauth();
        toast.error(res.message || 'Sesi Owner berakhir. Silakan login ulang.');
        if (closeModalOnSuccess) setPositionModal(null);
        return;
      }
      if (res?.status !== 'success') {
        toast.error(res?.message || 'Gagal menghapus label BKP.');
        if (closeModalOnSuccess) {
          setPositionModal((prev) => (prev ? { ...prev, submitting: false, progressText: '' } : prev));
        }
        return;
      }
      const returnedRow = res?.data?.employeeRow as MatrixPegawaiRow | null | undefined;
      const returnedGrand = res?.data?.grandTotal;
      if (returnedRow) {
        setMatrixData((cur) => {
          if (!cur) return cur;
          return {
            ...cur,
            pegawai: cur.pegawai.map((p) =>
              p.nama === emp.nama && p.idPegawai === emp.idPegawai ? returnedRow : p
            ),
            grandTotal: returnedGrand || cur.grandTotal
          };
        });
      }
      await fetchMatrix(true);
      onDataMutated?.();
      toast.success(`Label BKP untuk ${emp.nama} (${targetDmy}) berhasil dihapus.`);
      if (closeModalOnSuccess) {
        setPositionModal(null);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Koneksi gagal saat menghapus label BKP.');
      if (closeModalOnSuccess) {
        setPositionModal((prev) => (prev ? { ...prev, submitting: false, progressText: '' } : prev));
      }
    } finally {
      setSavingCount((c) => Math.max(0, c - 1));
    }
  };

  const handlePrintPdf = () => {
    if (!matrixData) return;
    // Audit export request secara non-blocking agar dialog print browser langsung terbuka
    exportLaporanBulananPDF({
      bulan,
      tahun,
      outlet: filterOutlet,
      posisi: filterPosisi
    }).catch(() => {});
    window.print();
  };

  const handleExportPayrollCsv = async () => {
    if (!gasUrlConfigured) {
      toast.error('URL Google Apps Script belum terkonfigurasi.');
      return;
    }
    setExportingPayroll(true);
    try {
      const res = await exportPayrollBackupApi({
        bulan,
        tahun,
        outlet: filterOutlet,
        posisi: filterPosisi
      });
      if (res?.authRequired) {
        onRequireOwnerReauth();
        return;
      }
      if (res?.status !== 'success') {
        toast.error(res?.message || 'Gagal mengekspor data payroll backup.');
        return;
      }
      const list = Array.isArray(res.data) ? (res.data as PayrollBackupEmployeeItem[]) : [];
      if (list.length === 0) {
        toast.info('Belum ada data Admin Backup ber-honor pada periode & filter ini.');
        return;
      }

      const escapeCsvField = (v: string | number) => {
        const s = String(v ?? '');
        if (/[",\r\n]/.test(s)) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };

      const header = [
        'Nama Pegawai',
        'Posisi',
        'Outlet Asal',
        'Total Hari Backup',
        'Total Unit Honor',
        'Tanggal Backup',
        'Outlet Tugas',
        'Unit Honor Harian',
        'Label'
      ];
      const csvLines: string[] = [header.map(escapeCsvField).join(',')];

      list.forEach((emp) => {
        const empTotalHonor = Number(emp.totalUnitHonor ?? 0).toFixed(2);
        const details = Array.isArray(emp.detailHarian) ? emp.detailHarian : [];
        details.forEach((d) => {
          csvLines.push(
            [
              emp.nama,
              emp.posisi,
              emp.outletAsal,
              emp.totalHariBackup,
              empTotalHonor,
              d.tanggal,
              d.outletTugas,
              Number(d.unitHonor ?? 0).toFixed(2),
              d.label
            ]
              .map(escapeCsvField)
              .join(',')
          );
        });
      });

      const bom = '\uFEFF';
      const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const monthName = MONTH_OPTIONS.find((m) => m.value === bulan)?.label || String(bulan).padStart(2, '0');
      const filename = `Payroll_Backup_${monthName}_${tahun}.csv`;
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Payroll Backup CSV (${list.length} pegawai) berhasil diunduh.`);
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mengunduh Payroll Backup CSV.');
    } finally {
      setExportingPayroll(false);
    }
  };

  const handleExportExcel = () => {
    if (!matrixData) return;
    const days = matrixData.dayHeaders;
    const periodLabel = matrixData.periodeLabel;
    const outletLabel = filterOutlet === 'ALL' ? 'Semua Outlet' : filterOutlet;
    const posisiLabel = filterPosisi === 'ALL' ? 'Semua Posisi' : filterPosisi;

    const titleRow = [`TABEL ANALISA KEHADIRAN PEGAWAI — ${periodLabel.toUpperCase()}`];
    const metaRow = [`Outlet: ${outletLabel} | Posisi: ${posisiLabel}`];

    const headerRow1 = ['No.', 'Nama Pegawai', 'Posisi (Default)', 'Baris', ...days.map((d) => String(d.day)), 'H', 'T', 'S', 'I', 'A', 'LIB', 'BKP', 'Honor', 'Total Jam Kerja', 'Total Lembur', 'Total Menit Telat', 'Rincian Backup'];
    const headerRow2 = ['', '', '', '', ...days.map((d) => d.hariSingkat), '', '', '', '', '', '', '', '', '', '', '', ''];

    const aoa: (string | number)[][] = [titleRow, metaRow, [], headerRow1, headerRow2];
    const merges: XLSX.Range[] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: headerRow1.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: headerRow1.length - 1 } },
      // Merge 2 rows for fixed & summary header columns
      { s: { r: 3, c: 0 }, e: { r: 4, c: 0 } },
      { s: { r: 3, c: 1 }, e: { r: 4, c: 1 } },
      { s: { r: 3, c: 2 }, e: { r: 4, c: 2 } },
      { s: { r: 3, c: 3 }, e: { r: 4, c: 3 } }
    ];
    const summaryStartCol = 4 + days.length;
    for (let sc = 0; sc < 12; sc++) {
      merges.push({ s: { r: 3, c: summaryStartCol + sc }, e: { r: 4, c: summaryStartCol + sc } });
    }

    matrixData.pegawai.forEach((emp, idx) => {
      const rMasuk = aoa.length;
      const masukCells = emp.cells.map((c) => {
        if (c.jamMasuk !== '-') {
          const bkpDisplay = c.backupLabel || c.backupKode;
          const bkpTag = bkpDisplay
            ? ` [${bkpDisplay}: ${c.posisiTugas || '-'} @ ${c.outletTugas || '-'}]`
            : '';
          if (c.statusKode === 'T' && c.menitTelat > 0) {
            return `${c.jamMasuk} (${c.statusDetail})${bkpTag}`;
          }
          return `${c.jamMasuk}${bkpTag}`;
        }
        return c.statusKode;
      });
      const pulangCells = emp.cells.map((c) => c.jamPulang);
      const rincianStr =
        Array.isArray(emp.ringkasan.rincianBackup) && emp.ringkasan.rincianBackup.length > 0
          ? emp.ringkasan.rincianBackup
              .map((rb) => `${rb.kode}: ${rb.hari}h (${Number(rb.unitHonor ?? 0).toFixed(2)})`)
              .join(' | ')
          : '-';

      aoa.push([
        idx + 1,
        emp.nama,
        emp.posisi,
        'Masuk',
        ...masukCells,
        emp.ringkasan.hadir,
        emp.ringkasan.terlambat,
        emp.ringkasan.sakit,
        emp.ringkasan.izin,
        emp.ringkasan.alpa,
        emp.ringkasan.libur,
        emp.ringkasan.backup ?? 0,
        Number(Number(emp.ringkasan.totalUnitHonor ?? 0).toFixed(2)),
        emp.ringkasan.totalJamKerja,
        emp.ringkasan.totalLembur,
        emp.ringkasan.totalMenitTelat,
        rincianStr
      ]);
      aoa.push([
        '',
        '',
        '',
        'Pulang',
        ...pulangCells,
        '', '', '', '', '', '', '', '', '', '', '', ''
      ]);

      merges.push({ s: { r: rMasuk, c: 0 }, e: { r: rMasuk + 1, c: 0 } });
      merges.push({ s: { r: rMasuk, c: 1 }, e: { r: rMasuk + 1, c: 1 } });
      merges.push({ s: { r: rMasuk, c: 2 }, e: { r: rMasuk + 1, c: 2 } });
      for (let sc = 0; sc < 12; sc++) {
        merges.push({
          s: { r: rMasuk, c: summaryStartCol + sc },
          e: { r: rMasuk + 1, c: summaryStartCol + sc }
        });
      }
    });

    const gt = matrixData.grandTotal;
    const gtBackupTotal = gt.totalHariBackup ?? gt.backup ?? 0;
    const gtRincianStr =
      gtBackupTotal > 0
        ? `${gtBackupTotal}h (${Number(gt.totalUnitHonor ?? 0).toFixed(2)})`
        : '-';
    aoa.push([
      'TOTAL',
      `${matrixData.pegawai.length} Pegawai`,
      '',
      '',
      ...days.map(() => ''),
      gt.hadir,
      gt.terlambat,
      gt.sakit,
      gt.izin,
      gt.alpa,
      gt.libur,
      gt.backup ?? 0,
      Number(Number(gt.totalUnitHonor ?? 0).toFixed(2)),
      gt.totalJamKerja,
      gt.totalLembur,
      gt.totalMenitTelat,
      gtRincianStr
    ]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = merges;
    ws['!cols'] = [
      { wch: 5 },
      { wch: 24 },
      { wch: 14 },
      { wch: 8 },
      ...days.map(() => ({ wch: 11 })),
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 6 },
      { wch: 6 },
      { wch: 8 },
      { wch: 13 },
      { wch: 10 },
      { wch: 11 },
      { wch: 24 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Analisa Kehadiran');
    const mmStr = String(bulan).padStart(2, '0');
    XLSX.writeFile(wb, `Tabel-Analisa-Kehadiran-${tahun}-${mmStr}.xlsx`);
    toast.success('File Excel (.xlsx) berhasil diunduh.');
  };

  const resetFilters = () => {
    setFilterOutlet('ALL');
    setFilterPosisi('ALL');
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Formal Letterhead Only Shown During Print / PDF */}
      <div className="print-only mb-3 border-b border-slate-400 pb-2">
        <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase">
          Tabel Analisa Kehadiran Pegawai — {matrixData?.periodeLabel || `${bulan}/${tahun}`}
        </h2>
        <p className="text-[10px] text-slate-600 mt-0.5">
          Outlet: {filterOutlet === 'ALL' ? 'Semua Outlet' : filterOutlet} &nbsp;|&nbsp; Posisi:{' '}
          {filterPosisi === 'ALL' ? 'Semua Posisi' : filterPosisi} &nbsp;|&nbsp; Total Pegawai:{' '}
          {matrixData?.pegawai.length || 0}
        </p>
      </div>

      {/* Toolbar & Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-slate-800 font-bold text-sm mr-1">
            <TableIcon className="w-4 h-4 text-[#cc0000]" />
            <span>Matriks Bulanan</span>
          </div>

          <select
            aria-label="Pilih Bulan"
            value={bulan}
            onChange={(e) => setBulan(parseInt(e.target.value, 10))}
            className="h-[36px] px-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-[#cc0000] text-slate-700"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Pilih Tahun"
            value={tahun}
            onChange={(e) => setTahun(parseInt(e.target.value, 10))}
            className="h-[36px] px-2.5 text-xs font-semibold font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-[#cc0000] text-slate-700"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Outlet"
            value={filterOutlet}
            onChange={(e) => setFilterOutlet(e.target.value)}
            className="h-[36px] px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-[#cc0000] text-slate-700 max-w-[200px]"
          >
            <option value="ALL">Semua Outlet</option>
            {mergedOutlets.map((out) => (
              <option key={out} value={out}>
                {out}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Posisi"
            value={filterPosisi}
            onChange={(e) => setFilterPosisi(e.target.value)}
            className="h-[36px] px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-[#cc0000] text-slate-700"
          >
            <option value="ALL">Semua Posisi</option>
            {mergedPositions.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={fetchMatrix}
            disabled={loading}
            className="h-[36px] px-3 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Menyimpan...
            </span>
          )}

          <button
            type="button"
            onClick={handleExportPayrollCsv}
            disabled={exportingPayroll || !matrixData || matrixData.pegawai.length === 0}
            className="h-[36px] px-3 rounded-md bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            {exportingPayroll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wallet className="w-3.5 h-3.5" />
            )}
            <span>Ekspor Payroll Backup (CSV)</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!matrixData || matrixData.pegawai.length === 0}
            className="h-[36px] px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={!matrixData || matrixData.pegawai.length === 0}
            className="h-[36px] px-3 rounded-md bg-[#cc0000] hover:bg-[#a30000] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / Export PDF</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="no-print p-3 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-red-700">{errorMsg}</span>
          <button
            type="button"
            onClick={fetchMatrix}
            className="px-3 py-1.5 rounded bg-red-100 hover:bg-red-200 text-red-800 text-xs font-bold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Loading Skeleton State (matches dual-row geometry) */}
      {loading && !matrixData && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2 animate-pulse">
          <div className="h-9 bg-slate-100 rounded w-full" />
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="space-y-1">
              <div className="h-9 bg-slate-50 border border-slate-100 rounded w-full" />
              <div className="h-9 bg-slate-50 border border-slate-100 rounded w-full" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && matrixData && matrixData.pegawai.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-lg py-12 px-4 text-center space-y-2">
          <TableIcon className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Tidak ada data pegawai yang sesuai filter</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Matriks absensi bulanan akan tampil untuk seluruh pegawai aktif sesuai filter outlet dan posisi.
          </p>
          {(filterOutlet !== 'ALL' || filterPosisi !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      )}

      {/* Matrix Data Table */}
      {matrixData && matrixData.pegawai.length > 0 && (
        <div className="matrix-print-wrapper bg-white border border-slate-200 rounded-lg overflow-auto max-h-[72vh]">
          <table className="matrix-print-table border-collapse text-xs text-slate-800 w-max min-w-full">
            <thead className="sticky top-0 z-20 bg-slate-50 text-slate-700 select-none">
              {/* Row 1: Group Headers */}
              <tr>
                <th
                  rowSpan={3}
                  className="sticky left-0 z-30 bg-slate-100 border border-slate-200 w-[38px] min-w-[38px] max-w-[38px] px-1 py-1.5 text-center font-bold"
                >
                  No.
                </th>
                <th
                  rowSpan={3}
                  className="sticky left-[38px] z-30 bg-slate-100 border border-slate-200 w-[160px] min-w-[160px] max-w-[160px] px-2 py-1.5 text-left font-bold"
                >
                  Nama Pegawai
                </th>
                <th
                  rowSpan={3}
                  className="sticky left-[198px] z-30 bg-slate-100 border border-slate-200 w-[92px] min-w-[92px] max-w-[92px] px-2 py-1.5 text-left font-bold"
                >
                  Posisi
                </th>
                <th
                  rowSpan={3}
                  className="sticky left-[290px] z-30 bg-slate-100 border border-slate-200 border-r-2 border-r-slate-300 w-[56px] min-w-[56px] max-w-[56px] px-1.5 py-1.5 text-center font-bold"
                >
                  Baris
                </th>
                <th
                  colSpan={matrixData.jumlahHari}
                  className="bg-slate-100 border border-slate-200 px-2 py-1 text-center font-bold tracking-wide uppercase text-[11px]"
                >
                  Tanggal ({matrixData.periodeLabel})
                </th>
                <th
                  colSpan={12}
                  className="bg-slate-100 border border-slate-200 border-l-2 border-l-slate-300 px-2 py-1 text-center font-bold tracking-wide uppercase text-[11px]"
                >
                  Ringkasan
                </th>
              </tr>

              {/* Row 2: Day Numbers + Summary Headers */}
              <tr>
                {matrixData.dayHeaders.map((dh) => (
                  <th
                    key={`d-${dh.day}`}
                    className={`border border-slate-200 min-w-[76px] px-1 py-1 text-center font-bold font-mono tabular-nums ${
                      dh.isSunday ? 'bg-gray-200 text-slate-700' : 'bg-slate-50 text-slate-800'
                    }`}
                  >
                    {dh.day}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  title="Total Hari Hadir (termasuk Terlambat)"
                  className="border border-slate-200 border-l-2 border-l-slate-300 bg-emerald-50 text-emerald-800 min-w-[38px] px-1.5 py-1 text-center font-bold"
                >
                  H
                </th>
                <th
                  rowSpan={2}
                  title="Total Hari Terlambat"
                  className="border border-slate-200 bg-orange-50 text-orange-800 min-w-[38px] px-1.5 py-1 text-center font-bold"
                >
                  T
                </th>
                <th
                  rowSpan={2}
                  title="Total Hari Sakit"
                  className="border border-slate-200 bg-sky-50 text-sky-800 min-w-[38px] px-1.5 py-1 text-center font-bold"
                >
                  S
                </th>
                <th
                  rowSpan={2}
                  title="Total Hari Izin"
                  className="border border-slate-200 bg-amber-50 text-amber-800 min-w-[38px] px-1.5 py-1 text-center font-bold"
                >
                  I
                </th>
                <th
                  rowSpan={2}
                  title="Total Hari Alpa"
                  className="border border-slate-200 bg-red-50 text-red-800 min-w-[38px] px-1.5 py-1 text-center font-bold"
                >
                  A
                </th>
                <th
                  rowSpan={2}
                  title="Total Hari Libur"
                  className="border border-slate-200 bg-slate-100 text-slate-700 min-w-[40px] px-1.5 py-1 text-center font-bold"
                >
                  LIB
                </th>
                <th
                  rowSpan={2}
                  title="Total Hari Admin Backup / Rotasi (dihitung setelah absen masuk)"
                  className="border border-slate-200 bg-purple-50 text-purple-800 min-w-[42px] px-1.5 py-1 text-center font-bold"
                >
                  BKP
                </th>
                <th
                  rowSpan={2}
                  title="Total Unit Honor Backup (1/n per hari backup)"
                  className="border border-slate-200 bg-purple-50 text-purple-900 min-w-[58px] px-1.5 py-1 text-right font-bold"
                >
                  Honor
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-200 bg-slate-50 text-slate-800 min-w-[78px] px-2 py-1 text-right font-bold"
                >
                  Total Jam Kerja
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-200 bg-slate-50 text-slate-800 min-w-[66px] px-2 py-1 text-right font-bold"
                >
                  Total Lembur
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-200 bg-slate-50 text-slate-800 min-w-[76px] px-2 py-1 text-right font-bold"
                >
                  Total Menit Telat
                </th>
                <th
                  rowSpan={2}
                  title="Rincian hari dan unit honor backup per outlet tujuan"
                  className="border border-slate-200 bg-purple-50/70 text-purple-900 min-w-[136px] px-2 py-1 text-left font-bold"
                >
                  Rincian Backup
                </th>
              </tr>

              {/* Row 3: Indonesian Weekday Initials */}
              <tr>
                {matrixData.dayHeaders.map((dh) => (
                  <th
                    key={`wd-${dh.day}`}
                    className={`border border-slate-200 px-1 py-0.5 text-center text-[10px] font-semibold ${
                      dh.isSunday ? 'bg-gray-200 text-slate-700' : 'bg-slate-50 text-slate-500'
                    }`}
                  >
                    {dh.hariSingkat}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {matrixData.pegawai.map((emp, empIdx) => {
                const empKey = emp.idPegawai || emp.nama;
                return (
                  <React.Fragment key={empKey}>
                    {/* ROW 1: MASUK */}
                    <tr className="hover:bg-slate-50/70 transition-colors">
                      <td
                        rowSpan={2}
                        className="sticky left-0 z-10 bg-white border border-slate-200 w-[38px] min-w-[38px] max-w-[38px] px-1 py-1.5 text-center font-mono tabular-nums font-semibold text-slate-600 align-middle"
                      >
                        {empIdx + 1}
                      </td>
                      <td
                        rowSpan={2}
                        className="sticky left-[38px] z-10 bg-white border border-slate-200 w-[160px] min-w-[160px] max-w-[160px] px-2 py-1.5 text-left align-middle"
                      >
                        <div className="font-bold text-slate-900 truncate" title={emp.nama}>
                          {emp.nama}
                        </div>
                        {emp.outlet && emp.outlet !== '-' && (
                          <div className="text-[10px] text-slate-500 truncate" title={emp.outlet}>
                            {emp.outlet}
                          </div>
                        )}
                      </td>
                      <td
                        rowSpan={2}
                        className="sticky left-[198px] z-10 bg-white border border-slate-200 w-[92px] min-w-[92px] max-w-[92px] px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 align-middle"
                        title={`Klik untuk ubah penugasan posisi (${emp.posisi})`}
                      >
                        <button
                          type="button"
                          onClick={() => openPositionModal(emp)}
                          className="group w-full text-left flex items-center justify-between gap-1 hover:text-purple-800 cursor-pointer focus:outline-none"
                        >
                          <span className="truncate group-hover:underline font-medium">{emp.posisi}</span>
                          <Pencil className="w-3 h-3 text-slate-400 group-hover:text-purple-700 shrink-0 no-print" />
                        </button>
                        {(() => {
                          const overrideDays = emp.cells.filter(
                            (c) =>
                              c.jamMasuk !== '-' &&
                              c.posisiTugas &&
                              c.posisiTugas !== '-' &&
                              c.posisiTugas.toLowerCase().trim() !== emp.posisi.toLowerCase().trim()
                          ).length;
                          if (overrideDays === 0) return null;
                          return (
                            <div className="text-[9px] font-semibold text-purple-700 truncate tabular-nums mt-0.5">
                              {overrideDays}h override
                            </div>
                          );
                        })()}
                      </td>
                      <td className="sticky left-[290px] z-10 bg-slate-50 border border-slate-200 border-r-2 border-r-slate-300 w-[56px] min-w-[56px] max-w-[56px] px-1.5 py-1 text-center text-[10px] font-bold text-slate-600 h-[38px]">
                        Masuk
                      </td>

                      {emp.cells.map((cell, dayIdx) => {
                        const hdr = matrixData.dayHeaders[dayIdx];
                        const isSunday = !!hdr?.isSunday;
                        const cellBg = getCellBackgroundClass(cell.statusKode, isSunday, cell.backupKode);
                        const editId = `${empKey}|${cell.day}|masuk`;
                        const isEditing = editingKey === editId;
                        const chipLabel = formatStatusChipText(cell);

                        const bkpDisplay =
                          cell.backupLabel ||
                          (cell.backupKode === 'BKP' && cell.outletKode
                            ? `${cell.outletKode}-BKP`
                            : cell.backupKode) ||
                          '';
                        const outletPalette = getOutletBadgePalette(cell.outletKode);
                        const unitHonorVal = Number(cell.unitHonor ?? 0);
                        const dividerVal = cell.backupDivider || 1;
                        const outletDisplay =
                          cell.outletTugas && cell.outletTugas !== '-'
                            ? `${cell.outletTugas}${cell.outletKode ? ` (${cell.outletKode})` : ''}`
                            : '-';
                        const bkpRichTooltip =
                          cell.backupKode === 'BKP'
                            ? [
                                `Label: ${bkpDisplay}`,
                                `Outlet: ${outletDisplay}`,
                                `Tanggal: ${cell.tanggalDmy}`,
                                `Jam: ${cell.jamMasuk} – ${cell.jamPulang}`,
                                `Unit Honor: ${unitHonorVal.toFixed(2)} (${unitHonorVal.toFixed(2)} dibagi ${dividerVal})`,
                                cell.statusDetail && cell.statusDetail !== '-' ? `Status: ${cell.statusDetail}` : '',
                                'Klik untuk ubah posisi'
                              ]
                                .filter(Boolean)
                                .join('\n')
                            : cell.backupKode === 'ROT'
                            ? [
                                `Label: ${bkpDisplay} (Rotasi Outlet)`,
                                `Outlet: ${outletDisplay}`,
                                `Tanggal: ${cell.tanggalDmy}`,
                                `Jam: ${cell.jamMasuk} – ${cell.jamPulang}`,
                                'Klik untuk ubah posisi'
                              ].join('\n')
                            : '';
                        const cellTooltip = bkpRichTooltip
                          ? bkpRichTooltip
                          : cell.statusDetail && cell.statusDetail !== '-'
                          ? `${cell.tanggalDmy}: ${cell.statusDetail}`
                          : cell.tanggalDmy;

                        return (
                          <td
                            key={`in-${empKey}-${cell.day}`}
                            onMouseEnter={() => {
                              const ymd = toYmdFromDmy(cell.tanggalDmy);
                              if (ymd) setHoveredTanggalYmd(ymd);
                            }}
                            title={cellTooltip}
                            className={`group/cell border border-slate-200 px-1 py-0.5 text-center h-[38px] align-middle ${cellBg}`}
                          >
                            <div className="flex flex-col items-center justify-center gap-0.5 leading-tight">
                              {/* Status selector + optional XX-BKP / XX-BKP I/II, ROT, or quick +BKP action */}
                              <div className="flex items-center justify-center gap-0.5">
                                <select
                                  aria-label={`Status ${emp.nama} tanggal ${cell.day}`}
                                  value={cell.statusKode}
                                  onChange={(e) =>
                                    handleStatusChange(emp, cell, e.target.value as MatrixStatusKode)
                                  }
                                  className={`no-print text-[9px] font-bold px-1 py-0 rounded border cursor-pointer outline-none max-w-[60px] text-center appearance-none ${getStatusBadgeClass(
                                    cell.statusKode
                                  )}`}
                                >
                                  {STATUS_CHOICES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.value === cell.statusKode ? chipLabel : opt.label}
                                    </option>
                                  ))}
                                </select>
                                {bkpDisplay ? (
                                  cell.backupKode === 'BKP' ? (
                                    <span className="no-print inline-flex items-center shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => openPositionModal(emp, cell)}
                                        title={bkpRichTooltip}
                                        className={`text-[8px] font-bold px-1 py-0 rounded-l border leading-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${outletPalette.badge}`}
                                      >
                                        {bkpDisplay}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleClearBackup(emp, cell.tanggalDmy);
                                        }}
                                        aria-label={`Hapus label ${bkpDisplay} ${emp.nama} tanggal ${cell.tanggalDmy}`}
                                        title={`Hapus label ${bkpDisplay} pada ${cell.tanggalDmy}`}
                                        className={`text-[8px] font-bold px-1 py-0 rounded-r border border-l-0 cursor-pointer leading-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 ${outletPalette.clear}`}
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openPositionModal(emp, cell)}
                                      title={bkpRichTooltip}
                                      className="no-print text-[8px] font-bold px-1 py-0 rounded border leading-tight whitespace-nowrap shrink-0 cursor-pointer bg-indigo-100 text-indigo-800 border-indigo-300 hover:ring-1 hover:ring-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                    >
                                      {bkpDisplay}
                                    </button>
                                  )
                                ) : (
                                  cell.jamMasuk !== '-' &&
                                  (cell.statusKode === 'H' || cell.statusKode === 'T') && (
                                    <button
                                      type="button"
                                      onClick={() => openPositionModal(emp, cell)}
                                      aria-label={`Jadikan ${emp.nama} Backup (BKP) pada ${cell.tanggalDmy}`}
                                      title={`Jadikan Backup (BKP) pada ${cell.tanggalDmy}`}
                                      className="no-print text-[8px] font-bold px-1 py-0 rounded border border-dashed border-purple-300 text-purple-700 bg-purple-50/80 hover:bg-purple-100 hover:border-purple-400 transition-opacity opacity-75 sm:opacity-0 sm:group-hover/cell:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-500 cursor-pointer leading-tight whitespace-nowrap shrink-0"
                                    >
                                      +BKP
                                    </button>
                                  )
                                )}
                              </div>
                              <span className="print-only text-[7px] font-bold">
                                {chipLabel !== '-' ? chipLabel : ''}
                                {bkpDisplay ? ` [${bkpDisplay}]` : ''}
                              </span>

                              {/* Masuk time inline editor */}
                              {isEditing ? (
                                <input
                                  type="time"
                                  autoFocus
                                  value={editingValue}
                                  onChange={(e) => setEditingValue(e.target.value)}
                                  onBlur={() => handleCommitTimeEdit(emp, cell, 'masuk')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      (e.target as HTMLInputElement).blur();
                                    } else if (e.key === 'Escape') {
                                      setEditingKey(null);
                                    }
                                  }}
                                  className="w-[62px] text-[10px] font-mono tabular-nums bg-white border border-[#cc0000] rounded px-0.5 py-0 outline-none"
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStartTimeEdit(emp, cell, 'masuk')}
                                  className="font-mono tabular-nums text-[11px] font-semibold text-slate-800 hover:text-[#cc0000] hover:underline cursor-pointer px-1 rounded"
                                >
                                  {cell.jamMasuk}
                                </button>
                              )}
                            </div>
                          </td>
                        );
                      })}

                      {/* Summary Columns (rowSpan=2) */}
                      <td
                        rowSpan={2}
                        className="border border-slate-200 border-l-2 border-l-slate-300 bg-white px-1.5 py-1.5 text-center font-mono tabular-nums font-bold text-emerald-700 align-middle"
                      >
                        {emp.ringkasan.hadir}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-1.5 py-1.5 text-center font-mono tabular-nums font-bold text-orange-700 align-middle"
                      >
                        {emp.ringkasan.terlambat}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-1.5 py-1.5 text-center font-mono tabular-nums font-semibold text-sky-700 align-middle"
                      >
                        {emp.ringkasan.sakit}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-1.5 py-1.5 text-center font-mono tabular-nums font-semibold text-amber-700 align-middle"
                      >
                        {emp.ringkasan.izin}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-1.5 py-1.5 text-center font-mono tabular-nums font-bold text-red-700 align-middle"
                      >
                        {emp.ringkasan.alpa}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-1.5 py-1.5 text-center font-mono tabular-nums text-slate-600 align-middle"
                      >
                        {emp.ringkasan.libur}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-purple-50/40 px-1.5 py-1.5 text-center font-mono tabular-nums font-bold text-purple-800 align-middle"
                      >
                        {emp.ringkasan.backup ?? 0}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-purple-50/40 px-2 py-1.5 text-right font-mono tabular-nums font-bold text-purple-900 align-middle whitespace-nowrap"
                      >
                        {Number(emp.ringkasan.totalUnitHonor ?? 0).toFixed(2)}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-slate-800 align-middle whitespace-nowrap"
                      >
                        {emp.ringkasan.totalJamKerja}
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-2 py-1.5 text-right font-mono tabular-nums font-bold text-[#cc0000] align-middle whitespace-nowrap"
                      >
                        {emp.ringkasan.totalLembur}j
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-white px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-orange-700 align-middle whitespace-nowrap"
                      >
                        {emp.ringkasan.totalMenitTelat}m
                      </td>
                      <td
                        rowSpan={2}
                        className="border border-slate-200 bg-purple-50/20 px-2 py-1.5 text-left align-middle min-w-[136px]"
                      >
                        {Array.isArray(emp.ringkasan.rincianBackup) && emp.ringkasan.rincianBackup.length > 0 ? (
                          <div className="space-y-0.5 text-[10px] leading-tight font-mono tabular-nums">
                            {emp.ringkasan.rincianBackup.map((rb) => {
                              const pal = getOutletBadgePalette(rb.kode);
                              return (
                                <div
                                  key={`${rb.outlet}-${rb.kode}`}
                                  title={`${rb.outlet} (${rb.kode}): ${rb.hari} hari, ${Number(rb.unitHonor ?? 0).toFixed(2)} unit`}
                                  className="flex items-center justify-between gap-1.5 whitespace-nowrap"
                                >
                                  <span className={`px-1 py-0 rounded border text-[9px] font-bold ${pal.chip}`}>
                                    {rb.kode}
                                  </span>
                                  <span className="text-slate-700 font-semibold">
                                    {rb.hari}h ({Number(rb.unitHonor ?? 0).toFixed(2)})
                                  </span>
                                </div>
                              );
                            })}
                            {emp.ringkasan.rincianBackup.length > 1 && (
                              <div className="border-t border-purple-200/80 pt-0.5 flex items-center justify-between gap-1.5 font-bold text-purple-900 whitespace-nowrap">
                                <span>Total</span>
                                <span>
                                  {emp.ringkasan.totalHariBackup ?? emp.ringkasan.backup ?? 0}h ({Number(emp.ringkasan.totalUnitHonor ?? 0).toFixed(2)})
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>
                    </tr>

                    {/* ROW 2: PULANG */}
                    <tr className="border-b-2 border-b-slate-300 hover:bg-slate-50/70 transition-colors">
                      <td className="sticky left-[290px] z-10 bg-slate-50 border border-slate-200 border-r-2 border-r-slate-300 w-[56px] min-w-[56px] max-w-[56px] px-1.5 py-1 text-center text-[10px] font-semibold text-slate-500 h-[34px]">
                        Pulang
                      </td>
                      {emp.cells.map((cell, dayIdx) => {
                        const hdr = matrixData.dayHeaders[dayIdx];
                        const isSunday = !!hdr?.isSunday;
                        const cellBg = getCellBackgroundClass(cell.statusKode, isSunday, cell.backupKode);
                        const editId = `${empKey}|${cell.day}|pulang`;
                        const isEditing = editingKey === editId;

                        return (
                          <td
                            key={`out-${empKey}-${cell.day}`}
                            title={
                              cell.backupKode && cell.statusDetail && cell.statusDetail !== '-'
                                ? `${cell.tanggalDmy}: ${cell.statusDetail}`
                                : undefined
                            }
                            className={`border border-slate-200 px-1 py-0.5 text-center h-[34px] align-middle ${cellBg}`}
                          >
                            {isEditing ? (
                              <input
                                type="time"
                                autoFocus
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onBlur={() => handleCommitTimeEdit(emp, cell, 'pulang')}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    (e.target as HTMLInputElement).blur();
                                  } else if (e.key === 'Escape') {
                                    setEditingKey(null);
                                  }
                                }}
                                className="w-[62px] text-[10px] font-mono tabular-nums bg-white border border-[#cc0000] rounded px-0.5 py-0 outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartTimeEdit(emp, cell, 'pulang')}
                                className={`font-mono tabular-nums text-[11px] px-1 rounded ${
                                  cell.jamMasuk && cell.jamMasuk !== '-'
                                    ? 'text-slate-700 hover:text-[#cc0000] hover:underline cursor-pointer'
                                    : 'text-slate-300 cursor-not-allowed'
                                }`}
                              >
                                {cell.jamPulang}
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                <td
                  colSpan={4}
                  className="sticky left-0 z-10 bg-slate-100 border border-slate-200 border-r-2 border-r-slate-300 px-3 py-2 text-left text-xs uppercase tracking-wide"
                >
                  Total Keseluruhan ({matrixData.pegawai.length} Pegawai)
                </td>
                <td colSpan={matrixData.jumlahHari} className="border border-slate-200 bg-slate-50 px-2 py-2 text-center text-[11px] text-slate-500 font-normal">
                  Klik jam Masuk / Pulang, ubah kode status, klik +BKP untuk tambah, atau klik × pada BKP untuk hapus
                </td>
                <td className="border border-slate-200 border-l-2 border-l-slate-300 px-1.5 py-2 text-center font-mono tabular-nums text-emerald-700">
                  {matrixData.grandTotal.hadir}
                </td>
                <td className="border border-slate-200 px-1.5 py-2 text-center font-mono tabular-nums text-orange-700">
                  {matrixData.grandTotal.terlambat}
                </td>
                <td className="border border-slate-200 px-1.5 py-2 text-center font-mono tabular-nums text-sky-700">
                  {matrixData.grandTotal.sakit}
                </td>
                <td className="border border-slate-200 px-1.5 py-2 text-center font-mono tabular-nums text-amber-700">
                  {matrixData.grandTotal.izin}
                </td>
                <td className="border border-slate-200 px-1.5 py-2 text-center font-mono tabular-nums text-red-700">
                  {matrixData.grandTotal.alpa}
                </td>
                <td className="border border-slate-200 px-1.5 py-2 text-center font-mono tabular-nums text-slate-700">
                  {matrixData.grandTotal.libur}
                </td>
                <td className="border border-slate-200 bg-purple-50/60 px-1.5 py-2 text-center font-mono tabular-nums text-purple-800">
                  {matrixData.grandTotal.backup ?? 0}
                </td>
                <td className="border border-slate-200 bg-purple-50/60 px-2 py-2 text-right font-mono tabular-nums text-purple-900 whitespace-nowrap">
                  {Number(matrixData.grandTotal.totalUnitHonor ?? 0).toFixed(2)}
                </td>
                <td className="border border-slate-200 px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                  {matrixData.grandTotal.totalJamKerja}
                </td>
                <td className="border border-slate-200 px-2 py-2 text-right font-mono tabular-nums text-[#cc0000] whitespace-nowrap">
                  {matrixData.grandTotal.totalLembur}j
                </td>
                <td className="border border-slate-200 px-2 py-2 text-right font-mono tabular-nums text-orange-700 whitespace-nowrap">
                  {matrixData.grandTotal.totalMenitTelat}m
                </td>
                <td className="border border-slate-200 bg-purple-50/60 px-2 py-2 text-left font-mono tabular-nums text-[11px] font-bold text-purple-900 whitespace-nowrap">
                  {(matrixData.grandTotal.totalHariBackup ?? matrixData.grandTotal.backup ?? 0) > 0
                    ? `Total: ${matrixData.grandTotal.totalHariBackup ?? matrixData.grandTotal.backup ?? 0}h (${Number(matrixData.grandTotal.totalUnitHonor ?? 0).toFixed(2)})`
                    : '-'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Legend */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
        <span className="font-bold text-slate-700">Keterangan Kode:</span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-[10px]">H</span> Hadir Tepat Waktu
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-orange-200/80 text-orange-900 border-orange-300 font-bold text-[10px]">T(Xm)</span> Terlambat (+ durasi)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-sky-100 text-sky-800 border-sky-200 font-bold text-[10px]">S</span> Sakit
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-amber-100 text-amber-800 border-amber-200 font-bold text-[10px]">I</span> Izin
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-red-200/80 text-red-900 border-red-300 font-bold text-[10px]">A</span> Alpa
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-slate-200 text-slate-700 border-slate-300 font-bold text-[10px]">LIB</span> Libur
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-purple-100 text-purple-800 border-purple-300 font-bold text-[10px] whitespace-nowrap">JC-BKP / JC-BKP I / II</span> Admin Backup dengan kode 2-huruf outlet & warna per cabang (otomatis berromawi jika ≥2 backup; hanya aktif jika Admin Asli tidak hadir)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded border bg-indigo-100 text-indigo-800 border-indigo-300 font-bold text-[10px]">ROT</span> Rotasi Outlet (lencana terpisah, tidak masuk rincian BKP)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-gray-200 border border-slate-300 inline-block" /> Minggu (M)
        </span>
      </div>

      {/* Confirmation Dialog: Editing Masuk when Pulang Already Exists */}
      {pendingMasukConfirm && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-amber-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm text-slate-900">Konfirmasi Ubah Jam Masuk</h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingMasukConfirm(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p>
                <strong>{pendingMasukConfirm.emp.nama}</strong> pada tanggal{' '}
                <strong className="font-mono">{pendingMasukConfirm.cell.tanggalDmy}</strong> sudah memiliki
                Jam Pulang tercatat (<strong className="font-mono">{pendingMasukConfirm.cell.jamPulang}</strong>).
              </p>
              <p>
                Mengubah Jam Masuk dari{' '}
                <strong className="font-mono">{pendingMasukConfirm.cell.jamMasuk}</strong> menjadi{' '}
                <strong className="font-mono text-[#cc0000]">{pendingMasukConfirm.newJamMasuk}</strong> akan menghitung
                ulang status keterlambatan, total jam kerja, dan jam lembur. Lanjutkan?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingMasukConfirm(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = pendingMasukConfirm;
                  setPendingMasukConfirm(null);
                  commitCellMutation({
                    emp: payload.emp,
                    cell: payload.cell,
                    field: 'masuk',
                    value: payload.newJamMasuk,
                    confirmRecalculate: true
                  });
                }}
                className="px-3.5 py-2 rounded-lg bg-[#cc0000] hover:bg-[#a30000] text-xs font-bold text-white cursor-pointer"
              >
                Simpan & Hitung Ulang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Absence Reason Modal: Changing status to S / I / A */}
      {pendingAbsenceModal && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-bold text-sm text-slate-900">
                Catat Status {pendingAbsenceModal.nextStatus === 'S' ? 'Sakit' : pendingAbsenceModal.nextStatus === 'I' ? 'Izin' : 'Alpa'}
              </h3>
              <button
                type="button"
                onClick={() => setPendingAbsenceModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-3">
              <p>
                Pegawai: <strong>{pendingAbsenceModal.emp.nama}</strong> • Tanggal:{' '}
                <strong className="font-mono">{pendingAbsenceModal.cell.tanggalDmy}</strong>
              </p>
              <p className="text-[11px] bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-2 rounded-md">
                Catatan ini akan disinkronkan ke sheet DataKetidakhadiran dan membatalkan baris absen hadir pada tanggal tersebut jika ada.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Alasan / Keterangan
                </label>
                <input
                  type="text"
                  autoFocus
                  value={pendingAbsenceModal.alasan}
                  onChange={(e) =>
                    setPendingAbsenceModal({ ...pendingAbsenceModal, alasan: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const p = pendingAbsenceModal;
                      setPendingAbsenceModal(null);
                      commitCellMutation({
                        emp: p.emp,
                        cell: p.cell,
                        field: 'status',
                        value: p.nextStatus,
                        alasan: p.alasan.trim()
                      });
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#cc0000]"
                  placeholder="Masukkan alasan ketidakhadiran..."
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingAbsenceModal(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = pendingAbsenceModal;
                  setPendingAbsenceModal(null);
                  commitCellMutation({
                    emp: p.emp,
                    cell: p.cell,
                    field: 'status',
                    value: p.nextStatus,
                    alasan: p.alasan.trim()
                  });
                }}
                className="px-3.5 py-2 rounded-lg bg-[#cc0000] hover:bg-[#a30000] text-xs font-bold text-white cursor-pointer"
              >
                Simpan Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Position Override Modal ("Ubah Penugasan Posisi") */}
      {positionModal && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => !positionModal.submitting && setPositionModal(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Ubah Penugasan Posisi</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  <strong className="text-slate-900">{positionModal.emp.nama}</strong> · Saat ini:{' '}
                  <strong className="text-purple-800">{positionModal.emp.posisi}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={positionModal.submitting}
                onClick={() => setPositionModal(null)}
                aria-label="Tutup modal ubah posisi"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const attendedCells = positionModal.emp.cells.filter(
                (c) => c.jamMasuk !== '-' && (c.statusKode === 'H' || c.statusKode === 'T')
              );
              const mm = String(bulan).padStart(2, '0');
              const lastDay = String(matrixData?.jumlahHari || 31).padStart(2, '0');
              const minYmd = `${tahun}-${mm}-01`;
              const maxYmd = `${tahun}-${mm}-${lastDay}`;
              const targetDmy = toDmyFromYmd(positionModal.tanggalYmd);
              const matchedCell = positionModal.emp.cells.find((c) => c.tanggalDmy === targetDmy);
              const hasAttendanceOnDate = !!(
                matchedCell &&
                matchedCell.jamMasuk !== '-' &&
                (matchedCell.statusKode === 'H' || matchedCell.statusKode === 'T')
              );

              return (
                <div className="space-y-3.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Posisi Baru
                    </label>
                    <select
                      value={positionModal.newPosisi}
                      disabled={positionModal.submitting}
                      onChange={(e) =>
                        setPositionModal({ ...positionModal, newPosisi: e.target.value })
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-600 text-slate-800"
                    >
                      {mergedPositions.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Pilih <span className="font-semibold text-purple-800">Admin (Backup)</span> atau{' '}
                      <span className="font-semibold text-purple-800">Admin</span> agar tanggal terpilih bertanda BKP (selama Admin Asli tidak hadir).
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tanggal Penugasan
                    </label>
                    <input
                      type="date"
                      min={minYmd}
                      max={maxYmd}
                      value={positionModal.tanggalYmd}
                      disabled={positionModal.submitting || positionModal.applyWholeMonth}
                      onChange={(e) =>
                        setPositionModal({ ...positionModal, tanggalYmd: e.target.value })
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-600 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    {!positionModal.applyWholeMonth && (
                      <p
                        className={`mt-1.5 text-[11px] leading-snug ${
                          hasAttendanceOnDate ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'
                        }`}
                      >
                        {hasAttendanceOnDate
                          ? `Absen aktual ${matchedCell?.jamMasuk}–${matchedCell?.jamPulang} (${matchedCell?.posisiTugas || positionModal.emp.posisi}) — jam aktual & status tetap dipertahankan.`
                          : `Belum ada absensi hadir pada ${targetDmy || 'tanggal ini'}. Perubahan posisi hanya berlaku untuk tanggal yang sudah absen.`}
                      </p>
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer hover:bg-purple-50/40 transition-colors">
                    <input
                      type="checkbox"
                      checked={positionModal.applyWholeMonth}
                      disabled={positionModal.submitting || attendedCells.length === 0}
                      onChange={(e) =>
                        setPositionModal({ ...positionModal, applyWholeMonth: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-purple-700 focus:ring-purple-600 cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Terapkan ke seluruh bulan ini
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Perbarui {attendedCells.length} tanggal yang sudah memiliki absen hadir pada {matrixData?.periodeLabel}.
                      </span>
                    </div>
                  </label>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Catatan Audit (Opsional)
                    </label>
                    <input
                      type="text"
                      value={positionModal.alasan}
                      disabled={positionModal.submitting}
                      onChange={(e) =>
                        setPositionModal({ ...positionModal, alasan: e.target.value })
                      }
                      placeholder={`Misal: Backup ${positionModal.newPosisi}`}
                      className="w-full min-h-[38px] px-3 py-2 text-xs border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-600"
                    />
                  </div>

                  {positionModal.progressText && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-purple-800 bg-purple-50 border border-purple-200 px-3 py-2 rounded-lg">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>{positionModal.progressText}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div>
                      {hasAttendanceOnDate && matchedCell?.backupKode === 'BKP' && !positionModal.applyWholeMonth && (
                        <button
                          type="button"
                          disabled={positionModal.submitting}
                          onClick={() =>
                            handleClearBackup(
                              positionModal.emp,
                              targetDmy,
                              positionModal.alasan,
                              true
                            )
                          }
                          className="min-h-[40px] px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          Hapus Label BKP
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        disabled={positionModal.submitting}
                        onClick={() => setPositionModal(null)}
                        className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={
                          positionModal.submitting ||
                          (positionModal.applyWholeMonth ? attendedCells.length === 0 : !hasAttendanceOnDate)
                        }
                        onClick={handleSubmitPositionOverride}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                      >
                        {positionModal.submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
