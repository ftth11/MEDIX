// Aksi mandiri untuk membuka arsip PDF LK melalui klik langsung pengguna.
(function () {
    function printSavedLKPdf() {
        const frame = document.getElementById('medix-lk-pdf-frame');
        const url = window.__medixActiveLkPdfUrl ||
            (frame && frame.src && frame.src !== 'about:blank' ? frame.src.split('#')[0] : '');
        if (!url) {
            const message = 'PDF LK belum siap. Tutup preview, lalu buka kembali dokumen dari daftar LK.';
            if (typeof window.showToast === 'function') window.showToast(message, 'warning');
            else window.alert(message);
            return false;
        }
        // Dibuka langsung dari onclick agar izin popup browser tetap berlaku.
        const opened = window.open(url, '_blank');
        if (!opened) {
            const message = 'Tab PDF diblokir browser. Izinkan pop-up untuk MEDIX, lalu tekan Cetak / Simpan PDF kembali.';
            if (typeof window.showToast === 'function') window.showToast(message, 'warning');
            else window.alert(message);
            return false;
        }
        try { opened.opener = null; } catch (_) {}
        return true;
    }
    window.medixPrintSavedLKPdf = printSavedLKPdf;
})();
