// ============================================================
// BLOOD BRIDGE — ADMIN.JS
// Dedicated Admin Control Panel (RLS + Server RPC Enforced)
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

let cachedUsers = [];
let cachedInventory = [];
let cachedRequests = [];
let cachedOffersByReq = new Map();
let cachedVouchers = [];
let cachedCamps = [];
let cachedRsvpCounts = new Map();

const ADMIN_EMAILS = new Set([
    'harshitsaharan09@gmail.com',
    'harshg987654321@gmail.com'
]);

function isAllowedAdminEmail(email) {
    return ADMIN_EMAILS.has(String(email || '').trim().toLowerCase());
}

function updateAccessGate() {
    const user = bb.getUser();
    const profile = bb.getProfile();
    const authLabel = document.getElementById('adminAuthLabel');
    const gateCard = document.getElementById('adminGateCard');
    const gateTitle = document.getElementById('adminGateTitle');
    const gateDesc = document.getElementById('adminGateDesc');
    const gateBadge = document.getElementById('adminRoleBadge');
    const gateActions = document.getElementById('adminGateActions');
    const promoteHelp = document.getElementById('adminPromoteHelp');
    const promoteSql = document.getElementById('adminPromoteSql');
    const workspace = document.getElementById('adminWorkspace');
    const userEmail = String(user?.email || '').trim().toLowerCase();

    if (authLabel) authLabel.textContent = user ? 'Sign Out' : 'Sign In';

    if (!user) {
        if (gateCard) gateCard.style.display = 'block';
        if (workspace) workspace.style.display = 'none';
        if (gateTitle) gateTitle.textContent = '🔐 Admin Sign In Required';
        if (gateBadge) { gateBadge.textContent = 'SIGNED OUT'; gateBadge.className = 'status-pill pending'; }
        if (gateDesc) gateDesc.textContent = 'Restricted to authorized admin accounts only.';
        if (promoteHelp) promoteHelp.style.display = 'none';
        if (gateActions) {
            gateActions.innerHTML = `<a href="login.html?redirect=admin.html#admin" class="primary-btn">🛡️ Sign In as Admin</a>`;
        }
        return false;
    }

    const isAllowedAdmin = isAllowedAdminEmail(userEmail) && profile?.role === 'admin';
    if (!isAllowedAdmin) {
        if (gateCard) gateCard.style.display = 'block';
        if (workspace) workspace.style.display = 'none';
        if (gateTitle) gateTitle.textContent = '🚫 Authorized Admin Only';
        if (gateBadge) {
            gateBadge.textContent = (profile?.role || 'donor').toUpperCase();
            gateBadge.className = 'status-pill rejected';
        }
        if (!isAllowedAdminEmail(userEmail)) {
            if (gateDesc) {
                gateDesc.textContent = `Signed in as ${user.email || user.id}. Only authorized admin emails can access the Admin Panel.`;
            }
            if (promoteHelp) promoteHelp.style.display = 'none';
        } else {
            if (gateDesc) {
                gateDesc.textContent = `Signed in as ${userEmail}, but the profile role is currently "${profile?.role || 'donor'}". Run this once in Supabase SQL Editor:`;
            }
            if (promoteHelp && promoteSql) {
                promoteHelp.style.display = 'block';
                promoteSql.textContent = `UPDATE public.profiles\nSET role = 'admin', verified = true, verification_status = 'verified'\nWHERE lower(email) = '${userEmail}';`;
            }
        }
        if (gateActions) {
            gateActions.innerHTML = `<a href="dashboard.html" class="secondary-btn">Go to User Dashboard</a>`;
        }
        return false;
    }

    if (gateCard) gateCard.style.display = 'none';
    if (workspace) workspace.style.display = 'grid';
    return true;
}

document.getElementById('adminAuthBtn')?.addEventListener('click', async () => {
    if (bb.isAuthenticated()) {
        await bb.signOut();
        showToast('Signed out.', 'info');
        await loadAdminData();
    } else {
        window.location.href = 'login.html?redirect=admin.html';
    }
});

