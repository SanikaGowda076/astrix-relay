/**
 * Exact TypeScript mirrors of backend/app/schemas/common.py and FastAPI router payloads.
 * Do not add speculative fields not returned by the backend.
 */

// --- Error Payloads (backend/app/core/errors.py & core/tenancy.py) ---

export interface ErrorDetail {
  code: string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}

export interface ErrorResponse {
  error: ErrorDetail;
  request_id: string;
}

export interface FastAPIHttpErrorDetail {
  detail:
    | string
    | { error: ErrorDetail }
    | Array<{ loc: Array<string | number>; msg: string; type: string }>;
}

// --- Health Checks (backend/app/main.py) ---

export interface HealthLiveResponse {
  status: 'alive' | string;
  service: string;
}

export interface HealthReadyResponse {
  status: 'ready' | 'not_ready' | string;
  database: 'connected' | 'disconnected' | string;
  error?: string;
}

// --- Public Clinics (backend/app/api/v1/public_clinics.py & schemas/common.py) ---

export interface ClinicPublicResponse {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  contact_email: string;
  contact_phone: string;
  address?: string | null;
}

export interface DoctorPublicResponse {
  id: string;
  public_id: string;
  name: string;
  specialization: string;
  bio?: string | null;
  languages: string;
}

export interface ServicePublicResponse {
  id: string;
  public_id: string;
  name: string;
  description?: string | null;
  duration_minutes: number;
  price_minor: number;
  currency: string;
}

// --- Booking Sessions (backend/app/api/v1/booking_sessions.py & session_service.py) ---

export type BookingSessionState =
  | 'DRAFT'
  | 'CONSENTED'
  | 'OPTIONS_PRESENTED'
  | 'HELD'
  | 'IDENTITY_VERIFIED'
  | 'PAYMENT_PENDING'
  | 'PAID_UNCONFIRMED'
  | 'BACKEND_CONFIRMING'
  | 'CONFIRMED'
  | 'HOLD_EXPIRED'
  | 'RECOVERY_REQUIRED'
  | 'STAFF_REVIEW_REQUIRED'
  | 'CANCELLED';

export interface BookingSessionCreateRequest {
  clinic_slug: string;
  channel?: string;
}

export interface BookingSessionResponse {
  id: string;
  public_id: string;
  clinic_id: string;
  state: BookingSessionState;
  channel: string;
  patient_mobile?: string | null;
  patient_name?: string | null;
  is_consent_given: boolean;
  is_identity_verified: boolean;
  current_reservation_id?: string | null;
  current_payment_id?: string | null;
  created_at: string;
  expires_at: string;
}

export interface ConsentRequest {
  consent_type?: string;
}

export interface ConsentResponse {
  status: 'consented' | string;
  session_state: BookingSessionState;
}

// --- AI Intent & Messages (backend/app/services/ai/intent_interpreter.py) ---

export interface DatePreference {
  type: string; // "exact_date" | "relative_day" | "any"
  value: string;
}

export interface TimeWindow {
  start_local?: string | null;
  end_local?: string | null;
}

export interface StructuredIntent {
  action: string;
  service_query?: string | null;
  doctor_query?: string | null;
  date_preference?: DatePreference | null;
  time_window?: TimeWindow | null;
  maximum_fee_minor?: number | null;
  currency: string;
  accessibility_requirements: string[];
  allow_doctor_change: boolean;
  allow_automatic_reschedule: boolean;
  clarification_required: boolean;
  clarification_prompt?: string | null;
}

export interface MessageRequest {
  message: string;
  lang?: string;
}

export interface MessageResponse {
  reply: string;
  session_state: BookingSessionState;
  safety_interrupted?: boolean;
  requires_consent?: boolean;
  intent?: StructuredIntent;
}

// --- Holds (backend/app/api/v1/booking_sessions.py & tool_registry.py) ---

export interface HoldCreateRequest {
  slot_token: string;
}

export interface HoldResponse {
  hold_id: string;
  status: string;
  expires_at: string;
  start_time: string;
  end_time: string;
  fee_minor: number;
  currency: string;
}

export interface HoldReleaseResponse {
  released: boolean;
  hold_id: string;
}

// --- Availability & FlexMap (backend/app/api/v1/availability.py & flexmap.py) ---

export interface SlotItem {
  slot_token: string;
  doctor_id: string;
  doctor_name: string;
  doctor_public_id: string;
  service_id: string;
  service_name: string;
  start_time: string;
  end_time: string;
  timezone: string;
  fee_minor: number;
  currency: string;
}

export interface AvailabilitySearchRequest {
  service_id: string;
  date: string; // YYYY-MM-DD
  doctor_id?: string | null;
}

export interface AvailabilitySearchResponse {
  slots_count: number;
  slots: SlotItem[];
}

export interface AlternativesSearchRequest {
  service_id: string;
  date: string; // YYYY-MM-DD
  doctor_id?: string | null;
  preferred_time_window?: string | null;
  max_budget_minor?: number | null;
  accessibility_requirements?: string[] | null;
}

export interface FlexMapAlternative {
  type: 'alternative_doctor' | 'alternative_date' | string;
  original_preference: string;
  proposed_change: string;
  matching_slot: SlotItem;
  fee_difference_minor: number;
  approval_required: boolean;
  approval_token: string;
  proposed_version: number;
}

export interface AlternativesSearchResponse {
  alternatives_count: number;
  alternatives: FlexMapAlternative[];
}

