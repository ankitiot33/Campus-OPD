const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const sceneAttr = (n) => (n === "staff" || n === "emergency" ? n : "student");

let canvas, ctx, w = 0, h = 0, dpr = 1;
let scene = "landing";
let sceneState = null;
let raf = 0, last = 0, time = 0;
const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false };
let colors = { p: [45, 212, 191], s: [56, 189, 248], light: false };

function hexToRgb(hex) {
    const v = (hex || "").trim().replace("#", "");
    if (v.length !== 6) return null;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function readColors() {
    const cs = getComputedStyle(document.body);
    colors = {
        p: hexToRgb(cs.getPropertyValue("--primary")) || colors.p,
        s: hexToRgb(cs.getPropertyValue("--primary-2")) || colors.s,
        light: document.documentElement.dataset.theme === "light",
    };
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const rand = (a, b) => a + Math.random() * (b - a);

function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sceneState = buildScene(scene);
}

function buildScene(name) {
    if (name === "student") {
        return {
            orbs: Array.from({ length: Math.round(Math.min(16, w / 90)) }, (_, i) => ({
                x: rand(0, w), y: rand(0, h), r: rand(90, 260), vx: rand(-.12, .12), vy: rand(-.1, .1),
                depth: rand(.2, 1), c: i % 2 ? "p" : "s", ph: rand(0, 6.28),
            })),
            crosses: Array.from({ length: Math.round(Math.min(34, w / 45)) }, () => ({
                x: rand(0, w), y: rand(0, h), s: rand(7, 20), vy: rand(-.5, -.15), rot: rand(0, 6.28),
                vr: rand(-.01, .01), depth: rand(.3, 1), c: Math.random() > .5 ? "p" : "s",
            })),
        };
    }
    if (name === "emergency") {
        return { rings: [], spawn: 0, sweep: 0 };
    }
    if (name === "staff") {
        return { gap: w < 700 ? 34 : 40, scan: 0, pulses: [] };
    }
    const count = Math.round(Math.min(95, (w * h) / 15000));
    return {
        nodes: Array.from({ length: count }, () => ({
            x: rand(0, w), y: rand(0, h), vx: rand(-.35, .35), vy: rand(-.35, .35), r: rand(1.2, 2.6),
            c: Math.random() > .5 ? "p" : "s",
        })),
        blobs: [
            { x: w * .2, y: h * .25, r: Math.max(w, h) * .38, c: "p", ph: 0 },
            { x: w * .85, y: h * .7, r: Math.max(w, h) * .34, c: "s", ph: 2 },
        ],
    };
}

function glow(x, y, r, c, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.2832);
    ctx.fill();
}

