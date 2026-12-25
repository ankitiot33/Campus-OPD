import { api, getToken, getUser, homeFor } from "./api.js";
import { initThemeToggle, hydrateIcons, initReveal, countUp, initClock } from "./common.js";
import { initFx, initTilt, initAmbient } from "./background-effects.js";

hydrateIcons();
initThemeToggle(document.getElementById("themeToggle"));
initClock(api);
initFx("landing");
initTilt();
initAmbient();
initReveal();

const user = getUser();
if (getToken() && user) {
    const loginBtn = document.querySelector(".nav-actions .btn-primary");
    loginBtn.textContent = "Open dashboard";
    loginBtn.href = homeFor(user);
}

async function loadConfig() {
    try {
        const cfg = await api("/api/auth/config", { auth: false });
        const c = cfg.college || {};
        if (c.address || c.name) {
            const name = c.name || "";
            const rest = (c.address || "").split(",").map((x) => x.trim()).filter((x) => x && !name.toLowerCase().includes(x.toLowerCase()));
            document.getElementById("cAddress").textContent = [name, ...rest].filter(Boolean).join(", ");
        }
        if (c.phone) {
            document.getElementById("cPhone").textContent = c.phone;
            document.getElementById("cPhone").href = "tel:" + c.phone.replace(/[^\d+]/g, "");
            document.getElementById("cPhoneRow").classList.remove("hidden");
        }
        if (c.email) {
            document.getElementById("cEmail").textContent = c.email;
            document.getElementById("cEmail").href = "mailto:" + c.email;
            document.getElementById("cEmailRow").classList.remove("hidden");
        }
        document.getElementById("cHours").textContent = cfg.opdHours || "—";
    } catch { }
}

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const T = {
    ticket: document.getElementById("ticket"),
    main: document.getElementById("ticketMain"),
    tabs: document.getElementById("ticketTabs"),
    num: document.getElementById("ticketNum"),
    label: document.getElementById("ticketLabel"),
    next: document.getElementById("ticketNext"),
    bar: document.getElementById("barcode"),
};
let depts = [];
let selName = null;
let picked = false;
let hovering = false;

function paintNumber(text) {
    const prev = T.num.dataset.v || "";
    if (prev === text) return;
    T.num.dataset.v = text;
    T.num.classList.toggle("none", text === "—");
    T.num.textContent = "";
    [...text].forEach((ch, i) => {
        const d = document.createElement("span");
        d.className = "d";
        d.textContent = ch;
        if (prev && !reduce && prev[i] !== ch) { d.classList.add("roll"); d.style.animationDelay = (i * 40) + "ms"; }
        T.num.appendChild(d);
    });
    T.bar.textContent = "";
    const seed = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    for (let i = 0; i < 26; i++) {
        const bar = document.createElement("i");
        bar.style.width = (1 + ((seed >>> (i % 24)) + i * 3) % 4) + "px";
        T.bar.appendChild(bar);
    }
}

function paintTicket() {
    if (!depts.length) return;
    const d = depts.find((x) => x.department === selName) || depts[0];
    selName = d.department;
    [...T.tabs.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.name === selName)));
    paintNumber(d.nowServing || "—");
    T.label.textContent = d.nowServing ? "Now serving" : "No one called yet";
    T.next.textContent = "";
    if (d.next && d.next.length) d.next.forEach((n) => { const i = document.createElement("i"); i.textContent = n; T.next.appendChild(i); });
    else { const i = document.createElement("i"); i.textContent = "no one waiting"; i.style.fontWeight = "500"; T.next.appendChild(i); }
    countUp(document.getElementById("statWaiting"), d.waiting || 0);
}

function buildTabs() {
    const names = depts.map((d) => d.department).join("|");
    if (T.tabs.dataset.names === names) return;
    T.tabs.dataset.names = names;
    T.tabs.textContent = "";
    if (depts.length < 2) return;
    depts.forEach((d) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ticket-tab";
        b.dataset.name = d.department;
        b.textContent = d.department;
        b.addEventListener("click", () => { picked = true; selName = d.department; paintTicket(); });
        T.tabs.appendChild(b);
    });
}

function sizePerforation() { T.ticket.style.setProperty("--perf", T.main.offsetHeight + "px"); }
if ("ResizeObserver" in window) new ResizeObserver(sizePerforation).observe(T.main);
sizePerforation();

const wrap = T.ticket.parentElement;
if (!reduce) {
    wrap.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = T.ticket.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
        hovering = true;
        T.ticket.classList.add("live");
        T.ticket.style.setProperty("--ry", ((x - .5) * 14).toFixed(2) + "deg");
        T.ticket.style.setProperty("--rx", ((.5 - y) * 10).toFixed(2) + "deg");
        T.ticket.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
        T.ticket.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    });
    wrap.addEventListener("pointerleave", () => {
        hovering = false;
        T.ticket.classList.remove("live");
        T.ticket.style.setProperty("--rx", "0deg");
        T.ticket.style.setProperty("--ry", "0deg");
    });
}
setInterval(() => {
    if (picked || hovering || document.hidden || depts.length < 2) return;
    const i = depts.findIndex((d) => d.department === selName);
    selName = depts[(i + 1) % depts.length].department;
    paintTicket();
}, 7000);

async function loadStats() {
    try {
        const s = await api("/api/public/stats", { auth: false });
        countUp(document.getElementById("statServed"), s.servedToday);
        if (Array.isArray(s.serving) && s.serving.length) {
            depts = s.serving.map((d) => ({ department: d.department, nowServing: d.nowServing, next: d.next || [], waiting: d.waiting }));
        } else if (Array.isArray(s.byDepartment) && s.byDepartment.length) {
            depts = s.byDepartment.map((d) => ({ department: d.department, nowServing: null, next: [], waiting: d.waiting }));
        } else {
            depts = [{ department: "All departments", nowServing: null, next: [], waiting: s.waitingNow }];
        }
        buildTabs();
        paintTicket();
        const pill = document.getElementById("openPill");
        pill.textContent = s.open ? "OPD is open now" : "OPD is closed right now";
        pill.className = "pill " + (s.open ? "pill-live" : "pill-closed");
        document.getElementById("hoursLine").textContent = "Timings: " + s.hours;
    } catch {
        document.getElementById("openPill").textContent = "Live status unavailable";
    }
}

loadConfig();
loadStats();
setInterval(() => { if (!document.hidden) loadStats(); }, 6000);
