import { api, getToken, getUser, homeFor } from "./api.js";
import { toast, initThemeToggle, hydrateIcons, initClock, fmtTime, serverNow, ICONS } from "./common.js";
import { initFx, initTilt, initAmbient } from "./background-effects.js";

const $ = (id) => document.getElementById(id);
const STORE_KEY = "opd-sos";
const PHONE_KEY = "opd-sos-phone";
const PHONE_RE = /^[+0-9 ()\-]{8,18}$/;

hydrateIcons();
initThemeToggle($("themeToggle"));
initClock(api);
initFx("emergency");
initTilt();
initAmbient();

const user = getUser();
const isStudent = !!(getToken() && user && user.role === "patient");
if (getToken() && user) {
    $("backLink").textContent = "Dashboard";
    $("backLink").href = homeFor(user);
}

const CATEGORIES = [
    { id: "breathing", label: "Can't breathe", hint: "Choking, asthma, gasping", icon: "lung",
      tips: ["Sit them upright, leaning slightly forward.", "Loosen tight clothing and open a window or move to fresh air.", "If they have an inhaler, help them use it.", "Stay with them and keep them calm."] },
    { id: "unconscious", label: "Not responding", hint: "Fainted or unconscious", icon: "badge",
      tips: ["Call their name and tap their shoulders firmly. Check if they are breathing.", "If they are breathing, gently roll them onto their side.", "Give nothing to eat or drink.", "If they are not breathing and you know CPR, start chest compressions."] },
    { id: "bleeding", label: "Heavy bleeding", hint: "Deep cut or wound", icon: "drop",
      tips: ["Press firmly on the wound with a clean cloth.", "If the cloth soaks through, add more on top. Do not lift it.", "Raise the injured arm or leg if you can.", "Keep the person lying down and warm."] },
    { id: "chest-pain", label: "Chest pain", hint: "Pressure, tightness, sweating", icon: "heart",
      tips: ["Make them sit down and keep still. Do not let them walk around.", "Loosen tight clothing and keep them calm.", "Give nothing to eat or drink.", "Note when the pain began, to tell the doctor."] },
    { id: "seizure", label: "Seizure", hint: "Fit or convulsions", icon: "bolt2",
      tips: ["Move hard or sharp things away and cushion their head.", "Do not hold them down. Never put anything in their mouth.", "Note when it started. Most seizures stop within a few minutes.", "When it stops, roll them onto their side."] },
    { id: "injury", label: "Injury or fall", hint: "Fracture, head injury, burn", icon: "bandage",
      tips: ["If you suspect a head, neck or back injury, do not move them.", "Keep them still and warm.", "Support a possible broken bone as it is. Do not straighten it.", "Cool a burn under clean running water for 10 minutes."] },
    { id: "poisoning", label: "Poisoning", hint: "Swallowed something harmful", icon: "skull",
      tips: ["Do not make them vomit.", "Keep the packet, tablet strip or plant to show the doctor.", "Note what it was, how much, and when.", "Keep them awake and sitting up if they can."] },
    { id: "other", label: "Something else", hint: "Serious, and not listed", icon: "more",
      tips: ["Stay with the person and keep them calm and comfortable.", "Give no food, drink or medicine.", "Tell the clinic if anything changes."] },
];
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const PLACES = ["Boys hostel", "Girls hostel", "Library", "Canteen", "Academic block", "Lab or workshop", "Sports ground", "Main gate", "Somewhere else"];

