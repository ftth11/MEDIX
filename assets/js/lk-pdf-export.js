/* MEDIX LK: export a real PDF file without invoking the browser print dialog. */
(function () {
  'use strict';

  var activeConfig = null;
  var busy = false;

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
      if (action) action.textContent = 'Unduh File PDF';
      var paper = el('medix-print-paper');
      if (paper && !paper.options.length) {
        [['A4','A4'],['Letter','Letter'],['Legal','Legal']].forEach(function (item) {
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
      var summary = el('medix-print-summary');
      if (summary) summary.textContent = 'Dokumen akan dibuat sebagai PDF dan diunduh langsung. Tidak membuka dialog cetak browser.';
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

  async function exportLKPdf() {
    if (busy) return;
    var area = el('area-lembar-kerja-resmi');
    var html2canvas = window.html2canvas;
    var jsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!area || !html2canvas || !jsPDF) {
      toast('Komponen PDF belum tersedia. Muat ulang aplikasi lalu coba kembali.', 'error');
      return;
    }
    busy = true;
    var action = el('medix-print-action');
    if (action) { action.disabled = true; action.textContent = 'Menyiapkan PDF…'; }
    var staging = null;
    try {
      if (typeof window.siapkanLKUntukCetak === 'function') window.siapkanLKUntukCetak();
      staging = area.cloneNode(true);
      staging.id = 'medix-lk-pdf-staging';
      staging.classList.remove('hidden', 'medix-lk-locked', 'medix-lk-print-ready');
      staging.style.cssText = 'position:fixed;left:-100000px;top:0;width:794px;max-width:794px;height:auto;min-height:0;overflow:visible;transform:none;zoom:1;background:#fff;color:#0f172a;z-index:-1;';
      staging.querySelectorAll('.no-print,button,[type="file"],.absolute.top-4.right-4').forEach(function (node) { node.remove(); });
      staging.querySelectorAll('input,textarea,select').forEach(function (node) {
        node.style.setProperty('color', '#0f172a', 'important');
        node.style.setProperty('background', '#fff', 'important');
        node.style.setProperty('opacity', '1', 'important');
      });
      staging.querySelectorAll('*,*::before,*::after').forEach(function (node) {
        if (node.style) {
          node.style.setProperty('box-shadow', 'none', 'important');
          node.style.setProperty('text-shadow', 'none', 'important');
        }
      });
      syncFormState(area, staging);
      document.body.appendChild(staging);
      await waitForImages(staging);
      await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });

      var canvas = await html2canvas(staging, {
        scale: 2, backgroundColor: '#ffffff', useCORS: true,
        allowTaint: false, logging: false, width: 794,
        windowWidth: 794, scrollX: 0, scrollY: 0
      });
      if (!canvas.width || !canvas.height) throw new Error('Konten LK kosong atau tidak dapat dirender.');

      var paper = (el('medix-print-paper') && el('medix-print-paper').value) || 'A4';
      var orientation = (activeConfig && activeConfig.defaultOrientation) || 'portrait';
      var margin = Math.max(0, Math.min(25, Number(el('medix-print-margin') && el('medix-print-margin').value) || 0));
      var pdf = new jsPDF({ orientation: orientation, unit: 'mm', format: paper, compress: true });
      var pageWidth = pdf.internal.pageSize.getWidth();
      var pageHeight = pdf.internal.pageSize.getHeight();
      var usableWidth = pageWidth - margin * 2;
      var usableHeight = pageHeight - margin * 2;
      var sliceHeight = Math.max(1, Math.floor(canvas.width * usableHeight / usableWidth));
      var pageCount = Math.ceil(canvas.height / sliceHeight);

      for (var page = 0; page < pageCount; page++) {
        if (page > 0) pdf.addPage(paper, orientation);
        var sourceY = page * sliceHeight;
        var currentHeight = Math.min(sliceHeight, canvas.height - sourceY);
        var pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = currentHeight;
        pageCanvas.getContext('2d').drawImage(canvas, 0, sourceY, canvas.width, currentHeight, 0, 0, canvas.width, currentHeight);
        var imageData = pageCanvas.toDataURL('image/jpeg', 0.94);
        var renderHeight = currentHeight * usableWidth / canvas.width;
        pdf.addImage(imageData, 'JPEG', margin, margin, usableWidth, renderHeight, undefined, 'FAST');
        pageCanvas.width = 1; pageCanvas.height = 1;
      }

      var no = (el('dlk-no') && el('dlk-no').value) || 'Lembar-Kerja';
      var safeName = String(no).replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'Lembar-Kerja';
      pdf.setProperties({ title: 'Lembar Kerja Pemeliharaan ' + no, subject: 'MEDIX - UPTD RSUD Kelas D Pondokgede', creator: 'MEDIX' });
      pdf.save('LK-' + safeName + '.pdf');
      setModal(false);
      document.body.classList.remove('medix-lk-printing');
      toast('File PDF berhasil dibuat dan diunduh (' + pageCount + ' halaman).', 'success');
    } catch (error) {
      console.error('Ekspor PDF LK gagal:', error);
      toast('PDF belum berhasil dibuat: ' + (error && error.message ? error.message : 'kesalahan tidak diketahui'), 'error');
    } finally {
      if (staging && staging.parentNode) staging.parentNode.removeChild(staging);
      busy = false;
      if (action) { action.disabled = false; action.textContent = 'Unduh File PDF'; }
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var action = el('medix-print-action');
    if (action && !action.dataset.pdfBound) {
      action.dataset.pdfBound = '1';
      action.addEventListener('click', exportLKPdf);
    }
    var modal = el('medix-print-settings-modal');
    if (modal) modal.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') window.medixClosePrintSettings();
    });
  });
})();