function renderSummaryBar() {
    const bar = document.getElementById('adminSummaryBar');
    if (!bar) return;
    const pendingHosp = cachedUsers.filter(u => u.role === 'hospital' && u.verification_status === 'pending').length;
    const openReqs = cachedRequests.filter(r => r.status === 'open' || r.status === 'matched').length;
    const totalUnits = cachedInventory.reduce((s, i) => s + (Number(i.units) || 0), 0);
    bar.innerHTML = `
        <div class="wallet-stat"><strong>${cachedUsers.length}</strong><span>Users</span></div>
        <div class="wallet-stat highlight"><strong>${pendingHosp}</strong><span>Pending Hospitals</span></div>
        <div class="wallet-stat"><strong>${totalUnits}</strong><span>Total Units</span></div>
        <div class="wallet-stat highlight"><strong>${openReqs}</strong><span>Active Requests</span></div>
        <div class="wallet-stat"><strong>${cachedVouchers.length}</strong><span>Vouchers</span></div>
        <div class="wallet-stat"><strong>${cachedCamps.length}</strong><span>Camps</span></div>
    `;
}

function renderUsersList() {
    const listEl = document.getElementById('adminUsersList');
    if (!listEl) return;
    const roleFilter = document.getElementById('adminUserFilter')?.value || 'ALL';
    const query = (document.getElementById('adminUserSearch')?.value || '').trim().toLowerCase();

    const filtered = cachedUsers.filter(u => {
        const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
        const text = `${u.full_name} ${u.email} ${u.city}`.toLowerCase();
        const matchQuery = !query || text.includes(query);
        return matchRole && matchQuery;
    });

    if (!filtered.length) {
        listEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No matching users found.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map(u => `
        <div class="queue-item" style="display:block;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                <div>
                    <strong>${bb.escapeHtml(u.full_name || u.email || 'User')}</strong>
                    <span class="status-pill ${bb.escapeHtml(u.verification_status)}" style="margin-left:6px;">${bb.escapeHtml(u.role)} • ${bb.escapeHtml(u.verification_status)}</span>
                    <div class="queue-meta">${bb.escapeHtml(u.email || '')} • ${bb.escapeHtml(u.blood_group || 'BG N/A')} • ${bb.escapeHtml(u.city || 'City N/A')}</div>
                </div>
                <div class="queue-actions">
                    ${u.verification_status !== 'verified' ? `<button type="button" class="req-unit-btn" data-user-verify="${bb.escapeHtml(u.id)}" data-decision="verified">✓ Verify</button>` : ''}
                    ${u.verification_status === 'pending' ? `<button type="button" class="reset-btn" data-user-verify="${bb.escapeHtml(u.id)}" data-decision="rejected">✕ Reject</button>` : ''}
                    <select data-user-role="${bb.escapeHtml(u.id)}" style="padding:4px 8px; border-radius:6px; border:1px solid var(--border-color); font-size:12px;">
                        <option value="donor" ${u.role === 'donor' ? 'selected' : ''}>donor</option>
                        <option value="hospital" ${u.role === 'hospital' ? 'selected' : ''}>hospital</option>
                        ${isAllowedAdminEmail(u.email) ? `<option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>` : ''}
                    </select>
                </div>
            </div>
        </div>
    `).join('');
}

function renderInventoryList() {
    const listEl = document.getElementById('adminInventoryList');
    const badge = document.getElementById('adminPendingInvBadge');
    if (!listEl) return;

    const pendingCount = cachedInventory.filter(i => i.verification_status === 'pending').length;
    if (badge) badge.textContent = `${pendingCount} Pending`;

    const query = (document.getElementById('adminInvSearch')?.value || '').trim().toLowerCase();
    const filtered = cachedInventory.filter(i => {
        if (!query) return true;
        return `${i.name} ${i.blood_group} ${i.city} ${i.source_type}`.toLowerCase().includes(query);
    });

    if (!filtered.length) {
        listEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No matching inventory entries.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map(i => `
        <div class="queue-item">
            <div>
                <strong>${bb.escapeHtml(i.blood_group)} • ${bb.escapeHtml(i.name)}</strong>
                ${!i.owner_id ? '<span class="guest-tag">Sample Seed</span>' : ''}
                <span class="status-pill ${bb.escapeHtml(i.verification_status)}" style="margin-left:6px;">${bb.escapeHtml(i.verification_status)}</span>
                <div class="queue-meta">${bb.escapeHtml(i.source_type)} • ${bb.escapeHtml(i.city)} • Units: <strong>${bb.escapeHtml(i.units)}</strong></div>
            </div>
            <div class="queue-actions">
                ${i.verification_status !== 'verified' ? `<button type="button" class="req-unit-btn" data-inv-verify="${bb.escapeHtml(i.id)}" data-decision="verified">✓ Verify</button>` : ''}
                <button type="button" class="copy-btn" data-inv-units="${bb.escapeHtml(i.id)}" data-next-units="${Math.max(0, Number(i.units) - 1)}">-1</button>
                <button type="button" class="copy-btn" data-inv-units="${bb.escapeHtml(i.id)}" data-next-units="${Number(i.units) + 1}">+1</button>
                <button type="button" class="reset-btn" data-inv-del="${bb.escapeHtml(i.id)}" title="Delete">🗑️</button>
            </div>
        </div>
    `).join('');
}

function renderRequestsList() {
    const listEl = document.getElementById('adminRequestsList');
    if (!listEl) return;
    const statusFilter = document.getElementById('adminReqFilter')?.value || 'ALL';
    const filtered = cachedRequests.filter(r => statusFilter === 'ALL' || r.status === statusFilter);

    if (!filtered.length) {
        listEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No matching blood requests.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map(r => {
        const offers = cachedOffersByReq.get(r.id) || [];
        const offersInfo = offers.length
            ? `<div class="queue-meta" style="margin-top:6px;">Offers: ${offers.map(o => `${bb.escapeHtml(o.donor_name)} (${bb.escapeHtml(o.status)})`).join(', ')}</div>`
            : '';
        return `
        <div class="queue-item">
            <div>
                <strong>${bb.escapeHtml(r.blood_group)} • ${bb.escapeHtml(r.units_needed)}u — ${bb.escapeHtml(r.patient_name)}</strong>
                <span class="status-pill ${bb.escapeHtml(r.urgency)}" style="margin-left:6px;">${bb.escapeHtml(r.urgency)}</span>
                <span class="status-pill ${bb.escapeHtml(r.status)}" style="margin-left:6px;">${bb.escapeHtml(r.status)}</span>
                <div class="queue-meta">${bb.escapeHtml(r.hospital_name)} • 📞 ${bb.escapeHtml(r.contact_phone)} ${r.voucher_redeemed ? '• 🎟️ Voucher Applied' : ''}</div>
                ${offersInfo}
            </div>
            <div class="queue-actions">
                <button type="button" class="copy-btn" data-adm-req="${bb.escapeHtml(r.id)}" data-status="matched">Match</button>
                <button type="button" class="copy-btn" data-adm-req="${bb.escapeHtml(r.id)}" data-status="dispatched">Dispatch</button>
                <button type="button" class="req-unit-btn" data-adm-req="${bb.escapeHtml(r.id)}" data-status="fulfilled">Fulfill</button>
                <button type="button" class="reset-btn" data-adm-del-req="${bb.escapeHtml(r.id)}" title="Delete">🗑️</button>
            </div>
        </div>`;
    }).join('');
}

function renderVouchersList() {
    const listEl = document.getElementById('adminVouchersList');
    const countEl = document.getElementById('adminVoucherCount');
    if (countEl) countEl.textContent = `${cachedVouchers.length} Total`;
    if (!listEl) return;

    if (!cachedVouchers.length) {
        listEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No vouchers issued yet.</p>`;
        return;
    }

    listEl.innerHTML = cachedVouchers.map(v => `
        <div class="queue-item">
            <div>
                <strong>🎟️ ${bb.escapeHtml(v.code)} (${bb.escapeHtml(v.blood_group)})</strong>
                <span class="status-pill ${bb.escapeHtml(v.status)}" style="margin-left:6px;">${bb.escapeHtml(v.status)}</span>
                <div class="queue-meta">${bb.escapeHtml(v.donor_name)} • ${bb.escapeHtml(v.city || '')} ${v.redeemed_hospital ? `• Redeemed: ${bb.escapeHtml(v.redeemed_hospital)}` : ''}</div>
            </div>
            <div class="queue-actions">
                ${v.status === 'active' ? `<button type="button" class="req-unit-btn" data-adm-redeem="${bb.escapeHtml(v.code)}">Redeem</button>` : ''}
            </div>
        </div>
    `).join('');
}

function renderCampsList() {
    const listEl = document.getElementById('adminCampsList');
    if (!listEl) return;
    if (!cachedCamps.length) {
        listEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">No donation camps created yet.</p>`;
        return;
    }
    listEl.innerHTML = cachedCamps.map(c => {
        const taken = cachedRsvpCounts.get(String(c.id)) || 0;
        return `
        <div class="queue-item">
            <div>
                <strong>🏕️ ${bb.escapeHtml(c.title)}</strong>
                <div class="queue-meta">${bb.escapeHtml(c.city)} • ${taken} / ${bb.escapeHtml(c.slots_total)} RSVPs</div>
            </div>
            <div class="queue-actions">
                <button type="button" class="reset-btn" data-adm-del-camp="${bb.escapeHtml(c.id)}">🗑️</button>
            </div>
        </div>`;
    }).join('');
}

async function loadAdminData() {
    if (!updateAccessGate()) return;
    const client = bb.getClient();
    const [uRes, iRes, rRes, oRes, vRes, cRes, rsvpRes] = await Promise.all([
        client.from('profiles').select('*').order('created_at', { ascending: false }).limit(100),
        client.from('blood_inventory').select('*').order('last_updated', { ascending: false }).limit(100),
        client.from('blood_requests').select('*').order('created_at', { ascending: false }).limit(100),
        client.from('blood_request_offers').select('*').order('created_at', { ascending: false }).limit(100),
        client.from('vouchers').select('*').order('issued_at', { ascending: false }).limit(100),
        client.from('donation_camps').select('*').order('starts_at', { ascending: true }).limit(50),
        bb.fetchCampRsvpSummary()
    ]);

    cachedUsers = uRes.data || [];
    cachedInventory = iRes.data || [];
    cachedRequests = rRes.data || [];
    cachedVouchers = vRes.data || [];
    cachedCamps = cRes.data || [];
    cachedRsvpCounts = rsvpRes.counts || new Map();

    cachedOffersByReq = new Map();
    (oRes.data || []).forEach(o => {
        const list = cachedOffersByReq.get(o.request_id) || [];
        list.push(o);
        cachedOffersByReq.set(o.request_id, list);
    });

    renderSummaryBar();
    renderUsersList();
    renderInventoryList();
    renderRequestsList();
    renderVouchersList();
    renderCampsList();
}

function exportCsvFile(filename, headers, rows) {
    const escapeCell = (val) => {
        let s = String(val ?? '');
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
        headers.map(escapeCell).join(','),
        ...rows.map(row => row.map(escapeCell).join(','))
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Event handlers
document.getElementById('adminRefreshBtn')?.addEventListener('click', loadAdminData);
document.getElementById('adminUserFilter')?.addEventListener('change', renderUsersList);
document.getElementById('adminUserSearch')?.addEventListener('input', renderUsersList);
document.getElementById('adminInvSearch')?.addEventListener('input', renderInventoryList);
document.getElementById('adminReqFilter')?.addEventListener('change', renderRequestsList);

document.getElementById('exportUsersCsvBtn')?.addEventListener('click', () => {
    exportCsvFile(
        'blood-bridge-users.csv',
        ['Name', 'Email', 'Role', 'Blood Group', 'City', 'Verification', 'Created At'],
        cachedUsers.map(u => [u.full_name, u.email, u.role, u.blood_group, u.city, u.verification_status, u.created_at])
    );
    showToast('📥 Exported Users CSV.', 'success', 2200);
});

document.getElementById('exportInvCsvBtn')?.addEventListener('click', () => {
    exportCsvFile(
        'blood-bridge-inventory.csv',
        ['Name', 'Source Type', 'Blood Group', 'Units', 'City', 'Verification', 'Sample Seed', 'Last Updated'],
        cachedInventory.map(i => [i.name, i.source_type, i.blood_group, i.units, i.city, i.verification_status, i.owner_id ? 'No' : 'Yes', i.last_updated])
    );
    showToast('📥 Exported Inventory CSV.', 'success', 2200);
});

document.getElementById('exportReqCsvBtn')?.addEventListener('click', () => {
    exportCsvFile(
        'blood-bridge-requests.csv',
        ['Patient', 'Blood Group', 'Units Needed', 'Hospital', 'Urgency', 'Status', 'Phone', 'Created At'],
        cachedRequests.map(r => [r.patient_name, r.blood_group, r.units_needed, r.hospital_name, r.urgency, r.status, r.contact_phone, r.created_at])
    );
    showToast('📥 Exported Blood Requests CSV.', 'success', 2200);
});

document.getElementById('adminClearSampleBtn')?.addEventListener('click', async () => {
    try {
        await bb.clearSampleSeedStock();
        showToast('🗑️ Cleared unclaimed sample seed rows.', 'success');
        await loadAdminData();
    } catch (err) {
        showToast(err.message || 'Could not clear sample rows.', 'error');
    }
});

document.getElementById('adminUsersList')?.addEventListener('click', async (e) => {
    const verifyBtn = e.target.closest('[data-user-verify]');
    if (!verifyBtn) return;
    verifyBtn.disabled = true;
    const { data, error } = await bb.getClient().rpc('review_verification_item', {
        p_target_type: 'profile',
        p_target_id: verifyBtn.dataset.userVerify,
        p_decision: verifyBtn.dataset.decision
    });
    if (error || !data?.ok) {
        showToast(error?.message || data?.message || 'Action failed.', 'error');
        verifyBtn.disabled = false;
    } else {
        showToast(`Profile marked ${verifyBtn.dataset.decision}.`, 'success');
        await loadAdminData();
    }
});

document.getElementById('adminUsersList')?.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-user-role]');
    if (!sel) return;
    const nextRole = sel.value;
    const { error } = await bb.getClient()
        .from('profiles')
        .update({ role: nextRole })
        .eq('id', sel.dataset.userRole);
    if (error) {
        showToast(error.message || 'Role update failed.', 'error');
    } else {
        showToast(`Role updated to ${nextRole}.`, 'success');
        await loadAdminData();
    }
});

document.getElementById('adminInventoryList')?.addEventListener('click', async (e) => {
    const verifyBtn = e.target.closest('[data-inv-verify]');
    if (verifyBtn) {
        verifyBtn.disabled = true;
        const { data, error } = await bb.getClient().rpc('review_verification_item', {
            p_target_type: 'inventory',
            p_target_id: verifyBtn.dataset.invVerify,
            p_decision: verifyBtn.dataset.decision
        });
        if (error || !data?.ok) {
            showToast(error?.message || data?.message || 'Verify failed.', 'error');
            verifyBtn.disabled = false;
        } else {
            showToast('Inventory verified!', 'success');
            await loadAdminData();
        }
        return;
    }
    const unitBtn = e.target.closest('[data-inv-units]');
    if (unitBtn) {
        try {
            await bb.updateStockUnits(unitBtn.dataset.invUnits, Number(unitBtn.dataset.nextUnits));
            showToast('Units updated.', 'success', 2000);
            await loadAdminData();
        } catch (err) {
            showToast(err.message || 'Update failed.', 'error');
        }
        return;
    }
    const delBtn = e.target.closest('[data-inv-del]');
    if (delBtn) {
        try {
            await bb.deleteStockEntry(delBtn.dataset.invDel);
            showToast('Inventory entry deleted.', 'info');
            await loadAdminData();
        } catch (err) {
            showToast(err.message || 'Delete failed.', 'error');
        }
    }
});

document.getElementById('adminRequestsList')?.addEventListener('click', async (e) => {
    const statusBtn = e.target.closest('[data-adm-req]');
    if (statusBtn) {
        statusBtn.disabled = true;
        const nextStatus = statusBtn.dataset.status;
        if (nextStatus === 'fulfilled') {
            const { data, error } = await bb.getClient().rpc('respond_to_direct_request', {
                p_request_id: statusBtn.dataset.admReq,
                p_decision: 'fulfilled'
            });
            if (error || !data?.ok) showToast(error?.message || data?.message || 'Failed', 'error');
            else showToast('Request fulfilled!', 'success');
        } else {
            const { data, error } = await bb.getClient().rpc('update_request_status', {
                p_request_id: statusBtn.dataset.admReq,
                p_status: nextStatus
            });
            if (error || !data?.ok) showToast(error?.message || data?.message || 'Failed', 'error');
            else showToast(`Request marked ${nextStatus}.`, 'success');
        }
        await loadAdminData();
        return;
    }
    const delBtn = e.target.closest('[data-adm-del-req]');
    if (delBtn) {
        try {
            await bb.deleteBloodRequest(delBtn.dataset.admDelReq);
            showToast('Request deleted.', 'info');
            await loadAdminData();
        } catch (err) {
            showToast(err.message || 'Delete failed.', 'error');
        }
    }
});

document.getElementById('adminVouchersList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-adm-redeem]');
    if (!btn) return;
    btn.disabled = true;
    try {
        const res = await bb.redeemVoucherAtomic(btn.dataset.admRedeem, null, 'Admin Verified Desk');
        if (!res?.ok) throw new Error(res?.message || 'Redemption failed.');
        showToast(`🎟️ Redeemed ${btn.dataset.admRedeem} atomically!`, 'success');
        await loadAdminData();
    } catch (err) {
        showToast(err.message || 'Redemption failed.', 'error');
        btn.disabled = false;
    }
});

