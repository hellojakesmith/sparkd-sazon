const { Resend } = require('resend');

/**
 * Lazy-initialise the Resend client so the server can boot without an API
 * key configured (tests, first-run dev) — we only fail when we actually
 * try to send.
 */
let resendClient = null;
const getClient = () => {
  if (resendClient) return resendClient;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    throw new Error(
      'RESEND_API_KEY is not configured — password reset emails cannot be sent.',
    );
  }
  resendClient = new Resend(key);
  return resendClient;
};

const FROM = process.env.EMAIL_FROM || "Spark'd Sazon <noreply@example.com>";

/**
 * Send a password-reset email containing a one-time link that expires in
 * 1 hour. The link points at the web domain so iOS Universal Links can
 * route it into the app when installed.
 */
const sendPasswordResetEmail = async ({ to, firstName, resetUrl }) => {
  // In dev / without a key, just log — prevents the forgot-password flow
  // from 500ing locally. Production will throw via getClient().
  if (!process.env.RESEND_API_KEY) {
    console.log('[emailService] RESEND_API_KEY missing — would send reset email:');
    console.log('  to:      ', to);
    console.log('  resetUrl:', resetUrl);
    return { id: 'dev-stub' };
  }

  const name = firstName ? firstName : 'there';
  const subject = 'Reset your Spark\'d Sazon password';

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1A1A1A;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5;padding:32px 16px;">
      <tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:20px;padding:32px;box-shadow:0 10px 24px rgba(26,26,26,0.05);">
          <tr><td style="padding-bottom:24px;">
            <h1 style="margin:0;font-size:22px;font-weight:700;color:#1A1A1A;">Reset your password</h1>
          </td></tr>
          <tr><td style="padding-bottom:20px;font-size:15px;line-height:1.5;color:#333;">
            Hi ${escapeHtml(name)}, we received a request to reset the password on your Spark'd Sazon account.
            Tap the button below to choose a new one. This link expires in <strong>1 hour</strong>.
          </td></tr>
          <tr><td align="center" style="padding:8px 0 24px 0;">
            <a href="${escapeHtml(resetUrl)}"
               style="display:inline-block;background:#2F5D50;color:#FFFFFF;font-weight:700;font-size:15px;text-decoration:none;padding:14px 28px;border-radius:16px;">
              Reset password
            </a>
          </td></tr>
          <tr><td style="padding-bottom:16px;font-size:13px;line-height:1.5;color:#6B7280;">
            Or copy and paste this link into your browser:<br/>
            <span style="word-break:break-all;color:#2F5D50;">${escapeHtml(resetUrl)}</span>
          </td></tr>
          <tr><td style="padding-top:16px;border-top:1px solid #EDE6DF;font-size:12px;color:#9CA3AF;line-height:1.5;">
            If you didn't request this, you can safely ignore this email — your password won't change.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  const text = `Hi ${name},

We received a request to reset the password on your Spark'd Sazon account.
Open this link to choose a new password (it expires in 1 hour):

${resetUrl}

If you didn't request this, you can safely ignore this email — your password won't change.

— Spark'd Sazon`;

  try {
    const res = await getClient().emails.send({
      from: FROM,
      to,
      subject,
      html,
      text,
    });
    return res;
  } catch (err) {
    console.error('[emailService] Failed to send reset email:', err?.message || err);
    throw err;
  }
};

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

module.exports = { sendPasswordResetEmail };
