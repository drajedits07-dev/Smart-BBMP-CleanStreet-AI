import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { analyzeWasteImage, hasLiveGeminiKey } from '../ai.ts';
import {
  type AuthedRequest,
  optionalAuth,
  requireAuth,
  requireRoles,
  signToken,
} from '../auth.ts';
import { db } from '../db.ts';
import { createNotification, isSmtpConfigured, notifyRoles } from '../notifications.ts';

const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const extMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const ext = extMap[file.mimetype] || '.jpg';
    const rand = Math.random().toString(36).slice(2, 10);
    cb(null, `cs_${Date.now()}_${rand}${ext}`);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WEBP image files under 5 MB are allowed.'));
    }
  },
});

export const publicRouter = Router();

publicRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    geminiLiveAvailable: hasLiveGeminiKey(),
    smtpConfigured: isSmtpConfigured(),
  });
});

publicRouter.get('/public/overview', (_req, res) => {
  const complaintsTotal = (
    db.prepare('SELECT COUNT(*) as cnt FROM complaints').get() as { cnt: number }
  ).cnt;
  const complaintsResolved = (
    db.prepare("SELECT COUNT(*) as cnt FROM complaints WHERE status = 'Resolved'").get() as {
      cnt: number;
    }
  ).cnt;
  const wardsCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM wards').get() as { cnt: number }
  ).cnt;
  const avgCleanliness = Math.round(
    (
      db.prepare('SELECT AVG(cleanliness_score) as avg_score FROM wards').get() as {
        avg_score: number;
      }
    ).avg_score || 0
  );
  const activeVehicles = (
    db
      .prepare(
        "SELECT COUNT(*) as cnt FROM vehicles WHERE operational_status IN ('Active','En Route')"
      )
      .get() as { cnt: number }
  ).cnt;
  const volunteersTotal = (
    db.prepare('SELECT COUNT(DISTINCT user_id) as cnt FROM event_registrations').get() as {
      cnt: number;
    }
  ).cnt;
  const completedParks = db
    .prepare("SELECT * FROM park_conversions WHERE project_type = 'Verified Completed'")
    .all();
  const wasteClearedTons = (
    db
      .prepare(
        "SELECT COALESCE(SUM(waste_cleared_tons), 0) as total FROM park_conversions WHERE project_type = 'Verified Completed'"
      )
      .get() as { total: number }
  ).total;
  const wards = db
    .prepare('SELECT * FROM wards ORDER BY cleanliness_score DESC')
    .all();
  const featuredEvents = db
    .prepare(
      `SELECT e.id, e.title, e.description, e.venue, e.event_date, e.start_time, e.status, e.capacity, e.waste_collected_kg, e.image_url,
       w.name as ward_name, w.ward_number,
       (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) as registered_count
       FROM events e
       JOIN wards w ON w.id = e.ward_id
       ORDER BY e.event_date DESC LIMIT 3`
    )
    .all();

  res.json({
    stats: {
      complaintsTotal,
      complaintsResolved,
      wardsCount,
      avgCleanliness,
      activeVehicles,
      volunteersTotal,
      completedParksCount: completedParks.length,
      wasteClearedTons: Number(wasteClearedTons.toFixed(1)),
    },
    wards,
    featuredEvents,
    completedParks,
  });
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  ward_name: z.string().trim().max(100).optional(),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(2000),
});

publicRouter.post('/contact', (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid form fields.' });
    return;
  }
  const { name, email, ward_name, subject, message } = parsed.data;
  db.prepare(
    'INSERT INTO contact_messages (name, email, ward_name, subject, message) VALUES (?, ?, ?, ?, ?)'
  ).run(name, email, ward_name || null, subject, message);

  res.status(201).json({ message: 'Thank you. Your inquiry has been logged for BBMP review.' });
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Please enter a valid email address.').max(150),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(100),
  ward_id: z.coerce.number().int().positive().optional(),
  phone: z.string().trim().max(25).optional(),
});

