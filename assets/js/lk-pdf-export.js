/* MEDIX LK: one canonical HTML worksheet renderer for print and archived PDF. */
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
      var title = el('medix-print-title'), action = el('medix-print-action');
      if (title) title.textContent = (activeConfig && activeConfig.title) || 'Ekspor PDF';
      if (action) action.textContent = 'Cetak / Simpan PDF';
      var paper = el('medix-print-paper');
      if (paper && !paper.options.length) [['F4','F4 (210 × 330 mm)'],['Legal','Legal (216 × 356 mm)'],['A4','A4'],['Letter','Letter']].forEach(function (item) {
        var option=document.createElement('option');option.value=item[0];option.textContent=item[1];paper.appendChild(option);
      });
      if (paper) paper.value=(activeConfig&&activeConfig.defaultPreset)||'F4';
      var margin=el('medix-print-margin');if(margin)margin.value=String(activeConfig&&activeConfig.defaultMargin!=null?activeConfig.defaultMargin:5.08);
      var scale=el('medix-print-scale');if(scale)scale.value='100';
      var fit=el('medix-print-fit');if(fit)fit.value='fit';
      var orient=(activeConfig&&activeConfig.defaultOrientation)||'portrait';
      modal.querySelectorAll('[data-orient]').forEach(function(button){button.classList.toggle('active',button.getAttribute('data-orient')===orient);});
      var controls=modal.querySelector('.medix-print-controls');if(controls)controls.classList.toggle('medix-print-lk-fixed',activeConfig&&activeConfig.mode==='lk');
      var summary=el('medix-print-summary');if(summary)summary.textContent='LK dicetak pada kertas F4 portrait (210 × 330 mm), margin atas/bawah 0,1 inci dan kiri/kanan 0,2 inci.';
    }
  }
  window.medixOpenPrintSettings=function(targetWindow,config){
    config=config||{};
    if(config.mode==='child-print'&&targetWindow&&targetWindow!==window){try{targetWindow.focus();targetWindow.print();}catch(error){console.error('Gagal membuka cetak dokumen:',error);}return;}
    setModal(true,config);
  };
  window.medixClosePrintSettings=function(){
    if(busy)return;setModal(false);
    var area=el('area-lembar-kerja-resmi');if(area)area.classList.remove('medix-lk-print-ready');
    document.body.classList.remove('medix-lk-printing');
    var trigger=area&&area.querySelector('button[onclick*="pemicuCetakDokumen"]');if(trigger)trigger.focus({preventScroll:true});
  };
  function syncFormState(source,clone){
    var originals=source.querySelectorAll('input,textarea,select,canvas'),copies=clone.querySelectorAll('input,textarea,select,canvas');    originals.forEach(function(node,index){var copy=copies[index];if(!copy)return;
      if(node.tagName==='TEXTAREA')copy.textContent=node.value;
      else if(node.tagName==='SELECT')Array.from(copy.options).forEach(function(option,i){option.selected=!!node.options[i]&&node.options[i].selected;});
      else if(node.tagName==='INPUT'){if(node.type==='checkbox'||node.type==='radio')copy.checked=node.checked;else copy.setAttribute('value',node.value||'');}
      else if(node.tagName==='CANVAS'){try{copy.getContext('2d').drawImage(node,0,0);}catch(_){}}
    });
  }
  async function waitForImages(root){
    await Promise.all(Array.from(root.querySelectorAll('img')).map(function(img){
      if(img.decode)return img.decode().catch(function(){});
      if(img.complete)return Promise.resolve();
      return new Promise(function(resolve){img.onload=resolve;img.onerror=resolve;});
    }));
  }
  function printStyle(){
    var style=document.createElement('style');style.id='medix-lk-f4-page-rule';
    style.textContent=[
      /* PDF memakai ukuran dan tipografi template lembar kerja; hanya area kertas yang ditetapkan. */
      '#area-lembar-kerja-resmi.medix-lk-pdf-render{display:block!important;position:absolute!important;left:-100000px!important;top:0!important;right:auto!important;bottom:auto!important;width:204.92mm!important;max-width:204.92mm!important;min-width:204.92mm!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important;color:#0f172a!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div{width:100%!important;max-width:100%!important;min-width:0!important;height:auto!important;min-height:0!important;margin:0!important;padding:3mm!important;border:0.25mm solid #334155!important;overflow:visible!important;background:#fff!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render *{box-sizing:border-box!important;max-height:none!important;overflow:visible!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render [style*="max-height"],#area-lembar-kerja-resmi.medix-lk-pdf-render [style*="overflow"]{max-height:none!important;overflow:visible!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-section,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-panel,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-content,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-form-section{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .no-print,#area-lembar-kerja-resmi.medix-lk-pdf-render button,#area-lembar-kerja-resmi.medix-lk-pdf-render input[type=file]{display:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card{display:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-only{display:block!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-verification-panel,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-audit-details{display:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render input:not([type=radio]):not([type=checkbox]),#area-lembar-kerja-resmi.medix-lk-pdf-render textarea,#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-value{background:transparent!important;color:#111827!important;box-shadow:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render textarea{resize:none!important;overflow:visible!important;white-space:pre-wrap!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-field{display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;white-space:pre-wrap!important;overflow:visible!important;overflow-wrap:anywhere!important;word-break:break-word!important;min-width:0!important;max-width:100%!important;height:auto!important;max-height:none!important;line-height:1.25!important;padding:3px 4px!important;color:#111827!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-multiline{display:block!important;text-align:center!important;white-space:pre-wrap!important;overflow:visible!important;overflow-wrap:anywhere!important;word-break:break-word!important;height:auto!important;min-height:24px!important;max-height:none!important;line-height:1.3!important;padding:5px 4px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;align-items:center!important;justify-items:center!important;gap:14px!important;width:100%!important;margin:3px auto 5px!important;font-family:Arial,Helvetica,sans-serif!important;font-size:10px!important;line-height:1.25!important;font-weight:600!important;color:#1f2937!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item{display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;min-width:0!important;margin:0!important;white-space:nowrap!important;font-family:inherit!important;font-size:inherit!important;line-height:inherit!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-no"],#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-tgl"]{display:inline-flex!important;vertical-align:middle!important;align-items:center!important;justify-content:center!important;flex:0 1 auto!important;width:150px!important;min-width:0!important;max-width:150px!important;font-family:Arial,Helvetica,sans-serif!important;font-size:10px!important;font-weight:700!important;line-height:1.2!important;letter-spacing:0!important;white-space:nowrap!important;overflow:visible!important;padding:1px 3px!important;min-height:16px!important;height:auto!important;border:0!important;border-bottom:1px solid #475569!important;border-radius:0!important;background:transparent!important;color:#111827!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-no"]{width:145px!important;max-width:145px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-tgl"]{width:155px!important;max-width:155px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-tgl"]{border:0!important;border-bottom:0!important;box-shadow:none!important;text-decoration:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render table{width:100%!important;table-layout:fixed!important;border-collapse:collapse!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render th,#area-lembar-kerja-resmi.medix-lk-pdf-render td{vertical-align:middle!important;text-align:center!important;white-space:normal!important;overflow:visible!important;overflow-wrap:anywhere!important;word-break:break-word!important;height:auto!important;max-height:none!important;line-height:1.25!important;padding:4px 3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render tr{break-inside:avoid!important;page-break-inside:avoid!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-uraian-structured,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-wrap{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{text-align:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options{justify-content:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render table{border-collapse:collapse!important;border-spacing:0!important;margin-block:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render table th,#area-lembar-kerja-resmi.medix-lk-pdf-render table td{border-width:1px!important;padding:2px 3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary{border-radius:0!important;box-shadow:none!important;margin-block:1px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-heading{margin:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div>*{margin-block:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-wrap,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-uraian-structured,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary{margin:0!important;padding:2px!important;gap:2px!important;border-radius:0!important;box-shadow:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card+.lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card+.lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid+.lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table+.lk-data-table{margin-top:-1px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render table,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table{width:100%!important;max-width:100%!important;margin:0!important;border-collapse:collapse!important;border-spacing:0!important;table-layout:fixed!important}',      '#area-lembar-kerja-resmi.medix-lk-pdf-render th,#area-lembar-kerja-resmi.medix-lk-pdf-render td{padding:1.5px 2px!important;line-height:1.12!important;border:1px solid #334155!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render h1,#area-lembar-kerja-resmi.medix-lk-pdf-render h2,#area-lembar-kerja-resmi.medix-lk-pdf-render h3,#area-lembar-kerja-resmi.medix-lk-pdf-render h4,#area-lembar-kerja-resmi.medix-lk-pdf-render p{margin-block:1px!important;line-height:1.12!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div{padding:2mm!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div>*+*{margin-top:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card{padding:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{padding:1.5px 2px!important;line-height:1.12!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid{margin-top:2px!important}',
      '/* MEDIX LK FORM V2 COMPACT / CONNECTED GRID */     /* MEDIX LK FORM V2 COMPACT / CONNECTED GRID */     #area-lembar-kerja-resmi.medix-lk-pdf-render>div{padding:2mm!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render>div.space-y-3>:not([hidden])~:not([hidden]){margin-top:0!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .grid{gap:0!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid{margin:0!important;border-radius:0!important;box-shadow:none!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card,     #area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper{border:1px solid #64748b!important;padding:3px!important;margin-top:-1px!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;border-collapse:collapse!important;border-spacing:0!important;margin:0!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render th,     #area-lembar-kerja-resmi.medix-lk-pdf-render td{border:1px solid #64748b!important;padding:1.5px 2px!important;line-height:1.1!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head,     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-heading{margin:0!important;padding:2px 3px!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid{gap:0!important}     #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card{padding:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .grid{gap:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.lk-environment-card){gap:0!important;align-items:stretch!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card{margin:0!important;padding:2px!important;border-radius:0!important;box-shadow:none!important;justify-content:flex-start!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card{border-right:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card h4{margin:0 0 2px!important;padding:2px 3px!important;min-height:0!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card>div:last-child{margin-top:2px!important;padding:2px 3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-grid label{min-height:22px!important;padding:2px 4px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid{gap:0!important;margin:0!important;align-items:stretch!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card{padding:2px!important;margin:0!important;border-radius:0!important;box-shadow:none!important;min-height:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card>div{margin:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card h4{min-height:0!important;margin:0 0 2px!important;padding:2px 3px!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card [id^="box-list-"]{gap:2px!important;margin:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card [id^="box-list-"]>*{margin:0!important;padding-block:1px!important;line-height:1.2!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:0!important;padding:0!important;margin:2px 0 0!important;align-items:stretch!important;border:1px solid #9aa6b2!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;gap:2px!important;padding:3px 4px!important;min-width:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-role{display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;min-height:20px!important;margin:0!important;padding:2px!important;line-height:1.2!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad{position:relative!important;width:100%!important;height:44px!important;margin:2px 0!important;overflow:hidden!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name{width:100%!important;min-width:0!important;margin-top:auto!important;text-align:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name select{width:100%!important;min-width:0!important;text-align:center!important;text-align-last:center!important;font-size:8px!important;line-height:1.2!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{text-align:center!important;vertical-align:middle!important}',
      /* Cetak arsip F4: padatkan tinggi agar isi menggunakan lebar bidang cetak. */
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render,#area-lembar-kerja-resmi.medix-lk-pdf-render *{font-family:Arial,Helvetica,sans-serif!important;font-size:8px!important;letter-spacing:0!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render>div{padding:1mm!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render>div>*+*{margin-top:0!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card{padding:1px!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render table th,#area-lembar-kerja-resmi.medix-lk-pdf-render table td{padding:.7px 1.5px!important;line-height:1.04!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-role{min-height:14px!important;padding:1px!important;line-height:1.05!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad{height:27px!important;margin:0!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card{gap:1px!important;padding:1px 2px!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name{line-height:1.05!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-grid label{min-height:16px!important;padding:1px 2px!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card h4,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-heading{padding:1px 2px!important;margin:0!important;line-height:1.05!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card [id^="box-list-"]>*{padding-block:0!important;line-height:1.05!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render h1,#area-lembar-kerja-resmi.medix-lk-pdf-render h2,#area-lembar-kerja-resmi.medix-lk-pdf-render h3,#area-lembar-kerja-resmi.medix-lk-pdf-render h4,#area-lembar-kerja-resmi.medix-lk-pdf-render p{margin-block:0!important;line-height:1.05!important}'
      ,'#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta{margin:1px auto 2px!important;gap:6px!important;font-size:8px!important}',
    '#area-lembar-kerja-resmi .lk-pfa-table{width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important}#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(1),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(1){width:24%!important}#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(2),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(2){width:7%!important}#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(3),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(3),#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(4),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(4),#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(5),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(5),#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(6),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(6){width:10%!important}#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(7),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(7){width:13%!important}#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(8),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(8){width:16%!important}#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center{padding:2px 1px!important;white-space:normal!important;overflow:hidden!important}#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center .pfa-choice-group,#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center .pfa-choice-static{display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:center!important;gap:1px!important;width:100%!important;max-width:100%!important;min-width:0!important;white-space:normal!important;overflow:hidden!important}#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center .pfa-choice-group label,#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center .pfa-choice-static span{display:flex!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;white-space:nowrap!important;font-size:7px!important;line-height:1.1!important}#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center .pfa-choice-group input[type=radio]{width:9px!important;height:9px!important;min-width:9px!important;flex:0 0 9px!important;margin:0!important}',
    ].join('\\n');
    style.textContent += "\n\n/* LK FINAL POLISH V148 */\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td {\n  vertical-align: middle !important;\n  padding-top: 5px !important;\n  padding-bottom: 5px !important;\n  line-height: 1.25 !important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table textarea { text-align:left !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-grid,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-grid * { text-align:left !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card h4 { text-align:center !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card #box-list-alatkerja,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card #box-list-fisik,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card #box-list-fungsi,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card #box-list-alatkerja *,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card #box-list-fisik *,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card #box-list-fungsi * { text-align:left !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper * { text-align:left !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card .lk-reference-grid,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card .lk-reference-grid *,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes * { text-align:left !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card { padding:2px 4px !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-check-grid { gap:1px !important; grid-auto-rows:minmax(20px,auto) !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes textarea,\n#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field=\"dlk-maintenance-notes\"] { min-height:58px !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:first-child,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:first-child * { text-align:left !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card { border:0 !important; border-left:1px solid #64748b !important; border-right:1px solid #64748b !important; margin:0 !important; padding:2px 4px !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-title { border:0 !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card { gap:0 !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad { height:28px !important; margin:0 !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name { margin-top:-2px !important; padding:0 !important; line-height:1.1 !important; }\n#area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field=\"dlk-tgl\"],\n#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-tgl { border:0 !important; border-bottom:0 !important; box-shadow:none !important; text-decoration:none !important; }\n";
    style.textContent += "\n/* LK FINAL ALIGNMENT V149: isi tabel dan area tanda tangan rata tengah. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th *,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td * {\n  text-align:center!important;text-align-last:center!important;vertical-align:middle!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td {\n  padding:5px 4px!important;line-height:1.3!important;height:auto!important;box-sizing:border-box!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td .medix-lk-pdf-field {\n  display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;\n  min-height:22px!important;margin:0 auto!important;padding:3px 4px!important;text-align:center!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card {\n  display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:flex-start!important;\n  gap:0!important;text-align:center!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-role {\n  width:100%!important;text-align:center!important;justify-content:center!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad {\n  display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;margin:0!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-action {display:none!important;height:0!important;min-height:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name {\n  display:flex!important;align-items:flex-start!important;justify-content:center!important;align-self:center!important;\n  width:100%!important;height:auto!important;min-height:19px!important;margin:-1px auto 0!important;\n  padding:0 2px 2px!important;border-bottom:1px solid #111827!important;text-align:center!important;line-height:1.15!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-signature {\n  display:block!important;width:auto!important;max-width:90%!important;height:100%!important;max-height:100%!important;\n  object-fit:contain!important;object-position:center center!important;margin:0 auto!important;\n}\n";
    style.textContent += "\n\n/* LK DESIGN SYSTEM V153 — satu hierarki visual untuk form dan dokumen resmi. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-city{font-size:12px!important;font-weight:700!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-dinas{font-size:13px!important;font-weight:800!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-rsud{font-size:16px!important;font-weight:900!important;line-height:1.18!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-address{font-size:9px!important;line-height:1.25!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-letterhead{align-items:center!important;gap:10px!important;padding-bottom:5px!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-letterhead-logo{width:58px!important;height:58px!important;flex:0 0 58px!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-letterhead-content{flex:1 1 auto!important;min-width:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .text-center>h3.text-xs,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .text-center>h3.text-sm{display:block!important;font-size:15px!important;font-weight:900!important;line-height:1.25!important;letter-spacing:.25px!important;text-align:center!important;text-decoration:none!important;padding:3px 0 5px!important;border-bottom:1px solid #334155!important;margin:2px 0 4px!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card h4,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card:not(.lk-environment-card)>div:first-child>div:first-child h4,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card h4,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper>h4,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-heading,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card .font-black.text-slate-800{display:flex!important;align-items:center!important;justify-content:flex-start!important;width:100%!important;min-height:25px!important;box-sizing:border-box!important;margin:0 0 4px!important;padding:5px 7px!important;background:#eef2f6!important;border:1px solid #cbd5e1!important;border-left:3px solid #475569!important;color:#172033!important;font-size:10px!important;font-weight:800!important;line-height:1.2!important;text-align:left!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head{justify-content:space-between!important;gap:8px!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head h4{margin:0!important;padding:0!important;background:transparent!important;border:0!important;font-size:10px!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card .font-black.text-slate-800{border:0!important;background:transparent!important;padding:0!important;margin:0!important;min-height:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card{border-color:#94a3b8!important;border-radius:3px!important;box-shadow:none!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render table{border-collapse:collapse!important;border-spacing:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,#area-lembar-kerja-resmi.medix-lk-pdf-render table td{vertical-align:middle!important;text-align:center!important;border-color:#64748b!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper label,#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper textarea,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid label,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid select,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes textarea{text-align:left!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card h4{text-align:left!important}\n";
    style.textContent += "\n\n/* LK V154 — canonical section-heading component and matching paper width. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render>div{\n  width:100%!important;max-width:100%!important;min-width:0!important;\n  padding:2mm!important;border:1px solid #334155!important;border-radius:3px!important;\n  box-sizing:border-box!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-section-title,\n#area-lembar-kerja-resmi.medix-lk-pdf-render h4.lk-section-title{\n  display:flex!important;align-items:center!important;justify-content:flex-start!important;\n  width:100%!important;min-height:24px!important;box-sizing:border-box!important;\n  margin:0 0 3px!important;padding:4px 7px!important;\n  background:#eef2f6!important;border:1px solid #cbd5e1!important;border-left:3px solid #475569!important;\n  color:#172033!important;font-size:10px!important;font-weight:800!important;line-height:1.2!important;\n  text-align:left!important;vertical-align:middle!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head{\n  display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;\n  width:100%!important;min-height:0!important;margin:0!important;padding:0!important;\n  background:transparent!important;border:0!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-head h4.lk-section-title{flex:1 1 auto!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-heading.lk-section-title{margin:0 0 3px!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card .lk-section-title{background:transparent!important;border:0!important;padding:0!important;margin:0!important;min-height:0!important}\n";

    style.textContent += `\n
/* LK FINAL OVERRIDE — berlaku setelah seluruh aturan layout lama, untuk form dan PDF arsip. */
#area-lembar-kerja-resmi .medix-letterhead,
#area-lembar-kerja-resmi .medix-letterhead *{color:#000!important;font-weight:800!important}
#area-lembar-kerja-resmi .lk-data-table th,
#area-lembar-kerja-resmi .lk-data-table td,
#area-lembar-kerja-resmi .lk-data-table td *,
#area-lembar-kerja-resmi .lk-data-table input,
#area-lembar-kerja-resmi .lk-data-table select,
#area-lembar-kerja-resmi .lk-data-table textarea{ text-align:left!important;text-align-last:left!important }
#area-lembar-kerja-resmi .lk-pfa-table{border:1px solid #64748b!important;border-collapse:collapse!important;border-spacing:0!important}
#area-lembar-kerja-resmi .lk-pfa-table th,
#area-lembar-kerja-resmi .lk-pfa-table td{border:1px solid #64748b!important}
#area-lembar-kerja-resmi #dlk-bhp-print-summary{border:1px solid #64748b!important;border-radius:0!important;box-shadow:none!important}
#area-lembar-kerja-resmi .lk-bhp-print-table{width:100%!important;border:1px solid #64748b!important;border-collapse:collapse!important;border-spacing:0!important}
#area-lembar-kerja-resmi .lk-bhp-print-table th,
#area-lembar-kerja-resmi .lk-bhp-print-table td{border:1px solid #64748b!important;text-align:left!important;text-align-last:left!important;vertical-align:middle!important}
#area-lembar-kerja-resmi .lk-final-result-card{border:1px solid #64748b!important;border-radius:0!important;box-shadow:none!important;text-align:left!important}
#area-lembar-kerja-resmi .lk-final-result-title{display:block!important;text-align:left!important;border:0!important;border-bottom:1px solid #64748b!important}
#area-lembar-kerja-resmi .lk-final-result-options{display:flex!important;flex-wrap:wrap!important;justify-content:flex-start!important;align-items:center!important;gap:4px 14px!important;border:0!important}
#area-lembar-kerja-resmi .lk-final-result-options label{display:flex!important;justify-content:flex-start!important;align-items:center!important;text-align:left!important;border:0!important;border-right:0!important;white-space:normal!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td *,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table textarea,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-title,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label{ text-align:left!important;text-align-last:left!important }
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{border:1px solid #64748b!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{border:1px solid #64748b!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label{border:0!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-only,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-body{width:100%!important;max-width:100%!important;min-width:0!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;max-width:100%!important;table-layout:fixed!important;border-collapse:collapse!important;border-spacing:0!important;font-size:9px!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{padding:5px 4px!important;min-height:27px!important;height:auto!important;line-height:1.3!important;vertical-align:middle!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;border:1px solid #64748b!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th{font-size:9px!important;font-weight:800!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:first-child{text-align:left!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:first-child b{display:inline-block!important;margin-bottom:2px!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:nth-child(4){text-align:center!important}

/* LK PFA WIDTH FIX — final override for saved-PDF rendering; no split status column. */
#area-lembar-kerja-resmi .lk-pfa-wrap{width:100%!important;max-width:100%!important;min-width:0!important;overflow:visible!important}
#area-lembar-kerja-resmi .lk-pfa-table{width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important;border-spacing:0!important}
#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(1),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(1){width:26%!important}
#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(2),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(2){width:8%!important}
#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(3),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(3),#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(4),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(4),#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(5),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(5),#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(6),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(6){width:11%!important}
#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(7),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(7){width:11%!important}
#area-lembar-kerja-resmi .lk-pfa-table th:nth-child(8),#area-lembar-kerja-resmi .lk-pfa-table td:nth-child(8){width:11%!important}
#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center{white-space:nowrap!important;text-align:center!important;border:1px solid #64748b!important}
#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label,#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label+label{display:inline-flex!important;float:none!important;position:static!important;width:auto!important;min-width:0!important;margin:0 2px!important;padding:0!important;border:0!important;border-left:0!important;border-right:0!important;background:none!important;box-shadow:none!important;outline:0!important;white-space:nowrap!important}
#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label:before,#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label:after{display:none!important;content:none!important}
#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center input[type=radio]{margin:0 2px 0 0!important;width:10px!important;height:10px!important}


#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;width:auto!important;border:0!important;background:transparent!important;box-shadow:none!important;white-space:nowrap!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-static span{display:inline-block!important;border:0!important;padding:0!important;margin:0!important}

`;
    style.textContent += `
/* PFA SAVED PDF: tabel dibatasi lebar konten kertas, kolom status cukup dan tidak terpotong. */
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-wrap{display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow:visible!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render table.lk-pfa-table{display:table!important;width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important;border-spacing:0!important;box-sizing:border-box!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td{box-sizing:border-box!important;min-width:0!important;max-width:100%!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(1),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(1){width:23%!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(2),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(2){width:7%!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(3),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(3),
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(4),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(4),
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(5),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(5),
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(6),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(6){width:10%!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(7),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(7){width:12%!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(8),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(8){width:18%!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center{padding:2px 1px!important;white-space:nowrap!important;text-align:center!important;overflow:hidden!important;border:1px solid #64748b!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-static{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-evenly!important;gap:2px!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;white-space:nowrap!important;overflow:hidden!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label,
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label+label{display:inline-flex!important;flex:0 1 auto!important;align-items:center!important;justify-content:center!important;gap:2px!important;width:auto!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;border-left:0!important;border-right:0!important;box-shadow:none!important;background:transparent!important;white-space:nowrap!important;font-size:7px!important}
#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-static span{display:inline-block!important;flex:0 1 auto!important;width:auto!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;white-space:nowrap!important;font-size:7px!important}
`;
style.textContent += "\n/* LK PDF FINAL V169 — readable PFA markers, connected borders and centered table cells. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center{display:table-cell!important;vertical-align:middle!important;text-align:center!important;border:1px solid #334155!important;padding:2px!important;white-space:nowrap!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-choice-static{display:inline-flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;gap:8px!important;width:auto!important;max-width:100%!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;white-space:nowrap!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-choice-option{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;gap:3px!important;white-space:nowrap!important;font-size:8px!important;line-height:1.2!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-mark{display:inline-block!important;width:10px!important;height:10px!important;flex:0 0 10px!important;box-sizing:border-box!important;border:1px solid #111827!important;border-radius:50%!important;background:#fff!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-mark.is-checked{background:radial-gradient(circle,#111827 0 3px,#fff 3.2px)!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;justify-items:stretch!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item:first-child{justify-content:flex-start!important;text-align:left!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item:last-child{justify-content:flex-end!important;text-align:right!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,#area-lembar-kerja-resmi.medix-lk-pdf-render table td{vertical-align:middle!important;text-align:center!important;text-align-last:center!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td *,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select{text-align:left!important;text-align-last:left!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-only,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{display:block!important;border:1px solid #334155!important;border-radius:0!important;box-shadow:none!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;max-width:100%!important;border-collapse:collapse!important;border-spacing:0!important;table-layout:fixed!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{border:1px solid #334155!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label{border:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card{border:1px solid #334155!important;border-radius:0!important;box-shadow:none!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card{border-right:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.lk-environment-card),#area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.uraian-pekerjaan-wrapper){gap:0!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper + .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card + .lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card + .lk-reference-card{margin-top:-1px!important}\n";
    style.textContent += "\n/* LK PDF FINAL V168 — radio terlihat pada raster PDF; Baik/Tidak tanpa garis internal. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-static{display:inline-flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:center!important;gap:7px!important;width:auto!important;max-width:100%!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;white-space:nowrap!important;overflow:visible!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label+label{display:inline-flex!important;flex:0 0 auto!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:2px!important;width:auto!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;border-left:0!important;border-right:0!important;border-radius:0!important;outline:0!important;background:transparent!important;box-shadow:none!important;white-space:nowrap!important;font-size:8px!important;line-height:1.15!important;overflow:visible!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label:before,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label:after{content:none!important;display:none!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group input[type=radio]{appearance:none!important;-webkit-appearance:none!important;display:inline-block!important;flex:0 0 9px!important;width:9px!important;height:9px!important;min-width:9px!important;margin:0!important;padding:0!important;border:1px solid #111827!important;border-radius:50%!important;background:#fff!important;box-shadow:none!important;opacity:1!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group input[type=radio]:checked{background:radial-gradient(circle,#111827 0 2.5px,#fff 2.7px)!important}\n/* Data alat kesehatan dibuat rata kiri pada PDF. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td *,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table textarea{text-align:left!important;text-align-last:left!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table .medix-lk-pdf-field{justify-content:flex-start!important;text-align:left!important;padding-left:4px!important}\n";
    style.textContent += "\n/* LK PDF V169 OVERRIDE — these rules intentionally load after all legacy PFA styles. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center{display:table-cell!important;vertical-align:middle!important;text-align:center!important;border:1px solid #334155!important;padding:2px!important;white-space:nowrap!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-choice-static{display:inline-flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;gap:8px!important;width:auto!important;max-width:100%!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;white-space:nowrap!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-choice-option{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;gap:3px!important;white-space:nowrap!important;font-size:8px!important;line-height:1.2!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-mark{display:inline-block!important;width:10px!important;height:10px!important;flex:0 0 10px!important;box-sizing:border-box!important;border:1px solid #111827!important;border-radius:50%!important;background:#fff!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table .pfa-mark.is-checked{background:radial-gradient(circle,#111827 0 3px,#fff 3.2px)!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;justify-items:stretch!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item:first-child{justify-content:flex-start!important;text-align:left!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item:last-child{justify-content:flex-end!important;text-align:right!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,#area-lembar-kerja-resmi.medix-lk-pdf-render table td{vertical-align:middle!important;text-align:center!important;text-align-last:center!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td *,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select{text-align:left!important;text-align-last:left!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-only,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{display:block!important;border:1px solid #334155!important;border-radius:0!important;box-shadow:none!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;max-width:100%!important;min-width:0!important;border-collapse:collapse!important;border-spacing:0!important;table-layout:fixed!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{border:1px solid #334155!important;vertical-align:middle!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label{border:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card{border:1px solid #334155!important;border-radius:0!important;box-shadow:none!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card{border-right:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.lk-environment-card),#area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.uraian-pekerjaan-wrapper){gap:0!important;margin:0!important}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper + .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card + .lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card + .lk-reference-card{margin-top:-1px!important}\n";
    style.textContent += "\n/* Pengaturan akhir: semua isi tabel PDF rata tengah, metadata No LK/keterangan waktu tetap sesuai posisi masing-masing. */\n#area-lembar-kerja-resmi.medix-lk-pdf-render table th,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td,\n#area-lembar-kerja-resmi.medix-lk-pdf-render table td *,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select{\n  text-align:center!important;text-align-last:center!important;vertical-align:middle!important;\n}\n#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table .medix-lk-pdf-field{\n  justify-content:center!important;text-align:center!important;\n}\n";
    document.head.appendChild(style);return style;
  }
  window.medixGenerateCanonicalLkPdf=async function(record){
    if(!window.jspdf||!window.jspdf.jsPDF)throw new Error('Library PDF belum termuat.');
    if(typeof window.html2canvas!=='function')throw new Error('Library render LK belum termuat.');
    if(typeof window.medixCreateSavedLKPrintClone!=='function')throw new Error('Template arsip LK belum siap.');
    var clone=window.medixCreateSavedLKPrintClone(record||{}),style=printStyle();
    try{
      document.body.appendChild(clone);
      await waitForImages(clone);
      await new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(resolve);});});
      // Lepaskan pembatas tinggi/scroll pada setiap pembungkus template agar
      // bagian paling bawah ikut masuk ke area tangkapan, bukan terpotong.
      Array.from(clone.querySelectorAll('*')).forEach(function(node){
        var computed=window.getComputedStyle(node);
        if(computed.maxHeight!=='none')node.style.setProperty('max-height','none','important');
        if(computed.overflowY==='hidden'||computed.overflowY==='auto'||computed.overflowY==='scroll'){
          node.style.setProperty('overflow-y','visible','important');
          node.style.setProperty('height','auto','important');
        }
        if((node.tagName==='DIV'||node.tagName==='SECTION'||node.tagName==='ARTICLE') &&
          computed.height!=='auto' && (computed.maxHeight!=='none'||computed.overflowY!=='visible')){
          node.style.setProperty('height','auto','important');
        }
      });
      await new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(resolve);});});      var rootRect=clone.getBoundingClientRect();
      var captureWidth=Math.ceil(rootRect.width);
      var descendantBottom=Array.from(clone.querySelectorAll('*')).reduce(function(bottom,node){
        var rect=node.getBoundingClientRect();return Math.max(bottom,rect.bottom-rootRect.top);
      },rootRect.height);
      // Tambahan 24 px mencegah pembulatan rasterisasi memotong garis/border terakhir.
      var captureHeight=Math.ceil(Math.max(clone.scrollHeight,descendantBottom)+24);
      clone.style.setProperty('height',captureHeight+'px','important');
      if(captureWidth<100||captureHeight<100)throw new Error('Ukuran area LK arsip tidak valid.');
      var canvas=await window.html2canvas(clone,{scale:3,backgroundColor:'#ffffff',useCORS:true,allowTaint:false,logging:false,scrollX:0,scrollY:0,width:captureWidth,height:captureHeight,windowWidth:Math.max(1024,captureWidth+100),windowHeight:captureHeight+200});
      if(!canvas.width||!canvas.height)throw new Error('Tampilan LK arsip kosong.');
      var pdf=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:[210,330],compress:true});
      // Standar cetak LK: F4 portrait 210 × 330 mm.
      // Margin keempat sisi 2,54 mm (0,1 inci).
      // Area efektif 204,92 × 324,92 mm; konten diperkecil proporsional agar tetap satu halaman.
      var pageArea=document.createElement('canvas');
      var pageAreaWidth=Math.round(204.92*96/25.4*3),pageAreaHeight=Math.round(324.92*96/25.4*3);
      pageArea.width=pageAreaWidth;pageArea.height=pageAreaHeight;
      var pageContext=pageArea.getContext('2d');
      pageContext.fillStyle='#ffffff';pageContext.fillRect(0,0,pageAreaWidth,pageAreaHeight);
      var fit=Math.min(pageAreaWidth/canvas.width,pageAreaHeight/canvas.height);
      var drawW=Math.round(canvas.width*fit),drawH=Math.round(canvas.height*fit);
      var drawX=Math.round((pageAreaWidth-drawW)/2),drawY=Math.round((pageAreaHeight-drawH)/2);
      pageContext.drawImage(canvas,drawX,drawY,drawW,drawH);
      if(fit<0.72)console.warn('LK arsip sangat padat; seluruh isi dipertahankan dalam satu halaman F4 dengan margin 0,1 inci pada keempat sisi.',{fit:fit,captureHeight:captureHeight});
      pdf.addImage(pageArea.toDataURL('image/png'),'PNG',2.54,2.54,204.92,324.92,undefined,'FAST');
      return pdf.output('blob');
    }finally{
      if(clone.parentNode)clone.parentNode.removeChild(clone);
      if(style.parentNode)style.parentNode.removeChild(style);
    }
  };
  function cleanupPrint(){
    if(pendingPrintClone&&pendingPrintClone.parentNode)pendingPrintClone.parentNode.removeChild(pendingPrintClone);
    pendingPrintClone=null;awaitingPrintReturn=false;document.body.classList.remove('medix-lk-printing');
    var pageStyle=el('medix-lk-f4-page-rule');if(pageStyle)pageStyle.remove();busy=false;
  }
  async function exportLKPdf(){
    if(busy)return;
    var area=el('area-lembar-kerja-resmi');if(!area){toast('Area Lembar Kerja tidak ditemukan.','error');return;}
    if(typeof window.siapkanLKUntukCetak==='function')window.siapkanLKUntukCetak();
    busy=true;
    try{
      setModal(false);
      var printClone=area.cloneNode(true);syncFormState(area,printClone);
      // Tampilkan tanggal dan jam dengan spasi, bukan pemisah ISO "T", pada hasil cetak.
      var workTime=printClone.querySelector('#dlk-tgl');
      if(workTime){
        var rawWorkTime=String(workTime.value||'').trim();
        var matchWorkTime=rawWorkTime.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
        var visibleWorkTime=matchWorkTime
          ? matchWorkTime[3]+'-'+matchWorkTime[2]+'-'+matchWorkTime[1]+' '+matchWorkTime[4]+':'+matchWorkTime[5]
          : rawWorkTime.replace('T',' ');
        var workTimeText=document.createElement('div');
        workTimeText.className='medix-lk-pdf-field';
        workTimeText.setAttribute('data-pdf-field','dlk-tgl');
        workTimeText.textContent=visibleWorkTime||'-';
        workTime.replaceWith(workTimeText);
      }
      printClone.id='area-lembar-kerja-resmi';printClone.classList.remove('hidden');printClone.classList.add('medix-lk-print-ready');
      printClone.querySelectorAll('.no-print,button,input[type="file"]').forEach(function(node){node.classList.add('medix-print-clone-hidden');});
      pendingPrintClone=printClone;document.body.appendChild(printClone);
      area.classList.add('hidden');document.body.classList.add('medix-lk-printing');
      var pageStyle=document.createElement('style');pageStyle.id='medix-lk-f4-page-rule';      pageStyle.textContent=[
        '@media print{@page{size:210mm 330mm;margin:2.54mm}}',
        '@media print{#area-lembar-kerja-resmi #dlk-txt-deskripsi-tunggal{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important}}',
        '@media print{#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper{height:auto!important;max-height:none!important;overflow:visible!important}}',
        '#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center{border:1px solid #64748b!important;text-align:center!important;white-space:normal!important}',
    '#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:2px!important;margin:0 4px!important;padding:0!important;border:0!important;border-left:0!important;border-right:0!important;outline:0!important;box-shadow:none!important;background:transparent!important;white-space:nowrap!important}',
    '#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label+label{border:0!important;border-left:0!important;margin-left:4px!important;padding-left:0!important}',
    '#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label:before,#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center label:after{content:none!important;display:none!important}',
    '#area-lembar-kerja-resmi .lk-pfa-table td.pfa-center input[type=radio]{flex:0 0 auto!important;margin:0!important}',
    '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center{border:1px solid #64748b!important;text-align:center!important}',
    '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center label,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center label+label{border:0!important;border-left:0!important;border-right:0!important;box-shadow:none!important;outline:0!important}',
    ].join('\n');document.head.appendChild(pageStyle);
      await waitForImages(printClone);
      printClone.style.removeProperty('zoom');
      await new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(resolve);});});
      window.focus();awaitingPrintReturn=true;window.print();
    }catch(error){console.error('Cetak / Simpan PDF LK gagal:',error);toast('Cetak PDF belum dapat dibuka: '+(error&&error.message?error.message:'kesalahan tidak diketahui'),'error');cleanupPrint();}
  }
  window.medixPrintLKFromForm=exportLKPdf;
  window.addEventListener('beforeprint',function(){
    if(!pendingPrintClone)return;
    var availableHeightPx=324.92*96/25.4,scale=1;
    pendingPrintClone.style.setProperty('zoom',String(scale),'important');
    for(var pass=0;pass<4;pass++){
      var height=pendingPrintClone.getBoundingClientRect().height;
      if(!height||height<=availableHeightPx*.985)break;
      scale=Math.max(.25,scale*(availableHeightPx*.985/height)*.995);
      pendingPrintClone.style.setProperty('zoom',String(scale),'important');
    }
    pendingPrintClone.getBoundingClientRect();
  });
  window.addEventListener('afterprint',cleanupPrint);
  window.addEventListener('focus',function(){if(pendingPrintClone&&awaitingPrintReturn)cleanupPrint();});
  document.addEventListener('click',function(event){
    var action=event.target&&event.target.closest?event.target.closest('#medix-print-action'):null;
    if(!action)return;event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();exportLKPdf();
  },true);
  document.addEventListener('keydown',function(event){
    if(event.key==='Escape'&&el('medix-print-settings-modal')&&el('medix-print-settings-modal').classList.contains('show'))window.medixClosePrintSettings();
  });

  // Terapkan satu standar tinggi kolom dan tipografi pada formulir LK,
  // klon cetak, serta PDF arsip agar hasilnya konsisten.
  function applyLKUniformLayout(){
    if(document.getElementById('medix-lk-uniform-style'))return;
    var style=document.createElement('style');
    style.id='medix-lk-uniform-style';
    style.textContent=[
      '#area-lembar-kerja-resmi,#area-lembar-kerja-resmi *{font-family:Arial,Helvetica,sans-serif!important;font-size:8.5px!important;letter-spacing:0!important}',
      '#area-lembar-kerja-resmi h1{font-size:10px!important;font-weight:700!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi h2{font-size:11px!important;font-weight:700!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi h3,#area-lembar-kerja-resmi h4{font-size:9px!important;font-weight:700!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi .lk-document-meta,#area-lembar-kerja-resmi .lk-document-meta *{font-size:8.5px!important;font-family:Arial,Helvetica,sans-serif!important}',
      '#area-lembar-kerja-resmi table{width:100%!important;border-collapse:collapse!important;border-spacing:0!important;table-layout:fixed!important}',
      '#area-lembar-kerja-resmi table th,#area-lembar-kerja-resmi table td{font-family:Arial,Helvetica,sans-serif!important;font-size:8.5px!important;line-height:1.2!important;vertical-align:middle!important;box-sizing:border-box!important;padding:3px 4px!important}',
      '#area-lembar-kerja-resmi .lk-data-table input,#area-lembar-kerja-resmi .lk-data-table select,#area-lembar-kerja-resmi .lk-data-table textarea,#area-lembar-kerja-resmi .lk-pfa-table input,#area-lembar-kerja-resmi .lk-bhp-print-table input{font-family:Arial,Helvetica,sans-serif!important;font-size:8.5px!important;line-height:1.2!important;text-align:center!important;vertical-align:middle!important;box-sizing:border-box!important;min-height:20px!important;height:20px!important;padding:1px 3px!important}',
      '#area-lembar-kerja-resmi .lk-info-top-card,#area-lembar-kerja-resmi .lk-work-check-card{height:100%!important;min-height:0!important;align-self:stretch!important;box-sizing:border-box!important}',
      '#area-lembar-kerja-resmi .lk-info-top-card{display:flex!important;flex-direction:column!important}',
      '#area-lembar-kerja-resmi .lk-info-top-card>div:last-child{margin-top:auto!important}',
      '#area-lembar-kerja-resmi .lk-work-check-grid{display:grid!important;align-items:stretch!important}',
      '#area-lembar-kerja-resmi .lk-signature-grid{align-items:stretch!important}',
      '#area-lembar-kerja-resmi .lk-signature-card{min-height:88px!important;box-sizing:border-box!important}',
      '#area-lembar-kerja-resmi .lk-signature-role,#area-lembar-kerja-resmi .lk-signature-name{font-family:Arial,Helvetica,sans-serif!important;font-size:8.5px!important;line-height:1.2!important}',
      '#area-lembar-kerja-resmi .lk-environment-grid label{font-family:Arial,Helvetica,sans-serif!important;font-size:8.5px!important;line-height:1.2!important}',
      '#area-lembar-kerja-resmi .lk-date-label,#area-lembar-kerja-resmi .lk-date-input{font-family:Arial,Helvetica,sans-serif!important;font-size:8.5px!important}',
      '#area-lembar-kerja-resmi,#area-lembar-kerja-resmi *{text-align:center!important}',
      '#area-lembar-kerja-resmi .lk-final-result-card{border:1px solid #334155!important;border-radius:0!important;box-shadow:none!important;margin:0!important;padding:3px 4px!important;box-sizing:border-box!important}',
      '#area-lembar-kerja-resmi .lk-final-result-title{display:block!important;margin:0 0 3px!important;line-height:1.2!important}',
      '#area-lembar-kerja-resmi .lk-final-result-options{justify-content:center!important;align-items:center!important;gap:8px 14px!important}',
      '#area-lembar-kerja-resmi .lk-final-result-options label{justify-content:center!important;align-items:center!important;text-align:center!important}',
      '#area-lembar-kerja-resmi .lk-signature-card{min-height:0!important;padding-bottom:2px!important;justify-content:flex-start!important}',
      '#area-lembar-kerja-resmi .lk-signature-pad{height:32px!important;margin:1px 0!important}',
      '#area-lembar-kerja-resmi .lk-signature-name{margin-top:0!important;padding-top:0!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary{border:1px solid #64748b!important;border-radius:0!important;box-shadow:none!important;margin:0!important;box-sizing:border-box!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-table-wrap,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-body{width:100%!important;margin:0!important;padding:0!important;border:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-entry-table,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;border-collapse:collapse!important;border-spacing:0!important;table-layout:fixed!important;margin:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-entry-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-entry-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{border:1px solid #64748b!important;border-radius:0!important;padding:1.5px 2px!important;line-height:1.12!important;vertical-align:middle!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary>div:first-child{margin:0!important;padding:2px 3px!important;border-bottom:1px solid #64748b!important;align-items:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-empty{border:1px solid #64748b!important;border-top:0!important;border-radius:0!important;padding:3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{display:block!important;padding:0!important;border:1px solid #64748b!important;border-radius:0!important;box-shadow:none!important;margin:0!important;overflow:hidden!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-title{display:block!important;width:100%!important;margin:0!important;padding:2px 3px!important;border-bottom:1px solid #64748b!important;box-sizing:border-box!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:0!important;width:100%!important;padding:0!important;margin:0!important;align-items:stretch!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label{display:flex!important;min-width:0!important;min-height:22px!important;margin:0!important;padding:2px 3px!important;border-right:1px solid #64748b!important;border-radius:0!important;box-sizing:border-box!important;justify-content:center!important;align-items:center!important;text-align:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label:last-child{border-right:0!important}' ,
      '#area-lembar-kerja-resmi .medix-letterhead-content .letterhead-city{font-size:11px!important;font-weight:700!important}',
      '#area-lembar-kerja-resmi .medix-letterhead-content .letterhead-dinas{font-size:12px!important;font-weight:700!important}',
      '#area-lembar-kerja-resmi .medix-letterhead-content .letterhead-rsud{font-size:14px!important;font-weight:800!important}',
      '#area-lembar-kerja-resmi .medix-letterhead-content .letterhead-address{font-size:9px!important}',
      '#area-lembar-kerja-resmi table th,#area-lembar-kerja-resmi table td{vertical-align:middle!important;text-align:center!important;padding:4px 4px!important;line-height:1.3!important}',
      '#area-lembar-kerja-resmi .lk-environment-grid,#area-lembar-kerja-resmi .lk-environment-grid label,#area-lembar-kerja-resmi .lk-environment-grid input{text-align:left!important}',
      '#area-lembar-kerja-resmi .lk-info-top-card:not(.lk-environment-card) table th,#area-lembar-kerja-resmi .lk-info-top-card:not(.lk-environment-card) table td{text-align:left!important}',
      '#area-lembar-kerja-resmi .lk-work-check-card h4{text-align:center!important}',
      '#area-lembar-kerja-resmi .lk-work-check-card [id^="box-list-"],#area-lembar-kerja-resmi .lk-work-check-card [id^="box-list-"] *{text-align:left!important}',
      '#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper,#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper .lk-uraian-field,#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper .lk-uraian-field label{text-align:left!important}',
      '#area-lembar-kerja-resmi .lk-reference-card .lk-reference-grid,#area-lembar-kerja-resmi .lk-reference-card .lk-reference-grid label,#area-lembar-kerja-resmi .lk-reference-card .lk-reference-grid input,#area-lembar-kerja-resmi .lk-reference-card .lk-reference-grid select,#area-lembar-kerja-resmi .lk-reference-notes,#area-lembar-kerja-resmi .lk-reference-notes textarea{text-align:left!important}',
      '#area-lembar-kerja-resmi .lk-reference-check-grid{min-height:0!important;grid-auto-rows:minmax(22px,auto)!important;gap:0!important}',
      '#area-lembar-kerja-resmi .lk-reference-card{padding:3px 4px!important}',
      '#area-lembar-kerja-resmi .lk-reference-notes{display:block!important;margin-top:2px!important}',
      '#area-lembar-kerja-resmi .lk-reference-notes textarea{min-height:48px!important;height:auto!important;width:100%!important;padding:5px!important}',
      '#area-lembar-kerja-resmi .lk-bhp-print-table td:first-child,#area-lembar-kerja-resmi .lk-bhp-print-table td:first-child *{text-align:left!important}',
      '#area-lembar-kerja-resmi .lk-final-result-card{border-left:1px solid #64748b!important;border-right:1px solid #64748b!important;border-top:0!important;border-bottom:0!important;border-radius:0!important;margin:0!important;padding:2px 4px!important;box-shadow:none!important}',
      '#area-lembar-kerja-resmi .lk-final-result-title{border:0!important;margin:0!important;padding:2px 3px!important}',
      '#area-lembar-kerja-resmi .lk-signature-pad{height:32px!important;margin:0!important}',
      '#area-lembar-kerja-resmi .lk-signature-name{margin:0!important;padding:0!important;line-height:1.1!important}',
'#area-lembar-kerja-resmi h3.text-xs,#area-lembar-kerja-resmi h3.text-sm{font-size:16px!important;line-height:1.25!important;font-weight:800!important;text-align:center!important}',
      '#area-lembar-kerja-resmi .lk-environment-card h4,#area-lembar-kerja-resmi .lk-info-top-card:not(.lk-environment-card) h4,#area-lembar-kerja-resmi .lk-work-check-card h4,#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper>h4,#area-lembar-kerja-resmi .lk-pfa-head h4,#area-lembar-kerja-resmi .lk-reference-heading{display:flex!important;min-height:22px!important;padding-top:3px!important;padding-bottom:3px!important;text-align:left!important;vertical-align:middle!important;align-items:center!important;justify-content:flex-start!important}',
      '#area-lembar-kerja-resmi .lk-bhp-usage-card .font-black.text-slate-800{display:block!important;width:100%!important;text-align:left!important;vertical-align:middle!important}',
      '#area-lembar-kerja-resmi .lk-environment-card h4,#area-lembar-kerja-resmi .lk-info-top-card:not(.lk-environment-card) h4,#area-lembar-kerja-resmi .lk-work-check-card h4,#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper>h4,#area-lembar-kerja-resmi .lk-pfa-head h4,#area-lembar-kerja-resmi .lk-reference-heading{ text-align:left!important }',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-evenly!important;gap:2px!important;width:100%!important;max-width:100%!important;min-width:0!important;white-space:nowrap!important;overflow:hidden!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-group label+label{display:inline-flex!important;flex:1 1 50%!important;align-items:center!important;justify-content:center!important;gap:2px!important;width:50%!important;max-width:50%!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;border-left:0!important;border-right:0!important;box-shadow:none!important;background:transparent!important;white-space:nowrap!important;font-size:7px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-static{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-evenly!important;gap:2px!important;width:100%!important;white-space:nowrap!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center .pfa-choice-static span{display:inline-block!important;flex:1 1 50%!important;width:50%!important;max-width:50%!important;border:0!important;padding:0!important;margin:0!important;text-align:center!important;white-space:nowrap!important;font-size:7px!important}' ,
    ].join('\n');
    document.head.appendChild(style);
  }
  applyLKUniformLayout();
})();
