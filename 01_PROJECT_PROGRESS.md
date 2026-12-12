# 📋 PROJECT PROGRESS — APLIKASI ABSENSI J&T

Dokumen ini mencatat status pengembangan, daftar fitur, rencana roadmap, serta log pembaruan (changelog) untuk **Aplikasi Absensi Internal J&T**.

---

## 📌 1. Informasi Versi Aplikasi

| Atribut | Keterangan |
|---|---|
| **Nama Aplikasi** | Aplikasi Absensi J&T (Internal Attendance System) |
| **Versi Saat Ini** | `v2.13.3` (Backup Visual & Payroll Summary — Kode Outlet, Warna Cabang, & Rincian Backup) |
| **Terakhir Diperbarui** | 12 Desember 2026 |
| **Status Build** | ✅ Passing (`tsc --noEmit`, Vite Production Build, Lint, `node scripts/verify-kode-gs.mjs` 125/125) |
| **Frontend Stack** | React 19, TypeScript, Tailwind CSS v4, Lucide React, Motion, Leaflet, Sonner, SheetJS (`xlsx`) |
| **Backend & Storage**| Google Apps Script (GAS) Web App + Google Sheets Database (`Data_Absensi`, `DataPegawai`, `DataOutlet`, `DataPosisi`, `DataPenempatan`, `JadwalHarian`, `DataKetidakhadiran`, `SnapshotAbsensi`, `AbsenIzin`, `Settings`) + Google Drive API |
| **Environment Target**| Web App (Mobile & Desktop Browser Responsive) |

---

## ✅ 2. Fitur Selesai (Completed)

### A. Absensi & Presensi Pegawai
- [x] **Absen Masuk (DATANG):**
  - Pengambilan foto selfie langsung via kamera perangkat.
  - Verifikasi posisi pegawai dan outlet penempatan.
  - Pencatatan otomatis waktu masuk (jam & menit).
  - Deteksi keterlambatan otomatis berdasarkan jam masuk yang dikonfigurasi per posisi.
  - Input alasan keterlambatan jika masuk melebihi batas toleransi.
- [x] **Absen Pulang (PULANG):**
  - Pengambilan foto selfie saat pulang kerja.
  - Penghitungan otomatis total durasi kerja (`...j ...m`) dan jam lembur (jika jam kerja $\ge$ 13 jam).
  - Deteksi pulang lebih awal (*early leave*) beserta catatan alasan.
  - Update in-place pada baris transaksi DATANG di Google Sheets tanpa menduplikasi baris.
- [x] **Pengajuan Izin & Sakit (IZIN / SAKIT):**
  - Form izin dengan pilihan kategori (Izin keperluan pribadi, Sakit, dsb).
  - Upload bukti surat dokter / foto surat keterangan.
  - Bypassing validasi radius GPS untuk pengajuan izin dari luar outlet.

### B. Geolocation & Geofencing
- [x] **GPS Device Tracking:**
  - Pengambilan koordinat GPS aktual perangkat pegawai (`navigator.geolocation.getCurrentPosition`).
  - Fallback berjenjang: High accuracy (12s) $\rightarrow$ Low accuracy (15s cache) saat sinyal satelit lemah.
- [x] **Geofencing Radius Outlet:**
  - Penghitungan jarak Euclidean/Haversine antara koordinat pegawai dan outlet terpilih.
  - Validasi batas radius maksimal (default: 150 meter atau sesuai pengaturan outlet).
  - Penolakan submit absensi jika pegawai berada di luar radius yang ditentukan.
- [x] **Penyimpanan URL Peta:**
  - Konversi koordinat menjadi URL Google Maps (`https://maps.google.com/?q=LAT,LNG`).
  - Tersimpan permanen di Kolom J (Lokasi Datang) dan Kolom K (Lokasi Pulang).

### C. Google Apps Script & Google Sheets Backend
- [x] **Arsitektur Prepend Row (Data Terbaru di Atas):**
  - Implementasi `prependDataRow()` via `sheet.insertRowBefore(2)` sehingga data absensi terbaru selalu masuk ke **Row 2**.
  - Baris header tetap aman di Row 1.
- [x] **Penyimpanan Gambar ke Google Drive:**
  - Konversi Base64 image ke file binary di Google Drive folder terdedikasi.
  - Penataan izin file dan pembuatan direct image preview link.
- [x] **Normalisasi Format Tanggal & Waktu:**
  - Robust parser `parseSheetTime()` menangani tipe data `Date` object, pecahan desimal hari (*Google Sheets time fraction*), dan format string `HH:MM`.
  - Normalisasi tanggal `DD/MM/YYYY` untuk filter dan agregasi yang konsisten.

### D. Riwayat & Rekapitulasi
- [x] **Tabel Riwayat Bulanan:**
  - Filter riwayat absensi berdasarkan nama pegawai dan bulan berjalan.
  - Indikator status kehadiran: Tepat Waktu, Telat, Pulang Normal, Pulang Cepat, Izin.
  - Perhitungan akumulasi: Total jam kerja, total lembur, total hadir, dan total telat.
- [x] **Modal Preview Interaktif:**
  - Preview peta Google Maps interaktif (iframe embed & tombol tautan langsung).
  - Preview foto selfie datang dan pulang resolusi tinggi.

### E. Dashboard Owner & Pengaturan
- [x] **Owner Authentication:** Login tervalidasi server via GAS (`ownerLogin`) yang menerbitkan token sesi (`CacheService` + `PropertiesService`) untuk seluruh aksi tulis Owner (`savePenempatan`, `saveJadwalHarian`, `saveKetidakhadiran`, `closeDailyAttendance`, `saveSettings`).
- [x] **Manajemen Outlet & Koordinat:**
  - Penambahan, pengubahan, dan penghapusan master outlet.
  - Peta interaktif Leaflet untuk memilih titik koordinat latitude/longitude outlet dan mengatur radius toleransi geofencing.
- [x] **Manajemen Posisi & Jam Kerja:**
  - Konfigurasi jam masuk dan jam pulang per posisi pegawai (Admin, Kurir, Pickup, Magang, dsb).
  - Pengaturan fleksibel posisi aktif/non-aktif.
- [x] **Sistem Pengaturan Global:**
  - Toggle wajibkan lokasi GPS (`requireLocation`).
  - Toggle aktifkan toleransi jam kerja (`enableWorkHours`) & toleransi keterlambatan (`toleransi_telat`).
  - Sinkronisasi instan ke sheet `Settings` di backend GAS dengan validasi `ownerToken`.

### F. Integrasi Khusus & Developer Tools
- [x] **Integrasi Form Feishu:** Tampilan iframe otomatis form Feishu khusus posisi Admin pada outlet tertentu (Pasir Jaha & Jayanti).
- [x] **Modal Konfigurasi GAS:**
  - Input & validasi URL endpoint Web App Google Apps Script.
  - Tombol **"Salin Kode.gs Lengkap"** dan **"Unduh .gs"** untuk kemudahan redeploy backend.
- [x] **Timeout & Retry Jaringan:** `fetchWithTimeout` (20 detik GET/POST standar, 35 detik upload foto absen/izin) dengan pesan error `AbortError` ramah pengguna.

### G. Manajemen Kehadiran Seluruh Pegawai (`DataKetidakhadiran`)
- [x] **Status Kehadiran Lengkap Harian:** Memantau seluruh pegawai `AKTIF` (`HADIR`, `BELUM ABSEN`, `LIBUR`, `IZIN`, `SAKIT`, `ALPA`) di tab `Ringkasan Harian` & `Kehadiran Pegawai`.
- [x] **Filter Lintas Dimensi:** Filter berdasarkan Tanggal, Outlet, Posisi, Status Kehadiran, dan pencarian Nama Pegawai.
- [x] **Tutup Hari / Tandai ALPA Otomatis:** Aksi Owner (`closeDailyAttendance`) menandai pegawai `BELUM ABSEN` menjadi `ALPA` pada `DataKetidakhadiran` tanpa membuat baris `DATANG` palsu di `Data_Absensi`.
- [x] **Sinkronisasi Form Pegawai Anti-Duplikat:** Pengajuan `IZIN`/`SAKIT` pegawai tersinkron ke `DataKetidakhadiran` (master), `AbsenIzin`, dan `Data_Absensi` dengan kunci `[REF:...]` agar tidak dobel saat disubmit ulang pada hari yang sama.

