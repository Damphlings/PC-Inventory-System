const $ = s => document.querySelector(s);
const LIMIT = 5; // years in service before replacement is recommended
let PCS = [], DEPTS = [];

const api = async (a, d, qs = '') => {
  const r = await fetch('api.php?action=' + a + qs, d ? { method: 'POST', body: JSON.stringify(d) } : {});
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j;
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const due = p => p.status === 'active' && p.age > LIMIT;
const ageTxt = a => { const y = Math.floor(a), m = Math.floor((a - y) * 12); return `${y}y ${m}m`; };
const STATUS = { active: ['In service', 'o'], pulled_out: ['Pulled out', 'w'], disposed: ['Disposed', ''] };
const CONDS = ['', 'Good', 'Fair', 'Poor', 'Defective'];

async function load() {
  const j = await api('list');
  PCS = j.pcs; DEPTS = j.departments;
  const opts = '<option value="">All departments</option>' + DEPTS.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
  [['#fd'], ['#rd']].forEach(([s]) => { const v = $(s).value; $(s).innerHTML = opts; $(s).value = v; });
  dashboard(); records(); depts(); report();
}

/* ---------- navigation ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  scrollTo(0, 0);
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('main section').forEach(s => s.hidden = s.id !== b.dataset.v);
});
['#fq', '#fd', '#fs'].forEach(s => $(s).oninput = records);
['#rd', '#rs'].forEach(s => $(s).oninput = report);

/* ---------- building cliparts ---------- */
const win = (x, y, c, r, gx, gy, w = 6, h = 7) => { let s = ''; for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) s += `<rect class="w" x="${x + j * gx}" y="${y + i * gy}" width="${w}" height="${h}" rx="1"/>`; return s; };
const BLD = [
  () => `<rect class="a" x="49" y="0" width="2" height="12"/><rect class="b" x="28" y="14" width="44" height="70"/><rect class="a" x="24" y="10" width="52" height="6"/>${win(34, 22, 3, 5, 13, 10)}<rect class="a" x="44" y="72" width="12" height="12"/>`,
  () => `<rect class="b" x="8" y="38" width="84" height="46"/><rect class="b" x="30" y="18" width="40" height="22"/><rect class="a" x="26" y="14" width="48" height="6"/>${win(14, 46, 5, 2, 16, 13)}${win(36, 25, 3, 1, 10, 0)}<rect class="a" x="44" y="68" width="12" height="16"/>`,
  () => `<path class="a" d="M50 8L8 34H92Z"/><circle class="w" cx="50" cy="25" r="5"/><rect class="b" x="12" y="34" width="76" height="6"/>${[0, 1, 2, 3, 4].map(i => `<rect class="b" x="${17 + i * 16}" y="42" width="8" height="34"/>`).join('')}<rect class="b" x="6" y="76" width="88" height="8"/>`,
  () => `<circle class="w" cx="82" cy="8" r="4"/><circle class="w" cx="91" cy="3" r="3"/><rect class="a" x="76" y="14" width="10" height="34"/><path class="b" d="M10 44V28L35 44V28L60 44V28L85 44Z"/><rect class="b" x="10" y="44" width="80" height="40"/>${win(16, 54, 4, 1, 19, 0, 12, 9)}<rect class="a" x="40" y="68" width="14" height="16"/>`,
  () => `<rect class="a" x="48" y="3" width="2" height="16"/><path class="w" d="M50 3h13v6H50z"/><path class="a" d="M8 38L50 18L92 38Z"/><rect class="b" x="14" y="36" width="72" height="48"/>${win(20, 44, 4, 2, 17, 13, 8, 7)}<rect class="a" x="44" y="66" width="12" height="18"/>`
];
const bldg = i => `<svg viewBox="0 0 100 90" role="img" aria-label="Building">${BLD[i % 5]()}<rect class="g" x="0" y="84" width="100" height="6"/></svg>`;
const skyline = () => `<svg viewBox="0 0 500 90" preserveAspectRatio="xMaxYMax meet" style="--b:#12306B;--w:#22D3EE;--a:#1F7BFF;--g:#22D3EE">${[2, 0, 3, 1, 4].map((b, i) => `<g transform="translate(${i * 100})">${BLD[b]()}</g>`).join('')}<rect class="g" width="500" height="6" y="84"/></svg>`;
const goDept = id => { $('#fd').value = id; $('#fq').value = ''; $('#fs').value = ''; records(); document.querySelector('nav [data-v=records]').click(); };

