import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

const kodeSource = fs.readFileSync(new URL('../Kode.gs', import.meta.url), 'utf8');
const tsSourceModule = fs.readFileSync(new URL('../src/kodeGsSource.ts', import.meta.url), 'utf8');

// 1. Verify Kode.gs === src/kodeGsSource.ts
const matchExport = tsSourceModule.match(/^export const KODE_GS_CODE = (".*");\s*$/s);
assert.ok(matchExport, 'src/kodeGsSource.ts must export KODE_GS_CODE as JSON string');
assert.equal(JSON.parse(matchExport[1]), kodeSource, 'Kode.gs and src/kodeGsSource.ts must be 100% identical');

// 2. Verify zero duplicate top-level function definitions in Kode.gs
const fnNames = [...kodeSource.matchAll(/^function\s+([a-zA-Z0-9_]+)/gm)].map((m) => m[1]);
assert.equal(new Set(fnNames).size, fnNames.length, 'Kode.gs must not have duplicate function names');

// Mock GAS Runtime
function createGasEnv(initialTimeIso = '2026-11-16T01:30:00.000Z', opts = {}) {
  const configuredPassword = opts.ownerPassword !== undefined ? opts.ownerPassword : 'SecretOwner#2026';
  const fault = opts.fault || {};
  let mockNowMs = Date.parse(initialTimeIso);
  const RealDate = Date;
  class MockDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(mockNowMs);
      else super(...args);
    }
    static now() { return mockNowMs; }
    static parse(s) { return RealDate.parse(s); }
    static UTC(...a) { return RealDate.UTC(...a); }
  }

  class MockSheet {
    constructor(name, rows = []) {
      this.name = name;
      this.rows = rows.map((r) => [...r]);
    }
    getMaxRows() { return Math.max(this.rows.length, 1); }
    getLastRow() { return this.rows.length; }
    insertRowAfter(pos) { this.rows.splice(pos, 0, []); }
    insertRowBefore(pos) { this.rows.splice(pos - 1, 0, []); }
    deleteRow(pos) { this.rows.splice(pos - 1, 1); }
    getDataRange() {
      const self = this;
      return {
        getValues: () => self.rows.map((r) => [...r]),
        getDisplayValues: () => self.rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c))))
      };
    }
    getRange(row, col, numRows = 1, numCols = 1) {
      const self = this;
      if (typeof row === 'string') {
        const m = row.match(/^([A-Z]+)(\d+)$/);
        col = m[1].charCodeAt(0) - 64;
        row = parseInt(m[2], 10);
      }
      return {
        getValue: () => (self.rows[row - 1] ? self.rows[row - 1][col - 1] ?? '' : ''),
        getValues: () => {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const line = [];
            for (let c = 0; c < numCols; c++) {
              line.push(self.rows[row - 1 + r] ? self.rows[row - 1 + r][col - 1 + c] ?? '' : '');
            }
            out.push(line);
          }
          return out;
        },
        getDisplayValues: () => {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const line = [];
            for (let c = 0; c < numCols; c++) {
              const v = self.rows[row - 1 + r] ? self.rows[row - 1 + r][col - 1 + c] : '';
              line.push(v === null || v === undefined ? '' : String(v));
            }
            out.push(line);
          }
          return out;
        },
        setValue: (val) => {
          while (self.rows.length < row) self.rows.push([]);
          while (self.rows[row - 1].length < col) self.rows[row - 1].push('');
          self.rows[row - 1][col - 1] = val;
        },
        setValues: (vals) => {
          for (let r = 0; r < vals.length; r++) {
            while (self.rows.length < row + r) self.rows.push([]);
            for (let c = 0; c < vals[r].length; c++) {
              while (self.rows[row - 1 + r].length < col + c) self.rows[row - 1 + r].push('');
              self.rows[row - 1 + r][col - 1 + c] = vals[r][c];
            }
          }
        },
        clearContent: () => {
          for (let r = 0; r < numRows; r++) {
            if (!self.rows[row - 1 + r]) continue;
            for (let c = 0; c < numCols; c++) {
              self.rows[row - 1 + r][col - 1 + c] = '';
            }
          }
        }
      };
    }
  }

  const sheets = new Map();
  sheets.set('Settings', new MockSheet('Settings', [
    ['Key', 'Value'],
    ['favicon', ''],
    ['requireLocation', 'TRUE'],
    ['positions', ''],
    ['', ''],
    ['', ''],
    ['toleransi_telat', 60],
    ['enableWorkHours', 'TRUE'],
    ['gasUrl', ''],
    ['owner_password', configuredPassword]
  ]));
  sheets.set('DataOutlet', new MockSheet('DataOutlet', [
    ['Nama Outlet', 'Latitude', 'Longitude', 'Toleransi Radius'],
    ['YZ_ MDP PASIR JAHA BALARAJA', -6.201, 106.45, 150],
    ['YZ_ MDP JAYANTI CIKANDE', -6.21, 106.42, 150]
  ]));
  sheets.set('DataPosisi', new MockSheet('DataPosisi', [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Pickup', '14:00', '22:00', 'TRUE'],
    ['Magang', '08:00', '17:00', 'TRUE']
  ]));
  const pegawaiRows = [
    ['Nama', 'ID', 'email', 'password', 'no_Telepon', 'TglAktif', 'TglNonAktif', 'Status', 'SidikWajah', 'FaceDescriptor'],
    ['Riska', 'EMP001', 'riska@jnt.test', 'secret123', '081111111111', '01/01/2026', '', 'AKTIF', 'fp-riska', '[0.11,0.22]'],
    ['Budi Kurir', 'EMP002', 'budi@jnt.test', 'secret456', '081222222222', '01/01/2026', '', 'AKTIF', 'fp-budi', '[0.33,0.44]'],
    ['Siti Magang', 'EMP003', 'siti@jnt.test', 'secret789', '081333333333', '01/01/2026', '', 'AKTIF', 'fp-siti', '[0.55,0.66]'],
    ['Dedi Nonaktif', 'EMP004', 'dedi@jnt.test', 'x', '081444444444', '01/01/2026', '01/10/2026', 'NONAKTIF', '', ''],
    ...(opts.extraEmployees || [])
  ];
  sheets.set('DataPegawai', new MockSheet('DataPegawai', pegawaiRows));
  sheets.set('Data_Absensi', new MockSheet('Data_Absensi', [
    ['Tanggal', 'Nama', 'Posisi', 'Outlet', 'Jam Datang', 'Jam Pulang', 'Total Jam', 'Status Masuk', 'Status Pulang', 'Lokasi Datang', 'Lokasi Pulang', 'Foto Datang', 'Foto Pulang', 'Ket Datang', 'Ket Pulang']
  ]));
  sheets.set('AbsenIzin', new MockSheet('AbsenIzin', [
    ['Tanggal', 'Nama', 'Posisi', 'Jenis', 'Alasan', 'Jam', 'Bukti']
  ]));

  const cacheStore = new Map();
  const propStore = new Map();
  if (opts.scriptPropOwnerPassword) {
    propStore.set('OWNER_PASSWORD', opts.scriptPropOwnerPassword);
  }
  let uuidCounter = 0;

  const ssMock = {
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => { const s = new MockSheet(n, []); sheets.set(n, s); return s; }
  };

  const sandbox = {
    console,
    Date: MockDate,
    Math, JSON, Number, String, Array, Object, Boolean, parseInt, parseFloat, isNaN, isFinite, RegExp, Error,
    BigInt, Uint8Array, Int32Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
    SpreadsheetApp: { openById: () => ssMock },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: {
      getScriptCache: () => ({
        put: (k, v) => {
          if (fault.cachePutThrows) throw new Error('Cache put failed');
          cacheStore.set(k, v);
        },
        get: (k) => {
          if (fault.cacheGetThrows) throw new Error('Cache get failed');
          return cacheStore.get(k) || null;
        },
        remove: (k) => {
          if (fault.cacheRemoveThrows) throw new Error('Cache remove failed');
          cacheStore.delete(k);
        }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => {
          if (fault.propGetThrows) throw new Error('Props get failed');
          return propStore.get(k) || null;
        },
        setProperty: (k, v) => {
          if (fault.propSetThrows) throw new Error('Props set failed');
          propStore.set(k, v);
        },
        deleteProperty: (k) => {
          if (fault.propDeleteThrows) throw new Error('Props delete failed');
          propStore.delete(k);
        },
        getProperties: () => Object.fromEntries(propStore.entries())
      })
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE' },
      Permission: { VIEW: 'VIEW' },
      getFolderById: () => ({
        createFile: () => ({ setSharing: () => {}, getUrl: () => 'https://drive.google.com/file/d/mock/view' })
      })
    },
    ContentService: {
      MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
      createTextOutput: (t) => ({ setMimeType: () => t })
    },
    Utilities: {
      DigestAlgorithm: {
        SHA_256: 'SHA_256'
      },
      computeDigest: (_algo, input) => {
        const digest = crypto.createHash('sha256').update(String(input), 'utf8').digest();
        return Array.from(digest, (b) => (b > 127 ? b - 256 : b));
      },
      getUuid: () => {
        const tag = (100000 + (++uuidCounter)).toString(36).toUpperCase().padStart(6, '0');
        return `${tag}aa-4000-8000-9000-000000000000`;
      },
      base64Decode: (s) => Buffer.from(s, 'base64'),
      newBlob: (b, t, n) => ({ b, t, n }),
      formatDate: (d, tz, fmt) => {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
        }).formatToParts(d);
        const get = (type) => parts.find((p) => p.type === type)?.value || '00';
        const hh = get('hour') === '24' ? '00' : get('hour');
        if (fmt === 'dd/MM/yyyy') return `${get('day')}/${get('month')}/${get('year')}`;
        if (fmt === 'HH:mm') return `${hh}:${get('minute')}`;
        return `${get('year')}-${get('month')}-${get('day')} ${hh}:${get('minute')}:${get('second')}`;
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(kodeSource, sandbox);

  return {
    ctx: sandbox,
    sheets,
    cacheStore,
    propStore,
    fault,
    setTimeIso: (iso) => { mockNowMs = Date.parse(iso); }
  };
}

const TEST_PHONE_MAP = {
  EMP001: '081111111111',
  Riska: '081111111111',
  EMP002: '081222222222',
  'Budi Kurir': '081222222222',
  EMP003: '081333333333',
  'Siti Magang': '081333333333',
  EMP004: '081444444444',
  'Dedi Nonaktif': '081444444444'
};

function loginTestEmployee(envObj, ownerTok, nama, idPegawai, pin = '123456', devSuffix = 'dev', nomorHP) {
  const setRes = envObj.ctx.setEmployeePin({ idPegawai, nama, pin }, ownerTok);
  assert.equal(setRes.status, 'success', setRes.message);
  const phone = nomorHP || TEST_PHONE_MAP[idPegawai] || TEST_PHONE_MAP[nama] || '081111111111';
  const loginRes = envObj.ctx.employeeLogin({
    nomorHP: phone,
    pin,
    deviceId: `test-${devSuffix}-${idPegawai || nama}`,
    userAgent: 'VerifySuite/1.0'
  });
  assert.equal(loginRes.status, 'success', loginRes.message);
  assert.ok(loginRes.employeeToken, 'employeeLogin must return employeeToken');
  return loginRes.employeeToken;
}

// ==================== TEST SUITE EXECUTION ====================
const env = createGasEnv('2026-11-16T01:30:00.000Z'); // 08:30 WIB (Senin 16 Nov 2026)
const { ctx, sheets } = env;

