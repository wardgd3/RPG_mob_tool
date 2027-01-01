// Rebuilds the glossary from the mod: data/mobs.js (stats and lore out of the Java source) and images/<id>.png (drawn from the models).
// Only ever reads the mod. Run after changing mobs:   node tools/build.js [id,id]   (ids: redraw just those pictures)
'use strict';
const fs = require('fs'), path = require('path'), { render } = require('./render.js');
const MOD = process.env.FIGHT_ARENA_MOD || 'C:/Users/wardg/FightArenaMod', ARCH = process.env.RPG_ARCHITECTURE || 'C:/Users/wardg/curseforge/minecraft/Instances/RPG/tools/architecture';
const OUT = path.join(__dirname, '..'), JAVA = MOD + '/src/main/java/com/wardg/fightarena/rpg/', RES = MOD + '/src/main/resources/', ASSETS = RES + 'assets/fight_arena/';
const M = require(MOD + '/tools/rpg_mobs/model.js'), RIG = require(MOD + '/tools/souls/rig.js'), { played } = require(MOD + '/tools/rpg_fiends/body.js'), { readPng, writePng } = require(MOD + '/tools/weapons_chest/lib.js');

// ---- reading Java: comments out, then calls split into their arguments
const strip = s => s.replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, m => m[0] === '"' ? m : ' '), java = f => strip(fs.readFileSync(JAVA + f, 'utf8'));
function args(s, i) { const out = []; let d = 0, cur = ''; for (; i < s.length; i++) { const c = s[i]; if (c === '"') { const e = /"(?:\\.|[^"\\])*"/y; e.lastIndex = i; const m = e.exec(s)[0]; cur += m; i += m.length - 1; continue; }
	if ('([{'.includes(c)) { if (d++) cur += c; continue; } if (')]}'.includes(c)) { if (!--d) { out.push(cur.trim()); return out; } cur += c; continue; } if (c === ',' && d === 1) { out.push(cur.trim()); cur = ''; } else cur += c; } throw new Error('unclosed call'); }
