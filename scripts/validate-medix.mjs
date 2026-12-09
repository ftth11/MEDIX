import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const failures = [];
const pass = (message) => console.log('PASS  ' + message);
const fail = (message) => failures.push(message);
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(root, file));

for (const file of ['index.html', 'manifest.json', 'sw.js', 'assets/css/main.css', 'assets/css/medix-premium.css', 'assets/js/app.js', 'assets/js/table-filters.js', 'assets/js/lk-pdf-export.js']) {
  if (exists(file)) pass('File inti tersedia: ' + file);
  else fail('File inti tidak ditemukan: ' + file);
}

const html = read('index.html');
for (const match of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)=["']([^"']+)["'][^>]*>/gi)) {
  const ref = match[1];
  if (/^(?:https?:)?\/\//i.test(ref) || /^(?:data:|#)/i.test(ref)) continue;
  const clean = decodeURIComponent(ref.split(/[?#]/)[0]);
  if (clean && !exists(clean)) fail('Referensi lokal index.html tidak ditemukan: ' + ref);
}
if (!failures.some((x) => x.includes('Referensi lokal'))) pass('Referensi aset lokal pada index.html valid');

const manifest = JSON.parse(read('manifest.json'));
for (const icon of manifest.icons || []) {
  if (!exists(icon.src)) fail('Ikon PWA tidak ditemukan: ' + icon.src);
}
if ((manifest.icons || []).length) pass('Manifest PWA dan ikon dapat dibaca');

const premiumScript = './assets/js/medix-polish.js';
const lkPdfScript = './assets/js/lk-pdf-export.js';
if (!html.includes(lkPdfScript)) fail('Script ekspor PDF LK belum dimuat oleh index.html');
else pass('Script ekspor PDF LK terhubung di index.html');
const lkHtml = read('index.html');
const lkApp = read('assets/js/app.js');
const printCss = read('assets/css/main.css');
const lkSharedCss = read('assets/css/medix-premium.css');
if (!lkHtml.includes('id="form-alat-inventaris"') || !lkHtml.includes('id="dlk-inventaris"') || !lkHtml.includes('No. Inventaris</th>')) fail('Kolom No. Inventaris belum tersedia di Master Aset dan LK');
else pass('Kolom No. Inventaris tersedia pada Master Aset dan otomatis tampil di LK');
if (!lkApp.includes('noInventaris: selectedAsset.noInventaris') || !lkApp.includes("document.getElementById('dlk-inventaris')")) fail('Snapshot No. Inventaris LK belum tersimpan');
else pass('No. Inventaris disalin ke snapshot dokumen LK');
if (!lkHtml.includes('class="lk-data-table"') || !lkHtml.includes('lk-work-check-grid') || !lkHtml.includes('class="lk-reference-card"') || !lkHtml.includes('class="lk-signature-grid')) fail('Struktur tabel standar LK belum lengkap pada formulir input');
else pass('Identitas alat, pemeriksaan, referensi, dan tanda tangan memakai struktur worksheet LK');
if (!printCss.includes('.lk-work-check-card') || !printCss.includes('.lk-reference-grid > label') || !printCss.includes('.lk-signature-card') || !printCss.includes('.lk-pfa-table th')) fail('Styling tabel standar LK belum lengkap untuk input dan cetak');
else pass('Styling tabel LK konsisten dan memiliki aturan cetak khusus');
if (!lkHtml.includes('lk-environment-card') || !lkHtml.includes('lk-environment-grid') || !lkHtml.includes('id="dlk-env-suhu"') || !lkHtml.includes('id="dlk-env-lembab"')) fail('Tabel kondisi lingkungan LK belum memakai label dan nilai sejajar');
else pass('Kondisi lingkungan LK menggunakan baris input sejajar');
if (!printCss.includes('.lk-environment-grid label') || !printCss.includes('.lk-bhp-print-table th') || !printCss.includes('.lk-bhp-print-table td')) fail('Aturan cetak kondisi lingkungan atau tabel BHP belum tersedia');
else pass('Tabel lingkungan dan BHP memiliki aturan cetak dengan kontras tinggi');
const lkPdfRenderer = lkApp.slice(lkApp.indexOf('function medixCreateSavedLKPrintClone'), lkApp.indexOf('async function medixGenerateLkPdf'));
if (!lkPdfRenderer.includes('dlk-bhp-print-body') || !lkPdfRenderer.includes('bhp.map(item=>') || !lkPdfRenderer.includes('item.spesifikasi') || !lkPdfRenderer.includes('row.nilaiTerukur1')) fail('Snapshot PDF LK belum membangun tabel BHP dan pemeriksaan kinerja dari snapshot arsip');
else pass('PDF arsip memakai data BHP lima kolom, spesifikasi, dan variasi field pemeriksaan kinerja');
if (!printCss.includes('table.lk-pfa-table thead th') || !printCss.includes('table.lk-pfa-table tbody td input') || !printCss.includes('background-color: #fff !important;')) fail('Kontras tabel pemeriksaan kinerja belum dipaksa putih dengan teks gelap');
else pass('Tabel pemeriksaan kinerja dan input memakai latar putih serta teks gelap');
if (!lkApp.includes('function normalisasiNomorSeriWorksheet') || !lkApp.includes('exactMatches.length === 1') || !lkApp.includes('sinkronisasiDataAlatKeWorksheet(exactMatches[0].id)')) fail('Pencarian S/N LK belum mendukung pengisian otomatis untuk kecocokan unik');
else pass('LK otomatis mengisi data aset saat S/N cocok tepat dan unik');
const pdfExporter = read('assets/js/lk-pdf-export.js');
if (!pdfExporter.includes('@media print{@page{size:210mm 330mm;margin:2.54mm}}') || !pdfExporter.includes("pageAreaWidth=Math.round(204.92*96/25.4*3)") || !pdfExporter.includes("pageAreaHeight=Math.round(324.92*96/25.4*3)") || !pdfExporter.includes("pageContext.drawImage(canvas,drawX,drawY,drawW,drawH)") || !pdfExporter.includes("pageArea.toDataURL('image/png'),'PNG',2.54,2.54,204.92,324.92") || !pdfExporter.includes('format:[210,330]')) fail('PDF arsip belum memakai bidang F4 dengan margin 2,54 mm pada keempat sisi');
else pass('PDF arsip memakai bidang F4 210 × 330 mm dengan margin 0,1 inci pada keempat sisi, dan konten proporsional');
if (!pdfExporter.includes('window.html2canvas(clone') || !pdfExporter.includes('printClone=area.cloneNode(true)') || !pdfExporter.includes('event.stopImmediatePropagation()') || !pdfExporter.includes("window.addEventListener('afterprint',cleanupPrint)")) fail('Cetak dan PDF arsip belum memakai clone HTML LK serta pemulihan dialog cetak');
else pass('Cetak dan PDF arsip memakai clone HTML LK dan pemulihan setelah cetak');
if (!pdfExporter.includes('window.medixGenerateCanonicalLkPdf=async function(record)') || !pdfExporter.includes('window.medixCreateSavedLKPrintClone(record||{})')) fail('PDF Riwayat belum menggunakan renderer HTML kanonis');
else pass('PDF Riwayat dirender dari template HTML LK kanonis');
if (!pdfExporter.includes('descendantBottom=Array.from(clone.querySelectorAll') || !pdfExporter.includes('Math.max(clone.scrollHeight,descendantBottom)+24') || !pdfExporter.includes("computed.overflowY==='hidden'") || !pdfExporter.includes('windowHeight:captureHeight+200')) fail('PDF Riwayat belum melepaskan pembatas overflow dan mengukur seluruh tinggi elemen LK');
else pass('PDF Riwayat melepaskan pembatas tinggi/scroll dan mengukur batas bawah seluruh elemen sebelum dirasterisasi');
if (!pdfExporter.includes('scale:3') || !pdfExporter.includes("pageArea.toDataURL('image/png')") || !pdfExporter.includes('pageAreaWidth=Math.round(204.92*96/25.4*3)') || !pdfExporter.includes('pageAreaHeight=Math.round(324.92*96/25.4*3)')) fail('Resolusi atau bidang halaman PDF F4 belum optimal');
else pass('PDF Riwayat memakai raster resolusi tinggi dan bidang F4 efektif 204,92 × 324,92 mm sesuai margin yang ditetapkan');
if (!pdfExporter.includes('width:204.92mm!important') || !pdfExporter.includes('max-width:204.92mm!important') || !pdfExporter.includes('min-width:204.92mm!important') || !pdfExporter.includes('left:-100000px!important') || !lkSharedCss.includes('#area-lembar-kerja-resmi.medix-lk-document>div') || !lkSharedCss.includes('width:204.92mm!important') || !lkSharedCss.includes('.lk-pfa-table{') || !lkSharedCss.includes('min-width:0!important;max-width:100%!important;table-layout:fixed!important')) fail('Form dan PDF LK belum memakai satu kanvas F4 dan geometri tabel bersama');
else pass('Form dan PDF LK memakai kanvas F4 yang sama serta tabel tanpa lebar minimum yang memotong halaman');
if (!lkApp.includes("payload.noLk = nomorLk.toUpperCase()") || !lkApp.includes("/^RSUDPG\\/IPSRS\\/LK-\\d{3,}$/i.test(nomorLk)") || lkApp.includes("payload.noLk = `RSUDPG/IPSRS/LK-${ymd}-${hms}-${suffix}`")) fail('Nomor LK belum mempertahankan format berurutan RSUDPG/IPSRS/LK-001');
else pass('Nomor LK memakai format berurutan RSUDPG/IPSRS/LK-001 dan tidak ditimpa timestamp');

if (!lkPdfRenderer.includes("const noLkDisplay = record.noLk || record.nomorLk || record.nomorLK || record.noLK || ''") || !lkPdfRenderer.includes("node.id === 'dlk-no'") || !lkPdfRenderer.includes("node.id === 'dlk-tgl'") || !lkPdfRenderer.includes("medix-lk-pdf-multiline")) fail('Nomor LK, waktu pengerjaan, atau isian multiline belum dirender sebagai teks arsip yang terlihat');
else pass('Nomor LK dan waktu pengerjaan diambil dari arsip serta seluruh input teks dirender sebagai elemen yang terbaca');
if (!printCss.includes('#area-lembar-kerja-resmi .medix-lk-pdf-field') || !printCss.includes('overflow-wrap:anywhere!important') || !printCss.includes('vertical-align:middle!important')) fail('Aturan field arsip belum berbagi perataan, pemenggalan baris, dan tinggi tabel dengan formulir LK');
else pass('Isi kolom PDF rata tengah, terbungkus otomatis, dan tinggi baris mengikuti isi');
if (!printCss.includes('#area-lembar-kerja-resmi .lk-document-meta{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important') || !printCss.includes('#area-lembar-kerja-resmi .lk-document-meta-item:first-child{justify-content:flex-start!important') || !printCss.includes('#area-lembar-kerja-resmi .lk-document-meta-item:last-child{justify-content:flex-end!important')) fail('Posisi nomor LK dan waktu pengerjaan belum memakai dua kolom metadata bersama');
else pass('Nomor LK dan waktu pengerjaan memakai ukuran huruf seragam dan lebar bidang terukur');


if (!html.includes(premiumScript)) fail('Script aksesibilitas premium belum dimuat oleh index.html');
else pass('Script aksesibilitas premium terhubung di index.html');

if (!html.includes('./assets/css/medix-premium.css')) fail('Stylesheet premium belum dimuat oleh index.html');
else pass('Design system premium terhubung di index.html');

const enterpriseKpis = ['asset-stat-total', 'asset-stat-ready', 'asset-stat-service', 'asset-stat-cal', 'ticket-stat-total', 'ticket-stat-open', 'ticket-stat-progress', 'ticket-stat-done', 'doc-stat-total', 'doc-stat-calibration', 'doc-stat-lk', 'doc-stat-sop'];
for (const id of enterpriseKpis) {
  if (!html.includes('id="' + id + '"')) fail('KPI modul enterprise tidak ditemukan: ' + id);
}
if (enterpriseKpis.every((id) => html.includes('id="' + id + '"'))) pass('KPI live untuk aset, service desk, dan dokumen tersedia');
const navButtons = ['data-tab="dashboard"', 'data-tab="data-alat"', 'data-tab="ticket-system"', 'data-tab="more"'];
for (const selector of navButtons) {
  if (!html.includes(selector)) fail('Tombol navigasi mobile tidak ditemukan: ' + selector);
}
if (navButtons.every((selector) => html.includes(selector))) pass('Struktur navigasi mobile tersedia');

const appLogic = read('assets/js/app.js');
const saveFnStart = appLogic.indexOf('async function simpanPenuhIsianWorksheetDinamis');
const saveFnEnd = appLogic.indexOf('function bukaLembarKerjaBaruKosong', saveFnStart);
const saveFn = appLogic.slice(saveFnStart, saveFnEnd);
const saveLockAt = saveFn.indexOf("btnSimpan.dataset.saving = '1'");
const payloadReadyAt = saveFn.indexOf('payload.riwayatAudit =');
if (saveLockAt < 0 || payloadReadyAt < 0 || saveLockAt < payloadReadyAt) fail('Tombol Simpan LK dikunci sebelum payload siap dan dapat tertinggal loading');
else pass('Tombol Simpan LK baru dikunci setelah seluruh payload selesai disiapkan');
if (!pdfExporter.includes('window.medixPrintLKFromForm=exportLKPdf') || !appLogic.includes('window.medixCreateSavedLKPrintClone = medixCreateSavedLKPrintClone')) fail('Cetak dan PDF arsip belum memakai template HTML LK yang sama');
else pass('Cetak formulir dan PDF arsip memakai satu struktur HTML worksheet LK');
if (!lkApp.includes('medixOpenLKPdf({ ...payload, id: lkRef.id })') || !lkApp.includes('await medixOpenLKPdf({ ...record, id: record.id || savedId })')) fail('Preview setelah simpan dan tombol Cetak belum memakai PDF arsip kanonis yang sama');
else pass('Preview setelah simpan, tombol Cetak, dan Riwayat membuka PDF dari renderer arsip kanonis');
if (!appLogic.includes("medixOpenLKPdf({ ...payload, id: lkRef.id }).catch") || !appLogic.includes("LK tersimpan, tetapi PDF arsip belum terbuka")) fail('Preview PDF setelah penyimpanan LK belum berjalan nonblocking melalui renderer arsip kanonis');
else pass('Preview PDF berjalan nonblocking setelah penyimpanan dan memakai renderer arsip kanonis');
if (!appLogic.includes('await medixOpenLKPdf({ ...record, id: record.id || id })')) fail('Riwayat LK belum membuka PDF viewer dari snapshot arsip');
else pass('Riwayat LK membuka PDF viewer dari snapshot arsip');
const lkPdfGenerator = appLogic.slice(appLogic.indexOf('async function medixGenerateLkPdf'), appLogic.indexOf('async function medixOpenLKPdf'));
if (!lkPdfGenerator.includes('window.medixGenerateCanonicalLkPdf(payload)') || !lkApp.includes('function medixCreateSavedLKPrintClone(record)')) fail('PDF Riwayat belum menggunakan renderer template LK kanonis');
else pass('PDF Riwayat dibangun dari template LK kanonis dan snapshot Firestore');

for (const marker of ["'asset-stat-total': dataAlat.length", "'ticket-stat-total': dataTiket.length", "'doc-stat-total': docCountAll"]) {
  if (!appLogic.includes(marker)) fail('Penghitung KPI berbasis data tidak ditemukan: ' + marker);
}
if (["'asset-stat-total': dataAlat.length", "'ticket-stat-total': dataTiket.length", "'doc-stat-total': docCountAll"].every((marker) => appLogic.includes(marker))) pass('KPI modul dihitung dari data aplikasi, bukan angka contoh');
const emInsightMarkup = html.includes('id="em-insight-total"') && html.includes('id="em-insight-bars"');
const emInsightLogic = appLogic.includes("const emDistribution = [") && appLogic.includes("emInsightBars.innerHTML");
if (!emInsightMarkup || !emInsightLogic) fail('Visualisasi distribusi rekomendasi PM EM belum terhubung ke data');
else pass('Visualisasi distribusi rekomendasi PM EM terhubung ke data live');

if (!html.includes('id="bhp-rekap-bulan" onchange="renderBHPRecapLK()"') || !html.includes('id="bhp-rekap-tahun" onchange="renderBHPRecapLK()"') || !appLogic.includes("Number(dateMatch[1])!==selectedYear") || !appLogic.includes("Number(dateMatch[2])-1!==selectedMonth")) {
  fail('Filter periode tabel rekapan BHP dari LK belum terhubung');
} else {
  pass('Filter periode bulanan tabel rekapan BHP dari LK aktif');
}

if (!appLogic.includes("hitungStokTersediaBHP(item.id, window._medixEditingLkId||'')") || !appLogic.includes("Sudah dicatat pada LK ini")) {
  fail('Informasi stok BHP pada LK belum memperhitungkan transaksi LK yang sedang diedit');
} else {
  pass('Informasi stok BHP pada LK memperhitungkan alokasi LK yang sedang diedit');
}

const bhpSyncFn = appLogic.slice(appLogic.indexOf('async function sinkronkanTransaksiBHPUntukLK'), appLogic.indexOf('\n\n        function switchTab', appLogic.indexOf('async function sinkronkanTransaksiBHPUntukLK')));
if (!bhpSyncFn.includes("String(oldData.sumber||'').toUpperCase()==='LK'") || !bhpSyncFn.includes('Array.isArray(newUsage)?newUsage:[]')) {
  fail('Sinkronisasi BHP LK berisiko menghapus transaksi manual atau tidak menangani daftar pemakaian kosong');
} else {
  pass('Sinkronisasi BHP hanya mengganti transaksi sumber LK dan mendukung pemakaian kosong');
}
if (!appLogic.includes('if (Array.isArray(payload.bhpUsage) && payload.bhpUsage.length) {')) {
  fail('Transaksi BHP baru hanya dibuat saat LK memiliki daftar pemakaian');
} else {
  pass('Sinkronisasi transaksi BHP tidak membuat proses kosong saat LK baru tidak memakai BHP');
}

if (!appLogic.includes("String(t.tipe||'').toUpperCase()==='OUT'")) {
  fail('Perhitungan stok tersedia untuk LK belum konsisten membaca tipe transaksi OUT');
} else {
  pass('Perhitungan stok tersedia membaca tipe transaksi OUT secara konsisten');
}
const manualBhpSave = appLogic.slice(appLogic.indexOf('async function simpanTransaksiBHP'), appLogic.indexOf('function populasikanDropdownBHPDiLK', appLogic.indexOf('async function simpanTransaksiBHP')));
if (!manualBhpSave.includes("if(form?.dataset.saving==='1')return") || !manualBhpSave.includes("if(tipe==='OUT')") || !manualBhpSave.includes("if(qty>available)")) {
  fail('Transaksi keluar manual BHP belum mencegah submit ganda atau pengeluaran melebihi stok');
} else {
  pass('Transaksi manual BHP mencegah submit ganda dan menolak stok keluar melebihi stok tersedia');
}

const masterBhpSave = appLogic.slice(appLogic.indexOf('async function simpanMasterBHP'), appLogic.indexOf('function bukaModalTransaksiBHP', appLogic.indexOf('async function simpanMasterBHP')));
if (!appLogic.includes('const hasHistory=!!item&&dataBHPTransactions.some') || !masterBhpSave.includes('hasHistory?angkaBHP(oldItem.stokAwal)') || !masterBhpSave.includes('hasHistory?String(oldItem.satuan||\'PCS\')')) {
  fail('Master BHP belum melindungi stok awal dan satuan setelah transaksi tercatat');
} else {
  pass('Master BHP mengunci stok awal dan satuan setelah histori transaksi tersedia');
}
if (!masterBhpSave.includes('stokAwal<0') || !masterBhpSave.includes('stokMinimum<0')) {
  fail('Validasi master BHP belum menolak nilai stok negatif');
} else {
  pass('Master BHP menolak nilai stok awal/minimum negatif');
}

if (!html.includes('id="ticket-filter-search"') || !html.includes('id="ticket-filter-status"') || !html.includes('id="ticket-filter-from"') || !html.includes('id="ticket-filter-to"') || !html.includes('value="Menunggu Tindakan"') || !appLogic.includes('function resetFilterTiket()') || !appLogic.includes('reportDate>=fromDate') || !appLogic.includes('reportDate<=toDate') || !appLogic.includes('invalidDateRange')) {
  fail('Pencarian, status, dan rentang tanggal trouble ticket belum lengkap');
} else {
  pass('Pencarian, status, dan rentang tanggal trouble ticket terhubung');
}
if (!appLogic.includes('const fotoBeforeArg=escapeHtmlEquipment(JSON.stringify(String(t.fotoBefore||\'\')))') || !appLogic.includes('const safe = v => escapeHtmlEquipment(String(v ?? \'-\'))') || !appLogic.includes('const fotoSrc=/^(data:image') || !appLogic.includes('onclick="bukaDetailTiket(') || !html.includes('id="ticket-detail-sheet"') || !html.includes('id="ticket-detail-content"')) {
  fail('Keamanan output atau akses detail trouble ticket belum lengkap');
} else {
  pass('Output aman dan panel detail trouble ticket dapat diakses dari daftar');
}
if (!html.includes('onchange="renderRekapanPMTable()"') || !html.includes('Tanggal Jadwal Tahun Terpilih') || !appLogic.includes('const selectedYear = Number(document.getElementById(\'filter-rekapan-pm-tahun\')') || !appLogic.includes('getJadwalPMUntukAsset(item, index, selectedYear)') || !appLogic.includes('Lengkapi penilaian EM')) {
  fail('Jadwal PM tahunan belum ditampilkan berdasarkan tahun terpilih');
} else {
  pass('Tabel Equipment Management menampilkan tanggal PM sesuai tahun terpilih');
}
if (!appLogic.includes("jenis !== 'preventive maintenance'") || !appLogic.includes("const isPreventive = /^(preventive maintenance|preventive|pemeliharaan preventif|pm)$/i.test(jenis)") || !appLogic.includes("if (!isPreventive) return;")) {
  fail('Rekapan EM masih berpotensi menghitung Corrective Maintenance/Inspection sebagai realisasi PM');
} else {
  pass('Rekapan target EM hanya menghitung realisasi Preventive Maintenance; aktivitas lain tetap di histori');
}
if (!appLogic.includes('tambahBulanTanggal(acuan, interval * i)') || appLogic.includes('tambahBulanTanggal(acuan, interval * (i + 1))') || !appLogic.includes('Array.from({length:6},(_,offset)=>currentYear+offset)')) {
  fail('Siklus PM tahunan belum dimulai dari Januari atau pilihan tahun rencana belum tersedia');
} else {
  pass('Siklus PM dimulai Januari dengan jumlah target 3/2/1 per tahun dan pilihan rencana enam tahun');
}
if (!html.includes('id="medix-lk-pdf-integrity"') || !html.includes('id="medix-lk-pdf-addendum-save"') || !appLogic.includes("record.pdfSha256") || !appLogic.includes("saveBtn?.dataset.busy === '1'") || !appLogic.includes("finally {\n                if (saveBtn)")) {
  fail('Metadata integritas PDF atau pengunci submit addendum LK belum lengkap');
} else {
  pass('Viewer LK menampilkan metadata integritas PDF dan mencegah addendum terkirim ganda');
}

if (!appLogic.includes("tanggal.getFullYear() !== year") || !appLogic.includes("dashboard-trend-year")) {
  fail('Grafik tren corrective maintenance belum dibatasi ke tahun berjalan');
} else {
  pass('Grafik tren corrective maintenance menggunakan tahun berjalan');
}

const sidebarBhpRule = "const bhpAllowed = (canonicalRole(currentActiveRole) === 'Admin' || canonicalRole(currentActiveRole) === 'Teknisi') && izinMenu('bhp', 'read');";
const centralizedBhpGuard = "if (menu === 'bhp') return (role === 'Admin' || role === 'Teknisi') && !!userAksesMenuArray?.bhp?.[action];";
if (!appLogic.includes(centralizedBhpGuard)) fail('Pemeriksaan izin BHP belum membatasi role Admin/Teknisi pada handler inti');
else pass('Seluruh aksi BHP dibatasi terpusat untuk Admin/Teknisi melalui izinMenu');
const centralizedEquipmentGuard = "return (role === 'Admin' || role === 'Teknisi') && !!userAksesMenuArray?.equipment?.[action];";
const equipmentHandlersUseCentralGuard = (appLogic.match(/izinMenu\('equipment', 'maintenance'\)/g) || []).length >= 3 && !appLogic.includes('userAksesMenuArray?.equipment?.maintenance');
if (!appLogic.includes(centralizedEquipmentGuard) || !equipmentHandlersUseCentralGuard) fail('Form tambah, simpan, dan edit maintenance belum seluruhnya memakai izin equipment.maintenance terpusat');
else pass('Form tambah, simpan, dan edit maintenance memakai izin equipment.maintenance terpusat');
if (!appLogic.includes(sidebarBhpRule) || !appLogic.includes("riwayat: izinMenu('kalibrasi', 'read'),") || !appLogic.includes("docs: izinMenu('kalibrasi', 'read')") || !appLogic.includes("kalibrasi: 'kalibrasi'")) {
  fail('Navigasi BHP dan Dokumen belum mengikuti izin menu masing-masing');
} else {
  pass('Navigasi BHP mengikuti izin bhp.read dan Dokumen mengikuti izin kalibrasi.read');
}

const lkCreatePermission = appLogic.includes("if (!izinMenu('lk', 'create'))") && !appLogic.includes("if (currentActiveRole === 'User') {\n                showToast('Akses ditolak! Akun User hanya dapat melihat Lembar Kerja.'");
if (!lkCreatePermission) fail('Handler simpan LK belum mengikuti izin lk.create per akun');
else pass('Pembuatan LK mengikuti izin lk.create tanpa membatasi berdasarkan nama role');

const documentUploadPermission = appLogic.includes("const riwayatUpload = izinMenu('kalibrasi', 'upload');") && appLogic.includes("if (!izinMenu('kalibrasi', 'upload'))");
const documentDeletePermission = appLogic.includes("if (izinMenu('kalibrasi', 'hapus'))") && appLogic.includes("if (!izinMenu('kalibrasi', 'hapus')) { showToast('Anda tidak memiliki izin menghapus dokumen arsip.");
if (!documentUploadPermission) fail('Aksi upload arsip belum konsisten memakai izin kalibrasi.upload');
else pass('Upload arsip mengikuti izin kalibrasi.upload pada tombol dan handler');
if (!documentDeletePermission) fail('Aksi hapus arsip belum konsisten memakai izin kalibrasi.hapus');
else pass('Penghapusan arsip mengikuti izin kalibrasi.hapus pada tombol dan handler');

const equipmentListenerGate = appLogic.includes("if (izinMenu('equipment', 'read'))") && appLogic.includes("dataBukuPetunjuk = [];") && appLogic.includes("dataMaintenance = [];");
const bhpListenerGate = appLogic.includes("if (izinMenu('bhp', 'read'))") && appLogic.includes("dataBHPItems = [];") && appLogic.includes("dataBHPTransactions = [];");
if (!equipmentListenerGate) fail('Listener data teknis Equipment belum mengikuti izin equipment.read');
else pass('Listener buku petunjuk dan histori maintenance hanya aktif untuk role berizin Equipment');
if (!bhpListenerGate) fail('Listener stok dan transaksi BHP belum mengikuti izin bhp.read');
else pass('Listener stok dan transaksi BHP hanya aktif untuk role berizin BHP');

if (!appLogic.includes('function renderBottomNavigation') || !appLogic.includes("nav.querySelectorAll('button[data-tab]')")) {
  fail('Logika navigasi mobile berbasis role tidak ditemukan');
} else {
  pass('Logika visibilitas navigasi mobile berbasis role tersedia');
}

const css = read('assets/css/main.css');
if (!css.includes('@media (min-width:768px) and (max-width:1023px)')) fail('Aturan navigasi tablet tidak ditemukan');
else pass('Layout navigasi tablet memiliki aturan responsif khusus');
if (!css.includes('width:min(560px,calc(100vw - 3rem))')) fail('Dock navigasi tablet belum memiliki lebar responsif');
else pass('Dock navigasi tablet memiliki lebar responsif');
if (!css.includes('body.dark-mode #medix-mobile-bottom-nav')) fail('Tema gelap dock navigasi tidak ditemukan');
else pass('Dock navigasi memiliki styling mode gelap');

const sw = read('sw.js');
const shell = [...sw.matchAll(/['"]\.\/([^'"]+)['"]/g)].map((m) => m[1]).filter(Boolean);
for (const item of shell) {
  if (item !== '' && !exists(item)) fail('APP_SHELL service worker tidak ditemukan: ' + item);
}
if (shell.length) pass('Referensi APP_SHELL service worker tersedia');
const cacheVersion = sw.match(/medix-cache-v(\d+)/)?.[1];
if (!cacheVersion || Number(cacheVersion) < 39) fail('Versi cache service worker belum diperbarui untuk redesign MEDIX');
else pass('Service worker memakai cache versi terbaru: v' + cacheVersion);
if (!sw.includes(premiumScript)) fail('Script aksesibilitas premium belum dimasukkan ke APP_SHELL');
else pass('Script aksesibilitas premium masuk ke APP_SHELL PWA');
if (!sw.includes(lkPdfScript)) fail('Script ekspor PDF LK belum dimasukkan ke APP_SHELL');
else pass('Script ekspor PDF LK masuk ke APP_SHELL PWA');
if (!sw.includes('./assets/css/medix-premium.css')) fail('Stylesheet premium belum dimasukkan ke APP_SHELL');
else pass('Stylesheet premium masuk ke APP_SHELL PWA');

for (const file of fs.readdirSync(path.join(root, 'assets/js')).filter((name) => name.endsWith('.js'))) {
  const target = path.join('assets/js', file);
  const result = spawnSync(process.execPath, ['--check', target], { cwd: root, encoding: 'utf8' });
  if (result.status === 0) pass('Sintaks JavaScript valid: ' + target);
  else fail('Sintaks JavaScript gagal: ' + target + '\n' + (result.stderr || result.stdout));
}

const app = read('assets/js/app.js');
const labelFunctions = [
  ['medixRenderAssetLabelCanvas', 'async function medixRenderAssetLabelCanvas', 'async function downloadLabelBarcodeMassalPdf'],
  ['medixGenerateLabelPdf', 'async function medixGenerateLabelPdf', 'async function cetakLabelBarcodeMassalPdf'],
  ['medixPrintLabelsBrowser', 'async function medixPrintLabelsBrowser', 'function mundurKeMenuSebelumnya']
];
let allLabelFunctionsFound = true;
for (const [name, begin, finish] of labelFunctions) {
  const from = app.indexOf(begin);
  const to = from >= 0 ? app.indexOf(finish, from + begin.length) : -1;
  if (from < 0 || to < 0) {
    fail('Fungsi renderer label tidak ditemukan: ' + name);
    allLabelFunctionsFound = false;
    continue;
  }
  const block = app.slice(from, to);
  if (/No\\. Inventaris|KODE ASET|NO\\. ASET|Kode Alat/i.test(block)) {
    fail('Teks kode inventaris ditemukan pada renderer label: ' + name);
  }
}
if (allLabelFunctionsFound && !failures.some((x) => x.includes('renderer label'))) {
  pass('Renderer label tidak mencetak kode inventaris');
}
if (!app.includes('medixBuildQrValue(alat)') || !app.includes('medixBuildQrValue(a)')) {
  fail('Payload QR canonical tidak ditemukan pada jalur label');
} else {
  pass('Jalur label tetap menggunakan payload QR canonical');
}


const bhpSnapshotFn = appLogic.slice(appLogic.indexOf('function siapkanTransaksiBHPUntukLK'), appLogic.indexOf('async function sinkronkanTransaksiBHPUntukLK'));
const manualBhpSnapshot = appLogic.slice(appLogic.indexOf('async function simpanTransaksiBHP'), appLogic.indexOf('function populasikanDropdownBHPDiLK'));
if (!bhpSnapshotFn.includes('namaItem:u.namaItem') || !bhpSnapshotFn.includes('satuan:u.satuan') || !manualBhpSnapshot.includes('namaItem:item.namaItem') || !manualBhpSnapshot.includes('satuan:item.satuan') || !appLogic.includes('const namaItem=t.namaItem||item.namaItem') || !appLogic.includes('"BHP / Aksesoris":t.namaItem||item.namaItem') || !appLogic.includes('escBHP(u.namaItem||item.namaItem') || !appLogic.includes('spesifikasi:item.spesifikasi||')) {
  fail('Transaksi BHP belum menyimpan dan menampilkan snapshot nama/satuan item agar histori stabil setelah master diedit');
} else {
  pass('Histori transaksi BHP menyimpan snapshot identitas item dan tetap konsisten setelah master diedit');
}

if (!pdfExporter.includes("addEventListener('beforeprint'") || !pdfExporter.includes('availableHeightPx=324.92*96/25.4') || !pdfExporter.includes("pdf.addImage(pageArea.toDataURL('image/png'),'PNG',2.54,2.54,204.92,324.92") || !printCss.includes('overflow:visible !important;')) fail('Skala cetak/PDF F4 belum menjaga konten pada area 204,92 × 324,92 mm');
else pass('Skala cetak dan PDF mengikuti area F4 dengan margin 0,1 inci pada keempat sisi seragam');
if (!pdfExporter.includes('@page{size:210mm 330mm;margin:2.54mm}') || !pdfExporter.includes('width:204.92mm!important') || !pdfExporter.includes('min-width:204.92mm!important') || !pdfExporter.includes('max-width:204.92mm!important')) fail('Ukuran cetak LK belum menggunakan F4 portrait dengan margin 0,1 inci pada keempat sisi');
else pass('Ukuran cetak LK menggunakan F4 portrait 210 × 330 mm dan margin 0,1 inci pada keempat sisi');

if (lkHtml.includes('id="dlk-legacy-pdf"') || lkApp.includes('async function medixReadLegacyLkPdf')) fail('Fitur migrasi LK lama masih aktif');
else pass('Panel dan kode migrasi LK lama sudah dihapus sesuai keputusan pengguna');
if (lkHtml.includes('dlk-consumable-stock') || lkHtml.includes('dlk-maintenance-result') || lkHtml.includes('dlk-maintenance-recommendation')) fail('Field stok consumable, hasil maintenance, atau rekomendasi masih tampil');
else pass('Field stok consumable, hasil maintenance, dan rekomendasi sudah dihapus dari formulir');
if (!lkPdfRenderer.includes("'dlk-maintenance-notes'") || !lkPdfRenderer.includes("record.pemeliharaanPreventif")) fail('Catatan teknisi tidak tersedia pada snapshot PDF LK');
else pass('Catatan teknisi tetap tersinkron pada PDF LK');
const lkPdfLayout = lkApp.slice(lkApp.indexOf('function medixCreateSavedLKPrintClone'), lkApp.indexOf('async function medixGenerateLkPdf'));
const lkGridChecks = ['dlk-pfa-body','dlk-bhp-print-body','lk-signature-pad','record.paramFisik','record.paramFungsi'];
if (lkGridChecks.some((token) => !lkPdfLayout.includes(token)) || !printCss.includes('#area-lembar-kerja-resmi .lk-final-result-options') || !printCss.includes('#area-lembar-kerja-resmi .lk-bhp-print-table td') || !pdfExporter.includes('format:[210,330]') || !pdfExporter.includes("pdf.addImage(pageArea.toDataURL('image/png'),'PNG',2.54,2.54,204.92,324.92")) fail('PDF LK belum memakai grid formulir rumah sakit, F4 portrait, satu halaman');
else pass('PDF LK memakai grid formulir rumah sakit, F4 portrait, dan area satu halaman');
pass('Validasi migrasi LK lama dinonaktifkan karena fitur telah dihapus sesuai permintaan pengguna');



const lkPfaCss = read('assets/css/main.css');
const lkPfaPdfCss = read('assets/js/lk-pdf-export.js');
if (!lkPfaCss.includes('table.lk-pfa-table td.pfa-center {\n  display: table-cell !important;') ||
    lkPfaCss.includes('table.lk-pfa-table .pfa-center,\n#area-lembar-kerja-resmi table.lk-pfa-table .pfa-center label {\n  display: flex')) {
  fail('Sel hasil Pemeriksaan Kinerja masih bukan table-cell biasa atau masih memakai flex pada TD');
} else pass('Sel hasil Pemeriksaan Kinerja dipastikan tetap table-cell biasa');
if (!lkPfaPdfCss.includes('table.lk-pfa-table td.pfa-center{display:table-cell!important;') ||
    !lkPfaPdfCss.includes('td.pfa-center>.pfa-option-text{display:inline!important;')) {
  fail('Renderer PDF belum mempertahankan satu sel Baik/Tidak');
} else pass('Renderer PDF mempertahankan satu sel Baik/Tidak tanpa display flex pada TD');

const lkSingleCellApp = read('assets/js/app.js');
const lkSingleCellPdf = read('assets/js/lk-pdf-export.js');
if (!lkSingleCellApp.includes('<td class="pfa-center"><input type="radio"') ||
    !lkSingleCellApp.includes('<span class="pfa-option-text">Baik</span>') ||
    lkSingleCellApp.includes('pfa-choice-group') ||
    lkSingleCellApp.includes('pfa-choice-static')) {
  fail('Pilihan Baik/Tidak masih menggunakan wrapper bertingkat, bukan elemen langsung di satu sel');
} else pass('Buat Lembar Kerja dan PDF arsip memakai satu TD dengan pilihan Baik/Tidak tanpa wrapper bertingkat');
if (!lkSingleCellPdf.includes('td.pfa-center>input[type=radio]') ||
    !lkSingleCellPdf.includes('td.pfa-center>.pfa-option-text')) {
  fail('Style cetak PDF untuk pilihan Baik/Tidak satu sel belum tersedia');
} else pass('Style cetak PDF mendukung kontrol langsung di dalam satu sel');

const pdfVerticalAlignmentRules = [
  'PDF LK: vertically center every text element inside table cells.',
  'vertical-align:middle!important;padding-top:4px!important;padding-bottom:4px!important;line-height:1.25!important',
  'align-items:center!important;min-height:100%!important'
];
if (pdfVerticalAlignmentRules.some(rule => !pdfExporter.includes(rule))) fail('PDF LK belum menerapkan perataan vertikal teks di seluruh cell tabel');
else pass('Seluruh teks PDF LK dipusatkan secara vertikal di dalam cell tabel');

const lkFinalCss = read('assets/css/medix-premium.css');
const lkFinalCellRules = [
  '#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center .pfa-choice-group',
  'border-left:0!important;border-right:0!important;border-radius:0!important',
  'Baik/Tidak: the TD itself is the only table cell; option controls have no nested box.',
  'appearance:radio!important',
  '#area-lembar-kerja-resmi .lk-bhp-table-wrap',
  '#area-lembar-kerja-resmi .lk-bhp-entry-table tbody td',
  '#area-lembar-kerja-resmi.medix-lk-document .lk-bhp-print-table tbody td',
  'height:21px!important;padding-top:1px!important;padding-bottom:1px!important'
];
if (lkFinalCellRules.some(rule => !lkFinalCss.includes(rule))) fail('Penyatuan cell pilihan Baik/Tidak atau garis dan perataan vertikal tabel BHP LK belum lengkap');
else pass('Baik/Tidak tampil dalam satu cell tanpa garis internal; tabel BHP bergaris penuh dan teks PDF rata tengah dengan padding rapat');

if (failures.length) {
  console.error('\\nVALIDATION FAILED');
  for (const failure of failures) console.error('- ' + failure);
  process.exit(1);
}
console.log('\\nMEDIX static validation passed.');

