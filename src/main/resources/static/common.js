import "./translations.js";
import "./shortcuts.js";

const svg = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const ICONS = {
    eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2"/><path d="M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
    pulse: svg('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'),
    shield: svg('<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>'),
    bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
    phone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
    pin: svg('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    cap: svg('<path d="M2 9l10-5 10 5-10 5L2 9z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/>'),
    badge: svg('<path d="M9 3h6l1 4-4 3-4-3 1-4z"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    ticket: svg('<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3v3z"/><path d="M14 6v12" stroke-dasharray="2 3"/>'),
    chat: svg('<path d="M4 5h16v11H9l-5 4V5z"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5a3.5 3.5 0 0 1 0 7"/><path d="M18 20a6.5 6.5 0 0 0-3-5.5"/>'),
    pill: svg('<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="M9.5 8.8l5 6.4"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>'),
    moon: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'),
    logout: svg('<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5"/><path d="M15 8l4 4-4 4M19 12H9"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    send: svg('<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>'),
    siren: svg('<path d="M7 18v-6a5 5 0 0 1 10 0v6"/><path d="M5 18h14v3H5z"/><path d="M12 3v2M4.5 6l1.5 1.5M19.5 6L18 7.5M2 12h2M20 12h2"/>'),
    lung: svg('<path d="M12 4v9"/><path d="M12 8C9 8 6 11 6 16c0 2 1 4 3 4s3-2 3-4"/><path d="M12 8c3 0 6 3 6 8 0 2-1 4-3 4s-3-2-3-4"/>'),
    drop: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
    heart: svg('<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>'),
    bolt2: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>'),
    bandage: svg('<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M10 10.5v.01M14 13.5v.01M12 12v.01"/>'),
    skull: svg('<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/>'),
    more: svg('<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>'),
    google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4z"/><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5z"/><path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3z"/><path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7.4 9 5.4 12 5.4z"/></svg>',
};

export function hydrateIcons(root = document) {
    root.querySelectorAll("[data-icon]").forEach((el) => {
        if (el.dataset.hydrated) return;
        const svgStr = ICONS[el.dataset.icon];
        if (svgStr) { el.innerHTML = svgStr; el.dataset.hydrated = "1"; }
    });
}

let toastWrap;
export function toast(message, type = "info", ms = 4200) {
    if (!toastWrap) {
        toastWrap = document.createElement("div");
        toastWrap.className = "toast-wrap";
        toastWrap.setAttribute("role", "status");
        toastWrap.setAttribute("aria-live", "polite");
        document.body.appendChild(toastWrap);
    }
    const t = document.createElement("div");
    t.className = "toast " + type;
    t.textContent = message;
    toastWrap.appendChild(t);
    const close = () => { t.classList.add("out"); setTimeout(() => t.remove(), 300); };
    setTimeout(close, ms);
    t.addEventListener("click", close);
}

export function initThemeToggle(btn) {
    let saved = null;
    try { saved = localStorage.getItem("opd-theme"); } catch { }
    apply(saved === "light" ? "light" : "dark");
    function apply(mode) {
        document.documentElement.dataset.theme = mode;
        if (btn) {
            btn.innerHTML = mode === "light" ? ICONS.moon : ICONS.sun;
            btn.setAttribute("aria-label", mode === "light" ? "Switch to dark theme" : "Switch to light theme");
        }
    }
    if (btn) {
        btn.addEventListener("click", () => {
            const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
            apply(next);
            try { localStorage.setItem("opd-theme", next); } catch { }
        });
    }
}

export function initPasswordEyes(root = document) {
    root.querySelectorAll('input[type="password"], input[data-secret]').forEach((input) => {
        if (input.dataset.eye) return;
        input.dataset.eye = "1";
        const wrap = input.parentElement;
        wrap.classList.add("input-wrap", "has-eye");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "eye";
        btn.setAttribute("aria-label", "Show password");
        btn.innerHTML = ICONS.eye;
        btn.addEventListener("click", () => {
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            btn.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
            btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
            input.focus({ preventScroll: true });
        });
        wrap.appendChild(btn);
    });
}

export function initReveal() {
    const items = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) { items.forEach((i) => i.classList.add("in")); return; }
    const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: .12 });
    items.forEach((i) => io.observe(i));
}

export function countUp(el, to, ms = 700) {
    if (!el) return;
    const from = parseInt(el.textContent, 10) || 0;
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = to; return; }
    const start = performance.now();
    (function tick(now) {
        const p = Math.min(1, (now - start) / ms);
        el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
    })(start);
}

export function fireConfetti() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = document.createElement("canvas");
    c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998";
    c.width = innerWidth; c.height = innerHeight;
    document.body.appendChild(c);
    const g = c.getContext("2d");
    const cols = ["#2dd4bf", "#38bdf8", "#fbbf24", "#a78bfa", "#fb7185"];
    const bits = Array.from({ length: 130 }, () => ({
        x: innerWidth / 2, y: innerHeight * .35, vx: (Math.random() - .5) * 16, vy: Math.random() * -14 - 3,
        s: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[(Math.random() * cols.length) | 0],
    }));
    let frames = 0;
    (function step() {
        g.clearRect(0, 0, c.width, c.height);
        bits.forEach((b) => {
            b.vy += .38; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.vx *= .99;
            g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * .6); g.restore();
        });
        if (++frames < 150) requestAnimationFrame(step); else c.remove();
    })();
}

