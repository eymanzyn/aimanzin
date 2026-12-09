// Interactive 3D visitor pass for the hero: hangs on a lanyard, swings when dragged,
// spins when flicked, and "scans" its (real) QR code when clicked.
import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";
import { RoomEnvironment } from "https://unpkg.com/three@0.160.0/examples/jsm/environments/RoomEnvironment.js";

const LINKEDIN = "https://www.linkedin.com/in/muhammad-aiman-mohd-zin/";
const EMAIL = "aimanzin02@gmail.com";

const wrap = document.getElementById("pass3d");
const canvas = document.getElementById("passCanvas");
const granted = document.getElementById("granted");
const hint = document.getElementById("passHint");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(hover: none)").matches;

// ---------- Card dimensions (CR80 portrait) ----------
const W = 1.62, H = W * 86 / 54, R = 0.11, D = 0.022;
const HOLE_TOP = 0.15;        // slot distance from the top edge
const L = 2.15;               // lanyard length: anchor → slot
const ANCHOR_Y = 3.25;
const TW = 1024, TH = 1631;   // texture size (same ratio as the card)
const QR = { x: 614, y: 1040, s: 340 }; // QR square on the front texture, in px

async function main() {
    if (!wrap || !canvas) return;
    if (touch && hint) hint.textContent = "Swipe to swing · Tap the QR to scan";
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) { wrap.classList.add("off"); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.z = 7;

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(2, 3, 5);
    scene.add(key);
    const rim = new THREE.PointLight(0xff7a45, 8, 12);
    rim.position.set(-2.6, 1.2, -1.2);
    scene.add(rim);
    const flash = new THREE.PointLight(0x5ff08f, 0, 8);
    flash.position.set(0, 0, 2.2);
    scene.add(flash);

    // ---------- Assets ----------
    const photo = await loadImage("aiman.jpeg");
    await Promise.race([
        Promise.all([
            document.fonts.load('700 100px "Bricolage Grotesque"'),
            document.fonts.load('500 30px "JetBrains Mono"'),
        ]).catch(() => {}),
        new Promise((r) => setTimeout(r, 1500)),
    ]);

    const frontCanvas = document.createElement("canvas");
    frontCanvas.width = TW; frontCanvas.height = TH;
    const backCanvas = document.createElement("canvas");
    backCanvas.width = TW; backCanvas.height = TH;
    drawFront(frontCanvas.getContext("2d"), photo, false);
    drawBack(backCanvas.getContext("2d"));
    const aniso = renderer.capabilities.getMaxAnisotropy();
    const frontTex = makeTex(frontCanvas, aniso);
    const backTex = makeTex(backCanvas, aniso);

    // ---------- Card geometry ----------
    const shape = roundedRect(W, H, R, 0, 0, THREE.Shape);
    shape.holes.push(roundedRect(0.34, 0.075, 0.0375, 0, H / 2 - HOLE_TOP, THREE.Path));

    const faceGeo = new THREE.ShapeGeometry(shape, 16);
    const pos = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + W / 2) / W, (pos.getY(i) + H / 2) / H);

    const laminate = { roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.22, envMapIntensity: 0.45 };
    const front = new THREE.Mesh(faceGeo, new THREE.MeshPhysicalMaterial({ map: frontTex, ...laminate }));
    front.position.z = D / 2 + 0.0006;
    const back = new THREE.Mesh(faceGeo, new THREE.MeshPhysicalMaterial({ map: backTex, ...laminate }));
    back.rotation.y = Math.PI;
    back.position.z = -(D / 2 + 0.0006);
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, curveSegments: 16 });
    bodyGeo.translate(0, 0, -D / 2);
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.6 }));

    const card = new THREE.Group();
    card.add(body, front, back);
    card.position.y = -(H / 2 - HOLE_TOP);

    // Laser scanner (child of the card, over the QR)
    const qrC = texToLocal(QR.x + QR.s / 2, QR.y + QR.s / 2);
    const qrH = (QR.s / TH) * H, qrW = (QR.s / TW) * W;
    const laser = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(qrW * 1.12, 0.012), new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(qrW * 1.12, 0.16), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff3b2f, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    laser.add(glow, beam);
    laser.position.set(qrC.x, qrC.y, D / 2 + 0.004);
    laser.visible = false;
    card.add(laser);

    // Metal ring through the slot + clasp
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.28 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.013, 12, 40), metal);
    ring.rotation.y = Math.PI / 2;
    ring.position.y = 0.035;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.035), metal);
    clasp.position.y = 0.17;

    const holder = new THREE.Group();   // twists around the lanyard
    holder.add(card, ring, clasp);
    holder.position.y = -L;

    const pivot = new THREE.Group();    // swings from the anchor
    pivot.position.y = ANCHOR_Y;
    pivot.add(holder);
    scene.add(pivot);

    // Lanyard straps
    const strapTex = strapTexture();
    const strapMat = new THREE.MeshStandardMaterial({ map: strapTex, roughness: 0.7, side: THREE.DoubleSide });
    const straps = [-1, 1].map((s) => {
        const seg = 28, g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((seg + 1) * 2 * 3), 3));
        const uvs = new Float32Array((seg + 1) * 2 * 2), idx = [];
        for (let i = 0; i <= seg; i++) {
            const v = (i / seg) * (L / 0.8);
            uvs.set([0, v, 1, v], i * 4);
            if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, strapMat);
        pivot.add(m);
        return { mesh: m, side: s, seg };
    });
    const tmp = { d: new THREE.Vector3(), n1: new THREE.Vector3(), p: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() };
    function updateStraps(twist) {
        straps.forEach(({ mesh, side, seg }) => {
            const posA = mesh.geometry.attributes.position;
            tmp.a.set(side * 0.3, 0, 0);
            tmp.b.set(side * 0.045 * Math.cos(twist), -L + 0.245, -side * 0.045 * Math.sin(twist));
            tmp.d.subVectors(tmp.b, tmp.a).normalize();
            tmp.n1.set(tmp.d.y, -tmp.d.x, 0).normalize();
            for (let i = 0; i <= seg; i++) {
                const t = i / seg, ang = twist * t * t;
                tmp.p.lerpVectors(tmp.a, tmp.b, t);
                const wx = tmp.n1.x * Math.cos(ang) * 0.065, wy = tmp.n1.y * Math.cos(ang) * 0.065, wz = Math.sin(ang) * 0.065;
                posA.setXYZ(i * 2, tmp.p.x - wx, tmp.p.y - wy, tmp.p.z - wz);
                posA.setXYZ(i * 2 + 1, tmp.p.x + wx, tmp.p.y + wy, tmp.p.z + wz);
            }
            posA.needsUpdate = true;
            mesh.geometry.computeVertexNormals();
            mesh.geometry.computeBoundingSphere();
        });
    }

    // ---------- Sizing ----------
    // The canvas can be wider than the wrapper (CSS bleeds it to the left), so a hard swing
    // never gets clipped. The camera still frames the wrapper; setViewOffset just widens the window.
    function resize() {
        const w = wrap.clientWidth, h = wrap.clientHeight;
        if (!w || !h) return;
        const cw = Math.max(w, canvas.clientWidth), bleed = cw - w;
        renderer.setSize(cw, h, false);
        camera.aspect = w / h;
        camera.position.z = 7 * Math.max(1, 0.78 / camera.aspect);
        if (bleed > 0) camera.setViewOffset(w, h, -bleed, 0, cw, h); else camera.clearViewOffset();
        camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(wrap); ro.observe(canvas);
    resize();

    // ---------- Physics state ----------
    const G = 9.8;
    const st = { theta: 0, thetaV: 0, phi: 0, phiV: 0, twist: 0, twistV: 0, drop: reduce ? 0 : 4.5, dropV: 0, started: reduce };
    let dragging = false, down = null, lastPX = 0, lookX = 0, lookY = 0, inside = false, mode = null;
    let scanning = 0, isGranted = false, flashT = 0;

    // ---------- Pointer ----------
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hitP = new THREE.Vector3();
    function setNDC(e) {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
    }
    function pick() {
        const h = ray.intersectObjects([front, back, body], false)[0];
        if (!h) return null;
        if (h.object === front && h.uv) {
            const px = h.uv.x * TW, py = (1 - h.uv.y) * TH;
            if (px > QR.x - 20 && px < QR.x + QR.s + 20 && py > QR.y - 20 && py < QR.y + QR.s + 20) return "scan";
        }
        return "drag";
    }
    function setMode(m) {
        if (m === mode) return;
        mode = m;
        canvas.style.cursor = dragging ? "grabbing" : m === "scan" ? "pointer" : m ? "grab" : "";
        dispatchEvent(new CustomEvent("pass:hover", { detail: dragging ? "drag" : m }));
    }

    canvas.addEventListener("pointermove", (e) => {
        setNDC(e);
        inside = true;
        lookX = ndc.x; lookY = ndc.y;
        if (dragging) {
            if (ray.ray.intersectPlane(plane, hitP)) {
                const dx = hitP.x - pivot.position.x, dy = pivot.position.y - hitP.y;
                const nt = Math.max(-1.25, Math.min(1.25, Math.atan2(dx, Math.max(0.2, dy))));
                const v = (nt - st.theta) * 60;
                st.thetaV += (v - st.thetaV) * 0.5;
                st.theta = nt;
            }
            st.twistV += (e.clientX - lastPX) * 0.018;
            lastPX = e.clientX;
        } else setMode(pick());
    });
    canvas.addEventListener("pointerleave", () => { inside = false; if (!dragging) setMode(null); });
    canvas.addEventListener("pointerdown", (e) => {
        setNDC(e);
        const m = pick();
        if (!m) return;
        dragging = true;
        down = { x: e.clientX, y: e.clientY, t: performance.now(), m };
        lastPX = e.clientX;
        canvas.setPointerCapture(e.pointerId);
        mode = null; setMode(m);
    });
    const release = (e, cancelled) => {
        if (!dragging) return;
        dragging = false;
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (!cancelled && moved < 7 && performance.now() - down.t < 400) {
            if (down.m === "scan") scan();
            else { st.twistV += 13 * (Math.random() < 0.5 ? -1 : 1); st.thetaV += (Math.random() - 0.5) * 1.5; }
        }
        mode = null;
        setNDC(e); setMode(inside ? pick() : null);
    };
    canvas.addEventListener("pointerup", (e) => release(e, false));
    canvas.addEventListener("pointercancel", (e) => release(e, true));

    // ---------- Scan ----------
    let audio = null;
    function beep() {
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            [[1046, 0], [1568, 0.13]].forEach(([f, d]) => {
                const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
                o.type = "square"; o.frequency.value = f;
                g.gain.setValueAtTime(0.0001, t);
                g.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
                o.connect(g).connect(audio.destination);
                o.start(t); o.stop(t + 0.12);
            });
        } catch (e) {}
    }
    function scan() {
        if (scanning) return;
        if (Math.cos(st.twist) < 0.4) { st.twistV += 6; return; } // facing away: nudge it round first
        scanning = performance.now();
    }
    function onGranted() {
        beep();
        flashT = 1;
        if (!isGranted) {
            isGranted = true;
            drawFront(frontCanvas.getContext("2d"), photo, true);
            frontTex.needsUpdate = true;
        }
        st.thetaV += 0.8;
        granted.classList.remove("show"); void granted.offsetWidth; granted.classList.add("show");
        hint.textContent = "Scan the QR with your phone to connect";
        clearTimeout(onGranted.t);
        onGranted.t = setTimeout(() => granted.classList.remove("show"), 4200);
    }

    // ---------- Loop ----------
    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(wrap);
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 1 / 30), t = clock.elapsedTime;
        if (!visible) return;
        if (!st.started && document.documentElement.classList.contains("ready")) { st.started = true; st.thetaV = 0.9; st.twistV = 3; }
        if (st.started && !reduce) {
            st.dropV += (-70 * st.drop - 7 * st.dropV) * dt;
            st.drop += st.dropV * dt;
            if (!dragging) {
                st.thetaV += (-(G / L) * Math.sin(st.theta) - 0.85 * st.thetaV + Math.sin(t * 0.7) * 0.05) * dt;
                st.theta += st.thetaV * dt;
            }
            const twT = inside && !dragging ? lookX * 0.35 : 0;
            st.twistV += (-7 * (st.twist - twT) - 1.05 * st.twistV) * dt;
            st.twist += st.twistV * dt;
            const phT = inside ? -lookY * 0.12 : 0;
            st.phiV += (-9 * (st.phi - phT) - 2.4 * st.phiV) * dt;
            st.phi += st.phiV * dt;
        }
        pivot.position.y = ANCHOR_Y + st.drop;
        pivot.rotation.set(st.phi, 0, st.theta);
        holder.rotation.y = st.twist;
        updateStraps(st.twist);

        // laser: full sweep while scanning, faint idle sweep while hovering the QR
        if (scanning) {
            const p = (performance.now() - scanning) / 1150;
            laser.visible = true;
            laser.position.y = qrC.y + Math.cos(p * Math.PI * 2) * (qrH / 2) * 0.95;
            beam.material.opacity = 1; glow.material.opacity = 0.85;
            if (p >= 1) { scanning = 0; laser.visible = false; onGranted(); }
        } else if (mode === "scan" && !dragging) {
            laser.visible = true;
            laser.position.y = qrC.y + Math.sin(t * 3) * (qrH / 2) * 0.95;
            beam.material.opacity = 0.55; glow.material.opacity = 0.35;
        } else laser.visible = false;

        flashT = Math.max(0, flashT - dt * 1.4);
        flash.intensity = flashT * 14;
        rim.position.x = -2.6 + Math.sin(t * 0.5) * 0.6;
        renderer.render(scene, camera);
    });
    wrap.classList.add("on");
}