const val = a => a[0] === '"' ? JSON.parse(a) : /^-?[\d.]+[FfDdL]?$/.test(a) ? parseFloat(a) : a === 'true' ? true : a === 'false' ? false : a === 'null' ? null : a.split('.').pop();
const constants = s => { const out = [], re = /(?:^|[,{;])\s*([A-Z][A-Z0-9_]*)\s*\(\s*"/g, body = s.slice(s.indexOf('enum ')); let m; while ((m = re.exec(body))) { const at = body.indexOf('(', m.index); out.push(args(body, at).map(val)); } return out; };

// ---- the balance, as RpgBalance has it
const jr = v => Math.floor(v + 0.5), dmg = l => jr((1 + 0.17 * l) * 10) / 10, hp = (l, h, d) => Math.max(4, jr(h * (d > 0 ? Math.min(1, dmg(l) / d) : 0.45))), arm = (l, a) => Math.min(a, jr(l * 0.3));
const title = id => { const s = id.replace(/_/g, ' '); return s[0].toUpperCase() + s.slice(1); }, MOBS = new Map(), add = o => { if (!MOBS.has(o.id)) MOBS.set(o.id, o); };

const SOULS = java('souls/SoulsKind.java'); { const m = /double damage\(\)\s*\{([^}]*)\}/.exec(SOULS)[1]; if (!/undead\(\) \? 0\.85 : 1\).*DROWNED_ADMIRAL \? 0\.7 : 1/.test(m)) throw new Error('SoulsKind.damage() has changed: bring build.js up to date'); }
const PEACEFUL = new Set(); { const m = /boolean peaceful\(\)\s*\{\s*return ordinal\(\) >= (\w+)\.ordinal\(\) && ordinal\(\) <= (\w+)\.ordinal\(\);/.exec(SOULS), ids = constants(SOULS).map(a => a[0]), [a, b] = m ? [m[1], m[2]].map(q => ids.indexOf(q.toLowerCase())) : [-1, -1]; if (a < 0 || b < a) throw new Error('SoulsKind.peaceful() has changed: bring build.js up to date'); ids.slice(a, b + 1).forEach(q => PEACEFUL.add(q)); }
for (const [id, name, level, health, armor, speed, width, height, , , , boss] of constants(SOULS)) { const undead = /^undead_/.test(id);
	const calm = PEACEFUL.has(id); add({ id, name, level, health, armor, speed, damage: calm ? 0 : dmg(level) * (undead ? 0.85 : 1) * (id === 'drowned_admiral' ? 0.7 : 1), width, height, boss: !!boss, temper: calm ? 'Harmless' : 'Hostile', souls: true }); }
for (let a of constants(java('beasts/BeastKind.java'))) { if (typeof a[1] === 'number') a = [a[0], a[0], ...a.slice(1)]; const [id, model, level, h, d, ar, speed, aggressive, , , width, height] = a; if (id === 'summoned_crab') continue; const weak = id === 'undead_hound' ? 0.85 : 1, f = d > 0;
	add({ id, model, name: title(id), level, health: weak * (f ? hp(level, h, d) : h), damage: weak * (f ? dmg(level) : d), armor: f ? arm(level, ar) : ar, speed, width, height, temper: aggressive ? 'Hostile' : f ? 'Neutral' : 'Harmless' }); }
for (const a of constants(java('beasts/SeaKind.java'))) { const [id, level, h, d, ar, speed, temper] = a, t = a.length > 10; add({ id, name: title(id), level, health: hp(level, h, d), damage: d > 0 ? dmg(level) : 0, armor: arm(level, ar), speed, width: t ? a[8] : a[9], height: t ? a[9] : a[8], temper: temper === 'HUNTS' ? 'Hostile' : d > 0 ? 'Neutral' : 'Harmless' }); }
// those with a class of their own: its constants worked out as they are written
function own(file, pre = '') { const s = java(file), C = {}; for (const m of s.matchAll(/static final (?:int|double|float) ([^;]+);/g)) for (const q of m[1].matchAll(/([A-Z_]+) = ((?:\([^()]*\)|[^,()]|\((?:[^()]|\([^()]*\))*\))+)/g)) C[q[1]] = q[2].replace(/\((?:int|double|float)\)/g, '').replace(/(\d)[FfDd]\b/g, '$1');
	const ev = k => { if (!(k in C)) throw new Error(file + ': no ' + k); return Function('RpgBalance', 'Math', ...Object.keys(C).filter(x => new RegExp('\\b' + x + '\\b').test(C[k]) && x !== k), 'return ' + C[k])({ dmg, hp, armor: arm }, { round: jr }, ...Object.keys(C).filter(x => new RegExp('\\b' + x + '\\b').test(C[k]) && x !== k).map(ev)); };
	return { level: ev(C[pre + 'LEVEL'] ? pre + 'LEVEL' : 'COMBAT_LEVEL'), health: ev(pre + 'HEALTH'), damage: ev(pre + 'DAMAGE'), armor: ev(pre + 'ARMOR'), speed: ev(pre + 'SPEED') }; }
const OGRE = own('OgreEntity.java');
for (const [id, name, o] of [['yeti', 'Yeti', own('beasts/YetiEntity.java')], ['ice_spider', 'Ice spider', own('beasts/IceSpiderEntity.java')], ['giant_ice_spider', 'Giant ice spider', own('beasts/IceSpiderEntity.java', 'GIANT_')], ['wandering_spider', 'Wandering spider', own('beasts/IceSpiderEntity.java', 'WANDERING_')],
	['ent', 'Ent', own('beasts/EntEntity.java')], ['yellow_jacket', 'Yellow jacket', own('beasts/YellowJacketEntity.java')], ['colossal_leviathan', 'Colossal Leviathan', own('beasts/LeviathanEntity.java')], ['ogre', 'The Ogre', OGRE]]) add({ id, name, ...o, temper: 'Hostile' });
Object.assign(MOBS.get('giant_red_salamander'), { name: 'Giant Red Salamander', health: OGRE.health, damage: OGRE.damage, armor: OGRE.armor });
for (const id of ['ogre', 'giant_red_salamander', 'black_dragon', 'skeletal_tyrant']) MOBS.get(id).boss = true;   // RpgBossHealth.boss
add({ id: 'destrier', name: 'Destrier', level: 0, health: 60, speed: 0.3, damage: 0, armor: 0, temper: 'Harmless' });

// ---- the in-game glossary's words
const INFO = new Map(), stats = java('beasts/RpgMobStats.java'), info = a => INFO.set(a[0], { group: a[1], lines: a.slice(2) });
info(['goblin']); for (const g of ['goblin', 'goblin_archer', 'goblin_shaman', 'orc', 'orc_berserker', 'orc_warlord', 'giant']) info([g, 'Goblins, orcs and giants', 'Lives: roaming bands in the wilds.', 'Wild bands are switched off for now.']);
for (const m of stats.matchAll(/\binfo\(\s*"/g)) info(args(stats, m.index + 4).map(val));
for (const f of ['YmirFauna', 'ReachFauna']) { const s = java(`beasts/${f}.java`), at = s.indexOf('{', s.indexOf('GLOSSARY =')); for (const row of args(s, at)) if (row) info(args(row, 0).map(val)); }

// ---- where each stands in the world RPG Museum: its own record of who is in which room, and the rooms' names out of RpgMuseum.java
const WORLD = process.env.RPG_MUSEUM || path.join(ARCH, '../../saves/RPG Museum'), PLACE = new Map(), rooms = require(ARCH + '/nbt.js').readGz(WORLD + '/data/fight_arena_museum.dat').root.v.data.v.rooms.v;
const ROOM = args(java('RpgMuseum.java').replace(/^[\s\S]*?String\[\]\[\] NAMES =/, ''), 1).map(f => args(f, 0).map(val));
for (const k in rooms) for (const e of rooms[k].v.items) { const id = (e.v || e).id.v.replace('fight_arena:', ''), f = Math.floor(k / 9), r = k % 9; if (!PLACE.has(id)) PLACE.set(id, { floor: f + 1, room: r + 1, name: ROOM[f][r] }); }

// ---- who is in: every creature, the undead, the Dark Orders and the museum's great knights; not the cities' knights, nor their people, nor the Hollowed (kept out of RPG Museum too)
const SECTION = { 'Bosses': 'Bosses', 'Menagerie': 'Menagerie', 'Gloamkin': 'Gloamkin', 'Giantkin': 'Giantkin', 'Dark Orders': 'Dark Orders', 'Goblins, orcs and giants': 'Goblins & orcs', 'Dragons': 'Dragons', 'Isle of Ymir': 'Isle of Ymir', 'Great Reach': 'Great Reach',
	'Wonders': 'Wonders', 'Wildlife': 'Peaceful Wilds', 'Colossi': 'Gentle Colossi', 'Great Knights': 'Great Knights', 'Sea of Takkar': 'Sea of Takkar', 'Sea': 'Seas & waters', 'Water': 'Seas & waters', 'Cave water': 'Seas & waters', 'Black water under Grimspire': 'Seas & waters' };
// whether the game has it anywhere but the museum, and the regions it lives in: both read out of its "Lives" note
const PLACES = ['Sea of Takkar', 'Takkar', 'Solaris', 'Isle of Ymir', 'Heart of Ymir', 'Bluevein Deep', 'Great Reach', 'Brackenwood', 'Heart of Reiner', 'Northern Wasteland', 'Frozen Sea', 'Salt Marshes', 'Dwellerdun', 'Grimspire', 'Bay of Skulls', 'Grimscar Isle', 'Northern and Southern Oceans', 'Southern Ocean'];
const LANDS = [['Oceans', /oceans?\b|\bseas\b/i], ['Beaches', /beach/i], ['Rivers', /rivers?\b/i], ['Swamps', /swamp|marsh|mangrove/i], ['Deserts', /desert|dry lands?/i], ['Badlands', /badlands/i], ['Savannas', /savanna/i], ['Jungles', /jungle/i], ['Cherry groves', /cherry/i], ['Forests', /forest|wood|taiga/i], ['Plains', /plains|fields|grassland|open ground/i], ['Mountains', /mountain|hills/i], ['Caves', /\bcaves?\b|underground/i]];
const REGION = { moose: 'Snowy lands outside the Northern Wasteland', saltwater_crocodile: 'Desert coasts', giant_desert_scorpion: 'Takkar, Solaris, Deserts', goliath_beetle: 'Takkar, Savannas, Jungles', ogre: 'Great Reach', duskwing: 'Great Reach, Heart of Reiner, Caves', sawshark: 'Northern and Southern Oceans', destrier: 'Eastwatch to the Front' };   // (whose notes do not say it in so many words)
const used = m => !!m.lives && !/not wild|switched off/i.test(m.lives + ' ' + m.lore);
function region(m) { if (REGION[m.id]) return REGION[m.id]; const any = PLACES.join('|'), on = new Set(); let s = m.lives.replace(/, the landlocked sea in the desert continent Takkar/g, '').replace(/\((?:not|forests)[^)]*\)|,? but not [^.;]*|, off the Frozen Sea/g, '').replace(/(?<!Northern )\bWasteland/g, 'Northern Wasteland');
	const lead = new RegExp('^(?:The )?(?:' + any + ')\\b').test(s); for (const p of PLACES) if (new RegExp('(?<!Sea of )\\b' + p).test(s)) on.add(p);
	s = s.replace(new RegExp('(?:' + any + ")'s [^,;.]*", 'g'), '').replace(new RegExp('[^,;.]*\\b(?:of|in|under|across) (?:the )?(?:' + any + ')', 'g'), '').replace(new RegExp(any, 'g'), '');   // the woods of a region are that region's, not woods anywhere
	if (!lead) for (const [n, re] of LANDS) if (re.test(s)) on.add(n); if (!on.size) console.warn('no region found for', m.id + ':', m.lives); return [...on].join(', '); }
const list = [], left = [];
for (const m of MOBS.values()) { const i = INFO.get(m.id), dead = /^undead_/.test(m.id), at = PLACE.get(m.id); if (i && i.group === 'Knights' && at && /Great Knights/.test(at.name)) i.group = 'Great Knights'; if (!i || i.group === 'Hollowed' || !i.group || i.group === 'Knights' && !dead && m.id !== 'destrier') { left.push(m.id + (i ? '' : ' (not in the in-game glossary)')); continue; }
	m.section = dead ? 'Undead' : SECTION[i.group] || 'Wild beasts'; m.group = dead ? 'Undead' : m.id === 'destrier' ? 'War-horse' : i.group; m.museum = at && `floor ${at.floor}, section ${at.room} (${at.name})`;
	const lives = i.lines.filter(l => /^Lives: /.test(l)).map(l => l.slice(7)).join(' '); m.lore = i.lines.filter(l => !/^Lives: /.test(l)).join(' ');
	m.lives = /^nowhere of itself/i.test(lives) ? '' : lives[0] ? lives[0].toUpperCase() + lives.slice(1) : ''; m.lives = m.lives.replace(/; (?:also )?from its egg, and on the .*$|; and in the barrow of the Hall.*$/, '.').replace(/ Also (?:in|on) [^.]*RPG (?:Architecture|Museum[^.]*)\./g, '');
	// (the in-game glossary says it spawns nowhere, but GrimStair has one in each of its groups)
	if (m.id === 'undead_greatsword' && !m.lives && /SoulsKind\.UNDEAD_GREATSWORD/.test(java('beasts/GrimStair.java'))) m.lives = 'Grimspire, along the stair up to the castle: one in each group of the dead that rises there, once a day.';
	if (m.temper === 'Neutral') m.temper = /hunts anyone|players on foot/i.test(m.lore) ? 'Hostile' : /territorial|turns on anyone|(?:be|you) until|(?:who)?ever comes within|within 2 blocks|\(4 blocks/i.test(m.lore) ? 'Territorial' : 'Neutral';
	m.used = used(m); m.region = m.used ? region(m) : ''; list.push(m); }
for (const id of INFO.keys()) if (!MOBS.has(id)) throw new Error('in the in-game glossary, no stats found: ' + id);
for (const id of PLACE.keys()) if (!MOBS.has(id) && id !== 'armour_figure') throw new Error('in the museum, not in the list: ' + id);

// ---- the blows of those whose moves are written out: each one's share of the damage, blow by blow
const MOVE = s => title(s.replace(/([a-z])([A-Z0-9])/g, '$1 $2')), soulsFile = id => RES + `data/fight_arena/souls/${id}.json`;
for (const m of list) { const J = m.souls && JSON.parse(fs.readFileSync(soulsFile(m.id))); if (!J) continue; m.J = J;
	m.moves = Object.entries(J.clips).filter(([n, c]) => c.hits && c.hits.some(h => h.dmg > 0)).map(([n, c]) => { const h = c.hits.filter(q => q.dmg > 0), ds = h.map(q => q.dmg * m.damage); return { name: MOVE(n), hits: h.length, min: +Math.min(...ds).toFixed(1), max: +Math.max(...ds).toFixed(1) }; }); }

// ---- pictures
const LOOKS = { skeletal_tyrant: 'skeletal_tyrannosaurus', giant_ice_spider: 'ice_spider', giant_red_salamander: 'giant_salamander', destrier: 'war_horse', coral: 'coral_staghorn_rose', sponge: 'sponge_barrel_red' };
const look = (looks, s) => { const out = {}; let i = 0; for (const [slot, os] of Object.entries(looks)) { let h = Math.imul(s ^ Math.imul(++i, 0x9E3779B9 | 0), 0x85EBCA6B | 0); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35 | 0); h ^= h >>> 16; let r = (h >>> 1) % Object.values(os).reduce((a, b) => a + b, 0); for (const [n, w] of Object.entries(os)) if ((r -= w) < 0) { out[slot] = n; break; } } return out; };   // as SoulsRig.look
const tint = p => p && fs.existsSync(p) ? readPng(p) : null, WORKER = process.env.GLOSSARY_WORKER, only = process.argv[2] && process.argv[2].split(','), TEX = ASSETS + 'textures/entity/mobs/'; fs.mkdirSync(OUT + '/images', { recursive: true }); fs.mkdirSync(OUT + '/data', { recursive: true });
function picture(m) {
	const pick = (...a) => a.find(f => f && fs.existsSync(f)), base = LOOKS[m.id] || m.id, mf = pick(ASSETS + `mobmodels/${m.id}.json`, ASSETS + `mobmodels/${base}.json`, m.model && ASSETS + `mobmodels/${m.model}.json`), framed = mf && JSON.parse(fs.readFileSync(mf)).frames, tf = pick(framed && TEX + m.id + '_0.png', framed && TEX + base + '_0.png', TEX + m.id + '.png', TEX + m.id + '_0.png', TEX + base + '.png', TEX + base + '_0.png', m.id === 'destrier' && ASSETS + 'textures/entity/horse/coat_bay.png');
	if (!mf || !tf) throw new Error('no model or texture for ' + m.id); const j = JSON.parse(fs.readFileSync(mf)); let parts = j.parts, pose = {};
	if (m.J && m.J.looks) { const on = look(m.J.looks, 1), go = l => l.filter(p => { const q = /^x_([a-z]+)_([a-z-]+)__/.exec(p.name); return !q || q[2].split('-').includes(on[q[1]]); }).map(p => ({ ...p, children: go(p.children) })); parts = go(parts); }
	if (m.J) pose = m.J.free ? played(m.J.idle.tr, 0.1, true) : RIG.solve(m.J.rig, RIG.fill(m.J.stance));
	const t = readPng(tf), density = (t.w || t.W) / j.tex[0]; if (!Number.isInteger(density)) throw new Error('texture size ' + m.id);
	const g = j.glow && tint(tf.replace(/(_\d)?\.png$/, '_glow$1.png')), r = render(M, parts, t.rgba || t.data, g && (g.rgba || g.data), j.tex[0], j.tex[1], /^(green|blue|red|black)_dragon$/.test(m.id) ? { pose, density, yaw: 58, pitch: 26 } : { pose, density });   // (the dragons' wings are wide: seen from the side and above)
	writePng(OUT + `/images/${m.id}.png`, r.w, r.h, r.rgba); }
const todo = list.filter(m => !only || only.includes(m.id));
if (WORKER) { todo.forEach(picture); process.exit(0); }   // one share of the pictures
const N = Math.max(1, Math.min(6, Math.floor(require('os').cpus().length / 2), todo.length)), running = Array.from({ length: N }, (_, i) => new Promise((ok, no) => require('child_process').spawn(process.execPath, [__filename, todo.filter((m, k) => k % N === i).map(m => m.id).join(',')], { stdio: 'inherit', env: { ...process.env, GLOSSARY_WORKER: '1' } }).on('error', no).on('exit', c => c ? no(new Error('a share of the pictures failed')) : ok())));
Promise.all(running).then(() => console.log(todo.length, 'pictures')).catch(e => { console.error(e.message); process.exitCode = 1; });

const r2 = v => Math.round(v * 100) / 100, data = list.map(m => ({ id: m.id, name: m.name, section: m.section, group: m.group, level: m.level, health: r2(m.health), damage: r2(m.damage), armor: m.armor, speed: m.speed, width: m.width, height: m.height, temper: m.temper, boss: m.boss || undefined, used: m.used, region: m.region || undefined, museum: m.museum, lives: m.lives || undefined, lore: m.lore, moves: m.moves }));
fs.writeFileSync(OUT + '/data/mobs.js', '// Written by tools/build.js from the mod. Change the mod, not this.\nwindow.MOBS = [\n' + data.map(d => JSON.stringify(d)).join(',\n') + '\n];\n');
const by = {}; for (const d of data) by[d.section] = (by[d.section] || 0) + 1; console.log(data.length, 'creatures', by); console.log('left out', left.length + ':', left.join(' '));