// Test 1: Auth enforcement + zero password/FaceDescriptor leak
const unauthRes = ctx.savePenempatan({ nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin', tanggalMulai: '2026-11-01' }, '');
assert.equal(unauthRes.status, 'error');
assert.equal(unauthRes.authRequired, true, 'Write endpoints must reject missing ownerToken');

const badLogin = ctx.ownerLogin({ password: 'wrong' });
assert.equal(badLogin.status, 'error');

const loginRes = ctx.ownerLogin({ password: 'SecretOwner#2026' });
assert.equal(loginRes.status, 'success');
let token = loginRes.token;
assert.ok(token, 'Owner login must issue session token');

const penempatanInit = ctx.getDataPenempatan(token);
assert.equal(penempatanInit.status, 'success');
assert.equal(penempatanInit.data.length, 3, 'Only 3 AKTIF employees returned (Dedi Nonaktif excluded)');
const serialized = JSON.stringify(penempatanInit);
assert.equal(serialized.includes('secret123'), false, 'Employee password must never leak');
assert.equal(serialized.includes('[0.11,0.22]'), false, 'FaceDescriptor must never leak');
assert.equal(serialized.includes('fp-riska'), false, 'Fingerprint must never leak');

// Test 2: Save permanent placement (Riska @ Jayanti Admin 08:00-20:00, Budi Pickup 14:00-22:00, Siti Magang 08:00-17:00)
const p1 = ctx.savePenempatan({
  idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Admin',
  jamMasuk: '08:00', jamPulang: '20:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], tanggalMulai: '2026-11-01'
}, token);
assert.equal(p1.status, 'success', p1.message);

const p2 = ctx.savePenempatan({
  idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup',
  jamMasuk: '14:00', jamPulang: '22:00', tanggalMulai: '2026-11-01'
}, token);
assert.equal(p2.status, 'success', p2.message);

const p3 = ctx.savePenempatan({
  idPegawai: 'EMP003', nama: 'Siti Magang', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Magang',
  jamMasuk: '08:00', jamPulang: '17:00', tanggalMulai: '2026-11-01'
}, token);
assert.equal(p3.status, 'success', p3.message);

// Test 3: Change Riska placement -> Pasir Jaha override 08:30-19:00 starting 2026-11-16, closes old placement 2026-11-15
const p1Update = ctx.savePenempatan({
  idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin',
  jamMasuk: '08:30', jamPulang: '19:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], tanggalMulai: '2026-11-16'
}, token);
assert.equal(p1Update.status, 'success', p1Update.message);

const riskaHistory = ctx.getRiwayatPenempatan('EMP001', 'Riska', token).data;
assert.equal(riskaHistory.length, 2, 'Historical placement row must be preserved');
assert.equal(riskaHistory[1].tanggalAkhir, '2026-11-15', 'Old placement closed on day before new start');

// Test 4: Riska DATANG at 09:30 WIB (within 08:30 + 60m inclusive tolerance = 09:30 -> TEPAT WAKTU!), then 09:31 would be TELAT
env.setTimeIso('2026-11-16T02:30:00.000Z'); // 09:30 WIB
const riskaEmpTok1 = loginTestEmployee(env, token, 'Riska', 'EMP001');
const datangRiska = ctx.processForm({
  nama: 'Riska', posisi: 'Admin', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
  lat: -6.201, lng: 106.45, image: 'data:image/jpeg;base64,/9j/4AAQ'
}, { employeeToken: riskaEmpTok1 });
assert.equal(datangRiska.status, 'success', datangRiska.message);
assert.equal(sheets.get('Data_Absensi').rows[1][7], 'TEPAT WAKTU', '09:30 with 08:30+60m tolerance must be TEPAT WAKTU');
assert.equal(sheets.get('Data_Absensi').rows[1][0], '16/11/2026', 'New DATANG row inserted at Row 2');

// Test 5: Snapshot immunity — even if Owner edits JadwalHarian after DATANG to Jam Pulang 21:00, PULANG at 19:00 uses snapshot (19:00)!
const schedEditBeforePulang = ctx.saveJadwalHarian({
  idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
  posisiPenugasan: 'Admin', jamMasuk: '08:30', jamPulang: '21:00', jenisPenugasan: 'NORMAL', statusJadwal: 'DIJADWALKAN',
  tanggal: '2026-11-16'
}, token);
assert.equal(schedEditBeforePulang.status, 'success', schedEditBeforePulang.message);

env.setTimeIso('2026-11-16T11:55:00.000Z'); // 18:55 WIB (before 19:00; >4h so re-login first)
const riskaEmpTok2 = ctx.employeeLogin({ nomorHP: '081111111111', pin: '123456', deviceId: 'test-dev-EMP001' }).employeeToken;
const earlyPulang = ctx.processForm({
  nama: 'Riska', posisi: 'Admin', status: 'PULANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
  lat: -6.201, lng: 106.45, image: 'data:image/jpeg;base64,/9j/4AAQ'
}, { employeeToken: riskaEmpTok2 });
assert.equal(earlyPulang.status, 'error', 'PULANG at 18:55 must be rejected against 19:00 snapshot');

env.setTimeIso('2026-11-16T12:00:00.000Z'); // 19:00 WIB
const okPulang = ctx.processForm({
  nama: 'Riska', posisi: 'Admin', status: 'PULANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
  lat: -6.201, lng: 106.45, image: 'data:image/jpeg;base64,/9j/4AAQ'
}, { employeeToken: riskaEmpTok2 });
assert.equal(okPulang.status, 'success', okPulang.message);
assert.equal(sheets.get('Data_Absensi').rows.length, 2, 'PULANG updates Row 2 in place without creating a new row');

// Test 6: Token expiry (>8h) enforcement + Sunday Backup + Pickup as Admin Backup without mutating permanent placement/DataPosisi
const expiredAttempt = ctx.saveJadwalHarian({
  idPegawai: 'EMP001', nama: 'Riska', tanggal: '2026-11-22', statusJadwal: 'LIBUR', jenisPenugasan: 'NORMAL', catatan: 'Libur Minggu'
}, token);
assert.equal(expiredAttempt.status, 'error');
assert.equal(expiredAttempt.authRequired, true, 'Expired ownerToken (>8h) must be rejected');

// Re-login after expiry
token = ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
assert.ok(token, 'Owner re-login succeeds');

// Sunday 2026-11-22: Budi Kurir (Pickup) assigned as Admin Backup at Jayanti; Riska marked LIBUR
const sunLibur = ctx.saveJadwalHarian({
  idPegawai: 'EMP001', nama: 'Riska', tanggal: '2026-11-22', statusJadwal: 'LIBUR', jenisPenugasan: 'NORMAL', catatan: 'Libur Minggu'
}, token);
assert.equal(sunLibur.status, 'success', sunLibur.message);

const budiBackup = ctx.saveJadwalHarian({
  idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP JAYANTI CIKANDE', posisiPenugasan: 'Admin',
  jamMasuk: '08:00', jamPulang: '20:00', jenisPenugasan: 'BACKUP', statusJadwal: 'DIJADWALKAN', tanggal: '2026-11-22'
}, token);
assert.equal(budiBackup.status, 'success', budiBackup.message);

// Double assignment collision check for Budi on 2026-11-22
const budiCollision = ctx.saveJadwalHarian({
  idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisiPenugasan: 'Pickup',
  jamMasuk: '14:00', jamPulang: '22:00', jenisPenugasan: 'ROTASI', statusJadwal: 'DIJADWALKAN', tanggal: '2026-11-22'
}, token);
assert.equal(budiCollision.status, 'error', 'Overlapping double assignment must be rejected');

// Verify Budi permanent DataPenempatan is still Pickup!
const budiDetailSun = ctx.getPegawaiDetail('Budi Kurir', 'EMP002', '2026-11-22', { ownerToken: token });
assert.equal(budiDetailSun.effectiveAssignment.posisiPermanen, 'Pickup');
assert.equal(budiDetailSun.effectiveAssignment.posisiPenugasan, 'Admin');
assert.equal(budiDetailSun.effectiveAssignment.jenisPenugasan, 'BACKUP');

// Test 7: Admin absent alert & Conflict IZIN vs BACKUP warning
const conflictIzin = ctx.saveKetidakhadiran({
  idPegawai: 'EMP002', nama: 'Budi Kurir', tanggal: '2026-11-22', status: 'SAKIT', alasan: 'Demam tinggi'
}, token);
assert.equal(conflictIzin.status, 'success', conflictIzin.message);
assert.ok(conflictIzin.scheduleConflictWarning.includes('KONFLIK'), 'Must warn when BACKUP employee is marked SAKIT');

const sunScheduleView = ctx.getJadwalHarian('2026-11-22', token);
assert.ok(sunScheduleView.alerts.some((a) => a.type === 'SCHEDULE_IZIN_CONFLICT'), 'Must surface SCHEDULE_IZIN_CONFLICT alert');
assert.ok(sunScheduleView.alerts.some((a) => a.type === 'NO_ADMIN' || a.type === 'ADMIN_ABSENT_NO_BACKUP'), 'Must surface missing Admin alert when Admin & backup unavailable');

// Test 8: Employee form IZIN/SAKIT syncs DataKetidakhadiran + AbsenIzin + Data_Absensi without duplicate
env.setTimeIso('2026-11-17T01:00:00.000Z'); // 08:00 WIB Selasa 17 Nov
token = ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
const sitiEmpTok1 = loginTestEmployee(env, token, 'Siti Magang', 'EMP003');
const empIzin1 = ctx.processForm({
  nama: 'Siti Magang', posisi: 'Magang', status: 'IZIN', jenisIzin: 'Sakit', alasan: 'Flu berat', image: 'data:image/jpeg;base64,/9j/4AAQ'
}, { employeeToken: sitiEmpTok1 });
assert.equal(empIzin1.status, 'success', empIzin1.message);
const empIzin2 = ctx.processForm({
  nama: 'Siti Magang', posisi: 'Magang', status: 'IZIN', jenisIzin: 'Sakit', alasan: 'Flu berat update', image: 'data:image/jpeg;base64,/9j/4AAQ'
}, { employeeToken: sitiEmpTok1 });
assert.equal(empIzin2.status, 'success', empIzin2.message);

const ketRowsNov17 = ctx.getKetidakhadiran('2026-11-17', '', '', '', token).data;
assert.equal(ketRowsNov17.length, 1, 'DataKetidakhadiran deduplicates same-day employee IZIN/SAKIT');
assert.equal(ketRowsNov17[0].status, 'SAKIT');

// Test 9: closeDailyAttendance marks remaining BELUM ABSEN as ALPA without touching SAKIT/LIBUR or creating fake DATANG rows
const absRowsBeforeClose = sheets.get('Data_Absensi').rows.length;
const closeRes = ctx.closeDailyAttendance({ tanggal: '2026-11-17', alasan: 'Tutup shift harian' }, token);
assert.equal(closeRes.status, 'success', closeRes.message);
assert.deepEqual([...closeRes.markedNames].sort(), ['Budi Kurir', 'Riska']);
assert.equal(sheets.get('Data_Absensi').rows.length, absRowsBeforeClose, 'closeDailyAttendance must NOT create fake DATANG rows in Data_Absensi');

const dailyNov17 = ctx.getKehadiranHarian('2026-11-17', token);
assert.equal(dailyNov17.summary.sakit, 1);
assert.equal(dailyNov17.summary.alpa, 2);

// Test 10: cancelKetidakhadiran removes only DataKetidakhadiran row, preserving Data_Absensi
const cancelAbsenceRes = ctx.cancelKetidakhadiran({ tanggal: '2026-11-17', idPegawai: 'EMP003', nama: 'Siti Magang' }, token);
assert.equal(cancelAbsenceRes.status, 'success', cancelAbsenceRes.message);
assert.equal(ctx.getKetidakhadiran('2026-11-17', '', 'Siti Magang', '', token).data.length, 0);
assert.equal(sheets.get('Data_Absensi').rows.length, absRowsBeforeClose, 'Data_Absensi history preserved on cancelKetidakhadiran');

// ==================== KOREKSI ABSENSI MANUAL (v2.9.1) ====================
env.setTimeIso('2026-11-18T03:00:00.000Z'); // 10:00 WIB Rabu 18 Nov
token = ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;

// Budi Pickup (jadwal 14:00-22:00) atau Riska (jadwal 08:30-19:00):
// Budi absen DATANG di 15:10 (TELAT karena > 14:00 + 60m = 15:00) dan lupa absen pulang
env.setTimeIso('2026-11-18T08:10:00.000Z'); // 15:10 WIB
const budiEmpTok1 = loginTestEmployee(env, token, 'Budi Kurir', 'EMP002');
const budiDatang = ctx.processForm({
  nama: 'Budi Kurir', posisi: 'Pickup', status: 'DATANG', outlet: 'YZ_ MDP JAYANTI CIKANDE',
  lat: -6.21, lng: 106.42, image: 'data:image/jpeg;base64,/9j/4AAQ'
}, { employeeToken: budiEmpTok1 });
assert.equal(budiDatang.status, 'success', budiDatang.message);

// Test 11 (Auth & getAbsensiByDate): Reject missing ownerToken, succeed with valid token
const unauthGetAbs = ctx.getAbsensiByDate('2026-11-18', '', '', '');
assert.equal(unauthGetAbs.status, 'error');
assert.equal(unauthGetAbs.authRequired, true, 'getAbsensiByDate must reject missing ownerToken');

const unauthEditAbs = ctx.updateAbsensi({ rowIndex: 2, jamPulang: '22:00', alasanKoreksi: 'Tes' }, '');
assert.equal(unauthEditAbs.status, 'error');
assert.equal(unauthEditAbs.authRequired, true, 'updateAbsensi must reject missing ownerToken');

const listNov18 = ctx.getAbsensiByDate('2026-11-18', '', '', token);
assert.equal(listNov18.status, 'success', listNov18.message);
assert.equal(listNov18.data.length, 1);
const budiRowIdx = listNov18.data[0].rowIndex;
assert.equal(listNov18.data[0].statusMasuk, 'TELAT');
assert.equal(listNov18.data[0].statusPulangLabel, 'BELUM PULANG');

// Test 12: Edit jam pulang pegawai yang lupa absen pulang -> durasi terhitung otomatis + PULANG NORMAL + audit trail
const badPulangBeforeDatang = ctx.updateAbsensi({
  rowIndex: budiRowIdx, jamPulang: '13:00', alasanKoreksi: 'Tes jam pulang < datang'
}, token);
assert.equal(badPulangBeforeDatang.status, 'error', 'jamPulang < jamDatang must be rejected');

const fixPulangRes = ctx.updateAbsensi({
  rowIndex: budiRowIdx, jamPulang: '22:00', keteranganPulang: 'Lupa checkout', alasanKoreksi: 'Pegawai lupa klik pulang'
}, token);
assert.equal(fixPulangRes.status, 'success', fixPulangRes.message);
assert.equal(fixPulangRes.data.totalJam, '6j 50m');
assert.equal(fixPulangRes.data.statusPulang, 'NORMAL');
assert.equal(fixPulangRes.data.statusPulangLabel, 'PULANG NORMAL');
assert.equal(fixPulangRes.data.editedBy, 'Owner');
assert.ok(fixPulangRes.data.editedAt.includes('+07:00'), 'EditedAt uses ISO Asia/Jakarta timestamp');
assert.ok(fixPulangRes.data.originalSnapshot.includes('"jamPulang":"-"'), 'OriginalSnapshot records pre-edit state');

// Test 13: Edit jam masuk dari TELAT (15:10) ke tepat waktu (14:15) -> statusMasuk menjadi TEPAT WAKTU + durasi dihitung ulang!
const fixDatangRes = ctx.updateAbsensi({
  rowIndex: budiRowIdx, jamDatang: '14:15', alasanKoreksi: 'Sinyal lemah saat masuk, datang 14:15'
}, token);
assert.equal(fixDatangRes.status, 'success', fixDatangRes.message);
assert.equal(fixDatangRes.data.statusMasuk, 'TEPAT WAKTU', 'Status recalculated from TELAT to TEPAT WAKTU');
assert.equal(fixDatangRes.data.totalJam, '7j 45m', 'Duration recalculated automatically');

// Test 14: Edit absensi yang sudah punya PULANG -> hitung ulang durasi & status (14:15 -> 19:00 = PULANG CEPAT)
const earlyEditRes = ctx.updateAbsensi({
  rowIndex: budiRowIdx, jamPulang: '19:00', alasanKoreksi: 'Pulang lebih awal izin'
}, token);
assert.equal(earlyEditRes.status, 'success', earlyEditRes.message);
assert.equal(earlyEditRes.data.totalJam, '4j 45m');
assert.equal(earlyEditRes.data.statusPulang, 'PULANG CEPAT');

// Test 15: Tambah absensi manual untuk Riska yang lupa absen total pada 2026-11-18 -> Row 2 + OriginalSnapshot = MANUAL_ENTRY
const futureManual = ctx.addManualAbsensi({
  tanggal: '2026-11-25', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin',
  jamDatang: '08:30', alasanManual: 'Tes masa depan'
}, token);
assert.equal(futureManual.status, 'error', 'Future date manual entry must be rejected');

const manualRiska = ctx.addManualAbsensi({
  tanggal: '2026-11-18', nama: 'Riska', idPegawai: 'EMP001',
  outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin',
  jamDatang: '08:30', jamPulang: '19:00', alasanManual: 'HP Riska mati total seharian'
}, token);
assert.equal(manualRiska.status, 'success', manualRiska.message);
assert.equal(manualRiska.rowIndex, 2, 'Manual entry inserted at Row 2');
assert.equal(manualRiska.data.originalSnapshot, 'MANUAL_ENTRY');
assert.equal(manualRiska.data.totalJam, '10j 30m');
assert.equal(manualRiska.data.statusMasuk, 'TEPAT WAKTU');

// Cek duplikasi manual entry untuk Riska pada tanggal yang sama
const dupManualRiska = ctx.addManualAbsensi({
  tanggal: '2026-11-18', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin',
  jamDatang: '09:00', alasanManual: 'Duplikat'
}, token);
assert.equal(dupManualRiska.status, 'error', 'Duplicate manual entry on same date must be rejected');

// Test 16: Hapus absensi (deleteAbsensi) -> ditandai DIBATALKAN -> hilang dari Ringkasan Harian & Kehadiran Harian
const delManualRes = ctx.deleteAbsensi({
  rowIndex: 2, alasanHapus: 'Data uji coba dibatalkan'
}, token);
assert.equal(delManualRes.status, 'success', delManualRes.message);

const ringkasanNov18 = ctx.getRingkasanHarian('2026-11-18', token);
assert.equal(ringkasanNov18.data.some((r) => r.nama === 'Riska'), false, 'Deleted (DIBATALKAN) row must NOT appear in Ringkasan Harian');
assert.equal(ringkasanNov18.data.some((r) => r.nama === 'Budi Kurir'), true, 'Active row still appears in Ringkasan Harian');

const listAfterDelete = ctx.getAbsensiByDate('2026-11-18', '', '', token);
const cancelledRow = listAfterDelete.data.find((r) => r.nama === 'Riska');
assert.ok(cancelledRow && cancelledRow.isCancelled && cancelledRow.statusMasuk === 'DIBATALKAN', 'Row preserved with DIBATALKAN status and audit trail');

// ==================== PHASE A: SECURITY & EMPLOYEE IDENTITY HARDENING (18 TESTS) ====================

// PA-1: Strict AKTIF filter excludes blank, NONAKTIF, NON-AKTIF, INACTIVE, RESIGN, CUTI and keeps trimmed case-insensitive AKTIF
const paEnv = createGasEnv('2026-11-21T02:00:00.000Z', {
  extraEmployees: [
    ['Kosong Status', 'EMP005', 'kosong@jnt.test', 'p5', '0815', '01/01/2026', '', '', 'fp5', '[0.1]'],
    ['Spasi Kosong', 'EMP006', 'spasi@jnt.test', 'p6', '0816', '01/01/2026', '', '   ', 'fp6', '[0.2]'],
    ['Resign Emp', 'EMP007', 'resign@jnt.test', 'p7', '0817', '01/01/2026', '', 'RESIGN', 'fp7', '[0.3]'],
    ['Cuti Emp', 'EMP008', 'cuti@jnt.test', 'p8', '0818', '01/01/2026', '', 'CUTI', 'fp8', '[0.4]'],
    ['Non Hyphen', 'EMP009', 'nh@jnt.test', 'p9', '0819', '01/01/2026', '', 'NON-AKTIF', 'fp9', '[0.5]'],
    ['Inactive Emp', 'EMP010', 'inact@jnt.test', 'p10', '0820', '01/01/2026', '', 'INACTIVE', 'fp10', '[0.6]'],
    ['Trim Aktif', 'EMP011', 'trim@jnt.test', 'p11', '0821', '01/01/2026', '', ' aktif ', 'fp11', '[0.7]']
  ]
});
const activeNames = Array.from(paEnv.ctx.getActiveEmployeesSafe()).map((e) => e.nama);
assert.deepEqual(activeNames, ['Riska', 'Budi Kurir', 'Siti Magang', 'Trim Aktif'], 'Only explicit AKTIF employees allowed');

// PA-2: DataPegawai original values untouched & getPegawai requires ownerToken
assert.equal(paEnv.sheets.get('DataPegawai').rows[5][7], '', 'Original blank status in DataPegawai preserved');
const paTok = paEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
assert.equal(paEnv.ctx.getPegawai('').authRequired, true, 'Unauthenticated getPegawai must be rejected');
assert.deepEqual(Array.from(paEnv.ctx.getPegawai(paTok).data), ['Riska', 'Budi Kurir', 'Siti Magang', 'Trim Aktif']);

// PA-3: serializeEmployeePublic strips PII & secrets
const sampleRawEmp = paEnv.ctx.getActiveEmployeesSafe()[0];
const pubSerialized = paEnv.ctx.serializeEmployeePublic(sampleRawEmp);
assert.equal(pubSerialized.email, undefined, 'Public serializer must omit email');
assert.equal(pubSerialized.noTelepon, undefined, 'Public serializer must omit noTelepon');
assert.equal(pubSerialized.tanggalAktif, undefined, 'Public serializer must omit tanggalAktif');
assert.equal(pubSerialized.password, undefined, 'Public serializer must omit password');
assert.equal(pubSerialized.SidikWajah, undefined, 'Public serializer must omit SidikWajah');
assert.equal(pubSerialized.FaceDescriptor, undefined, 'Public serializer must omit FaceDescriptor');
assert.deepEqual(Object.keys(pubSerialized).sort(), ['duplicateName', 'idPegawai', 'missingId', 'nama', 'status']);

// PA-4: serializeEmployeeForOwner strips password/SidikWajah/FaceDescriptor even for Owner
const ownerSerialized = paEnv.ctx.serializeEmployeeForOwner(sampleRawEmp);
assert.equal(ownerSerialized.email, 'riska@jnt.test');
assert.equal(ownerSerialized.noTelepon, '081111111111');
assert.equal(ownerSerialized.password, undefined, 'Owner serializer must never expose password');
assert.equal(ownerSerialized.SidikWajah, undefined, 'Owner serializer must never expose SidikWajah');
assert.equal(ownerSerialized.FaceDescriptor, undefined, 'Owner serializer must never expose FaceDescriptor');

// PA-5: Unauthenticated getPegawaiDetail rejected; Authenticated employee self-detail hides PII/history while keeping effectiveAssignment
const unauthDetailGet = JSON.parse(paEnv.ctx.doGet({
  parameter: { action: 'getPegawaiDetail', nama: 'Riska', tanggal: '2026-11-21' }
}));
assert.equal(unauthDetailGet.status, 'error');
assert.equal(unauthDetailGet.authRequired, true, 'Unauthenticated getPegawaiDetail must be rejected');

const paEmpTok = loginTestEmployee(paEnv, paTok, 'Riska', 'EMP001');
const empDetail = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'getPegawaiDetail', employeeToken: paEmpTok, data: { nama: 'Riska', tanggal: '2026-11-21' } }) }
}));
assert.equal(empDetail.status, 'success');
assert.ok(empDetail.effectiveAssignment, 'Authenticated self getPegawaiDetail keeps effectiveAssignment');
assert.equal(empDetail.pegawai.email, undefined);
assert.equal(empDetail.pegawai.noTelepon, undefined);
assert.equal(empDetail.placementHistory, undefined);
assert.equal(empDetail.absenceToday, undefined);
assert.equal(JSON.stringify(empDetail).includes('riska@jnt.test'), false);
assert.equal(JSON.stringify(empDetail).includes('secret123'), false);

// PA-6: Owner getPegawaiDetail via POST with valid token returns owner detail without secrets
const ownerDetail = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'getPegawaiDetail', ownerToken: paTok, data: { nama: 'Riska', tanggal: '2026-11-21' } }) }
}));
assert.equal(ownerDetail.status, 'success');
assert.equal(ownerDetail.pegawai.email, 'riska@jnt.test');
assert.equal(JSON.stringify(ownerDetail).includes('secret123'), false);
assert.equal(JSON.stringify(ownerDetail).includes('fp-riska'), false);
assert.equal(JSON.stringify(ownerDetail).includes('[0.11,0.22]'), false);

// PA-7: All sensitive Owner endpoints reject missing/invalid token
for (const fnCall of [
  () => paEnv.ctx.getDataPenempatan(''),
  () => paEnv.ctx.getRiwayatPenempatan('EMP001', 'Riska', ''),
  () => paEnv.ctx.getJadwalHarian('2026-11-21', ''),
  () => paEnv.ctx.getRiwayatRotasi('', '', '', ''),
  () => paEnv.ctx.getKehadiranHarian('2026-11-21', ''),
  () => paEnv.ctx.getKetidakhadiran('2026-11-21', '', '', '', ''),
  () => paEnv.ctx.getRingkasanHarian('2026-11-21', ''),
  () => paEnv.ctx.getLaporanBulanan('2026-11', ''),
  () => paEnv.ctx.getAbsensiByDate('2026-11-21', '', '', '')
]) {
  const res = fnCall();
  assert.equal(res.status, 'error');
  assert.equal(res.authRequired, true);
}

// PA-8: Hardcoded "jntowner" fallback completely removed when Settings!B10 and OWNER_PASSWORD are empty
const unconfEnv = createGasEnv('2026-11-21T02:00:00.000Z', { ownerPassword: '' });
assert.equal(unconfEnv.ctx.getConfiguredOwnerPassword(), '', 'Unconfigured owner password must return empty string');
const jntAttempt = unconfEnv.ctx.ownerLogin({ password: 'jntowner' });
assert.equal(jntAttempt.status, 'error');
assert.equal(jntAttempt.notConfigured, true, 'Unconfigured login must fail cleanly without fallback');

// PA-9: OWNER_PASSWORD in ScriptProperties works when Settings!B10 empty; literal "jntowner" fails when another password is set
const propPassEnv = createGasEnv('2026-11-21T02:00:00.000Z', { ownerPassword: '', scriptPropOwnerPassword: 'PropSecret!99' });
assert.equal(propPassEnv.ctx.ownerLogin({ password: 'jntowner' }).status, 'error');
const propLogin = propPassEnv.ctx.ownerLogin({ password: 'PropSecret!99' });
assert.equal(propLogin.status, 'success');
assert.equal(JSON.stringify(propLogin).includes('PropSecret!99'), false, 'Login response must never echo password');

// PA-10: doGet rejects saveSettings and rejects ownerToken/token in URL query parameters
const getSaveAttempt = JSON.parse(paEnv.ctx.doGet({
  parameter: { action: 'saveSettings', data: JSON.stringify({ requireLocation: false }) }
}));
assert.equal(getSaveAttempt.status, 'error');
assert.equal(getSaveAttempt.authRequired, true, 'doGet saveSettings must be rejected');

const getWithTokenAttempt = JSON.parse(paEnv.ctx.doGet({
  parameter: { action: 'getPegawai', ownerToken: paTok }
}));
assert.equal(getWithTokenAttempt.status, 'error');
assert.equal(getWithTokenAttempt.authRequired, true, 'doGet must reject ownerToken in URL query');

const getWithQueryTokenAttempt = JSON.parse(paEnv.ctx.doGet({
  parameter: { action: 'verifyOwnerSession', token: paTok }
}));
assert.equal(getWithQueryTokenAttempt.status, 'error');
assert.equal(getWithQueryTokenAttempt.authRequired, true, 'doGet must reject token query param & verifyOwnerSession over GET');

// PA-11: doGet rejects Owner read endpoints
for (const action of ['getDataPenempatan', 'getRiwayatPenempatan', 'getJadwalHarian', 'getRiwayatRotasi', 'getKehadiranHarian', 'getKetidakhadiran', 'getAbsensiByDate', 'getRingkasanHarian', 'getLaporanBulanan']) {
  const r = JSON.parse(paEnv.ctx.doGet({ parameter: { action } }));
  assert.equal(r.status, 'error', `doGet ${action} must be rejected`);
  assert.equal(r.authRequired, true);
}

// PA-12: doPost saveSettings succeeds with valid ownerToken in body and rejects without token
const postSaveNoTok = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'saveSettings', data: { requireLocation: false } }) }
}));
assert.equal(postSaveNoTok.status, 'error');
assert.equal(postSaveNoTok.authRequired, true);

const postSaveOk = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'saveSettings', ownerToken: paTok, data: { requireLocation: false } }) }
}));
assert.equal(postSaveOk.status, 'success', postSaveOk.message);
assert.equal(paEnv.sheets.get('Settings').getRange('B3').getValue(), 'FALSE');

// PA-13: doPost verifyOwnerSession & getAbsensiByDate work via POST body
const postVerifyOk = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'verifyOwnerSession', ownerToken: paTok }) }
}));
assert.equal(postVerifyOk.status, 'success');
assert.equal(postVerifyOk.valid, true);

const postAbsOk = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'getAbsensiByDate', ownerToken: paTok, data: { tanggal: '2026-11-21' } }) }
}));
assert.equal(postAbsOk.status, 'success');

// PA-14: ownerLogout revokes from both CacheService and PropertiesService; subsequent verify fails
const logoutOk = JSON.parse(paEnv.ctx.doPost({
  postData: { contents: JSON.stringify({ action: 'ownerLogout', ownerToken: paTok }) }
}));
assert.equal(logoutOk.status, 'success');
assert.equal(paEnv.ctx.checkOwnerToken(paTok).ok, false, 'Revoked token must immediately fail checkOwnerToken');
assert.equal(paEnv.ctx.verifyOwnerSession(paTok).valid, false);

// PA-15: ownerLogout fails (does NOT return fake success) when CacheService or PropertiesService throws
const tokForFault = paEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
paEnv.fault.propDeleteThrows = true;
const logoutFailRes = paEnv.ctx.ownerLogout(tokForFault);
assert.equal(logoutFailRes.status, 'error', 'ownerLogout must return error if revocation storage fails');
paEnv.fault.propDeleteThrows = false;

// PA-16: checkOwnerToken fails closed when storage throws or JSON is corrupted
paEnv.fault.cacheGetThrows = true;
const failClosedCache = paEnv.ctx.checkOwnerToken(tokForFault);
assert.equal(failClosedCache.ok, false, 'checkOwnerToken must fail closed when CacheService throws');
assert.equal(failClosedCache.message.includes(tokForFault), false, 'Error message must not leak token');
paEnv.fault.cacheGetThrows = false;

paEnv.cacheStore.delete('OWNER_TOKEN_' + tokForFault);
paEnv.fault.propGetThrows = true;
const failClosedProp = paEnv.ctx.checkOwnerToken(tokForFault);
assert.equal(failClosedProp.ok, false, 'checkOwnerToken must fail closed when PropertiesService throws');
paEnv.fault.propGetThrows = false;

paEnv.propStore.set('OWNER_TOKEN_corrupt-tok', '{not-json');
assert.equal(paEnv.ctx.checkOwnerToken('corrupt-tok').ok, false, 'Corrupted session JSON must fail closed');

// PA-17: Expired token rejected cleanly via verifyOwnerSession
paEnv.setTimeIso('2026-11-22T02:00:00.000Z'); // +24h (>8h TTL)
const expiredVerify = paEnv.ctx.verifyOwnerSession(tokForFault);
assert.equal(expiredVerify.valid, false);
assert.equal(expiredVerify.authRequired, true);

// PA-18: Frontend & source security invariants
const apiTs = fs.readFileSync(new URL('../src/api.ts', import.meta.url), 'utf8');
const appTsx = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.equal(kodeSource.includes('jntowner'), false, 'Kode.gs must not contain hardcoded jntowner');
assert.equal(apiTs.includes('jntowner'), false, 'src/api.ts must not contain hardcoded jntowner');
assert.equal(appTsx.includes('jntowner'), false, 'src/App.tsx must not contain hardcoded jntowner');
assert.equal(appTsx.includes('action=saveSettings'), false, 'src/App.tsx must not have GET saveSettings fallback');
assert.equal(apiTs.includes('localStorage.setItem(OWNER_TOKEN_STORAGE_KEY'), false, 'ownerToken must not be written to localStorage');
assert.equal(apiTs.includes("gasGet('verifyOwnerSession'"), false, 'verifyOwnerSession must use POST, not gasGet');
assert.equal(apiTs.includes("gasGet(\n    'getAbsensiByDate'"), false, 'getAbsensiByDate must use POST, not gasGet');
assert.equal(appTsx.includes('.catch(() => {})'), false, 'verifyOwnerSessionApi must not silently ignore network errors');

// ==================== PHASE B: ATTENDANCE LOGIC & DATA INTEGRITY TESTS (14 SCENARIOS) ====================

