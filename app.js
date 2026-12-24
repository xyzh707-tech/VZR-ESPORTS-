const firebaseConfig = {
    apiKey: "AIzaSyDPIjZjIyUdQBUEni3eaaAa3TWTAit_8y4",
    authDomain: "freefire-tournament-45058.firebaseapp.com",
    databaseURL: "https://freefire-tournament-45058-default-rtdb.firebaseio.com",
    projectId: "freefire-tournament-45058",
    storageBucket: "freefire-tournament-45058.firebasestorage.app",
    messagingSenderId: "786635453008",
    appId: "1:786635453008:web:88ee24e0b02bf846619755",
    measurementId: "G-X961KLFG3C"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

const MODE_POSTERS = {
    "CS 1V1": "cs1v1.png",
    "CS 2V2": "cs2v2.png",
    "CS 3V3": "cs3v3.png",
    "CS 4V4": "cs4v4.png",
    "SOLO": "solo.png",
    "DUO": "duo.png",
    "SQUAD": "squad.png"
};

const WITHDRAW_MIN = 20;
const WITHDRAW_MAX = 20000;
const URGE_COOLDOWN_MS = 30 * 60 * 1000;

const DEFAULT_APP_DOWNLOAD = {
    url: "https://github.com/xyzh707-tech/VZR-ESPORTS-/releases/download/v1.0.0/royal_arena_v1.0.0_1797602506209.aab",
    fileName: "royal_arena_v1.0.0_1797602506209.aab",
    version: "v1.0.0",
    label: "DOWNLOAD",
    topLabel: "APP",
    enabled: true
};

const DEFAULT_APP_RATING = {
    rating: 4.3,
    votesText: "2.1k",
    votesCount: 2100
};

let _listenersStartedForUid = null;

window._histFilter = window._histFilter || {
    deposit: "ALL",
    withdraw: "ALL"
};

function escapeHtml(val) {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getMatchPoster(m) {
    if (m && String(m.poster || "").trim()) {
        return String(m.poster).trim();
    }
    const key = String((m && m.mode) || "").toUpperCase().trim();
    return MODE_POSTERS[key] || "image1.png";
}

function matchesHistoryFilter(rawStatus, filterVal) {
    const f = String(filterVal || "ALL").toUpperCase();
    if (f === "ALL") return true;
    const s = String(rawStatus || "PENDING").toUpperCase();
    if (f === "PENDING") return s === "PENDING" || s === "PROCESSING" || s === "HOLD";
    if (f === "COMPLETED") return s === "APPROVED" || s === "PAID" || s === "COMPLETED" || s === "SUCCESS";
    if (f === "REJECTED") return s === "REJECTED" || s === "FAILED" || s === "CANCELLED";
    return true;
}

const state = {
    user: null,
    wallet: 0,
    withdrawPinHash: "",
    alertsEnabled: true,
    activeStatus: "UPCOMING",
    activeMode: "ALL",
    selectedMatchId: null,
    selectedSeat: null,
    playerIgn: "",
    playerUid: "",
    matches: [],
    myDeposits: [],
    myWithdrawals: [],
    joinedMap: {},
    bookingsByMatch: {},
    appDownload: { ...DEFAULT_APP_DOWNLOAD },
    appRating: { ...DEFAULT_APP_RATING },
    userRatingStars: null,
    socialLinks: {
        instagram: "https://instagram.com",
        whatsapp: "https://whatsapp.com",
        youtube: "https://youtube.com"
    },
    upiConfig: {
        upiId: "fbnanbspt@ptyes",
        payeeName: "Royal Arena",
        note: "Wallet Deposit"
    }
};

function formatVotesCompact(count) {
    const n = Number(count || 0);
    if (!Number.isFinite(n) || n <= 0) return "0";
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    return String(Math.round(n));
}

function normalizeRatingConfig(cfg) {
    const src = (cfg && typeof cfg === "object") ? cfg : {};
    const parsedRating = Number(src.rating);
    const rating = Number.isFinite(parsedRating)
        ? Math.min(5, Math.max(0, Number(parsedRating.toFixed(1))))
        : DEFAULT_APP_RATING.rating;

    const parsedCount = Number(src.votesCount);
    const votesCount = Number.isFinite(parsedCount) && parsedCount >= 0
        ? Math.round(parsedCount)
        : DEFAULT_APP_RATING.votesCount;

    const rawText = String(src.votesText || "").trim();
    const votesText = rawText || formatVotesCompact(votesCount);

    return { rating, votesText, votesCount };
}

function applyAppRatingUI() {
    const cfg = normalizeRatingConfig(state.appRating);
    state.appRating = cfg;
    if (typeof window.applyAdminRatingConfig === "function") {
        window.applyAdminRatingConfig(cfg);
    }
}

function injectGreenDownloadStyles() {
    if (document.getElementById("raGreenDownloadStyle")) return;
    const style = document.createElement("style");
    style.id = "raGreenDownloadStyle";
    style.textContent = `
        #apkDownloadBtn.apk-icon-btn,
        .apk-icon-btn.ra-green-btn {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            width: auto;
            height: 34px;
            padding: 0 11px;
            border-radius: 10px;
            border: 1px solid rgba(134, 239, 172, 0.65);
            background: linear-gradient(135deg, #15803d, #22c55e);
            color: #ffffff;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.35px;
            text-decoration: none;
            box-shadow: 0 4px 14px rgba(34, 197, 94, 0.32);
            white-space: nowrap;
        }
        #apkDownloadBtn.apk-icon-btn:active,
        .apk-icon-btn.ra-green-btn:active,
        #apkBannerBtn.apk-banner-btn:active {
            transform: scale(0.95);
        }
        #apkBannerCard.apk-banner-card {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 12px;
            margin-bottom: 12px;
            border-radius: 14px;
            background: rgba(20, 40, 30, 0.78);
            border: 1px solid rgba(134, 239, 172, 0.32);
        }
        #apkBannerBtn.apk-banner-btn {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 7px 12px;
            border-radius: 10px;
            background: linear-gradient(135deg, #16a34a, #22c55e);
            border: 1px solid rgba(187, 247, 208, 0.55);
            color: #ffffff;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.35px;
            text-decoration: none;
            box-shadow: 0 4px 12px rgba(34, 197, 94, 0.28);
            white-space: nowrap;
        }
    `;
    document.head.appendChild(style);
}

function setButtonLabel(el, text) {
    if (!el) return;
    const span = el.querySelector("span:last-child");
    if (span) {
        span.textContent = text;
    } else {
        el.textContent = text;
    }
}

function bindDownloadClickFeedback(el, cfg) {
    if (!el || el.dataset.raDownloadBound === "1") return;
    el.dataset.raDownloadBound = "1";
    el.addEventListener("click", () => {
        const url = String(el.href || cfg.url || "");
        if (url.toLowerCase().endsWith(".aab")) {
            showToast("Downloading AAB build (Play Console bundle)");
        } else {
            showToast("Starting app download...");
        }
    });
}

function applyAppDownloadUI() {
    injectGreenDownloadStyles();
    const cfg = { ...DEFAULT_APP_DOWNLOAD, ...(state.appDownload || {}) };
    const ua = navigator.userAgent || "";
    const isWebView = /wv|AppMint/i.test(ua) || window.matchMedia("(display-mode: standalone)").matches;
    const shouldHide = !cfg.enabled || isWebView;

    const topBtn = document.getElementById("apkDownloadBtn");
    const bannerCard = document.getElementById("apkBannerCard");
    const bannerBtn = document.getElementById("apkBannerBtn");

    if (topBtn) {
        topBtn.classList.add("ra-green-btn");
        topBtn.href = cfg.url;
        topBtn.setAttribute("download", cfg.fileName || "royal_arena.aab");
        setButtonLabel(topBtn, cfg.topLabel || "APP");
        topBtn.style.display = shouldHide ? "none" : "inline-flex";
        bindDownloadClickFeedback(topBtn, cfg);
    }

    if (bannerCard) {
        bannerCard.style.display = shouldHide ? "none" : "flex";
        const titleEl = bannerCard.querySelector(".apk-banner-title");
        if (titleEl && cfg.version) {
            titleEl.textContent = `Royal Arena App (${cfg.version})`;
        }
    }

    if (bannerBtn) {
        bannerBtn.href = cfg.url;
        bannerBtn.setAttribute("download", cfg.fileName || "royal_arena.aab");
        setButtonLabel(bannerBtn, cfg.label || "DOWNLOAD");
        bindDownloadClickFeedback(bannerBtn, cfg);
    }
}

function cacheWalletBalance(uid, balance) {
    if (!uid) return;
    try {
        localStorage.setItem(`ra_cache_${uid}`, JSON.stringify({
            wallet: Number(balance || 0),
            ts: Date.now()
        }));
    } catch (_) {}
}

function loadCachedWalletBalance(uid) {
    if (!uid) return null;
    try {
        const raw = localStorage.getItem(`ra_cache_${uid}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return typeof parsed.wallet === "number" ? parsed.wallet : null;
    } catch (_) {
        return null;
    }
}

function showToast(msg) {
    const t = document.getElementById("toastBox");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

function handleSecretDepositRoute(rawAmount) {
    const code = String(rawAmount ?? "").trim();
    if (code === "83697") {
        sessionStorage.setItem("ra_stealth_ok_admin", "1");
        window.location.href = "admin.html";
        return true;
    }
    if (code === "29962") {
        sessionStorage.setItem("ra_stealth_ok_prize", "1");
        window.location.href = "prize.html";
        return true;
    }
    return false;
}

function syncAlertUI() {
    const strip = document.getElementById("alertStrip");
    const btn = document.getElementById("alertToggleBtn");
    const txt = document.getElementById("alertStatusText");
    if (strip) strip.classList.toggle("is-on", state.alertsEnabled);
    if (btn) {
        btn.textContent = state.alertsEnabled ? "ON" : "TURN ON";
        btn.classList.toggle("is-on", state.alertsEnabled);
    }
    if (txt) {
        txt.textContent = state.alertsEnabled
            ? "Room ID & Password alerts are ON"
            : "Turn on instant alerts for Room ID & Password";
    }
}

async function toggleRoomAlerts() {
    state.alertsEnabled = !state.alertsEnabled;
    if (state.alertsEnabled && "Notification" in window && Notification.permission === "default") {
        try {
            await Notification.requestPermission();
        } catch (_) {}
    }
    syncAlertUI();
    showToast(state.alertsEnabled ? "Room ID & Password alerts ON" : "Room alerts OFF");
}

function applySocialLinks() {
    const ig = document.getElementById("linkInstagram");
    const wa = document.getElementById("linkWhatsApp");
    const yt = document.getElementById("linkYouTube");
    if (ig) ig.href = state.socialLinks.instagram || "https://instagram.com";
    if (wa) wa.href = state.socialLinks.whatsapp || "https://whatsapp.com";
    if (yt) yt.href = state.socialLinks.youtube || "https://youtube.com";
}

function openTournamentMenu() {
    const el = document.getElementById("tournamentMenuSheet");
    if (el) el.classList.add("open");
}

function goToTournamentMatches() {
    closeSheet("tournamentMenuSheet");
    openAllTournaments();
}

function openTournamentInfoSheet() {
    closeSheet("tournamentMenuSheet");
    applySocialLinks();
    const el = document.getElementById("tournamentInfoSheet");
    if (el) el.classList.add("open");
}

function openDepositSheet() {
    if (typeof _qrTimer !== "undefined") clearTimeout(_qrTimer);
    if (typeof _depCountdown !== "undefined") clearInterval(_depCountdown);

    const amtInput = document.getElementById("depAmount");
    const utrInput = document.getElementById("depUtr");
    const timerText = document.getElementById("depTimerText");
    const upiText = document.getElementById("qrUpiText");

    if (amtInput) amtInput.value = "";
    if (utrInput) utrInput.value = "";
    if (timerText) timerText.textContent = "05:00";
    if (upiText) upiText.textContent = (state.upiConfig && state.upiConfig.upiId) || "fbnanbspt@ptyes";

    if (typeof window.syncPresetHighlight === "function") {
        window.syncPresetHighlight("deposit", "");
    }
    if (typeof setDepStep === "function") setDepStep("amount");
    const sheet = document.getElementById("depositSheet");
    if (sheet) sheet.classList.add("open");
}

/* Withdrawal PIN & Request Helpers */
async function hashPin(pin) {
    if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    return "plain:" + pin;
}

async function getUserWithdrawPinHash(uid) {
    if (!uid) return "";
    const snap = await db.ref(`users/${uid}/withdrawPinHash`).get();
    const hash = snap.exists() ? String(snap.val() || "") : "";
    state.withdrawPinHash = hash;
    return hash;
}

function updatePinStatusUI(hasPin) {
    const el = document.getElementById("wdPinStatusText");
    if (!el) return;
    el.textContent = hasPin ? "Set ✓" : "Not Set";
    el.style.color = hasPin ? "var(--ok)" : "var(--danger)";
}

function openWithdrawPinSheet() {
    const n = document.getElementById("wdNewPin");
    const c = document.getElementById("wdConfirmPin");
    if (n) n.value = "";
    if (c) c.value = "";
    const sheet = document.getElementById("withdrawPinSheet");
    if (sheet) sheet.classList.add("open");
}

async function saveWithdrawPin() {
    const user = state.user || auth.currentUser;
    if (!user) return showToast("Please sign in first");

    const pin = (document.getElementById("wdNewPin")?.value || "").trim();
    const confirmPin = (document.getElementById("wdConfirmPin")?.value || "").trim();

    if (!/^\d{4,6}$/.test(pin)) {
        return showToast("PIN must be 4 to 6 digits");
    }
    if (pin !== confirmPin) {
        return showToast("PINs do not match");
    }

    const btn = document.getElementById("saveWithdrawPinBtn");
    if (btn) btn.disabled = true;

    try {
        const digest = await hashPin(pin);
        await db.ref(`users/${user.uid}/withdrawPinHash`).set(digest);
        state.withdrawPinHash = digest;
        updatePinStatusUI(true);
        closeSheet("withdrawPinSheet");
        showToast("Withdrawal PIN set successfully");
    } catch (err) {
        showToast("Failed to save PIN: " + (err.message || err));
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function openWithdrawSheet() {
    const user = state.user || auth.currentUser;
    if (!user) return showToast("Please sign in first");

    const hash = await getUserWithdrawPinHash(user.uid);
    updatePinStatusUI(Boolean(hash));

    if (!hash) {
        showToast("Please set a withdrawal PIN first");
        openWithdrawPinSheet();
        return;
    }

    const upi = document.getElementById("wdUpiId");
    const cupi = document.getElementById("wdConfirmUpiId");
    const amt = document.getElementById("wdAmount");
    const pin = document.getElementById("wdPinInput");
    if (upi) upi.value = "";
    if (cupi) cupi.value = "";
    if (amt) amt.value = "";
    if (pin) pin.value = "";
    if (typeof window.syncPresetHighlight === "function") {
        window.syncPresetHighlight("withdraw", "");
    }

    const sheet = document.getElementById("withdrawSheet");
    if (sheet) sheet.classList.add("open");
}

async function submitWithdrawRequest() {
    const user = state.user || auth.currentUser;
    if (!user) return showToast("Please sign in first");

    const upi = (document.getElementById("wdUpiId")?.value || "").trim().toLowerCase();
    const confirmUpi = (document.getElementById("wdConfirmUpiId")?.value || "").trim().toLowerCase();
    const amount = Number((document.getElementById("wdAmount")?.value || "").trim());
    const pin = (document.getElementById("wdPinInput")?.value || "").trim();

    if (!upi || !upi.includes("@")) {
        return showToast("Please enter a valid UPI ID");
    }
    if (upi !== confirmUpi) {
        return showToast("UPI ID and Confirm UPI ID do not match");
    }
    if (!Number.isFinite(amount) || amount < WITHDRAW_MIN || amount > WITHDRAW_MAX) {
        return showToast(`Amount must be between ₹${WITHDRAW_MIN} and ₹${WITHDRAW_MAX}`);
    }
    if (!/^\d{4,6}$/.test(pin)) {
        return showToast("Please enter a valid withdrawal PIN");
    }

    const storedHash = await getUserWithdrawPinHash(user.uid);
    if (!storedHash) {
        closeSheet("withdrawSheet");
        openWithdrawPinSheet();
        return showToast("Please set a withdrawal PIN first");
    }

    const enteredHash = await hashPin(pin);
    if (enteredHash !== storedHash) {
        return showToast("Incorrect withdrawal PIN");
    }

    const btn = document.getElementById("submitWithdrawBtn");
    if (btn) btn.disabled = true;

    try {
        const walletRef = db.ref(`users/${user.uid}/wallet`);
        const txResult = await walletRef.transaction(curr => {
            const bal = Number(curr || 0);
            if (bal < amount) return;
            return bal - amount;
        });

        if (!txResult.committed) {
            return showToast("Insufficient wallet balance");
        }

        const reqRef = db.ref("withdrawalRequests").push();
        const ign = state.playerIgn || user.displayName || "Player";
        const now = Date.now();
        const orderNo = `WD${now}`;

        await reqRef.set({
            id: reqRef.key,
            orderNo,
            uid: user.uid,
            ign,
            method: "UPI",
            upi,
            amount,
            status: "PENDING",
            createdAt: now
        });

        const txRef = db.ref(`walletTransactions/${user.uid}`).push();
        await txRef.set({
            id: txRef.key,
            orderNo,
            type: "WITHDRAWAL_REQUEST",
            requestId: reqRef.key,
            upi,
            amount: -amount,
            status: "PENDING",
            createdAt: now
        });

        closeSheet("withdrawSheet");
        showToast(`₹${amount} withdrawal request submitted`);
    } catch (err) {
        showToast("Withdrawal failed: " + (err.message || err));
    } finally {
        if (btn) btn.disabled = false;
    }
}

/* Professional Canvas Logos & Icons */
function drawBrandLogo(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, "#3b0764");
    bgGrad.addColorStop(0.5, "#7e22ce");
    bgGrad.addColorStop(1, "#c026d3");

    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(3, 3, w - 6, h - 6, 20);
    ctx.fill();

    ctx.strokeStyle = "rgba(240, 171, 252, 0.72)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 15);
    ctx.stroke();

    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.24)");
    sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 15);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = "rgba(15, 3, 28, 0.85)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(w * 0.35)}px Inter, Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RA", w * 0.5, h * 0.53);
    ctx.restore();
}

function drawBoltIcon(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(w * 0.2, h * 0.1, w * 0.8, h * 0.9);
    grad.addColorStop(0, "#f5d0fe");
    grad.addColorStop(0.5, "#e879f9");
    grad.addColorStop(1, "#a855f7");

    ctx.save();
    ctx.shadowColor = "rgba(232, 121, 249, 0.65)";
    ctx.shadowBlur = 7;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.57, h * 0.07);
    ctx.lineTo(w * 0.21, h * 0.54);
    ctx.lineTo(w * 0.47, h * 0.54);
    ctx.lineTo(w * 0.38, h * 0.93);
    ctx.lineTo(w * 0.79, h * 0.44);
    ctx.lineTo(w * 0.53, h * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawBellIcon(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const strokeCol = "#f3e8ff";
    const fillGrad = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.85);
    fillGrad.addColorStop(0, "rgba(216, 180, 254, 0.38)");
    fillGrad.addColorStop(1, "rgba(147, 51, 234, 0.16)");

    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = fillGrad;
    ctx.lineWidth = Math.max(2.2, w * 0.062);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.18, w * 0.06, Math.PI, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.26, h * 0.45);
    ctx.quadraticCurveTo(w * 0.26, h * 0.22, w * 0.5, h * 0.22);
    ctx.quadraticCurveTo(w * 0.74, h * 0.22, w * 0.74, h * 0.45);
    ctx.lineTo(w * 0.82, h * 0.68);
    ctx.lineTo(w * 0.18, h * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.78, w * 0.075, 0, Math.PI * 2);
    ctx.fillStyle = "#e879f9";
    ctx.fill();
}

function drawGlyph(canvas, type, active = false) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const strokeCol = active ? "#ffffff" : "#e9d5ff";
    const fillGrad = ctx.createLinearGradient(0, h * 0.15, w, h * 0.85);
    fillGrad.addColorStop(0, active ? "rgba(255, 255, 255, 0.32)" : "rgba(192, 132, 252, 0.30)");
    fillGrad.addColorStop(1, active ? "rgba(255, 255, 255, 0.10)" : "rgba(126, 34, 206, 0.14)");

    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = fillGrad;
    ctx.lineWidth = Math.max(2.2, w * 0.058);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (type === "home") {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.15);
        ctx.lineTo(w * 0.85, h * 0.45);
        ctx.lineTo(w * 0.74, h * 0.45);
        ctx.lineTo(w * 0.74, h * 0.84);
        ctx.lineTo(w * 0.26, h * 0.84);
        ctx.lineTo(w * 0.26, h * 0.45);
        ctx.lineTo(w * 0.15, h * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.roundRect(w * 0.42, h * 0.56, w * 0.16, h * 0.28, [4, 4, 0, 0]);
        ctx.stroke();
    } else if (type === "trophy") {
        ctx.beginPath();
        ctx.moveTo(w * 0.28, h * 0.20);
        ctx.lineTo(w * 0.72, h * 0.20);
        ctx.lineTo(w * 0.67, h * 0.48);
        ctx.quadraticCurveTo(w * 0.5, h * 0.62, w * 0.33, h * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.28, h * 0.25);
        ctx.quadraticCurveTo(w * 0.13, h * 0.25, w * 0.15, h * 0.39);
        ctx.quadraticCurveTo(w * 0.17, h * 0.46, w * 0.31, h * 0.44);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.72, h * 0.25);
        ctx.quadraticCurveTo(w * 0.87, h * 0.25, w * 0.85, h * 0.39);
        ctx.quadraticCurveTo(w * 0.83, h * 0.46, w * 0.69, h * 0.44);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.57);
        ctx.lineTo(w * 0.5, h * 0.73);
        ctx.moveTo(w * 0.32, h * 0.73);
        ctx.lineTo(w * 0.68, h * 0.73);
        ctx.moveTo(w * 0.26, h * 0.83);
        ctx.lineTo(w * 0.74, h * 0.83);
        ctx.stroke();
    } else if (type === "pad") {
        ctx.beginPath();
        ctx.moveTo(w * 0.25, h * 0.30);
        ctx.lineTo(w * 0.75, h * 0.30);
        ctx.quadraticCurveTo(w * 0.88, h * 0.30, w * 0.90, h * 0.52);
        ctx.quadraticCurveTo(w * 0.91, h * 0.74, w * 0.76, h * 0.74);
        ctx.lineTo(w * 0.63, h * 0.60);
        ctx.lineTo(w * 0.37, h * 0.60);
        ctx.lineTo(w * 0.24, h * 0.74);
        ctx.quadraticCurveTo(w * 0.09, h * 0.74, w * 0.10, h * 0.52);
        ctx.quadraticCurveTo(w * 0.12, h * 0.30, w * 0.25, h * 0.30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.31, h * 0.40);
        ctx.lineTo(w * 0.31, h * 0.52);
        ctx.moveTo(w * 0.25, h * 0.46);
        ctx.lineTo(w * 0.37, h * 0.46);
        ctx.stroke();

        ctx.fillStyle = active ? "#ffffff" : "#f0abfc";
        ctx.beginPath();
        ctx.arc(w * 0.68, h * 0.41, w * 0.036, 0, Math.PI * 2);
        ctx.arc(w * 0.74, h * 0.48, w * 0.036, 0, Math.PI * 2);
        ctx.arc(w * 0.62, h * 0.48, w * 0.036, 0, Math.PI * 2);
        ctx.fill();
    } else if (type === "wallet") {
        ctx.beginPath();
        ctx.roundRect(w * 0.14, h * 0.24, w * 0.72, h * 0.52, 10);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.20, h * 0.36);
        ctx.lineTo(w * 0.76, h * 0.36);
        ctx.stroke();

        ctx.beginPath();
        ctx.roundRect(w * 0.58, h * 0.44, w * 0.28, h * 0.20, 7);
        ctx.fillStyle = active ? "rgba(255,255,255,0.22)" : "rgba(168,85,247,0.35)";
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = active ? "#ffffff" : "#f5d0fe";
        ctx.beginPath();
        ctx.arc(w * 0.68, h * 0.54, w * 0.038, 0, Math.PI * 2);
        ctx.fill();
    } else if (type === "user") {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.33, w * 0.155, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.20, h * 0.83);
        ctx.quadraticCurveTo(w * 0.22, h * 0.56, w * 0.5, h * 0.56);
        ctx.quadraticCurveTo(w * 0.78, h * 0.56, w * 0.80, h * 0.83);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
}

function renderAllCanvases() {
    drawBrandLogo(document.getElementById("brandCanvas"));
    drawBellIcon(document.getElementById("bellCanvas"));
    drawBoltIcon(document.getElementById("boltCanvas"));
    document.querySelectorAll(".quick-ico-canvas").forEach(c => drawGlyph(c, c.dataset.icon, false));
    document.querySelectorAll(".nav-btn").forEach(btn => {
        const c = btn.querySelector(".nav-ico-canvas");
        if (c) drawGlyph(c, c.dataset.icon, btn.classList.contains("active"));
    });
}

function syncWalletUI() {
    const topVal = document.getElementById("topWalletVal");
    const bigVal = document.getElementById("walletBigVal");
    const profMeta = document.getElementById("profWalletMeta");
    if (topVal) topVal.textContent = state.wallet;
    if (bigVal) bigVal.textContent = state.wallet;
    if (profMeta) profMeta.textContent = state.wallet;
    if (state.user && state.user.uid) {
        cacheWalletBalance(state.user.uid, state.wallet);
    }
}

function switchView(viewName) {
    document.querySelectorAll(".view-panel").forEach(p => p.classList.remove("active"));
    const target = document.getElementById("view-" + viewName);
    if (target) target.classList.add("active");
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.view === viewName));
    renderAllCanvases();
    if (viewName === "tournaments") renderAllTournaments();
    if (viewName === "matches") renderJoined();
    if (viewName === "wallet") {
        renderDepositHistory();
        renderWithdrawHistory();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function openAllTournaments() {
    switchView("tournaments");
}

function jumpToIdp(matchId) {
    switchView("matches");
    if (matchId) {
        setTimeout(() => {
            const el = document.getElementById("joined-card-" + matchId);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
    }
}

function filterStatus(status, btn) {
    state.activeStatus = status;
    document.querySelectorAll("#statusTabs .status-tab").forEach(t => t.classList.remove("active"));
    if (btn) btn.classList.add("active");
    renderAllTournaments();
}

function filterMode(mode, btn) {
    state.activeMode = mode;
    document.querySelectorAll("#modeChips .chip").forEach(c => c.classList.remove("active"));
    if (btn) btn.classList.add("active");
    renderAllTournaments();
}

function getBookedSeatsSet(matchId) {
    const bookings = state.bookingsByMatch[matchId] || {};
    const set = new Set();
    Object.values(bookings).forEach(b => {
        if (b && b.seat) set.add(Number(b.seat));
    });
    return set;
}

function getSlotConfig(match) {
    const mode = String((match && match.mode) || "SOLO").toUpperCase().trim();
    const rawTotal = Number(match && match.total);
    if (mode === "DUO") {
        const total = rawTotal > 0 ? rawTotal : 48;
        const groups = Math.max(1, Math.ceil(total / 2));
        return { mode, total, groupSize: 2, groups, labelPrefix: "Team" };
    }
    if (mode === "SQUAD") {
        const total = rawTotal > 0 ? rawTotal : 48;
        const groups = Math.max(1, Math.ceil(total / 4));
        return { mode, total, groupSize: 4, groups, labelPrefix: "Squad" };
    }
    if (mode === "SOLO") {
        const total = rawTotal > 0 ? rawTotal : 48;
        return { mode, total, groupSize: 0, groups: 1, labelPrefix: "Slot" };
    }
    const total = rawTotal > 0 ? rawTotal : 2;
    return { mode, total, groupSize: 0, groups: 1, labelPrefix: "Seat" };
}

function getUserBookingsForMatch(matchId) {
    const uid = state.user && state.user.uid;
    if (!uid || !matchId) return [];
    const fromJoined = Object.values(state.joinedMap || {}).filter(j => j && j.matchId === matchId);
    if (fromJoined.length) return fromJoined;
    const matchBookings = state.bookingsByMatch[matchId] || {};
    return Object.values(matchBookings).filter(b => b && b.uid === uid);
}

function isUserJoinedMatch(matchId) {
    return getUserBookingsForMatch(matchId).length > 0;
}

function isValidRoomValue(val) {
    const s = String(val || "").trim();
    if (!s) return false;
    const low = s.toLowerCase();
    return low !== "pending" && low !== "not released yet" && low !== "tbd" && low !== "-";
}

function hasRoomIdp(m) {
    return Boolean(m && (isValidRoomValue(m.roomId) || isValidRoomValue(m.roomPass)));
}

function buildMatchCardHTML(m) {
    const bookedSeats = getBookedSeatsSet(m.id);
    const filledCount = Math.max(Number(m.filled || 0), bookedSeats.size);
    const totalCount = Number(m.total || 2);
    const alreadyJoined = isUserJoinedMatch(m.id);
    const isFull = filledCount >= totalCount;
    const isClosed = m.status === "COMPLETED";
    const pct = Math.min(100, Math.round((filledCount / Math.max(1, totalCount)) * 100));
    const entryLabel = Number(m.entry) === 0 ? "FREE" : `₹${Number(m.entry)}`;
    const posterSrc = escapeHtml(getMatchPoster(m));
    const safeId = escapeHtml(m.id);
    const safeMode = escapeHtml(m.mode || "SOLO");
    const safeStatus = escapeHtml(m.status || "UPCOMING");
    const safeTitle = escapeHtml(m.title || "Match");
    const safeTime = escapeHtml(m.time || "Scheduled");
    const safeMap = escapeHtml(m.map || "Bermuda");

    const isBrKill = String(m.prizeType || "").toUpperCase() === "BR_KILL" ||
        Number(m.booyahPrize || 0) > 0 || Number(m.perKillPrize || 0) > 0;
    const prizeBreakdownHTML = isBrKill
        ? `<div class="prize-breakdown">
                <span class="prize-chip">Booyah ₹${Number(m.booyahPrize || m.prize || 0)}</span>
                <span class="prize-chip">Kill ₹${Number(m.perKillPrize || 0)}</span>
           </div>`
        : "";

    const idpReady = hasRoomIdp(m);
    const idpBadgeHTML = alreadyJoined
        ? `<button type="button" class="idp-badge ${idpReady ? "idp-ready" : "idp-waiting"}" onclick="jumpToIdp('${safeId}')">IDP</button>`
        : "";

    let btnText = alreadyJoined ? "JOIN MORE" : "JOIN NOW";
    let disabledAttr = "";
    let extraClass = "";

    if (isClosed) {
        btnText = "COMPLETED";
        disabledAttr = "disabled";
        extraClass = "full";
    } else if (isFull) {
        btnText = "SLOT FULL";
        disabledAttr = "disabled";
        extraClass = "full";
    }

    return `
        <article class="match-card match-card-poster">
            <div class="match-poster-box">
                <img src="${posterSrc}" alt="${safeMode} poster">
                <span class="poster-mode-tag">${safeMode}</span>
            </div>

            <div class="match-body-col">
                <div class="match-top">
                    <div>
                        <span class="mode-pill">${safeMode} • ${safeStatus}</span>
                        <div class="match-name">${safeTitle}</div>
                        <div class="match-time">${safeTime}</div>
                    </div>
                    <div class="prize-box">
                        <div class="prize-lbl">Prize Pool</div>
                        <div class="prize-val">₹${Number(m.prize || 0)}</div>
                    </div>
                </div>

                ${prizeBreakdownHTML}

                <div class="match-meta">
                    <div><div class="meta-k">Map</div><div class="meta-v">${safeMap}</div></div>
                    <div><div class="meta-k">Mode</div><div class="meta-v">${safeMode}</div></div>
                    <div><div class="meta-k">Slots</div><div class="meta-v">${filledCount}/${totalCount}</div></div>
                </div>

                <div class="slot-bar"><div class="slot-fill" style="width:${pct}%"></div></div>

                <div class="match-foot">
                    <div class="entry-txt">Entry: <strong>${entryLabel}</strong></div>
                    <div style="display:flex; align-items:center; gap:6px;">
                        ${idpBadgeHTML}
                        <button type="button" class="join-btn ${extraClass}" ${disabledAttr} onclick="openJoinSheet('${safeId}')">
                            ${btnText}
                        </button>
                    </div>
                </div>
            </div>
        </article>
    `;
}

function renderHomeMatches() {
    const box = document.getElementById("homeMatchList");
    if (!box) return;
    const openMatches = state.matches.filter(m => m.status !== "COMPLETED");
    if (!openMatches.length) {
        box.innerHTML = `<div class="info-card" style="color:var(--muted); font-size:13px;">No live or upcoming matches right now.</div>`;
        return;
    }
    box.innerHTML = openMatches.slice(0, 3).map(buildMatchCardHTML).join("");
}

function renderAllTournaments() {
    const box = document.getElementById("allMatchesList");
    if (!box) return;
    const list = state.matches.filter(m => {
        if ((m.status || "UPCOMING") !== state.activeStatus) return false;
        if (state.activeMode === "ALL") return true;
        if (state.activeMode === "FREE") return Number(m.entry) === 0;
        if (state.activeMode === "PAID") return Number(m.entry) > 0;
        return (m.mode || "").toUpperCase() === state.activeMode;
    });

    if (!list.length) {
        box.innerHTML = `<div class="info-card" style="color:var(--muted); font-size:13px;">No matches found in this filter.</div>`;
        return;
    }
    box.innerHTML = list.map(buildMatchCardHTML).join("");
}

function selectSeatBox(seatNum) {
    state.selectedSeat = Number(seatNum);
    const hiddenSelect = document.getElementById("seatSelect");
    if (hiddenSelect) hiddenSelect.value = String(seatNum);

    document.querySelectorAll("#seatBoxesContainer .seat-box").forEach(el => {
        el.classList.toggle("selected", Number(el.dataset.seat) === state.selectedSeat);
    });
}

function renderSeatBoxes(match) {
    const container = document.getElementById("seatBoxesContainer");
    const hiddenSelect = document.getElementById("seatSelect");
    const cfg = getSlotConfig(match);
    const taken = getBookedSeatsSet(match.id);

    const availableSeats = [];
    for (let s = 1; s <= cfg.total; s++) {
        if (!taken.has(s)) availableSeats.push(s);
    }

    if (hiddenSelect) {
        hiddenSelect.innerHTML = availableSeats
            .map(s => `<option value="${s}">Seat #${s}</option>`)
            .join("");
        hiddenSelect.value = availableSeats.length ? String(availableSeats[0]) : "";
    }

    state.selectedSeat = availableSeats.length ? availableSeats[0] : null;
    if (!container) return;

    if (cfg.mode === "DUO" || cfg.mode === "SQUAD") {
        const size = cfg.groupSize;
        const gridCls = size === 2 ? "team-2" : "team-4";
        let html = "";
        for (let g = 0; g < cfg.groups; g++) {
            const start = g * size + 1;
            const end = Math.min(cfg.total, (g + 1) * size);
            let boxes = "";
            for (let s = start; s <= end; s++) {
                const isBooked = taken.has(s);
                const isSel = !isBooked && s === state.selectedSeat;
                boxes += `
                    <button type="button"
                        class="seat-box ${isBooked ? "booked" : ""} ${isSel ? "selected" : ""}"
                        data-seat="${s}"
                        ${isBooked ? "disabled" : ""}
                        onclick="selectSeatBox(${s})">
                        ${isBooked ? `#${s} FULL` : `#${s}`}
                    </button>
                `;
            }
            html += `
                <div class="slot-team-card">
                    <div class="slot-team-title">${cfg.labelPrefix} ${g + 1}</div>
                    <div class="slot-grid ${gridCls}">${boxes}</div>
                </div>
            `;
        }
        container.innerHTML = html;
        return;
    }

    let boxes = "";
    for (let s = 1; s <= cfg.total; s++) {
        const isBooked = taken.has(s);
        const isSel = !isBooked && s === state.selectedSeat;
        boxes += `
            <button type="button"
                class="seat-box ${isBooked ? "booked" : ""} ${isSel ? "selected" : ""}"
                data-seat="${s}"
                ${isBooked ? "disabled" : ""}
                onclick="selectSeatBox(${s})">
                ${isBooked ? `#${s} FULL` : `#${s}`}
            </button>
        `;
    }
    container.innerHTML = `<div class="slot-grid">${boxes}</div>`;
}

function populateSeatDropdown(match) {
    renderSeatBoxes(match);
}

function openJoinSheet(matchId) {
    if (!state.user) {
        showToast("Please sign in first");
        return;
    }
    const m = state.matches.find(x => x.id === matchId);
    if (!m || m.status === "COMPLETED") return;

    const bookedSeats = getBookedSeatsSet(m.id);
    const totalCount = Number(m.total || 2);
    if (Math.max(Number(m.filled || 0), bookedSeats.size) >= totalCount) {
        showToast("All slots for this match are full");
        return;
    }

    state.selectedMatchId = matchId;
    const titleEl = document.getElementById("sheetMatchTitle");
    const subEl = document.getElementById("sheetMatchSub");
    const ignEl = document.getElementById("ignInput");
    const uidEl = document.getElementById("uidInput");
    const sheetEl = document.getElementById("joinSheet");

    if (titleEl) titleEl.textContent = m.title;
    if (subEl) subEl.textContent = `${m.mode} • Entry ${Number(m.entry) === 0 ? "FREE" : "₹" + m.entry} • Prize ₹${m.prize}`;
    renderSeatBoxes(m);
    if (ignEl) ignEl.value = state.playerIgn;
    if (uidEl) uidEl.value = state.playerUid;
    if (sheetEl) sheetEl.classList.add("open");
}

function closeSheet(id) {
    if (id === "depositSheet") {
        if (typeof _qrTimer !== "undefined") clearTimeout(_qrTimer);
        if (typeof _depCountdown !== "undefined") clearInterval(_depCountdown);
    }
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
}

function backdropClose(e, id) {
    if (e.target && e.target.id === id) closeSheet(id);
}

async function confirmJoinMatch() {
    if (!state.user) {
        showToast("Please sign in first");
        return;
    }
    const hiddenVal = Number(document.getElementById("seatSelect")?.value || 0);
    const seat = Number(state.selectedSeat || hiddenVal);
    const ign = (document.getElementById("ignInput")?.value || "").trim();
    const uid = (document.getElementById("uidInput")?.value || "").trim();

    if (!seat || !ign || !uid) {
        showToast("Please select a seat and enter IGN & UID");
        return;
    }

    const m = state.matches.find(x => x.id === state.selectedMatchId);
    if (!m) return;

    const takenSeats = getBookedSeatsSet(m.id);
    if (takenSeats.has(seat)) {
        showToast(`Seat #${seat} is already booked. Please choose another seat`);
        renderSeatBoxes(m);
        return;
    }

    const entryFee = Math.max(0, Number(m.entry || 0));
    const btn = document.getElementById("confirmJoinBtn");
    if (btn) btn.disabled = true;

    let walletDeducted = false;

    try {
        if (entryFee > 0) {
            const walletRef = db.ref(`users/${state.user.uid}/wallet`);
            const txResult = await walletRef.transaction(curr => {
                const currentBal = Number(curr || 0);
                if (currentBal < entryFee) return;
                return currentBal - entryFee;
            });

            if (!txResult.committed) {
                showToast(`Insufficient wallet balance (Entry ₹${entryFee})`);
                return;
            }
            walletDeducted = true;
        }

        const bookingKey = db.ref(`bookings/${m.id}`).push().key;
        const bookingData = {
            id: bookingKey,
            uid: state.user.uid,
            email: state.user.email || "",
            matchId: m.id,
            seat,
            ign,
            uidGame: uid,
            entryPaid: entryFee,
            joinedAt: Date.now()
        };

        await db.ref(`bookings/${m.id}/${bookingKey}`).set(bookingData);
        await db.ref(`joinedMatches/${state.user.uid}/${bookingKey}`).set(bookingData);
        await db.ref(`users/${state.user.uid}`).update({
            defaultIgn: ign,
            defaultUid: uid
        });

        if (entryFee > 0) {
            const txRef = db.ref(`walletTransactions/${state.user.uid}`).push();
            await txRef.set({
                id: txRef.key,
                type: "ENTRY_FEE",
                matchId: m.id,
                title: m.title || "Match Entry",
                amount: -entryFee,
                createdAt: Date.now()
            });
        }

        await db.ref(`matches/${m.id}/filled`).transaction(curr => {
            const currentFilled = Number(curr || 0);
            return currentFilled + 1;
        });

        closeSheet("joinSheet");
        showToast(entryFee > 0
            ? `₹${entryFee} deducted • Seat #${seat} booked`
            : `Seat #${seat} booked (FREE)`);
        switchView("matches");
    } catch (err) {
        if (walletDeducted && entryFee > 0) {
            await db.ref(`users/${state.user.uid}/wallet`).transaction(curr => Number(curr || 0) + entryFee).catch(() => {});
        }
        showToast("Booking failed: " + (err.message || err));
    } finally {
        if (btn) btn.disabled = false;
    }
}

function renderJoined() {
    const box = document.getElementById("joinedMatchesContainer");
    if (!box) return;
    const myJoinedEntries = Object.values(state.joinedMap || {})
        .sort((a, b) => (b.joinedAt || 0) - (a.joinedAt || 0));

    if (!myJoinedEntries.length) {
        box.innerHTML = `<div class="info-card" style="color:var(--muted); font-size:13px;">You have not booked any match slots yet. Room ID &amp; Password will appear here after joining.</div>`;
        return;
    }

    const matchById = {};
    state.matches.forEach(m => { matchById[m.id] = m; });
    const renderedMatchIds = new Set();

    box.innerHTML = myJoinedEntries.map(j => {
        const liveMatch = matchById[j.matchId] || {};
        const title = escapeHtml(liveMatch.title || j.matchId);
        const mode = escapeHtml(liveMatch.mode || "SOLO");
        const time = escapeHtml(liveMatch.time || "Scheduled");
        const roomId = escapeHtml(isValidRoomValue(liveMatch.roomId) ? liveMatch.roomId : "Not Released Yet");
        const roomPass = escapeHtml(isValidRoomValue(liveMatch.roomPass) ? liveMatch.roomPass : "Not Released Yet");
        const idpReady = hasRoomIdp(liveMatch);
        const safeMatchId = escapeHtml(j.matchId);
        const cardIdAttr = renderedMatchIds.has(j.matchId) ? "" : `id="joined-card-${safeMatchId}"`;
        renderedMatchIds.add(j.matchId);
        const idpBtn = `<button type="button" class="idp-badge ${idpReady ? "idp-ready" : "idp-waiting"}" onclick="jumpToIdp('${safeMatchId}')">IDP</button>`;

        return `
            <div class="match-card" ${cardIdAttr}>
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                    <span class="mode-pill">${mode} • SEAT #${escapeHtml(j.seat || "-")}</span>
                    ${idpBtn}
                </div>
                <div class="match-name">${title}</div>
                <div class="match-time" style="margin-bottom:10px;">
                    IGN: <strong>${escapeHtml(j.ign)}</strong> • FF UID: <strong>${escapeHtml(j.uidGame)}</strong>
                </div>
                <div class="match-meta" style="margin-bottom:0;">
                    <div><div class="meta-k">Room ID</div><div class="meta-v">${roomId}</div></div>
                    <div><div class="meta-k">Password</div><div class="meta-v">${roomPass}</div></div>
                    <div><div class="meta-k">Match Time</div><div class="meta-v">${time}</div></div>
                </div>
            </div>
        `;
    }).join("");
}

function renderDepositHistory() {
    const box = document.getElementById("depositHistoryList");
    if (!box) return;

    const activeFilter = (window._histFilter && window._histFilter.deposit) || "ALL";
    const list = state.myDeposits.filter(d => matchesHistoryFilter(d.status, activeFilter));

    if (!list.length) {
        box.innerHTML = `<div class="info-card" style="color:var(--muted); font-size:13px;">No ${activeFilter === "ALL" ? "" : escapeHtml(activeFilter.toLowerCase()) + " "}deposit requests found.</div>`;
        return;
    }

    box.innerHTML = list.map(d => {
        const status = String(d.status || "PENDING").toUpperCase();
        const badgeClass =
            status === "APPROVED" || status === "COMPLETED" || status === "SUCCESS" ? "approved" :
            status === "REJECTED" || status === "FAILED" ? "rejected" : "pending";
        const orderNo = String(d.orderNo || d.id || "-");
        const safeOrderNo = escapeHtml(orderNo);
        const timeStr = d.createdAt
            ? new Date(d.createdAt).toLocaleString("en-IN", { hour12: true })
            : "-";
        const remark = String(d.remark || d.adminNote || "").trim();

        return `
            <div class="tx-card-v2">
                <div class="tx-card-head">
                    <span class="tx-type-badge deposit">Deposit</span>
                    <span class="dep-status-badge ${badgeClass}">${escapeHtml(status)}</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Amount</span>
                    <span class="tx-row-v gold">+₹${Number(d.amount || 0)}</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Channel</span>
                    <span class="tx-row-v">UPI Pay</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">UTR</span>
                    <span class="tx-row-v">${escapeHtml(d.utr || "-")}</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Order No</span>
                    <button type="button" class="tx-copy-inline" onclick="copyOrderNo('${safeOrderNo}')">
                        <span>${safeOrderNo}</span>
                        <span>Copy</span>
                    </button>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Time</span>
                    <span class="tx-row-v">${escapeHtml(timeStr)}</span>
                </div>
                ${remark ? `<div class="tx-row-kv"><span class="tx-row-k">Remarks</span><span class="tx-row-v">${escapeHtml(remark)}</span></div>` : ""}
            </div>
        `;
    }).join("");
}

function renderWithdrawHistory() {
    const box = document.getElementById("withdrawHistoryList");
    if (!box) return;

    const activeFilter = (window._histFilter && window._histFilter.withdraw) || "ALL";
    const list = state.myWithdrawals.filter(w => matchesHistoryFilter(w.status, activeFilter));

    if (!list.length) {
        box.innerHTML = `<div class="info-card" style="color:var(--muted); font-size:13px;">No ${activeFilter === "ALL" ? "" : escapeHtml(activeFilter.toLowerCase()) + " "}withdrawal requests found.</div>`;
        return;
    }

    const now = Date.now();

    box.innerHTML = list.map(w => {
        const status = String(w.status || "PENDING").toUpperCase();
        const isPending = status === "PENDING" || status === "PROCESSING";
        const badgeClass =
            status === "PAID" || status === "APPROVED" || status === "COMPLETED" ? "approved" :
            status === "REJECTED" || status === "FAILED" ? "rejected" : "pending";
        const orderNo = String(w.orderNo || w.id || "-");
        const safeOrderNo = escapeHtml(orderNo);
        const safeId = escapeHtml(w.id || "");
        const timeStr = w.createdAt
            ? new Date(w.createdAt).toLocaleString("en-IN", { hour12: true })
            : "-";
        const remark = String(w.remark || w.adminNote || "").trim();

        let urgeHtml = "";
        if (isPending && w.id) {
            const localUrge = Number(localStorage.getItem(`ra_urge_${w.id}`) || 0);
            const lastUrge = Math.max(Number(w.urgedAt || 0), localUrge);
            const inCooldown = lastUrge > 0 && (now - lastUrge) < URGE_COOLDOWN_MS;
            const remMin = inCooldown ? Math.ceil((URGE_COOLDOWN_MS - (now - lastUrge)) / 60000) : 0;
            urgeHtml = `
                <button type="button" class="tx-urge-btn" ${inCooldown ? "disabled" : ""} onclick="urgeWithdrawalOrder('${safeId}', this)">
                    ${inCooldown ? `Urged (${remMin}m left)` : "Urge Order"}
                </button>
            `;
        }

        return `
            <div class="tx-card-v2">
                <div class="tx-card-head">
                    <span class="tx-type-badge withdraw">Withdraw</span>
                    <span class="dep-status-badge ${badgeClass}">${escapeHtml(status)}</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Amount</span>
                    <span class="tx-row-v gold">-₹${Number(w.amount || 0)}</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Method</span>
                    <span class="tx-row-v">UPI</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">UPI ID</span>
                    <span class="tx-row-v">${escapeHtml(w.upi || "-")}</span>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Order No</span>
                    <button type="button" class="tx-copy-inline" onclick="copyOrderNo('${safeOrderNo}')">
                        <span>${safeOrderNo}</span>
                        <span>Copy</span>
                    </button>
                </div>
                <div class="tx-row-kv">
                    <span class="tx-row-k">Time</span>
                    <span class="tx-row-v">${escapeHtml(timeStr)}</span>
                </div>
                ${remark ? `<div class="tx-row-kv"><span class="tx-row-k">Remarks</span><span class="tx-row-v">${escapeHtml(remark)}</span></div>` : ""}
                ${urgeHtml}
            </div>
        `;
    }).join("");
}

async function submitDepositRequest() {
    if (!state.user) {
        showToast("Please sign in first");
        return;
    }
    const rawAmt = (document.getElementById("depAmount")?.value || "").trim();
    if (handleSecretDepositRoute(rawAmt)) return;

    const amt = Number(rawAmt);
    const utr = (document.getElementById("depUtr")?.value || "").trim();
    const qrVisible = document.getElementById("depStepQr")?.classList.contains("active");

    if (!amt || amt < 10) {
        showToast("Minimum deposit amount is ₹10");
        return;
    }
    if (!qrVisible) {
        showToast("Please tap Confirm to generate the QR code first");
        return;
    }
    if (!utr || utr.length < 6) {
        showToast("Please enter a valid UPI UTR / reference number");
        return;
    }

    const activeUpi = (state.upiConfig && state.upiConfig.upiId) || "fbnanbspt@ptyes";
    const reqRef = db.ref("depositRequests").push();
    const now = Date.now();
    await reqRef.set({
        id: reqRef.key,
        orderNo: `RC${now}`,
        uid: state.user.uid,
        name: state.user.displayName || "Player",
        channel: "UPI_PAY",
        amount: amt,
        upiId: activeUpi,
        utr,
        status: "PENDING",
        createdAt: now
    });
    const amtEl = document.getElementById("depAmount");
    const utrEl = document.getElementById("depUtr");
    if (amtEl) amtEl.value = "";
    if (utrEl) utrEl.value = "";
    closeSheet("depositSheet");
    showToast("Deposit UTR request sent to admin");
}

function logoutUser() {
    const uid = (state.user && state.user.uid) || (auth.currentUser && auth.currentUser.uid);
    _listenersStartedForUid = null;
    return auth.signOut().then(() => {
        if (uid) {
            try { localStorage.removeItem(`ra_cache_${uid}`); } catch (_) {}
        }
        try { sessionStorage.clear(); } catch (_) {}
        window.location.replace("index.html?switchAccount=1");
    });
}

function startRealtimeListeners(user) {
    state.user = user;
    const cachedBal = loadCachedWalletBalance(user.uid);
    if (cachedBal !== null) {
        state.wallet = cachedBal;
        syncWalletUI();
    }

    if (_listenersStartedForUid === user.uid) return;
    _listenersStartedForUid = user.uid;

    db.ref(`users/${user.uid}`).on("value", snap => {
        const uData = snap.val() || {};
        state.wallet = Number(uData.wallet || 0);
        state.playerIgn = uData.defaultIgn || "";
        state.playerUid = uData.defaultUid || "";
        state.withdrawPinHash = String(uData.withdrawPinHash || "");
        updatePinStatusUI(Boolean(state.withdrawPinHash));
        const ignEl = document.getElementById("profIgn");
        const uidEl = document.getElementById("profUid");
        if (ignEl) ignEl.textContent = state.playerIgn || "Not Set";
        if (uidEl) uidEl.textContent = state.playerUid || "Not Set";
        syncWalletUI();
    });

    db.ref("settings/appDownload").on("value", snap => {
        const dl = snap.val();
        if (dl && typeof dl === "object") {
            state.appDownload = {
                ...DEFAULT_APP_DOWNLOAD,
                ...dl,
                url: String(dl.url || DEFAULT_APP_DOWNLOAD.url).trim()
            };
            applyAppDownloadUI();
        }
    });

    db.ref("settings/appRating").on("value", snap => {
        const r = snap.val();
        state.appRating = normalizeRatingConfig(r || DEFAULT_APP_RATING);
        applyAppRatingUI();
    });

    db.ref(`appRatings/${user.uid}`).on("value", snap => {
        const val = snap.val();
        if (val && typeof val === "object") {
            state.userRatingStars = Number(val.stars || 0) || null;
        }
    });

    db.ref("settings/upiConfig").on("value", snap => {
        const cfg = snap.val();
        if (cfg && cfg.upiId) {
            state.upiConfig = {
                upiId: cfg.upiId,
                payeeName: cfg.payeeName || "Royal Arena",
                note: cfg.note || "Wallet Deposit"
            };
            const upiText = document.getElementById("qrUpiText");
            if (upiText) upiText.textContent = state.upiConfig.upiId;
        }
    });

    db.ref("settings/socialLinks").on("value", snap => {
        const links = snap.val();
        if (links) {
            state.socialLinks = {
                instagram: links.instagram || "https://instagram.com",
                whatsapp: links.whatsapp || "https://whatsapp.com",
                youtube: links.youtube || "https://youtube.com"
            };
            applySocialLinks();
        }
    });

    db.ref("depositRequests")
        .orderByChild("uid")
        .equalTo(user.uid)
        .on("value", snap => {
            const val = snap.val() || {};
            state.myDeposits = Object.keys(val)
                .map(key => ({ id: key, ...val[key] }))
                .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            renderDepositHistory();
        }, () => {
            db.ref("depositRequests").on("value", snap => {
                const val = snap.val() || {};
                state.myDeposits = Object.keys(val)
                    .map(key => ({ id: key, ...val[key] }))
                    .filter(item => item.uid === user.uid)
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                renderDepositHistory();
            });
        });

    db.ref("withdrawalRequests")
        .orderByChild("uid")
        .equalTo(user.uid)
        .on("value", snap => {
            const val = snap.val() || {};
            state.myWithdrawals = Object.keys(val)
                .map(key => ({ id: key, ...val[key] }))
                .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            renderWithdrawHistory();
        }, () => {
            db.ref("withdrawalRequests").on("value", snap => {
                const val = snap.val() || {};
                state.myWithdrawals = Object.keys(val)
                    .map(key => ({ id: key, ...val[key] }))
                    .filter(item => item.uid === user.uid)
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                renderWithdrawHistory();
            });
        });

    db.ref("bookings").on("value", snap => {
        state.bookingsByMatch = snap.val() || {};
        renderHomeMatches();
        renderAllTournaments();
    });

    db.ref("matches").on("value", snap => {
        const val = snap.val() || {};
        state.matches = Object.keys(val).map(key => ({ id: key, ...val[key] })).reverse();
        renderHomeMatches();
        renderAllTournaments();
        renderJoined();
    });

    db.ref(`joinedMatches/${user.uid}`).on("value", snap => {
        state.joinedMap = snap.val() || {};
        renderHomeMatches();
        renderAllTournaments();
        renderJoined();
    });
}

/* Banner Slider */
(function initBannerSlider() {
    const slider = document.getElementById('bannerSlider');
    const track = document.getElementById('bannerTrack');
    const dotsWrap = document.getElementById('bannerDots');
    const timerFill = document.getElementById('bannerTimerFill');
    if (!slider || !track) return;

    const slides = Array.from(track.querySelectorAll('.banner-slide'));
    const total = slides.length;
    const SLIDE_DURATION = 5000;
    let currentIndex = 0, autoTimer = null, progressTimer = null, progressStart = 0;

    if (dotsWrap) {
        dotsWrap.innerHTML = '';
        slides.forEach((_, i) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'banner-dot' + (i === 0 ? ' active' : '');
            dot.addEventListener('click', () => { goToSlide(i); restartAuto(); });
            dotsWrap.appendChild(dot);
        });
    }
    const dots = dotsWrap ? Array.from(dotsWrap.querySelectorAll('.banner-dot')) : [];

    function updateTrackPosition() {
        track.style.transform = `translateX(${-(currentIndex * slider.clientWidth)}px)`;
    }

    function updateDots() {
        dots.forEach((d, i) => d.classList.toggle('active', i === currentIndex));
    }

    function goToSlide(index) {
        currentIndex = (index + total) % total;
        updateTrackPosition();
        updateDots();
        resetProgressBar();
    }

    function startAuto() {
        clearTimeout(autoTimer);
        autoTimer = setTimeout(() => { goToSlide(currentIndex + 1); startAuto(); }, SLIDE_DURATION);
    }

    function restartAuto() {
        clearTimeout(autoTimer);
        startAuto();
        resetProgressBar();
    }

    function resetProgressBar() {
        if (!timerFill) return;
        clearInterval(progressTimer);
        progressStart = Date.now();
        timerFill.style.width = '0%';
        progressTimer = setInterval(() => {
            const pct = Math.min(100, ((Date.now() - progressStart) / SLIDE_DURATION) * 100);
            timerFill.style.width = pct + '%';
            if (pct >= 100) clearInterval(progressTimer);
        }, 50);
    }

    window.addEventListener('resize', updateTrackPosition);
    updateTrackPosition();
    updateDots();
    startAuto();
    resetProgressBar();
})();

applyAppDownloadUI();
applyAppRatingUI();
renderAllCanvases();
syncAlertUI();
syncWalletUI();

auth.onAuthStateChanged(user => {
    if (!user) {
        _listenersStartedForUid = null;
        window.location.href = "index.html";
        return;
    }
    startRealtimeListeners(user);
});
