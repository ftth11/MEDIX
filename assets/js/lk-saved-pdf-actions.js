// Aksi PDF arsip ditangani sebagai tautan native pada index.html.
// File ini sengaja tidak memasang click interception agar browser memproses
// href + target="_blank" secara langsung dari gestur pengguna.
(function () {
    'use strict';
    window.__medixLkPdfActionsReady = true;
    console.info('[MEDIX] Native PDF link handler ready.');
})();
