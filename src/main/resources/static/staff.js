import { api, requireRole, logout, escapeHtml, downloadFile } from "./api.js";
import { toast, initThemeToggle, hydrateIcons, countUp, fmtTime, withBusy, initClock, serverNow, ICONS } from "./common.js";
import qrcode from "./vendor/qrcode.mjs";
import { initFx, initTilt, initAmbient } from "./background-effects.js";

const FALLBACK_DEPTS = ["General Medicine", "Dental", "ENT", "Orthopedics", "Gynaecology", "Dermatology"];
const $ = (id) => document.getElementById(id);
const SOUND_KEY = "opd-sos-sound";

const user = requireRole("staff");
hydrateIcons();
initThemeToggle($("themeToggle"));
$("logoutBtn").addEventListener("click", logout);

let queue = { waiting: [], inProgress: [], completed: [], completedToday: 0 };
let lastSig = "";
let prevStatus = null;
const statCache = { waiting: -1, progress: -1, completed: -1 };
let queueErrorShown = false;
let busy = false;
let activeToken = null;
let department = "";
let activePane = "waitingPane";

const CAT_LABEL = {
    breathing: "Can't breathe", unconscious: "Not responding", bleeding: "Heavy bleeding", "chest-pain": "Chest pain",
    seizure: "Seizure", injury: "Injury or fall", poisoning: "Poisoning", other: "Something else",
};

if (user) {
    initClock(api);
    initFx("staff");
    initTilt();
    initAmbient();
    $("welcomeName").textContent = /^dr\.?\s/i.test(user.name || "") ? user.name : "Dr. " + (user.name || "Doctor");
    initTabs();
    initFilter();
    initPrescriptionModal();
    initSound();
    $("callNextBtn").addEventListener("click", callNext);
    refreshQueue();
    refreshSos();
    setInterval(refreshQueue, 3000);
    setInterval(refreshSos, 3000);
    setInterval(tickSos, 1000);
    setInterval(() => { if (!document.hidden && activePane === "insightsPane") loadInsights(); }, 15000);
    setInterval(() => { if (!document.hidden && activePane === "activityPane") loadActivity(); }, 20000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { refreshQueue(); refreshSos(); } });
    document.addEventListener("keydown", (e) => {
        if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target) &&
            !$("prescriptionBackdrop").classList.contains("open")) callNext();
        if (e.key === "Escape") closeModal();
    });
}

function isTyping(el) { return ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName); }

function initTabs() {
    document.querySelectorAll(".dash-tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".dash-tab").forEach((t) => t.classList.remove("active"));
            document.querySelectorAll(".dash-pane").forEach((p) => p.classList.add("hidden"));
            tab.classList.add("active");
            activePane = tab.dataset.pane;
            const pane = $(activePane);
            pane.classList.remove("hidden", "pane-enter"); void pane.offsetWidth; pane.classList.add("pane-enter");
            if (activePane === "insightsPane") loadInsights();
            if (activePane === "activityPane") loadActivity();
        });
    });
}

function initFilter() {
    const sel = $("deptFilter");
    FALLBACK_DEPTS.forEach((d) => { const o = document.createElement("option"); o.value = d; o.textContent = d; sel.appendChild(o); });
    sel.addEventListener("change", () => {
        department = sel.value;
        lastSig = ""; prevStatus = null;
        statCache.waiting = statCache.progress = statCache.completed = -1;
        refreshQueue();
    });
}

async function refreshQueue() {
    if (document.hidden) return;
    try {
        const url = "/api/tokens/queue" + (department ? "?department=" + encodeURIComponent(department) : "");
        const data = await api(url);
        queueErrorShown = false;
        setLive(true);
        const sig = JSON.stringify(data);
        if (sig === lastSig) return;
        lastSig = sig;
        queue = data;

        const current = new Map();
        [...data.waiting, ...data.inProgress, ...data.completed].forEach((t) => current.set(t.id, t.status));

        renderStats();
        renderQueue("waiting", data.waiting, current);
        renderQueue("in-progress", data.inProgress, current);
        renderQueue("completed", data.completed, current);
        prevStatus = current;
    } catch (err) {
        setLive(false);
        if (!queueErrorShown) {
            toast("Couldn't load the live queue: " + err.message, "error", 6000);
            queueErrorShown = true;
        }
    }
}

