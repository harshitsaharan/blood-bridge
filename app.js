// ==========================================
// BLOOD BRIDGE — UPGRADED APP.JS
// Version 2.0 | Full Feature Implementation
// ==========================================

'use strict';

// ==========================================
// 1. STATE & MOCK DATA
// ==========================================
const TICKER_MESSAGES = [
    "🚨 Critical need for O- and B+ blood at City General Hospital, Delhi • Donate today & unlock your Free Blood Assurance Pass!",
    "🏥 Apollo Bangalore urgently needs AB- donors — only 2 units remain. Contact: 1800-123-4567",
    "❤️ 3 children at AIIMS require O+ blood. Walk-in donations accepted 7AM–9PM daily.",
    "📢 Blood donation camp at Connaught Place, Delhi — Sunday 8AM–2PM. Free health checkup for all donors!",
    "🎉 Blood Bridge has helped save 8,900+ lives this year. Join our donor community today!",
];

const defaultInventory = [
    { id: 1, name: "AIIMS Central Blood Bank", bloodGroup: "O-", city: "Delhi", units: 6, distance: "2.1 km", type: "Blood Bank", contact: "+91 11-2658-8500", lastUpdated: "2 mins ago" },
    { id: 2, name: "Apollo Lifesaver Center", bloodGroup: "A+", city: "Delhi", units: 14, distance: "3.8 km", type: "Hospital", contact: "+91 11-7179-1090", lastUpdated: "5 mins ago" },
    { id: 3, name: "Aarav Sharma (Verified Donor)", bloodGroup: "B+", city: "Mumbai", units: 1, distance: "1.5 km", type: "Donor", contact: "+91 98765 43210", lastUpdated: "Just now" },
    { id: 4, name: "Fortis Blood Repository", bloodGroup: "AB+", city: "Bangalore", units: 9, distance: "4.2 km", type: "Blood Bank", contact: "+91 80-6621-4444", lastUpdated: "10 mins ago" },
    { id: 5, name: "Red Cross Regional Hub", bloodGroup: "O+", city: "Delhi", units: 18, distance: "5.0 km", type: "Blood Bank", contact: "+91 11-2371-6424", lastUpdated: "1 min ago" },
    { id: 6, name: "Priya Verma (Verified Donor)", bloodGroup: "A-", city: "Pune", units: 1, distance: "2.9 km", type: "Donor", contact: "+91 94567 12345", lastUpdated: "15 mins ago" },
    { id: 7, name: "Manipal Hospital Blood Center", bloodGroup: "B-", city: "Bangalore", units: 4, distance: "6.3 km", type: "Hospital", contact: "+91 80-2502-4444", lastUpdated: "20 mins ago" },
    { id: 8, name: "Raju Patel (Verified Donor)", bloodGroup: "O+", city: "Ahmedabad", units: 1, distance: "0.8 km", type: "Donor", contact: "+91 97230 45678", lastUpdated: "30 mins ago" },
    { id: 9, name: "Max Super Specialty Hospital", bloodGroup: "AB-", city: "Delhi", units: 3, distance: "7.2 km", type: "Hospital", contact: "+91 11-2651-5050", lastUpdated: "8 mins ago" },
    { id: 10, name: "Sanjay Nagar Blood Bank", bloodGroup: "O-", city: "Jaipur", units: 7, distance: "4.5 km", type: "Blood Bank", contact: "+91 141-2601-234", lastUpdated: "12 mins ago" },
    { id: 11, name: "Meena Krishnan (Verified Donor)", bloodGroup: "B+", city: "Chennai", units: 1, distance: "3.1 km", type: "Donor", contact: "+91 93445 67890", lastUpdated: "5 mins ago" },
    { id: 12, name: "Lilavati Hospital Blood Bank", bloodGroup: "A+", city: "Mumbai", units: 11, distance: "2.6 km", type: "Hospital", contact: "+91 22-2675-1000", lastUpdated: "3 mins ago" },
];

// App State
let bloodInventory = JSON.parse(localStorage.getItem("bb_inventory")) || defaultInventory;
let userVouchers   = JSON.parse(localStorage.getItem("bb_vouchers")) || [];
let currentUser    = JSON.parse(localStorage.getItem("bb_user")) || null;
let currentPage    = 1;
let itemsPerPage   = 6;
let currentResults = [];
let darkMode       = localStorage.getItem("bb_dark") === "true";
let currentWalletTab = "active";
let donateFormStep = 1;

// ==========================================
// 2. UTILITY FUNCTIONS
// ==========================================

/** Generate a random voucher code */
function generateVoucherCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "BB-FREE-";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
}

/** Debounce utility */
function debounce(fn, delay) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

