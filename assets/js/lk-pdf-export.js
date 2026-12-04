/* MEDIX LK: print a native, vector-quality F4 worksheet or save it as PDF. */
(function () {
  'use strict';

  var activeConfig = null;
  var busy = false;
  var pendingPrintClone = null;
  var awaitingPrintReturn = false;

  function el(id) { return document.getElementById(id); }
  function toast(message, type) {
    if (typeof window.showToast === 'function') window.showToast(message, type || 'info');
    else console.info('[MEDIX PDF]', message);
  }

  function setModal(open, config) {
    var modal = el('medix-print-settings-modal');
    if (!modal) return;
    if (config) activeConfig = config;
    modal.classList.toggle('show', !!open);
    modal.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (open) {
      var title = el('medix-print-title');
      var action = el('medix-print-action');
      if (title) title.textContent = (activeConfig && activeConfig.title) || 'Ekspor PDF';
      if (action) action.textContent = 'Cetak / Simpan PDF';
      var paper = el('medix-print-paper');
      if (paper && !paper.options.length) {
        [['F4','F4 (210 × 330 mm)'],['Legal','Legal (216 × 356 mm)'],['A4','A4'],['Letter','Letter']].forEach(function (item) {
          var option = document.createElement('option');
          option.value = item[0]; option.textContent = item[1]; paper.appendChild(option);
        });
      }
      if (paper) paper.value = (activeConfig && activeConfig.defaultPreset) || 'A4';
      var margin = el('medix-print-margin');
      if (margin) margin.value = String(activeConfig && activeConfig.defaultMargin != null ? activeConfig.defaultMargin : 5);
      var scale = el('medix-print-scale');
      if (scale) scale.value = '100';
      var fit = el('medix-print-fit');
      if (fit) fit.value = 'fit';
      var orient = (activeConfig && activeConfig.defaultOrientation) || 'portrait';
      modal.querySelectorAll('[data-orient]').forEach(function (button) {
        button.classList.toggle('active', button.getAttribute('data-orient') === orient);
      });
      var controls = modal.querySelector('.medix-print-controls');
      if (controls) controls.classList.toggle('medix-print-lk-fixed', activeConfig && activeConfig.mode === 'lk');
      var summary = el('medix-print-summary');
      if (summary) summary.textContent = 'LK dicetak pada kertas F4 portrait (210 × 330 mm), satu halaman. Pilih Save as PDF pada tujuan printer. Teks dan tabel tetap tajam, bukan gambar.';
    }
  }

  window.medixOpenPrintSettings = function (targetWindow, config) {
    config = config || {};
    if (config.mode === 'child-print' && targetWindow && targetWindow !== window) {
      try { targetWindow.focus(); targetWindow.print(); }
      catch (error) { console.error('Gagal membuka cetak dokumen:', error); }
      return;
    }
    setModal(true, config);
  };

  window.medixClosePrintSettings = function () {
    if (busy) return;
    setModal(false);
    var area = el('area-lembar-kerja-resmi');
    if (area) area.classList.remove('medix-lk-print-ready');
    document.body.classList.remove('medix-lk-printing');
    var trigger = area && area.querySelector('button[onclick*="pemicuCetakDokumen"]');
    if (trigger) trigger.focus({ preventScroll: true });
  };

  function syncFormState(source, clone) {
    var originals = source.querySelectorAll('input,textarea,select,canvas');
    var copies = clone.querySelectorAll('input,textarea,select,canvas');
    originals.forEach(function (node, index) {
      var copy = copies[index];
      if (!copy) return;
      if (node.tagName === 'TEXTAREA') copy.textContent = node.value;
      else if (node.tagName === 'SELECT') {
        Array.from(copy.options).forEach(function (option, optionIndex) {
          option.selected = !!node.options[optionIndex] && node.options[optionIndex].selected;
        });
      } else if (node.tagName === 'INPUT') {
        if (node.type === 'checkbox' || node.type === 'radio') copy.checked = node.checked;
        else copy.setAttribute('value', node.value || '');
      } else if (node.tagName === 'CANVAS') {
        try { copy.getContext('2d').drawImage(node, 0, 0); } catch (_) {}
      }
    });
  }

  async function waitForImages(root) {
    var images = Array.from(root.querySelectorAll('img'));
    await Promise.all(images.map(function (img) {
      if (img.decode) return img.decode().catch(function () {});
      if (img.complete) return Promise.resolve();
      return new Promise(function (resolve) {
        img.onload = resolve; img.onerror = resolve;
      });
    }));
  }

  function cleanupPrint() {
    if (pendingPrintClone && pendingPrintClone.parentNode) {
      pendingPrintClone.parentNode.removeChild(pendingPrintClone);
    }
    pendingPrintClone = null;
    awaitingPrintReturn = false;
    document.body.classList.remove('medix-lk-printing');
    var pageStyle = el('medix-lk-f4-page-rule');
    if (pageStyle) pageStyle.remove();
    busy = false;
  }

  async function exportLKPdf() {
    if (busy) return;
    var area = el('area-lembar-kerja-resmi');
    if (!area) { toast('Area Lembar Kerja tidak ditemukan.', 'error'); return; }
    if (typeof window.siapkanLKUntukCetak === 'function') window.siapkanLKUntukCetak();
    busy = true;
    try {
      // Clone sebagai anak langsung BODY agar lolos dari aturan yang menyembunyikan
      // seluruh panel aplikasi. Konten tetap berupa teks/tabel HTML, bukan raster.
      setModal(false);
      var printClone = area.cloneNode(true);
      syncFormState(area, printClone);
      printClone.id = 'area-lembar-kerja-resmi';
      printClone.classList.remove('hidden');
      printClone.classList.add('medix-lk-print-ready');
      printClone.querySelectorAll('.no-print, button, input[type="file"]').forEach(function (node) {
        node.classList.add('medix-print-clone-hidden');
      });
      pendingPrintClone = printClone;
      document.body.appendChild(printClone);
      // Tutup workspace formulir setelah clone siap; yang dicetak tetap snapshot
      // tampilan formulir yang sama, bukan layout PDF terpisah.
      area.classList.add('hidden');
      document.body.classList.add('medix-lk-printing');

      var pageStyle = document.createElement('style');
      pageStyle.id = 'medix-lk-f4-page-rule';
      pageStyle.textContent = [
        '@media print { @page { size: 210mm 330mm; margin: 10mm; } }',
        '@media print { #area-lembar-kerja-resmi #dlk-txt-deskripsi-tunggal { height:auto !important; min-height:0 !important; max-height:none !important; overflow:visible !important; } }',
        '@media print { #area-lembar-kerja-resmi .uraian-pekerjaan-wrapper { height:auto !important; max-height:none !important; overflow:visible !important; } }'
      ].join('\n');
      document.head.appendChild(pageStyle);

      await waitForImages(printClone);
      // Skala akhir dihitung pada event beforeprint, saat browser sudah
      // mengaktifkan seluruh aturan @media print untuk layout F4 sebenarnya.
      printClone.style.removeProperty('zoom');
      await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
      window.focus();
      awaitingPrintReturn = true;
      window.print();
      // Jangan hapus clone di finally: pada browser mobile print() dapat kembali
      // sebelum dialog cetak ditampilkan. afterprint menangani Print maupun Cancel.
    } catch (error) {
      console.error('Cetak / Simpan PDF LK gagal:', error);
      toast('Cetak PDF belum dapat dibuka: ' + (error && error.message ? error.message : 'kesalahan tidak diketahui'), 'error');
      cleanupPrint();
    }
  }

  // Dipakai oleh tombol Cetak LK dan tombol PDF pada riwayat.
  window.medixPrintLKFromForm = exportLKPdf;

  window.addEventListener('beforeprint', function () {
    if (!pendingPrintClone) return;
    // Area cetak F4 = 330 mm dikurangi margin atas/bawah 5 mm.
    var availableHeightPx = 310 * 96 / 25.4;
    var scale = 1;
    pendingPrintClone.style.setProperty('zoom', String(scale), 'important');
    for (var pass = 0; pass < 4; pass += 1) {
      var renderedHeight = pendingPrintClone.getBoundingClientRect().height;
      if (!renderedHeight || renderedHeight <= availableHeightPx * 0.985) break;
      scale = Math.max(0.25, scale * (availableHeightPx * 0.985 / renderedHeight) * 0.995);
      pendingPrintClone.style.setProperty('zoom', String(scale), 'important');
    }
    // Paksa browser memperbarui layout setelah skala akhir diterapkan.
    pendingPrintClone.getBoundingClientRect();
  });

  window.addEventListener('afterprint', cleanupPrint);
  window.addEventListener('focus', function () {
    // Browser yang tidak mengirim afterprint tetap dipulihkan ketika fokus kembali
    // setelah dialog cetak ditutup. Hanya bersihkan jika clone memang sedang aktif.
    if (pendingPrintClone && awaitingPrintReturn) cleanupPrint();
  });

  // Delegasi fase capture memastikan tombol tetap bekerja meskipun modal dibuat ulang
  // atau listener tombol lain di modul cetak ikut terpasang.
  document.addEventListener('click', function (event) {
    var action = event.target && event.target.closest
      ? event.target.closest('#medix-print-action') : null;
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    exportLKPdf();
  }, true);

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && el('medix-print-settings-modal') &&
        el('medix-print-settings-modal').classList.contains('show')) {
      window.medixClosePrintSettings();
    }
  });
})();
