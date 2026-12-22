# Blood Bridge — Supabase Backend Setup

## 1. File Plan
- `supabase/schema.sql` — Tables (`profiles`, `blood_inventory`, `blood_requests`, `blood_request_alerts`, `vouchers`, `donation_camps`), RLS policies, privilege guards, Realtime publication, and `SECURITY DEFINER` RPCs (`log_donation_and_issue_voucher`, `redeem_voucher_atomic`, `verify_voucher_pass`, `reveal_inventory_contact`, `review_verification_item`, `update_request_status`).
- `supabase/seed.sql` — Initial verified blood banks/hospitals and donation camps with coordinates.
- `config.js` — Runtime Supabase URL & anon key configuration (supports static hosting, GitHub Pages, or local override via `localStorage` / Settings).
- `supabase-service.js` — Shared Supabase client wrapper, Auth (Email/Password, Google OAuth, optional Phone OTP), 56-day eligibility helper, Geolocation + Haversine distance calculator, XSS-safe `escapeHtml()`, Realtime critical-request subscriptions, and offline/guest fallback storage.
- `index.html` & `app.js` & `style.css` — Main landing/search/donate/request/wallet experience upgraded to Supabase Auth, DB-backed inventory & requests, atomic voucher redemption, QR pass generation, contact reveal gating, and PWA registration.
- `dashboard.html` & `dashboard.js` — Authenticated Donor/Hospital/Admin dashboard: 56-day eligibility meter, QR pass modal, blood requests tracker, and Hospital/Admin verification & QR scanner/redemption queue.
- `camps.html` & `camps.js` — Interactive Leaflet map of upcoming blood donation camps & verified blood banks with Geolocation + Haversine nearest-first sorting.
- `offline.html`, `manifest.json`, `service-worker.js`, `assets/icons/*` — Subpath-safe PWA configuration.

## 2. Setup Steps
1. Create a Supabase project at <https://supabase.com>.
2. Open **SQL Editor** and run `supabase/schema.sql`, then run `supabase/seed.sql`.
3. In **Authentication → Providers**, enable **Email** and **Google** (add your site URL and `https://<your-domain>/index.html` / `https://<user>.github.io/<repo>/index.html` to Redirect URLs). Optionally configure an SMS provider for Phone OTP.
4. Copy your Project URL and `anon` public key into `config.js` (or configure them directly inside the Login modal's ⚙️ Cloud Config panel).
5. To promote your first admin account, run in SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin', verified = true, verification_status = 'verified'
   WHERE email = 'your-admin@example.com';
   ```