function drawLanding(dt) {
    const S = sceneState;
    const k = colors.light ? .55 : 1;
    S.blobs.forEach((b) => {
        const ox = Math.sin(time * .0003 + b.ph) * 80, oy = Math.cos(time * .00025 + b.ph) * 60;
        glow(b.x + ox, b.y + oy, b.r, colors[b.c], .16 * k);
    });
    const link = 135;
    for (const n of S.nodes) {
        n.x += n.vx * dt * .06;
        n.y += n.vy * dt * .06;
        if (n.x < -10) n.x = w + 10; else if (n.x > w + 10) n.x = -10;
        if (n.y < -10) n.y = h + 10; else if (n.y > h + 10) n.y = -10;
        if (mouse.active) {
            const dx = n.x - mouse.x, dy = n.y - mouse.y, d2 = dx * dx + dy * dy;
            if (d2 < 22000 && d2 > 1) { const d = Math.sqrt(d2); n.x += (dx / d) * 0.9; n.y += (dy / d) * 0.9; }
        }
    }
    ctx.lineWidth = 1;
    const N = S.nodes;
    for (let i = 0; i < N.length; i++) {
        for (let j = i + 1; j < N.length; j++) {
            const dx = N[i].x - N[j].x, dy = N[i].y - N[j].y, d2 = dx * dx + dy * dy;
            if (d2 < link * link) {
                ctx.strokeStyle = rgba(colors[N[i].c], (1 - Math.sqrt(d2) / link) * .38 * k);
                ctx.beginPath(); ctx.moveTo(N[i].x, N[i].y); ctx.lineTo(N[j].x, N[j].y); ctx.stroke();
            }
        }
        if (mouse.active) {
            const dx = N[i].x - mouse.x, dy = N[i].y - mouse.y, d = Math.hypot(dx, dy);
            if (d < 190) {
                ctx.strokeStyle = rgba(colors.s, (1 - d / 190) * .7 * k);
                ctx.beginPath(); ctx.moveTo(N[i].x, N[i].y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
            }
        }
        ctx.fillStyle = rgba(colors[N[i].c], .85 * k);
        ctx.beginPath(); ctx.arc(N[i].x, N[i].y, N[i].r, 0, 6.2832); ctx.fill();
    }
    if (mouse.active) glow(mouse.x, mouse.y, 160, colors.p, .13 * k);
}

function drawStudent(dt) {
    const S = sceneState;
    const k = colors.light ? .55 : 1;
    const px = mouse.active ? (mouse.x / w - .5) : 0, py = mouse.active ? (mouse.y / h - .5) : 0;
    for (const o of S.orbs) {
        o.x += o.vx * dt * .06; o.y += o.vy * dt * .06;
        if (o.x < -o.r) o.x = w + o.r; else if (o.x > w + o.r) o.x = -o.r;
        if (o.y < -o.r) o.y = h + o.r; else if (o.y > h + o.r) o.y = -o.r;
        const breathe = 1 + Math.sin(time * .0008 + o.ph) * .12;
        glow(o.x - px * 90 * o.depth, o.y - py * 90 * o.depth, o.r * breathe, colors[o.c], .13 * k);
    }
    for (const c of S.crosses) {
        c.y += c.vy * dt * .06; c.rot += c.vr * dt * .06;
        if (c.y < -30) { c.y = h + 30; c.x = rand(0, w); }
        const x = c.x - px * 60 * c.depth, y = c.y - py * 60 * c.depth;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(c.rot);
        ctx.fillStyle = rgba(colors[c.c], .3 * c.depth * k);
        const s = c.s, t = s / 3.2;
        ctx.beginPath();
        ctx.rect(-t, -s, t * 2, s * 2); ctx.rect(-s, -t, s * 2, t * 2);
        ctx.fill();
        ctx.restore();
    }
    ctx.lineWidth = 2; ctx.lineJoin = "round";
    const base = h * .82, speed = time * .12;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
        const u = ((x + speed) % 420) / 420;
        let y = 0;
        if (u > .42 && u < .46) y = -(u - .42) / .04 * 14;
        else if (u >= .46 && u < .5) y = -14 + (u - .46) / .04 * 52;
        else if (u >= .5 && u < .54) y = 38 - (u - .5) / .04 * 48;
        else if (u >= .54 && u < .58) y = -10 + (u - .54) / .04 * 10;
        x === 0 ? ctx.moveTo(x, base + y) : ctx.lineTo(x, base + y);
    }
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, rgba(colors.p, 0)); g.addColorStop(.5, rgba(colors.p, .5 * k)); g.addColorStop(1, rgba(colors.s, 0));
    ctx.strokeStyle = g; ctx.stroke();
}

function drawEmergency(dt) {
    const S = sceneState;
    const k = colors.light ? .6 : 1;
    const cx = w * (w > 900 ? .62 : .5), cy = h * .46;
    const max = Math.max(w, h) * .62;
    glow(cx, cy, max * .55, colors.p, .10 * k);
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
        ctx.strokeStyle = rgba(colors.p, .09 * k);
        ctx.beginPath(); ctx.arc(cx, cy, (max / 4) * i, 0, 6.2832); ctx.stroke();
    }
    S.spawn += dt;
    if (S.spawn > 1500) { S.spawn = 0; S.rings.push({ r: 12, a: .55 }); }
    S.rings = S.rings.filter((q) => q.a > .01);
    for (const q of S.rings) {
        q.r += dt * .22; q.a *= Math.pow(.9994, dt);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rgba(colors.p, q.a * k);
        ctx.beginPath(); ctx.arc(cx, cy, q.r, 0, 6.2832); ctx.stroke();
    }
    S.sweep = (S.sweep + dt * .0011) % 6.2832;
    if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(S.sweep, cx, cy);
        g.addColorStop(0, rgba(colors.s, .22 * k));
        g.addColorStop(.12, rgba(colors.s, 0));
        g.addColorStop(1, rgba(colors.s, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, max, 0, 6.2832); ctx.fill();
    }
    ctx.strokeStyle = rgba(colors.s, .5 * k); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(S.sweep) * max, cy + Math.sin(S.sweep) * max); ctx.stroke();
    glow(cx, cy, 34 + Math.sin(time * .006) * 6, colors.p, .55 * k);
    if (mouse.active) glow(mouse.x, mouse.y, 150, colors.s, .08 * k);
}

