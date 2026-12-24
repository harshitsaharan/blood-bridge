-- ============================================================
-- BLOOD BRIDGE — PRODUCTION SUPABASE SCHEMA, RLS & RPCs
-- Run in Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------
-- 1. PROFILES
-- Synced with auth.users; never exposes phone numbers publicly
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id                  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email               text,
    full_name           text NOT NULL DEFAULT '',
    role                text NOT NULL DEFAULT 'donor'
                        CHECK (role IN ('donor', 'hospital', 'admin')),
    blood_group         text
                        CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    city                text NOT NULL DEFAULT '',
    phone               text,
    lat                 double precision,
    lng                 double precision,
    last_donation_at    timestamptz,
    is_available        boolean NOT NULL DEFAULT true,
    verified            boolean NOT NULL DEFAULT false,
    verification_status text NOT NULL DEFAULT 'pending'
                        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Helper functions (SECURITY DEFINER avoids infinite recursion in RLS)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
          AND lower(COALESCE(email, '')) IN ('harshitsaharan09@gmail.com', 'harshg987654321@gmail.com')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_verified_hospital_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (role = 'admin' OR (role = 'hospital' AND verified = true))
    );
$$;

-- Updated_at & privilege-escalation protection trigger on profiles
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    NEW.updated_at := now();

    -- Only postgres/service_role (auth.uid() IS NULL) or an admin may alter role / verification fields
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
        NEW.role := OLD.role;
        NEW.verified := OLD.verified;
        NEW.verification_status := OLD.verification_status;
    END IF;

    -- Prevent promoting any email outside the authorized admin list
    IF NEW.role = 'admin' AND lower(COALESCE(NEW.email, OLD.email, '')) NOT IN ('harshitsaharan09@gmail.com', 'harshg987654321@gmail.com') THEN
        RAISE EXCEPTION 'Only authorized admin emails may hold the admin role';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_update ON public.profiles;
CREATE TRIGGER trg_guard_profile_update
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_profile_update();

-- Automatically provision profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_req_role text;
    v_role     text;
    v_bg       text;
BEGIN
    v_req_role := lower(COALESCE(NEW.raw_user_meta_data->>'role', 'donor'));
    IF lower(COALESCE(NEW.email, '')) IN ('harshitsaharan09@gmail.com', 'harshg987654321@gmail.com') THEN
        v_role := 'admin';
    ELSE
        -- Self-registration only permits donor or hospital
        v_role := CASE WHEN v_req_role IN ('donor', 'hospital') THEN v_req_role ELSE 'donor' END;
    END IF;

    v_bg := upper(NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'blood_group', '')), ''));
    IF v_bg NOT IN ('A+','A-','B+','B-','AB+','AB-','O+','O-') THEN
        v_bg := NULL;
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        role,
        blood_group,
        city,
        phone,
        verified,
        verification_status
    )
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
        v_role,
        v_bg,
        COALESCE(NEW.raw_user_meta_data->>'city', ''),
        COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone'),
        CASE WHEN v_role = 'admin' THEN true ELSE false END,
        CASE WHEN v_role = 'admin' THEN 'verified' ELSE 'pending' END
    )
    ON CONFLICT (id) DO UPDATE SET
        email = COALESCE(EXCLUDED.email, public.profiles.email),
        role = CASE WHEN lower(COALESCE(EXCLUDED.email, '')) IN ('harshitsaharan09@gmail.com', 'harshg987654321@gmail.com') THEN 'admin' ELSE public.profiles.role END,
        verified = CASE WHEN lower(COALESCE(EXCLUDED.email, '')) IN ('harshitsaharan09@gmail.com', 'harshg987654321@gmail.com') THEN true ELSE public.profiles.verified END,
        verification_status = CASE WHEN lower(COALESCE(EXCLUDED.email, '')) IN ('harshitsaharan09@gmail.com', 'harshg987654321@gmail.com') THEN 'verified' ELSE public.profiles.verification_status END,
        full_name = CASE WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own_or_staff" ON public.profiles;
CREATE POLICY "profiles_select_own_or_staff"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (
        auth.uid() = id
        OR public.is_verified_hospital_or_admin()
    );

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = id
        AND role IN ('donor', 'hospital')
        AND verified = false
        AND verification_status = 'pending'
    );

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());


