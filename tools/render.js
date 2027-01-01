// Draws a creature from the mod's own model and texture to a transparent picture (orthographic, smoothed, glowing parts at full brightness).
'use strict';
function render(M, parts, tex, glow, TW, TH, { yaw = 32, pitch = 10, size = 520, pose = {}, density = 1 } = {}) {   // density: picture dots in the texture to each one the model counts
	const SS = 2, full = size * SS, pad = 8 * SS, mats = M.matrices(parts, pose), tris = []; TW *= density; TH *= density;
	const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, cy = Math.cos(a), sy = Math.sin(a), cp = Math.cos(b), sp = Math.sin(b);
	const view = ([x, y, z]) => { const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; return [x1, y * cp - z1 * sp, y * sp + z1 * cp]; };
	M.walk(parts, p => { const m = mats.get(p); for (const box of p.boxes) for (const f of M.faces(box)) {
		const [u1, v1, u2, v2] = f.uv.map(v => v * density); if (u1 === u2 || v1 === v2) continue;
		const P = f.c.map(c => { const w = M.apply(m, c); return [w[0], -w[1], -w[2]]; }), uv = [[u2, v1], [u1, v1], [u1, v2], [u2, v2]];
		const d = P[1].map((v, k) => v - P[0][k]), e = P[2].map((v, k) => v - P[0][k]), n = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], l = Math.hypot(...n) || 1;
		const lit = 0.5 + 0.55 * Math.abs((n[0] * -0.4 + n[1] * 0.75 + n[2] * 0.55) / l / 1.012), V = P.map(view);
		tris.push({ V: [V[0], V[1], V[2]], T: [uv[0], uv[1], uv[2]], lit }, { V: [V[0], V[2], V[3]], T: [uv[0], uv[2], uv[3]], lit });
	} });
	let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const t of tris) for (const v of t.V) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); }
	const sc = (full - pad * 2) / Math.max(x1 - x0, y1 - y0), W = Math.ceil(((x1 - x0) * sc + pad * 2) / SS) * SS, H = Math.ceil(((y1 - y0) * sc + pad * 2) / SS) * SS;
	const img = new Float32Array(W * H * 4), zb = new Float32Array(W * H).fill(1e9), ahead = [], behind = [];
	const draw = (t, clear) => {
		const S = t.V.map(v => [(v[0] - x0) * sc + pad, (y1 - v[1]) * sc + pad, -v[2]]), [A, B, C] = S, den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(den) < 1e-9) return;
		const mx = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), Mx = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), my = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), My = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
		for (let y = my; y <= My; y++) for (let x = mx; x <= Mx; x++) {
			const px = x + 0.5, py = y + 0.5, w0 = ((B[1] - C[1]) * (px - C[0]) + (C[0] - B[0]) * (py - C[1])) / den, w1 = ((C[1] - A[1]) * (px - C[0]) + (A[0] - C[0]) * (py - C[1])) / den, w2 = 1 - w0 - w1;
			if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue; const i = y * W + x, z = w0 * A[2] + w1 * B[2] + w2 * C[2]; if (z >= zb[i]) continue;
			const tu = Math.min(TW - 1, Math.max(0, Math.floor(w0 * t.T[0][0] + w1 * t.T[1][0] + w2 * t.T[2][0]))), tv = Math.min(TH - 1, Math.max(0, Math.floor(w0 * t.T[0][1] + w1 * t.T[1][1] + w2 * t.T[2][1]))), q = (tv * TW + tu) * 4, al = tex[q + 3] / 255;
			if (al < 0.05) continue; const solid = al > 0.99; if (solid === clear) continue; if (solid) zb[i] = z; const o = i * 4, under = img[o + 3], g = glow ? glow[q + 3] / 255 : 0;
			for (let k = 0; k < 3; k++) { const c = Math.min(255, tex[q + k] * t.lit + (glow ? glow[q + k] * g : 0)); img[o + k] = img[o + k] * (1 - al) + c * al; } img[o + 3] = al + under * (1 - al);
		} };
	for (const t of tris) draw(t, false); tris.sort((p, q) => (p.V[0][2] + p.V[1][2] + p.V[2][2]) - (q.V[0][2] + q.V[1][2] + q.V[2][2])); for (const t of tris) draw(t, true);
	const w = W / SS, h = H / SS, out = new Uint8Array(w * h * 4);   // colours are held multiplied by their cover, and divided by it again here
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = [0, 0, 0, 0]; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const o = ((y * SS + j) * W + x * SS + i) * 4; for (let k = 0; k < 4; k++) s[k] += img[o + k]; }
		const o = (y * w + x) * 4; if (s[3] > 0) { for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, Math.round(s[k] / s[3])); out[o + 3] = Math.round(s[3] / (SS * SS) * 255); } }
	return { w, h, rgba: out };
}
module.exports = { render };
