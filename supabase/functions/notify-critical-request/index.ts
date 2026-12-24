// Optional Supabase Edge Function template for background email alerts (Resend)
// Deploy with: supabase functions deploy notify-critical-request
// Secrets required: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const resendKey = Deno.env.get('RESEND_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!resendKey || !supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing Edge Function secrets' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const payload = await req.json();
  const record = payload?.record;
  if (!record || !['critical', 'urgent'].includes(record.urgency)) {
    return new Response(JSON.stringify({ ok: true, skipped: true }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: donors } = await adminClient
    .from('profiles')
    .select('email, full_name')
    .eq('is_available', true)
    .eq('blood_group', record.blood_group)
    .ilike('city', record.city || '%')
    .not('email', 'is', null)
    .limit(25);

  const emails = (donors || []).map((d) => d.email).filter(Boolean);
  if (emails.length === 0) {
    return new Response(JSON.stringify({ ok: true, sent: 0 }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: 'Blood Bridge Alerts <alerts@bloodbridge.org>',
      bcc: emails,
      subject: `Urgent ${record.blood_group} Blood Needed in ${record.city || 'Your City'}`,
      html: `<p><strong>${record.units_needed} unit(s)</strong> of <strong>${record.blood_group}</strong> blood needed at <strong>${record.hospital_name}</strong>.</p><p>Open Blood Bridge Dashboard to respond.</p>`
    })
  });

  return new Response(JSON.stringify({ ok: res.ok, recipients: emails.length }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
