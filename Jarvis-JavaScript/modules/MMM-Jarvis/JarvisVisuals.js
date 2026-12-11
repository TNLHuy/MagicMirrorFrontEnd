/* Canvas drawing algorithms ported from the bundled Jarvis V5 source. */
(function(global) {
'use strict';
const TAU = Math.PI * 2, OVERSCAN = 1.32, RING_POINTS = 168, SPOKES = 96;
function pacedLoop(draw, calm) {
 let id = 0, stopped = false, last = -Infinity;
 const frame = now => { if (stopped) return; if (!document.hidden && (!calm() || now-last >= 48)) { last=now; draw(now); } id=requestAnimationFrame(frame); };
 id=requestAnimationFrame(frame);
 return () => { stopped=true; cancelAnimationFrame(id); };
}
const hash = (n)=>{
    const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453123;
    return x - Math.floor(x);
};
const down = (theta)=>theta + Math.PI / 2;
const px = (a, r)=>Math.cos(a) * r;
const py = (a, r)=>Math.sin(a) * r;
function sector(ctx, r0, r1, a0, a1) {
    ctx.arc(0, 0, r1, a0, a1);
    ctx.arc(0, 0, r0, a1, a0, true);
    ctx.closePath();
}
function startVoice(canvas, state) {
    const ctx = canvas.getContext('2d');
    if (!canvas || !ctx) return;
    let size = 0;
    let dpr = 1;
    let rgb = '34, 211, 238';
    let rgbAt = -1e9;
    let last = performance.now();
    let spinA = 0, spinB = 0, spinC = 0;
    let level = 0;
    let energy = 0;
    let lastBreath = 0;
    const fast = new Float32Array(64);
    const slow = new Float32Array(64);
    const breaths = [];
    const pulses = [];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const resize = ()=>{
        size = canvas.offsetWidth;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const onPulse = (e)=>{
        const strength = e.detail?.strength ?? 1;
        pulses.push({
            born: performance.now(),
            strength
        });
        if (pulses.length > 6) pulses.shift();
    };
    window.addEventListener('jarvis:core-pulse', onPulse);
    const ampAt = (arr, theta)=>{
        let t = Math.abs(theta) % TAU;
        if (t > Math.PI) t = TAU - t;
        const f = t / Math.PI * 38;
        const i = Math.floor(f);
        const frac = f - i;
        const v = arr[i] * (1 - frac) + arr[Math.min(63, i + 1)] * frac;
        return v * (1 + t / Math.PI * 0.9);
    };
    const draw = (now)=>{
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (now - rgbAt > 1200) {
            rgb = getComputedStyle(canvas).getPropertyValue('--accent-rgb').trim() || rgb;
            rgbAt = now;
        }
        const st = state.status;
        const col = st === 'error' ? '255, 90, 110' : rgb;
        const b = state.boot;
        const bootT = b === undefined ? 1 : Math.max(0, Math.min(1, b));
        const still = reduce.matches;
        const src = state.fftData;
        let sum = 0;
        for(let i = 0; i < 64; i++){
            const v = st === 'active' ? Math.min(1, src[i] ?? 0) : 0;
            fast[i] += (v - fast[i]) * (v > fast[i] ? 0.55 : 0.16);
            slow[i] += (v - slow[i]) * 0.06;
            if (i < 40) sum += fast[i];
        }
        const target = Math.min(1, sum / 40 * 2.4);
        level += (target - level) * (target > level ? 0.5 : 0.12);
        energy += (level - energy) * 0.04;
        const live = st === 'active' ? 1 : st === 'listening' ? 0.75 : st === 'error' ? 0.7 : 0.42;
        const speed = still ? 0 : 1;
        spinA += dt * speed * (0.10 + energy * 0.9);
        spinB -= dt * speed * (0.16 + energy * 1.4);
        spinC += dt * speed * (st === 'listening' ? 2.6 : 0.05);
        const c = size / 2;
        const R = size / OVERSCAN / 2;
        const t = now / 1000;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);
        ctx.translate(c, c);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'butt';
        const A = (a)=>`rgba(${col},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
        const glow = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.05);
        glow.addColorStop(0, A((0.05 + level * 0.14) * live * bootT));
        glow.addColorStop(0.62, A((0.03 + level * 0.08) * live * bootT));
        glow.addColorStop(1, A(0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.05, 0, TAU);
        ctx.fill();
        {
            const n = 144;
            const shown = Math.round(n * Math.min(1, bootT * 1.4));
            ctx.save();
            ctx.rotate(spinA);
            for(let i = 0; i < shown; i++){
                const major = i % 12 === 0;
                const mid = i % 4 === 0;
                const a = i / n * TAU;
                const r0 = R * (major ? 0.945 : mid ? 0.958 : 0.966);
                const r1 = R * 0.985;
                ctx.strokeStyle = A((major ? 0.85 : mid ? 0.45 : 0.22) * live);
                ctx.lineWidth = major ? 1.6 : 1;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
                ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
                ctx.stroke();
            }
            ctx.restore();
        }
        {
            const sweep = Math.min(1, bootT * 1.2);
            ctx.save();
            ctx.rotate(spinB);
            ctx.lineWidth = Math.max(1.5, R * 0.014);
            const segs = [
                [
                    0.05,
                    0.27,
                    0.9
                ],
                [
                    0.36,
                    0.52,
                    0.55
                ],
                [
                    0.6,
                    0.93,
                    0.9
                ]
            ];
            for (const [s, e, a] of segs){
                ctx.strokeStyle = A(a * live);
                ctx.beginPath();
                ctx.arc(0, 0, R * 0.905, s * TAU, (s + (e - s) * sweep) * TAU);
                ctx.stroke();
            }
            ctx.lineWidth = 1;
            ctx.strokeStyle = A(0.3 * live);
            ctx.setLineDash([
                R * 0.05,
                R * 0.012
            ]);
            ctx.beginPath();
            ctx.arc(0, 0, R * 0.872, 0, TAU * sweep);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }
        if (st === 'listening' && !still) {
            for(let i = 0; i < 26; i++){
                const a = spinC - i * 0.035;
                ctx.strokeStyle = A(0.9 * (1 - i / 26));
                ctx.lineWidth = Math.max(2, R * 0.02) * (1 - i / 40);
                ctx.beginPath();
                ctx.arc(0, 0, R * 0.905, a - 0.04, a);
                ctx.stroke();
            }
        }
        {
            const shown = Math.round(SPOKES * Math.min(1, bootT * 1.3));
            ctx.lineWidth = 1.2;
            for(let i = 0; i < shown; i++){
                const theta = i / SPOKES * TAU - Math.PI;
                const amp = ampAt(fast, theta);
                const ang = theta + Math.PI / 2;
                const r0 = R * 0.80;
                const r1 = r0 + R * (0.012 + amp * 0.062);
                ctx.strokeStyle = A((0.32 + amp * 0.68) * live);
                ctx.beginPath();
                ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
                ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
                ctx.stroke();
            }
        }
        {
            const base = R * 0.675 * (0.25 + 0.75 * Math.min(1, bootT * 1.15));
            const breathe = still ? 0 : Math.sin(t * 1.3) * R * 0.006;
            const reach = R * 0.135;
            const outer = [];
            const inner = [];
            const echo = [];
            for(let i = 0; i <= RING_POINTS; i++){
                const theta = i / RING_POINTS * TAU - Math.PI;
                const ang = theta + Math.PI / 2;
                const amp = ampAt(fast, theta);
                const ripple = still ? 0 : Math.sin(theta * 7 + t * 5) * R * 0.006 * level;
                const ro = base + breathe + amp * reach + ripple;
                const ri = base + breathe - amp * reach * 0.34;
                const re = base + breathe + ampAt(slow, theta) * reach * 1.45 + R * 0.012;
                const cs = Math.cos(ang), sn = Math.sin(ang);
                outer.push([
                    cs * ro,
                    sn * ro
                ]);
                inner.push([
                    cs * ri,
                    sn * ri
                ]);
                echo.push([
                    cs * re,
                    sn * re
                ]);
            }
            const trace = (pts, reverse = false)=>{
                if (reverse) {
                    for(let i = pts.length - 1; i >= 0; i--)ctx.lineTo(pts[i][0], pts[i][1]);
                } else {
                    ctx.moveTo(pts[0][0], pts[0][1]);
                    for(let i = 1; i < pts.length; i++)ctx.lineTo(pts[i][0], pts[i][1]);
                }
            };
            ctx.fillStyle = A((0.10 + level * 0.22) * live * bootT);
            ctx.beginPath();
            trace(outer);
            trace(inner, true);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = A(0.3 * live * bootT);
            ctx.lineWidth = 1;
            ctx.beginPath();
            trace(echo);
            ctx.stroke();
            ctx.lineJoin = 'round';
            ctx.strokeStyle = A((0.16 + level * 0.25) * live * bootT);
            ctx.lineWidth = Math.max(4, R * 0.03);
            ctx.beginPath();
            trace(outer);
            ctx.stroke();
            ctx.strokeStyle = A((0.75 + level * 0.25) * live * bootT);
            ctx.lineWidth = Math.max(1.4, R * 0.008);
            ctx.beginPath();
            trace(outer);
            ctx.stroke();
            ctx.strokeStyle = `rgba(255,255,255,${(0.25 + level * 0.5) * live * bootT})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            trace(outer);
            ctx.stroke();
            ctx.strokeStyle = A(0.35 * live * bootT);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, 0, R * 0.60, 0, TAU);
            ctx.stroke();
            for(let k = 0; k < 4; k++){
                const a = k / 4 * TAU + Math.PI / 4;
                ctx.strokeStyle = A(0.8 * live * bootT);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, R * 0.60, a - 0.06, a + 0.06);
                ctx.stroke();
            }
            if (!still && st === 'active' && level > 0.12 && now - lastBreath > 26 && breaths.length < 150) {
                lastBreath = now;
                const count = level > 0.45 ? 3 : 1;
                for(let k = 0; k < count; k++){
                    const theta = (Math.random() - 0.5) * TAU;
                    const amp = ampAt(fast, theta);
                    if (Math.random() > 0.25 + amp) continue;
                    breaths.push({
                        a: theta + Math.PI / 2,
                        r: base + amp * reach,
                        v: R * (0.22 + Math.random() * 0.5 + level * 0.5),
                        w: (Math.random() - 0.5) * 0.5,
                        born: now,
                        life: 520 + Math.random() * 520
                    });
                }
            }
        }
        for(let i = breaths.length - 1; i >= 0; i--){
            const p = breaths[i];
            const age = (now - p.born) / p.life;
            if (age >= 1) {
                breaths.splice(i, 1);
                continue;
            }
            p.r += p.v * dt * (1 - age * 0.6);
            p.a += p.w * dt;
            const x = Math.cos(p.a) * p.r, y = Math.sin(p.a) * p.r;
            const a = (1 - age) * 0.9;
            ctx.fillStyle = A(a * 0.25);
            ctx.beginPath();
            ctx.arc(x, y, 3.6, 0, TAU);
            ctx.fill();
            ctx.fillStyle = A(a);
            ctx.beginPath();
            ctx.arc(x, y, 1.2, 0, TAU);
            ctx.fill();
        }
        if (state.voiceLine && bootT > 0.6) {
            const n = 25;
            const y = R * 0.335;
            const half = R * 0.36;
            const gap = half / n;
            const bw = Math.max(1.2, gap * 0.46);
            const fade = (bootT - 0.6) / 0.4;
            for(let i = -n; i <= n; i++){
                const d = Math.abs(i) / n;
                const v = fast[Math.min(63, Math.round(d * 30))] * (1 - d * 0.55);
                const wob = still ? 0 : (0.5 + 0.5 * Math.sin(t * 9 + i * 0.9)) * level * 0.25;
                const hgt = Math.max(1.4, (v + wob) * R * 0.15);
                ctx.fillStyle = A((0.28 + v * 0.72) * live * fade * (1 - d * 0.5));
                ctx.fillRect(i * gap - bw / 2, y - hgt / 2, bw, hgt);
            }
        }
        for(let i = pulses.length - 1; i >= 0; i--){
            const p = pulses[i];
            const age = (now - p.born) / 620;
            if (age >= 1) {
                pulses.splice(i, 1);
                continue;
            }
            const e = 1 - Math.pow(1 - age, 3);
            ctx.strokeStyle = A((1 - age) * 0.8 * p.strength);
            ctx.lineWidth = Math.max(1, R * 0.02 * (1 - age));
            ctx.beginPath();
            ctx.arc(0, 0, R * (0.62 + e * 0.62), 0, TAU);
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
    };
    const calm = ()=>state.status === 'idle' && level < 0.02 && pulses.length === 0 && (state.boot === undefined || state.boot >= 1);
    const stop = pacedLoop(draw, calm);
    return ()=>{
        stop();
        ro.disconnect();
        window.removeEventListener('jarvis:core-pulse', onPulse);
    };
}
function startCore(canvas, state) {
    const ctx = canvas.getContext('2d');
    if (!canvas || !ctx) return;
    let size = 0;
    let dpr = 1;
    let accent = '34, 211, 238';
    let accentAt = -1e9;
    let last = performance.now();
    let level = 0;
    let energy = 0;
    const fast = new Float32Array(64);
    const slow = new Float32Array(64);
    const pulses = [];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const resize = ()=>{
        size = canvas.offsetWidth;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const onPulse = (e)=>{
        pulses.push({
            born: performance.now(),
            strength: e.detail?.strength ?? 1
        });
        if (pulses.length > 6) pulses.shift();
    };
    window.addEventListener('jarvis:core-pulse', onPulse);
    const band = (theta, arr = fast)=>{
        let a = Math.abs(theta) % TAU;
        if (a > Math.PI) a = TAU - a;
        const f = a / Math.PI * 38;
        const i = Math.floor(f);
        const v = arr[i] * (1 - (f - i)) + arr[Math.min(63, i + 1)] * (f - i);
        return v * (1 + a / Math.PI * 0.9);
    };
    const frame = (now)=>{
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (now - accentAt > 1200) {
            accent = getComputedStyle(canvas).getPropertyValue('--accent-rgb').trim() || accent;
            accentAt = now;
        }
        const st = state.status;
        const rgb = st === 'error' ? '255, 90, 110' : accent;
        const src = state.fftData;
        let sum = 0;
        for(let i = 0; i < 64; i++){
            const v = st === 'active' ? Math.min(1, src[i] ?? 0) : 0;
            fast[i] += (v - fast[i]) * (v > fast[i] ? 0.55 : 0.16);
            slow[i] += (v - slow[i]) * 0.06;
            if (i < 40) sum += fast[i];
        }
        const target = Math.min(1, sum / 40 * 2.4);
        level += (target - level) * (target > level ? 0.5 : 0.12);
        energy += (level - energy) * 0.04;
        const R = size / OVERSCAN / 2;
        const A = (a)=>`rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);
        ctx.translate(size / 2, size / 2);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'round';
        const glow = (path, width, alpha, color)=>{
            const c = (a)=>color ? `rgba(${color},${Math.max(0, Math.min(1, a)).toFixed(3)})` : A(a);
            ctx.strokeStyle = c(alpha * 0.22);
            ctx.lineWidth = width * 3.4;
            ctx.beginPath();
            path();
            ctx.stroke();
            ctx.strokeStyle = c(alpha);
            ctx.lineWidth = width;
            ctx.beginPath();
            path();
            ctx.stroke();
        };
        state.draw({
            ctx,
            R,
            t: now / 1000,
            dt,
            now,
            status: st,
            rgb,
            A,
            fast,
            slow,
            level,
            energy,
            live: st === 'active' ? 1 : st === 'listening' ? 0.75 : st === 'error' ? 0.7 : 0.42,
            still: reduce.matches,
            band,
            glow
        });
        for(let i = pulses.length - 1; i >= 0; i--){
            const p = pulses[i];
            const age = (now - p.born) / 620;
            if (age >= 1) {
                pulses.splice(i, 1);
                continue;
            }
            const e = 1 - Math.pow(1 - age, 3);
            ctx.strokeStyle = A((1 - age) * 0.8 * p.strength);
            ctx.lineWidth = Math.max(1, R * 0.02 * (1 - age));
            ctx.beginPath();
            ctx.arc(0, 0, R * (0.62 + e * 0.62), 0, TAU);
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
    };
    const stop = pacedLoop(frame, ()=>state.status === 'idle' && level < 0.02 && pulses.length === 0);
    return ()=>{
        stop();
        ro.disconnect();
        window.removeEventListener('jarvis:core-pulse', onPulse);
    };
}
const makeArcReactorFactory = (() => {
const COILS = 10;
const RAYS = 120;
function makeArcReactor() {
    let spin = 0;
    let plasma = 0;
    let struts = 0;
    const bolts = [];
    return (f)=>{
        const { ctx, R, t, dt, now, A, level, energy, live, band, glow, still } = f;
        const go = still ? 0 : 1;
        spin += dt * go * (0.06 + energy * 0.5);
        plasma += dt * go * (0.8 + energy * 5.5);
        struts -= dt * go * (0.12 + energy * 0.8);
        const orb = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.72);
        orb.addColorStop(0, A((0.10 + level * 0.3) * live));
        orb.addColorStop(0.6, A((0.04 + level * 0.1) * live));
        orb.addColorStop(1, A(0));
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.72, 0, TAU);
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, R * 0.011);
        for(let i = 0; i < RAYS; i++){
            const theta = i / RAYS * TAU - Math.PI;
            const amp = Math.min(1.2, band(theta)) * (0.7 + 0.3 * Math.sin(t * (3 + hash(i) * 5) + hash(i + 9) * TAU));
            if (amp < 0.04) continue;
            const a = down(theta);
            const r0 = R * 1.0, r1 = r0 + R * amp * 0.27;
            const g = ctx.createLinearGradient(px(a, r0), py(a, r0), px(a, r1), py(a, r1));
            g.addColorStop(0, A(amp * 0.85 * live));
            g.addColorStop(1, A(0));
            ctx.strokeStyle = g;
            ctx.beginPath();
            ctx.moveTo(px(a, r0), py(a, r0));
            ctx.lineTo(px(a, r1), py(a, r1));
            ctx.stroke();
        }
        glow(()=>ctx.arc(0, 0, R * 0.985, 0, TAU), 1.4, 0.7 * live);
        ctx.strokeStyle = A(0.35 * live);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.945, 0, TAU);
        ctx.stroke();
        for(let i = 0; i < COILS; i++){
            const a = spin + (i + 0.5) / COILS * TAU;
            ctx.fillStyle = A(0.9 * live);
            ctx.beginPath();
            ctx.arc(px(a, R * 0.965), py(a, R * 0.965), Math.max(1.5, R * 0.012), 0, TAU);
            ctx.fill();
        }
        const gap = 0.055;
        const rIn = R * 0.705, rOut = R * 0.915;
        for(let i = 0; i < COILS; i++){
            const a0 = spin + i / COILS * TAU + gap;
            const a1 = spin + (i + 1) / COILS * TAU - gap;
            const mid = (a0 + a1) / 2;
            const e = Math.min(1, band(mid - Math.PI / 2) * 1.25);
            ctx.fillStyle = A((0.07 + e * 0.2) * live);
            ctx.beginPath();
            sector(ctx, rIn, rOut, a0, a1);
            ctx.fill();
            const charge = rIn + (rOut - rIn) * (0.06 + e * 0.94);
            ctx.fillStyle = A((0.16 + e * 0.5) * live);
            ctx.beginPath();
            sector(ctx, rIn, charge, a0, a1);
            ctx.fill();
            ctx.lineWidth = 1;
            for(let k = 1; k <= 5; k++){
                const r = rIn + (rOut - rIn) * k / 6;
                ctx.strokeStyle = A((r <= charge ? 0.75 : 0.2) * live);
                ctx.beginPath();
                ctx.arc(0, 0, r, a0 + 0.02, a1 - 0.02);
                ctx.stroke();
            }
            ctx.strokeStyle = A((0.45 + e * 0.5) * live);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            sector(ctx, rIn, rOut, a0, a1);
            ctx.stroke();
            if (e > 0.05) {
                glow(()=>ctx.arc(0, 0, charge, a0, a1), Math.max(1.4, R * 0.008), e * live);
                ctx.strokeStyle = `rgba(255,255,255,${(e * 0.7 * live).toFixed(3)})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.arc(0, 0, charge, a0, a1);
                ctx.stroke();
            }
        }
        glow(()=>ctx.arc(0, 0, R * 0.62, 0, TAU), 1.3, (0.6 + level * 0.4) * live);
        ctx.lineWidth = Math.max(2, R * 0.014);
        for(let k = 0; k < 3; k++){
            const a = struts + k / 3 * TAU;
            ctx.strokeStyle = A(0.8 * live);
            ctx.beginPath();
            ctx.moveTo(px(a, R * 0.62), py(a, R * 0.62));
            ctx.lineTo(px(a, R * 0.695), py(a, R * 0.695));
            ctx.stroke();
        }
        if (!still) {
            for (const dir of [
                1,
                -1
            ]){
                for(let k = 0; k < 28; k++){
                    const a = dir * plasma - dir * k * 0.03 + (dir < 0 ? Math.PI : 0);
                    ctx.strokeStyle = A((1 - k / 28) * (0.5 + level * 0.5) * live);
                    ctx.lineWidth = Math.max(1.5, R * 0.014) * (1 - k / 40);
                    ctx.beginPath();
                    ctx.arc(0, 0, R * 0.66, a - 0.035, a);
                    ctx.stroke();
                }
            }
        }
        if (!still && level > 0.3 && bolts.length < 5 && Math.random() < level * 0.4) {
            const a = Math.random() * TAU;
            const a2 = a + (Math.random() - 0.5) * 0.5;
            const pts = [];
            const steps = 7;
            for(let k = 0; k <= steps; k++){
                const u = k / steps;
                const ang = a + (a2 - a) * u + (k > 0 && k < steps ? (Math.random() - 0.5) * 0.09 : 0);
                const r = R * (0.62 + u * 0.085) + (k > 0 && k < steps ? (Math.random() - 0.5) * R * 0.02 : 0);
                pts.push([
                    px(ang, r),
                    py(ang, r)
                ]);
            }
            bolts.push({
                pts,
                born: now,
                life: 70 + Math.random() * 90
            });
        }
        for(let i = bolts.length - 1; i >= 0; i--){
            const b = bolts[i];
            const age = (now - b.born) / b.life;
            if (age >= 1) {
                bolts.splice(i, 1);
                continue;
            }
            const trace = ()=>{
                ctx.moveTo(b.pts[0][0], b.pts[0][1]);
                for(let k = 1; k < b.pts.length; k++)ctx.lineTo(b.pts[k][0], b.pts[k][1]);
            };
            glow(trace, 1.6, 1 - age);
            ctx.strokeStyle = `rgba(255,255,255,${(1 - age).toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            trace();
            ctx.stroke();
        }
    };
}

return makeArcReactor;
})();
const makeQuarterRingsFactory = (() => {
const N = 9;
const GHOSTS = 4;
function makeQuarterRings() {
    const arcs = Array.from({
        length: N
    }, (_, i)=>{
        const s1 = 0.12 + hash(i * 4.11) * 0.22;
        const base = hash(i * 5.73) * TAU;
        return {
            radius: 0.635 + i / (N - 1) * 0.335,
            thick: 0.008 + hash(i * 7.31) * 0.018,
            span: Math.PI / 2 * (0.6 + hash(i * 2.89) * 0.7),
            base,
            s1,
            s2: s1 * 1.6180339887,
            p1: hash(i * 1.93) * TAU,
            p2: hash(i * 9.17) * TAU,
            a1: Math.PI * (0.65 + hash(i * 6.37) * 0.45),
            a2: Math.PI * (0.08 + hash(i * 2.03) * 0.18),
            alpha: 0.55 + hash(i * 8.71) * 0.45,
            bin: 1 + Math.floor(hash(i * 11.3) * 30),
            dir: i % 2 ? 1 : -1,
            angle: base,
            vel: 0,
            prev: 0,
            kick: 0,
            ghosts: []
        };
    });
    let ghostAt = 0;
    return (f)=>{
        const { ctx, R, t, dt, now, A, fast, level, energy, live, glow, still } = f;
        const bloom = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.05);
        bloom.addColorStop(0, A((0.03 + level * 0.12) * live));
        bloom.addColorStop(1, A(0));
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.05, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${(0.3 + level * 0.4) * live})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.575, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = A(0.4 * live);
        ctx.setLineDash([
            1.5,
            R * 0.03
        ]);
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.605, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        const sample = !still && now - ghostAt > 34;
        if (sample) ghostAt = now;
        const pace = still ? 0 : 0.75 + energy * 0.6;
        for (const arc of arcs){
            const v = Math.min(1, fast[arc.bin] * 1.6);
            const target = arc.base + Math.sin(t * arc.s1 * pace + arc.p1) * arc.a1 + Math.sin(t * arc.s2 * pace + arc.p2) * arc.a2;
            if (!still && v - arc.prev > 0.16 && now - arc.kick > 160) {
                arc.kick = now;
                arc.vel += arc.dir * (2.2 + v * 5.5);
                arc.dir = -arc.dir;
            }
            arc.prev = v;
            if (still) {
                arc.angle = target;
            } else {
                const acc = 9 * (target - arc.angle) - 3.4 * arc.vel;
                arc.vel += acc * dt;
                arc.angle += arc.vel * dt;
            }
            if (sample) {
                arc.ghosts.unshift(arc.angle);
                if (arc.ghosts.length > GHOSTS) arc.ghosts.pop();
            }
            const r = R * arc.radius;
            const th = R * arc.thick * (1 + v * 1.9);
            const span = arc.span * (1 + v * 0.4);
            const a0 = arc.angle - span / 2, a1 = arc.angle + span / 2;
            const al = Math.min(1, arc.alpha * (0.75 + v * 0.6)) * live;
            arc.ghosts.forEach((g, k)=>{
                if (Math.abs(g - arc.angle) < 0.004) return;
                ctx.fillStyle = A(al * 0.16 * (1 - k / GHOSTS));
                ctx.beginPath();
                sector(ctx, r - th / 2, r + th / 2, g - span / 2, g + span / 2);
                ctx.fill();
            });
            ctx.fillStyle = A(al * 0.6);
            ctx.beginPath();
            sector(ctx, r - th / 2, r + th / 2, a0, a1);
            ctx.fill();
            glow(()=>ctx.arc(0, 0, r + th / 2, a0, a1), 1.3, al);
            ctx.strokeStyle = A(al * 0.45);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, 0, r - th / 2 - R * 0.012, a0 + span * 0.2, a1 - span * 0.2);
            ctx.stroke();
            ctx.strokeStyle = A(al * 0.7);
            ctx.lineWidth = 1;
            const ticks = Math.max(3, Math.round(span / 0.11));
            for(let k = 0; k <= ticks; k++){
                const a = a0 + span * k / ticks;
                const r0 = r + th / 2 + R * 0.006, r1 = r0 + R * (k % 4 === 0 ? 0.02 : 0.01);
                ctx.beginPath();
                ctx.moveTo(px(a, r0), py(a, r0));
                ctx.lineTo(px(a, r1), py(a, r1));
                ctx.stroke();
            }
            for (const a of [
                a0,
                a1
            ]){
                ctx.fillStyle = A(al * 0.3);
                ctx.beginPath();
                ctx.arc(px(a, r), py(a, r), th * 0.9 + 2.5, 0, TAU);
                ctx.fill();
                ctx.fillStyle = `rgba(255,255,255,${al.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(px(a, r), py(a, r), Math.max(1.3, th * 0.45), 0, TAU);
                ctx.fill();
            }
            const lead = arc.vel >= 0 ? a1 : a0;
            ctx.strokeStyle = A(al * (0.12 + v * 0.35));
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(px(lead, R * 0.605), py(lead, R * 0.605));
            ctx.lineTo(px(lead, r - th / 2), py(lead, r - th / 2));
            ctx.stroke();
        }
    };
}

