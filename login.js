// ============================================================
// BLOOD BRIDGE — DEDICATED LOGIN.JS
// Email/Password, Google OAuth, Phone OTP & Safe Redirect
// ============================================================
'use strict';

const bb = window.BloodBridgeService;
bb.registerServiceWorkerSafe();

const ADMIN_EMAILS = new Set(['harshitsaharan09@gmail.com', 'harshg987654321@gmail.com']);
const ALLOWED_REDIRECTS = new Set(['index.html', 'dashboard.html', 'camps.html', 'admin.html']);

function isAuthorizedAdminSession() {
    const user = bb.getUser();
    const profile = bb.getProfile();
    return Boolean(
        user &&
        ADMIN_EMAILS.has(String(user.email || '').toLowerCase()) &&
        profile?.role === 'admin'
    );
}

function getSafeRedirectTarget() {
    const params = new URLSearchParams(window.location.search);
    const req = (params.get('redirect') || '').trim();
    return ALLOWED_REDIRECTS.has(req) ? req : 'index.html';
}

function playLoginAnimationAndRedirect(targetUrl, message = 'Connecting blood donors with people in need…') {
    const screen = document.getElementById('loginTransitionScreen');
    const fill = document.getElementById('loginTransitionFill');
    const textEl = document.getElementById('loginTransitionText');

    if (!screen) {
        window.location.href = targetUrl;
        return;
    }
    if (textEl) textEl.textContent = message;
    if (fill) {
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
    }
    screen.classList.remove('hidden');
    setTimeout(() => {
        window.location.href = targetUrl;
    }, 1250);
}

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

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function switchAuthTab(tab) {
    document.getElementById('loginFormWrap').style.display = tab === 'login' ? 'block' : 'none';
    document.getElementById('registerFormWrap').style.display = tab === 'register' ? 'block' : 'none';
    document.getElementById('phoneOtpWrap').style.display = tab === 'otp' ? 'block' : 'none';
    const adminWrap = document.getElementById('adminLoginWrap');
    if (adminWrap) adminWrap.style.display = tab === 'admin' ? 'block' : 'none';

    document.getElementById('tabLogin')?.classList.toggle('active', tab === 'login');
    document.getElementById('tabRegister')?.classList.toggle('active', tab === 'register');
    document.getElementById('tabPhoneOtp')?.classList.toggle('active', tab === 'otp');
    document.getElementById('tabAdmin')?.classList.toggle('active', tab === 'admin');
}

document.getElementById('tabLogin')?.addEventListener('click', () => switchAuthTab('login'));
document.getElementById('tabRegister')?.addEventListener('click', () => switchAuthTab('register'));
document.getElementById('tabPhoneOtp')?.addEventListener('click', () => switchAuthTab('otp'));
document.getElementById('tabAdmin')?.addEventListener('click', () => switchAuthTab('admin'));

document.getElementById('toggleLoginPw')?.addEventListener('click', () => {
    const pw = document.getElementById('loginPassword');
    if (pw) pw.type = pw.type === 'password' ? 'text' : 'password';
});
document.getElementById('toggleRegPw')?.addEventListener('click', () => {
    const pw = document.getElementById('regPassword');
    if (pw) pw.type = pw.type === 'password' ? 'text' : 'password';
});
document.getElementById('toggleAdminPw')?.addEventListener('click', () => {
    const pw = document.getElementById('adminLoginPassword');
    if (pw) pw.type = pw.type === 'password' ? 'text' : 'password';
});

document.getElementById('regPassword')?.addEventListener('input', (e) => {
    const val = e.target.value;
    const fillEl = document.getElementById('pwFill');
    const labelEl = document.getElementById('pwLabel');
    if (!fillEl || !labelEl) return;
    let strength = 0;
    if (val.length >= 8) strength++;
    if (/[A-Z]/.test(val)) strength++;
    if (/[0-9]/.test(val)) strength++;
    if (/[^A-Za-z0-9]/.test(val)) strength++;
    const levels = [
        { label: '', color: 'transparent', width: '0%' },
        { label: 'Weak', color: '#ef4444', width: '25%' },
        { label: 'Fair', color: '#f97316', width: '50%' },
        { label: 'Good', color: '#eab308', width: '75%' },
        { label: 'Strong', color: '#16a34a', width: '100%' }
    ];
    const lvl = levels[strength] || levels[0];
    fillEl.style.width = lvl.width;
    fillEl.style.background = lvl.color;
    labelEl.textContent = lvl.label;
    labelEl.style.color = lvl.color;
});

