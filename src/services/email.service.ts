import sgMail from '@sendgrid/mail';
import { env } from '../config/index.js';
import { logger } from '../lib/index.js';

// Initialize SendGrid
if (env.SENDGRID_API_KEY) {
  sgMail.setApiKey(env.SENDGRID_API_KEY);
}

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

class EmailService {
  private fromEmail = env.SENDGRID_FROM_EMAIL || 'noreply@traderea.com';

  private async send(options: SendEmailOptions): Promise<boolean> {
    if (!env.SENDGRID_API_KEY) {
      logger.warn('Email service not configured (SENDGRID_API_KEY missing). Skipping email send.');
      return false;
    }

    try {
      await sgMail.send({
        from: this.fromEmail,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });

      logger.info({ to: options.to, subject: options.subject }, 'Email sent successfully');
      return true;
    } catch (error) {
      logger.error({ error, to: options.to }, 'Email sending failed');
      return false;
    }
  }

  async sendVerificationOTP(email: string, otp: string, firstName?: string | null): Promise<boolean> {
    const name = firstName || 'there';

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your Email - TradeREA</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0f1a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #0a0f1a;">
    <tr>
      <td align="center" style="padding: 60px 20px;">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px;">
          <!-- Logo Section -->
          <tr>
            <td align="center" style="padding-bottom: 40px;">
              <table cellspacing="0" cellpadding="0" style="background-color: rgba(139, 92, 246, 0.1); border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 50px;">
                <tr>
                  <td style="padding: 12px 28px;">
                    <span style="font-size: 32px; font-weight: 700; color: #a78bfa; letter-spacing: -0.5px;">TradeREA</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Card -->
          <tr>
            <td>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #111827; border-radius: 24px; border: 1px solid rgba(139, 92, 246, 0.2);">
                <tr>
                  <td style="padding: 48px 40px;">
                    <!-- Icon -->
                    <table align="center" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
                      <tr>
                        <td align="center" style="width: 80px; height: 80px; background-color: rgba(139, 92, 246, 0.15); border-radius: 50%; border: 2px solid rgba(139, 92, 246, 0.3); vertical-align: middle;">
                          <span style="font-size: 40px; line-height: 80px;">✉️</span>
                        </td>
                      </tr>
                    </table>

                    <!-- Title -->
                    <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0 0 12px; text-align: center; letter-spacing: -0.5px;">
                      Verify Your Email
                    </h1>

                    <!-- Subtitle -->
                    <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 36px; text-align: center;">
                      Hi <span style="color: #d1d5db; font-weight: 600;">${name}</span>, welcome to TradeREA!<br>Use the code below to verify your email address.
                    </p>

                    <!-- OTP Code Card -->
                    <table align="center" cellspacing="0" cellpadding="0" style="margin: 36px auto;">
                      <tr>
                        <td align="center" style="padding: 32px 56px; background-color: rgba(139, 92, 246, 0.1); border: 2px solid #8b5cf6; border-radius: 16px;">
                          <span style="font-size: 48px; font-weight: 800; letter-spacing: 12px; color: #ffffff; display: block;">${otp}</span>
                        </td>
                      </tr>
                    </table>

                    <!-- Info Text -->
                    <table width="100%" cellspacing="0" cellpadding="0" style="background-color: rgba(139, 92, 246, 0.08); border: 1px solid rgba(139, 92, 246, 0.2); border-radius: 12px; margin-top: 32px;">
                      <tr>
                        <td style="padding: 16px;">
                          <p style="color: #9ca3af; font-size: 14px; line-height: 1.6; margin: 0; text-align: center;">
                            ⏱️ This code expires in <span style="color: #a78bfa; font-weight: 600;">10 minutes</span><br>
                            <span style="color: #6b7280; font-size: 13px;">If you didn't create an account, you can safely ignore this email.</span>
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top: 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="text-align: center; padding: 20px;">
                    <p style="color: #6b7280; font-size: 13px; margin: 0 0 8px; line-height: 1.6;">
                      <span style="font-weight: 600; color: #a78bfa;">TradeREA</span> - Real Estate Asset Trading Platform
                    </p>
                    <p style="color: #4b5563; font-size: 12px; margin: 0;">
                      © ${new Date().getFullYear()} TradeREA. All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    return this.send({
      to: email,
      subject: `${otp} is your TradeREA verification code`,
      html,
    });
  }