-- ------------------------------------------------------------
-- 2. BLOOD INVENTORY
-- Note: Individual donor phone numbers are NEVER stored here;
--       only institutional public helplines are in contact_public.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blood_inventory (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id            uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    name                text NOT NULL,
    blood_group         text NOT NULL
                        CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    city                text NOT NULL,
    address             text NOT NULL DEFAULT '',
    units               integer NOT NULL DEFAULT 1 CHECK (units >= 0),
    source_type         text NOT NULL
                        CHECK (source_type IN ('Blood Bank', 'Hospital', 'Donor')),
    contact_public      text, -- NULL for individual donors; institutional line only
    lat                 double precision,
    lng                 double precision,
    verified            boolean NOT NULL DEFAULT false,
    verification_status text NOT NULL DEFAULT 'pending'
                        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    verified_by         uuid REFERENCES public.profiles(id),
    verified_at         timestamptz,
    last_updated        timestamptz NOT NULL DEFAULT now(),
    created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_city_bg ON public.blood_inventory (lower(city), blood_group);
CREATE INDEX IF NOT EXISTS idx_inventory_owner ON public.blood_inventory (owner_id);

ALTER TABLE public.blood_inventory ENABLE ROW LEVEL SECURITY;

-- Public & authenticated users can browse inventory (never exposes donor phones)
DROP POLICY IF EXISTS "inventory_public_read" ON public.blood_inventory;
CREATE POLICY "inventory_public_read"
    ON public.blood_inventory FOR SELECT
    TO anon, authenticated
    USING (true);

-- Authenticated users can add their own Donor record (or verified hospitals/admins add institutional stock)
DROP POLICY IF EXISTS "inventory_insert_auth" ON public.blood_inventory;
CREATE POLICY "inventory_insert_auth"
    ON public.blood_inventory FOR INSERT
    TO authenticated
    WITH CHECK (
        owner_id = auth.uid()
        AND (
            source_type = 'Donor'
            OR public.is_verified_hospital_or_admin()
        )
    );

DROP POLICY IF EXISTS "inventory_update_owner_or_staff" ON public.blood_inventory;
CREATE POLICY "inventory_update_owner_or_staff"
    ON public.blood_inventory FOR UPDATE
    TO authenticated
    USING (owner_id = auth.uid() OR public.is_verified_hospital_or_admin())
    WITH CHECK (owner_id = auth.uid() OR public.is_verified_hospital_or_admin());

DROP POLICY IF EXISTS "inventory_delete_owner_or_admin" ON public.blood_inventory;
CREATE POLICY "inventory_delete_owner_or_admin"
    ON public.blood_inventory FOR DELETE
    TO authenticated
    USING (owner_id = auth.uid() OR public.is_admin());


-- ------------------------------------------------------------
-- 3. BLOOD REQUESTS & REALTIME CRITICAL ALERTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blood_requests (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    patient_name         text NOT NULL,
    blood_group          text NOT NULL
                         CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    hospital_name        text NOT NULL,
    city                 text NOT NULL DEFAULT '',
    units_needed         integer NOT NULL DEFAULT 1 CHECK (units_needed BETWEEN 1 AND 20),
    urgency              text NOT NULL DEFAULT 'urgent'
                         CHECK (urgency IN ('critical', 'urgent', 'planned')),
    contact_phone        text NOT NULL,
    voucher_code         text,
    voucher_redeemed     boolean NOT NULL DEFAULT false,
    status               text NOT NULL DEFAULT 'open'
                         CHECK (status IN ('open', 'matched', 'dispatched', 'fulfilled', 'cancelled')),
    matched_inventory_id uuid REFERENCES public.blood_inventory(id) ON DELETE SET NULL,
    matched_by           uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    target_inventory_id  uuid REFERENCES public.blood_inventory(id) ON DELETE SET NULL,
    target_owner_id      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    lat                  double precision,
    lng                  double precision,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.blood_requests ADD COLUMN IF NOT EXISTS target_inventory_id uuid REFERENCES public.blood_inventory(id) ON DELETE SET NULL;
ALTER TABLE public.blood_requests ADD COLUMN IF NOT EXISTS target_owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_requests_requester ON public.blood_requests (requester_id);
CREATE INDEX IF NOT EXISTS idx_requests_target_owner ON public.blood_requests (target_owner_id);
CREATE INDEX IF NOT EXISTS idx_requests_status_urgency ON public.blood_requests (status, urgency);

ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;

-- Requesters, targeted donors/hospitals, and verified staff can view
DROP POLICY IF EXISTS "requests_select_own_or_staff" ON public.blood_requests;
CREATE POLICY "requests_select_own_or_staff"
    ON public.blood_requests FOR SELECT
    TO authenticated
    USING (
        requester_id = auth.uid()
        OR target_owner_id = auth.uid()
        OR public.is_verified_hospital_or_admin()
    );

-- Signed-in users create requests tied to their uid (guests can be disabled or use edge/local fallback)
DROP POLICY IF EXISTS "requests_insert_auth" ON public.blood_requests;
CREATE POLICY "requests_insert_auth"
    ON public.blood_requests FOR INSERT
    TO authenticated
    WITH CHECK (requester_id = auth.uid());

DROP POLICY IF EXISTS "requests_update_own_or_staff" ON public.blood_requests;
CREATE POLICY "requests_update_own_or_staff"
    ON public.blood_requests FOR UPDATE
    TO authenticated
    USING (
        requester_id = auth.uid()
        OR target_owner_id = auth.uid()
        OR public.is_verified_hospital_or_admin()
    )
    WITH CHECK (
        requester_id = auth.uid()
        OR target_owner_id = auth.uid()
        OR public.is_verified_hospital_or_admin()
    );

DROP POLICY IF EXISTS "requests_delete_own_or_admin" ON public.blood_requests;
CREATE POLICY "requests_delete_own_or_admin"
    ON public.blood_requests FOR DELETE
    TO authenticated
    USING (requester_id = auth.uid() OR public.is_admin());

-- Non-PII public/realtime alert feed populated by trigger from blood_requests
CREATE TABLE IF NOT EXISTS public.blood_request_alerts (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id    uuid UNIQUE NOT NULL REFERENCES public.blood_requests(id) ON DELETE CASCADE,
    blood_group   text NOT NULL,
    hospital_name text NOT NULL,
    city          text NOT NULL DEFAULT '',
    units_needed  integer NOT NULL DEFAULT 1,
    urgency       text NOT NULL,
    status        text NOT NULL DEFAULT 'open',
    created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.blood_request_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "alerts_public_read" ON public.blood_request_alerts;
CREATE POLICY "alerts_public_read"
    ON public.blood_request_alerts FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE OR REPLACE FUNCTION public.sync_request_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.blood_request_alerts (
        request_id, blood_group, hospital_name, city, units_needed, urgency, status, created_at
    )
    VALUES (
        NEW.id, NEW.blood_group, NEW.hospital_name, NEW.city, NEW.units_needed, NEW.urgency, NEW.status, NEW.created_at
    )
    ON CONFLICT (request_id) DO UPDATE SET
        blood_group   = EXCLUDED.blood_group,
        hospital_name = EXCLUDED.hospital_name,
        city          = EXCLUDED.city,
        units_needed  = EXCLUDED.units_needed,
        urgency       = EXCLUDED.urgency,
        status        = EXCLUDED.status;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_request_alert ON public.blood_requests;
CREATE TRIGGER trg_sync_request_alert
    AFTER INSERT OR UPDATE ON public.blood_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_request_alert();


-- ------------------------------------------------------------
-- 4. VOUCHERS (ASSURANCE PASSES)
-- Client CANNOT insert or update vouchers directly!
-- All issuance and redemption go through SECURITY DEFINER RPCs.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vouchers (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code                text NOT NULL UNIQUE,
    qr_token            text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
    donor_id            uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    donor_name          text NOT NULL,
    blood_group         text NOT NULL
                        CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    city                text NOT NULL DEFAULT '',
    status              text NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'redeemed', 'expired', 'revoked')),
    issued_at           timestamptz NOT NULL DEFAULT now(),
    expires_at          timestamptz NOT NULL DEFAULT (now() + interval '2 years'),
    redeemed_at         timestamptz,
    redeemed_by         uuid REFERENCES public.profiles(id),
    redeemed_request_id uuid REFERENCES public.blood_requests(id),
    redeemed_hospital   text,
    created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vouchers_donor ON public.vouchers (donor_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_code ON public.vouchers (upper(code));

ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vouchers_select_own_or_staff" ON public.vouchers;
CREATE POLICY "vouchers_select_own_or_staff"
    ON public.vouchers FOR SELECT
    TO authenticated
    USING (
        donor_id = auth.uid()
        OR public.is_verified_hospital_or_admin()
    );
-- Intentionally NO INSERT / UPDATE / DELETE policies on vouchers for authenticated users.


-- ------------------------------------------------------------
-- 5. DONATION CAMPS (FOR camps.html LEAFLET MAP)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.donation_camps (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title       text NOT NULL,
    organizer   text NOT NULL,
    city        text NOT NULL,
    address     text NOT NULL,
    starts_at   timestamptz NOT NULL,
    ends_at     timestamptz NOT NULL,
    lat         double precision NOT NULL,
    lng         double precision NOT NULL,
    slots_total integer NOT NULL DEFAULT 100,
    created_by  uuid REFERENCES public.profiles(id),
    created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.donation_camps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "camps_public_read" ON public.donation_camps;
CREATE POLICY "camps_public_read"
    ON public.donation_camps FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "camps_staff_manage" ON public.donation_camps;
CREATE POLICY "camps_staff_manage"
    ON public.donation_camps FOR ALL
    TO authenticated
    USING (public.is_verified_hospital_or_admin())
    WITH CHECK (public.is_verified_hospital_or_admin());


-- ------------------------------------------------------------
-- 6. ATOMIC SERVER-SIDE RPCs
-- ------------------------------------------------------------

-- 6A. Log Donation + Enforce 56-Day Eligibility Lock + Issue Voucher
CREATE OR REPLACE FUNCTION public.log_donation_and_issue_voucher(
    p_full_name     text,
    p_blood_group   text,
    p_city          text,
    p_phone         text,
    p_donation_type text DEFAULT 'completed',
    p_lat           double precision DEFAULT NULL,
    p_lng           double precision DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid         uuid := auth.uid();
    v_profile     public.profiles%ROWTYPE;
    v_days_since  numeric;
    v_days_left   integer;
    v_next_date   timestamptz;
    v_inv_id      uuid;
    v_code        text;
    v_voucher     public.vouchers%ROWTYPE;
    v_chars       text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_i           integer;
    v_attempt     integer := 0;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Please sign in to log a donation.');
    END IF;

    IF p_blood_group NOT IN ('A+','A-','B+','B-','AB+','AB-','O+','O-') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_BLOOD_GROUP', 'message', 'Invalid blood group.');
    END IF;

    -- Lock profile row to prevent concurrent 56-day bypass
    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO public.profiles (id, full_name, blood_group, city, phone, lat, lng)
        VALUES (v_uid, p_full_name, p_blood_group, p_city, p_phone, p_lat, p_lng)
        RETURNING * INTO v_profile;
    END IF;

    -- Enforce 56-day cooldown for completed donations
    IF p_donation_type = 'completed' AND v_profile.last_donation_at IS NOT NULL THEN
        v_days_since := EXTRACT(EPOCH FROM (now() - v_profile.last_donation_at)) / 86400.0;
        IF v_days_since < 56 THEN
            v_days_left := CEIL(56 - v_days_since);
            v_next_date := v_profile.last_donation_at + interval '56 days';
            RETURN jsonb_build_object(
                'ok', false,
                'error', 'ELIGIBILITY_LOCK',
                'days_remaining', v_days_left,
                'next_eligible_at', v_next_date,
                'message', format('56-day eligibility lock active. You can donate again in %s day(s).', v_days_left)
            );
        END IF;
    END IF;

    -- Sync profile
    UPDATE public.profiles SET
        full_name        = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
        blood_group      = p_blood_group,
        city             = COALESCE(NULLIF(trim(p_city), ''), city),
        phone            = COALESCE(NULLIF(trim(p_phone), ''), phone),
        lat              = COALESCE(p_lat, lat),
        lng              = COALESCE(p_lng, lng),
        last_donation_at = CASE WHEN p_donation_type = 'completed' THEN now() ELSE last_donation_at END,
        is_available     = true
    WHERE id = v_uid;

    -- Upsert/insert donor entry in public inventory (contact_public intentionally NULL for donors)
    INSERT INTO public.blood_inventory (
        owner_id, name, blood_group, city, address, units, source_type, contact_public, lat, lng, verified, verification_status, last_updated
    )
    VALUES (
        v_uid,
        trim(p_full_name) || ' (Verified Donor)',
        p_blood_group,
        trim(p_city),
        trim(p_city),
        1,
        'Donor',
        NULL,
        p_lat,
        p_lng,
        false,
        'pending',
        now()
    )
    RETURNING id INTO v_inv_id;

    -- Issue server-generated voucher if completed donation
    IF p_donation_type = 'completed' THEN
        LOOP
            v_attempt := v_attempt + 1;
            v_code := 'BB-FREE-';
            FOR v_i IN 1..6 LOOP
                v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
            END LOOP;

            BEGIN
                INSERT INTO public.vouchers (code, donor_id, donor_name, blood_group, city)
                VALUES (v_code, v_uid, trim(p_full_name), p_blood_group, trim(p_city))
                RETURNING * INTO v_voucher;
                EXIT;
            EXCEPTION WHEN unique_violation THEN
                IF v_attempt >= 10 THEN
                    RAISE EXCEPTION 'Could not generate unique voucher code';
                END IF;
            END;
        END LOOP;

        RETURN jsonb_build_object(
            'ok', true,
            'inventory_id', v_inv_id,
            'voucher', row_to_json(v_voucher)
        );
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'inventory_id', v_inv_id,
        'voucher', NULL
    );
END;
$$;


-- 6B. Atomic Server-Side Voucher Redemption (Row Lock prevents double-spend)
CREATE OR REPLACE FUNCTION public.redeem_voucher_atomic(
    p_code_or_token text,
    p_request_id    uuid DEFAULT NULL,
    p_hospital      text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid       uuid := auth.uid();
    v_is_staff  boolean;
    v_voucher   public.vouchers%ROWTYPE;
    v_req       public.blood_requests%ROWTYPE;
    v_clean     text := trim(COALESCE(p_code_or_token, ''));
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Sign in required to redeem a voucher.');
    END IF;

    IF v_clean = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_CODE', 'message', 'Voucher code or QR token is required.');
    END IF;

    v_is_staff := public.is_verified_hospital_or_admin();

    -- Row-level lock prevents concurrent double redemption
    SELECT * INTO v_voucher
    FROM public.vouchers
    WHERE upper(code) = upper(v_clean) OR qr_token = v_clean
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND', 'message', 'Voucher code not found.');
    END IF;

    IF v_voucher.donor_id <> v_uid AND NOT v_is_staff THEN
        RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'You are not authorized to redeem this voucher.');
    END IF;

    IF v_voucher.status = 'redeemed' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'ALREADY_REDEEMED', 'message', 'This voucher has already been redeemed.');
    END IF;

    IF v_voucher.status <> 'active' OR v_voucher.expires_at <= now() THEN
        UPDATE public.vouchers SET status = 'expired'
        WHERE id = v_voucher.id AND status = 'active' AND expires_at <= now();
        RETURN jsonb_build_object('ok', false, 'error', 'EXPIRED', 'message', 'This voucher is expired or inactive.');
    END IF;

    IF p_request_id IS NOT NULL THEN
        SELECT * INTO v_req FROM public.blood_requests WHERE id = p_request_id FOR UPDATE;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('ok', false, 'error', 'REQUEST_NOT_FOUND', 'message', 'Linked blood request not found.');
        END IF;
        IF v_req.requester_id <> v_uid AND NOT v_is_staff THEN
            RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN_REQUEST', 'message', 'Not authorized for this blood request.');
        END IF;
    END IF;

    UPDATE public.vouchers SET
        status              = 'redeemed',
        redeemed_at         = now(),
        redeemed_by         = v_uid,
        redeemed_request_id = p_request_id,
        redeemed_hospital   = COALESCE(NULLIF(trim(p_hospital), ''), v_req.hospital_name)
    WHERE id = v_voucher.id
    RETURNING * INTO v_voucher;

    IF p_request_id IS NOT NULL THEN
        UPDATE public.blood_requests SET
            voucher_code     = v_voucher.code,
            voucher_redeemed = true,
            updated_at       = now()
        WHERE id = p_request_id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'voucher', row_to_json(v_voucher));
END;
$$;


-- 6C. Verify Voucher / QR Token (Read-only check)
CREATE OR REPLACE FUNCTION public.verify_voucher_pass(p_code_or_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid      uuid := auth.uid();
    v_is_staff boolean;
    v_voucher  public.vouchers%ROWTYPE;
    v_clean    text := trim(COALESCE(p_code_or_token, ''));
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Sign in to verify a voucher.');
    END IF;

    v_is_staff := public.is_verified_hospital_or_admin();

    SELECT * INTO v_voucher
    FROM public.vouchers
    WHERE upper(code) = upper(v_clean) OR qr_token = v_clean;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND', 'message', 'Voucher not found.');
    END IF;

    IF v_voucher.donor_id <> v_uid AND NOT v_is_staff THEN
        RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'Only the pass holder or verified hospital staff can inspect this pass.');
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'valid', (v_voucher.status = 'active' AND v_voucher.expires_at > now()),
        'voucher', jsonb_build_object(
            'id', v_voucher.id,
            'code', v_voucher.code,
            'donor_name', v_voucher.donor_name,
            'blood_group', v_voucher.blood_group,
            'city', v_voucher.city,
            'status', CASE WHEN v_voucher.status = 'active' AND v_voucher.expires_at <= now() THEN 'expired' ELSE v_voucher.status END,
            'issued_at', v_voucher.issued_at,
            'expires_at', v_voucher.expires_at,
            'redeemed_at', v_voucher.redeemed_at,
            'redeemed_hospital', v_voucher.redeemed_hospital
        )
    );
END;
$$;


-- 6D. Gated Contact Reveal (Never exposes donor phones publicly)
CREATE OR REPLACE FUNCTION public.reveal_inventory_contact(
    p_inventory_id uuid,
    p_request_id   uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid       uuid := auth.uid();
    v_inv       public.blood_inventory%ROWTYPE;
    v_phone     text;
    v_matched   boolean := false;
BEGIN
    SELECT * INTO v_inv FROM public.blood_inventory WHERE id = p_inventory_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND', 'message', 'Inventory listing not found.');
    END IF;

    -- Institutional Blood Banks & Hospitals expose their public helpline
    IF v_inv.source_type IN ('Blood Bank', 'Hospital') THEN
        RETURN jsonb_build_object(
            'ok', true,
            'contact', COALESCE(v_inv.contact_public, 'Helpline unavailable'),
            'type', v_inv.source_type
        );
    END IF;

    -- Individual Donors require authentication + ownership / staff / active request match
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'error', 'AUTH_REQUIRED',
            'message', 'Sign in and match a blood request to reveal donor contact.'
        );
    END IF;

    IF v_inv.owner_id = v_uid OR public.is_verified_hospital_or_admin() THEN
        v_matched := true;
    ELSIF p_request_id IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1 FROM public.blood_requests r
            WHERE r.id = p_request_id
              AND r.requester_id = v_uid
              AND r.status IN ('open', 'matched', 'dispatched')
              AND (r.matched_inventory_id = p_inventory_id OR r.blood_group = v_inv.blood_group)
        ) INTO v_matched;
    ELSE
        SELECT EXISTS (
            SELECT 1 FROM public.blood_requests r
            WHERE r.requester_id = v_uid
              AND r.status IN ('open', 'matched', 'dispatched')
              AND (r.matched_inventory_id = p_inventory_id OR r.blood_group = v_inv.blood_group)
        ) INTO v_matched;
    END IF;

    IF NOT v_matched THEN
        RETURN jsonb_build_object(
            'ok', false,
            'error', 'REQUEST_MATCH_REQUIRED',
            'message', 'Submit an active blood request for ' || v_inv.blood_group || ' to unlock donor contact.'
        );
    END IF;

    SELECT phone INTO v_phone FROM public.profiles WHERE id = v_inv.owner_id;

    RETURN jsonb_build_object(
        'ok', true,
        'contact', COALESCE(NULLIF(v_phone, ''), 'Contact not provided by donor'),
        'type', 'Donor'
    );