### H. Manajemen Penempatan Pegawai (`DataPenempatan`)
- [x] **Penempatan Permanen Berbasis Riwayat:** Owner dapat mengatur Outlet, Posisi, Jam Masuk, Jam Pulang, dan Hari Kerja per individu (`Manajemen Pegawai`). Perubahan baru otomatis menutup baris lama (`Tanggal Akhir = H-1`) tanpa menghapus histori.
- [x] **Perlindungan Data Sensitif:** `getActiveEmployeesSafe()` tidak pernah mengekspos `password`, `SidikWajah`, maupun `FaceDescriptor`.

### I. Jadwal Dinamis, Admin Backup & Rotasi Outlet (`JadwalHarian` + `SnapshotAbsensi`)
- [x] **Override Harian Tanpa Mengubah Penempatan Permanen:** Sheet `JadwalHarian` (`NORMAL`, `BACKUP`, `ROTASI`, `PENGGANTI`; status `DIJADWALKAN`, `LIBUR`, `DIBATALKAN`) memungkinkan Pickup/Magang ditugaskan sebagai **Admin Backup** sementara tanpa mengubah posisi permanen di `DataPenempatan`.
- [x] **Deteksi Bentrok & Kesiapan Outlet:** Penolakan otomatis jadwal ganda bentrok jam pada tanggal yang sama, konfirmasi khusus saat `LIBUR` bertabrakan dengan `DATANG`/`IZIN`/`SAKIT`, serta alert kesiapan Admin per outlet (`NO_ADMIN`, `ADMIN_ABSENT_NO_BACKUP`, `SCHEDULE_IZIN_CONFLICT`).
- [x] **Snapshot Penugasan Saat `DATANG` (`SnapshotAbsensi`):** Penugasan efektif saat `DATANG` dibekukan untuk validasi `PULANG` sehingga perubahan jadwal setelah `DATANG` tidak mematahkan proses absen `PULANG`.

### J. Koreksi Absensi Manual & Audit Trail (`Data_Absensi` Kolom P–R)
- [x] **Tab Owner `Koreksi Absensi`:** Melihat daftar transaksi `Data_Absensi` per tanggal (`Asia/Jakarta`) dengan filter outlet, pencarian nama, dan toggle baris `DIBATALKAN`.
- [x] **Edit Jam & Hitung Ulang Otomatis:** Koreksi jam datang, jam pulang, status, dan keterangan dengan penghitungan ulang otomatis durasi kerja, `TEPAT WAKTU`/`TELAT`, serta `NORMAL`/`PULANG CEPAT`/`LEMBUR` terhadap target `SnapshotAbsensi` / `DataPosisi`.
- [x] **Tambah Absensi Manual:** Input transaksi manual untuk pegawai yang lupa absen total (`prependDataRow()` ke Row 2, validasi anti-duplikat & larangan tanggal masa depan, `OriginalSnapshot = "MANUAL_ENTRY"`).
- [x] **Pembatalan Aman & Jejak Audit (`EditedBy`, `EditedAt`, `OriginalSnapshot`):** Hapus menandai baris sebagai `DIBATALKAN` tanpa menggeser indeks baris sheet, dikecualikan dari `Ringkasan Harian`/`Laporan Bulanan`/`Riwayat`, dan seluruh perubahan tercatat di kolom audit `P–R`.

---

## 🔄 3. Sedang Dikerjakan (In Progress)



---

## 📅 4. Rencana Fitur Selanjutnya (To Do)

### Jangka Pendek
- [x] **Ekspor Laporan ke Excel (.xlsx) / PDF (`v2.12.0`):**
  - Sub-tab **Tabel Analisa** menampilkan matriks bulanan dua baris (`Masuk` / `Pulang`) 1–31 dengan cetak PDF lanskap A4 (`@media print`) dan ekspor workbook Excel (`.xlsx`).
- [x] **Filter Multi-Outlet di Dashboard Owner (`v2.12.0`):**
  - Filter outlet & posisi terpasang di Ringkasan Harian dan Tabel Analisa Kehadiran.

### Jangka Menengah
- [ ] **Notifikasi Telegram / WhatsApp Bot:**
  - Kirim notifikasi ringkas otomatis ke whatsapp owner setiap kali ada pegawai yang terlambat atau mengajukan izin.


---

## 📝 5. Log Pembaruan (Changelog)

### [v2.13.3] — 12 Desember 2026
- **FEATURE & UX — Backup Visual & Payroll Summary (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/components/TabelAnalisaKehadiran.tsx`, `src/App.tsx`, `scripts/verify-kode-gs.mjs`):**
  - **Kode Singkat Outlet Anti-Bentrok (`getOutletAbbreviationBase`, `buildOutletCodeMap`):** Membuang noise `YZ_`/`MDP`, membentuk inisial 2 huruf kapital deterministik per outlet, dan otomatis menambahkan huruf ke-3 (`PJ` → `PJA`/`PJB`) jika terjadi bentrok nama cabang.
  - **Lencana Outlet Berwarna & Tooltip Kaya:** Lencana backup menampilkan format `<KODE>-BKP` (1 backup) atau `<KODE>-BKP I/II/III` (≥2 backup) dengan palet warna deterministik per cabang; `ROT` tetap lencana terpisah; tooltip sel backup menampilkan outlet lengkap + kode, tanggal, jam masuk–pulang, unit honor (`1/n`), label jenjang, dan hint ubah posisi.
  - **Kolom `Rincian Backup` di Matriks, Laporan Bulanan, Excel & PDF (`buildBackupSummary`, `computeBackupAttribution`):** Menampilkan rincian `KODE: Xh (Y.YY)` pada Tabel Analisa (layar, cetak `@media print`, Excel `.xlsx`), Laporan Bulanan **Analisis Pegawai** (tabel desktop & kartu mobile), **Performa Cabang (Outlet)** (total hari & unit backup cabang + kolom kontribusi pegawai), serta kolom `BKP (unit)` & catatan 7px pada `exportLaporanBulananPDF`.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 125/125 skenario lolos (`BV-1`..`BV-7` mencakup kode outlet, anti-bentrok, agregasi `BKP` non-`ROT`, dan konsistensi `getLaporanBulanan` dengan matriks) dan sinkronisasi 100% `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.13.2] — 11 Desember 2026
- **FEATURE & UX — Penghapusan Label `BKP` & Romawi Otomatis Hanya Saat ≥2 Backup (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/components/TabelAnalisaKehadiran.tsx`):**
  - **Endpoint Hapus Label Backup (`updateAbsensiMatriks(..., field: "clear_backup")`):** Mengembalikan posisi presensi ke posisi permanen pegawai, menandai snapshot `NORMAL` dengan sumber `MATRIKS_BKP_REMOVED` agar deteksi lintas posisi/outlet maupun jadwal tidak melabeli ulang `BKP` secara otomatis, serta menjaga jam datang, pulang, dan status keterlambatan aktual tetap utuh.
  - **Kontrol Hapus Ganda di UI:** Menambahkan tombol cepat `×` menempel langsung di samping lencana `BKP` pada sel tanggal dan tombol **Hapus Label BKP** di dalam modal *Ubah Penugasan Posisi*, dengan penyegaran matriks otomatis agar peringkat dan unit honor rekan satu outlet ikut diperbarui.
  - **Penomoran Romawi Otomatis (`≥2 Backup`):** Satu pegawai backup di satu `outlet|tanggal` tampil sebagai `BKP` polos; angka Romawi (`BKP I`, `BKP II`, `BKP III`, dst.) otomatis muncul apabila terdapat minimal 2 backup pada outlet dan tanggal yang sama, konsisten di tabel, tooltip, Excel, PDF cetak, dan ekspor CSV Payroll.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 118/118 skenario lolos (termasuk `SB-5` transisi hapus `BKP` & pengaktifan ulang Romawi otomatis) dan sinkronisasi 100% `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.13.1] — 11 Desember 2026
