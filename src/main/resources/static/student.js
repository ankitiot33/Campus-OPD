import { api, requireRole, logout, escapeHtml, downloadFile, clearSession } from "./api.js";
import { toast, initThemeToggle, hydrateIcons, fireConfetti, fmtDate, withBusy, initClock, opdStatus } from "./common.js";
import { initFx, initTilt, initAmbient } from "./background-effects.js";

const FALLBACK_DEPTS = ["General Medicine", "Dental", "ENT", "Orthopedics", "Gynaecology", "Dermatology"];
const $ = (id) => document.getElementById(id);
const RING_LEN = 326.7;
const NOTIFY_KEY = "opd-notify";

const user = requireRole("patient");
hydrateIcons();
initThemeToggle($("themeToggle"));
$("logoutBtn").addEventListener("click", logout);

const drName = (n) => (/^dr\.?\s/i.test(n || "") ? n : "Dr. " + (n || ""));
let modal = null;
let aiEnabled = false;

if (user) {
    initClock(api);
    initFx("student");
    initTilt();
    initAmbient();
    $("welcomeName").textContent = (user.name || "").split(" ")[0] || "there";
    initTabs();
    modal = initGetTokenModal();
    initSymptomChecker();
    initNotifyToggle();
    loadHours();
    loadConfig();
    refreshActiveToken();
    checkSos();
    loadHistory();
    setInterval(refreshActiveToken, 4000);
    setInterval(checkSos, 15000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { refreshActiveToken(); checkSos(); } });
}

async function loadHours() {
    const render = async () => {
        try {
            const s = await api("/api/public/stats", { auth: false });
            const note = s.enforced ? "" : " Tokens can be taken any time.";
            $("hoursBanner").textContent = (s.open ? "The OPD is open now. " : "The OPD is closed right now. ") + "Timings: " + s.hours + "." + note;
        } catch { }
    };
    render();
    setInterval(() => { if (!document.hidden) render(); }, 60000);
}

async function loadConfig() {
    try {
        const cfg = await api("/api/auth/config", { auth: false });
        aiEnabled = !!cfg.aiEnabled;
    } catch { }
    $("aiBadge").textContent = aiEnabled ? "AI" : "Guide";
}

function initTabs() {
    document.querySelectorAll(".dash-tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".dash-tab").forEach((t) => t.classList.remove("active"));
            document.querySelectorAll(".dash-pane").forEach((p) => p.classList.add("hidden"));
            tab.classList.add("active");
            const pane = $(tab.dataset.pane);
            pane.classList.remove("hidden", "pane-enter"); void pane.offsetWidth; pane.classList.add("pane-enter");
        });
    });
}

async function checkSos() {
    if (document.hidden) return;
    try {
        const mine = await api("/api/emergency/my-active", { redirect401: false });
        const banner = $("sosBanner");
        if (mine && mine.alert) {
            $("sosCode").textContent = mine.alert.code;
            const text = { raised: "Waiting for the clinic to see it.", acknowledged: "The clinic has seen it.", "on-the-way": "Help is on the way.", arrived: "Help has arrived." };
            $("sosState").textContent = (text[mine.alert.status] || "Tap to see where help is.") + " Tap to track.";
            banner.classList.remove("hidden");
        } else {
            banner.classList.add("hidden");
        }
    } catch { }
}

function notifyOn() { return $("notifyToggle").checked; }

function initNotifyToggle() {
    const box = $("notifyToggle");
    try { box.checked = localStorage.getItem(NOTIFY_KEY) === "1"; } catch { }
    box.addEventListener("change", async () => {
        if (box.checked && "Notification" in window && Notification.permission === "default") {
            try { await Notification.requestPermission(); } catch { }
        }
        if (box.checked && (!("Notification" in window) || Notification.permission === "denied")) {
            toast("Browser notifications are blocked, so we can only alert you on this page.", "info", 5500);
        }
        try { localStorage.setItem(NOTIFY_KEY, box.checked ? "1" : "0"); } catch { }
    });
}

