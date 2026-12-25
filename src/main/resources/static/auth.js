import { api, saveSession, getToken, getUser, homeFor } from "./api.js";
import { toast, initThemeToggle, hydrateIcons, initPasswordEyes, withBusy, initClock, ICONS } from "./common.js";
import { initFx, setScene, initTilt, initAmbient } from "./background-effects.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

hydrateIcons();
initThemeToggle($("themeToggle"));
initPasswordEyes();
initClock(api);
initFx("student");
initTilt();
initAmbient();
$("gIcon").innerHTML = ICONS.google;

if (getToken() && getUser()) location.replace(homeFor(getUser()));

let role = params.get("role") === "staff" ? "staff" : "student";
let mode = params.get("mode") === "signup" ? "signup" : "login";
let otpCtx = null;
let cooldownTimer = null;
let config = { googleClientId: "", devMode: true };

const SIDE = {
    student: {
        title: 'Your clinic visit,<br /><span class="grad-text">without the wait.</span>',
        lead: "Sign in to take a token, follow your place in line and open past prescriptions.",
        items: [["ticket", "Take a token from any department"], ["clock", "Live position and estimated wait"], ["pill", "Every prescription in one place"]],
    },
    staff: {
        title: 'Run the clinic queue,<br /><span class="grad-text">at a glance.</span>',
        lead: "Doctors and clinic staff call patients, write prescriptions and watch every department live.",
        items: [["users", "Live queue across all departments"], ["bolt", "Call the next patient with one key"], ["shield", "Staff access is protected by a clinic code"]],
    },
};

function setRole(next) {
    role = next;
    const tabs = $("roleTabs");
    tabs.dataset.active = role;
    tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.role === role)));
    setScene(role);
    const s = SIDE[role];
    $("sideTitle").innerHTML = s.title;
    $("sideLead").textContent = s.lead;
    $("sideList").innerHTML = s.items.map(([i, t]) => `<li>${ICONS[i]}<span>${t}</span></li>`).join("");
    $("staffCodeField").classList.toggle("hidden", role !== "staff");
    $("signupBtn").textContent = role === "staff" ? "Create staff account" : "Create account";
    clearErrors();
}

function setMode(next) {
    mode = next;
    $("modeLogin").setAttribute("aria-selected", String(mode === "login"));
    $("modeSignup").setAttribute("aria-selected", String(mode === "signup"));
    $("loginForm").classList.toggle("hidden", mode !== "login");
    $("signupForm").classList.toggle("hidden", mode !== "signup");
    clearErrors();
}

function showView(id) {
    ["viewMain", "viewOtp", "viewForgot", "viewReset"].forEach((v) => $(v).classList.toggle("hidden", v !== id));
    const el = $(id);
    el.classList.remove("pane-enter"); void el.offsetWidth; el.classList.add("pane-enter");
}

function showError(id, msg) { const e = $(id); e.textContent = msg; e.classList.remove("hidden"); }
function clearErrors() { document.querySelectorAll(".form-error").forEach((e) => e.classList.add("hidden")); }

$("roleTabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-role]");
    if (b) setRole(b.dataset.role);
});
$("modeLogin").addEventListener("click", () => setMode("login"));
$("modeSignup").addEventListener("click", () => setMode("signup"));

const rules = {
    len: (p) => p.length >= 8,
    upper: (p) => /[A-Z]/.test(p),
    num: (p) => /\d/.test(p),
};
function passwordProblem(p) {
    if (!rules.len(p) || !rules.upper(p) || !rules.num(p)) {
        return "Password needs 8 or more characters, one uppercase letter and one number.";
    }
    return "";
}
$("signupPassword").addEventListener("input", (e) => {
    const p = e.target.value;
    let ok = 0;
    document.querySelectorAll("#pwChecks span").forEach((s) => {
        const pass = rules[s.dataset.rule](p);
        s.classList.toggle("ok", pass);
        if (pass) ok++;
    });
    const bar = $("strengthBar");
    bar.style.width = (p ? Math.max(12, (ok / 3) * 100) : 0) + "%";
    bar.style.background = ok === 3 ? (p.length >= 12 ? "var(--ok)" : "var(--primary)") : ok === 2 ? "var(--warn)" : "var(--danger)";
});

