// Sends login codes. With SMTP_URL set, real email is sent through it.
// Without it, codes are printed to the server log in development and
// switched off in production.
const nodemailer = require('nodemailer');

const transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
const isProd = process.env.NODE_ENV === 'production';
const codesEnabled = !!transport || (!isProd && process.env.LOGIN_CODES !== 'off');

async function sendLoginCode(to, code, name) {
  if (transport) {
    await transport.sendMail({
      from: process.env.MAIL_FROM || 'Zest <no-reply@example.com>',
      to,
      subject: `${code} is your Zest login code`,
      text: `Hi ${name},\n\nYour Zest login code is ${code}. It expires in 10 minutes.\n\nIf you didn't try to log in, you can ignore this email.`,
      html: `<p>Hi ${name},</p><p>Your Zest login code is</p><p style="font-size:28px;font-weight:800;letter-spacing:6px">${code}</p><p>It expires in 10 minutes. If you didn't try to log in, you can ignore this email.</p>`,
    });
  } else if (!isProd) {
    console.log(`[dev] login code for ${to}: ${code}`);
  }
}

module.exports = { codesEnabled, sendLoginCode };
