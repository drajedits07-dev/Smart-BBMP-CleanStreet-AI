export type UserRole = 'citizen' | 'worker' | 'supervisor' | 'officer' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  ward_id: number | null;
  employee_code: string | null;
  avatar_initials: string;
}

export interface Ward {
  id: number;
  ward_number: number;
  name: string;
  zone: string;
  cleanliness_score: number;
  population: number;
  area_sq_km: number;
  lat: number;
  lng: number;
  map_x: number;
  map_y: number;
  active_hotspots: number;
  resolved_hotspots: number;
  waste_collected_tons_monthly: number;
  total_complaints?: number;
  resolved_complaints?: number;
  detection_count?: number;
  active_vehicles?: number;
}

export interface ComplaintHistoryItem {
  id: number;
  status: string;
  note: string;
  updated_by_name: string;
  created_at: string;
}

export type ComplaintStatus =
  | 'Submitted'
  | 'Verified'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Rejected';

export interface Complaint {
  id: number;
  complaint_code: string;
  citizen_id: number;
  citizen_name: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  category: string;
  title: string;
  description: string;
  location_address: string;
  lat: number | null;
  lng: number | null;
  image_url: string | null;
  status: ComplaintStatus;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  assigned_worker_id: number | null;
  assigned_worker_name: string | null;
  assigned_worker_code: string | null;
  assigned_team: string | null;
  source_detection_id: number | null;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
  history: ComplaintHistoryItem[];
}

export interface AiDetection {
  id: number;
  detection_code: string;
  uploaded_by_id: number | null;
  uploaded_by_name?: string;
  ward_id: number | null;
  ward_name?: string;
  ward_number?: number;
  location_label: string;
  image_url: string;
  analysis_mode: 'gemini_live' | 'demo_mode';
  waste_detected: boolean;
  waste_categories: string[];
  overflow_detected: boolean;
  severity: 'Low' | 'Moderate' | 'High' | 'Critical';
  confidence: number | null;
  summary: string;
  recommended_action: string;
  verification_status: 'Pending Review' | 'Verified & Escalated' | 'Dismissed';
  linked_complaint_id: number | null;
  linked_complaint_code?: string | null;
  created_at: string;
  disclaimer?: string;
}

export interface PostComment {
  id: number;
  content: string;
  created_at: string;
  author_name: string;
  author_role: UserRole;
  author_initials: string;
}

export interface CommunityPost {
  id: number;
  author_id: number;
  author_name: string;
  author_role: UserRole;
  author_initials: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  title: string;
  description: string;
  hashtags: string[];
  image_url: string | null;
  likes_count: number;
  liked_by_me: boolean;
  comments: PostComment[];
  created_at: string;
}

export interface VolunteerRegistration {
  id: number;
  user_id: number;
  volunteer_name: string;
  avatar_initials: string;
  role_preference: string;
  attendance_status: 'Registered' | 'Attended' | 'Absent';
  hours_contributed: number;
}

export interface CleanEvent {
  id: number;
  title: string;
  description: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  venue: string;
  event_date: string;
  start_time: string;
  organizer_name: string;
  capacity: number;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  waste_collected_kg: number;
  image_url: string | null;
  registered_count: number;
  is_registered: boolean;
  registrations?: VolunteerRegistration[];
}

export interface Vehicle {
  id: number;
  registration_number: string;
  vehicle_type: string;
  equipment_info: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  driver_name: string;
  driver_phone: string;
  operational_status: 'Active' | 'Idle' | 'En Route' | 'Maintenance';
  maintenance_status: 'Good' | 'Due Soon' | 'In Service';
  route_name: string;
  last_location: string;
  sim_lat: number;
  sim_lng: number;
  data_source: string;
  updated_at: string;
}

export interface WorkerSummary {
  id: number;
  name: string;
  employee_code: string | null;
  ward_id: number | null;
  ward_name: string | null;
  ward_number: number | null;
  avatar_initials: string;
  completed_tasks: number;
  pending_tasks: number;
  today_attendance: string | null;
  today_ppe_compliant: number | null;
}

export interface WorkerTask {
  id: number;
  task_code: string;
  worker_id: number;
  worker_name: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  complaint_id: number | null;
  complaint_code: string | null;
  title: string;
  description: string;
  location: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  deadline: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  progress_percent: number;
  ppe_verified: number;
  completion_photo_url: string | null;
  notes: string | null;
  updated_at: string;
}

export interface PpeChecklist {
  reflectiveVest: boolean;
  heavyGloves: boolean;
  safetyBoots: boolean;
  dustMask: boolean;
  sanitizerKit: boolean;
}

export interface WorkerAttendance {
  id: number;
  worker_id: number;
  worker_name: string;
  employee_code: string | null;
  shift_date: string;
  status: 'Checked In' | 'Shift Completed' | 'On Leave';
  ppe_checklist: PpeChecklist;
  safety_compliant: boolean;
  check_in_time: string | null;
  check_out_time: string | null;
}

export interface HealthRecord {
  id: number;
  worker_id: number;
  worker_name: string;
  employee_code: string | null;
  appointment_date: string;
  clinic_name: string;
  checkup_type: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled';
  clearance_status: 'Fit for Duty' | 'Follow-up Required' | 'Pending';
  notes: string | null;
}

export interface SafetyIncident {
  id: number;
  worker_id: number;
  worker_name: string;
  ward_id: number;
  ward_name: string;
  incident_type: string;
  severity: 'Minor' | 'Moderate' | 'Severe';
  description: string;
  status: 'Reported' | 'Under Review' | 'Resolved';
  created_at: string;
}

export interface Hotspot {
  id: number;
  name: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  zone: string;
  category: string;
  severity: 'Low' | 'Moderate' | 'High' | 'Critical';
  status: 'Active' | 'Monitoring' | 'Resolved';
  complaint_density: number;
  lat: number;
  lng: number;
  map_x: number;
  map_y: number;
  last_cleaned_at: string | null;
}

export interface ParkConversion {
  id: number;
  title: string;
  ward_id: number;
  ward_name: string;
  ward_number: number;
  location_name: string;
  project_type: 'Verified Completed' | 'Proposed Restoration';
  area_sq_ft: number;
  waste_cleared_tons: number;
  saplings_planted: number;
  progress_percent: number;
  before_image_url: string | null;
  after_image_url: string | null;
  description: string;
  completed_date: string | null;
}

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  type: string;
  is_read: number;
  related_link: string | null;
  created_at: string;
}
