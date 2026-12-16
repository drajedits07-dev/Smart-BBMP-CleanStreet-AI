import { Router } from 'express';
import { z } from 'zod';
import { type AuthedRequest, requireAuth, requireRoles } from '../auth.ts';
import { db } from '../db.ts';
import { createNotification } from '../notifications.ts';

export const workforceRouter = Router();

// ==================== VEHICLES & EQUIPMENT ====================
workforceRouter.get('/vehicles', requireAuth, (req: AuthedRequest, res) => {
  const { ward_id, status } = req.query;
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (ward_id && ward_id !== 'all') {
    conditions.push('v.ward_id = ?');
    params.push(Number(ward_id));
  }
  if (status && status !== 'all') {
    conditions.push('v.operational_status = ?');
    params.push(String(status));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const vehicles = db
    .prepare(
      `SELECT v.id, v.registration_number, v.vehicle_type, v.equipment_info, v.ward_id,
       v.driver_name,
       CASE WHEN ? IN ('supervisor','officer','admin') THEN v.driver_phone ELSE 'Protected' END as driver_phone,
       v.operational_status, v.maintenance_status, v.route_name, v.last_location,
       v.sim_lat, v.sim_lng, v.data_source, v.updated_at,
       w.name as ward_name, w.ward_number
       FROM vehicles v
       JOIN wards w ON w.id = v.ward_id
       ${where}
       ORDER BY v.id ASC`
    )
    .all(req.user!.role, ...params);

  res.json({
    vehicles,
    telemetryNotice:
      'Simulated GPS (Demo Mode): Vehicle coordinates represent simulated municipal route positions because live on-board GPS hardware is not connected.',
  });
});

workforceRouter.patch(
  '/vehicles/:id',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      operational_status: z.enum(['Active', 'Idle', 'En Route', 'Maintenance']).optional(),
      maintenance_status: z.enum(['Good', 'Due Soon', 'In Service']).optional(),
      last_location: z.string().trim().min(2).max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vehicle update.' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      `UPDATE vehicles
       SET operational_status = COALESCE(?, operational_status),
           maintenance_status = COALESCE(?, maintenance_status),
           last_location = COALESCE(?, last_location),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(d.operational_status || null, d.maintenance_status || null, d.last_location || null, id);

    res.json({ ok: true });
  }
);

workforceRouter.post(
  '/vehicles/simulate-step',
  requireRoles('supervisor', 'officer', 'admin'),
  (_req, res) => {
    const activeRows = db
      .prepare("SELECT id, sim_lat, sim_lng FROM vehicles WHERE operational_status IN ('Active','En Route')")
      .all() as Array<{ id: number; sim_lat: number; sim_lng: number }>;

    const updateStmt = db.prepare(
      "UPDATE vehicles SET sim_lat = ?, sim_lng = ?, updated_at = datetime('now') WHERE id = ?"
    );
    for (const v of activeRows) {
      const dLat = (Math.random() - 0.5) * 0.0028;
      const dLng = (Math.random() - 0.5) * 0.0028;
      updateStmt.run(Number((v.sim_lat + dLat).toFixed(5)), Number((v.sim_lng + dLng).toFixed(5)), v.id);
    }
    res.json({ updated: activeRows.length });
  }
);

// ==================== WORKER MANAGEMENT & TASKS ====================
workforceRouter.get(
  '/workers',
  requireRoles('supervisor', 'officer', 'admin'),
  (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const workers = db
      .prepare(
        `SELECT u.id, u.name, u.employee_code, u.ward_id, u.avatar_initials,
         w.name as ward_name, w.ward_number,
         (SELECT COUNT(*) FROM worker_tasks t WHERE t.worker_id = u.id AND t.status = 'Completed') as completed_tasks,
         (SELECT COUNT(*) FROM worker_tasks t WHERE t.worker_id = u.id AND t.status != 'Completed') as pending_tasks,
         (SELECT a.status FROM worker_attendance a WHERE a.worker_id = u.id AND a.shift_date = ?) as today_attendance,
         (SELECT a.safety_compliant FROM worker_attendance a WHERE a.worker_id = u.id AND a.shift_date = ?) as today_ppe_compliant
         FROM users u
         LEFT JOIN wards w ON w.id = u.ward_id
         WHERE u.role = 'worker'
         ORDER BY u.id ASC`
      )
      .all(today, today);

    res.json({ workers });
  }
);

