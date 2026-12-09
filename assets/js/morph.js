// "Paper → System": a pinned scroll section where one particle cloud morphs
// paperwork → dashboard → database → AZ logo. Pointer/touch pushes particles away.
import * as THREE from "three";

const PAPER = [0.953, 0.945, 0.925], MUTED = [0.52, 0.5, 0.48], ACCENT = [1, 0.478, 0.27], VIOLET = [0.56, 0.42, 1], GREEN = [0.37, 0.94, 0.56];

const VERT = /* glsl */ `
uniform float uProg, uTime, uSize, uPR, uMotion, uPush, uRadius;
uniform vec3 uMouse;
uniform vec4 uStageScale;
attribute vec3 p1, p2, p3, c0, c1, c2, c3;
attribute float aRand, aGroup;
varying vec3 vColor;
varying float vAlpha;

vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }

void main() {
  float t = uTime;
  // per-stage idle motion
  vec3 s0 = position * uStageScale.x + vec3(sin(t*0.55 + aGroup*6.28), cos(t*0.45 + aGroup*4.1), sin(t*0.35 + aGroup*2.3)) * 0.22 * uMotion;
  s0 = rotY(s0, sin(t*0.15) * 0.18 * uMotion);
  vec3 s1 = rotY(p1 * uStageScale.y, sin(t*0.3) * 0.08 * uMotion);
  vec3 s2 = rotX(rotY(p2 * uStageScale.z, t*0.45*uMotion), 0.38);
  vec3 s3 = rotY(p3 * uStageScale.w, sin(t*0.4) * 0.12 * uMotion);

  float seg = clamp(floor(uProg), 0.0, 2.0);
  float f = clamp(uProg - seg, 0.0, 1.0);
  float d = aRand * 0.35;
  float e = smoothstep(d, d + 0.65, f);
  e = e * e * (3.0 - 2.0 * e);

  vec3 a, b, ca, cb;
  if (seg < 0.5)      { a = s0; b = s1; ca = c0; cb = c1; }
  else if (seg < 1.5) { a = s1; b = s2; ca = c1; cb = c2; }
  else                { a = s2; b = s3; ca = c2; cb = c3; }

  vec3 pos = mix(a, b, e);
  float burst = sin(e * 3.14159) * uMotion;
  vec3 dir = normalize(vec3(sin(aRand*91.7), cos(aRand*57.3), sin(aRand*23.1)*0.8) + 1e-4);
  pos += dir * burst * (0.9 + aRand * 1.6);
  pos += vec3(sin(t*1.3 + aRand*40.0), cos(t*1.1 + aRand*33.0), 0.0) * 0.012 * uMotion;

  vec4 world = modelMatrix * vec4(pos, 1.0);
  vec2 dm = world.xy - uMouse.xy;
  float dl = length(dm);
  float push = smoothstep(uRadius, 0.0, dl) * uPush;
  world.xy += normalize(dm + 1e-4) * push * uRadius * 0.55;
  world.z += push * 0.8;

  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPR * (0.65 + aRand * 0.7) * (1.0 + burst * 0.5 + push * 0.6) / -mv.z;
  vColor = mix(ca, cb, e) + push * 0.25;
  vAlpha = 0.85 - burst * 0.25;
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  gl_FragColor = vec4(vColor, smoothstep(0.5, 0.12, r) * vAlpha);
}`;