/** Format date nicely */
function formatDate(dateStr) {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

/** Format expiry date (2 years from now) */
function getExpiryDate() {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 2);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

/** Validate email */
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Validate phone */
function isValidPhone(phone) {
    return /^[0-9+\s\-]{10,15}$/.test(phone);
}

/** Animate counter */
function animateCounter(el, target, suffix = "+") {
    if (!el) return;
    let current = 0;
    const duration = 2000;
    const step = target / (duration / 16);
    const timer = setInterval(() => {
        current = Math.min(current + step, target);
        el.textContent = Math.floor(current).toLocaleString("en-IN") + (current >= target ? suffix : "");
        if (current >= target) clearInterval(timer);
    }, 16);
}

/** Save to localStorage */
function persist(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { /* quota exceeded */ }
}

// ==========================================
// 3. TOAST NOTIFICATIONS
// ==========================================
function showToast(message, type = "info", duration = 4000) {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;

    const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
    toast.innerHTML = `<span class="toast-icon">${icons[type] || "ℹ️"}</span><span>${message}</span><button class="toast-close" onclick="this.parentElement.remove()">✕</button>`;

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

// Close buttons via data-close
document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
});

// Overlay click to close
document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal(overlay.id);
    });
});

// ESC key to close modal
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllModals();
});

// ==========================================
// 5. LOADING SCREEN
// ==========================================
window.addEventListener("load", () => {
    const screen = document.getElementById("loadingScreen");
    if (screen) {
        setTimeout(() => screen.classList.add("hidden"), 1200);
    }
    initApp();
});

// ==========================================
// 6. EMERGENCY TICKER
// ==========================================
function initTicker() {
    const tickerEl = document.getElementById("tickerText");
    if (!tickerEl) return;
    let idx = 0;
    tickerEl.textContent = TICKER_MESSAGES[0];
    setInterval(() => {
        idx = (idx + 1) % TICKER_MESSAGES.length;
        tickerEl.style.opacity = "0";
        setTimeout(() => {
            tickerEl.textContent = TICKER_MESSAGES[idx];
            tickerEl.style.opacity = "1";
        }, 400);
    }, 5000);
}

document.getElementById("closeTickerBtn")?.addEventListener("click", () => {
    const ticker = document.getElementById("emergencyTicker");
    ticker.style.maxHeight = "0";
    ticker.style.opacity = "0";
    setTimeout(() => ticker.remove(), 400);
});

// ==========================================
// 7. NAVBAR — SCROLL EFFECTS & ACTIVE LINK
// ==========================================
const header = document.getElementById("mainHeader");

window.addEventListener("scroll", debounce(() => {
    // Sticky header style
    header?.classList.toggle("scrolled", window.scrollY > 60);

    // Back to top visibility
    document.getElementById("backToTop")?.classList.toggle("visible", window.scrollY > 400);

    // Active nav link
    const sections = document.querySelectorAll("section[id]");
    let current = "";
    sections.forEach(sec => {
        if (window.scrollY >= sec.offsetTop - 100) current = sec.id;
    });
    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle("active", link.getAttribute("href") === `#${current}`);
    });
}, 100));

// Hamburger menu
const hamburgerBtn = document.getElementById("hamburgerBtn");
const navLinks = document.getElementById("navLinks");
hamburgerBtn?.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    hamburgerBtn.setAttribute("aria-expanded", open);
    hamburgerBtn.classList.toggle("open", open);
});

// Close mobile menu on nav link click
navLinks?.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        hamburgerBtn?.setAttribute("aria-expanded", "false");
        hamburgerBtn?.classList.remove("open");
    });
});

// Back to top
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
    persist("bb_dark", enabled);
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
                const target = parseInt(el.dataset.target, 10);
                animateCounter(el, target);
                observer.unobserve(el);
            }
        });
    }, { threshold: 0.4 });

    document.querySelectorAll(".count-up, .stat-num").forEach(el => observer.observe(el));
}

// ==========================================
// 10. URGENCY BANNER
// ==========================================
document.getElementById("urgencyDonateBtn")?.addEventListener("click", () => {
    openModal("donateModal");
    document.getElementById("urgencyBanner")?.remove();
});

// ==========================================
// 11. BLOOD SEARCH & RESULTS
// ==========================================

