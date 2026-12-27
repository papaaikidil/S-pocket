/** Halaman admin satu berkas, dilayani oleh worker. Token diketik di halaman dan hanya disimpan di memori. */
export const adminPage = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Admin Lisensi S-pocket</title>
<style>
*{box-sizing:border-box}body{font:16px system-ui,sans-serif;margin:0;background:#fff8f3;color:#2b2024}main{max-width:640px;margin:0 auto;padding:16px}
h1{font-size:22px;color:#8d4654;margin:8px 0 16px}.card{background:#fff;border:1px solid #f0dcd8;border-radius:16px;padding:14px;margin-bottom:14px}
input,select,button{font:inherit;padding:12px;border-radius:12px;border:1px solid #e3cfcb;width:100%;margin-top:8px;background:#fff}
button{background:#8d4654;color:#fff;border:0;font-weight:600}button.s{background:#f6e3df;color:#8d4654;width:auto;padding:8px 12px;margin:6px 6px 0 0;font-size:14px}
.code{font:600 15px ui-monospace,monospace;letter-spacing:.5px}.m{color:#8a7a7d;font-size:13px}.row{padding:12px 0;border-top:1px solid #f4e7e3}.row:first-child{border-top:0}
.tag{display:inline-block;font-size:12px;padding:2px 8px;border-radius:99px;background:#f6e3df;margin-left:6px}.bad{background:#c8435a;color:#fff}.err{color:#c8435a}
</style></head><body><main>
<h1>Admin Lisensi S-pocket</h1>
<div class="card" id="login"><b>Masuk</b><input id="tok" type="password" placeholder="Token admin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><label class="m"><input id="sh" type="checkbox" style="width:auto;margin:8px 6px 0 0"> Tampilkan ketikan</label><button id="go">Masuk</button><div class="err" id="lerr"></div></div>
<div id="app" hidden>
<div class="card"><b>Buat kode baru</b>
<select id="plan"><option value="monthly">Bulanan (30 hari)</option><option value="yearly">Tahunan (365 hari)</option><option value="lifetime">Seumur hidup</option></select>
<input id="em" type="email" placeholder="Email Gmail pembeli (kosongkan untuk kode biasa)" autocapitalize="off" autocorrect="off" spellcheck="false"><input id="note" placeholder="Catatan, mis. nama pembeli (opsional)" maxlength="120"><button id="mk">Buat Kode</button><div id="made" class="code"></div></div>
<div class="card"><b>Kunci publik untuk aplikasi</b><div class="m">Salin sekali ke pengaturan aplikasi.</div><button class="s" id="pk">Tampilkan</button><div id="pkv" class="m" style="word-break:break-all;margin-top:8px"></div></div>
<div class="card"><b>Daftar lisensi</b><div id="list"></div></div>
</div>
<script>
let T='';const $=i=>document.getElementById(i);
const api=async(p,o={})=>{const r=await fetch(p,{...o,headers:{Authorization:'Bearer '+T,'Content-Type':'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||'Gagal');return d};
const fmt=m=>m?new Date(m).toLocaleDateString('id-ID'):'-';
const PL={monthly:'Bulanan',yearly:'Tahunan',lifetime:'Seumur hidup'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load(){const d=await api('/admin/licenses');$('list').innerHTML=d.licenses.map(l=>'<div class="row"><div class="code">'+esc(l.code)+'<span class="tag'+(l.status==='revoked'?' bad':'')+'">'+(l.status==='revoked'?'dicabut':PL[l.plan])+'</span></div><div class="m">'+(l.email?esc(l.email)+' · ':'')+(l.device_name?'Perangkat: '+esc(l.device_name):'Belum diaktifkan')+' · sampai '+(l.activated_at?(l.expires_at?fmt(l.expires_at):'selamanya'):'-')+(l.note?' · '+esc(l.note):'')+'</div><div>'+
(l.status==='revoked'?'<button class="s" data-a="restore" data-c="'+l.code+'">Pulihkan</button>':'<button class="s" data-a="revoke" data-c="'+l.code+'">Cabut</button>')+
'<button class="s" data-a="reset-device" data-c="'+l.code+'">Reset perangkat</button><button class="s" data-a="extend" data-c="'+l.code+'">Perpanjang</button></div></div>').join('')||'<div class="m">Belum ada.</div>'}
$('sh').onchange=()=>{$('tok').type=$('sh').checked?'text':'password'};
$('go').onclick=async()=>{T=$('tok').value.trim();try{await load();$('login').hidden=true;$('app').hidden=false}catch(e){$('lerr').textContent=e.message}};
$('mk').onclick=async()=>{try{const d=await api('/admin/licenses',{method:'POST',body:JSON.stringify({plan:$('plan').value,count:1,note:$('note').value,email:$('em').value})});$('made').textContent=d.licenses[0].email?('Lisensi untuk '+d.licenses[0].email):d.licenses[0].code;$('note').value='';$('em').value='';await load()}catch(e){$('made').textContent=e.message}};
$('pk').onclick=async()=>{try{$('pkv').textContent=(await api('/admin/public-key')).publicKey}catch(e){$('pkv').textContent=e.message}};
$('list').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a,c=b.dataset.c;let body={};if(a==='extend'){const n=parseInt(prompt('Tambah berapa hari?','30'),10);if(!n)return;body={days:n}}else if(!confirm('Yakin: '+b.textContent+' untuk '+c+'?'))return;try{await api('/admin/licenses/'+c+'/'+a,{method:'POST',body:JSON.stringify(body)});await load()}catch(x){alert(x.message)}};
</script></body></html>`