- **UX — Pintasan Cepat `+BKP` Langsung di Sel Tanggal Tabel Analisa (`src/components/TabelAnalisaKehadiran.tsx`):**
  - Menambahkan tombol cepat `+BKP` pada sel tanggal yang sudah hadir (`H` / `T`, tampil saat *hover*/fokus di desktop dan ringkas di sentuh) serta menjadikan lencana `BKP I/II/III` dan `ROT` aktif dapat diklik langsung.
  - Membuka modal **Ubah Penugasan Posisi** dengan `Tanggal Penugasan` otomatis terisi sesuai tanggal sel yang diklik dan `Posisi Baru` diprapilih ke `Admin (Backup)` / `Admin` (atau dikembalikan ke posisi asli jika sel sudah berstatus `BKP`/`ROT`), tetap mengikuti aturan eksklusivitas Admin Asli dan hitung unit honor `1/n`.

### [v2.13.0] — 10 Desember 2026
- **FEATURE — Unit Honor Backup (`1/n`), Kolom Honor & Ekspor Payroll CSV (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/api.ts`, `src/components/TabelAnalisaKehadiran.tsx`):**
  - **Kalkulasi Proporsional `1/n` (`computeMatrixForEmployees`):** Untuk setiap sel `BKP` (saat Admin Asli absen; `ROT` bernilai `0`), menghitung `unitHonor = Number((1 / n).toFixed(2))` berdasarkan jumlah backup aktif ($n$) pada kombinasi `outlet|tanggal`, serta mengakumulasi `ringkasan.totalUnitHonor` per pegawai dan `grandTotal.totalUnitHonor`.
  - **Endpoint `exportPayrollBackup` (POST + `ownerToken`):** Menghasilkan rincian payroll terstruktur (`totalHariBackup`, `totalUnitHonor`, dan `detailHarian`) khusus pegawai dengan `totalUnitHonor > 0`, dilengkapi audit log `exportPayrollBackup`.
  - **Kolom `Honor` & Multi-Export (`TabelAnalisaKehadiran.tsx` & PDF):** Menambahkan kolom `Honor` (2 desimal, rata kanan `tabular-nums`) pada Tabel Analisa layar, `Export Excel (.xlsx)`, dan `exportLaporanBulananPDF`, menampilkan rincian `Unit Honor: 0.XX (dibagi n)` di tooltip sel backup, serta tombol **Ekspor Payroll Backup (CSV)** untuk mengunduh `Payroll_Backup_[Bulan]_[Tahun].csv` format baris-per-hari siap buka di Excel.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 117/117 skenario lolos (`SB-1..4` + `PB-1..2` mencakup pembagian `1.00`, `0.50`, `0.33`, eksklusi `ROT`, validasi `ownerToken`, dan pembulatan total pegawai) serta sinkronisasi 100% `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.6] — 10 Desember 2026
- **FEATURE — Smart Backup Logic: Eksklusivitas Admin Asli & Label Berjenjang `BKP I/II/III` (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/components/TabelAnalisaKehadiran.tsx`):**
  - **Pre-Scan Kehadiran Admin Asli (`computeMatrixForEmployees`):** Memindai seluruh presensi aktif bulan berjalan untuk mendeteksi kehadiran posisi `"Admin"` murni (bukan `"Admin (Backup)"` atau pegawai non-admin yang membackup) di setiap kombinasi `outlet|tanggal`, sebelum filter tampilan diterapkan.
  - **Aturan Eksklusivitas Ketat (`resolveMatrixCellAssignment(..., hasRealAdmin)`):** Jika minimal 1 Admin Asli hadir pada `outlet|tanggal` yang sama, seluruh pegawai lain di outlet tersebut dipaksa menjadi `NORMAL` dan label `BKP` dihapus (termasuk perubahan posisi manual Owner).
  - **Pelabelan Berjenjang (`BKP I`, `BKP II`, `BKP III`):** Jika Admin Asli berhalangan hadir, seluruh kandidat backup aktif di outlet dan tanggal tersebut diurutkan berdasarkan `jamDatang` paling awal ke paling akhir untuk menghasilkan label Romawi deterministik (`backupLabel`), tampil seragam di sel tabel, tooltip (`Admin Backup [I/II/III] @ Outlet`), legenda, ekspor Excel (`.xlsx`), serta ekspor PDF (`exportLaporanBulananPDF`).
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 115/115 skenario lolos (`SB-1..SB-4` + `MX-9` untuk skenario Admin hadir, Admin sakit, 3 backup berjenjang lintas filter, dan validasi non-admin `Admin (Backup)`) serta sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.5] — 9 Desember 2026
- **FIX & FEATURE — Pertahankan Absen Aktual Saat Mengubah Posisi di Semua Menu (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/components/KehadiranPegawaiTab.tsx`, `src/components/TabelAnalisaKehadiran.tsx`, `src/components/KoreksiAbsensiTab.tsx`):**
  - **Tanpa Hitung Ulang (`syncPositionOverrideSnapshot`, `updateAbsensiMatriks`, `updateAbsensi`):** Mengubah posisi penugasan kini hanya memperbarui Kolom `C` (`Posisi`), penanda `BACKUP`/`ROTASI`/`NORMAL` (`BKP`), dan `SnapshotAbsensi` (`sumberJadwal: "MATRIKS_POSISI_OVERRIDE"`) tanpa mengubah `Jam Datang`, `Jam Pulang`, `Total Jam`, `Status Masuk`, `Status Pulang`, maupun target jadwal kedatangan asli di snapshot.
  - **Penambahan Ubah Posisi di Koreksi Absensi (`KoreksiAbsensiTab.tsx` & `updateAbsensi`):** Modal Edit kini dilengkapi dropdown `Posisi` yang tetap mempertahankan jam aktual, total durasi, dan status asli baik di *live preview* maupun saat disimpan jika Owner tidak mengubah jam/status secara manual.
  - **Sinkronisasi Teks Informasi Modal:** Memperbarui pesan informasi di modal **Kehadiran Pegawai** dan **Tabel Analisa Kehadiran** agar sesuai dengan perilaku tanpa hitung ulang.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 111/111 skenario lolos (`MX-12..13`, `KH-1..3` mencakup seluruh 3 menu) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.4] — 9 Desember 2026