/** Render inventory cards */
function renderInventory(list) {
    const container = document.getElementById("searchResults");
    const sortBar   = document.getElementById("sortBar");
    const pagination = document.getElementById("pagination");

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
        container.innerHTML = `
            <div class="no-results">
                <div class="no-results-icon">🔍</div>
                <h3>No matching blood units found</h3>
                <p>Try broadening your search or submit an urgent blood request.</p>
                <button class="primary-btn" onclick="openModal('requestModal')">Request Emergency Blood</button>
            </div>
        `;
        return;
    }

    pageItems.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "blood-result-card animate-fade-up";
        card.style.animationDelay = `${index * 0.07}s`;

        const urgencyClass = item.units <= 2 ? "unit-critical" : item.units <= 5 ? "unit-low" : "unit-ok";
        const urgencyLabel = item.units <= 2 ? "⚠️ Critically Low" : item.units <= 5 ? "⚡ Low Stock" : "✅ Available";

        card.innerHTML = `
            <div class="result-top">
                <div class="result-header">
                    <span class="blood-badge bg-${item.bloodGroup.replace("+","pos").replace("-","neg")}">${item.bloodGroup}</span>
                    <span class="verified-tag">✓ ${item.type}</span>
                </div>
                <div class="result-body">
                    <h4>${item.name}</h4>
                    <div class="result-meta">
                        <span>📍 ${item.city} • ${item.distance}</span>
                        <span class="${urgencyClass}">🩸 ${item.units} Unit${item.units !== 1 ? "s" : ""} • ${urgencyLabel}</span>
                        <span class="last-updated">🕐 Updated ${item.lastUpdated || "recently"}</span>
                    </div>
                </div>
            </div>
            <div class="result-actions">
                <button class="req-unit-btn" onclick="prefillRequest('${item.bloodGroup}', '${item.name.replace(/'/g, "\\'")}', '${item.city}')">
                    🩸 Request Unit
                </button>
                <a href="tel:${item.contact || ''}" class="call-btn" title="Call ${item.name}">📞</a>
            </div>
        `;
        container.appendChild(card);
    });
}