// --- OTP Verification (backend/app/api/v1/otp.py & otp_service.py) ---

export interface OtpSendRequest {
  mobile: string;
  name?: string;
}

export interface OtpSendResponse {
  message: string;
  destination: string;
  expires_in_seconds: number;
  resend_cooldown_seconds: number;
  _debug_demo_otp?: string;
}

export interface OtpVerifyRequest {
  code: string;
}

export interface OtpVerifyResponse {
  verified: boolean;
  session_state: BookingSessionState;
}

// --- Payments (backend/app/api/v1/payments.py & payment_service.py) ---

export interface PaymentOrderResponse {
  order_id: string;
  amount_minor: number;
  currency: string;
  key_id: string;
  receipt: string;
  expires_at: string;
}

export interface PaymentStatusResponse {
  payment_id?: string;
  status: 'NO_PAYMENT_INITIATED' | 'CREATED' | 'PENDING' | 'AUTHORISED' | 'CAPTURED' | 'FAILED' | 'UNKNOWN' | string;
  amount_minor?: number;
  currency?: string;
  session_state: BookingSessionState;
}

export interface CheckoutVerificationRequest {
  session_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface CheckoutVerificationResponse {
  status: 'confirmed' | string;
  appointment_public_id: string;
  start_time: string;
  end_time: string;
  external_booking_id?: string | null;
}

// --- Appointments & Recovery (backend/app/api/v1/appointments.py & policy_service.py) ---

export interface AppointmentDetailResponse {
  public_id: string;
  status: 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW' | string;
  doctor_name: string;
  service_name: string;
  start_time: string;
  end_time: string;
  fee_minor: number;
  currency: string;
  external_calendar_id?: string | null;
  external_reference?: string | null;
}

export interface RescheduleQuoteRequest {
  new_slot_token: string;
}

export interface RescheduleQuoteResponse {
  appointment_public_id: string;
  current_start: string;
  new_start: string;
  new_end: string;
  fee_difference_minor: number;
  currency: string;
}

export interface RescheduleExecuteRequest {
  new_slot_token: string;
}

export interface RescheduleExecuteResponse {
  status: string;
  public_id: string;
  new_start_time: string;
  new_end_time: string;
}

export interface CancellationQuoteResponse {
  appointment_public_id: string;
  original_fee_minor: number;
  refund_amount_minor: number;
  currency: string;
  eligible_for_refund: boolean;
  explanation: string;
}

export interface CancellationExecuteRequest {
  reason?: string;
}

export interface CancellationExecuteResponse {
  status: 'cancelled' | 'already_cancelled' | string;
  appointment_public_id: string;
  refund_amount_minor?: number;
  refund_status?: string;
}

export interface AppointmentHistoryEvent {
  event_type: string;
  details?: string | null;
  created_at: string;
}

export interface RecoveryOfferResponse {
  offer_id: string;
  alternative_doctor_id: string;
  proposed_start_time: string;
  proposed_end_time: string;
  status: string;
  expires_at: string;
}

export interface RecoveryOfferAcceptResponse {
  status: 'accepted' | string;
  public_id: string;
  new_start_time: string;
  new_end_time: string;
}

export interface AppointmentHandoffRequest {
  reason?: string;
}

export interface HandoffResponse {
  handoff_initiated: boolean;
  task_id: string;
}

// --- Staff Auth (backend/app/api/v1/auth.py) ---

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: 'bearer' | string;
  expires_in_seconds: number;
  staff_id: string;
  email: string;
  memberships: Record<string, string>;
}

export interface StaffProfile {
  staff_id: string;
  email: string;
  memberships: Record<string, string>;
}

export interface LogoutResponse {
  message: string;
}

// --- Clinic Admin (backend/app/api/v1/admin/dashboard.py) ---

export interface AdminDashboardResponse {
  clinic_id: string;
  total_appointments: number;
  active_holds: number;
  open_review_tasks: number;
  total_revenue_minor: number;
  currency: string;
}

export interface StaffReviewTaskResponse {
  id: string;
  task_type: string;
  appointment_id?: string | null;
  session_id?: string | null;
  reason: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | string;
  resolution_notes?: string | null;
  created_at: string;
}

export interface ResolveTaskRequest {
  resolution_notes: string;
}

export interface ResolveTaskResponse {
  status: 'resolved' | string;
  task_id: string;
}

export interface DoctorUnavailabilityRequest {
  start_datetime: string;
  end_datetime: string;
  reason?: string;
}

export interface DoctorUnavailabilityResponse {
  doctor_id: string;
  impacted_count: number;
  offers_generated_count: number;
}

export interface AuditEventResponse {
  id: string;
  actor_type: string;
  actor_id: string;
  event_type: string;
  details?: string | null;
  created_at: string;
}

export interface ConnectorTestResponse {
  connector_id: string;
  status: 'healthy' | 'unreachable' | string;
}

// --- Demo Simulator (backend/app/api/v1/demo/simulator.py) ---

export interface SimulateScenarioRequest {
  scenario: 'doctor_unavailable' | 'duplicate_payment' | 'late_payment' | string;
  clinic_id?: string;
  doctor_id?: string;
  details?: Record<string, unknown>;
}

export interface SimulateScenarioResponse {
  scenario: string;
  result?: DoctorUnavailabilityResponse;
  message?: string;
  existing_provider_order_id?: string;
}

export interface DemoResetResponse {
  status: 'reset_successful' | string;
  message: string;
}