END;
$$;


-- 6E. Hospital / Admin Verification Queue Actions
CREATE OR REPLACE FUNCTION public.review_verification_item(
    p_target_type text, -- 'inventory' | 'profile'
    p_target_id   uuid,
    p_decision    text  -- 'verified' | 'rejected'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL OR NOT public.is_verified_hospital_or_admin() THEN
        RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'Verified hospital or admin access required.');
    END IF;

    IF p_decision NOT IN ('verified', 'rejected') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_DECISION', 'message', 'Decision must be verified or rejected.');
    END IF;

    IF p_target_type = 'inventory' THEN
        UPDATE public.blood_inventory SET
            verified            = (p_decision = 'verified'),
            verification_status = p_decision,
            verified_by         = v_uid,
            verified_at         = now(),
            last_updated        = now()
        WHERE id = p_target_id;
    ELSIF p_target_type = 'profile' THEN
        IF NOT public.is_admin() THEN
            RETURN jsonb_build_object('ok', false, 'error', 'ADMIN_REQUIRED', 'message', 'Only admins can verify hospital or user profiles.');
        END IF;
        UPDATE public.profiles SET
            verified            = (p_decision = 'verified'),
            verification_status = p_decision,
            updated_at          = now()
        WHERE id = p_target_id;
    ELSE
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_TARGET', 'message', 'Unknown target type.');
    END IF;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND', 'message', 'Target item not found.');
    END IF;

    RETURN jsonb_build_object('ok', true, 'decision', p_decision);
