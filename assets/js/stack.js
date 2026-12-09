// "Stack pit": tech blocks drop into a physics box when the Stack section shows up.
// Drag to throw a block, click/tap to pop it, "Shake" to throw them all.
import * as THREE from "three";

// k: a = accent (main stack), p = paper, default = dark
const ITEMS = [
    { t: "Laravel", i: "laravel", k: "a" }, { t: "Vue 3", i: "vuejs", k: "a" }, { t: "MySQL", i: "mysql", k: "a" },
    { t: "PHP 8.3", i: "php", k: "a" }, { t: "Tailwind", i: "tailwindcss" }, { t: "Inertia", i: "inertia" },
    { t: "TypeScript", i: "typescript", k: "p" }, { t: "Git", i: "git" }, { t: "REST API", k: "p" },
    { t: "Node.js" }, { t: "JavaScript", i: "javascript" }, { t: "GitLab", i: "gitlab" }, { t: "Docker", k: "p" },
    { t: "React" }, { t: "Vite", i: "vitejs" }, { t: "MongoDB" }, { t: "Express" }, { t: "Firebase" },
    { t: "AWS", k: "p" }, { t: "Pest", i: "pest" }, { t: "Chart.js", i: "chartjs" }, { t: "GitHub Actions", i: "githubactions" },
];
const SKIN = {
    a: { face: "#ff7a45", text: "#0b0b0e", side: "#d9582a", chip: "#0b0b0e", tag: "rgba(11,11,14,.55)", edge: 0x7a2a10 },
    p: { face: "#f3f1ec", text: "#0b0b0e", side: "#cfccc4", chip: "#0b0b0e", tag: "rgba(11,11,14,.45)", edge: 0x8a877f },
    d: { face: "#15151b", text: "#f3f1ec", side: "#1d1d25", chip: "#24242e", tag: "rgba(243,241,236,.4)", edge: 0x4a4a58 },
};
const PX = 200; // texture pixels per world unit
const rand = (a, b) => a + Math.random() * (b - a);

async function loadIcon(name) {
    try {
        let s = await (await fetch(`assets/icons/${name}.svg`)).text();
        const open = s.match(/<svg[^>]*>/)[0];
        if (!/\swidth=/.test(open)) s = s.replace("<svg", '<svg width="128" height="128"');
        const img = new Image();
        img.src = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
        await img.decode();
        return img;
    } catch (e) { return null; }
}

