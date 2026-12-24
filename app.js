// ==========================================
// BLOOD BRIDGE — PRODUCTION APP.JS
// Supabase Auth + Postgres + Realtime + Haversine + PWA
// ==========================================

'use strict';

const bb = window.BloodBridgeService;

// ==========================================
// 1. STATE & FALLBACK SEED DATA
// ==========================================
const BASE_TICKER_MESSAGES = [
    "🚨 Critical need for O- and B+ blood at AIIMS Delhi • Donate today & unlock your Free Blood Assurance Pass!",
    "🏥 Apollo Bangalore urgently needs AB- donors — only 2 units remain. Helpline: 1800-123-4567",
    "❤️ 3 patients at Safdarjung require O+ blood. Walk-in donations accepted 7AM–9PM daily.",
    "📢 Blood donation camp at Connaught Place, Delhi — check Camps Map for live locations!",
    "🎉 Blood Bridge connects voluntary donors with hospitals in real time."
];

let liveTickerMessages = [...BASE_TICKER_MESSAGES];

// Offline/guest fallback inventory (individual donor phones are NEVER included in public listings)
const defaultInventory = [
    { id: "seed-1",  name: "AIIMS Central Blood Bank",           bloodGroup: "O-",  city: "Delhi",     units: 6,  lat: 28.5672, lng: 77.2100, type: "Blood Bank", contact: "+91 11-2658-8500", lastUpdated: "2 mins ago",  verified: true },
    { id: "seed-2",  name: "Apollo Hospital Blood Centre",       bloodGroup: "A+",  city: "Delhi",     units: 14, lat: 28.5318, lng: 77.2836, type: "Hospital",   contact: "+91 11-7179-1090", lastUpdated: "5 mins ago",  verified: true },
    { id: "seed-3",  name: "Red Cross Blood Bank Delhi",         bloodGroup: "O+",  city: "Delhi",     units: 18, lat: 28.6227, lng: 77.2121, type: "Blood Bank", contact: "+91 11-2371-6424", lastUpdated: "1 min ago",   verified: true },
    { id: "seed-4",  name: "Max Hospital Blood Repository",      bloodGroup: "AB-", city: "Delhi",     units: 3,  lat: 28.5275, lng: 77.2125, type: "Hospital",   contact: "+91 11-2651-5050", lastUpdated: "8 mins ago",  verified: true },
    { id: "seed-5",  name: "Safdarjung Hospital Blood Bank",     bloodGroup: "B+",  city: "Delhi",     units: 10, lat: 28.5681, lng: 77.2055, type: "Blood Bank", contact: "+91 11-2673-0000", lastUpdated: "3 mins ago",  verified: true },
    { id: "seed-6",  name: "Lilavati Hospital Blood Bank",       bloodGroup: "A+",  city: "Mumbai",    units: 11, lat: 19.0510, lng: 72.8290, type: "Hospital",   contact: "+91 22-2675-1000", lastUpdated: "3 mins ago",  verified: true },
    { id: "seed-7",  name: "KEM Hospital Blood Bank",            bloodGroup: "O+",  city: "Mumbai",    units: 20, lat: 19.0023, lng: 72.8421, type: "Blood Bank", contact: "+91 22-2410-7000", lastUpdated: "Just now",    verified: true },
    { id: "seed-8",  name: "Tata Memorial Blood Centre",         bloodGroup: "AB+", city: "Mumbai",    units: 7,  lat: 19.0049, lng: 72.8435, type: "Hospital",   contact: "+91 22-2417-7000", lastUpdated: "10 mins ago", verified: true },
    { id: "seed-9",  name: "Fortis Blood Repository Bangalore",  bloodGroup: "AB+", city: "Bangalore", units: 9,  lat: 12.9873, lng: 77.5950, type: "Blood Bank", contact: "+91 80-6621-4444", lastUpdated: "10 mins ago", verified: true },
    { id: "seed-10", name: "Manipal Hospital Blood Centre",      bloodGroup: "B-",  city: "Bangalore", units: 4,  lat: 12.9584, lng: 77.6486, type: "Hospital",   contact: "+91 80-2502-4444", lastUpdated: "20 mins ago", verified: true },
    { id: "seed-11", name: "Victoria Hospital Blood Bank",       bloodGroup: "O-",  city: "Bangalore", units: 5,  lat: 12.9635, lng: 77.5738, type: "Blood Bank", contact: "+91 80-2670-1150", lastUpdated: "7 mins ago",  verified: true },
    { id: "seed-12", name: "Aarav Sharma (Verified Donor)",      bloodGroup: "B+",  city: "Mumbai",    units: 1,  lat: 19.1136, lng: 72.8697, type: "Donor",      contact: null,               lastUpdated: "Just now",    verified: true },
    { id: "seed-13", name: "Priya Verma (Verified Donor)",       bloodGroup: "A-",  city: "Pune",      units: 1,  lat: 18.5074, lng: 73.8077, type: "Donor",      contact: null,               lastUpdated: "15 mins ago", verified: true },
    { id: "seed-14", name: "Ruby Hall Clinic Blood Bank",        bloodGroup: "O+",  city: "Pune",      units: 15, lat: 18.5335, lng: 73.8774, type: "Hospital",   contact: "+91 20-6645-5000", lastUpdated: "6 mins ago",  verified: true },
    { id: "seed-15", name: "Apollo Hospitals Blood Bank Chennai",bloodGroup: "O-",  city: "Chennai",   units: 8,  lat: 13.0631, lng: 80.2516, type: "Hospital",   contact: "+91 44-2829-0200", lastUpdated: "9 mins ago",  verified: true },
    { id: "seed-16", name: "SMS Hospital Blood Bank",            bloodGroup: "O-",  city: "Jaipur",    units: 7,  lat: 26.9061, lng: 75.8154, type: "Blood Bank", contact: "+91 141-2601-234", lastUpdated: "12 mins ago", verified: true },
    { id: "seed-17", name: "NIMS Blood Bank Hyderabad",          bloodGroup: "A+",  city: "Hyderabad", units: 16, lat: 17.4229, lng: 78.4517, type: "Blood Bank", contact: "+91 40-2345-6789", lastUpdated: "4 mins ago",  verified: true },
    { id: "seed-18", name: "SSKM Blood Bank Kolkata",            bloodGroup: "O+",  city: "Kolkata",   units: 25, lat: 22.5393, lng: 88.3426, type: "Blood Bank", contact: "+91 33-2223-9532", lastUpdated: "6 mins ago",  verified: true },
    { id: "seed-19", name: "MMG District Hospital Blood Bank",   bloodGroup: "O+",  city: "Ghaziabad", units: 14, lat: 28.6692, lng: 77.4342, type: "Blood Bank", contact: "+91 120-282-6161", lastUpdated: "5 mins ago",  verified: true },
    { id: "seed-20", name: "Yashoda Super Speciality Blood Bank",bloodGroup: "B+",  city: "Ghaziabad", units: 11, lat: 28.6448, lng: 77.3210, type: "Blood Bank", contact: "+91 120-411-5000", lastUpdated: "Just now",    verified: true },
    { id: "seed-21", name: "Rahul Verma (Verified Donor)",       bloodGroup: "B-",  city: "Ghaziabad", units: 1,  lat: 28.6415, lng: 77.3714, type: "Donor",      contact: null,               lastUpdated: "Just now",    verified: true }
];

// App State (DB is source of truth when signed in; localStorage is guest/offline draft fallback)
let bloodInventory   = [...defaultInventory];
let userVouchers     = loadGuestJson("bb_guest_vouchers", []);
let currentPage      = 1;
const itemsPerPage   = 6;
let currentResults   = [];
let darkMode         = localStorage.getItem("bb_dark") === "true";
let currentWalletTab = "active";
let revealedContacts = new Map(); // inventoryId -> revealed phone string (current session only)
let tickerIndex      = 0;

function loadGuestJson(key, fallback) {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || "null");
        return parsed ?? fallback;
    } catch (e) {
        return fallback;
    }
}

function persist(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { /* quota exceeded */ }
}

// ==========================================
// 2. UTILITY FUNCTIONS
// ==========================================
function generateGuestVoucherCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "BB-GUEST-";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
}

function debounce(fn, delay) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

function getExpiryDate() {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 2);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
    return /^[0-9+\s\-()]{10,16}$/.test(phone);
}

function animateCounter(el, target, suffix = "") {
    if (!el) return;
    if (el._counterTimer) {
        clearInterval(el._counterTimer);
        el._counterTimer = null;
    }
    const cleanTarget = Math.max(0, Number(target) || 0);
    if (cleanTarget === 0) {
        el.textContent = "0" + suffix;
        return;
    }
    let current = 0;
    const duration = 1200;
    const step = cleanTarget / (duration / 16);
    el._counterTimer = setInterval(() => {
        current = Math.min(current + step, cleanTarget);
        el.textContent = Math.floor(current).toLocaleString("en-IN") + (current >= cleanTarget ? suffix : "");
        if (current >= cleanTarget) {
            clearInterval(el._counterTimer);
            el._counterTimer = null;
        }
    }, 16);
}

// ==========================================
// 3. XSS-SAFE TOAST NOTIFICATIONS
// ==========================================
function showToast(message, type = "info", duration = 4000) {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;

    const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
    const iconSpan = document.createElement("span");
    iconSpan.className = "toast-icon";
    iconSpan.textContent = icons[type] || "ℹ️";

    const msgSpan = document.createElement("span");
    msgSpan.textContent = String(message);

    const closeBtn = document.createElement("button");
    closeBtn.className = "toast-close";
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", () => toast.remove());

    toast.append(iconSpan, msgSpan, closeBtn);
    container.appendChild(toast);

    setTimeout(() => toast.classList.add("toast-show"), 10);
    setTimeout(() => {
        toast.classList.remove("toast-show");
        setTimeout(() => toast.remove(), 400);
    }, duration);
}

// ==========================================
// 4. MODAL MANAGEMENT
// ==========================================
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add("active");
    document.body.style.overflow = "hidden";
    modal.querySelector(".close-modal")?.focus();
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("active");
    document.body.style.overflow = "";
}

function closeAllModals() {
    document.querySelectorAll(".modal-overlay.active").forEach(m => m.classList.remove("active"));
    document.body.style.overflow = "";
}

document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
});

document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal(overlay.id);
    });
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllModals();
});

// ==========================================
// 5. LOADING SCREEN & BOOTSTRAP
// ==========================================
window.addEventListener("load", () => {
    initApp();
});

bb.registerServiceWorkerSafe();

// ==========================================
// 6. EMERGENCY TICKER & CRITICAL ALERTS
// ==========================================
function initTicker() {
    const tickerEl = document.getElementById("tickerText");
    if (!tickerEl) return;
    tickerEl.textContent = liveTickerMessages[0];
    setInterval(() => {
        if (!liveTickerMessages.length) return;
        tickerIndex = (tickerIndex + 1) % liveTickerMessages.length;
        tickerEl.style.opacity = "0";
        setTimeout(() => {
            tickerEl.textContent = liveTickerMessages[tickerIndex];
            tickerEl.style.opacity = "1";
        }, 350);
    }, 5500);
}

