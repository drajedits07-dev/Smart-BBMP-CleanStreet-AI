import { Router } from 'express';
import { z } from 'zod';
import {
  type AuthedRequest,
  optionalAuth,
  requireAuth,
  requireRoles,
} from '../auth.ts';
import { db } from '../db.ts';
import { createNotification, notifyRoles } from '../notifications.ts';

export const operationsRouter = Router();

// ==================== COMPLAINTS ====================
operationsRouter.get('/complaints', requireAuth, (req: AuthedRequest, res) => {
  const { status, ward_id, q } = req.query;
  const user = req.user!;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.role === 'citizen') {
    conditions.push('c.citizen_id = ?');
    params.push(user.id);
  } else if (user.role === 'worker') {
    conditions.push('(c.assigned_worker_id = ? OR c.ward_id = ?)');
    params.push(user.id, user.ward_id || 1);
  }

  if (status && status !== 'all') {
    conditions.push('c.status = ?');
    params.push(String(status));
  }
  if (ward_id && ward_id !== 'all') {
    conditions.push('c.ward_id = ?');
    params.push(Number(ward_id));
  }
  if (q && String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    conditions.push('(c.complaint_code LIKE ? OR c.title LIKE ? OR c.location_address LIKE ?)');
    params.push(like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT c.*,
       w.name as ward_name, w.ward_number,
       cit.name as citizen_name,
       wrk.name as assigned_worker_name, wrk.employee_code as assigned_worker_code
       FROM complaints c
       JOIN wards w ON w.id = c.ward_id
       JOIN users cit ON cit.id = c.citizen_id
       LEFT JOIN users wrk ON wrk.id = c.assigned_worker_id
       ${where}
       ORDER BY c.updated_at DESC, c.id DESC`
    )
    .all(...params);

  const historyStmt = db.prepare(
    'SELECT id, status, note, updated_by_name, created_at FROM complaint_history WHERE complaint_id = ? ORDER BY id ASC'
  );

  const complaints = rows.map((row) => ({
    ...row,
    history: historyStmt.all(Number(row.id)),
  }));

  res.json({ complaints });
});

const createComplaintSchema = z.object({
  ward_id: z.coerce.number().int().positive(),
  category: z.string().trim().min(2).max(80),
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().min(8).max(2000),
  location_address: z.string().trim().min(4).max(250),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).default('Medium'),
  image_url: z.string().trim().max(500).optional().nullable(),
});

operationsRouter.post('/complaints', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = createComplaintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid complaint payload.' });
    return;
  }

  const d = parsed.data;
  const ward = db
    .prepare('SELECT name, lat, lng FROM wards WHERE id = ?')
    .get(d.ward_id) as { name: string; lat: number; lng: number } | undefined;

  if (!ward) {
    res.status(400).json({ error: 'Selected ward does not exist.' });
    return;
  }

  const code = `BBMP-2026-${Math.floor(1000 + Math.random() * 8999)}`;
  const info = db
    .prepare(
      `INSERT INTO complaints (complaint_code, citizen_id, ward_id, category, title, description, location_address, lat, lng, image_url, status, priority)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)`
    )
    .run(
      code,
      req.user!.id,
      d.ward_id,
      d.category,
      d.title,
      d.description,
      d.location_address,
      ward.lat,
      ward.lng,
      d.image_url || null,
      d.priority
    );

  const complaintId = Number(info.lastInsertRowid);
  db.prepare(
    `INSERT INTO complaint_history (complaint_id, status, note, updated_by_id, updated_by_name)
     VALUES (?, 'Submitted', 'Complaint registered via Smart BBMP Citizen Portal.', ?, ?)`
  ).run(complaintId, req.user!.id, req.user!.name);

  await notifyRoles(
    ['officer', 'supervisor'],
    `New Complaint: ${code}`,
    `${d.category} reported in ${ward.name}: ${d.title}`,
    'new_complaint',
    'complaints'
  );

  res.status(201).json({
    id: complaintId,
    complaint_code: code,
  });
});

const updateComplaintStatusSchema = z.object({
  status: z.enum(['Submitted', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected']),
  note: z.string().trim().min(2).max(500),
  assigned_worker_id: z.coerce.number().int().positive().optional().nullable(),
  assigned_team: z.string().trim().max(120).optional().nullable(),
  resolution_note: z.string().trim().max(1000).optional().nullable(),
});

operationsRouter.patch(
  '/complaints/:id/status',
  requireRoles('worker', 'supervisor', 'officer', 'admin'),
  async (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const parsed = updateComplaintStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status update.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as
      | {
          id: number;
          complaint_code: string;
          citizen_id: number;
          ward_id: number;
          title: string;
          description: string;
          location_address: string;
          priority: 'Low' | 'Medium' | 'High' | 'Critical';
          assigned_worker_id: number | null;
          assigned_team: string | null;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const d = parsed.data;
    if (req.user!.role === 'worker' && existing.assigned_worker_id !== req.user!.id) {
      res.status(403).json({ error: 'Workers can only update complaints assigned to them.' });
      return;
    }

    const nextWorkerId =
      d.assigned_worker_id !== undefined ? d.assigned_worker_id : existing.assigned_worker_id;
    const nextTeam = d.assigned_team !== undefined ? d.assigned_team : existing.assigned_team;

    db.prepare(
      `UPDATE complaints
       SET status = ?, assigned_worker_id = ?, assigned_team = ?, resolution_note = COALESCE(?, resolution_note), updated_at = datetime('now')
       WHERE id = ?`
    ).run(d.status, nextWorkerId || null, nextTeam || null, d.resolution_note || null, id);

    db.prepare(
      `INSERT INTO complaint_history (complaint_id, status, note, updated_by_id, updated_by_name)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, d.status, d.note, req.user!.id, req.user!.name);

    // If newly assigned to a worker, create a linked worker task if none exists
    if (nextWorkerId && (d.status === 'Assigned' || d.assigned_worker_id)) {
      const existingTask = db
        .prepare('SELECT id FROM worker_tasks WHERE complaint_id = ?')
        .get(id);
      if (!existingTask) {
        const taskCode = `TSK-${existing.ward_id}-${Math.floor(100 + Math.random() * 899)}`;
        const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 16)
          .replace('T', ' ');
        db.prepare(
          `INSERT INTO worker_tasks (task_code, worker_id, supervisor_id, ward_id, complaint_id, title, description, location, priority, deadline, status, progress_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 0)`
        ).run(
          taskCode,
          nextWorkerId,
          req.user!.id,
          existing.ward_id,
          id,
          existing.title,
          existing.description,
          existing.location_address,
          existing.priority,
          deadline
        );

        await createNotification({
          userId: nextWorkerId,
          title: `New Task Assigned: ${taskCode}`,
          message: `You have been assigned complaint ${existing.complaint_code} at ${existing.location_address}.`,
          type: 'worker_task',
          relatedLink: 'worker',
        });
      }
    }

    await createNotification({
      userId: existing.citizen_id,
      title: `Complaint ${existing.complaint_code}: ${d.status}`,
      message: d.note,
      type: d.status === 'Resolved' ? 'complaint_resolved' : 'complaint_status',
      relatedLink: 'complaints',
      sendEmail: true,
    });

    res.json({ ok: true });
  }
);

