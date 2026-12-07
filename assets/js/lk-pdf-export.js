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
      var margin=el('medix-print-margin');if(margin)margin.value=String(activeConfig&&activeConfig.defaultMargin!=null?activeConfig.defaultMargin:10);
      var scale=el('medix-print-scale');if(scale)scale.value='100';
      var fit=el('medix-print-fit');if(fit)fit.value='fit';
      var orient=(activeConfig&&activeConfig.defaultOrientation)||'portrait';
      modal.querySelectorAll('[data-orient]').forEach(function(button){button.classList.toggle('active',button.getAttribute('data-orient')===orient);});
      var controls=modal.querySelector('.medix-print-controls');if(controls)controls.classList.toggle('medix-print-lk-fixed',activeConfig&&activeConfig.mode==='lk');
      var summary=el('medix-print-summary');if(summary)summary.textContent='LK dicetak pada kertas F4 portrait (210 × 330 mm), satu halaman, margin 1 cm.';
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
    var originals=source.querySelectorAll('input,textarea,select,canvas'),copies=clone.querySelectorAll('input,textarea,select,canvas');
    originals.forEach(function(node,index){var copy=copies[index];if(!copy)return;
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
      '@media print{@page{size:210mm 330mm;margin:10mm}}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render{display:block!important;position:absolute!important;inset:auto auto auto -100000px!important;top:0!important;width:190mm!important;max-width:190mm!important;min-width:0!important;height:auto!important;min-height:0!important;padding:0!important;margin:0!important;align-items:flex-start!important;background:#fff!important;color:#0f172a!important;overflow:visible!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div{padding:2mm!important;gap:2px!important;font-size:8.5px!important;line-height:1.15!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div>*{margin-top:0!important;margin-bottom:2px!important;min-width:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-letterhead{gap:6px!important;padding-top:0!important;padding-bottom:3px!important;min-height:44px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-letterhead-logo{width:42px!important;height:42px!important;flex-basis:42px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-letterhead-content{line-height:1.12!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-city,#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-dinas,#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-rsud{font-size:9px!important;line-height:1.1!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .letterhead-address{font-size:7px!important;line-height:1.1!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render h3{font-size:10px!important;line-height:1.15!important;margin:2px 0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .grid.grid-cols-1.md\\:grid-cols-12{gap:3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card{padding:3px!important;grid-column:span 6!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card{padding:3px!important;min-width:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper{grid-column:1/-1!important;padding:4px!important;min-height:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-uraian-structured{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-uraian-field textarea{font-size:8px!important;line-height:1.15!important;min-height:28px!important;padding:2px 3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card{margin:0!important;padding:3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-wrap{width:100%!important;max-width:100%!important;overflow:visible!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table{min-width:0!important;width:100%!important;table-layout:fixed!important;font-size:7.6px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td{padding:2px!important;font-size:7.6px!important;line-height:1.12!important;overflow-wrap:anywhere!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-heading{padding:3px 4px!important;margin:0 0 2px!important;font-size:8.5px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid>label{padding:2px 3px!important;font-size:7.8px!important;line-height:1.12!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid select{font-size:8px!important;min-height:15px!important;padding:1px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-check-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-check-grid label{font-size:7.8px!important;padding:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes{margin-top:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes textarea{min-height:24px!important;font-size:8px!important;padding:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid{gap:0!important;padding-top:2px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card{padding:2px!important;grid-template-rows:15px 34px 0 18px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-role{font-size:7.8px!important;min-height:15px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad{height:34px!important;min-height:34px!important;max-height:34px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name{font-size:8px!important;min-height:16px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{padding:3px!important;font-size:8.5px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options{gap:8px!important;font-size:8px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary{padding:3px!important;margin:0!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{font-size:8px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{padding:2px!important;font-size:8px!important;line-height:1.12!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render>div{width:100%!important;max-width:none!important;max-height:none!important;height:auto!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;overflow:visible!important;background:#fff!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render *{box-sizing:border-box!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .no-print,#area-lembar-kerja-resmi.medix-lk-pdf-render button{display:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card{display:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-only{display:block!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-verification-panel,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-audit-details{display:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render input:not([type=radio]):not([type=checkbox]),#area-lembar-kerja-resmi.medix-lk-pdf-render textarea,#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-value{border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;color:#111827!important;appearance:none!important;-webkit-appearance:none!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render textarea{resize:none!important;overflow:visible!important;white-space:pre-wrap!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-check{display:flex;justify-content:space-between;gap:4px;padding:3px 5px;border:1px solid #cbd5e1;border-radius:5px;font-size:9px;color:#111827}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-name{min-height:18px;text-align:center;font-weight:700;font-size:10px;color:#111827}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-signature{width:100%;height:100%;object-fit:contain}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad{height:54px!important;min-height:54px!important;display:flex;align-items:center;justify-content:center}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{text-align:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options{justify-content:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table{width:100%!important;table-layout:fixed!important;border-collapse:collapse!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td{border:1px solid #94a3b8!important;padding:3px!important;font-size:8px!important;color:#111827!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td{text-align:center!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table{width:100%!important;border-collapse:collapse!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td{border:1px solid #94a3b8!important;padding:3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;border-collapse:collapse!important;font-size:8px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{border:1px solid #94a3b8!important;padding:3px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th{background:#eef2f6!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px!important}',
      '#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-check-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:4px!important}'
    ].join('\n');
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
      var captureWidth=Math.ceil(Math.max(clone.scrollWidth,clone.getBoundingClientRect().width));
      var captureHeight=Math.ceil(Math.max(clone.scrollHeight,clone.getBoundingClientRect().height));
      if(captureWidth<100||captureHeight<100)throw new Error('Ukuran area LK arsip tidak valid.');
      var canvas=await window.html2canvas(clone,{scale:3,backgroundColor:'#ffffff',useCORS:true,allowTaint:false,logging:false,scrollX:0,scrollY:0,width:captureWidth,height:captureHeight,windowWidth:Math.max(1024,captureWidth+100),windowHeight:captureHeight+200});
      if(!canvas.width||!canvas.height)throw new Error('Tampilan LK arsip kosong.');
      var pdf=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:[210,330],compress:true});
      var maxW=190,maxH=310,fit=Math.min(maxW/canvas.width,maxH/canvas.height);
      var w=canvas.width*fit,h=canvas.height*fit,x=(210-w)/2,y=10+(maxH-h)/2;
      if(fit<0.72)console.warn('LK arsip sangat padat; seluruh isi tetap dipertahankan dalam satu halaman F4.',{fit:fit,captureHeight:captureHeight});
      pdf.addImage(canvas.toDataURL('image/png'),'PNG',x,y,w,h,undefined,'FAST');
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
      printClone.id='area-lembar-kerja-resmi';printClone.classList.remove('hidden');printClone.classList.add('medix-lk-print-ready');
      printClone.querySelectorAll('.no-print,button,input[type="file"]').forEach(function(node){node.classList.add('medix-print-clone-hidden');});
      pendingPrintClone=printClone;document.body.appendChild(printClone);
      area.classList.add('hidden');document.body.classList.add('medix-lk-printing');
      var pageStyle=document.createElement('style');pageStyle.id='medix-lk-f4-page-rule';
      pageStyle.textContent=[
        '@media print{@page{size:210mm 330mm;margin:10mm}}',
        '@media print{#area-lembar-kerja-resmi #dlk-txt-deskripsi-tunggal{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important}}',
        '@media print{#area-lembar-kerja-resmi .uraian-pekerjaan-wrapper{height:auto!important;max-height:none!important;overflow:visible!important}}'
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
    var availableHeightPx=310*96/25.4,scale=1;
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
})();