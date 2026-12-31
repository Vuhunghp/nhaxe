'use strict';
const $ = id => document.getElementById(id);
const icons = {
 logo:'<path d="M3 7h6l2 2h10v11H3z"/><path d="M7 13h10M7 16h7"/>',
 folder:'<path d="M3 6h7l2 2h9v12H3z"/>', file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6M9 17h6"/>',
 office:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-5 5 6"/>',
 archive:'<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
 github:'<path d="M9 19c-4 1-4-2-6-2m12 5v-3a3 3 0 0 0-1-2c4 0 6-2 6-6a5 5 0 0 0-1-3 5 5 0 0 0 0-4s-2 0-4 2a13 13 0 0 0-6 0C7 4 5 4 5 4a5 5 0 0 0 0 4 5 5 0 0 0-1 3c0 4 2 6 6 6a3 3 0 0 0-1 2v3"/>',
 external:'<path d="M13 5h6v6m0-6-9 9M19 13v7H4V5h7"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 database:'<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 share:'<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 10 8-4M8 14l8 4"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 x:'<path d="m6 6 12 12M18 6 6 18"/>', copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>'
};
function icon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]||icons.file)+'</svg>';}
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
const groups={pdf:['pdf'],office:['doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp','txt','csv','rtf'],image:['jpg','jpeg','png','webp','gif','bmp'],other:['zip','7z','rar','mp3','wav','mp4','mov']};
const allowed=new Set(Object.values(groups).flat());
const labels={all:'Tất cả tài liệu',pdf:'PDF',office:'Văn phòng',image:'Hình ảnh',other:'Khác'};
let config=null, files=[], category='all', grid=false, token='', queue=[], busy=false, toastTimer, selected=null, loaded=false;
let authBusy=false, uploadAfterLogin=false, activeVaultRecord=null, remembered=false;
const maxFile=20*1024*1024, maxBatch=50*1024*1024;
const ext=name=>name.split('.').pop().toLowerCase();
const group=name=>Object.keys(groups).find(k=>groups[k].includes(ext(name)))||'other';
const formatSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
const formatDate=s=>new Date(s).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'});
function el(tag,cls,t){const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;return e;}
function toast(t){clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4000);}
function setAlert(t){$('alert').textContent=t;$('alert').hidden=!t;}
function errorAt(id,t){$(id).textContent=t;$(id).hidden=!t;}
function validFile(f){return f&&typeof f.id==='string'&&/^[a-f0-9-]{36}$/.test(f.id)&&typeof f.name==='string'&&allowed.has(ext(f.name))&&f.path==='data/files/'+f.id+'.'+ext(f.name)&&Number.isSafeInteger(f.size)&&f.size>=0&&typeof f.created==='string'&&!isNaN(Date.parse(f.created));}
function getFiles(index){if(index.version!==1||!Array.isArray(index.files)||!index.files.every(validFile)||new Set(index.files.map(f=>f.id)).size!==index.files.length)throw new Error('Danh mục tài liệu không hợp lệ.');return index.files;}
const sameOrigin=f=>new URL(f.path,location.href).href;
function rawUrl(f){return configured()? 'https://raw.githubusercontent.com/'+[config.owner,config.repository,config.branch,...f.path.split('/')].map(encodeURIComponent).join('/'):sameOrigin(f);}
function shareUrl(f){const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('file',f.id);return u.href;}
function action(name,label,handler){const b=el('button','icon-btn');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=icon(name);b.addEventListener('click',handler);return b;}
function anchorDownload(f){const a=el('a','icon-btn');a.innerHTML=icon('download');a.href=sameOrigin(f);a.download=f.name;a.title='Tải xuống '+f.name;a.setAttribute('aria-label',a.title);a.addEventListener('click',e=>{e.preventDefault();download(f);});return a;}
async function download(f){
 try{let res=await fetch(sameOrigin(f),{cache:'no-store'});if(!res.ok)throw Error('not deployed');const blob=await res.blob();if(blob.size!==f.size)throw Error('file size mismatch');saveBlob(blob,f.name);}
 catch{if(!configured()){toast('Không tải được tệp. Vui lòng thử lại.');return;}try{let res=await fetch(rawUrl(f));if(!res.ok)throw Error('unavailable');let blob=await res.blob();if(blob.size!==f.size)throw Error('file size mismatch');saveBlob(blob,f.name);}catch{toast('Tệp chưa sẵn sàng. Thử lại sau khi GitHub Pages cập nhật.');}}
}
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}

