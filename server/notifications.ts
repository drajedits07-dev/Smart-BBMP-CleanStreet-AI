import nodemailer from 'nodemailer';
import { db } from './db.ts';

function getMailTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) {
    return null;
  }
  const port = Number(process.env.SMTP_PORT || '587');
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  type: string;
  relatedLink?: string;
  sendEmail?: boolean;
}) {
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, type, related_link) VALUES (?, ?, ?, ?, ?)`
  ).run(params.userId, params.title, params.message, params.type, params.relatedLink || null);

  if (params.sendEmail && isSmtpConfigured()) {
    try {
      const userRow = db
        .prepare('SELECT email, name FROM users WHERE id = ?')
        .get(params.userId) as { email: string; name: string } | undefined;
      const transporter = getMailTransporter();
      if (userRow && transporter) {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || 'CleanStreet AI <noreply@smartbbmp.local>',
          to: userRow.email,
          subject: `[Smart BBMP] ${params.title}`,
          text: `Hello ${userRow.name},\n\n${params.message}\n\n— Smart BBMP CleanStreet AI`,
        });
      }
    } catch (err) {
      console.error('Optional SMTP email dispatch failed:', err);
    }
  }
}

export async function notifyRoles(
  roles: string[],
  title: string,
  message: string,
  type: string,
  relatedLink?: string
) {
  const placeholders = roles.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT id FROM users WHERE role IN (${placeholders})`)
    .all(...roles) as Array<{ id: number }>;

  for (const r of rows) {
    await createNotification({
      userId: r.id,
      title,
      message,
      type,
      relatedLink,
    });
  }
}
