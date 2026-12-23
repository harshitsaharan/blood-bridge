// ============================================================
// BLOOD BRIDGE — CAMPS.JS (Leaflet Map + Haversine Sorting)
// ============================================================
'use strict';

const bb = window.BloodBridgeService;
bb.registerServiceWorkerSafe();

let darkMode = localStorage.getItem('bb_dark') === 'true';
function applyDarkMode(enabled) {
    document.body.classList.toggle('dark-mode', enabled);
    const btn = document.getElementById('darkModeToggle');
    if (btn) btn.textContent = enabled ? '☀️' : '🌙';
    localStorage.setItem('bb_dark', String(enabled));
}
applyDarkMode(darkMode);
document.getElementById('darkModeToggle')?.addEventListener('click', () => {
    darkMode = !darkMode;
    applyDarkMode(darkMode);
});

const hamburgerBtn = document.getElementById('hamburgerBtn');
const navLinks = document.getElementById('navLinks');
hamburgerBtn?.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    hamburgerBtn.setAttribute('aria-expanded', String(open));
});

function showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const msg = document.createElement('span');
    msg.textContent = String(message);
    toast.appendChild(msg);
    container.appendChild(toast);
    setTimeout(() => toast.classList.add('toast-show'), 10);
    setTimeout(() => {
        toast.classList.remove('toast-show');
        setTimeout(() => toast.remove(), 400);
    }, duration);
}

const FALLBACK_CAMPS = [
    { id: 'c1', title: 'Connaught Place Mega Blood Drive', organizer: 'Indian Red Cross & Blood Bridge', city: 'Delhi', address: 'Central Park, Connaught Place, New Delhi', starts_at: new Date(Date.now() + 2 * 86400000).toISOString(), lat: 28.6315, lng: 77.2167, slots_total: 150 },
    { id: 'c2', title: 'Indirapuram Community Camp', organizer: 'Ghaziabad Lifesavers Guild', city: 'Ghaziabad', address: 'Shipra Mall Plaza, Indirapuram, Ghaziabad', starts_at: new Date(Date.now() + 4 * 86400000).toISOString(), lat: 28.6345, lng: 77.3698, slots_total: 100 },
    { id: 'c3', title: 'Bandra Kurla Civic Blood Camp', organizer: 'Lilavati Blood Foundation', city: 'Mumbai', address: 'BKC Grounds, Bandra East, Mumbai', starts_at: new Date(Date.now() + 3 * 86400000).toISOString(), lat: 19.0653, lng: 72.8680, slots_total: 180 },
    { id: 'c4', title: 'Cubbon Park Sunday Donor Drive', organizer: 'Bangalore Voluntary Donors', city: 'Bangalore', address: 'Cubbon Park Bandstand, Bengaluru', starts_at: new Date(Date.now() + 5 * 86400000).toISOString(), lat: 12.9763, lng: 77.5929, slots_total: 120 },
    { id: 'c5', title: 'Anna Nagar Youth Blood Camp', organizer: 'Chennai Health Collective', city: 'Chennai', address: 'Tower Park, Anna Nagar, Chennai', starts_at: new Date(Date.now() + 6 * 86400000).toISOString(), lat: 13.0850, lng: 80.2101, slots_total: 90 },
    { id: 'c6', title: 'Kothrud Civic Center Blood Drive', organizer: 'Pune Blood Network', city: 'Pune', address: 'Karve Statue Square, Kothrud, Pune', starts_at: new Date(Date.now() + 7 * 86400000).toISOString(), lat: 18.5074, lng: 73.8077, slots_total: 110 }
];

let map = null;
let markersLayer = null;
let allCamps = [];
let rsvpSummary = { counts: new Map(), myRsvps: new Set(), available: false };
const markersById = new Map();

function initMap() {
    const mapEl = document.getElementById('campsMap');
    if (!mapEl || typeof window.L === 'undefined') {
        if (mapEl) mapEl.innerHTML = '<div style="padding:32px; text-align:center; color:var(--text-muted);">Map tiles unavailable offline. Browse camp details on the right.</div>';
        return;
    }
    map = window.L.map('campsMap').setView([22.5937, 78.9629], 5);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    markersLayer = window.L.layerGroup().addTo(map);
}

