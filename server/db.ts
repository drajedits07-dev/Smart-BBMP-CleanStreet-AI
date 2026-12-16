import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

const dataDir = path.resolve(process.cwd(), 'data');
const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

export const dbPath = path.join(dataDir, 'cleanstreet.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ward_number INTEGER UNIQUE NOT NULL,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      cleanliness_score INTEGER NOT NULL,
      population INTEGER NOT NULL,
      area_sq_km REAL NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      map_x REAL NOT NULL,
      map_y REAL NOT NULL,
      active_hotspots INTEGER NOT NULL DEFAULT 0,
      resolved_hotspots INTEGER NOT NULL DEFAULT 0,
      waste_collected_tons_monthly REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('citizen','worker','supervisor','officer','admin')),
      ward_id INTEGER REFERENCES wards(id),
      phone TEXT,
      employee_code TEXT,
      avatar_initials TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_detections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      detection_code TEXT UNIQUE NOT NULL,
      uploaded_by_id INTEGER REFERENCES users(id),
      ward_id INTEGER REFERENCES wards(id),
      location_label TEXT NOT NULL,
      image_url TEXT NOT NULL,
      analysis_mode TEXT NOT NULL CHECK(analysis_mode IN ('gemini_live','demo_mode')),
      waste_detected INTEGER NOT NULL DEFAULT 1,
      waste_categories TEXT NOT NULL,
      overflow_detected INTEGER NOT NULL DEFAULT 0,
      severity TEXT NOT NULL CHECK(severity IN ('Low','Moderate','High','Critical')),
      confidence REAL,
      summary TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK(verification_status IN ('Pending Review','Verified & Escalated','Dismissed')),
      linked_complaint_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_code TEXT UNIQUE NOT NULL,
      citizen_id INTEGER NOT NULL REFERENCES users(id),
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      location_address TEXT NOT NULL,
      lat REAL,
      lng REAL,
      image_url TEXT,
      status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted','Verified','Assigned','In Progress','Resolved','Rejected')),
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low','Medium','High','Critical')),
      assigned_worker_id INTEGER REFERENCES users(id),
      assigned_team TEXT,
      source_detection_id INTEGER REFERENCES ai_detections(id),
      resolution_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaint_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      updated_by_id INTEGER REFERENCES users(id),
      updated_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id),
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      hashtags TEXT NOT NULL,
      image_url TEXT,
      report_count INTEGER NOT NULL DEFAULT 0,
      is_flagged INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS post_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS post_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, reporter_id)
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      venue TEXT NOT NULL,
      event_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      organizer_id INTEGER NOT NULL REFERENCES users(id),
      capacity INTEGER NOT NULL DEFAULT 50,
      status TEXT NOT NULL DEFAULT 'Upcoming' CHECK(status IN ('Upcoming','Ongoing','Completed','Cancelled')),
      waste_collected_kg REAL NOT NULL DEFAULT 0,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS event_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_preference TEXT NOT NULL DEFAULT 'Cleanup Volunteer',
      attendance_status TEXT NOT NULL DEFAULT 'Registered' CHECK(attendance_status IN ('Registered','Attended','Absent')),
      hours_contributed REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_number TEXT UNIQUE NOT NULL,
      vehicle_type TEXT NOT NULL,
      equipment_info TEXT NOT NULL,
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      operational_status TEXT NOT NULL CHECK(operational_status IN ('Active','Idle','En Route','Maintenance')),
      maintenance_status TEXT NOT NULL CHECK(maintenance_status IN ('Good','Due Soon','In Service')),
      route_name TEXT NOT NULL,
      last_location TEXT NOT NULL,
      sim_lat REAL NOT NULL,
      sim_lng REAL NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'Simulated GPS (Demo Mode)',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS worker_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_code TEXT UNIQUE NOT NULL,
      worker_id INTEGER NOT NULL REFERENCES users(id),
      supervisor_id INTEGER REFERENCES users(id),
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      complaint_id INTEGER REFERENCES complaints(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      priority TEXT NOT NULL CHECK(priority IN ('Low','Medium','High','Critical')),
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','In Progress','Completed')),
      progress_percent INTEGER NOT NULL DEFAULT 0,
      ppe_verified INTEGER NOT NULL DEFAULT 0,
      completion_photo_url TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS worker_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL REFERENCES users(id),
      shift_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Checked In','Shift Completed','On Leave')),
      ppe_checklist_json TEXT NOT NULL,
      safety_compliant INTEGER NOT NULL DEFAULT 1,
      check_in_time TEXT,
      check_out_time TEXT,
      UNIQUE(worker_id, shift_date)
    );

    CREATE TABLE IF NOT EXISTS worker_health_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL REFERENCES users(id),
      appointment_date TEXT NOT NULL,
      clinic_name TEXT NOT NULL,
      checkup_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Scheduled','Completed','Rescheduled')),
      clearance_status TEXT NOT NULL CHECK(clearance_status IN ('Fit for Duty','Follow-up Required','Pending')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS safety_incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL REFERENCES users(id),
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      incident_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('Minor','Moderate','Severe')),
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Reported' CHECK(status IN ('Reported','Under Review','Resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hotspots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      category TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('Low','Moderate','High','Critical')),
      status TEXT NOT NULL CHECK(status IN ('Active','Monitoring','Resolved')),
      complaint_density INTEGER NOT NULL DEFAULT 1,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      map_x REAL NOT NULL,
      map_y REAL NOT NULL,
      last_cleaned_at TEXT
    );

    CREATE TABLE IF NOT EXISTS park_conversions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      ward_id INTEGER NOT NULL REFERENCES wards(id),
      location_name TEXT NOT NULL,
      project_type TEXT NOT NULL CHECK(project_type IN ('Verified Completed','Proposed Restoration')),
      area_sq_ft INTEGER NOT NULL,
      waste_cleared_tons REAL NOT NULL,
      saplings_planted INTEGER NOT NULL DEFAULT 0,
      progress_percent INTEGER NOT NULL,
      before_image_url TEXT,
      after_image_url TEXT,
      description TEXT NOT NULL,
      completed_date TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      related_link TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      ward_name TEXT,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const wardCountRow = db.prepare('SELECT COUNT(*) as cnt FROM wards').get() as { cnt: number };
  if (wardCountRow.cnt === 0) {
    seedDatabase();
  }
}