// ---------- shape sampling ----------
class Bag {
    constructor() { this.p = []; this.c = []; this.g = []; }
    add(x, y, z, col, g = 0) { this.p.push(x, y, z); this.c.push(...col); this.g.push(g); }
    line(ax, ay, bx, by, dens, col, g, tf) {
        const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) * dens));
        for (let i = 0; i < n; i++) {
            const t = Math.random();
            const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
            tf ? this.add(...tf(x, y, 0), col, g) : this.add(x, y, 0, col, g);
        }
    }
    rect(x, y, w, h, dens, col, g, tf) {
        this.line(x, y, x + w, y, dens, col, g, tf); this.line(x + w, y, x + w, y + h, dens, col, g, tf);
        this.line(x + w, y + h, x, y + h, dens, col, g, tf); this.line(x, y + h, x, y, dens, col, g, tf);
    }
    fill(x, y, w, h, dens, col, g, tf) {
        const n = Math.max(2, Math.round(w * h * dens));
        for (let i = 0; i < n; i++) {
            const px = x + Math.random() * w, py = y + Math.random() * h;
            tf ? this.add(...tf(px, py, 0), col, g) : this.add(px, py, 0, col, g);
        }
    }
    arc(cx, cy, r, a0, a1, dens, col, g) {
        const n = Math.max(4, Math.round(r * Math.abs(a1 - a0) * dens));
        for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * Math.random(); this.add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0, col, g); }
    }
    // resample to exactly n points, shuffled so every stage maps particles to random spots
    take(n) {
        const m = this.g.length, idx = [];
        for (let i = 0; i < n; i++) idx.push(i < m ? i : Math.floor(Math.random() * m));
        for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
        if (m > n) { // more samples than particles: pick a random subset instead
            const all = [...Array(m).keys()];
            for (let i = m - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
            idx.splice(0, n, ...all.slice(0, n));
        }
        const p = new Float32Array(n * 3), c = new Float32Array(n * 3), g = new Float32Array(n);
        idx.forEach((k, i) => {
            const dup = m < n ? 0.03 : 0; // spread duplicated samples a little
            p[i * 3] = this.p[k * 3] + (Math.random() - 0.5) * dup;
            p[i * 3 + 1] = this.p[k * 3 + 1] + (Math.random() - 0.5) * dup;
            p[i * 3 + 2] = this.p[k * 3 + 2] + (Math.random() - 0.5) * dup;
            c[i * 3] = this.c[k * 3]; c[i * 3 + 1] = this.c[k * 3 + 1]; c[i * 3 + 2] = this.c[k * 3 + 2];
            g[i] = this.g[k];
        });
        return { p, c, g };
    }
}