- **FEATURE & UX — Ubah Posisi Absensi (`HADIR`) dari Menu Kehadiran Pegawai (`Kode.gs`, `src/kodeGsSource.ts`, `src/components/KehadiranPegawaiTab.tsx`):**
  - **Sinkronisasi Snapshot Harian (`computeKehadiranHarianInternal`):** Pembacaan kehadiran harian kini mengambil jam jadwal efektif, `jenisPenugasan`, dan `sumberJadwal` dari `SnapshotAbsensi` untuk baris `HADIR`, sehingga perubahan posisi penugasan (`Admin` ↔ `Magang`, dsb.) langsung memperbarui jadwal masuk/pulang, status detail telat, status pulang, serta penanda `BACKUP`/`NORMAL`.
  - **Trigger Kolom Posisi & Modal Ubah Posisi (`KehadiranPegawaiTab`):** Pada baris berstatus `HADIR`, label posisi di kolom `Posisi` (desktop & kartu mobile) kini dapat diklik dengan ikon pensil untuk membuka modal **"Ubah Posisi Absensi"** (memilih posisi terdaftar, alasan opsional, simpan via `updateAbsensiMatriks` dengan hitung ulang otomatis, serta refresh daftar harian & ringkasan).
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 110/110 skenario lolos (108 uji sebelumnya + 2 uji sinkronisasi harian `KH-1`..`KH-2`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.3] — 9 Desember 2026
- **FEATURE & UX — Perubahan Posisi Penugasan Inline dari Tabel Analisa Kehadiran (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/api.ts`, `src/components/TabelAnalisaKehadiran.tsx`):**
  - **Backend `updateAbsensiMatriks(..., field: "posisi")`:** Memvalidasi posisi terhadap `DataPosisi`, menolak perubahan pada tanggal yang belum memiliki absensi hadir, menyinkronkan Kolom `C` `Data_Absensi` dan Kolom `H–L` `SnapshotAbsensi` (`sumberJadwal: "MATRIKS_POSISI_OVERRIDE"`), menghitung ulang keterlambatan, total jam, serta status pulang sesuai jam posisi baru (menghormati toggle jam kerja posisi), dan mencatat jejak audit `MATRIKS_POSISI_OVERRIDE` (`"Owner mengubah posisi dari X ke Y"`). `resolveMatrixCellAssignment` kini memprioritaskan `MATRIKS_POSISI_OVERRIDE` agar pengembalian ke posisi permanen (`NORMAL`) tidak tertimpa `JadwalHarian`.
  - **Trigger & Modal UI `TabelAnalisaKehadiran`:** Kolom sticky `Posisi` kini dapat diklik dengan ikon edit (`Pencil`) dan penanda ringkas jumlah hari override (`Xh override`), membuka modal **"Ubah Penugasan Posisi"** (pemilihan posisi baru, pemilih tanggal dengan default tanggal yang terakhir disorot, dan opsi *"Terapkan ke seluruh bulan ini"* untuk memperbarui seluruh tanggal yang sudah absen secara berurutan).
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 108/108 skenario lolos (105 uji sebelumnya + 3 uji override posisi matriks `MX-11`..`MX-13`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.2] — 9 Desember 2026
- **FEATURE & CONFIG — Konfigurasi Dinamis Form Feishu di Settings Owner (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/App.tsx`):**
  - **Backend `Settings!A13:B15` (`getSettings`, `saveSettings`):** Menambahkan penyimpanan `feishu_enabled` (`B13`), `feishu_positions` (`B14` JSON array), dan `feishu_outlets` (`B15` JSON array) tanpa mengubah baris `A1:B12` (`webauthn_allowed_origins` tetap aman). Sel kosong memakai default bawaan (`Admin`, `Pasir Jaha`, `Jayanti`), sementara daftar kosong `[]` yang disimpan Owner dipertahankan untuk menyembunyikan form bagi semua pegawai.
  - **Evaluasi Dinamis `showFeishu()` (`src/App.tsx`):** Membaca `feishuEnabled`, `feishuPositions` (mendukung `"semua"`/`"all"`), serta pencocokan outlet ternormalisasi terhadap `feishuOutlets`; `IZIN` dikecualikan dan `PULANG` tetap aktif mulai `20:00 WIB`.
  - **UI Settings & Modal Konfigurasi Feishu:** Menambahkan kartu konfigurasi biru di tab Settings Owner lengkap dengan modal responsif (switch aktif/nonaktif, daftar centang posisi & outlet beserta tombol *Pilih Semua* / *Kosongkan*, serta simpan instan + cache offline).
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 105/105 skenario lolos (101 uji sebelumnya + 4 uji konfigurasi Feishu `FS-1`..`FS-4`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.1] — 5 Desember 2026
- **FEATURE & UX — Indikator Admin Backup & Rotasi (`BKP`/`ROT`) pada Tabel Analisa Kehadiran (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/components/TabelAnalisaKehadiran.tsx`):**
  - **Deteksi Berjenjang Setelah Absen Masuk (`resolveMatrixCellAssignment`):** Membaca `SnapshotAbsensi`, fallback ke `JadwalHarian`, serta deteksi otomatis lintas posisi/outlet terhadap `DataPenempatan`. Penugasan Backup yang belum absen masuk tidak diberi label `BKP`/`ROT`.
  - **Visual & Tooltip Sel Matriks:** Menampilkan lencana eksplisit `BKP` (ungu lembut) atau `ROT` (indigo lembut), latar ungu lembut untuk status hadir, tetap menjaga sorotan oranye saat terlambat (`T(Xm)`), serta tooltip detail penugasan (`posisiTugas @ outletTugas`).
  - **Kolom Ringkasan `BKP` & Ekspor:** Menambahkan kolom `BKP` di sisi kanan matriks, baris `Total Keseluruhan`, cetak PDF (`@media print` & `exportLaporanBulananPDF`), serta ekspor Excel (`.xlsx`).
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 101/101 skenario lolos (98 uji sebelumnya + 3 uji Backup/Rotasi matriks `MX-8`..`MX-10`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.12.0] — 3 Desember 2026
- **FEATURE & UX — Tabel Analisa Kehadiran (Matriks Bulanan 1–31 & Edit Inline) (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/api.ts`, `src/index.css`, `src/components/TabelAnalisaKehadiran.tsx`, `src/App.tsx`):**
  - **Backend POST Endpoints (`getLaporanBulananMatriks`, `updateAbsensiMatriks`, `exportLaporanBulananPDF`):**
    - Seluruh endpoint matriks diamankan via `POST` dengan `ownerToken` di JSON body dan `LockService` + audit trail.
    - Menghasilkan matriks 2 baris per pegawai (`Masuk` & `Pulang`) untuk tanggal `1–31` dengan inisial hari Indonesia (`M S S R K J S`), filter `outlet` & `posisi`, status detail historis (`TELAT 20m`, `TEPAT WAKTU (Lebih Awal 30m)`), serta ringkasan (`H`, `T`, `S`, `I`, `A`, `LIB`, `Total Jam Kerja`, `Total Lembur`, `Total Menit Telat`) + `grandTotal`.
    - Pengubahan status sel ke `S`/`I`/`A`/`LIB` otomatis disinkronkan ke sheet `DataKetidakhadiran` sambil membatalkan (`DIBATALKAN`) baris hadir aktif di `Data_Absensi` pada tanggal tersebut; status `-` membatalkan catatan aktif secara bersih.
  - **UI Matriks HRD & Ekspor (`TabelAnalisaKehadiran.tsx`, `src/index.css`):**
    - Kolom kiri (`No.`, `Nama Pegawai`, `Posisi`, `Baris`) dan 3 baris header menempel (*sticky*); highlight hari Minggu abu-abu dan warna status semantik + badge eksplisit.
    - Edit waktu `Masuk` / `Pulang` dan status inline dengan optimistic UI + rollback otomatis bila gagal, modal konfirmasi saat mengubah `Masuk` ketika `Pulang` sudah terisi, cetak PDF lanskap A4 (`@media print`), serta unduh workbook `.xlsx` via `xlsx`.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 98/98 skenario lolos (91 uji sebelumnya + 7 uji matriks `MX-1`..`MX-7`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.11.2] — 3 Desember 2026
