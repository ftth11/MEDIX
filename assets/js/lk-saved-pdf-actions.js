// Penangan aksi Cetak / Simpan PDF arsip LK.
(function () {
    function notify(message, type) {
        if (typeof window.showToast === 'function') window.showToast(message, type || 'info');
        else window.alert(message);
    }

    function printSavedLKPdf() {
        const frame = document.getElementById('medix-lk-pdf-frame');
        const rawUrl = window.__medixActiveLkPdfUrl ||
            (frame && frame.src && frame.src !== 'about:blank' ? frame.src : '');
        const url = String(rawUrl || '').split('#')[0];

        if (!url) {
            notify('PDF belum tersedia. Tutup preview, lalu buka kembali dokumen LK dari daftar.', 'warning');
            return false;
        }

        // Buka tab secara sinkron dari klik pengguna agar tidak dianggap popup otomatis.
        let opened = null;
        try { opened = window.open(url, '_blank'); } catch (error) {
            console.error('Gagal membuka tab PDF LK:', error);
        }
        if (opened) {
            try { opened.opener = null; } catch (_) {}
            notify('PDF dibuka di tab baru. Gunakan ikon Cetak atau Download pada toolbar PDF.', 'success');
            return true;
        }

        // Jika popup diblokir, blob PDF tetap dapat disimpan langsung tanpa popup.
        if (url.startsWith('blob:')) {
            const link = document.createElement('a');
            link.href = url;
            link.download = 'Lembar-Kerja-MEDIX.pdf';
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            link.remove();
            notify('Tab baru diblokir. PDF sedang diunduh; buka file tersebut untuk mencetak.', 'warning');
            return true;
        }

        notify('Browser memblokir tab PDF. Izinkan pop-up untuk MEDIX, lalu tekan tombol ini kembali.', 'warning');
        return false;
    }

    window.medixPrintSavedLKPdf = printSavedLKPdf;

    // Binding langsung ke elemen tombol; tidak bergantung pada inline onclick.
    function bindPrintButton() {
        const button = document.getElementById('medix-lk-pdf-print');
        if (!button || button.dataset.medixPrintBound === '1') return;
        button.dataset.medixPrintBound = '1';
        button.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            printSavedLKPdf();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindPrintButton, { once: true });
    } else {
        bindPrintButton();
    }
})();