return makeQuarterRings;
})();
const makeOriginalFactory = (() => {
const AMBER = '255, 181, 71';
const SLOTS = 54;
function makeOriginal() {
    let tick = 0, outer = 0, slots = 0;
    let amber = -0.5, amberVel = 0;
    let hand = -0.4, handVel = 0, nextTick = 0, handDir = 1;
    const spring = (pos, vel, target, k, d, dt)=>{
        const v = vel + (k * (target - pos) - d * vel) * dt;
        return [
            pos + v * dt,
            v
        ];
    };
    return (f)=>{
        const { ctx, R, t, dt, A, level, energy, live, band, glow, still, status } = f;
        const pace = still ? 0 : status === 'active' ? 1 + energy * 1.2 : status === 'listening' ? 0.85 : 0.6;
        tick -= dt * pace * 0.14;
        outer += dt * pace * 0.24;
        slots -= dt * pace * 0.38;
        const amberC = (a)=>`rgba(${status === 'error' ? '255, 90, 110' : AMBER},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
        ctx.save();
        ctx.rotate(tick);
        for(let i = 0; i < 180; i++){
            const a = i / 180 * TAU;
            const major = i % 15 === 0, mid = i % 5 === 0;
            const r0 = R * (major ? 0.925 : mid ? 0.95 : 0.962), r1 = R * 0.985;
            ctx.strokeStyle = A((major ? 0.9 : mid ? 0.5 : 0.24) * live);
            ctx.lineWidth = major ? 1.8 : 1;
            ctx.beginPath();
            ctx.moveTo(px(a, r0), py(a, r0));
            ctx.lineTo(px(a, r1), py(a, r1));
            ctx.stroke();
        }
        for(let k = 0; k < 3; k++){
            const a = k / 3 * TAU + 0.3;
            ctx.fillStyle = A(0.95 * live);
            ctx.beginPath();
            ctx.moveTo(px(a, R * 0.905), py(a, R * 0.905));
            ctx.lineTo(px(a - 0.022, R * 0.945), py(a - 0.022, R * 0.945));
            ctx.lineTo(px(a + 0.022, R * 0.945), py(a + 0.022, R * 0.945));
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
        ctx.save();
        ctx.rotate(outer);
        glow(()=>ctx.arc(0, 0, R * 0.855, 0, TAU), Math.max(1.4, R * 0.009), 0.8 * live);
        for(let k = 0; k < 6; k++){
            const a = k / 6 * TAU;
            const w = k % 2 ? 0.2 : 0.11;
            ctx.fillStyle = A(0.55 * live);
            ctx.beginPath();
            sector(ctx, R * 0.855, R * 0.895, a - w / 2, a + w / 2);
            ctx.fill();
            ctx.strokeStyle = A(0.9 * live);
            ctx.lineWidth = 1;
            ctx.beginPath();
            sector(ctx, R * 0.855, R * 0.895, a - w / 2, a + w / 2);
            ctx.stroke();
            ctx.strokeStyle = A(0.4 * live);
            ctx.beginPath();
            ctx.arc(0, 0, R * 0.83, a + 0.28, a + 0.76);
            ctx.stroke();
        }
        ctx.restore();
        {
            const r0 = R * 0.735, r1 = R * 0.80;
            const step = TAU / SLOTS;
            for(let i = 0; i < SLOTS; i++){
                const a0 = slots + i * step + step * 0.14;
                const a1 = slots + (i + 1) * step - step * 0.14;
                const wide = i % 9 === 0;
                const v = Math.min(1, band((a0 + a1) / 2 - Math.PI / 2) * 1.2);
                ctx.fillStyle = A((0.13 + v * 0.75) * live);
                ctx.beginPath();
                sector(ctx, wide ? r0 - R * 0.012 : r0, r0 + (r1 - r0) * (0.45 + v * 0.55), a0, a1);
                ctx.fill();
                if (v > 0.35) {
                    ctx.fillStyle = `rgba(255,255,255,${((v - 0.35) * 0.7 * live).toFixed(3)})`;
                    ctx.beginPath();
                    sector(ctx, r0, r0 + (r1 - r0) * 0.3, a0, a1);
                    ctx.fill();
                }
            }
            ctx.strokeStyle = A(0.35 * live);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, 0, R * 0.815, 0, TAU);
            ctx.stroke();
        }
        {
            const target = -0.26 + Math.sin(t * 0.28) * (0.84 + level * 0.9);
            if (still) amber = target;
            else [amber, amberVel] = spring(amber, amberVel, target, 2.6, 3.0, dt);
            const span = 1.9;
            const a0 = amber - Math.PI / 2 - span / 2, a1 = a0 + span;
            const r = R * 0.675, th = R * 0.026;
            ctx.fillStyle = amberC(0.22 * live);
            ctx.beginPath();
            sector(ctx, r - th / 2, r + th / 2, a0, a1);
            ctx.fill();
            glow(()=>ctx.arc(0, 0, r + th / 2, a0, a1), 1.5, 0.95 * live, status === 'error' ? '255, 90, 110' : AMBER);
            ctx.strokeStyle = amberC(0.6 * live);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, 0, r - th / 2, a0, a1);
            ctx.stroke();
            for(let k = 0; k <= 8; k++){
                const a = a0 + span * k / 8;
                ctx.strokeStyle = amberC((k === 0 || k === 8 ? 1 : 0.6) * live);
                ctx.lineWidth = k === 0 || k === 8 ? 2 : 1;
                ctx.beginPath();
                ctx.moveTo(px(a, r - th / 2), py(a, r - th / 2));
                ctx.lineTo(px(a, r + th * (k === 0 || k === 8 ? 1.3 : 0.5)), py(a, r + th * (k === 0 || k === 8 ? 1.3 : 0.5)));
                ctx.stroke();
            }
        }
        {
            const interval = status === 'active' ? 0.9 - level * 0.4 : status === 'listening' ? 1.3 : 2.0;
            if (!still && t >= nextTick) {
                nextTick = t + interval + (Math.random() * 0.3 - 0.15);
                handDir = Math.sign(Math.sin(t * 0.18)) || 1;
                handVel += handDir * (1.1 + Math.random() * 0.5 + level * 1.6);
            }
            const target = -0.35 + Math.sin(t * 0.22) * 0.96;
            if (still) hand = target;
            else [hand, handVel] = spring(hand, handVel, target, 1.6, 2.8, dt);
            const a = hand - Math.PI / 2;
            const wake = Math.max(-0.7, Math.min(0.7, -handVel * 0.35));
            for(let k = 0; k < 14; k++){
                const u0 = k / 14, u1 = (k + 1) / 14;
                ctx.fillStyle = A((1 - u0) * 0.2 * live);
                ctx.beginPath();
                sector(ctx, R * 0.605, R * 0.915, Math.min(a + wake * u0, a + wake * u1), Math.max(a + wake * u0, a + wake * u1));
                ctx.fill();
            }
            glow(()=>{
                ctx.moveTo(px(a, R * 0.605), py(a, R * 0.605));
                ctx.lineTo(px(a, R * 0.915), py(a, R * 0.915));
            }, 1.6, live);
            ctx.fillStyle = `rgba(255,255,255,${live.toFixed(3)})`;
            const tip = R * 0.915, d = R * 0.018;
            ctx.beginPath();
            ctx.moveTo(px(a, tip + d), py(a, tip + d));
            ctx.lineTo(px(a + d / tip, tip), py(a + d / tip, tip));
            ctx.lineTo(px(a, tip - d), py(a, tip - d));
            ctx.lineTo(px(a - d / tip, tip), py(a - d / tip, tip));
            ctx.closePath();
            ctx.fill();
        }
        ctx.strokeStyle = A((0.4 + level * 0.4) * live);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.59, 0, TAU);
        ctx.stroke();
    };
}

return makeOriginal;
})();
const makeSphereFactory = (() => {
const NODES = 150;
const LINKS_PER_NODE = 3;
const PACKETS = 10;
const LOGO_MAX = 7000;
function makeSphere() {
    const base = Array.from({
        length: NODES
    }, (_, i)=>{
        const y = 1 - 2 * (i + 0.5) / NODES;
        const r = Math.sqrt(1 - y * y);
        const a = i * Math.PI * (3 - Math.sqrt(5));
        return [
            Math.cos(a) * r,
            y,
            Math.sin(a) * r
        ];
    });
    const links = [];
    const neighbours = base.map(()=>[]);
    base.forEach((p, i)=>{
        const near = base.map((q, j)=>({
                j,
                d: (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
            })).filter((o)=>o.j !== i).sort((a, b)=>a.d - b.d).slice(0, LINKS_PER_NODE);
        for (const { j } of near){
            neighbours[i].push(j);
            if (i < j || !neighbours[j]?.includes(i)) links.push([
                i,
                j
            ]);
        }
    });
    const packets = Array.from({
        length: PACKETS
    }, (_, k)=>({
            from: Math.floor(hash(k) * NODES),
            to: 0,
            p: hash(k + 3)
        }));
    packets.forEach((pk)=>{
        pk.to = neighbours[pk.from][0];
    });
    const orbits = [
        {
            tiltX: 1.15,
            tiltZ: 0.35,
            speed: 1.1,
            phase: 0
        },
        {
            tiltX: 1.25,
            tiltZ: -0.9,
            speed: -0.8,
            phase: 2.1
        },
        {
            tiltX: 0.55,
            tiltZ: 1.4,
            speed: 0.65,
            phase: 4.0
        }
    ];
    let yaw = 0;
    let logo = [];
    let logoAspect = 0.28;
    let logoBorn = 0;
    const proj = new Float32Array(NODES * 4);
    const setLogo = (url)=>{
        const img = new Image();
        img.onload = ()=>{
            const w = 300;
            const h = Math.max(1, Math.round(img.height / img.width * w));
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const g = c.getContext('2d', {
                willReadFrequently: true
            });
            if (!g) return;
            g.drawImage(img, 0, 0, w, h);
            let data;
            try {
                data = g.getImageData(0, 0, w, h).data;
            } catch  {
                return;
            }
            const dots = [];
            for(let y = 0; y < h; y++){
                for(let x = 0; x < w; x++){
                    if (data[(y * w + x) * 4 + 3] > 130) {
                        const a = Math.random() * TAU, r = 0.6 + Math.random() * 0.9;
                        dots.push({
                            x: x / w - 0.5,
                            y: (y - h / 2) / w,
                            sx: Math.cos(a) * r,
                            sy: Math.sin(a) * r,
                            seed: Math.random()
                        });
                    }
                }
            }
            const keep = Math.max(1, Math.ceil(dots.length / LOGO_MAX));
            logo = dots.filter((_, i)=>i % keep === 0);
            logoAspect = h / w;
            logoBorn = performance.now();
        };
        img.src = url;
    };
    const draw = (f)=>{
        const { ctx, R, t, dt, now, A, fast, level, energy, live, glow, still } = f;
        if (!still) yaw += dt * (0.22 + energy * 1.7);
        const pitch = 0.38 + (still ? 0 : Math.sin(t * 0.31) * 0.12);
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        const radius = R * 0.80;
        const cam = 3.2;
        const project = (p, scale)=>{
            const x = p[0] * cy + p[2] * sy;
            const z0 = -p[0] * sy + p[2] * cy;
            const y = p[1] * cp - z0 * sp;
            const z = p[1] * sp + z0 * cp;
            const k = cam / (cam - z * scale) * radius * scale;
            return [
                x * k,
                y * k,
                (z + 1) / 2
            ];
        };
        const overLogo = (x, y, depth)=>{
            if (depth < 0.5) return 1;
            const dx = Math.abs(x) / (R * 0.62), dyy = Math.abs(y) / (R * 0.2);
            return dx < 1 && dyy < 1 ? 0.18 + 0.82 * Math.max(dx, dyy) ** 3 : 1;
        };
        const halo = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 1.3);
        halo.addColorStop(0, A((0.05 + level * 0.14) * live));
        halo.addColorStop(1, A(0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.3, 0, TAU);
        ctx.fill();
        for(let i = 0; i < NODES; i++){
            const lat = (1 - base[i][1]) / 2;
            const amp = Math.min(1, fast[Math.min(63, Math.round((1 - lat) * 30))] * (1 + (1 - lat) * 0.8));
            const wob = still ? 0 : Math.sin(t * 2.2 + i * 1.7) * 0.012;
            const [x, y, d] = project(base[i], 1 + amp * 0.3 + level * 0.05 + wob);
            proj[i * 4] = x;
            proj[i * 4 + 1] = y;
            proj[i * 4 + 2] = d;
            proj[i * 4 + 3] = amp;
        }
        ctx.lineWidth = 1;
        for (const [a, b] of links){
            const d = (proj[a * 4 + 2] + proj[b * 4 + 2]) / 2;
            const amp = (proj[a * 4 + 3] + proj[b * 4 + 3]) / 2;
            const mx = (proj[a * 4] + proj[b * 4]) / 2, my = (proj[a * 4 + 1] + proj[b * 4 + 1]) / 2;
            ctx.strokeStyle = A((0.05 + d * d * 0.42 + amp * 0.4) * live * overLogo(mx, my, d));
            ctx.beginPath();
            ctx.moveTo(proj[a * 4], proj[a * 4 + 1]);
            ctx.lineTo(proj[b * 4], proj[b * 4 + 1]);
            ctx.stroke();
        }
        for (const pk of packets){
            if (!still) pk.p += dt * (0.9 + energy * 3.5);
            if (pk.p >= 1) {
                pk.p = 0;
                const next = neighbours[pk.to];
                const from = pk.to;
                pk.to = next[Math.floor(Math.random() * next.length)];
                pk.from = from;
            }
            const x = proj[pk.from * 4] + (proj[pk.to * 4] - proj[pk.from * 4]) * pk.p;
            const y = proj[pk.from * 4 + 1] + (proj[pk.to * 4 + 1] - proj[pk.from * 4 + 1]) * pk.p;
            const d = proj[pk.from * 4 + 2];
            const a = (0.35 + d * 0.65) * live * overLogo(x, y, d);
            ctx.fillStyle = A(a * 0.3);
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, TAU);
            ctx.fill();
            ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x, y, 1.5, 0, TAU);
            ctx.fill();
        }
        for(let i = 0; i < NODES; i++){
            const x = proj[i * 4], y = proj[i * 4 + 1], d = proj[i * 4 + 2], amp = proj[i * 4 + 3];
            const a = (0.18 + d * 0.82) * live * overLogo(x, y, d);
            const s = 0.9 + d * 1.7 + amp * 3;
            ctx.fillStyle = A(a * 0.22);
            ctx.beginPath();
            ctx.arc(x, y, s * 3, 0, TAU);
            ctx.fill();
            ctx.fillStyle = A(a);
            ctx.beginPath();
            ctx.arc(x, y, s, 0, TAU);
            ctx.fill();
            if (amp > 0.4) {
                ctx.fillStyle = `rgba(255,255,255,${((amp - 0.4) * a).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(x, y, s * 0.5, 0, TAU);
                ctx.fill();
            }
        }
        for (const o of orbits){
            const ring = (u)=>{
                const ox = Math.cos(u), oz = Math.sin(u);
                const y1 = -oz * Math.sin(o.tiltX), z1 = oz * Math.cos(o.tiltX);
                const x2 = ox * Math.cos(o.tiltZ) - y1 * Math.sin(o.tiltZ);
                const y2 = ox * Math.sin(o.tiltZ) + y1 * Math.cos(o.tiltZ);
                return project([
                    x2,
                    y2,
                    z1
                ], 1.22);
            };
            ctx.lineWidth = 1;
            for(let k = 0; k < 72; k++){
                const p0 = ring(k / 72 * TAU), p1 = ring((k + 1) / 72 * TAU);
                ctx.strokeStyle = A((0.06 + p0[2] * 0.3) * live);
                ctx.beginPath();
                ctx.moveTo(p0[0], p0[1]);
                ctx.lineTo(p1[0], p1[1]);
                ctx.stroke();
            }
            const head = (still ? 0 : t) * o.speed * (1 + energy * 1.5) + o.phase;
            for(let k = 12; k >= 0; k--){
                const p = ring(head - Math.sign(o.speed) * k * 0.035);
                const a = (1 - k / 13) * (0.3 + p[2] * 0.7) * live;
                ctx.fillStyle = A(a * (k === 0 ? 1 : 0.6));
                ctx.beginPath();
                ctx.arc(p[0], p[1], k === 0 ? 2.6 : 1.6 * (1 - k / 16), 0, TAU);
                ctx.fill();
            }
            const p = ring(head);
            glow(()=>ctx.arc(p[0], p[1], 4.5, 0, TAU), 1, (0.3 + p[2] * 0.6) * live);
        }
        if (logo.length) {
            const w = R * 1.1;
            const gather = still ? 1 : Math.min(1, (now - logoBorn) / 1300);
            const e = 1 - Math.pow(1 - gather, 3);
            const dot = Math.max(1, w / 300) * 1.15;
            const glitchRow = level > 0.45 && !still ? Math.floor(hash(Math.floor(t * 24)) * 12) : -1;
            const glitchDx = (hash(Math.floor(t * 24) + 7) - 0.5) * w * 0.05;
            ctx.fillStyle = `rgba(255,255,255,${(0.55 + 0.4 * live).toFixed(3)})`;
            for (const p of logo){
                const jitter = still ? 0 : level * 1.3;
                let x = p.sx * R * (1 - e) + p.x * w * e + (hash(p.seed * 91 + Math.floor(t * 30)) - 0.5) * jitter;
                const y = p.sy * R * (1 - e) + p.y * w * e + (hash(p.seed * 57 + Math.floor(t * 30)) - 0.5) * jitter;
                if (glitchRow >= 0 && Math.floor((p.y / logoAspect + 0.5) * 12) === glitchRow) x += glitchDx;
                ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
            }
        }
    };
    return {
        draw,
        setLogo
    };
}

return makeSphere;
})();
global.JarvisVisuals = { startVoice, startCore, makers: {"arc-reactor":makeArcReactorFactory,"quarter-rings":makeQuarterRingsFactory,"original":makeOriginalFactory,"sphere-nodes":makeSphereFactory} };
})(globalThis);