- **UX & ATTENDANCE LOGIC — Position-Aware Arrival Status Labels & 10m Default Tolerance (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/types/attendance.ts`, `src/App.tsx`, `KehadiranPegawaiTab.tsx`, `KoreksiAbsensiTab.tsx`):**
  - **Toleransi Default 10 Menit (`DEFAULT_TOLERANSI_TELAT = 10`):** Menyeragamkan fallback toleransi telat menjadi 10 menit (tetap dapat diubah Owner melalui `Settings!A7:B7`) serta memperbarui jam default posisi `Pickup` (`10:00–20:00`) dan `Magang` (`09:00–17:00`).
  - **Label Status Kedatangan Detail (`computeArrivalStatusDetail`, `getArrivalStatusDisplay`):**
    - Datang sebelum jam masuk jadwal posisi menampilkan `TEPAT WAKTU (Lebih Awal Xm)` (contoh Admin datang `07:30` → `TEPAT WAKTU (Lebih Awal 30m)`).
    - Datang dalam rentang `jamMasuk` s.d. `jamMasuk + toleransi` (contoh Admin `08:00–08:10`) tetap `TEPAT WAKTU`.
    - Melewati toleransi menghitung keterlambatan penuh dari jam masuk jadwal (contoh Admin `08:20` → `TELAT 20m`, `08:39` → `TELAT 39m`), sembari mempertahankan nilai kanonik `"TEPAT WAKTU"` / `"TELAT"` pada kolom sheet `Data_Absensi` agar filter dan rekap bulanan tetap kompatibel.
  - **Tampilan Konsisten di Seluruh Alur:** Ditampilkan pada pratinjau form absen `DATANG`, notifikasi toast hasil absen, Riwayat Pegawai, Ringkasan Harian, Monitoring Kehadiran Owner, serta Koreksi Absensi & preview edit.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 91/91 skenario lolos (86 uji sebelumnya + 5 uji Arrival Status `AR-1`..`AR-5`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.11.1] — 3 Desember 2026
- **SECURITY & UX — Phone Number Employee Authentication (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/api.ts`, `src/App.tsx`, `EmployeeLogin.tsx`, `BiometricLogin.tsx`, `FaceLogin.tsx`, `ManajemenPegawaiTab.tsx`):**
  - **Normalisasi & Validasi Nomor HP (`normalizePhoneNumber`, `maskPhoneNumber`, `ensurePhoneNumberColumn`):**
    - Memanfaatkan kolom `E` (`no_Telepon`) pada `DataPegawai` tanpa menggeser struktur kolom existing.
    - Menormalisasi input `+628...`, `628...`, maupun angka `8xxxxxxxx...` (kasus leading zero terhapus Google Sheets) menjadi format standar `08xxxxxxxxxx` (10–14 digit); menolak format tidak valid atau angka `0` yang hilang jika panjang kurang dari 9 digit setelah `8`.
    - Penyensoran nomor HP (`0812****5678`) di seluruh entri `AuditLog` (baik kolom `Actor` maupun `Details`) dan rate-limit per `normalizedPhone + deviceId`.
  - **Migrasi Autentikasi 3 Lapis ke `nomorHP`:**
    - `employeeLogin`, `getWebAuthnLoginChallenge`, `loginWebAuthn`, dan `loginFaceRecognition` kini menerima `nomorHP` tervalidasi menggantikan `nama`/`idPegawai`, serta menolak login jika nomor HP belum terdaftar, tidak unik antar pegawai aktif, atau milik pegawai nonaktif.
    - Endpoint publik baru `checkEmployeePhone` melakukan pra-validasi keberadaan akun dan profil wajah sebelum frontend mengunduh model AI atau menyalakan kamera (`FaceLogin.tsx`).
  - **Manajemen Nomor HP Owner (`updateEmployeePhone` + `ManajemenPegawaiTab.tsx`):**
    - Modal **Atur Nomor HP** khusus Owner memvalidasi format dan keunikan nomor HP antar pegawai `AKTIF` serta memformat sel Sheets sebagai teks (`@`) agar angka `0` di depan tidak hilang; `getActiveEmployeesSafe()` menandai `missingPhone` & `duplicatePhone` dan `savePenempatan()` menolak duplikasi nomor HP pegawai aktif.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 86/86 skenario lolos (80 uji sebelumnya + 6 uji Phone Auth `PN-1`..`PN-6`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.11.0] — 22 November 2026
- **SECURITY & UX — 3-Layer Hybrid Biometric Employee Authentication (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/App.tsx`, `EmployeeLogin.tsx`, `BiometricLogin.tsx`, `FaceLogin.tsx`, `DaftarBiometric.tsx`, `DaftarWajah.tsx`, `ManajemenPegawaiTab.tsx`, `src/utils/biometricHelpers.ts`):**
  - **Lapis 1 — WebAuthn / Passkey (Fingerprint / Face ID Device, 1 Tap):**
    - Kolom `N–S` pada `DataPegawai` (`WebAuthnCredentialId`, `WebAuthnPublicKey`, `WebAuthnCounter`, `WebAuthnRegisteredAt`, `WebAuthnLastUsedAt`, `WebAuthnDeviceName`) dikelola otomatis via `ensureWebAuthnColumns()` dengan dukungan hingga 5 perangkat aktif per pegawai.
    - Verifikasi kriptografis **pure-JS NIST P-256 ECDSA + SHA-256 + CBOR decoder** di `Kode.gs`, single-use challenge `CacheService` (5 menit), validasi origin terpercaya, dan proteksi anti-replay monotonic `signCount`.
  - **Lapis 2 — Face Recognition dengan Liveness Detection (`@vladmandic/face-api` + `/public/models`):**
    - Model AI wajah di-hosting lokal di `public/models/` dengan *lazy loading* saat pengguna membuka kamera.
    - Pengambilan profil wajah 3 sudut (`DaftarWajah.tsx`), pengecekan *liveness* (kedip/gerakan kepala) saat login (`FaceLogin.tsx`), dan ambang kemiripan `face_recognition_threshold` yang dapat dikonfigurasi Owner pada `Settings!A11:B11` (default `0.60`, rentang `0.30–0.85`).
  - **Lapis 3 — PIN Fallback Otomatis & Manajemen Owner:**
    - `EmployeeLogin.tsx` mendeteksi kapabilitas browser/kamera, memprioritaskan Biometric jika tersedia, dan melakukan fallback otomatis ke PIN jika sensor/kamera gagal atau belum terdaftar.
    - Pegawai dapat mengelola perangkat biometric dan profil wajah dari prompt pasca-login PIN serta tombol **Biometric** di header; Owner dapat memantau dan mencabut perangkat/wajah pegawai di tab **Manajemen Pegawai**.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 80/80 skenario lolos (63 uji sebelumnya + 17 uji Hybrid Biometric `HB-1`..`HB-17`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.10.0] — 21 November 2026
- **SECURITY — Layered Security & Employee PIN Authentication (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/App.tsx`, `EmployeeLogin.tsx`, `KeamananTab.tsx`, `ManajemenPegawaiTab.tsx`):**
  - **Autentikasi Pegawai via PIN (`employeeLogin`, `employeeVerify`, `employeeLogout`, `setEmployeePin`):**
    - Kolom PIN di `DataPegawai` (`K: PinAbsen` salted SHA-256 hash, `L: PinCreatedAt`, `M: PinLastUsed`) dikelola otomatis via `ensurePinColumns()`.
    - Layar absensi pegawai kini menampilkan form login manual Nama / ID Pegawai + PIN 4–6 digit (`EmployeeLogin.tsx`) tanpa menampilkan dropdown daftar seluruh pegawai (`getPegawai` diproteksi `ownerToken`).
    - Penolakan otomatis 15 menit setelah 3 kali salah PIN (`EMP_LOCK_*`), proteksi anti-spoofing identitas di `processForm` (`data.nama` & `data.idPegawai` wajib cocok dengan `employeeToken`), dan isolasi data pribadi (`getRiwayat`, `getRiwayatBulan`, `getPegawaiDetail`, `getRingkasanHarian`).
    - Owner dapat mengatur dan mereset PIN tiap pegawai langsung dari tab **Manajemen Pegawai**.
  - **Rotasi Password Owner & Manajemen Sesi (`KeamananTab.tsx`):**
    - Endpoint `changeOwnerPassword`, `getOwnerSessions`, dan `revokeOwnerSession` dengan validasi kompleksitas password (>=8 karakter, huruf + angka), riwayat 5 password terakhir (`OWNER_PASSWORD_HISTORY`), penyimpanan hash SHA-256 di `Settings!B10` & `ScriptProperties`, pencabutan otomatis seluruh sesi lama saat ganti password, serta kontrol revoke per sesi / semua sesi lain.
  - **Rate Limiting & Audit Log Server (`AuditLog`):**
    - Rate limiter berbasis Cache + Properties (`employeeLogin` 5/15m, `ownerLogin` 3/15m, `processForm` 10/1h, `doGet` 60/1m) menggunakan composite key `account + deviceId`.
    - Pencatatan aktivitas keamanan ke sheet `AuditLog` (`getAuditLogs` + filter & Export CSV) dengan penyensoran otomatis PIN, password, token, dan base64 foto.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 63/63 skenario lolos (16 regresi lama + 18 Phase A + 14 Phase B + 15 Layered Security `LS-1`..`LS-15`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.9.3] — 21 November 2026
