export type DayCode = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

export const ALL_DAYS: { code: DayCode; label: string; short: string }[] = [
  { code: 'MON', label: 'Senin', short: 'Sen' },
  { code: 'TUE', label: 'Selasa', short: 'Sel' },
  { code: 'WED', label: 'Rabu', short: 'Rab' },
  { code: 'THU', label: 'Kamis', short: 'Kam' },
  { code: 'FRI', label: 'Jumat', short: 'Jum' },
  { code: 'SAT', label: 'Sabtu', short: 'Sab' },
  { code: 'SUN', label: 'Minggu', short: 'Min' }
];

export const DEFAULT_WORK_DAYS: DayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export interface WebAuthnDeviceSummary {
  credentialId: string;
  credentialIdMask: string;
  deviceName: string;
  registeredAt?: string;
  lastUsedAt?: string;
  counter?: number;
}

export interface PegawaiSafe {
  idPegawai: string;
  nama: string;
  email?: string;
  noTelepon?: string;
  tanggalAktif?: string;
  tanggalNonAktif?: string;
  status: string;
  missingId: boolean;
  missingPhone?: boolean;
  duplicatePhone?: boolean;
  duplicateName: boolean;
  hasPin?: boolean;
  pinCreatedAt?: string;
  pinLastUsed?: string;
  hasWebAuthn?: boolean;
  webAuthnDeviceCount?: number;
  webAuthnDevices?: WebAuthnDeviceSummary[];
  hasFaceDescriptor?: boolean;
  faceRegisteredAt?: string;
}

export interface EmployeeSession {
  employeeToken: string;
  nama: string;
  idPegawai: string;
  outlet: string;
  posisi: string;
  expiresAt?: number;
  authMethod?: 'pin' | 'webauthn' | 'face';
  hasWebAuthn?: boolean;
  webAuthnDeviceCount?: number;
  hasFaceDescriptor?: boolean;
}

export interface OwnerSessionItem {
  sessionId: string;
  tokenMask: string;
  issuedAt: string;
  lastUsedAt: string;
  expiresAt: number;
  deviceId: string;
  userAgent: string;
  isCurrent: boolean;
}

export interface AuditLogItem {
  timestamp: string;
  action: string;
  actor: string;
  ipAddress: string;
  userAgent: string;
  status: string;
  details: string;
}

export interface PenempatanRecord {
  rowIndex?: number;
  idPegawai: string;
  nama: string;
  outlet: string;
  posisi: string;
  jamMasuk: string;
  jamPulang: string;
  hariKerja: DayCode[];
  tanggalMulai: string;
  tanggalAkhir: string;
  status: 'AKTIF' | 'NONAKTIF';
  updatedAt?: string;
  updatedBy?: string;
}

export interface PegawaiWithPenempatan extends PegawaiSafe {
  hasPlacement: boolean;
  penempatanAktif: PenempatanRecord | null;
}

export type JenisPenugasan = 'NORMAL' | 'BACKUP' | 'ROTASI' | 'PENGGANTI';
export type StatusJadwal = 'DIJADWALKAN' | 'LIBUR' | 'DIBATALKAN';

export interface JadwalHarianRecord {
  rowIndex?: number;
  idJadwal: string;
  tanggal: string;
  idPegawai: string;
  nama: string;
  outlet: string;
  posisiPermanen?: string;
  posisiPenugasan: string;
  jamMasuk: string;
  jamPulang: string;
  jenisPenugasan: JenisPenugasan;
  statusJadwal: StatusJadwal;
  catatan?: string;
  dibuatOleh?: string;
  waktuDibuat?: string;
  updatedAt?: string;
  sudahDatang?: boolean;
  hasConflictIzin?: boolean;
}

export type StatusKetidakhadiran = 'LIBUR' | 'IZIN' | 'SAKIT' | 'ALPA';

export interface KetidakhadiranRecord {
  rowIndex?: number;
  tanggal: string;
  idPegawai: string;
  nama: string;
  outlet: string;
  posisi: string;
  status: StatusKetidakhadiran;
  alasan: string;
  buktiFoto: string;
  dicatatOleh: string;
  waktuInput: string;
  keterangan: string;
}

export interface EffectiveWorkAssignment {
  idPegawai: string;
  nama: string;
  outletEfektif: string;
  posisiPermanen: string;
  posisiPenugasan: string;
  jamMasukEfektif: string;
  jamPulangEfektif: string;
  jenisPenugasan: JenisPenugasan;
  statusJadwal: StatusJadwal | 'BELUM_DIJADWALKAN';
  hariKerja: DayCode[];
  sumberJadwal: 'JADWAL_HARIAN' | 'DATA_PENEMPATAN' | 'DATA_POSISI' | 'BELUM_DIJADWALKAN';
  idJadwal?: string;
  hasPlacement: boolean;
  isWorkDay: boolean;
  isScheduledToWork?: boolean;
  multipleSchedules?: boolean;
  ambiguous?: boolean;
  ambiguityReason?: string;
  outletMismatch?: boolean;
}

export type StatusKehadiranHarian = 'HADIR' | 'BELUM ABSEN' | 'BELUM DIJADWALKAN' | 'LIBUR' | 'IZIN' | 'SAKIT' | 'ALPA';