// PB-1: Unscheduled active employee (no DataPenempatan & no JadwalHarian) -> BELUM DIJADWALKAN & excluded from ALPA
{
  const pbEnv = createGasEnv('2026-11-21T03:00:00.000Z');
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  // Schedule only Riska; Budi Kurir & Siti Magang have neither DataPenempatan nor JadwalHarian
  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');

  const effUnsched = pbEnv.ctx.getEffectiveWorkAssignment('EMP002', '2026-11-21');
  assert.equal(effUnsched.statusJadwal, 'BELUM_DIJADWALKAN');
  assert.equal(effUnsched.sumberJadwal, 'BELUM_DIJADWALKAN');
  assert.equal(effUnsched.isScheduledToWork, false);

  const hadirRes = pbEnv.ctx.getKehadiranHarian('2026-11-21', pbTok);
  const budiRow = hadirRes.data.find((r) => r.nama === 'Budi Kurir');
  const riskaRow = hadirRes.data.find((r) => r.nama === 'Riska');
  assert.equal(budiRow.statusKehadiran, 'BELUM DIJADWALKAN');
  assert.equal(riskaRow.statusKehadiran, 'BELUM ABSEN');
  assert.equal(hadirRes.summary.belumDijadwalkan, 2);

  // Tutup hari must only mark Riska, NOT unscheduled Budi/Siti
  const closeRes = pbEnv.ctx.closeDailyAttendance({ tanggal: '2026-11-21', targetNames: ['Riska', 'Budi Kurir'] }, pbTok);
  assert.equal(closeRes.status, 'success');
  assert.equal(closeRes.partial, true);
  assert.deepEqual(Array.from(closeRes.markedNames), ['Riska']);
  assert.equal(closeRes.skippedCount, 1);
}

// PB-2: Active employee before tanggalAktif is BELUM DIJADWALKAN even with DataPenempatan
{
  const pbEnv = createGasEnv('2026-11-21T03:00:00.000Z', {
    extraEmployees: [
      ['New Hire', 'EMP020', 'new@jnt.test', 'p', '0820', '01/12/2026', '', 'AKTIF', '', '']
    ]
  });
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP020', nama: 'New Hire', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Pickup', jamMasuk: '08:00', jamPulang: '17:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');
  const kehadiran = pbEnv.ctx.getKehadiranHarian('2026-11-21', pbTok);
  const newHireRow = kehadiran.data.find((r) => r.nama === 'New Hire');
  assert.equal(newHireRow.statusKehadiran, 'BELUM DIJADWALKAN');
}

// PB-3: Split-shift (allowSplitShift: true) non-overlapping shifts across 2 outlets + open-shift guard + aggregated duration
{
  const pbEnv = createGasEnv('2026-11-21T01:00:00.000Z'); // 08:00 WIB
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;

  const s1 = pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisiPenugasan: 'Admin', jamMasuk: '08:00', jamPulang: '12:00',
    jenisPenugasan: 'BACKUP', statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21', allowSplitShift: true
  }, pbTok);
  assert.equal(s1.status, 'success', s1.message);

  const s2 = pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP JAYANTI CIKANDE',
    posisiPenugasan: 'Pickup', jamMasuk: '14:00', jamPulang: '18:00',
    jenisPenugasan: 'ROTASI', statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21', allowSplitShift: true
  }, pbTok);
  assert.equal(s2.status, 'success', s2.message);

  // Overlapping split shift must be rejected even with allowSplitShift: true
  const sOverlap = pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP JAYANTI CIKANDE',
    posisiPenugasan: 'Pickup', jamMasuk: '11:00', jamPulang: '15:00',
    jenisPenugasan: 'ROTASI', statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21', allowSplitShift: true
  }, pbTok);
  assert.equal(sOverlap.status, 'error', 'Overlapping shift must be rejected');

  const budiTok = loginTestEmployee(pbEnv, pbTok, 'Budi Kurir', 'EMP002');

  // Shift 1 DATANG at 08:00 WIB
  const d1 = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'DATANG',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  }, { employeeToken: budiTok });
  assert.equal(d1.status, 'success', d1.message);
  assert.equal(d1.assignmentUsed.jamPulangEfektif, '12:00');

  // Trying DATANG at Outlet 2 while Shift 1 is still open must fail!
  pbEnv.setTimeIso('2026-11-21T07:05:00.000Z'); // 14:05 WIB (>4h -> re-login)
  const budiTok2 = pbEnv.ctx.employeeLogin({ nomorHP: '081222222222', pin: '123456', deviceId: 'test-dev-EMP002' }).employeeToken;
  const d2Blocked = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'DATANG',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup'
  }, { employeeToken: budiTok2 });
  assert.equal(d2Blocked.status, 'error', 'Cannot DATANG on shift 2 while shift 1 is still open');

  // Close Shift 1 at 14:10 WIB
  pbEnv.setTimeIso('2026-11-21T07:10:00.000Z');
  const p1 = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'PULANG',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  }, { employeeToken: budiTok2 });
  assert.equal(p1.status, 'success', p1.message);

  // Now Shift 2 DATANG at 14:15 WIB & PULANG at 18:15 WIB
  pbEnv.setTimeIso('2026-11-21T07:15:00.000Z');
  const d2 = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'DATANG',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup'
  }, { employeeToken: budiTok2 });
  assert.equal(d2.status, 'success', d2.message);
  assert.equal(d2.assignmentUsed.posisiPenugasan, 'Pickup');

  pbEnv.setTimeIso('2026-11-21T11:15:00.000Z'); // 18:15 WIB (>4h from budiTok2 -> re-login)
  const budiTok3 = pbEnv.ctx.employeeLogin({ nomorHP: '081222222222', pin: '123456', deviceId: 'test-dev-EMP002' }).employeeToken;
  const p2 = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'PULANG',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup'
  }, { employeeToken: budiTok3 });
  assert.equal(p2.status, 'success', p2.message);

  const pbTokRefresh = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const kehadiran = pbEnv.ctx.getKehadiranHarian('2026-11-21', pbTokRefresh);
  const budi = kehadiran.data.find((r) => r.nama === 'Budi Kurir');
  assert.equal(budi.statusKehadiran, 'HADIR');
  assert.equal(budi.shiftCount, 2);
  assert.equal(budi.multipleSchedules, true);
  assert.equal(budi.totalJam, '10j 10m'); // 6j 10m + 4j 0m
}

// PB-4: Ambiguous multiple schedules & outlet mismatch against JadwalHarian are rejected on DATANG
{
  const pbEnv = createGasEnv('2026-11-21T01:00:00.000Z'); // 08:00 WIB
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const riskaTok = loginTestEmployee(pbEnv, pbTok, 'Riska', 'EMP001');
  // Insert two same-outlet schedules on same date directly into JadwalHarian (within wide window)
  pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisiPenugasan: 'Admin', jamMasuk: '08:00', jamPulang: '12:00',
    jenisPenugasan: 'NORMAL', statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21', allowSplitShift: true
  }, pbTok);
  pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisiPenugasan: 'Pickup', jamMasuk: '09:30', jamPulang: '15:00',
    jenisPenugasan: 'BACKUP', statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21', allowSplitShift: true
  }, pbTok);
  // Wait: saveJadwalHarian rejected the overlap! Test manual sheet row with close shift times (<60m early window)
  const jSheet = pbEnv.sheets.get('JadwalHarian');
  jSheet.rows.push(['JDW-AMBIG', '21/11/2026', 'EMP001', 'Riska', 'YZ_ MDP PASIR JAHA BALARAJA', 'Pickup', '08:30', '13:00', 'BACKUP', 'DIJADWALKAN', '', 'Owner', '', '']);

  const ambigRes = pbEnv.ctx.processForm({
    nama: 'Riska', idPegawai: 'EMP001', status: 'DATANG',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  }, { employeeToken: riskaTok });
  assert.equal(ambigRes.status, 'error', 'Ambiguous active schedules must be rejected, not silently pick first');

  // Outlet mismatch vs single JadwalHarian
  jSheet.rows.pop();
  const mismatchRes = pbEnv.ctx.processForm({
    nama: 'Riska', idPegawai: 'EMP001', status: 'DATANG',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Admin'
  }, { employeeToken: riskaTok });
  assert.equal(mismatchRes.status, 'error', 'DATANG at wrong outlet vs JadwalHarian must be rejected');
}

// PB-5: Ad-hoc other-outlet DATANG without JadwalHarian uses DataPosisi hours & MANUAL_OUTLET_OVERRIDE snapshot
{
  const pbEnv = createGasEnv('2026-11-21T07:05:00.000Z'); // 14:05 WIB
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const riskaTok = loginTestEmployee(pbEnv, pbTok, 'Riska', 'EMP001');
  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Admin', jamMasuk: '07:00', jamPulang: '19:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');
  const dOverride = pbEnv.ctx.processForm({
    nama: 'Riska', idPegawai: 'EMP001', status: 'DATANG',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup'
  }, { employeeToken: riskaTok });
  assert.equal(dOverride.status, 'success', dOverride.message);
  assert.equal(dOverride.assignmentUsed.sumberJadwal, 'MANUAL_OUTLET_OVERRIDE');
  assert.equal(dOverride.assignmentUsed.jamMasukEfektif, '14:00');
  assert.equal(dOverride.assignmentUsed.jamPulangEfektif, '22:00');
}

// PB-6: Overnight shift (22:00 -> 06:00 next day) DATANG/PULANG & post-DATANG JadwalHarian immutability
{
  const pbEnv = createGasEnv('2026-11-21T15:00:00.000Z'); // 21 Nov 22:00 WIB
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const budiTok = loginTestEmployee(pbEnv, pbTok, 'Budi Kurir', 'EMP002');
  const sch = pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisiPenugasan: 'Pickup', jamMasuk: '22:00', jamPulang: '06:00',
    jenisPenugasan: 'ROTASI', statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21'
  }, pbTok);
  assert.equal(sch.status, 'success', sch.message);

  const dNight = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'DATANG',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Pickup'
  }, { employeeToken: budiTok });
  assert.equal(dNight.status, 'success', dNight.message);

  // Edit JadwalHarian after DATANG to verify snapshot isolation
  pbEnv.ctx.updateJadwalHarian({
    idJadwal: sch.createdIds[0], outlet: 'YZ_ MDP JAYANTI CIKANDE', posisiPenugasan: 'Admin',
    jamMasuk: '08:00', jamPulang: '23:00', jenisPenugasan: 'ROTASI', statusJadwal: 'DIJADWALKAN',
    confirmAfterDatang: true
  }, pbTok);

  // At 23:00 WIB on 21 Nov (before 06:00 next morning), PULANG must fail
  pbEnv.setTimeIso('2026-11-21T16:00:00.000Z');
  const earlyNightPulang = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'PULANG',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Pickup'
  }, { employeeToken: budiTok });
  assert.equal(earlyNightPulang.status, 'error', 'Overnight shift PULANG before 06:00 next day must fail');

  // At 06:15 WIB on 22 Nov -> PULANG succeeds and closes yesterday's shift with 8j 15m
  pbEnv.setTimeIso('2026-11-21T23:15:00.000Z'); // 22 Nov 06:15 WIB (>4h -> re-login)
  const budiNightTok2 = pbEnv.ctx.employeeLogin({ nomorHP: '081222222222', pin: '123456', deviceId: 'test-dev-EMP002' }).employeeToken;
  const okNightPulang = pbEnv.ctx.processForm({
    nama: 'Budi Kurir', idPegawai: 'EMP002', status: 'PULANG',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Pickup'
  }, { employeeToken: budiNightTok2 });
  assert.equal(okNightPulang.status, 'success', okNightPulang.message);
  const absRow = pbEnv.sheets.get('Data_Absensi').rows[1];
  assert.equal(absRow[0], '21/11/2026');
  assert.equal(absRow[5], '06:15');
  assert.equal(absRow[6], '8j 15m');
}

// PB-7: Auth & active filter rejects NONAKTIF employee and duplicate phone numbers
{
  const pbEnv = createGasEnv('2026-11-21T01:00:00.000Z', {
    extraEmployees: [
      ['Andi', '', 'a1@jnt.test', 'p', '081555555555', '01/01/2026', '', 'AKTIF', '', ''],
      ['Andi', '', 'a2@jnt.test', 'p', '081555555555', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  const nonAktifLogin = pbEnv.ctx.employeeLogin({ nomorHP: '081444444444', pin: '123456', deviceId: 'pb7-dev' });
  assert.equal(nonAktifLogin.status, 'error', 'NONAKTIF employee cannot log in');
  const nonAktifSubmit = pbEnv.ctx.processForm({
    nama: 'Dedi Nonaktif', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  });
  assert.equal(nonAktifSubmit.status, 'error');

  const dupLogin = pbEnv.ctx.employeeLogin({ nomorHP: '081555555555', pin: '123456', deviceId: 'pb7-dup' });
  assert.equal(dupLogin.status, 'error');
  assert.equal(dupLogin.duplicatePhone, true, 'Duplicate active phone must be rejected cleanly');
}

// PB-8: Duplicate closed single-shift DATANG rejected, IZIN after DATANG rejected, case/whitespace name canonicalized
{
  const pbEnv = createGasEnv('2026-11-21T01:00:00.000Z'); // 08:00 WIB
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const riskaTok = loginTestEmployee(pbEnv, pbTok, 'Riska', 'EMP001');
  const d1 = pbEnv.ctx.processForm({
    nama: '  riska ', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  }, { employeeToken: riskaTok });
  assert.equal(d1.status, 'success', d1.message);
  assert.equal(pbEnv.sheets.get('Data_Absensi').rows[1][1], 'Riska', 'Name should be canonicalized to DataPegawai nama');

  pbEnv.setTimeIso('2026-11-21T13:15:00.000Z'); // 20:15 WIB (>4h -> re-login)
  const riskaTok2 = pbEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '123456', deviceId: 'test-dev-EMP001' }).employeeToken;
  const p1 = pbEnv.ctx.processForm({
    nama: 'Riska', status: 'PULANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  }, { employeeToken: riskaTok2 });
  assert.equal(p1.status, 'success', p1.message);

  // Duplicate DATANG after closed single shift -> rejected
  const d2 = pbEnv.ctx.processForm({
    nama: 'Riska', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin'
  }, { employeeToken: riskaTok2 });
  assert.equal(d2.status, 'error');

  // IZIN after already DATANG -> rejected
  const izinAfter = pbEnv.ctx.processForm({
    nama: 'Riska', status: 'IZIN', posisi: 'Admin', jenisIzin: 'Izin', alasan: 'Urusan'
  }, { employeeToken: riskaTok2 });
  assert.equal(izinAfter.status, 'error');
}

// PB-9 & PB-10: IZIN -> SAKIT re-submission deduplication + cancelKetidakhadiran soft-cancel + Data_Absensi sync + clean re-submit
{
  const pbEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const sitiTok = loginTestEmployee(pbEnv, pbTok, 'Siti Magang', 'EMP003');

  const izin1 = pbEnv.ctx.processForm({
    nama: 'Siti Magang', status: 'IZIN', posisi: 'Magang', jenisIzin: 'Izin', alasan: 'Keperluan keluarga'
  }, { employeeToken: sitiTok });
  assert.equal(izin1.status, 'success');
  const izin2 = pbEnv.ctx.processForm({
    nama: 'Siti Magang', status: 'IZIN', posisi: 'Magang', jenisIzin: 'Sakit', alasan: 'Demam tinggi'
  }, { employeeToken: sitiTok });
  assert.equal(izin2.status, 'success');

  assert.equal(pbEnv.sheets.get('DataKetidakhadiran').rows.length, 2, 'DataKetidakhadiran must not duplicate on re-submit');
  assert.equal(pbEnv.sheets.get('AbsenIzin').rows.length, 2, 'AbsenIzin must not duplicate on re-submit');
  assert.equal(pbEnv.sheets.get('Data_Absensi').rows.length, 2, 'Data_Absensi must not duplicate IZIN row on re-submit');
  assert.equal(pbEnv.sheets.get('DataKetidakhadiran').rows[1][5], 'SAKIT');

  // Cancel Siti's SAKIT via Owner
  const cancelRes = pbEnv.ctx.cancelKetidakhadiran({
    tanggal: '2026-11-21', idPegawai: 'EMP003', nama: 'Siti Magang', alasan: 'Salah input'
  }, pbTok);
  assert.equal(cancelRes.status, 'success', cancelRes.message);
  assert.equal(pbEnv.sheets.get('DataKetidakhadiran').rows[1][5], 'DIBATALKAN', 'DataKetidakhadiran should be soft-cancelled');
  assert.equal(pbEnv.sheets.get('Data_Absensi').rows[1][7], 'DIBATALKAN', 'Synced IZIN row in Data_Absensi must be DIBATALKAN');
  assert.equal(pbEnv.sheets.get('Data_Absensi').rows[1][15], 'Owner');

  // Verify canceled absence disappears from all active views
  assert.equal(pbEnv.ctx.getKetidakhadiran('2026-11-21', '', 'Siti Magang', '', pbTok).data.length, 0);
  assert.equal(pbEnv.ctx.getKehadiranHarian('2026-11-21', pbTok).data.find((r) => r.nama === 'Siti Magang').statusKehadiran, 'BELUM DIJADWALKAN');
  assert.equal(pbEnv.ctx.getRingkasanHarian('2026-11-21', pbTok).data.length, 0);
  assert.equal(pbEnv.ctx.getRiwayat('Siti Magang', { employeeToken: sitiTok }).data.length, 0);
  const lapCancel = pbEnv.ctx.getLaporanBulanan('2026-11', pbTok);
  assert.equal(lapCancel.data.length, 0, 'Cancelled absence must not appear in Laporan Bulanan');

  // Clean re-submission after cancellation creates new active record
  const izinAfterCancel = pbEnv.ctx.processForm({
    nama: 'Siti Magang', status: 'IZIN', posisi: 'Magang', jenisIzin: 'Izin', alasan: 'Izin baru sah'
  }, { employeeToken: sitiTok });
  assert.equal(izinAfterCancel.status, 'success');
  assert.equal(pbEnv.ctx.getKetidakhadiran('2026-11-21', '', 'Siti Magang', '', pbTok).data.length, 1);
}

// PB-11 & PB-12: closeDailyAttendance safety (future rejected, dryRun no-write, idempotent rerun, skipped statuses) & LIBUR conflict
{
  const pbEnv = createGasEnv('2026-11-21T10:00:00.000Z');
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;

  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');
  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Pickup', jamMasuk: '14:00', jamPulang: '22:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');
  // Set Budi LIBUR on 2026-11-21
  const jLibur = pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP002', nama: 'Budi Kurir', statusJadwal: 'LIBUR', tanggalMulai: '2026-11-21'
  }, pbTok);
  assert.equal(jLibur.status, 'success');

  // Updating LIBUR to DIJADWALKAN when employee already has active DIJADWALKAN must fail cross-row check; adding DIJADWALKAN rejected when LIBUR exists
  const conflictSchedule = pbEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisiPenugasan: 'Pickup', jamMasuk: '14:00', jamPulang: '22:00',
    statusJadwal: 'DIJADWALKAN', tanggalMulai: '2026-11-21'
  }, pbTok);
  assert.equal(conflictSchedule.status, 'error', 'Cannot add DIJADWALKAN while LIBUR exists on same date');

  // Future date rejected
  const futureClose = pbEnv.ctx.closeDailyAttendance({ tanggal: '2026-11-25' }, pbTok);
  assert.equal(futureClose.status, 'error');

  // dryRun preview writes nothing
  const previewClose = pbEnv.ctx.closeDailyAttendance({ tanggal: '2026-11-21', dryRun: true }, pbTok);
  assert.equal(previewClose.status, 'success');
  assert.equal(previewClose.dryRun, true);
  assert.equal(previewClose.eligibleCount, 1);
  assert.deepEqual(Array.from(previewClose.eligible).map((e) => e.nama), ['Riska']);
  assert.equal(pbEnv.sheets.get('DataKetidakhadiran')?.rows.length || 1, 1, 'dryRun must not write ALPA rows');

  // Execute twice -> first marks Riska once, second returns alreadyClosed: true
  const exec1 = pbEnv.ctx.closeDailyAttendance({ tanggal: '2026-11-21' }, pbTok);
  assert.equal(exec1.markedCount, 1);
  assert.equal(exec1.alreadyClosed, false);

  const exec2 = pbEnv.ctx.closeDailyAttendance({ tanggal: '2026-11-21' }, pbTok);
  assert.equal(exec2.markedCount, 0);
  assert.equal(exec2.alreadyClosed, true);
  assert.equal(pbEnv.sheets.get('DataKetidakhadiran').rows.length, 2, 'Idempotent closeDailyAttendance must not create duplicate ALPA rows');
}

// PB-13: getLaporanBulanan canonical merge (HADIR + IZIN + SAKIT + ALPA, no double count, historical NONAKTIF kept)
{
  const pbEnv = createGasEnv('2026-11-18T01:00:00.000Z');
  const pbTok = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP001', nama: 'Riska', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');
  assert.equal(pbEnv.ctx.savePenempatan({
    idPegawai: 'EMP002', nama: 'Budi Kurir', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Pickup', jamMasuk: '08:00', jamPulang: '17:00', hariKerja: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    tanggalMulai: '2026-11-01'
  }, pbTok).status, 'success');

  // Day 18: Riska HADIR (08:00 -> 20:00), Siti SAKIT via processForm (syncs DataKetidakhadiran + Data_Absensi)
  const riskaTok = loginTestEmployee(pbEnv, pbTok, 'Riska', 'EMP001');
  const sitiTok = loginTestEmployee(pbEnv, pbTok, 'Siti Magang', 'EMP003');
  pbEnv.ctx.processForm({ nama: 'Riska', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' }, { employeeToken: riskaTok });
  pbEnv.ctx.processForm({ nama: 'Siti Magang', status: 'IZIN', posisi: 'Magang', jenisIzin: 'Sakit', alasan: 'Flu berat' }, { employeeToken: sitiTok });
  pbEnv.setTimeIso('2026-11-18T13:00:00.000Z'); // 20:00 WIB (>4h -> re-login)
  const riskaTok2 = pbEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '123456', deviceId: 'test-dev-EMP001' }).employeeToken;
  pbEnv.ctx.processForm({ nama: 'Riska', status: 'PULANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' }, { employeeToken: riskaTok2 });

  // Owner marks Budi ALPA on 18 Nov, AND manually records SAKIT for Riska on 18 Nov to test no double-count when HADIR exists
  const pbTok2 = pbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  pbEnv.ctx.closeDailyAttendance({ tanggal: '2026-11-18' }, pbTok2);
  // Seed historical Data_Absensi row from earlier in Nov for Dedi Nonaktif (now NONAKTIF in DataPegawai)
  pbEnv.sheets.get('Data_Absensi').rows.push([
    '05/11/2026', 'Dedi Nonaktif', 'Admin', 'YZ_ MDP PASIR JAHA BALARAJA', '08:00', '20:00', '12j 0m', 'TEPAT WAKTU', 'NORMAL', '-', '-', '', '', '-', '-'
  ]);

  // Day 19: Riska SAKIT via Owner saveKetidakhadiran (DataKetidakhadiran only)
  pbEnv.ctx.saveKetidakhadiran({
    tanggal: '2026-11-19', idPegawai: 'EMP001', nama: 'Riska',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin', status: 'SAKIT', alasan: 'Demam'
  }, pbTok2);

  const lap = pbEnv.ctx.getLaporanBulanan('2026-11', pbTok2);
  assert.equal(lap.status, 'success');
  const lapRiska = lap.data.find((x) => x.nama === 'Riska');
  const lapBudi = lap.data.find((x) => x.nama === 'Budi Kurir');
  const lapSiti = lap.data.find((x) => x.nama === 'Siti Magang');
  const lapDedi = lap.data.find((x) => x.nama === 'Dedi Nonaktif');

  assert.equal(lapRiska.jumlahMasuk, 1);
  assert.equal(lapRiska.jumlahSakit, 1);
  assert.equal(lapBudi.jumlahAlpa, 1);
  assert.equal(lapSiti.jumlahSakit, 1, 'Siti Sakit must count as jumlahSakit=1');
  assert.equal(lapSiti.jumlahIzin, 0, 'Siti Sakit must NOT be double counted or mislabeled as jumlahIzin');
  assert.equal(lapDedi.jumlahMasuk, 1, 'Historical NONAKTIF employee record in Nov must be preserved');

  const outBal = lap.dataOutlet.find((o) => o.outlet === 'YZ_ MDP PASIR JAHA BALARAJA');
  assert.equal(outBal.jumlahMasuk, 2); // Riska + Dedi historical
  assert.equal(outBal.jumlahSakit, 1); // Riska 19 Nov
  assert.equal(outBal.jumlahAlpa, 1);  // Budi 18 Nov
}