// ---------- Helpers ----------
function roundedRect(w, h, r, cx, cy, Kind) {
    const s = new Kind(), x = cx - w / 2, y = cy - h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
}
function texToLocal(px, py) { return { x: (px / TW - 0.5) * W, y: (0.5 - py / TH) * H }; }
function makeTex(c, aniso) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
}
function loadImage(src) {
    return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const MONO = '"JetBrains Mono", Consolas, monospace', SANS = '"Bricolage Grotesque", system-ui, sans-serif';

function drawFront(ctx, photo, ok) {
    ctx.clearRect(0, 0, TW, TH);
    const bg = ctx.createLinearGradient(0, 0, TW, TH);
    bg.addColorStop(0, "#f6f4ef"); bg.addColorStop(1, "#e9e5dc");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, TW, TH);
    // subtle guilloche lines
    ctx.strokeStyle = "rgba(0,0,0,0.035)"; ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse(TW * 0.9, TH * 0.55, 40 + i * 26, 20 + i * 18, -0.5, 0, Math.PI * 2); ctx.stroke(); }

    // top band
    ctx.fillStyle = "#0b0b0e"; ctx.fillRect(0, 0, TW, 300);
    ctx.fillStyle = "#ff7a45"; ctx.fillRect(0, 300, TW, 12);
    ctx.fillStyle = "#f3f1ec"; ctx.font = `700 58px ${SANS}`; ctx.textBaseline = "alphabetic";
    ctx.fillText("AIMAN.DEV", 70, 250);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ff7a45"; ctx.font = `500 30px ${MONO}`; ctx.fillText("VISITOR PASS", TW - 70, 206);
    ctx.fillStyle = "#8f8c85"; ctx.font = `400 26px ${MONO}`; ctx.fillText("PAS PELAWAT", TW - 70, 248);
    ctx.textAlign = "left";

    // photo
    const px = 70, py = 380, pw = 300, ph = 380;
    ctx.save(); rr(ctx, px, py, pw, ph, 26); ctx.clip();
    if (photo) {
        const sc = Math.max(pw / photo.width, ph / photo.height), sw = pw / sc, sh = ph / sc;
        ctx.drawImage(photo, (photo.width - sw) * 0.45, (photo.height - sh) * 0.18, sw, sh, px, py, pw, ph);
    } else { ctx.fillStyle = "#cfcac0"; ctx.fillRect(px, py, pw, ph); }
    ctx.restore();

    // fields
    const field = (label, value, y) => {
        ctx.fillStyle = "#8a867e"; ctx.font = `500 24px ${MONO}`; ctx.fillText(label, 420, y);
        ctx.fillStyle = "#121216"; ctx.font = `600 42px ${SANS}`; ctx.fillText(value, 420, y + 52);
    };
    field("NO. ID", "AZ-0226", 420);
    field("ROLE / JAWATAN", "Full-stack Dev", 545);
    field("ACCESS / AKSES", "All areas", 670);

    ctx.fillStyle = "#0b0b0e"; ctx.font = `700 124px ${SANS}`; ctx.fillText("Aiman Zin", 64, 905);
    ctx.fillStyle = "#6f6b64"; ctx.font = `500 30px ${MONO}`; ctx.fillText("Laravel · Vue · Tailwind — Malaysia", 72, 960);
    ctx.fillStyle = "rgba(0,0,0,0.14)"; ctx.fillRect(70, 1000, TW - 140, 2);

    // status chip
    const col = ok ? "#1f9d55" : "#d98a1c";
    ctx.fillStyle = ok ? "rgba(31,157,85,0.12)" : "rgba(217,138,28,0.12)";
    rr(ctx, 70, 1052, 470, 70, 35); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(110, 1087, 11, 0, Math.PI * 2); ctx.fill();
    ctx.font = `600 28px ${MONO}`; ctx.fillText(ok ? "ACCESS GRANTED" : "AWAITING SCAN", 136, 1097);

    ctx.fillStyle = "#6f6b64"; ctx.font = `500 25px ${MONO}`;
    ["SCAN TO CONNECT →", "LINKEDIN / AIMAN ZIN", "VALID: OPEN-ENDED", "ISSUED: 2026"].forEach((s, i) => ctx.fillText(s, 72, 1190 + i * 46));

    // QR (real)
    ctx.fillStyle = "#ffffff"; rr(ctx, QR.x, QR.y, QR.s, QR.s, 22); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.12)"; ctx.lineWidth = 2; rr(ctx, QR.x, QR.y, QR.s, QR.s, 22); ctx.stroke();
    try {
        const q = window.qrcode(0, "M"); q.addData(LINKEDIN); q.make();
        const n = q.getModuleCount(), pad = 26, cell = (QR.s - pad * 2) / n;
        ctx.fillStyle = "#0b0b0e";
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c))
            ctx.fillRect(QR.x + pad + c * cell, QR.y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
    } catch (e) {
        ctx.fillStyle = "#0b0b0e"; ctx.font = `600 30px ${MONO}`; ctx.textAlign = "center"; ctx.fillText("QR", QR.x + QR.s / 2, QR.y + QR.s / 2); ctx.textAlign = "left";
    }

    // bottom band
    ctx.fillStyle = "#ff7a45"; ctx.fillRect(0, 1460, TW, TH - 1460);
    ctx.fillStyle = "#0b0b0e"; ctx.font = `600 30px ${MONO}`; ctx.textAlign = "center";
    ctx.fillText("BACKEND · FRONTEND · DATABASE", TW / 2, 1560);
    ctx.textAlign = "left";
}