- **AUDIT & HARDENING — Phase B: Attendance Logic & Data Integrity (`Kode.gs`, `src/kodeGsSource.ts`, `src/types/attendance.ts`, `src/api.ts`, `src/App.tsx`, `KehadiranPegawaiTab.tsx`, `JadwalRotasiTab.tsx`):**
  - **B1 — Split-Shift & Effective Assignment (`getEffectiveWorkAssignment`):** Memperbaiki resolusi multi-jadwal aktif pada tanggal yang sama dengan pencocokan outlet + jam target/konteks tanpa silent fallback pada jadwal ambigu; menyertakan `BELUM_DIJADWALKAN` jika pegawai aktif belum memiliki `DataPenempatan` maupun `JadwalHarian` aktif; mendukung mode `allowSplitShift` di `saveJadwalHarian` / `JadwalRotasiTab.tsx`.
  - **B2 — Integritas `DATANG`/`PULANG` & Shift Lintas Tengah Malam (`processForm`):** Validasi pegawai aktif ketat, mencegah `DATANG` saat masih ada shift terbuka di outlet mana pun, mendukung split-shift lewat `completedScheduleIds`, mendukung `PULANG` untuk shift semalam (tanggal kemarin belum pulang), menyinkronkan target jam snapshot ke `Data_Absensi`, dan memblokir `IZIN`/`SAKIT` jika sudah absen `DATANG` hari tersebut.
  - **B3 — Anti-Duplikasi & Soft-Cancel `IZIN`/`SAKIT` (`DataKetidakhadiran` + `Data_Absensi`):** Deduplikasi `IZIN`/`SAKIT` in-place agar tidak menggandakan baris di `DataKetidakhadiran`, `AbsenIzin`, maupun `Data_Absensi`; `cancelKetidakhadiran` menandai `DIBATALKAN` pada `DataKetidakhadiran` sekaligus menyinkronkan pembatalan baris `IZIN` di `Data_Absensi` dengan audit kolom `P–R` tanpa menghapus histori `DATANG`/`PULANG`.
  - **B4 & B5 — `BELUM DIJADWALKAN` & Tutup Hari Aman (`closeDailyAttendance`):** Pegawai aktif tanpa `DataPenempatan` maupun `JadwalHarian` aktif (atau sebelum `tanggalAktif`) tampil sebagai `BELUM DIJADWALKAN` dan dikecualikan dari `ALPA` saat Tutup Hari; menambahkan `dryRun` preview, penolakan tanggal masa depan, deteksi `alreadyClosed`, serta ringkasan `partial`/`skipped` pada UI.
  - **B6 — Konsistensi Agregasi Harian & Bulanan:** `getRingkasanHarian` membaca seluruh record `DataKetidakhadiran` termasuk `SAKIT` dengan normalisasi kunci nama; `getLaporanBulanan` menggabungkan `Data_Absensi` valid dan `DataKetidakhadiran` aktif (`IZIN`, `SAKIT`, `ALPA`, `LIBUR`) tanpa double counting serta tetap menghitung histori pegawai yang kini `NONAKTIF`.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 48/48 skenario lolos (16 regresi lama + 18 Phase A + 14 Phase B `PB-1`..`PB-14`) dan sinkronisasi 100% byte-per-byte `Kode.gs` === `src/kodeGsSource.ts`.

### [v2.9.2] — 21 November 2026
- **SECURITY — Phase A: Security & Employee Identity Hardening (`Kode.gs`, `src/kodeGsSource.ts`, `src/api.ts`, `src/App.tsx`, Tab Owner):**
  - **Strict Active Employee Filter (`getActiveEmployeesSafe()`):** Hanya status eksplisit `AKTIF` (trimmed case-insensitive) yang lolos; status kosong, `NONAKTIF`, `NON-AKTIF`, `INACTIVE`, `RESIGN`, atau lainnya dikecualikan tanpa mengubah sheet `DataPegawai`.
  - **Minimum-Data Serializers (`serializeEmployeePublic`, `serializeEmployeeForOwner`):** Endpoint publik (`getPegawai`, `getPegawaiDetail` publik) hanya menerima field minimal (`idPegawai`, `nama`, `outlet`, `posisi`, `status`, `effectiveAssignment`) tanpa `email`, `noTelepon`, `tanggalAktif`, `tanggalNonAktif`, `placementHistory`, atau `absenceToday`. Field sensitif (`password`, `SidikWajah`, `FaceDescriptor`) tetap dihilangkan di semua endpoint.
  - **Penghapusan Password Hardcoded `"jntowner"`:** Dihapus dari `getConfiguredOwnerPassword()` di `Kode.gs` dan fallback Preview di `App.tsx`; jika password Owner belum terkonfigurasi di `Settings`/`ScriptProperties`, login ditolak aman (`notConfigured: true`).
  - **Hardening Sesi & Endpoint Owner via `doPost` + `ownerToken`:** `doGet` menolak `saveSettings`, seluruh endpoint Owner (`getDataPenempatan`, `getRiwayatPenempatan`, `getJadwalHarian`, `getRiwayatRotasi`, `getKehadiranHarian`, `getKetidakhadiran`, `getAbsensiByDate`, `getRingkasanHarian`, `getLaporanBulanan`), dan setiap query parameter `ownerToken`/`token`. `checkOwnerToken` fail-closed pada cache/properti rusak, dan `ownerLogout` memvalidasi pencabutan token di `CacheService` maupun `PropertiesService`.
  - **Frontend Session Hardening:** Token sesi Owner dan state `isOwnerLoggedIn` hanya disimpan di memory/`sessionStorage` (membersihkan `localStorage`), fallback GET `saveSettings` dihapus, `verifyOwnerSessionApi` fail-closed saat jaringan gagal, dan seluruh tab Owner menangani `authRequired`.
  - **Verifikasi Otomatis (`scripts/verify-kode-gs.mjs`):** 16 skenario regresi lama + 18 skenario Phase A (`PA-1`..`PA-18`) lolos seluruhnya.

