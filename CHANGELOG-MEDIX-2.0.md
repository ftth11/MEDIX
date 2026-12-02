# MEDIX 2.0 – Penyempurnaan visual tahap awal

## Yang diterapkan pada paket ini
- Lapisan visual tambahan dengan identitas warna navy–teal.
- Konsistensi radius, border, bayangan, dan jarak visual komponen.
- Penajaman tampilan sidebar dan indikator menu aktif.
- Avatar akun dibuat lebih konsisten berbentuk lingkaran.
- Penyempurnaan header, kartu dashboard, tombol, input, tabel, dan fokus keyboard.
- Refinement warna dark mode tanpa mengubah mekanisme toggle yang sudah ada.
- Dukungan preferensi reduced-motion.
- Aturan cetak dasar agar refinement layar tidak mengubah warna dokumen cetak.

## Sengaja tidak diubah
- Integrasi Firebase, autentikasi, role, dan alur data.
- Nama ID/handler tombol yang dipakai oleh JavaScript.
- Struktur koleksi/database.
- Logika QR publik dan token rekam jejak.
- Logika LK, tanda tangan, dan generator PDF.
- Navigasi dan modul bisnis yang sudah ada.

## Batasan validasi
Paket ini adalah peningkatan visual non-destruktif tahap awal. Belum dapat disebut siap produksi atau sempurna sebelum diuji pada project Firebase milik pengguna, seluruh role, perangkat mobile/desktop, alur QR publik, cetak LK, dan aturan keamanan Firestore. Lakukan backup sebelum mengganti deployment aktif.

## MEDIX Smart Asset Tag — 27 November 2026
- Menyatukan desain label satuan, cetak massal browser, dan PDF pada ukuran fisik 70 × 25 mm.
- Identitas label memakai logo eksisting `assets/images/logo.png`, wordmark MEDIX, dan teks UPTD RSUD Kelas D Pondokgede.
- Memperbesar area QR menjadi 18 × 18 mm dengan quiet zone putih; QR tetap hitam di atas putih tanpa logo overlay.
- Menambahkan informasi kode aset, nomor seri, nama alat, merk/tipe, dan lokasi.
- Cetak massal A4 landscape disusun 4 kolom × 7 baris (28 label per halaman), jarak 2 mm.
- PDF massal memakai ukuran dan tata letak yang sama dengan browser print.
- Label satuan diunduh sebagai PNG resolusi tinggi dengan ukuran desain 70 × 25 mm.
- Payload QR tetap menggunakan fungsi canonical `medixBuildQrValue(alat)` dan token publik yang sudah ada; tidak mengubah format URL/token atau alur QR Rekam Jejak publik tanpa login.

### Penyempurnaan MEDIX – Dashboard & Smart Asset Tag
- Menghilangkan baris ID internal dari seluruh varian label (PNG satuan, cetak massal browser, dan PDF massal). Label tetap menampilkan nomor seri dan lokasi aset.
- Menambahkan panel sambutan dashboard berisi nama pengguna, peran akun, identitas aplikasi/rumah sakit, tanggal, dan jam WIB yang diperbarui otomatis.
- QR Rekam Jejak tetap menggunakan mekanisme payload/token publik yang sudah ada; tidak ada perubahan skema database.

## Refinement UI — tema terang dan responsivitas
- Mengunci tampilan MEDIX pada satu tema terang; tombol pengubah mode dihapus dan preferensi lama mode gelap dinormalisasi menjadi terang.
- Tombol logout dipindahkan ke kanan atas header aplikasi.
- Tombol foto profil ditampilkan di header dan tetap tersedia dari area profil sidebar.
- Renderer foto profil sekarang menyinkronkan avatar header dan sidebar, membaca fallback `photoURL`, `fotoURL`, dan `fotoProfil`, serta menampilkan ikon cadangan jika gambar gagal dimuat.
- Palet aplikasi diselaraskan ke putih/abu-abu kebiruan dengan aksen teal dan biru, termasuk dashboard sambutan agar kontras teks lebih jelas.
- Penyesuaian layout responsif untuk desktop, tablet, dan ponsel, termasuk ruang konten, header, sidebar, tabel yang dapat digulir horizontal, dan kontrol sentuh.
- Fungsi autentikasi, penyimpanan profil Firebase, dan struktur data aset tidak diubah.


