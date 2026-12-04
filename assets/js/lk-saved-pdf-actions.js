// Fallback mandiri untuk aksi cetak arsip LK tersimpan.
// Didelegasikan pada document agar tetap aktif walaupun handler app utama gagal terpasang.
(function () {
    if (window.__medixSavedLkPrintFallbackBound) return;
    window.__medixSavedLkPrintFallbackBound = true;

    document.addEventListener('click', function (event) {
        const button = event.target && event.target.closest
            ? event.target.closest('#medix-lk-pdf-print')
            : null;
        if (!button) return;

        event.preventDefault();
        event.stopImmediatePropagation();

        const frame = document.getElementById('medix-lk-pdf-frame');
        const url = window.__medixActiveLkPdfUrl ||
            (frame && frame.src && frame.src !== 'about:blank' ? frame.src : '');

        if (!url) {
            if (typeof window.showToast === 'function') {
                window.showToast('PDF LK belum siap. Tutup preview, lalu buka kembali dokumen dari daftar LK.', 'warning');
            } else {
                window.alert('PDF LK belum siap. Tutup preview, lalu buka kembali dokumen dari daftar LK.');
            }
            return;
        }

        const opened = window.open(url, '_blank');
        if (opened) {
            try { opened.opener = null; } catch (_) {}
            return;
        }

        if (typeof window.showToast === 'function') {
            window.showToast('Tab PDF diblokir browser. Izinkan pop-up untuk MEDIX, lalu tekan Cetak / Simpan PDF kembali.', 'warning');
        } else {
            window.alert('Tab PDF diblokir browser. Izinkan pop-up untuk MEDIX, lalu coba kembali.');
        }
    }, true);
})();