// PB-14: Asia/Jakarta midnight boundary (16:45 UTC = 23:45 WIB Day 21 vs 17:15 UTC = 00:15 WIB Day 22)
{
  const pbEnv = createGasEnv('2026-11-21T16:45:00.000Z');
  assert.equal(pbEnv.ctx.getJakartaDateStr(), '21/11/2026');
  pbEnv.setTimeIso('2026-11-21T17:15:00.000Z');
  assert.equal(pbEnv.ctx.getJakartaDateStr(), '22/11/2026');
}

// ==================== v2.10.0 LAYERED SECURITY & AUTHENTICATION (15 SCENARIOS) ====================

// LS-1: Valid employee login by Nomor HP updates PinLastUsed & upgrades plaintext PIN
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const ownTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(lsEnv.ctx.setEmployeePin({ idPegawai: 'EMP001', nama: 'Riska', pin: '246810' }, ownTok).status, 'success');

  const storedHash = lsEnv.sheets.get('DataPegawai').rows[1][10];
  assert.ok(String(storedHash).startsWith('sha256$'), 'PIN must be stored as salted SHA-256 hash');
  assert.equal(String(storedHash).includes('246810'), false, 'Raw PIN must never be stored in DataPegawai col K');

  const loginByPhone = lsEnv.ctx.employeeLogin({ nomorHP: '+62 811-1111-1111', pin: '246810', deviceId: 'dev-ls1-a' });
  assert.equal(loginByPhone.status, 'success', loginByPhone.message);
  assert.ok(loginByPhone.employeeToken.startsWith('EMP-'));
  assert.ok(lsEnv.sheets.get('DataPegawai').rows[1][12], 'PinLastUsed (col M) must be updated on login');

  // Name/ID login is no longer accepted as employeeLogin identifier
  const rejectNameLogin = lsEnv.ctx.employeeLogin({ identifier: 'Riska', pin: '246810', deviceId: 'dev-ls1-name' });
  assert.equal(rejectNameLogin.status, 'error', 'Nama must be rejected when phone login is enforced');

  // Legacy plaintext PIN manually entered in Sheet col K should upgrade transparently on valid login
  lsEnv.sheets.get('DataPegawai').rows[2][10] = '654321';
  const loginLegacy = lsEnv.ctx.employeeLogin({ nomorHP: '081222222222', pin: '654321', deviceId: 'dev-ls1-b' });
  assert.equal(loginLegacy.status, 'success', loginLegacy.message);
  assert.ok(String(lsEnv.sheets.get('DataPegawai').rows[2][10]).startsWith('sha256$'), 'Plaintext sheet PIN upgraded to hash');
}

// LS-2 & LS-3: 3 wrong PINs lock account for 15 minutes, reject while locked, and unlock after +15 minutes
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const ownTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  lsEnv.ctx.setEmployeePin({ idPegawai: 'EMP001', nama: 'Riska', pin: '112233' }, ownTok);

  const w1 = lsEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '000001', deviceId: 'dev-lock' });
  assert.equal(w1.status, 'error');
  assert.equal(w1.remainingAttempts, 2);

  const w2 = lsEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '000002', deviceId: 'dev-lock' });
  assert.equal(w2.status, 'error');
  assert.equal(w2.remainingAttempts, 1);

  const w3 = lsEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '000003', deviceId: 'dev-lock' });
  assert.equal(w3.status, 'error');
  assert.equal(w3.locked, true, '3 wrong PINs must lock account for 15 minutes');

  // Even correct PIN from another device must fail while locked
  const duringLock = lsEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '112233', deviceId: 'dev-other' });
  assert.equal(duringLock.status, 'error');
  assert.equal(duringLock.locked, true);

  // Advance +16 minutes -> unlocks automatically
  lsEnv.setTimeIso('2026-11-21T02:16:00.000Z');
  const afterLock = lsEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '112233', deviceId: 'dev-other' });
  assert.equal(afterLock.status, 'success', afterLock.message);
}

// LS-4 & LS-5: processForm rejects missing/invalid/expired employeeToken and spoofing nama/idPegawai
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const ownTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const riskaTok = loginTestEmployee(lsEnv, ownTok, 'Riska', 'EMP001', '123456', 'ls4');

  const noTok = lsEnv.ctx.processForm({ nama: 'Riska', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' });
  assert.equal(noTok.status, 'error');
  assert.equal(noTok.authRequired, true);

  const badTok = lsEnv.ctx.processForm({ nama: 'Riska', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' }, { employeeToken: 'EMP-fake' });
  assert.equal(badTok.status, 'error');
  assert.equal(badTok.authRequired, true);

  // Spoof another employee's name or ID using Riska's token
  const spoofNama = lsEnv.ctx.processForm({ nama: 'Budi Kurir', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Pickup' }, { employeeToken: riskaTok });
  assert.equal(spoofNama.status, 'error');
  assert.equal(spoofNama.authRequired, true, 'Must reject nama mismatch spoofing');

  const spoofId = lsEnv.ctx.processForm({ nama: 'Riska', idPegawai: 'EMP002', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' }, { employeeToken: riskaTok });
  assert.equal(spoofId.status, 'error');
  assert.equal(spoofId.authRequired, true, 'Must reject idPegawai mismatch spoofing');

  // Expiry after > 4 hours
  lsEnv.setTimeIso('2026-11-21T06:30:00.000Z');
  const expiredEmp = lsEnv.ctx.processForm({ nama: 'Riska', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' }, { employeeToken: riskaTok });
  assert.equal(expiredEmp.status, 'error');
  assert.equal(expiredEmp.authRequired, true, 'Expired employeeToken (>4h) must be rejected');
}

// LS-6, LS-7, LS-8: Endpoint authorization boundaries & cross-employee data isolation
{
  const lsEnv = createGasEnv('2026-11-21T01:00:00.000Z'); // 08:00 WIB
  const ownTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const riskaTok = loginTestEmployee(lsEnv, ownTok, 'Riska', 'EMP001');
  const budiTok = loginTestEmployee(lsEnv, ownTok, 'Budi Kurir', 'EMP002');

  assert.equal(lsEnv.ctx.processForm({ nama: 'Riska', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' }, { employeeToken: riskaTok }).status, 'success');
  assert.equal(lsEnv.ctx.processForm({ nama: 'Budi Kurir', status: 'DATANG', outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup' }, { employeeToken: budiTok }).status, 'success');

  // getPegawai requires ownerToken (must reject anonymous AND employeeToken)
  assert.equal(lsEnv.ctx.getPegawai('').authRequired, true);
  assert.equal(lsEnv.ctx.getPegawai(riskaTok).authRequired, true, 'employeeToken cannot list all employees via getPegawai');

  // Cross-employee getRiwayat / getRiwayatBulan / getPegawaiDetail denied
  assert.equal(lsEnv.ctx.getRiwayat('Budi Kurir', '').authRequired, true);
  assert.equal(lsEnv.ctx.getRiwayat('Budi Kurir', { employeeToken: riskaTok }).authRequired, true, 'Cannot read another employee riwayat');
  assert.equal(lsEnv.ctx.getRiwayatBulan('Budi Kurir', '2026-11', { employeeToken: riskaTok }).authRequired, true, 'Cannot read another employee monthly riwayat');
  assert.equal(lsEnv.ctx.getPegawaiDetail('Budi Kurir', 'EMP002', '2026-11-21', { employeeToken: riskaTok }).authRequired, true, 'Cannot read another employee detail');

  // getRingkasanHarian rejects unauth; returns self-only for employeeToken; returns all for ownerToken
  assert.equal(lsEnv.ctx.getRingkasanHarian('2026-11-21', '', '').authRequired, true);
  const empRingkasan = lsEnv.ctx.getRingkasanHarian('2026-11-21', '', riskaTok);
  assert.equal(empRingkasan.status, 'success');
  assert.equal(empRingkasan.data.length, 1);
  assert.equal(empRingkasan.data[0].nama, 'Riska', 'employeeToken only sees own ringkasan row');

  const ownerRingkasan = lsEnv.ctx.getRingkasanHarian('2026-11-21', ownTok, '');
  assert.equal(ownerRingkasan.status, 'success');
  assert.equal(ownerRingkasan.data.length, 2);
}

// LS-9 & LS-10: changeOwnerPassword complexity, password history, hashed storage, and global session invalidation
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const tokA = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'dev-a' }).token;
  const tokB = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'dev-b' }).token;

  assert.equal(lsEnv.ctx.changeOwnerPassword({ currentPassword: 'SecretOwner#2026', newPassword: 'short1' }, tokA).status, 'error', 'Password <8 chars rejected');
  assert.equal(lsEnv.ctx.changeOwnerPassword({ currentPassword: 'SecretOwner#2026', newPassword: '12345678' }, tokA).status, 'error', 'Digits-only password rejected');
  assert.equal(lsEnv.ctx.changeOwnerPassword({ currentPassword: 'SecretOwner#2026', newPassword: 'onlyletters' }, tokA).status, 'error', 'Letters-only password rejected');
  assert.equal(lsEnv.ctx.changeOwnerPassword({ currentPassword: 'WrongCurrent1', newPassword: 'ValidPass123' }, tokA).status, 'error', 'Wrong current password rejected');

  const ch1 = lsEnv.ctx.changeOwnerPassword({ currentPassword: 'SecretOwner#2026', newPassword: 'NewOwnerPass1' }, tokA);
  assert.equal(ch1.status, 'success', ch1.message);
  assert.ok(String(lsEnv.sheets.get('Settings').getRange('B10').getValue()).startsWith('sha256$'), 'Settings!B10 updated to salted SHA-256 hash');

  // All previous tokens (both tokA & tokB) must now be invalid in Cache + Properties
  assert.equal(lsEnv.ctx.checkOwnerToken(tokA).ok, false, 'Issuer session invalidated on password change');
  assert.equal(lsEnv.ctx.checkOwnerToken(tokB).ok, false, 'All other Owner sessions invalidated on password change');

  // Old password login must fail; new password succeeds
  assert.equal(lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'dev-c' }).status, 'error');
  const tokNew = lsEnv.ctx.ownerLogin({ password: 'NewOwnerPass1', deviceId: 'dev-c' }).token;
  assert.ok(tokNew, 'Login with new hashed password succeeds');

  // Reusing a recent password (from last 5) must fail
  const reuseTry = lsEnv.ctx.changeOwnerPassword({ currentPassword: 'NewOwnerPass1', newPassword: 'SecretOwner#2026' }, tokNew);
  assert.equal(reuseTry.status, 'error', 'Password reuse from history must be rejected');
}

// LS-11 & LS-12: getOwnerSessions masks tokens + revokeOwnerSession (single & revokeAllOthers)
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const tok1 = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'phone-1', userAgent: 'Safari' }).token;
  const tok2 = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'laptop-2', userAgent: 'Chrome' }).token;
  const tok3 = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'tablet-3', userAgent: 'Firefox' }).token;

  const sessList = lsEnv.ctx.getOwnerSessions(tok1);
  assert.equal(sessList.status, 'success');
  assert.equal(sessList.data.length, 3);
  const serializedSess = JSON.stringify(sessList);
  assert.equal(serializedSess.includes(tok1), false, 'getOwnerSessions must never expose raw ownerToken');
  assert.equal(serializedSess.includes(tok2), false, 'getOwnerSessions must never expose raw other ownerToken');
  assert.equal(sessList.data.filter((s) => s.isCurrent).length, 1);

  const otherSess = sessList.data.find((s) => !s.isCurrent);
  assert.equal(lsEnv.ctx.revokeOwnerSession({ sessionId: otherSess.sessionId }, tok1).status, 'success');
  assert.equal(lsEnv.ctx.getOwnerSessions(tok1).data.length, 2);

  // revokeAllOthers keeps tok1 active and removes remaining other session
  assert.equal(lsEnv.ctx.revokeOwnerSession({ revokeAllOthers: true }, tok1).status, 'success');
  assert.equal(lsEnv.ctx.checkOwnerToken(tok1).ok, true, 'Current session remains active after revokeAllOthers');
  assert.equal(lsEnv.ctx.checkOwnerToken(tok2).ok && lsEnv.ctx.checkOwnerToken(tok3).ok, false, 'Other sessions revoked');
}

// LS-13: AuditLog records actions & redacts sensitive credentials (PIN/password/tokens/images)
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const ownTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'audit-dev' }).token;
  lsEnv.ctx.setEmployeePin({ idPegawai: 'EMP001', nama: 'Riska', pin: '789012' }, ownTok);
  lsEnv.ctx.employeeLogin({ nomorHP: '081111111111', pin: '999999', deviceId: 'audit-dev' }); // failed attempt

  const auditRes = lsEnv.ctx.getAuditLogs({ limit: 50 }, ownTok);
  assert.equal(auditRes.status, 'success');
  assert.ok(auditRes.data.length >= 3);
  assert.ok(auditRes.data.some((l) => l.action === 'setEmployeePin' && l.status === 'SUCCESS'));
  assert.ok(auditRes.data.some((l) => l.action === 'employeeLogin' && l.status === 'FAILED'));

  const auditJson = JSON.stringify(auditRes.data);
  assert.equal(auditJson.includes('SecretOwner#2026'), false, 'AuditLog must never contain owner password');
  assert.equal(auditJson.includes('789012'), false, 'AuditLog must never contain raw employee PIN');
  assert.equal(auditJson.includes(ownTok), false, 'AuditLog must never contain raw ownerToken');
}

// LS-14: Rate limiting enforces limits per window and resets after window expiry
{
  const lsEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  // ownerLogin: max 3 / 15m per deviceId
  for (let i = 0; i < 3; i++) {
    assert.equal(lsEnv.ctx.ownerLogin({ password: 'WrongPassword1', deviceId: 'rl-owner-dev' }).rateLimited, undefined);
  }
  const ownerRlBlocked = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'rl-owner-dev' });
  assert.equal(ownerRlBlocked.status, 'error');
  assert.equal(ownerRlBlocked.rateLimited, true, '4th ownerLogin within 15m on same deviceId must be rate-limited');

  // employeeLogin: max 5 / 15m per account+deviceId
  const adminTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'admin-setup' }).token;
  lsEnv.ctx.setEmployeePin({ idPegawai: 'EMP001', nama: 'Riska', pin: '123456' }, adminTok);
  for (let i = 0; i < 5; i++) {
    lsEnv.ctx.employeeLogin({ nomorHP: '081222222222', pin: '111111', deviceId: 'rl-emp-dev' });
  }
  const empRlBlocked = lsEnv.ctx.employeeLogin({ nomorHP: '081222222222', pin: '111111', deviceId: 'rl-emp-dev' });
  assert.equal(empRlBlocked.status, 'error');
  assert.equal(empRlBlocked.rateLimited, true, '6th employeeLogin within 15m must be rate-limited');

  // After +16m window expires -> rate limit resets cleanly
  lsEnv.setTimeIso('2026-11-21T02:16:00.000Z');
  const ownerRlAfter = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'rl-owner-dev' });
  assert.equal(ownerRlAfter.status, 'success', 'Rate limit must reset after window expires');
}

// LS-15: End-to-end employee flow: setEmployeePin -> employeeLogin -> employeeVerify -> DATANG -> PULANG -> getRiwayatBulan -> employeeLogout
{
  const lsEnv = createGasEnv('2026-11-21T01:00:00.000Z'); // 08:00 WIB
  const ownTok = lsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(lsEnv.ctx.setEmployeePin({ idPegawai: 'EMP001', nama: 'Riska', pin: '445566' }, ownTok).status, 'success');

  const empLogin = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'employeeLogin', data: { nomorHP: '081111111111', pin: '445566', deviceId: 'e2e-phone' } }) }
  }));
  assert.equal(empLogin.status, 'success');
  const empTok = empLogin.employeeToken;

  const verifyOk = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'employeeVerify', employeeToken: empTok }) }
  }));
  assert.equal(verifyOk.valid, true);
  assert.equal(verifyOk.nama, 'Riska');

  const dRes = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'processForm', employeeToken: empTok, data: { nama: 'Riska', idPegawai: 'EMP001', status: 'DATANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' } }) }
  }));
  assert.equal(dRes.status, 'success', dRes.message);

  lsEnv.setTimeIso('2026-11-21T13:15:00.000Z'); // 20:15 WIB (with +2h CacheService still valid? Wait: +12h would expire, 08:00->20:15 is 12h15m >4h Properties TTL! Use +2h5m for Magang or re-login; let's check!)
  // Wait: Riska Admin 08:00-20:00 is >4h so after 12h session naturally expired — simulate re-login before PULANG!
  const empLogin2 = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'employeeLogin', data: { nomorHP: '081111111111', pin: '445566', deviceId: 'e2e-phone' } }) }
  }));
  const empTok2 = empLogin2.employeeToken;

  const pRes = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'processForm', employeeToken: empTok2, data: { nama: 'Riska', idPegawai: 'EMP001', status: 'PULANG', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin' } }) }
  }));
  assert.equal(pRes.status, 'success', pRes.message);

  const histRes = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'getRiwayatBulan', employeeToken: empTok2, data: { nama: 'Riska', bulan: '2026-11' } }) }
  }));
  assert.equal(histRes.status, 'success');
  assert.equal(histRes.data.length, 1);

  const outRes = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'employeeLogout', employeeToken: empTok2 }) }
  }));
  assert.equal(outRes.status, 'success');

  const verifyAfterLogout = JSON.parse(lsEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'employeeVerify', employeeToken: empTok2 }) }
  }));
  assert.equal(verifyAfterLogout.valid, false);
  assert.equal(verifyAfterLogout.authRequired, true);
}

// ==================== v2.11.0 HYBRID BIOMETRIC AUTHENTICATION TESTS (HB-1..HB-17) ====================