function renderAuthView() {
    const user = bb.getUser();
    const profile = bb.getProfile();
    const signedInWrap = document.getElementById('signedInProfileWrap');
    const formsWrap = document.getElementById('authFormsContainer');
    const guestBtn = document.getElementById('guestBrowseBtn');
    const dot = document.getElementById('cloudStatusDot');

    if (dot) {
        dot.textContent = bb.isConfigured() ? (user ? 'Connected • Signed In' : 'Connected') : 'Guest / Local';
        dot.classList.toggle('connected', bb.isConfigured());
    }

    if (user) {
        signedInWrap.style.display = 'block';
        formsWrap.style.display = 'none';
        if (guestBtn) guestBtn.style.display = 'none';
        const displayName = profile?.full_name || user.email || 'Account';
        document.getElementById('profileRoleBadge').textContent = `👤 ${(profile?.role || 'donor').toUpperCase()} ACCOUNT`;
        document.getElementById('profileDisplayName').textContent = displayName;
        document.getElementById('profileDisplayEmail').textContent = user.email || profile?.phone || '';

        document.getElementById('profileSummaryCard').innerHTML = `
            <div class="review-row"><span>Role</span><strong>${bb.escapeHtml((profile?.role || 'donor').toUpperCase())}</strong></div>
            <div class="review-row"><span>Blood Group</span><strong>${bb.escapeHtml(profile?.blood_group || 'Not set')}</strong></div>
            <div class="review-row"><span>City</span><strong>${bb.escapeHtml(profile?.city || 'Not set')}</strong></div>
            <div class="review-row"><span>Verification</span><strong>${bb.escapeHtml(profile?.verification_status || 'pending')}</strong></div>
        `;

        const eligBox = document.getElementById('profileEligibilityBox');
        const elig = bb.getEligibilityStatus(profile?.last_donation_at);
        eligBox.style.display = 'block';
        eligBox.innerHTML = elig.locked
            ? `⏳ <strong>56-Day Lock:</strong> ${elig.daysRemaining} day(s) until next eligible donation.`
            : `✅ <strong>Eligible to Donate:</strong> You can donate blood today.`;

        const adminBtn = document.getElementById('loginAdminPanelBtn');
        if (adminBtn) adminBtn.style.display = isAuthorizedAdminSession() ? 'block' : 'none';
    } else {
        signedInWrap.style.display = 'none';
        formsWrap.style.display = 'block';
        if (guestBtn) guestBtn.style.display = 'inline-block';
    }
}

document.getElementById('googleAuthBtn')?.addEventListener('click', async () => {
    try {
        await bb.signInWithGoogle();
    } catch (err) {
        showToast(err.message || 'Google OAuth failed.', 'error', 4500);
    }
});

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const pw = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('loginEmailErr');
    const btn = document.getElementById('loginSubmitBtn');

    if (!email || !isValidEmail(email) || !pw) {
        errEl.textContent = 'Enter a valid email and password.';
        return;
    }
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = '⏳ Signing in…';
    try {
        await bb.signInWithPassword(email, pw);
        playLoginAnimationAndRedirect(getSafeRedirectTarget(), 'Signed in! Connecting blood donors with people in need…');
    } catch (err) {
        showToast(err.message || 'Sign in failed.', 'error', 4500);
        btn.disabled = false;
        btn.textContent = 'Sign In';
    }
});

document.getElementById('forgotPwLink')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    if (!email || !isValidEmail(email)) {
        showToast('Enter your email address first, then click Forgot password.', 'warning');
        return;
    }
    try {
        await bb.sendPasswordReset(email);
        showToast(`📧 Password reset link sent to ${email}`, 'success', 5000);
    } catch (err) {
        showToast(err.message || 'Could not send reset email.', 'error');
    }
});

document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('regName').value.trim();
    const role = document.getElementById('regRole').value;
    const bg = document.getElementById('regBloodGroup').value;
    const city = document.getElementById('regCity').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const pw = document.getElementById('regPassword').value;
    const btn = document.getElementById('regSubmitBtn');

    if (!name || !bg || !city || !email || !isValidEmail(email) || pw.length < 8) {
        showToast('Please complete all fields (password min 8 chars).', 'error');
        return;
    }

    btn.disabled = true;
    btn.textContent = '⏳ Creating account…';
    try {
        const res = await bb.signUpWithPassword({ email, password: pw, fullName: name, bloodGroup: bg, city, role });
        if (res.session) {
            playLoginAnimationAndRedirect(getSafeRedirectTarget(), `Welcome, ${name}! Setting up your Blood Bridge profile…`);
        } else {
            showToast(`📧 Verification email sent to ${email}. Confirm to sign in.`, 'info', 6000);
            switchAuthTab('login');
        }
    } catch (err) {
        showToast(err.message || 'Registration failed.', 'error', 5000);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Create My Account';
    }
});