// ==================== COMMUNITY FEED ====================
operationsRouter.get('/community/posts', optionalAuth, (req: AuthedRequest, res) => {
  const { ward_id, q } = req.query;
  const userId = req.user?.id || 0;

  const conditions: string[] = ['p.is_flagged = 0'];
  const params: unknown[] = [];
  if (ward_id && ward_id !== 'all') {
    conditions.push('p.ward_id = ?');
    params.push(Number(ward_id));
  }
  if (q && String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    conditions.push('(p.title LIKE ? OR p.description LIKE ? OR p.hashtags LIKE ?)');
    params.push(like, like, like);
  }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const posts = db
    .prepare(
      `SELECT p.*, u.name as author_name, u.role as author_role, u.avatar_initials as author_initials,
       w.name as ward_name, w.ward_number,
       (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id) as likes_count,
       (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) as liked_by_me
       FROM community_posts p
       JOIN users u ON u.id = p.author_id
       JOIN wards w ON w.id = p.ward_id
       ${where}
       ORDER BY p.created_at DESC, p.id DESC`
    )
    .all(userId, ...params);

  const commentStmt = db.prepare(
    `SELECT c.id, c.content, c.created_at, u.name as author_name, u.role as author_role, u.avatar_initials as author_initials
     FROM post_comments c
     JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ?
     ORDER BY c.id ASC`
  );

  res.json({
    posts: posts.map((p) => ({
      ...p,
      hashtags: JSON.parse(String(p.hashtags || '[]')),
      liked_by_me: Boolean(p.liked_by_me),
      comments: commentStmt.all(Number(p.id)),
    })),
  });
});

const createPostSchema = z.object({
  ward_id: z.coerce.number().int().positive(),
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(2000),
  hashtags: z.array(z.string().trim().max(40)).max(6).default([]),
  image_url: z.string().trim().max(500).optional().nullable(),
});