function drawBack(ctx) {
    ctx.fillStyle = "#0d0d10"; ctx.fillRect(0, 0, TW, TH);
    ctx.fillStyle = "#ff7a45"; ctx.fillRect(0, 300, TW, 6);
    ctx.fillStyle = "#f3f1ec"; ctx.font = `700 70px ${SANS}`; ctx.fillText("Terms of access", 70, 440);
    ctx.fillStyle = "#8f8c85"; ctx.font = `500 26px ${MONO}`; ctx.fillText("THE HOLDER OF THIS PASS SHIPS WITH:", 72, 500);
    const rows = [["01", "Laravel · PHP 8.3"], ["02", "Vue 3 · Inertia · TypeScript"], ["03", "MySQL · PDF · Excel I/O"], ["04", "Git · GitLab MR · Docker"]];
    rows.forEach(([n, s], i) => {
        const y = 590 + i * 86;
        ctx.fillStyle = "rgba(243,241,236,0.12)"; ctx.fillRect(70, y - 52, TW - 140, 2);
        ctx.fillStyle = "#ff7a45"; ctx.font = `500 28px ${MONO}`; ctx.fillText(n, 72, y);
        ctx.fillStyle = "#f3f1ec"; ctx.font = `500 40px ${SANS}`; ctx.fillText(s, 150, y);
    });
    ctx.fillStyle = "#8f8c85"; ctx.font = `500 26px ${MONO}`; ctx.fillText("IF FOUND, PLEASE RETURN TO:", 72, 1000);
    ctx.fillStyle = "#f3f1ec"; ctx.font = `600 50px ${SANS}`; ctx.fillText(EMAIL, 70, 1066);
    // barcode
    let x = 72;
    const code = "AZ-0226-DEV-2026";
    for (let i = 0; x < TW - 80; i++) {
        const c = code.charCodeAt(i % code.length) + i * 7, w = 3 + (c % 4) * 3;
        ctx.fillStyle = "#f3f1ec"; ctx.fillRect(x, 1140, w, 150);
        x += w + 4 + ((c >> 2) % 3) * 4;
    }
    ctx.fillStyle = "#6b6862"; ctx.font = `400 24px ${MONO}`; ctx.fillText(code, 72, 1330);
    ctx.fillStyle = "#f3f1ec"; ctx.font = `italic 400 92px Georgia, serif`; ctx.fillText("Aiman", 72, 1500);
    ctx.fillStyle = "rgba(243,241,236,0.3)"; ctx.fillRect(72, 1520, 380, 2);
    ctx.fillStyle = "#6b6862"; ctx.font = `400 22px ${MONO}`; ctx.fillText("HOLDER'S SIGNATURE", 72, 1560);
    ctx.textAlign = "right"; ctx.fillText("PROPERTY OF AIMAN.DEV", TW - 72, 1560); ctx.textAlign = "left";
}

function strapTexture() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ff7a45"; ctx.fillRect(0, 0, 128, 512);
    ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(0, 0, 10, 512); ctx.fillRect(118, 0, 10, 512);
    ctx.save(); ctx.translate(64, 256); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#0b0b0e"; ctx.font = `600 40px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("AIMAN.DEV ✦", 0, 0);
    ctx.restore();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}
function glowTexture() {
    const c = document.createElement("canvas"); c.width = 8; c.height = 128;
    const ctx = c.getContext("2d"), g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 128);
    return new THREE.CanvasTexture(c);
}

main();
