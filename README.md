# Blood Bridge

Blood Bridge is a production-ready blood donor network, live inventory search, emergency dispatch, and Blood Assurance Pass PWA backed by **Supabase** (Auth, Postgres, Realtime, Row-Level Security, and atomic RPCs).

## Key Features
- **Supabase Auth + Profiles**: Email/Password, Google OAuth, and optional Phone OTP synced to `public.profiles` (`donor` | `hospital` | `admin`, `blood_group`, `city`, `last_donation_at`).
- **Privacy & Row-Level Security**: Raw donor phone numbers are never returned in public search; donor contact reveal is gated behind authentication and active blood-request matching via `reveal_inventory_contact`.
- **Atomic Voucher RPC & QR Passes**: Server-generated Blood Assurance Passes (`vouchers`) with scannable QR codes (`qrcodejs`) and row-locked redemption via `redeem_voucher_atomic` so passes cannot be double-spent or forged client-side.
- **56-Day Eligibility Lock**: Enforced both in the UI and server-side inside `log_donation_and_issue_voucher`.
- **Realtime Critical Alerts**: Subscribes to `blood_request_alerts` over Supabase Realtime without exposing patient PII.
- **Geolocation + Haversine Distance**: Computes real distances when GPS coordinates are available.
- **Multi-Page PWA (GitHub Pages Ready)**: Subpath-safe relative paths across `index.html`, `dashboard.html` (profile, QR verifier, hospital/admin verification queue), `camps.html` (Leaflet map of donation camps), `offline.html`, `manifest.json`, and `service-worker.js`.

## Supabase Setup
1. Run [`supabase/schema.sql`](supabase/schema.sql) and [`supabase/seed.sql`](supabase/seed.sql) in your Supabase SQL Editor.
2. Set your Supabase Project URL and Publishable/Anon key in [`config.js`](config.js).
3. To promote an admin user:
   ```sql
   UPDATE public.profiles
   SET role = 'admin', verified = true, verification_status = 'verified'
   WHERE email = 'your-admin@example.com';
   ```