## LK refinement — signature alignment and flat input layout
- Standardized the three LK signature blocks (technician, room representative, and IPSRS equipment lead) with identical row heights and aligned signature pads/name lines.
- Kept existing signature canvas IDs and persistence fields unchanged.
- Removed nested boxed styling from LK form controls; fields now use a clean underline treatment while section cards remain visually separated.
- Simplified the four structured work-description fields and improved mobile stacking; print layout keeps a compact two-column description area and aligned three-column signatures.
- Corrected the malformed closing tag in the final-inspection heading.

## Penyempurnaan Lembar Kerja — Workflow & Audit

- Menambahkan status dokumen LK: `Menunggu Verifikasi` dan `Terverifikasi`.
- Verifikasi LK tersedia melalui tombol khusus Admin pada tampilan dokumen tersimpan.
- Menambahkan identitas verifikator dan waktu verifikasi.
- Menambahkan `riwayatAudit` untuk mencatat pembuatan, verifikasi, dan addendum.
- Menambahkan mekanisme catatan revisi/addendum khusus Admin. Catatan addendum bersifat append-only dan tidak menimpa isi LK asli.
- Menambahkan reservasi nomor LK melalui transaksi Firestore pada `systemCounters/lembarKerja` untuk mengurangi risiko nomor ganda saat beberapa pengguna menyimpan bersamaan. Jika aturan Firestore belum mengizinkan koleksi counter, aplikasi memakai fallback nomor berdasarkan cache yang tersedia.
- Struktur dokumen LK lama tetap dapat dibuka. Dokumen lama tanpa field verifikasi ditampilkan sebagai `Status Belum Dicatat`, bukan dianggap sudah atau belum diverifikasi.

### Catatan konfigurasi Firestore

Untuk mengaktifkan seluruh fitur dengan aman, sesuaikan Firestore Security Rules yang sudah digunakan MEDIX:

- `lembarKerja`: Admin/Teknisi dapat membuat LK sesuai alur yang berlaku; hanya Admin yang boleh mengubah field verifikasi dan menambahkan addendum. Batasi User Ruangan menjadi baca sesuai hak akses aplikasi.
- `systemCounters/lembarKerja`: izinkan read/write hanya untuk pengguna terautentikasi dengan role Admin atau Teknisi. Validasi role harus dilakukan melalui dokumen profil `users/{uid}` atau mekanisme otorisasi tepercaya yang sudah dipakai project.
- Jangan mengganti seluruh Firestore Rules dengan aturan terbuka. Gabungkan aturan baru ke rules yang sudah ada dan pertahankan aturan QR publik secara terpisah.

Catatan: pemeriksaan role pada antarmuka hanya untuk pengalaman pengguna; keamanan sebenarnya wajib ditegakkan di Firestore Security Rules.


## LK PDF Final — November 2026
- Tata letak dokumen LK diperbarui mengikuti referensi formulir lapangan satu halaman: kop, identitas alat, kondisi lingkungan, dokumentasi, alat kerja, pemeriksaan fisik/fungsi, uraian, pemeriksaan kinerja, BHP, hasil akhir, dan tanda tangan.
- Pembuatan PDF menggunakan jsPDF dengan teks, tabel, garis, dan kotak vektor; tidak lagi mengubah seluruh formulir HTML menjadi satu gambar.
- Foto before/after dan tanda tangan dimasukkan pada bidang khusus.
- PDF final dibuat saat tombol Simpan Data digunakan dan diunggah ke Firebase Storage sebelum record Firestore di-commit.
- Record LK baru menyimpan `pdfStoragePath`, `pdfFileName`, `pdfMimeType`, `pdfStatus`, `pdfImmutable`, `pdfVersion`, `pdfGeneratedAt`, dan `pdfSha256`.
- Pembukaan LK baru dari riwayat diarahkan ke PDF viewer. Dokumen lama tanpa PDF tetap kompatibel.
- Konten LK yang sudah tersimpan ditolak untuk disimpan ulang dari form; verifikasi dan addendum tetap dicatat sebagai metadata terpisah.
- Viewer menyediakan verifikasi Admin, audit trail, dan addendum tanpa mengubah PDF asli.