function pushAlertToBanner(alertRow, announceToast = false) {
    if (!alertRow) return;
    const msg = `🚨 ${String(alertRow.urgency || "URGENT").toUpperCase()}: ${alertRow.units_needed || 1} unit(s) of ${alertRow.blood_group} needed at ${alertRow.hospital_name}${alertRow.city ? ` (${alertRow.city})` : ""}`;
    if (!liveTickerMessages.includes(msg)) {
        liveTickerMessages.unshift(msg);
        if (liveTickerMessages.length > 10) liveTickerMessages.pop();
    }
    const tickerEl = document.getElementById("tickerText");
    if (tickerEl) tickerEl.textContent = msg;

    const urgencyBanner = document.getElementById("urgencyBanner");
    if (urgencyBanner && alertRow.urgency === "critical") {
        const inner = urgencyBanner.querySelector(".urgency-inner");
        if (inner) {
            inner.innerHTML = `
                <span class="urgency-icon">⚠️</span>
                <strong>Critical shortage of ${bb.escapeHtml(alertRow.blood_group)} blood</strong> at ${bb.escapeHtml(alertRow.hospital_name)}${alertRow.city ? ` (${bb.escapeHtml(alertRow.city)})` : ""}.
                <span class="urgency-sub">${bb.escapeHtml(alertRow.units_needed || 1)} unit(s) requested — respond or forward to a donor now.</span>
                <button class="urgency-cta" id="urgencyDonateBtn">Donate Now</button>
            `;
            document.getElementById("urgencyDonateBtn")?.addEventListener("click", () => {
                showDonateStep(1);
                openModal("donateModal");
            });
        }
    }

    if (announceToast) {
        showToast(msg, "warning", 6500);
    }
}

document.getElementById("closeTickerBtn")?.addEventListener("click", () => {
    const ticker = document.getElementById("emergencyTicker");
    if (!ticker) return;
    ticker.style.maxHeight = "0";
    ticker.style.opacity = "0";
    setTimeout(() => ticker.remove(), 400);
});

// ==========================================
// 7. NAVBAR — SCROLL EFFECTS & ACTIVE LINK
// ==========================================
const header = document.getElementById("mainHeader");

window.addEventListener("scroll", debounce(() => {
    header?.classList.toggle("scrolled", window.scrollY > 60);
    document.getElementById("backToTop")?.classList.toggle("visible", window.scrollY > 400);

    const sections = document.querySelectorAll("section[id]");
    let current = "";
    sections.forEach(sec => {
        if (window.scrollY >= sec.offsetTop - 100) current = sec.id;
    });
    document.querySelectorAll(".nav-link").forEach(link => {
        const href = link.getAttribute("href");
        if (href && href.startsWith("#")) {
            link.classList.toggle("active", href === `#${current}`);
        }
    });
}, 100));

const hamburgerBtn = document.getElementById("hamburgerBtn");
const navLinks = document.getElementById("navLinks");
hamburgerBtn?.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    hamburgerBtn.setAttribute("aria-expanded", String(open));
    hamburgerBtn.classList.toggle("open", open);
});

navLinks?.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        hamburgerBtn?.setAttribute("aria-expanded", "false");
        hamburgerBtn?.classList.remove("open");
    });
});

document.getElementById("backToTop")?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
});

// ==========================================
// 8. DARK MODE
// ==========================================
function applyDarkMode(enabled) {
    document.body.classList.toggle("dark-mode", enabled);
    const btn = document.getElementById("darkModeToggle");
    if (btn) btn.textContent = enabled ? "☀️" : "🌙";
    localStorage.setItem("bb_dark", String(enabled));
}

document.getElementById("darkModeToggle")?.addEventListener("click", () => {
    darkMode = !darkMode;
    applyDarkMode(darkMode);
});

// ==========================================
// 9. HERO COUNTER ANIMATIONS
// ==========================================
function initCounters() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                const target = parseInt(el.dataset.target, 10) || 0;
                animateCounter(el, target, "");
                observer.unobserve(el);
            }
        });
    }, { threshold: 0.4 });

    document.querySelectorAll(".count-up, .stat-num").forEach(el => observer.observe(el));
}

document.getElementById("urgencyDonateBtn")?.addEventListener("click", () => {
    showDonateStep(1);
    openModal("donateModal");
});

// ==========================================
// 10. BLOOD SEARCH, HAVERSINE & SAFE RENDERING
// ==========================================
function refreshInventoryDistances() {
    bloodInventory = bloodInventory.map(item => {
        const dist = bb.computeItemDistance(item);
        return {
            ...item,
            distanceKm: dist.km,
            distance: bb.getUserCoords() ? dist.label : (item.distance || dist.label)
        };
    });
}

function renderInventory(list) {
    const sortBar = document.getElementById("sortBar");
    currentResults = list;
    currentPage = 1;
    if (sortBar) sortBar.style.display = list.length > 0 ? "flex" : "none";

    const countEl = document.getElementById("resultCount");
    if (countEl) countEl.textContent = `Showing ${list.length} result${list.length !== 1 ? "s" : ""}`;

    renderPage();
    renderPagination();
}