function buildOtp(container) {
    container.innerHTML = "";
    const inputs = [];
    for (let i = 0; i < 6; i++) {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.inputMode = "numeric";
        inp.maxLength = 1;
        inp.autocomplete = i === 0 ? "one-time-code" : "off";
        inp.setAttribute("aria-label", "Digit " + (i + 1));
        inp.addEventListener("input", () => {
            inp.value = inp.value.replace(/\D/g, "").slice(0, 1);
            inp.classList.toggle("filled", !!inp.value);
            if (inp.value && i < 5) inputs[i + 1].focus();
            if (inputs.every((x) => x.value)) container.dispatchEvent(new CustomEvent("complete"));
        });
        inp.addEventListener("keydown", (e) => {
            if (e.key === "Backspace" && !inp.value && i > 0) { inputs[i - 1].focus(); inputs[i - 1].value = ""; inputs[i - 1].classList.remove("filled"); }
            else if (e.key === "ArrowLeft" && i > 0) inputs[i - 1].focus();
            else if (e.key === "ArrowRight" && i < 5) inputs[i + 1].focus();
            else if (e.key === "Enter") container.dispatchEvent(new CustomEvent("complete"));
        });
        inp.addEventListener("paste", (e) => {
            e.preventDefault();
            const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
            digits.split("").forEach((d, k) => { inputs[k].value = d; inputs[k].classList.add("filled"); });
            (inputs[Math.min(digits.length, 5)]).focus();
            if (digits.length === 6) container.dispatchEvent(new CustomEvent("complete"));
        });
        inp.addEventListener("focus", () => inp.select());
        container.appendChild(inp);
        inputs.push(inp);
    }
    return {
        code: () => inputs.map((i) => i.value).join(""),
        clear() { inputs.forEach((i) => { i.value = ""; i.classList.remove("filled"); }); inputs[0].focus(); },
        shake() { container.classList.remove("shake"); void container.offsetWidth; container.classList.add("shake"); },
        focus: () => inputs[0].focus(),
    };
}
const otpMain = buildOtp($("otpBoxes"));
const otpReset = buildOtp($("resetBoxes"));

function startCooldown(seconds) {
    const btn = $("otpResend");
    clearInterval(cooldownTimer);
    let left = seconds;
    btn.disabled = true;
    btn.textContent = `Resend code in ${left}s`;
    cooldownTimer = setInterval(() => {
        left--;
        if (left <= 0) { clearInterval(cooldownTimer); btn.disabled = false; btn.textContent = "Resend code"; }
        else btn.textContent = `Resend code in ${left}s`;
    }, 1000);
}

function showDevHint(el, sent) {
    if (sent.devCode) {
        el.textContent = `Dev profile: no e-mail server is configured, so your code is ${sent.devCode}.`;
        el.classList.remove("hidden");
    } else {
        el.classList.add("hidden");
    }
}

function openOtp(sent) {
    otpCtx = { email: sent.email, purpose: sent.purpose, ticket: sent.ticket || null, totpRequired: !!sent.totpRequired };
    $("totpField").classList.toggle("hidden", !otpCtx.totpRequired);
    $("totpCode").value = "";
    $("otpEmail").textContent = sent.maskedEmail || sent.email;
    $("otpTitle").textContent = sent.purpose === "signup" ? "Verify your e-mail" : "Check your e-mail";
    $("otpError").classList.add("hidden");
    showDevHint($("otpDev"), sent);
    showView("viewOtp");
    otpMain.clear();
    startCooldown(sent.resendAfterSeconds || 30);
}

$("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();
    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;
    if (!email || !password) return showError("loginError", "Enter your e-mail and password.");
    try {
        const sent = await withBusy($("loginBtn"), "Checking…", () =>
            api("/api/auth/login", { method: "POST", auth: false, body: { email, password, role } }));
        openOtp(sent);
    } catch (err) { showError("loginError", err.message); }
});

$("signupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();
    const name = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const confirm = $("signupConfirm").value;
    const staffCode = $("staffCode").value;

    if (name.length < 2) return showError("signupError", "Please enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showError("signupError", "Please enter a valid e-mail address.");
    const problem = passwordProblem(password);
    if (problem) return showError("signupError", problem);
    if (password !== confirm) return showError("signupError", "The two passwords don't match.");
    if (role === "staff" && !staffCode.trim()) return showError("signupError", "Enter the staff access code.");

    try {
        const sent = await withBusy($("signupBtn"), "Creating…", () =>
            api("/api/auth/register", { method: "POST", auth: false, body: { name, email, password, role, staffCode } }));
        openOtp(sent);
    } catch (err) { showError("signupError", err.message); }
});