operationsRouter.post('/community/posts', requireAuth, (req: AuthedRequest, res) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid post data.' });
    return;
  }
  const d = parsed.data;
  const cleanTags = d.hashtags
    .map((t) => (t.startsWith('#') ? t : `#${t}`))
    .filter((t) => t.length > 1);

  const info = db
    .prepare(
      `INSERT INTO community_posts (author_id, ward_id, title, description, hashtags, image_url)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(req.user!.id, d.ward_id, d.title, d.description, JSON.stringify(cleanTags), d.image_url || null);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

operationsRouter.post('/community/posts/:id/like', requireAuth, (req: AuthedRequest, res) => {
  const postId = Number(req.params.id);
  const existing = db
    .prepare('SELECT id FROM post_likes WHERE post_id = ? AND user_id = ?')
    .get(postId, req.user!.id);

  if (existing) {
    db.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').run(postId, req.user!.id);
    res.json({ liked: false });
  } else {
    db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(postId, req.user!.id);
    res.json({ liked: true });
  }
});

operationsRouter.post('/community/posts/:id/comments', requireAuth, (req: AuthedRequest, res) => {
  const postId = Number(req.params.id);
  const content = String(req.body?.content || '').trim();
  if (content.length < 2 || content.length > 600) {
    res.status(400).json({ error: 'Comment must be between 2 and 600 characters.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO post_comments (post_id, user_id, content) VALUES (?, ?, ?)')
    .run(postId, req.user!.id, content);

  res.status(201).json({
    comment: {
      id: Number(info.lastInsertRowid),
      content,
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      author_name: req.user!.name,
      author_role: req.user!.role,
      author_initials: req.user!.avatar_initials,
    },
  });
});

operationsRouter.post('/community/posts/:id/report', requireAuth, async (req: AuthedRequest, res) => {
  const postId = Number(req.params.id);
  const reason = String(req.body?.reason || 'Inappropriate or off-topic content').trim().slice(0, 300);

  const already = db
    .prepare('SELECT id FROM post_reports WHERE post_id = ? AND reporter_id = ?')
    .get(postId, req.user!.id);
  if (already) {
    res.status(409).json({ error: 'You have already reported this post.' });
    return;
  }

  db.prepare('INSERT INTO post_reports (post_id, reporter_id, reason) VALUES (?, ?, ?)').run(
    postId,
    req.user!.id,
    reason
  );
  db.prepare('UPDATE community_posts SET report_count = report_count + 1 WHERE id = ?').run(postId);

  await notifyRoles(
    ['officer', 'admin'],
    'Community Post Reported',
    `Post #${postId} was flagged for moderation: ${reason}`,
    'moderation',
    'community'
  );

  res.json({ ok: true });
});

// ==================== VOLUNTEER & EVENTS ====================
operationsRouter.get('/events', optionalAuth, (req: AuthedRequest, res) => {
  const userId = req.user?.id || 0;
  const isStaff = req.user && ['officer', 'admin', 'supervisor'].includes(req.user.role);

  const events = db
    .prepare(
      `SELECT e.*, w.name as ward_name, w.ward_number, u.name as organizer_name,
       (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) as registered_count,
       (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = ?) as is_registered
       FROM events e
       JOIN wards w ON w.id = e.ward_id
       JOIN users u ON u.id = e.organizer_id
       ORDER BY CASE e.status WHEN 'Upcoming' THEN 1 WHEN 'Ongoing' THEN 2 WHEN 'Completed' THEN 3 ELSE 4 END, e.event_date ASC`
    )
    .all(userId);

  const rosterStmt = db.prepare(
    `SELECT er.id, er.user_id, er.role_preference, er.attendance_status, er.hours_contributed,
     u.name as volunteer_name, u.avatar_initials
     FROM event_registrations er
     JOIN users u ON u.id = er.user_id
     WHERE er.event_id = ?
     ORDER BY er.created_at ASC`
  );

  res.json({
    events: events.map((ev) => ({
      ...ev,
      is_registered: Boolean(ev.is_registered),
      registrations: isStaff ? rosterStmt.all(Number(ev.id)) : [],
    })),
  });
});

const createEventSchema = z.object({
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(1500),
  ward_id: z.coerce.number().int().positive(),
  venue: z.string().trim().min(4).max(200),
  event_date: z.string().trim().min(8).max(20),
  start_time: z.string().trim().min(3).max(20),
  capacity: z.coerce.number().int().min(5).max(2000).default(50),
  image_url: z.string().optional().nullable(),
});

