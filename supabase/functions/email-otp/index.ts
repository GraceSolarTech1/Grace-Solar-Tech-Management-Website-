// Supabase Edge Function: email-otp
// Deploy with: supabase functions deploy email-otp
// Required secrets:
//   supabase secrets set OTP_SIGNING_SECRET=... RESEND_API_KEY=... OTP_FROM_EMAIL=...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const otpSecret = Deno.env.get('OTP_SIGNING_SECRET')!;
    const resendApiKey = Deno.env.get('RESEND_API_KEY')!;
    const fromEmail =
      Deno.env.get('OTP_FROM_EMAIL') || 'Grace Solar Tech <no-reply@auth.gracesolartech.com>';

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const jwt = authHeader.replace('Bearer ', '');
    const {
      data: { user },
      error: userError,
    } = await adminClient.auth.getUser(jwt);

    if (userError || !user?.email) {
      return new Response(JSON.stringify({ error: 'Invalid Supabase session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const email = user.email.toLowerCase().trim();
    const { action, code } = await req.json();

    // Check employee authorization
    const { data: employee } = await adminClient
      .from('authorized_employees')
      .select('id, employee_name, role, assigned_branch, is_active')
      .eq('email', email)
      .maybeSingle();

    if (!employee || !employee.is_active) {
      return new Response(
        JSON.stringify({ error: 'Your Google account is not authorized for Grace Solar Tech.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'request') {
      const { data: existing } = await adminClient
        .from('email_otp_challenges')
        .select('id, resend_available_at')
        .eq('user_id', user.id)
        .is('used_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing && new Date(existing.resend_available_at).getTime() > Date.now()) {
        const waitSec = Math.ceil(
          (new Date(existing.resend_available_at).getTime() - Date.now()) / 1000
        );
        return new Response(
          JSON.stringify({ error: `Please wait ${waitSec}s before requesting another code.` }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const otp = generateOtp();
      const salt = crypto.randomUUID();
      const otpHash = await hmacSha256Hex(otpSecret, `${email}:${salt}:${otp}`);
      const now = Date.now();

      await adminClient.from('email_otp_challenges').insert({
        user_id: user.id,
        email,
        otp_hash: otpHash,
        salt,
        expires_at: new Date(now + 5 * 60 * 1000).toISOString(),
        resend_available_at: new Date(now + 60 * 1000).toISOString(),
      });

      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: 'Grace Solar Tech — Workspace Verification Code',
          html: `<p>Your 6-digit verification code is <strong>${otp}</strong>. It expires in 5 minutes.</p>`,
        }),
      });

      if (!emailRes.ok) {
        return new Response(JSON.stringify({ error: 'Failed to send OTP email.' }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true, cooldownSeconds: 60 }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'verify') {
      if (!code || !/^\d{6}$/.test(String(code).trim())) {
        return new Response(JSON.stringify({ error: 'Enter a valid 6-digit code.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: challenge } = await adminClient
        .from('email_otp_challenges')
        .select('*')
        .eq('user_id', user.id)
        .is('used_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
        return new Response(
          JSON.stringify({ error: 'Verification code expired. Request a new code.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (challenge.attempts >= challenge.max_attempts) {
        return new Response(
          JSON.stringify({ error: 'Too many failed attempts. Request a new code.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const candidateHash = await hmacSha256Hex(
        otpSecret,
        `${email}:${challenge.salt}:${String(code).trim()}`
      );

      if (candidateHash !== challenge.otp_hash) {
        await adminClient
          .from('email_otp_challenges')
          .update({ attempts: challenge.attempts + 1 })
          .eq('id', challenge.id);
        return new Response(JSON.stringify({ error: 'Incorrect verification code.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient
        .from('email_otp_challenges')
        .update({ used_at: new Date().toISOString() })
        .eq('id', challenge.id);

      return new Response(JSON.stringify({ ok: true, employee }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