workforceRouter.get(
  '/worker/dashboard',
  requireRoles('worker', 'supervisor', 'officer', 'admin'),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const targetWorkerId =
      user.role === 'worker'
        ? user.id
        : Number(req.query.worker_id) || 0;

    const tasks = targetWorkerId
      ? db
          .prepare(
            `SELECT t.*, w.name as ward_name, w.ward_number, u.name as worker_name, c.complaint_code
             FROM worker_tasks t
             JOIN wards w ON w.id = t.ward_id
             JOIN users u ON u.id = t.worker_id
             LEFT JOIN complaints c ON c.id = t.complaint_id
             WHERE t.worker_id = ?
             ORDER BY CASE t.status WHEN 'In Progress' THEN 1 WHEN 'Pending' THEN 2 ELSE 3 END, t.id DESC`
          )
          .all(targetWorkerId)
      : db
          .prepare(
            `SELECT t.*, w.name as ward_name, w.ward_number, u.name as worker_name, c.complaint_code
             FROM worker_tasks t
             JOIN wards w ON w.id = t.ward_id
             JOIN users u ON u.id = t.worker_id
             LEFT JOIN complaints c ON c.id = t.complaint_id
             ORDER BY CASE t.status WHEN 'In Progress' THEN 1 WHEN 'Pending' THEN 2 ELSE 3 END, t.id DESC`
          )
          .all();

    const today = new Date().toISOString().slice(0, 10);
    const attendanceWhere = targetWorkerId
      ? 'WHERE a.worker_id = ? ORDER BY a.shift_date DESC LIMIT 14'
      : 'ORDER BY a.shift_date DESC, a.id DESC LIMIT 20';

    const attendanceRows = targetWorkerId
      ? db
          .prepare(
            `SELECT a.*, u.name as worker_name, u.employee_code FROM worker_attendance a JOIN users u ON u.id = a.worker_id ${attendanceWhere}`
          )
          .all(targetWorkerId)
      : db
          .prepare(
            `SELECT a.*, u.name as worker_name, u.employee_code FROM worker_attendance a JOIN users u ON u.id = a.worker_id ${attendanceWhere}`
          )
          .all();

    const attendance = attendanceRows.map((a) => ({
      ...a,
      shift_date: String(a.shift_date || ''),
      ppe_checklist: JSON.parse(String(a.ppe_checklist_json || '{}')),
      safety_compliant: Boolean(a.safety_compliant),
    }));

    const todayShift = targetWorkerId
      ? attendance.find((a) => a.shift_date === today) || null
      : null;

    res.json({ tasks, attendance, todayShift });
  }
);

const createTaskSchema = z.object({
  worker_id: z.coerce.number().int().positive(),
  ward_id: z.coerce.number().int().positive(),
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().min(6).max(1000),
  location: z.string().trim().min(3).max(200),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  deadline: z.string().trim().min(4).max(40),
});

workforceRouter.post(
  '/worker/tasks',
  requireRoles('supervisor', 'officer', 'admin'),
  async (req: AuthedRequest, res) => {
    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task data.' });
      return;
    }
    const d = parsed.data;
    const taskCode = `TSK-${d.ward_id}-${Math.floor(100 + Math.random() * 899)}`;
    const info = db
      .prepare(
        `INSERT INTO worker_tasks (task_code, worker_id, supervisor_id, ward_id, title, description, location, priority, deadline, status, progress_percent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 0)`
      )
      .run(taskCode, d.worker_id, req.user!.id, d.ward_id, d.title, d.description, d.location, d.priority, d.deadline);

    await createNotification({
      userId: d.worker_id,
      title: `New Task Assigned: ${taskCode}`,
      message: `${d.title} at ${d.location} (Due ${d.deadline})`,
      type: 'worker_task',
      relatedLink: 'worker',
    });

    res.status(201).json({ id: Number(info.lastInsertRowid), task_code: taskCode });
  }
);

const updateTaskSchema = z.object({
  status: z.enum(['Pending', 'In Progress', 'Completed']),
  progress_percent: z.coerce.number().int().min(0).max(100),
  ppe_verified: z.boolean().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  completion_photo_url: z.string().trim().max(500).optional().nullable(),
});