publicRouter.post('/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }
  const { name, email, password, ward_id, phone } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'CZ';

  const passwordHash = bcrypt.hashSync(password, 10);
  const resolvedWardId = ward_id || 1;

  const info = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, ward_id, phone, avatar_initials)
       VALUES (?, ?, ?, 'citizen', ?, ?, ?)`
    )
    .run(name, normalizedEmail, passwordHash, resolvedWardId, phone || null, initials);

  const user = db
    .prepare('SELECT id, name, email, role, ward_id, employee_code, avatar_initials FROM users WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as {
    id: number;
    name: string;
    email: string;
    role: 'citizen';
    ward_id: number | null;
    employee_code: string | null;
    avatar_initials: string;
  };

  const token = signToken(user);
  res.cookie('cs_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.status(201).json({ token, user });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

publicRouter.post('/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }
  const { email, password } = parsed.data;
  const row = db
    .prepare(
      'SELECT id, name, email, password_hash, role, ward_id, employee_code, avatar_initials FROM users WHERE email = ?'
    )
    .get(email.toLowerCase()) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: 'citizen' | 'worker' | 'supervisor' | 'officer' | 'admin';
        ward_id: number | null;
        employee_code: string | null;
        avatar_initials: string;
      }
    | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    ward_id: row.ward_id,
    employee_code: row.employee_code,
    avatar_initials: row.avatar_initials,
  };

  const token = signToken(user);
  res.cookie('cs_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({ token, user });
});

publicRouter.post('/auth/logout', (_req, res) => {
  res.clearCookie('cs_token');
  res.json({ ok: true });
});

publicRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const unread = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { cnt: number }
  ).cnt;
  res.json({ user: req.user, unreadNotifications: unread });
});

publicRouter.post(
  '/upload',
  requireAuth,
  (req, res, next) => {
    uploadMiddleware.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  },
  (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }
    res.status(201).json({ url: `/uploads/${req.file.filename}` });
  }
);

publicRouter.get('/wards', (_req, res) => {
  const wards = db
    .prepare(
      `SELECT w.*,
       (SELECT COUNT(*) FROM complaints c WHERE c.ward_id = w.id) as total_complaints,
       (SELECT COUNT(*) FROM complaints c WHERE c.ward_id = w.id AND c.status = 'Resolved') as resolved_complaints,
       (SELECT COUNT(*) FROM ai_detections d WHERE d.ward_id = w.id) as detection_count,
       (SELECT COUNT(*) FROM vehicles v WHERE v.ward_id = w.id AND v.operational_status IN ('Active','En Route')) as active_vehicles
       FROM wards w ORDER BY w.ward_number ASC`
    )
    .all();
  res.json({ wards });
});

publicRouter.get('/hotspots', (req, res) => {
  const { ward_id, status } = req.query;
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (ward_id && ward_id !== 'all') {
    conditions.push('h.ward_id = ?');
    params.push(Number(ward_id));
  }
  if (status && status !== 'all') {
    conditions.push('h.status = ?');
    params.push(String(status));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const hotspots = db
    .prepare(
      `SELECT h.*, w.name as ward_name, w.ward_number, w.zone
       FROM hotspots h
       JOIN wards w ON w.id = h.ward_id
       ${where}
       ORDER BY CASE h.severity WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Moderate' THEN 3 ELSE 4 END`
    )
    .all(...params);
  res.json({ hotspots });
});

const hotspotUpdateSchema = z.object({
  status: z.enum(['Active', 'Monitoring', 'Resolved']),
});

publicRouter.patch(
  '/hotspots/:id',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const parsed = hotspotUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid hotspot status.' });
      return;
    }
    const id = Number(req.params.id);
    const cleanedAt = parsed.data.status === 'Resolved' ? new Date().toISOString().slice(0, 16).replace('T', ' ') : null;
    if (cleanedAt) {
      db.prepare('UPDATE hotspots SET status = ?, last_cleaned_at = ? WHERE id = ?').run(
        parsed.data.status,
        cleanedAt,
        id
      );
    } else {
      db.prepare('UPDATE hotspots SET status = ? WHERE id = ?').run(parsed.data.status, id);
    }
    res.json({ ok: true });
  }
);

publicRouter.get('/parks', (_req, res) => {
  const projects = db
    .prepare(
      `SELECT p.*, w.name as ward_name, w.ward_number
       FROM park_conversions p
       JOIN wards w ON w.id = p.ward_id
       ORDER BY CASE p.project_type WHEN 'Verified Completed' THEN 1 ELSE 2 END, p.id DESC`
    )
    .all();
  res.json({ projects });
});

