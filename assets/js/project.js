// Shared behaviour for project case-study pages.
(function () {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Smooth scroll
    let lenis = null;
    if (window.Lenis && !reduce) {
        lenis = new Lenis({ duration: 1.1 });
        (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(0);
    }

    // Reveal on scroll
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        el.classList.add("in");
        io.unobserve(el);
        const d = parseFloat(getComputedStyle(el).getPropertyValue("--d")) || 0;
        setTimeout(() => el.classList.add("settled"), (d + 0.95) * 1000);
    }), { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    // Card spotlight
    if (window.matchMedia("(hover: hover)").matches) {
        document.querySelectorAll(".card").forEach((card) => card.addEventListener("mousemove", (e) => {
            const r = card.getBoundingClientRect();
            card.style.setProperty("--x", e.clientX - r.left + "px");
            card.style.setProperty("--y", e.clientY - r.top + "px");
        }));
    }

    // Count up
    const countIO = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        countIO.unobserve(e.target);
        const el = e.target, end = +el.dataset.count, suffix = el.dataset.suffix || "";
        if (reduce) { el.textContent = end + suffix; return; }
        const t0 = performance.now();
        (function tick(t) {
            const p = Math.min(1, (t - t0) / 1400);
            el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + (p === 1 ? suffix : "");
            if (p < 1) requestAnimationFrame(tick);
        })(t0);
    }), { threshold: 0.5 });
    document.querySelectorAll("[data-count]").forEach((el) => countIO.observe(el));

    // Scroll progress
    const progress = document.querySelector(".progress");
    if (progress) {
        const onScroll = () => {
            const max = document.documentElement.scrollHeight - window.innerHeight;
            progress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }

    // Lightbox for gallery images
    const box = document.createElement("div");
    box.className = "lightbox";
    box.innerHTML = "<img alt=''>";
    document.body.appendChild(box);
    const boxImg = box.querySelector("img");
    document.querySelectorAll("[data-zoom] img").forEach((img) => img.addEventListener("click", () => {
        boxImg.src = img.src; boxImg.alt = img.alt;
        box.classList.add("open"); lenis?.stop();
    }));
    const close = () => { box.classList.remove("open"); lenis?.start(); };
    box.addEventListener("click", close);
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

    // Typing terminal (SMBP page)
    document.querySelectorAll(".js-term").forEach((term) => {
        const lines = JSON.parse(term.dataset.lines);
        const render = (t) => t.replace(/<y>(.*?)<\/y>/g, '<span class="y">$1</span>').replace(/<g>(.*?)<\/g>/g, '<span class="g">$1</span>');
        if (reduce) { term.innerHTML = lines.map(render).join("\n"); return; }
        function run() {
            let li = 0, ci = 0; const done = [];
            (function step() {
                if (li >= lines.length) return setTimeout(run, 5000);
                const plain = lines[li].replace(/<\/?[yg]>/g, "");
                ci++;
                term.innerHTML = [...done, ci >= plain.length ? render(lines[li]) : plain.slice(0, ci)].join("\n") + '<span class="caret"></span>';
                if (ci >= plain.length) { done.push(render(lines[li])); li++; ci = 0; return setTimeout(step, li === 1 ? 500 : 240); }
                setTimeout(step, li === 0 ? 45 : 12);
            })();
        }
        const obs = new IntersectionObserver((e) => { if (e[0].isIntersecting) { obs.disconnect(); run(); } }, { threshold: 0.3 });
        obs.observe(term);
    });
})();