END;
$$;


-- 6F. Request Status Transition RPC
CREATE OR REPLACE FUNCTION public.update_request_status(
    p_request_id           uuid,
    p_status               text,
    p_matched_inventory_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid      uuid := auth.uid();
    v_req      public.blood_requests%ROWTYPE;
    v_is_staff boolean := public.is_verified_hospital_or_admin();
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    END IF;

    IF p_status NOT IN ('open', 'matched', 'dispatched', 'fulfilled', 'cancelled') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_STATUS');
    END IF;

    SELECT * INTO v_req FROM public.blood_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
    END IF;

    IF NOT v_is_staff AND NOT (v_req.requester_id = v_uid AND p_status = 'cancelled') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'Staff permission required.');
    END IF;

    UPDATE public.blood_requests SET
        status               = p_status,
        matched_inventory_id = COALESCE(p_matched_inventory_id, matched_inventory_id),
        matched_by           = CASE WHEN v_is_staff THEN v_uid ELSE matched_by END,
        updated_at           = now()
    WHERE id = p_request_id
    RETURNING * INTO v_req;

    RETURN jsonb_build_object('ok', true, 'request', row_to_json(v_req));
END;
$$;


-- Grant execute permissions on RPCs to authenticated (and anon for public contact reveal of institutions)
REVOKE ALL ON FUNCTION public.log_donation_and_issue_voucher(text, text, text, text, text, double precision, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_donation_and_issue_voucher(text, text, text, text, text, double precision, double precision) TO authenticated;

REVOKE ALL ON FUNCTION public.redeem_voucher_atomic(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_voucher_atomic(text, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_voucher_pass(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_voucher_pass(text) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_inventory_contact(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reveal_inventory_contact(uuid, uuid) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.review_verification_item(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_verification_item(text, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.update_request_status(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_request_status(uuid, text, uuid) TO authenticated;


-- Explicit Data API Table & Schema Grants (required when default privileges are restricted)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

REVOKE ALL ON public.profiles FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

GRANT SELECT ON public.blood_inventory TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.blood_inventory TO authenticated;

REVOKE ALL ON public.blood_requests FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blood_requests TO authenticated;

GRANT SELECT ON public.blood_request_alerts TO anon, authenticated;

REVOKE ALL ON public.vouchers FROM anon;
GRANT SELECT ON public.vouchers TO authenticated;

GRANT SELECT ON public.donation_camps TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.donation_camps TO authenticated;


-- ------------------------------------------------------------
-- 6C. DONATION CAMP RSVPs & LIVE SLOT COUNTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.camp_rsvps (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    camp_id    uuid NOT NULL REFERENCES public.donation_camps(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status     text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (camp_id, user_id)
);

ALTER TABLE public.camp_rsvps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "camp_rsvps_select_own_or_staff" ON public.camp_rsvps;
CREATE POLICY "camp_rsvps_select_own_or_staff"
    ON public.camp_rsvps FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_verified_hospital_or_admin());

DROP POLICY IF EXISTS "camp_rsvps_insert_own" ON public.camp_rsvps;
CREATE POLICY "camp_rsvps_insert_own"
    ON public.camp_rsvps FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "camp_rsvps_update_own" ON public.camp_rsvps;
CREATE POLICY "camp_rsvps_update_own"
    ON public.camp_rsvps FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

REVOKE ALL ON public.camp_rsvps FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.camp_rsvps TO authenticated;

CREATE OR REPLACE FUNCTION public.get_camp_rsvp_counts()
RETURNS TABLE (camp_id uuid, rsvp_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT r.camp_id, count(*)::bigint AS rsvp_count
    FROM public.camp_rsvps r
    WHERE r.status = 'confirmed'
    GROUP BY r.camp_id;
$$;

CREATE OR REPLACE FUNCTION public.rsvp_for_camp(p_camp_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid   uuid := auth.uid();
    v_camp  public.donation_camps%ROWTYPE;
    v_taken bigint;
    v_exist text;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Sign in to RSVP for a camp.');
    END IF;

    SELECT * INTO v_camp FROM public.donation_camps WHERE id = p_camp_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND', 'message', 'Camp not found.');
    END IF;

    SELECT status INTO v_exist FROM public.camp_rsvps WHERE camp_id = p_camp_id AND user_id = v_uid;
    IF v_exist = 'confirmed' THEN
        SELECT count(*) INTO v_taken FROM public.camp_rsvps WHERE camp_id = p_camp_id AND status = 'confirmed';
        RETURN jsonb_build_object('ok', true, 'already_registered', true, 'rsvp_count', v_taken);
    END IF;

    SELECT count(*) INTO v_taken FROM public.camp_rsvps WHERE camp_id = p_camp_id AND status = 'confirmed';
    IF v_taken >= v_camp.slots_total THEN
        RETURN jsonb_build_object('ok', false, 'error', 'CAMP_FULL', 'message', 'All slots for this camp are full.');
    END IF;

    INSERT INTO public.camp_rsvps (camp_id, user_id, status)
    VALUES (p_camp_id, v_uid, 'confirmed')
    ON CONFLICT (camp_id, user_id) DO UPDATE SET status = 'confirmed';

    RETURN jsonb_build_object('ok', true, 'rsvp_count', v_taken + 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_camp_rsvp(p_camp_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    END IF;
    UPDATE public.camp_rsvps SET status = 'cancelled' WHERE camp_id = p_camp_id AND user_id = v_uid;
    RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.get_camp_rsvp_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_camp_rsvp_counts() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rsvp_for_camp(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rsvp_for_camp(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_camp_rsvp(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_camp_rsvp(uuid) TO authenticated;

-- Non-PII Live Public Stats RPC
CREATE OR REPLACE FUNCTION public.get_public_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'donors_count', (SELECT count(*) FROM public.profiles WHERE role = 'donor'),
        'centers_count', (SELECT count(*) FROM public.blood_inventory WHERE source_type IN ('Hospital', 'Blood Bank')),
        'units_count', (SELECT COALESCE(sum(units), 0) FROM public.blood_inventory),
        'cities_count', (SELECT count(DISTINCT lower(city)) FROM public.blood_inventory WHERE city <> ''),
        'camps_count', (SELECT count(*) FROM public.donation_camps),
        'vouchers_count', (SELECT count(*) FROM public.vouchers),
        'open_alerts_count', (SELECT count(*) FROM public.blood_request_alerts WHERE status IN ('open', 'matched'))
    );
$$;

REVOKE ALL ON FUNCTION public.get_public_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_stats() TO anon, authenticated;


-- ------------------------------------------------------------
-- 6D. DONOR REQUEST FULFILLMENT OFFERS
-- Allows any signed-in donor to offer to fulfill an open request;
-- donor phone is shared ONLY with that request's requester & staff.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blood_request_offers (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id        uuid NOT NULL REFERENCES public.blood_requests(id) ON DELETE CASCADE,
    donor_id          uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    donor_name        text NOT NULL,
    donor_blood_group text,
    donor_city        text NOT NULL DEFAULT '',
    donor_phone       text NOT NULL DEFAULT '',
    note              text NOT NULL DEFAULT '',
    status            text NOT NULL DEFAULT 'offered'
                      CHECK (status IN ('offered', 'accepted', 'completed', 'withdrawn')),
    created_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (request_id, donor_id)
);

ALTER TABLE public.blood_request_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offers_select_donor_requester_or_staff" ON public.blood_request_offers;
CREATE POLICY "offers_select_donor_requester_or_staff"
    ON public.blood_request_offers FOR SELECT
    TO authenticated
    USING (
        donor_id = auth.uid()
        OR public.is_verified_hospital_or_admin()
        OR EXISTS (
            SELECT 1 FROM public.blood_requests r
            WHERE r.id = blood_request_offers.request_id
              AND r.requester_id = auth.uid()
        )
    );

REVOKE ALL ON public.blood_request_offers FROM anon;
GRANT SELECT ON public.blood_request_offers TO authenticated;

CREATE OR REPLACE FUNCTION public.offer_to_fulfill_request(
    p_request_id uuid,
    p_phone      text DEFAULT NULL,
    p_note       text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid        uuid := auth.uid();
    v_profile    public.profiles%ROWTYPE;
    v_req        public.blood_requests%ROWTYPE;
    v_days_since numeric;
    v_days_left  integer;
    v_phone      text;
    v_offer      public.blood_request_offers%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Sign in to offer to donate.');
    END IF;

    SELECT * INTO v_req FROM public.blood_requests WHERE id = p_request_id;
    IF NOT FOUND OR v_req.status NOT IN ('open', 'matched') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'REQUEST_CLOSED', 'message', 'This request is no longer open.');
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'PROFILE_MISSING', 'message', 'Complete your profile first.');
    END IF;

    IF v_profile.last_donation_at IS NOT NULL THEN
        v_days_since := EXTRACT(EPOCH FROM (now() - v_profile.last_donation_at)) / 86400.0;
        IF v_days_since < 56 THEN
            v_days_left := CEIL(56 - v_days_since);
            RETURN jsonb_build_object('ok', false, 'error', 'ELIGIBILITY_LOCK', 'message', format('56-day lock active. Eligible again in %s day(s).', v_days_left));
        END IF;
    END IF;

    v_phone := COALESCE(NULLIF(trim(COALESCE(p_phone, '')), ''), NULLIF(trim(COALESCE(v_profile.phone, '')), ''), '');
    IF v_phone = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'PHONE_REQUIRED', 'message', 'Add your phone number in Profile so the requester can contact you.');
    END IF;

    IF COALESCE(v_profile.phone, '') = '' THEN
        UPDATE public.profiles SET phone = v_phone WHERE id = v_uid;
    END IF;

    INSERT INTO public.blood_request_offers (
        request_id, donor_id, donor_name, donor_blood_group, donor_city, donor_phone, note, status
    )
    VALUES (
        p_request_id,
        v_uid,
        COALESCE(NULLIF(v_profile.full_name, ''), NULLIF(v_profile.email, ''), 'Verified Donor'),
        v_profile.blood_group,
        COALESCE(v_profile.city, ''),
        v_phone,
        COALESCE(p_note, ''),
        'offered'
    )
    ON CONFLICT (request_id, donor_id) DO UPDATE SET
        donor_phone = EXCLUDED.donor_phone,
        note        = EXCLUDED.note,
        status      = 'offered'
    RETURNING * INTO v_offer;

    RETURN jsonb_build_object('ok', true, 'offer', row_to_json(v_offer));
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_to_donor_offer(
    p_offer_id uuid,
    p_decision text -- 'accepted' | 'completed' | 'withdrawn'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid      uuid := auth.uid();
    v_offer    public.blood_request_offers%ROWTYPE;
    v_req      public.blood_requests%ROWTYPE;
    v_is_staff boolean := public.is_verified_hospital_or_admin();
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    END IF;
    IF p_decision NOT IN ('accepted', 'completed', 'withdrawn') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_DECISION');
    END IF;

    SELECT * INTO v_offer FROM public.blood_request_offers WHERE id = p_offer_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
    END IF;
    SELECT * INTO v_req FROM public.blood_requests WHERE id = v_offer.request_id FOR UPDATE;

    IF p_decision = 'withdrawn' THEN
        IF v_offer.donor_id <> v_uid AND NOT v_is_staff THEN
            RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN');
        END IF;
    ELSIF p_decision = 'completed' THEN
        IF v_req.requester_id <> v_uid
           AND NOT (v_offer.donor_id = v_uid AND v_offer.status = 'accepted')
           AND NOT v_is_staff THEN
            RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'Only the requester, accepted fulfiller, or staff can mark completed.');
        END IF;
    ELSE
        IF v_req.requester_id <> v_uid AND NOT v_is_staff THEN
            RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'Only the requester or staff can accept.');
        END IF;
    END IF;

    UPDATE public.blood_request_offers SET status = p_decision WHERE id = p_offer_id RETURNING * INTO v_offer;

    IF p_decision = 'accepted' AND v_req.status = 'open' THEN
        UPDATE public.blood_requests SET status = 'matched', updated_at = now() WHERE id = v_req.id;
    ELSIF p_decision = 'completed' THEN
        UPDATE public.blood_requests SET status = 'fulfilled', updated_at = now() WHERE id = v_req.id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'offer', row_to_json(v_offer));
END;
$$;

REVOKE ALL ON FUNCTION public.offer_to_fulfill_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.offer_to_fulfill_request(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.respond_to_donor_offer(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_donor_offer(uuid, text) TO authenticated;

-- Accepted Fulfiller Assignments (shares requester contact once requester accepts offer)
CREATE OR REPLACE FUNCTION public.get_fulfiller_active_assignments()
RETURNS TABLE (
    offer_id      uuid,
    offer_status  text,
    request_id    uuid,
    patient_name  text,
    blood_group   text,
    hospital_name text,
    city          text,
    units_needed  integer,
    urgency       text,
    contact_phone text,
    req_status    text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        o.id AS offer_id,
        o.status AS offer_status,
        r.id AS request_id,
        r.patient_name,
        r.blood_group,
        r.hospital_name,
        r.city,
        r.units_needed,
        r.urgency,
        r.contact_phone,
        r.status AS req_status
    FROM public.blood_request_offers o
    JOIN public.blood_requests r ON r.id = o.request_id
    WHERE o.donor_id = auth.uid()
      AND o.status IN ('accepted', 'completed')
      AND r.status IN ('matched', 'dispatched', 'fulfilled')
    ORDER BY o.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_fulfiller_active_assignments() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_fulfiller_active_assignments() TO authenticated;

-- Direct Request Two-Way Response (Accept / Fulfill / Decline)
CREATE OR REPLACE FUNCTION public.respond_to_direct_request(
    p_request_id uuid,
    p_decision   text -- 'accepted' | 'fulfilled' | 'declined'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid      uuid := auth.uid();
    v_req      public.blood_requests%ROWTYPE;
    v_profile  public.profiles%ROWTYPE;
    v_is_staff boolean := public.is_verified_hospital_or_admin();
    v_inv_id   uuid;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    END IF;
    IF p_decision NOT IN ('accepted', 'fulfilled', 'declined') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'INVALID_DECISION');
    END IF;

    SELECT * INTO v_req FROM public.blood_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
    END IF;

    IF v_req.target_owner_id <> v_uid AND v_req.requester_id <> v_uid AND NOT v_is_staff THEN
        RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'message', 'Not authorized for this request.');
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

    IF p_decision = 'accepted' THEN
        UPDATE public.blood_requests SET
            status               = 'matched',
            matched_inventory_id = COALESCE(target_inventory_id, matched_inventory_id),
            matched_by           = v_uid,
            updated_at           = now()
        WHERE id = p_request_id
        RETURNING * INTO v_req;

        INSERT INTO public.blood_request_offers (
            request_id, donor_id, donor_name, donor_blood_group, donor_city, donor_phone, note, status
        )
        VALUES (
            p_request_id,
            v_uid,
            COALESCE(NULLIF(v_profile.full_name, ''), NULLIF(v_profile.email, ''), 'Verified Donor'),
            v_profile.blood_group,
            COALESCE(v_profile.city, ''),
            COALESCE(v_profile.phone, ''),
            'Accepted direct request',
            'accepted'
        )
        ON CONFLICT (request_id, donor_id) DO UPDATE SET
            donor_phone = COALESCE(NULLIF(EXCLUDED.donor_phone, ''), public.blood_request_offers.donor_phone),
            status      = 'accepted';

    ELSIF p_decision = 'fulfilled' THEN
        UPDATE public.blood_requests SET
            status     = 'fulfilled',
            updated_at = now()
        WHERE id = p_request_id
        RETURNING * INTO v_req;

        UPDATE public.blood_request_offers SET status = 'completed'
        WHERE request_id = p_request_id AND status IN ('offered', 'accepted');

        -- Decrement matched/target inventory so completed donor card leaves active search
        v_inv_id := COALESCE(v_req.matched_inventory_id, v_req.target_inventory_id);
        IF v_inv_id IS NOT NULL THEN
            UPDATE public.blood_inventory SET
                units        = GREATEST(0, units - GREATEST(1, COALESCE(v_req.units_needed, 1))),
                last_updated = now()
            WHERE id = v_inv_id;
        END IF;

    ELSIF p_decision = 'declined' THEN
        UPDATE public.blood_requests SET
            status     = 'cancelled',
            updated_at = now()
        WHERE id = p_request_id
        RETURNING * INTO v_req;
    END IF;

    RETURN jsonb_build_object('ok', true, 'request', row_to_json(v_req));
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_direct_request(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_direct_request(uuid, text) TO authenticated;


-- ------------------------------------------------------------
-- 7. REALTIME PUBLICATION
-- ------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'blood_request_alerts'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_request_alerts;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'blood_inventory'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_inventory;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'vouchers'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.vouchers;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'blood_request_offers'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_request_offers;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'blood_requests'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_requests;
    END IF;
END;
$$;