function renderPage() {
    const container = document.getElementById("searchResults");
    if (!container) return;

    const start = (currentPage - 1) * itemsPerPage;
    const pageItems = currentResults.slice(start, start + itemsPerPage);
    container.innerHTML = "";

    if (currentResults.length === 0) {
        const emptyDiv = document.createElement("div");
        emptyDiv.className = "no-results";
        emptyDiv.innerHTML = `
            <div class="no-results-icon">🔍</div>
            <h3>No matching blood units found</h3>
            <p>Try broadening your search or submit an urgent blood request.</p>
            <button class="primary-btn" data-action="open-request">Request Emergency Blood</button>
        `;
        container.appendChild(emptyDiv);
        return;
    }

    pageItems.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "blood-result-card animate-fade-up";
        card.style.animationDelay = `${index * 0.06}s`;

        const unitsNum = Number(item.units) || 0;
        const urgencyClass = unitsNum <= 2 ? "unit-critical" : unitsNum <= 5 ? "unit-low" : "unit-ok";
        const urgencyLabel = unitsNum <= 2 ? "⚠️ Critically Low" : unitsNum <= 5 ? "⚡ Low Stock" : "✅ Available";
        const unitsBgClass = unitsNum <= 2 ? "units-badge-critical" : unitsNum <= 5 ? "units-badge-low" : "units-badge-ok";
        const typeIcon = item.type === "Blood Bank" ? "🏦" : item.type === "Hospital" ? "🏥" : "🩸";

        const revealedPhone = revealedContacts.get(String(item.id));
        const isDonor = item.type === "Donor";
        let contactDisplay = "Contact on request";
        let safeTelHref = "";

        if (revealedPhone) {
            contactDisplay = revealedPhone;
            safeTelHref = bb.sanitizeTel(revealedPhone);
        } else if (!isDonor && item.contact) {
            contactDisplay = item.contact;
            safeTelHref = bb.sanitizeTel(item.contact);
        } else if (isDonor) {
            contactDisplay = "🔒 Match request to reveal";
        }

        const verifiedBadge = !item.ownerId
            ? `Sample Directory (${bb.escapeHtml(item.type)})`
            : (item.verified ? `Live Verified ${bb.escapeHtml(item.type)}` : `Pending verification`);

        const contactActionHtml = safeTelHref
            ? `<a href="tel:${bb.escapeHtml(safeTelHref)}" class="call-btn" title="Call">📞 Call</a>`
            : `<button type="button" class="call-btn reveal-contact-btn" data-action="reveal-contact" data-id="${bb.escapeHtml(item.id)}">🔓 Reveal</button>`;

        const isOwnListing = Boolean(item.ownerId && bb.getUser()?.id === item.ownerId);
        const ownerRemoveHtml = isOwnListing
            ? `<button type="button" class="reset-btn" data-action="remove-own-listing" data-id="${bb.escapeHtml(item.id)}" title="Remove your listing">🗑️</button>`
            : "";

        card.innerHTML = `
            <div class="rc-top-bar">
                <span class="blood-badge">${bb.escapeHtml(item.bloodGroup)}</span>
                <span class="units-badge ${unitsBgClass}">
                    <span class="units-num">${bb.escapeHtml(unitsNum)}</span>
                    <span class="units-label">Unit${unitsNum !== 1 ? "s" : ""}</span>
                </span>
                <span class="urgency-mini ${urgencyClass}">${urgencyLabel}</span>
            </div>

            <div class="rc-body">
                <div class="rc-name-row">
                    <span class="rc-type-icon">${typeIcon}</span>
                    <h4 class="rc-name">${bb.escapeHtml(item.name)}</h4>
                </div>
                <div class="rc-type-tag">${bb.escapeHtml(item.type)}</div>

                <div class="rc-info-grid">
                    <div class="rc-info-item">
                        <span class="rc-info-icon">📍</span>
                        <div>
                            <span class="rc-info-label">Location</span>
                            <span class="rc-info-val">${bb.escapeHtml(item.city)}</span>
                        </div>
                    </div>
                    <div class="rc-info-item">
                        <span class="rc-info-icon">📏</span>
                        <div>
                            <span class="rc-info-label">Distance</span>
                            <span class="rc-info-val">${bb.escapeHtml(item.distance || "Enable GPS")}</span>
                        </div>
                    </div>
                    <div class="rc-info-item">
                        <span class="rc-info-icon">📞</span>
                        <div>
                            <span class="rc-info-label">Contact</span>
                            <span class="rc-info-val rc-contact">${bb.escapeHtml(contactDisplay)}</span>
                        </div>
                    </div>
                    <div class="rc-info-item">
                        <span class="rc-info-icon">🕐</span>
                        <div>
                            <span class="rc-info-label">Updated</span>
                            <span class="rc-info-val">${bb.escapeHtml(item.lastUpdated || "Recently")}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="rc-footer">
                <div class="rc-verified">
                    <span class="verified-dot"></span> ${verifiedBadge}
                </div>
                <div class="rc-actions">
                    <button type="button" class="req-unit-btn" data-action="request-unit" data-id="${bb.escapeHtml(item.id)}">
                        🩸 Request
                    </button>
                    ${contactActionHtml}
                    ${ownerRemoveHtml}
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

// Delegated click handler for search results (XSS-safe)
document.getElementById("searchResults")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === "open-request") {
        openModal("requestModal");
        return;
    }

    const id = btn.dataset.id;
    const item = currentResults.find(r => String(r.id) === String(id)) || bloodInventory.find(r => String(r.id) === String(id));
    if (!item) return;

    if (action === "request-unit") {
        prefillRequest(item.bloodGroup, item.name, item.city, item);
    } else if (action === "remove-own-listing") {
        btn.disabled = true;
        try {
            await bb.deleteStockEntry(item.id);
            bloodInventory = bloodInventory.filter(x => String(x.id) !== String(item.id));
            filterInventory();
            await refreshLiveStats();
            showToast("🗑️ Removed your donor listing from Find Blood.", "info", 3000);
        } catch (err) {
            btn.disabled = false;
            showToast(err.message || "Could not remove listing.", "error");
        }
    } else if (action === "reveal-contact") {
        if (!bb.isConfigured() || !bb.isAuthenticated()) {
            showToast("Sign in and submit a matching blood request to reveal donor phone numbers.", "warning", 4500);
            openModal("loginModal");
            return;
        }
        btn.disabled = true;
        btn.textContent = "⏳…";
        try {
            const contact = await bb.revealContact(item.id);
            revealedContacts.set(String(item.id), contact);
            renderPage();
            showToast(`📞 Contact unlocked: ${contact}`, "success", 4000);
        } catch (err) {
            btn.disabled = false;
            btn.textContent = "🔓 Reveal";
            if (err.code === "REQUEST_MATCH_REQUIRED") {
                showToast(err.message, "warning", 5000);
                prefillRequest(item.bloodGroup, item.name, item.city);
            } else {
                showToast(err.message || "Unable to reveal contact.", "error");
            }
        }
    }
});

function renderPagination() {
    const pagination = document.getElementById("pagination");
    if (!pagination) return;
    const totalPages = Math.ceil(currentResults.length / itemsPerPage);
    if (totalPages <= 1) { pagination.innerHTML = ""; return; }

    let html = "";
    if (currentPage > 1) html += `<button class="page-btn" data-page="${currentPage - 1}">‹ Prev</button>`;
    for (let i = 1; i <= totalPages; i++) {
        html += `<button class="page-btn ${i === currentPage ? "active" : ""}" data-page="${i}">${i}</button>`;
    }
    if (currentPage < totalPages) html += `<button class="page-btn" data-page="${currentPage + 1}">Next ›</button>`;
    pagination.innerHTML = html;
}

document.getElementById("pagination")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-page]");
    if (!btn) return;
    currentPage = Number(btn.dataset.page) || 1;
    renderPage();
    renderPagination();
    document.getElementById("availability")?.scrollIntoView({ behavior: "smooth", block: "start" });
});

const COMPATIBLE_DONORS_FOR_RECIPIENT = {
    "O-":  ["O-"],
    "O+":  ["O+", "O-"],
    "A-":  ["A-", "O-"],
    "A+":  ["A+", "A-", "O+", "O-"],
    "B-":  ["B-", "O-"],
    "B+":  ["B+", "B-", "O+", "O-"],
    "AB-": ["AB-", "A-", "B-", "O-"],
    "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"]
};

function filterInventory() {
    const group      = document.getElementById("searchBloodGroup").value;
    const city       = document.getElementById("searchLocation").value.trim().toLowerCase();
    const typeFilter = document.getElementById("searchType").value;
    const includeCompat = Boolean(document.getElementById("searchCompatibleTypes")?.checked);
    const verifiedOnly  = Boolean(document.getElementById("searchVerifiedOnly")?.checked);
    const allowedGroups = (group !== "ALL" && includeCompat)
        ? (COMPATIBLE_DONORS_FOR_RECIPIENT[group] || [group])
        : [group];

    const filtered = bloodInventory.filter(item => {
        const matchGroup = group === "ALL" || allowedGroups.includes(item.bloodGroup);
        const matchCity  = city === "" || item.city.toLowerCase().includes(city);
        const matchType  = typeFilter === "ALL" || item.type === typeFilter;
        const matchVerified = !verifiedOnly || Boolean(item.ownerId && item.verified);
        return matchGroup && matchCity && matchType && matchVerified;
    });

    // Put exact blood group matches before compatible alternatives
    if (group !== "ALL" && includeCompat) {
        filtered.sort((a, b) => (a.bloodGroup === group ? 0 : 1) - (b.bloodGroup === group ? 0 : 1));
    }

    updateFilterChips(group, city, typeFilter, includeCompat, verifiedOnly);
    renderInventory(filtered);

    const countEl = document.getElementById("resultCount");
    if (countEl) {
        const cityLabel   = city ? ` in <strong>${bb.escapeHtml(city.charAt(0).toUpperCase() + city.slice(1))}</strong>` : "";
        const compatLabel = (group !== "ALL" && includeCompat) ? " (+ compatible)" : "";
        const groupLabel  = group !== "ALL" ? ` for <strong>${bb.escapeHtml(group)}${compatLabel}</strong>` : "";
        const typeLabel   = typeFilter !== "ALL" ? ` (${bb.escapeHtml(typeFilter)}s only)` : "";
        const verLabel    = verifiedOnly ? " • verified only" : "";
        countEl.innerHTML = `Found <strong>${filtered.length}</strong> result${filtered.length !== 1 ? "s" : ""}${groupLabel}${cityLabel}${typeLabel}${verLabel}`;
    }
}

function updateFilterChips(group, city, type, includeCompat = false, verifiedOnly = false) {
    const container = document.getElementById("filterChips");
    if (!container) return;
    const chips = [];
    if (group !== "ALL") chips.push(`<span class="chip" data-clear="group">🩸 ${bb.escapeHtml(group)}${includeCompat ? " + compatible" : ""} ✕</span>`);
    if (city)            chips.push(`<span class="chip" data-clear="city">📍 ${bb.escapeHtml(city)} ✕</span>`);
    if (type !== "ALL")  chips.push(`<span class="chip" data-clear="type">🏷️ ${bb.escapeHtml(type)} ✕</span>`);
    if (verifiedOnly)    chips.push(`<span class="chip" data-clear="verified">✅ Verified Only ✕</span>`);
    container.innerHTML = chips.join("");
}

document.getElementById("filterChips")?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-clear]");
    if (!chip) return;
    const which = chip.dataset.clear;
    if (which === "group") document.getElementById("searchBloodGroup").value = "ALL";
    if (which === "city")  document.getElementById("searchLocation").value = "";
    if (which === "type")  document.getElementById("searchType").value = "ALL";
    if (which === "verified") {
        const verEl = document.getElementById("searchVerifiedOnly");
        if (verEl) verEl.checked = false;
    }
    filterInventory();
});

document.getElementById("sortSelect")?.addEventListener("change", (e) => {
    const val = e.target.value;
    const sorted = [...currentResults];
    if (val === "units-desc")       sorted.sort((a, b) => b.units - a.units);
    else if (val === "units-asc")   sorted.sort((a, b) => a.units - b.units);
    else if (val === "name-asc")    sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (val === "distance-asc") {
        sorted.sort((a, b) => {
            const da = typeof a.distanceKm === "number" ? a.distanceKm : Number.POSITIVE_INFINITY;
            const db = typeof b.distanceKm === "number" ? b.distanceKm : Number.POSITIVE_INFINITY;
            return da - db;
        });
    }
    currentResults = sorted;
    currentPage = 1;
    renderPage();
    renderPagination();
});

document.getElementById("useLocationBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("useLocationBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Locating…"; }
    try {
        await bb.requestUserLocation();
        refreshInventoryDistances();
        document.getElementById("sortSelect").value = "distance-asc";
        filterInventory();
        currentResults.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
        renderPage();
        showToast("📍 GPS location enabled — distances calculated via Haversine!", "success", 3500);
    } catch (err) {
        showToast(err.message || "Could not access GPS location.", "warning");
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "📍 Near Me"; }
    }
});

document.getElementById("searchBloodBtn")?.addEventListener("click", filterInventory);
document.getElementById("searchBloodGroup")?.addEventListener("change", filterInventory);
document.getElementById("searchType")?.addEventListener("change", filterInventory);
document.getElementById("searchCompatibleTypes")?.addEventListener("change", filterInventory);
document.getElementById("searchVerifiedOnly")?.addEventListener("change", filterInventory);
document.getElementById("searchLocation")?.addEventListener("input", debounce(filterInventory, 350));

document.getElementById("resetSearchBtn")?.addEventListener("click", () => {
    document.getElementById("searchBloodGroup").value = "ALL";
    document.getElementById("searchLocation").value   = "";
    document.getElementById("searchType").value       = "ALL";
    const compatEl = document.getElementById("searchCompatibleTypes");
    if (compatEl) compatEl.checked = false;
    const verEl = document.getElementById("searchVerifiedOnly");
    if (verEl) verEl.checked = false;
    document.getElementById("filterChips").innerHTML  = "";
    document.querySelectorAll(".cqs-pill").forEach(p => p.classList.remove("active"));
    document.querySelector(".cqs-pill[data-city='']")?.classList.add("active");
    renderInventory(bloodInventory);
    showToast("Filters cleared.", "info", 2000);
});

const knownCities = ["Delhi", "Mumbai", "Bangalore", "Pune", "Chennai", "Hyderabad", "Kolkata", "Jaipur", "Ahmedabad", "Surat", "Lucknow", "Chandigarh", "Bhopal", "Patna", "Nagpur", "Indore", "Visakhapatnam", "Coimbatore", "Kochi", "Guwahati", "Bhubaneswar", "Vadodara", "Ghaziabad"];

document.getElementById("searchLocation")?.addEventListener("input", function () {
    const val = this.value.trim().toLowerCase();
    const suggestionsEl = document.getElementById("locationSuggestions");
    if (!suggestionsEl) return;
    if (!val) { suggestionsEl.innerHTML = ""; suggestionsEl.classList.remove("show"); return; }

    const matches = knownCities.filter(c => c.toLowerCase().startsWith(val));
    if (matches.length === 0) { suggestionsEl.innerHTML = ""; suggestionsEl.classList.remove("show"); return; }

    suggestionsEl.innerHTML = matches.map(c =>
        `<div class="suggestion-item" data-city="${bb.escapeHtml(c)}">${bb.escapeHtml(c)}</div>`
    ).join("");
    suggestionsEl.classList.add("show");
});

document.getElementById("locationSuggestions")?.addEventListener("click", (e) => {
    const item = e.target.closest("[data-city]");
    if (!item) return;
    const city = item.dataset.city;
    document.getElementById("searchLocation").value = city;
    const suggestionsEl = document.getElementById("locationSuggestions");
    if (suggestionsEl) { suggestionsEl.innerHTML = ""; suggestionsEl.classList.remove("show"); }
    document.querySelectorAll(".cqs-pill").forEach(p => {
        p.classList.toggle("active", p.dataset.city === city);
    });
    filterInventory();
});

document.querySelectorAll(".cqs-pill").forEach(pill => {
    pill.addEventListener("click", () => {
        const city = pill.dataset.city;
        document.getElementById("searchLocation").value = city;
        document.querySelectorAll(".cqs-pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        filterInventory();
    });
});

document.addEventListener("click", (e) => {
    if (!e.target.closest(".input-group")) {
        document.getElementById("locationSuggestions")?.classList.remove("show");
    }
});

// ==========================================
// 11. 56-DAY ELIGIBILITY LOCK & DONATE FORM
// ==========================================
function getCurrentLastDonationDate() {
    const profile = bb.getProfile();
    if (profile?.last_donation_at) return profile.last_donation_at;
    if (!bb.isAuthenticated()) return localStorage.getItem("bb_guest_last_donation");
    return null;
}

function updateDonateEligibilityUI() {
    const banner = document.getElementById("eligibilityLockBanner");
    const typeSelect = document.getElementById("donationType");
    const completedOption = typeSelect?.querySelector('option[value="completed"]');
    const check4 = document.getElementById("check4");

    const elig = bb.getEligibilityStatus(getCurrentLastDonationDate());
    if (banner) {
        if (elig.locked) {
            banner.style.display = "block";
            banner.innerHTML = `⏳ <strong>56-Day Eligibility Lock Active:</strong> You last donated ${elig.daysSince} day(s) ago. Next eligible donation in <strong>${elig.daysRemaining} day(s)</strong> (${bb.escapeHtml(elig.nextEligibleAt?.toLocaleDateString("en-IN") || "")}).`;
        } else {
            banner.style.display = "none";
            banner.textContent = "";
        }
    }
    if (completedOption) {
        completedOption.disabled = elig.locked;
        if (elig.locked && typeSelect.value === "completed") {
            typeSelect.value = "pledge";
        }
    }
    if (check4 && elig.locked) {
        check4.checked = false;
        check4.disabled = true;
    } else if (check4) {
        check4.disabled = false;
    }
}

function prefillDonateFormFromProfile() {
    const profile = bb.getProfile();
    const user = bb.getUser();
    const draft = loadGuestJson("bb_draft_donate", {});

    const nameEl = document.getElementById("donorName");
    const bgEl   = document.getElementById("donorBloodGroup");
    const cityEl = document.getElementById("donorCity");
    const phEl   = document.getElementById("donorPhone");
    const emEl   = document.getElementById("donorEmail");

    if (nameEl && !nameEl.value) nameEl.value = profile?.full_name || draft.name || "";
    if (bgEl && !bgEl.value)     bgEl.value   = profile?.blood_group || draft.bloodGroup || "";
    if (cityEl && !cityEl.value) cityEl.value = profile?.city || draft.city || "";
    if (phEl && !phEl.value)     phEl.value   = profile?.phone || draft.phone || "";
    if (emEl && !emEl.value)     emEl.value   = profile?.email || user?.email || draft.email || "";
}

function saveDonateDraft() {
    if (bb.isAuthenticated()) return;
    persist("bb_draft_donate", {
        name: document.getElementById("donorName")?.value || "",
        bloodGroup: document.getElementById("donorBloodGroup")?.value || "",
        city: document.getElementById("donorCity")?.value || "",
        phone: document.getElementById("donorPhone")?.value || "",
        email: document.getElementById("donorEmail")?.value || ""
    });
}

["donorName", "donorBloodGroup", "donorCity", "donorPhone", "donorEmail"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", debounce(saveDonateDraft, 300));
});

function showDonateStep(step) {
    document.querySelectorAll(".form-page").forEach(p => p.classList.remove("active"));
    document.getElementById(`donateStep${step}`)?.classList.add("active");

    document.querySelectorAll(".form-step").forEach(s => {
        const sNum = parseInt(s.dataset.step, 10);
        s.classList.toggle("active", sNum === step);
        s.classList.toggle("done", sNum < step);
    });

    if (step === 1) {
        prefillDonateFormFromProfile();
        updateDonateEligibilityUI();
    }
    if (step === 3) populateDonationReview();
}

function populateDonationReview() {
    const reviewEl = document.getElementById("donationReview");
    if (!reviewEl) return;
    const name  = document.getElementById("donorName").value;
    const bg    = document.getElementById("donorBloodGroup").value;
    const city  = document.getElementById("donorCity").value;
    const phone = document.getElementById("donorPhone").value;
    const type  = document.getElementById("donationType").value;
    const typeLabels = { completed: "✅ Donated Today", pledge: "📌 Voluntary Donor", camp: "🏕️ Camp Donation" };

    reviewEl.innerHTML = `
        <div class="review-row"><span>Name</span><strong>${bb.escapeHtml(name)}</strong></div>
        <div class="review-row"><span>Blood Group</span><strong>${bb.escapeHtml(bg)}</strong></div>
        <div class="review-row"><span>City</span><strong>${bb.escapeHtml(city)}</strong></div>
        <div class="review-row"><span>Phone</span><strong>${bb.escapeHtml(phone)}</strong></div>
        <div class="review-row"><span>Status</span><strong>${bb.escapeHtml(typeLabels[type] || type)}</strong></div>
    `;
}

function validateDonateStep1() {
    const name  = document.getElementById("donorName").value.trim();
    const bg    = document.getElementById("donorBloodGroup").value;
    const city  = document.getElementById("donorCity").value.trim();
    const phone = document.getElementById("donorPhone").value.trim();
    const type  = document.getElementById("donationType").value;

    document.getElementById("donorNameErr").textContent  = !name ? "Name is required." : "";
    document.getElementById("donorBGErr").textContent    = !bg   ? "Please select a blood group." : "";
    document.getElementById("donorCityErr").textContent  = !city ? "City is required." : "";
    document.getElementById("donorPhoneErr").textContent = !phone ? "Phone is required." : (!isValidPhone(phone) ? "Enter a valid phone number." : "");

    if (type === "completed") {
        const elig = bb.getEligibilityStatus(getCurrentLastDonationDate());
        if (elig.locked) {
            showToast(`56-day lock active (${elig.daysRemaining} day(s) left). Choose Pledge or Camp instead.`, "warning", 4500);
            return false;
        }
    }

    return Boolean(name && bg && city && phone && isValidPhone(phone));
}

function validateDonateStep2() {
    const checks = [1, 2, 3].map(n => document.getElementById(`check${n}`)?.checked);
    const allChecked = checks.every(Boolean);
    document.getElementById("eligErr").textContent = allChecked ? "" : "Please confirm all required eligibility criteria (1–3).";
    return allChecked;
}

document.getElementById("donateStep1Next")?.addEventListener("click", () => {
    if (validateDonateStep1()) showDonateStep(2);
    else showToast("Please fill all required fields correctly.", "error", 3000);
});
document.getElementById("donateStep2Back")?.addEventListener("click", () => showDonateStep(1));
document.getElementById("donateStep2Next")?.addEventListener("click", () => {
    if (validateDonateStep2()) showDonateStep(3);
    else showToast("Please confirm your eligibility.", "error", 3000);
});
document.getElementById("donateStep3Back")?.addEventListener("click", () => showDonateStep(2));

document.getElementById("donationType")?.addEventListener("change", (e) => {
    const campGroup = document.getElementById("campDateGroup");
    if (campGroup) campGroup.style.display = e.target.value === "camp" ? "block" : "none";
});

// ==========================================
// 12. DONATION SUBMIT (DB RPC + GUEST FALLBACK)
// ==========================================
document.getElementById("donateForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name         = document.getElementById("donorName").value.trim();
    const bloodGroup   = document.getElementById("donorBloodGroup").value;
    const city         = document.getElementById("donorCity").value.trim();
    const phone        = document.getElementById("donorPhone").value.trim();
    const donationType = document.getElementById("donationType").value;
    const submitBtn    = document.getElementById("donateSubmitBtn");

    submitBtn.textContent = "⏳ Processing…";
    submitBtn.disabled = true;

    try {
        const result = await bb.submitDonation({
            fullName: name,
            bloodGroup,
            city,
            phone,
            donationType
        });

        localStorage.removeItem("bb_draft_donate");
        closeModal("donateModal");
        e.target.reset();
        showDonateStep(1);

        if (result.mode === "supabase") {
            await syncFromDatabase();
            if (result.voucher) {
                showRewardModal({
                    code: result.voucher.code,
                    qrToken: result.voucher.qr_token,
                    donorName: result.voucher.donor_name,
                    bloodGroup: result.voucher.blood_group,
                    city: result.voucher.city,
                    expiry: new Date(result.voucher.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
                });
            } else {
                showToast(`🩸 Thank you, ${name}! Your ${bloodGroup} donor status is synced to Blood Bridge.`, "success", 5000);
            }
        } else {
            // Guest/offline draft fallback
            const cityCoords = bb.getFallbackCityCoords(city);
            const fallbackItem = {
                id: `guest-${Date.now()}`,
                name: `${name} (Guest Donor Draft)`,
                bloodGroup,
                city,
                units: 1,
                lat: bb.getUserCoords()?.lat ?? cityCoords?.lat ?? null,
                lng: bb.getUserCoords()?.lng ?? cityCoords?.lng ?? null,
                type: "Donor",
                contact: null,
                contactProtected: true,
                lastUpdated: "Just now",
                verified: false
            };
            const dist = bb.computeItemDistance(fallbackItem);
            fallbackItem.distanceKm = dist.km;
            fallbackItem.distance = dist.label;
            bloodInventory.unshift(fallbackItem);
            renderInventory(bloodInventory);

            if (donationType === "completed") {
                const voucherCode = generateGuestVoucherCode();
                const expiry = getExpiryDate();
                const guestPass = {
                    code: voucherCode,
                    qrToken: voucherCode,
                    donorName: name,
                    bloodGroup,
                    city,
                    date: new Date().toLocaleDateString("en-IN"),
                    expiry,
                    redeemed: false,
                    isGuestDraft: true
                };
                userVouchers.unshift(guestPass);
                persist("bb_guest_vouchers", userVouchers);
                updateWalletUI();
                showRewardModal({ code: voucherCode, qrToken: voucherCode, donorName: name, bloodGroup, city, expiry });
                showToast("Saved locally as guest draft. Sign in to issue a verified server voucher.", "info", 5500);
            } else {
                showToast(`🩸 Saved local donor draft for ${name}. Sign in to publish to the live network.`, "info", 4500);
            }
        }
    } catch (err) {
        showToast(err.message || "Could not record donation.", "error", 5000);
    } finally {
        submitBtn.textContent = "🩸 Submit & Unlock Reward";
        submitBtn.disabled = false;
    }
});

let lastIssuedPass = null;
let lastSubmittedRequest = null;

function showRewardModal({ code, qrToken, donorName, bloodGroup = "", city = "", expiry }) {
    lastIssuedPass = {
        code,
        qrTokenOrCode: qrToken || code,
        donorName: donorName || "Hero",
        bloodGroup,
        city,
        expiry
    };
    document.getElementById("rewardDonorName").textContent = donorName || "Hero";
    document.getElementById("generatedVoucherCode").textContent = code;
    const expiryEl = document.getElementById("voucherExpiry");
    if (expiryEl) expiryEl.textContent = `Valid until: ${expiry}`;
    const qrBox = document.getElementById("rewardQrBox");
    if (qrBox) {
        bb.renderQrCode(qrBox, bb.buildQrVerifyUrl(qrToken || code), 132);
    }
    launchConfetti();
    openModal("rewardModal");
}

document.getElementById("downloadPassPngBtn")?.addEventListener("click", async () => {
    if (!lastIssuedPass) return;
    await bb.downloadPassCardPng(lastIssuedPass);
    showToast("⬇️ Saved Blood Assurance Pass PNG!", "success", 2500);
});

// ==========================================
// 13. CONFETTI & VOUCHER SHARE
// ==========================================
function launchConfetti() {
    const wrapper = document.getElementById("confettiWrapper");
    if (!wrapper) return;
    wrapper.innerHTML = "";
    const colors = ["#e63946", "#ffd700", "#16a34a", "#3b82f6", "#8b5cf6", "#f97316"];
    for (let i = 0; i < 60; i++) {
        const piece = document.createElement("div");
        piece.className = "confetti-piece";
        piece.style.cssText = `
            left: ${Math.random() * 100}%;
            background: ${colors[Math.floor(Math.random() * colors.length)]};
            width: ${4 + Math.random() * 6}px;
            height: ${8 + Math.random() * 10}px;
            animation-delay: ${Math.random() * 0.8}s;
            animation-duration: ${1.2 + Math.random() * 1.2}s;
            border-radius: ${Math.random() > 0.5 ? "50%" : "2px"};
        `;
        wrapper.appendChild(piece);
    }
    setTimeout(() => { if (wrapper) wrapper.innerHTML = ""; }, 3000);
}

function copyTextSafe(text, toastMsg) {
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(toastMsg, "success", 2500))
            .catch(() => fallbackCopy(text, toastMsg));
    } else {
        fallbackCopy(text, toastMsg);
    }
}

function fallbackCopy(text, toastMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(toastMsg, "success", 2500);
}

function copyVoucherCode() {
    const code = document.getElementById("generatedVoucherCode")?.textContent;
    if (!code) return;
    copyTextSafe(code, `✅ Copied ${code} to clipboard!`);
}

document.getElementById("copyVoucherBtn")?.addEventListener("click", copyVoucherCode);
document.getElementById("copyInlineBtn")?.addEventListener("click", copyVoucherCode);

document.getElementById("shareVoucherBtn")?.addEventListener("click", () => {
    const code = document.getElementById("generatedVoucherCode")?.textContent;
    const url = bb.buildQrVerifyUrl(code);
    const text = `I donated blood on Blood Bridge! 🩸 Assurance Pass Code: ${code}`;
    if (navigator.share) {
        navigator.share({ title: "Blood Bridge — Free Blood Pass", text, url })
            .catch(() => copyTextSafe(`${text} (${url})`, "Share text copied to clipboard!"));
    } else {
        copyTextSafe(`${text} (${url})`, "Share text copied to clipboard!");
    }
});

// ==========================================
// 14. WALLET — DONOR PASSES & QR PREVIEW
// ==========================================
function updateWalletUI() {
    const activeVouchers = userVouchers.filter(v => !v.redeemed && v.status !== "expired" && v.status !== "revoked");
    const badgeEl = document.getElementById("creditCountBadge");
    if (badgeEl) {
        badgeEl.textContent = activeVouchers.length;
        badgeEl.classList.toggle("badge-pulse", activeVouchers.length > 0);
    }

    const summaryEl = document.getElementById("walletSummary");
    if (summaryEl) {
        summaryEl.innerHTML = `
            <div class="wallet-stat"><strong>${userVouchers.length}</strong><span>Total Passes</span></div>
            <div class="wallet-stat highlight"><strong>${activeVouchers.length}</strong><span>Active</span></div>
            <div class="wallet-stat"><strong>${userVouchers.filter(v => v.redeemed).length}</strong><span>Redeemed</span></div>
        `;
    }

    renderWalletTab(currentWalletTab);
}

function renderWalletTab(tab) {
    currentWalletTab = tab;
    const walletContentEl = document.getElementById("walletContent");
    if (!walletContentEl) return;

    let list = userVouchers;
    if (tab === "active")   list = userVouchers.filter(v => !v.redeemed);
    if (tab === "redeemed") list = userVouchers.filter(v => v.redeemed);

    document.querySelectorAll(".wallet-tab").forEach(t => {
        t.classList.toggle("active", t.dataset.tab === tab);
    });

    if (list.length === 0) {
        walletContentEl.innerHTML = `
            <div class="wallet-empty">
                <div class="wallet-empty-icon">🎟️</div>
                <p>${tab === "active" ? "No active passes. Donate blood to earn one!" : "No redeemed passes yet."}</p>
                ${tab === "active" ? `<button class="primary-btn" data-wallet-action="donate">Donate Now</button>` : ""}
            </div>
        `;
        return;
    }

    walletContentEl.innerHTML = list.map((v, idx) => `
        <div class="wallet-item ${v.redeemed ? "redeemed" : ""}">
            <div class="wallet-item-info">
                <h4>🎟️ 1 Free Blood Unit (${bb.escapeHtml(v.bloodGroup)}) ${v.isGuestDraft ? '<span class="guest-tag">Offline Draft</span>' : ""}</h4>
                <p class="wallet-code">Code: <strong>${bb.escapeHtml(v.code)}</strong></p>
                <p class="wallet-meta">Issued: ${bb.escapeHtml(v.date)} • Expires: ${bb.escapeHtml(v.expiry || "N/A")}</p>
                <p class="wallet-meta">Donor: ${bb.escapeHtml(v.donorName)} • ${bb.escapeHtml(v.city || "")}</p>
                <p class="wallet-perks">🩺 Free CBC Checkup • 💊 20% Pharmacy Discount</p>
                <div class="wallet-qr-slot" id="walletQr-${idx}" style="display:none; margin-top:10px;"></div>
            </div>
            <div class="wallet-item-actions">
                ${v.redeemed
                    ? `<span class="redeemed-badge">✓ REDEEMED</span>`
                    : `<button type="button" class="req-unit-btn" data-wallet-action="redeem" data-code="${bb.escapeHtml(v.code)}" data-bg="${bb.escapeHtml(v.bloodGroup)}">Redeem</button>
                       <button type="button" class="copy-btn" data-wallet-action="qr" data-idx="${idx}" data-token="${bb.escapeHtml(v.qrToken || v.code)}" title="Show QR Pass">QR</button>
                       <button type="button" class="copy-btn" data-wallet-action="save-png" data-idx="${idx}" title="Download Pass PNG">⬇️</button>
                       <button type="button" class="copy-btn" data-wallet-action="copy" data-code="${bb.escapeHtml(v.code)}" title="Copy Code">📋</button>`
                }
            </div>
        </div>
    `).join("");
}

document.getElementById("walletContent")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-wallet-action]");
    if (!btn) return;
    const action = btn.dataset.walletAction;

    if (action === "donate") {
        closeModal("walletModal");
        showDonateStep(1);
        openModal("donateModal");
    } else if (action === "copy") {
        copyTextSafe(btn.dataset.code, `Copied ${btn.dataset.code}!`);
    } else if (action === "redeem") {
        useVoucherInRequest(btn.dataset.code, btn.dataset.bg);
    } else if (action === "qr") {
        const slot = document.getElementById(`walletQr-${btn.dataset.idx}`);
        if (!slot) return;
        const showing = slot.style.display !== "none";
        slot.style.display = showing ? "none" : "block";
        if (!showing && !slot.hasChildNodes()) {
            bb.renderQrCode(slot, bb.buildQrVerifyUrl(btn.dataset.token), 116);
        }
    } else if (action === "save-png") {
        const activeTabList = currentWalletTab === "active"
            ? userVouchers.filter(v => !v.redeemed)
            : currentWalletTab === "redeemed"
                ? userVouchers.filter(v => v.redeemed)
                : userVouchers;
        const v = activeTabList[Number(btn.dataset.idx)];
        if (v) {
            bb.downloadPassCardPng({
                code: v.code,
                donorName: v.donorName,
                bloodGroup: v.bloodGroup,
                city: v.city,
                expiry: v.expiry,
                qrTokenOrCode: v.qrToken || v.code
            });
            showToast("⬇️ Saved Blood Assurance Pass PNG!", "success", 2500);
        }
    }
});

document.querySelectorAll(".wallet-tab").forEach(tab => {
    tab.addEventListener("click", () => renderWalletTab(tab.dataset.tab));
});

// ==========================================
// 15. REQUEST BLOOD & ATOMIC VOUCHER REDEMPTION
// ==========================================
let pendingRequestTarget = null;

function setRequestTarget(item = null) {
    const banner = document.getElementById("reqTargetBanner");
    if (item && item.id) {
        pendingRequestTarget = {
            inventoryId: item.id,
            ownerId: item.ownerId || null,
            name: item.name
        };
        if (banner) {
            banner.style.display = "block";
            banner.innerHTML = `📩 <strong>Direct Request:</strong> Sending directly to <strong>${bb.escapeHtml(item.name)}</strong>. <button type="button" id="clearReqTargetBtn" style="margin-left:8px; background:transparent; text-decoration:underline; font-weight:700; cursor:pointer; color:inherit;">Clear</button>`;
            document.getElementById("clearReqTargetBtn")?.addEventListener("click", () => setRequestTarget(null));
        }
    } else {
        pendingRequestTarget = null;
        if (banner) {
            banner.style.display = "none";
            banner.textContent = "";
        }
    }
}

function prefillRequest(bloodGroup, hospital, city, item = null) {
    const bgEl = document.getElementById("reqBloodGroup");
    const hospEl = document.getElementById("reqHospital");
    if (bgEl) bgEl.value = bloodGroup;
    if (hospEl && hospital) hospEl.value = `${hospital}, ${city}`;
    setRequestTarget(item);

    const activePass = userVouchers.find(v => !v.redeemed);
    if (activePass) {
        const voucherInput = document.getElementById("redeemVoucherInput");
        const voucherHint  = document.getElementById("voucherHint");
        if (voucherInput) voucherInput.value = activePass.code;
        if (voucherHint) {
            voucherHint.textContent = `✅ Active pass (${activePass.code}) auto-applied for 1 Free Unit!`;
            voucherHint.classList.remove("hint-error");
            voucherHint.classList.add("hint-success");
        }
    }
    openModal("requestModal");
}

function useVoucherInRequest(code, bloodGroup) {
    closeModal("walletModal");
    const bgEl = document.getElementById("reqBloodGroup");
    const vcEl = document.getElementById("redeemVoucherInput");
    const hintEl = document.getElementById("voucherHint");
    if (bgEl) bgEl.value = bloodGroup;
    if (vcEl) vcEl.value = code;
    if (hintEl) {
        hintEl.textContent = `✅ Pass (${code}) applied — 1 Free Unit unlocked!`;
        hintEl.classList.remove("hint-error");
        hintEl.classList.add("hint-success");
    }
    openModal("requestModal");
}

document.getElementById("verifyVoucherBtn")?.addEventListener("click", async () => {
    const code = document.getElementById("redeemVoucherInput").value.trim().toUpperCase();
    const hintEl = document.getElementById("voucherHint");
    if (!code) { showToast("Enter a voucher code to verify.", "warning"); return; }

    if (bb.isConfigured() && bb.isAuthenticated()) {
        hintEl.textContent = "⏳ Verifying with server…";
        try {
            const res = await bb.verifyVoucher(code);
            if (!res?.ok) {
                hintEl.textContent = `❌ ${res?.message || "Voucher not found."}`;
                hintEl.className = "helper-text hint-error";
            } else if (!res.valid) {
                hintEl.textContent = `⚠️ Voucher status: ${res.voucher?.status || "inactive"}.`;
                hintEl.className = "helper-text hint-error";
            } else {
                hintEl.textContent = `✅ Verified server pass for ${res.voucher.blood_group} blood!`;
                hintEl.className = "helper-text hint-success";
            }
        } catch (err) {
            hintEl.textContent = `❌ ${err.message}`;
            hintEl.className = "helper-text hint-error";
        }
        return;
    }

    // Guest offline fallback verification
    const found = userVouchers.find(v => v.code === code);
    if (!found) {
        hintEl.textContent = "❌ Voucher code not found locally (sign in for cloud verification).";
        hintEl.className = "helper-text hint-error";
    } else if (found.redeemed) {
        hintEl.textContent = "⚠️ This voucher has already been redeemed.";
        hintEl.className = "helper-text hint-error";
    } else {
        hintEl.textContent = `✅ Valid offline draft pass for ${found.bloodGroup} blood.`;
        hintEl.className = "helper-text hint-success";
    }
});

document.getElementById("requestForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const patient     = document.getElementById("patientName").value.trim();
    const group       = document.getElementById("reqBloodGroup").value;
    const hospital    = document.getElementById("reqHospital").value.trim();
    const phone       = document.getElementById("reqContactPhone").value.trim();
    const units       = document.getElementById("reqUnits").value;
    const enteredCode = document.getElementById("redeemVoucherInput").value.trim().toUpperCase();
    const urgency     = document.querySelector('input[name="urgency"]:checked')?.value || "urgent";

    document.getElementById("patNameErr").textContent  = !patient  ? "Patient name required." : "";
    document.getElementById("reqBGErr").textContent    = !group    ? "Blood group required."  : "";
    document.getElementById("reqHospErr").textContent  = !hospital ? "Hospital required."     : "";
    document.getElementById("reqPhoneErr").textContent = !phone    ? "Contact number required." : (!isValidPhone(phone) ? "Enter valid phone." : "");
    if (!patient || !group || !hospital || !phone || !isValidPhone(phone)) {
        showToast("Please fill all required fields.", "error");
        return;
    }

    const submitBtn = document.getElementById("reqSubmitBtn");
    submitBtn.textContent = "⏳ Dispatching…";
    submitBtn.disabled = true;

    try {
        const res = await bb.submitBloodRequest({
            patientName: patient,
            bloodGroup: group,
            hospitalName: hospital,
            units,
            urgency,
            phone,
            voucherCode: enteredCode,
            targetInventoryId: pendingRequestTarget?.inventoryId || null,
            targetOwnerId: pendingRequestTarget?.ownerId || null
        });
        setRequestTarget(null);

        let voucherApplied = false;
        if (res.mode === "supabase") {
            voucherApplied = Boolean(res.voucherApplied);
            if (res.voucherWarning) showToast(res.voucherWarning, "warning", 5000);
            await syncVouchersFromDb();
            await renderHomeOpenRequests();
            await bb.refreshNotificationBadge();
        } else {
            // Guest draft fallback
            const drafts = loadGuestJson("bb_draft_requests", []);
            drafts.unshift({ patient, group, hospital, units, urgency, phone, createdAt: new Date().toISOString() });
            persist("bb_draft_requests", drafts.slice(0, 10));
            if (enteredCode) {
                const vIdx = userVouchers.findIndex(v => v.code === enteredCode && !v.redeemed);
                if (vIdx !== -1) {
                    userVouchers[vIdx].redeemed = true;
                    persist("bb_guest_vouchers", userVouchers);
                    updateWalletUI();
                    voucherApplied = true;
                } else {
                    showToast("⚠️ Voucher not found locally. Sign in to redeem cloud passes.", "warning", 4500);
                }
            }
        }

        const urgencyLabels = {
            critical: "🚨 Critical — within 2 hours",
            urgent: "⚠️ Urgent — within 24 hours",
            planned: "📅 Planned — scheduled dispatch"
        };
        const confirmMsg = document.getElementById("confirmModalMsg");
        if (confirmMsg) {
            confirmMsg.innerHTML = `
                <strong>${bb.escapeHtml(units)} unit(s) of ${bb.escapeHtml(group)} blood</strong> requested for <strong>${bb.escapeHtml(patient)}</strong>
                at <strong>${bb.escapeHtml(hospital)}</strong>.<br>
                Priority: ${bb.escapeHtml(urgencyLabels[urgency] || urgency)}<br>
                ${voucherApplied ? `<span class="voucher-applied-tag">✅ Voucher redeemed atomically — 1 Free Unit applied!</span>` : ""}
                ${res.mode === "guest" ? `<br><small style="color:var(--text-muted);">Saved locally as guest draft. Sign in for live hospital dispatch.</small>` : ""}
            `;
        }

        lastSubmittedRequest = { patient, group, hospital, units, urgency, phone };

        closeModal("requestModal");
        e.target.reset();
        const hintEl = document.getElementById("voucherHint");
        if (hintEl) {
            hintEl.textContent = "Have a Donor Pass? Enter your code to waive unit charges.";
            hintEl.className = "helper-text";
        }
        openModal("confirmModal");
    } catch (err) {
        showToast(err.message || "Could not submit blood request.", "error", 5000);
    } finally {
        submitBtn.textContent = "🚨 Submit Blood Request";
        submitBtn.disabled = false;
    }
});

function buildSosMessageText() {
    if (!lastSubmittedRequest) return "Urgent blood needed on Blood Bridge!";
    const r = lastSubmittedRequest;
    const urgTag = r.urgency === "critical" ? "🚨 CRITICAL SOS" : r.urgency === "urgent" ? "⚠️ URGENT BLOOD REQUEST" : "🩸 BLOOD REQUEST";
    return `${urgTag}\nNeed ${r.units} unit(s) of ${r.group} blood for ${r.patient}.\nHospital: ${r.hospital}\nContact: ${r.phone}\nRespond via Blood Bridge: ${window.location.origin}${window.location.pathname}`;
}

document.getElementById("sosShareWhatsAppBtn")?.addEventListener("click", () => {
    const text = buildSosMessageText();
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
});

document.getElementById("sosNativeShareBtn")?.addEventListener("click", () => {
    const text = buildSosMessageText();
    if (navigator.share) {
        navigator.share({ title: "Urgent Blood Request — Blood Bridge", text })
            .catch(() => copyTextSafe(text, "SOS alert copied to clipboard!"));
    } else {
        copyTextSafe(text, "SOS alert copied to clipboard!");
    }
});

document.querySelectorAll('input[name="urgency"]').forEach(radio => {
    radio.addEventListener("change", () => {
        document.querySelectorAll(".urgency-pill").forEach(p => p.classList.remove("selected"));
        radio.closest(".urgency-opt").querySelector(".urgency-pill")?.classList.add("selected");
    });
});

// ==========================================
// 16. AUTH MODAL (SUPABASE AUTH + CLOUD CONFIG)
// ==========================================
function switchAuthTab(tab) {
    const loginWrap = document.getElementById("loginFormWrap");
    const regWrap   = document.getElementById("registerFormWrap");
    const otpWrap   = document.getElementById("phoneOtpWrap");
    if (loginWrap) loginWrap.style.display = tab === "login" ? "block" : "none";
    if (regWrap)   regWrap.style.display   = tab === "register" ? "block" : "none";
    if (otpWrap)   otpWrap.style.display   = tab === "otp" ? "block" : "none";

    document.getElementById("tabLogin")?.classList.toggle("active", tab === "login");
    document.getElementById("tabRegister")?.classList.toggle("active", tab === "register");
    document.getElementById("tabPhoneOtp")?.classList.toggle("active", tab === "otp");
}

document.getElementById("tabLogin")?.addEventListener("click", () => switchAuthTab("login"));
document.getElementById("tabRegister")?.addEventListener("click", () => switchAuthTab("register"));
document.getElementById("tabPhoneOtp")?.addEventListener("click", () => switchAuthTab("otp"));

document.getElementById("toggleLoginPw")?.addEventListener("click", () => {
    const pwEl = document.getElementById("loginPassword");
    if (pwEl) pwEl.type = pwEl.type === "password" ? "text" : "password";
});
document.getElementById("toggleRegPw")?.addEventListener("click", () => {
    const pwEl = document.getElementById("regPassword");
    if (pwEl) pwEl.type = pwEl.type === "password" ? "text" : "password";
});

document.getElementById("regPassword")?.addEventListener("input", (e) => {
    const val = e.target.value;
    const fillEl = document.getElementById("pwFill");
    const labelEl = document.getElementById("pwLabel");
    if (!fillEl || !labelEl) return;

    let strength = 0;
    if (val.length >= 8) strength++;
    if (/[A-Z]/.test(val)) strength++;
    if (/[0-9]/.test(val)) strength++;
    if (/[^A-Za-z0-9]/.test(val)) strength++;

    const levels = [
        { label: "", color: "transparent", width: "0%" },
        { label: "Weak",   color: "#ef4444", width: "25%" },
        { label: "Fair",   color: "#f97316", width: "50%" },
        { label: "Good",   color: "#eab308", width: "75%" },
        { label: "Strong", color: "#16a34a", width: "100%" }
    ];
    const lvl = levels[strength] || levels[0];
    fillEl.style.width = lvl.width;
    fillEl.style.background = lvl.color;
    labelEl.textContent = lvl.label;
    labelEl.style.color = lvl.color;
});

document.getElementById("googleAuthBtn")?.addEventListener("click", async () => {
    try {
        await bb.signInWithGoogle();
    } catch (err) {
        showToast(err.message || "Google OAuth failed.", "error", 4500);
        document.getElementById("cloudConfigDetails")?.setAttribute("open", "true");
    }
});

document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const pw    = document.getElementById("loginPassword").value;
    const errEl = document.getElementById("loginEmailErr");
    const btn   = document.getElementById("loginSubmitBtn");

    if (!email || !isValidEmail(email) || !pw) {
        if (errEl) errEl.textContent = "Enter a valid email and password.";
        return;
    }
    if (errEl) errEl.textContent = "";

    btn.disabled = true;
    btn.textContent = "⏳ Signing in…";
    try {
        await bb.signInWithPassword(email, pw);
        closeModal("loginModal");
        showToast(`✅ Signed in as ${email}`, "success", 3500);
    } catch (err) {
        showToast(err.message || "Sign in failed.", "error", 4500);
        if (!bb.isConfigured()) document.getElementById("cloudConfigDetails")?.setAttribute("open", "true");
    } finally {
        btn.disabled = false;
        btn.textContent = "Sign In";
    }
});

document.getElementById("forgotPwLink")?.addEventListener("click", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    if (!email || !isValidEmail(email)) {
        showToast("Enter your email address first, then click Forgot password.", "warning");
        return;
    }
    try {
        await bb.sendPasswordReset(email);
        showToast(`📧 Password reset link sent to ${email}`, "success", 5000);
    } catch (err) {
        showToast(err.message || "Could not send reset email.", "error");
    }
});

document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name  = document.getElementById("regName").value.trim();
    const role  = document.getElementById("regRole").value;
    const bg    = document.getElementById("regBloodGroup").value;
    const city  = document.getElementById("regCity").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const pw    = document.getElementById("regPassword").value;
    const btn   = document.getElementById("regSubmitBtn");

    if (!name || !bg || !city || !email || !isValidEmail(email) || pw.length < 8) {
        showToast("Please complete all fields (password min 8 chars).", "error");
        return;
    }

    btn.disabled = true;
    btn.textContent = "⏳ Creating account…";
    try {
        const res = await bb.signUpWithPassword({ email, password: pw, fullName: name, bloodGroup: bg, city, role });
        closeModal("loginModal");
        if (res.session) {
            showToast(`🎉 Welcome, ${name}! Profile synced to Supabase.`, "success", 5000);
        } else {
            showToast(`📧 Verification email sent to ${email}. Confirm to sign in.`, "info", 6000);
        }
    } catch (err) {
        showToast(err.message || "Registration failed.", "error", 5000);
        if (!bb.isConfigured()) document.getElementById("cloudConfigDetails")?.setAttribute("open", "true");
    } finally {
        btn.disabled = false;
        btn.textContent = "Create My Account";
    }
});

document.getElementById("sendOtpBtn")?.addEventListener("click", async () => {
    const phone = document.getElementById("otpPhone").value.trim();
    if (!phone) { showToast("Enter phone in E.164 format e.g. +919876543210", "warning"); return; }
    try {
        await bb.sendPhoneOtp(phone);
        document.getElementById("otpTokenGroup").style.display = "block";
        document.getElementById("verifyOtpBtn").style.display = "block";
        showToast("📱 OTP sent! Enter the 6-digit code.", "success");
    } catch (err) {
        showToast(err.message || "Could not send SMS OTP.", "error", 4500);
    }
});

document.getElementById("phoneOtpForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const phone = document.getElementById("otpPhone").value.trim();
    const token = document.getElementById("otpToken").value.trim();
    try {
        await bb.verifyPhoneOtp(phone, token);
        closeModal("loginModal");
        showToast("✅ Phone verified and signed in!", "success");
    } catch (err) {
        showToast(err.message || "Invalid OTP.", "error");
    }
});

document.getElementById("signOutBtn")?.addEventListener("click", async () => {
    await bb.signOut();
    sessionStorage.removeItem("bb_guest_browse");
    revealedContacts.clear();
    closeModal("loginModal");
    window.location.href = "login.html?redirect=index.html";
});

document.getElementById("saveCloudConfigBtn")?.addEventListener("click", async () => {
    const url = document.getElementById("cfgSupabaseUrl").value.trim();
    const key = document.getElementById("cfgSupabaseKey").value.trim();
    if (!url || !key) {
        showToast("Provide both Supabase Project URL and Anon Public Key.", "warning");
        return;
    }
    const ok = await bb.saveRuntimeConfig(url, key);
    if (ok) {
        showToast("☁️ Supabase connected! Loading live data…", "success", 3500);
        await syncFromDatabase();
        startRealtimeListeners();
        updateAuthUI();
    } else {
        showToast("Invalid Supabase URL or SDK not loaded.", "error");
    }
});

function updateAuthUI() {
    const user = bb.getUser();
    const profile = bb.getProfile();
    const loginBtnText = document.getElementById("loginBtnText");
    const signedInWrap = document.getElementById("signedInProfileWrap");
    const formsWrap    = document.getElementById("authFormsContainer");
    const dot          = document.getElementById("cloudStatusDot");

    if (dot) {
        dot.textContent = bb.isConfigured() ? (user ? "Connected • Signed In" : "Connected") : "Guest / Local";
        dot.classList.toggle("connected", bb.isConfigured());
    }

    const cfg = window.BLOOD_BRIDGE_CONFIG || {};
    const urlInput = document.getElementById("cfgSupabaseUrl");
    const keyInput = document.getElementById("cfgSupabaseKey");
    if (urlInput && !urlInput.value && cfg.SUPABASE_URL) urlInput.value = cfg.SUPABASE_URL;
    if (keyInput && !keyInput.value && cfg.SUPABASE_ANON_KEY) keyInput.value = cfg.SUPABASE_ANON_KEY;

    if (user) {
        const displayName = profile?.full_name || user.email || profile?.role || "Account";
        if (loginBtnText) loginBtnText.textContent = displayName.split(" ")[0];
        if (signedInWrap) signedInWrap.style.display = "block";
        if (formsWrap)    formsWrap.style.display = "none";

        const roleBadge = document.getElementById("profileRoleBadge");
        if (roleBadge) roleBadge.textContent = `👤 ${(profile?.role || "donor").toUpperCase()} ACCOUNT`;
        document.getElementById("profileDisplayName").textContent = displayName;
        document.getElementById("profileDisplayEmail").textContent = user.email || profile?.phone || "";

        const summaryCard = document.getElementById("profileSummaryCard");
        if (summaryCard) {
            summaryCard.innerHTML = `
                <div class="review-row"><span>Role</span><strong>${bb.escapeHtml((profile?.role || "donor").toUpperCase())}</strong></div>
                <div class="review-row"><span>Blood Group</span><strong>${bb.escapeHtml(profile?.blood_group || "Not set")}</strong></div>
                <div class="review-row"><span>City</span><strong>${bb.escapeHtml(profile?.city || "Not set")}</strong></div>
                <div class="review-row"><span>Verification</span><strong>${bb.escapeHtml(profile?.verification_status || "pending")}</strong></div>
            `;
        }

        const eligBox = document.getElementById("profileEligibilityBox");
        if (eligBox) {
            const elig = bb.getEligibilityStatus(profile?.last_donation_at);
            eligBox.style.display = "block";
            eligBox.innerHTML = elig.locked
                ? `⏳ <strong>56-Day Lock:</strong> ${elig.daysRemaining} day(s) until next eligible donation.`
                : `✅ <strong>Eligible to Donate:</strong> You can donate blood today.`;
        }
        const adminLink = document.getElementById("homeAdminLink");
        if (adminLink) {
            const allowedAdmins = new Set(["harshitsaharan09@gmail.com", "harshg987654321@gmail.com"]);
            const isMainAdmin = profile?.role === "admin" && allowedAdmins.has(String(user.email || "").trim().toLowerCase());
            adminLink.style.display = isMainAdmin ? "inline-flex" : "none";
        }
    } else {
        if (loginBtnText) loginBtnText.textContent = "Login";
        if (signedInWrap) signedInWrap.style.display = "none";
        if (formsWrap)    formsWrap.style.display = "block";
    }
}

// ==========================================
// 17. DB SYNC & REALTIME SUBSCRIPTIONS
// ==========================================
async function syncVouchersFromDb() {
    if (bb.isConfigured() && bb.isAuthenticated()) {
        try {
            const dbVouchers = await bb.fetchVouchers();
            if (Array.isArray(dbVouchers)) {
                userVouchers = dbVouchers;
                updateWalletUI();
                return;
            }
        } catch (err) {
            console.warn("[BloodBridge] Voucher sync error:", err.message);
        }
    }
    userVouchers = loadGuestJson("bb_guest_vouchers", []);
    updateWalletUI();
}

function setStatCounter(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    const num = Math.max(0, Number(value) || 0);
    el.dataset.target = String(num);
    animateCounter(el, num, "");
}

async function refreshLiveStats() {
    const totalUnits = bloodInventory.reduce((sum, item) => sum + (Number(item.units) || 0), 0);
    const centersCount = bloodInventory.filter(item => item.type === "Hospital" || item.type === "Blood Bank").length;
    const donorListingsCount = bloodInventory.filter(item => item.type === "Donor").length;
    const citiesCount = new Set(bloodInventory.map(item => String(item.city || "").trim().toLowerCase()).filter(Boolean)).size;

    const rpcStats = await bb.fetchPublicStats();
    const donors   = rpcStats ? Number(rpcStats.donors_count ?? donorListingsCount) : donorListingsCount;
    const centers  = rpcStats ? Number(rpcStats.centers_count ?? centersCount) : centersCount;
    const units    = rpcStats ? Number(rpcStats.units_count ?? totalUnits) : totalUnits;
    const cities   = rpcStats ? Number(rpcStats.cities_count ?? citiesCount) : citiesCount;
    const vouchers = rpcStats ? Number(rpcStats.vouchers_count ?? userVouchers.length) : userVouchers.length;

    setStatCounter("donorCounter", units);
    setStatCounter("livesCounter", donors);
    setStatCounter("hospitalCounter", centers);

    setStatCounter("stat1", donors);
    setStatCounter("stat2", centers);
    setStatCounter("stat3", units);
    setStatCounter("stat4", cities);
    setStatCounter("stat5", vouchers);
}

async function renderHomeOpenRequests() {
    const grid = document.getElementById("homeOpenRequestsGrid");
    const countBadge = document.getElementById("homeOpenReqCount");
    if (!grid) return;

    if (!bb.isConfigured()) {
        grid.innerHTML = `<div class="no-results"><p>Connect Supabase to browse live open blood requests.</p></div>`;
        return;
    }

    const alerts = await bb.fetchCriticalAlerts(24);
    const bgFilter = document.getElementById("homeReqBgFilter")?.value || "ALL";
    const urgFilter = document.getElementById("homeReqUrgFilter")?.value || "ALL";
    const filteredAlerts = alerts.filter(a => {
        const matchBg = bgFilter === "ALL" || a.blood_group === bgFilter;
        const matchUrg = urgFilter === "ALL" || a.urgency === urgFilter;
        return matchBg && matchUrg;
    });

    if (countBadge) countBadge.textContent = `${filteredAlerts.length} Open`;

    if (!filteredAlerts.length) {
        grid.innerHTML = `<div class="no-results" style="grid-column:1 / -1;"><p>No matching open blood requests right now. Need blood? Click <strong>Raise Blood Request</strong> above.</p></div>`;
        return;
    }

    const myOffersByReq = new Map();
    if (bb.isAuthenticated()) {
        const { data: myOffers } = await bb.getClient()
            .from("blood_request_offers")
            .select("id, request_id, status")
            .eq("donor_id", bb.getUser().id);
        (myOffers || []).forEach(o => myOffersByReq.set(o.request_id, o));
    }

    grid.innerHTML = filteredAlerts.map(a => {
        const myOffer = myOffersByReq.get(a.request_id);
        let actionHtml = `<button type="button" class="req-unit-btn" data-home-fulfill="${bb.escapeHtml(a.request_id)}">🙋 Fulfill Request</button>`;
        if (myOffer && myOffer.status !== "withdrawn") {
            actionHtml = `<a href="dashboard.html" class="copy-btn">Offer: ${bb.escapeHtml(myOffer.status)} →</a>`;
        }
        return `
            <div class="blood-result-card">
                <div class="rc-top-bar">
                    <span class="blood-badge">${bb.escapeHtml(a.blood_group)}</span>
                    <span class="units-badge units-badge-critical">
                        <span class="units-num">${bb.escapeHtml(a.units_needed)}</span>
                        <span class="units-label">Unit${Number(a.units_needed) !== 1 ? "s" : ""}</span>
                    </span>
                    <span class="urgency-mini ${a.urgency === "critical" ? "unit-critical" : "unit-low"}">${bb.escapeHtml(String(a.urgency || "urgent").toUpperCase())}</span>
                </div>
                <div class="rc-body">
                    <div class="rc-name-row">
                        <span class="rc-type-icon">🏥</span>
                        <h4 class="rc-name">${bb.escapeHtml(a.hospital_name)}</h4>
                    </div>
                    <div class="rc-info-grid" style="margin-top:10px;">
                        <div class="rc-info-item"><span class="rc-info-icon">📍</span><div><span class="rc-info-label">City</span><span class="rc-info-val">${bb.escapeHtml(a.city || "India")}</span></div></div>
                        <div class="rc-info-item"><span class="rc-info-icon">📌</span><div><span class="rc-info-label">Status</span><span class="rc-info-val">${bb.escapeHtml(a.status)}</span></div></div>
                    </div>
                </div>
                <div class="rc-footer">
                    <div class="rc-verified"><span class="verified-dot"></span> ${bb.escapeHtml(new Date(a.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }))}</div>
                    <div class="rc-actions">${actionHtml}</div>
                </div>
            </div>
        `;
    }).join("");
}

document.getElementById("homeOpenRequestsGrid")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-home-fulfill]");
    if (!btn) return;
    if (!bb.isAuthenticated()) {
        showToast("Sign in first to fulfill this request.", "warning");
        window.location.href = "login.html?redirect=index.html";
        return;
    }
    let phone = bb.getProfile()?.phone || "";
    if (!phone) {
        phone = (window.prompt("Enter your contact phone number so the requester can call you:") || "").trim();
    }
    if (!phone) {
        showToast("Phone number is required so the requester can contact you.", "warning");
        return;
    }
    btn.disabled = true;
    try {
        await bb.offerToFulfillRequest(btn.dataset.homeFulfill, phone, "Offered from Home feed");
        showToast("✅ Fulfill offer sent! The requester can now see your phone and accept.", "success", 5000);
        await renderHomeOpenRequests();
    } catch (err) {
        showToast(err.message || "Could not send fulfill offer.", "error", 4500);
        btn.disabled = false;
    }
});

document.getElementById("homeCreateRequestBtn")?.addEventListener("click", () => {
    setRequestTarget(null);
    openModal("requestModal");
});

document.getElementById("homeReqBgFilter")?.addEventListener("change", renderHomeOpenRequests);
document.getElementById("homeReqUrgFilter")?.addEventListener("change", renderHomeOpenRequests);

let deferredPwaPrompt = null;
const pwaInstallBtn = document.getElementById("pwaInstallBtn");
window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPwaPrompt = e;
    if (pwaInstallBtn) pwaInstallBtn.style.display = "inline-flex";
});
pwaInstallBtn?.addEventListener("click", async () => {
    if (!deferredPwaPrompt) return;
    deferredPwaPrompt.prompt();
    const choice = await deferredPwaPrompt.userChoice;
    deferredPwaPrompt = null;
    pwaInstallBtn.style.display = "none";
    if (choice?.outcome === "accepted") {
        showToast("📲 Blood Bridge installed! Open it anytime from your home screen.", "success", 3500);
    }
});
window.addEventListener("appinstalled", () => {
    deferredPwaPrompt = null;
    if (pwaInstallBtn) pwaInstallBtn.style.display = "none";
});

async function syncFromDatabase() {
    const invRes = await bb.fetchInventory(defaultInventory);
    bloodInventory = invRes.items;
    filterInventory();
    await syncVouchersFromDb();
    await refreshLiveStats();
    await renderHomeOpenRequests();
    await bb.refreshNotificationBadge();

    if (bb.isConfigured()) {
        const alerts = await bb.fetchCriticalAlerts(5);
        alerts.reverse().forEach(a => pushAlertToBanner(a, false));
    }
}

let realtimeUnsub = null;
function startRealtimeListeners() {
    if (realtimeUnsub) { realtimeUnsub(); realtimeUnsub = null; }
    if (!bb.isConfigured()) return;

    realtimeUnsub = bb.subscribeRealtime({
        onAlert: (payload) => {
            if (payload.new && (payload.new.urgency === "critical" || payload.new.urgency === "urgent")) {
                pushAlertToBanner(payload.new, payload.eventType === "INSERT");
                if (payload.eventType === "INSERT") {
                    bb.sendBrowserNotification(
                        `🚨 ${payload.new.blood_group} Blood Needed`,
                        `${payload.new.units_needed} unit(s) at ${payload.new.hospital_name}${payload.new.city ? ` (${payload.new.city})` : ""}`,
                        "dashboard.html"
                    );
                }
            }
            bb.refreshNotificationBadge();
            renderHomeOpenRequests();
        },
        onInventory: async () => {
            const invRes = await bb.fetchInventory(defaultInventory);
            bloodInventory = invRes.items;
            filterInventory();
            await refreshLiveStats();
        },
        onVoucher: async () => {
            await syncVouchersFromDb();
            await refreshLiveStats();
        },
        onOffer: (payload) => {
            if (payload.eventType === "INSERT" && payload.new) {
                showToast(`🙋 ${payload.new.donor_name} offered to donate! Open Dashboard to view contact.`, "success", 6000);
                bb.sendBrowserNotification("🙋 Donor Offer Received", `${payload.new.donor_name} offered to fulfill your blood request.`, "dashboard.html");
            }
            bb.refreshNotificationBadge();
            renderHomeOpenRequests();
        },
        onRequest: (payload) => {
            const uid = bb.getUser()?.id;
            if (!uid || !payload.new) return;
            if (payload.eventType === "INSERT" && payload.new.target_owner_id === uid) {
                showToast(`📩 Direct request from ${payload.new.patient_name} for ${payload.new.blood_group}! Open Dashboard to Accept or Fulfill.`, "warning", 7000);
                bb.sendBrowserNotification(
                    `📩 Direct Request: ${payload.new.blood_group}`,
                    `${payload.new.patient_name} at ${payload.new.hospital_name}`,
                    "dashboard.html"
                );
            } else if (payload.eventType === "UPDATE" && payload.new.requester_id === uid) {
                showToast(`🩸 Your ${payload.new.blood_group} request is now: ${String(payload.new.status).toUpperCase()}`, "info", 5000);
                bb.sendBrowserNotification(
                    `🩸 Request ${String(payload.new.status).toUpperCase()}`,
                    `Your ${payload.new.blood_group} blood request status changed to ${payload.new.status}.`,
                    "dashboard.html"
                );
            }
            bb.refreshNotificationBadge();
            renderHomeOpenRequests();
        }
    });
}

// ==========================================
// 18. TESTIMONIALS, FAQ, BINDINGS & SCROLL
// ==========================================
function initTestimonials() {
    const cards = document.querySelectorAll(".testimonial-card");
    const dotsEl = document.getElementById("testiDots");
    if (!cards.length || !dotsEl) return;

    let currentTesti = 0;
    dotsEl.innerHTML = Array.from(cards).map((_, i) => `<button class="testi-dot ${i === 0 ? "active" : ""}" data-idx="${i}"></button>`).join("");

    function showTesti(idx) {
        currentTesti = idx;
        cards.forEach((c, i) => {
            c.classList.toggle("active-testi", i === idx);
            c.style.display = i === idx ? "block" : "none";
        });
        dotsEl.querySelectorAll(".testi-dot").forEach((d, i) => d.classList.toggle("active", i === idx));
    }

    dotsEl.querySelectorAll(".testi-dot").forEach(dot => {
        dot.addEventListener("click", () => showTesti(parseInt(dot.dataset.idx, 10)));
    });

    showTesti(0);
    setInterval(() => showTesti((currentTesti + 1) % cards.length), 5000);
}

function initFAQ() {
    document.querySelectorAll(".faq-question").forEach(btn => {
        btn.addEventListener("click", () => {
            const item = btn.closest(".faq-item");
            const wasOpen = item.classList.contains("open");
            document.querySelectorAll(".faq-item").forEach(i => i.classList.remove("open"));
            if (!wasOpen) item.classList.add("open");
        });
    });
}

["openDonateBtn", "heroDonateBtn", "ctaDonateBtn", "footerDonateLink", "step1Btn"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        showDonateStep(1);
        openModal("donateModal");
    });
});

["aboutRequestBtn", "ctaRequestBtn", "footerRequestLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        openModal("requestModal");
    });
});

["openWalletBtn", "footerWalletLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        updateWalletUI();
        openModal("walletModal");
    });
});

document.getElementById("openNotifBtn")?.addEventListener("click", async () => {
    await bb.refreshNotificationBadge();
    openModal("notifModal");
});

document.getElementById("enableOsNotifBtn")?.addEventListener("click", async () => {
    try {
        const perm = await bb.requestBrowserNotificationPermission();
        showToast(perm === "granted" ? "🔔 Device alerts enabled!" : `Permission status: ${perm}`, perm === "granted" ? "success" : "info");
    } catch (err) {
        showToast(err.message || "Notifications unavailable.", "warning");
    }
});

["openLoginBtn", "footerLoginLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        if (!bb.isAuthenticated()) {
            window.location.href = "login.html?redirect=index.html";
            return;
        }
        updateAuthUI();
        openModal("loginModal");
    });
});

document.querySelectorAll(".compat-card").forEach(card => {
    card.addEventListener("click", () => {
        const bg = card.dataset.bg;
        document.getElementById("searchBloodGroup").value = bg;
        filterInventory();
        document.getElementById("availability")?.scrollIntoView({ behavior: "smooth" });
        showToast(`🔍 Filtering for ${bg} blood type…`, "info", 2500);
    });
});

function initScrollAnimations() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("in-view");
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.15 });

    document.querySelectorAll(".step-card, .compat-card, .about-content, .about-image, .testimonial-card, .faq-item, .stat-block").forEach(el => {
        observer.observe(el);
    });
}

// ==========================================
// 19. INITIALIZE APP
// ==========================================
async function initApp() {
    applyDarkMode(darkMode);
    await bb.init();

    const isGuestBrowse = sessionStorage.getItem("bb_guest_browse") === "1";
    if (!bb.isAuthenticated() && !isGuestBrowse) {
        window.location.replace("login.html?redirect=index.html");
        return;
    }

    initTicker();
    initCounters();
    initTestimonials();
    initFAQ();
    initScrollAnimations();

    document.getElementById("urgUrgent")?.closest(".urgency-opt")?.querySelector(".urgency-pill")?.classList.add("selected");

    bb.onAuthChange(async () => {
        updateAuthUI();
        await syncVouchersFromDb();
        startRealtimeListeners();
    });

    updateAuthUI();
    await syncFromDatabase();
    startRealtimeListeners();

    const screen = document.getElementById("loadingScreen");
    if (screen) setTimeout(() => screen.classList.add("hidden"), 450);

    if (window.location.hash === "#donate") {
        showDonateStep(1);
        openModal("donateModal");
    }
}