function papers(mobile) {
    const b = new Bag(), count = mobile ? 14 : 26, W = 1.0, H = 1.32;
    const spreadX = mobile ? 2.2 : 7.2, spreadY = mobile ? 3.4 : 3.4;
    for (let k = 0; k < count; k++) {
        const g = Math.random();
        const e = new THREE.Euler((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.0);
        // desktop: keep the sheets right of the caption column; mobile: above the caption
        const off = mobile
            ? new THREE.Vector3((Math.random() * 2 - 1) * spreadX, (Math.random() * 2 - 1) * spreadY, -3 + Math.random() * 4.5)
            : new THREE.Vector3(-3.6 + Math.random() * (spreadX + 3.6), (Math.random() * 2 - 1) * spreadY, -3 + Math.random() * 4.5);
        const s = 0.8 + Math.random() * 0.45, v = new THREE.Vector3();
        const tf = (x, y) => { v.set(x * s, y * s, 0).applyEuler(e).add(off); return [v.x, v.y, v.z]; };
        b.rect(-W / 2, -H / 2, W, H, 34, PAPER, g, tf);
        b.fill(-W / 2, H / 2 - 0.2, W, 0.2, 60, Math.random() < 0.5 ? ACCENT : MUTED, g, tf); // form header
        for (let i = 0; i < 6; i++) { // typed lines
            const y = H / 2 - 0.36 - i * 0.14, len = 0.35 + Math.random() * 0.45;
            b.line(-W / 2 + 0.1, y, -W / 2 + 0.1 + len, y, 26, MUTED, g, tf);
        }
        b.rect(W / 2 - 0.34, -H / 2 + 0.36, 0.22, 0.22, 26, MUTED, g, tf); // checkbox/stamp box
        for (let i = 0; i < 18; i++) { // signature squiggle
            const t = i / 17, x = -W / 2 + 0.12 + t * 0.45, y = -H / 2 + 0.2 + Math.sin(t * 14) * 0.05;
            b.add(...tf(x, y), VIOLET, g);
        }
    }
    return b;
}

function dashboard() {
    const b = new Bag(), D = 30;
    b.rect(-4.8, -2.9, 9.6, 5.8, D, PAPER);
    b.line(-4.8, 2.4, 4.8, 2.4, D, MUTED);
    [ACCENT, MUTED, MUTED].forEach((c, i) => b.arc(-4.5 + i * 0.22, 2.65, 0.06, 0, 6.3, 80, c));
    b.line(-3.05, -2.9, -3.05, 2.4, D, MUTED); // sidebar
    b.fill(-4.62, 1.82, 1.4, 0.28, 70, ACCENT);
    for (let i = 1; i < 7; i++) b.line(-4.5, 1.96 - i * 0.48, -4.5 + 0.6 + Math.random() * 0.6, 1.96 - i * 0.48, D, MUTED);
    for (let i = 0; i < 4; i++) { // stat cards
        const x = -2.8 + i * 1.86;
        b.rect(x, 1.0, 1.7, 1.15, D, PAPER);
        b.line(x + 0.18, 1.85, x + 0.9, 1.85, D, MUTED);
        b.fill(x + 0.18, 1.2, 0.5 + Math.random() * 0.5, 0.32, 90, i === 0 ? ACCENT : PAPER);
    }
    b.rect(-2.8, -2.65, 3.9, 3.35, D, PAPER); // bar chart
    for (let i = 0; i < 10; i++) {
        const h = 0.5 + Math.abs(Math.sin(i * 1.7 + 0.6)) * 2.2;
        const col = i === 6 ? ACCENT : i % 3 === 0 ? VIOLET : PAPER;
        b.rect(-2.55 + i * 0.36, -2.4, 0.2, h, 40, col);
        b.fill(-2.55 + i * 0.36, -2.4, 0.2, h, 160, col);
    }
    b.rect(1.3, -0.6, 3.25, 1.3, D, PAPER); // donut
    b.arc(2.0, 0.05, 0.42, 0, 4.2, 70, ACCENT); b.arc(2.0, 0.05, 0.42, 4.2, 6.28, 70, VIOLET);
    for (let i = 0; i < 3; i++) b.line(2.7, 0.35 - i * 0.3, 3.4 + Math.random() * 0.8, 0.35 - i * 0.3, D, MUTED);
    b.rect(1.3, -2.65, 3.25, 1.85, D, PAPER); // approvals table
    for (let i = 0; i < 4; i++) {
        const y = -1.08 - i * 0.4;
        b.line(1.5, y, 2.9 + Math.random() * 0.4, y, D, MUTED);
        b.fill(3.75, y - 0.08, 0.6, 0.16, 110, i === 2 ? ACCENT : GREEN);
    }
    return b;
}

// phone-shaped dashboard for portrait screens (5.4 × 8.4)
function dashboardTall() {
    const b = new Bag(), D = 30;
    b.rect(-2.7, -4.2, 5.4, 8.4, D, PAPER);
    b.line(-2.7, 3.45, 2.7, 3.45, D, MUTED);
    b.fill(-2.45, 3.7, 1.3, 0.26, 90, ACCENT);
    [MUTED, MUTED].forEach((c, i) => b.arc(2.1 + i * 0.3, 3.83, 0.08, 0, 6.3, 80, c));
    for (let i = 0; i < 4; i++) { // 2×2 stat cards
        const x = -2.45 + (i % 2) * 2.5, y = 1.9 - Math.floor(i / 2) * 1.3;
        b.rect(x, y, 2.4, 1.15, D, PAPER);
        b.line(x + 0.2, y + 0.85, x + 1.1, y + 0.85, D, MUTED);
        b.fill(x + 0.2, y + 0.2, 0.6 + Math.random() * 0.6, 0.34, 110, i === 0 ? ACCENT : PAPER);
    }
    b.rect(-2.45, -1.55, 4.9, 2.1, D, PAPER); // bar chart
    for (let i = 0; i < 9; i++) {
        const h = 0.35 + Math.abs(Math.sin(i * 1.7 + 0.6)) * 1.35, col = i === 5 ? ACCENT : i % 3 === 0 ? VIOLET : PAPER;
        b.rect(-2.2 + i * 0.5, -1.35, 0.26, h, 40, col);
        b.fill(-2.2 + i * 0.5, -1.35, 0.26, h, 160, col);
    }
    b.rect(-2.45, -3.95, 4.9, 2.2, D, PAPER); // approvals list
    for (let i = 0; i < 4; i++) {
        const y = -2.12 - i * 0.48;
        b.line(-2.2, y, -0.6 + Math.random() * 0.8, y, D, MUTED);
        b.fill(1.35, y - 0.09, 0.85, 0.18, 120, i === 1 ? ACCENT : GREEN);
    }
    return b;
}

function database() {
    const b = new Bag(), R = 2.0, levels = [2.2, 0.75, -0.75, -2.2];
    const ring = (y, col, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; b.add(Math.cos(a) * R, y, Math.sin(a) * R, col); } };
    levels.forEach((y, i) => ring(y, i === 0 ? PAPER : ACCENT, 520));
    for (let i = 0; i < 700; i++) { // top lid
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
        b.add(Math.cos(a) * r, 2.2, Math.sin(a) * r, Math.random() < 0.3 ? VIOLET : MUTED);
    }
    for (let i = 0; i < 1500; i++) { // side wall
        const a = Math.random() * Math.PI * 2, y = -2.2 + Math.random() * 4.4;
        b.add(Math.cos(a) * R, y, Math.sin(a) * R, MUTED);
    }
    for (let i = 0; i < 36; i++) { // vertical seams
        const a = (i / 36) * Math.PI * 2;
        for (let j = 0; j < 22; j++) b.add(Math.cos(a) * R, -2.2 + Math.random() * 4.4, Math.sin(a) * R, MUTED);
    }
    for (let i = 0; i < 520; i++) { // orbiting records
        const a = Math.random() * Math.PI * 2, r = 3.1 + (Math.random() - 0.5) * 0.12;
        b.add(Math.cos(a) * r, Math.sin(a * 3) * 0.12, Math.sin(a) * r, i % 9 === 0 ? GREEN : ACCENT);
    }
    return b;
}