workforceRouter.patch(
  '/worker/tasks/:id',
  requireRoles('worker', 'supervisor', 'officer', 'admin'),
  async (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const parsed = updateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task update.' });
      return;
    }

    const task = db.prepare('SELECT * FROM worker_tasks WHERE id = ?').get(id) as
      | {
          id: number;
          task_code: string;
          worker_id: number;
          complaint_id: number | null;
          title: string;
        }
      | undefined;

    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    if (req.user!.role === 'worker' && task.worker_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only update your own assigned tasks.' });
      return;
    }

    const d = parsed.data;
    const finalProgress = d.status === 'Completed' ? 100 : d.progress_percent;

    db.prepare(
      `UPDATE worker_tasks
       SET status = ?, progress_percent = ?, ppe_verified = COALESCE(?, ppe_verified),
           notes = COALESCE(?, notes), completion_photo_url = COALESCE(?, completion_photo_url),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      d.status,
      finalProgress,
      d.ppe_verified !== undefined ? (d.ppe_verified ? 1 : 0) : null,
      d.notes || null,
      d.completion_photo_url || null,
      id
    );

    if (d.status === 'Completed' && task.complaint_id) {
      db.prepare(
        `UPDATE complaints SET status = 'Resolved', resolution_note = COALESCE(?, 'Resolved by assigned sanitation worker.'), updated_at = datetime('now') WHERE id = ?`
      ).run(d.notes || null, task.complaint_id);

      db.prepare(
        `INSERT INTO complaint_history (complaint_id, status, note, updated_by_id, updated_by_name)
         VALUES (?, 'Resolved', ?, ?, ?)`
      ).run(
        task.complaint_id,
        d.notes || `Completed via worker task ${task.task_code}.`,
        req.user!.id,
        req.user!.name
      );

      const comp = db
        .prepare('SELECT citizen_id, complaint_code FROM complaints WHERE id = ?')
        .get(task.complaint_id) as { citizen_id: number; complaint_code: string } | undefined;
      if (comp) {
        await createNotification({
          userId: comp.citizen_id,
          title: `Complaint Resolved: ${comp.complaint_code}`,
          message: `Sanitation crew completed "${task.title}".`,
          type: 'complaint_resolved',
          relatedLink: 'complaints',
          sendEmail: true,
        });
      }
    }

    res.json({ ok: true });
  }
);

workforceRouter.post(
  '/worker/attendance',
  requireRoles('worker', 'supervisor', 'officer', 'admin'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      status: z.enum(['Checked In', 'Shift Completed', 'On Leave']),
      ppe_checklist: z.object({
        reflectiveVest: z.boolean(),
        heavyGloves: z.boolean(),
        safetyBoots: z.boolean(),
        dustMask: z.boolean(),
        sanitizerKit: z.boolean(),
      }),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attendance or PPE checklist payload.' });
      return;
    }

    const { status, ppe_checklist } = parsed.data;
    const allCompliant = Object.values(ppe_checklist).every(Boolean) ? 1 : 0;
    const today = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const existing = db
      .prepare('SELECT id FROM worker_attendance WHERE worker_id = ? AND shift_date = ?')
      .get(req.user!.id, today);

    if (existing) {
      db.prepare(
        `UPDATE worker_attendance
         SET status = ?, ppe_checklist_json = ?, safety_compliant = ?,
             check_out_time = CASE WHEN ? = 'Shift Completed' THEN ? ELSE check_out_time END
         WHERE worker_id = ? AND shift_date = ?`
      ).run(
        status,
        JSON.stringify(ppe_checklist),
        allCompliant,
        status,
        nowTime,
        req.user!.id,
        today
      );
    } else {
      db.prepare(
        `INSERT INTO worker_attendance (worker_id, shift_date, status, ppe_checklist_json, safety_compliant, check_in_time)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(req.user!.id, today, status, JSON.stringify(ppe_checklist), allCompliant, nowTime);
    }

    res.json({ ok: true, safety_compliant: Boolean(allCompliant) });
  }
);