function renderPagination() {
    const pagination = document.getElementById("pagination");
    if (!pagination) return;
    const totalPages = Math.ceil(currentResults.length / itemsPerPage);
    if (totalPages <= 1) { pagination.innerHTML = ""; return; }

    let html = "";
    if (currentPage > 1) html += `<button class="page-btn" onclick="goToPage(${currentPage - 1})">‹ Prev</button>`;
    for (let i = 1; i <= totalPages; i++) {
        html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="goToPage(${i})">${i}</button>`;
    }
    if (currentPage < totalPages) html += `<button class="page-btn" onclick="goToPage(${currentPage + 1})">Next ›</button>`;
    pagination.innerHTML = html;
}

window.goToPage = function(page) {
    currentPage = page;
    renderPage();
    renderPagination();
    document.getElementById("availability")?.scrollIntoView({ behavior: "smooth", block: "start" });
};

/** Filter & search */
function filterInventory() {
    const group    = document.getElementById("searchBloodGroup").value;
    const city     = document.getElementById("searchLocation").value.trim().toLowerCase();
    const typeFilter = document.getElementById("searchType").value;

    const filtered = bloodInventory.filter(item => {
        const matchGroup = group === "ALL" || item.bloodGroup === group;
        const matchCity  = city === "" || item.city.toLowerCase().includes(city);
        const matchType  = typeFilter === "ALL" || item.type === typeFilter;
        return matchGroup && matchCity && matchType;
    });

    updateFilterChips(group, city, typeFilter);
    renderInventory(filtered);
}

function updateFilterChips(group, city, type) {
    const container = document.getElementById("filterChips");
    if (!container) return;
    const chips = [];
    if (group !== "ALL") chips.push(`<span class="chip" onclick="clearFilter('group')">🩸 ${group} ✕</span>`);
    if (city)            chips.push(`<span class="chip" onclick="clearFilter('city')">📍 ${city} ✕</span>`);
    if (type !== "ALL")  chips.push(`<span class="chip" onclick="clearFilter('type')">🏷️ ${type} ✕</span>`);
    container.innerHTML = chips.join("");
}

window.clearFilter = function(which) {
    if (which === "group") document.getElementById("searchBloodGroup").value = "ALL";
    if (which === "city")  document.getElementById("searchLocation").value = "";
    if (which === "type")  document.getElementById("searchType").value = "ALL";
    filterInventory();
};

/** Sort handler */
document.getElementById("sortSelect")?.addEventListener("change", (e) => {
    const val = e.target.value;
    let sorted = [...currentResults];
    if (val === "units-desc")     sorted.sort((a, b) => b.units - a.units);
    else if (val === "units-asc") sorted.sort((a, b) => a.units - b.units);
    else if (val === "name-asc")  sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (val === "distance-asc") sorted.sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
    currentResults = sorted;
    currentPage = 1;
    renderPage();
    renderPagination();
});

document.getElementById("searchBloodBtn")?.addEventListener("click", filterInventory);
document.getElementById("searchBloodGroup")?.addEventListener("change", filterInventory);
document.getElementById("searchType")?.addEventListener("change", filterInventory);
document.getElementById("searchLocation")?.addEventListener("input", debounce(filterInventory, 400));

document.getElementById("resetSearchBtn")?.addEventListener("click", () => {
    document.getElementById("searchBloodGroup").value = "ALL";
    document.getElementById("searchLocation").value   = "";
    document.getElementById("searchType").value       = "ALL";
    document.getElementById("filterChips").innerHTML  = "";
    renderInventory(bloodInventory);
    showToast("Filters cleared.", "info", 2000);
});

// Location autocomplete suggestions
const knownCities = ["Delhi", "Mumbai", "Bangalore", "Pune", "Chennai", "Hyderabad", "Kolkata", "Jaipur", "Ahmedabad", "Surat", "Lucknow", "Chandigarh"];

document.getElementById("searchLocation")?.addEventListener("input", function () {
    const val = this.value.trim().toLowerCase();
    const suggestionsEl = document.getElementById("locationSuggestions");
    if (!suggestionsEl) return;
    if (!val) { suggestionsEl.innerHTML = ""; suggestionsEl.classList.remove("show"); return; }

    const matches = knownCities.filter(c => c.toLowerCase().startsWith(val));
    if (matches.length === 0) { suggestionsEl.innerHTML = ""; suggestionsEl.classList.remove("show"); return; }

    suggestionsEl.innerHTML = matches.map(c =>
        `<div class="suggestion-item" onclick="selectCity('${c}')">${c}</div>`
    ).join("");
    suggestionsEl.classList.add("show");
});

window.selectCity = function(city) {
    document.getElementById("searchLocation").value = city;
    const suggestionsEl = document.getElementById("locationSuggestions");
    if (suggestionsEl) { suggestionsEl.innerHTML = ""; suggestionsEl.classList.remove("show"); }
    filterInventory();
};

document.addEventListener("click", (e) => {
    if (!e.target.closest(".input-group")) {
        document.getElementById("locationSuggestions")?.classList.remove("show");
    }
});

// ==========================================
// 12. DONATION FORM — MULTI-STEP
// ==========================================
function showDonateStep(step) {
    donateFormStep = step;
    document.querySelectorAll(".form-page").forEach(p => p.classList.remove("active"));
    document.getElementById(`donateStep${step}`)?.classList.add("active");

    // Update progress dots
    document.querySelectorAll(".form-step").forEach(s => {
        const sNum = parseInt(s.dataset.step);
        s.classList.toggle("active", sNum === step);
        s.classList.toggle("done", sNum < step);
    });

    // Populate review on step 3
    if (step === 3) populateDonationReview();
}

function populateDonationReview() {
    const reviewEl = document.getElementById("donationReview");
    if (!reviewEl) return;
    const name   = document.getElementById("donorName").value;
    const bg     = document.getElementById("donorBloodGroup").value;
    const city   = document.getElementById("donorCity").value;
    const phone  = document.getElementById("donorPhone").value;
    const type   = document.getElementById("donationType").value;
    const typeLabels = { completed: "✅ Donated Today", pledge: "📌 Voluntary Donor", camp: "🏕️ Camp Donation" };

    reviewEl.innerHTML = `
        <div class="review-row"><span>Name</span><strong>${name}</strong></div>
        <div class="review-row"><span>Blood Group</span><strong>${bg}</strong></div>
        <div class="review-row"><span>City</span><strong>${city}</strong></div>
        <div class="review-row"><span>Phone</span><strong>${phone}</strong></div>
        <div class="review-row"><span>Status</span><strong>${typeLabels[type] || type}</strong></div>
    `;
}

function validateDonateStep1() {
    let valid = true;
    const name  = document.getElementById("donorName").value.trim();
    const bg    = document.getElementById("donorBloodGroup").value;
    const city  = document.getElementById("donorCity").value.trim();
    const phone = document.getElementById("donorPhone").value.trim();

    document.getElementById("donorNameErr").textContent  = !name ? "Name is required." : "";
    document.getElementById("donorBGErr").textContent    = !bg   ? "Please select a blood group." : "";
    document.getElementById("donorCityErr").textContent  = !city ? "City is required." : "";
    document.getElementById("donorPhoneErr").textContent = !phone ? "Phone is required." : (!isValidPhone(phone) ? "Enter a valid phone number." : "");

    if (!name || !bg || !city || !phone || !isValidPhone(phone)) valid = false;
    return valid;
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

// Show/hide camp date input
document.getElementById("donationType")?.addEventListener("change", (e) => {
    const campGroup = document.getElementById("campDateGroup");
    if (campGroup) campGroup.style.display = e.target.value === "camp" ? "block" : "none";
});

// ==========================================
// 13. DONATION FORM SUBMIT
// ==========================================
document.getElementById("donateForm")?.addEventListener("submit", (e) => {
    e.preventDefault();

    const name       = document.getElementById("donorName").value.trim();
    const bloodGroup = document.getElementById("donorBloodGroup").value;
    const city       = document.getElementById("donorCity").value.trim();
    const phone      = document.getElementById("donorPhone").value.trim();
    const donationType = document.getElementById("donationType").value;
    const submitBtn  = document.getElementById("donateSubmitBtn");

    // Animate button
    submitBtn.textContent = "⏳ Processing…";
    submitBtn.disabled = true;

    setTimeout(() => {
        // Add donor to live inventory
        bloodInventory.unshift({
            id: Date.now(),
            name: `${name} (Verified Donor)`,
            bloodGroup,
            city,
            units: 1,
            distance: "1.2 km",
            type: "Donor",
            contact: phone,
            lastUpdated: "Just now"
        });
        persist("bb_inventory", bloodInventory);
        renderInventory(bloodInventory);

        closeModal("donateModal");
        e.target.reset();
        showDonateStep(1);
        submitBtn.textContent = "🩸 Submit & Unlock Reward";
        submitBtn.disabled = false;

        if (donationType === "completed") {
            const voucherCode = generateVoucherCode();
            const expiry = getExpiryDate();
            const newVoucher = {
                code: voucherCode,
                donorName: name,
                bloodGroup,
                city,
                date: new Date().toLocaleDateString("en-IN"),
                expiry,
                redeemed: false
            };

            userVouchers.unshift(newVoucher);
            persist("bb_vouchers", userVouchers);
            updateWalletUI();

            // Populate reward modal
            document.getElementById("rewardDonorName").textContent = name;
            document.getElementById("generatedVoucherCode").textContent = voucherCode;
            const expiryEl = document.getElementById("voucherExpiry");
            if (expiryEl) expiryEl.textContent = `Valid until: ${expiry}`;

            // Trigger confetti
            launchConfetti();
            openModal("rewardModal");
        } else if (donationType === "camp") {
            showToast(`🏕️ ${name}, your donation is scheduled. We'll remind you before the camp!`, "success", 5000);
        } else {
            showToast(`🩸 Thank you, ${name}! You are now registered as a voluntary ${bloodGroup} donor in ${city}.`, "success", 5000);
        }
    }, 800);
});

