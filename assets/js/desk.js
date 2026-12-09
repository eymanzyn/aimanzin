// "The desk": a low-poly workspace built from primitives. Scroll moves the camera
// through four shots; the monitor cycles real projects and everything on the desk is clickable.
import * as THREE from "three";

const PROJECTS = [
    { t: "NetSmart HR System", d: "Leave, claims, overtime and payroll in one portal, with four role-based views.", href: "projects/netsmart-hr.html", url: "hr.netsmart.my/dashboard", img: "assets/projects/02b-dashboard-hr.png" },
    { t: "Visitor Access Control", d: "Time-limited QR passes on WhatsApp, scanned in and out at the gate.", href: "projects/access-control.html", url: "acs.app/visitors", img: "assets/projects/acs-1.png" },
    { t: "SMBP Enhancement", d: "Features and fixes for the national scout membership system, shipped via GitLab.", href: "projects/smbp.html", url: "gitlab.com/smbp/-/commits/main",
      term: [["$ git log --author=aiman --oneline", "#a29f97"], ["f9998dc  admin login lockout", "#f3f1ec", "#ff7a45"], ["429086d  search ahli di login page", "#f3f1ec", "#ff7a45"], ["a13f074  add daerah/kumpulan filter", "#f3f1ec", "#ff7a45"], ["10697a6  carta laporan", "#f3f1ec", "#ff7a45"], ["804009e  fix time zone", "#f3f1ec", "#ff7a45"], ["✓ merged into main", "#5ff08f"]] },
    { t: "Takaful Hibah Calculator", d: "Pick a term and ages, and contributions update instantly. No framework.", href: "projects/takaful-hibah.html", url: "takaful-hibah.netlify.app", img: "assets/projects/takaful-1.png" },
    { t: "MPRC Procurement", d: "Requisitions, quotations and tenders, every approval tracked from verifier to CEO.", href: "projects/mprc.html", url: "procurement.mprc.gov.my",
      term: [["$ php artisan procurement:trace RFQ", "#a29f97"], ["PR  requisition created", "#f3f1ec", "#ff7a45"], ["PR  verifier → head of HRCS", "#f3f1ec", "#ff7a45"], ["QE  quotation enquiry sent", "#f3f1ec", "#ff7a45"], ["SQ  summary of quotation approved", "#f3f1ec", "#ff7a45"], ["PO  PO/SO emailed to vendor", "#f3f1ec", "#ff7a45"], ["✓ Procurement complete", "#5ff08f"]] },
];
const LINES = {
    duck: ["Quack. Have you read the error message?", "Quack. It's a missing semicolon.", "Quack. Works on my machine.", "Quack. Did you clear the cache?", "Quack. Check the .env."],
    mug: ["Productivity +12%.", "Still fine.", "Hands slightly shaking.", "php artisan optimize:clear me.", "Okay, last one."],
    plant: ["Watered 🌱 Still alive, unlike that legacy code.", "It grows one leaf per merged MR.", "Photosynthesis: the original cron job."],
};
const ACCENT = 0xff7a45, PAPER = 0xefece4;
const rand = (a, b) => a + Math.random() * (b - a);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, ...o });
function mesh(geo, m, x = 0, y = 0, z = 0) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    return o;
}
const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
function rod(a, b, r, m) {
    const len = a.distanceTo(b), o = mesh(new THREE.CylinderGeometry(r, r, len, 8), m);
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    return o;
}
function canvasTex(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
const tagged = (obj, act) => { obj.traverse((o) => { o.userData.act = act; }); return obj; };

// ---------- screen ----------
const SW = 1280, SH = 828, BAR = 48;
function paintProject(g, P, img) {
    g.fillStyle = "#0c0c10"; g.fillRect(0, 0, SW, SH);
    if (img) {
        const s = Math.max(SW / img.width, (SH - BAR) / img.height);
        g.drawImage(img, (SW - img.width * s) / 2, BAR, img.width * s, img.height * s);
    } else if (P.term) {
        g.fillStyle = "#0e0e13"; g.fillRect(0, BAR, SW, SH - BAR);
        g.font = '500 34px "JetBrains Mono", monospace'; g.textBaseline = "top";
        P.term.forEach(([txt, col, head], i) => {
            const y = BAR + 70 + i * 74;
            if (head) {
                const [a, ...rest] = txt.split("  ");
                g.fillStyle = head; g.fillText(a, 70, y);
                g.fillStyle = col; g.fillText("  " + rest.join("  "), 70 + g.measureText(a).width, y);
            } else { g.fillStyle = col; g.fillText(txt, 70, y); }
        });
        g.fillStyle = "#f3f1ec"; g.fillRect(70, BAR + 70 + P.term.length * 74, 20, 38);
    }
    // browser chrome
    g.fillStyle = "#17171d"; g.fillRect(0, 0, SW, BAR);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(28 + i * 24, BAR / 2, 7, 0, 7); g.fill(); });
    g.fillStyle = "#0c0c10"; g.beginPath(); g.roundRect(140, 11, SW - 280, 26, 13); g.fill();
    g.font = '400 15px "JetBrains Mono", monospace'; g.fillStyle = "#8a877f"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(P.url, SW / 2, BAR / 2 + 1);
    g.textAlign = "left";
}