- Menambahkan field opsional pemeriksaan listrik/grounding, daya dan battery internal, checklist preventive maintenance, stok consumable, hasil maintenance, rekomendasi, serta catatan teknisi mengikuti formulir lapangan.


### LK refinement — 27 November 2026
- Input BHP di-refresh saat form LK baru dibuka; master kosong diberi keterangan yang jelas.
- Pemakaian di atas stok tidak lagi langsung ditolak; ada konfirmasi untuk mencatat pemakaian aktual.
- Sinkronisasi transaksi BHP dan penutupan tiket dipindah menjadi proses pasca-commit agar kegagalan izin koleksi tambahan tidak membatalkan PDF/LK utama. Pemakaian BHP tetap tersimpan di dokumen LK/PDF dan kegagalan sinkronisasi ditampilkan sebagai peringatan.
- Penyimpanan memiliki pesan tahap kegagalan: pembuatan PDF, unggah Storage, atau commit Firestore.
- Input BHP dan field LK dibuat lebih ringkas dan responsif.
- Cache PWA dinaikkan ke medix-cache-v8.

### LK: perbaikan akses nomor dokumen dan tata letak ringkas
- Menghapus ketergantungan pembuatan nomor LK pada `systemCounters/lembarKerja`. Log 403 menunjukkan aplikasi mencoba membaca dokumen counter yang tidak diizinkan Firestore Rules, sehingga proses berhenti sebelum pembuatan PDF.
- Nomor LK baru sekarang dibentuk secara lokal menggunakan tanggal, jam, dan akhiran acak; tidak memerlukan pembacaan/penulisan koleksi counter.
- Menambahkan layout LK yang lebih ringkas untuk desktop dan ponsel, dengan ruang lebih besar untuk uraian dan kolom data singkat tetap hemat tempat.
- Catatan: bila setelah perubahan ini masih terjadi 403, periksa tahap error berikutnya pada koleksi `lembarKerja`/`dataAlat` atau Storage Rules. Jangan membuka seluruh Firestore Rules.


## MEDIX Premium Enterprise — 2 Desember 2026

### Pembaruan visual pada branch `medix-premium-enterprise`
- Menerapkan sistem visual Midnight Navy, Medical Teal, dan aksen champagne yang lebih konsisten.
- Menyelaraskan tampilan header, sidebar, panel, kartu statistik, tabel, formulir, dialog, dan kontrol interaksi.
- Mempertegas hierarki dashboard, panel sambutan, kartu statistik, dan navigasi bawah pada perangkat mobile.
- Memperbaiki kontras tipografi pada tema terang dan gelap.
- Menjaga area QR menggunakan latar putih solid agar tetap kontras saat aplikasi menggunakan tema gelap.
- Memperbarui metadata PWA dan browser title menjadi MEDIX Premium Medical Equipment Intelligence System.
- Menaikkan versi cache service worker menjadi `medix-cache-v9` agar browser meminta aset CSS terbaru.

### Batasan dan verifikasi
- Pembaruan ini tidak mengubah skema Firestore, konfigurasi Firebase, autentikasi, role, maupun data aset.
- Alur bisnis existing dipertahankan.
- Label aset tetap memakai identitas aset yang sudah ada, nomor seri, dan lokasi; kode internal tidak ditambahkan ke label.
- Pengujian visual lintas perangkat, pemindaian QR cetak, autentikasi, operasi Firestore/Storage, serta alur LK/PDF harus dilakukan pada deployment yang terhubung ke project Firebase pemilik sebelum digabung ke `main`.
- Perubahan berada pada branch pengembangan dan belum menjadi rilis produksi.


### Refinement kontras dark mode — 2 Desember 2026
- Menambahkan override kontras untuk utility text slate, background slate, border, divider, dan placeholder pada mode gelap.
- Perubahan hanya menyentuh lapisan CSS presentasi; tidak mengubah handler, struktur HTML, data Firebase, atau alur bisnis.
- Pemeriksaan visual pada perangkat nyata tetap diperlukan untuk memastikan komponen khusus setiap modul tetap terbaca.