function setLive(ok) {
    const p = $("livePill");
    p.textContent = ok ? "Live" : "Reconnecting…";
    p.className = "pill " + (ok ? "pill-live" : "pill-waiting");
}

function renderStats() {
    animateStat("statWaiting", queue.waiting.length, "waiting");
    animateStat("statProgress", queue.inProgress.length, "progress");
    animateStat("statCompleted", queue.completedToday, "completed");
}
function animateStat(id, value, key) {
    if (statCache[key] === value) return;
    countUp($(id), value, 600);
    statCache[key] = value;
}

function renderQueue(status, tokens, current) {
    const containerId = status === "waiting" ? "waitingList" : status === "in-progress" ? "progressList" : "completedList";
    const emptyId = status === "waiting" ? "waitingEmpty" : status === "in-progress" ? "progressEmpty" : "completedEmpty";
    const container = $(containerId);
    container.innerHTML = "";
    $(emptyId).classList.toggle("hidden", tokens.length > 0);

    tokens.forEach((t, i) => {
        const isNew = prevStatus && !prevStatus.has(t.id);
        const isChanged = prevStatus && prevStatus.has(t.id) && prevStatus.get(t.id) !== t.status;
        const row = document.createElement("div");
        row.className = "card flat row-item" + (isNew ? " row-slide-in" : isChanged ? " row-flash" : "");

        let actions = "";
        if (status === "waiting") {
            actions = `<span class="text-sm muted">#${i + 1} in line</span>
                <button class="btn btn-secondary btn-sm skip-btn">No-show</button>
                <button class="btn btn-primary btn-sm call-btn">Call</button>`;
        } else if (status === "in-progress") {
            actions = `<button class="btn btn-secondary btn-sm skip-btn">No-show</button>
                <button class="btn btn-primary btn-sm attend-btn">Write prescription</button>`;
        } else {
            actions = `<span class="text-sm muted">Done at ${fmtTime(t.completedAt)}</span>`;
        }

        row.innerHTML = `
      <div>
        <strong>${escapeHtml(t.tokenNumber)}</strong> · ${escapeHtml(t.patientName)}
        <p class="text-sm mb-0">${escapeHtml(t.department)} · issued ${fmtTime(t.issuedAt)}</p>
      </div>
      <div class="flex center gap-1 wrap">${actions}</div>`;

        const call = row.querySelector(".call-btn");
        if (call) call.addEventListener("click", () => act(call, () => api(`/api/tokens/${t.id}/call`, { method: "POST" }), `${t.tokenNumber} called.`));
        const skip = row.querySelector(".skip-btn");
        if (skip) skip.addEventListener("click", () => {
            if (confirm(`Mark ${t.tokenNumber} (${t.patientName}) as a no-show?`)) {
                act(skip, () => api(`/api/tokens/${t.id}/skip`, { method: "POST" }), `${t.tokenNumber} marked as no-show.`);
            }
        });
        const attend = row.querySelector(".attend-btn");
        if (attend) attend.addEventListener("click", () => openPrescriptionModal(t));
        container.appendChild(row);
    });
}

async function act(btn, fn, okMessage) {
    if (busy) return;
    busy = true;
    try {
        await withBusy(btn, "", fn);
        toast(okMessage, "success");
    } catch (err) {
        toast(err.message || "Couldn't update the queue. Please try again.", "error");
    } finally {
        busy = false;
        lastSig = "";
        refreshQueue();
    }
}