async function verifyOtp() {
    if (!otpCtx) return;
    const code = otpMain.code();
    if (code.length < 6) return showError("otpError", "Enter all 6 digits.");
    const totp = otpCtx.totpRequired ? $("totpCode").value.trim() : "";
    if (otpCtx.totpRequired && !totp) return showError("otpError", "Enter the code from your authenticator app.");
    try {
        const res = await withBusy($("otpVerifyBtn"), "Verifying…", () =>
            api("/api/auth/verify-otp", { method: "POST", auth: false, body: { email: otpCtx.email, code, purpose: otpCtx.purpose, ticket: otpCtx.ticket, totp } }));
        finishLogin(res, otpCtx.purpose === "signup" ? "Account verified. Welcome!" : "Signed in.");
    } catch (err) {
        showError("otpError", err.message);
        otpMain.shake();
        otpMain.clear();
    }
}
$("otpVerifyBtn").addEventListener("click", verifyOtp);
$("otpBoxes").addEventListener("complete", verifyOtp);
$("otpBack").addEventListener("click", () => { clearInterval(cooldownTimer); showView("viewMain"); });
$("otpResend").addEventListener("click", async () => {
    if (!otpCtx) return;
    try {
        const sent = await api("/api/auth/resend-otp", { method: "POST", auth: false, body: otpCtx });
        if (sent.ticket) otpCtx.ticket = sent.ticket;
        $("otpError").classList.add("hidden");
        showDevHint($("otpDev"), sent);
        toast("A new code is on its way.", "success");
        otpMain.clear();
        startCooldown(sent.resendAfterSeconds || 30);
    } catch (err) { showError("otpError", err.message); }
});

function finishLogin(res, message) {
    saveSession(res.token, res.user);
    toast(message, "success", 1800);
    setTimeout(() => { location.href = homeFor(res.user); }, 450);
}

$("forgotLink").addEventListener("click", () => {
    $("forgotEmail").value = $("loginEmail").value;
    clearErrors();
    showView("viewForgot");
});
$("forgotBack").addEventListener("click", () => showView("viewMain"));
$("resetBack").addEventListener("click", () => showView("viewMain"));

let resetEmail = "";
$("forgotForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();
    const email = $("forgotEmail").value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showError("forgotError", "Please enter a valid e-mail address.");
    try {
        const sent = await withBusy($("forgotBtn"), "Sending…", () =>
            api("/api/auth/forgot", { method: "POST", auth: false, body: { email } }));
        resetEmail = sent.email;
        $("resetEmail").textContent = sent.maskedEmail || sent.email;
        $("resetError").classList.add("hidden");
        showDevHint($("resetDev"), sent);
        showView("viewReset");
        otpReset.clear();
    } catch (err) { showError("forgotError", err.message); }
});

$("resetBtn").addEventListener("click", async () => {
    clearErrors();
    const code = otpReset.code();
    const pw = $("resetPassword").value;
    if (code.length < 6) return showError("resetError", "Enter all 6 digits of the code.");
    const problem = passwordProblem(pw);
    if (problem) return showError("resetError", problem);
    if (pw !== $("resetConfirm").value) return showError("resetError", "The two passwords don't match.");
    try {
        await withBusy($("resetBtn"), "Updating…", () =>
            api("/api/auth/reset", { method: "POST", auth: false, body: { email: resetEmail, code, newPassword: pw } }));
        toast("Password updated. Log in with the new one.", "success");
        $("loginEmail").value = resetEmail;
        $("loginPassword").value = "";
        $("resetPassword").value = ""; $("resetConfirm").value = "";
        setMode("login");
        showView("viewMain");
    } catch (err) { showError("resetError", err.message); otpReset.shake(); }
});

async function setupGoogle() {
    try { config = await api("/api/auth/config", { auth: false }); } catch { }
    if (!config.googleClientId) {
        $("googleFallback").addEventListener("click", () =>
            toast("Google sign-in isn't available right now. Please use your email and password.", "info", 6500));
        return;
    }
    try {
        await new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://accounts.google.com/gsi/client";
            s.async = true;
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
        });
        window.google.accounts.id.initialize({
            client_id: config.googleClientId,
            callback: async (resp) => {
                try {
                    const res = await api("/api/auth/google", { method: "POST", auth: false, body: { credential: resp.credential, role } });
                    finishLogin(res, "Signed in with Google.");
                } catch (err) { toast(err.message, "error", 6000); }
            },
        });
        $("googleWrap").innerHTML = "";
        window.google.accounts.id.renderButton($("googleWrap"), {
            theme: document.documentElement.dataset.theme === "light" ? "outline" : "filled_black",
            size: "large", shape: "pill", text: "continue_with", width: Math.min(360, $("googleWrap").clientWidth || 360),
        });
    } catch {
        $("googleFallback").addEventListener("click", () =>
            toast("Couldn't load Google sign-in. Check your internet connection.", "error", 5000));
    }
}

setRole(role);
setMode(mode);
setupGoogle();