// The report is derived from the current manifest only. No copied student
// records are written to GitHub, persistent browser storage or another service.
const summaryRecords=new Map(),summaryLocalFiles=new Map();
let summaryController=null,summaryRequest=0,summaryPage=0;
const summaryPageSize=150;
const searchKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim();
const summarySignature=f=>JSON.stringify([f.id,f.path,f.size,f.created,f.updated||'']);
function fileUpdated(f){const n=Date.parse(f.updated||f.created);return Number.isFinite(n)?n:Date.parse(f.created);}
function newestDocuments(){
 return files.map((file,index)=>({file,index})).filter(x=>ext(x.file.name)==='docx').sort((a,b)=>fileUpdated(b.file)-fileUpdated(a.file)||b.index-a.index).map(x=>x.file);
}
function rowMatches(row,q){return !q||searchKey(row.join(' ')).includes(q);}
function documentMatches(f,q){
 if(!q||searchKey(f.name).includes(q))return true;
 const rec=summaryRecords.get(f.id);
 return !!(rec&&rec.signature===summarySignature(f)&&rec.rows?.some(row=>rowMatches(row,q)));
}
function appendSummarySource(tbody,f,shown){
 const tr=el('tr','summary-source'),td=el('td');td.colSpan=6;
 const wrap=el('div','summary-source-wrap'),btn=el('button','summary-source-btn',f.name);
 btn.type='button';btn.title='Xem tài liệu gốc';btn.onclick=()=>openPreview(f);
 wrap.append(btn,el('span','summary-source-date',shown+' dòng · '+formatDate(fileUpdated(f))));td.append(wrap);tr.append(td);tbody.append(tr);
}
function renderSummary(){
 const card=$('summary-card');card.hidden=category!=='all'&&category!=='office';
 const body=$('summary-body'),q=searchKey($('search').value),docs=newestDocuments();
 const groups=[];
 let reading=0,failed=0,empty=0,matchedFiles=0,total=0,truncated=0,visible=0;
 for(const f of docs){
  const rec=summaryRecords.get(f.id);
  if(!rec||rec.signature!==summarySignature(f)||rec.status==='pending'){reading++;continue;}
  if(rec.status==='error'){failed++;continue;}
  if(rec.status==='none'){empty++;continue;}
  if(rec.truncated)truncated++;
  if(rec.rows.length){matchedFiles++;total+=rec.rows.length;}
  const rows=!q||searchKey(f.name).includes(q)?rec.rows:rec.rows.filter(row=>rowMatches(row,q));
  if(rows.length){groups.push({f,rows});visible+=rows.length;}
 }
 const messages=[q?visible+' / '+total+' bản ghi':total+' bản ghi',matchedFiles+' tài liệu có dữ liệu'];
 if(reading)messages.push('Đang đọc '+reading+' DOCX…');
 if(empty)messages.push(empty+' DOCX không có bảng phù hợp');
 if(failed)messages.push(failed+' DOCX chưa đọc được');
 if(truncated)messages.push(truncated+' DOCX vượt giới hạn xem');
 $('summary-status').textContent=loaded?messages.join(' · '):'Chưa tải được danh mục tài liệu.';
 $('summary-retry').hidden=failed===0;
 const pageCount=Math.max(1,Math.ceil(visible/summaryPageSize));
 summaryPage=Math.min(Math.max(0,summaryPage),pageCount-1);
 $('summary-pagination').hidden=pageCount<=1;
 $('summary-prev').disabled=summaryPage===0;$('summary-next').disabled=summaryPage===pageCount-1;
 $('summary-page-label').textContent='Trang '+(summaryPage+1)+' / '+pageCount;
 body.replaceChildren();
 if(!visible){
  const tr=el('tr'),td=el('td','summary-empty',!loaded?'Chưa tải được danh mục tài liệu.':reading?'Đang đọc dữ liệu từ các báo cáo DOCX…':q?'Không tìm thấy bản ghi phù hợp.':failed?'Chưa đọc được báo cáo. Chọn Đọc lại để thử lại.':'Chưa có dữ liệu từ bảng báo cáo DOCX.');
  td.colSpan=6;tr.append(td);body.append(tr);return;
 }
 let offset=0;const start=summaryPage*summaryPageSize,end=start+summaryPageSize;
 for(const {f,rows} of groups){
  const from=Math.max(0,start-offset),to=Math.min(rows.length,end-offset);
  if(from<to){
   appendSummarySource(body,f,to-from);
   for(let i=from;i<to;i++){
    const tr=el('tr','summary-data '+(i%2?'even':''));
    tr.dataset.sourceId=f.id;
    for(const value of rows[i])tr.append(el('td','',value));
    body.append(tr);
   }
  }
  offset+=rows.length;if(offset>=end)break;
 }
}
function readSummaryFromFrame(buffer,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error('Đã hủy đọc tài liệu.'));return;}
  const requestId=++summaryRequest,frame=el('iframe');
  frame.hidden=true;frame.title='Bộ đọc bảng DOCX';frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('referrerpolicy','no-referrer');
  let settled=false;
  const finish=(error,result)=>{
   if(settled)return;settled=true;
   clearTimeout(timer);signal.removeEventListener('abort',cancel);window.removeEventListener('message',receive);frame.remove();
   if(error)reject(error);else resolve(result);
  };
  const timer=setTimeout(()=>finish(Error('Hết thời gian đọc bảng.')),22000);
  const cancel=()=>finish(Error('Đã hủy đọc tài liệu.'));
  const receive=event=>{
   const d=event.data;
   if(event.source!==frame.contentWindow||d?.type!=='docvault-summary-result'||d.requestId!==requestId)return;
   if(!d.ok||!Array.isArray(d.rows)||d.rows.length>5000||!d.rows.every(r=>Array.isArray(r)&&r.length===6&&r.every(v=>typeof v==='string'&&v.length<=3001))){
    finish(Error('Không đọc được bảng DOCX.'));return;
   }
   finish(null,{rows:d.rows,truncated:!!d.truncated});
  };
  signal.addEventListener('abort',cancel,{once:true});window.addEventListener('message',receive);
  frame.addEventListener('load',()=>{
   if(settled)return;
   try{frame.contentWindow.postMessage({type:'docvault-summary-request',requestId,buffer},'*',[buffer]);}catch(e){finish(e);}
  },{once:true});
  frame.addEventListener('error',()=>finish(Error('Không mở được bộ đọc DOCX.')),{once:true});
  frame.src='preview.html?v=1.3';document.body.append(frame);
 });
}
async function syncSummary(uploadedSources=new Map(),retry=false){
 if(summaryController)summaryController.abort();
 const docs=newestDocuments(),ids=new Set(docs.map(f=>f.id));
 for(const id of summaryRecords.keys())if(!ids.has(id))summaryRecords.delete(id);
 for(const id of summaryLocalFiles.keys())if(!ids.has(id))summaryLocalFiles.delete(id);
 for(const [id,file] of uploadedSources)if(ids.has(id))summaryLocalFiles.set(id,file);
 const pending=[];
 for(const f of docs){
  const signature=summarySignature(f),rec=summaryRecords.get(f.id);
  if(rec?.signature===signature&&['ok','none'].includes(rec.status))continue;
  if(rec?.signature===signature&&rec.status==='error'&&!retry&&!uploadedSources.has(f.id))continue;
  summaryRecords.set(f.id,{signature,status:'pending',rows:[]});pending.push(f);
 }
 summaryPage=0;
 render();
 if(!pending.length)return;
 const controller=new AbortController();summaryController=controller;
 const signal=controller.signal;
 for(const f of pending){
  if(signal.aborted)return;
  const signature=summarySignature(f),job=new AbortController();
  const cancel=()=>job.abort();signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,45000);
  try{
   const local=summaryLocalFiles.get(f.id);
   const bytes=local?await local.arrayBuffer():await fetchPreviewFile(f,job.signal);
   if(job.signal.aborted||bytes.byteLength!==f.size)throw Error('Không thể đọc đủ dữ liệu.');
   const result=await readSummaryFromFrame(bytes,job.signal);
   if(signal.aborted)return;
   summaryRecords.set(f.id,{signature,status:result.rows.length?'ok':'none',rows:result.rows,truncated:result.truncated});
   summaryLocalFiles.delete(f.id);
  }catch(e){
   if(signal.aborted)return;
   summaryRecords.set(f.id,{signature,status:'error',rows:[]});
  }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
  if(!signal.aborted)render();
 }
 if(summaryController===controller)summaryController=null;
}
$('summary-retry').onclick=()=>syncSummary(new Map(),true);
$('summary-prev').onclick=()=>{summaryPage--;renderSummary();};
$('summary-next').onclick=()=>{summaryPage++;renderSummary();};
function render(){
 const search=searchKey($('search').value),sort=$('sort').value;
 const filtered=files.filter(f=>(category==='all'||group(f.name)===category)&&documentMatches(f,search));
 filtered.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'vi'):sort==='size'?b.size-a.size:sort==='old'?Date.parse(a.created)-Date.parse(b.created):fileUpdated(b)-fileUpdated(a));
 for(const key of Object.keys(labels))$('nav-'+key).textContent=key==='all'?files.length:files.filter(f=>group(f.name)===key).length;
 $('crumb').textContent=$('section-title').textContent=labels[category];$('results').textContent=loaded?filtered.length+' tài liệu':'Chưa tải được danh sách';
 renderSummary();
 const box=$('files');box.replaceChildren();box.classList.toggle('grid',grid);box.classList.toggle('admin-mode',Boolean(token));
 if(!filtered.length){const empty=el('div','empty'),symbol=el('div','empty-symbol');symbol.innerHTML=icon('folder');empty.append(symbol,el('h3','',loaded?(search?'Không tìm thấy tài liệu':'Chưa có tài liệu'):'Không thể tải thư viện'),el('p','',loaded?(search?'Hãy thử một từ khóa khác.':'Tài liệu sẽ xuất hiện ở đây khi quản trị viên tải lên.'):'Kiểm tra kết nối hoặc cấu hình GitHub Pages.'));box.append(empty);return;}
 const head=el('div','table-head');['Tên tài liệu','Dung lượng','Ngày tải lên','Thao tác'].forEach(x=>head.append(el('span','',x)));box.append(head);
 for(const f of filtered){
  const row=el('article','file-row'),name=el('div','file-name'),type=el('div','file-icon '+group(f.name));type.innerHTML=icon(group(f.name)==='image'?'image':'file');type.append(el('span','',ext(f.name).toUpperCase()));
  const text=el('div');const title=el('button','file-title',f.name);title.type='button';title.title='Xem '+f.name;title.setAttribute('aria-label','Xem '+f.name);title.onclick=()=>openPreview(f);text.append(title,el('small','',ext(f.name).toUpperCase()+' · '+formatSize(f.size)));name.append(type,text);
  const actions=el('div','actions');actions.append(action('eye','Xem trước '+f.name,()=>openPreview(f)),action('share','Chia sẻ '+f.name,()=>openShare(f)),anchorDownload(f));
  if(token){
   const remove=action('trash','Xóa '+f.name,()=>deleteFile(f));
   remove.classList.add('delete-btn');
   remove.disabled=busy;
   actions.append(remove);
  }
  row.append(name,el('span','file-meta',formatSize(f.size)),el('span','file-meta',formatDate(f.created)),actions);box.append(row);
 }
}
// Preview uses anonymous file fetches, never administrative credentials.
const officeModern=new Set(['docx','xlsx','pptx']);
const officeLegacy=new Set(['doc','xls','ppt','odt','ods','odp','rtf']);
const previewMedia={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',mp3:'audio/mpeg',wav:'audio/wav',mp4:'video/mp4',mov:'video/quicktime'};
let previewFile=null,previewSerial=0,previewAbort=null,previewObjectUrl=null,previewOfficeFrame=null,previewTimer=null;
function releasePreview(){
 previewSerial++;if(previewAbort)previewAbort.abort();previewAbort=null;
 clearTimeout(previewTimer);previewTimer=null;
 if(previewObjectUrl)URL.revokeObjectURL(previewObjectUrl);
 previewObjectUrl=null;previewOfficeFrame=null;$('preview-body').replaceChildren();previewFile=null;
}
function previewStatus(message){$('preview-status').textContent=message;$('preview-status').hidden=!message;}
async function fetchPreviewFile(f,signal){
 if(f.size>maxFile)throw Error('Tệp vượt giới hạn xem trước 20 MB.');
 for(const url of [sameOrigin(f),...(configured()?[rawUrl(f)]:[])]){
  try{
   const res=await fetch(url,{cache:'no-store',credentials:'omit',signal});
   if(!res.ok)throw Error('missing');
   if(!res.body)throw Error('missing body');
   const reader=res.body.getReader(),out=new Uint8Array(f.size);let pos=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;if(pos+value.length>out.length){await reader.cancel();throw Error('size mismatch');}out.set(value,pos);pos+=value.length;}}
   finally{reader.releaseLock();}
   if(pos!==out.length)throw Error('size mismatch');return out.buffer;
  }catch(e){if(signal.aborted)throw e;}
 }
 throw Error('Tài liệu chưa sẵn sàng hoặc không tải được.');
}
function showOfficeOption(f){
 $('preview-office').href='https://view.officeapps.live.com/op/view.aspx?src='+encodeURIComponent(rawUrl(f));
 $('preview-office').hidden=false;
}
async function openPreview(f){
 if(!validFile(f))return;
 releasePreview();const serial=previewSerial;previewFile=f;previewAbort=new AbortController();
 $('preview-title').textContent=f.name;$('preview-meta').textContent=ext(f.name).toUpperCase()+' · '+formatSize(f.size);
 $('preview-office').hidden=true;$('preview-office').removeAttribute('href');
 if(!$('preview-dialog').open)$('preview-dialog').showModal();
 const type=ext(f.name),body=$('preview-body');
 if(officeLegacy.has(type)){showOfficeOption(f);previewStatus('Định dạng Office cũ: chọn Mở Office Online để xem ở tab mới (dịch vụ có thể không hỗ trợ), hoặc tải xuống.');return;}
 if(!officeModern.has(type)&&!previewMedia[type]&&!['txt','csv'].includes(type)){previewStatus('Định dạng này chưa hỗ trợ xem trước. Bạn có thể tải xuống tệp gốc.');return;}
 previewStatus('Đang tải tài liệu…');
 try{
  const bytes=await fetchPreviewFile(f,previewAbort.signal);if(serial!==previewSerial)return;
  if(officeModern.has(type)){
   const frame=el('iframe','preview-frame');frame.title='Nội dung '+f.name;frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('referrerpolicy','no-referrer');
   previewOfficeFrame=frame;showOfficeOption(f);
   frame.addEventListener('load',()=>{if(serial===previewSerial&&previewOfficeFrame===frame)frame.contentWindow.postMessage({type:'docvault-preview',format:type,buffer:bytes,serial},'*',[bytes]);},{once:true});
   frame.src='preview.html?v=1.3';body.append(frame);
   previewStatus('Đang đọc nội dung Office…');
   previewTimer=setTimeout(()=>{if(serial===previewSerial)previewStatus('Trình xem chưa phản hồi. Hãy thử Mở Office Online hoặc tải xuống.');},20000);
  } else if(['txt','csv'].includes(type)){
   const pre=el('pre','preview-text');let text=new TextDecoder().decode(bytes);if(text.length>500000){text=text.slice(0,500000)+'\n\n[Chỉ hiển thị phần đầu — tải xuống để xem toàn bộ.]';}
   pre.textContent=text;body.append(pre);previewStatus('');
  }else{
   previewObjectUrl=URL.createObjectURL(new Blob([bytes],{type:previewMedia[type]}));
   let node;
   if(type==='pdf'){
    node=el('iframe','preview-frame');node.title='PDF '+f.name;node.setAttribute('referrerpolicy','no-referrer');node.src=previewObjectUrl;
    previewStatus('Nếu trình duyệt không hiển thị PDF, hãy tải xuống tệp gốc.');
   }else if(previewMedia[type].startsWith('image/')){
    node=el('img','preview-image');node.alt=f.name;node.src=previewObjectUrl;node.onerror=()=>previewStatus('Không đọc được hình ảnh. Hãy tải xuống tệp gốc.');previewStatus('');
   }else{
    node=el(previewMedia[type].startsWith('audio/')?'audio':'video','preview-media');node.controls=true;node.preload='metadata';node.src=previewObjectUrl;node.onerror=()=>previewStatus('Trình duyệt không hỗ trợ codec này. Hãy tải xuống tệp gốc.');previewStatus('');
   }
   body.append(node);
  }
 }catch(e){if(serial===previewSerial)previewStatus(e.message+' Hãy thử tải xuống tệp gốc.');}
}
window.addEventListener('message',event=>{
 const data=event.data;
 if(!previewOfficeFrame||event.source!==previewOfficeFrame.contentWindow||!data||data.type!=='docvault-result'||data.serial!==previewSerial)return;
 clearTimeout(previewTimer);
 previewStatus(data.ok?'Bản xem nhanh có thể khác định dạng gốc. Tải xuống để xem đầy đủ.':'Không thể hiển thị tài liệu. Thử Mở Office Online hoặc tải xuống.');
});
$('preview-download').onclick=()=>{if(previewFile)download(previewFile);};
$('preview-dialog').addEventListener('close',releasePreview);
function openShare(f){selected=f;$('share-name').textContent=f.name;$('share-url').value=shareUrl(f);$('direct-url').value=rawUrl(f);$('download-share').href=sameOrigin(f);$('download-share').download=f.name;if(!$('share-dialog').open)$('share-dialog').showModal();}
$('download-share').addEventListener('click',e=>{e.preventDefault();if(selected)download(selected);});
async function copy(id){const input=$(id);try{await navigator.clipboard.writeText(input.value);toast('Đã sao chép liên kết.');}catch{input.select();toast('Đã chọn liên kết, nhấn Ctrl+C để sao chép.');}}
$('copy-btn').onclick=()=>copy('share-url');$('copy-direct').onclick=()=>copy('direct-url');
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>{category=b.dataset.filter;document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x===b));render();});
$('search').oninput=()=>{summaryPage=0;render();};$('sort').onchange=render;
function view(v){grid=v;$('list-btn').classList.toggle('selected',!v);$('grid-btn').classList.toggle('selected',v);$('list-btn').setAttribute('aria-pressed',String(!v));$('grid-btn').setAttribute('aria-pressed',String(v));render();}
$('grid-btn').onclick=()=>view(true);$('list-btn').onclick=()=>view(false);
function configured(){return config&&/^[a-z\d-]+$/i.test(config.owner)&&/^[a-z\d_.-]+$/i.test(config.repository)&&/^[a-z\d-]+$/i.test(config.admin)&&/^[a-z\d_.-]+$/i.test(config.branch);}
const repoPath=()=>'/repos/'+encodeURIComponent(config.owner)+'/'+encodeURIComponent(config.repository);
async function api(path,method='GET',body,auth=token){
 const headers={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(auth)headers.Authorization='Bearer '+auth;if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch('https://api.github.com'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 if(!r.ok){const code=r.status;const error=new Error(code===401?'Token không hợp lệ hoặc đã hết hạn.':code===403?'GitHub từ chối quyền truy cập hoặc đã đạt giới hạn API.':code===404?'Không tìm thấy repository, nhánh hoặc tài liệu.':code===409||code===422?'Xung đột cập nhật hoặc GitHub không chấp nhận yêu cầu. Kiểm tra rồi thử lại.':'GitHub trả về lỗi '+code+'.');error.status=code;
  if(code===401&&token&&auth===token){const record=activeVaultRecord;token='';activeVaultRecord=null;if(record)try{await removeDeviceVault(record);}catch{}remembered=false;authUI();toast('Token không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.');}
  throw error;}
 return r.status===204?null:r.json();
}
// The automatic-login record is a ciphertext and an opaque, non-exportable
// CryptoKey persisted together in IndexedDB. It is NOT protection from malicious
// same-origin JavaScript. No plaintext token or password is written to disk.
function vaultScope(){
 const path=new URL(location.href).pathname.replace(/\/index\.html$/i,'/').replace(/\/+$/,'')+'/';
 return JSON.stringify([path,config.owner.toLowerCase(),config.repository.toLowerCase(),config.branch,config.admin.toLowerCase()]);
}
const legacyVaultKey=()=> 'docvault:encrypted-pat:v1:'+vaultScope();
function legacySaved(){try{return !!localStorage.getItem(legacyVaultKey());}catch{return false;}}
function removeLegacy(){try{localStorage.removeItem(legacyVaultKey());}catch{}}
function deviceVaultAvailable(){try{return !!(globalThis.crypto?.subtle&&globalThis.indexedDB);}catch{return false;}}
function openDeviceDB(){
 return new Promise((resolve,reject)=>{
  if(!deviceVaultAvailable()){reject(Error('Trình duyệt không hỗ trợ ghi nhớ đăng nhập.'));return;}
  const req=indexedDB.open('docvault-auto-login-v2',1);
  let settled=false;
  const timeout=setTimeout(()=>{settled=true;reject(Error('Không mở được kho đăng nhập.'));},5000);
  const done=(err,db)=>{if(settled){if(db)db.close();return;}settled=true;clearTimeout(timeout);err?reject(err):resolve(db);};
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('credentials'))req.result.createObjectStore('credentials');};
  req.onsuccess=()=>done(null,req.result);req.onerror=()=>done(Error('Không mở được kho đăng nhập.'));req.onblocked=()=>done(Error('Kho đăng nhập đang bị khóa.'));
 });
}
async function deviceTransaction(mode,operation){
 const db=await openDeviceDB();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('credentials',mode),store=tx.objectStore('credentials');
  let result;
  tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('Không ghi được dữ liệu đăng nhập.'));tx.onerror=()=>{};
  const req=operation(store);
  if(req)req.onsuccess=()=>{result=req.result;};
 });}finally{db.close();}
}
async function readDeviceVault(){return (await deviceTransaction('readonly',s=>s.get(vaultScope())))||null;}
async function saveDeviceVault(candidate){
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(vaultScope())},key,new TextEncoder().encode(candidate));
 const record={version:2,id:crypto.randomUUID(),key,iv,ciphertext};
 await deviceTransaction('readwrite',s=>s.put(record,vaultScope()));
 removeLegacy();remembered=true;return record.id;
}
async function decryptDeviceVault(record){
 if(!record||record.version!==2||typeof record.id!=='string'||!record.key||record.iv?.byteLength!==12||!record.ciphertext||record.ciphertext.byteLength>16400)throw Error('Dữ liệu đăng nhập đã lưu không hợp lệ.');
 try{
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:new TextEncoder().encode(vaultScope())},record.key,record.ciphertext);
  const candidate=new TextDecoder().decode(clear);
  if(!candidate||candidate.length>4096)throw Error('bad token');
  return candidate;
 }catch{throw Error('Không đọc được token đã lưu. Hãy nhập token mới.');}
}
async function removeDeviceVault(expected){
 // Compare within one transaction; do not delete a credential updated by another tab.
 await deviceTransaction('readwrite',store=>{
  const scope=vaultScope();
  if(expected===undefined)return store.delete(scope);
  const req=store.get(scope);req.onsuccess=()=>{if(req.result?.id===expected)store.delete(scope);};
  return null;
 });
}
async function verifyCandidate(candidate){
 const user=await api('/user','GET',undefined,candidate);
 if(typeof user.login!=='string'||user.login.toLowerCase()!==config.admin.toLowerCase())throw Error('Tài khoản GitHub này không phải quản trị viên được chỉ định.');
 const repo=await api(repoPath(),'GET',undefined,candidate);
 if(repo.private||!repo.permissions?.push)throw Error('Cần repository public và token có quyền ghi (Contents: Read and write).');
 return user.login;
}
function authUI(){
 $('admin-label').textContent=authBusy?'Đang xác minh…':token?'Đăng xuất':'Quản trị viên';
 render();
}
function authControls(locked){
 authBusy=locked;
 for(const id of ['login-submit','login-retry','login-forget','token','admin-btn','upload-btn'])$(id).disabled=locked;
 $('remember-token').disabled=locked||!deviceVaultAvailable();
 $('admin-label').textContent=locked?'Đang xác minh…':token?'Đăng xuất':'Quản trị viên';
}
function updateLogin(){
 $('login-retry').hidden=!remembered;$('login-forget').hidden=!remembered&&!legacySaved();
 $('migration-note').hidden=!legacySaved();
 $('remember-hint').textContent=deviceVaultAvailable()?'Chỉ chọn trên máy cá nhân. Những lần sau tự đăng nhập, không cần mật khẩu. Mã độc cùng tên miền có thể sử dụng token đã lưu.':'Trình duyệt không hỗ trợ ghi nhớ đăng nhập. Bạn vẫn có thể đăng nhập cho phiên hiện tại.';
}
function showLogin(forUpload=false){
 if(!configured()){toast('Cần cấu hình owner, repository và admin trong config.json.');return;}
 if(authBusy||$('login-dialog').open)return;
 uploadAfterLogin=forUpload;$('token').value='';$('remember-token').checked=false;$('remember-token').disabled=!deviceVaultAvailable();
 updateLogin();errorAt('login-error','');$('login-dialog').showModal();
}
async function restoreLogin(fromDialog=false){
 if(!configured()||authBusy||token||!deviceVaultAvailable())return;
 authControls(true);let record=null,candidate='';
 try{
  record=await readDeviceVault();remembered=!!record;
  if(!record)return;
  try{candidate=await decryptDeviceVault(record);}catch(e){
   // Leave the damaged record visible for explicit replacement/forget.
   throw e;
  }
  const login=await verifyCandidate(candidate);
  token=candidate;activeVaultRecord=record.id;
  const next=fromDialog&&uploadAfterLogin;
  if(fromDialog&&$('login-dialog').open)$('login-dialog').close();
  authUI();toast('Đã tự động đăng nhập '+login+'.');
  if(next)openUpload();
 }catch(e){
  if(record&&e.status===401){
   try{await removeDeviceVault(record.id);remembered=!!(await readDeviceVault());}catch{remembered=true;}
   const message='Token đã lưu không hợp lệ hoặc đã hết hạn. Hãy nhập token mới.';
   if(fromDialog)errorAt('login-error',message);else toast(message);
  }else if(record){
   const message='Chưa thể tự đăng nhập: '+e.message+' Bạn có thể thử lại hoặc nhập token mới.';
   if(fromDialog)errorAt('login-error',message);else toast(message);
  }else if(fromDialog)errorAt('login-error',e.message);
 }finally{candidate='';authControls(false);updateLogin();authUI();}
}
$('login-retry').onclick=()=>restoreLogin(true);
$('login-forget').onclick=async()=>{
 if(authBusy||!window.confirm('Xóa token đã ghi nhớ trên trình duyệt này? Bạn sẽ cần nhập lại token GitHub.'))return;
 authControls(true);
 try{if(deviceVaultAvailable())await removeDeviceVault();removeLegacy();remembered=false;updateLogin();toast('Đã xóa token đã ghi nhớ.');}
 catch{errorAt('login-error','Không thể xóa token đã lưu. Hãy kiểm tra quyền lưu dữ liệu của trình duyệt.');}
 finally{authControls(false);}
};
$('login-dialog').addEventListener('cancel',e=>{if(authBusy)e.preventDefault();});
$('login-dialog').addEventListener('close',()=>{$('token').value='';uploadAfterLogin=false;});
$('admin-btn').onclick=async()=>{
 if(authBusy||busy)return;
 if(!token){showLogin();return;}
 if(!window.confirm('Đăng xuất và xóa token đã ghi nhớ trên thiết bị này? Nếu chỉ đóng trang, DocVault vẫn ghi nhớ đăng nhập.'))return;
 authControls(true);
 try{if(deviceVaultAvailable())await removeDeviceVault();removeLegacy();remembered=false;token='';activeVaultRecord=null;queue=[];toast('Đã đăng xuất và xóa ghi nhớ đăng nhập.');}
 catch{toast('Không thể xóa token đã lưu. Hãy xóa dữ liệu website trong cài đặt trình duyệt rồi đăng xuất.');}
 finally{authControls(false);authUI();}
};
$('upload-btn').onclick=()=>{if(busy||authBusy)return;if(!token){showLogin(true);return;}openUpload();};
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();if(authBusy)return;
 let candidate=$('token').value.trim();const remember=$('remember-token').checked&&!$('remember-token').disabled;
 if(!candidate)return;
 authControls(true);errorAt('login-error','');
 try{
  const login=await verifyCandidate(candidate);
  let warning='';
  activeVaultRecord=null;
  if(remember){try{activeVaultRecord=await saveDeviceVault(candidate);}catch{warning=' Không thể ghi nhớ token; chỉ đăng nhập cho phiên này.';}}
  else if(remembered||legacySaved()){try{if(deviceVaultAvailable())await removeDeviceVault();removeLegacy();remembered=false;}catch{warning=' Không thể xóa token cũ đã lưu.';}}
  token=candidate;authUI();
  const next=uploadAfterLogin;uploadAfterLogin=false;
  $('login-dialog').close();toast('Đã xác minh '+login+'.'+(remember&&activeVaultRecord?' Đã ghi nhớ đăng nhập.':warning));
  if(next)openUpload();
 }catch(e){errorAt('login-error',e.message);}
 finally{candidate='';$('token').value='';authControls(false);updateLogin();authUI();}
});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if((busy&&b.dataset.close==='upload-dialog')||(authBusy&&b.dataset.close==='login-dialog'))return;$(b.dataset.close).close();});
$('upload-dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
function openUpload(){queue=[];errorAt('upload-error','');$('progress-text').textContent='';$('upload-progress').hidden=true;renderQueue();$('upload-dialog').showModal();}
function addFiles(list){
 if(busy)return;const errors=[];
 for(const f of list){if(!allowed.has(ext(f.name))||!f.name.includes('.')){errors.push(f.name+': định dạng không hỗ trợ');continue;}
 if(f.size>maxFile){errors.push(f.name+': vượt 20 MB');continue;}
 if(queue.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified))continue;
 if(queue.length>=20||queue.reduce((s,x)=>s+x.size,0)+f.size>maxBatch){errors.push(f.name+': vượt giới hạn của lượt tải');continue;}queue.push(f);}
 errorAt('upload-error',errors.join(' · '));renderQueue();
}
function renderQueue(){const box=$('queue');box.replaceChildren();queue.forEach((f,i)=>{const row=el('div','queue-row'),text=el('span','',f.name+' · '+formatSize(f.size));row.append(text,action('x','Bỏ '+f.name,()=>{if(!busy){queue.splice(i,1);renderQueue();}}));box.append(row);});$('commit-btn').disabled=busy||!token||queue.length===0;}
$('pick').onchange=e=>{addFiles(e.target.files);e.target.value='';};
const drop=$('dropzone');['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('drag');}));['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('drag');}));drop.addEventListener('drop',e=>addFiles(e.dataTransfer.files));
function base64Bytes(buffer){const arr=new Uint8Array(buffer);let s='';for(let i=0;i<arr.length;i+=32768)s+=String.fromCharCode(...arr.subarray(i,i+32768));return btoa(s);}
function decode64(s){return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));}
function progress(p,t){$('upload-progress').hidden=false;$('progress-bar').style.width=p+'%';$('progress-text').textContent=t;}
async function upload(){
 if(!token||busy||!queue.length)return;busy=true;renderQueue();errorAt('upload-error','');$('pick').disabled=true;
 try{
  const root=repoPath(),branch=encodeURIComponent(config.branch);
  progress(3,'Đang đọc phiên bản hiện tại trên GitHub…');
  const ref=await api(root+'/git/ref/heads/'+branch);
  const parent=ref.object.sha;
  const commit=await api(root+'/git/commits/'+parent);
  const old=await api(root+'/contents/data/index.json?ref='+encodeURIComponent(parent));
  const current=getFiles(JSON.parse(decode64(old.content)));
  const tree=[], additions=[], uploadedSources=new Map();
  for(let i=0;i<queue.length;i++){
   const f=queue[i],id=crypto.randomUUID(),path='data/files/'+id+'.'+ext(f.name);
   progress(10+Math.round(i/queue.length*70),'Đang tải '+(i+1)+'/'+queue.length+': '+f.name);
   const blob=await api(root+'/git/blobs','POST',{content:base64Bytes(await f.arrayBuffer()),encoding:'base64'});
   tree.push({path,mode:'100644',type:'blob',sha:blob.sha});
   additions.push({id,name:f.name,path,size:f.size,created:new Date().toISOString()});
   if(ext(f.name)==='docx')uploadedSources.set(id,f);
  }
  const all=[...current,...additions];
  const manifest=await api(root+'/git/blobs','POST',{content:JSON.stringify({version:1,files:all},null,2)+'\n',encoding:'utf-8'});
  tree.push({path:'data/index.json',mode:'100644',type:'blob',sha:manifest.sha});
  progress(85,'Đang tạo commit…');
  const newTree=await api(root+'/git/trees','POST',{base_tree:commit.tree.sha,tree});
  const newCommit=await api(root+'/git/commits','POST',{message:'DocVault: thêm '+additions.length+' tài liệu',tree:newTree.sha,parents:[parent]});
  await api(root+'/git/refs/heads/'+branch,'PATCH',{sha:newCommit.sha,force:false});
  progress(100,'Đã lưu tất cả tài liệu lên GitHub.');
  files=all;loaded=true;queue=[];syncSummary(uploadedSources,true);renderQueue();$('upload-dialog').close();toast('Đã tải lên thành công. GitHub Pages có thể mất vài phút để cập nhật.');
 }catch(e){errorAt('upload-error',e.message);$('progress-text').textContent='Chưa xác nhận commit. Kiểm tra repository trước khi thử lại.';}
 finally{busy=false;$('pick').disabled=false;renderQueue();render();}
}
$('commit-btn').onclick=upload;