const createParkSchema = z.object({
  title: z.string().trim().min(4).max(150),
  ward_id: z.coerce.number().int().positive(),
  location_name: z.string().trim().min(3).max(150),
  project_type: z.enum(['Verified Completed', 'Proposed Restoration']),
  area_sq_ft: z.coerce.number().int().min(100).max(500000),
  waste_cleared_tons: z.coerce.number().min(0).max(10000),
  saplings_planted: z.coerce.number().int().min(0).max(50000).default(0),
  progress_percent: z.coerce.number().int().min(0).max(100),
  description: z.string().trim().min(10).max(1000),
  before_image_url: z.string().optional(),
  after_image_url: z.string().optional(),
});

publicRouter.post('/parks', requireRoles('officer', 'admin'), (req, res) => {
  const parsed = createParkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid project data.' });
    return;
  }
  const d = parsed.data;
  const completedDate =
    d.project_type === 'Verified Completed' ? new Date().toISOString().slice(0, 10) : null;
  const info = db
    .prepare(
      `INSERT INTO park_conversions (title, ward_id, location_name, project_type, area_sq_ft, waste_cleared_tons, saplings_planted, progress_percent, before_image_url, after_image_url, description, completed_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      d.title,
      d.ward_id,
      d.location_name,
      d.project_type,
      d.area_sq_ft,
      d.waste_cleared_tons,
      d.saplings_planted,
      d.progress_percent,
      d.before_image_url || '/src/assets/images/park_before_spot_1797415290936.jpg',
      d.after_image_url || null,
      d.description,
      completedDate
    );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

// AI Waste Detection Routes
publicRouter.get('/ai/detections', optionalAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT d.*, w.name as ward_name, w.ward_number, u.name as uploaded_by_name,
       c.complaint_code as linked_complaint_code
       FROM ai_detections d
       LEFT JOIN wards w ON w.id = d.ward_id
       LEFT JOIN users u ON u.id = d.uploaded_by_id
       LEFT JOIN complaints c ON c.id = d.linked_complaint_id
       ORDER BY d.created_at DESC`
    )
    .all()
    .map((r) => ({
      ...r,
      waste_categories: JSON.parse(String(r.waste_categories || '[]')),
      waste_detected: Boolean(r.waste_detected),
      overflow_detected: Boolean(r.overflow_detected),
    }));

  res.json({
    detections: rows,
    geminiLiveAvailable: hasLiveGeminiKey(),
  });
});

