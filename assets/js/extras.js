// Small extras: experience as a git graph, the contact terminal, the ASCII portrait,
// the sudo / Konami easter egg and the "last deploy" footer line.
(function () {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const EMAIL = "aimanzin02@gmail.com";
    const REPO = "eymanzyn/aimanzin";
    const root = document.documentElement;

    // shared toast (the copy-email toast); restore its text once it hides
    const toast = document.getElementById("toast");
    const TOAST_TEXT = toast.textContent;
    let toastT = 0;
    function say(msg, green) {
        clearTimeout(toastT);
        toast.textContent = msg;
        toast.classList.toggle("sudo", !!green);
        toast.classList.add("show");
        toastT = setTimeout(() => {
            toast.classList.remove("show");
            toastT = setTimeout(() => { toast.textContent = TOAST_TEXT; toast.classList.remove("sudo"); }, 400);
        }, 2600);
    }
    function copyEmail() {
        if (navigator.clipboard) navigator.clipboard.writeText(EMAIL).then(() => say(TOAST_TEXT), () => {});
    }

    // ---------- sudo mode ----------
    let sudoT = 0;
    function sudo() {
        root.classList.add("sudo");
        dispatchEvent(new CustomEvent("pit:zerog"));
        say("sudo: root granted · zero-g in the stack pit", true);
        clearTimeout(sudoT);
        sudoT = setTimeout(() => root.classList.remove("sudo"), 9000);
    }
    const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
    let keys = [], typed = "";
    addEventListener("keydown", (e) => {
        if (e.target.closest?.("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        keys = keys.concat(k).slice(-KONAMI.length);
        if (keys.join() === KONAMI.join()) { keys = []; sudo(); }
        if (k.length === 1) {
            typed = (typed + k).slice(-4);
            if (typed === "sudo") { typed = ""; sudo(); }
        }
    });
    console.log("%c  Aiman Zin  %c Reading the source? Type sudo anywhere on the page.", "background:#ff7a45;color:#000;font-weight:700;padding:4px 0", "color:#a29f97");

    // ---------- Experience: career drawn as a git graph ----------
    const exp = document.getElementById("exp");
    if (exp) {
        const svg = exp.querySelector(".graph");
        const jobs = Array.from(exp.querySelectorAll(".job"));
        const NS = "http://www.w3.org/2000/svg";
        const COL = ["var(--accent)", "#9b7bff", "#5ff08f"];
        let segs = [], dots = [];
        const el = (tag, attrs) => {
            const e = document.createElementNS(NS, tag);
            for (const k in attrs) e.setAttribute(k, attrs[k]);
            svg.appendChild(e);
            return e;
        };
        const curve = (x1, y1, x2, y2) => `C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;

        function build() {
            svg.innerHTML = "";
            segs = []; dots = [];
            const w = svg.clientWidth, h = exp.offsetHeight;
            if (!w || !h) return;
            svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
            const X = [w * 0.22, w * 0.5, w * 0.78];
            const nodes = jobs.map((j) => ({ lane: +j.dataset.lane || 0, tag: j.hasAttribute("data-tag"), y: j.offsetTop + 52 }));
            const main = nodes.filter((n) => n.lane === 0);
            if (!main.length) return;
            const below = (n) => main.find((m) => m.y > n.y);
            const above = (n) => main.slice().reverse().find((m) => m.y < n.y);
            const line = (d, lane, y1, y2) => {
                el("path", { d, class: "ghost" });
                const p = el("path", { d, pathLength: 1 });
                p.style.stroke = COL[lane];
                p.style.strokeDasharray = "1 2";
                segs.push({ p, y1, y2 });
            };

            line(`M${X[0]},${main[0].y} V${main[main.length - 1].y}`, 0, main[0].y, main[main.length - 1].y);
            // lane 1 branches off main and merges back in; lane 2 branches off and is still open
            [1, 2].forEach((lane) => {
                const own = nodes.filter((n) => n.lane === lane);
                if (!own.length) return;
                const top = own[0], bot = own[own.length - 1], from = below(bot), into = lane === 1 ? above(top) : null;
                const x = X[lane], gap = 46;
                let d, y1;
                if (into) { y1 = into.y; d = `M${X[0]},${y1} ${curve(X[0], y1, x, y1 + gap)}`; }
                else { y1 = Math.max(0, top.y - 80); d = `M${x},${y1}`; }
                const y2 = from ? from.y : bot.y + gap;
                d += ` V${y2 - gap}`;
                if (from) d += ` ${curve(x, y2 - gap, X[0], y2)}`;
                line(d, lane, y1, y2);
            });

            nodes.forEach((n, i) => {
                const x = X[n.lane];
                const halo = i === 0 ? el("circle", { cx: x, cy: n.y, r: 7, class: "halo" }) : null;
                if (halo) halo.style.stroke = COL[n.lane];
                const d = n.tag
                    ? el("rect", { x: x - 5.5, y: n.y - 5.5, width: 11, height: 11, transform: `rotate(45 ${x} ${n.y})` })
                    : el("circle", { cx: x, cy: n.y, r: 5.5 });
                d.style.stroke = COL[n.lane];
                dots.push({ d, halo, y: n.y, lane: n.lane });
            });
            update();
        }

        function update() {
            if (!segs.length) return;
            const py = reduce ? Infinity : innerHeight * 0.62 - exp.getBoundingClientRect().top;
            segs.forEach(({ p, y1, y2 }) => {
                const f = Math.max(0, Math.min(1, (py - y1) / (y2 - y1 || 1)));
                p.style.strokeDashoffset = 1 - f;
            });
            dots.forEach((o) => {
                const on = py >= o.y;
                o.d.classList.toggle("on", on);
                o.d.style.fill = on ? COL[o.lane] : "";
                if (o.halo) o.halo.classList.toggle("on", on);
            });
        }

        let ticking = false;
        addEventListener("scroll", () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => { ticking = false; update(); });
        }, { passive: true });
        new ResizeObserver(build).observe(exp);
        build();
    }

    // ---------- Contact: a terminal you can type in ----------
    const out = document.getElementById("cliOut"), form = document.getElementById("cliForm"), input = document.getElementById("cliInput");
    if (out && form && input) {
        const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
        const print = (html, cls) => {
            const d = document.createElement("div");
            if (cls) d.className = cls;
            d.innerHTML = html;
            out.appendChild(d);
            out.scrollTop = out.scrollHeight;
        };
        const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
        const PROJECTS = [
            ["NetSmart HR System", "projects/netsmart-hr.html"],
            ["Visitor Access Control", "projects/access-control.html"],
            ["SMBP Enhancement", "projects/smbp.html"],
            ["Takaful Hibah Calculator", "projects/takaful-hibah.html"],
            ["MPRC Procurement", "projects/mprc.html"],
        ];
        const ABOUT = "Aiman Zin. Full-stack developer in Malaysia (UTC+8).\nLaravel, Vue and Tailwind. I turn paperwork into systems people enjoy using.";
        const open = (url, label) => { window.open(url, "_blank", "noopener"); return `opening ${label} <span class="g">↗</span>`; };

        const CMDS = {
            help: () => [
                "available commands:",
                ["whoami", "who's behind this"], ["projects", "things I've built"], ["stack", "tools I ship with"],
                ["email", "copy my email"], ["linkedin", "open LinkedIn"], ["github", "open GitHub"],
                ["hire aiman", "you know you want to"], ["clear", "clean the screen"],
            ].map((r) => (typeof r === "string" ? r : `  <span class="y">${r[0].padEnd(11)}</span> ${r[1]}`)).join("\n"),
            whoami: () => ABOUT,
            "cat about.txt": () => ABOUT,
            ls: () => `about.txt  <span class="y">projects/</span>  stack.txt  contact.txt`,
            "ls projects": () => CMDS.projects(),
            projects: () => PROJECTS.map(([t, h], i) => `  ${String(i + 1).padStart(2, "0")}  <a href="${h}">${t}</a>`).join("\n"),
            stack: () => "backend   Laravel · PHP 8.3 · Node.js · REST\nfrontend  Vue 3 · Inertia · TypeScript · Tailwind\ndata      MySQL · MongoDB · Firebase\nops       Git · GitLab · Docker · AWS",
            "cat stack.txt": () => CMDS.stack(),
            "cat contact.txt": () => `email     <a href="mailto:${EMAIL}">${EMAIL}</a>\nlinkedin  type <span class="y">linkedin</span>\ngithub    type <span class="y">github</span>`,
            email: () => { copyEmail(); return `<span class="g">✓</span> copied <a href="mailto:${EMAIL}">${EMAIL}</a> to your clipboard`; },
            linkedin: () => open("https://www.linkedin.com/in/muhammad-aiman-mohd-zin/", "LinkedIn"),
            github: () => open("https://github.com/eymanzyn", "GitHub"),
            date: () => new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur" }).format(new Date()) + " (Kuala Lumpur)",
            pwd: () => "/home/guest/aimanzin",
            exit: () => "there's no leaving. try <span class=\"y\">hire aiman</span> instead.",
            "rm -rf /": () => `<span class="r">rm: permission denied.</span> nice try though.`,
            "hire aiman": async () => {
                const steps = [["checking availability", "open to work"], ["resolving timezone", "UTC+8"], ["matching stack", "Laravel · Vue · Tailwind"], ["drafting email", "ready"]];
                for (const [a, b] of steps) {
                    print(`<span class="c">→ ${a}…</span>`);
                    await wait(420);
                    out.lastChild.innerHTML += ` <span class="g">✓ ${b}</span>`;
                }
                await wait(300);
                location.href = `mailto:${EMAIL}?subject=${encodeURIComponent("Let's work together")}`;
                return `<span class="g">opening your mail client.</span> talk soon.`;
            },
            sudo: async () => {
                print(`[sudo] password for guest: ********`);
                await wait(700);
                print(`<span class="r">guest is not in the sudoers file. This incident will be reported.</span>`);
                await wait(900);
                sudo();
                return `<span class="g">…just kidding. root mode on.</span> scroll up to the stack pit.`;
            },
        };
        const NAMES = Object.keys(CMDS);

        let busy = false;
        const hist = [];
        let hi = 0;
        async function run(raw) {
            const cmd = raw.trim().replace(/\s+/g, " ");
            print(`<span class="g">guest@aimanzin:~$</span> ${esc(cmd)}`);
            if (!cmd) return;
            hist.push(cmd); hi = hist.length;
            const key = cmd.toLowerCase();
            if (key === "clear") { out.innerHTML = ""; return; }
            const fn = CMDS[key] || (key.startsWith("sudo ") ? CMDS.sudo : null);
            if (!fn) { print(`<span class="r">command not found:</span> ${esc(cmd.split(" ")[0])}. type <span class="y">help</span>`); return; }
            busy = true;
            input.disabled = true;
            try { const res = await fn(); if (res) print(res); }
            finally { busy = false; input.disabled = false; if (fine) input.focus({ preventScroll: true }); }
        }

        form.addEventListener("submit", (e) => {
            e.preventDefault();
            if (busy) return;
            const v = input.value;
            input.value = "";
            run(v);
        });
        input.addEventListener("keydown", (e) => {
            if (e.key === "ArrowUp" && hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi]; }
            else if (e.key === "ArrowDown" && hist.length) { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ""; }
            else if (e.key === "Tab" && input.value.trim()) {
                const m = NAMES.filter((n) => n.startsWith(input.value.trim().toLowerCase()));
                if (m.length) { e.preventDefault(); if (m.length === 1) input.value = m[0]; else print(m.join("   "), "c"); }
            } else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); out.innerHTML = ""; }
        });
        document.querySelectorAll(".cli__chips [data-cmd]").forEach((b) => b.addEventListener("click", () => { if (!busy) run(b.dataset.cmd); }));
        document.getElementById("cli").addEventListener("click", (e) => {
            if (fine && !e.target.closest("a, button") && !getSelection().toString()) input.focus({ preventScroll: true });
        });
        const when = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date());
        print(`<span class="c">Last login: ${when} on ttys001\nType <b>help</b> to look around, or tap a command below.</span>`);
    }

    // ---------- About: the portrait turns to ASCII, with a lens that shows the photo ----------
    const fig = document.querySelector(".photo"), img = document.getElementById("photoImg");
    if (fig && img && fine && !reduce) {
        const cv = document.createElement("canvas"), g = cv.getContext("2d");
        const art = document.createElement("canvas"), ag = art.getContext("2d");
        const tmp = document.createElement("canvas"), tg = tmp.getContext("2d", { willReadFrequently: true });
        cv.setAttribute("aria-hidden", "true");
        img.after(cv);
        const RAMP = " .,:-=+*#%@", CW = 7, CH = 11;
        let mx = -999, my = -999, raf = 0, hovering = false;

        function bake() {
            if (!img.complete || !img.naturalWidth) return false;
            const dpr = Math.min(devicePixelRatio || 1, 2), W = fig.clientWidth, H = fig.clientHeight;
            cv.width = art.width = Math.round(W * dpr);
            cv.height = art.height = Math.round(H * dpr);
            // sample the photo where it sits right now (object-fit: cover, object-position 45% 18%, parallax)
            const fr = fig.getBoundingClientRect(), ir = img.getBoundingClientRect();
            const s = Math.max(ir.width / img.naturalWidth, ir.height / img.naturalHeight);
            const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
            const dx = ir.left - fr.left + (ir.width - dw) * 0.45, dy = ir.top - fr.top + (ir.height - dh) * 0.18;
            const cols = Math.ceil(W / CW), rows = Math.ceil(H / CH);
            tmp.width = cols; tmp.height = rows;
            tg.drawImage(img, dx / CW, dy / CH, dw / CW, dh / CH);
            const px = tg.getImageData(0, 0, cols, rows).data;
            const accent = getComputedStyle(root).getPropertyValue("--accent").trim() || "#ff7a45";
            ag.setTransform(dpr, 0, 0, dpr, 0, 0);
            ag.fillStyle = "#0b0b0e";
            ag.fillRect(0, 0, W, H);
            ag.font = '500 10px "JetBrains Mono", Consolas, monospace';
            ag.textBaseline = "top";
            for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
                const i = (y * cols + x) * 4;
                const lum = Math.min(1, Math.max(0, ((0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255 - 0.06) * 1.3));
                const c = RAMP[Math.round(lum * (RAMP.length - 1))];
                if (c === " ") continue;
                ag.fillStyle = lum > 0.84 ? accent : `rgba(243,241,236,${0.28 + lum * 0.72})`;
                ag.fillText(c, x * CW, y * CH);
            }
            return true;
        }
        function paint() {
            raf = 0;
            const dpr = cv.width / fig.clientWidth;
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.globalCompositeOperation = "source-over";
            g.clearRect(0, 0, cv.width, cv.height);
            g.drawImage(art, 0, 0);
            g.globalCompositeOperation = "destination-out";
            const R = 95 * dpr, x = mx * dpr, y = my * dpr;
            const grd = g.createRadialGradient(x, y, R * 0.4, x, y, R);
            grd.addColorStop(0, "#000");
            grd.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = grd;
            g.fillRect(x - R, y - R, R * 2, R * 2);
        }
        const move = (e) => {
            const r = fig.getBoundingClientRect();
            mx = e.clientX - r.left; my = e.clientY - r.top;
            if (!raf) raf = requestAnimationFrame(paint);
        };
        fig.addEventListener("pointerenter", (e) => {
            if (!bake()) return;
            hovering = true;
            fig.classList.add("ascii");
            move(e);
        });
        fig.addEventListener("pointermove", (e) => { if (hovering) move(e); });
        fig.addEventListener("pointerleave", () => { hovering = false; fig.classList.remove("ascii"); });
        addEventListener("scroll", () => { if (hovering && bake() && !raf) raf = requestAnimationFrame(paint); }, { passive: true });
    }

    // ---------- Footer: last deploy, straight from GitHub ----------
    const dep = document.getElementById("deploy");
    if (dep) {
        const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
        const ago = (iso) => {
            const s = (new Date(iso) - Date.now()) / 1000;
            for (const [u, n] of [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]])
                if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
            return "just now";
        };
        const show = (c) => {
            dep.innerHTML = `Last deploy <b>${esc7(c.sha)}</b> · ${ago(c.date)}`;
            dep.title = c.msg;
            if (/^https:\/\/github\.com\//.test(c.url)) dep.href = c.url;
            dep.hidden = false;
        };
        const esc7 = (s) => String(s).replace(/[^0-9a-f]/gi, "").slice(0, 7);
        const load = () => {
            let cached = null;
            try { cached = JSON.parse(sessionStorage.getItem("deploy")); } catch (e) {}
            if (cached) return show(cached);
            fetch(`https://api.github.com/repos/${REPO}/commits?per_page=1`, { headers: { Accept: "application/vnd.github+json" } })
                .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
                .then(([c]) => {
                    const d = { sha: c.sha, date: c.commit.committer.date, msg: c.commit.message.split("\n")[0], url: c.html_url };
                    try { sessionStorage.setItem("deploy", JSON.stringify(d)); } catch (e) {}
                    show(d);
                })
                .catch(() => {});
        };
        new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); load(); } }, { rootMargin: "400px 0px" }).observe(dep.parentElement);
    }
})();