export function fmtDate(iso) { return iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"; }
export function fmtTime(iso) { return iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"; }

export async function withBusy(btn, busyLabel, fn) {
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> ${busyLabel}`;
    try { return await fn(); }
    finally { btn.disabled = false; btn.innerHTML = original; }
}

const IST_FMT = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true,
});
const DAY_CODES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DAY_NAMES = { SUN: "Sun", MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat" };

let clockOffset = 0;
let opd = null;

export function serverNow() { return Date.now() + clockOffset; }

function istNow() {
    const parts = {};
    IST_FMT.formatToParts(new Date(Date.now() + clockOffset)).forEach((p) => { parts[p.type] = p.value; });
    let h = parseInt(parts.hour, 10) % 12;
    if (parts.dayPeriod === "PM") h += 12;
    return {
        dow: DAY_CODES.indexOf(parts.weekday.toUpperCase().slice(0, 3)),
        h, m: parseInt(parts.minute, 10), s: parseInt(parts.second, 10),
        dateText: `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`,
        timeText: `${parts.hour}:${parts.minute}:${parts.second} ${parts.dayPeriod}`,
    };
}

function toMin(hhmm) { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; }
function fmt12(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    return `${h % 12 === 0 ? 12 : h % 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h >= 12 ? "PM" : "AM"}`;
}
function fmtLeft(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m} min`;
    return `${sec}s`;
}

export function opdStatus() {
    if (!opd) return null;
    const n = istNow();
    const openMin = toMin(opd.opensAt), closeMin = toMin(opd.closesAt);
    const nowSec = n.h * 3600 + n.m * 60 + n.s;
    const todayOpen = opd.openDays.includes(DAY_CODES[n.dow]);
    if (todayOpen && nowSec >= openMin * 60 && nowSec < closeMin * 60) {
        const left = closeMin * 60 - nowSec;
        return { open: true, soon: left <= 1800, text: `Open now · closes ${fmt12(opd.closesAt)}`, countdown: fmtLeft(left) + " left", left };
    }
    for (let add = 0; add <= 7; add++) {
        const code = DAY_CODES[(n.dow + add) % 7];
        if (!opd.openDays.includes(code)) continue;
        if (add === 0 && nowSec >= openMin * 60) continue;
        const wait = add * 86400 + openMin * 60 - nowSec;
        const when = add === 0 ? "today" : add === 1 ? "tomorrow" : DAY_NAMES[code];
        return { open: false, soon: wait <= 1800, text: `Closed · opens ${when} ${fmt12(opd.opensAt)}`, countdown: "in " + fmtLeft(wait), left: wait };
    }
    return { open: false, soon: false, text: "Closed", countdown: "", left: 0 };
}

export function initClock(apiFn) {
    const header = document.querySelector(".navbar");
    if (!header || header.querySelector(".topstrip")) return;
    const strip = document.createElement("div");
    strip.className = "topstrip";
    strip.innerHTML = `
      <div class="container strip-inner">
        <div class="strip-clock" title="Indian Standard Time">
          <span class="strip-ico">${ICONS.clock}</span>
          <span class="strip-date"></span><span class="strip-sep">·</span><b class="strip-time"></b><span class="strip-tz">IST</span>
        </div>
        <div class="strip-opd" id="opdStrip" hidden>
          <i class="opd-dot"></i><b class="opd-text"></b><span class="opd-count"></span>
        </div>
        <a class="strip-sos" href="emergency.html" title="Emergency gateway">${ICONS.siren}<span>Emergency</span><b>108 · 112</b></a>
      </div>`;
    header.prepend(strip);

    const dateEl = strip.querySelector(".strip-date"), timeEl = strip.querySelector(".strip-time");
    const opdEl = strip.querySelector("#opdStrip"), textEl = strip.querySelector(".opd-text"), countEl = strip.querySelector(".opd-count");

    function tick() {
        const n = istNow();
        dateEl.textContent = n.dateText;
        timeEl.textContent = n.timeText;
        const st = opdStatus();
        if (st) {
            opdEl.hidden = false;
            textEl.textContent = st.text;
            countEl.textContent = st.countdown;
            opdEl.dataset.state = st.open ? (st.soon ? "closing" : "open") : (st.soon ? "opening" : "closed");
        }
    }
    async function sync() {
        try {
            const s = await apiFn("/api/public/stats", { auth: false });
            if (s.serverTime) clockOffset = new Date(s.serverTime).getTime() - Date.now();
            opd = { opensAt: s.opensAt, closesAt: s.closesAt, openDays: s.openDays, hours: s.hours, enforced: s.enforced };
        } catch { }
        tick();
    }
    tick();
    setInterval(tick, 1000);
    sync();
    setInterval(() => { if (!document.hidden) sync(); }, 60000);
}

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/service-worker.js").catch(() => { });
    });
}