// Measure and paint one block face. Returns world-size w×h and a texture.
function face(item, img) {
    const sk = SKIN[item.k || "d"], h = item.k === "a" ? 1.15 : 0.95, H = Math.round(h * PX);
    const fs = H * 0.36, pad = H * 0.3, r = H * 0.25;
    const font = `600 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`;
    const m = document.createElement("canvas").getContext("2d");
    m.font = font;
    const tw = m.measureText(item.t).width;
    const W = Math.round(pad + (img ? r * 2 + pad * 0.55 : 0) + tw + pad);

    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = sk.face; g.fillRect(0, 0, W, H);
    let x = pad;
    if (img) {
        g.fillStyle = sk.chip; g.beginPath(); g.arc(x + r, H / 2, r, 0, Math.PI * 2); g.fill();
        const s = r * 1.2; g.drawImage(img, x + r - s / 2, H / 2 - s / 2, s, s);
        x += r * 2 + pad * 0.55;
    }
    g.font = font; g.fillStyle = sk.text; g.textBaseline = "middle";
    g.fillText(item.t, x, H / 2 + fs * 0.05);
    if (item.k === "a") {
        g.font = `500 ${H * 0.1}px "JetBrains Mono", monospace`; g.fillStyle = sk.tag; g.textAlign = "right";
        g.fillText("MAIN", W - H * 0.12, H * 0.14);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { w: W / PX, h, tex };
}

async function init() {
    const pit = document.getElementById("pit"), canvas = document.getElementById("pitCanvas");
    if (!pit || !canvas) return;
    const mobile = matchMedia("(max-width: 900px)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

    let CANNON, renderer;
    try {
        CANNON = await import("cannon-es");
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) { pit.classList.add("off"); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    camera.position.set(0, 2.4, 26);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x1a1424, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(5, 14, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xff7a45, 1.6);
    rim.position.set(-9, 3, -6);
    scene.add(rim);
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(80, 20), new THREE.ShadowMaterial({ opacity: 0.4 }));
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // physics
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -22, 0), allowSleep: true });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.solver.iterations = 12;
    world.defaultContactMaterial.friction = 0.38;
    world.defaultContactMaterial.restitution = 0.18;
    const DEPTH = 1.3;
    const wall = (rx, ry) => {
        const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
        b.quaternion.setFromEuler(rx, ry, 0);
        world.addBody(b);
        return b;
    };
    const walls = {
        floor: wall(-Math.PI / 2, 0), left: wall(0, Math.PI / 2), right: wall(0, -Math.PI / 2),
        back: wall(0, 0), front: wall(0, Math.PI),
    };
    walls.back.position.z = -DEPTH;
    walls.front.position.z = DEPTH;

    // bounds in world units at z=0, from the canvas edges
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), tmp = new THREE.Vector3();
    const at = (x, y) => { ndc.set(x, y); ray.setFromCamera(ndc, camera); ray.ray.intersectPlane(zPlane, tmp); return tmp.clone(); };
    const B = { hw: 10, floor: -5, top: 6 };
    let lastW = 0;
    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        B.floor = at(0, -0.97).y;
        B.top = at(0, 1).y;
        B.hw = Math.abs(at(1, -0.97).x) - 0.9;
        walls.floor.position.y = B.floor;
        floorMesh.position.y = B.floor;
        walls.left.position.x = -B.hw;
        walls.right.position.x = B.hw;
        if (lastW && Math.abs(w - lastW) / lastW > 0.2 && started) build().then(drop);
        lastW = w;
    }

    // blocks
    await Promise.all([document.fonts.load('600 64px "Bricolage Grotesque"'), document.fonts.load('500 20px "JetBrains Mono"')]).catch(() => {});
    const icons = {};
    await Promise.all(ITEMS.filter((it) => it.i).map(async (it) => { icons[it.i] = await loadIcon(it.i); }));
    const faces = ITEMS.map((it) => ({ it, ...face(it, it.i && icons[it.i]) }));
    const sideMat = {}, edgeMat = {};
    for (const k in SKIN) {
        sideMat[k] = new THREE.MeshStandardMaterial({ color: SKIN[k].side, roughness: 0.55 });
        edgeMat[k] = new THREE.LineBasicMaterial({ color: SKIN[k].edge, transparent: true, opacity: 0.6 });
    }

    let blocks = [], meshes = [], started = false, t0 = 0;
    async function build() {
        blocks.forEach((b) => { world.removeBody(b.body); scene.remove(b.mesh); b.mesh.geometry.dispose(); });
        const n = canvas.clientWidth < 520 ? 12 : canvas.clientWidth < 900 ? 17 : faces.length;
        const s = THREE.MathUtils.clamp(B.hw / 9, 0.74, 1);
        blocks = faces.slice(0, n).map((f) => {
            const k = f.it.k || "d", w = f.w * s, h = f.h * s, d = 0.95 * s;
            const front = new THREE.MeshStandardMaterial({ map: f.tex, roughness: 0.5 });
            const geo = new THREE.BoxGeometry(w, h, d);
            const mesh = new THREE.Mesh(geo, [sideMat[k], sideMat[k], sideMat[k], sideMat[k], front, front]);
            mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat[k]));
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.visible = false;
            scene.add(mesh);
            const body = new CANNON.Body({ mass: w * h * d, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), linearDamping: 0.04, angularDamping: 0.12 });
            body.sleepSpeedLimit = 0.15;
            // 2.5D: slide in x/y, spin only around z, so the label always faces the camera
            body.linearFactor.set(1, 1, 0);
            body.angularFactor.set(0, 0, 1);
            const b = { mesh, body, w, h, live: false, at: 0, still: 0 };
            mesh.userData.block = b;
            return b;
        });
        meshes = blocks.map((b) => b.mesh);
    }
    function place(b) {
        const x = Math.max(-B.hw + b.w / 2, Math.min(B.hw - b.w / 2, rand(-B.hw * 0.75, B.hw * 0.75)));
        b.body.position.set(x, B.top + b.h + rand(0.5, 2), 0);
        b.body.quaternion.setFromEuler(0, 0, rand(-0.4, 0.4));
        b.body.velocity.set(rand(-1, 1), rand(-4, -1), 0);
        b.body.angularVelocity.set(0, 0, rand(-1.2, 1.2));
        b.body.wakeUp();
    }
    function drop() {
        started = true;
        t0 = performance.now() / 1000;
        blocks.forEach((b, i) => { b.at = t0 + 0.12 + i * 0.11; b.live = false; b.mesh.visible = false; if (b.body.world) world.removeBody(b.body); });
    }

    new ResizeObserver(resize).observe(canvas);
    resize();
    await build();

    // pointer: drag with a point-to-point joint, click/tap pops
    const joint = new CANNON.Body({ mass: 0 });
    joint.collisionFilterGroup = 0;
    joint.collisionFilterMask = 0;
    world.addBody(joint);
    let drag = null;
    const dragPlane = new THREE.Plane(), p = new THREE.Vector3();
    const pick = (cx, cy) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        return ray.intersectObjects(meshes.filter((m) => m.visible), false)[0];
    };
    const pop = (b) => {
        b.body.wakeUp();
        b.body.velocity.set(rand(-2.5, 2.5), rand(9, 12), 0);
        b.body.angularVelocity.set(0, 0, rand(-7, 7));
    };
    const grab = (cx, cy, id) => {
        const hit = pick(cx, cy);
        if (!hit) return false;
        const b = hit.object.userData.block;
        const local = b.body.pointToLocalFrame(new CANNON.Vec3(hit.point.x, hit.point.y, hit.point.z));
        joint.position.set(hit.point.x, hit.point.y, hit.point.z);
        const c = new CANNON.PointToPointConstraint(b.body, local, joint, new CANNON.Vec3());
        world.addConstraint(c);
        b.body.angularDamping = 0.6;
        b.body.wakeUp();
        dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), hit.point);
        drag = { b, c, id, x: cx, y: cy, moved: false };
        canvas.classList.add("grabbing");
        return true;
    };
    const moveTo = (cx, cy) => {
        if (!drag) return;
        if (Math.hypot(cx - drag.x, cy - drag.y) > 6) drag.moved = true;
        const r = canvas.getBoundingClientRect();
        ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        if (!ray.ray.intersectPlane(dragPlane, p)) return;
        joint.position.set(THREE.MathUtils.clamp(p.x, -B.hw + 0.3, B.hw - 0.3), Math.max(B.floor + 0.3, p.y), p.z);
        drag.b.body.wakeUp();
    };
    const release = () => {
        if (!drag) return;
        world.removeConstraint(drag.c);
        drag.b.body.angularDamping = 0.12;
        if (!drag.moved) pop(drag.b);
        drag = null;
        canvas.classList.remove("grabbing");
    };
    canvas.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || !grab(e.clientX, e.clientY, e.pointerId)) return;
        canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
        if (drag) return moveTo(e.clientX, e.clientY);
        if (fine) canvas.classList.toggle("hover", !!pick(e.clientX, e.clientY));
    });
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    // on touch, only block page scroll when the finger lands on a block
    canvas.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (t && pick(t.clientX, t.clientY)) e.preventDefault(); }, { passive: false });

    document.getElementById("pitShake")?.addEventListener("click", () => {
        if (!started) return drop();
        blocks.forEach((b) => {
            if (!b.live) return;
            b.body.wakeUp();
            b.body.velocity.set(rand(-4, 4), rand(8, 14), 0);
            b.body.angularVelocity.set(0, 0, rand(-8, 8));
        });
    });

    // easter egg (sudo / Konami code): a few seconds of zero gravity
    let zeroG = false, zeroT = 0;
    addEventListener("pit:zerog", () => {
        if (!started) drop();
        zeroG = true;
        world.gravity.set(0, 0, 0);
        blocks.forEach((b) => {
            if (!b.live) return;
            b.body.wakeUp();
            b.body.velocity.set(rand(-3, 3), rand(3, 7), 0);
            b.body.angularVelocity.set(0, 0, rand(-3, 3));
        });
        clearTimeout(zeroT);
        zeroT = setTimeout(() => { zeroG = false; world.gravity.set(0, -22, 0); blocks.forEach((b) => b.body.wakeUp()); }, 5000);
    });

    let visible = false;
    new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible && !started && e.intersectionRatio > 0.3) drop();
    }, { threshold: [0, 0.35] }).observe(pit);

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 1 / 20);
        if (!visible) return;
        const now = performance.now() / 1000;
        for (const b of blocks) {
            if (!b.live && started && now >= b.at) { place(b); world.addBody(b.body); b.live = true; b.mesh.visible = true; }
            if (!b.live) continue;
            const q = b.body.position;
            if (q.y < B.floor - 4 || Math.abs(q.x) > B.hw + 3 || Math.abs(q.z) > DEPTH + 2) place(b);
            // landed upside down? after a beat it hops and flips itself back upright
            const v = b.body.velocity, bq = b.body.quaternion, ang = Math.atan2(2 * bq.w * bq.z, 1 - 2 * bq.z * bq.z);
            if (zeroG && q.y > B.top - b.h / 2 && v.y > 0) v.y *= -0.8; // invisible ceiling while floating
            if (drag?.b !== b && Math.abs(ang) > 2 && Math.hypot(v.x, v.y) < 0.4) b.still += dt; else b.still = 0;
            if (b.still > 0.6) {
                b.still = 0;
                b.body.wakeUp();
                b.body.velocity.set(rand(-0.4, 0.4), 11, 0);
                b.body.angularVelocity.set(0, 0, -ang / 0.95);
            }
        }
        world.step(1 / 60, dt, 4);
        for (const b of blocks) if (b.live) { b.mesh.position.copy(b.body.position); b.mesh.quaternion.copy(b.body.quaternion); }
        renderer.render(scene, camera);
    });
    pit.classList.add("ready");
}

// boot only when the section is about a screen away, so the page doesn't hold idle WebGL contexts
new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); init(); } }, { rootMargin: "120% 0px" }).observe(document.getElementById("pit"));