const STEPS = [
    { key: "raised", title: "Alert sent", text: "The clinic has been notified." },
    { key: "acknowledged", title: "Seen by the clinic", text: "A staff member has opened your alert." },
    { key: "on-the-way", title: "Help is on the way", text: "Stay where you are." },
    { key: "arrived", title: "Help has arrived", text: "Let the responder take over." },
];
const STEP_INDEX = { raised: 0, acknowledged: 1, "on-the-way": 2, arrived: 3, resolved: 4 };
const HEADLINES = {
    raised: ["Alert sent. Waiting for the clinic.", "Stay with the patient. Clinic staff are being alerted now."],
    acknowledged: ["The clinic has seen your alert.", "They are getting ready to reach you."],
    "on-the-way": ["Help is on the way.", "Stay where you are and keep the patient comfortable."],
    arrived: ["Help has arrived.", "Please let the responder take over."],
    resolved: ["Alert closed.", "The clinic has marked this as handled. Take care."],
    "false-alarm": ["Alert cancelled.", "No help is being sent for this alert. If someone still needs help, call 108 or raise a new alert."],
};

const state = { step: 1, category: "", place: "", who: "me", gps: "" };
let campusPhone = "";

function showError(msg) { const e = $("formError"); e.textContent = msg; e.classList.remove("hidden"); }
function clearError() { $("formError").classList.add("hidden"); }

function setStep(n) {
    state.step = n;
    [1, 2, 3].forEach((i) => $("step" + i).classList.toggle("hidden", i !== n));
    document.querySelectorAll("#steps i").forEach((el, i) => el.classList.toggle("on", i < n));
    clearError();
    const first = $("step" + n).querySelector("h1, h2");
    if (first) { first.setAttribute("tabindex", "-1"); first.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

$("catGrid").innerHTML = CATEGORIES.map((c) =>
    `<button type="button" class="cat" data-cat="${c.id}" aria-pressed="false">${ICONS[c.icon]}<span>${c.label}<br /><small class="muted" style="font-weight:500">${c.hint}</small></span></button>`).join("");
function chooseCategory(id, advance = true) {
    state.category = id;
    document.querySelectorAll("#catGrid .cat").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === id)));
    if (advance) setTimeout(() => setStep(2), 220);
}
$("catGrid").addEventListener("click", (e) => {
    const b = e.target.closest(".cat");
    if (b) chooseCategory(b.dataset.cat);
});

$("whereChips").innerHTML = PLACES.map((p) => `<button type="button" class="chip" aria-pressed="false" data-place="${p}">${p}</button>`).join("");
$("whereChips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    document.querySelectorAll("#whereChips .chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
    b.setAttribute("aria-pressed", String(on));
    state.place = on && b.dataset.place !== "Somewhere else" ? b.dataset.place : "";
    if (on) $("landmark").focus({ preventScroll: true });
});

function setWho(who) {
    state.who = who;
    document.querySelectorAll("#whoTabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.who === who)));
    $("pNameLabel").textContent = who === "me" ? "Your name" : "Patient's name";
    $("pName").placeholder = who === "me" ? "Full name" : "Patient's name, or Unknown";
    const mine = user ? user.name : "";
    if (who === "me" && !$("pName").value && mine) $("pName").value = mine;
    if (who === "other" && mine && $("pName").value === mine) $("pName").value = "";
}
$("whoTabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-who]");
    if (b) setWho(b.dataset.who);
});

$("gpsBtn").addEventListener("click", () => {
    if (!navigator.geolocation) return toast("This browser can't share a GPS location.", "error");
    $("gpsBtn").disabled = true;
    $("gpsHint").textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        state.gps = `GPS: ${latitude.toFixed(5)},${longitude.toFixed(5)} (±${Math.round(accuracy)} m)`;
        $("gpsHint").textContent = "GPS location attached. Still add the exact place if you can.";
        $("gpsBtn").disabled = false;
        $("gpsBtn").textContent = "Update GPS";
    }, () => {
        $("gpsHint").textContent = "Couldn't get your location. Describe the place in words instead.";
        $("gpsBtn").disabled = false;
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
});

function composedLocation() {
    const land = $("landmark").value.trim();
    return [state.place, land].filter(Boolean).join(", ").slice(0, 120);
}