function renderCamps() {
    const cityFilter = document.getElementById('campCityFilter')?.value.trim().toLowerCase() || '';
    const userCoords = bb.getUserCoords();

    let filtered = allCamps.filter(c => !cityFilter || String(c.city).toLowerCase() === cityFilter);
    filtered = filtered.map(c => {
        const km = userCoords ? bb.haversineKm(userCoords.lat, userCoords.lng, Number(c.lat), Number(c.lng)) : null;
        return { ...c, distanceKm: km };
    });

    if (userCoords) {
        filtered.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
    }

    if (markersLayer) {
        markersLayer.clearLayers();
        markersById.clear();
        filtered.forEach(c => {
            if (typeof c.lat === 'number' && typeof c.lng === 'number') {
                const taken = rsvpSummary.counts.get(String(c.id)) || 0;
                const remaining = Math.max(0, (Number(c.slots_total) || 100) - taken);
                const marker = window.L.marker([c.lat, c.lng]).addTo(markersLayer);
                marker.bindPopup(
                    `<strong>${bb.escapeHtml(c.title)}</strong><br>` +
                    `${bb.escapeHtml(c.organizer)}<br>` +
                    `${bb.escapeHtml(c.address)}<br>` +
                    `<em>${bb.escapeHtml(new Date(c.starts_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}</em><br>` +
                    `<strong>${remaining} / ${bb.escapeHtml(c.slots_total)} slots left</strong>`
                );
                markersById.set(String(c.id), marker);
            }
        });
        if (filtered.length > 0 && filtered.some(c => typeof c.lat === 'number')) {
            const bounds = window.L.latLngBounds(filtered.map(c => [c.lat, c.lng]));
            map.fitBounds(bounds.pad(0.25), { maxZoom: 12 });
        }
    }

    const listEl = document.getElementById('campsList');
    if (!listEl) return;
    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="camp-card"><h3>No camps found in this city</h3><p>Try selecting "All Cities" above.</p></div>`;
        return;
    }

    listEl.innerHTML = filtered.map(c => {
        const total = Number(c.slots_total) || 100;
        const taken = rsvpSummary.counts.get(String(c.id)) || 0;
        const remaining = Math.max(0, total - taken);
        const isRegistered = rsvpSummary.myRsvps.has(String(c.id));

        const rsvpBtnHtml = rsvpSummary.available
            ? (isRegistered
                ? `<button type="button" class="reset-btn" data-cancel-rsvp="${bb.escapeHtml(c.id)}">✓ RSVP Confirmed (Cancel)</button>`
                : (remaining > 0
                    ? `<button type="button" class="req-unit-btn" data-rsvp-camp="${bb.escapeHtml(c.id)}">🩸 1-Click RSVP</button>`
                    : `<span class="status-pill rejected">Camp Full</span>`))
            : `<a href="index.html#donate" class="req-unit-btn">🩸 Register for Camp</a>`;

        return `
        <article class="camp-card" data-camp-id="${bb.escapeHtml(c.id)}">
            <div style="display:flex; justify-content:space-between; align-items:start; gap:8px;">
                <h3>🏕️ ${bb.escapeHtml(c.title)}</h3>
                ${typeof c.distanceKm === 'number' ? `<span class="status-pill active">${c.distanceKm.toFixed(1)} km</span>` : ''}
            </div>
            <p><strong>Organizer:</strong> ${bb.escapeHtml(c.organizer)}</p>
            <p><strong>Location:</strong> ${bb.escapeHtml(c.address)}, ${bb.escapeHtml(c.city)}</p>
            <p><strong>Date:</strong> ${bb.escapeHtml(new Date(c.starts_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))} • <strong>${remaining} / ${bb.escapeHtml(total)}</strong> slots left</p>
            <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
                ${rsvpBtnHtml}
                <button type="button" class="reset-btn" data-pan-camp="${bb.escapeHtml(c.id)}">📍 Focus Map</button>
            </div>
        </article>`;
    }).join('');
}

document.getElementById('campsList')?.addEventListener('click', async (e) => {
    const rsvpBtn = e.target.closest('[data-rsvp-camp]');
    if (rsvpBtn) {
        if (!bb.isAuthenticated()) {
            showToast('Sign in on Home first to RSVP for this camp.', 'warning', 4000);
            return;
        }
        rsvpBtn.disabled = true;
        try {
            await bb.rsvpForCamp(rsvpBtn.dataset.rsvpCamp);
            rsvpSummary = await bb.fetchCampRsvpSummary();
            renderCamps();
            showToast('✅ Camp slot reserved! See you there.', 'success');
        } catch (err) {
            showToast(err.message || 'Could not RSVP.', 'error');
            rsvpBtn.disabled = false;
        }
        return;
    }

    const cancelBtn = e.target.closest('[data-cancel-rsvp]');
    if (cancelBtn) {
        cancelBtn.disabled = true;
        try {
            await bb.cancelCampRsvp(cancelBtn.dataset.cancelRsvp);
            rsvpSummary = await bb.fetchCampRsvpSummary();
            renderCamps();
            showToast('RSVP cancelled.', 'info');
        } catch (err) {
            showToast(err.message || 'Could not cancel RSVP.', 'error');
            cancelBtn.disabled = false;
        }
        return;
    }

    const panBtn = e.target.closest('[data-pan-camp]') || e.target.closest('[data-camp-id]');
    if (!panBtn || e.target.closest('a')) return;
    const id = panBtn.dataset.panCamp || panBtn.dataset.campId;
    const camp = allCamps.find(c => String(c.id) === String(id));
    if (camp && map) {
        map.setView([camp.lat, camp.lng], 13, { animate: true });
        markersById.get(String(id))?.openPopup();
    }
});

document.getElementById('campCityFilter')?.addEventListener('change', renderCamps);

document.getElementById('campsGpsBtn')?.addEventListener('click', async () => {
    try {
        const coords = await bb.requestUserLocation();
        if (map) {
            window.L?.circleMarker([coords.lat, coords.lng], { radius: 8, color: '#2563eb' })
                .addTo(map)
                .bindPopup('📍 Your Location');
        }
        renderCamps();
        showToast('📍 Sorted camps nearest to your location!', 'success');
    } catch (err) {
        showToast(err.message || 'Location permission denied.', 'warning');
    }
});

(async function bootstrapCamps() {
    initMap();
    await bb.init();
    const [res, rsvps] = await Promise.all([
        bb.fetchCamps(FALLBACK_CAMPS),
        bb.fetchCampRsvpSummary()
    ]);
    allCamps = res.camps;
    rsvpSummary = rsvps;
    renderCamps();
})();