function deptCard(d, i, full) {
  const l = PCS.filter(p => p.department_id == d.id), a = l.filter(p => p.status === 'active'), n = a.filter(due).length;
  return `<div class="dept v${i % 3}"><div class="art" onclick="goDept(${d.id})" title="View PCs">${bldg(i)}${n ? `<span class="flag">${n} to replace</span>` : ''}</div>
    <div class="info"><h3>${esc(d.name)}</h3><p>${a.length} in service${l.length > a.length ? ` · ${l.length - a.length} retired` : ''}</p>
    <div class="meter" title="Each square is one PC">${a.slice(0, 40).map(p => `<i class="${due(p) ? 'r' : ''}"></i>`).join('')}</div>
    ${full ? `${icon('del', `delDept(${d.id})`, 'Delete department', 'danger')}` : ''}</div></div>`;
}

/* ---------- dashboard ---------- */
function dashboard() {
  const act = PCS.filter(p => p.status === 'active'), dueList = act.filter(due).sort((a, b) => b.age - a.age);
  const avg = act.length ? act.reduce((s, p) => s + p.age, 0) / act.length : 0;
  const cnt = s => PCS.filter(p => p.status === s).length, po = cnt('pulled_out'), dp = cnt('disposed'), tot = PCS.length;
  const stat = (n, l, c) => `<div class="stat ${c}"><b>${n}</b>${l}</div>`;
  const a1 = tot ? act.length / tot * 360 : 0, a2 = a1 + (tot ? po / tot * 360 : 0);
  const donut = tot ? `conic-gradient(#1F7BFF 0 ${a1}deg,#22D3EE ${a1}deg ${a2}deg,#3B4F7A ${a2}deg 360deg)` : '#16213B';
  const buckets = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 99]];
  const bc = buckets.map(([a, b]) => act.filter(p => p.age >= a && p.age < b).length), mx = Math.max(1, ...bc);
  $('#dashboard').innerHTML = `
    <div class="hero"><div><h2>PCs in service across ${DEPTS.length} department${DEPTS.length === 1 ? '' : 's'}</h2>
      <div class="big">${act.length}</div>
      <p>${dueList.length ? `<b>${dueList.length}</b> past ${LIMIT} years and recommended for replacement.` : `None has passed ${LIMIT} years in service.`}</p></div>
      <div class="sky">${skyline()}</div></div>
    <div class="stats">
      ${stat(dueList.length, 'Recommended for replacement', 's-gold')}
      ${stat(act.length ? ageTxt(avg) : '–', 'Average time in service', 's-white')}
      ${stat(po, 'Pulled out', 's-pale')}
      ${stat(dp, 'Disposed', 's-navy')}
    </div>
    <div class="two" style="margin-top:16px">
      <div class="panel"><div class="donut-row"><div class="donut" style="background:${donut}"><span><b>${tot}</b>PCs on record</span></div>
        <ul class="legend"><li><i style="background:#1F7BFF"></i>In service: ${act.length}</li><li><i style="background:#22D3EE"></i>Pulled out: ${po}</li><li><i style="background:#3B4F7A"></i>Disposed: ${dp}</li></ul></div></div>
      <div class="panel"><div class="cols">${bc.map((v, i) => `<div class="col ${i === 5 ? 'over' : ''}"><em>${v}</em><i style="height:${v / mx * 100 * .78}%"></i>${i === 5 ? `Over ${LIMIT}` : `${buckets[i][0]}–${buckets[i][1]} yr`}</div>`).join('')}</div></div>
    </div>
    <h2>Departments</h2>
    ${DEPTS.length ? `<div class="dg">${DEPTS.map((d, i) => deptCard(d, i, false)).join('')}</div>` : '<div class="panel empty">Add your first department to see it here.</div>'}
    <h2>Recommended for replacement</h2>
    <div class="wrap">${dueList.length ? `<table class="stack"><tr><th>Asset tag</th><th>Department</th><th>User</th><th>Deployed</th><th>In service</th><th></th></tr>
      ${dueList.map(p => `<tr class="due"><td data-label="Asset tag"><div class="v"><b>${esc(p.asset_tag)}</b></div></td><td data-label="Department"><div class="v">${esc(p.department)}</div></td><td data-label="User"><div class="v">${esc(p.user_name) || '—'}</div></td><td data-label="Deployed"><div class="v">${p.date_deployed}</div></td><td data-label="In service"><div class="v">${ageTxt(p.age)}</div></td>
      <td class="act">${icon('status', `statusForm(${p.id})`, 'Pull out / dispose')}</td></tr>`).join('')}</table>`
      : '<div class="empty">No PC has passed five years in service.</div>'}</div>`;
}

