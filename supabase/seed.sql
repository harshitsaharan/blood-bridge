-- ============================================================
-- BLOOD BRIDGE — SEED DATA (BLOOD BANKS, HOSPITALS & CAMPS)
-- Individual donor listings are excluded from public phone fields.
-- Run after supabase/schema.sql
-- ============================================================

INSERT INTO public.blood_inventory (
    name, blood_group, city, address, units, source_type, contact_public, lat, lng, verified, verification_status
) VALUES
    ('AIIMS Central Blood Bank',         'O-',  'Delhi',     'Sri Aurobindo Marg, Ansari Nagar, New Delhi', 6,  'Blood Bank', '+91 11-2658-8500', 28.5672, 77.2100, true, 'verified'),
    ('Apollo Hospital Blood Centre',     'A+',  'Delhi',     'Sarita Vihar, Mathura Road, New Delhi',         14, 'Hospital',   '+91 11-7179-1090', 28.5318, 77.2836, true, 'verified'),
    ('Red Cross Blood Bank Delhi',       'O+',  'Delhi',     'Red Cross Road, New Delhi',                     18, 'Blood Bank', '+91 11-2371-6424', 28.6227, 77.2121, true, 'verified'),
    ('Max Hospital Blood Repository',    'AB-', 'Delhi',     'Saket, New Delhi',                              3,  'Hospital',   '+91 11-2651-5050', 28.5275, 77.2125, true, 'verified'),
    ('Safdarjung Hospital Blood Bank',   'B+',  'Delhi',     'Ansari Nagar West, New Delhi',                  10, 'Blood Bank', '+91 11-2673-0000', 28.5681, 77.2055, true, 'verified'),
    ('Lilavati Hospital Blood Bank',     'A+',  'Mumbai',    'Bandra (W), Mumbai',                            11, 'Hospital',   '+91 22-2675-1000', 19.0510, 72.8290, true, 'verified'),
    ('KEM Hospital Blood Bank',          'O+',  'Mumbai',    'Parel, Mumbai',                                 20, 'Blood Bank', '+91 22-2410-7000', 19.0023, 72.8421, true, 'verified'),
    ('Tata Memorial Blood Centre',       'AB+', 'Mumbai',    'Parel, Mumbai',                                 7,  'Hospital',   '+91 22-2417-7000', 19.0049, 72.8435, true, 'verified'),
    ('Fortis Blood Repository Bangalore','AB+', 'Bangalore', 'Cunningham Road, Bangalore',                    9,  'Blood Bank', '+91 80-6621-4444', 12.9873, 77.5950, true, 'verified'),
    ('Manipal Hospital Blood Centre',    'B-',  'Bangalore', 'HAL Airport Road, Bangalore',                   4,  'Hospital',   '+91 80-2502-4444', 12.9584, 77.6486, true, 'verified'),
    ('Victoria Hospital Blood Bank',     'O-',  'Bangalore', 'K R Market, Bangalore',                         5,  'Blood Bank', '+91 80-2670-1150', 12.9635, 77.5738, true, 'verified'),
    ('Ruby Hall Clinic Blood Bank',      'O+',  'Pune',      'Sassoon Road, Pune',                            15, 'Hospital',   '+91 20-6645-5000', 18.5335, 73.8774, true, 'verified'),
    ('Apollo Hospitals Blood Bank Chennai','O-','Chennai',   'Greams Road, Chennai',                          8,  'Hospital',   '+91 44-2829-0200', 13.0631, 80.2516, true, 'verified'),
    ('NIMS Blood Bank Hyderabad',        'A+',  'Hyderabad', 'Punjagutta, Hyderabad',                         16, 'Blood Bank', '+91 40-2345-6789', 17.4229, 78.4517, true, 'verified'),
    ('SSKM Blood Bank Kolkata',          'O+',  'Kolkata',   'AJC Bose Road, Kolkata',                        25, 'Blood Bank', '+91 33-2223-9532', 22.5393, 88.3426, true, 'verified'),
    ('SMS Hospital Blood Bank',          'O-',  'Jaipur',    'JLN Marg, Jaipur',                              7,  'Blood Bank', '+91 141-2601-234', 26.9061, 75.8154, true, 'verified'),
    ('MMG District Hospital Blood Bank', 'O+',  'Ghaziabad', 'MMG Hospital Road, Ghaziabad',                  14, 'Blood Bank', '+91 120-282-6161', 28.6692, 77.4342, true, 'verified'),
    ('Yashoda Super Speciality Blood Bank','B+','Ghaziabad', 'Near ISBT, Kaushambi, Ghaziabad',                11, 'Blood Bank', '+91 120-411-5000', 28.6448, 77.3210, true, 'verified');

INSERT INTO public.donation_camps (
    title, organizer, city, address, starts_at, ends_at, lat, lng, slots_total
) VALUES
    ('Connaught Place Mega Blood Drive', 'Indian Red Cross & Blood Bridge', 'Delhi',     'Central Park, Connaught Place, New Delhi', now() + interval '2 days', now() + interval '2 days 6 hours', 28.6315, 77.2167, 150),
    ('Indirapuram Community Camp',       'Ghaziabad Lifesavers Guild',      'Ghaziabad', 'Shipra Mall Plaza, Indirapuram, Ghaziabad', now() + interval '4 days', now() + interval '4 days 5 hours', 28.6345, 77.3698, 100),
    ('Bandra Kurla Civic Blood Camp',    'Lilavati Blood Foundation',       'Mumbai',    'BKC Grounds, Bandra East, Mumbai',         now() + interval '3 days', now() + interval '3 days 6 hours', 19.0653, 72.8680, 180),
    ('Cubbon Park Sunday Donor Drive',   'Bangalore Voluntary Donors',      'Bangalore', 'Cubbon Park Bandstand, Bengaluru',         now() + interval '5 days', now() + interval '5 days 5 hours', 12.9763, 77.5929, 120),
    ('Anna Nagar Youth Blood Camp',      'Chennai Health Collective',       'Chennai',   'Tower Park, Anna Nagar, Chennai',          now() + interval '6 days', now() + interval '6 days 5 hours', 13.0850, 80.2101, 90),
    ('Kothrud Civic Center Blood Drive', 'Pune Blood Network',              'Pune',      'Karve Statue Square, Kothrud, Pune',       now() + interval '7 days', now() + interval '7 days 5 hours', 18.5074, 73.8077, 110);