  async sendVerificationEmail(email: string, token: string, firstName?: string | null): Promise<boolean> {
    const verificationUrl = `${env.FRONTEND_URL}/verify-email?token=${token}`;
    const name = firstName || 'there';

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #060910; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #060910;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 500px; background: linear-gradient(135deg, #0a0f1a 0%, #111827 100%); border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
          <tr>
            <td style="padding: 40px;">
              <!-- Logo -->
              <div style="text-align: center; margin-bottom: 32px;">
                <span style="font-size: 28px; font-weight: bold; background: linear-gradient(90deg, #8b5cf6, #06b6d4); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">TradeREA</span>
              </div>

              <!-- Content -->
              <h1 style="color: #ffffff; font-size: 24px; font-weight: 600; margin: 0 0 16px; text-align: center;">
                Verify Your Email
              </h1>

              <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 24px; text-align: center;">
                Hi ${name}, welcome to TradeREA! Please verify your email address to get started with real estate asset trading.
              </p>

              <!-- Button -->
              <div style="text-align: center; margin: 32px 0;">
                <a href="${verificationUrl}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(90deg, #8b5cf6, #06b6d4); color: #ffffff; text-decoration: none; font-weight: 600; font-size: 16px; border-radius: 12px;">
                  Verify Email Address
                </a>
              </div>

              <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0; text-align: center;">
                This link expires in 24 hours. If you didn't create an account, you can safely ignore this email.
              </p>

              <!-- Divider -->
              <hr style="border: none; border-top: 1px solid rgba(255,255,255,0.08); margin: 32px 0;">

              <!-- Footer -->
              <p style="color: #4b5563; font-size: 12px; margin: 0; text-align: center;">
                TradeREA - Real Estate Asset Trading Platform<br>
                © ${new Date().getFullYear()} TradeREA
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    return this.send({
      to: email,
      subject: 'Verify your TradeREA account',
      html,
    });
  }