// ==================== PRIVATE WORKER HEALTH & SAFETY ====================
workforceRouter.get(
  '/worker/health',
  requireRoles('worker', 'supervisor', 'officer', 'admin'),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    // Privacy enforcement: workers only see their own private health records
    const records =
      user.role === 'worker'
        ? db
            .prepare(
              `SELECT h.*, u.name as worker_name, u.employee_code
               FROM worker_health_records h
               JOIN users u ON u.id = h.worker_id
               WHERE h.worker_id = ?
               ORDER BY h.appointment_date DESC`
            )
            .all(user.id)
        : db
            .prepare(
              `SELECT h.*, u.name as worker_name, u.employee_code
               FROM worker_health_records h
               JOIN users u ON u.id = h.worker_id
               ORDER BY h.appointment_date DESC`
            )
            .all();

    const incidents =
      user.role === 'worker'
        ? db
            .prepare(
              `SELECT s.*, u.name as worker_name, w.name as ward_name
               FROM safety_incidents s
               JOIN users u ON u.id = s.worker_id
               JOIN wards w ON w.id = s.ward_id
               WHERE s.worker_id = ?
               ORDER BY s.created_at DESC`
            )
            .all(user.id)
        : db
            .prepare(
              `SELECT s.*, u.name as worker_name, w.name as ward_name
               FROM safety_incidents s
               JOIN users u ON u.id = s.worker_id
               JOIN wards w ON w.id = s.ward_id
               ORDER BY s.created_at DESC`
            )
            .all();

    const totalShifts = (
      db.prepare('SELECT COUNT(*) as cnt FROM worker_attendance').get() as { cnt: number }
    ).cnt;
    const compliantShifts = (
      db.prepare('SELECT COUNT(*) as cnt FROM worker_attendance WHERE safety_compliant = 1').get() as {
        cnt: number;
      }
    ).cnt;

    res.json({
      records,
      incidents,
      safetyStats: {
        ppeComplianceRate: totalShifts ? Math.round((compliantShifts / totalShifts) * 100) : 100,
        completedCheckups: records.filter((r) => r.status === 'Completed').length,
        scheduledCheckups: records.filter((r) => r.status === 'Scheduled').length,
        openIncidents: incidents.filter((i) => i.status !== 'Resolved').length,
      },
    });
  }
);

