/** Shapes returned by the Physio360 API (subset used by the mobile app). */

export type Permission =
  | 'patients.view' | 'patients.manage' | 'patients.delete'
  | 'appointments.view' | 'appointments.manage'
  | 'clinical.view' | 'clinical.write' | 'exercises.manage'
  | 'enquiries.manage'
  | 'billing.view' | 'billing.manage' | 'billing.void'
  | 'reports.view' | 'staff.manage' | 'settings.manage' | 'audit.view'
  | 'messages.send' | 'attendance.manage' | 'leave.approve' | 'payroll.manage'
  | 'branches.all';

export interface Currency { code: string; symbol: string; exponent: number }

export interface Session {
  user: { id: number; name: string; email: string; phone: string | null; title: string | null; color: string; roles?: string[]; is_practitioner: boolean; branch_ids?: number[] };
  tenant: { id: number; name: string; slug: string; timezone: string; country_code: string; currency: Currency; logo_url?: string | null; phone?: string | null };
  branches: { id: number; name: string; code: string; city: string | null }[];
  permissions: Permission[];
  must_change_password?: boolean;
}

export type AppointmentStatus = 'scheduled' | 'confirmed' | 'checked_in' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';

export interface Appointment {
  id: number;
  status: AppointmentStatus;
  type: string;
  starts_at: string;
  ends_at: string;
  local_start: string;
  local_end: string;
  duration_minutes: number;
  branch_id: number;
  patient?: { id: number; full_name: string; mrn: string };
  practitioner?: { id: number; name: string; color: string };
  room?: { id: number; name: string } | null;
  service?: { id: number; name: string; color: string | null } | null;
  notes: string | null;
  booked_via: string;
  allowed_transitions: AppointmentStatus[];
}

export interface PatientSummary {
  id: number;
  mrn: string;
  full_name: string;
  phone: string | null;
  email?: string | null;
  age?: number | null;
  gender?: string | null;
  status?: string;
  photo_url?: string | null;
}

export interface Patient extends PatientSummary {
  first_name: string;
  last_name: string | null;
  date_of_birth: string | null;
  address: string | null;
  city: string | null;
  occupation: string | null;
  referred_by: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  medical_history?: string | null;
  allergies?: string | null;
  notes: string | null;
  primary_branch_id: number;
  primary_practitioner?: { id: number; name: string } | null;
  created_at: string;
}

export interface DocumentFile {
  id: number;
  category: string;
  original_name: string;
  mime: string;
  size: number;
  uploaded_by?: { id: number; name: string } | null;
  created_at: string;
}

export interface Invoice {
  id: number;
  number: string | null;
  status: 'draft' | 'posted' | 'void' | 'credited';
  payment_status: 'paid' | 'partially_paid' | 'unpaid' | null;
  issue_date: string | null;
  due_date: string | null;
  total_minor: number;
  amount_paid_minor: number;
  balance_minor: number;
  patient?: { id: number; full_name: string; mrn: string };
  items?: { id: number; description: string; quantity: number; unit_price_minor: number; total_minor: number }[];
  payments?: { id: number; amount_minor: number; method: string; received_at: string; reference: string | null; type: string }[];
}

export interface AttendanceToday {
  date: string;
  status: string | null;
  check_in: string | null;
  check_out: string | null;
  minutes_worked: number | null;
  is_late: boolean;
  on_leave: 'full' | 'am' | 'pm' | null;
  can_check_in: boolean;
  can_check_out: boolean;
  check_in_distance_m: number | null;
  geofence: { required: boolean; sites: { branch_id: number; name: string; latitude: number; longitude: number; radius_m: number }[] };
}

export interface LeaveRequest {
  id: number;
  user?: { id: number; name: string; color?: string };
  leave_type?: { id: number; name: string; code: string; color: string };
  start_date: string;
  end_date: string;
  half_day: 'am' | 'pm' | null;
  days: number | string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decision_note?: string | null;
  can_cancel?: boolean;
  can_decide?: boolean;
}

export interface LeaveBalance { leave_type_id: number; name: string; code: string; color: string; is_paid: boolean; quota: number | string; used: number; pending: number; remaining: number | null }

export interface Presence { state: 'in' | 'out' | 'leave' | 'absent'; check_in: string | null; check_out: string | null; is_late: boolean; leave: string | null }

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  title: string | null;
  color: string;
  roles?: string[];
  is_active: boolean;
  is_practitioner: boolean;
  employee_code?: string | null;
  last_login_at?: string | null;
}

export interface OnlineBooking {
  id: number;
  reference: string;
  status: 'pending' | 'confirmed' | 'declined' | 'cancelled';
  source: string;
  local_start: string;
  duration_minutes: number;
  name: string;
  phone: string;
  email: string | null;
  age: number | null;
  message: string | null;
  branch: { id: number; name: string };
  service: { id: number; name: string } | null;
  practitioner: { id: number; name: string } | null;
  patient: { id: number; full_name: string } | null;
  created_at: string;
}

export interface TreatmentPlan {
  id: number;
  title: string;
  status: 'draft' | 'active' | 'completed' | 'cancelled';
  start_date: string;
  duration_weeks: number;
  frequency_per_week: number;
  planned_sessions: number;
  sessions_done?: number;
  completed_on: string | null;
  outcome: string | null;
  goals: string | null;
  practitioner?: { id: number; name: string };
}

export interface Assessment {
  id: number;
  assessed_at: string;
  chief_complaint: string;
  pain_score: number | null;
  diagnosis: string | null;
  status: string;
  practitioner?: { id: number; name: string };
}

export interface ClinicalNote {
  id: number;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  pain_score: number | null;
  status: string;
  treatments?: string[];
  session_number?: number | null;
  treatment_plan?: { id: number; title: string; planned_sessions: number } | null;
  author?: { name: string };
  created_at: string;
}

export type EnquiryStatus = 'new' | 'contacted' | 'follow_up' | 'converted' | 'lost';

export interface Enquiry {
  id: number;
  branch_id: number;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  interest: string | null;
  message: string | null;
  status: EnquiryStatus;
  lost_reason: string | null;
  assignee?: { id: number; name: string } | null;
  next_follow_up_at: string | null;
  is_overdue: boolean;
  last_contacted_at: string | null;
  converted_patient?: { id: number; full_name: string; mrn: string } | null;
  allowed_transitions: EnquiryStatus[];
  activities?: { id: number; type: string; body: string | null; user: string | null; created_at: string }[];
  created_at: string;
}

export interface Journey {
  registered_on: string | null;
  appointments: { total: number; completed: number; next: { id: number; starts_at: string } | null; in_clinic: { id: number; starts_at: string } | null };
  billing: { balance_minor: number; unbilled_visits: number } | null;
  clinical: {
    assessments: number;
    first_assessment_id: number | null;
    latest_assessment_id: number | null;
    plan: { id: number; title: string; status: string; planned_sessions: number; sessions_done: number; completed_on: string | null } | null;
    sessions: number;
    pain: { first: number | null; latest: number | null; readings: number };
    discharged: boolean;
  } | null;
}