  async sendPasswordResetEmail(email: string, token: string, firstName?: string | null): Promise<boolean> {
    const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${token}`;
    const name = firstName || 'there';

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #060910; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #060910;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 500px; background: linear-gradient(135deg, #0a0f1a 0%, #111827 100%); border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
          <tr>
            <td style="padding: 40px;">
              <!-- Logo -->
              <div style="text-align: center; margin-bottom: 32px;">
                <span style="font-size: 28px; font-weight: bold; background: linear-gradient(90deg, #8b5cf6, #06b6d4); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">TradeREA</span>
              </div>

              <!-- Content -->
              <h1 style="color: #ffffff; font-size: 24px; font-weight: 600; margin: 0 0 16px; text-align: center;">
                Reset Your Password
              </h1>

              <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 24px; text-align: center;">
                Hi ${name}, we received a request to reset your password. Click the button below to create a new password.
              </p>

              <!-- Button -->
              <div style="text-align: center; margin: 32px 0;">
                <a href="${resetUrl}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(90deg, #8b5cf6, #06b6d4); color: #ffffff; text-decoration: none; font-weight: 600; font-size: 16px; border-radius: 12px;">
                  Reset Password
                </a>
              </div>

              <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0; text-align: center;">
                This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email.
              </p>

              <!-- Divider -->
              <hr style="border: none; border-top: 1px solid rgba(255,255,255,0.08); margin: 32px 0;">

              <!-- Footer -->
              <p style="color: #4b5563; font-size: 12px; margin: 0; text-align: center;">
                TradeREA - Real Estate Asset Trading Platform<br>
                © ${new Date().getFullYear()} TradeREA
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    return this.send({
      to: email,
      subject: 'Reset your TradeREA password',
      html,
    });
  }

  async sendKycApprovedEmail(email: string, firstName?: string | null): Promise<boolean> {
    const name = firstName || 'there';
    const dashboardUrl = `${env.FRONTEND_URL}/dashboard`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>KYC Approved - TradeREA</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0f1a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #0a0f1a;">
    <tr>
      <td align="center" style="padding: 60px 20px;">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px;">
          <!-- Logo Section -->
          <tr>
            <td align="center" style="padding-bottom: 40px;">
              <table cellspacing="0" cellpadding="0" style="background-color: rgba(139, 92, 246, 0.1); border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 50px;">
                <tr>
                  <td style="padding: 12px 28px;">
                    <span style="font-size: 32px; font-weight: 700; color: #a78bfa; letter-spacing: -0.5px;">TradeREA</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Card -->
          <tr>
            <td>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #111827; border-radius: 24px; border: 1px solid rgba(34, 197, 94, 0.3);">
                <tr>
                  <td style="padding: 48px 40px;">
                    <!-- Success Icon -->
                    <table align="center" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
                      <tr>
                        <td align="center" style="width: 80px; height: 80px; background-color: rgba(34, 197, 94, 0.15); border-radius: 50%; border: 2px solid rgba(34, 197, 94, 0.3); vertical-align: middle;">
                          <span style="font-size: 40px; line-height: 80px;">✅</span>
                        </td>
                      </tr>
                    </table>

                    <!-- Title -->
                    <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0 0 12px; text-align: center; letter-spacing: -0.5px;">
                      KYC Verification Approved!
                    </h1>

                    <!-- Subtitle -->
                    <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 36px; text-align: center;">
                      Congratulations <span style="color: #d1d5db; font-weight: 600;">${name}</span>! Your identity verification has been successfully completed.
                    </p>

                    <!-- Success Message Card -->
                    <table width="100%" cellspacing="0" cellpadding="0" style="background-color: rgba(34, 197, 94, 0.1); border: 1px solid rgba(34, 197, 94, 0.2); border-radius: 16px; margin-bottom: 32px;">
                      <tr>
                        <td style="padding: 24px;">
                          <p style="color: #22c55e; font-size: 16px; font-weight: 600; margin: 0 0 12px; text-align: center;">
                            Your account is now fully verified
                          </p>
                          <p style="color: #9ca3af; font-size: 14px; line-height: 1.6; margin: 0; text-align: center;">
                            You now have full access to all TradeREA features including trading real estate assets, making deposits, and withdrawals.
                          </p>
                        </td>
                      </tr>
                    </table>

                    <!-- CTA Button -->
                    <table align="center" cellspacing="0" cellpadding="0" style="margin: 32px auto;">
                      <tr>
                        <td align="center">
                          <a href="${dashboardUrl}" style="display: inline-block; padding: 16px 48px; background: linear-gradient(90deg, #22c55e, #16a34a); color: #ffffff; text-decoration: none; font-weight: 600; font-size: 16px; border-radius: 12px;">
                            Go to Dashboard
                          </a>
                        </td>
                      </tr>
                    </table>

                    <!-- What's Next Section -->
                    <table width="100%" cellspacing="0" cellpadding="0" style="background-color: rgba(139, 92, 246, 0.08); border: 1px solid rgba(139, 92, 246, 0.2); border-radius: 12px; margin-top: 32px;">
                      <tr>
                        <td style="padding: 20px;">
                          <p style="color: #a78bfa; font-size: 14px; font-weight: 600; margin: 0 0 12px; text-align: center;">
                            What's Next?
                          </p>
                          <p style="color: #9ca3af; font-size: 14px; line-height: 1.8; margin: 0; text-align: center;">
                            🏠 Browse available real estate assets<br>
                            💰 Make your first investment<br>
                            📊 Track your portfolio performance
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top: 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="text-align: center; padding: 20px;">
                    <p style="color: #6b7280; font-size: 13px; margin: 0 0 8px; line-height: 1.6;">
                      <span style="font-weight: 600; color: #a78bfa;">TradeREA</span> - Real Estate Asset Trading Platform
                    </p>
                    <p style="color: #4b5563; font-size: 12px; margin: 0;">
                      © ${new Date().getFullYear()} TradeREA. All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    return this.send({
      to: email,
      subject: '✅ Your KYC Verification is Approved - TradeREA',
      html,
    });
  }

  async sendKycRejectedEmail(email: string, reason: string, firstName?: string | null): Promise<boolean> {
    const name = firstName || 'there';
    const kycUrl = `${env.FRONTEND_URL}/kyc-verification`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>KYC Verification Update - TradeREA</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0f1a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #0a0f1a;">
    <tr>
      <td align="center" style="padding: 60px 20px;">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px;">
          <!-- Logo Section -->
          <tr>
            <td align="center" style="padding-bottom: 40px;">
              <table cellspacing="0" cellpadding="0" style="background-color: rgba(139, 92, 246, 0.1); border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 50px;">
                <tr>
                  <td style="padding: 12px 28px;">
                    <span style="font-size: 32px; font-weight: 700; color: #a78bfa; letter-spacing: -0.5px;">TradeREA</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Card -->
          <tr>
            <td>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #111827; border-radius: 24px; border: 1px solid rgba(239, 68, 68, 0.3);">
                <tr>
                  <td style="padding: 48px 40px;">
                    <!-- Warning Icon -->
                    <table align="center" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
                      <tr>
                        <td align="center" style="width: 80px; height: 80px; background-color: rgba(239, 68, 68, 0.15); border-radius: 50%; border: 2px solid rgba(239, 68, 68, 0.3); vertical-align: middle;">
                          <span style="font-size: 40px; line-height: 80px;">⚠️</span>
                        </td>
                      </tr>
                    </table>

                    <!-- Title -->
                    <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0 0 12px; text-align: center; letter-spacing: -0.5px;">
                      KYC Verification Requires Attention
                    </h1>

                    <!-- Subtitle -->
                    <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 36px; text-align: center;">
                      Hi <span style="color: #d1d5db; font-weight: 600;">${name}</span>, we were unable to verify your identity with the documents provided.
                    </p>

                    <!-- Rejection Reason Card -->
                    <table width="100%" cellspacing="0" cellpadding="0" style="background-color: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 16px; margin-bottom: 32px;">
                      <tr>
                        <td style="padding: 24px;">
                          <p style="color: #ef4444; font-size: 14px; font-weight: 600; margin: 0 0 12px;">
                            Reason for rejection:
                          </p>
                          <p style="color: #fca5a5; font-size: 15px; line-height: 1.6; margin: 0; background-color: rgba(239, 68, 68, 0.1); padding: 16px; border-radius: 8px;">
                            ${reason}
                          </p>
                        </td>
                      </tr>
                    </table>

                    <!-- What To Do Section -->
                    <table width="100%" cellspacing="0" cellpadding="0" style="background-color: rgba(139, 92, 246, 0.08); border: 1px solid rgba(139, 92, 246, 0.2); border-radius: 12px; margin-bottom: 32px;">
                      <tr>
                        <td style="padding: 20px;">
                          <p style="color: #a78bfa; font-size: 14px; font-weight: 600; margin: 0 0 12px; text-align: center;">
                            How to resolve this:
                          </p>
                          <p style="color: #9ca3af; font-size: 14px; line-height: 1.8; margin: 0; text-align: left;">
                            📄 Review the rejection reason above<br>
                            📸 Ensure documents are clear and readable<br>
                            ✅ Make sure all information matches your ID<br>
                            🔄 Resubmit your verification documents
                          </p>
                        </td>
                      </tr>
                    </table>

                    <!-- CTA Button -->
                    <table align="center" cellspacing="0" cellpadding="0" style="margin: 32px auto;">
                      <tr>
                        <td align="center">
                          <a href="${kycUrl}" style="display: inline-block; padding: 16px 48px; background: linear-gradient(90deg, #8b5cf6, #06b6d4); color: #ffffff; text-decoration: none; font-weight: 600; font-size: 16px; border-radius: 12px;">
                            Resubmit Documents
                          </a>
                        </td>
                      </tr>
                    </table>

                    <!-- Help Section -->
                    <table width="100%" cellspacing="0" cellpadding="0" style="margin-top: 32px;">
                      <tr>
                        <td style="text-align: center;">
                          <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 0;">
                            Need help? Contact our support team at<br>
                            <a href="mailto:support@traderea.com" style="color: #a78bfa; text-decoration: none;">support@traderea.com</a>
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top: 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="text-align: center; padding: 20px;">
                    <p style="color: #6b7280; font-size: 13px; margin: 0 0 8px; line-height: 1.6;">
                      <span style="font-weight: 600; color: #a78bfa;">TradeREA</span> - Real Estate Asset Trading Platform
                    </p>
                    <p style="color: #4b5563; font-size: 12px; margin: 0;">
                      © ${new Date().getFullYear()} TradeREA. All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    return this.send({
      to: email,
      subject: '⚠️ Your KYC Verification Requires Attention - TradeREA',
      html,
    });
  }
}

export const emailService = new EmailService();
