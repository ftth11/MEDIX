// Penangan aksi PDF arsip MEDIX. Event delegation memastikan handler
// tetap terpasang walau tombol berada di dalam modal yang ditampilkan dinamis.
(function () {
    'use strict';
    if (window.__medixLkPdfActionsBound) return;
    window.__medixLkPdfActionsBound = true;

    document.addEventListener('click', function (event) {
        const button = event.target && event.target.closest
            ? event.target.closest('#medix-lk-pdf-print')
            : null;
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        if (button.disabled) {
            console.warn('[MEDIX] Tombol Cetak diklik sebelum PDF siap.');
            return;
        }
        if (typeof window.medixPrintSavedLKPdf === 'function') {
            window.medixPrintSavedLKPdf();
        } else {
            console.error('[MEDIX] Fungsi cetak PDF arsip belum tersedia.');
            alert('Fungsi cetak PDF belum siap. Muat ulang halaman MEDIX.');
        }
    }, true);

    window.__medixLkPdfActionsReady = true;
    console.info('[MEDIX] Handler Cetak PDF arsip aktif.');
})();