function validateStep2() {
    if (composedLocation().length < 3) return "Tell us where the patient is. Pick a place or type it.";
    const name = $("pName").value.trim();
    if (name.length < 2) return state.who === "me" ? "Enter your name." : "Enter the patient's name. Write Unknown if you don't know it.";
    const phone = $("pPhone").value.trim();
    if (!phone && !getToken()) return "Enter a phone number so the clinic can reach you.";
    if (phone && !PHONE_RE.test(phone)) return "That phone number doesn't look right. Use 8 to 18 digits.";
    return "";
}

$("back2").addEventListener("click", () => setStep(1));
$("next2").addEventListener("click", () => {
    const problem = validateStep2();
    if (problem) return showError(problem);
    try { localStorage.setItem(PHONE_KEY, $("pPhone").value.trim()); } catch { }
    const c = CAT[state.category];
    $("sumLine").textContent = `${c.label} · ${composedLocation()} · ${$("pName").value.trim()}`;
    setStep(3);
});
$("back3").addEventListener("click", () => setStep(2));

const HOLD_MS = 1000;
const hold = $("holdBtn"), ring = $("holdRing");
let holding = false, holdStart = 0, holdRaf = 0, sending = false;

function ringTo(offset, animate) {
    ring.style.transition = animate ? "stroke-dashoffset .25s ease" : "none";
    ring.style.strokeDashoffset = String(offset);
}
function holdTick(now) {
    if (!holding) return;
    const p = Math.min(1, (now - holdStart) / HOLD_MS);
    ringTo(628 * (1 - p), false);
    if (p >= 1) { holding = false; hold.classList.remove("holding"); send(); return; }
    holdRaf = requestAnimationFrame(holdTick);
}
function holdBegin() {
    if (holding || sending) return;
    holding = true;
    holdStart = performance.now();
    hold.classList.add("holding");
    if (navigator.vibrate) navigator.vibrate(15);
    holdRaf = requestAnimationFrame(holdTick);
}
function holdEnd() {
    if (!holding) return;
    holding = false;
    cancelAnimationFrame(holdRaf);
    hold.classList.remove("holding");
    ringTo(628, true);
}
hold.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (hold.setPointerCapture) { try { hold.setPointerCapture(e.pointerId); } catch { } }
    holdBegin();
});
["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => hold.addEventListener(ev, holdEnd));
hold.addEventListener("contextmenu", (e) => e.preventDefault());
hold.addEventListener("keydown", (e) => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); holdBegin(); }
});
hold.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") holdEnd(); });
hold.addEventListener("blur", holdEnd);
$("sendNow").addEventListener("click", () => send());

function payload() {
    const note = $("pNote").value.trim();
    return {
        patientName: $("pName").value.trim(),
        phone: $("pPhone").value.trim(),
        location: composedLocation(),
        category: state.category,
        description: [note, state.gps].filter(Boolean).join(" "),
        forSomeoneElse: state.who === "other",
    };
}

async function send() {
    if (sending) return;
    sending = true;
    $("sendNow").disabled = true;
    hold.classList.add("holding");
    try {
        const res = await api("/api/emergency", { method: "POST", body: payload(), redirect401: false });
        sos = { id: res.alert.id, key: res.trackKey, name: res.alert.patientName || "" };
        saveSos();
        if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        showTrack();
        startTracking(res.alert);
    } catch (err) {
        ringTo(628, true);
        setStep(3);
        showError(err.message + " If this is serious, call 108 or 112 right now.");
    } finally {
        sending = false;
        $("sendNow").disabled = false;
        hold.classList.remove("holding");
    }
}

let sos = null;
function saveSos() { try { localStorage.setItem(STORE_KEY, JSON.stringify(sos)); } catch { } }
function forgetSos() { sos = null; try { localStorage.removeItem(STORE_KEY); } catch { } }
function loadSos() {
    try {
        const s = JSON.parse(localStorage.getItem(STORE_KEY));
        if (s && Number.isFinite(s.id) && /^[0-9a-f]{32}$/.test(s.key || "")) return s;
    } catch { }
    return null;
}

