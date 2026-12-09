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
    style.textContent=`
      #area-lembar-kerja-resmi.medix-lk-pdf-render{display:block!important;position:absolute!important;left:-100000px!important;top:0!important;width:204.92mm!important;max-width:204.92mm!important;min-width:204.92mm!important;height:auto!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important;color:#111827!important;font-family:Arial,Helvetica,sans-serif!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render>div{width:100%!important;max-width:100%!important;min-width:0!important;height:auto!important;max-height:none!important;margin:0!important;padding:1mm!important;border:1px solid #334155!important;overflow:visible!important;background:#fff!important;box-sizing:border-box!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render *{box-sizing:border-box!important;max-height:none!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .no-print,#area-lembar-kerja-resmi.medix-lk-pdf-render button,#area-lembar-kerja-resmi.medix-lk-pdf-render input[type=file]{display:none!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-usage-card{display:none!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-only{display:block!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-verification-panel,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-audit-details{display:none!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render,#area-lembar-kerja-resmi.medix-lk-pdf-render *{font-family:Arial,Helvetica,sans-serif!important;font-size:8px!important;letter-spacing:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render h1{font-size:10px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render h2{font-size:11px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render h3{font-size:13px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render h4{font-size:9px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:8px!important;width:100%!important;margin:2px 0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item{display:flex!important;align-items:center!important;gap:4px!important;white-space:nowrap!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item:first-child{justify-content:flex-start!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-document-meta-item:last-child{justify-content:flex-end!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-no"]{text-align:left!important;justify-content:flex-start!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-no"]{width:145px!important;max-width:145px!important;border-bottom:1px solid #475569!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-tgl"]{width:155px!important;max-width:155px!important;border-bottom:1px solid #475569!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render th,#area-lembar-kerja-resmi.medix-lk-pdf-render td{vertical-align:middle!important;text-align:center!important;text-align-last:center!important}

      #area-lembar-kerja-resmi.medix-lk-pdf-render [data-pdf-field="dlk-tgl"]{text-align:right!important;justify-content:flex-end!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render table{width:100%!important;max-width:100%!important;table-layout:fixed!important;border-collapse:collapse!important;border-spacing:0!important;margin:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render table th,#area-lembar-kerja-resmi.medix-lk-pdf-render table td{border:1px solid #64748b!important;text-align:center!important;text-align-last:center!important;vertical-align:middle!important;padding:2px 3px!important;line-height:1.12!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;height:auto!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table td *{text-align:left!important;text-align-last:left!important;vertical-align:middle!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table select{width:100%!important;text-align:left!important;text-align-last:left!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .medix-lk-pdf-field{display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important;word-break:break-word!important;min-width:0!important;max-width:100%!important;height:auto!important;line-height:1.15!important;padding:2px 3px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-data-table .medix-lk-pdf-field{justify-content:flex-start!important;text-align:left!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-info-top-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{border:1px solid #64748b!important;border-radius:0!important;box-shadow:none!important;margin:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.lk-environment-card),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-work-check-grid,#area-lembar-kerja-resmi.medix-lk-pdf-render .grid:has(>.uraian-pekerjaan-wrapper){gap:0!important;margin:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-environment-card{border-right:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-section-title{margin:0 0 2px!important;padding:2px 4px!important;min-height:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .uraian-pekerjaan-wrapper+.lk-pfa-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-card+.lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-card+.lk-reference-card,#area-lembar-kerja-resmi.medix-lk-pdf-render #dlk-bhp-print-summary+.lk-final-result-card{margin-top:-1px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-wrap{width:100%!important;max-width:100%!important;min-width:0!important;overflow:visible!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render table.lk-pfa-table{width:100%!important;table-layout:fixed!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(1),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(1){width:23%!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(2),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(2){width:7%!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(3),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(3),
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(4),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(4),
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(5),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(5),
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(6),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(6){width:10%!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(7),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(7){width:12%!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table th:nth-child(8),#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td:nth-child(8){width:18%!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-pfa-table td.pfa-center{white-space:nowrap!important;text-align:center!important;padding:2px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .pfa-choice-static{display:inline-flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;gap:7px!important;width:auto!important;white-space:nowrap!important;border:0!important;background:transparent!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .pfa-choice-option{display:inline-flex!important;align-items:center!important;gap:2px!important;white-space:nowrap!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .pfa-mark{display:inline-block!important;width:10px!important;height:10px!important;flex:0 0 10px!important;border:1px solid #111827!important;border-radius:50%!important;background:#fff!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .pfa-mark.is-checked{background:radial-gradient(circle,#111827 0 2.5px,#fff 2.7px)!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table{width:100%!important;table-layout:fixed!important;border-collapse:collapse!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table th,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td{border:1px solid #64748b!important;text-align:center!important;vertical-align:middle!important;padding:2px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:first-child,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-bhp-print-table td:first-child *{text-align:left!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-card{border:1px solid #64748b!important;padding:2px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-title{display:block!important;text-align:left!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-final-result-options label{display:flex!important;align-items:center!important;justify-content:center!important;border:0!important;text-align:center!important;padding:2px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:0!important;margin:2px 0 0!important;border:1px solid #64748b!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card{border-right:1px solid #64748b!important;padding:2px!important;min-width:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-card:last-child{border-right:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-pad{height:26px!important;margin:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-signature-name{margin:0!important;padding:0!important;text-align:center!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid{gap:0!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid label,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes{text-align:left!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid input,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-grid select,#area-lembar-kerja-resmi.medix-lk-pdf-render .lk-reference-notes textarea{text-align:left!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render .lk-uraian-structured{gap:2px!important}
      #area-lembar-kerja-resmi.medix-lk-pdf-render>div>*+*{margin-top:1px!important}
    `;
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


})();
