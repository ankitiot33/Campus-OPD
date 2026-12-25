import { getUser, getToken, homeFor, logout } from "./api.js";
import { ICONS } from "./common.js";

const $ = (s, r = document) => r.querySelector(s);
const path = () => location.pathname.split("/").pop() || "index.html";
const typing = (el) => !!el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);
const mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
const MOD = mac ? "⌘" : "Ctrl";

function buildItems() {
    const user = getUser();
    const signedIn = !!(getToken() && user);
    const items = [];
    const go = (label, href, icon, keys) => items.push({ group: "Go to", label, icon, keys, run: () => { location.href = href; } });

    go("Home", "index.html", "pulse", "g h");
    if (signedIn) go(user.role === "staff" ? "Staff dashboard" : "My clinic visit", homeFor(user), "ticket", "g d");
    else {
        go("Log in", "login.html?role=student", "lock");
        go("Create a student account", "login.html?role=student&mode=signup", "cap");
        go("Staff sign in", "login.html?role=staff", "badge");
    }
    go("Waiting-room screen", "display.html", "users", "g t");
    go("Emergency", "emergency.html", "siren", "g e");

    document.querySelectorAll(".dash-tab").forEach((tab, i) => {
        items.push({ group: "On this page", label: "Open " + tab.textContent.trim(), icon: "pulse", keys: String(i + 1), run: () => tab.click() });
    });
    const callNext = $("#callNextBtn");
    if (callNext) items.push({ group: "On this page", label: "Call next patient", icon: "bolt", keys: "N", run: () => callNext.click() });

    const theme = $("#themeToggle");
    if (theme) items.push({ group: "Preferences", label: "Switch light / dark theme", icon: "sun", run: () => theme.click() });
    const lang = $(".lang-btn");
    if (lang) items.push({ group: "Preferences", label: "Switch language (English / हिन्दी)", icon: "chat", run: () => lang.click() });
    items.push({ group: "Preferences", label: "Show keyboard shortcuts", icon: "more", keys: "?", run: () => openHelp() });
    if (signedIn) items.push({ group: "Account", label: "Sign out", icon: "logout", run: () => logout() });
    return items;
}

function score(query, text) {
    const q = query.toLowerCase().replace(/\s+/g, "");
    const t = text.toLowerCase();
    if (!q) return 1;
    const direct = t.indexOf(query.toLowerCase().trim());
    if (direct >= 0) return 1000 - direct;
    let ti = 0, s = 0, run = 0;
    for (const ch of q) {
        const at = t.indexOf(ch, ti);
        if (at < 0) return 0;
        run = at === ti ? run + 1 : 0;
        s += 10 + run * 5 - Math.min(at - ti, 8);
        ti = at + 1;
    }
    return Math.max(s, 1);
}

let pal = null;

function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
}

function buildPalette() {
    const root = el("div", "cmdk-backdrop");
    root.hidden = true;
    const box = el("div", "cmdk");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Command palette");

    const head = el("div", "cmdk-head");
    const search = el("span", "cmdk-ico");
    search.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
    const input = el("input", "cmdk-input");
    input.type = "text";
    input.placeholder = "Type a page or action…";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-controls", "cmdk-list");
    input.setAttribute("aria-label", "Search pages and actions");
    head.append(search, input, el("span", "kbd", "Esc"));

    const list = el("div", "cmdk-list");
    list.id = "cmdk-list";
    list.setAttribute("role", "listbox");

    const foot = el("div", "cmdk-foot");
    foot.append(el("span", "", "↑↓ move"), el("span", "", "↵ open"), el("span", "", "Esc close"));

    box.append(head, list, foot);
    root.appendChild(box);
    document.body.appendChild(root);

    root.addEventListener("mousedown", (e) => { if (e.target === root) closePalette(); });
    input.addEventListener("input", () => render(input.value));
    input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
        else if (e.key === "Enter") { e.preventDefault(); runActive(); }
        else if (e.key === "Escape") { e.preventDefault(); closePalette(); }
        else if (e.key === "Tab") { e.preventDefault(); }
    });
    pal = { root, input, list, items: [], shown: [], active: 0, opener: null };
}