let pollTimer = 0, tickTimer = 0, polling = false, connLost = false, lastView = null, wakeLock = null;

function showForm() {
    $("viewForm").classList.remove("hidden");
    $("viewTrack").classList.add("hidden");
    document.title = "Emergency — Campus OPD";
}
function showTrack() {
    $("viewForm").classList.add("hidden");
    $("viewTrack").classList.remove("hidden");
    window.scrollTo({ top: 0 });
}

async function keepAwake() {
    try {
        if ("wakeLock" in navigator && !wakeLock) {
            wakeLock = await navigator.wakeLock.request("screen");
            wakeLock.addEventListener("release", () => { wakeLock = null; });
        }
    } catch { }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && pollTimer) keepAwake(); });

function startTracking(first) {
    stopTracking();
    lastView = null;
    if (first) renderTrack(first, true);
    pollTimer = setInterval(poll, 3000);
    tickTimer = setInterval(tick, 1000);
    keepAwake();
    if (!first) poll();
}
function stopTracking() {
    clearInterval(pollTimer); clearInterval(tickTimer);
    pollTimer = 0; tickTimer = 0;
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
}

async function poll() {
    if (polling || !sos) return;
    polling = true;
    try {
        const v = await api(`/api/emergency/track/${sos.id}`, { auth: false, headers: { "X-Track-Key": sos.key } });
        connLost = false;
        renderTrack(v, false);
    } catch (err) {
        if (err.status === 404) {
            stopTracking(); forgetSos(); showForm(); setStep(1);
            toast("That alert is no longer available.", "info");
        } else if (!connLost) {
            connLost = true;
            toast("Connection lost. Still trying. If it is urgent, call 108.", "error", 5000);
        }
    } finally { polling = false; }
}

const CLOSED = (s) => s === "resolved" || s === "false-alarm";

function renderTrack(v, initial) {
    const changed = lastView && lastView.status !== v.status;
    lastView = v;
    const cat = CAT[v.category] || CAT.other;

    $("tCode").textContent = v.code;
    const [head, sub] = HEADLINES[v.status] || HEADLINES.raised;
    $("tHeadline").textContent = head;
    $("tSub").textContent = sub;
    $("tWhere").textContent = v.location || "—";
    $("tWhat").textContent = cat.label;
    $("tResp").textContent = v.respondedBy || "Waiting for the clinic";
    const name = (sos && sos.name) || v.patientName || "";
    $("tWho").textContent = name || "—";
    $("tWho").parentElement.classList.toggle("hidden", !name);
    document.title = `${v.code} · ${head.replace(/\.$/, "")}`;

    const idx = STEP_INDEX[v.status] ?? (v.status === "false-alarm" ? -1 : 0);
    const times = [v.raisedAt, v.acknowledgedAt, v.onTheWayAt, v.arrivedAt];
    $("tTimeline").innerHTML = v.status === "false-alarm" ? "" : STEPS.map((s, i) => {
        const cls = i < idx ? "done" : i === idx ? "now" : "";
        const dot = i < idx ? ICONS.check : i === idx ? ICONS.pulse : String(i + 1);
        return `<div class="tl ${cls}"><div class="dot">${dot}</div><div><h4>${s.title}</h4><p>${times[i] ? fmtTime(times[i]) : s.text}</p></div></div>`;
    }).join("");

    const closed = CLOSED(v.status);
    $("tTips").classList.toggle("hidden", closed);
    if (!closed) {
        $("tTips").innerHTML = `<strong>While you wait</strong><ul>${cat.tips.map((t) => `<li>${t}</li>`).join("")}<li>Send someone to the main gate to guide the ambulance or the clinic team.</li></ul>`;
    }

    $("cancelBtn").classList.toggle("hidden", !(v.status === "raised" || v.status === "acknowledged"));
    $("newBtn").classList.toggle("hidden", !closed);
    $("copyLink").classList.toggle("hidden", closed);

    if (closed) stopTracking();
    tick();

    if (changed && !initial) {
        toast(head, v.status === "false-alarm" ? "info" : "success", 6000);
        if (navigator.vibrate) navigator.vibrate([100, 60, 100]);
    }
}