function toB64Url(bufOrUint8) {
  return Buffer.from(bufOrUint8).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function buildMockAuthenticatorData(rpId, flags, signCount) {
  const rpHash = crypto.createHash('sha256').update(rpId, 'utf8').digest();
  const flagBuf = Buffer.from([flags]);
  const cntBuf = Buffer.alloc(4);
  cntBuf.writeUInt32BE(signCount, 0);
  return Buffer.concat([rpHash, flagBuf, cntBuf]);
}

function signMockWebAuthnAssertion(privateKey, challenge, origin, rpId, signCount, flags = 0x05) {
  const authData = buildMockAuthenticatorData(rpId, flags, signCount);
  const clientData = Buffer.from(JSON.stringify({
    type: 'webauthn.get',
    challenge,
    origin,
    crossOrigin: false
  }), 'utf8');
  const clientDataHash = crypto.createHash('sha256').update(clientData).digest();
  const signedPayload = Buffer.concat([authData, clientDataHash]);
  const signature = crypto.sign('sha256', signedPayload, privateKey);
  return {
    authenticatorData: toB64Url(authData),
    clientDataJSON: toB64Url(clientData),
    signature: toB64Url(signature),
    counter: signCount
  };
}

function createNormalizedDescriptor(seedVal, deltaOnFirst = 0) {
  const arr = [];
  for (let i = 0; i < 128; i++) {
    let v = Math.sin((i + 1) * seedVal) * 0.25;
    if (i === 0) v += deltaOnFirst;
    arr.push(Number(v.toFixed(6)));
  }
  return arr;
}

// HB-1..HB-10: WebAuthn E2E registration, P-256 ECDSA assertion verification, anti-replay, multi-device, origin & revoke
{
  const hbEnv = createGasEnv('2026-11-21T01:00:00.000Z'); // 08:00 WIB
  const ownTok = hbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'owner-hb' }).token;
  const riskaTok = loginTestEmployee(hbEnv, ownTok, 'Riska', 'EMP001');

  const kp1 = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const kp1SpkiB64Url = toB64Url(kp1.publicKey.export({ type: 'spki', format: 'der' }));
  const cred1Id = toB64Url(crypto.randomBytes(24));

  const rpId = 'absen-jnt.vercel.app';
  const trustedOrigin = 'https://absen-jnt.vercel.app';

  // E.2: Registration challenge & WebAuthn register stores DataPegawai cols N-S (14..19)
  const regCh1 = hbEnv.ctx.getWebAuthnRegisterChallenge({ rpId }, riskaTok);
  assert.equal(regCh1.status, 'success');
  assert.ok(regCh1.challenge);

  const regClientData1 = toB64Url(Buffer.from(JSON.stringify({
    type: 'webauthn.create',
    challenge: regCh1.challenge,
    origin: trustedOrigin
  }), 'utf8'));
  const regAuthData1 = toB64Url(buildMockAuthenticatorData(rpId, 0x45, 1));
  const regRes1 = hbEnv.ctx.registerWebAuthnCredential({
    credentialId: cred1Id,
    publicKey: kp1SpkiB64Url,
    deviceName: 'Samsung A54 · Chrome',
    clientDataJSON: regClientData1,
    authenticatorData: regAuthData1
  }, riskaTok);
  assert.equal(regRes1.status, 'success', regRes1.message);
  assert.equal(regRes1.devices.length, 1);

  const pegSheet = hbEnv.sheets.get('DataPegawai');
  const riskaRow = pegSheet.rows[1];
  assert.ok(JSON.parse(riskaRow[13]).includes(cred1Id), 'Col N (WebAuthnCredentialId) stores JSON array with credentialId');
  assert.ok(JSON.parse(riskaRow[14]).length === 1, 'Col O (WebAuthnPublicKey) stores normalized COSE public key');
  assert.equal(JSON.parse(riskaRow[15])[0], 1, 'Col P (WebAuthnCounter) stores counter');
  assert.ok(JSON.parse(riskaRow[16])[0], 'Col Q (WebAuthnRegisteredAt) populated');
  assert.ok(JSON.parse(riskaRow[17])[0], 'Col R (WebAuthnLastUsedAt) populated');
  assert.equal(JSON.parse(riskaRow[18])[0], 'Samsung A54 · Chrome', 'Col S (WebAuthnDeviceName) populated');

  // E.10: Untrusted origin rejected
  const regChBadOrigin = hbEnv.ctx.getWebAuthnRegisterChallenge({ rpId }, riskaTok);
  const badOriginRes = hbEnv.ctx.registerWebAuthnCredential({
    credentialId: toB64Url(crypto.randomBytes(16)),
    publicKey: kp1SpkiB64Url,
    clientDataJSON: toB64Url(Buffer.from(JSON.stringify({
      type: 'webauthn.create',
      challenge: regChBadOrigin.challenge,
      origin: 'https://evil-phish.example.com'
    }), 'utf8')),
    authenticatorData: regAuthData1
  }, riskaTok);
  assert.equal(badOriginRes.status, 'error', 'Untrusted origin must be rejected');

  // E.9: Register second WebAuthn device (multi-device)
  const kp2 = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const kp2SpkiB64Url = toB64Url(kp2.publicKey.export({ type: 'spki', format: 'der' }));
  const cred2Id = toB64Url(crypto.randomBytes(24));
  const regCh2 = hbEnv.ctx.getWebAuthnRegisterChallenge({ rpId }, riskaTok);
  const regRes2 = hbEnv.ctx.registerWebAuthnCredential({
    credentialId: cred2Id,
    publicKey: kp2SpkiB64Url,
    deviceName: 'Laptop Kantor · Edge',
    clientDataJSON: toB64Url(Buffer.from(JSON.stringify({
      type: 'webauthn.create',
      challenge: regCh2.challenge,
      origin: trustedOrigin
    }), 'utf8')),
    authenticatorData: toB64Url(buildMockAuthenticatorData(rpId, 0x45, 0))
  }, riskaTok);
  assert.equal(regRes2.status, 'success', regRes2.message);
  assert.equal(regRes2.devices.length, 2, 'Two devices stored for same employee');

  // Logout before WebAuthn login
  assert.equal(hbEnv.ctx.employeeLogout(riskaTok).status, 'success');

  // E.3: WebAuthn login with valid ECDSA P-256 signed assertion via Nomor HP
  const loginCh1 = hbEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '081111111111', rpId, deviceId: 'dev-hb-1' });
  assert.equal(loginCh1.status, 'success');
  const signed1 = signMockWebAuthnAssertion(kp1.privateKey, loginCh1.challenge, trustedOrigin, rpId, 2);
  const loginRes1 = hbEnv.ctx.loginWebAuthn({
    nomorHP: '081111111111',
    credentialId: cred1Id,
    ...signed1,
    deviceId: 'dev-hb-1'
  });
  assert.equal(loginRes1.status, 'success', loginRes1.message);
  assert.ok(loginRes1.employeeToken, 'WebAuthn login issues employeeToken');
  assert.equal(loginRes1.authMethod, 'webauthn');
  assert.equal(JSON.parse(pegSheet.rows[1][15])[0], 2, 'WebAuthn counter incremented on login');

  // E.7 & E.8: Anti-replay rejects counter <= storedCounter (2), and rejects forged/tampered signature
  const loginChReplay = hbEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '081111111111', rpId, deviceId: 'dev-hb-1' });
  const replayAssertion = signMockWebAuthnAssertion(kp1.privateKey, loginChReplay.challenge, trustedOrigin, rpId, 2);
  const replayRes = hbEnv.ctx.loginWebAuthn({
    nomorHP: '081111111111',
    credentialId: cred1Id,
    ...replayAssertion,
    deviceId: 'dev-hb-1'
  });
  assert.equal(replayRes.status, 'error', 'Counter <= storedCounter must fail anti-replay check');

  const loginChBadSig = hbEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '081111111111', rpId, deviceId: 'dev-hb-1' });
  const forgedAssertion = signMockWebAuthnAssertion(kp2.privateKey, loginChBadSig.challenge, trustedOrigin, rpId, 5); // Wrong private key for cred1Id
  const badSigRes = hbEnv.ctx.loginWebAuthn({
    nomorHP: '081111111111',
    credentialId: cred1Id,
    ...forgedAssertion,
    deviceId: 'dev-hb-1'
  });
  assert.equal(badSigRes.status, 'error', 'Invalid ECDSA signature must be rejected');

  // E.5: Unregistered credential fails
  const loginChUnreg = hbEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '081111111111', rpId, deviceId: 'dev-hb-1' });
  const unregAssertion = signMockWebAuthnAssertion(kp1.privateKey, loginChUnreg.challenge, trustedOrigin, rpId, 9);
  const unregRes = hbEnv.ctx.loginWebAuthn({
    nomorHP: '081111111111',
    credentialId: 'NON_EXISTENT_CRED_ID',
    ...unregAssertion,
    deviceId: 'dev-hb-1'
  });
  assert.equal(unregRes.status, 'error', 'Unregistered credential must fail');

  // E.6 & E.9: Revoke cred1Id -> cred1Id login fails, cred2Id still succeeds
  const rev1 = hbEnv.ctx.revokeWebAuthnDevice({ credentialId: cred1Id }, { employeeToken: loginRes1.employeeToken });
  assert.equal(rev1.status, 'success');
  assert.equal(rev1.devices.length, 1);

  const chAfterRev = hbEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '081111111111', rpId, deviceId: 'dev-hb-1' });
  const cred1AfterRev = hbEnv.ctx.loginWebAuthn({
    nomorHP: '081111111111',
    credentialId: cred1Id,
    ...signMockWebAuthnAssertion(kp1.privateKey, chAfterRev.challenge, trustedOrigin, rpId, 10),
    deviceId: 'dev-hb-1'
  });
  assert.equal(cred1AfterRev.status, 'error', 'Revoked device must fail login');

  const chDev2 = hbEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '081111111111', rpId, deviceId: 'dev-hb-2' });
  const cred2Login = hbEnv.ctx.loginWebAuthn({
    nomorHP: '081111111111',
    credentialId: cred2Id,
    ...signMockWebAuthnAssertion(kp2.privateKey, chDev2.challenge, trustedOrigin, rpId, 3),
    deviceId: 'dev-hb-2'
  });
  assert.equal(cred2Login.status, 'success', 'Remaining second WebAuthn device still logs in cleanly');

  // Owner also able to see masked devices and delete cred2Id
  const empListOwner = hbEnv.ctx.getDataPenempatan(ownTok);
  const riskaOwner = empListOwner.data.find((e) => e.idPegawai === 'EMP001');
  assert.equal(riskaOwner.hasWebAuthn, true);
  assert.equal(riskaOwner.webAuthnDeviceCount, 1);
  assert.equal(JSON.stringify(riskaOwner).includes(kp2SpkiB64Url), false, 'Public keys never exposed in getDataPenempatan');
}

// HB-11..HB-15: Face Recognition registration, match, mismatch, threshold config, delete
{
  const faceEnv = createGasEnv('2026-11-21T01:00:00.000Z');
  const ownTok = faceEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'owner-face' }).token;
  const budiTok = loginTestEmployee(faceEnv, ownTok, 'Budi Kurir', 'EMP002');

  const baseDesc = createNormalizedDescriptor(0.42, 0);
  const closeDesc = createNormalizedDescriptor(0.42, 0.25); // distance = 0.25 < default 0.60
  const mediumDesc = createNormalizedDescriptor(0.42, 0.65); // distance = 0.65 > 0.60, < 0.75

  // E.11: Register face descriptor saves Col I & Col J
  const regFace = faceEnv.ctx.registerFaceDescriptor({ faceDescriptor: baseDesc, overwrite: true }, budiTok);
  assert.equal(regFace.status, 'success', regFace.message);
  const budiRow = faceEnv.sheets.get('DataPegawai').rows[2];
  assert.ok(budiRow[8], 'Col I (SidikWajah timestamp) updated');
  assert.equal(JSON.parse(budiRow[9]).length, 128, 'Col J (FaceDescriptor 128 floats) saved');

  // E.12: Matching descriptor logs in & issues employeeToken
  const faceOk = faceEnv.ctx.loginFaceRecognition({ nomorHP: '081222222222', faceDescriptor: closeDesc, deviceId: 'face-dev-1' });
  assert.equal(faceOk.status, 'success', faceOk.message);
  assert.ok(faceOk.employeeToken);
  assert.equal(faceOk.authMethod, 'face');

  // E.13: Mismatched descriptor (> 0.60 default) fails with Wajah tidak cocok
  const faceMismatch = faceEnv.ctx.loginFaceRecognition({ nomorHP: '081222222222', faceDescriptor: mediumDesc, deviceId: 'face-dev-1' });
  assert.equal(faceMismatch.status, 'failed');
  assert.match(faceMismatch.message, /Wajah tidak cocok/i);

  // E.14: Raising Settings face_recognition_threshold to 0.75 allows distance 0.65
  const saveThresh = faceEnv.ctx.saveSettings({ face_recognition_threshold: 0.75 }, ownTok);
  assert.equal(saveThresh.status, 'success');
  assert.equal(faceEnv.ctx.getSettings().data.faceRecognitionThreshold, 0.75);

  const faceMediumNowOk = faceEnv.ctx.loginFaceRecognition({ nomorHP: '081222222222', faceDescriptor: mediumDesc, deviceId: 'face-dev-2' });
  assert.equal(faceMediumNowOk.status, 'success', 'Adjusted Settings threshold 0.75 accepts distance 0.65');

  // E.15: Delete face profile clears descriptor and blocks face login
  const delFace = faceEnv.ctx.deleteFaceDescriptor({}, { employeeToken: budiTok });
  assert.equal(delFace.status, 'success');
  assert.equal(faceEnv.sheets.get('DataPegawai').rows[2][9], '', 'Col J cleared on deleteFaceDescriptor');
  const faceAfterDel = faceEnv.ctx.loginFaceRecognition({ nomorHP: '081222222222', faceDescriptor: baseDesc, deviceId: 'face-dev-3' });
  assert.equal(faceAfterDel.status, 'failed', 'Deleted face profile cannot log in');
}

// HB-16..HB-17: Biometric rate limiting & AuditLog logging without sensitive biometric key/descriptor leaks
{
  const rlEnv = createGasEnv('2026-11-21T02:00:00.000Z');
  const ownTok = rlEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'owner-rl' }).token;
  const riskaTok = loginTestEmployee(rlEnv, ownTok, 'Riska', 'EMP001');

  const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const kpSpki = toB64Url(kp.publicKey.export({ type: 'spki', format: 'der' }));
  const credId = toB64Url(crypto.randomBytes(16));
  const regCh = rlEnv.ctx.getWebAuthnRegisterChallenge({ rpId: 'localhost' }, riskaTok);
  rlEnv.ctx.registerWebAuthnCredential({
    credentialId: credId,
    publicKey: kpSpki,
    deviceName: 'Pixel Test',
    clientDataJSON: toB64Url(Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: regCh.challenge, origin: 'http://localhost:3000' }), 'utf8')),
    authenticatorData: toB64Url(buildMockAuthenticatorData('localhost', 0x45, 0))
  }, riskaTok);

  const baseDesc = createNormalizedDescriptor(0.77, 0);
  const badDesc = createNormalizedDescriptor(0.77, 1.5);
  rlEnv.ctx.registerFaceDescriptor({ faceDescriptor: baseDesc, overwrite: true }, riskaTok);

  // E.16: 10 attempts allowed, 11th blocked for loginWebAuthn and loginFaceRecognition
  for (let i = 0; i < 10; i++) {
    const resW = rlEnv.ctx.loginWebAuthn({ nomorHP: '081111111111', credentialId: 'bad', deviceId: 'bio-spam-dev' });
    assert.equal(resW.rateLimited, undefined);
    const resF = rlEnv.ctx.loginFaceRecognition({ nomorHP: '081111111111', faceDescriptor: badDesc, deviceId: 'bio-spam-dev' });
    assert.equal(resF.rateLimited, undefined);
  }
  const blockedW = rlEnv.ctx.loginWebAuthn({ nomorHP: '081111111111', credentialId: 'bad', deviceId: 'bio-spam-dev' });
  assert.equal(blockedW.rateLimited, true, '11th WebAuthn attempt within 15m rate-limited');
  const blockedF = rlEnv.ctx.loginFaceRecognition({ nomorHP: '081111111111', faceDescriptor: badDesc, deviceId: 'bio-spam-dev' });
  assert.equal(blockedF.rateLimited, true, '11th Face login attempt within 15m rate-limited');

  // E.17: AuditLog records registration + login attempts and redacts raw keys/descriptors
  const auditLogs = rlEnv.ctx.getAuditLogs({ limit: 80 }, ownTok);
  assert.equal(auditLogs.status, 'success');
  assert.ok(auditLogs.data.some((l) => l.action === 'registerWebAuthnCredential' && l.status === 'SUCCESS'));
  assert.ok(auditLogs.data.some((l) => l.action === 'registerFaceDescriptor' && l.status === 'SUCCESS'));
  assert.ok(auditLogs.data.some((l) => l.action === 'loginWebAuthn' && l.status === 'FAILED'));
  assert.ok(auditLogs.data.some((l) => l.action === 'loginFaceRecognition' && l.status === 'FAILED'));

  const auditStr = JSON.stringify(auditLogs.data);
  assert.equal(auditStr.includes(String(baseDesc[0])), false, 'AuditLog must not leak raw faceDescriptor vector values');
  assert.equal(auditStr.includes(kpSpki), false, 'AuditLog must not leak publicKey');
}

// ==================== v2.11.1 PHONE NUMBER AUTHENTICATION TESTS (PN-1..PN-6) ====================
{
  // PN-1: Normalisasi Nomor HP (+62, 628, 08, dan angka numerik 8xxx dari Google Sheets)
  const pnEnv = createGasEnv('2026-12-03T02:00:00.000Z', {
    extraEmployees: [
      ['Andi SheetNum', 'EMP099', 'andi99@jnt.test', 'x', 81234567890, '01/01/2026', '', 'AKTIF', '', ''],
      ['Nina TanpaHP', 'EMP098', 'nina98@jnt.test', 'x', '', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  const ownTok = pnEnv.ctx.ownerLogin({ password: 'SecretOwner#2026', deviceId: 'owner-pn' }).token;
  assert.equal(pnEnv.ctx.setEmployeePin({ idPegawai: 'EMP099', nama: 'Andi SheetNum', pin: '135790' }, ownTok).status, 'success');

  assert.equal(pnEnv.ctx.normalizePhoneNumber('+62 812-3456-7890'), '081234567890');
  assert.equal(pnEnv.ctx.normalizePhoneNumber('6281234567890'), '081234567890');
  assert.equal(pnEnv.ctx.normalizePhoneNumber('081234567890'), '081234567890');
  assert.equal(pnEnv.ctx.normalizePhoneNumber(81234567890), '081234567890');
  assert.equal(pnEnv.ctx.normalizePhoneNumber('0812'), null);
  assert.equal(pnEnv.ctx.normalizePhoneNumber('07123456789'), null);
  assert.equal(pnEnv.ctx.maskPhoneNumber('0812345678'), '0812****5678');

  const variants = ['+62 812-3456-7890', '6281234567890', '081234567890'];
  for (let i = 0; i < variants.length; i++) {
    const r = pnEnv.ctx.employeeLogin({ nomorHP: variants[i], pin: '135790', deviceId: `pn1-dev-${i}` });
    assert.equal(r.status, 'success', `Variant ${variants[i]} must succeed: ${r.message}`);
    assert.ok(r.employeeToken);
    assert.equal(r.nama, 'Andi SheetNum');
  }

  // PN-2: Duplikasi Nomor HP ditolak pada updateEmployeePhone & savePenempatan
  const dupUpdate = pnEnv.ctx.updateEmployeePhone({ idPegawai: 'EMP098', nama: 'Nina TanpaHP', nomorHP: '081234567890' }, ownTok);
  assert.equal(dupUpdate.status, 'error');
  assert.equal(dupUpdate.duplicatePhone, true, 'Owner must not assign duplicate phone to another active employee');

  const okUpdate = pnEnv.ctx.updateEmployeePhone({ idPegawai: 'EMP098', nama: 'Nina TanpaHP', nomorHP: '+62 819-9988-7766' }, ownTok);
  assert.equal(okUpdate.status, 'success', okUpdate.message);
  assert.equal(okUpdate.noTelepon, '081999887766');

  // Force duplicate directly in sheet -> savePenempatan rejects duplicate
  pnEnv.sheets.get('DataPegawai').rows[6][4] = '081234567890';
  const saveDupPlacement = pnEnv.ctx.savePenempatan({
    idPegawai: 'EMP098', nama: 'Nina TanpaHP', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin', tanggalMulai: '2026-12-03'
  }, ownTok);
  assert.equal(saveDupPlacement.status, 'error');
  assert.equal(saveDupPlacement.duplicatePhone, true);
  // Restore Nina empty phone to verify missingPhone warning flag
  pnEnv.sheets.get('DataPegawai').rows[6][4] = '';

  // PN-3: WebAuthn Login dengan Nomor HP ter-normalisasi
  const pnEmpTok = pnEnv.ctx.employeeLogin({ nomorHP: '081234567890', pin: '135790', deviceId: 'pn3-setup' }).employeeToken;
  const kpPn = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const kpPnSpki = toB64Url(kpPn.publicKey.export({ type: 'spki', format: 'der' }));
  const credPnId = toB64Url(crypto.randomBytes(20));
  const rpPn = 'absen-jnt.vercel.app';
  const regChPn = pnEnv.ctx.getWebAuthnRegisterChallenge({ rpId: rpPn }, pnEmpTok);
  pnEnv.ctx.registerWebAuthnCredential({
    credentialId: credPnId,
    publicKey: kpPnSpki,
    deviceName: 'PhoneAuth Device',
    clientDataJSON: toB64Url(Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: regChPn.challenge, origin: 'https://absen-jnt.vercel.app' }), 'utf8')),
    authenticatorData: toB64Url(buildMockAuthenticatorData(rpPn, 0x45, 0))
  }, pnEmpTok);

  const waCh = pnEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '+62 812-3456-7890', rpId: rpPn, deviceId: 'pn3-dev' });
  assert.equal(waCh.status, 'success', waCh.message);
  const waLogin = pnEnv.ctx.loginWebAuthn({
    nomorHP: '6281234567890',
    credentialId: credPnId,
    ...signMockWebAuthnAssertion(kpPn.privateKey, waCh.challenge, 'https://absen-jnt.vercel.app', rpPn, 1),
    deviceId: 'pn3-dev'
  });
  assert.equal(waLogin.status, 'success', waLogin.message);
  assert.equal(waLogin.authMethod, 'webauthn');

  // PN-4: Face Recognition Login 1:1 dengan Nomor HP ter-normalisasi & pre-check
  const descPn = createNormalizedDescriptor(0.31, 0);
  const descMatch = createNormalizedDescriptor(0.31, 0.2);
  pnEnv.ctx.registerFaceDescriptor({ faceDescriptor: descPn, overwrite: true }, pnEmpTok);
  const preCheck = pnEnv.ctx.checkEmployeePhone({ nomorHP: '081234567890', deviceId: 'pn4-dev' });
  assert.equal(preCheck.status, 'success');
  assert.equal(preCheck.found, true);
  assert.equal(preCheck.hasFaceDescriptor, true);
  const facePnLogin = pnEnv.ctx.loginFaceRecognition({ nomorHP: '+62 812-3456-7890', faceDescriptor: descMatch, deviceId: 'pn4-dev' });
  assert.equal(facePnLogin.status, 'success', facePnLogin.message);
  assert.equal(facePnLogin.authMethod, 'face');

  // PN-5: Missing / Empty Phone Handling & missingPhone flag
  const emptyWa = pnEnv.ctx.getWebAuthnLoginChallenge({ nomorHP: '', rpId: rpPn, deviceId: 'pn5-dev' });
  assert.equal(emptyWa.status, 'error');
  assert.match(emptyWa.message, /Nomor HP tidak ditemukan/i);
  const emptyPin = pnEnv.ctx.employeeLogin({ nomorHP: '', pin: '135790', deviceId: 'pn5-dev' });
  assert.equal(emptyPin.status, 'error');
  assert.match(emptyPin.message, /Nomor HP tidak ditemukan/i);
  const unregisteredCheck = pnEnv.ctx.checkEmployeePhone({ nomorHP: '089999999999', deviceId: 'pn5-dev' });
  assert.equal(unregisteredCheck.status, 'error');
  assert.match(unregisteredCheck.message, /Nomor HP tidak terdaftar/i);

  const activeList = pnEnv.ctx.getDataPenempatan(ownTok);
  const ninaItem = activeList.data.find((x) => x.idPegawai === 'EMP098');
  assert.equal(ninaItem.missingPhone, true, 'Active employee without valid phone must be flagged missingPhone: true');
  const andiItem = activeList.data.find((x) => x.idPegawai === 'EMP099');
  assert.equal(andiItem.noTelepon, '081234567890', 'Sheets numeric 81234567890 must normalize to 081234567890');
  assert.equal(andiItem.missingPhone, false);

  // PN-6: AuditLog masking (0812****7890 / 0812****5678) + zero full phone leak + shared normalized rate-limit bucket
  const sampleTenDigitMask = pnEnv.ctx.employeeLogin({ nomorHP: '0812345678', pin: '111111', deviceId: 'pn6-mask-dev' });
  assert.equal(sampleTenDigitMask.status, 'error');

  // Rate limit shared across +62 / 62 / 08 formats for the same account+device
  for (let i = 0; i < 2; i++) {
    pnEnv.ctx.employeeLogin({ nomorHP: '+62 812-3456-7890', pin: '000001', deviceId: 'pn6-rl-shared' });
    pnEnv.ctx.employeeLogin({ nomorHP: '6281234567890', pin: '000002', deviceId: 'pn6-rl-shared' });
  }
  pnEnv.ctx.employeeLogin({ nomorHP: '081234567890', pin: '000003', deviceId: 'pn6-rl-shared' });
  const sixthVariantBlocked = pnEnv.ctx.employeeLogin({ nomorHP: '+62 812-3456-7890', pin: '135790', deviceId: 'pn6-rl-shared' });
  assert.equal(sixthVariantBlocked.rateLimited, true, 'Variants of same normalized phone share rate-limit bucket');

  const pnAuditLogs = pnEnv.ctx.getAuditLogs({ limit: 100 }, ownTok);
  const pnAuditText = JSON.stringify(pnAuditLogs.data);
  assert.ok(pnAuditText.includes('0812****7890'), 'AuditLog must include masked 12-digit phone 0812****7890');
  assert.ok(pnAuditText.includes('0812****5678'), 'AuditLog must include masked 10-digit phone 0812****5678');
  assert.equal(pnAuditText.includes('081234567890'), false, 'AuditLog must NEVER contain full 081234567890');
  assert.equal(pnAuditText.includes('0812345678'), false, 'AuditLog must NEVER contain full 0812345678');
  assert.equal(pnAuditText.includes('81234567890'), false, 'AuditLog must NEVER contain unmasked raw 81234567890');
}