// ---------- sound ----------
let ac, quackBuf = null, quackLoad = null;
// The meme quack, trimmed to the quack itself.
function loadQuack() {
    quackLoad = quackLoad || fetch("assets/audio/quack.wav?v=2")
        .then((r) => r.arrayBuffer())
        .then((b) => new Promise((res, rej) => ac.decodeAudioData(b, res, rej)))
        .then((buf) => { quackBuf = buf; })
        .catch(() => { quackLoad = null; });
    return quackLoad;
}
function quack() {
    try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === "suspended") ac.resume();
        const play = () => {
            if (!quackBuf) return;
            const s = ac.createBufferSource(), g = ac.createGain();
            s.buffer = quackBuf;
            g.gain.value = 0.8;
            s.connect(g).connect(ac.destination);
            s.start();
        };
        if (quackBuf) play(); else loadQuack()?.then(play);
    } catch (e) {}
}

async function init() {
    const section = document.getElementById("desk"), canvas = document.getElementById("deskCanvas");
    if (!section || !canvas) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
    catch (e) { section.classList.add("no-gl"); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); // full-screen pinned canvas: 1.5 keeps scroll smooth on retina
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x060608, 16, 34);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);

    // lights
    const hemi = new THREE.HemisphereLight(0xc4cbff, 0x1a120c, 0.55);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xdfe4ff, 0.9);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 30 });
    key.shadow.bias = -0.0008;
    scene.add(key);

    // desk
    const wood = mat(0x2e221b, { roughness: 0.62 }), metal = mat(0x18181e, { roughness: 0.4, metalness: 0.5 });
    scene.add(box(8.4, 0.16, 3.8, wood, 0, -0.08, 0));
    scene.add(box(8.42, 0.03, 0.04, mat(0x4a372b), 0, -0.02, 1.9));
    for (const [x, z] of [[-3.9, -1.6], [3.9, -1.6], [-3.9, 1.6], [3.9, 1.6]]) scene.add(box(0.14, 3.2, 0.14, metal, x, -1.76, z));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -3.36; floor.receiveShadow = true;
    scene.add(floor);

    // monitor
    const dark = mat(0x111116, { roughness: 0.35, metalness: 0.4 });
    const monitor = new THREE.Group();
    monitor.position.set(0, 0, -1.15);
    monitor.add(box(1.15, 0.06, 0.66, dark, 0, 0.03, 0));
    monitor.add(box(0.16, 1.05, 0.1, dark, 0, 0.56, -0.14));
    monitor.add(box(3.58, 2.38, 0.1, dark, 0, 1.5, 0));
    monitor.add(box(2.2, 1.4, 0.16, dark, 0, 1.5, -0.12));
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = SW; screenCanvas.height = SH;
    const sg = screenCanvas.getContext("2d");
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = 8;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    screen.position.set(0, 1.52, 0.052);
    monitor.add(tagged(screen, "screen"));
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), new THREE.MeshStandardMaterial({
        roughness: 0.9, map: canvasTex(256, 256, (g, w, h) => {
            g.fillStyle = "#ffd166"; g.fillRect(0, 0, w, h);
            g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(0, 0, w, 40);
            g.fillStyle = "#2b2116"; g.font = '600 52px "Bricolage Grotesque", sans-serif'; g.textAlign = "center";
            g.fillText("ship it", w / 2, 128); g.fillStyle = "#d9480f"; g.fillText("✓", w / 2, 196);
        }),
    }));
    note.position.set(1.6, 0.62, 0.058); note.rotation.z = -0.14;
    monitor.add(note);
    const glow = new THREE.PointLight(0x9db4ff, 5, 7, 1.6);
    glow.position.set(0, 1.5, 0.9);
    monitor.add(glow);
    scene.add(monitor);

    // keyboard
    const kb = new THREE.Group();
    kb.position.set(-0.2, 0, 0.6); kb.rotation.y = 0.03;
    kb.add(box(2.78, 0.09, 0.94, mat(0x16161b, { roughness: 0.5 }), 0, 0.045, 0));
    const keyGeo = new THREE.BoxGeometry(0.152, 0.07, 0.152), keys = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) {
        if (r === 4 && c > 3 && c < 11) { if (c === 4) keys.push({ x: (7 - 7) * 0.175, z: r, sx: 7 * 0.175 / 0.152 + 0.9 }); continue; }
        keys.push({ x: (c - 7) * 0.175, z: r, sx: 1, accent: (r === 0 && c === 0) || (r === 2 && c === 14) });
    }
    const keyMesh = new THREE.InstancedMesh(keyGeo, new THREE.MeshStandardMaterial({ roughness: 0.55 }), keys.length);
    keyMesh.castShadow = keyMesh.receiveShadow = true;
    const kc = new THREE.Color(), km = new THREE.Matrix4(), kq = new THREE.Quaternion();
    keys.forEach((k, i) => { k.down = 0; keyMesh.setColorAt(i, kc.set(k.accent ? ACCENT : 0x2a2a33)); });
    const placeKeys = () => keys.forEach((k, i) => {
        km.compose(V(k.x, 0.125 - k.down * 0.045, (k.z - 2) * 0.175), kq, V(k.sx, 1, 1));
        keyMesh.setMatrixAt(i, km);
    });
    placeKeys();
    kb.add(keyMesh);
    scene.add(tagged(kb, "keyboard"));

    // mouse + pad
    scene.add(box(1.15, 0.02, 0.95, mat(0x0f0f13, { roughness: 0.95 }), 1.95, 0.01, 0.62));
    const mouse = mesh(new THREE.SphereGeometry(0.17, 12, 8), mat(0x22222a, { roughness: 0.4 }), 1.95, 0.06, 0.62);
    mouse.scale.set(1, 0.5, 1.45);
    scene.add(tagged(mouse, "keyboard"));

    // mug + steam
    const mug = new THREE.Group();
    mug.position.set(2.95, 0, -0.2);
    const mugMat = mat(ACCENT, { roughness: 0.35, flatShading: false, side: THREE.DoubleSide });
    mug.add(mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.7, 20, 1, true), mugMat, 0, 0.35, 0));
    mug.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 20), mugMat, 0, 0.01, 0));
    mug.add(mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.02, 20), mat(0x2a150b, { roughness: 0.15, flatShading: false }), 0, 0.6, 0));
    const handle = mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 16, Math.PI), mugMat, 0.29, 0.36, 0);
    handle.rotation.z = -Math.PI / 2;
    mug.add(handle);
    mug.rotation.y = -0.6;
    scene.add(tagged(mug, "mug"));
    const STEAM = 36, steamPos = new Float32Array(STEAM * 3), steamSeed = Float32Array.from({ length: STEAM }, () => Math.random());
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
    const puff = canvasTex(64, 64, (g) => {
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    const steamMat = new THREE.PointsMaterial({ size: 0.34, map: puff, transparent: true, opacity: 0.35, depthWrite: false, color: 0xd9dce8 });
    const steam = new THREE.Points(steamGeo, steamMat);
    steam.position.set(2.95, 0.62, -0.2);
    scene.add(steam);
    let steamBoost = 0;

    // rubber duck
    const duck = new THREE.Group();
    duck.position.set(-1.85, 0, 0.85); duck.rotation.y = -1.97;
    const yellow = mat(0xffd23f, { roughness: 0.45 });
    const dBody = mesh(new THREE.SphereGeometry(0.3, 12, 9), yellow, 0, 0.25, 0); dBody.scale.set(1.3, 0.85, 1); duck.add(dBody);
    duck.add(mesh(new THREE.SphereGeometry(0.19, 12, 9), yellow, 0.22, 0.58, 0));
    const beak = mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(ACCENT, { roughness: 0.4 }), 0.42, 0.55, 0); beak.scale.set(1.6, 0.5, 1.1); duck.add(beak);
    for (const s of [-1, 1]) duck.add(mesh(new THREE.SphereGeometry(0.03, 6, 5), mat(0x0b0b0e, { roughness: 0.2 }), 0.33, 0.65, s * 0.1));
    const tail = mesh(new THREE.ConeGeometry(0.1, 0.22, 6), yellow, -0.38, 0.38, 0); tail.rotation.z = 0.9; duck.add(tail);
    scene.add(tagged(duck, "duck"));

    // papers (with an approved form on top)
    const papers = new THREE.Group();
    papers.position.set(-2.75, 0, -0.35);
    for (let i = 0; i < 5; i++) {
        const p = box(1.05, 0.022, 1.4, mat(i % 2 ? PAPER : 0xe4e0d5, { roughness: 0.95 }), rand(-0.04, 0.04), 0.012 + i * 0.024, rand(-0.04, 0.04));
        p.rotation.y = rand(-0.12, 0.12);
        papers.add(p);
    }
    const form = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.36), new THREE.MeshStandardMaterial({
        roughness: 0.95, map: canvasTex(300, 400, (g, w, h) => {
            g.fillStyle = "#f3f1ec"; g.fillRect(0, 0, w, h);
            g.fillStyle = "#1b1b20"; g.font = '700 22px "Bricolage Grotesque", sans-serif'; g.fillText("BORANG CUTI", 24, 42);
            g.fillStyle = "#a29f97"; g.font = '400 11px "JetBrains Mono", monospace'; g.fillText("LEAVE APPLICATION · AZ-01", 24, 62);
            g.fillStyle = "#cfcbc1"; for (let i = 0; i < 9; i++) g.fillRect(24, 96 + i * 26, i % 3 === 2 ? 150 : 250, 5);
            g.save(); g.translate(195, 330); g.rotate(-0.22);
            g.strokeStyle = "#d9480f"; g.lineWidth = 5; g.strokeRect(-72, -26, 144, 52);
            g.fillStyle = "#d9480f"; g.font = '800 30px "Bricolage Grotesque", sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("LULUS", 0, 2);
            g.restore();
        }),
    }));
    form.rotation.x = -Math.PI / 2; form.position.set(0, 0.012 + 5 * 0.024 + 0.002, 0); form.receiveShadow = true;
    papers.add(form);
    papers.rotation.y = 0.18;
    scene.add(papers);

    // lamp
    const lamp = new THREE.Group();
    lamp.position.set(-3.35, 0, -1.35);
    const lampMat = mat(0x1c1c22, { roughness: 0.35, metalness: 0.6 });
    const j0 = V(0, 0.08, 0), j1 = V(0.35, 1.55, 0.2), head = V(1.1, 2.15, 0.85), aim = V(1.75, 0, 1.4);
    lamp.add(mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.08, 18), lampMat, 0, 0.04, 0));
    lamp.add(rod(j0, j1, 0.035, lampMat), rod(j1, head, 0.035, lampMat));
    lamp.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), lampMat, j1.x, j1.y, j1.z));
    const shade = mesh(new THREE.ConeGeometry(0.3, 0.42, 18, 1, true), mat(ACCENT, { roughness: 0.4, side: THREE.DoubleSide, flatShading: false }));
    shade.position.copy(head);
    shade.quaternion.setFromUnitVectors(V(0, 1, 0), head.clone().sub(aim).normalize());
    lamp.add(shade);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), bulbMat);
    bulb.position.copy(head).lerp(aim, 0.07);
    lamp.add(bulb);
    const spot = new THREE.SpotLight(0xffc48a, 38, 0, 0.78, 0.55, 1.5);
    spot.position.copy(bulb.position);
    spot.target.position.copy(aim);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0006;
    lamp.add(spot, spot.target);
    scene.add(tagged(lamp, "lamp"));
    let lampOn = true, lampK = 1;

    // plant
    const plant = new THREE.Group();
    plant.position.set(3.4, 0, -1.3);
    plant.add(mesh(new THREE.CylinderGeometry(0.32, 0.23, 0.52, 8), mat(0xe9e5dc, { roughness: 0.9 }), 0, 0.26, 0));
    plant.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 8), mat(0x24180f), 0, 0.5, 0));
    const leaves = new THREE.Group();
    leaves.position.y = 0.5;
    for (let i = 0; i < 9; i++) {
        const pivot = new THREE.Group();
        pivot.rotation.set(0, (i / 9) * Math.PI * 2 + rand(-0.2, 0.2), 0);
        const leaf = mesh(new THREE.SphereGeometry(1, 6, 4), mat(i % 2 ? 0x3c8f5a : 0x57b874, { roughness: 0.6 }));
        const len = rand(0.38, 0.6);
        leaf.scale.set(0.12, len, 0.04);
        leaf.position.set(0, len * 0.85, 0.12 + len * 0.3);
        leaf.rotation.x = rand(0.35, 0.75);
        pivot.add(leaf);
        leaves.add(pivot);
    }
    plant.add(leaves);
    scene.add(tagged(plant, "plant"));
    let plantKick = 0;

    // phone (QR pass)
    const phone = new THREE.Group();
    phone.position.set(1.3, 0, -0.25); phone.rotation.y = -0.4;
    phone.add(box(0.44, 0.04, 0.88, mat(0x0d0d10, { roughness: 0.3, metalness: 0.5 }), 0, 0.02, 0));
    const pScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.82), new THREE.MeshBasicMaterial({
        toneMapped: false, map: canvasTex(200, 410, (g, w, h) => {
            g.fillStyle = "#0b0b0e"; g.fillRect(0, 0, w, h);
            g.fillStyle = "#f3f1ec"; g.fillRect(40, 90, 120, 120);
            g.fillStyle = "#0b0b0e";
            for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (Math.random() > 0.55 || ((x < 3 || x > 8) && (y < 3 || y > 8) && !(x > 8 && y > 8))) g.fillRect(44 + x * 9.3, 94 + y * 9.3, 9.3, 9.3);
            g.fillStyle = "#5ff08f"; g.font = '600 15px "JetBrains Mono", monospace'; g.textAlign = "center";
            g.fillText("✓ ACCESS", w / 2, 262); g.fillText("GRANTED", w / 2, 284);
            g.fillStyle = "#6b6862"; g.font = '400 11px "JetBrains Mono", monospace'; g.fillText("VISITOR · GATE A", w / 2, 320);
        }),
    }));
    pScreen.rotation.x = -Math.PI / 2; pScreen.position.y = 0.042;
    phone.add(pScreen);
    scene.add(tagged(phone, "phone"));

    // ---------- screen content ----------
    await Promise.all([document.fonts.load('500 34px "JetBrains Mono"'), document.fonts.load('700 22px "Bricolage Grotesque"')]).catch(() => {});
    const imgs = await Promise.all(PROJECTS.map((P) => P.img ? new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = P.img; }) : null));
    const frames = PROJECTS.map((P, i) => { const c = document.createElement("canvas"); c.width = SW; c.height = SH; paintProject(c.getContext("2d"), P, imgs[i]); return c; });
    let cur = 0, prev = 0, wipe = 1, lastSwitch = 0;
    const draw = () => {
        sg.drawImage(frames[prev], 0, 0);
        const e = 1 - Math.pow(1 - wipe, 3);
        if (wipe < 1) { sg.save(); sg.beginPath(); sg.rect(0, 0, SW, SH * e); sg.clip(); }
        sg.drawImage(frames[cur], 0, 0);
        if (wipe < 1) { sg.restore(); sg.fillStyle = "rgba(255,122,69,.9)"; sg.fillRect(0, SH * e - 3, SW, 3); }
        screenTex.needsUpdate = true;
    };
    draw();
    const pTitle = section.querySelector(".desk__ptitle"), pDesc = section.querySelector(".desk__pdesc"), pOpen = section.querySelector(".desk__open"), pNum = section.querySelector(".desk__pnum");
    function show(i) {
        if (i === cur) return;
        prev = cur; cur = (i + PROJECTS.length) % PROJECTS.length; wipe = 0; lastSwitch = performance.now();
        const P = PROJECTS[cur];
        if (pTitle) pTitle.textContent = P.t;
        if (pDesc) pDesc.textContent = P.d;
        if (pOpen) pOpen.href = P.href;
        if (pNum) pNum.textContent = `${cur + 1}/${PROJECTS.length}`;
    }

    // ---------- camera shots ----------
    const SHOTS = [
        { p: V(6.6, 4.9, 8.6), l: V(0, 0.9, -0.3) },
        { p: V(0.3, 1.9, 5.9), l: V(0.2, 1.35, -1.1) },
        { p: V(-3.3, 3.3, 4.3), l: V(-1.9, 0.25, 0.3) },
        { p: V(0.4, 10.2, 3.9), l: V(0.2, 0, -0.1) },
    ];
    let fit = 1;
    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        const a = w / h;
        camera.aspect = a;
        fit = a < 1 ? THREE.MathUtils.clamp(0.95 / a, 1, 2.3) : a < 1.4 ? 1.2 : 1;
        scene.fog.near = 16 * fit; scene.fog.far = 34 * fit;
        // shift the scene right of the captions on desktop, above them on phones
        if (a < 0.9) camera.setViewOffset(w, h, 0, h * 0.1, w, h);
        else camera.setViewOffset(w, h, -w * 0.17, 0, w, h);
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

    // ---------- scroll ----------
    const steps = [...section.querySelectorAll(".morph__step")], ticks = [...section.querySelectorAll(".morph__ticks li")];
    const bar = section.querySelector(".morph__bar i"), num = section.querySelector(".morph__num");
    let target = 0, shot = 0, active = -1;
    function readScroll() {
        const r = section.getBoundingClientRect(), span = r.height - innerHeight;
        const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
        const k = Math.min(3, Math.max(0, p * 3.5 - 0.25)), base = Math.floor(k);
        target = base >= 3 ? 3 : base + THREE.MathUtils.smoothstep(k - base, 0.2, 0.8);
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
    shot = target;

    // ---------- interaction ----------
    const tip = section.querySelector(".desk__tip"), toast = section.querySelector(".desk__toast");
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const hitTargets = [screen, kb, mouse, mug, duck, lamp, plant, phone];
    const pick = (cx, cy) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const h = ray.intersectObjects(hitTargets, true)[0];
        return h && h.object.userData.act;
    };
    const TIPS = { screen: () => `Open ${PROJECTS[cur].t} ↗`, keyboard: () => "Next project →", mug: () => "Kopi", duck: () => "Quack", lamp: () => (lampOn ? "Lights off" : "Lights on"), plant: () => "Water it", phone: () => "Scan pass" };
    let toastT;
    const say = (msg) => {
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.add("on");
        clearTimeout(toastT);
        toastT = setTimeout(() => toast.classList.remove("on"), 2600);
    };
    let duckJump = 0, mugJiggle = 0, kopi = 1;
    const counters = { duck: 0, plant: 0 };
    const pressKeys = (n) => { for (let i = 0; i < n; i++) setTimeout(() => { keys[(Math.random() * keys.length) | 0].down = 1; }, i * 70); };
    const ACTIONS = {
        screen: () => { location.href = PROJECTS[cur].href; },
        keyboard: () => { pressKeys(4); show(cur + 1); },
        mug: () => { kopi++; mugJiggle = 1; steamBoost = 1; say(`Kopi #${kopi} today ☕ ${LINES.mug[Math.min(kopi - 2, LINES.mug.length - 1)]}`); },
        duck: () => { duckJump = 1; quack(); say(LINES.duck[counters.duck++ % LINES.duck.length]); },
        lamp: () => { lampOn = !lampOn; say(lampOn ? "Lights on." : "Lights off. Dark mode, IRL."); },
        plant: () => { plantKick = 1; say(LINES.plant[counters.plant++ % LINES.plant.length]); },
        phone: () => { show(1); say("✓ Access granted. That's the Visitor Access Control system."); },
    };
    canvas.addEventListener("click", (e) => { const a = pick(e.clientX, e.clientY); if (a) ACTIONS[a](); });
    let tilt = { x: 0, y: 0 };
    canvas.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        tilt.x = ((e.clientX - r.left) / r.width) * 2 - 1; tilt.y = ((e.clientY - r.top) / r.height) * 2 - 1;
        if (!fine) return;
        const a = pick(e.clientX, e.clientY);
        canvas.style.cursor = a ? "pointer" : "";
        if (tip) {
            tip.classList.toggle("on", !!a);
            if (a) { tip.textContent = TIPS[a](); tip.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 14}px)`; }
        }
    });
    canvas.addEventListener("pointerleave", () => { tilt.x = tilt.y = 0; tip?.classList.remove("on"); });

    // ---------- loop ----------
    let visible = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "100px" }).observe(section);
    const clock = new THREE.Clock(), pos = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
    let time = 0;
    renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 1 / 30);
        if (!visible) return;
        time += dt;
        readScroll();
        shot += (target - shot) * (reduce ? 1 : 1 - Math.exp(-dt * 4));
        const i = Math.min(2, Math.floor(shot)), f = shot - i, A = SHOTS[i], B = SHOTS[i + 1];
        look.lerpVectors(A.l, B.l, f);
        // the wide and top shots need less pull-back on phones than the close-ups
        const wide = Math.abs(shot - 1.5) / 1.5, k = fit > 1.3 ? fit * (1 - 0.16 * wide * wide) : fit;
        pos.lerpVectors(A.p, B.p, f).sub(look).multiplyScalar(k).add(look);
        if (!reduce) pos.add(tmp.set(tilt.x * 0.45, -tilt.y * 0.25, 0));
        camera.position.copy(pos);
        camera.lookAt(look);

        // monitor auto-cycles
        if (!reduce && performance.now() - lastSwitch > 4200) show(cur + 1);
        if (wipe < 1) { wipe = Math.min(1, wipe + dt * 2.2); draw(); }

        // keys
        let kd = false;
        if (!reduce && Math.random() < dt * (active === 1 ? 6 : 1.5)) keys[(Math.random() * keys.length) | 0].down = 1;
        for (const k of keys) if (k.down > 0) { k.down = Math.max(0, k.down - dt * 7); kd = true; }
        if (kd) { placeKeys(); keyMesh.instanceMatrix.needsUpdate = true; }

        // steam
        steamBoost = Math.max(0, steamBoost - dt * 0.5);
        for (let s = 0; s < STEAM; s++) {
            const life = (steamSeed[s] + time * (0.22 + steamBoost * 0.5)) % 1, sw = steamSeed[s] * 6.28;
            steamPos[s * 3] = Math.sin(life * 5 + sw + time) * 0.12 * life;
            steamPos[s * 3 + 1] = life * (1.1 + steamBoost);
            steamPos[s * 3 + 2] = Math.cos(life * 4 + sw) * 0.1 * life;
        }
        steamGeo.attributes.position.needsUpdate = true;
        steamMat.opacity = 0.22 + steamBoost * 0.35;

        // toys
        duckJump = Math.max(0, duckJump - dt * 1.8);
        duck.position.y = Math.sin(duckJump * Math.PI) * 0.7;
        duck.rotation.y = -1.97 + (1 - duckJump) * (duckJump > 0 ? Math.PI * 2 : 0);
        duck.rotation.z = Math.sin(time * 2) * 0.03;
        mugJiggle = Math.max(0, mugJiggle - dt * 1.5);
        mug.rotation.z = Math.sin(mugJiggle * 30) * 0.08 * mugJiggle;
        plantKick = Math.max(0, plantKick - dt * 0.8);
        leaves.rotation.z = Math.sin(time * 1.3) * 0.02 + Math.sin(plantKick * 22) * 0.2 * plantKick;
        leaves.rotation.x = Math.sin(plantKick * 18) * 0.12 * plantKick;
        lampK += ((lampOn ? 1 : 0) - lampK) * (1 - Math.exp(-dt * 10));
        spot.intensity = 38 * lampK;
        bulbMat.color.setRGB(0.25 + 0.75 * lampK, 0.2 + 0.69 * lampK, 0.15 + 0.54 * lampK);
        hemi.intensity = 0.25 + 0.3 * lampK;
        key.intensity = 0.25 + 0.65 * lampK;
        glow.intensity = 5 + (1 - lampK) * 5;

        renderer.render(scene, camera);
    });
    section.classList.add("ready");
}

// boot only when the section is about a screen away, so the page doesn't hold idle WebGL contexts
new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); init(); } }, { rootMargin: "120% 0px" }).observe(document.getElementById("desk"));