async function logo() {
    const b = new Bag(), cw = 1400, ch = 620, cv = document.createElement("canvas");
    cv.width = cw; cv.height = ch;
    const ctx = cv.getContext("2d");
    try { await document.fonts.load('700 480px "Bricolage Grotesque"'); } catch (e) {}
    ctx.font = '700 480px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    const wAZ = ctx.measureText("AZ").width, wDot = ctx.measureText(".").width, x0 = (cw - wAZ - wDot) / 2;
    ctx.fillStyle = "#fff"; ctx.fillText("AZ", x0, ch / 2 + 20);
    ctx.fillStyle = "#f00"; ctx.fillText(".", x0 + wAZ, ch / 2 + 20);
    const data = ctx.getImageData(0, 0, cw, ch).data, step = 4, scale = 7 / (wAZ + wDot); // logo is 7 units wide
    for (let y = 0; y < ch; y += step) for (let x = 0; x < cw; x += step) {
        const i = (y * cw + x) * 4;
        if (data[i + 3] < 128) continue;
        const dot = data[i + 1] < 100;
        const col = dot ? ACCENT : Math.random() < 0.12 ? ACCENT : Math.random() < 0.06 ? VIOLET : PAPER;
        b.add((x - cw / 2) * scale + (Math.random() - 0.5) * 0.02, -(y - ch / 2) * scale, (Math.random() - 0.5) * 0.3, col);
    }
    return b;
}