function drawStaff(dt) {
    const S = sceneState;
    const k = colors.light ? .6 : 1;
    S.scan = (S.scan + dt * .12) % (w + 300);
    const gap = S.gap;
    const cols = Math.ceil(w / gap) + 1, rows = Math.ceil(h / gap) + 1;
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = i * gap, y = j * gap;
            const ds = Math.abs(x - (S.scan - 150));
            const scanF = Math.max(0, 1 - ds / 170);
            let mF = 0;
            if (mouse.active) mF = Math.max(0, 1 - Math.hypot(x - mouse.x, y - mouse.y) / 210);
            const f = Math.max(scanF, mF);
            const r = 1.1 + f * 3.4;
            ctx.fillStyle = rgba(mF > scanF ? colors.s : colors.p, (.16 + f * .85) * k);
            ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
        }
    }
    const bx = S.scan - 150;
    const bg = ctx.createLinearGradient(bx - 90, 0, bx + 4, 0);
    bg.addColorStop(0, rgba(colors.p, 0)); bg.addColorStop(1, rgba(colors.p, .13 * k));
    ctx.fillStyle = bg; ctx.fillRect(bx - 90, 0, 94, h);
    ctx.fillStyle = rgba(colors.p, .5 * k); ctx.fillRect(bx, 0, 1.5, h);
    const base = h * .5;
    ctx.lineWidth = 2.2; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
        const u = ((x - S.scan * 1.4) % 520 + 520) % 520 / 520;
        let y = 0;
        if (u > .30 && u < .33) y = -(u - .30) / .03 * 16;
        else if (u >= .33 && u < .365) y = -16 + (u - .33) / .035 * 70;
        else if (u >= .365 && u < .40) y = 54 - (u - .365) / .035 * 66;
        else if (u >= .40 && u < .43) y = -12 + (u - .40) / .03 * 12;
        x === 0 ? ctx.moveTo(x, base + y) : ctx.lineTo(x, base + y);
    }
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, rgba(colors.s, 0)); g.addColorStop(.5, rgba(colors.p, .55 * k)); g.addColorStop(1, rgba(colors.s, 0));
    ctx.strokeStyle = g; ctx.stroke();
    if (mouse.active) glow(mouse.x, mouse.y, 200, colors.s, .09 * k);
}

function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(48, now - (last || now));
    last = now; time = now;
    mouse.x += (mouse.tx - mouse.x) * .18;
    mouse.y += (mouse.ty - mouse.y) * .18;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = colors.light ? "source-over" : "lighter";
    if (scene === "student") drawStudent(dt);
    else if (scene === "staff") drawStaff(dt);
    else if (scene === "emergency") drawEmergency(dt);
    else drawLanding(dt);
    ctx.globalCompositeOperation = "source-over";
}

export function setScene(name) {
    scene = name;
    document.body.dataset.scene = sceneAttr(name);
    readColors();
    if (ctx) sceneState = buildScene(scene);
    if (reduceMotion && ctx) { last = 0; frame(performance.now()); cancelAnimationFrame(raf); }
}

export function refreshFxColors() {
    readColors();
}

export function initFx(initialScene = "landing") {
    canvas = document.getElementById("fx-canvas");
    if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.id = "fx-canvas";
        canvas.setAttribute("aria-hidden", "true");
        document.body.prepend(canvas);
    }
    ctx = canvas.getContext("2d");
    if (!ctx) return;
    scene = initialScene;
    document.body.dataset.scene = sceneAttr(scene);
    readColors();
    resize();

    let resizeTimer;
    window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 150); });
    window.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        mouse.tx = e.clientX; mouse.ty = e.clientY;
        if (!mouse.active) { mouse.x = e.clientX; mouse.y = e.clientY; }
        mouse.active = true;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { mouse.active = false; });
    document.addEventListener("visibilitychange", () => {
        cancelAnimationFrame(raf);
        if (!document.hidden && !reduceMotion) { last = 0; raf = requestAnimationFrame(frame); }
    });
    new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    if (reduceMotion) { frame(performance.now()); cancelAnimationFrame(raf); }
    else raf = requestAnimationFrame(frame);
}