### [v2.9.1] — 18 November 2026
- **FEATURE — Koreksi Absensi Manual & Audit Trail (`KoreksiAbsensiTab.tsx` & `Kode.gs`):**
  - Menambahkan kolom audit pada `Data_Absensi` tanpa mengubah kolom `A–O`: Kolom P (`EditedBy`), Kolom Q (`EditedAt` ISO Asia/Jakarta), dan Kolom R (`OriginalSnapshot` JSON / `"MANUAL_ENTRY"`), dikelola otomatis oleh `ensureAuditColumns()`.
  - Menambahkan 4 endpoint baru terproteksi `ownerToken`: `getAbsensiByDate` (GET read-only), `updateAbsensi` (POST edit & recalculate via `recalculateAttendanceStatus()`), `deleteAbsensi` (POST tandai `DIBATALKAN` tanpa menggeser `rowIndex`), dan `addManualAbsensi` (POST sisip Row 2 via `prependDataRow()`).
  - Menambahkan helper backend `ensureAuditColumns()`, `recalculateAttendanceStatus()`, dan `logAuditTrail()`.
  - Seluruh pembaca `Data_Absensi` (`getRingkasanHarian`, `computeKehadiranHarianInternal`, `getLaporanBulanan`, `getRiwayat`, `getRiwayatBulan`, `checkHasDatangOnDate`, `processForm`) mengecualikan baris `DIBATALKAN`.
  - Menambahkan sub-tab Owner ke-8 **"Koreksi Absensi"** lengkap dengan modal Edit (preview Data Lama vs Data Baru), modal Tambah Manual (peringatan duplikat absen), modal konfirmasi Hapus, dan modal Audit Trail.
  - Sinkronisasi 100% `Kode.gs` ke `src/kodeGsSource.ts` dan penambahan skenario uji lengkap di `scripts/verify-kode-gs.mjs`.

### [v2.9.0] — 16 November 2026
- **FEATURE — Manajemen Kehadiran (`DataKetidakhadiran` & Tab `Kehadiran Pegawai` + Ekspansi `Ringkasan Harian`):**
  - Menambahkan sheet `DataKetidakhadiran` untuk status `LIBUR`, `IZIN`, `SAKIT`, dan `ALPA`.
  - Menampilkan seluruh pegawai aktif beserta ringkasan (`Hadir`, `Belum Absen`, `Libur`, `Izin/Sakit`, `ALPA`, `Telat`) lintas outlet, posisi, dan status.
  - Menambahkan tombol Owner **Tandai ALPA (Tutup Hari)** (`closeDailyAttendance`) yang menandai pegawai `BELUM ABSEN` menjadi `ALPA` tanpa menyisipkan baris `DATANG` palsu ke `Data_Absensi`.
  - Sinkronisasi form `IZIN`/`SAKIT` pegawai ke `DataKetidakhadiran`, `AbsenIzin`, dan `Data_Absensi` dengan deduplikasi harian (`[REF:...]`).
  - Membatalkan catatan ketidakhadiran hanya menghapus/mengubah baris di `DataKetidakhadiran` tanpa merusak histori `Data_Absensi`.
- **FEATURE — Manajemen Penempatan Pegawai (`DataPenempatan` & Tab `Manajemen Pegawai`):**
  - Owner dapat mengatur outlet kerja, posisi permanen, jam masuk/pulang override individu, dan hari kerja (default Senin–Sabtu) per pegawai.
  - Perubahan penempatan baru otomatis menutup baris penempatan lama pada `H-1` untuk menjaga keutuhan riwayat historis.
- **FEATURE — Addendum Jadwal Dinamis, Admin Backup & Rotasi Outlet (`JadwalHarian`, `SnapshotAbsensi`, & Tab `Jadwal & Rotasi`):**
  - Menambahkan sheet `JadwalHarian` (dengan dukungan `NORMAL`, `BACKUP`, `ROTASI`, `PENGGANTI`, serta `DIJADWALKAN`, `LIBUR`, `DIBATALKAN`) dan `SnapshotAbsensi` tanpa mengubah kolom `Data_Absensi` (A–O) maupun `DataPegawai` (A–J).
  - Pegawai Pickup/Magang dapat ditugaskan sebagai **Admin Backup** atau dirotasi ke outlet lain pada tanggal tertentu tanpa mengubah posisi permanennya di `DataPenempatan`.
  - Deteksi otomatis bentrok jadwal pada tanggal & jam tumpang tindih, konflik dengan `IZIN`/`SAKIT`, serta peringatan kesiapan Admin outlet (`NO_ADMIN`, `ADMIN_ABSENT_NO_BACKUP`, `BACKUP_READY`, `SCHEDULE_IZIN_CONFLICT`).
  - `SnapshotAbsensi` mengunci assignment efektif saat `DATANG` agar validasi `PULANG` tetap konsisten meski jadwal berubah setelah `DATANG`.
- **SECURITY & RELIABILITY:**
  - Autentikasi Owner melalui endpoint GAS (`ownerLogin`, `verifyOwnerSession`, `ownerLogout`) dengan token sesi berbatas waktu yang wajib pada seluruh aksi tulis Owner (termasuk `saveSettings`).
  - `getActiveEmployeesSafe()` memastikan kolom sensitif `password`, `SidikWajah`, dan `FaceDescriptor` dari `DataPegawai` tidak pernah dikirim ke client.
  - Seluruh request jaringan menggunakan `fetchWithTimeout` (20 detik standar, 35 detik untuk upload foto) dengan penanganan `AbortError` yang jelas.
  - **Catatan Deploy:** Memerlukan *New Deployment* di Google Apps Script dan build ulang Vercel sebelum perubahan v2.9.0 aktif di produksi.

