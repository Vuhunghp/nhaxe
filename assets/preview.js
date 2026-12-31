'use strict';
// This document is loaded in an iframe with sandbox="allow-scripts" (opaque
// origin, no access to the parent's cookies/IndexedDB). Only the selected file
// bytes, never a token, are sent by the parent. No document HTML is injected.
const content=document.getElementById('content');
const MiB=1048576,MAX_XML=12*MiB,MAX_TOTAL=60*MiB;
const utf8=new TextDecoder('utf-8',{fatal:true});
const $p=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const kids=(node,name)=>Array.from(node?.children||[]).filter(e=>!name||e.localName===name);
const child=(node,name)=>kids(node,name)[0]||null;
const desc=(node,name)=>Array.from(node?.getElementsByTagNameNS('*',name)||[]);
function attr(node,name){
 if(!node)return '';
 for(const a of Array.from(node.attributes||[]))if(a.localName===name)return a.value;
 return '';
}
function relationId(node){
 if(!node)return '';
 return node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||node.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships','id')||node.getAttribute('r:id')||'';
}
function nodeText(node){return node?.textContent||'';}
function xmlParse(bytes){
 let text=bytes[0]===255&&bytes[1]===254?new TextDecoder('utf-16le',{fatal:true}).decode(bytes):bytes[0]===254&&bytes[1]===255?new TextDecoder('utf-16be',{fatal:true}).decode(bytes):utf8.decode(bytes);
 if(/<!\s*(DOCTYPE|ENTITY)/i.test(text))throw Error('Tài liệu XML không an toàn.');
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.documentElement.localName==='parsererror'||doc.getElementsByTagName('parsererror').length)throw Error('Tài liệu XML không hợp lệ.');
 return doc.documentElement;
}
class OfficeZip{
 constructor(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength>20*MiB||buffer.byteLength<22)throw Error('Tệp Office không hợp lệ.');
  this.buf=buffer;this.view=new DataView(buffer);this.parts=new Map();this.readTotal=0;
  const v=this.view,len=v.byteLength;let end=-1;
  for(let i=len-22;i>=Math.max(0,len-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===len){end=i;break;}
  if(end<0||v.getUint16(end+4,true)!==0||v.getUint16(end+6,true)!==0)throw Error('Tệp Office nén không hợp lệ.');
  const count=v.getUint16(end+10,true),centralSize=v.getUint32(end+12,true),central=v.getUint32(end+16,true);
  if(count!==v.getUint16(end+8,true)||count>5000||central+centralSize!==end)throw Error('Tệp Office quá phức tạp hoặc không hỗ trợ ZIP64.');
  let p=central;
  for(let i=0;i<count;i++){
   if(p+46>end||v.getUint32(p,true)!==0x02014b50)throw Error('Danh mục ZIP bị hỏng.');
   const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),nameLen=v.getUint16(p+28,true),extraLen=v.getUint16(p+30,true),commentLen=v.getUint16(p+32,true),offset=v.getUint32(p+42,true),next=p+46+nameLen+extraLen+commentLen;
   if(next>end||offset+30>central||flags&1)throw Error('Không hỗ trợ Office được mã hóa hoặc ZIP lỗi.');
   const name=utf8.decode(new Uint8Array(buffer,p+46,nameLen));p=next;
   if(name.startsWith('/')||name.includes('\\')||name.split('/').includes('..')||name.includes('\0')||this.parts.has(name))throw Error('Đường dẫn Office không hợp lệ.');
   if(name.endsWith('/'))continue;
   this.parts.set(name,{name,method,compressed,size,offset,central});
  }
  if(p!==end)throw Error('Danh mục ZIP không khớp.');
 }
 has(name){return this.parts.has(name);}
 async get(name,limit=MAX_XML){
  const e=this.parts.get(name);if(!e)throw Error('Thiếu phần dữ liệu Office.');
  if(e.size>limit||e.size>MAX_TOTAL-this.readTotal||e.compressed>20*MiB)throw Error('Nội dung Office vượt giới hạn xem trước.');
  const v=this.view,o=e.offset;
  if(v.getUint32(o,true)!==0x04034b50||v.getUint16(o+8,true)!==e.method||(v.getUint16(o+6,true)&1))throw Error('Đầu tệp ZIP không hợp lệ.');
  const nl=v.getUint16(o+26,true),start=o+30+nl+v.getUint16(o+28,true);
  if(start+e.compressed>e.central||utf8.decode(new Uint8Array(this.buf,o+30,nl))!==name)throw Error('Địa chỉ ZIP không hợp lệ.');
  this.readTotal+=e.size;
  const raw=new Uint8Array(this.buf,start,e.compressed);
  if(e.method===0){if(raw.length!==e.size)throw Error('Kích thước ZIP không hợp lệ.');return raw;}
  if(e.method!==8||typeof DecompressionStream==='undefined')throw Error('Trình duyệt không hỗ trợ giải nén tài liệu.');
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const output=new Uint8Array(e.size);let pos=0;
  try{
   while(true){const {done,value}=await reader.read();if(done)break;if(pos+value.byteLength>output.length){await reader.cancel();throw Error('Dữ liệu nén vượt giới hạn.');}output.set(value,pos);pos+=value.byteLength;}
  }finally{reader.releaseLock();}
  if(pos!==output.length)throw Error('Dữ liệu nén bị hỏng.');
  return output;
 }
 async xml(name){return xmlParse(await this.get(name));}
}
function resolvePart(base,target){
 if(!target||target.includes('\\')||target.startsWith('//')||/^[a-z][a-z\d+.-]*:/i.test(target))return '';
 try{const u=new URL(target,'https://office.invalid/'+base);if(u.origin!=='https://office.invalid'||u.search||u.hash)return '';return decodeURIComponent(u.pathname.slice(1));}catch{return '';}
}
async function relationships(zip,part){
 const slash=part.lastIndexOf('/'),rels=part.slice(0,slash+1)+'_rels/'+part.slice(slash+1)+'.rels',out=new Map();
 if(!zip.has(rels))return out;
 const xml=await zip.xml(rels);
 for(const r of kids(xml,'Relationship')){
  if(attr(r,'TargetMode').toLowerCase()==='external')continue;
  const target=resolvePart(part,attr(r,'Target'));if(target&&zip.has(target))out.set(attr(r,'Id'),target);
 }
 return out;
}
const imgMime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',webp:'image/webp'};
const imageUrls=new Map();let imageCount=0;
async function addImage(zip,path,host){
 if(!path||!zip.has(path)||imageCount>=80)return;
 const mime=imgMime[path.split('.').pop().toLowerCase()];if(!mime)return;
 let url=imageUrls.get(path);
 if(!url){
  try{url=URL.createObjectURL(new Blob([await zip.get(path,8*MiB)],{type:mime}));imageUrls.set(path,url);}catch{return;}
 }
 imageCount++;const img=$p('img');img.src=url;img.alt='Hình ảnh trong tài liệu';host.append(img);
}
function textRuns(node){
 return desc(node,'t').map(nodeText).join('');
}
function boolProp(node,name){const e=child(node,name);return !!e&&!['0','false','off','none'].includes(attr(e,'val').toLowerCase());}
async function renderWord(zip){
 const part='word/document.xml',xml=await zip.xml(part),rels=await relationships(zip,part),paper=$p('article','paper');
 content.append($p('p','note','Xem nhanh Word • Nội dung, bảng và hình ảnh; bố cục trang, phông chữ và đánh số có thể khác bản gốc.'),paper);
 let blocks=0;
 async function inline(node,host,depth=0){
  if(depth>25)return;
  for(const n of kids(node)){
   switch(n.localName){
    case 't':host.append(document.createTextNode(nodeText(n)));break;
    case 'tab':host.append(document.createTextNode('\t'));break;
    case 'br':case 'cr':host.append($p('br'));break;
    case 'r':{
     const run=$p('span'),p=child(n,'rPr'),classes=[];
     for(const [k,c] of [['b','bold'],['i','italic'],['u','underline'],['strike','strike']])if(boolProp(p,k))classes.push(c);
     run.className=classes.join(' ');await inline(n,run,depth+1);host.append(run);break;
    }
    case 'drawing':case 'pict':
     for(const b of desc(n,'blip'))await addImage(zip,rels.get(attr(b,'embed')),host);
     for(const b of desc(n,'imagedata'))await addImage(zip,rels.get(relationId(b)),host);
     break;
    case 'hyperlink':case 'smartTag':case 'sdt':case 'sdtContent':case 'ins':case 'fldSimple':await inline(n,host,depth+1);break;
   }
  }
 }
 async function blocksTo(node,host,depth=0){
  if(depth>8)return;
  for(const n of kids(node)){
   if(++blocks>3000)return;
   if(n.localName==='p'){
    const pp=child(n,'pPr'),style=attr(child(pp,'pStyle'),'val'),heading=/^(?:Heading|Title)([1-3])?$/i.exec(style);
    const p=$p(heading?'h'+(heading[1]||'1'):'p');const align=attr(child(pp,'jc'),'val');
    if(['center','right','justify'].includes(align))p.classList.add(align);else if(align==='both')p.classList.add('justify');
    if(child(pp,'numPr'))p.append(document.createTextNode('• '));
    await inline(n,p);if(!p.hasChildNodes())p.append($p('br'));host.append(p);
   }else if(n.localName==='tbl'){
    const table=$p('table'),tbody=$p('tbody');
    for(const row of kids(n,'tr').slice(0,500)){
     const tr=$p('tr');
     for(const cell of kids(row,'tc').slice(0,50)){
      if(++blocks>3000)break;
      const td=$p('td'),span=Number(attr(child(child(cell,'tcPr'),'gridSpan'),'val'));
      if(Number.isInteger(span)&&span>1&&span<=50)td.colSpan=span;
      await blocksTo(cell,td,depth+1);tr.append(td);
     }tbody.append(tr);if(blocks>3000)break;
    }table.append(tbody);host.append(table);
   }else if(['sdt','sdtContent'].includes(n.localName))await blocksTo(n,host,depth+1);
  }
 }
 await blocksTo(child(xml,'body'),paper);
 if(blocks>3000)paper.append($p('p','note','Đã đạt giới hạn xem trước. Tải xuống để xem toàn bộ.'));
 if(!paper.hasChildNodes())paper.append($p('p','note','Không có nội dung văn bản hỗ trợ xem trước.'));
}
function columnNumber(value){let number=0;for(const c of value.toUpperCase()){if(c<'A'||c>'Z')return 0;number=number*26+c.charCodeAt(0)-64;}return number;}
function columnName(number){let value='';while(number>0){number--;value=String.fromCharCode(65+number%26)+value;number=Math.floor(number/26);}return value;}
function coordinate(ref){
 const m=/^([A-Z]{1,3})([1-9][0-9]{0,6})$/i.exec(ref||'');if(!m)return null;
 const row=Number(m[2]),col=columnNumber(m[1]);return row<=1048576&&col<=16384?{row,col}:null;
}
const dateFormatIds=new Set([14,15,16,17,18,19,20,21,22,27,28,29,30,31,32,33,34,35,36,45,46,47,50,51,52,53,54,55,56,57,58]);
async function workbookStyles(zip){
 if(!zip.has('xl/styles.xml'))return [];
 const root=await zip.xml('xl/styles.xml'),formats=new Map();
 for(const f of kids(child(root,'numFmts'),'numFmt'))formats.set(Number(attr(f,'numFmtId')),attr(f,'formatCode'));
 return kids(child(root,'cellXfs'),'xf').map(x=>{const id=Number(attr(x,'numFmtId')),f=formats.get(id)||'';const clean=f.replace(/"[^"]*"|\\.|\[[^\]]*\]/g,'');return dateFormatIds.has(id)||/[yd]/i.test(clean)||/[hs]:|:[ms]/i.test(clean)?'date':f.includes('%')||id===9||id===10?'percent':'raw';});
}
function xlsxValue(cell,shared,styles,date1904){
 const type=attr(cell,'t'),value=nodeText(child(cell,'v')),formula=nodeText(child(cell,'f'));
 if(type==='inlineStr')return textRuns(child(cell,'is'));
 if(type==='s')return value===''?'':shared[Number(value)]??'';
 if(type==='b')return value==='1'?'TRUE':'FALSE';
 if(type==='e'||type==='str'||type==='d')return value;
 if(value===''&&formula)return '='+formula;
 const style=styles[Number(attr(cell,'s')||0)];
 if(value!==''&&style==='date'&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<2958466){
  const n=Number(value),days=date1904?n:n-(n>=60?1:0),epoch=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,31),date=new Date(epoch+days*86400000);
  if(!isNaN(date.getTime()))return n%1?date.toISOString().slice(0,16).replace('T',' '):date.toISOString().slice(0,10);
 }
 if(value!==''&&style==='percent'&&Number.isFinite(Number(value)))return Number((Number(value)*100).toFixed(8))+'%';
 return value;
}
async function readSheet(zip,path,shared,styles,date1904){
 const xml=await zip.xml(path);const map=new Map();let minRow=Infinity,minCol=Infinity,maxRow=0,maxCol=0,count=0,truncated=false,rowFallback=0;
 for(const row of kids(child(xml,'sheetData'),'row')){
  let colFallback=0;const rowNumber=Number(attr(row,'r'))||++rowFallback;rowFallback=rowNumber;
  for(const cell of kids(row,'c')){
   const c=coordinate(attr(cell,'r'))||{row:rowNumber,col:colFallback+1};colFallback=c.col;
   if(!Number.isInteger(c.row)||c.row<1||c.row>1048576||c.col<1||c.col>16384)continue;
   if(++count>100000){truncated=true;break;}
   const value=xlsxValue(cell,shared,styles,date1904);
   if(value==='')continue;
   // Display only plain text. Never interpret formulas, hyperlinks or markup.
   const clipped=value.length>4000?value.slice(0,4000)+'…':value;
   if(value.length>4000)truncated=true;
   map.set(c.row+':'+c.col,clipped);
   minRow=Math.min(minRow,c.row);maxRow=Math.max(maxRow,c.row);minCol=Math.min(minCol,c.col);maxCol=Math.max(maxCol,c.col);
  }if(count>100000)break;
 }
 return {map,minRow:Number.isFinite(minRow)?minRow:1,minCol:Number.isFinite(minCol)?minCol:1,maxRow:maxRow||1,maxCol:maxCol||1,truncated};
}
async function renderExcel(zip){
 const part='xl/workbook.xml',workbook=await zip.xml(part),rels=await relationships(zip,part),shared=[],styles=await workbookStyles(zip),date1904=['1','true'].includes(attr(child(workbook,'workbookPr'),'date1904'));
 if(zip.has('xl/sharedStrings.xml')){
  const si=kids(await zip.xml('xl/sharedStrings.xml'),'si');
  if(si.length>200000)throw Error('Quá nhiều chuỗi Excel để xem trước.');
  for(const n of si)shared.push(textRuns(n));
 }
 const sheets=kids(child(workbook,'sheets'),'sheet').map(x=>({name:attr(x,'name'),path:rels.get(relationId(x))})).filter(x=>x.path&&x.path.endsWith('.xml'));
 if(!sheets.length)throw Error('Không có trang tính hỗ trợ xem trước.');
 content.append($p('p','note','Xem nhanh Excel • Chọn sheet, dòng và cột. Hiển thị dữ liệu đã lưu, không chạy công thức/macro; định dạng và biểu đồ có thể khác bản gốc.'));
 const controls=$p('div','toolrow'),select=$p('select'),label=$p('label','', 'Sheet ');select.setAttribute('aria-label','Chọn sheet');
 for(let i=0;i<sheets.length;i++){const option=$p('option','',sheets[i].name||'Sheet '+(i+1));option.value=String(i);select.append(option);}label.append(select);controls.append(label);
 const summary=$p('span'),rowInput=$p('input'),colInput=$p('input');rowInput.type='number';rowInput.min='1';rowInput.max='1048576';colInput.type='text';colInput.maxLength=3;
 const rowLabel=$p('label','','Từ dòng '),colLabel=$p('label','','Từ cột ');rowLabel.append(rowInput);colLabel.append(colInput);
 const jump=$p('button','','Hiển thị'),prev=$p('button','','← 100 dòng'),next=$p('button','','100 dòng →'),prevCol=$p('button','','← 30 cột'),nextCol=$p('button','','30 cột →');
 controls.append(rowLabel,colLabel,jump,prev,next,prevCol,nextCol);const range=$p('p','note'),wrap=$p('div','sheet-wrap');content.append(controls,range,wrap);
 let data=null,rowStart=1,colStart=1,loadSerial=0;const sheetCache=new Map();
 function paint(){
  if(!data)return;
  rowStart=Math.max(1,Math.min(data.maxRow,rowStart));colStart=Math.max(1,Math.min(data.maxCol,colStart));
  const rowEnd=Math.min(data.maxRow,rowStart+99),colEnd=Math.min(data.maxCol,colStart+29);
  rowInput.value=String(rowStart);colInput.value=columnName(colStart);
  range.textContent='Dòng '+rowStart+'–'+rowEnd+' / '+data.maxRow+' · Cột '+columnName(colStart)+'–'+columnName(colEnd)+' / '+columnName(data.maxCol)+(data.truncated?' · Bản xem bị giới hạn.':'');
  prev.disabled=rowStart<=1;next.disabled=rowEnd>=data.maxRow;prevCol.disabled=colStart<=1;nextCol.disabled=colEnd>=data.maxCol;
  const tbl=$p('table','sheet'),head=$p('thead'),hr=$p('tr');hr.append($p('th','row-num','#'));
  for(let c=colStart;c<=colEnd;c++)hr.append($p('th','',columnName(c)));head.append(hr);tbl.append(head);
  const body=$p('tbody');for(let r=rowStart;r<=rowEnd;r++){const tr=$p('tr');tr.append($p('th','row-num',String(r)));for(let c=colStart;c<=colEnd;c++)tr.append($p('td','',data.map.get(r+':'+c)||''));body.append(tr);}tbl.append(body);wrap.replaceChildren(tbl);wrap.scrollLeft=0;wrap.scrollTop=0;
 }
 async function loadSheet(i){
  const serial=++loadSerial;data=null;range.textContent='Đang đọc sheet…';wrap.replaceChildren();select.disabled=true;
  try{if(!sheetCache.has(i))sheetCache.set(i,await readSheet(zip,sheets[i].path,shared,styles,date1904));if(serial!==loadSerial)return;data=sheetCache.get(i);rowStart=data.minRow;colStart=data.minCol;paint();}
  catch(e){if(serial===loadSerial){range.textContent='Không mở được sheet: '+e.message;}}
  finally{if(serial===loadSerial)select.disabled=false;}
 }
 select.onchange=()=>loadSheet(Number(select.value));jump.onclick=()=>{rowStart=Math.max(1,Math.floor(Number(rowInput.value)||1));colStart=columnNumber(colInput.value)||1;paint();};
 prev.onclick=()=>{rowStart-=100;paint();};next.onclick=()=>{rowStart+=100;paint();};prevCol.onclick=()=>{colStart-=30;paint();};nextCol.onclick=()=>{colStart+=30;paint();};
 await loadSheet(0);
}
async function renderPowerPoint(zip){
 const part='ppt/presentation.xml',root=await zip.xml(part),rels=await relationships(zip,part),list=kids(child(root,'sldIdLst'),'sldId').map(x=>rels.get(relationId(x))).filter(Boolean);
 if(!list.length)throw Error('Không tìm thấy slide.');
 const nav=$p('div','toolrow'),prev=$p('button','','← Slide trước'),next=$p('button','','Slide sau →'),select=$p('select');select.setAttribute('aria-label','Chọn slide');
 list.forEach((_,i)=>{const opt=$p('option','','Slide '+(i+1)+' / '+list.length);opt.value=String(i);select.append(opt);});nav.append(prev,select,next);
 const slide=$p('article','slides');content.append($p('p','note','Xem nhanh PowerPoint • Nội dung chữ và hình của từng slide; không mô phỏng bố cục, hiệu ứng hoặc hoạt ảnh.'),nav,slide);
 let index=0,locked=false;const cache=new Map();
 async function show(i){
  if(locked)return;locked=true;select.disabled=prev.disabled=next.disabled=true;index=i;select.value=String(i);
  try{
   if(!cache.has(i)){
    const path=list[i],xml=await zip.xml(path),relations=await relationships(zip,path),page=$p('div');
    page.append($p('h2','','Slide '+(i+1)));
    const tree=desc(xml,'spTree')[0];let shapes=0;
    async function walk(node,depth=0){
     if(depth>8)return;
     for(const e of kids(node)){
      if(++shapes>1000)return;
      if(e.localName==='sp'||e.localName==='graphicFrame'){
       const paragraphs=desc(e,'p'),box=$p('div','slide-shape');
       for(const p of paragraphs){const text=textRuns(p);if(text)box.append($p('p','',text));}
       if(box.hasChildNodes())page.append(box);
      }else if(e.localName==='pic'){for(const b of desc(e,'blip'))await addImage(zip,relations.get(attr(b,'embed')),page);}
      else if(e.localName==='grpSp')await walk(e,depth+1);
     }
    }
    await walk(tree);cache.set(i,page);
   }
   slide.replaceChildren(cache.get(i));
  }catch(e){slide.replaceChildren($p('p','error','Không thể đọc slide: '+e.message));}
  finally{locked=false;select.disabled=false;prev.disabled=i<=0;next.disabled=i>=list.length-1;}
 }
 select.onchange=()=>show(Number(select.value));prev.onclick=()=>show(index-1);next.onclick=()=>show(index+1);await show(0);
}

// v1.3: Extract only report table cells, not surrounding title, week or date-range paragraphs.
// The extractor uses the same bounded OfficeZip/XML reader in this sandbox.
function reportNormalize(value){
 return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
const reportHeaders=[
 new Set(['tt','stt','so tt','so thu tu']),
 new Set(['sl','so luong','so lan','lan','so lan vi pham']),
 new Set(['ho ten','ho va ten','ho ten hoc sinh','ho va ten hoc sinh','ten hoc sinh']),
 new Set(['lop','lop hoc','ten lop']),
 new Set(['ngay thang','ngay','ngay gio','thoi gian','ngay vi pham','ngay thang nam']),
 new Set(['ghi chu','ghi chu khac','noi dung ghi chu'])
];
function reportCellText(cell){
 const paras=[];
 function words(node,depth=0){
  if(depth>32)return '';
  if(node.localName==='t')return nodeText(node);
  if(node.localName==='tab')return ' ';
  if(node.localName==='br'||node.localName==='cr')return '\n';
  if(['del','tbl','instrText','rPr','pPr','tcPr'].includes(node.localName))return '';
  return kids(node).map(n=>words(n,depth+1)).join('');
 }
 function collect(node,depth=0){
  if(depth>16||['tbl','del','tcPr'].includes(node.localName))return;
  if(node.localName==='p'){paras.push(words(node));return;}
  for(const n of kids(node))collect(n,depth+1);
 }
 collect(cell);return paras.join('\n').trim();
}
function reportReadRow(row,previous){
 const values=[],real=[];
 // Preserve logical columns, including simple Word vertical merges and spans.
 for(const cell of kids(row,'tc')){
  const props=child(cell,'tcPr'),merge=child(props,'vMerge'),rawSpan=Number(attr(child(props,'gridSpan'),'val')||1);
  const span=Number.isInteger(rawSpan)?Math.max(1,Math.min(rawSpan,30)):1;
  let value=reportCellText(cell);
  if(merge&&!value&&attr(merge,'val')!=='restart')value=previous[values.length]||'';
  values.push(value);real.push(true);
  for(let i=1;i<span;i++){values.push('');real.push(false);}
 }
 return {values,real};
}
function reportHeaderMap(values){
 const map=reportHeaders.map(aliases=>values.findIndex(v=>aliases.has(reportNormalize(v))));
 // Require actual student name, class and date headers plus a serial/count column.
 return map[2]>=0&&map[3]>=0&&map[4]>=0&&(map[0]>=0||map[1]>=0)?map:null;
}
async function extractParkingRows(zip){
 const xml=await zip.xml('word/document.xml'),body=child(xml,'body'),rows=[];
 let matches=0,truncated=false;
 const tables=desc(body,'tbl');
 if(tables.length>500)throw Error('Tài liệu có quá nhiều bảng.');
 for(const table of tables){
  let mapping=null,previous=[],number=0;
  for(const row of kids(table,'tr')){
   const {values}=reportReadRow(row,previous);previous=values;
   const header=reportHeaderMap(values);
   if(header){if(!mapping){matches++;number=0;}mapping=header;continue;}
   if(!mapping)continue;
   const fields=mapping.map(i=>i>=0?(values[i]||''):'');
   const name=reportNormalize(fields[2]);
   if(!name||(!fields[3]&&!fields[4])||['tong','tong cong','cong','tong so','tong so hoc sinh'].includes(name))continue;
   if(rows.length>=5000){truncated=true;break;}
   number++;
   if(mapping[0]<0)fields[0]=String(number);
   const valuesOut=fields.map(v=>{if(v.length>3000){truncated=true;return v.slice(0,3000)+'…';}return v;});
   rows.push(valuesOut);
  }
  if(rows.length>=5000)break;
 }
 return {rows,matches,truncated};
}
let accepted=false;
window.addEventListener('message',async event=>{
 const d=event.data;
 if(accepted||event.source!==parent||!(d?.buffer instanceof ArrayBuffer))return;
 if(d.type==='docvault-summary-request'){
  accepted=true;
  try{
   const result=await extractParkingRows(new OfficeZip(d.buffer));
   parent.postMessage({type:'docvault-summary-result',requestId:d.requestId,ok:true,...result},'*');
  }catch(e){parent.postMessage({type:'docvault-summary-result',requestId:d.requestId,ok:false},'*');}
  return;
 }
 if(d.type!=='docvault-preview'||!['docx','xlsx','pptx'].includes(d.format))return;
 accepted=true;content.replaceChildren();
 try{
  const zip=new OfficeZip(d.buffer);
  if(d.format==='docx')await renderWord(zip);else if(d.format==='xlsx')await renderExcel(zip);else await renderPowerPoint(zip);
  parent.postMessage({type:'docvault-result',serial:d.serial,ok:true},'*');
 }catch(e){content.replaceChildren($p('p','note error','Không xem được tài liệu: '+String(e.message||'Tệp không được hỗ trợ.')));parent.postMessage({type:'docvault-result',serial:d.serial,ok:false},'*');}
});
