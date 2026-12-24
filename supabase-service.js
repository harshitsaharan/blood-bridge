// ============================================================
// BLOOD BRIDGE — SHARED SUPABASE, GEO, SECURITY & PWA SERVICE
// ============================================================
'use strict';

(function (global) {
    const ELIGIBILITY_DAYS = 56;
    const MS_PER_DAY = 86400000;

    // Known Indian city coordinates for fallback distance when browser geolocation is active
    const CITY_COORDS = {
        delhi:      { lat: 28.6139, lng: 77.2090 },
        'new delhi':{ lat: 28.6139, lng: 77.2090 },
        ghaziabad:  { lat: 28.6692, lng: 77.4538 },
        noida:      { lat: 28.5355, lng: 77.3910 },
        mumbai:     { lat: 19.0760, lng: 72.8777 },
        bangalore:  { lat: 12.9716, lng: 77.5946 },
        bengaluru:  { lat: 12.9716, lng: 77.5946 },
        pune:       { lat: 18.5204, lng: 73.8567 },
        chennai:    { lat: 13.0827, lng: 80.2707 },
        hyderabad:  { lat: 17.3850, lng: 78.4867 },
        kolkata:    { lat: 22.5726, lng: 88.3639 },
        jaipur:     { lat: 26.9124, lng: 75.7873 },
        ahmedabad:  { lat: 23.0225, lng: 72.5714 },
        lucknow:    { lat: 26.8467, lng: 80.9462 },
        chandigarh: { lat: 30.7333, lng: 76.7794 }
    };

    const state = {
        client: null,
        session: null,
        user: null,
        profile: null,
        userCoords: null,
        realtimeChannels: [],
        listeners: new Set()
    };

    // --------------------------------------------------------
    // 1. XSS ESCAPING & SANITIZATION
    // --------------------------------------------------------
    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/`/g, '&#96;');
    }

    function sanitizeTel(phone) {
        if (!phone) return '';
        return String(phone).replace(/[^0-9+\-()\s]/g, '').trim();
    }

    // --------------------------------------------------------
    // 2. GEOLOCATION & HAVERSINE DISTANCE
    // --------------------------------------------------------
    function toRad(deg) {
        return (deg * Math.PI) / 180;
    }

    function haversineKm(lat1, lng1, lat2, lng2) {
        if (
            typeof lat1 !== 'number' || typeof lng1 !== 'number' ||
            typeof lat2 !== 'number' || typeof lng2 !== 'number' ||
            Number.isNaN(lat1) || Number.isNaN(lng1) || Number.isNaN(lat2) || Number.isNaN(lng2)
        ) {
            return null;
        }
        const R = 6371;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(R * c * 10) / 10;
    }

    function getFallbackCityCoords(city) {
        if (!city) return null;
        const key = String(city).trim().toLowerCase();
        return CITY_COORDS[key] || null;
    }

    function computeItemDistance(item) {
        if (!state.userCoords) return { km: null, label: 'Enable GPS' };
        let targetLat = typeof item.lat === 'number' ? item.lat : null;
        let targetLng = typeof item.lng === 'number' ? item.lng : null;

        if (targetLat === null || targetLng === null) {
            const cityFallback = getFallbackCityCoords(item.city);
            if (cityFallback) {
                targetLat = cityFallback.lat;
                targetLng = cityFallback.lng;
            }
        }
        if (targetLat === null || targetLng === null) {
            return { km: null, label: item.city || 'Location N/A' };
        }
        const km = haversineKm(state.userCoords.lat, state.userCoords.lng, targetLat, targetLng);
        if (km === null) return { km: null, label: 'Location N/A' };
        return { km, label: `${km.toFixed(1)} km` };
    }

    function requestUserLocation() {
        return new Promise((resolve, reject) => {
            if (!('geolocation' in navigator)) {
                reject(new Error('Geolocation is not supported by your browser.'));
                return;
            }
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    state.userCoords = {
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude
                    };
                    try {
                        localStorage.setItem('bb_last_coords', JSON.stringify(state.userCoords));
                    } catch (e) {}
                    resolve(state.userCoords);
                },
                (err) => reject(err),
                { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
            );
        });
    }

    // Restore cached coords (if any) without prompting
    try {
        const cachedCoords = JSON.parse(localStorage.getItem('bb_last_coords') || 'null');
        if (cachedCoords && typeof cachedCoords.lat === 'number' && typeof cachedCoords.lng === 'number') {
            state.userCoords = cachedCoords;
        }
    } catch (e) {}

    // --------------------------------------------------------
    // 3. 56-DAY ELIGIBILITY LOCK
    // --------------------------------------------------------
    function getEligibilityStatus(lastDonationAt) {
        if (!lastDonationAt) {
            return {
                locked: false,
                daysRemaining: 0,
                daysSince: ELIGIBILITY_DAYS,
                nextEligibleAt: null,
                progressPct: 100
            };
        }
        const lastDate = new Date(lastDonationAt);
        if (Number.isNaN(lastDate.getTime())) {
            return { locked: false, daysRemaining: 0, daysSince: ELIGIBILITY_DAYS, nextEligibleAt: null, progressPct: 100 };
        }
        const diffMs = Date.now() - lastDate.getTime();
        const daysSince = Math.max(0, diffMs / MS_PER_DAY);
        const locked = daysSince < ELIGIBILITY_DAYS;
        const daysRemaining = locked ? Math.ceil(ELIGIBILITY_DAYS - daysSince) : 0;
        const nextEligibleAt = new Date(lastDate.getTime() + ELIGIBILITY_DAYS * MS_PER_DAY);
        const progressPct = Math.min(100, Math.round((daysSince / ELIGIBILITY_DAYS) * 100));
        return { locked, daysRemaining, daysSince: Math.floor(daysSince), nextEligibleAt, progressPct };
    }

    // --------------------------------------------------------
    // 4. SUPABASE CLIENT & AUTH
    // --------------------------------------------------------
    function isConfigured() {
        const cfg = global.BLOOD_BRIDGE_CONFIG || {};
        return Boolean(
            cfg.SUPABASE_URL &&
            cfg.SUPABASE_ANON_KEY &&
            /^https?:\/\//i.test(cfg.SUPABASE_URL) &&
            global.supabase &&
            typeof global.supabase.createClient === 'function'
        );
    }

    function saveRuntimeConfig(url, anonKey) {
        const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
        const cleanKey = String(anonKey || '').trim();
        localStorage.setItem('bb_supabase_config', JSON.stringify({
            SUPABASE_URL: cleanUrl,
            SUPABASE_ANON_KEY: cleanKey
        }));
        global.BLOOD_BRIDGE_CONFIG = {
            SUPABASE_URL: cleanUrl,
            SUPABASE_ANON_KEY: cleanKey
        };
        state.client = null;
        return init();
    }

    function notifyAuthChange() {
        state.listeners.forEach((fn) => {
            try { fn({ user: state.user, profile: state.profile, session: state.session }); } catch (e) {}
        });
    }

    function onAuthChange(fn) {
        state.listeners.add(fn);
        return () => state.listeners.delete(fn);
    }

    async function loadProfile() {
        if (!state.client || !state.user) {
            state.profile = null;
            return null;
        }
        const { data, error } = await state.client
            .from('profiles')
            .select('*')
            .eq('id', state.user.id)
            .maybeSingle();

        if (error) {
            console.warn('[BloodBridge] Failed to load profile:', error.message);
            return null;
        }
        if (!data) {
            // Provision fallback if trigger hadn't completed
            const meta = state.user.user_metadata || {};
            const safeRole = meta.role === 'hospital' ? 'hospital' : 'donor';
            const { data: inserted } = await state.client
                .from('profiles')
                .upsert({
                    id: state.user.id,
                    email: state.user.email || '',
                    full_name: meta.full_name || meta.name || '',
                    role: safeRole,
                    blood_group: meta.blood_group || null,
                    city: meta.city || ''
                }, { onConflict: 'id' })
                .select()
                .maybeSingle();
            state.profile = inserted || null;
        } else {
            state.profile = data;
        }
        return state.profile;
    }

    async function init() {
        if (!isConfigured()) {
            state.client = null;
            state.session = null;
            state.user = null;
            state.profile = null;
            notifyAuthChange();
            return false;
        }

        if (!state.client) {
            const cfg = global.BLOOD_BRIDGE_CONFIG;
            state.client = global.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
                auth: {
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: true
                }
            });

            state.client.auth.onAuthStateChange(async (_event, session) => {
                state.session = session;
                state.user = session?.user || null;
                if (state.user) {
                    await loadProfile();
                } else {
                    state.profile = null;
                }
                notifyAuthChange();
            });
        }

        const { data } = await state.client.auth.getSession();
        state.session = data?.session || null;
        state.user = state.session?.user || null;
        if (state.user) {
            await loadProfile();
        }
        notifyAuthChange();
        return true;
    }

    async function signInWithPassword(email, password) {
        if (!state.client) throw new Error('Supabase is not configured. Add your project URL & anon key in Cloud Config.');
        const { data, error } = await state.client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        state.session = data.session;
        state.user = data.user;
        await loadProfile();
        notifyAuthChange();
        return data;
    }

    async function signUpWithPassword({ email, password, fullName, bloodGroup, city, role = 'donor', phone = '' }) {
        if (!state.client) throw new Error('Supabase is not configured. Add your project URL & anon key in Cloud Config.');
        const safeRole = role === 'hospital' ? 'hospital' : 'donor';
        const redirectTo = new URL('./index.html', global.location.href).href;
        const { data, error } = await state.client.auth.signUp({
            email,
            password,
            options: {
                emailRedirectTo: redirectTo,
                data: {
                    full_name: fullName,
                    blood_group: bloodGroup || null,
                    city: city || '',
                    role: safeRole,
                    phone: phone || null
                }
            }
        });
        if (error) throw error;
        if (data.session) {
            state.session = data.session;
            state.user = data.user;
            await loadProfile();
            notifyAuthChange();
        }
        return data;
    }

    async function getAuthProviderSettings() {
        const cfg = global.BLOOD_BRIDGE_CONFIG || {};
        if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || typeof fetch !== 'function') return null;
        try {
            const res = await fetch(`${cfg.SUPABASE_URL}/auth/v1/settings`, {
                headers: { apikey: cfg.SUPABASE_ANON_KEY }
            });
            if (!res.ok) return null;
            return await res.json();
        } catch (e) {
            return null;
        }
    }

    async function signInWithGoogle() {
        if (!state.client) throw new Error('Supabase is not configured. Add your project URL & anon key in Cloud Config.');
        const settings = await getAuthProviderSettings();
        if (settings?.external && settings.external.google === false) {
            throw new Error('Google OAuth is disabled in Supabase (Auth → Providers → Google). Use Email/Password or enable Google in Supabase Dashboard.');
        }
        const redirectTo = `${global.location.origin}${global.location.pathname}`;
        const { data, error } = await state.client.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo }
        });
        if (error) throw error;
        return data;
    }

    async function sendPhoneOtp(phone) {
        if (!state.client) throw new Error('Supabase is not configured.');
        const settings = await getAuthProviderSettings();
        if (settings?.external && settings.external.phone === false) {
            throw new Error('Phone OTP is disabled in Supabase (Auth → Providers → Phone). Use Email/Password or configure an SMS provider.');
        }
        const { data, error } = await state.client.auth.signInWithOtp({ phone });
        if (error) throw error;
        return data;
    }

    async function verifyPhoneOtp(phone, token) {
        if (!state.client) throw new Error('Supabase is not configured.');
        const { data, error } = await state.client.auth.verifyOtp({
            phone,
            token,
            type: 'sms'
        });
        if (error) throw error;
        state.session = data.session;
        state.user = data.user;
        await loadProfile();
        notifyAuthChange();
        return data;
    }

    async function sendPasswordReset(email) {
        if (!state.client) throw new Error('Supabase is not configured.');
        const redirectTo = new URL('./dashboard.html', global.location.href).href;
        const { error } = await state.client.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
    }

    async function signOut() {
        if (state.client) {
            await state.client.auth.signOut();
        }
        state.session = null;
        state.user = null;
        state.profile = null;
        notifyAuthChange();
    }

    async function updateProfile(patch) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        // Never attempt to modify protected role/verified columns client-side
        const safePatch = {};
        if (typeof patch.full_name === 'string') safePatch.full_name = patch.full_name.trim();
        if (typeof patch.blood_group === 'string' && patch.blood_group) safePatch.blood_group = patch.blood_group;
        if (typeof patch.city === 'string') safePatch.city = patch.city.trim();
        if (typeof patch.phone === 'string') safePatch.phone = patch.phone.trim();
        if (typeof patch.is_available === 'boolean') safePatch.is_available = patch.is_available;
        if (typeof patch.lat === 'number') safePatch.lat = patch.lat;
        if (typeof patch.lng === 'number') safePatch.lng = patch.lng;

        const { data, error } = await state.client
            .from('profiles')
            .update(safePatch)
            .eq('id', state.user.id)
            .select()
            .single();
        if (error) throw error;
        state.profile = data;
        notifyAuthChange();
        return data;
    }

    // --------------------------------------------------------
    // 5. INVENTORY & GATED CONTACT REVEAL
    // --------------------------------------------------------
    function mapDbInventoryRow(row) {
        const isDonor = row.source_type === 'Donor';
        const dist = computeItemDistance(row);
        return {
            id: row.id,
            ownerId: row.owner_id,
            name: row.name,
            bloodGroup: row.blood_group,
            city: row.city,
            address: row.address || row.city,
            units: row.units,
            type: row.source_type,
            // Donor contact is NEVER exposed in public search
            contact: isDonor ? null : (row.contact_public || null),
            contactProtected: isDonor,
            lat: row.lat,
            lng: row.lng,
            distanceKm: dist.km,
            distance: dist.label,
            verified: Boolean(row.verified),
            verificationStatus: row.verification_status || 'pending',
            lastUpdated: row.last_updated ? formatRelativeTime(row.last_updated) : 'Recently',
            rawUpdatedAt: row.last_updated
        };
    }

    function formatRelativeTime(iso) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return 'Recently';
        const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
        if (diffSec < 60) return 'Just now';
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mins ago`;
        if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hrs ago`;
        return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }

    async function fetchInventory(fallbackList = []) {
        if (state.client) {
            const { data, error } = await state.client
                .from('blood_inventory')
                .select('id, owner_id, name, blood_group, city, address, units, source_type, contact_public, lat, lng, verified, verification_status, last_updated')
                .gt('units', 0)
                .order('last_updated', { ascending: false });

            if (!error && Array.isArray(data)) {
                const mapped = data.map(mapDbInventoryRow);
                try { localStorage.setItem('bb_inventory_cache', JSON.stringify(mapped)); } catch (e) {}
                return { source: 'supabase', items: mapped };
            }
            if (error) {
                console.warn('[BloodBridge] Inventory fetch failed, using fallback:', error.message);
            }
        }

        // Offline / unconfigured fallback — NEVER leak raw donor phones in public list
        let sourceList = fallbackList;
        try {
            const cached = JSON.parse(localStorage.getItem('bb_inventory_cache') || 'null');
            if (Array.isArray(cached) && cached.length > 0) sourceList = cached;
        } catch (e) {}

        const safeFallback = sourceList.map((item) => {
            const isDonor = item.type === 'Donor';
            const cityCoords = getFallbackCityCoords(item.city);
            const enriched = {
                ...item,
                lat: typeof item.lat === 'number' ? item.lat : (cityCoords?.lat ?? null),
                lng: typeof item.lng === 'number' ? item.lng : (cityCoords?.lng ?? null),
                contact: isDonor ? null : (item.contact || null),
                contactProtected: isDonor,
                verified: item.verified !== undefined ? item.verified : true
            };
            const dist = computeItemDistance(enriched);
            enriched.distanceKm = dist.km;
            enriched.distance = state.userCoords ? dist.label : (item.distance || dist.label);
            return enriched;
        });

        return { source: 'fallback', items: safeFallback };
    }

    async function revealContact(inventoryId, requestId = null) {
        if (!state.client) {
            throw new Error('Sign in with cloud backend configured to reveal donor contact.');
        }
        if (!state.user) {
            throw new Error('AUTH_REQUIRED');
        }
        const { data, error } = await state.client.rpc('reveal_inventory_contact', {
            p_inventory_id: inventoryId,
            p_request_id: requestId
        });
        if (error) throw error;
        if (!data?.ok) {
            const err = new Error(data?.message || 'Unable to reveal contact.');
            err.code = data?.error;
            throw err;
        }
        return data.contact;
    }

    // --------------------------------------------------------
    // 6. DONATIONS, VOUCHERS (ATOMIC RPC) & BLOOD REQUESTS
    // --------------------------------------------------------
    async function submitDonation({ fullName, bloodGroup, city, phone, donationType, lat = null, lng = null }) {
        const coords = (typeof lat === 'number' && typeof lng === 'number')
            ? { lat, lng }
            : (state.userCoords || getFallbackCityCoords(city) || { lat: null, lng: null });

        if (state.client && state.user) {
            const { data, error } = await state.client.rpc('log_donation_and_issue_voucher', {
                p_full_name: fullName,
                p_blood_group: bloodGroup,
                p_city: city,
                p_phone: phone,
                p_donation_type: donationType,
                p_lat: coords.lat,
                p_lng: coords.lng
            });
            if (error) throw error;
            if (!data?.ok) {
                const err = new Error(data?.message || 'Donation rejected.');
                err.code = data?.error;
                err.meta = data;
                throw err;
            }
            await loadProfile();
            notifyAuthChange();
            return { mode: 'supabase', ...data };
        }

        // Guest / offline draft fallback
        const guestLastDonation = localStorage.getItem('bb_guest_last_donation');
        if (donationType === 'completed' && guestLastDonation) {
            const elig = getEligibilityStatus(guestLastDonation);
            if (elig.locked) {
                const err = new Error(`56-day eligibility lock active. Eligible again in ${elig.daysRemaining} day(s).`);
                err.code = 'ELIGIBILITY_LOCK';
                throw err;
            }
        }
        if (donationType === 'completed') {
            localStorage.setItem('bb_guest_last_donation', new Date().toISOString());
        }
        return { mode: 'guest', ok: true, coords };
    }

    async function fetchVouchers() {
        if (state.client && state.user) {
            const { data, error } = await state.client
                .from('vouchers')
                .select('*')
                .eq('donor_id', state.user.id)
                .order('issued_at', { ascending: false });

            if (error) throw error;
            return (data || []).map((v) => ({
                id: v.id,
                code: v.code,
                qrToken: v.qr_token,
                donorName: v.donor_name,
                bloodGroup: v.blood_group,
                city: v.city,
                status: v.status,
                redeemed: v.status === 'redeemed',
                date: new Date(v.issued_at).toLocaleDateString('en-IN'),
                expiry: new Date(v.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
                redeemedHospital: v.redeemed_hospital
            }));
        }
        return null; // Caller falls back to localStorage guest passes
    }

    async function verifyVoucher(codeOrToken) {
        if (!state.client || !state.user) {
            throw new Error('Sign in to verify voucher passes against the server.');
        }
        const { data, error } = await state.client.rpc('verify_voucher_pass', {
            p_code_or_token: codeOrToken
        });
        if (error) throw error;
        return data;
    }

    async function redeemVoucherAtomic(codeOrToken, requestId = null, hospitalName = null) {
        if (!state.client || !state.user) {
            throw new Error('Sign in required for server-side atomic voucher redemption.');
        }
        const { data, error } = await state.client.rpc('redeem_voucher_atomic', {
            p_code_or_token: codeOrToken,
            p_request_id: requestId,
            p_hospital: hospitalName
        });
        if (error) throw error;
        return data;
    }

    async function submitBloodRequest({ patientName, bloodGroup, hospitalName, city = '', units = 1, urgency = 'urgent', phone, voucherCode = '', targetInventoryId = null, targetOwnerId = null }) {
        const coords = state.userCoords || getFallbackCityCoords(city) || { lat: null, lng: null };

        if (state.client && state.user) {
            const isUuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
            const { data: reqRow, error } = await state.client
                .from('blood_requests')
                .insert({
                    requester_id: state.user.id,
                    patient_name: patientName,
                    blood_group: bloodGroup,
                    hospital_name: hospitalName,
                    city: city || hospitalName.split(',').pop().trim(),
                    units_needed: Number(units) || 1,
                    urgency,
                    contact_phone: phone,
                    target_inventory_id: isUuid(targetInventoryId) ? targetInventoryId : null,
                    target_owner_id: isUuid(targetOwnerId) ? targetOwnerId : null,
                    lat: coords.lat,
                    lng: coords.lng
                })
                .select()
                .single();

            if (error) throw error;

            let voucherApplied = false;
            let voucherWarning = null;
            if (voucherCode) {
                const res = await redeemVoucherAtomic(voucherCode, reqRow.id, hospitalName);
                if (res?.ok) {
                    voucherApplied = true;
                } else {
                    voucherWarning = res?.message || 'Voucher could not be redeemed.';
                }
            }
            return { mode: 'supabase', request: reqRow, voucherApplied, voucherWarning };
        }

        return { mode: 'guest' };
    }

    async function fetchCriticalAlerts(limit = 10) {
        if (!state.client) return [];
        const { data, error } = await state.client
            .from('blood_request_alerts')
            .select('*')
            .in('status', ['open', 'matched'])
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error) return [];
        return data || [];
    }

    async function offerToFulfillRequest(requestId, phone = '', note = '') {
        if (!state.client || !state.user) throw new Error('Sign in required to respond to a request.');
        const { data, error } = await state.client.rpc('offer_to_fulfill_request', {
            p_request_id: requestId,
            p_phone: phone || null,
            p_note: note || ''
        });
        if (error) throw error;
        if (!data?.ok) {
            const err = new Error(data?.message || 'Could not submit donor offer.');
            err.code = data?.error;
            throw err;
        }
        return data.offer;
    }

    async function respondToDonorOffer(offerId, decision) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { data, error } = await state.client.rpc('respond_to_donor_offer', {
            p_offer_id: offerId,
            p_decision: decision
        });
        if (error) throw error;
        if (!data?.ok) throw new Error(data?.message || 'Action failed.');
        return data.offer;
    }

    async function respondToDirectRequest(requestId, decision) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { data, error } = await state.client.rpc('respond_to_direct_request', {
            p_request_id: requestId,
            p_decision: decision
        });
        if (error) throw error;
        if (!data?.ok) throw new Error(data?.message || 'Action failed.');
        return data.request;
    }

    async function deleteBloodRequest(requestId) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { error } = await state.client
            .from('blood_requests')
            .delete()
            .eq('id', requestId);
        if (error) throw error;
    }

    async function fetchFulfillerAssignments() {
        if (!state.client || !state.user) return [];
        const { data, error } = await state.client.rpc('get_fulfiller_active_assignments');
        if (error) return [];
        return data || [];
    }

    async function fetchCamps(fallbackCamps = []) {
        if (state.client) {
            const { data, error } = await state.client
                .from('donation_camps')
                .select('*')
                .order('starts_at', { ascending: true });
            if (!error && Array.isArray(data)) {
                return { source: 'supabase', camps: data };
            }
        }
        return { source: 'fallback', camps: fallbackCamps };
    }

    // --------------------------------------------------------
    // 6B. HOSPITAL / ADMIN LIVE STOCK & CAMP MANAGEMENT
    // --------------------------------------------------------
    async function publishHospitalStock({ name, bloodGroup, city, address = '', units = 1, sourceType = 'Hospital', contactPublic = '', lat = null, lng = null }) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const cityCoords = getFallbackCityCoords(city);
        const finalLat = typeof lat === 'number' ? lat : (state.userCoords?.lat ?? cityCoords?.lat ?? null);
        const finalLng = typeof lng === 'number' ? lng : (state.userCoords?.lng ?? cityCoords?.lng ?? null);

        const { data, error } = await state.client
            .from('blood_inventory')
            .insert({
                owner_id: state.user.id,
                name: String(name).trim(),
                blood_group: bloodGroup,
                city: String(city).trim(),
                address: String(address || city).trim(),
                units: Math.max(0, Number(units) || 0),
                source_type: sourceType === 'Blood Bank' ? 'Blood Bank' : 'Hospital',
                contact_public: String(contactPublic || '').trim() || null,
                lat: finalLat,
                lng: finalLng,
                verified: true,
                verification_status: 'verified',
                verified_by: state.user.id,
                verified_at: new Date().toISOString(),
                last_updated: new Date().toISOString()
            })
            .select()
            .single();

        if (error) throw error;
        return data;
    }

    async function updateStockUnits(inventoryId, nextUnits) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { data, error } = await state.client
            .from('blood_inventory')
            .update({
                units: Math.max(0, Number(nextUnits) || 0),
                last_updated: new Date().toISOString()
            })
            .eq('id', inventoryId)
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    async function deleteStockEntry(inventoryId) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { error } = await state.client
            .from('blood_inventory')
            .delete()
            .eq('id', inventoryId);
        if (error) throw error;
    }

    async function clearSampleSeedStock() {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { error } = await state.client
            .from('blood_inventory')
            .delete()
            .is('owner_id', null);
        if (error) throw error;
    }

    async function createDonationCamp({ title, organizer, city, address, startsAt, endsAt, slotsTotal = 100, lat = null, lng = null }) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const cityCoords = getFallbackCityCoords(city);
        const finalLat = typeof lat === 'number' ? lat : (state.userCoords?.lat ?? cityCoords?.lat ?? 28.6139);
        const finalLng = typeof lng === 'number' ? lng : (state.userCoords?.lng ?? cityCoords?.lng ?? 77.2090);

        const { data, error } = await state.client
            .from('donation_camps')
            .insert({
                title: String(title).trim(),
                organizer: String(organizer).trim(),
                city: String(city).trim(),
                address: String(address).trim(),
                starts_at: new Date(startsAt).toISOString(),
                ends_at: new Date(endsAt).toISOString(),
                slots_total: Math.max(1, Number(slotsTotal) || 100),
                lat: finalLat,
                lng: finalLng,
                created_by: state.user.id
            })
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    // --------------------------------------------------------
    // 7. REALTIME SUBSCRIPTIONS
    // --------------------------------------------------------
    function subscribeRealtime({ onAlert, onInventory, onVoucher, onOffer, onRequest } = {}) {
        if (!state.client) return () => {};

        const channel = state.client.channel('blood-bridge-live');

        if (onAlert) {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'blood_request_alerts' },
                (payload) => onAlert(payload)
            );
        }

        if (onInventory) {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'blood_inventory' },
                (payload) => onInventory(payload)
            );
        }

        if (onVoucher && state.user) {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'vouchers', filter: `donor_id=eq.${state.user.id}` },
                (payload) => onVoucher(payload)
            );
        }

        if (onOffer && state.user) {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'blood_request_offers' },
                (payload) => onOffer(payload)
            );
        }

        if (onRequest && state.user) {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'blood_requests' },
                (payload) => onRequest(payload)
            );
        }

        channel.subscribe();
        state.realtimeChannels.push(channel);
        return () => {
            try { state.client.removeChannel(channel); } catch (e) {}
        };
    }

    async function fetchPublicStats() {
        if (!state.client) return null;
        try {
            const { data, error } = await state.client.rpc('get_public_stats');
            if (error || !data) return null;
            return data;
        } catch (e) {
            return null;
        }
    }

    async function fetchCampRsvpSummary() {
        const counts = new Map();
        const myRsvps = new Set();
        if (!state.client) return { counts, myRsvps, available: false };

        const { data: countRows, error: countErr } = await state.client.rpc('get_camp_rsvp_counts');
        if (countErr) {
            return { counts, myRsvps, available: false };
        }
        (countRows || []).forEach((r) => {
            counts.set(String(r.camp_id), Number(r.rsvp_count) || 0);
        });

        if (state.user) {
            const { data: mine } = await state.client
                .from('camp_rsvps')
                .select('camp_id')
                .eq('user_id', state.user.id)
                .eq('status', 'confirmed');
            (mine || []).forEach((m) => myRsvps.add(String(m.camp_id)));
        }

        return { counts, myRsvps, available: true };
    }

    async function rsvpForCamp(campId) {
        if (!state.client || !state.user) throw new Error('Sign in to RSVP for a camp.');
        const { data, error } = await state.client.rpc('rsvp_for_camp', { p_camp_id: campId });
        if (error) throw error;
        if (!data?.ok) throw new Error(data?.message || 'Could not RSVP.');
        return data;
    }

    async function cancelCampRsvp(campId) {
        if (!state.client || !state.user) throw new Error('Sign in required.');
        const { data, error } = await state.client.rpc('cancel_camp_rsvp', { p_camp_id: campId });
        if (error) throw error;
        return data;
    }

    // --------------------------------------------------------
    // 8. QR PASS RENDERER & DOWNLOADABLE PNG CARD
    // --------------------------------------------------------
    function renderQrCode(containerEl, payloadText, size = 148) {
        if (!containerEl) return;
        containerEl.innerHTML = '';
        if (global.QRCode && typeof global.QRCode === 'function') {
            new global.QRCode(containerEl, {
                text: payloadText,
                width: size,
                height: size,
                colorDark: '#1d1e22',
                colorLight: '#ffffff',
                correctLevel: global.QRCode.CorrectLevel.M
            });
        } else {
            const box = document.createElement('div');
            box.className = 'qr-offline-fallback';
            box.textContent = payloadText;
            containerEl.appendChild(box);
        }
    }

    function buildQrVerifyUrl(qrTokenOrCode) {
        return new URL(`./dashboard.html?verify=${encodeURIComponent(qrTokenOrCode)}`, global.location.href).href;
    }

    function downloadPassCardPng({ code, donorName, bloodGroup, city = '', expiry = '', qrTokenOrCode = '' }) {
        return new Promise((resolve) => {
            const canvas = document.createElement('canvas');
            canvas.width = 920;
            canvas.height = 500;
            const ctx = canvas.getContext('2d');
            if (!ctx) { resolve(false); return; }

            // White card background
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Top crimson gradient header
            const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
            grad.addColorStop(0, '#c92a37');
            grad.addColorStop(1, '#e63946');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, 130);

            // Outer border
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 4;
            ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

            // Header text
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 30px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText('BLOOD BRIDGE ASSURANCE PASS', 42, 62);
            ctx.font = '600 18px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.fillText('1 FREE UNIT OF BLOOD  •  PARTNER HOSPITAL NETWORK', 42, 98);

            // Donor & Voucher details
            ctx.fillStyle = '#1a1a2e';
            ctx.font = 'bold 26px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText(String(donorName || 'Lifesaver Donor').slice(0, 34), 42, 194);

            ctx.fillStyle = '#64748b';
            ctx.font = '600 18px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText(`Blood Group: ${bloodGroup || 'N/A'}   •   City: ${city || 'India'}`, 42, 232);

            // Code pill box
            ctx.fillStyle = '#fff0f1';
            ctx.fillRect(42, 266, 500, 74);
            ctx.strokeStyle = '#e63946';
            ctx.lineWidth = 2;
            ctx.strokeRect(42, 266, 500, 74);

            ctx.fillStyle = '#64748b';
            ctx.font = 'bold 13px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText('VOUCHER CODE', 60, 290);
            ctx.fillStyle = '#c92a37';
            ctx.font = 'bold 28px monospace';
            ctx.fillText(String(code || ''), 60, 324);

            // Validity & perks
            ctx.fillStyle = '#16a34a';
            ctx.font = '600 16px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText('✓ Free CBC Checkup   •   ✓ 20% Pharmacy Discount', 42, 384);
            ctx.fillStyle = '#475569';
            ctx.font = '500 16px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText(`Valid Until: ${expiry || '2 Years from Issue'}`, 42, 422);
            ctx.fillStyle = '#94a3b8';
            ctx.font = '500 13px Inter, Segoe UI, Arial, sans-serif';
            ctx.fillText('Verify QR atomically at partner hospital desk via Blood Bridge Dashboard', 42, 462);

            // Render QR into offscreen host and composite onto canvas
            const qrHost = document.createElement('div');
            qrHost.style.cssText = 'position:fixed; left:-9999px; top:-9999px;';
            document.body.appendChild(qrHost);
            renderQrCode(qrHost, buildQrVerifyUrl(qrTokenOrCode || code), 220);

            setTimeout(() => {
                const qrCanvas = qrHost.querySelector('canvas');
                const qrImg = qrHost.querySelector('img');

                const finishDownload = () => {
                    qrHost.remove();
                    const link = document.createElement('a');
                    const safeFile = String(code || 'pass').replace(/[^A-Za-z0-9_-]/g, '');
                    link.download = `BloodBridge-Pass-${safeFile}.png`;
                    link.href = canvas.toDataURL('image/png');
                    link.click();
                    resolve(true);
                };

                // Draw QR frame
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(620, 174, 248, 248);
                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = 2;
                ctx.strokeRect(620, 174, 248, 248);

                if (qrCanvas) {
                    ctx.drawImage(qrCanvas, 634, 188, 220, 220);
                    finishDownload();
                } else if (qrImg && qrImg.complete && qrImg.naturalWidth > 0) {
                    ctx.drawImage(qrImg, 634, 188, 220, 220);
                    finishDownload();
                } else if (qrImg) {
                    qrImg.onload = () => { ctx.drawImage(qrImg, 634, 188, 220, 220); finishDownload(); };
                    qrImg.onerror = finishDownload;
                } else {
                    ctx.fillStyle = '#1d1e22';
                    ctx.font = 'bold 14px monospace';
                    ctx.fillText(String(code || ''), 650, 300);
                    finishDownload();
                }
            }, 60);
        });
    }

    function downloadCertificatePng({ code, donorName, bloodGroup, city = '', issuedDate = '' }) {
        const canvas = document.createElement('canvas');
        canvas.width = 1100;
        canvas.height = 760;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;

        // Parchment cream canvas
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Outer crimson border & inner gold border
        ctx.strokeStyle = '#c92a37';
        ctx.lineWidth = 14;
        ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 3;
        ctx.strokeRect(42, 42, canvas.width - 84, canvas.height - 84);

        // Top emblem banner
        ctx.fillStyle = '#c92a37';
        ctx.font = 'bold 20px Inter, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BLOOD BRIDGE  •  VOLUNTARY LIFESAVER NETWORK', canvas.width / 2, 118);

        ctx.fillStyle = '#1a1a2e';
        ctx.font = 'bold 46px Georgia, serif';
        ctx.fillText('Certificate of Appreciation', canvas.width / 2, 182);

        ctx.fillStyle = '#64748b';
        ctx.font = '600 20px Inter, Segoe UI, Arial, sans-serif';
        ctx.fillText('THIS HONOR IS PROUDLY PRESENTED TO', canvas.width / 2, 248);

        // Recipient name + underline
        ctx.fillStyle = '#c92a37';
        ctx.font = 'bold 44px Georgia, serif';
        ctx.fillText(String(donorName || 'Lifesaver Donor').slice(0, 32), canvas.width / 2, 324);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(240, 344);
        ctx.lineTo(860, 344);
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.font = '500 22px Inter, Segoe UI, Arial, sans-serif';
        ctx.fillText('In gratitude for your selfless blood donation and commitment to saving lives.', canvas.width / 2, 404);
        ctx.fillText(`Blood Group: ${bloodGroup || 'Verified'}   •   City: ${city || 'India'}`, canvas.width / 2, 446);

        // Verification badge pill
        ctx.fillStyle = '#fff0f1';
        ctx.fillRect(310, 490, 480, 66);
        ctx.strokeStyle = '#e63946';
        ctx.lineWidth = 2;
        ctx.strokeRect(310, 490, 480, 66);
        ctx.fillStyle = '#c92a37';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(`PASS ID: ${String(code || 'VERIFIED')}`, canvas.width / 2, 530);

        // Footer signatures
        ctx.textAlign = 'left';
        ctx.fillStyle = '#475569';
        ctx.font = '600 16px Inter, Segoe UI, Arial, sans-serif';
        ctx.fillText(`Issued Date: ${issuedDate || new Date().toLocaleDateString('en-IN')}`, 96, 650);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#1a1a2e';
        ctx.font = 'bold 18px Georgia, serif';
        ctx.fillText('Blood Bridge Medical Verification', 1004, 650);

        const link = document.createElement('a');
        const safeFile = String(code || 'donor').replace(/[^A-Za-z0-9_-]/g, '');
        link.download = `BloodBridge-Certificate-${safeFile}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        return true;
    }

    // --------------------------------------------------------
    // 9. SAFE SERVICE WORKER REGISTRATION (GitHub Pages / Subpath)
    // --------------------------------------------------------
    function registerServiceWorkerSafe() {
        if (!('serviceWorker' in navigator)) return;
        const isLocalhost = ['localhost', '127.0.0.1'].includes(global.location.hostname);
        if (!global.isSecureContext && !isLocalhost) return;

        let refreshing = false;
        if (navigator.serviceWorker.controller) {
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (refreshing) return;
                refreshing = true;
                global.location.reload();
            });
        }

        global.addEventListener('load', () => {
            navigator.serviceWorker
                .register('./service-worker.js', { scope: './', updateViaCache: 'none' })
                .then((reg) => {
                    reg.update().catch(() => {});
                    reg.addEventListener('updatefound', () => {
                        const newWorker = reg.installing;
                        if (!newWorker) return;
                        newWorker.addEventListener('statechange', () => {
                            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                newWorker.postMessage({ type: 'SKIP_WAITING' });
                            }
                        });
                    });
                })
                .catch((err) => {
                    console.warn('[SW] Registration skipped/failed:', err.message);
                });
        });
    }

    // --------------------------------------------------------
    // 9B. LIVE NOTIFICATION CENTER & OS BROWSER NOTIFICATIONS
    // --------------------------------------------------------
    async function requestBrowserNotificationPermission() {
        if (!('Notification' in global)) {
            throw new Error('Browser notifications are not supported on this device.');
        }
        const perm = await global.Notification.requestPermission();
        return perm;
    }

    function sendBrowserNotification(title, body, targetUrl = './dashboard.html') {
        if (!('Notification' in global) || global.Notification.permission !== 'granted') return;
        try {
            const n = new global.Notification(title, {
                body,
                icon: './assets/icons/icon-192.png',
                tag: 'blood-bridge-alert'
            });
            n.onclick = () => {
                global.focus();
                if (targetUrl) global.location.href = targetUrl;
                n.close();
            };
        } catch (e) {}
    }

    async function fetchNotificationsFeed() {
        const items = [];
        if (!state.client) return items;

        if (state.user) {
            // 1. Direct requests sent specifically to this user
            const { data: directReqs } = await state.client
                .from('blood_requests')
                .select('id, patient_name, blood_group, hospital_name, units_needed, urgency, status, contact_phone, created_at')
                .eq('target_owner_id', state.user.id)
                .in('status', ['open', 'matched', 'dispatched'])
                .order('created_at', { ascending: false })
                .limit(10);

            (directReqs || []).forEach((r) => {
                items.push({
                    id: `direct-${r.id}`,
                    priority: 1,
                    badge: r.status === 'open' ? 'DIRECT REQUEST' : r.status.toUpperCase(),
                    badgeClass: 'critical',
                    title: `📩 ${r.blood_group} (${r.units_needed}u) needed for ${r.patient_name}`,
                    body: `${r.hospital_name} • 📞 ${r.contact_phone}`,
                    createdAt: r.created_at,
                    url: 'dashboard.html'
                });
            });

            // 2. Donor offers / fulfillments on this user's own requests
            const { data: myReqs } = await state.client
                .from('blood_requests')
                .select('id, blood_group, hospital_name, status, updated_at')
                .eq('requester_id', state.user.id)
                .order('updated_at', { ascending: false })
                .limit(10);

            const myReqIds = (myReqs || []).map((r) => r.id);
            if (myReqIds.length > 0) {
                const { data: offers } = await state.client
                    .from('blood_request_offers')
                    .select('id, request_id, donor_name, donor_blood_group, donor_phone, status, created_at')
                    .in('request_id', myReqIds)
                    .neq('status', 'withdrawn')
                    .order('created_at', { ascending: false })
                    .limit(10);

                (offers || []).forEach((o) => {
                    items.push({
                        id: `offer-${o.id}`,
                        priority: 1,
                        badge: o.status.toUpperCase(),
                        badgeClass: o.status === 'completed' ? 'verified' : 'matched',
                        title: `🙋 ${o.donor_name} (${o.donor_blood_group || 'Donor'}) — ${o.status}`,
                        body: `Phone: ${o.donor_phone || 'Available in Dashboard'}`,
                        createdAt: o.created_at,
                        url: 'dashboard.html'
                    });
                });
            }
        }

        // 3. Recent open community alerts
        const alerts = await fetchCriticalAlerts(6);
        alerts.forEach((a) => {
            items.push({
                id: `alert-${a.id}`,
                priority: 2,
                badge: String(a.urgency || 'URGENT').toUpperCase(),
                badgeClass: a.urgency === 'critical' ? 'critical' : 'open',
                title: `🚨 ${a.blood_group} (${a.units_needed}u) at ${a.hospital_name}`,
                body: `${a.city || 'India'} • Status: ${a.status}`,
                createdAt: a.created_at,
                url: 'dashboard.html'
            });
        });

        items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return items;
    }

    async function refreshNotificationBadge(badgeId = 'notifCountBadge', listId = 'notifList') {
        const items = await fetchNotificationsFeed();
        const badgeEl = document.getElementById(badgeId);
        const listEl = document.getElementById(listId);

        if (badgeEl) {
            badgeEl.textContent = items.length;
            badgeEl.classList.toggle('badge-pulse', items.length > 0);
        }
        if (listEl) {
            if (items.length === 0) {
                listEl.innerHTML = `<div class="wallet-empty"><div class="wallet-empty-icon">🔔</div><p>No active notifications right now.</p></div>`;
            } else {
                listEl.innerHTML = items.map((item) => `
                    <div class="queue-item">
                        <div>
                            <span class="status-pill ${escapeHtml(item.badgeClass)}">${escapeHtml(item.badge)}</span>
                            <strong style="margin-left:6px; font-size:13px;">${escapeHtml(item.title)}</strong>
                            <div class="queue-meta">${escapeHtml(item.body)} • ${escapeHtml(formatRelativeTime(item.createdAt))}</div>
                        </div>
                        <a href="${escapeHtml(item.url)}" class="copy-btn">View</a>
                    </div>
                `).join('');
            }
        }
        return items;
    }

    // --------------------------------------------------------
    // PUBLIC API
    // --------------------------------------------------------
    global.BloodBridgeService = {
        ELIGIBILITY_DAYS,
        CITY_COORDS,
        escapeHtml,
        sanitizeTel,
        haversineKm,
        computeItemDistance,
        getFallbackCityCoords,
        requestUserLocation,
        getEligibilityStatus,
        isConfigured,
        saveRuntimeConfig,
        init,
        onAuthChange,
        loadProfile,
        getClient: () => state.client,
        getUser: () => state.user,
        getProfile: () => state.profile,
        getUserCoords: () => state.userCoords,
        isAuthenticated: () => Boolean(state.user),
        isStaff: () => Boolean(
            state.profile &&
            (state.profile.role === 'admin' || (state.profile.role === 'hospital' && state.profile.verified))
        ),
        signInWithPassword,
        signUpWithPassword,
        signInWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        sendPasswordReset,
        signOut,
        updateProfile,
        fetchInventory,
        revealContact,
        submitDonation,
        fetchVouchers,
        verifyVoucher,
        redeemVoucherAtomic,
        submitBloodRequest,
        fetchCriticalAlerts,
        offerToFulfillRequest,
        respondToDonorOffer,
        respondToDirectRequest,
        deleteBloodRequest,
        fetchFulfillerAssignments,
        fetchCamps,
        fetchPublicStats,
        fetchCampRsvpSummary,
        rsvpForCamp,
        cancelCampRsvp,
        publishHospitalStock,
        updateStockUnits,
        deleteStockEntry,
        clearSampleSeedStock,
        createDonationCamp,
        subscribeRealtime,
        renderQrCode,
        buildQrVerifyUrl,
        downloadPassCardPng,
        downloadCertificatePng,
        requestBrowserNotificationPermission,
        sendBrowserNotification,
        fetchNotificationsFeed,
        refreshNotificationBadge,
        registerServiceWorkerSafe
    };
})(window);
