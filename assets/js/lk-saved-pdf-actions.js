// Penangan aksi Cetak / Simpan PDF arsip LK.
// Menggunakan event delegation agar tetap aktif meskipun modal/tombol dirender ulang.
(function () {
    'use strict';

    function notify(message, type) {
        try {
            if (typeof window.showToast === 'function') window.showToast(message, type || 'info');
            else window.alert(message);
        } catch (error) {
            console.warn('Notifikasi MEDIX tidak tersedia:', error);
        }
    }

    function getPdfUrl() {
        const frame = document.getElementById('medix-lk-pdf-frame');
        const raw = window.__medixActiveLkPdfUrl ||
            (frame && frame.getAttribute('src') && frame.getAttribute('src') !== 'about:blank' ? frame.getAttribute('src') : '');
        return String(raw || '').split('#')[0];
    }

    function printSavedLKPdf() {
        const url = getPdfUrl();
        if (!url) {
            notify('PDF belum siap. Tutup preview, lalu buka kembali dokumen LK dari daftar.', 'warning');
            return false;
        }

        // Untuk URL blob, unduh langsung sebagai fallback yang tidak membutuhkan popup.
        if (url.startsWith('blob:')) {
            const link = document.createElement('a');
            link.href = url;
            link.download = 'Lembar-Kerja-MEDIX.pdf';
            link.style.position = 'fixed';
            link.style.left = '-10000px';
            document.body.appendChild(link);
            link.click();
            link.remove();
            notify('Perintah simpan PDF telah dikirim. Periksa hasil unduhan browser.', 'success');
            return true;
        }

        // URL HTTPS dibuka langsung dari aksi klik pengguna.
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.style.position = 'fixed';
        link.style.left = '-10000px';
        document.body.appendChild(link);
        link.click();
        link.remove();
        notify('PDF dibuka pada tab baru. Gunakan tombol Cetak atau Download di toolbar PDF.', 'info');
        return true;
    }

    window.medixPrintSavedLKPdf = printSavedLKPdf;

    // Listener pada document menangani tombol yang dibuat ulang/dipindahkan.
    // Capture phase juga mencegah handler lain menelan klik tombol ini.
    document.addEventListener('click', function (event) {
        const target = event.target;
        const button = target && typeof target.closest === 'function'
            ? target.closest('#medix-lk-pdf-print')
            : null;
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
        printSavedLKPdf();
    }, true);

    // Tanda diagnostik untuk memastikan file aksi benar-benar termuat.
    window.__medixLkPdfActionsReady = true;
    console.info('[MEDIX] Aksi Cetak PDF arsip aktif.');
})();