operationsRouter.post(
  '/events',
  requireRoles('supervisor', 'officer', 'admin'),
  async (req: AuthedRequest, res) => {
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign details.' });
      return;
    }
    const d = parsed.data;
    const info = db
      .prepare(
        `INSERT INTO events (title, description, ward_id, venue, event_date, start_time, organizer_id, capacity, status, image_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Upcoming', ?)`
      )
      .run(
        d.title,
        d.description,
        d.ward_id,
        d.venue,
        d.event_date,
        d.start_time,
        req.user!.id,
        d.capacity,
        d.image_url || '/src/assets/images/community_drive_cleanup_1797415290840.jpg'
      );

    await notifyRoles(
      ['citizen'],
      `New Cleanliness Drive: ${d.title}`,
      `Scheduled on ${d.event_date} at ${d.venue}. Open for volunteer registration.`,
      'upcoming_event',
      'events'
    );

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  }
);

operationsRouter.patch(
  '/events/:id',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      status: z.enum(['Upcoming', 'Ongoing', 'Completed', 'Cancelled']),
      waste_collected_kg: z.coerce.number().min(0).max(100000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event update.' });
      return;
    }
    db.prepare(
      'UPDATE events SET status = ?, waste_collected_kg = COALESCE(?, waste_collected_kg) WHERE id = ?'
    ).run(parsed.data.status, parsed.data.waste_collected_kg ?? null, id);
    res.json({ ok: true });
  }
);

operationsRouter.post('/events/:id/register', requireAuth, async (req: AuthedRequest, res) => {
  const eventId = Number(req.params.id);
  const rolePreference = String(req.body?.role_preference || 'Cleanup Volunteer').trim().slice(0, 80);

  const event = db.prepare('SELECT id, title, capacity FROM events WHERE id = ?').get(eventId) as
    | { id: number; title: string; capacity: number }
    | undefined;
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM event_registrations WHERE event_id = ? AND user_id = ?')
    .get(eventId, req.user!.id);
  if (existing) {
    res.status(409).json({ error: 'You are already registered for this campaign.' });
    return;
  }

  db.prepare(
    'INSERT INTO event_registrations (event_id, user_id, role_preference) VALUES (?, ?, ?)'
  ).run(eventId, req.user!.id, rolePreference);

  await createNotification({
    userId: req.user!.id,
    title: `Volunteer Confirmed: ${event.title}`,
    message: `You are registered as "${rolePreference}".`,
    type: 'volunteer_registration',
    relatedLink: 'events',
  });

  res.status(201).json({ ok: true });
});

operationsRouter.delete('/events/:id/register', requireAuth, (req: AuthedRequest, res) => {
  const eventId = Number(req.params.id);
  db.prepare('DELETE FROM event_registrations WHERE event_id = ? AND user_id = ?').run(
    eventId,
    req.user!.id
  );
  res.json({ ok: true });
});

operationsRouter.patch(
  '/events/:id/attendance',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const eventId = Number(req.params.id);
    const schema = z.object({
      user_id: z.coerce.number().int().positive(),
      attendance_status: z.enum(['Registered', 'Attended', 'Absent']),
      hours_contributed: z.coerce.number().min(0).max(24).default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attendance payload.' });
      return;
    }
    db.prepare(
      'UPDATE event_registrations SET attendance_status = ?, hours_contributed = ? WHERE event_id = ? AND user_id = ?'
    ).run(parsed.data.attendance_status, parsed.data.hours_contributed, eventId, parsed.data.user_id);
    res.json({ ok: true });
  }
);

operationsRouter.get('/volunteers/me', requireAuth, (req: AuthedRequest, res) => {
  const registrations = db
    .prepare(
      `SELECT er.*, e.title, e.event_date, e.start_time, e.venue, e.status as event_status, w.name as ward_name
       FROM event_registrations er
       JOIN events e ON e.id = er.event_id
       JOIN wards w ON w.id = e.ward_id
       WHERE er.user_id = ?
       ORDER BY e.event_date DESC`
    )
    .all(req.user!.id);

  const totalHours = registrations.reduce(
    (sum, r) => sum + Number(r.hours_contributed || 0),
    0
  );
  const attendedCount = registrations.filter((r) => r.attendance_status === 'Attended').length;

  res.json({
    profile: {
      name: req.user!.name,
      avatar_initials: req.user!.avatar_initials,
      totalHours: Number(totalHours.toFixed(1)),
      attendedCount,
      registeredCount: registrations.length,
    },
    registrations,
  });
});

// ==================== NOTIFICATIONS ====================
operationsRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 40'
    )
    .all(req.user!.id);
  const unreadCount = rows.filter((r) => !r.is_read).length;
  res.json({ notifications: rows, unreadCount });
});

operationsRouter.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user!.id
  );
  res.json({ ok: true });
});

operationsRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});