document.getElementById('adminAddStockForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('admAddStockBtn');
    btn.disabled = true;
    try {
        await bb.publishHospitalStock({
            name: document.getElementById('admStockName').value,
            sourceType: document.getElementById('admStockType').value,
            bloodGroup: document.getElementById('admStockBg').value,
            units: document.getElementById('admStockUnits').value,
            city: document.getElementById('admStockCity').value,
            contactPublic: document.getElementById('admStockPhone').value
        });
        e.target.reset();
        showToast('✅ Live stock published!', 'success');
        await loadAdminData();
    } catch (err) {
        showToast(err.message || 'Could not add stock.', 'error');
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('adminCampForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('admAddCampBtn');
    btn.disabled = true;
    try {
        await bb.createDonationCamp({
            title: document.getElementById('admCampTitle').value,
            organizer: document.getElementById('admCampOrg').value,
            city: document.getElementById('admCampCity').value,
            address: document.getElementById('admCampAddr').value,
            startsAt: document.getElementById('admCampStart').value,
            endsAt: document.getElementById('admCampEnd').value,
            slotsTotal: document.getElementById('admCampSlots').value
        });
        e.target.reset();
        showToast('🏕️ Camp published!', 'success');
        await loadAdminData();
    } catch (err) {
        showToast(err.message || 'Could not publish camp.', 'error');
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('adminCampsList')?.addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-adm-del-camp]');
    if (!delBtn) return;
    const { error } = await bb.getClient().from('donation_camps').delete().eq('id', delBtn.dataset.admDelCamp);
    if (error) showToast(error.message || 'Delete failed.', 'error');
    else {
        showToast('Camp deleted.', 'info');
        await loadAdminData();
    }
});

(async function bootstrapAdmin() {
    bb.onAuthChange(() => loadAdminData());
    await bb.init();
    await loadAdminData();

    bb.subscribeRealtime({
        onAlert: () => loadAdminData(),
        onInventory: () => loadAdminData(),
        onOffer: () => loadAdminData(),
        onRequest: () => loadAdminData()
    });
})();