publicRouter.post(
  '/ai/analyze',
  requireAuth,
  (req, res, next) => {
    uploadMiddleware.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  },
  async (req: AuthedRequest, res) => {
    try {
      const wardId = Number(req.body.ward_id) || 1;
      const locationLabel = String(req.body.location_label || 'Bengaluru Ward Street Inspection').trim();
      const requestedMode = req.body.requested_mode === 'demo' ? 'demo' : 'auto';
      const sampleImageUrl = req.body.sample_image_url ? String(req.body.sample_image_url) : null;

      let imageUrl = '';
      let base64Data = '';
      let mimeType = 'image/jpeg';

      if (req.file) {
        imageUrl = `/uploads/${req.file.filename}`;
        const fileBuf = fs.readFileSync(req.file.path);
        base64Data = fileBuf.toString('base64');
        mimeType = req.file.mimetype;
      } else if (sampleImageUrl && sampleImageUrl.startsWith('/src/assets/images/')) {
        const cleanRel = sampleImageUrl.replace(/^\/+/, '');
        const resolved = path.resolve(process.cwd(), cleanRel);
        if (!resolved.startsWith(path.resolve(process.cwd(), 'src/assets/images'))) {
          res.status(400).json({ error: 'Invalid sample image path.' });
          return;
        }
        imageUrl = sampleImageUrl;
        base64Data = fs.readFileSync(resolved).toString('base64');
        mimeType = 'image/jpeg';
      } else {
        res.status(400).json({ error: 'Please upload a waste photo or choose a sample inspection image.' });
        return;
      }

      const result = await analyzeWasteImage({
        base64Data,
        mimeType,
        locationLabel,
        requestedMode,
      });

      const code = `AI-DET-2026-${String(Math.floor(100 + Math.random() * 900))}`;
      const info = db
        .prepare(
          `INSERT INTO ai_detections (detection_code, uploaded_by_id, ward_id, location_label, image_url, analysis_mode, waste_detected, waste_categories, overflow_detected, severity, confidence, summary, recommended_action, verification_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Review')`
        )
        .run(
          code,
          req.user!.id,
          wardId,
          locationLabel,
          imageUrl,
          result.analysis_mode,
          result.waste_detected ? 1 : 0,
          JSON.stringify(result.waste_categories),
          result.overflow_detected ? 1 : 0,
          result.severity,
          result.confidence,
          result.summary,
          result.recommended_action
        );

      if (result.waste_detected) {
        await notifyRoles(
          ['officer', 'supervisor'],
          `New AI Detection: ${code}`,
          `Waste inspection (${result.severity}) flagged at ${locationLabel}. Pending human verification.`,
          'ai_detection',
          'ai-detection'
        );
      }

      const saved = db
        .prepare(
          `SELECT d.*, w.name as ward_name, w.ward_number FROM ai_detections d LEFT JOIN wards w ON w.id = d.ward_id WHERE d.id = ?`
        )
        .get(Number(info.lastInsertRowid)) as Record<string, unknown>;

      res.status(201).json({
        detection: {
          ...saved,
          waste_categories: result.waste_categories,
          waste_detected: Boolean(saved.waste_detected),
          overflow_detected: Boolean(saved.overflow_detected),
          disclaimer: result.disclaimer,
        },
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI image analysis failed.';
      res.status(502).json({ error: msg });
    }
  }
);

publicRouter.post(
  '/ai/detections/:id/verify',
  requireRoles('supervisor', 'officer', 'admin'),
  async (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const action = req.body?.action === 'dismiss' ? 'dismiss' : 'escalate';

    const det = db.prepare('SELECT * FROM ai_detections WHERE id = ?').get(id) as
      | {
          id: number;
          detection_code: string;
          uploaded_by_id: number | null;
          ward_id: number | null;
          location_label: string;
          image_url: string;
          severity: 'Low' | 'Moderate' | 'High' | 'Critical';
          summary: string;
          verification_status: string;
        }
      | undefined;

    if (!det) {
      res.status(404).json({ error: 'Detection record not found.' });
      return;
    }

    if (action === 'dismiss') {
      db.prepare("UPDATE ai_detections SET verification_status = 'Dismissed' WHERE id = ?").run(id);
      res.json({ status: 'Dismissed' });
      return;
    }

    const complaintCode = `BBMP-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    const priorityMap: Record<string, 'Low' | 'Medium' | 'High' | 'Critical'> = {
      Low: 'Low',
      Moderate: 'Medium',
      High: 'High',
      Critical: 'Critical',
    };
    const ward = db
      .prepare('SELECT lat, lng FROM wards WHERE id = ?')
      .get(det.ward_id || 1) as { lat: number; lng: number } | undefined;

    const cInfo = db
      .prepare(
        `INSERT INTO complaints (complaint_code, citizen_id, ward_id, category, title, description, location_address, lat, lng, image_url, status, priority, source_detection_id)
         VALUES (?, ?, ?, 'AI-Verified Waste Hotspot', ?, ?, ?, ?, ?, ?, 'Verified', ?, ?)`
      )
      .run(
        complaintCode,
        det.uploaded_by_id || req.user!.id,
        det.ward_id || 1,
        `Verified Waste Incident: ${det.location_label}`,
        det.summary,
        det.location_label,
        ward?.lat || 12.9716,
        ward?.lng || 77.5946,
        det.image_url,
        priorityMap[det.severity] || 'High',
        det.id
      );

    const complaintId = Number(cInfo.lastInsertRowid);
    db.prepare(
      `INSERT INTO complaint_history (complaint_id, status, note, updated_by_id, updated_by_name)
       VALUES (?, 'Verified', ?, ?, ?)`
    ).run(
      complaintId,
      `Escalated from AI detection ${det.detection_code} after officer verification.`,
      req.user!.id,
      req.user!.name
    );

    db.prepare(
      "UPDATE ai_detections SET verification_status = 'Verified & Escalated', linked_complaint_id = ? WHERE id = ?"
    ).run(complaintId, id);

    if (det.uploaded_by_id) {
      await createNotification({
        userId: det.uploaded_by_id,
        title: `Detection Escalated: ${complaintCode}`,
        message: `Your AI inspection at ${det.location_label} was verified and converted to official complaint ${complaintCode}.`,
        type: 'ai_detection',
        relatedLink: 'complaints',
        sendEmail: true,
      });
    }

    res.json({ status: 'Verified & Escalated', complaint_id: complaintId, complaint_code: complaintCode });
  }
);