function render(query) {
    const q = (query || "").trim();
    const ranked = pal.items
        .map((it) => ({ it, s: score(q, it.label + " " + it.group) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => (q ? b.s - a.s : 0));
    pal.shown = ranked.map((x) => x.it);
    pal.active = 0;
    pal.list.textContent = "";
    if (!pal.shown.length) {
        pal.list.appendChild(el("div", "cmdk-empty", "Nothing matches “" + q + "”. Try “home”, “emergency” or “theme”."));
        pal.input.removeAttribute("aria-activedescendant");
        return;
    }
    let lastGroup = "";
    pal.shown.forEach((it, i) => {
        if (!q && it.group !== lastGroup) { pal.list.appendChild(el("div", "cmdk-group", it.group)); lastGroup = it.group; }
        const row = el("div", "cmdk-item");
        row.id = "cmdk-opt-" + i;
        row.setAttribute("role", "option");
        const ico = el("span", "cmdk-ico");
        if (ICONS[it.icon]) ico.innerHTML = ICONS[it.icon];
        row.append(ico, el("span", "cmdk-label", it.label));
        if (it.keys) {
            const k = el("span", "cmdk-keys");
            it.keys.split(" ").forEach((x) => k.appendChild(el("span", "kbd", x)));
            row.appendChild(k);
        }
        row.addEventListener("mousemove", () => setActive(i, false));
        row.addEventListener("click", () => { setActive(i, false); runActive(); });
        pal.list.appendChild(row);
    });
    setActive(0, true);
}

function setActive(i, scroll) {
    pal.active = i;
    pal.list.querySelectorAll(".cmdk-item").forEach((r, n) => {
        const on = n === i;
        r.classList.toggle("on", on);
        r.setAttribute("aria-selected", on ? "true" : "false");
        if (on && scroll) r.scrollIntoView({ block: "nearest" });
    });
    pal.input.setAttribute("aria-activedescendant", "cmdk-opt-" + i);
}

function move(d) {
    if (!pal.shown.length) return;
    const n = (pal.active + d + pal.shown.length) % pal.shown.length;
    setActive(n, true);
}

function runActive() {
    const it = pal.shown[pal.active];
    if (!it) return;
    closePalette();
    setTimeout(() => it.run(), 0);
}

export function openPalette() {
    if (!pal) buildPalette();
    if (!pal.root.hidden) return;
    pal.opener = document.activeElement;
    pal.items = buildItems();
    pal.root.hidden = false;
    requestAnimationFrame(() => pal.root.classList.add("open"));
    pal.input.value = "";
    render("");
    pal.input.focus();
    document.documentElement.classList.add("cmdk-lock");
}

export function closePalette() {
    if (!pal || pal.root.hidden) return;
    pal.root.classList.remove("open");
    pal.root.hidden = true;
    document.documentElement.classList.remove("cmdk-lock");
    if (pal.opener && pal.opener.focus) pal.opener.focus();
}

let help = null;
function openHelp() {
    if (!help) {
        help = el("div", "cmdk-backdrop");
        const box = el("div", "cmdk cmdk-help");
        box.setAttribute("role", "dialog");
        box.setAttribute("aria-modal", "true");
        box.setAttribute("aria-label", "Keyboard shortcuts");
        box.tabIndex = -1;
        box.appendChild(el("h3", "", "Keyboard shortcuts"));
        const rows = [
            [MOD + " K  or  /", "Search pages and actions"],
            ["g  then  h", "Home"],
            ["g  then  d", "Your dashboard"],
            ["g  then  t", "Waiting-room screen"],
            ["g  then  e", "Emergency"],
            ["1 – 9", "Switch dashboard tab"],
            ["N", "Call next patient (staff)"],
            ["?", "This sheet"],
        ];
        const grid = el("div", "help-grid");
        rows.forEach(([k, d]) => {
            const kk = el("span", "help-keys");
            k.split(/\s{2}/).forEach((part) => kk.appendChild(part.trim() === "or" || part.trim() === "then" ? el("em", "", part.trim()) : el("span", "kbd", part.trim())));
            grid.append(kk, el("span", "", d));
        });
        box.appendChild(grid);
        help.appendChild(box);
        help.hidden = true;
        document.body.appendChild(help);
        help.addEventListener("mousedown", (e) => { if (e.target === help) closeHelp(); });
        help.addEventListener("keydown", (e) => { if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); if (e.key === "Escape") closeHelp(); } });
    }
    help.hidden = false;
    requestAnimationFrame(() => help.classList.add("open"));
    help._opener = document.activeElement;
    help.firstChild.focus();
}
function closeHelp() {
    if (!help || help.hidden) return;
    help.classList.remove("open");
    help.hidden = true;
    if (help._opener && help._opener.focus) help._opener.focus();
}

let chord = 0;
document.addEventListener("keydown", (e) => {
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "k") { e.preventDefault(); pal && !pal.root.hidden ? closePalette() : openPalette(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing(e.target) || (pal && !pal.root.hidden) || (help && !help.hidden)) return;
    if (document.querySelector(".modal-backdrop.open")) return;

    if (k === "/") { e.preventDefault(); openPalette(); return; }
    if (k === "?") { e.preventDefault(); openHelp(); return; }
    if (chord && Date.now() - chord < 1200) {
        chord = 0;
        const map = { h: "index.html", t: "display.html", e: "emergency.html" };
        const user = getUser();
        if (k === "d") location.href = getToken() && user ? homeFor(user) : "login.html";
        else if (map[k]) location.href = map[k];
        return;
    }
    if (k === "g") { chord = Date.now(); return; }
    chord = 0;
    if (/^[1-9]$/.test(k)) {
        const tab = document.querySelectorAll(".dash-tab")[Number(k) - 1];
        if (tab) tab.click();
    }
});

function addButton() {
    const host = $(".nav-actions");
    if (!host || $(".cmdk-btn")) return;
    const b = el("button", "btn btn-secondary cmdk-btn");
    b.type = "button";
    b.setAttribute("aria-label", "Search pages and actions");
    b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
    const t = el("span", "cmdk-btn-text", "Search");
    const kb = el("span", "kbd", MOD + " K");
    b.append(t, kb);
    b.addEventListener("click", openPalette);
    host.insertAdjacentElement("afterbegin", b);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addButton);
else addButton();
