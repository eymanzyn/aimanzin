// Shared WebGL background: an iridescent noise blob, an orbit ring and a star field.
// Sections with data-blob="x y scale" (x/y as a fraction of the half viewport) steer the blob as you scroll;
// data-hue on a section, or a "blob:hue" event ({detail: number|null}), shifts its colours.
import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const VERT = /* glsl */ `
uniform float uTime; uniform float uAmp; uniform float uFreq; uniform vec3 uPointer; uniform float uPull;
varying vec3 vNormal; varying vec3 vView; varying float vDisp;
${NOISE}
float field(vec3 n){
  float d = snoise(n*uFreq + vec3(uTime*0.22)) * 0.7 + snoise(n*uFreq*2.4 - vec3(uTime*0.17)) * 0.3;
  return d*uAmp + smoothstep(0.55, 1.0, dot(n, uPointer)) * uPull;
}
vec3 shape(vec3 p){ vec3 n = normalize(p); return n * (1.0 + field(n)); }
void main(){
  vec3 n = normalize(position);
  vec3 t = normalize(cross(n, abs(n.y) > 0.99 ? vec3(1.0,0.0,0.0) : vec3(0.0,1.0,0.0)));
  vec3 b = cross(n, t);
  vec3 p0 = shape(position);
  vec3 p1 = shape(position + t*0.01);
  vec3 p2 = shape(position + b*0.01);
  vec3 nn = normalize(cross(p1 - p0, p2 - p0));
  vDisp = length(p0) - 1.0;
  vec4 mv = modelViewMatrix * vec4(p0, 1.0);
  vView = -mv.xyz;
  vNormal = normalize(normalMatrix * nn);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform float uHue;
varying vec3 vNormal; varying vec3 vView; varying float vDisp;
void main(){
  vec3 N = normalize(vNormal); vec3 V = normalize(vView);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.0);
  float k = fres*0.85 + vDisp*0.9 + uHue;
  vec3 iri = 0.5 + 0.5*cos(6.28318*(vec3(1.0)*k + vec3(0.0, 0.12, 0.26)));
  vec3 L = normalize(vec3(-0.5, 0.8, 0.7));
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 40.0);
  vec3 core = vec3(0.012, 0.012, 0.018);
  vec3 col = core + iri * (fres*1.35 + diff*0.10) + vec3(spec*0.55);
  gl_FragColor = vec4(col, 1.0);
}`;