// ==========================================
// 14. CONFETTI ANIMATION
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

// ==========================================
// 15. VOUCHER COPY & SHARE
// ==========================================
function copyVoucherCode() {
    const code = document.getElementById("generatedVoucherCode")?.textContent;
    if (!code) return;
    navigator.clipboard.writeText(code).then(() => {
        showToast(`✅ Copied ${code} to clipboard!`, "success", 2500);
    }).catch(() => {
        // Fallback
        const ta = document.createElement("textarea");
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast(`✅ Copied ${code}!`, "success", 2500);
    });
}

document.getElementById("copyVoucherBtn")?.addEventListener("click", copyVoucherCode);
document.getElementById("copyInlineBtn")?.addEventListener("click", copyVoucherCode);

document.getElementById("shareVoucherBtn")?.addEventListener("click", () => {
    const code = document.getElementById("generatedVoucherCode")?.textContent;
    const text = `I just donated blood on Blood Bridge! 🩸 Use my referral code ${code} at any partner hospital for 1 FREE unit of blood. Join at bloodbridge.org`;
    if (navigator.share) {
        navigator.share({ title: "Blood Bridge — Free Blood Pass", text, url: "https://bloodbridge.org" })
            .catch(() => copyToClipboard(text));
    } else {
        navigator.clipboard.writeText(text).then(() => showToast("Share text copied to clipboard!", "success"));
    }
});