/* ---------- records ---------- */
function life(p) {
  const pct = Math.min(100, p.age / LIMIT * 100), c = p.age > LIMIT ? 'r' : p.age > LIMIT - 1 ? 'w' : '';
  return `${ageTxt(p.age)}<div class="life ${c}"><i style="width:${pct}%"></i></div>`;
}
function filtered(q, d, s) {
  q = q.toLowerCase();
  return PCS.filter(p => (!d || p.department_id == d) && (!s || (s === 'due' ? due(p) : p.status === s)) &&
    (!q || [p.asset_tag, p.user_name, p.processor, p.department, p.monitor].join(' ').toLowerCase().includes(q)));
}
function records() {
  const l = filtered($('#fq').value, $('#fd').value, $('#fs').value);
  $('#tbl').innerHTML = l.length ? `<tr><th>Asset tag</th><th>Department / user</th><th>CPU</th><th>Deployed</th><th>Time in service</th><th>Status</th><th></th></tr>` +
    l.map(p => `<tr class="${due(p) ? 'due' : ''}"><td data-label="Asset tag"><div class="v"><b>${esc(p.asset_tag)}</b></div></td>
      <td data-label="Department"><div class="v">${esc(p.department)}<br><span class="muted">${esc(p.user_name)}</span></div></td>
      <td data-label="CPU"><div class="v">${esc(p.processor) || '—'}<br><span class="muted">${esc([p.ram, p.storage_type].filter(Boolean).join(' · '))}</span></div></td>
      <td data-label="Deployed"><div class="v">${p.date_deployed}</div></td><td data-label="In service"><div class="v">${life(p)}</div></td>
      <td data-label="Status"><div class="v"><span class="tag ${STATUS[p.status][1]}">${STATUS[p.status][0]}</span>${due(p) ? '<br><span class="tag r">Replace</span>' : ''}</div></td>
      <td class="act"><div class="acts">${icon('view', `viewPc(${p.id})`, 'View / print record')}${icon('edit', `pcForm(${p.id})`, 'Edit')}${icon('transfer', `transferForm(${p.id})`, 'Transfer department')}${icon('status', `statusForm(${p.id})`, 'Pull out / dispose')}${icon('history', `hist(${p.id})`, 'History')}${icon('del', `delPc(${p.id})`, 'Delete', 'danger')}</div></td></tr>`).join('')
    : '<tr><td class="empty">No PCs match. Use “Add PC” to record one.</td></tr>';
}

/* ---------- departments ---------- */
function depts() {
  $('#depts').innerHTML = `<div class="bar"><button class="pri" onclick="deptForm()">Add department</button></div>
    ${DEPTS.length ? `<div class="dg">${DEPTS.map((d, i) => deptCard(d, i, true)).join('')}</div>` : '<div class="panel empty">No departments yet. Add one before recording PCs.</div>'}`;
}

/* ---------- report ---------- */
function report() {
  const l = filtered('', $('#rd').value, $('#rs').value);
  $('#rsum').textContent = `Generated ${new Date().toLocaleDateString()} · ${l.length} PC(s) · ${l.filter(due).length} recommended for replacement`;
  const part = (d, c) => `${esc(d) || '—'}<br><span class="cd cd-${esc(c).toLowerCase()}">${esc(c) || '—'}</span>`;
  $('#rtbl').innerHTML = `<tr><th>Asset tag</th><th>Department</th><th>User</th><th>Monitor</th><th>Mouse</th><th>Keyboard</th><th>AVR</th><th>UPS</th><th>CPU</th><th>Deployed</th><th>In service</th><th>Status</th></tr>` +
    (l.map(p => `<tr><td>${esc(p.asset_tag)}</td><td>${esc(p.department)}</td><td>${esc(p.user_name)}</td>
      <td>${part(p.monitor, p.monitor_cond)}</td><td>${part(p.mouse, p.mouse_cond)}</td><td>${part(p.keyboard, p.keyboard_cond)}</td>
      <td>${part(p.avr, p.avr_cond)}</td><td>${part(p.ups, p.ups_cond)}</td>
      <td>${part([p.processor, p.ram, p.storage_type].filter(Boolean).join(', '), p.cpu_cond)}</td>
      <td>${p.date_deployed}</td><td>${ageTxt(p.age)}</td><td>${STATUS[p.status][0]}${due(p) ? '<br><b>Replace</b>' : ''}</td></tr>`).join('') || '<tr><td class="empty">No PCs match these filters.</td></tr>');
}
const exportCsv = () => location.href = `api.php?action=export&dept=${$('#rd').value}&status=${$('#rs').value}`;