workforceRouter.post(
  '/worker/health',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const schema = z.object({
      worker_id: z.coerce.number().int().positive(),
      appointment_date: z.string().trim().min(8).max(20),
      clinic_name: z.string().trim().min(3).max(160),
      checkup_type: z.string().trim().min(3).max(160),
      status: z.enum(['Scheduled', 'Completed', 'Rescheduled']).default('Scheduled'),
      clearance_status: z.enum(['Fit for Duty', 'Follow-up Required', 'Pending']).default('Pending'),
      notes: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid health record.' });
      return;
    }
    const d = parsed.data;
    const info = db
      .prepare(
        `INSERT INTO worker_health_records (worker_id, appointment_date, clinic_name, checkup_type, status, clearance_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.worker_id,
        d.appointment_date,
        d.clinic_name,
        d.checkup_type,
        d.status,
        d.clearance_status,
        d.notes || null
      );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  }
);

workforceRouter.patch(
  '/worker/health/:id',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      status: z.enum(['Scheduled', 'Completed', 'Rescheduled']),
      clearance_status: z.enum(['Fit for Duty', 'Follow-up Required', 'Pending']),
      notes: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid health record update.' });
      return;
    }
    db.prepare(
      'UPDATE worker_health_records SET status = ?, clearance_status = ?, notes = COALESCE(?, notes) WHERE id = ?'
    ).run(parsed.data.status, parsed.data.clearance_status, parsed.data.notes || null, id);
    res.json({ ok: true });
  }
);

workforceRouter.post(
  '/worker/safety-incidents',
  requireRoles('worker', 'supervisor', 'officer', 'admin'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      ward_id: z.coerce.number().int().positive(),
      incident_type: z.string().trim().min(3).max(120),
      severity: z.enum(['Minor', 'Moderate', 'Severe']),
      description: z.string().trim().min(8).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid incident report.' });
      return;
    }
    const d = parsed.data;
    const info = db
      .prepare(
        `INSERT INTO safety_incidents (worker_id, ward_id, incident_type, severity, description)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(req.user!.id, d.ward_id, d.incident_type, d.severity, d.description);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  }
);

// ==================== OFFICER ANALYTICS & ADMIN ====================
workforceRouter.get(
  '/officer/analytics',
  requireRoles('supervisor', 'officer', 'admin'),
  (req, res) => {
    const { ward_id, status, date_from, date_to } = req.query;
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (ward_id && ward_id !== 'all') {
      conditions.push('ward_id = ?');
      params.push(Number(ward_id));
    }
    if (status && status !== 'all') {
      conditions.push('status = ?');
      params.push(String(status));
    }
    if (date_from) {
      conditions.push("date(created_at) >= date(?)");
      params.push(String(date_from));
    }
    if (date_to) {
      conditions.push("date(created_at) <= date(?)");
      params.push(String(date_to));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const filteredComplaints = db
      .prepare(`SELECT status, ward_id, created_at, updated_at FROM complaints ${where}`)
      .all(...params) as Array<{
      status: string;
      ward_id: number;
      created_at: string;
      updated_at: string;
    }>;

    const statusCounts: Record<string, number> = {
      Submitted: 0,
      Verified: 0,
      Assigned: 0,
      'In Progress': 0,
      Resolved: 0,
      Rejected: 0,
    };
    for (const c of filteredComplaints) {
      statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
    }

    const totalWorkers = (
      db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'worker'").get() as { cnt: number }
    ).cnt;
    const today = new Date().toISOString().slice(0, 10);
    const activeTeams = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM worker_attendance WHERE shift_date = ? AND status = 'Checked In'")
        .get(today) as { cnt: number }
    ).cnt;
    const totalVehicles = (
      db.prepare('SELECT COUNT(*) as cnt FROM vehicles').get() as { cnt: number }
    ).cnt;
    const activeVehicles = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM vehicles WHERE operational_status IN ('Active','En Route')")
        .get() as { cnt: number }
    ).cnt;
    const totalEvents = (
      db.prepare('SELECT COUNT(*) as cnt FROM events').get() as { cnt: number }
    ).cnt;
    const totalVolunteers = (
      db.prepare('SELECT COUNT(*) as cnt FROM event_registrations').get() as { cnt: number }
    ).cnt;

    const wardComparison = db
      .prepare(
        `SELECT w.id, w.ward_number, w.name, w.zone, w.cleanliness_score, w.active_hotspots, w.resolved_hotspots,
         w.waste_collected_tons_monthly,
         (SELECT COUNT(*) FROM complaints c WHERE c.ward_id = w.id) as complaints_total,
         (SELECT COUNT(*) FROM complaints c WHERE c.ward_id = w.id AND c.status = 'Resolved') as complaints_resolved,
         (SELECT COUNT(*) FROM ai_detections d WHERE d.ward_id = w.id) as ai_detections
         FROM wards w ORDER BY w.cleanliness_score DESC`
      )
      .all();

    const detectionTrend = db
      .prepare(
        `SELECT date(created_at) as day, COUNT(*) as count
         FROM ai_detections
         GROUP BY date(created_at)
         ORDER BY day ASC`
      )
      .all();

    const complaintTrend = db
      .prepare(
        `SELECT date(created_at) as day,
         COUNT(*) as total,
         SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved
         FROM complaints
         GROUP BY date(created_at)
         ORDER BY day ASC`
      )
      .all();

    const workerPerformance = db
      .prepare(
        `SELECT u.id, u.name, u.employee_code,
         COUNT(t.id) as total_tasks,
         SUM(CASE WHEN t.status = 'Completed' THEN 1 ELSE 0 END) as completed_tasks
         FROM users u
         LEFT JOIN worker_tasks t ON t.worker_id = u.id
         WHERE u.role = 'worker'
         GROUP BY u.id`
      )
      .all();

    const communityStats = {
      postsCount: (
        db.prepare('SELECT COUNT(*) as cnt FROM community_posts').get() as { cnt: number }
      ).cnt,
      likesCount: (
        db.prepare('SELECT COUNT(*) as cnt FROM post_likes').get() as { cnt: number }
      ).cnt,
      commentsCount: (
        db.prepare('SELECT COUNT(*) as cnt FROM post_comments').get() as { cnt: number }
      ).cnt,
    };

    res.json({
      kpis: {
        totalComplaints: filteredComplaints.length,
        pendingComplaints: statusCounts.Submitted,
        verifiedComplaints: statusCounts.Verified,
        assignedComplaints: statusCounts.Assigned,
        inProgressComplaints: statusCounts['In Progress'],
        resolvedComplaints: statusCounts.Resolved,
        rejectedComplaints: statusCounts.Rejected,
        totalWorkers,
        activeTeams,
        totalVehicles,
        activeVehicles,
        totalEvents,
        totalVolunteers,
      },
      statusBreakdown: Object.entries(statusCounts).map(([name, value]) => ({ name, value })),
      wardComparison,
      complaintTrend,
      detectionTrend,
      workerPerformance,
      communityStats,
    });
  }
);

workforceRouter.get(
  '/admin/users',
  requireRoles('officer', 'admin'),
  (_req, res) => {
    const users = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.ward_id, u.employee_code, u.avatar_initials, u.created_at,
         w.name as ward_name
         FROM users u
         LEFT JOIN wards w ON w.id = u.ward_id
         ORDER BY u.id ASC`
      )
      .all();
    res.json({ users });
  }
);

workforceRouter.patch('/admin/users/:id/role', requireRoles('admin'), (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    role: z.enum(['citizen', 'worker', 'supervisor', 'officer', 'admin']),
    ward_id: z.coerce.number().int().positive().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role assignment.' });
    return;
  }
  db.prepare('UPDATE users SET role = ?, ward_id = COALESCE(?, ward_id) WHERE id = ?').run(
    parsed.data.role,
    parsed.data.ward_id || null,
    id
  );
  res.json({ ok: true });
});