// ==========================================
// 16. WALLET — DONOR PASSES
// ==========================================
function updateWalletUI() {
    const activeVouchers  = userVouchers.filter(v => !v.redeemed);
    const badgeEl = document.getElementById("creditCountBadge");
    if (badgeEl) {
        badgeEl.textContent = activeVouchers.length;
        badgeEl.classList.toggle("badge-pulse", activeVouchers.length > 0);
    }

    // Summary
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

    // Update tab UI
    document.querySelectorAll(".wallet-tab").forEach(t => {
        t.classList.toggle("active", t.dataset.tab === tab);
    });

    if (list.length === 0) {
        walletContentEl.innerHTML = `
            <div class="wallet-empty">
                <div class="wallet-empty-icon">🎟️</div>
                <p>${tab === "active" ? "No active passes. Donate blood to earn one!" : "No redeemed passes yet."}</p>
                ${tab === "active" ? `<button class="primary-btn" onclick="closeModal('walletModal'); openModal('donateModal');">Donate Now</button>` : ""}
            </div>
        `;
        return;
    }

    walletContentEl.innerHTML = list.map(v => `
        <div class="wallet-item ${v.redeemed ? "redeemed" : ""}">
            <div class="wallet-item-info">
                <h4>🎟️ 1 Free Blood Unit (${v.bloodGroup})</h4>
                <p class="wallet-code">Code: <strong>${v.code}</strong></p>
                <p class="wallet-meta">Issued: ${v.date} • Expires: ${v.expiry || "N/A"}</p>
                <p class="wallet-meta">Donor: ${v.donorName} • ${v.city || ""}</p>
                <p class="wallet-perks">🩺 Free CBC Checkup • 💊 20% Pharmacy Discount</p>
            </div>
            <div class="wallet-item-actions">
                ${v.redeemed
                    ? `<span class="redeemed-badge">✓ REDEEMED</span>`
                    : `<button class="req-unit-btn" onclick="useVoucherInRequest('${v.code}', '${v.bloodGroup}')">Redeem</button>
                       <button class="copy-btn" onclick="copyCode('${v.code}')">📋</button>`
                }
            </div>
        </div>
    `).join("");
}

window.copyCode = function(code) {
    navigator.clipboard.writeText(code).then(() => showToast(`Copied ${code}!`, "success", 2000));
};

// Wallet tabs
document.querySelectorAll(".wallet-tab").forEach(tab => {
    tab.addEventListener("click", () => renderWalletTab(tab.dataset.tab));
});

// ==========================================
// 17. REQUEST BLOOD FORM
// ==========================================
window.prefillRequest = function(bloodGroup, hospital, city) {
    const bgEl = document.getElementById("reqBloodGroup");
    const hospEl = document.getElementById("reqHospital");
    if (bgEl) bgEl.value = bloodGroup;
    if (hospEl && hospital) hospEl.value = `${hospital}, ${city}`;

    // Auto-fill active voucher
    const activePass = userVouchers.find(v => !v.redeemed);
    if (activePass) {
        const voucherInput = document.getElementById("redeemVoucherInput");
        const voucherHint  = document.getElementById("voucherHint");
        if (voucherInput) voucherInput.value = activePass.code;
        if (voucherHint)  voucherHint.textContent = `✅ Active pass (${activePass.code}) auto-applied for 1 Free Unit!`;
        voucherHint?.classList.add("hint-success");
    }
    openModal("requestModal");
};

window.useVoucherInRequest = function(code, bloodGroup) {
    closeModal("walletModal");
    const bgEl = document.getElementById("reqBloodGroup");
    const vcEl = document.getElementById("redeemVoucherInput");
    const hintEl = document.getElementById("voucherHint");
    if (bgEl) bgEl.value = bloodGroup;
    if (vcEl) vcEl.value = code;
    if (hintEl) { hintEl.textContent = `✅ Pass (${code}) applied — 1 Free Unit unlocked!`; hintEl.classList.add("hint-success"); }
    openModal("requestModal");
};

// Verify voucher button
document.getElementById("verifyVoucherBtn")?.addEventListener("click", () => {
    const code = document.getElementById("redeemVoucherInput").value.trim().toUpperCase();
    const hintEl = document.getElementById("voucherHint");
    if (!code) { showToast("Enter a voucher code to verify.", "warning"); return; }

    const found = userVouchers.find(v => v.code === code);
    if (!found) {
        hintEl.textContent = "❌ Voucher code not found.";
        hintEl.classList.add("hint-error");
    } else if (found.redeemed) {
        hintEl.textContent = "⚠️ This voucher has already been redeemed.";
        hintEl.classList.remove("hint-success");
        hintEl.classList.add("hint-error");
    } else {
        hintEl.textContent = `✅ Valid pass for ${found.bloodGroup} blood! 1 Free Unit will be applied.`;
        hintEl.classList.remove("hint-error");
        hintEl.classList.add("hint-success");
    }
});