document.getElementById('sendOtpBtn')?.addEventListener('click', async () => {
    const phone = document.getElementById('otpPhone').value.trim();
    if (!phone) { showToast('Enter phone in E.164 format e.g. +919876543210', 'warning'); return; }
    try {
        await bb.sendPhoneOtp(phone);
        document.getElementById('otpTokenGroup').style.display = 'block';
        document.getElementById('verifyOtpBtn').style.display = 'block';
        showToast('📱 OTP sent! Enter the 6-digit code.', 'success');
    } catch (err) {
        showToast(err.message || 'Could not send SMS OTP.', 'error', 4500);
    }
});

document.getElementById('phoneOtpForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = document.getElementById('otpPhone').value.trim();
    const token = document.getElementById('otpToken').value.trim();
    try {
        await bb.verifyPhoneOtp(phone, token);
        playLoginAnimationAndRedirect(getSafeRedirectTarget(), 'Phone verified! Connecting blood donors with people in need…');
    } catch (err) {
        showToast(err.message || 'Invalid OTP.', 'error');
    }
});

document.getElementById('signOutBtn')?.addEventListener('click', async () => {
    await bb.signOut();
    sessionStorage.removeItem('bb_guest_browse');
    renderAuthView();
    showToast('Signed out.', 'info', 2500);
});

document.getElementById('guestBrowseBtn')?.addEventListener('click', () => {
    sessionStorage.setItem('bb_guest_browse', '1');
    playLoginAnimationAndRedirect('index.html', 'Opening Blood Bridge in Guest Mode…');
});

document.getElementById('adminGoogleAuthBtn')?.addEventListener('click', async () => {
    sessionStorage.setItem('bb_admin_login_attempt', '1');
    try {
        await bb.signInWithGoogle();
    } catch (err) {
        sessionStorage.removeItem('bb_admin_login_attempt');
        showToast(err.message || 'Google OAuth failed.', 'error', 4500);
    }
});

document.getElementById('adminLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('adminLoginEmail').value.trim().toLowerCase();
    const pw = document.getElementById('adminLoginPassword').value;
    const btn = document.getElementById('adminLoginSubmitBtn');

    if (!ADMIN_EMAILS.has(email)) {
        showToast('❌ Restricted: this email is not authorized for Admin Login.', 'error', 5000);
        return;
    }
    if (!pw) {
        showToast('Enter admin password.', 'warning');
        return;
    }

    btn.disabled = true;
    btn.textContent = '⏳ Verifying Admin…';
    try {
        await bb.signInWithPassword(email, pw);
        if (!isAuthorizedAdminSession()) {
            await bb.signOut();
            showToast('Admin role not yet granted in Supabase profiles for this account.', 'error', 5000);
            btn.disabled = false;
            btn.textContent = '🛡️ Sign In to Admin Panel';
            return;
        }
        playLoginAnimationAndRedirect('admin.html', 'Admin verified! Opening Blood Bridge Control Panel…');
    } catch (err) {
        showToast(err.message || 'Admin login failed.', 'error', 4500);
        btn.disabled = false;
        btn.textContent = '🛡️ Sign In to Admin Panel';
    }
});

(async function bootstrapLogin() {
    const hadOAuthCallback = window.location.hash.includes('access_token=') || window.location.search.includes('code=');
    const wasAdminAttempt = sessionStorage.getItem('bb_admin_login_attempt') === '1';
    sessionStorage.removeItem('bb_admin_login_attempt');

    if (window.location.hash === '#register') switchAuthTab('register');
    if (window.location.hash === '#admin' || getSafeRedirectTarget() === 'admin.html') switchAuthTab('admin');

    bb.onAuthChange(() => renderAuthView());
    await bb.init();
    renderAuthView();

    if (hadOAuthCallback && bb.isAuthenticated()) {
        if (wasAdminAttempt || getSafeRedirectTarget() === 'admin.html') {
            if (!isAuthorizedAdminSession()) {
                await bb.signOut();
                renderAuthView();
                switchAuthTab('admin');
                showToast('❌ Access denied: this email is not authorized for Admin Login.', 'error', 5500);
                return;
            }
            playLoginAnimationAndRedirect('admin.html', 'Admin verified! Opening Blood Bridge Control Panel…');
            return;
        }
        const nextTarget = isAuthorizedAdminSession() ? 'admin.html' : getSafeRedirectTarget();
        playLoginAnimationAndRedirect(nextTarget, 'Signed in! Connecting blood donors with people in need…');
    }
})();
