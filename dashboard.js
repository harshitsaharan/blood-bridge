// ============================================================
// BLOOD BRIDGE — DASHBOARD.JS
// Profile sync, 56-day eligibility lock, QR verify/redeem,
// and Hospital/Admin verification queue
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

function showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const iSpan = document.createElement('span');
    iSpan.className = 'toast-icon';
    iSpan.textContent = icons[type] || 'ℹ️';
    const tSpan = document.createElement('span');
    tSpan.textContent = String(message);
    const cBtn = document.createElement('button');
    cBtn.className = 'toast-close';
    cBtn.textContent = '✕';
    cBtn.addEventListener('click', () => toast.remove());
    toast.append(iSpan, tSpan, cBtn);
    container.appendChild(toast);
    setTimeout(() => toast.classList.add('toast-show'), 10);
    setTimeout(() => {
        toast.classList.remove('toast-show');
        setTimeout(() => toast.remove(), 400);
    }, duration);
}

// ------------------------------------------------------------
// PROFILE & 56-DAY ELIGIBILITY
// ------------------------------------------------------------
function renderProfilePanel() {
    const user = bb.getUser();
    const profile = bb.getProfile();
    const guestBanner = document.getElementById('dashGuestBanner');
    const authLabel = document.getElementById('dashAuthLabel');
    const roleBadge = document.getElementById('dashRoleBadge');

    if (!user) {
        if (guestBanner) guestBanner.style.display = 'block';
        if (authLabel) authLabel.textContent = 'Sign In';
        if (roleBadge) { roleBadge.textContent = 'GUEST'; roleBadge.className = 'status-pill pending'; }
    } else {
        if (guestBanner) guestBanner.style.display = 'none';
        if (authLabel) authLabel.textContent = 'Sign Out';
        if (roleBadge) {
            const roleStr = `${profile?.role || 'donor'}${profile?.verified ? ' • verified' : ''}`;
            roleBadge.textContent = roleStr.toUpperCase();
            roleBadge.className = `status-pill ${profile?.verified ? 'verified' : 'pending'}`;
        }
    }

    const dashAdminBtn = document.getElementById('dashAdminBtn');
    if (dashAdminBtn) {
        const allowedAdmins = new Set(['harshitsaharan09@gmail.com', 'harshg987654321@gmail.com']);
        const isMainAdmin = profile?.role === 'admin' && allowedAdmins.has(String(user?.email || '').trim().toLowerCase());
        dashAdminBtn.style.display = isMainAdmin ? 'inline-flex' : 'none';
    }

    if (profile) {
        document.getElementById('profName').value = profile.full_name || '';
        document.getElementById('profBloodGroup').value = profile.blood_group || '';
        document.getElementById('profCity').value = profile.city || '';
        document.getElementById('profPhone').value = profile.phone || '';
        document.getElementById('profAvailable').checked = profile.is_available !== false;
    }

    const lastDonation = profile?.last_donation_at || (!user ? localStorage.getItem('bb_guest_last_donation') : null);
    const elig = bb.getEligibilityStatus(lastDonation);
    const eligBox = document.getElementById('dashEligSummary');
    const eligFill = document.getElementById('dashEligFill');
    if (eligFill) eligFill.style.width = `${elig.progressPct}%`;
    if (eligBox) {
        if (elig.locked) {
            eligBox.innerHTML = `⏳ <strong>56-Day Eligibility Lock Active:</strong> ${elig.daysRemaining} day(s) remaining (next eligible: <strong>${bb.escapeHtml(elig.nextEligibleAt?.toLocaleDateString('en-IN') || '')}</strong>).`;
        } else {
            eligBox.innerHTML = `✅ <strong>Eligible to Donate Today:</strong> ${lastDonation ? `Last donated ${elig.daysSince} day(s) ago.` : 'No recent donation lock on record.'}`;
        }
    }
}

document.getElementById('dashAuthBtn')?.addEventListener('click', async () => {
    if (bb.isAuthenticated()) {
        await bb.signOut();
        showToast('Signed out.', 'info');
        await refreshAll();
    } else {
        window.location.href = 'login.html?redirect=dashboard.html';
    }
});

document.getElementById('profGpsBtn')?.addEventListener('click', async () => {
    try {
        const coords = await bb.requestUserLocation();
        if (bb.isAuthenticated()) {
            await bb.updateProfile({ lat: coords.lat, lng: coords.lng });
        }
        showToast(`📍 Coordinates captured (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`, 'success');
    } catch (err) {
        showToast(err.message || 'Location permission denied.', 'warning');
    }
});

document.getElementById('dashProfileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!bb.isAuthenticated()) {
        showToast('Sign in first to save your cloud profile.', 'warning');
        return;
    }
    const btn = document.getElementById('saveProfBtn');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
        await bb.updateProfile({
            full_name: document.getElementById('profName').value,
            blood_group: document.getElementById('profBloodGroup').value,
            city: document.getElementById('profCity').value,
            phone: document.getElementById('profPhone').value,
            is_available: document.getElementById('profAvailable').checked
        });
        renderProfilePanel();
        showToast('✅ Profile synced to Supabase!', 'success');
    } catch (err) {
        showToast(err.message || 'Could not update profile.', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Save Profile';
    }
});

// ------------------------------------------------------------
// VOUCHERS & QR PASSES
// ------------------------------------------------------------
let lastLoadedVouchers = [];