### [v2.8.0] — 01 Oktober 2026
- **FIX (Bug #1 — Ringkasan Absensi Hari Ini Sisi Owner):**
  - Mengaudit perbedaan Preview vs Live: Preview sebelumnya membaca `VITE_GAS_URL` lama/rusak yang mengarah ke login Google, sehingga `fetchRingkasanHarian` gagal dan menelan error (`setErrorRingkasan("")`) lalu menampilkan "Belum ada absensi hari ini (01/10/2026)".
  - Memperbaiki `BOOTSTRAP_GAS_URL` di `src/api.ts` dengan menyaring URL usang dan memastikan mengarah ke URL produksi aktif terverifikasi (`AKfycbwiyyUb...`).
  - Menghapus fallback dummy `DEFAULT_OFFLINE_RINGKASAN` dan fallback riwayat dummy.
  - Jika request API gagal, menampilkan error transparan "Data absensi gagal dimuat." lengkap dengan tombol "Coba Lagi", tidak lagi memalsukannya sebagai "Belum ada absensi hari ini".
  - Mengimplementasikan helper terpusat `getBusinessDateJakarta()`, `getJakartaMinutes()`, `getJakartaTimeStr()`, dan normalisasi format dua arah (`normalizeDateStr`) untuk `YYYY-MM-DD` dan `DD/MM/YYYY`.
- **FIX (Bug #2 — Jam Masuk & Pulang Aktif):**
  - Enforcement utama di Backend (`Kode.gs`): Jika aturan jam kerja posisi aktif, transaksi `PULANG` sebelum jadwal jam pulang posisi (dibaca dari `DataPosisi`) **DITOLAK** dengan pesan error informatif: *"Belum waktunya absen PULANG. Jam pulang Anda adalah HH:MM."*
  - Frontend UX: Memeriksa waktu Asia/Jakarta sekarang (`getJakartaMinutes()`). Jika belum mencapai jadwal jam pulang, formulir menampilkan banner peringatan informatif, tombol KIRIM ABSEN dinonaktifkan dengan label *"Belum Waktunya Pulang (HH:MM)"*, dan `kirimAbsen` menolak pengiriman via toast error.
- **FIX (Bug #3 — Toleransi Keterlambatan):**
  - Mengoreksi perhitungan keterlambatan di `Kode.gs` dan `src/App.tsx`:
    `batasToleransiMenit = jamMasukMenit + toleransiMenit`.
  - Penetapan batas inclusive yang konsisten: Kehadiran sampai dengan batas toleransi (`jamMasuk + toleransi`, misalnya Masuk 08:00 + toleransi 60m = 09:00) dinyatakan **TEPAT WAKTU / NORMAL** (08:20 = NORMAL, 08:59 = NORMAL, 09:00 = NORMAL).
  - Kehadiran setelah batas toleransi (> 09:00, misalnya 09:01) dicatat berstatus **TELAT** dan pegawai diwajibkan menyertakan alasan keterlambatan.
  - Sinkronisasi UI Owner Settings untuk pengaturan nilai `toleransi_telat` yang tersimpan langsung ke Google Sheets `Settings!A7:B7`.

### [v2.5.2] — 24 September 2026
- **FIX (Lokasi Pulang Kosong, Auto-Fill Pulang pada Form, & Error Simpan Pengaturan 404):**
  - **Bug 1 (Lokasi Pulang Kosong):** Menambahkan `lokasi` dan `lokasiPulang` pada payload transaksi PULANG di `src/App.tsx`. Mengimplementasikan `lastKnownLocationRef` dan passive background GPS watcher agar koordinat lokasi selalu tersedia (tidak kosong). Pada `Kode.gs`, nilai kolom K (Lokasi Pulang) diproteksi dengan fallback `lokasiUrl || "-"` sehingga tidak akan pernah kosong atau tertimpa string kosong.
  - **Bug 2 (Auto-Fill Pulang saat Pilih Nama Pegawai):** Menambahkan logika deteksi otomatis saat nama pegawai dipilih (`nama` & `riwayat`): jika terdeteksi record DATANG aktif hari ini (`openAttendanceToday`), formulir otomatis mengatur Aktivitas ke `PULANG`, serta auto-fill `posisi` dan `outlet` dari record datang aktif. Ditambahkan helper `normalizeOutletName` untuk toleransi spasi/casing (`YZ_MDP Jayanti Cikande` vs `YZ_ MDP JAYANTI CIKANDE`).
  - **Bug 3 (Error 404 saat Simpan Pengaturan Owner):** Memperbaiki URL default `DEFAULT_GAS_URL` di `src/api.ts` yang sebelumnya mengarah ke deployment 404, mengembalikannya ke URL deployment aktif repository, serta mem-blacklist URL 404 di `localStorage`. Menambahkan fungsi `sendSaveSettings` dengan fallback otomatis POST & GET, dan menambahkan handler `saveSettings` di `doGet` `Kode.gs`.
  - Sinkronisasi `Kode.gs` ke `src/kodeGsSource.ts` dengan versi `2026-09-24-v2.5.2`.

### [v2.5.1] — 24 September 2026
- **FIX (Diagnosis & Penyelesaian Live Bug TypeError: jamDatang.split):**
  - Mengaudit dan membuktikan bahwa URL `DEFAULT_GAS_URL` sebelumnya mengarah ke deployment lama Google Apps Script yang belum ter-update dan mengembalikan `TypeError: jamDatang.split is not a function`.
  - Mengarahkan `DEFAULT_GAS_URL` ke URL Web App deployment aktif terverifikasi (`AKfycbwVrPuN...`).
  - Menghapus seluruh pemanggilan `.split(":")` pada waktu di `src/App.tsx` (`getSisaWaktuKerja`, `checkIfLate`, `checkIfEarlyLeave`) dan menggantinya dengan `formatSheetTime()` serta regex.
  - Menambahkan endpoint diagnosis `getDeploymentInfo()` dan konstanta `BACKEND_VERSION = "2026-09-24-v2.5.1"` di `Kode.gs`.
  - Menyertakan `backendVersion` pada setiap respons sukses dan error dari `processForm()` di Google Apps Script.
  - Memperbarui `getRiwayat`, `getRingkasanHarian`, dan `getRiwayatBulan` dengan `getDisplayValues()` agar nilai waktu tidak terkonversi menjadi Date object / ISO datetime timezone offset.
  - Menambahkan deteksi diagnosis versi backend otomatis pada dialog Tes Koneksi di `GasUrlModal`.
  - Menyelaraskan seluruh file: `Kode.gs`, `src/kodeGsSource.ts`, dan `kode_dump.txt`.

### [v2.5.0] — 24 September 2026
- **FIX (Bug #4 - Salah Anggap Pegawai Sudah Absen Pulang):**
  - Mengganti penentuan status PULANG yang sebelumnya hanya memakai `riwayat.find(record tanggal hari ini)` pertama dengan helper terpusat `findOpenAttendanceToday()` dan `findClosedAttendanceToday()`.
  - Mengimplementasikan 3 tahapan validasi PULANG:
    1. Cari record terbuka hari ini (`isToday && hasValidTime(jamDatang) && !hasValidTime(jamPulang)`). Jika ADA, proses absensi PULANG langsung diizinkan.
    2. Jika tidak ada record terbuka, cek apakah ada record yang sudah checkout (`findClosedAttendanceToday()`). Jika ADA, baru tampilkan "Anda sudah melakukan absen PULANG hari ini!".
    3. Jika tidak ada data kehadiran sama sekali hari ini, tampilkan "Anda belum absen DATANG hari ini!".
  - Normalisasi robust waktu `formatSheetTime()` sebelum menentukan status `jamPulang` (`jamPulang === "-"` dianggap belum pulang, `jamPulang !== "-"` dianggap sudah pulang).
  - Sinkronisasi payload `jamDatang` pada transaksi PULANG agar selalu mengambil waktu datang dari record terbuka yang valid.
  - Memperbarui pencarian baris PULANG di `Kode.gs` agar memprioritaskan baris absensi terbuka hari ini (`rowJamPulang === "-"`).

### [v2.4.0] — 24 September 2026
- **FIX (Bug #3 - Lokasi Datang Kosong):**
  - Memperbaiki validasi koordinat GPS di `src/App.tsx` menggunakan `Number.isFinite()`, mencegah pengiriman nilai `NaN` atau `undefined`.
  - Menambahkan helper `buildLocationUrl(lat, lng)` di `Kode.gs` untuk memformat koordinat menjadi `https://maps.google.com/?q=lat,lng`.
  - Memastikan Kolom J (Lokasi Datang) selalu terisi pada absensi DATANG dan tidak tertimpa saat absensi PULANG (Kolom K).
  - Memberikan pesan error yang jelas jika lokasi GPS belum tersedia saat `requireLocation = TRUE`.
  - Menyelaraskan distribusi source code di `src/kodeGsSource.ts` dan `kode_dump.txt`.

### [v2.3.0] — 23 September 2026
- **FIX (Bug #1 - TypeError: jamDatang.split is not a function):**
  - Memperbaiki error saat absen pulang akibat sel spreadsheet mengembalikan tipe data `Date` object atau nilai angka pecahan hari.
  - Implementasi parser waktu universal `parseSheetTime()` yang menangani objek `Date`, epoch timestamp, desimal fractional day, dan string.
  - Normalisasi pengiriman data jam datang dari frontend ke backend.
- **FIX (Bug #2 - Urutan Baris Absensi Terbaru):**
  - Mengganti seluruh operasi `sheet.appendRow()` untuk transaksi baru dengan `prependDataRow()` (`sheet.insertRowBefore(2)`).
  - Memastikan baris absensi terbaru selalu berada tepat di **Row 2** di bawah header tabel.
  - Menghapus pembalikan array `riwayat.reverse()` di backend karena data sudah otomatis berurutan secara kronologis menurun.

### [v2.2.0] — 20 September 2026
- **FEATURE:** Integrasi peta Leaflet interaktif pada manajemen outlet di menu Owner.
- **FEATURE:** Pengaturan radius geofencing kustom per outlet (meter).
- **IMPROVE:** Dukungan kamera selfie mobile dengan resolusi optimal dan kompresi JPEG untuk penghematan kuota upload.

### [v2.1.0] — 15 September 2026
- **FEATURE:** Penambahan form izin dan sakit beserta fitur upload foto surat dokter ke Google Drive.
- **FEATURE:** Integrasi iframe form Feishu khusus untuk posisi Admin di outlet Pasir Jaha dan Jayanti Cikande.
- **IMPROVE:** Peningkatan keamanan halaman Owner dengan dialog login sandi.

### [v2.0.0] — 01 September 2026
- **INIT:** Rilis arsitektur modern berbasis React 19, TypeScript, dan Tailwind CSS v4 terhubung ke Google Apps Script dan Google Sheets.
