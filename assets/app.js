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
 x:'<path d="m6 6 12 12M18 6 6 18"/>', copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>'
};
function icon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]||icons.file)+'</svg>';}
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
const groups={pdf:['pdf'],office:['doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp','txt','csv','rtf'],image:['jpg','jpeg','png','webp','gif','bmp'],other:['zip','7z','rar','mp3','wav','mp4','mov']};
const allowed=new Set(Object.values(groups).flat());
const labels={all:'Tất cả tài liệu',pdf:'PDF',office:'Văn phòng',image:'Hình ảnh',other:'Khác'};
let config=null, files=[], category='all', grid=false, token='', queue=[], busy=false, toastTimer, selected=null, loaded=false;
let authBusy=false, loginMode='token', uploadAfterLogin=false, activeVaultRecord=null;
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
function render(){
 const search=$('search').value.trim().toLocaleLowerCase('vi'),sort=$('sort').value;
 const filtered=files.filter(f=>(category==='all'||group(f.name)===category)&&f.name.toLocaleLowerCase('vi').includes(search));
 filtered.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'vi'):sort==='size'?b.size-a.size:sort==='old'?Date.parse(a.created)-Date.parse(b.created):Date.parse(b.created)-Date.parse(a.created));
 $('total').textContent=files.length;$('size').textContent=formatSize(files.reduce((s,f)=>s+f.size,0));$('updated').textContent=files.length?formatDate(Math.max(...files.map(f=>Date.parse(f.created)))):'—';
 for(const key of Object.keys(labels))$('nav-'+key).textContent=key==='all'?files.length:files.filter(f=>group(f.name)===key).length;
 $('crumb').textContent=$('section-title').textContent=labels[category];$('results').textContent=loaded?filtered.length+' tài liệu':'Chưa tải được danh sách';
 const box=$('files');box.replaceChildren();box.classList.toggle('grid',grid);box.classList.toggle('admin-mode',Boolean(token));
 if(!filtered.length){const empty=el('div','empty'),symbol=el('div','empty-symbol');symbol.innerHTML=icon('folder');empty.append(symbol,el('h3','',loaded?(search?'Không tìm thấy tài liệu':'Chưa có tài liệu'):'Không thể tải thư viện'),el('p','',loaded?(search?'Hãy thử một từ khóa khác.':'Tài liệu sẽ xuất hiện ở đây khi quản trị viên tải lên.'):'Kiểm tra kết nối hoặc cấu hình GitHub Pages.'));box.append(empty);return;}
 const head=el('div','table-head');['Tên tài liệu','Dung lượng','Ngày tải lên','Thao tác'].forEach(x=>head.append(el('span','',x)));box.append(head);
 for(const f of filtered){
  const row=el('article','file-row'),name=el('div','file-name'),type=el('div','file-icon '+group(f.name));type.innerHTML=icon(group(f.name)==='image'?'image':'file');type.append(el('span','',ext(f.name).toUpperCase()));
  const text=el('div');const title=el('strong','',f.name);title.title=f.name;text.append(title,el('small','',ext(f.name).toUpperCase()+' · '+formatSize(f.size)));name.append(type,text);
  const actions=el('div','actions');actions.append(action('share','Chia sẻ '+f.name,()=>openShare(f)),anchorDownload(f));
  if(token){
   const remove=action('trash','Xóa '+f.name,()=>deleteFile(f));
   remove.classList.add('delete-btn');
   remove.disabled=busy;
   actions.append(remove);
  }
  row.append(name,el('span','file-meta',formatSize(f.size)),el('span','file-meta',formatDate(f.created)),actions);box.append(row);
 }
}
function openShare(f){selected=f;$('share-name').textContent=f.name;$('share-url').value=shareUrl(f);$('direct-url').value=rawUrl(f);$('download-share').href=sameOrigin(f);$('download-share').download=f.name;if(!$('share-dialog').open)$('share-dialog').showModal();}
$('download-share').addEventListener('click',e=>{e.preventDefault();if(selected)download(selected);});
async function copy(id){const input=$(id);try{await navigator.clipboard.writeText(input.value);toast('Đã sao chép liên kết.');}catch{input.select();toast('Đã chọn liên kết, nhấn Ctrl+C để sao chép.');}}
$('copy-btn').onclick=()=>copy('share-url');$('copy-direct').onclick=()=>copy('direct-url');
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>{category=b.dataset.filter;document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x===b));render();});
$('search').oninput=render;$('sort').onchange=render;
function view(v){grid=v;$('list-btn').classList.toggle('selected',!v);$('grid-btn').classList.toggle('selected',v);$('list-btn').setAttribute('aria-pressed',String(!v));$('grid-btn').setAttribute('aria-pressed',String(v));render();}
$('grid-btn').onclick=()=>view(true);$('list-btn').onclick=()=>view(false);
function configured(){return config&&/^[a-z\d-]+$/i.test(config.owner)&&/^[a-z\d_.-]+$/i.test(config.repository)&&/^[a-z\d-]+$/i.test(config.admin)&&/^[a-z\d_.-]+$/i.test(config.branch);}
const repoPath=()=>'/repos/'+encodeURIComponent(config.owner)+'/'+encodeURIComponent(config.repository);
async function api(path,method='GET',body,auth=token){
 const headers={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(auth)headers.Authorization='Bearer '+auth;if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch('https://api.github.com'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 if(!r.ok){const code=r.status;const error=new Error(code===401?'Token không hợp lệ hoặc đã hết hạn.':code===403?'GitHub từ chối quyền truy cập hoặc đã đạt giới hạn API.':code===404?'Không tìm thấy repository, nhánh hoặc tài liệu.':code===409||code===422?'Xung đột cập nhật hoặc GitHub không chấp nhận yêu cầu. Kiểm tra rồi thử lại.':'GitHub trả về lỗi '+code+'.');error.status=code;
  if(code===401&&token&&auth===token){const record=activeVaultRecord;token='';activeVaultRecord=null;if(record)try{removeVault(record);}catch{}authUI();toast('Token không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.');}
  throw error;}
 return r.status===204?null:r.json();
}
// Only encrypted ciphertext, random salt and IV are stored in the browser.
const vaultIterations=600000;
function vaultKey(){
 const path=new URL(location.href).pathname.replace(/\/index\.html$/i,'/').replace(/\/+$/,'')+'/';
 return 'docvault:encrypted-pat:v1:'+JSON.stringify([path,config.owner.toLowerCase(),config.repository.toLowerCase(),config.branch,config.admin.toLowerCase()]);
}
function vaultAvailable(){
 try{return !!(globalThis.crypto?.subtle&&typeof localStorage!=='undefined'&&typeof localStorage.getItem==='function'&&typeof localStorage.setItem==='function'&&(localStorage.getItem(vaultKey()),true));}catch{return false;}
}
function savedVault(){try{return vaultAvailable()?localStorage.getItem(vaultKey()):null;}catch{return null;}}
function removeVault(expected){
 if(expected!==undefined&&localStorage.getItem(vaultKey())!==expected)return false;
 localStorage.removeItem(vaultKey());return true;
}
function bytesFrom64(value,length){
 if(typeof value!=='string'||value.length>8192)throw Error('Dữ liệu token đã lưu không hợp lệ.');
 const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
 if(length!==undefined&&bytes.length!==length)throw Error('Dữ liệu token đã lưu không hợp lệ.');
 return bytes;
}
async function deriveVaultKey(password,salt){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:vaultIterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealVault(candidate,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await deriveVaultKey(password,salt);
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(vaultKey())},key,new TextEncoder().encode(candidate));
 return JSON.stringify({version:1,salt:base64Bytes(salt),iv:base64Bytes(iv),ciphertext:base64Bytes(encrypted)});
}
async function openVault(record,password){
 try{
  if(typeof record!=='string'||record.length>12000)throw Error('bad record');
  const value=JSON.parse(record);
  if(value.version!==1)throw Error('unsupported');
  const salt=bytesFrom64(value.salt,16),iv=bytesFrom64(value.iv,12),ciphertext=bytesFrom64(value.ciphertext),key=await deriveVaultKey(password,salt);
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(vaultKey())},key,ciphertext);
  const candidate=new TextDecoder().decode(clear);
  if(!candidate||candidate.length>4096)throw Error('bad token');
  return candidate;
 }catch{throw Error('Mật khẩu mở khóa không đúng hoặc dữ liệu đã lưu bị hỏng. Bạn có thể dùng token khác hoặc xóa token đã lưu.');}
}
function updateRemember(){
 const enabled=loginMode==='token'&&$('remember-token').checked&&!$('remember-token').disabled;
 $('vault-create').hidden=!enabled;
 for(const id of ['vault-password','vault-confirm']){$(id).disabled=!enabled||authBusy;$(id).required=enabled;if(!enabled)$(id).value='';}
}
function setLoginMode(mode){
 const stored=savedVault(),available=vaultAvailable();
 loginMode=mode==='saved'&&stored?'saved':'token';
 const unlock=loginMode==='saved';
 $('login-intro').textContent=unlock?'Token đã được ghi nhớ trên trình duyệt này.':'Đăng nhập bằng token GitHub của tài khoản được cấp quyền tải lên.';
 $('login-token-panel').hidden=unlock;$('login-unlock-panel').hidden=!unlock;
 $('token').disabled=unlock;$('token').required=!unlock;$('token').value='';
 $('vault-unlock').disabled=!unlock;$('vault-unlock').required=unlock;$('vault-unlock').value='';
 $('remember-token').checked=false;$('remember-token').disabled=!available||unlock;
 $('remember-hint').textContent=available?(stored?'Chọn ghi nhớ để thay thế token đã lưu. Nếu không chọn, token cũ vẫn được giữ.':'Token chỉ giữ trong phiên nếu không chọn ghi nhớ. Chỉ lưu trên máy tính cá nhân.'):'Trình duyệt không hỗ trợ lưu token mã hóa. Bạn vẫn có thể đăng nhập bằng token cho phiên này.';
 $('login-submit').textContent=unlock?'Mở khóa và xác minh':'Xác minh quyền truy cập';
 $('login-use-token').hidden=!unlock;$('login-use-saved').hidden=unlock||!stored;$('login-forget').hidden=!stored;
 updateRemember();errorAt('login-error','');
}
function showLogin(forUpload=false){
 if(!configured()){toast('Cần cấu hình owner, repository và admin trong config.json.');return;}
 if(authBusy||$('login-dialog').open)return;
 uploadAfterLogin=forUpload;
 setLoginMode(savedVault()?'saved':'token');
 $('login-dialog').showModal();
}
function authUI(){$('admin-label').textContent=token?'Đăng xuất':'Quản trị viên';render();}
function authControls(locked){
 authBusy=locked;
 for(const id of ['login-submit','login-use-token','login-use-saved','login-forget'])$(id).disabled=locked;
 $('token').disabled=locked||loginMode!=='token';$('vault-unlock').disabled=locked||loginMode!=='saved';
 $('remember-token').disabled=locked||loginMode!=='token'||!vaultAvailable();
 // Preserve entered passwords until the operation completes.
 const create=loginMode==='token'&&$('remember-token').checked;
 for(const id of ['vault-password','vault-confirm'])$(id).disabled=locked||!create;
}
$('remember-token').onchange=updateRemember;
$('login-use-token').onclick=()=>{if(!authBusy)setLoginMode('token');};
$('login-use-saved').onclick=()=>{if(!authBusy)setLoginMode('saved');};
$('login-forget').onclick=()=>{
 if(authBusy||!window.confirm('Xóa token đã ghi nhớ trên trình duyệt này? Bạn sẽ cần nhập lại token GitHub.'))return;
 try{removeVault();setLoginMode('token');toast('Đã xóa token đã ghi nhớ.');}catch{errorAt('login-error','Không thể xóa token đã lưu. Hãy kiểm tra quyền lưu dữ liệu của trình duyệt.');}
};
$('login-dialog').addEventListener('cancel',e=>{if(authBusy)e.preventDefault();});
$('login-dialog').addEventListener('close',()=>{for(const id of ['token','vault-password','vault-confirm','vault-unlock'])$(id).value='';uploadAfterLogin=false;});
$('admin-btn').onclick=()=>{if(token){if(busy)return;token='';activeVaultRecord=null;authUI();queue=[];toast(savedVault()?'Đã đăng xuất. Token mã hóa vẫn được ghi nhớ.':'Đã đăng xuất.');}else showLogin();};
$('upload-btn').onclick=()=>{if(busy)return;if(!token){showLogin(true);return;}openUpload();};
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();if(authBusy)return;
 const unlock=loginMode==='saved',record=unlock?savedVault():null,remember=!unlock&&$('remember-token').checked;
 let candidate=unlock?'':$('token').value.trim(),password=unlock?$('vault-unlock').value:$('vault-password').value;
 if(unlock&&(!record||!password)){errorAt('login-error','Không tìm thấy token đã lưu hoặc chưa nhập mật khẩu.');return;}
 if(!unlock&&!candidate)return;
 if(remember&&(password.length<12||!password.trim())){errorAt('login-error','Mật khẩu mở khóa cần tối thiểu 12 ký tự và không được chỉ chứa khoảng trắng.');return;}
 if(remember&&password!==$('vault-confirm').value){errorAt('login-error','Hai mật khẩu mở khóa không khớp.');return;}
 errorAt('login-error','');authControls(true);
 let completed=false,expired=false,warning='';
 try{
  if(unlock)candidate=await openVault(record,password);
  const user=await api('/user','GET',undefined,candidate);
  if(user.login.toLowerCase()!==config.admin.toLowerCase())throw Error('Tài khoản GitHub này không phải quản trị viên được chỉ định.');
  const repo=await api(repoPath(),'GET',undefined,candidate);
  if(repo.private||!repo.permissions?.push)throw Error('Cần repository public và token có quyền ghi (Contents: Read and write).');
  activeVaultRecord=unlock?record:null;
  if(remember){
   try{const sealed=await sealVault(candidate,password);localStorage.setItem(vaultKey(),sealed);activeVaultRecord=sealed;}
   catch{warning=' Không thể lưu token mã hóa; bạn vẫn đăng nhập được cho phiên này.';}
  }
  token=candidate;completed=true;authUI();
  const next=uploadAfterLogin;uploadAfterLogin=false;
  $('login-dialog').close();toast(warning?'Đã xác minh tài khoản.'+warning:'Đã xác minh tài khoản '+user.login+'.'+(remember?' Đã ghi nhớ token mã hóa.':''));
  if(next)openUpload();
 }catch(e){
  if(unlock&&e.status===401){
   try{removeVault(record);expired=true;}catch{}
  }
  if(expired){setLoginMode('token');errorAt('login-error','Token đã lưu không hợp lệ hoặc đã hết hạn. Hãy nhập token mới.');}
  else errorAt('login-error',e.message);
 }finally{
  candidate='';password='';$('token').value='';$('vault-unlock').value='';
  if(completed||expired){$('vault-password').value='';$('vault-confirm').value='';}
  authControls(false);
 }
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
  const tree=[], additions=[];
  for(let i=0;i<queue.length;i++){
   const f=queue[i],id=crypto.randomUUID(),path='data/files/'+id+'.'+ext(f.name);
   progress(10+Math.round(i/queue.length*70),'Đang tải '+(i+1)+'/'+queue.length+': '+f.name);
   const blob=await api(root+'/git/blobs','POST',{content:base64Bytes(await f.arrayBuffer()),encoding:'base64'});
   tree.push({path,mode:'100644',type:'blob',sha:blob.sha});
   additions.push({id,name:f.name,path,size:f.size,created:new Date().toISOString()});
  }
  const all=[...current,...additions];
  const manifest=await api(root+'/git/blobs','POST',{content:JSON.stringify({version:1,files:all},null,2)+'\n',encoding:'utf-8'});
  tree.push({path:'data/index.json',mode:'100644',type:'blob',sha:manifest.sha});
  progress(85,'Đang tạo commit…');
  const newTree=await api(root+'/git/trees','POST',{base_tree:commit.tree.sha,tree});
  const newCommit=await api(root+'/git/commits','POST',{message:'DocVault: thêm '+additions.length+' tài liệu',tree:newTree.sha,parents:[parent]});
  await api(root+'/git/refs/heads/'+branch,'PATCH',{sha:newCommit.sha,force:false});
  progress(100,'Đã lưu tất cả tài liệu lên GitHub.');
  files=all;loaded=true;queue=[];render();renderQueue();$('upload-dialog').close();toast('Đã tải lên thành công. GitHub Pages có thể mất vài phút để cập nhật.');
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
   files=current;loaded=true;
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
  files=remaining;loaded=true;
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
  if(configured()){$('storage-repo').textContent=config.owner+'/'+config.repository;$('repo-link').href='https://github.com/'+encodeURIComponent(config.owner)+'/'+encodeURIComponent(config.repository);}
  const index=await fetch('data/index.json',{cache:'no-store'});if(!index.ok)throw Error('Không đọc được danh mục tài liệu.');files=getFiles(await index.json());loaded=true;render();
  const id=new URLSearchParams(location.search).get('file');if(id){const found=files.find(f=>f.id===id);if(found)openShare(found);else setAlert('Tài liệu chưa có trong danh mục. Có thể GitHub Pages đang cập nhật hoặc liên kết đã hết hiệu lực.');}
 }catch(e){setAlert(e.message);render();}
}
init();