function seedDatabase() {
  // 1. Seed Bengaluru BBMP Wards (8 representative wards across zones)
  const insertWard = db.prepare(`
    INSERT INTO wards (ward_number, name, zone, cleanliness_score, population, area_sq_km, lat, lng, map_x, map_y, active_hotspots, resolved_hotspots, waste_collected_tons_monthly)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const wardsData = [
    [82, 'Indiranagar', 'East Zone', 91, 48500, 3.4, 12.9784, 77.6408, 70, 44, 1, 9, 412.5],
    [151, 'Koramangala', 'South Zone', 88, 62100, 4.1, 12.9352, 77.6245, 63, 66, 2, 11, 520.0],
    [112, 'Jayanagar', 'South Zone', 94, 54200, 3.8, 12.9308, 77.5838, 45, 68, 1, 12, 468.2],
    [45, 'Malleshwaram', 'West Zone', 89, 51300, 3.1, 13.0031, 77.5643, 36, 33, 2, 8, 395.0],
    [174, 'HSR Layout', 'Bommanahalli Zone', 84, 74800, 5.6, 12.9121, 77.6446, 68, 79, 3, 7, 610.8],
    [150, 'Bellandur', 'Mahadevapura Zone', 76, 89400, 7.2, 12.9260, 77.6762, 84, 69, 4, 6, 745.4],
    [110, 'Shivajinagar', 'East Zone', 79, 58900, 2.7, 12.9857, 77.6057, 52, 42, 3, 5, 485.0],
    [11, 'Yelahanka', 'Yelahanka Zone', 86, 63400, 6.4, 13.1007, 77.5963, 48, 14, 2, 7, 430.6],
  ];
  for (const w of wardsData) insertWard.run(...w);

  // 2. Seed Demo Users across all 5 roles
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, ward_id, phone, employee_code, avatar_initials)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const usersData = [
    ['Ananya Rao', 'citizen@cleanstreet.in', hash('Citizen@123'), 'citizen', 1, '+91 98450 11201', null, 'AR'],
    ['Karthik Gowda', 'karthik.citizen@cleanstreet.in', hash('Citizen@123'), 'citizen', 2, '+91 98450 11202', null, 'KG'],
    ['Ramesh Naik', 'worker@cleanstreet.in', hash('Worker@123'), 'worker', 1, '+91 98450 22101', 'BBMP-WK-104', 'RN'],
    ['Lakshmi Devi', 'lakshmi.worker@cleanstreet.in', hash('Worker@123'), 'worker', 2, '+91 98450 22102', 'BBMP-WK-108', 'LD'],
    ['Suresh Kulkarni', 'supervisor@cleanstreet.in', hash('Supervisor@123'), 'supervisor', 1, '+91 98450 33101', 'BBMP-SV-021', 'SK'],
    ['Dr. Meera Shenoy', 'officer@cleanstreet.in', hash('Officer@123'), 'officer', 1, '+91 98450 44101', 'BBMP-OF-007', 'MS'],
    ['Vikramaditya Hegde', 'admin@cleanstreet.in', hash('Admin@123'), 'admin', 1, '+91 98450 55101', 'BBMP-AD-001', 'VH'],
  ];
  for (const u of usersData) insertUser.run(...u);

  // 3. Seed AI Detections
  const insertDetection = db.prepare(`
    INSERT INTO ai_detections (detection_code, uploaded_by_id, ward_id, location_label, image_url, analysis_mode, waste_detected, waste_categories, overflow_detected, severity, confidence, summary, recommended_action, verification_status, linked_complaint_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertDetection.run(
    'AI-DET-2026-001', 6, 1, '100 Feet Road Junction, Indiranagar',
    '/src/assets/images/ai_waste_sample_1797415292716.jpg',
    'demo_mode', 1, JSON.stringify(['Plastic Bottles', 'Cardboard Packaging', 'Organic Refuse']),
    1, 'High', null,
    'Demo simulation analysis identifies overflowing green municipal bin with mixed dry plastic and wet organic spillage along the pedestrian footpath.',
    'Dispatch secondary compactor van and two sanitation workers for immediate clearance.',
    'Verified & Escalated', 1, "2026-12-15 08:40:00"
  );
  insertDetection.run(
    'AI-DET-2026-002', 5, 6, 'Outer Ring Road Service Lane, Bellandur',
    '/src/assets/images/park_before_spot_1797415290936.jpg',
    'demo_mode', 1, JSON.stringify(['Mixed Plastic Bags', 'Dry Leaf Litter', 'Cardboard']),
    0, 'Critical', null,
    'Demo simulation identifies roadside blackspot dumping alongside perimeter wall obstructing sidewalk.',
    'Schedule mechanical sweeper crew and install zero-dump signage.',
    'Pending Review', null, "2026-12-16 07:15:00"
  );

  // 4. Seed Complaints + History
  const insertComplaint = db.prepare(`
    INSERT INTO complaints (complaint_code, citizen_id, ward_id, category, title, description, location_address, lat, lng, image_url, status, priority, assigned_worker_id, assigned_team, source_detection_id, resolution_note, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertHistory = db.prepare(`
    INSERT INTO complaint_history (complaint_id, status, note, updated_by_id, updated_by_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertComplaint.run(
    'BBMP-2026-1001', 1, 1, 'Overflowing Public Bin',
    'Overflowing bin near 100 Feet Road Metro Pillar 44',
    'Mixed plastic bottles and food containers spilling onto the footpath near the bus shelter.',
    '100 Feet Road, Indiranagar, Bengaluru', 12.9784, 77.6408,
    '/src/assets/images/ai_waste_sample_1797415292716.jpg',
    'In Progress', 'High', 3, 'East Zone Squad A', 1, null,
    '2026-12-15 09:00:00', '2026-12-16 08:10:00'
  );
  insertHistory.run(1, 'Submitted', 'Citizen complaint filed with inspection photo.', 1, 'Ananya Rao', '2026-12-15 09:00:00');
  insertHistory.run(1, 'Verified', 'Verified by Ward 82 officer from AI detection record AI-DET-2026-001.', 6, 'Dr. Meera Shenoy', '2026-12-15 09:45:00');
  insertHistory.run(1, 'Assigned', 'Assigned to East Zone Squad A (Ramesh Naik).', 6, 'Dr. Meera Shenoy', '2026-12-15 10:15:00');
  insertHistory.run(1, 'In Progress', 'Crew arrived on site with tipper auto.', 3, 'Ramesh Naik', '2026-12-16 08:10:00');

  insertComplaint.run(
    'BBMP-2026-1002', 2, 2, 'Illegal Dumping',
    'Construction & plastic debris beside 80 Feet Road corner',
    'Unsegregated bags dumped overnight behind transformer enclosure.',
    '80 Feet Road, 4th Block Koramangala', 12.9352, 77.6245,
    '/src/assets/images/park_before_spot_1797415290936.jpg',
    'Assigned', 'Critical', 4, 'South Zone Rapid Crew', null, null,
    '2026-12-15 11:20:00', '2026-12-15 14:00:00'
  );
  insertHistory.run(2, 'Submitted', 'Reported via citizen portal.', 2, 'Karthik Gowda', '2026-12-15 11:20:00');
  insertHistory.run(2, 'Verified', 'Confirmed illegal dumping hotspot.', 6, 'Dr. Meera Shenoy', '2026-12-15 12:30:00');
  insertHistory.run(2, 'Assigned', 'Assigned to South Zone Rapid Crew (Lakshmi Devi).', 6, 'Dr. Meera Shenoy', '2026-12-15 14:00:00');

  insertComplaint.run(
    'BBMP-2026-1003', 1, 3, 'Missed Door-to-Door Pickup',
    'Dry waste auto skipped 4th Cross lane',
    'Segregated dry waste bags have not been collected for two consecutive days.',
    '4th Cross, 3rd Block Jayanagar', 12.9308, 77.5838,
    null,
    'Resolved', 'Medium', 4, 'Jayanagar Morning Route', null,
    'Cleared 48 kg dry waste via Ward 112 auto-tipper KA-01-G-8824.',
    '2026-12-12 08:15:00', '2026-12-13 10:30:00'
  );
  insertHistory.run(3, 'Submitted', 'Citizen filed missed collection request.', 1, 'Ananya Rao', '2026-12-12 08:15:00');
  insertHistory.run(3, 'Verified', 'Verified route log gap.', 5, 'Suresh Kulkarni', '2026-12-12 09:00:00');
  insertHistory.run(3, 'Assigned', 'Re-routed collection vehicle.', 5, 'Suresh Kulkarni', '2026-12-12 09:20:00');
  insertHistory.run(3, 'Resolved', 'Cleared 48 kg dry waste via Ward 112 auto-tipper.', 4, 'Lakshmi Devi', '2026-12-13 10:30:00');

  insertComplaint.run(
    'BBMP-2026-1004', 2, 6, 'Drainage Blockage',
    'Stormwater grate clogged with plastic packaging',
    'Plastic bottles blocking the shoulder drain near Ecospace bus bay.',
    'Outer Ring Road, Bellandur', 12.9260, 77.6762,
    null,
    'Submitted', 'High', null, null, null, null,
    '2026-12-16 06:45:00', '2026-12-16 06:45:00'
  );
  insertHistory.run(4, 'Submitted', 'Citizen reported stormwater drain obstruction.', 2, 'Karthik Gowda', '2026-12-16 06:45:00');

  insertComplaint.run(
    'BBMP-2026-1005', 1, 5, 'Garden Waste Pile',
    'Trimmed tree branches left on 27th Main footpath',
    'Dry horticulture waste piling up near neighborhood park entrance.',
    '27th Main Road, HSR Layout Sector 1', 12.9121, 77.6446,
    null,
    'Verified', 'Low', null, null, null, null,
    '2026-12-14 16:00:00', '2026-12-15 09:10:00'
  );
  insertHistory.run(5, 'Submitted', 'Filed by resident association member.', 1, 'Ananya Rao', '2026-12-14 16:00:00');
  insertHistory.run(5, 'Verified', 'Validated by sanitation supervisor for shredder pickup.', 5, 'Suresh Kulkarni', '2026-12-15 09:10:00');

  // 5. Seed Community Posts, Likes, Comments
  const insertPost = db.prepare(`
    INSERT INTO community_posts (author_id, ward_id, title, description, hashtags, image_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertPost.run(
    1, 1, 'Sunday Morning Plog & Sapling Drive on 12th Main',
    'Over 38 residents from Indiranagar joined our early morning cleanup along 12th Main and planted 14 native pongemia saplings along the footpath.',
    JSON.stringify(['#IndiranagarClean', '#ZeroWasteBengaluru', '#CitizenAction']),
    '/src/assets/images/community_drive_cleanup_1797415290840.jpg',
    '2026-12-15 11:30:00'
  );
  insertPost.run(
    2, 2, 'Former Blackspot near 4th Block Now a Pocket Park',
    'Sharing before-and-after progress of the restored corner near the community library. Consistent wet/dry segregation kept the stretch clean for 90 days.',
    JSON.stringify(['#Koramangala', '#PocketPark', '#CleanStreetAI']),
    '/src/assets/images/park_after_restored_1797415291497.jpg',
    '2026-12-14 15:10:00'
  );
  insertPost.run(
    5, 3, 'Jayanagar 3rd Block Achieves 94% Source Segregation',
    'Thank you to every household and pourakarmika team in Ward 112 for maintaining daily two-bin segregation throughout December.',
    JSON.stringify(['#Jayanagar', '#PourakarmikaPride', '#SegregateAtSource']),
    null,
    '2026-12-13 09:45:00'
  );

  db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(1, 2);
  db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(1, 5);
  db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(1, 6);
  db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(2, 1);
  db.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(2, 6);

  db.prepare('INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)').run(
    1, 2, 'Inspiring turnout! Count me in for next Saturday in Koramangala as well.', '2026-12-15 12:15:00'
  );
  db.prepare('INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)').run(
    1, 6, 'BBMP East Zone will deploy extra dry-waste collection bags for your next neighborhood drive.', '2026-12-15 13:00:00'
  );

  // 6. Seed Events & Registrations
  const insertEvent = db.prepare(`
    INSERT INTO events (title, description, ward_id, venue, event_date, start_time, organizer_id, capacity, status, waste_collected_kg, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertEvent.run(
    'Indiranagar 100ft Road Zero-Litter Walk',
    'Neighborhood plogging drive, drain grate clearing, and shopkeeper awareness on single-use plastic.',
    1, 'CMH Park Gate, Indiranagar', '2026-12-20', '07:00 AM', 6, 60, 'Upcoming', 0,
    '/src/assets/images/community_drive_cleanup_1797415290840.jpg'
  );
  insertEvent.run(
    'Bellandur Lake Buffer Restoration Drive',
    'Joint citizen-BBMP cleanup of perimeter walkways and segregation sorting station setup.',
    6, 'Bellandur Lake North Entrance', '2026-12-22', '06:45 AM', 7, 100, 'Upcoming', 0,
    '/src/assets/images/park_after_restored_1797415291497.jpg'
  );
  insertEvent.run(
    'Koramangala 4th Block Pocket Park Inauguration',
    'Completed transformation of a former roadside garbage point into a shaded native garden.',
    2, '4th Block Library Corner, Koramangala', '2026-12-08', '08:00 AM', 6, 45, 'Completed', 640,
    '/src/assets/images/park_after_restored_1797415291497.jpg'
  );

  db.prepare('INSERT INTO event_registrations (event_id, user_id, role_preference, attendance_status, hours_contributed) VALUES (?, ?, ?, ?, ?)').run(1, 1, 'Waste Sorting Lead', 'Registered', 0);
  db.prepare('INSERT INTO event_registrations (event_id, user_id, role_preference, attendance_status, hours_contributed) VALUES (?, ?, ?, ?, ?)').run(1, 2, 'Cleanup Volunteer', 'Registered', 0);
  db.prepare('INSERT INTO event_registrations (event_id, user_id, role_preference, attendance_status, hours_contributed) VALUES (?, ?, ?, ?, ?)').run(3, 1, 'Plantation Volunteer', 'Attended', 4.5);
  db.prepare('INSERT INTO event_registrations (event_id, user_id, role_preference, attendance_status, hours_contributed) VALUES (?, ?, ?, ?, ?)').run(3, 2, 'Cleanup Volunteer', 'Attended', 4.0);

  // 7. Seed Vehicles (clearly labelled Simulated GPS Demo Mode)
  const insertVehicle = db.prepare(`
    INSERT INTO vehicles (registration_number, vehicle_type, equipment_info, ward_id, driver_name, driver_phone, operational_status, maintenance_status, route_name, last_location, sim_lat, sim_lng, data_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const vehiclesData = [
    ['KA-01-G-8812', 'Electric Auto Tipper', 'Dual Wet/Dry Hydraulic Bin Lifter', 1, 'Manjunath B.', '+91 98451 10101', 'Active', 'Good', 'East Route E-14 (100ft Rd - CMH)', '12th Main Signal, Indiranagar', 12.9788, 77.6412, 'Simulated GPS (Demo Mode)'],
    ['KA-01-G-8824', 'Compactor Truck (12T)', 'Rear-Loader Hydraulic Compactor', 2, 'Harish Kumar', '+91 98451 10102', 'En Route', 'Good', 'South Trunk S-08 (Koramangala - HSR)', 'Sony World Junction, Koramangala', 12.9361, 77.6269, 'Simulated GPS (Demo Mode)'],
    ['KA-01-G-8839', 'Mechanical Road Sweeper', 'Vacuum Dust & Curb Brush System', 3, 'Venkatesh R.', '+91 98451 10103', 'Active', 'Good', 'South Arterial S-03 (Jayanagar 3rd-4th Blk)', '4th Block Shopping Complex', 12.9295, 77.5844, 'Simulated GPS (Demo Mode)'],
    ['KA-01-G-8851', 'Electric Auto Tipper', 'Zero-Emission Ward Feeder Cart', 5, 'Prakash N.', '+91 98451 10104', 'Idle', 'Due Soon', 'Bommanahalli Feeder B-11', '27th Main Depot, HSR Layout', 12.9114, 77.6451, 'Simulated GPS (Demo Mode)'],
    ['KA-01-G-8867', 'Jetting & Drain Desilter', 'High-Pressure Suction Pump Unit', 6, 'Srinivas M.', '+91 98451 10105', 'Active', 'Good', 'Mahadevapura ORR Corridor M-05', 'Ecospace Service Lane, Bellandur', 12.9265, 77.6758, 'Simulated GPS (Demo Mode)'],
    ['KA-01-G-8874', 'Compactor Truck (12T)', 'Heavy Transfer Compactor', 4, 'Mahesh P.', '+91 98451 10106', 'Maintenance', 'In Service', 'West Route W-07 (Malleshwaram)', 'BBMP West Mechanical Yard', 13.0012, 77.5668, 'Simulated GPS (Demo Mode)'],
  ];
  for (const v of vehiclesData) insertVehicle.run(...v);

  // 8. Seed Worker Tasks, Attendance, Health Records & Safety Incidents
  const insertTask = db.prepare(`
    INSERT INTO worker_tasks (task_code, worker_id, supervisor_id, ward_id, complaint_id, title, description, location, priority, deadline, status, progress_percent, ppe_verified, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertTask.run(
    'TSK-82-041', 3, 5, 1, 1,
    'Clear overflowing bin at 100ft Rd Pillar 44',
    'Segregate spilled plastic bottles and cardboard, sanitize bin base, and transfer to KA-01-G-8812.',
    '100 Feet Road, Indiranagar', 'High', '2026-12-16 14:00', 'In Progress', 65, 1, 'Area cordoned, dry waste bagged.'
  );
  insertTask.run(
    'TSK-82-042', 3, 5, 1, null,
    'Morning curb sweeping along 12th Main',
    'Mechanical sweeping support and dry leaf collection along storm drain shoulders.',
    '12th Main Road, HAL 2nd Stage, Indiranagar', 'Medium', '2026-12-16 17:00', 'Pending', 0, 1, null
  );
  insertTask.run(
    'TSK-151-019', 4, 5, 2, 2,
    'Clear illegal dumping behind 80ft Rd transformer',
    'Remove mixed waste bags and install temporary anti-litter warning barrier.',
    '80 Feet Road, 4th Block Koramangala', 'Critical', '2026-12-16 13:00', 'Pending', 20, 1, 'Awaiting tipper rendezvous.'
  );
  insertTask.run(
    'TSK-112-008', 4, 5, 3, 3,
    'Missed dry-waste pickup clearance',
    'Collected 48 kg segregated dry waste from 18 households in 4th Cross.',
    '4th Cross, 3rd Block Jayanagar', 'Medium', '2026-12-13 12:00', 'Completed', 100, 1, 'Completed and verified by supervisor.'
  );

  const today = new Date().toISOString().slice(0, 10);
  db.prepare(`
    INSERT INTO worker_attendance (worker_id, shift_date, status, ppe_checklist_json, safety_compliant, check_in_time)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(3, today, 'Checked In', JSON.stringify({ reflectiveVest: true, heavyGloves: true, safetyBoots: true, dustMask: true, sanitizerKit: true }), 1, '06:25 AM');

  db.prepare(`
    INSERT INTO worker_attendance (worker_id, shift_date, status, ppe_checklist_json, safety_compliant, check_in_time)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(4, today, 'Checked In', JSON.stringify({ reflectiveVest: true, heavyGloves: true, safetyBoots: true, dustMask: false, sanitizerKit: true }), 0, '06:35 AM');

  // Private Health Checkup Records
  const insertHealth = db.prepare(`
    INSERT INTO worker_health_records (worker_id, appointment_date, clinic_name, checkup_type, status, clearance_status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertHealth.run(3, '2026-12-02', 'BBMP Urban Primary Health Centre, Indiranagar', 'Quarterly Respiratory & Tetanus Screening', 'Completed', 'Fit for Duty', 'Vitals normal; tetanus booster updated.');
  insertHealth.run(3, '2027-03-02', 'BBMP Urban Primary Health Centre, Indiranagar', 'Quarterly Preventive Health Checkup', 'Scheduled', 'Pending', 'Routine follow-up scheduled.');
  insertHealth.run(4, '2026-12-10', 'BBMP Referral Clinic, Koramangala', 'Dermatology & Ergonomic Assessment', 'Completed', 'Fit for Duty', 'Issued protective barrier cream and fresh glove kit.');

  db.prepare(`
    INSERT INTO safety_incidents (worker_id, ward_id, incident_type, severity, description, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(3, 1, 'Broken Glass in Unsegregated Bag', 'Minor', 'Found sharp glass shards inside an unlabelled domestic bag; handled safely using puncture-resistant tongs.', 'Resolved');

  // 9. Seed Hotspots
  const insertHotspot = db.prepare(`
    INSERT INTO hotspots (name, ward_id, category, severity, status, complaint_density, lat, lng, map_x, map_y, last_cleaned_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const hotspotsData = [
    ['100ft Rd Metro Pillar 44 Bin', 1, 'Overflowing Public Bin', 'High', 'Monitoring', 7, 12.9784, 77.6408, 70, 44, '2026-12-15 18:00'],
    ['80ft Rd Transformer Corner', 2, 'Illegal Dumping', 'Critical', 'Active', 11, 12.9352, 77.6245, 63, 66, '2026-12-14 09:00'],
    ['Ecospace Service Bay Drain', 6, 'Drainage & Plastic', 'Critical', 'Active', 14, 12.9260, 77.6762, 84, 69, '2026-12-13 11:00'],
    ['27th Main Park Gate', 5, 'Garden & Dry Waste', 'Moderate', 'Monitoring', 5, 12.9121, 77.6446, 68, 79, '2026-12-15 14:30'],
    ['Russell Market Rear Alley', 7, 'Market Organic Waste', 'High', 'Active', 9, 12.9857, 77.6057, 52, 42, '2026-12-15 21:00'],
    ['Jayanagar 4th Block Corner', 3, 'Former Blackspot', 'Low', 'Resolved', 1, 12.9308, 77.5838, 45, 68, '2026-12-16 07:00'],
  ];
  for (const h of hotspotsData) insertHotspot.run(...h);

  // 10. Seed Park Conversions (Verified Completed vs Proposed separately)
  const insertPark = db.prepare(`
    INSERT INTO park_conversions (title, ward_id, location_name, project_type, area_sq_ft, waste_cleared_tons, saplings_planted, progress_percent, before_image_url, after_image_url, description, completed_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertPark.run(
    'Koramangala 4th Block Pocket Park', 2, '4th Block Library Corner', 'Verified Completed',
    2400, 14.5, 42, 100,
    '/src/assets/images/park_before_spot_1797415290936.jpg',
    '/src/assets/images/park_after_restored_1797415291497.jpg',
    'Verified municipal restoration converting a chronic 12-meter roadside dumping stretch into a paved native garden with brick planters and seating.',
    '2026-12-08'
  );
  insertPark.run(
    'Indiranagar 12th Main Green Verge', 1, 'Near Metro Feeder Lane', 'Verified Completed',
    1850, 9.2, 28, 100,
    '/src/assets/images/park_before_spot_1797415290936.jpg',
    '/src/assets/images/park_after_restored_1797415291497.jpg',
    'Verified public-space reclamation jointly maintained by East Zone sanitation crew and local resident welfare volunteers.',
    '2026-11-21'
  );
  insertPark.run(
    'Bellandur Ecospace Service Buffer Garden', 6, 'ORR Service Road Junction', 'Proposed Restoration',
    3200, 6.0, 0, 35,
    '/src/assets/images/park_before_spot_1797415290936.jpg',
    null,
    'Proposed restoration pending clearance of active dumping hotspot and curb stone installation.',
    null
  );

  // 11. Seed Initial Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type, is_read, related_link)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertNotif.run(1, 'Complaint Update: BBMP-2026-1001', 'East Zone Squad A is now on site resolving your overflowing bin report.', 'complaint_status', 0, 'complaints');
  insertNotif.run(3, 'New Task Assigned: TSK-82-041', 'Clear overflowing bin at 100ft Rd Pillar 44 before 14:00 today.', 'worker_task', 0, 'worker');
  insertNotif.run(6, 'AI Detection Pending Review', 'New waste detection AI-DET-2026-002 flagged in Bellandur Ward 150.', 'ai_detection', 0, 'ai-detection');
  insertNotif.run(7, 'Daily Ward Summary Ready', 'Ward cleanliness scores and fleet readiness metrics updated for 8 wards.', 'system', 0, 'officer-dashboard');
}
