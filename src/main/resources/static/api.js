const API_BASE = location.port === "5500" ? "http://localhost:8080" : "";
const TOKEN_KEY = "opd-jwt";
const USER_KEY = "opd-user";

export function saveSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function getToken() { return localStorage.getItem(TOKEN_KEY); }
export function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
}
export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}
export function logout() {
    clearSession();
    window.location.href = "login.html";
}

export function homeFor(user) {
    return user && user.role === "staff" ? "staff-dashboard.html" : "student-dashboard.html";
}

export function requireRole(role) {
    const user = getUser();
    if (!getToken() || !user) { window.location.href = "login.html"; return null; }
    if (user.role !== role) { window.location.href = homeFor(user); return null; }
    return user;
}

export async function api(path, { method = "GET", body, auth = true, redirect401 = true, headers: extra = {} } = {}) {
    const headers = { "Content-Type": "application/json", ...extra };
    if (auth && getToken()) headers.Authorization = "Bearer " + getToken();

    let res;
    try {
        res = await fetch(API_BASE + path, {
            method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    } catch {
        const err = new Error("Can't reach the server. Is the backend running on port 8080?");
        err.status = 0;
        throw err;
    }

    if (res.status === 204) return null;
    let data = null;
    try { data = await res.json(); } catch { }

    if (!res.ok) {
        if (res.status === 401 && auth && getToken() && redirect401) {
            clearSession();
            window.location.href = "login.html";
        }
        const err = new Error((data && (data.message || data.detail)) || "Something went wrong (" + res.status + ").");
        err.status = res.status;
        throw err;
    }
    return data;
}

export function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => (
        { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
}

export async function downloadFile(path, filename, { method = "GET", body } = {}) {
    const headers = { Authorization: "Bearer " + getToken() };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(API_BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    if (!res.ok) {
        let msg = "Download failed (" + res.status + ").";
        try { msg = (await res.json()).message || msg; } catch { }
        throw new Error(msg);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