function init() {
    const canvas = document.getElementById("gl");
    if (!canvas) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) {
        document.documentElement.classList.add("no-gl");
        return;
    }
    const small = innerWidth < 800;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.z = 6;

    const uniforms = {
        uTime: { value: 0 }, uAmp: { value: 0.22 }, uFreq: { value: 1.15 }, uHue: { value: 0 },
        uPointer: { value: new THREE.Vector3(0, 0, 1) }, uPull: { value: 0 },
    };
    const blob = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1, small ? 28 : 56),
        new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms })
    );
    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.0035, 6, 220),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 })
    );
    ring.rotation.set(1.15, 0.2, 0);
    const ring2 = ring.clone();
    ring2.scale.setScalar(1.22);
    ring2.material = ring.material.clone();
    ring2.material.opacity = 0.12;
    ring2.rotation.set(1.35, -0.5, 0.3);
    const group = new THREE.Group();
    group.add(blob, ring, ring2);
    scene.add(group);

    // Star field
    const COUNT = small ? 900 : 2200;
    const pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
        const r = 4 + Math.random() * 14, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
        pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
        pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
        pos[i * 3 + 2] = r * Math.cos(ph) - 6;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.022, color: 0xf3f1ec, transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(stars);

    // Input
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, v: 0 };
    addEventListener("pointermove", (e) => {
        const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
        mouse.v = Math.min(1, mouse.v + Math.hypot(nx - mouse.tx, ny - mouse.ty) * 2.2);
        mouse.tx = nx; mouse.ty = ny;
    }, { passive: true });
    let hueOverride = null;
    addEventListener("blob:hue", (e) => { hueOverride = e.detail; });

    // Keyframes from the page
    const sections = Array.from(document.querySelectorAll("[data-blob]"));
    const parse = (el) => {
        const [x, y, s] = (el.dataset.blob || "").split(/\s+/).map(Number);
        return { x: x || 0, y: y || 0, s: s || 1, hue: el.dataset.hue !== undefined ? +el.dataset.hue : null };
    };
    const fallback = parse(document.body.dataset.blob ? document.body : { dataset: { blob: "0.62 0.3 0.62" } });
    const frames = sections.map(parse);
    // section positions in page coordinates, measured on layout changes rather than every frame
    let tops = [];
    const measure = () => { tops = sections.map((el) => el.getBoundingClientRect().top + scrollY); };
    measure();
    new ResizeObserver(measure).observe(document.body);
    function target() {
        if (!sections.length) {
            const max = document.documentElement.scrollHeight - innerHeight;
            const p = max > 0 ? scrollY / max : 0;
            return { x: fallback.x - p * 0.25, y: fallback.y - p * 0.55, s: fallback.s, hue: (document.body.dataset.hue ? +document.body.dataset.hue : 0) + p * 0.3 };
        }
        const mid = innerHeight * 0.5;
        let idx = 0;
        const y = scrollY;
        for (let i = 0; i < tops.length; i++) if (tops[i] - y <= mid) idx = i;
        return frames[idx];
    }

    let halfW = 1, halfH = 1, mobile = false;
    function resize() {
        const w = innerWidth, h = innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
        halfW = halfH * camera.aspect;
        mobile = w < 800;
    }
    resize();
    addEventListener("resize", () => { resize(); if (reduce) render(0); });

    const cur = { x: 0, y: 0, s: 0.001, hue: 0 };
    let lastScroll = scrollY, scrollV = 0, intro = 0;
    const clock = new THREE.Clock();
    const invQ = new THREE.Quaternion();

    function render(dt) {
        const t = target();
        const tx = (mobile ? t.x * 0.25 : t.x) * halfW;
        const ty = (mobile ? t.y + 0.25 : t.y) * halfH;
        const ts = (mobile ? t.s * 0.62 : t.s) * Math.min(1.25, Math.max(0.75, halfH / 1.9));
        const k = reduce ? 1 : 1 - Math.pow(0.0025, dt);
        intro = Math.min(1, intro + dt * 0.7);
        const ease = 1 - Math.pow(1 - intro, 3);
        cur.x += (tx - cur.x) * k;
        cur.y += (ty - cur.y) * k;
        cur.s += (ts * (reduce ? 1 : ease) - cur.s) * k;
        const hueT = hueOverride !== null ? hueOverride : (t.hue ?? 0);
        cur.hue += (hueT - cur.hue) * (reduce ? 1 : 1 - Math.pow(0.02, dt));

        mouse.x += (mouse.tx - mouse.x) * 0.06;
        mouse.y += (mouse.ty - mouse.y) * 0.06;
        mouse.v *= 0.94;
        const sv = scrollY - lastScroll; lastScroll = scrollY;
        scrollV += (Math.min(1, Math.abs(sv) / 60) - scrollV) * 0.1;

        group.position.set(cur.x, cur.y, 0);
        group.scale.setScalar(cur.s);
        group.rotation.y += dt * 0.12 + mouse.x * dt * 0.4;
        group.rotation.x += ((-mouse.y * 0.35) - group.rotation.x) * 0.04;
        ring.rotation.z += dt * 0.25;
        ring2.rotation.z -= dt * 0.15;

        invQ.copy(group.quaternion).invert();
        uniforms.uPointer.value.set(mouse.x - cur.x / halfW, mouse.y - cur.y / halfH, 0.9).normalize().applyQuaternion(invQ);
        uniforms.uPull.value += ((reduce ? 0 : mouse.v * 0.35) - uniforms.uPull.value) * 0.08;
        uniforms.uAmp.value += ((reduce ? 0.2 : 0.2 + scrollV * 0.25 + mouse.v * 0.08) - uniforms.uAmp.value) * 0.06;
        uniforms.uTime.value += reduce ? 0 : dt;
        uniforms.uHue.value = cur.hue;

        stars.rotation.y += dt * 0.01;
        stars.position.x += (-mouse.x * 0.3 - stars.position.x) * 0.03;
        stars.position.y = scrollY * 0.0009 + (-mouse.y * 0.3);

        renderer.render(scene, camera);
    }

    if (reduce) {
        render(1);
        addEventListener("scroll", () => render(1), { passive: true });
    } else {
        renderer.setAnimationLoop(() => render(Math.min(clock.getDelta(), 0.05)));
    }
    window.__sceneReady = true;
    dispatchEvent(new Event("scene:ready"));
}

init();