// Request form submit
document.getElementById("requestForm")?.addEventListener("submit", (e) => {
    e.preventDefault();

    const patient  = document.getElementById("patientName").value.trim();
    const group    = document.getElementById("reqBloodGroup").value;
    const hospital = document.getElementById("reqHospital").value.trim();
    const phone    = document.getElementById("reqContactPhone").value.trim();
    const units    = document.getElementById("reqUnits").value;
    const enteredCode = document.getElementById("redeemVoucherInput").value.trim().toUpperCase();
    const urgency  = document.querySelector('input[name="urgency"]:checked')?.value || "urgent";

    // Basic validation
    let valid = true;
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

    setTimeout(() => {
        let voucherApplied = false;
        if (enteredCode) {
            const vIdx = userVouchers.findIndex(v => v.code === enteredCode && !v.redeemed);
            if (vIdx !== -1) {
                userVouchers[vIdx].redeemed = true;
                persist("bb_vouchers", userVouchers);
                updateWalletUI();
                voucherApplied = true;
            } else {
                showToast("⚠️ Invalid or already redeemed voucher. Request submitted at standard rate.", "warning", 4000);
            }
        }

        // Populate confirm modal
        const urgencyLabels = { critical: "🚨 Critical — within 2 hours", urgent: "⚠️ Urgent — within 24 hours", planned: "📅 Planned — scheduled dispatch" };
        const confirmMsg = document.getElementById("confirmModalMsg");
        if (confirmMsg) {
            confirmMsg.innerHTML = `
                <strong>${units} unit(s) of ${group} blood</strong> requested for <strong>${patient}</strong>
                at <strong>${hospital}</strong>.<br>
                Priority: ${urgencyLabels[urgency]}<br>
                ${voucherApplied ? `<span class="voucher-applied-tag">✅ Voucher redeemed — 1 Free Unit applied!</span>` : ""}
            `;
        }

        closeModal("requestModal");
        e.target.reset();
        document.getElementById("voucherHint").textContent = "Have a Donor Pass? Enter your code to waive unit charges.";
        document.getElementById("voucherHint").className = "helper-text";
        submitBtn.textContent = "🚨 Submit Blood Request";
        submitBtn.disabled = false;
        openModal("confirmModal");
    }, 900);
});

// Urgency radio visual effect
document.querySelectorAll('input[name="urgency"]').forEach(radio => {
    radio.addEventListener("change", () => {
        document.querySelectorAll(".urgency-pill").forEach(p => p.classList.remove("selected"));
        radio.closest(".urgency-opt").querySelector(".urgency-pill")?.classList.add("selected");
    });
});

// ==========================================
// 18. LOGIN / REGISTER MODAL
// ==========================================
document.getElementById("tabLogin")?.addEventListener("click", () => {
    document.getElementById("loginFormWrap").style.display = "block";
    document.getElementById("registerFormWrap").style.display = "none";
    document.getElementById("tabLogin").classList.add("active");
    document.getElementById("tabRegister").classList.remove("active");
});

document.getElementById("tabRegister")?.addEventListener("click", () => {
    document.getElementById("loginFormWrap").style.display = "none";
    document.getElementById("registerFormWrap").style.display = "block";
    document.getElementById("tabRegister").classList.add("active");
    document.getElementById("tabLogin").classList.remove("active");
});

// Password visibility toggle
document.getElementById("toggleLoginPw")?.addEventListener("click", () => {
    const pwEl = document.getElementById("loginPassword");
    pwEl.type = pwEl.type === "password" ? "text" : "password";
});

document.getElementById("toggleRegPw")?.addEventListener("click", () => {
    const pwEl = document.getElementById("regPassword");
    pwEl.type = pwEl.type === "password" ? "text" : "password";
});

// Password strength meter
document.getElementById("regPassword")?.addEventListener("input", (e) => {
    const val = e.target.value;
    const fillEl = document.getElementById("pwFill");
    const labelEl = document.getElementById("pwLabel");
    if (!fillEl || !labelEl) return;

    let strength = 0;
    if (val.length >= 8)      strength++;
    if (/[A-Z]/.test(val))    strength++;
    if (/[0-9]/.test(val))    strength++;
    if (/[^A-Za-z0-9]/.test(val)) strength++;

    const levels = [
        { label: "", color: "transparent", width: "0%" },
        { label: "Weak",   color: "#ef4444", width: "25%" },
        { label: "Fair",   color: "#f97316", width: "50%" },
        { label: "Good",   color: "#eab308", width: "75%" },
        { label: "Strong", color: "#16a34a", width: "100%" },
    ];
    const lvl = levels[strength] || levels[0];
    fillEl.style.width = lvl.width;
    fillEl.style.background = lvl.color;
    labelEl.textContent = lvl.label;
    labelEl.style.color = lvl.color;
});