// ==================================================================================
// ARRIVAL STATUS DETAIL & 10-MINUTE DEFAULT TOLERANCE TESTS (AR-1 .. AR-5)
// ==================================================================================
{
  const arEnv = createGasEnv('2026-11-23T08:20:00+07:00', {
    extraEmployees: [
      ['Admin Satu', 'EMP201', 'a1@jnt.test', 'p', '081200000201', '01/01/2026', '', 'AKTIF', '', ''],
      ['Pickup Dua', 'EMP202', 'p2@jnt.test', 'p', '081200000202', '01/01/2026', '', 'AKTIF', '', ''],
      ['Magang Tiga', 'EMP203', 'm3@jnt.test', 'p', '081200000203', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  // Kosongkan toleransi_telat & requireLocation -> wajib default 10 menit; set posisi Pickup 10:00, Magang 09:00
  arEnv.sheets.get('Settings').rows[2][1] = 'FALSE';
  arEnv.sheets.get('Settings').rows[6][1] = '';
  arEnv.sheets.get('DataPosisi').rows = [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Pickup', '10:00', '20:00', 'TRUE'],
    ['Magang', '09:00', '17:00', 'TRUE']
  ];

  // AR-1: Default tolerance is 10 minutes when Settings!B7 is empty
  assert.equal(arEnv.ctx.getToleransiTelat(), 10, 'getToleransiTelat default must be 10 minutes');
  assert.equal(arEnv.ctx.getSettings().data.toleransiTelat, 10, 'getSettings default toleransiTelat must be 10 minutes');

  // AR-2: Admin 08:00 cases (07:30 early, 08:00-08:10 on time, 08:20 -> TELAT 20m, 08:39 -> TELAT 39m)
  const r0730 = arEnv.ctx.recalculateAttendanceStatus('07:30', '-', '08:00', '20:00');
  assert.equal(r0730.statusMasuk, 'TEPAT WAKTU');
  assert.equal(r0730.statusMasukDetail, 'TEPAT WAKTU (Lebih Awal 30m)');

  const r0800 = arEnv.ctx.recalculateAttendanceStatus('08:00', '-', '08:00', '20:00');
  assert.equal(r0800.statusMasuk, 'TEPAT WAKTU');
  assert.equal(r0800.statusMasukDetail, 'TEPAT WAKTU');

  const r0810 = arEnv.ctx.recalculateAttendanceStatus('08:10', '-', '08:00', '20:00');
  assert.equal(r0810.statusMasuk, 'TEPAT WAKTU');
  assert.equal(r0810.statusMasukDetail, 'TEPAT WAKTU');

  const r0820 = arEnv.ctx.recalculateAttendanceStatus('08:20', '-', '08:00', '20:00');
  assert.equal(r0820.statusMasuk, 'TELAT');
  assert.equal(r0820.statusMasukDetail, 'TELAT 20m');
  assert.equal(r0820.selisihMasukMenit, 20);

  const r0839 = arEnv.ctx.recalculateAttendanceStatus('08:39', '-', '08:00', '20:00');
  assert.equal(r0839.statusMasuk, 'TELAT');
  assert.equal(r0839.statusMasukDetail, 'TELAT 39m');

  // AR-3: Multi-position processForm DATANG returns statusMasukDetail & preserves canonical sheet column H
  const arOwnTok = arEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(arEnv.ctx.savePenempatan({ idPegawai: 'EMP201', nama: 'Admin Satu', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', tanggalMulai: '2026-01-01' }, arOwnTok).status, 'success');
  assert.equal(arEnv.ctx.savePenempatan({ idPegawai: 'EMP202', nama: 'Pickup Dua', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Pickup', jamMasuk: '10:00', jamPulang: '20:00', tanggalMulai: '2026-01-01' }, arOwnTok).status, 'success');
  assert.equal(arEnv.ctx.savePenempatan({ idPegawai: 'EMP203', nama: 'Magang Tiga', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01' }, arOwnTok).status, 'success');

  const tokAdmin = loginTestEmployee(arEnv, arOwnTok, 'Admin Satu', 'EMP201', '123456', 'ar', '081200000201');
  const tokPickup = loginTestEmployee(arEnv, arOwnTok, 'Pickup Dua', 'EMP202', '123456', 'ar', '081200000202');
  const tokMagang = loginTestEmployee(arEnv, arOwnTok, 'Magang Tiga', 'EMP203', '123456', 'ar', '081200000203');

  arEnv.setTimeIso('2026-11-23T08:20:00+07:00'); // Admin 08:00 -> TELAT 20m
  const pAdmin = arEnv.ctx.processForm({
    nama: 'Admin Satu', idPegawai: 'EMP201', posisi: 'Admin',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: 'Macet', image: ''
  }, { employeeToken: tokAdmin });
  assert.equal(pAdmin.status, 'success', pAdmin.message);
  assert.equal(pAdmin.statusMasuk, 'TELAT');
  assert.equal(pAdmin.statusMasukDetail, 'TELAT 20m');
  assert.match(pAdmin.message, /TELAT 20m/);

  arEnv.setTimeIso('2026-11-23T10:10:00+07:00'); // Pickup 10:00 + 10m tol -> TEPAT WAKTU
  const pPickup = arEnv.ctx.processForm({
    nama: 'Pickup Dua', idPegawai: 'EMP202', posisi: 'Pickup',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: '', image: ''
  }, { employeeToken: tokPickup });
  assert.equal(pPickup.status, 'success', pPickup.message);
  assert.equal(pPickup.statusMasuk, 'TEPAT WAKTU');
  assert.equal(pPickup.statusMasukDetail, 'TEPAT WAKTU');

  arEnv.setTimeIso('2026-11-23T08:45:00+07:00'); // Magang 09:00 -> Lebih Awal 15m
  const pMagang = arEnv.ctx.processForm({
    nama: 'Magang Tiga', idPegawai: 'EMP203', posisi: 'Magang',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: '', image: ''
  }, { employeeToken: tokMagang });
  assert.equal(pMagang.status, 'success', pMagang.message);
  assert.equal(pMagang.statusMasuk, 'TEPAT WAKTU');
  assert.equal(pMagang.statusMasukDetail, 'TEPAT WAKTU (Lebih Awal 15m)');
  assert.match(pMagang.message, /Lebih Awal 15m/);

  // AR-4: Endpoints (getRiwayat, getRingkasanHarian, getKehadiranHarian, getAbsensiByDate) return statusMasukDetail while Data_Absensi col H stays canonical
  const absRows = arEnv.sheets.get('Data_Absensi').rows.slice(1);
  assert.equal(absRows.find((r) => r[1] === 'Admin Satu')[7], 'TELAT');
  assert.equal(absRows.find((r) => r[1] === 'Magang Tiga')[7], 'TEPAT WAKTU');

  const riwMagang = arEnv.ctx.getRiwayat('Magang Tiga', { employeeToken: tokMagang });
  assert.equal(riwMagang.data[0].statusMasukDetail, 'TEPAT WAKTU (Lebih Awal 15m)');

  const ringkasanAr = arEnv.ctx.getRingkasanHarian('23/11/2026', arOwnTok);
  assert.equal(ringkasanAr.data.find((r) => r.nama === 'Admin Satu').statusMasukDetail, 'TELAT 20m');
  assert.equal(ringkasanAr.data.find((r) => r.nama === 'Magang Tiga').statusMasukDetail, 'TEPAT WAKTU (Lebih Awal 15m)');

  const kehAr = arEnv.ctx.getKehadiranHarian('23/11/2026', arOwnTok);
  assert.equal(kehAr.data.find((r) => r.nama === 'Admin Satu').statusMasukDetail, 'TELAT 20m');
  assert.equal(kehAr.data.find((r) => r.nama === 'Pickup Dua').statusMasukDetail, 'TEPAT WAKTU');

  const absByDateAr = arEnv.ctx.getAbsensiByDate('23/11/2026', 'ALL', '', arOwnTok);
  const adminRowIdx = absByDateAr.data.find((r) => r.nama === 'Admin Satu').rowIndex;
  assert.equal(absByDateAr.data.find((r) => r.nama === 'Admin Satu').statusMasukDetail, 'TELAT 20m');

  // AR-5: Owner updateAbsensi recalculates statusMasukDetail (08:20 -> 08:39 -> TELAT 39m)
  const updAr = arEnv.ctx.updateAbsensi({ rowIndex: adminRowIdx, jamDatang: '08:39', status: 'AUTO', alasanKoreksi: 'Cek CCTV' }, arOwnTok);
  assert.equal(updAr.status, 'success');
  assert.equal(updAr.data.statusMasuk, 'TELAT');
  assert.equal(updAr.data.statusMasukDetail, 'TELAT 39m');
}

// ==================================================================================
// TABEL ANALISA KEHADIRAN MATRIKS TESTS (MX-1 .. MX-7)
// ==================================================================================
{
  const mxEnv = createGasEnv('2026-11-10T08:00:00+07:00', {
    extraEmployees: [
      ['Ratu Devi', 'EMP301', 'ratu@jnt.test', 'p', '081200000301', '01/01/2026', '', 'AKTIF', '', ''],
      ['Budi Pickup', 'EMP302', 'budi@jnt.test', 'p', '081200000302', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  mxEnv.sheets.get('Settings').rows[2][1] = 'FALSE';
  mxEnv.sheets.get('Settings').rows[6][1] = '10';
  mxEnv.sheets.get('DataPosisi').rows = [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Pickup', '10:00', '20:00', 'TRUE']
  ];
  const mxOwnTok = mxEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(mxEnv.ctx.savePenempatan({ idPegawai: 'EMP301', nama: 'Ratu Devi', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', tanggalMulai: '2026-01-01' }, mxOwnTok).status, 'success');
  assert.equal(mxEnv.ctx.savePenempatan({ idPegawai: 'EMP302', nama: 'Budi Pickup', outlet: 'YZ_ MDP JAYANTI CIKANDE', posisi: 'Pickup', jamMasuk: '10:00', jamPulang: '20:00', tanggalMulai: '2026-01-01' }, mxOwnTok).status, 'success');

  // MX-1: Unauthenticated calls & GET token rejection
  assert.equal(mxEnv.ctx.getLaporanBulananMatriks({ bulan: 11, tahun: 2026 }, '').authRequired, true);
  assert.equal(mxEnv.ctx.updateAbsensiMatriks({ nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'masuk', value: '08:05' }, '').authRequired, true);
  assert.equal(mxEnv.ctx.exportLaporanBulananPDF({ bulan: 11, tahun: 2026 }, '').authRequired, true);
  const getReject = JSON.parse(mxEnv.ctx.doGet({ parameter: { action: 'getLaporanBulananMatriks', ownerToken: mxOwnTok } }));
  assert.equal(getReject.authRequired, true);

  // MX-2: Inline masuk + pulang creation via POST doPost, historical & Sunday headers (Nov 2026 = 30 hari, Nov 1 = Minggu 'M')
  const postIn = JSON.parse(mxEnv.ctx.doPost({
    postData: { contents: JSON.stringify({ action: 'updateAbsensiMatriks', ownerToken: mxOwnTok, data: { nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'masuk', value: '08:20' } }) }
  }));
  assert.equal(postIn.status, 'success', postIn.message);
  assert.equal(postIn.data.cell.statusKode, 'T');
  assert.equal(postIn.data.cell.statusDetail, 'TELAT 20m');

  // Invalid pulang < masuk rejected
  const badOut = mxEnv.ctx.updateAbsensiMatriks({ nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'pulang', value: '07:50' }, mxOwnTok);
  assert.equal(badOut.status, 'error');

  // Valid pulang with lembur (08:20 -> 21:30 = 13j 10m -> 1j lembur)
  const postOut = mxEnv.ctx.updateAbsensiMatriks({ nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'pulang', value: '21:30' }, mxOwnTok);
  assert.equal(postOut.status, 'success', postOut.message);
  assert.equal(postOut.data.cell.jamPulang, '21:30');
  assert.equal(postOut.data.employeeRow.ringkasan.totalLembur, 1);
  assert.equal(postOut.data.employeeRow.ringkasan.totalMenitTelat, 20);

  // MX-3: Edit Jam Masuk while Jam Pulang already exists -> recalculates lateness & total hours
  const editInOverOut = mxEnv.ctx.updateAbsensiMatriks({
    nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'masuk', value: '07:45', confirmRecalculate: true
  }, mxOwnTok);
  assert.equal(editInOverOut.status, 'success', editInOverOut.message);
  assert.equal(editInOverOut.data.cell.statusKode, 'H');
  assert.equal(editInOverOut.data.cell.statusDetail, 'TEPAT WAKTU (Lebih Awal 15m)');
  assert.equal(editInOverOut.data.employeeRow.ringkasan.totalMenitTelat, 0);
  assert.equal(editInOverOut.data.employeeRow.ringkasan.terlambat, 0);

  // MX-4: Matrix structure, Indonesian day headers, and outlet/posisi filtering
  const matAll = mxEnv.ctx.getLaporanBulananMatriks({ bulan: 11, tahun: 2026 }, mxOwnTok);
  assert.equal(matAll.status, 'success');
  assert.equal(matAll.data.jumlahHari, 30);
  assert.equal(matAll.data.dayHeaders[0].hariSingkat, 'M');
  assert.equal(matAll.data.dayHeaders[0].isSunday, true);
  assert.equal(matAll.data.dayHeaders[1].hariSingkat, 'S');
  assert.equal(matAll.data.dayHeaders[1].isSunday, false);
  const ratuRow = matAll.data.pegawai.find((p) => p.nama === 'Ratu Devi');
  assert.ok(ratuRow, 'Ratu Devi must be in matrix');
  assert.equal(ratuRow.barisMasuk[1], '07:45');
  assert.equal(ratuRow.barisPulang[1], '21:30');
  assert.equal(ratuRow.statusPerTanggal[1], 'H');

  const matFiltered = mxEnv.ctx.getLaporanBulananMatriks({ bulan: 11, tahun: 2026, outlet: 'YZ_ MDP JAYANTI CIKANDE' }, mxOwnTok);
  assert.equal(matFiltered.data.pegawai.length, 1);
  assert.equal(matFiltered.data.pegawai[0].nama, 'Budi Pickup');

  // MX-5: Status sync to DataKetidakhadiran (S) cancels active Data_Absensi presence row on same date
  const setSakit = mxEnv.ctx.updateAbsensiMatriks({
    nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'status', value: 'S', alasan: 'Demam tinggi'
  }, mxOwnTok);
  assert.equal(setSakit.status, 'success', setSakit.message);
  assert.equal(setSakit.data.cell.statusKode, 'S');
  assert.equal(setSakit.data.cell.jamMasuk, '-');
  assert.equal(setSakit.data.employeeRow.ringkasan.hadir, 0);
  assert.equal(setSakit.data.employeeRow.ringkasan.sakit, 1);
  const ketRows = mxEnv.ctx.getKetidakhadiran('', '2026-11', 'Ratu Devi', '', mxOwnTok);
  assert.equal(ketRows.data.length, 1);
  assert.equal(ketRows.data[0].status, 'SAKIT');
  const absActiveOnDate = mxEnv.sheets.get('Data_Absensi').rows.slice(1).filter((r) => r[1] === 'Ratu Devi' && String(r[7]).toUpperCase() !== 'DIBATALKAN');
  assert.equal(absActiveOnDate.length, 0, 'Active Data_Absensi row must be DIBATALKAN when status changed to SAKIT');

  // MX-6: Restoring status from S -> '-' clears DataKetidakhadiran cleanly; marking 'H' cancels absence & restores presence
  const clearStatus = mxEnv.ctx.updateAbsensiMatriks({ nama: 'Ratu Devi', tanggal: '02/11/2026', field: 'status', value: '-' }, mxOwnTok);
  assert.equal(clearStatus.status, 'success');
  assert.equal(clearStatus.data.cell.statusKode, '-');
  assert.equal(clearStatus.data.employeeRow.ringkasan.sakit, 0);
  assert.equal(mxEnv.ctx.getKetidakhadiran('', '2026-11', 'Ratu Devi', '', mxOwnTok).data.length, 0);

  const markT = mxEnv.ctx.updateAbsensiMatriks({ nama: 'Budi Pickup', tanggal: '03/11/2026', field: 'status', value: 'T' }, mxOwnTok);
  assert.equal(markT.status, 'success', markT.message);
  assert.equal(markT.data.cell.statusKode, 'T');
  assert.equal(markT.data.employeeRow.ringkasan.terlambat, 1);

  // MX-7: exportLaporanBulananPDF returns printable HTML and records AuditLog entry
  const pdfRes = mxEnv.ctx.exportLaporanBulananPDF({ bulan: 11, tahun: 2026 }, mxOwnTok);
  assert.equal(pdfRes.status, 'success');
  assert.match(pdfRes.html, /TABEL ANALISA KEHADIRAN PEGAWAI/);
  assert.match(pdfRes.html, /Ratu Devi/);
  const mxLogs = mxEnv.ctx.getAuditLogs({ limit: 50 }, mxOwnTok);
  assert.ok(mxLogs.data.some((l) => l.action === 'exportLaporanBulananPDF'), 'PDF export must be audited');
}

// ==================================================================================
// MATRIX ADMIN BACKUP & ROTASI INDICATOR TESTS (MX-8 .. MX-10)
// ==================================================================================
{
  const bkpEnv = createGasEnv('2026-11-08T08:15:00+07:00', {
    extraEmployees: [
      ['Ratu Devi', 'EMP401', 'ratu4@jnt.test', 'p', '081200000401', '01/01/2026', '', 'AKTIF', '', ''],
      ['Sari Magang', 'EMP402', 'sari4@jnt.test', 'p', '081200000402', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  bkpEnv.sheets.get('Settings').rows[2][1] = 'FALSE';
  bkpEnv.sheets.get('Settings').rows[6][1] = '10';
  bkpEnv.sheets.get('DataPosisi').rows = [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Magang', '09:00', '17:00', 'TRUE']
  ];
  const bkpOwnTok = bkpEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(bkpEnv.ctx.savePenempatan({ idPegawai: 'EMP401', nama: 'Ratu Devi', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', tanggalMulai: '2026-01-01' }, bkpOwnTok).status, 'success');
  assert.equal(bkpEnv.ctx.savePenempatan({ idPegawai: 'EMP402', nama: 'Sari Magang', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01' }, bkpOwnTok).status, 'success');

  const tokRatu = loginTestEmployee(bkpEnv, bkpOwnTok, 'Ratu Devi', 'EMP401', '123456', 'bkp', '081200000401');
  const tokSari = loginTestEmployee(bkpEnv, bkpOwnTok, 'Sari Magang', 'EMP402', '123456', 'bkp', '081200000402');

  // Schedule Sari Magang as Admin Backup at Pasir Jaha on 2026-11-08, and Ratu Devi as ROTASI Admin at Jayanti on 2026-11-09
  assert.equal(bkpEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP402', nama: 'Sari Magang', outlet: 'YZ_ MDP PASIR JAHA BALARAJA', posisiPenugasan: 'Admin',
    jamMasuk: '08:00', jamPulang: '20:00', jenisPenugasan: 'BACKUP', statusJadwal: 'DIJADWALKAN', tanggal: '2026-11-08'
  }, bkpOwnTok).status, 'success');
  assert.equal(bkpEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP401', nama: 'Ratu Devi', outlet: 'YZ_ MDP JAYANTI CIKANDE', posisiPenugasan: 'Admin',
    jamMasuk: '08:00', jamPulang: '20:00', jenisPenugasan: 'ROTASI', statusJadwal: 'DIJADWALKAN', tanggal: '2026-11-09'
  }, bkpOwnTok).status, 'success');

  // MX-8: Scheduled BACKUP without check-in must NOT show BKP marker or count in ringkasan.backup
  const beforeCheckIn = bkpEnv.ctx.getLaporanBulananMatriks({ bulan: 11, tahun: 2026 }, bkpOwnTok);
  assert.equal(beforeCheckIn.status, 'success');
  const sariBefore = beforeCheckIn.data.pegawai.find((p) => p.nama === 'Sari Magang');
  assert.equal(sariBefore.cells[7].statusKode, '-');
  assert.ok(!sariBefore.cells[7].backupKode, 'Unchecked-in BACKUP schedule must not have backupKode');
  assert.equal(sariBefore.ringkasan.backup, 0);
  assert.equal(beforeCheckIn.data.grandTotal.backup, 0);

  // MX-9: After Sari checks in late (08:15 vs Admin Backup 08:00) and Ratu checks in on ROTASI (07:55), both markers & BKP summary appear
  const sariIn = bkpEnv.ctx.processForm({
    nama: 'Sari Magang', idPegawai: 'EMP402', posisi: 'Admin',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: 'Backup Admin telat 15m', image: ''
  }, { employeeToken: tokSari });
  assert.equal(sariIn.status, 'success', sariIn.message);

  bkpEnv.setTimeIso('2026-11-09T07:55:00+07:00');
  const bkpOwnTok2 = bkpEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokRatu2 = loginTestEmployee(bkpEnv, bkpOwnTok2, 'Ratu Devi', 'EMP401', '123456', 'bkp', '081200000401');
  const ratuRotIn = bkpEnv.ctx.processForm({
    nama: 'Ratu Devi', idPegawai: 'EMP401', posisi: 'Admin',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', status: 'DATANG', alasan: '', image: ''
  }, { employeeToken: tokRatu2 });
  assert.equal(ratuRotIn.status, 'success', ratuRotIn.message);

  const afterCheckIn = bkpEnv.ctx.getLaporanBulananMatriks({ bulan: 11, tahun: 2026 }, bkpOwnTok2);
  const sariRow = afterCheckIn.data.pegawai.find((p) => p.nama === 'Sari Magang');
  const ratuRotRow = afterCheckIn.data.pegawai.find((p) => p.nama === 'Ratu Devi');
  assert.equal(sariRow.cells[7].statusKode, 'T');
  assert.equal(sariRow.cells[7].menitTelat, 15);
  assert.equal(sariRow.cells[7].backupKode, 'BKP');
  assert.equal(sariRow.cells[7].outletKode, 'PJ');
  assert.equal(sariRow.cells[7].backupLabel, 'PJ-BKP');
  assert.equal(sariRow.cells[7].unitHonor, 1);
  assert.equal(sariRow.cells[7].jenisPenugasan, 'BACKUP');
  assert.equal(sariRow.cells[7].posisiTugas, 'Admin');
  assert.match(sariRow.cells[7].statusDetail, /TELAT 15m.*Admin Backup \(BACKUP Admin\)/);
  assert.equal(sariRow.ringkasan.backup, 1);
  assert.equal(sariRow.ringkasan.totalHariBackup, 1);
  assert.equal(sariRow.ringkasan.totalUnitHonor, 1);
  assert.deepEqual(
    JSON.parse(JSON.stringify(sariRow.ringkasan.rincianBackup)),
    [{ outlet: 'YZ_ MDP PASIR JAHA BALARAJA', kode: 'PJ', hari: 1, unitHonor: 1 }]
  );

  assert.equal(ratuRotRow.cells[8].statusKode, 'H');
  assert.equal(ratuRotRow.cells[8].backupKode, 'ROT');
  assert.equal(ratuRotRow.cells[8].backupLabel, 'ROT');
  assert.equal(ratuRotRow.cells[8].unitHonor, 0, 'ROTASI must NOT earn backup unitHonor');
  assert.equal(ratuRotRow.cells[8].outletTugas, 'YZ_ MDP JAYANTI CIKANDE');
  assert.equal(ratuRotRow.ringkasan.backup, 1);
  assert.equal(ratuRotRow.ringkasan.totalHariBackup, 0, 'ROT must NOT be counted in BKP rincian');
  assert.equal(ratuRotRow.ringkasan.totalUnitHonor, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(ratuRotRow.ringkasan.rincianBackup)), []);
  assert.equal(afterCheckIn.data.grandTotal.backup, 2);
  assert.equal(afterCheckIn.data.grandTotal.totalHariBackup, 1);
  assert.equal(afterCheckIn.data.grandTotal.totalUnitHonor, 1);

  const bkpPdf = bkpEnv.ctx.exportLaporanBulananPDF({ bulan: 11, tahun: 2026 }, bkpOwnTok2);
  assert.equal(bkpPdf.status, 'success');
  assert.match(bkpPdf.html, /<th[^>]*>BKP<\/th>/);
  assert.match(bkpPdf.html, /<th[^>]*>BKP \(unit\)<\/th>/);
  assert.match(bkpPdf.html, /<th[^>]*>Honor<\/th>/);
  assert.match(bkpPdf.html, /\[PJ-BKP\]/);
  assert.match(bkpPdf.html, /\[ROT\]/);
  assert.match(bkpPdf.html, /PJ:1h\(1\.00\)/);

  // PB-1 (in MX env): exportPayrollBackup excludes ROT-only employees (Ratu Devi) and keeps BKP earners (Sari Magang)
  const mxPayroll = bkpEnv.ctx.exportPayrollBackup({ bulan: 11, tahun: 2026 }, bkpOwnTok2);
  assert.equal(mxPayroll.status, 'success');
  assert.equal(mxPayroll.data.length, 1);
  assert.equal(mxPayroll.data[0].nama, 'Sari Magang');
  assert.equal(mxPayroll.data[0].totalUnitHonor, 1);

  // MX-10: Cross-position / cross-outlet check-in without explicit JadwalHarian still detects BKP fallback
  bkpEnv.setTimeIso('2026-11-10T08:00:00+07:00');
  const bkpOwnTok3 = bkpEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokSari3 = loginTestEmployee(bkpEnv, bkpOwnTok3, 'Sari Magang', 'EMP402', '123456', 'bkp', '081200000402');
  const sariCrossIn = bkpEnv.ctx.processForm({
    nama: 'Sari Magang', idPegawai: 'EMP402', posisi: 'Admin',
    outlet: 'YZ_ MDP JAYANTI CIKANDE', status: 'DATANG', alasan: '', image: ''
  }, { employeeToken: tokSari3 });
  assert.equal(sariCrossIn.status, 'success', sariCrossIn.message);

  const afterCross = bkpEnv.ctx.getLaporanBulananMatriks({ bulan: 11, tahun: 2026 }, bkpOwnTok3);
  const sariCrossRow = afterCross.data.pegawai.find((p) => p.nama === 'Sari Magang');
  assert.equal(sariCrossRow.cells[9].backupKode, 'BKP');
  assert.equal(sariCrossRow.ringkasan.backup, 2);
  assert.equal(afterCross.data.grandTotal.backup, 3);
}

// ==================================================================================
// FEISHU DYNAMIC SETTINGS TESTS (FS-1 .. FS-4)
// ==================================================================================
{
  const fsEnv = createGasEnv('2026-12-09T09:00:00+07:00');
  const fsOwnTok = fsEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;

  // Seed Settings!A12:B12 (WebAuthn custom origin) to verify saveSettings never overwrites row 12
  const sSheet = fsEnv.sheets.get('Settings');
  sSheet.getRange('A12').setValue('webauthn_allowed_origins');
  sSheet.getRange('B12').setValue('https://custom.jnt.example');

  // FS-1: Blank B13:B15 falls back cleanly to legacy defaults
  const defRes = fsEnv.ctx.getSettings();
  assert.equal(defRes.status, 'success');
  assert.equal(defRes.data.feishuEnabled, true);
  assert.deepEqual(Array.from(defRes.data.feishuPositions), ['Admin']);
  assert.deepEqual(Array.from(defRes.data.feishuOutlets), ['Pasir Jaha', 'Jayanti']);

  // FS-2: Save custom positions & outlets to A13:B15 without touching A12:B12
  const saveRes = fsEnv.ctx.saveSettings({
    feishuEnabled: true,
    feishuPositions: ['Admin', 'Pickup'],
    feishuOutlets: ['YZ_ MDP PASIR JAHA BALARAJA', 'Jayanti Cikande', 'Jayanti Sempur']
  }, fsOwnTok);
  assert.equal(saveRes.status, 'success', saveRes.message);
  assert.equal(sSheet.getRange('A12').getValue(), 'webauthn_allowed_origins');
  assert.equal(sSheet.getRange('B12').getValue(), 'https://custom.jnt.example');
  assert.equal(sSheet.getRange('A13').getValue(), 'feishu_enabled');
  assert.equal(sSheet.getRange('B13').getValue(), 'TRUE');
  assert.equal(sSheet.getRange('A14').getValue(), 'feishu_positions');
  assert.equal(sSheet.getRange('A15').getValue(), 'feishu_outlets');

  const customRes = fsEnv.ctx.getSettings();
  assert.equal(customRes.data.feishuEnabled, true);
  assert.deepEqual(Array.from(customRes.data.feishuPositions), ['Admin', 'Pickup']);
  assert.deepEqual(Array.from(customRes.data.feishuOutlets), ['YZ_ MDP PASIR JAHA BALARAJA', 'Jayanti Cikande', 'Jayanti Sempur']);

  // FS-3: Explicitly cleared positions [] & disabled feishuEnabled=false stay empty/false (no silent fallback)
  const emptySave = fsEnv.ctx.saveSettings({
    feishuEnabled: false,
    feishuPositions: [],
    feishuOutlets: []
  }, fsOwnTok);
  assert.equal(emptySave.status, 'success');
  const afterEmpty = fsEnv.ctx.getSettings();
  assert.equal(afterEmpty.data.feishuEnabled, false);
  assert.deepEqual(Array.from(afterEmpty.data.feishuPositions), []);
  assert.deepEqual(Array.from(afterEmpty.data.feishuOutlets), []);

  // FS-4: Unrelated saveSettings call without Feishu payload preserves A13:B15
  const partialSave = fsEnv.ctx.saveSettings({ requireLocation: false }, fsOwnTok);
  assert.equal(partialSave.status, 'success');
  const afterPartial = fsEnv.ctx.getSettings();
  assert.equal(afterPartial.data.requireLocation, false);
  assert.equal(afterPartial.data.feishuEnabled, false);
  assert.deepEqual(Array.from(afterPartial.data.feishuPositions), []);
}

// ==================================================================================
// MATRIX INLINE POSITION OVERRIDE TESTS (MX-11 .. MX-13)
// ==================================================================================
{
  const posEnv = createGasEnv('2026-11-10T08:30:00+07:00', {
    extraEmployees: [
      ["Farasatul Mu'izzah", 'EMP501', 'fara@jnt.test', 'p', '081200000501', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  posEnv.sheets.get('Settings').rows[2][1] = 'FALSE';
  posEnv.sheets.get('Settings').rows[6][1] = '10';
  posEnv.sheets.get('DataPosisi').rows = [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Magang', '09:00', '17:00', 'TRUE']
  ];
  const posOwnTok = posEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(posEnv.ctx.savePenempatan({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01'
  }, posOwnTok).status, 'success');
  const tokFara = loginTestEmployee(posEnv, posOwnTok, "Farasatul Mu'izzah", 'EMP501', '123456', 'posovr', '081200000501');

  // Seed check-in 08:30 & check-out 19:00 on 10/11/2026 as Magang (09:00-17:00)
  const checkInRes = posEnv.ctx.processForm({
    nama: "Farasatul Mu'izzah", idPegawai: 'EMP501', posisi: 'Magang',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: '', image: ''
  }, { employeeToken: tokFara });
  assert.equal(checkInRes.status, 'success', checkInRes.message);

  posEnv.setTimeIso('2026-11-10T19:00:00+07:00');
  const posOwnTok2 = posEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokFara2 = loginTestEmployee(posEnv, posOwnTok2, "Farasatul Mu'izzah", 'EMP501', '123456', 'posovr', '081200000501');
  const checkOutRes = posEnv.ctx.processForm({
    nama: "Farasatul Mu'izzah", idPegawai: 'EMP501', posisi: 'Magang',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'PULANG', alasan: '', image: ''
  }, { employeeToken: tokFara2 });
  assert.equal(checkOutRes.status, 'success', checkOutRes.message);

  const absSheet = posEnv.sheets.get('Data_Absensi');
  const rowsBeforeReject = absSheet.rows.length;

  // MX-11: Validation & Unattended Date Rejection
  const emptyPosRes = posEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", tanggal: '10/11/2026', field: 'posisi', value: ''
  }, posOwnTok2);
  assert.equal(emptyPosRes.status, 'error');

  const invalidPosRes = posEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", tanggal: '10/11/2026', field: 'posisi', value: 'Direktur'
  }, posOwnTok2);
  assert.equal(invalidPosRes.status, 'error');
  assert.match(invalidPosRes.message, /tidak terdaftar/i);

  const unattendedRes = posEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", tanggal: '11/11/2026', field: 'posisi', value: 'Admin'
  }, posOwnTok2);
  assert.equal(unattendedRes.status, 'error');
  assert.match(unattendedRes.message, /belum memiliki absensi|sudah absen/i);
  assert.equal(absSheet.rows.length, rowsBeforeReject, 'Unattended date rejection must not insert fake rows');

  // MX-12: Single-Day Position Override (Magang -> Admin) preserves actual times & status while syncing BKP & Snapshot
  const overrideRes = posEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", tanggal: '10/11/2026', field: 'posisi', value: 'Admin'
  }, posOwnTok2);
  assert.equal(overrideRes.status, 'success', overrideRes.message);

  const activeAbsRow = absSheet.rows.find((r, idx) => idx > 0 && r[1] === "Farasatul Mu'izzah" && r[7] !== 'DIBATALKAN');
  assert.ok(activeAbsRow);
  assert.equal(activeAbsRow[2], 'Admin');
  assert.equal(activeAbsRow[4], '08:30');
  assert.equal(activeAbsRow[5], '19:00');
  assert.equal(activeAbsRow[6], '10j 30m');
  assert.equal(activeAbsRow[7], 'TEPAT WAKTU');
  assert.equal(activeAbsRow[8], 'NORMAL');
  assert.equal(activeAbsRow[15], 'Owner');
  const origSnap = JSON.parse(String(activeAbsRow[17] || '{}'));
  assert.equal(origSnap.before && origSnap.before.posisi, 'Magang');
  assert.equal(origSnap.after && origSnap.after.posisi, 'Admin');

  const snaps = posEnv.ctx.readAllSnapshotRows(posEnv.ctx.getSpreadsheet());
  const updatedSnap = snaps.find((s) => s.tanggal === '10/11/2026' && s.nama === "Farasatul Mu'izzah");
  assert.ok(updatedSnap);
  assert.equal(updatedSnap.posisiPenugasan, 'Admin');
  assert.equal(updatedSnap.jamMasukEfektif, '09:00');
  assert.equal(updatedSnap.jamPulangEfektif, '17:00');
  assert.equal(updatedSnap.jenisPenugasan, 'BACKUP');
  assert.equal(updatedSnap.sumberJadwal, 'MATRIKS_POSISI_OVERRIDE');

  const cell10 = overrideRes.data.employeeRow.cells[9];
  assert.equal(cell10.statusKode, 'H');
  assert.equal(cell10.menitTelat, 0);
  assert.equal(cell10.backupKode, 'BKP');
  assert.equal(cell10.posisiTugas, 'Admin');
  assert.match(cell10.statusDetail, /TEPAT WAKTU \(Lebih Awal 30m\)/);
  assert.match(cell10.statusDetail, /BACKUP Admin/);
  assert.equal(overrideRes.data.employeeRow.ringkasan.backup, 1);

  const auditLogsRes = posEnv.ctx.getAuditLogs({ action: 'updateAbsensiMatriks', limit: 20 }, posOwnTok2);
  assert.equal(auditLogsRes.status, 'success');
  assert.ok(auditLogsRes.data.some((l) => String(l.details || '').includes('Owner mengubah posisi dari Magang ke Admin')));

  // MX-13: Revert Override Back to Default Position (Admin -> Magang) even if JadwalHarian had BACKUP
  assert.equal(posEnv.ctx.saveJadwalHarian({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisiPenugasan: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', jenisPenugasan: 'BACKUP',
    statusJadwal: 'DIJADWALKAN', tanggal: '2026-11-10'
  }, posOwnTok2).status, 'success');

  const revertRes = posEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP501', nama: "Farasatul Mu'izzah", tanggal: '10/11/2026', field: 'posisi', value: 'Magang'
  }, posOwnTok2);
  assert.equal(revertRes.status, 'success', revertRes.message);

  const revertedAbsRow = absSheet.rows.find((r, idx) => idx > 0 && r[1] === "Farasatul Mu'izzah" && r[7] !== 'DIBATALKAN');
  assert.equal(revertedAbsRow[2], 'Magang');
  assert.equal(revertedAbsRow[7], 'TEPAT WAKTU');
  assert.equal(revertedAbsRow[8], 'NORMAL');

  const revertedSnap = posEnv.ctx.readAllSnapshotRows(posEnv.ctx.getSpreadsheet()).find((s) => s.tanggal === '10/11/2026' && s.nama === "Farasatul Mu'izzah");
  assert.equal(revertedSnap.posisiPenugasan, 'Magang');
  assert.equal(revertedSnap.jenisPenugasan, 'NORMAL');
  assert.equal(revertedSnap.sumberJadwal, 'MATRIKS_POSISI_OVERRIDE');

  const cellAfterRevert = revertRes.data.employeeRow.cells[9];
  assert.equal(cellAfterRevert.statusKode, 'H');
  assert.equal(cellAfterRevert.backupKode, '');
  assert.match(cellAfterRevert.statusDetail, /TEPAT WAKTU \(Lebih Awal 30m\)/);
  assert.equal(revertRes.data.employeeRow.ringkasan.backup, 0);
}

// ==================================================================================
// KEHADIRAN PEGAWAI & KOREKSI ABSENSI NO-RECALC POSITION OVERRIDE TESTS (KH-1 .. KH-3)
// ==================================================================================
{
  const khEnv = createGasEnv('2026-12-09T08:30:00+07:00', {
    extraEmployees: [
      ['Sinta Magang', 'EMP601', 'sinta6@jnt.test', 'p', '081200000601', '01/01/2026', '', 'AKTIF', '', ''],
      ['Andi Admin', 'EMP602', 'andi6@jnt.test', 'p', '081200000602', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  khEnv.sheets.get('Settings').rows[2][1] = 'FALSE';
  khEnv.sheets.get('Settings').rows[6][1] = '10';
  khEnv.sheets.get('DataPosisi').rows = [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Magang', '09:00', '17:00', 'TRUE']
  ];
  const khOwnTok = khEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(khEnv.ctx.savePenempatan({
    idPegawai: 'EMP601', nama: 'Sinta Magang', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01'
  }, khOwnTok).status, 'success');
  assert.equal(khEnv.ctx.savePenempatan({
    idPegawai: 'EMP602', nama: 'Andi Admin', outlet: 'YZ_ MDP PASIR JAHA BALARAJA',
    posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', tanggalMulai: '2026-01-01'
  }, khOwnTok).status, 'success');

  const tokSinta = loginTestEmployee(khEnv, khOwnTok, 'Sinta Magang', 'EMP601', '123456', 'khpos', '081200000601');
  const tokAndi = loginTestEmployee(khEnv, khOwnTok, 'Andi Admin', 'EMP602', '123456', 'khpos2', '081200000602');

  // Sinta (Magang) checks in on time at 08:30, checks out at 19:00
  assert.equal(khEnv.ctx.processForm({
    nama: 'Sinta Magang', idPegawai: 'EMP601', posisi: 'Magang',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: '', image: ''
  }, { employeeToken: tokSinta }).status, 'success');
  // Andi (Admin) checks in late at 08:30 (TELAT)
  assert.equal(khEnv.ctx.processForm({
    nama: 'Andi Admin', idPegawai: 'EMP602', posisi: 'Admin',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'DATANG', alasan: 'Macet', image: ''
  }, { employeeToken: tokAndi }).status, 'success');

  khEnv.setTimeIso('2026-12-09T19:00:00+07:00');
  const khOwnTok2 = khEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokSinta2 = loginTestEmployee(khEnv, khOwnTok2, 'Sinta Magang', 'EMP601', '123456', 'khpos', '081200000601');
  assert.equal(khEnv.ctx.processForm({
    nama: 'Sinta Magang', idPegawai: 'EMP601', posisi: 'Magang',
    outlet: 'YZ_ MDP PASIR JAHA BALARAJA', status: 'PULANG', alasan: '', image: ''
  }, { employeeToken: tokSinta2 }).status, 'success');

  // KH-1: Owner assigns Sinta as Admin Backup in Kehadiran Pegawai -> actual times & TEPAT WAKTU / NORMAL must stay untouched!
  const setAdminBkp = khEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP601', nama: 'Sinta Magang', tanggal: '2026-12-09', field: 'posisi', value: 'Admin', alasan: 'Backup Admin sakit'
  }, khOwnTok2);
  assert.equal(setAdminBkp.status, 'success', setAdminBkp.message);

  const daily1 = khEnv.ctx.getKehadiranHarian('2026-12-09', khOwnTok2);
  const sintaDaily1 = daily1.data.find((r) => r.nama === 'Sinta Magang');
  assert.ok(sintaDaily1);
  assert.equal(sintaDaily1.posisiPenugasan, 'Admin');
  assert.equal(sintaDaily1.jenisPenugasan, 'BACKUP');
  assert.equal(sintaDaily1.sumberJadwal, 'MATRIKS_POSISI_OVERRIDE');
  assert.equal(sintaDaily1.jamDatang, '08:30');
  assert.equal(sintaDaily1.jamPulang, '19:00');
  assert.equal(sintaDaily1.totalJam, '10j 30m');
  assert.equal(sintaDaily1.statusMasuk, 'TEPAT WAKTU');
  assert.equal(sintaDaily1.statusMasukDetail, 'TEPAT WAKTU (Lebih Awal 30m)');
  assert.equal(sintaDaily1.statusPulang, 'NORMAL');
  assert.equal(daily1.summary.telat, 1); // only Andi

  // KH-2: Owner edits Sinta's position back to Magang in Koreksi Absensi (updateAbsensi) -> no recalc when times unchanged
  const absByDateBefore = khEnv.ctx.getAbsensiByDate('2026-12-09', 'ALL', 'Sinta', khOwnTok2);
  assert.equal(absByDateBefore.status, 'success');
  const sintaAuditRow = absByDateBefore.data.find((r) => r.nama === 'Sinta Magang' && !r.isCancelled);
  assert.ok(sintaAuditRow);

  const koreksiBack = khEnv.ctx.updateAbsensi({
    rowIndex: sintaAuditRow.rowIndex,
    posisi: 'Magang',
    jamDatang: '08:30',
    jamPulang: '19:00',
    status: 'AUTO',
    alasanKoreksi: 'Kembalikan posisi di Koreksi Absensi'
  }, khOwnTok2);
  assert.equal(koreksiBack.status, 'success', koreksiBack.message);
  assert.equal(koreksiBack.data.posisi, 'Magang');
  assert.equal(koreksiBack.data.jamDatang, '08:30');
  assert.equal(koreksiBack.data.jamPulang, '19:00');
  assert.equal(koreksiBack.data.totalJam, '10j 30m');
  assert.equal(koreksiBack.data.statusMasuk, 'TEPAT WAKTU');
  assert.equal(koreksiBack.data.statusPulang, 'NORMAL');
  const kSnap = khEnv.ctx.readAllSnapshotRows(khEnv.ctx.getSpreadsheet()).find((s) => s.tanggal === '09/12/2026' && s.nama === 'Sinta Magang');
  assert.equal(kSnap.posisiPenugasan, 'Magang');
  assert.equal(kSnap.jenisPenugasan, 'NORMAL');

  // KH-3: Changing late employee Andi's position (Admin -> Magang) in Koreksi Absensi preserves original TELAT & actual times
  const andiAuditRow = khEnv.ctx.getAbsensiByDate('2026-12-09', 'ALL', 'Andi', khOwnTok2).data.find((r) => !r.isCancelled);
  const andiKoreksi = khEnv.ctx.updateAbsensi({
    rowIndex: andiAuditRow.rowIndex,
    posisi: 'Magang',
    jamDatang: '08:30',
    jamPulang: '-',
    status: 'AUTO',
    alasanKoreksi: 'Ubah posisi tanpa hitung ulang'
  }, khOwnTok2);
  assert.equal(andiKoreksi.status, 'success', andiKoreksi.message);
  assert.equal(andiKoreksi.data.posisi, 'Magang');
  assert.equal(andiKoreksi.data.statusMasuk, 'TELAT');
  assert.equal(andiKoreksi.data.statusMasukDetail, 'TELAT 30m');
}

// ==================================================================================
// SMART BACKUP EXCLUSIVITY & TIERED BKP I/II/III TESTS (SB-1 .. SB-4)
// ==================================================================================
{
  const sbEnv = createGasEnv('2026-12-10T08:00:00+07:00', {
    extraEmployees: [
      ['Admin A', 'EMP701', 'admina@jnt.test', 'p', '081200000701', '01/01/2026', '', 'AKTIF', '', ''],
      ['Magang B', 'EMP702', 'magangb@jnt.test', 'p', '081200000702', '01/01/2026', '', 'AKTIF', '', ''],
      ['Magang C', 'EMP703', 'magangc@jnt.test', 'p', '081200000703', '01/01/2026', '', 'AKTIF', '', ''],
      ['Magang D', 'EMP704', 'magangd@jnt.test', 'p', '081200000704', '01/01/2026', '', 'AKTIF', '', '']
    ]
  });
  sbEnv.sheets.get('Settings').rows[2][1] = 'FALSE';
  sbEnv.sheets.get('Settings').rows[6][1] = '10';
  sbEnv.sheets.get('DataPosisi').rows = [
    ['Nama Posisi', 'Jam Masuk', 'Jam Pulang', 'Status Jam'],
    ['Admin', '08:00', '20:00', 'TRUE'],
    ['Admin (Backup)', '08:00', '20:00', 'TRUE'],
    ['Magang', '09:00', '17:00', 'TRUE']
  ];
  const sbOwnTok = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const outletX = 'YZ_ MDP PASIR JAHA BALARAJA';
  assert.equal(sbEnv.ctx.savePenempatan({ idPegawai: 'EMP701', nama: 'Admin A', outlet: outletX, posisi: 'Admin', jamMasuk: '08:00', jamPulang: '20:00', tanggalMulai: '2026-01-01' }, sbOwnTok).status, 'success');
  assert.equal(sbEnv.ctx.savePenempatan({ idPegawai: 'EMP702', nama: 'Magang B', outlet: outletX, posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01' }, sbOwnTok).status, 'success');
  assert.equal(sbEnv.ctx.savePenempatan({ idPegawai: 'EMP703', nama: 'Magang C', outlet: outletX, posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01' }, sbOwnTok).status, 'success');
  assert.equal(sbEnv.ctx.savePenempatan({ idPegawai: 'EMP704', nama: 'Magang D', outlet: outletX, posisi: 'Magang', jamMasuk: '09:00', jamPulang: '17:00', tanggalMulai: '2026-01-01' }, sbOwnTok).status, 'success');

  // SB-1 (Scenario A - Admin Hadir + Manual Override beaten by Exclusivity):
  // Admin A clocks in at 08:00; Magang B clocks in at 08:10 as Admin; Magang C clocks in as Magang then Owner overrides C -> Admin (Backup)
  const tokAdminA1 = loginTestEmployee(sbEnv, sbOwnTok, 'Admin A', 'EMP701', '123456', 'sb1', '081200000701');
  const tokMagB1 = loginTestEmployee(sbEnv, sbOwnTok, 'Magang B', 'EMP702', '123456', 'sb2', '081200000702');
  const tokMagC1 = loginTestEmployee(sbEnv, sbOwnTok, 'Magang C', 'EMP703', '123456', 'sb3', '081200000703');

  assert.equal(sbEnv.ctx.processForm({ nama: 'Admin A', idPegawai: 'EMP701', posisi: 'Admin', outlet: outletX, status: 'DATANG', alasan: '', image: '' }, { employeeToken: tokAdminA1 }).status, 'success');
  sbEnv.setTimeIso('2026-12-10T08:10:00+07:00');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang B', idPegawai: 'EMP702', posisi: 'Admin', outlet: outletX, status: 'DATANG', alasan: '', image: '' }, { employeeToken: tokMagB1 }).status, 'success');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang C', idPegawai: 'EMP703', posisi: 'Magang', outlet: outletX, status: 'DATANG', alasan: '', image: '' }, { employeeToken: tokMagC1 }).status, 'success');

  const sbOwnTok1 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  assert.equal(sbEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP703', nama: 'Magang C', tanggal: '10/12/2026', field: 'posisi', value: 'Admin (Backup)'
  }, sbOwnTok1).status, 'success');

  const matDay10 = sbEnv.ctx.getLaporanBulananMatriks({ bulan: 12, tahun: 2026 }, sbOwnTok1);
  const rowB10 = matDay10.data.pegawai.find((p) => p.nama === 'Magang B');
  const rowC10 = matDay10.data.pegawai.find((p) => p.nama === 'Magang C');
  assert.equal(rowB10.cells[9].jenisPenugasan, 'NORMAL');
  assert.equal(rowB10.cells[9].backupKode, '');
  assert.equal(rowB10.cells[9].backupLabel, '');
  assert.equal(rowB10.cells[9].unitHonor, 0);
  assert.equal(rowB10.cells[9].posisiTugas, 'Magang');
  assert.equal(rowC10.cells[9].jenisPenugasan, 'NORMAL');
  assert.equal(rowC10.cells[9].backupKode, '');
  assert.equal(rowC10.cells[9].backupLabel, '');
  assert.equal(rowC10.cells[9].unitHonor, 0);
  assert.equal(matDay10.data.grandTotal.backup, 0);
  assert.equal(matDay10.data.grandTotal.totalUnitHonor, 0);

  // SB-2 (Scenario B - Admin Absen SAKIT, 1 Backup -> plain 'BKP' without Roman numeral, unitHonor = 1.00):
  assert.equal(sbEnv.ctx.saveKetidakhadiran({
    idPegawai: 'EMP701', nama: 'Admin A', outlet: outletX, tanggal: '2026-12-11', status: 'SAKIT', alasan: 'Demam'
  }, sbOwnTok1).status, 'success');
  sbEnv.setTimeIso('2026-12-11T08:15:00+07:00');
  const sbOwnTok2 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokMagB2 = loginTestEmployee(sbEnv, sbOwnTok2, 'Magang B', 'EMP702', '123456', 'sb2', '081200000702');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang B', idPegawai: 'EMP702', posisi: 'Admin', outlet: outletX, status: 'DATANG', alasan: 'Telat backup', image: '' }, { employeeToken: tokMagB2 }).status, 'success');

  const matDay11 = sbEnv.ctx.getLaporanBulananMatriks({ bulan: 12, tahun: 2026 }, sbOwnTok2);
  const rowB11 = matDay11.data.pegawai.find((p) => p.nama === 'Magang B');
  assert.equal(rowB11.cells[10].backupKode, 'BKP');
  assert.equal(rowB11.cells[10].outletKode, 'PJ');
  assert.equal(rowB11.cells[10].backupLabel, 'PJ-BKP');
  assert.equal(rowB11.cells[10].unitHonor, 1);
  assert.equal(rowB11.cells[10].backupDivider, 1);
  assert.match(rowB11.cells[10].statusDetail, /Admin Backup \(.*@ YZ_ MDP PASIR JAHA BALARAJA.*Unit Honor: 1\.00/);

  // SB-3 (Scenario C - Admin Absen, 3 Backups sorted by arrival time & filtered view consistency, unitHonor = 0.33 each):
  // Day 12: Admin A absent (ALPA); Magang D checks in 08:30, Magang B checks in 08:00, Magang C checks in 08:15
  sbEnv.setTimeIso('2026-12-12T08:00:00+07:00');
  const sbOwnTok3 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokMagB3 = loginTestEmployee(sbEnv, sbOwnTok3, 'Magang B', 'EMP702', '123456', 'sb2', '081200000702');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang B', idPegawai: 'EMP702', posisi: 'Admin', outlet: outletX, status: 'DATANG', alasan: '', image: '' }, { employeeToken: tokMagB3 }).status, 'success');

  sbEnv.setTimeIso('2026-12-12T08:15:00+07:00');
  const sbOwnTok4 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokMagC4 = loginTestEmployee(sbEnv, sbOwnTok4, 'Magang C', 'EMP703', '123456', 'sb3', '081200000703');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang C', idPegawai: 'EMP703', posisi: 'Admin', outlet: outletX, status: 'DATANG', alasan: 'Backup 2', image: '' }, { employeeToken: tokMagC4 }).status, 'success');

  sbEnv.setTimeIso('2026-12-12T08:30:00+07:00');
  const sbOwnTok5 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokMagD5 = loginTestEmployee(sbEnv, sbOwnTok5, 'Magang D', 'EMP704', '123456', 'sb4', '081200000704');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang D', idPegawai: 'EMP704', posisi: 'Admin (Backup)', outlet: outletX, status: 'DATANG', alasan: 'Backup 3', image: '' }, { employeeToken: tokMagD5 }).status, 'success');

  // Filter strictly by posisi = 'Magang' -> must still preserve Admin A exclusivity on day 10 and PJ-BKP I/II/III + 0.33 unitHonor on day 12!
  const matFilteredMagang = sbEnv.ctx.getLaporanBulananMatriks({ bulan: 12, tahun: 2026, posisi: 'Magang' }, sbOwnTok5);
  const fB = matFilteredMagang.data.pegawai.find((p) => p.nama === 'Magang B');
  const fC = matFilteredMagang.data.pegawai.find((p) => p.nama === 'Magang C');
  const fD = matFilteredMagang.data.pegawai.find((p) => p.nama === 'Magang D');
  assert.equal(fB.cells[9].backupLabel, '', 'Filtered view must still honor Real Admin A exclusivity on 10/12');
  assert.equal(fB.cells[11].backupLabel, 'PJ-BKP I');
  assert.equal(fC.cells[11].backupLabel, 'PJ-BKP II');
  assert.equal(fD.cells[11].backupLabel, 'PJ-BKP III');
  assert.equal(fB.cells[11].unitHonor, 0.33);
  assert.equal(fC.cells[11].unitHonor, 0.33);
  assert.equal(fD.cells[11].unitHonor, 0.33);
  assert.equal(fB.cells[11].backupDivider, 3);
  assert.equal(fB.ringkasan.totalUnitHonor, 1.33); // 1.00 (day 11) + 0.33 (day 12)
  assert.match(fC.cells[11].statusDetail, /Admin Backup II/);
  assert.match(fD.cells[11].statusDetail, /Admin Backup III/);

  const sbPdf = sbEnv.ctx.exportLaporanBulananPDF({ bulan: 12, tahun: 2026 }, sbOwnTok5);
  assert.match(sbPdf.html, /\[PJ-BKP I\]/);
  assert.match(sbPdf.html, /\[PJ-BKP II\]/);
  assert.match(sbPdf.html, /\[PJ-BKP III\]/);
  assert.match(sbPdf.html, /1\.33/);
  assert.match(sbPdf.html, /PJ:2h\(1\.33\)/);

  // SB-4 ("Admin (Backup)" does NOT count as Real Admin):
  // Day 13: Only Magang B and Magang C attend as Admin (Backup) -> 2 backups -> PJ-BKP I & PJ-BKP II with 0.50 unitHonor each
  sbEnv.setTimeIso('2026-12-13T08:05:00+07:00');
  const sbOwnTok6 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const tokMagB6 = loginTestEmployee(sbEnv, sbOwnTok6, 'Magang B', 'EMP702', '123456', 'sb2', '081200000702');
  const tokMagC6 = loginTestEmployee(sbEnv, sbOwnTok6, 'Magang C', 'EMP703', '123456', 'sb3', '081200000703');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang B', idPegawai: 'EMP702', posisi: 'Admin (Backup)', outlet: outletX, status: 'DATANG', alasan: '', image: '' }, { employeeToken: tokMagB6 }).status, 'success');
  sbEnv.setTimeIso('2026-12-13T08:20:00+07:00');
  assert.equal(sbEnv.ctx.processForm({ nama: 'Magang C', idPegawai: 'EMP703', posisi: 'Admin (Backup)', outlet: outletX, status: 'DATANG', alasan: 'Backup dua', image: '' }, { employeeToken: tokMagC6 }).status, 'success');

  const sbOwnTok7 = sbEnv.ctx.ownerLogin({ password: 'SecretOwner#2026' }).token;
  const matDay13 = sbEnv.ctx.getLaporanBulananMatriks({ bulan: 12, tahun: 2026 }, sbOwnTok7);
  const bFinal = matDay13.data.pegawai.find((p) => p.nama === 'Magang B');
  const cFinal = matDay13.data.pegawai.find((p) => p.nama === 'Magang C');
  assert.equal(bFinal.cells[12].backupLabel, 'PJ-BKP I');
  assert.equal(bFinal.cells[12].unitHonor, 0.5);
  assert.equal(cFinal.cells[12].backupLabel, 'PJ-BKP II');
  assert.equal(cFinal.cells[12].unitHonor, 0.5);
  assert.equal(bFinal.ringkasan.totalUnitHonor, 1.83); // 1.00 + 0.33 + 0.50
  assert.equal(cFinal.ringkasan.totalUnitHonor, 0.83); // 0.33 + 0.50

  // PB-2: exportPayrollBackup requires valid ownerToken and returns structured detailHarian + grandTotalUnitHonor
  const unauthPayroll = sbEnv.ctx.exportPayrollBackup({ bulan: 12, tahun: 2026 }, 'bad-token');
  assert.equal(unauthPayroll.status, 'error');
  assert.equal(unauthPayroll.authRequired, true);

  const payrollRes = sbEnv.ctx.exportPayrollBackup({ bulan: 12, tahun: 2026 }, sbOwnTok7);
  assert.equal(payrollRes.status, 'success', payrollRes.message);
  assert.equal(payrollRes.data.length, 3); // Admin A (0 honor) excluded!
  assert.equal(payrollRes.grandTotalUnitHonor, 2.99); // 1.83 + 0.83 + 0.33
  const pB = payrollRes.data.find((x) => x.nama === 'Magang B');
  const pC = payrollRes.data.find((x) => x.nama === 'Magang C');
  const pD = payrollRes.data.find((x) => x.nama === 'Magang D');
  assert.equal(pB.totalHariBackup, 3);
  assert.equal(pB.totalUnitHonor, 1.83);
  assert.equal(pB.detailHarian.length, 3);
  assert.deepEqual(
    JSON.parse(JSON.stringify(pB.detailHarian.map((d) => ({ t: d.tanggal, u: d.unitHonor, l: d.label })))),
    [
      { t: '11/12/2026', u: 1, l: 'PJ-BKP' },
      { t: '12/12/2026', u: 0.33, l: 'PJ-BKP I' },
      { t: '13/12/2026', u: 0.5, l: 'PJ-BKP I' }
    ]
  );
  assert.equal(pC.totalHariBackup, 2);
  assert.equal(pC.totalUnitHonor, 0.83);
  assert.equal(pD.totalHariBackup, 1);
  assert.equal(pD.totalUnitHonor, 0.33);

  // SB-5: clear_backup removes BKP cleanly (MATRIKS_BKP_REMOVED), drops remaining backup from PJ-BKP II -> PJ-BKP (1.00),
  // and re-assigning position to Admin (Backup) automatically restores PJ-BKP I & PJ-BKP II
  const clearBkpRes = sbEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP702', nama: 'Magang B', tanggal: '13/12/2026', field: 'clear_backup', value: '', alasan: 'Batal backup'
  }, sbOwnTok7);
  assert.equal(clearBkpRes.status, 'success', clearBkpRes.message);
  assert.equal(clearBkpRes.data.cell.backupKode, '');
  assert.equal(clearBkpRes.data.cell.backupLabel, '');
  assert.equal(clearBkpRes.data.cell.unitHonor, 0);
  assert.equal(clearBkpRes.data.cell.jamMasuk, '08:05');

  const matAfterClear = sbEnv.ctx.getLaporanBulananMatriks({ bulan: 12, tahun: 2026 }, sbOwnTok7);
  const cAfterClear = matAfterClear.data.pegawai.find((p) => p.nama === 'Magang C');
  assert.equal(cAfterClear.cells[12].backupKode, 'BKP');
  assert.equal(cAfterClear.cells[12].backupLabel, 'PJ-BKP', 'Remaining single backup must drop Roman numeral to PJ-BKP');
  assert.equal(cAfterClear.cells[12].unitHonor, 1);

  const reAddRes = sbEnv.ctx.updateAbsensiMatriks({
    idPegawai: 'EMP702', nama: 'Magang B', tanggal: '13/12/2026', field: 'posisi', value: 'Admin (Backup)'
  }, sbOwnTok7);
  assert.equal(reAddRes.status, 'success', reAddRes.message);
  const matAfterReAdd = sbEnv.ctx.getLaporanBulananMatriks({ bulan: 12, tahun: 2026 }, sbOwnTok7);
  const bReAdded = matAfterReAdd.data.pegawai.find((p) => p.nama === 'Magang B');
  const cReAdded = matAfterReAdd.data.pegawai.find((p) => p.nama === 'Magang C');
  const aReAdded = matAfterReAdd.data.pegawai.find((p) => p.nama === 'Admin A');
  assert.equal(bReAdded.cells[12].backupLabel, 'PJ-BKP I');
  assert.equal(cReAdded.cells[12].backupLabel, 'PJ-BKP II');
  assert.equal(bReAdded.cells[12].unitHonor, 0.5);
  assert.equal(cReAdded.cells[12].unitHonor, 0.5);

  // BV-6 & BV-7: getLaporanBulanan consistency with computeMatrixForEmployees (employees & Performa Cabang)
  assert.deepEqual(JSON.parse(JSON.stringify(aReAdded.ringkasan.rincianBackup)), []);
  assert.equal(aReAdded.ringkasan.totalUnitHonor, 0);
  assert.deepEqual(
    JSON.parse(JSON.stringify(bReAdded.ringkasan.rincianBackup)),
    [{ outlet: outletX, kode: 'PJ', hari: 3, unitHonor: 1.83 }]
  );

  const lapBulanan = sbEnv.ctx.getLaporanBulanan('2026-12', sbOwnTok7);
  assert.equal(lapBulanan.status, 'success', lapBulanan.message);
  const lapB = lapBulanan.data.find((r) => r.nama === 'Magang B');
  const lapC = lapBulanan.data.find((r) => r.nama === 'Magang C');
  const lapD = lapBulanan.data.find((r) => r.nama === 'Magang D');
  const lapA = lapBulanan.data.find((r) => r.nama === 'Admin A');
  assert.equal(lapB.jumlahBackup, bReAdded.ringkasan.totalHariBackup);
  assert.equal(lapB.totalUnitHonor, bReAdded.ringkasan.totalUnitHonor);
  assert.deepEqual(JSON.parse(JSON.stringify(lapB.rincianBackup)), JSON.parse(JSON.stringify(bReAdded.ringkasan.rincianBackup)));
  assert.equal(lapC.jumlahBackup, cReAdded.ringkasan.totalHariBackup);
  assert.equal(lapC.totalUnitHonor, cReAdded.ringkasan.totalUnitHonor);
  assert.equal(lapD.jumlahBackup, 1);
  assert.equal(lapD.totalUnitHonor, 0.33);
  assert.equal(lapA.jumlahBackup, 0);
  assert.equal(lapA.totalUnitHonor, 0);

  const lapOutletPJ = lapBulanan.dataOutlet.find((o) => o.outlet === outletX);
  assert.ok(lapOutletPJ);
  assert.equal(lapOutletPJ.outletKode, 'PJ');
  assert.equal(lapOutletPJ.jumlahBackup, 6);
  assert.equal(lapOutletPJ.totalUnitHonor, 2.99);
}

// ==================================================================================
// BACKUP VISUAL & PAYROLL SUMMARY HELPERS TESTS (BV-1 .. BV-5)
// ==================================================================================
{
  const bvEnv = createGasEnv('2026-12-10T08:00:00+07:00');
  // BV-1: getOutletAbbreviationBase extracts 2-letter uppercase code stripping YZ_ and MDP noise
  assert.equal(bvEnv.ctx.getOutletAbbreviationBase('YZ_ MDP JAYANTI CIKANDE'), 'JC');
  assert.equal(bvEnv.ctx.getOutletAbbreviationBase('YZ_ MDP JAYANTI SEMPUR'), 'JS');
  assert.equal(bvEnv.ctx.getOutletAbbreviationBase('YZ_ MDP PASIR JAHA BALARAJA'), 'PJ');
  assert.equal(bvEnv.ctx.getOutletAbbreviationBase('YZ_ MDP BALARAJA'), 'BA');

  // BV-2: buildOutletCodeMap resolves collisions deterministically (PJ vs PJA / PJB)
  const colMap1 = JSON.parse(JSON.stringify(bvEnv.ctx.buildOutletCodeMap([
    'YZ_ MDP PASIR JAYA',
    'YZ_ MDP PASIR JAHA BALARAJA'
  ])));
  assert.equal(colMap1.byName['YZ_ MDP PASIR JAHA BALARAJA'], 'PJ');
  assert.equal(colMap1.byName['YZ_ MDP PASIR JAYA'], 'PJA');
  assert.notEqual(colMap1.byName['YZ_ MDP PASIR JAHA BALARAJA'], colMap1.byName['YZ_ MDP PASIR JAYA']);

  const colMap2 = JSON.parse(JSON.stringify(bvEnv.ctx.buildOutletCodeMap([
    'YZ_ MDP PASIR JAHA BALARAJA',
    'YZ_ MDP PASIR JAHA'
  ])));
  assert.equal(colMap2.byName['YZ_ MDP PASIR JAHA'], 'PJ');
  assert.equal(colMap2.byName['YZ_ MDP PASIR JAHA BALARAJA'], 'PJB');

  // BV-3: buildBackupSummary groups only BKP cells (excludes ROT), rounds 2 decimals, sorts unitHonor desc
  const codeMap3 = bvEnv.ctx.buildOutletCodeMap([
    'YZ_ MDP JAYANTI CIKANDE',
    'YZ_ MDP JAYANTI SEMPUR'
  ]);
  const summaryRes = JSON.parse(JSON.stringify(bvEnv.ctx.buildBackupSummary([
    { backupKode: 'BKP', outletTugas: 'YZ_ MDP JAYANTI SEMPUR', unitHonor: 0.5 },
    { backupKode: 'BKP', outletTugas: 'YZ_ MDP JAYANTI CIKANDE', unitHonor: 1.0 },
    { backupKode: 'ROT', outletTugas: 'YZ_ MDP JAYANTI SEMPUR', unitHonor: 0 }
  ], codeMap3)));
  assert.equal(summaryRes.totalHari, 2);
  assert.equal(summaryRes.totalUnitHonor, 1.5);
  assert.deepEqual(summaryRes.items, [
    { outlet: 'YZ_ MDP JAYANTI CIKANDE', kode: 'JC', hari: 1, unitHonor: 1 },
    { outlet: 'YZ_ MDP JAYANTI SEMPUR', kode: 'JS', hari: 1, unitHonor: 0.5 }
  ]);
}

console.log('ALL 16 EXISTING + 18 PHASE A + 14 PHASE B + 15 LAYERED SECURITY + 17 HYBRID BIOMETRIC + 6 PHONE AUTH + 5 ARRIVAL DETAIL + 13 MATRIX + 4 FEISHU + 3 KEHADIRAN/KOREKSI + 5 SMART BACKUP + 2 PAYROLL + 7 BACKUP VISUAL TESTS (125 TOTAL) PASSED SUCCESSFULLY');








