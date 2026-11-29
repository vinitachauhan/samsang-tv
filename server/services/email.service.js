import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

const transporter = config.SMTP_HOST
  ? nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
    })
  : null;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function layout(heading, body, buttonText, url) {
  return `<div style="font-family:Arial,sans-serif;background:#070b16;padding:32px;color:#e2e8f0">
  <div style="max-width:480px;margin:auto;background:#0b1222;border-radius:12px;padding:28px">
    <p style="font-size:22px;font-weight:800;margin:0 0 16px"><span style="color:#fff">SAMSANG</span> <span style="background:#1d6ff2;color:#fff;padding:0 6px;border-radius:4px">TV</span></p>
    <h1 style="font-size:20px;color:#fff">${heading}</h1>
    <p style="line-height:1.6">${body}</p>
    <p><a href="${url}" style="display:inline-block;background:#1d6ff2;color:#fff;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:bold">${buttonText}</a></p>
    <p style="font-size:12px;color:#64748b">If you did not request this, you can ignore this email.</p>
  </div></div>`;
}

async function send({ to, subject, html, text, url }) {
  if (!transporter) {
    // No SMTP configured (development): print the link so the flow can still be tested.
    if (config.NODE_ENV !== 'test') console.log(`\n[email] (SMTP not configured) To: ${to}\n[email] Subject: ${subject}\n[email] Link: ${url}\n`);
    return { delivered: false, url };
  }
  await transporter.sendMail({ from: config.EMAIL_FROM, to, subject, html, text });
  return { delivered: true, url };
}

export function sendVerificationEmail(user, token) {
  const url = `${config.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return send({
    to: user.email,
    subject: 'Samsang TV - Verify your email',
    url,
    text: `Hi ${user.name}, open this link to verify your email (valid for 24 hours): ${url}`,
    html: layout(`Hi ${escapeHtml(user.name)}!`, 'Please verify the email for your Samsang TV account. This link is valid for 24 hours.', 'Verify email', url),
  });
}

export function sendPasswordResetEmail(user, token) {
  const url = `${config.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return send({
    to: user.email,
    subject: 'Samsang TV - Password reset',
    url,
    text: `Open this link to reset your password (valid for 30 minutes): ${url}`,
    html: layout('Password reset', 'Click below to set a new password. This link is valid for 30 minutes.', 'Reset password', url),
  });
}