async function renderVouchers() {
    const container = document.getElementById('dashVouchersList');
    const countBadge = document.getElementById('dashPassCount');
    if (!container) return;

    let vouchers = [];
    if (bb.isConfigured() && bb.isAuthenticated()) {
        try {
            vouchers = (await bb.fetchVouchers()) || [];
        } catch (err) {
            vouchers = [];
        }
    } else {
        try {
            vouchers = JSON.parse(localStorage.getItem('bb_guest_vouchers') || '[]');
        } catch (e) { vouchers = []; }
    }
    lastLoadedVouchers = vouchers;

    if (countBadge) countBadge.textContent = `${vouchers.length} Pass${vouchers.length !== 1 ? 'es' : ''}`;

    if (vouchers.length === 0) {
        container.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No Blood Assurance Passes yet. Log a completed donation to earn one!</p>`;
        return;
    }

    container.innerHTML = vouchers.map((v, idx) => `
        <div class="queue-item">
            <div>
                <strong>🎟️ ${bb.escapeHtml(v.code)} (${bb.escapeHtml(v.bloodGroup)})</strong>
                <span class="status-pill ${v.redeemed ? 'redeemed' : 'active'}" style="margin-left:6px;">
                    ${v.redeemed ? 'REDEEMED' : 'ACTIVE'}
                </span>
                <div class="queue-meta">Issued: ${bb.escapeHtml(v.date)} • Expires: ${bb.escapeHtml(v.expiry || 'N/A')}</div>
                ${v.redeemedHospital ? `<div class="queue-meta">Redeemed at: ${bb.escapeHtml(v.redeemedHospital)}</div>` : ''}
                <div id="dashQr-${idx}" class="wallet-qr-slot" style="display:none;"></div>
            </div>
            <div class="queue-actions">
                <button type="button" class="copy-btn" data-dash-qr="${idx}" data-token="${bb.escapeHtml(v.qrToken || v.code)}">QR Pass</button>
                <button type="button" class="copy-btn" data-dash-save="${idx}" title="Save Card PNG">⬇️</button>
                <button type="button" class="copy-btn" data-dash-cert="${idx}" title="Download Donor Certificate">🎓 Cert</button>
                <button type="button" class="reset-btn" data-dash-copy="${bb.escapeHtml(v.code)}">Copy</button>
            </div>
        </div>
    `).join('');
}

document.getElementById('dashVouchersList')?.addEventListener('click', (e) => {
    const qrBtn = e.target.closest('[data-dash-qr]');
    if (qrBtn) {
        const slot = document.getElementById(`dashQr-${qrBtn.dataset.dashQr}`);
        if (!slot) return;
        const hidden = slot.style.display === 'none';
        slot.style.display = hidden ? 'flex' : 'none';
        if (hidden && !slot.hasChildNodes()) {
            bb.renderQrCode(slot, bb.buildQrVerifyUrl(qrBtn.dataset.token), 120);
        }
        return;
    }
    const saveBtn = e.target.closest('[data-dash-save]');
    if (saveBtn) {
        const v = lastLoadedVouchers[Number(saveBtn.dataset.dashSave)];
        if (v) {
            bb.downloadPassCardPng({
                code: v.code,
                donorName: v.donorName,
                bloodGroup: v.bloodGroup,
                city: v.city,
                expiry: v.expiry,
                qrTokenOrCode: v.qrToken || v.code
            });
            showToast('⬇️ Saved Blood Assurance Pass PNG!', 'success', 2500);
        }
        return;
    }
    const certBtn = e.target.closest('[data-dash-cert]');
    if (certBtn) {
        const v = lastLoadedVouchers[Number(certBtn.dataset.dashCert)];
        if (v) {
            bb.downloadCertificatePng({
                code: v.code,
                donorName: v.donorName,
                bloodGroup: v.bloodGroup,
                city: v.city,
                issuedDate: v.date
            });
            showToast('🎓 Downloaded Lifesaver Appreciation Certificate!', 'success', 2800);
        }
        return;
    }
    const copyBtn = e.target.closest('[data-dash-copy]');
    if (copyBtn) {
        navigator.clipboard?.writeText(copyBtn.dataset.dashCopy)
            .then(() => showToast(`Copied ${copyBtn.dataset.dashCopy}`, 'success', 2000));
    }
});

// ------------------------------------------------------------
// QR VERIFIER & ATOMIC REDEMPTION
// ------------------------------------------------------------
async function runQrVerify(codeOrToken) {
    const resultEl = document.getElementById('qrVerifyResult');
    if (!codeOrToken) {
        showToast('Enter a voucher code or QR token.', 'warning');
        return;
    }
    if (!bb.isConfigured() || !bb.isAuthenticated()) {
        showToast('Sign in to verify and redeem vouchers on the server.', 'warning');
        return;
    }
    resultEl.style.display = 'block';
    resultEl.textContent = 'Verifying with Supabase RPC…';

    try {
        const res = await bb.verifyVoucher(codeOrToken);
        if (!res?.ok) {
            resultEl.innerHTML = `<span style="color:var(--error); font-weight:700;">❌ ${bb.escapeHtml(res?.message || 'Verification failed')}</span>`;
            return;
        }
        const v = res.voucher;
        resultEl.innerHTML = `
            <div class="review-row"><span>Voucher Code</span><strong>${bb.escapeHtml(v.code)}</strong></div>
            <div class="review-row"><span>Holder</span><strong>${bb.escapeHtml(v.donor_name)} (${bb.escapeHtml(v.blood_group)})</strong></div>
            <div class="review-row"><span>Status</span><span class="status-pill ${bb.escapeHtml(v.status)}">${bb.escapeHtml(v.status)}</span></div>
            <div class="review-row"><span>Expires</span><strong>${bb.escapeHtml(new Date(v.expires_at).toLocaleDateString('en-IN'))}</strong></div>
            ${res.valid
                ? `<button type="button" class="primary-btn full-width" id="atomicRedeemBtn" style="margin-top:12px;">✅ Redeem Atomically Now</button>`
                : `<p style="font-size:12px; color:var(--text-muted); margin-top:8px;">This pass cannot be redeemed (${bb.escapeHtml(v.status)}).</p>`
            }
        `;
        document.getElementById('atomicRedeemBtn')?.addEventListener('click', async () => {
            const hosp = document.getElementById('qrRedeemHospital').value.trim() || bb.getProfile()?.full_name || 'Partner Hospital';
            const btn = document.getElementById('atomicRedeemBtn');
            btn.disabled = true;
            btn.textContent = 'Redeeming…';
            try {
                const redeemRes = await bb.redeemVoucherAtomic(v.code, null, hosp);
                if (!redeemRes?.ok) {
                    showToast(redeemRes?.message || 'Redemption failed.', 'error');
                } else {
                    showToast(`🎟️ Voucher ${v.code} redeemed atomically!`, 'success');
                    await runQrVerify(v.code);
                    await renderVouchers();
                }
            } catch (err) {
                showToast(err.message || 'Redemption failed.', 'error');
            }
        });
    } catch (err) {
        resultEl.innerHTML = `<span style="color:var(--error);">❌ ${bb.escapeHtml(err.message)}</span>`;
    }
}

document.getElementById('qrVerifyBtn')?.addEventListener('click', () => {
    runQrVerify(document.getElementById('qrVerifyInput').value.trim());
});

// Optional camera QR scan via BarcodeDetector API
let activeStream = null;
document.getElementById('scanCameraQrBtn')?.addEventListener('click', async () => {
    const video = document.getElementById('qrCameraPreview');
    if (activeStream) {
        activeStream.getTracks().forEach(t => t.stop());
        activeStream = null;
        video.style.display = 'none';
        return;
    }
    if (!('BarcodeDetector' in window)) {
        showToast('Browser camera QR detection unavailable here — paste the voucher code or QR URL above.', 'info', 4500);
        return;
    }
    try {
        activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = activeStream;
        video.style.display = 'block';
        await video.play();
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

        const tick = async () => {
            if (!activeStream) return;
            try {
                const codes = await detector.detect(video);
                if (codes.length > 0) {
                    const raw = codes[0].rawValue || '';
                    let extracted = raw;
                    try {
                        const url = new URL(raw);
                        extracted = url.searchParams.get('verify') || raw;
                    } catch (e) {}
                    document.getElementById('qrVerifyInput').value = extracted;
                    activeStream.getTracks().forEach(t => t.stop());
                    activeStream = null;
                    video.style.display = 'none';
                    await runQrVerify(extracted);
                    return;
                }
            } catch (e) {}
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    } catch (err) {
        showToast('Camera access denied or unavailable.', 'warning');
    }
});

// ------------------------------------------------------------
// MY REQUESTS & HOSPITAL/ADMIN QUEUE
// ------------------------------------------------------------
async function renderIncomingDirectRequests() {
    const card = document.getElementById('dashIncomingDirectCard');
    const container = document.getElementById('dashIncomingDirectList');
    const badge = document.getElementById('incomingDirectBadge');
    if (!card || !container) return;

    if (!bb.isConfigured() || !bb.isAuthenticated()) {
        card.style.display = 'none';
        return;
    }

    const { data, error } = await bb.getClient()
        .from('blood_requests')
        .select('*')
        .eq('target_owner_id', bb.getUser().id)
        .in('status', ['open', 'matched', 'dispatched'])
        .order('created_at', { ascending: false });

    if (error || !data?.length) {
        card.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    card.style.display = 'block';
    if (badge) badge.textContent = `${data.length} Active`;

    container.innerHTML = data.map(r => `
        <div class="queue-item">
            <div>
                <strong>🩸 ${bb.escapeHtml(r.blood_group)} • ${bb.escapeHtml(r.units_needed)} unit(s) for ${bb.escapeHtml(r.patient_name)}</strong>
                <span class="status-pill ${bb.escapeHtml(r.status)}" style="margin-left:6px;">${bb.escapeHtml(r.status)}</span>
                <div class="queue-meta">${bb.escapeHtml(r.hospital_name)} • 📞 ${bb.escapeHtml(r.contact_phone)} • Urgency: ${bb.escapeHtml(r.urgency)}</div>
            </div>
            <div class="queue-actions">
                ${r.status === 'open' ? `<button type="button" class="copy-btn" data-direct-req="${bb.escapeHtml(r.id)}" data-direct-decision="accepted">✅ Accept &amp; Share Contact</button>` : ''}
                <button type="button" class="req-unit-btn" data-direct-req="${bb.escapeHtml(r.id)}" data-direct-decision="fulfilled">🩸 Mark Fulfilled</button>
                <button type="button" class="reset-btn" data-direct-req="${bb.escapeHtml(r.id)}" data-direct-decision="declined">✕ Decline</button>
            </div>
        </div>
    `).join('');
}

document.getElementById('dashIncomingDirectList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-direct-req]');
    if (!btn) return;
    btn.disabled = true;
    try {
        if (typeof bb.respondToDirectRequest === 'function') {
            await bb.respondToDirectRequest(btn.dataset.directReq, btn.dataset.directDecision);
        } else {
            const { data, error } = await bb.getClient().rpc('respond_to_direct_request', {
                p_request_id: btn.dataset.directReq,
                p_decision: btn.dataset.directDecision
            });
            if (error || !data?.ok) throw new Error(error?.message || data?.message || 'Action failed.');
        }
        const msg = btn.dataset.directDecision === 'accepted'
            ? '✅ Accepted! Requester can now see your contact.'
            : btn.dataset.directDecision === 'fulfilled'
                ? '🩸 Marked fulfilled and updated active availability!'
                : 'Request declined.';
        showToast(msg, 'success', 4000);
        await refreshAll();
    } catch (err) {
        showToast(err.message || 'Could not update request.', 'error');
        btn.disabled = false;
    }
});

async function renderMyRequests() {
    const container = document.getElementById('dashMyRequestsList');
    if (!container) return;
    if (!bb.isConfigured() || !bb.isAuthenticated()) {
        container.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">Sign in to track your live blood requests.</p>`;
        return;
    }
    const client = bb.getClient();
    const { data, error } = await client
        .from('blood_requests')
        .select('*')
        .eq('requester_id', bb.getUser().id)
        .order('created_at', { ascending: false });

    if (error || !data?.length) {
        container.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No blood requests submitted yet.</p>`;
        return;
    }

    const reqIds = data.map(r => r.id);
    const { data: offerRows } = await client
        .from('blood_request_offers')
        .select('*')
        .in('request_id', reqIds)
        .order('created_at', { ascending: false });

    const offersByReq = new Map();
    (offerRows || []).forEach(o => {
        const list = offersByReq.get(o.request_id) || [];
        list.push(o);
        offersByReq.set(o.request_id, list);
    });

    container.innerHTML = data.map(r => {
        const offers = offersByReq.get(r.id) || [];
        const offersHtml = offers.length
            ? `<div style="margin-top:10px; padding-top:10px; border-top:1px dashed var(--border-color); display:flex; flex-direction:column; gap:8px;">
                ${offers.map(o => `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px;">
                        <span>🙋 <strong>${bb.escapeHtml(o.donor_name)}</strong> (${bb.escapeHtml(o.donor_blood_group || 'Donor')}) • 📞 <strong>${bb.escapeHtml(o.donor_phone)}</strong> <span class="status-pill ${bb.escapeHtml(o.status)}">${bb.escapeHtml(o.status)}</span></span>
                        <span style="display:flex; gap:6px;">
                            ${o.status === 'offered' ? `<button type="button" class="copy-btn" data-offer-id="${bb.escapeHtml(o.id)}" data-offer-decision="accepted">✓ Accept</button>` : ''}
                            ${o.status !== 'completed' && o.status !== 'withdrawn' ? `<button type="button" class="req-unit-btn" data-offer-id="${bb.escapeHtml(o.id)}" data-offer-decision="completed">✅ Fulfilled</button>` : ''}
                        </span>
                    </div>
                `).join('')}
               </div>`
            : '';

        return `
        <div class="queue-item" style="display:block;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
                <div>
                    <strong>${bb.escapeHtml(r.blood_group)} • ${bb.escapeHtml(r.units_needed)} unit(s) — ${bb.escapeHtml(r.patient_name)}</strong>
                    <span class="status-pill ${bb.escapeHtml(r.status)}" style="margin-left:6px;">${bb.escapeHtml(r.status)}</span>
                    <div class="queue-meta">${bb.escapeHtml(r.hospital_name)} • Urgency: ${bb.escapeHtml(r.urgency)} ${r.voucher_redeemed ? '• 🎟️ Voucher Applied' : ''}</div>
                </div>
                <div class="queue-actions">
                    ${(r.status === 'open' || r.status === 'matched')
                        ? `<button type="button" class="req-unit-btn" data-fulfill-own-req="${bb.escapeHtml(r.id)}">✅ Fulfilled</button>
                           <button type="button" class="reset-btn" data-cancel-req="${bb.escapeHtml(r.id)}">Cancel</button>`
                        : ''}
                    <button type="button" class="reset-btn" data-delete-req="${bb.escapeHtml(r.id)}" title="Delete Request">🗑️ Delete</button>
                </div>
            </div>
            ${offersHtml}
        </div>`;
    }).join('');
}

document.getElementById('dashMyRequestsList')?.addEventListener('click', async (e) => {
    const offerBtn = e.target.closest('[data-offer-id]');
    if (offerBtn) {
        offerBtn.disabled = true;
        try {
            await bb.respondToDonorOffer(offerBtn.dataset.offerId, offerBtn.dataset.offerDecision);
            showToast(`Offer marked ${offerBtn.dataset.offerDecision}!`, 'success');
            await Promise.all([renderMyRequests(), renderOpenCommunityRequests()]);
        } catch (err) {
            showToast(err.message || 'Action failed.', 'error');
            offerBtn.disabled = false;
        }
        return;
    }

    const fulfillOwnBtn = e.target.closest('[data-fulfill-own-req]');
    if (fulfillOwnBtn) {
        fulfillOwnBtn.disabled = true;
        try {
            if (typeof bb.respondToDirectRequest === 'function') {
                await bb.respondToDirectRequest(fulfillOwnBtn.dataset.fulfillOwnReq, 'fulfilled');
            } else {
                const { data, error } = await bb.getClient().rpc('respond_to_direct_request', {
                    p_request_id: fulfillOwnBtn.dataset.fulfillOwnReq,
                    p_decision: 'fulfilled'
                });
                if (error || !data?.ok) throw new Error(error?.message || data?.message || 'Failed');
            }
            showToast('🩸 Request marked fulfilled!', 'success');
            await refreshAll();
        } catch (err) {
            showToast(err.message || 'Could not mark fulfilled.', 'error');
            fulfillOwnBtn.disabled = false;
        }
        return;
    }

    const delBtn = e.target.closest('[data-delete-req]');
    if (delBtn) {
        delBtn.disabled = true;
        try {
            if (typeof bb.deleteBloodRequest === 'function') {
                await bb.deleteBloodRequest(delBtn.dataset.deleteReq);
            } else {
                const { error } = await bb.getClient().from('blood_requests').delete().eq('id', delBtn.dataset.deleteReq);
                if (error) throw error;
            }
            showToast('🗑️ Request deleted.', 'info');
            await refreshAll();
        } catch (err) {
            showToast(err.message || 'Could not delete request.', 'error');
            delBtn.disabled = false;
        }
        return;
    }

    const btn = e.target.closest('[data-cancel-req]');
    if (!btn) return;
    const { data, error } = await bb.getClient().rpc('update_request_status', {
        p_request_id: btn.dataset.cancelReq,
        p_status: 'cancelled'
    });
    if (error || !data?.ok) {
        showToast(error?.message || data?.message || 'Could not cancel request.', 'error');
    } else {
        showToast('Request cancelled.', 'info');
        await Promise.all([renderMyRequests(), renderOpenCommunityRequests()]);
    }
});

async function renderFulfillerAssignments() {
    const card = document.getElementById('dashFulfillerAssignmentsCard');
    const container = document.getElementById('dashFulfillerAssignmentsList');
    const badge = document.getElementById('fulfillerAssignBadge');
    if (!card || !container) return;

    if (!bb.isConfigured() || !bb.isAuthenticated()) {
        card.style.display = 'none';
        return;
    }

    const rows = typeof bb.fetchFulfillerAssignments === 'function' ? await bb.fetchFulfillerAssignments() : [];
    if (!rows.length) {
        card.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    card.style.display = 'block';
    if (badge) badge.textContent = `${rows.length} Active`;

    container.innerHTML = rows.map(r => `
        <div class="queue-item">
            <div>
                <strong>🩸 ${bb.escapeHtml(r.blood_group)} • ${bb.escapeHtml(r.units_needed)}u for ${bb.escapeHtml(r.patient_name)}</strong>
                <span class="status-pill ${bb.escapeHtml(r.req_status)}" style="margin-left:6px;">${bb.escapeHtml(r.req_status)}</span>
                <div class="queue-meta">${bb.escapeHtml(r.hospital_name)} (${bb.escapeHtml(r.city || 'India')}) • Requester Phone: <strong>${bb.escapeHtml(r.contact_phone)}</strong></div>
            </div>
            <div class="queue-actions">
                <a href="tel:${bb.escapeHtml(bb.sanitizeTel(r.contact_phone))}" class="call-btn">📞 Call Requester</a>
                ${r.offer_status === 'accepted' && r.req_status !== 'fulfilled'
                    ? `<button type="button" class="req-unit-btn" data-fulfill-offer="${bb.escapeHtml(r.offer_id)}">🩸 Mark Fulfilled</button>`
                    : ''}
            </div>
        </div>
    `).join('');
}

document.getElementById('dashFulfillerAssignmentsList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-fulfill-offer]');
    if (!btn) return;
    btn.disabled = true;
    try {
        await bb.respondToDonorOffer(btn.dataset.fulfillOffer, 'completed');
        showToast('🩸 Request marked fulfilled! Thank you for saving a life.', 'success', 4500);
        await refreshAll();
    } catch (err) {
        showToast(err.message || 'Could not mark fulfilled.', 'error');
        btn.disabled = false;
    }
});

async function renderOpenCommunityRequests() {
    const container = document.getElementById('dashOpenRequestsList');
    const badge = document.getElementById('openReqBadge');
    if (!container) return;
    if (!bb.isConfigured()) {
        container.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">Connect Supabase to see live community requests.</p>`;
        return;
    }

    const alerts = await bb.fetchCriticalAlerts(20);
    if (badge) badge.textContent = `${alerts.length} Open`;

    if (!alerts.length) {
        container.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No open blood requests right now.</p>`;
        return;
    }

    const myOffersByReq = new Map();
    if (bb.isAuthenticated()) {
        const { data: myOffers } = await bb.getClient()
            .from('blood_request_offers')
            .select('id, request_id, status')
            .eq('donor_id', bb.getUser().id);
        (myOffers || []).forEach(o => myOffersByReq.set(o.request_id, o));
    }

    container.innerHTML = alerts.map(a => {
        const myOffer = myOffersByReq.get(a.request_id);
        let actionHtml = `<button type="button" class="req-unit-btn" data-fulfill-req="${bb.escapeHtml(a.request_id)}">🙋 I Can Donate</button>`;
        if (myOffer && myOffer.status !== 'withdrawn') {
            actionHtml = `<span class="status-pill ${bb.escapeHtml(myOffer.status)}">Offer: ${bb.escapeHtml(myOffer.status)}</span>` +
                (myOffer.status === 'offered' ? `<button type="button" class="reset-btn" data-withdraw-offer="${bb.escapeHtml(myOffer.id)}">Withdraw</button>` : '');
        }
        return `
            <div class="queue-item">
                <div>
                    <strong>🩸 ${bb.escapeHtml(a.blood_group)} • ${bb.escapeHtml(a.units_needed)} unit(s) — ${bb.escapeHtml(a.hospital_name)}</strong>
                    <span class="status-pill ${bb.escapeHtml(a.urgency)}" style="margin-left:6px;">${bb.escapeHtml(a.urgency)}</span>
                    <div class="queue-meta">${bb.escapeHtml(a.city || 'India')} • Status: ${bb.escapeHtml(a.status)} • ${bb.escapeHtml(new Date(a.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}</div>
                </div>
                <div class="queue-actions">${actionHtml}</div>
            </div>
        `;
    }).join('');
}

document.getElementById('dashOpenRequestsList')?.addEventListener('click', async (e) => {
    const fulfillBtn = e.target.closest('[data-fulfill-req]');
    if (fulfillBtn) {
        if (!bb.isAuthenticated()) {
            showToast('Sign in first to offer to donate.', 'warning');
            return;
        }
        let phone = bb.getProfile()?.phone || document.getElementById('profPhone')?.value?.trim() || '';
        if (!phone) {
            phone = window.prompt('Enter your contact phone number so the requester can reach you:') || '';
            phone = phone.trim();
        }
        if (!phone) {
            showToast('Phone number is required so the patient/requester can contact you.', 'warning');
            return;
        }
        fulfillBtn.disabled = true;
        try {
            await bb.offerToFulfillRequest(fulfillBtn.dataset.fulfillReq, phone, '');
            showToast('✅ Offer sent! The requester can now see your contact and accept.', 'success', 4500);
            await Promise.all([renderOpenCommunityRequests(), renderMyRequests()]);
        } catch (err) {
            showToast(err.message || 'Could not send donor offer.', 'error', 4500);
            fulfillBtn.disabled = false;
        }
        return;
    }

    const withdrawBtn = e.target.closest('[data-withdraw-offer]');
    if (withdrawBtn) {
        withdrawBtn.disabled = true;
        try {
            await bb.respondToDonorOffer(withdrawBtn.dataset.withdrawOffer, 'withdrawn');
            showToast('Offer withdrawn.', 'info');
            await renderOpenCommunityRequests();
        } catch (err) {
            showToast(err.message || 'Could not withdraw offer.', 'error');
            withdrawBtn.disabled = false;
        }
    }
});

async function renderStaffQueue() {
    const section = document.getElementById('dashStaffSection');
    const pendingBanner = document.getElementById('dashPendingHospitalBanner');
    const profile = bb.getProfile();

    if (pendingBanner) {
        pendingBanner.style.display = (profile?.role === 'hospital' && !profile?.verified) ? 'block' : 'none';
    }
    if (!section) return;
    if (!bb.isStaff()) {
        section.style.display = 'none';
        return;
    }
    section.style.display = 'block';

    const clearSampleBtn = document.getElementById('clearSampleStockBtn');
    if (clearSampleBtn) {
        clearSampleBtn.style.display = profile?.role === 'admin' ? 'inline-flex' : 'none';
    }

    const stockNameEl = document.getElementById('stockName');
    const stockCityEl = document.getElementById('stockCity');
    const stockPhoneEl = document.getElementById('stockPhone');
    if (stockNameEl && !stockNameEl.value && profile?.full_name) stockNameEl.value = profile.full_name;
    if (stockCityEl && !stockCityEl.value && profile?.city) stockCityEl.value = profile.city;
    if (stockPhoneEl && !stockPhoneEl.value && profile?.phone) stockPhoneEl.value = profile.phone;

    const client = bb.getClient();
    const pendingEl = document.getElementById('staffPendingVerifications');
    const reqEl = document.getElementById('staffRequestsQueue');
    const managedEl = document.getElementById('staffManagedStockList');

    // Managed live stock (admin sees all; verified hospital sees its own)
    if (managedEl) {
        let invQuery = client
            .from('blood_inventory')
            .select('id, owner_id, name, blood_group, city, units, source_type')
            .in('source_type', ['Hospital', 'Blood Bank'])
            .order('last_updated', { ascending: false })
            .limit(30);
        if (profile?.role !== 'admin') {
            invQuery = invQuery.eq('owner_id', bb.getUser().id);
        }
        const { data: stockRows } = await invQuery;
        if (!stockRows?.length) {
            managedEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No hospital stock rows published yet. Use the form on the left to add live units.</p>`;
        } else {
            managedEl.innerHTML = stockRows.map(s => `
                <div class="queue-item">
                    <div>
                        <strong>${bb.escapeHtml(s.blood_group)} • ${bb.escapeHtml(s.name)}</strong>
                        ${!s.owner_id ? '<span class="guest-tag">Sample Seed</span>' : ''}
                        <div class="queue-meta">${bb.escapeHtml(s.source_type)} • ${bb.escapeHtml(s.city)} • Units: <strong>${bb.escapeHtml(s.units)}</strong></div>
                    </div>
                    <div class="queue-actions">
                        <button type="button" class="copy-btn" data-stock-id="${bb.escapeHtml(s.id)}" data-next-units="${Math.max(0, Number(s.units) - 1)}">-1</button>
                        <button type="button" class="copy-btn" data-stock-id="${bb.escapeHtml(s.id)}" data-next-units="${Number(s.units) + 1}">+1</button>
                        ${(profile?.role === 'admin' || s.owner_id === bb.getUser()?.id)
                            ? `<button type="button" class="reset-btn" data-del-stock="${bb.escapeHtml(s.id)}">✕</button>`
                            : ''}
                    </div>
                </div>
            `).join('');
        }
    }

    const { data: pendingInv } = await client
        .from('blood_inventory')
        .select('*')
        .eq('verification_status', 'pending')
        .order('created_at', { ascending: false })
        .limit(20);

    let pendingProfiles = [];
    if (bb.getProfile()?.role === 'admin') {
        const { data: profRows } = await client
            .from('profiles')
            .select('id, full_name, email, role, city, verification_status')
            .eq('verification_status', 'pending')
            .eq('role', 'hospital')
            .limit(20);
        pendingProfiles = profRows || [];
    }

    const items = [
        ...(pendingProfiles.map(p => ({ kind: 'profile', id: p.id, title: `🏥 Hospital: ${p.full_name || p.email}`, sub: `${p.city || 'City N/A'} • ${p.email}` }))),
        ...((pendingInv || []).map(i => ({ kind: 'inventory', id: i.id, title: `🩸 ${i.name} (${i.blood_group})`, sub: `${i.source_type} • ${i.city} • ${i.units} unit(s)` })))
    ];

    if (items.length === 0) {
        pendingEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">All inventory &amp; hospital listings are verified.</p>`;
    } else {
        pendingEl.innerHTML = items.map(item => `
            <div class="queue-item">
                <div>
                    <strong>${bb.escapeHtml(item.title)}</strong>
                    <div class="queue-meta">${bb.escapeHtml(item.sub)}</div>
                </div>
                <div class="queue-actions">
                    <button type="button" class="req-unit-btn" data-verify-kind="${item.kind}" data-verify-id="${bb.escapeHtml(item.id)}" data-decision="verified">✓ Verify</button>
                    <button type="button" class="reset-btn" data-verify-kind="${item.kind}" data-verify-id="${bb.escapeHtml(item.id)}" data-decision="rejected">✕ Reject</button>
                </div>
            </div>
        `).join('');
    }

    const { data: staffReqs } = await client
        .from('blood_requests')
        .select('*')
        .in('status', ['open', 'matched', 'dispatched'])
        .order('created_at', { ascending: false })
        .limit(20);

    if (!staffReqs?.length) {
        reqEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No active blood requests in queue.</p>`;
    } else {
        reqEl.innerHTML = staffReqs.map(r => `
            <div class="queue-item">
                <div>
                    <strong>${bb.escapeHtml(r.blood_group)} • ${bb.escapeHtml(r.units_needed)}u — ${bb.escapeHtml(r.hospital_name)}</strong>
                    <span class="status-pill ${bb.escapeHtml(r.urgency)}" style="margin-left:6px;">${bb.escapeHtml(r.urgency)}</span>
                    <div class="queue-meta">Patient: ${bb.escapeHtml(r.patient_name)} • 📞 ${bb.escapeHtml(r.contact_phone)} • Status: ${bb.escapeHtml(r.status)}</div>
                </div>
                <div class="queue-actions">
                    <button type="button" class="copy-btn" data-req-id="${bb.escapeHtml(r.id)}" data-next-status="matched">Match</button>
                    <button type="button" class="copy-btn" data-req-id="${bb.escapeHtml(r.id)}" data-next-status="dispatched">Dispatch</button>
                    <button type="button" class="req-unit-btn" data-req-id="${bb.escapeHtml(r.id)}" data-next-status="fulfilled">Fulfill</button>
                </div>
            </div>
        `).join('');
    }
}

document.getElementById('staffPendingVerifications')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-verify-id]');
    if (!btn) return;
    const { data, error } = await bb.getClient().rpc('review_verification_item', {
        p_target_type: btn.dataset.verifyKind,
        p_target_id: btn.dataset.verifyId,
        p_decision: btn.dataset.decision
    });
    if (error || !data?.ok) {
        showToast(error?.message || data?.message || 'Verification action failed.', 'error');
    } else {
        showToast(`Marked as ${btn.dataset.decision}.`, 'success');
        await renderStaffQueue();
    }
});

document.getElementById('staffRequestsQueue')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-req-id]');
    if (!btn) return;
    const { data, error } = await bb.getClient().rpc('update_request_status', {
        p_request_id: btn.dataset.reqId,
        p_status: btn.dataset.nextStatus
    });
    if (error || !data?.ok) {
        showToast(error?.message || data?.message || 'Status update failed.', 'error');
    } else {
        showToast(`Request marked ${btn.dataset.nextStatus}.`, 'success');
        await renderStaffQueue();
    }
});

document.getElementById('staffStockForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('publishStockBtn');
    btn.disabled = true;
    btn.textContent = 'Publishing…';
    try {
        await bb.publishHospitalStock({
            name: document.getElementById('stockName').value,
            sourceType: document.getElementById('stockType').value,
            bloodGroup: document.getElementById('stockBloodGroup').value,
            units: document.getElementById('stockUnits').value,
            city: document.getElementById('stockCity').value,
            contactPublic: document.getElementById('stockPhone').value,
            address: document.getElementById('stockAddress').value
        });
        showToast('✅ Live hospital stock published!', 'success');
        document.getElementById('stockBloodGroup').value = '';
        await renderStaffQueue();
    } catch (err) {
        showToast(err.message || 'Could not publish stock.', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '+ Publish Live Stock';
    }
});

document.getElementById('staffManagedStockList')?.addEventListener('click', async (e) => {
    const unitBtn = e.target.closest('[data-stock-id]');
    if (unitBtn) {
        try {
            await bb.updateStockUnits(unitBtn.dataset.stockId, Number(unitBtn.dataset.nextUnits));
            showToast('Stock units updated.', 'success', 2000);
            await renderStaffQueue();
        } catch (err) {
            showToast(err.message || 'Update failed.', 'error');
        }
        return;
    }
    const delBtn = e.target.closest('[data-del-stock]');
    if (delBtn) {
        try {
            await bb.deleteStockEntry(delBtn.dataset.delStock);
            showToast('Stock entry deleted.', 'info', 2500);
            await renderStaffQueue();
        } catch (err) {
            showToast(err.message || 'Delete failed.', 'error');
        }
    }
});

document.getElementById('clearSampleStockBtn')?.addEventListener('click', async () => {
    try {
        await bb.clearSampleSeedStock();
        showToast('🗑️ Cleared unclaimed sample seed rows from live inventory.', 'success');
        await renderStaffQueue();
    } catch (err) {
        showToast(err.message || 'Could not clear sample rows.', 'error');
    }
});

document.getElementById('staffCampForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('publishCampBtn');
    btn.disabled = true;
    btn.textContent = 'Adding Camp…';
    try {
        await bb.createDonationCamp({
            title: document.getElementById('campTitle').value,
            organizer: document.getElementById('campOrganizer').value,
            city: document.getElementById('campCity').value,
            address: document.getElementById('campAddress').value,
            startsAt: document.getElementById('campStarts').value,
            endsAt: document.getElementById('campEnds').value
        });
        e.target.reset();
        showToast('🏕️ Donation camp added! It is now live on Camps Map.', 'success');
    } catch (err) {
        showToast(err.message || 'Could not add donation camp.', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '+ Add Donation Camp';
    }
});

async function refreshAll() {
    renderProfilePanel();
    await Promise.all([
        renderIncomingDirectRequests(),
        renderFulfillerAssignments(),
        renderVouchers(),
        renderMyRequests(),
        renderOpenCommunityRequests(),
        renderStaffQueue(),
        bb.refreshNotificationBadge()
    ]);
}

document.getElementById('openNotifBtn')?.addEventListener('click', async () => {
    await bb.refreshNotificationBadge();
    const modal = document.getElementById('notifModal');
    if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
});

document.getElementById('closeNotifModalBtn')?.addEventListener('click', () => {
    const modal = document.getElementById('notifModal');
    if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
    }
});

document.getElementById('notifModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'notifModal') {
        e.target.classList.remove('active');
        document.body.style.overflow = '';
    }
});

document.getElementById('enableOsNotifBtn')?.addEventListener('click', async () => {
    try {
        const perm = await bb.requestBrowserNotificationPermission();
        showToast(perm === 'granted' ? '🔔 Device alerts enabled!' : `Permission status: ${perm}`, perm === 'granted' ? 'success' : 'info');
    } catch (err) {
        showToast(err.message || 'Notifications unavailable.', 'warning');
    }
});

(async function bootstrapDashboard() {
    bb.onAuthChange(() => refreshAll());
    await bb.init();
    await refreshAll();

    // Check ?verify= query parameter from scanned QR pass
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get('verify');
    if (verifyParam) {
        const input = document.getElementById('qrVerifyInput');
        if (input) input.value = verifyParam;
        if (bb.isAuthenticated()) {
            await runQrVerify(verifyParam);
        }
    }

    bb.subscribeRealtime({
        onAlert: (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
                showToast(`🚨 ${payload.new.urgency.toUpperCase()}: ${payload.new.blood_group} at ${payload.new.hospital_name}`, 'warning', 6000);
                bb.sendBrowserNotification(
                    `🚨 ${payload.new.blood_group} Blood Needed`,
                    `${payload.new.units_needed} unit(s) at ${payload.new.hospital_name}`,
                    'dashboard.html'
                );
            }
            renderOpenCommunityRequests();
            renderStaffQueue();
            bb.refreshNotificationBadge();
        },
        onOffer: (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
                showToast(`🙋 ${payload.new.donor_name} offered to donate!`, 'success', 5500);
                bb.sendBrowserNotification('🙋 Donor Offer Received', `${payload.new.donor_name} offered to donate.`, 'dashboard.html');
            }
            renderMyRequests();
            renderFulfillerAssignments();
            renderOpenCommunityRequests();
            bb.refreshNotificationBadge();
        },
        onRequest: (payload) => {
            const uid = bb.getUser()?.id;
            if (payload.eventType === 'INSERT' && payload.new?.target_owner_id === uid) {
                showToast(`📩 New direct request for ${payload.new.blood_group} from ${payload.new.patient_name}!`, 'warning', 6000);
                bb.sendBrowserNotification(`📩 Direct Request: ${payload.new.blood_group}`, `${payload.new.patient_name} at ${payload.new.hospital_name}`, 'dashboard.html');
            } else if (payload.eventType === 'UPDATE' && payload.new?.requester_id === uid) {
                bb.sendBrowserNotification(`🩸 Request ${String(payload.new.status).toUpperCase()}`, `Your ${payload.new.blood_group} request is now ${payload.new.status}.`, 'dashboard.html');
            }
            renderIncomingDirectRequests();
            renderFulfillerAssignments();
            renderMyRequests();
            renderStaffQueue();
            bb.refreshNotificationBadge();
        },
        onVoucher: () => renderVouchers()
    });
})();
