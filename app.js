'use strict';
const KINDS = ['Bosses', 'Dark Orders', 'Great Knights', 'Undead', 'Gloamkin', 'Giantkin', 'Goblins & orcs', 'Dragons', 'Menagerie', 'Wonders', 'Gentle Colossi', 'Peaceful Wilds', 'Wild beasts', 'Great Reach', 'Isle of Ymir', 'Seas & waters', 'Sea of Takkar'];
const $ = id => document.getElementById(id), MOBS = window.MOBS, byId = new Map(MOBS.map(m => [m.id, m]));
let kind = '', open = null;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = v => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const PLAYER_HP = 100, BLOW = 5, PER_PLAYER = 0.85;   // RpgCombat.SCALE and RpgBossHealth.PER_PLAYER in the mod

const USED = m => m.used ? 'Used in the game' : 'Not used in the game yet', dot = (m, hide) => `<span class="dot ${m.used ? 'used' : 'unused'}" ${hide ? 'aria-hidden="true"' : `role="img" aria-label="${USED(m)}" title="${USED(m)}"`}></span>`;

function card(m) {
	return `<button class="card" id="card-${m.id}" data-id="${m.id}" aria-expanded="false"><img src="images/${m.id}.png" alt="" loading="lazy"><span class="name">${esc(m.name)}</span><span class="sub">${m.level ? 'Level ' + m.level : esc(m.group)}</span>${dot(m)}</button>`;
}

function detail(m) {
	const stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, hits = m.damage > 0 ? Math.ceil(PLAYER_HP / (m.damage * BLOW) - 1e-9) : 0;
	const moves = m.moves && m.moves.length ? `<table><caption>Attacks</caption><tr><th>Move</th><th class="n">Hits</th><th class="n">Damage per hit</th></tr>${m.moves.map(a => `<tr><td>${esc(a.name)}</td><td class="n">${a.hits}</td><td class="n">${a.min === a.max ? num(a.max) : num(a.min) + '–' + num(a.max)}</td></tr>`).join('')}</table>` : '';
	const team = m.boss ? `<table><caption>Health by team size</caption><tr><th>Players nearby</th><th class="n">Health</th></tr>${[1, 2, 3, 4, 5].map(n => `<tr><td>${n}</td><td class="n">${num(m.health * (1 + PER_PLAYER * (n - 1)))}</td></tr>`).join('')}</table>` : '';
	return `<img src="images/${m.id}.png" alt="${esc(m.name)}"><div>
		<h3 tabindex="-1">${esc(m.name)}</h3>
		<p class="tags"><span class="${m.temper}">${m.temper}</span>, ${esc(m.group)}${m.boss && m.group !== 'Bosses' ? ', boss' : ''}</p>
		<dl class="stats">${stat('Level', m.level || '–')}${stat('Health', num(m.health))}${stat('Damage', m.damage ? num(m.damage) : 'None')}${stat('Armor', num(m.armor))}${stat('Speed', m.speed)}${m.height ? stat('Size (w × h)', `${num(m.width)} × ${num(m.height)}`) : ''}</dl>
		<p>${esc(m.lore)}</p>
		${hits ? `<p><b>Against a new player:</b> a basic hit takes about ${num(m.damage * BLOW)} of 100 health before armor, so ${hits === 1 ? 'one hit kills' : hits + ' hits kill'}.</p>` : ''}
		<p><b>In the game:</b> ${dot(m, true)} ${USED(m)}</p>
		<p><b>Region:</b> ${esc(m.region || 'None yet')}</p>
		<p><b>Where it lives:</b> ${m.lives ? esc(m.lives) : 'Does not spawn in the wild yet; use its spawn egg.'}</p>
		${m.museum ? `<p><b>On display:</b> RPG Museum, ${esc(m.museum)}.</p>` : ''}
		<div class="tables">${moves}${team}</div>
	</div><button class="close" aria-label="Close">×</button>`;
}

function close(focus) {
	if (!open) return;
	const c = $('card-' + open); document.querySelector('.detail')?.remove(); if (c) { c.setAttribute('aria-expanded', 'false'); if (focus) c.focus(); }
	open = null; history.replaceState(null, '', location.pathname + location.search);
}

function show(id) {
	const again = open === id; close(again); if (again) return;
	const c = $('card-' + id); if (!c) return;
	open = id; c.setAttribute('aria-expanded', 'true');
	const d = document.createElement('section'); d.className = 'detail'; d.innerHTML = detail(byId.get(id)); c.after(d);
	d.querySelector('h3').focus({ preventScroll: true }); d.scrollIntoView({ block: 'nearest' });
	history.replaceState(null, '', '#' + id);
}

function draw() {
	close(); const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean), temper = $('temper').value, sort = $('sort').value;
	const fits = m => (!kind || m.section === kind) && (!temper || m.temper === temper) && words.every(w => `${m.name} ${m.group} ${m.section} ${m.region || ''} ${m.lives || ''} ${m.lore}`.toLowerCase().includes(w));
	const found = MOBS.filter(fits), grid = l => `<div class="grid">${l.map(card).join('')}</div>`;
	$('count').textContent = found.length ? `${found.length} of ${MOBS.length} creatures` : 'No creature matches. Try a shorter search, or set type and temper back to all.';
	if (sort) { const key = sort.replace('-', ''), way = sort[0] === '-' ? -1 : 1; found.sort((a, b) => (key === 'name' ? 0 : way * (a[key] - b[key])) || a.name.localeCompare(b.name)); $('list').innerHTML = found.length ? grid(found) : ''; return; }
	$('list').innerHTML = KINDS.map(k => [k, found.filter(m => m.section === k)]).filter(([, l]) => l.length).map(([k, l]) => `<h2>${esc(k)}<small>${l.length}</small></h2>${grid(l)}`).join('');
}

$('kinds').innerHTML = ['', ...KINDS].map(k => `<button data-kind="${esc(k)}" aria-pressed="${!k}">${esc(k) || 'All'}</button>`).join('');
$('kinds').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pick(b.dataset.kind); });
$('type').innerHTML = ['', ...KINDS].map(k => `<option value="${esc(k)}">${esc(k) || 'All'}</option>`).join(''); $('type').value = '';   // the same choice as a dropdown, for narrow screens (style.css)
$('type').addEventListener('change', () => pick($('type').value));
function pick(k) { kind = k; $('type').value = k; for (const q of $('kinds').children) q.setAttribute('aria-pressed', q.dataset.kind === k); draw(); }
$('list').addEventListener('click', e => { if (e.target.closest('.close')) return close(true); const c = e.target.closest('.card'); if (c) show(c.dataset.id); });
$('search').addEventListener('input', draw); for (const id of ['temper', 'sort']) $(id).addEventListener('change', draw);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !$('qr').open) close(true); });
$('qr-open').addEventListener('click', () => $('qr').showModal());
$('qr').addEventListener('click', e => { if (e.target === $('qr') || e.target.closest('.close')) $('qr').close(); });   // the cross, or anywhere outside
// back to top: shown on narrow screens (style.css) once the list has been scrolled a screen down
const far = () => { $('top').hidden = scrollY < innerHeight; };
addEventListener('scroll', far, { passive: true }); far();
$('top').addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
const fromLink = () => { const id = location.hash.slice(1); if (byId.has(id) && open !== id) show(id); };
draw(); addEventListener('hashchange', fromLink); fromLink();
