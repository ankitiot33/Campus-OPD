import { api } from "./api.js";
import { hydrateIcons } from "./common.js";
import qrcode from "./vendor/qrcode.mjs";

hydrateIcons();

const $ = (id) => document.getElementById(id);
const IST = { timeZone: "Asia/Kolkata" };
let offset = 0;
let soundOn = false;
const lastServing = new Map();
let firstLoad = true;

function tickClock() {
    const now = new Date(Date.now() + offset);
    $("tvTime").textContent = now.toLocaleTimeString("en-IN", { ...IST, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
    $("tvDate").textContent = now.toLocaleDateString("en-IN", { ...IST, weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · IST";
}
setInterval(tickClock, 1000);
tickClock();

{
    const url = location.origin + "/login.html?role=student&mode=signup";
    $("tvUrl").textContent = location.host;
    try {
        const qr = qrcode(0, "M");
        qr.addData(url);
        qr.make();
        $("tvQr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch { $("tvQr").hidden = true; }
}

function spokenToken(code) {
    return code.replace("-", " ").split("").map((c) => (c === " " ? " " : c)).join(" ");
}
function announce(dept, code) {
    if (!soundOn || !("speechSynthesis" in window)) return;
    const en = new SpeechSynthesisUtterance(`Token ${spokenToken(code)}, please proceed to ${dept}.`);
    en.lang = "en-IN";
    const hi = new SpeechSynthesisUtterance(`टोकन ${spokenToken(code)}, कृपया ${dept} में आएं।`);
    hi.lang = "hi-IN";
    window.speechSynthesis.speak(en);
    window.speechSynthesis.speak(hi);
}
$("tvSound").addEventListener("click", () => {
    soundOn = !soundOn;
    $("tvSound").textContent = soundOn ? "Voice announcements: ON" : "Enable voice announcements";
    if (soundOn && "speechSynthesis" in window) {
        const t = new SpeechSynthesisUtterance("Voice announcements are on.");
        t.lang = "en-IN";
        window.speechSynthesis.speak(t);
    }
});
$("tvFull").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => { });
});
setTimeout(() => document.body.classList.add("hide-ui"), 20000);

function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function render(list) {
    const grid = $("tvGrid");
    if (!grid.children.length) {
        grid.innerHTML = list.map((d) => `
          <section class="tv-card" data-dept="${esc(d.department)}">
            <h2>${esc(d.department)}<span>${esc(d.code)}</span></h2>
            <div class="tv-now"><div><small>Now serving</small><b class="none">—</b></div></div>
            <div class="tv-next"><span>Next</span><span class="tv-list"></span><span class="tv-wait"></span></div>
          </section>`).join("");
    }
    list.forEach((d) => {
        const card = grid.querySelector(`[data-dept="${CSS.escape(d.department)}"]`);
        if (!card) return;
        const b = card.querySelector(".tv-now b");
        const shown = d.nowServing || null;
        b.textContent = shown || "—";
        b.classList.toggle("none", !shown);
        card.querySelector(".tv-list").innerHTML = d.next && d.next.length
            ? d.next.map((n) => `<i>${esc(n)}</i>`).join("") : "<i style=\"background:none;font-weight:500\">no one waiting</i>";
        card.querySelector(".tv-wait").textContent = d.waiting + " waiting";

        const before = lastServing.get(d.department);
        if (shown && before !== shown && !firstLoad) {
            card.classList.remove("flash");
            void card.offsetWidth;
            card.classList.add("flash");
            announce(d.department, shown);
        }
        lastServing.set(d.department, shown);
    });
    firstLoad = false;
}

async function load() {
    try {
        const s = await api("/api/public/stats", { auth: false });
        if (s.serverTime) offset = new Date(s.serverTime).getTime() - Date.now();
        const pill = $("tvOpen");
        pill.textContent = s.open ? "OPD is open" : "OPD is closed";
        pill.className = "pill " + (s.open ? "pill-live" : "pill-closed");
        $("tvHours").textContent = s.hours || "";
        if (Array.isArray(s.serving)) render(s.serving);
    } catch {
        $("tvOpen").textContent = "Reconnecting…";
    }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 4000);