export function initTilt() {
    if (window.matchMedia("(hover: none)").matches || reduceMotion) return;
    let current = null, pending = null, ticking = false;

    function reset(el) {
        if (!el) return;
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
    }
    function apply() {
        ticking = false;
        if (!pending) return;
        const { el, x, y } = pending;
        const r = el.getBoundingClientRect();
        const px = (x - r.left) / r.width, py = (y - r.top) / r.height;
        const max = el.classList.contains("flat") ? 2.5 : 6;
        el.style.setProperty("--ry", ((px - .5) * 2 * max).toFixed(2) + "deg");
        el.style.setProperty("--rx", ((.5 - py) * 2 * max).toFixed(2) + "deg");
        el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    }
    document.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const el = e.target instanceof Element ? e.target.closest(".card") : null;
        if (el !== current) { reset(current); current = el; }
        if (!el) return;
        pending = { el, x: e.clientX, y: e.clientY };
        if (!ticking) { ticking = true; requestAnimationFrame(apply); }
    }, { passive: true });
    document.addEventListener("pointerleave", () => { reset(current); current = null; });
}

export function initAmbient() {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    if (fine && !reduceMotion) {
        const aura = document.createElement("div");
        aura.className = "cursor-aura";
        aura.setAttribute("aria-hidden", "true");
        document.body.appendChild(aura);
        let ax = -500, ay = -500, tx = -500, ty = -500;
        window.addEventListener("pointermove", (e) => { tx = e.clientX; ty = e.clientY; aura.style.opacity = "1"; }, { passive: true });
        document.addEventListener("pointerleave", () => { aura.style.opacity = "0"; });
        (function loop() {
            ax += (tx - ax) * .12; ay += (ty - ay) * .12;
            aura.style.transform = `translate3d(${ax - 260}px, ${ay - 260}px, 0)`;
            requestAnimationFrame(loop);
        })();
    }

    const bar = document.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    const onScroll = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (fine && !reduceMotion) {
        document.addEventListener("pointermove", (e) => {
            const el = e.target instanceof Element ? e.target.closest("[data-magnetic]") : null;
            document.querySelectorAll("[data-magnetic].mag-on").forEach((m) => {
                if (m !== el) { m.style.translate = ""; m.classList.remove("mag-on"); }
            });
            if (!el) return;
            const r = el.getBoundingClientRect();
            const dx = (e.clientX - (r.left + r.width / 2)) / r.width, dy = (e.clientY - (r.top + r.height / 2)) / r.height;
            el.style.translate = `${(dx * 12).toFixed(1)}px ${(dy * 9).toFixed(1)}px`;
            el.classList.add("mag-on");
        }, { passive: true });
    }

    document.querySelectorAll("[data-split]").forEach((el) => {
        const walk = (node) => {
            [...node.childNodes].forEach((c) => {
                if (c.nodeType === 3) {
                    const frag = document.createDocumentFragment();
                    c.textContent.split(/(\s+)/).forEach((tok) => {
                        if (/^\s+$/.test(tok) || tok === "") { frag.appendChild(document.createTextNode(tok)); return; }
                        const w = document.createElement("span");
                        w.className = "w";
                        const i = document.createElement("span");
                        i.textContent = tok;
                        w.appendChild(i);
                        frag.appendChild(w);
                    });
                    c.replaceWith(frag);
                } else if (c.nodeType === 1 && c.tagName !== "BR") walk(c);
            });
        };
        walk(el);
        el.querySelectorAll(".w > span").forEach((s, i) => { s.style.animationDelay = (0.12 + i * 0.075).toFixed(2) + "s"; });
    });

    document.body.classList.add("page-in");
    document.addEventListener("click", (e) => {
        const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
        if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || reduceMotion) return;
        const href = a.getAttribute("href");
        if (!href || href.startsWith("#") || href.startsWith("tel:") || href.startsWith("mailto:") || /^https?:/.test(href)) return;
        e.preventDefault();
        document.body.classList.add("page-out");
        setTimeout(() => { location.href = href; }, 220);
    });
    window.addEventListener("pageshow", (e) => { if (e.persisted) document.body.classList.remove("page-out"); });
}