function tick() {
    const v = lastView;
    if (!v) return;
    const end = v.closedAt ? Date.parse(v.closedAt) : serverNow();
    const sec = Math.max(0, Math.floor((end - Date.parse(v.raisedAt)) / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
    $("tElapsed").textContent = h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;

    const warn = $("tWarn");
    if (v.status === "raised" && sec > 120) {
        warn.textContent = "Nobody at the clinic has opened this yet. Call 108 or 112 now" + (campusPhone ? `, or the campus clinic on ${campusPhone}.` : ".");
        warn.classList.remove("hidden");
    } else {
        warn.classList.add("hidden");
    }
}

$("copyLink").addEventListener("click", async () => {
    if (!sos) return;
    const link = `${location.origin}${location.pathname}?id=${sos.id}&key=${sos.key}`;
    try {
        await navigator.clipboard.writeText(link);
        toast("Tracking link copied. Anyone with it can follow this alert.", "success");
    } catch {
        window.prompt("Copy this tracking link:", link);
    }
});
$("cancelBtn").addEventListener("click", async () => {
    if (!sos) return;
    if (!window.confirm("Cancel this alert? Only do this if nobody needs help.")) return;
    try {
        const v = await api(`/api/emergency/track/${sos.id}/cancel`, { method: "POST", auth: false, headers: { "X-Track-Key": sos.key } });
        renderTrack(v, false);
    } catch (err) { toast(err.message, "error", 6000); }
});
$("newBtn").addEventListener("click", () => {
    stopTracking(); forgetSos(); lastView = null;
    state.category = ""; state.place = ""; state.gps = "";
    document.querySelectorAll("#catGrid .cat, #whereChips .chip").forEach((b) => b.setAttribute("aria-pressed", "false"));
    $("landmark").value = ""; $("pNote").value = "";
    $("gpsBtn").textContent = "Share my GPS location";
    $("gpsHint").textContent = "Staff walk to this spot, so be as exact as you can.";
    ringTo(628, false);
    showForm();
    setStep(1);
});

async function boot() {
    api("/api/auth/config", { auth: false }).then((cfg) => {
        if (cfg && cfg.emergencyPhone) {
            campusPhone = cfg.emergencyPhone;
            const a = $("campusCall");
            a.href = "tel:" + campusPhone.replace(/[^\d+]/g, "");
            a.querySelector("span").textContent = "Campus clinic " + campusPhone;
            a.classList.remove("hidden");
        }
    }).catch(() => { });

    try { $("pPhone").value = localStorage.getItem(PHONE_KEY) || ""; } catch { }
    setWho("me");

    const qp = new URLSearchParams(location.search);
    const qid = Number(qp.get("id")), qkey = qp.get("key") || "";
    if (Number.isFinite(qid) && qid > 0 && /^[0-9a-f]{32}$/.test(qkey)) {
        sos = { id: qid, key: qkey, name: "" };
        saveSos();
        history.replaceState(null, "", location.pathname);
    } else {
        sos = loadSos();
    }
    if (!sos && isStudent) {
        try {
            const mine = await api("/api/emergency/my-active", { redirect401: false });
            if (mine && mine.alert) { sos = { id: mine.alert.id, key: mine.trackKey, name: mine.alert.patientName || "" }; saveSos(); }
        } catch { }
    }

    if (sos) { showTrack(); startTracking(null); return; }

    showForm();
    const pre = qp.get("cat");
    if (pre && CAT[pre]) { chooseCategory(pre, false); setStep(2); } else setStep(1);
}
boot();