/* ---------- dialogs ---------- */
function modal(title, body, onOk, ok = 'Save') {
  const d = $('#dlg');
  d.innerHTML = `<form><h3>${title}</h3>${body}<div class="end"><button type="button" onclick="dlg.close()">Cancel</button><button class="pri">${ok}</button></div></form>`;
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    try { await onOk(Object.fromEntries(new FormData(e.target))); d.close(); load(); } catch (x) { alert(x.message); }
  };
  d.showModal();
}
const deptSel = (v, name = 'department_id') => `<select name="${name}" required><option value="">Select…</option>${DEPTS.map(d => `<option value="${d.id}" ${d.id == v ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>`;
const condSel = (n, v) => `<select name="${n}">${CONDS.map(c => `<option ${c === v ? 'selected' : ''}>${c}</option>`).join('')}</select>`;

function pcForm(id) {
  if (!DEPTS.length) return alert('Add a department first.');
  const p = PCS.find(x => x.id == id) || { date_deployed: new Date().toISOString().slice(0, 10) };
  const part = (k, l) => `<label>${l} details<input name="${k}" value="${esc(p[k])}"></label><label>${l} condition${condSel(k + '_cond', p[k + '_cond'])}</label>`;
  modal(id ? 'Edit PC' : 'Add PC', `<div class="fg"><input type="hidden" name="id" value="${id || ''}">
    <label>Asset tag / PC no.<input name="asset_tag" value="${esc(p.asset_tag)}" required></label>
    <label>Department${deptSel(p.department_id)}</label>
    <label>Current user<input name="user_name" value="${esc(p.user_name)}"></label>
    <label>Date deployed<input type="date" name="date_deployed" value="${p.date_deployed}" required></label>
    <div class="sub">Peripherals</div>${part('monitor', 'Monitor')}${part('mouse', 'Mouse')}${part('keyboard', 'Keyboard')}${part('avr', 'AVR')}${part('ups', 'UPS')}
    <div class="sub">CPU</div>
    <label>Processor<input name="processor" value="${esc(p.processor)}"></label><label>RAM and storage size<input name="ram" value="${esc(p.ram)}"></label>
    <label>Storage type<select name="storage_type">${['', 'SSD', 'HDD', 'SSD + HDD'].map(c => `<option ${c === p.storage_type ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label>CPU condition${condSel('cpu_cond', p.cpu_cond)}</label>
    <label class="full">Other details<input name="other_details" value="${esc(p.other_details)}"></label></div>`, d => api('save_pc', d));
}
function transferForm(id) {
  const p = PCS.find(x => x.id == id);
  modal(`Transfer ${esc(p.asset_tag)}`, `<div class="fg"><label>From<input value="${esc(p.department)}" disabled></label>
    <label>To department${deptSel('')}</label><label class="full">New user<input name="user_name" value="${esc(p.user_name)}"></label></div>`,
    d => api('transfer', { ...d, id }), 'Transfer');
}
function statusForm(id) {
  const p = PCS.find(x => x.id == id);
  modal(`Change status: ${esc(p.asset_tag)}`, `<div class="fg"><label>Status<select name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === p.status ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <label>Date<input type="date" name="status_date" value="${new Date().toISOString().slice(0, 10)}"></label>
    <label class="full">Remarks<textarea name="remarks" rows="2">${esc(p.remarks)}</textarea></label></div>`, d => api('set_status', { ...d, id }));
}
const deptForm = () => modal('Add department', '<label>Department name<input name="name" required style="width:100%"></label>', d => api('add_dept', d));
/* ---------- icons ---------- */
const IC = {
  view: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  transfer: '<path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/>',
  status: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 11-12.8 0"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  del: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>'
};
const icon = (k, fn, tip, cls = '') => `<button class="ic ${cls}" onclick="${fn}" title="${tip}" aria-label="${tip}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg></button>`;

/* ---------- read-only receipt view ---------- */
const barcode = t => {
  let x = 0, i = 0, s = '';
  [...(t || 'PC')].forEach(ch => { for (const bit of ch.charCodeAt(0).toString(2).padStart(8, '0')) { const w = bit === '1' ? 3 : 1.5; if (i++ % 2 === 0) s += `<rect x="${x}" width="${w}" height="30"/>`; x += w; } });
  return `<svg viewBox="0 0 ${x} 30" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
};
function viewPc(id) {
  const p = PCS.find(x => x.id == id), d = $('#dlg'), st = p.storage_type || '';
  const row = (l, v, c) => `<div class="rr"><b>${l}</b><span>${esc(v) || '—'}</span><em>${esc(c) || '—'}</em></div>`;
  const kv = (l, v) => `<div class="kv"><span>${l}</span><b>${v || '—'}</b></div>`;
  const box = (a, b) => (a || b ? '☒' : '☐');
  d.innerHTML = `<div class="rwrap"><article class="receipt">
    <h3>PC INVENTORY RECORD</h3><p class="c">Asset No. <b>${esc(p.asset_tag)}</b></p><div class="bc">${barcode(p.asset_tag)}</div><hr>
    ${kv('Department', esc(p.department))}${kv('Current user', esc(p.user_name))}${kv('Date deployed', p.date_deployed)}${kv('Time in service', ageTxt(p.age))}
    <hr><div class="rr head"><b>UNIT PART</b><span>DETAILS</span><em>COND.</em></div>
    ${row('Monitor', p.monitor, p.monitor_cond)}${row('Mouse', p.mouse, p.mouse_cond)}${row('Keyboard', p.keyboard, p.keyboard_cond)}
    ${row(box(p.avr, p.avr_cond) + ' AVR', p.avr, p.avr_cond)}${row(box(p.ups, p.ups_cond) + ' UPS', p.ups, p.ups_cond)}
    <hr><div class="rr head"><b>CPU</b><span></span><em>COND.</em></div>
    <div class="rr"><b>Processor</b><span>${esc(p.processor) || '—'}</span><em>${esc(p.cpu_cond) || '—'}</em></div>
    ${kv('RAM and storage', esc(p.ram))}
    <div class="kv"><span>Storage type</span><b>${st.includes('SSD') ? '☒' : '☐'} SSD &nbsp; ${st.includes('HDD') ? '☒' : '☐'} HDD</b></div>
    ${kv('Other details', esc(p.other_details))}
    <hr>${kv('Status', STATUS[p.status][0].toUpperCase() + (p.status !== 'active' && p.status_date ? ' (' + p.status_date + ')' : ''))}
    ${p.remarks ? kv('Remarks', esc(p.remarks)) : ''}
    ${due(p) ? '<div class="repl">RECOMMENDED FOR REPLACEMENT<br>Over 5 years in service</div>' : ''}
    <hr><p class="c small">Checked by: <b>IT Department</b><br>Printed ${new Date().toLocaleString()}</p>
  </article></div>
  <div class="end no-print"><button onclick="dlg.close()">Close</button><button class="pri" onclick="printReceipt()">Print</button></div>`;
  d.showModal();
}
function printReceipt() { document.body.classList.add('pr'); print(); document.body.classList.remove('pr'); }

async function hist(id) {
  const h = await api('history', null, '&id=' + id);
  alert(h.map(x => `${x.created_at}  ${x.action}${x.detail ? ' – ' + x.detail : ''}`).join('\n') || 'No history.');
}
async function delPc(id) {
  if (confirm('Delete this PC record permanently? To keep it for reports, use Status → Disposed instead.')) { await api('delete_pc', { id }); load(); }
}
async function delDept(id) {
  if (confirm('Delete this department?')) try { await api('delete_dept', { id }); load(); } catch (e) { alert(e.message); }
}
load();