// Admin-only deletion: read the latest manifest, delete the target blob and
// update the manifest in one commit, then update the branch without force.
async function deleteFile(f){
 if(!token||busy||!validFile(f))return;
 if(!window.confirm('Bạn có chắc muốn xóa tài liệu “'+f.name+'”?\n\nTệp sẽ bị xóa khỏi nhánh hiện tại và danh sách công khai. Bản cũ có thể còn trong lịch sử GitHub.'))return;
 busy=true;
 $('upload-btn').disabled=true;
 $('admin-btn').disabled=true;
 render();
 toast('Đang xóa tài liệu trên GitHub…');
 try{
  const root=repoPath(),branch=encodeURIComponent(config.branch);
  const ref=await api(root+'/git/ref/heads/'+branch);
  const parent=ref.object.sha;
  const commit=await api(root+'/git/commits/'+parent);
  const old=await api(root+'/contents/data/index.json?ref='+encodeURIComponent(parent));
  const current=getFiles(JSON.parse(decode64(old.content)));
  const target=current.find(x=>x.id===f.id);
  if(!target){
   files=current;loaded=true;syncSummary(new Map(),true);
   toast('Tài liệu không còn trong danh mục GitHub.');
   return;
  }
  if(target.path!==f.path)throw Error('Tài liệu đã thay đổi. Hãy tải lại trang để kiểm tra.');
  const remaining=current.filter(x=>x.id!==f.id);
  const manifest=await api(root+'/git/blobs','POST',{content:JSON.stringify({version:1,files:remaining},null,2)+'\n',encoding:'utf-8'});
  const tree=[
   {path:target.path,mode:'100644',type:'blob',sha:null},
   {path:'data/index.json',mode:'100644',type:'blob',sha:manifest.sha}
  ];
  const newTree=await api(root+'/git/trees','POST',{base_tree:commit.tree.sha,tree});
  const newCommit=await api(root+'/git/commits','POST',{message:'DocVault: xóa 1 tài liệu',tree:newTree.sha,parents:[parent]});
  await api(root+'/git/refs/heads/'+branch,'PATCH',{sha:newCommit.sha,force:false});
  files=remaining;loaded=true;syncSummary(new Map(),true);
  toast('Đã xóa tài liệu. GitHub Pages có thể mất vài phút để cập nhật.');
 }catch(e){
  toast('Chưa xác nhận xóa: '+e.message+' Kiểm tra GitHub rồi thử lại.');
 }finally{
  busy=false;
  $('upload-btn').disabled=false;
  $('admin-btn').disabled=false;
  render();
 }
}
async function init(){
 try{
  const r=await fetch('config.json',{cache:'no-store'});if(!r.ok)throw Error('Không đọc được config.json');config=await r.json();
  if(!config.owner&&location.hostname.endsWith('.github.io')){config.owner=location.hostname.split('.')[0];config.repository=location.pathname.split('/').filter(Boolean)[0]||location.hostname;config.admin=config.admin||config.owner;}
  if(config.title){$('title').textContent=config.title;document.title=config.title+' · DocVault';}
  const index=await fetch('data/index.json',{cache:'no-store'});if(!index.ok)throw Error('Không đọc được danh mục tài liệu.');files=getFiles(await index.json());loaded=true;syncSummary();
  const id=new URLSearchParams(location.search).get('file');if(id){const found=files.find(f=>f.id===id);if(found)openShare(found);else setAlert('Tài liệu chưa có trong danh mục. Có thể GitHub Pages đang cập nhật hoặc liên kết đã hết hiệu lực.');}
 }catch(e){setAlert(e.message);render();}
 if(configured())restoreLogin();
}
init();