async function init() {
    const section = document.getElementById("morph"), canvas = document.getElementById("morphCanvas");
    if (!section || !canvas) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = innerWidth < 800;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true }); }
    catch (e) { section.classList.add("no-gl"); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); // full-screen pinned canvas: 1.5 keeps scroll smooth on retina

    const N = mobile ? 5200 : 10000;
    const shapes = [papers(mobile), mobile ? dashboardTall() : dashboard(), database(), await logo()].map((s) => s.take(N));

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(shapes[0].p, 3));
    ["p1", "p2", "p3"].forEach((k, i) => geo.setAttribute(k, new THREE.BufferAttribute(shapes[i + 1].p, 3)));
    ["c0", "c1", "c2", "c3"].forEach((k, i) => geo.setAttribute(k, new THREE.BufferAttribute(shapes[i].c, 3)));
    const rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) rnd[i] = Math.random();
    geo.setAttribute("aRand", new THREE.BufferAttribute(rnd, 1));
    geo.setAttribute("aGroup", new THREE.BufferAttribute(shapes[0].g, 1));

    const uniforms = {
        uProg: { value: 0 }, uTime: { value: 0 }, uSize: { value: mobile ? 34 : 38 }, uPR: { value: renderer.getPixelRatio() },
        uMotion: { value: reduce ? 0 : 1 }, uStageScale: { value: new THREE.Vector4(1, 1, 1, 1) }, uPush: { value: 0 }, uRadius: { value: 1.5 }, uMouse: { value: new THREE.Vector3(99, 99, 0) },
    };
    const points = new THREE.Points(geo, new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    points.frustumCulled = false;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.z = 14;
    scene.add(points);

    // layout: shape sits right of the captions on desktop, above them on mobile
    let vw = 1, vh = 1, narrow = false;
    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        vh = 2 * Math.tan(THREE.MathUtils.degToRad(17.5)) * camera.position.z; vw = vh * camera.aspect;
        narrow = camera.aspect < 0.9;
        const s = narrow ? Math.min(vw * 0.86 / 5.6, vh * 0.47 / 8.6) : Math.min(1, vw * 0.6 / 10, vh * 0.74 / 6.2);
        points.scale.setScalar(s);
        points.position.set(narrow ? 0 : vw * 0.17, narrow ? vh * 0.11 : 0, 0);
        // on portrait screens the wide AZ logo needs its own, smaller scale
        uniforms.uStageScale.value.set(1, 1, narrow ? Math.min(1, vw * 0.8 / (6.4 * s)) : 1, narrow ? Math.min(1, vw * 0.84 / (7 * s)) : 0.82);
        uniforms.uRadius.value = (narrow ? 1.1 : 1.6);
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

    // pointer → world point on z=0
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
    let pushT = 0, tilt = { x: 0, y: 0 };
    const move = (cx, cy) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        if (ray.ray.intersectPlane(plane, hit)) uniforms.uMouse.value.copy(hit);
        pushT = reduce ? 0 : 1; tilt.x = ndc.x; tilt.y = ndc.y;
    };
    section.addEventListener("pointermove", (e) => move(e.clientX, e.clientY));
    section.addEventListener("touchmove", (e) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY); }, { passive: true });
    section.addEventListener("pointerleave", () => { pushT = 0; tilt.x = tilt.y = 0; });
    section.addEventListener("touchend", () => { pushT = 0; }, { passive: true });

    // scroll → stage
    const steps = [...section.querySelectorAll(".morph__step")], ticks = [...section.querySelectorAll(".morph__ticks li")];
    const bar = section.querySelector(".morph__bar i"), num = section.querySelector(".morph__num");
    let target = 0, active = -1;
    function readScroll() {
        const r = section.getBoundingClientRect(), span = r.height - innerHeight;
        const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
        const k = Math.min(3, Math.max(0, p * 3.5 - 0.25));
        const base = Math.floor(k);
        target = base >= 3 ? 3 : base + THREE.MathUtils.smoothstep(k - base, 0.15, 0.85);
        if (bar) bar.style.transform = `scaleX(${p})`;
        const a = Math.min(3, Math.round(target));
        if (a !== active) {
            active = a;
            steps.forEach((s, i) => s.classList.toggle("on", i === a));
            ticks.forEach((s, i) => s.classList.toggle("on", i <= a));
            if (num) num.textContent = String(a + 1).padStart(2, "0");
        }
    }
    addEventListener("scroll", readScroll, { passive: true });
    readScroll();
    uniforms.uProg.value = target;

    let visible = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "100px" }).observe(section);
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 1 / 30);
        if (!visible) return;
        readScroll();
        const k = reduce ? 1 : 1 - Math.exp(-dt * 4.5);
        uniforms.uProg.value += (target - uniforms.uProg.value) * k;
        uniforms.uPush.value += (pushT - uniforms.uPush.value) * (1 - Math.exp(-dt * 6));
        uniforms.uTime.value += dt;
        points.rotation.y += ((reduce ? 0 : tilt.x * 0.18) - points.rotation.y) * 0.05;
        points.rotation.x += ((reduce ? 0 : -tilt.y * 0.12) - points.rotation.x) * 0.05;
        renderer.render(scene, camera);
    });
    section.classList.add("ready");
}

init();