export interface KehadiranHarianRow {
  idPegawai: string;
  nama: string;
  tanggal: string;
  outlet: string;
  posisiPermanen: string;
  posisiPenugasan: string;
  posisi: string;
  jamMasukJadwal: string;
  jamPulangJadwal: string;
  jamDatang: string;
  jamPulang: string;
  totalJam: string;
  statusMasuk: string;
  statusMasukDetail?: string;
  selisihMasukMenit?: number;
  statusPulang: string;
  statusKehadiran: StatusKehadiranHarian;
  jenisPenugasan: JenisPenugasan;
  sumberJadwal: string;
  idJadwal?: string;
  lokasiDatang: string;
  lokasiPulang: string;
  fotoDatang: string;
  fotoPulang: string;
  alasan: string;
  buktiDokumen: string;
  dicatatOleh?: string;
  hasPlacement: boolean;
  isScheduledToWork?: boolean;
  multipleSchedules?: boolean;
  ambiguousSchedule?: boolean;
  shiftCount?: number;
  missingId: boolean;
  duplicateName: boolean;
  hasScheduleConflict: boolean;
  absenceRecord?: KetidakhadiranRecord | null;
}

export interface KehadiranSummaryStats {
  totalPegawaiAktif: number;
  totalDijadwalkan: number;
  hadir: number;
  belumAbsen: number;
  belumDijadwalkan?: number;
  libur: number;
  izin: number;
  sakit: number;
  alpa: number;
  telat: number;
}

export interface OutletReadinessAlert {
  type: 'NO_ADMIN' | 'ADMIN_ABSENT_NO_BACKUP' | 'DOUBLE_ASSIGNMENT' | 'NO_SCHEDULE' | 'INCOMPLETE_HOURS' | 'SCHEDULE_IZIN_CONFLICT';
  severity: 'error' | 'warning';
  outlet?: string;
  nama?: string;
  message: string;
}

export interface AbsensiAuditRow {
  rowIndex: number;
  tanggal: string;
  nama: string;
  posisi: string;
  outlet: string;
  jamDatang: string;
  jamPulang: string;
  totalJam: string;
  statusMasuk: string;
  statusMasukDetail?: string;
  selisihMasukMenit?: number;
  jamMasukTarget?: string;
  statusPulang: string;
  statusPulangLabel: string;
  lokasiDatang: string;
  lokasiPulang: string;
  fotoDatang: string;
  fotoPulang: string;
  keteranganDatang: string;
  keteranganPulang: string;
  editedBy: string;
  editedAt: string;
  originalSnapshot: string;
  isCancelled: boolean;
}

export interface UpdateAbsensiPayload {
  rowIndex: number;
  jamDatang?: string;
  jamPulang?: string;
  status?: string;
  keteranganDatang?: string;
  keteranganPulang?: string;
  alasanKoreksi: string;
}

export interface DeleteAbsensiPayload {
  rowIndex: number;
  alasanHapus: string;
}

export interface AddManualAbsensiPayload {
  tanggal: string;
  nama: string;
  idPegawai?: string;
  outlet: string;
  posisi: string;
  jamDatang: string;
  jamPulang?: string;
  status?: string;
  keteranganDatang?: string;
  keteranganPulang?: string;
  alasanManual: string;
}

export type MatrixStatusKode = 'H' | 'T' | 'S' | 'I' | 'A' | 'LIB' | '-';

export interface MatrixDayHeader {
  day: number;
  tanggalDmy: string;
  hariSingkat: 'M' | 'S' | 'R' | 'K' | 'J';
  hariCode: DayCode;
  isSunday: boolean;
}

export interface BackupSummaryItem {
  outlet: string;
  kode: string;
  hari: number;
  unitHonor: number;
}

export interface MatrixCellItem {
  day: number;
  tanggalDmy: string;
  jamMasuk: string;
  jamPulang: string;
  statusKode: MatrixStatusKode;
  statusDetail: string;
  menitTelat: number;
  jamMasukTarget?: string;
  jenisPenugasan?: JenisPenugasan | string;
  backupKode?: 'BKP' | 'ROT' | '';
  backupLabel?: string;
  outletKode?: string;
  unitHonor?: number;
  backupDivider?: number;
  posisiTugas?: string;
  outletTugas?: string;
  rowIndexAbsensi: number | null;
  rowIndexKetidakhadiran: number | null;
}

export interface MatrixRingkasan {
  hadir: number;
  terlambat: number;
  sakit: number;
  izin: number;
  alpa: number;
  libur: number;
  backup?: number;
  totalHariBackup?: number;
  totalUnitHonor?: number;
  rincianBackup?: BackupSummaryItem[];
  totalMenitKerja: number;
  totalJamKerja: string;
  totalLembur: number;
  totalMenitTelat: number;
}

export interface PayrollBackupDetailItem {
  tanggal: string;
  outletTugas: string;
  unitHonor: number;
  divider?: number;
  label: string;
}

export interface PayrollBackupEmployeeItem {
  idPegawai?: string;
  nama: string;
  posisi: string;
  outletAsal: string;
  totalHariBackup: number;
  totalUnitHonor: number;
  detailHarian: PayrollBackupDetailItem[];
}

export interface MatrixPegawaiRow {
  idPegawai: string;
  nama: string;
  posisi: string;
  outlet: string;
  barisMasuk: string[];
  barisPulang: string[];
  statusPerTanggal: MatrixStatusKode[];
  cells: MatrixCellItem[];
  ringkasan: MatrixRingkasan;
}

export interface MatrixBulananData {
  bulan: number;
  tahun: number;
  periodeLabel: string;
  jumlahHari: number;
  dayHeaders: MatrixDayHeader[];
  pegawai: MatrixPegawaiRow[];
  grandTotal: MatrixRingkasan;
  outletCodeMap?: Record<string, string>;
  filterOptions?: {
    outlets: string[];
    positions: string[];
  };
}

export interface UpdateAbsensiMatriksPayload {
  idPegawai?: string;
  nama: string;
  tanggal: string;
  field: 'masuk' | 'pulang' | 'status' | 'posisi' | 'clear_backup';
  value: string;
  alasan?: string;
  confirmRecalculate?: boolean;
  filterOutlet?: string;
  filterPosisi?: string;
}

