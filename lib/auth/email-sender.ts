export interface SendOtpEmailResult {
  sent: boolean;
  provider: 'resend' | 'supabase-edge' | 'unconfigured';
  error?: string;
}

export async function sendOtpVerificationEmail(params: {
  toEmail: string;
  otpCode: string;
  expiryMinutes: number;
}): Promise<SendOtpEmailResult> {
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail =
    process.env.OTP_FROM_EMAIL || 'Grace Solar Tech <no-reply@auth.gracesolartech.com>';

  if (!resendKey || resendKey.includes('your_resend_api_key')) {
    return {
      sent: false,
      provider: 'unconfigured',
      error:
        'RESEND_API_KEY is not configured. Add your Resend API key in .env.local or deploy the Supabase email-otp Edge Function.',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.toEmail],
        subject: 'Grace Solar Tech — Your Workspace Verification Code',
        html: `
          <div style="font-family: Inter, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; background: #F7F9F6; border: 1px solid #E1E8E0; border-radius: 12px;">
            <h2 style="color: #104638; margin: 0 0 8px 0; font-size: 20px;">Grace Solar Tech</h2>
            <p style="color: #718078; margin: 0 0 20px 0; font-size: 13px;">Clean Energy. Clear Savings.</p>
            <div style="background: #FFFFFF; border: 1px solid #E1E8E0; border-radius: 10px; padding: 24px;">
              <p style="color: #193A30; margin: 0 0 14px 0; font-size: 14px;">
                Use this single-use verification code to finish signing in to your Grace Solar Tech workspace:
              </p>
              <div style="background: #EAF2E9; color: #104638; font-size: 30px; font-weight: 700; letter-spacing: 6px; text-align: center; padding: 14px 20px; border-radius: 8px; margin: 16px 0;">
                ${params.otpCode}
              </div>
              <p style="color: #718078; margin: 0; font-size: 12px;">
                This code expires in ${params.expiryMinutes} minutes and can only be used once. If you did not request this login, please contact your Super Admin immediately.
              </p>
            </div>
          </div>
        `,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      return {
        sent: false,
        provider: 'resend',
        error: `Email delivery failed (${response.status}): ${text}`,
      };
    }

    return { sent: true, provider: 'resend' };
  } catch (err) {
    return {
      sent: false,
      provider: 'resend',
      error: err instanceof Error ? err.message : 'Failed to deliver OTP email.',
    };
  }
}