function callNext() {
    if (busy) return;
    if (!queue.waiting.length) { toast("No one is waiting right now.", "info"); return; }
    const next = queue.waiting[0];
    act($("callNextBtn"), () => api(`/api/tokens/${next.id}/call`, { method: "POST" }), `${next.tokenNumber} called to ${next.department}.`);
}

const FLOW = [["acknowledged", "Seen it"], ["on-the-way", "On the way"], ["arrived", "Arrived"], ["resolved", "Resolved"]];
const STATUS_INDEX = { raised: -1, acknowledged: 0, "on-the-way": 1, arrived: 2 };
const OVERDUE_SECONDS = 120;
const ALARM_EVERY_MS = 8000;

let sosSeen = new Set();
let sosFirstLoad = true;
let sosBusy = false;
let lastAlarm = 0;
let lastSosSig = "";
let audioCtx = null;
const baseTitle = document.title;

function soundOn() { return $("sosSound").checked; }

function unlockAudio() {
    if (!audioCtx) {
        try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
}

function initSound() {
    const box = $("sosSound");
    try { box.checked = localStorage.getItem(SOUND_KEY) === "1"; } catch { }
    box.addEventListener("change", async () => {
        try { localStorage.setItem(SOUND_KEY, box.checked ? "1" : "0"); } catch { }
        if (box.checked) {
            unlockAudio();
            beep(2);
            if ("Notification" in window && Notification.permission === "default") {
                try { await Notification.requestPermission(); } catch { }
            }
        }
    });
    const unlockOnce = () => { if (soundOn()) unlockAudio(); };
    window.addEventListener("pointerdown", unlockOnce, { once: true });
    window.addEventListener("keydown", unlockOnce, { once: true });
}

function beep(times = 3) {
    if (!audioCtx || audioCtx.state !== "running") return;
    const t0 = audioCtx.currentTime;
    for (let i = 0; i < times; i++) {
        const start = t0 + i * 0.3;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "square";
        osc.frequency.value = i % 2 ? 740 : 988;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
    }
}

async function refreshSos() {
    try {
        const data = await api("/api/emergency/active");
        renderSos(data.active);
        renderRecentSos(data.recent);
    } catch { }
}

function renderSos(list) {
    const panel = $("sosPanel");
    const fresh = list.filter((a) => !sosSeen.has(a.id));
    list.forEach((a) => sosSeen.add(a.id));

    panel.classList.toggle("hidden", list.length === 0);
    $("sosCount").textContent = list.length;
    document.title = list.length ? `(${list.length}) EMERGENCY · ${baseTitle}` : baseTitle;

    const host = $("sosList");
    const sig = JSON.stringify(list);
    if (sig !== lastSosSig) {
    lastSosSig = sig;
    host.innerHTML = "";
    list.forEach((a) => {
        const cur = STATUS_INDEX[a.status] ?? -1;
        const card = document.createElement("div");
        card.className = "card flat sos-alert";
        card.dataset.id = a.id;
        card.dataset.raised = a.raisedAt;
        card.dataset.status = a.status;

        const gps = /GPS:\s*(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(a.description || "");
        const mapLink = gps ? `<a href="https://www.google.com/maps?q=${gps[1]},${gps[2]}" target="_blank" rel="noopener noreferrer">Open on map</a>` : "";
        const who = a.linkedAccount ? (a.forSomeoneElse ? "Raised by a student for someone else" : "Student account")
            : "Raised without an account";
        const buttons = FLOW.map(([key, label], i) => {
            const disabled = i <= cur;
            const primary = i === cur + 1;
            return `<button class="btn btn-sm ${primary ? "btn-sos" : "btn-secondary"}" data-status="${key}" ${disabled ? "disabled" : ""}>${label}</button>`;
        }).join("");

        card.innerHTML = `
          <div class="flex between wrap gap-2" style="align-items:flex-start">
            <div>
              <div class="flex center gap-1 wrap"><strong style="font-size:1.15rem">${escapeHtml(a.code)}</strong>
                <span class="pill pill-closed">${escapeHtml(CAT_LABEL[a.category] || a.category)}</span>
                <span class="pill pill-waiting">${escapeHtml(a.status.replace(/-/g, " "))}</span></div>
              <p class="mb-0 mt-1"><strong>${escapeHtml(a.patientName || "Unknown")}</strong> · ${escapeHtml(a.location)}</p>
              <p class="text-sm mb-0">${a.phone ? `<a href="tel:${escapeHtml(a.phone.replace(/[^\d+]/g, ""))}">${escapeHtml(a.phone)}</a> · ` : ""}${escapeHtml(who)}${mapLink ? " · " + mapLink : ""}</p>
              ${a.description ? `<p class="text-sm mb-0" style="margin-top:6px">${escapeHtml(a.description)}</p>` : ""}
              ${a.respondedBy ? `<p class="text-sm mb-0">Responder: ${escapeHtml(a.respondedBy)}</p>` : ""}
            </div>
            <div style="text-align:right"><div class="when" data-since="${escapeHtml(a.raisedAt)}">—</div></div>
          </div>
          <div class="flex gap-1 wrap" style="margin-top:14px">${buttons}
            <button class="btn btn-sm btn-danger" data-status="false-alarm">False alarm</button></div>`;

        card.querySelectorAll("button[data-status]").forEach((b) => {
            b.addEventListener("click", () => setSosStatus(a, b));
        });
        host.appendChild(card);
    });
    }
    tickSos();

    if (fresh.length && !sosFirstLoad) {
        const a = fresh[0];
        toast(`Emergency ${a.code}: ${CAT_LABEL[a.category] || a.category} at ${a.location}`, "error", 12000);
        if (navigator.vibrate) navigator.vibrate([300, 120, 300]);
        if (document.hidden && "Notification" in window && Notification.permission === "granted") {
            try { new Notification("Emergency " + a.code, { body: `${CAT_LABEL[a.category] || a.category} at ${a.location}`, tag: "opd-sos", requireInteraction: true }); } catch { }
        }
    }
    sosFirstLoad = false;

    const unopened = list.some((a) => a.status === "raised");
    if (unopened && soundOn() && Date.now() - lastAlarm > ALARM_EVERY_MS) { lastAlarm = Date.now(); beep(3); }
}

function tickSos() {
    document.querySelectorAll("#sosList .card").forEach((card) => {
        const since = Date.parse(card.dataset.raised);
        const sec = Math.max(0, Math.floor((serverNow() - since) / 1000));
        const m = Math.floor(sec / 60), s = sec % 60;
        const el = card.querySelector(".when");
        if (el) el.textContent = `raised ${m}:${String(s).padStart(2, "0")} ago`;
        card.classList.toggle("overdue", card.dataset.status === "raised" && sec > OVERDUE_SECONDS);
    });
}

async function setSosStatus(alert, btn) {
    const status = btn.dataset.status;
    if (sosBusy) return;
    if (status === "false-alarm" && !confirm(`Close ${alert.code} as a false alarm?`)) return;
    if (status === "resolved" && !confirm(`Mark ${alert.code} as resolved?`)) return;
    sosBusy = true;
    try {
        await withBusy(btn, "", () => api(`/api/emergency/${alert.id}/status`, { method: "POST", body: { status } }));
        toast(`${alert.code} updated.`, "success", 2500);
    } catch (err) {
        toast(err.message || "Couldn't update the alert.", "error", 5000);
    } finally {
        sosBusy = false;
        refreshSos();
    }
}

function renderRecentSos(list) {
    const host = $("sosRecent");
    host.innerHTML = "";
    $("sosRecentEmpty").classList.toggle("hidden", list.length > 0);
    list.forEach((a) => {
        const ok = a.status === "resolved";
        const row = document.createElement("div");
        row.className = "feed-item";
        row.innerHTML = `<div class="feed-ico">${ok ? ICONS.check : ICONS.close}</div>
          <div><p><strong>${escapeHtml(a.code)}</strong> · ${escapeHtml(CAT_LABEL[a.category] || a.category)} · ${escapeHtml(a.location)}</p>
          <p class="muted">${ok ? "Resolved" : "False alarm"}${a.respondedBy ? " · " + escapeHtml(a.respondedBy) : ""}</p></div>
          <span class="t">${fmtTime(a.closedAt)}</span>`;
        host.appendChild(row);
    });
}

const fmtHour = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

function paintBars(id, values, labels, peakIdx) {
    const host = $(id);
    if (host.children.length !== values.length) {
        host.innerHTML = values.map(() => '<div class="hbar"><i data-v="0" style="--h:0%"></i><span></span></div>').join("");
    }
    const max = Math.max(1, ...values);
    [...host.children].forEach((bar, i) => {
        const fill = bar.querySelector("i");
        requestAnimationFrame(() => fill.style.setProperty("--h", (values[i] / max) * 100 + "%"));
        fill.dataset.v = values[i];
        bar.querySelector("span").textContent = labels[i];
        bar.classList.toggle("peak", i === peakIdx && values[i] > 0);
    });
}

async function loadInsights() {
    try {
        const d = await api("/api/tokens/insights");
        $("kIssued").textContent = d.issued;
        $("kDone").textContent = d.completed;
        $("kWait").textContent = d.avgWaitMinutes == null ? "—" : d.avgWaitMinutes + " min";
        $("kConsult").textContent = d.avgConsultMinutes == null ? "—" : d.avgConsultMinutes + " min";
        $("kExtra").textContent = `Also today: ${d.waiting} waiting, ${d.inProgress} in consultation, ${d.skipped} no-shows, ${d.cancelled} cancelled.`;

        $("busiestNote").textContent = d.busiestHour >= 0 ? `· busiest ${fmtHour(d.busiestHour)}` : "";
        paintBars("hourBars", d.hourly, d.hourly.map((_, h) => (h % 3 === 0 ? String(h) : "")), d.busiestHour);

        const days = d.week.map((w) => w.count);
        const labels = d.week.map((w) => new Date(w.date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" }));
        paintBars("weekBars", days, labels, days.indexOf(Math.max(...days)));

        const maxIssued = Math.max(1, ...d.departments.map((x) => x.issued));
        $("deptRows").innerHTML = d.departments.map((x) => {
            const bits = [];
            if (x.avgWaitMinutes != null) bits.push(`wait ${x.avgWaitMinutes} min`);
            if (x.avgConsultMinutes != null) bits.push(`visit ${x.avgConsultMinutes} min`);
            return `<div class="drow">
              <div><b>${escapeHtml(x.department)}</b><br /><small class="muted">${bits.join(" · ") || "no data yet"}</small></div>
              <div class="meter"><i style="--w:${Math.max(x.issued ? 6 : 2, (x.issued / maxIssued) * 100)}%"></i></div>
              <span class="dmeta">${x.issued} issued · ${x.waiting} waiting</span></div>`;
        }).join("");
    } catch (err) {
        toast("Couldn't load insights: " + err.message, "error", 5000);
    }
}

const ACTION_ICON = {
    CALL: ["bolt", "Called"], NO_SHOW: ["close", "No-show"], COMPLETE: ["pill", "Prescription saved"],
    EMERGENCY_RAISED: ["siren", "Emergency raised"], EMERGENCY_ACKNOWLEDGED: ["siren", "Emergency seen"],
    EMERGENCY_ON_THE_WAY: ["siren", "Help on the way"], EMERGENCY_ARRIVED: ["siren", "Help arrived"],
    EMERGENCY_RESOLVED: ["check", "Emergency resolved"], EMERGENCY_FALSE_ALARM: ["close", "False alarm"],
    VIEW_HISTORY: ["pill", "Opened patient history"], REPORT_DOWNLOAD: ["pulse", "Report downloaded"],
    AUTH_LOGIN: ["check", "Staff signed in"], AUTH_LOGIN_FAIL: ["close", "Failed staff sign-in"],
    AUTH_PASSWORD_RESET: ["pulse", "Staff password reset"], AUTH_STAFFCODE_FAIL: ["close", "Wrong staff code tried"],
    AUTH_2FA_ON: ["shield", "2-step verification on"], AUTH_2FA_OFF: ["close", "2-step verification off"],
    AUTH_2FA_FAIL: ["close", "Wrong authenticator code"], AUTH_RECOVERY_USED: ["lock", "Recovery code used"],
    ACCOUNT_EXPORT: ["pulse", "Data downloaded"], ACCOUNT_DELETED: ["close", "Account deleted"],
};

let tfa = { enabled: false, available: true, pending: false };

async function loadTfa() {
    try {
        const st = await api("/api/staff/2fa/status");
        tfa = { enabled: st.enabled, available: st.available, pending: false };
        paintTfa();
    } catch { $("tfaState").textContent = "Could not load security status."; }
}

function paintTfa() {
    const btn = $("tfaMainBtn");
    $("tfaSetup").classList.toggle("hidden", !tfa.pending);
    $("tfaCode").classList.toggle("hidden", !(tfa.pending || tfa.enabled));
    if (!tfa.available) {
        $("tfaState").textContent = "2-step verification needs the administrator to set JWT_SECRET on the server first.";
        btn.disabled = true;
    } else if (tfa.enabled) {
        $("tfaState").textContent = "2-step verification is ON for your account.";
        btn.textContent = "Turn off";
    } else if (tfa.pending) {
        $("tfaState").textContent = "Almost done: confirm with a code from your app.";
        btn.textContent = "Confirm and turn on";
    } else {
        $("tfaState").textContent = "2-step verification is off. Doctors see patient data, so turning it on is strongly recommended.";
        btn.textContent = "Turn on 2-step verification";
    }
}

async function onTfaMain() {
    const btn = $("tfaMainBtn");
    const code = $("tfaCode").value.trim();
    try {
        if (tfa.enabled) {
            if (!code) return toast("Enter a current code or a recovery code to turn it off.", "error");
            await withBusy(btn, "Working…", () => api("/api/staff/2fa/disable", { method: "POST", body: { code } }));
            $("tfaCode").value = "";
            $("tfaRecovery").classList.add("hidden");
            tfa.enabled = false;
            toast("2-step verification is off.", "success");
        } else if (!tfa.pending) {
            const s = await withBusy(btn, "Working…", () => api("/api/staff/2fa/setup", { method: "POST" }));
            const qr = qrcode(0, "M");
            qr.addData(s.otpauthUri);
            qr.make();
            const cv = $("tfaQr"), ctx = cv.getContext("2d"), n = qr.getModuleCount(), px = Math.floor(184 / n);
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.fillStyle = "#000";
            const off = Math.floor((cv.width - px * n) / 2);
            for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(off + c * px, off + r * px, px, px);
            $("tfaSecret").textContent = s.secret;
            tfa.pending = true;
        } else {
            if (!/^\d{6}$/.test(code)) return toast("Enter the 6-digit code from your app.", "error");
            const res = await withBusy(btn, "Checking…", () => api("/api/staff/2fa/enable", { method: "POST", body: { code } }));
            $("tfaCodes").textContent = res.recoveryCodes.join("\n");
            $("tfaRecovery").classList.remove("hidden");
            $("tfaCode").value = "";
            tfa = { enabled: true, available: true, pending: false };
            toast("2-step verification is on.", "success");
        }
        paintTfa();
    } catch (err) { toast(err.message, "error", 5000); }
}

async function verifyAuditChain() {
    const out = $("auditVerifyResult");
    try {
        const r = await withBusy($("auditVerifyBtn"), "Verifying…", () => api("/api/staff/audit/verify"));
        out.textContent = (r.ok ? "✔ " : "✖ ") + r.message;
        out.style.color = r.ok ? "var(--success, #22c55e)" : "var(--danger, #ef4444)";
    } catch (err) { out.textContent = err.message; }
}

$("tfaMainBtn").addEventListener("click", onTfaMain);
$("auditVerifyBtn").addEventListener("click", verifyAuditChain);

async function loadActivity() {
    loadTfa();
    try {
        const rows = await api("/api/staff/audit");
        const host = $("auditFeed");
        host.innerHTML = "";
        $("auditEmpty").classList.toggle("hidden", rows.length > 0);
        rows.forEach((r) => {
            const [icon, label] = ACTION_ICON[r.action] || ["pulse", r.action];
            const el = document.createElement("div");
            el.className = "feed-item";
            el.innerHTML = `<div class="feed-ico">${ICONS[icon]}</div>
              <div><p><strong>${escapeHtml(label)}</strong> ${escapeHtml(r.target || "")}</p>
              <p class="muted">${escapeHtml(r.detail || "")} · ${escapeHtml(r.actor)}</p></div>
              <span class="t">${fmtTime(r.at)}</span>`;
            host.appendChild(el);
        });
    } catch (err) {
        toast("Couldn't load activity: " + err.message, "error", 5000);
    }
}

function closeModal() { $("prescriptionBackdrop").classList.remove("open"); }

function initPrescriptionModal() {
    const backdrop = $("prescriptionBackdrop");
    $("closePrescriptionBtn").addEventListener("click", closeModal);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeModal(); });

    $("prescriptionForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!activeToken) return;
        const body = {
            doctorName: $("rxDoctorName").value.trim(),
            diagnosis: $("rxDiagnosis").value.trim(),
            medicines: $("rxMedicines").value.trim(),
            dosageInstructions: $("rxDosage").value.trim(),
            remarks: $("rxRemarks").value.trim(),
        };
        try {
            await withBusy($("savePrescriptionBtn"), "Saving…", () =>
                api(`/api/tokens/${activeToken.id}/complete`, { method: "POST", body }));
            toast("Consultation completed and saved.", "success");
            closeModal();
            $("prescriptionForm").reset();
            activeToken = null;
        } catch (err) {
            toast(err.message || "Couldn't save the prescription. Please try again.", "error");
        } finally {
            lastSig = "";
            refreshQueue();
        }
    });
}

async function openPrescriptionModal(token) {
    activeToken = token;
    $("rxPatientInfo").textContent = `${token.patientName} · ${token.tokenNumber} · ${token.department}`;
    $("prescriptionForm").reset();
    $("rxDoctorName").value = (user.name || "").replace(/^dr\.?\s+/i, "");
    $("rxHistory").classList.add("hidden");
    $("prescriptionBackdrop").classList.add("open");
    $("rxDiagnosis").focus();

    try {
        const rows = await api(`/api/prescriptions/for-token/${token.id}`);
        if (!activeToken || activeToken.id !== token.id) return;
        const box = $("rxHistory");
        box.innerHTML = "<h4>Earlier visits</h4>" + (rows.length
            ? rows.map((r) => `<div class="hx"><strong>${new Date(r.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</strong> · ${escapeHtml(r.department)}<br />
                ${escapeHtml(r.diagnosis)}<br /><span class="muted">${escapeHtml(r.medicines)}</span></div>`).join("")
            : '<div class="hx muted">No earlier visits on record.</div>');
        box.classList.remove("hidden");
    } catch { }
}

{
    const btn = document.getElementById("reportBtn");
    if (btn) btn.addEventListener("click", async () => {
        const days = document.getElementById("reportDays").value || "7";
        try {
            await downloadFile(`/api/tokens/report.csv?days=${encodeURIComponent(days)}`, "opd-report.csv");
            toast("Report downloaded.", "success");
        } catch (err) { toast(err.message, "error", 5000); }
    });
}