// Login form submit
document.getElementById("loginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const role  = document.getElementById("loginRole").value;

    if (!email || !isValidEmail(email)) {
        document.getElementById("loginEmailErr").textContent = "Enter a valid email address.";
        return;
    }
    document.getElementById("loginEmailErr").textContent = "";

    // Mock login — store session
    currentUser = { email, role };
    persist("bb_user", currentUser);

    // Update nav button
    const loginBtnText = document.getElementById("loginBtnText");
    if (loginBtnText) loginBtnText.textContent = role;

    closeModal("loginModal");
    showToast(`✅ Signed in as ${role}: ${email}`, "success", 4000);
});

// Register form submit
document.getElementById("registerForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name  = document.getElementById("regName").value.trim();
    const bg    = document.getElementById("regBloodGroup").value;
    const email = document.getElementById("regEmail").value.trim();
    const pw    = document.getElementById("regPassword").value;

    if (!name || !bg || !email || !isValidEmail(email) || pw.length < 8) {
        showToast("Please fill all fields correctly. Password must be 8+ characters.", "error");
        return;
    }

    currentUser = { email, name, bloodGroup: bg, role: "Donor" };
    persist("bb_user", currentUser);

    const loginBtnText = document.getElementById("loginBtnText");
    if (loginBtnText) loginBtnText.textContent = name;

    closeModal("loginModal");
    showToast(`🎉 Welcome, ${name}! Your account has been created. You're a registered ${bg} donor!`, "success", 5000);
});

// ==========================================
// 19. TESTIMONIALS CAROUSEL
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
        dot.addEventListener("click", () => showTesti(parseInt(dot.dataset.idx)));
    });

    showTesti(0);
    setInterval(() => showTesti((currentTesti + 1) % cards.length), 5000);
}

// ==========================================
// 20. FAQ ACCORDION
// ==========================================
function initFAQ() {
    document.querySelectorAll(".faq-question").forEach(btn => {
        btn.addEventListener("click", () => {
            const item = btn.closest(".faq-item");
            const wasOpen = item.classList.contains("open");

            // Close all
            document.querySelectorAll(".faq-item").forEach(i => i.classList.remove("open"));

            // Toggle current
            if (!wasOpen) item.classList.add("open");
        });
    });
}

// ==========================================
// 21. BUTTON BINDINGS
// ==========================================
// Donate buttons
["openDonateBtn", "heroDonateBtn", "ctaDonateBtn", "footerDonateLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        showDonateStep(1);
        openModal("donateModal");
    });
});

// Request buttons
["aboutRequestBtn", "ctaRequestBtn", "footerRequestLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        openModal("requestModal");
    });
});

// Wallet buttons
["openWalletBtn", "footerWalletLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
        e.preventDefault();
        updateWalletUI();
        openModal("walletModal");
    });
});

// Login button
document.getElementById("openLoginBtn")?.addEventListener("click", () => openModal("loginModal"));
document.getElementById("footerLoginLink")?.addEventListener("click", (e) => {
    e.preventDefault();
    openModal("loginModal");
});

// Step 1 donate button in How It Works
document.getElementById("step1Btn")?.addEventListener("click", (e) => {
    e.preventDefault();
    showDonateStep(1);
    openModal("donateModal");
});

// ==========================================
// 22. COMPATIBILITY SECTION — INTERACTIVITY
// ==========================================
document.querySelectorAll(".compat-card").forEach(card => {
    card.addEventListener("click", () => {
        const bg = card.dataset.bg;
        document.getElementById("searchBloodGroup").value = bg;
        filterInventory();
        document.getElementById("availability").scrollIntoView({ behavior: "smooth" });
        showToast(`🔍 Filtering for ${bg} blood type…`, "info", 2500);
    });
});

// ==========================================
// 23. ANIMATE SECTIONS ON SCROLL
// ==========================================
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
// 24. INITIALIZE APP
// ==========================================
function initApp() {
    // Apply dark mode
    applyDarkMode(darkMode);

    // Load user session
    if (currentUser) {
        const loginBtnText = document.getElementById("loginBtnText");
        if (loginBtnText) loginBtnText.textContent = currentUser.name || currentUser.role;
    }

    // Initialize modules
    initTicker();
    initCounters();
    initTestimonials();
    initFAQ();
    initScrollAnimations();

    // Render initial inventory
    renderInventory(bloodInventory);
    updateWalletUI();

    // Set urgency radio default visual
    document.getElementById("urgUrgent")?.closest(".urgency-opt")?.querySelector(".urgency-pill")?.classList.add("selected");

    // Live update ticker for inventory (simulate real-time)
    setInterval(() => {
        // Randomly update "lastUpdated" on a random item to simulate live data
        const idx = Math.floor(Math.random() * bloodInventory.length);
        bloodInventory[idx].lastUpdated = "Just now";
        // Silently update without re-rendering unless actively displayed
    }, 15000);

    console.log("🩸 Blood Bridge v2.0 loaded successfully.");
}