function alertUser(title, body) {
    toast(body, "success", 7000);
    if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
    if (notifyOn() && document.hidden && "Notification" in window && Notification.permission === "granted") {
        try { new Notification(title, { body, tag: "opd-turn" }); } catch { }
    }
}

function setTitle(text) { document.title = text ? `${text} · Campus OPD` : "My clinic visit — Campus OPD"; }

let lastPosition = null;
let lastInProgress = false;
let hadActive = false;
let activeErrorShown = false;
let activeId = null;
let startPosition = 0;
let currentToken = null;

async function refreshActiveToken() {
    if (document.hidden && !(notifyOn() && hadActive)) return;
    try {
        const token = await api("/api/tokens/my-active");
        activeErrorShown = false;
        const card = $("activeTokenCard");
        const none = $("noActiveToken");

        if (!token) {
            currentToken = null;
            card.style.display = "none";
            none.classList.remove("hidden");
            setTitle("");
            if (hadActive) {
                hadActive = false; lastPosition = null; activeId = null; lastInProgress = false;
                toast("Your visit has ended. Check Prescriptions for the doctor's notes.", "info", 6000);
                loadHistory();
            }
            return;
        }

        currentToken = token;
        const inProgress = token.status === "in-progress";
        if (activeId !== token.id) { activeId = token.id; startPosition = Math.max(1, token.position || 0); lastPosition = null; lastInProgress = false; }
        hadActive = true;
        none.classList.add("hidden");
        card.style.display = "block";
        $("tokenDept").textContent = token.department;
        $("tokenNumberDisplay").textContent = token.tokenNumber;
        $("nowServing").textContent = token.nowServing || "Not started yet";
        const pill = $("tokenStatusPill");
        pill.textContent = inProgress ? "Your turn. Please go in." : "Waiting";
        pill.className = "pill " + (inProgress ? "pill-progress" : "pill-waiting");
        $("cancelTokenBtn").classList.toggle("hidden", inProgress);
        $("tokenHint").textContent = inProgress
            ? "The doctor has called you. Head to the consultation room now."
            : "Stay nearby. This screen updates by itself.";

        const position = inProgress ? 0 : (token.position ?? 0);
        const posEl = $("queuePosition");
        if (lastPosition !== null && position !== lastPosition) {
            posEl.classList.remove("pulse"); void posEl.offsetWidth; posEl.classList.add("pulse");
        }
        if (inProgress && !lastInProgress && lastPosition !== null) {
            alertUser("It's your turn", "The doctor has called you. Head to the consultation room now.");
        } else if (!inProgress && position === 0 && lastPosition !== null && lastPosition !== 0) {
            alertUser("You're next", "You're next in line. Please be ready.");
        }
        lastPosition = position;
        lastInProgress = inProgress;
        startPosition = Math.max(startPosition, position);
        posEl.textContent = position;
        $("estWait").textContent = inProgress ? 0 : (token.estimatedWaitMinutes ?? position * 6);
        const progress = inProgress ? 1 : 1 - position / (startPosition + 1);
        $("ringBar").style.strokeDashoffset = String(RING_LEN * (1 - progress));
        setTitle(inProgress ? "Your turn!" : position === 0 ? "You're next" : `${position} ahead of you`);
    } catch (err) {
        if (!activeErrorShown) {
            toast("Couldn't load your token status: " + err.message, "error", 6000);
            activeErrorShown = true;
        }
    }
}

$("cancelTokenBtn").addEventListener("click", async () => {
    if (!activeId) return;
    if (!confirm("Cancel this token? You'll lose your place in the line.")) return;
    try {
        await withBusy($("cancelTokenBtn"), "Cancelling…", () => api(`/api/tokens/${activeId}/cancel`, { method: "POST" }));
        toast("Token cancelled.", "success");
    } catch (err) {
        toast(err.message, "error", 5000);
    }
    refreshActiveToken();
});

$("printSlipBtn").addEventListener("click", () => {
    const t = currentToken;
    if (!t) return;
    const w = window.open("", "_blank");
    if (!w) { toast("Please allow pop-ups to print the slip.", "error"); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Token ${escapeHtml(t.tokenNumber)}</title>
    <style>body{font-family:system-ui,Segoe UI,sans-serif;text-align:center;padding:30px;color:#0f172a}
    .box{display:inline-block;border:2px dashed #94a3b8;border-radius:16px;padding:26px 44px}
    .no{font-size:64px;font-weight:800;letter-spacing:-2px;color:#0d9488;margin:6px 0}.m{color:#64748b;font-size:14px}</style></head><body>
    <div class="box"><div class="m">Campus OPD · Government Engineering College, Khagaria</div>
    <div class="no">${escapeHtml(t.tokenNumber)}</div>
    <div><strong>${escapeHtml(t.department)}</strong></div>
    <div class="m">${escapeHtml(user.name)}</div>
    <div class="m">Issued ${new Date(t.issuedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST</div></div>
    </body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 300);
});

function initGetTokenModal() {
    const backdrop = $("getTokenBackdrop");
    const grid = $("deptGrid");
    const liveCount = $("liveDeptCount");
    const confirmBtn = $("confirmTokenBtn");
    const flipInner = $("flipInner");
    const closedNote = $("closedNote");
    let selected = FALLBACK_DEPTS[0];
    let timer = null;
    let waiting = {};
    let max = 5;
    let blocked = false;

    function build(list) {
        grid.innerHTML = list.map((d) => `
          <button type="button" class="cat" data-dept="${escapeHtml(d)}" aria-pressed="${d === selected}">
            <span class="dn">${escapeHtml(d)}</span><span class="dw">—</span>
            <div class="meter"><i style="--w:3%"></i></div>
          </button>`).join("");
    }
    build(FALLBACK_DEPTS);

    function paint() {
        grid.querySelectorAll(".cat").forEach((b) => {
            const d = b.dataset.dept;
            const n = waiting[d];
            b.setAttribute("aria-pressed", String(d === selected));
            if (n === undefined) return;
            b.querySelector(".dw").textContent = n === 0 ? "No wait" : `${n} waiting`;
            b.querySelector(".meter i").style.setProperty("--w", Math.max(n ? 8 : 3, (n / max) * 100) + "%");
        });
        const n = waiting[selected];
        liveCount.textContent = n === undefined ? "—"
            : n === 0 ? `${selected}: no one is waiting. You'd be seen first.`
                : `${selected}: ${n} ${n === 1 ? "person is" : "people are"} waiting.`;
    }

    async function refresh() {
        try {
            const s = await api("/api/public/stats", { auth: false });
            if (Array.isArray(s.byDepartment) && s.byDepartment.length) {
                const names = s.byDepartment.map((d) => d.department);
                if (names.join("|") !== [...grid.querySelectorAll(".cat")].map((b) => b.dataset.dept).join("|")) {
                    if (!names.includes(selected)) selected = names[0];
                    build(names);
                }
                waiting = {};
                s.byDepartment.forEach((d) => { waiting[d.department] = d.waiting; });
                max = Math.max(5, ...s.byDepartment.map((d) => d.waiting));
            }
            blocked = !!(s.enforced && !s.open);
            const st = opdStatus();
            closedNote.textContent = blocked ? "The OPD is closed right now." + (st && !st.open ? " It " + st.text.replace(/^Closed · /, "") + "." : "") : "";
            closedNote.classList.toggle("hidden", !blocked);
            confirmBtn.disabled = blocked;
            paint();
        } catch { liveCount.textContent = "—"; }
    }

    function closeModal() { backdrop.classList.remove("open"); clearInterval(timer); }
    function openModal(dept) {
        flipInner.classList.remove("flipped");
        selected = FALLBACK_DEPTS.includes(dept) ? dept : (grid.querySelector(".cat") ? grid.querySelector(".cat").dataset.dept : FALLBACK_DEPTS[0]);
        paint();
        refresh();
        clearInterval(timer);
        timer = setInterval(refresh, 4000);
        backdrop.classList.add("open");
    }
    grid.addEventListener("click", (e) => {
        const b = e.target.closest(".cat");
        if (!b) return;
        selected = b.dataset.dept;
        paint();
    });
    $("openGetTokenBtn").addEventListener("click", () => openModal());
    $("emptyGetTokenBtn").addEventListener("click", () => openModal());
    $("closeGetTokenBtn").addEventListener("click", closeModal);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

    confirmBtn.addEventListener("click", async () => {
        try {
            const t = await withBusy(confirmBtn, "Generating…", () =>
                api("/api/tokens", { method: "POST", body: { department: selected } }));
            $("slipTokenNumber").textContent = t.tokenNumber;
            $("slipDept").textContent = t.department;
            flipInner.classList.add("flipped");
            toast("Token generated.", "success");
            fireConfetti();
            refreshActiveToken();
            setTimeout(closeModal, 2600);
        } catch (err) {
            toast(err.message || "Couldn't generate a token. Please try again.", "error", 5500);
            if (err.status === 409) { closeModal(); refreshActiveToken(); }
        }
    });

    return { open: openModal };
}

async function loadHistory() {
    try {
        const rows = await api("/api/prescriptions/my");
        window.__historyRows = rows;
        renderHistoryTable(rows);
        renderPrescriptionList(rows);
        renderHistoryKpis(rows);
    } catch (err) {
        toast("Couldn't load your history: " + err.message, "error", 6000);
        renderHistoryTable([]);
        renderPrescriptionList([]);
        renderHistoryKpis([]);
    }
}

function renderHistoryKpis(rows) {
    $("kVisits").textContent = rows.length;
    $("kLast").textContent = rows.length ? fmtDate(rows[0].date) : "—";
    const counts = {};
    rows.forEach((r) => { counts[r.department] = (counts[r.department] || 0) + 1; });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    $("kTop").textContent = top ? top[0] : "—";
}

function renderHistoryTable(rows) {
    const tbody = $("historyBody");
    const empty = $("historyEmpty");
    tbody.innerHTML = "";
    empty.classList.toggle("hidden", rows.length > 0);
    rows.forEach((r, i) => {
        const tr = document.createElement("tr");
        tr.className = "fade-row";
        tr.style.animationDelay = `${Math.min(i, 12) * 0.04}s`;
        tr.innerHTML = `<td>${fmtDate(r.date)}</td><td>${escapeHtml(r.department) || "—"}</td><td>${escapeHtml(drName(r.doctorName)) || "—"}</td><td>${escapeHtml(r.diagnosis) || "—"}</td>`;
        tbody.appendChild(tr);
    });
}

$("historySearch").addEventListener("input", (e) => {
    const term = e.target.value.toLowerCase();
    renderHistoryTable((window.__historyRows || []).filter((r) =>
        [r.department, r.doctorName, r.diagnosis].some((v) => (v || "").toLowerCase().includes(term))));
});

function renderPrescriptionList(rows) {
    const list = $("prescriptionList");
    list.innerHTML = "";
    $("prescriptionEmpty").classList.toggle("hidden", rows.length > 0);
    rows.forEach((r) => {
        const row = document.createElement("div");
        row.className = "card flat row-item";
        row.innerHTML = `
      <div>
        <strong>${escapeHtml(r.department)}</strong>
        <p class="text-sm mb-0">${escapeHtml(drName(r.doctorName))} · ${fmtDate(r.date)}</p>
        <p class="text-sm mb-0">${escapeHtml(r.diagnosis)}</p>
      </div>
      <button class="btn btn-secondary btn-sm download-btn">Print or save</button>`;
        row.querySelector(".download-btn").addEventListener("click", () => printPrescription(r));
        list.appendChild(row);
    });
}

function printPrescription(r) {
    const w = window.open("", "_blank");
    if (!w) { toast("Please allow pop-ups to print the prescription.", "error"); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Prescription — ${escapeHtml(user.name)}</title>
    <style>
      body{font-family:system-ui,Segoe UI,sans-serif;padding:40px;color:#1e293b}
      h1{color:#0d9488;margin-bottom:0}.muted{color:#64748b}
      table{width:100%;border-collapse:collapse;margin-top:20px}
      th,td{border-bottom:1px solid #e2e8f0;padding:10px;text-align:left}
      .sig{margin-top:60px;border-top:1px solid #1e293b;width:240px;padding-top:6px}
    </style></head><body>
    <h1>Campus OPD &amp; Health Clinic</h1>
    <p class="muted">Government Engineering College, Khagaria</p><hr/>
    <p><strong>Patient:</strong> ${escapeHtml(user.name)}</p>
    <p><strong>Department:</strong> ${escapeHtml(r.department)} &nbsp; <strong>Date:</strong> ${fmtDate(r.date)}</p>
    <p><strong>Doctor:</strong> ${escapeHtml(drName(r.doctorName))}</p>
    <p><strong>Diagnosis:</strong> ${escapeHtml(r.diagnosis) || "—"}</p>
    <table><thead><tr><th>Medicine</th><th>Dosage</th></tr></thead>
    <tbody><tr><td>${escapeHtml(r.medicines) || "—"}</td><td>${escapeHtml(r.dosageInstructions) || "—"}</td></tr></tbody></table>
    <p><strong>Remarks:</strong> ${escapeHtml(r.remarks) || "—"}</p>
    <div class="sig">Doctor's signature</div></body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 300);
}

const LOCAL_RED_FLAGS = /\b(chest pain|can'?t breathe|cannot breathe|not breathing|unconscious|seizure|heavy bleeding|poison|overdose|suicid|faint|behosh|saans nahi|seene (mein|me) dard)/i;
const LOCAL_RULES = [
    { dept: "Dental", re: /\b(tooth|teeth|gum|gums|jaw|cavit|daant|dant)/i },
    { dept: "ENT", re: /\b(ear|ears|earache|nose|sinus|hearing|tonsil|kaan|naak)\b/i },
    { dept: "Orthopedics", re: /\b(joint|bone|back pain|backache|knee|fractur|sprain|shoulder|ankle|kamar)/i },
    { dept: "Gynaecology", re: /\b(periods|menstrua|pregnan|pcos|pcod)/i },
    { dept: "Dermatology", re: /\b(skin|rash|acne|itch|allerg|pimple|kharish)/i },
    { dept: "General Medicine", re: /\b(fever|cold|cough|throat|headache|stomach|vomit|weak|bukhar|khansi)/i },
];

function localTriage(text) {
    if (LOCAL_RED_FLAGS.test(text)) {
        return { department: "General Medicine", urgency: "emergency", source: "safety",
            advice: "This could be serious, so don't wait in the normal queue. Use the Emergency button now, or call 108 (ambulance) or 112." };
    }
    const hit = LOCAL_RULES.find((r) => r.re.test(text));
    return hit
        ? { department: hit.dept, urgency: "routine", source: "basic", advice: `That sounds like a job for ${hit.dept}.` }
        : { department: "General Medicine", urgency: "routine", source: "basic", advice: "I'm not sure about that one. General Medicine is a good place to start." };
}

function initSymptomChecker() {
    const panel = $("chatPanel");
    const body = $("chatBody");
    const input = $("chatInput");
    let thinking = false;

    $("chatBubble").addEventListener("click", () => { panel.classList.toggle("open"); if (panel.classList.contains("open")) input.focus(); });
    $("chatCloseBtn").addEventListener("click", () => panel.classList.remove("open"));

    function scroll() { body.scrollTop = body.scrollHeight; }
    function addMsg(text, who) {
        const div = document.createElement("div");
        div.className = `chat-msg ${who}`;
        div.textContent = text;
        body.appendChild(div);
        scroll();
        return div;
    }

    function renderTriage(r) {
        const emergency = r.urgency === "emergency";
        const div = document.createElement("div");
        div.className = "chat-msg bot" + (emergency ? " warn" : "");
        const head = document.createElement("strong");
        head.textContent = emergency ? "Please get help now." : `Suggested: ${r.department}`;
        const adv = document.createElement("span");
        adv.className = "adv";
        adv.textContent = r.advice;
        div.append(head, adv);
        if (!emergency && r.urgency === "soon") {
            const soon = document.createElement("span");
            soon.className = "adv";
            soon.textContent = "It's better to be seen today.";
            div.append(soon);
        }
        const src = document.createElement("span");
        src.className = "src";
        src.textContent = r.source === "ai" ? "AI suggestion, not a diagnosis" : r.source === "safety" ? "Safety check" : "Basic keyword match";
        div.append(src);
        body.appendChild(div);

        const actions = document.createElement("div");
        actions.className = "chat-actions";
        if (emergency) {
            const open = document.createElement("a");
            open.className = "btn btn-sm btn-sos";
            open.href = "emergency.html";
            open.textContent = "Open Emergency";
            const call = document.createElement("a");
            call.className = "btn btn-secondary btn-sm";
            call.href = "tel:108";
            call.textContent = "Call 108";
            actions.append(open, call);
        } else {
            const btn = document.createElement("button");
            btn.className = "btn btn-primary btn-sm";
            btn.textContent = `Get a token for ${r.department}`;
            btn.addEventListener("click", () => { panel.classList.remove("open"); if (modal) modal.open(r.department); });
            actions.append(btn);
        }
        body.appendChild(actions);
        scroll();
    }

    async function send(textArg) {
        const text = (textArg !== undefined ? textArg : input.value).trim();
        if (!text || thinking) return;
        thinking = true;
        addMsg(text, "user");
        input.value = "";
        $("chatChips").classList.add("hidden");
        const typing = document.createElement("div");
        typing.className = "chat-msg bot typing-dots";
        typing.innerHTML = "<span></span><span></span><span></span>";
        body.appendChild(typing);
        scroll();
        try {
            const r = await api("/api/ai/triage", { method: "POST", body: { symptoms: text } });
            typing.remove();
            renderTriage(r);
        } catch (err) {
            typing.remove();
            if (err.status === 400 || err.status === 429) addMsg(err.message, "bot");
            else renderTriage(localTriage(text));
        } finally {
            thinking = false;
        }
    }
    $("chatSendBtn").addEventListener("click", () => send());
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    $("chatChips").addEventListener("click", (e) => {
        const c = e.target.closest(".chip");
        if (c) send(c.dataset.q || c.textContent);
    });
}

$("exportBtn").addEventListener("click", async () => {
    try {
        await downloadFile("/api/account/export", "my-campus-opd-data.json");
        toast("Your data was downloaded.", "success");
    } catch (err) { toast(err.message, "error", 5000); }
});
$("signOutAllBtn").addEventListener("click", async () => {
    try {
        await api("/api/auth/logout-all", { method: "POST", redirect401: false });
    } catch { }
    logout();
});
$("deleteAccountBtn").addEventListener("click", async () => {
    const typed = $("deletePassword").value;
    if (!typed) { toast("Type your password (or your e-mail for a Google account) first.", "error", 5000); return; }
    if (!window.confirm("Delete your account permanently? This cannot be undone.")) return;
    try {
        await api("/api/account/delete", { method: "POST", body: { password: typed, confirmEmail: typed } });
        clearSession();
        window.location.href = "index.html";
    } catch (err) { toast(err.message, "error", 6000); }
});
