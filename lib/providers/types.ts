// lib/providers/types.ts
// This file defines the SINGLE DataProvider interface that both the
// local (IndexedDB) provider and the HTTP API provider must satisfy.
// All React Query hooks and Zustand actions call through this interface.

import type { Patient, Visit, Medicine, Template } from '@/lib/db';

// ─── Re-export core domain types ─────────────────────────────────
export type { Patient, Visit, Medicine, Template, PrescribedMedicine } from '@/lib/db';

export interface AppOption {
  id: number | string;
  optionType: string;
  value: string;
  createdAt: string;
}

// ─── Input shapes (what you POST / PUT) ──────────────────────────

export type CreatePatientInput = Omit<Patient, 'id' | 'patientId' | 'createdAt'>;

export type UpdatePatientInput = Partial<CreatePatientInput>;

export type CreateVisitInput = Omit<Visit, 'id' | 'createdAt'>;

export type UpdateVisitInput = Partial<Omit<Visit, 'id' | 'patientId' | 'createdAt'>>;

export type CreateMedicineInput = Omit<Medicine, 'id'>;

export type UpdateMedicineInput = Partial<CreateMedicineInput>;

export type CreateTemplateInput = Omit<Template, 'id' | 'createdAt'>;
export type UpdateTemplateInput = Partial<CreateTemplateInput>;

export type CreateAppOptionInput = Omit<AppOption, 'id' | 'createdAt'>;

export interface IpdBed {
  id: string;
  bedNumber: string;
  label?: string;
}

export interface IpdRoom {
  id: string;
  name: string;
  roomCode?: string;
  type?: string;
  dailyRate?: number;
  beds: IpdBed[];
}

export type ClinicSettings = {
  doctorName: string;
  degree: string;
  clinicName: string;
  address: string;
  phone: string;
  regNo: string;
  city: string;
  consultationFee?: number;
  followUpFee?: number;
  upiId?: string;
  serviceRates?: Record<string, number>;
  customServices?: Array<{ id: string; name: string; defaultPrice: number; category?: string }>;
  ipdRooms?: IpdRoom[];
};

export type AuthLoginInput = { email: string; password?: string };
export type AuthSignupInput = ClinicSettings & { email: string; password?: string };
export type UpdateUserInput = Partial<ClinicSettings> & {
  email?: string;
  password?: string;
  /** Required by the backend whenever `email` or `password` is being changed. */
  currentPassword?: string;
};

export type UserRole = 'SUPER_ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'ASSISTANT' | 'COMPOUNDER';

export type AppModel =
  | 'PATIENTS'
  | 'VISITS'
  | 'MEDICINES'
  | 'TEMPLATES'
  | 'OPTIONS'
  | 'FOLLOWUPS'
  | 'REPORTS'
  | 'SETTINGS'
  | 'STAFF'
  | 'QUEUE'
  | 'BILLING'
  | 'IPD';

export interface ModelPermission {
  model: AppModel;
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface AppRole {
  id: string;
  name: string;
  code: string;
  description?: string;
  isSystemRole?: boolean;
  permissions: ModelPermission[];
}

export interface CreateRoleInput {
  name: string;
  description?: string;
  permissions: ModelPermission[];
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleId?: string;
  roleName?: string;
  roleCode?: string;
  role: UserRole | string;
  isActive: boolean;
  createdAt: string;
}

export interface OnboardStaffInput {
  name: string;
  email: string;
  phone: string;
  roleId?: string;
  role?: UserRole | string;
  password?: string;
}

export interface OrganizationInfoResponse {
  organization: {
    id: string;
    name: string;
    city?: string;
    subscriptionStatus?: string;
    planType?: string;
  };
  rootAdmin: {
    id: string;
    name: string;
    email: string;
    degree?: string;
    regNo?: string;
    role: string;
    createdAt?: string;
  };
  staff: StaffUser[];
  roles?: AppRole[];
}

export type ForgotPasswordInput = { email: string };
export type ForgotPasswordResponse = { success: boolean; message?: string; error?: string };

export type ResetPasswordInput = { token: string; newPassword?: string; password?: string };
export type ResetPasswordResponse = { success: boolean; message?: string; error?: string };

export type AuthResponse = {
  success: boolean;
  token?: string;
  user?: any;
  error?: string;
  message?: string;
  /** Set by /auth/login when the account has two-factor sign-in: call authVerifyMfa next. */
  mfaRequired?: boolean;
  mfaToken?: string;
};

export interface MfaSetupResponse {
  success: boolean;
  secret: string;
  otpauthUrl: string;
}

export interface PhiAccessLogEntry {
  id: string;
  userId: string;
  supportOperatorId: string | null;
  supportOperatorEmail: string | null;
  action: 'READ' | 'CREATE' | 'UPDATE' | 'DELETE' | 'EXPORT' | 'ERASE';
  resource: 'PATIENT' | 'VISIT' | 'IPD' | 'BILLING' | 'QUEUE';
  resourceId: string | null;
  method: string;
  route: string;
  statusCode: number;
  ipAddress: string | null;
  createdAt: string;
}

export interface MfaEnableResponse {
  success: boolean;
  message: string;
  recoveryCodes: string[];
}

export interface UserSubscription {
  planType: 'trial' | 'premium' | 'none';
  subscriptionStatus: 'active' | 'trialing' | 'expired' | 'pending_payment';
  trialStartDate?: string;
  trialEndDate?: string;
  hasSelectedPlan: boolean;
  paidAmount?: number;
  paymentRef?: string;
  activatedAt?: string;
  billingCycle?: 'monthly';
  subscriptionStartDate?: string;
  subscriptionEndDate?: string;
}

// Premium is only activated via the Razorpay verify-payment flow; select-plan never activates it.
export type SelectPlanInput = {
  planType: 'trial' | 'premium';
};

export type VerifyPaymentInput = {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  planType?: string;
};

// Price is decided server-side; the client must never send an amount.
export type RazorpayOrderRequest = {
  planType?: string;
};

export type RazorpayOrderResponse = {
  success: boolean;
  orderId: string;
  amount: number;
  currency: string;
  key: string;
};

export interface SubscriptionResponse {
  success: boolean;
  subscription: UserSubscription;
  user?: any;
  error?: string;
}

// ─── Query / filter shapes ────────────────────────────────────────

export interface PatientListParams {
  search?: string;
  page?: number;
  limit?: number; // backend default 50, max 500
  category?: string; // 'OPD' | 'IPD' | 'Suwarna Pashan' | etc.
  fromDate?: string; // ISO date YYYY-MM-DD
  toDate?: string;   // ISO date YYYY-MM-DD
}

export interface VisitListParams {
  patientId?: string;
  startDate?: string; // ISO date YYYY-MM-DD
  endDate?: string;   // ISO date YYYY-MM-DD
  page?: number;
  limit?: number; // default 100 / max 500; with both dates: default & max 5000
}

export interface MedicineListParams {
  search?: string;
  category?: string;
}

// ─── Response wrappers ────────────────────────────────────────────

/** Pagination metadata returned by paged list endpoints (`{ success, data, meta }`). */
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ListPage<T> {
  data: T[];
  meta: PageMeta;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FollowUpItem {
  visit: Visit;
  patient: Patient | undefined;
}

export interface DashboardStats {
  todayTotal: number;
  todayNew: number;
  todayReturning: number;
  totalPatients: number;
  followUpsToday: number;
  upcomingFollowUps: number;
  activeInpatientsCount?: number;
  activeQueueCount?: number;
  todayIpdAdmissionsCount?: number;
  activeInpatients?: Array<{ admission: IpdAdmission; patient: Patient | undefined }>;
  recentVisits: Array<{ visit: Visit; patient: Patient | undefined }>;
  todayVisits?: Array<{ visit: Visit; patient: Patient | undefined }>;
  todayFollowUpList: FollowUpItem[];
  financialSummary?: {
    todayBilled: number;
    todayCollected: number;
    totalPendingDues: number;
    patientsWithDuesCount: number;
  };
}

// ─── IPD Module Types ─────────────────────────────────────────────

export interface IpdProcedureItem {
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface IpdMedicationItem {
  name: string;
  dose?: string;
  route?: string;
  timing?: string;
  instructions?: string;
}

export interface IpdVitals {
  bp?: string;
  pulse?: string;
  temp?: string;
  spo2?: string;
  respRate?: string;
  sugar?: string;
}

export interface IpdInjectionFluidItem {
  id: string;
  kind: 'INJECTION' | 'IV_FLUID';
  name: string;
  doseOrVolume?: string;
  route?: 'IV' | 'IM' | 'SC' | 'IV_INFUSION';
  frequencyOrRate?: string;
  administeredAt?: string;
  administeredBy?: string;
  notes?: string;
}

export interface IpdDoctorRound {
  id: string;
  time: string;
  roundType?: string;
  doctorName?: string;
  doctorNotes?: string;
  nursingNotes?: string;
  vitals?: IpdVitals;
  medications?: IpdMedicationItem[];
  injectionsAndFluids?: IpdInjectionFluidItem[];
  medicinesAdministered?: string;
  procedures?: IpdProcedureItem[];
  charges?: number;
  dietNotes?: string;
  createdAt?: string;
}

export interface IpdDayLog {
  dayNumber: number;
  date: string;
  doctorNotes?: string;
  nursingNotes?: string;
  vitals?: IpdVitals;
  medications?: IpdMedicationItem[];
  injectionsAndFluids?: IpdInjectionFluidItem[];
  medicinesAdministered?: string;
  procedures?: IpdProcedureItem[];
  dailyCharges: number;
  dietNotes?: string;
  updatedAt?: string;
  rounds?: IpdDoctorRound[];
}

export type IpdPaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'INSURANCE' | 'OTHER';
export type IpdPaymentType = 'ADVANCE' | 'PAYMENT' | 'REFUND';
export type IpdChargeCategory = 'PROCEDURE' | 'LAB' | 'PHARMACY' | 'CONSUMABLE' | 'NURSING' | 'CONSULTATION' | 'OTHER';

export interface IpdPayment {
  id: string;
  type: IpdPaymentType;
  amount: number;
  method: IpdPaymentMethod;
  reference?: string | null;
  note?: string | null;
  receiptNumber: string;
  receivedBy: string;
  receivedByName?: string | null;
  receivedAt: string;
  voidedAt?: string | null;
  voidReason?: string | null;
}

export interface IpdBedSegment {
  bedOrRoom: string;
  dailyRate: number;
  from: string;
  to?: string | null;
  note?: string | null;
  customAmount?: number | null;
  rateOverridden?: boolean;
}

export interface IpdCharge {
  id: string;
  date: string;
  category: IpdChargeCategory;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  createdAt: string;
  voidedAt?: string | null;
  voidReason?: string | null;
}

export interface IpdLedgerLine {
  id: string;
  date: string;
  kind: 'ROOM' | 'SERVICE' | 'CHARGE' | 'LEGACY' | 'PAYMENT' | 'REFUND';
  category: string;
  description: string;
  quantity?: number;
  unitPrice?: number;
  debit: number;
  credit: number;
  refId?: string;
  voided?: boolean;
  voidReason?: string | null;
  dayNumber?: number;
  roundId?: string;
  procedureName?: string;
  procedureIndex?: number;
  isProcedure?: boolean;
  isExtraCharge?: boolean;
  extraChargeId?: string;
}

/** Computed by the server from the admission's stored facts. */
export interface IpdLedger {
  version: number;
  isLegacy: boolean;
  lines: IpdLedgerLine[];
  billableDays: number;
  roomCharges: number;
  serviceCharges: number;
  otherCharges: number;
  grossCharges: number;
  discount: number;
  netCharges: number;
  paid: number;
  refunded: number;
  netPaid: number;
  balanceDue: number;
  refundDue: number;
  asOf: string;
}

export interface IpdAdmission {
  id: string;
  admissionNumber: string;
  organizationId: string;
  userId: string;
  patientId: string;
  patient?: Patient;
  admissionDate: string;
  dischargeDate?: string | null;
  bedOrRoom: string;
  diagnosis: string;
  attendingDoctor?: string | null;
  status: 'ADMITTED' | 'DISCHARGED';
  dayWiseLogs: IpdDayLog[];
  cumulativeCharges: number;
  advancePaid: number;
  discount: number;
  totalPaid: number;
  balanceDue: number;
  dischargeSummary?: string | null;
  dischargeMedications?: string | null;
  dischargeNotes?: string | null;
  ledgerVersion?: number;
  bedHistory?: IpdBedSegment[];
  extraCharges?: IpdCharge[];
  payments?: IpdPayment[];
  discountReason?: string | null;
  billId?: string | null;
  hideBedChargesOnPrint?: boolean;
  ledger?: IpdLedger;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateIpdAdmissionInput {
  patientId: string;
  bedOrRoom: string;
  diagnosis: string;
  attendingDoctor?: string;
  admissionDate?: string;
  dailyRoomRate?: number;
  advancePaid?: number;
  advanceMethod?: IpdPaymentMethod;
  advanceReference?: string;
}

export interface RecordIpdPaymentInput {
  amount: number;
  type?: IpdPaymentType;
  method?: IpdPaymentMethod;
  reference?: string;
  note?: string;
}

export interface AddIpdChargeInput {
  category: IpdChargeCategory;
  description: string;
  quantity?: number;
  unitPrice: number;
  date?: string;
}

export interface TransferIpdBedInput {
  bedOrRoom: string;
  dailyRate?: number;
  transferredAt?: string;
  note?: string;
}

export interface AddIpdDayLogInput {
  date?: string;
  doctorNotes?: string;
  nursingNotes?: string;
  vitals?: IpdVitals;
  medications?: IpdMedicationItem[];
  injectionsAndFluids?: IpdInjectionFluidItem[];
  medicinesAdministered?: string;
  procedures?: Array<{ name: string; quantity?: number; unitPrice?: number; totalPrice?: number }>;
  dailyCharges?: number;
  dietNotes?: string;
  rounds?: IpdDoctorRound[];
}

export interface DischargeIpdInput {
  dischargeDate?: string;
  dischargeSummary?: string;
  dischargeMedications?: string;
  dischargeNotes?: string;
  finalPayment?: number;
  paymentMethod?: IpdPaymentMethod;
  paymentReference?: string;
  refundAmount?: number;
  refundMethod?: IpdPaymentMethod;
  refundReference?: string;
}

// ─── Billing Module Types ─────────────────────────────────────────

export interface BillItem {
  id?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface BillPayment {
  id?: string;
  amount: number;
  paymentMethod: 'CASH' | 'UPI';
  notes?: string;
  paidAt: string;
}

export interface Bill {
  id: string;
  billNumber: string;
  organizationId: string;
  userId: string;
  patientId: string;
  visitId?: string;
  date: string;
  consultationFee: number;
  subtotal: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID';
  paymentMethod: 'CASH' | 'UPI';
  notes?: string;
  items: BillItem[];
  payments: BillPayment[];
  createdAt: string;
  updatedAt?: string;
}

export interface CreateBillItemInput {
  name: string;
  quantity?: number;
  unitPrice: number;
}

export interface CreateBillInput {
  patientId: string;
  visitId?: string;
  consultationFee?: number;
  discount?: number;
  paidAmount?: number;
  paymentMethod?: 'CASH' | 'UPI';
  notes?: string;
  items?: CreateBillItemInput[];
}

export interface RecordPaymentInput {
  amount: number;
  paymentMethod?: 'CASH' | 'UPI';
  notes?: string;
}

export interface PendingDueVisit {
  id: string;
  billNumber: string;
  visitId?: string;
  date: string;
  visitDate: string;
  treatment?: string;
  chiefComplaints?: string;
  consultationFee: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: 'PARTIAL' | 'UNPAID';
  paymentMethod: 'CASH' | 'UPI';
  items: BillItem[];
}

export interface PatientPendingDues {
  patientId: string;
  patientName: string;
  mobile: string;
  gender?: string;
  age?: number | string;
  totalPendingAmount: number;
  bills: PendingDueVisit[];
}

export interface PendingDuesResponse {
  summary: {
    totalDuesToCollect: number;
    totalPatientsWithDues: number;
    totalUnpaidVisits: number;
  };
  patients: PatientPendingDues[];
}

// ─── OPD Queue ────────────────────────────────────────────────────

export type QueueStatus = 'NOW_SERVING' | 'NEXT_IN_LINE' | 'WAITING' | 'IN_SESSION' | 'COMPLETED' | 'SKIPPED';

/** Queue item as returned by the backend (see app/(opd)/appointments for the full UI shape). */
export interface QueueEntry {
  id: string;
  tokenNo: number;
  patientId: string;
  patientName?: string | null;
  age?: number | null;
  gender?: string | null;
  mobile?: string | null;
  reason?: string | null;
  category?: string;
  priority?: string;
  queuedAt?: string;
  status: QueueStatus;
  estimatedTurn?: string;
  inRoomSince?: string;
  [key: string]: unknown;
}

export interface EnqueueInput {
  patientId: string;
  reason?: string;
  category?: string;
  priority?: 'NORMAL' | 'HIGH' | 'EMERGENCY';
  vitals?: { bp?: string; pulse?: string; temp?: string; spo2?: string };
  chamberNo?: string;
}

export interface UpdateQueueStatusInput {
  id: string;
  status: QueueStatus;
  inRoomSince?: string;
}

// ─── Platform operator (AMAN) ─────────────────────────────────────

/** Global platform role. Only the platform operator has one; clinic users have `null`. */
export type PlatformRole = 'AMAN';

/** Subscription as formatted by the backend for platform tooling (dates may be null). */
export interface PlatformSubscription {
  planType: 'trial' | 'premium' | 'none';
  subscriptionStatus: 'active' | 'trialing' | 'expired' | 'pending_payment';
  hasSelectedPlan: boolean;
  billingCycle?: 'monthly';
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  trialStartDate?: string;
  trialEndDate?: string;
  paidAmount?: number;
  paymentRef?: string;
  activatedAt?: string;
  customMaxDoctors?: number | null;
  customMaxStaff?: number | null;
  featureFlags?: Record<string, any>;
  internalNotes?: string | null;
}

export interface PlatformStats {
  organizations: number;
  users: number;
  patients: number;
  visits: number;
  paidTransactions: number;
  revenue: number;
}

export interface PlatformListParams {
  search?: string;
  page?: number;
  limit?: number; // backend max 100
}

export type PlatformPageMeta = PageMeta;
export type PlatformPage<T> = ListPage<T>;

export interface PlatformOrganizationOwner {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean | null;
  isVerifiedDoctor?: boolean | null;
}

export interface PlatformOrganization {
  id: string;
  name: string;
  city?: string | null;
  phone?: string | null;
  createdAt: string;
  owner: PlatformOrganizationOwner;
  userCount: number;
  patientCount: number;
  subscription: PlatformSubscription | null;
}

export interface PlatformOrganizationUser {
  id: string;
  name: string | null;
  email: string;
  phone?: string | null;
  degree?: string | null;
  regNo?: string | null;
  roleName: string | null;
  roleCode: string | null;
  isOwner: boolean;
  isActive: boolean;
  isVerifiedDoctor?: boolean;
  verificationStatus?: string;
  createdAt: string;
}

export interface PlatformTransaction {
  id: string;
  organizationId?: string | null;
  organizationName?: string | null;
  amount: number;
  currency: string;
  status: string;
  planType?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string;
}

export interface PlatformOrganizationDetail {
  id: string;
  name: string;
  city?: string | null;
  address?: string | null;
  phone?: string | null;
  ownerId: string;
  createdAt: string;
  patientCount: number;
  visitCount: number;
  subscription: PlatformSubscription | null;
  users: PlatformOrganizationUser[];
  transactions: PlatformTransaction[];
}

export type AdminSubscriptionAction = 'activate' | 'extend' | 'disable';

export interface AdminUpdateSubscriptionInput {
  action: AdminSubscriptionAction;
  planType?: 'trial' | 'premium'; // activate (and optionally extend)
  days?: number; // 1..3650
  customMaxDoctors?: number;
  customMaxStaff?: number;
  featureFlags?: Record<string, any>;
  internalNotes?: string;
  recordPayment?: {
    amount: number;
    paymentMode?: string;
    note?: string;
  };
  reason?: string;
}

export interface AdminUpdateSubscriptionResponse {
  success: boolean;
  message?: string;
  data: PlatformSubscription;
}

export interface ImpersonateUserInput {
  userId: string;
  reason: string;
}

export interface ImpersonateResponse {
  success: boolean;
  message: string;
  data: {
    token: string;
    user: import('../hooks/useAuth').AuthUser;
  };
}

export interface PlatformOnboardingMilestone {
  key: string;
  label: string;
  description: string;
  isCompleted: boolean;
}

export interface PlatformOnboardingResponse {
  success: boolean;
  data: {
    orgId: string;
    orgName: string;
    createdAt: string;
    progressPercent: number;
    completedCount: number;
    totalMilestones: number;
    isFullyOnboarded: boolean;
    milestones: PlatformOnboardingMilestone[];
  };
}

export interface PlatformAuditLogEntry {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetOrgId?: string | null;
  targetUserId?: string | null;
  reason?: string | null;
  metadata: Record<string, any>;
  ipAddress?: string | null;
  createdAt: string;
}

export interface PlatformAuditQuery {
  page?: number;
  limit?: number;
  action?: string;
  targetOrgId?: string;
  targetUserId?: string;
  search?: string;
}

export interface PlatformAuditResponse {
  success: boolean;
  data: PlatformAuditLogEntry[];
  meta: { page: number; limit: number; total: number };
}

export interface PlatformAuditMonth {
  month: string;
  recordCount: number;
  estimatedSizeBytes: number;
}

export interface ExportMonthlyAuditInput {
  month: string;
  format?: 'json' | 'csv';
  pruneAfterDownload?: boolean;
  confirmationCode?: string;
}

export interface ExportMonthlyAuditResponse {
  success: boolean;
  month: string;
  recordCount: number;
  sha256Checksum: string;
  prunedFromDatabase: boolean;
  prunedCount: number;
  filename: string;
  contentType: string;
  data: string;
}

export interface PlatformLivePulseData {
  activeClinicsToday: number;
  activeDoctorsToday: number;
  visitsToday: number;
  queueWaitingNow: number;
  queueInRoomNow: number;
  queueCompletedToday: number;
  unresolvedIncidents: number;
  timestamp: string;
}

export interface PlatformLiveActivityEvent {
  id: string;
  type: 'visit' | 'queue' | 'staff' | 'clinic' | 'payment';
  title: string;
  description: string;
  badgeColor: string;
  createdAt: string;
}

export interface IncidentAlertItem {
  id: string;
  service: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  title: string;
  details?: Record<string, any>;
  organizationId?: string | null;
  org_name?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
}

export interface IncidentQuery {
  page?: number;
  limit?: number;
  status?: 'all' | 'unresolved' | 'resolved';
  severity?: 'info' | 'warning' | 'error' | 'critical';
  service?: string;
}

export interface IncidentListResponse {
  success: boolean;
  summary: {
    totalAll?: number;
    totalUnresolved: number;
    critical: number;
    error: number;
    warning: number;
  };
  data: IncidentAlertItem[];
  meta: { page: number; limit: number; total: number };
}

export interface ResolveIncidentInput {
  resolutionNote?: string;
}

export interface CreateTestIncidentInput {
  service?: string;
  severity?: string;
  title?: string;
  details?: Record<string, any>;
}

export interface SaaSAnalyticsData {
  mrr: number;
  arr: number;
  totalRevenue: number;
  arpu: number;
  totalOrgs: number;
  activePaidClinics: number;
  trialClinics: number;
  expiredClinics: number;
  noPlanClinics: number;
  planDistribution: Array<{ name: string; count: number; color: string }>;
  monthlyRevenueTrend: Array<{ month: string; revenue: number; count: number }>;
  growthCohort: {
    newClinicsThisMonth: number;
    newClinicsLastMonth: number;
    growthRatePct: number;
  };
}

export interface SystemAnnouncement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'critical' | 'maintenance';
  targetRole: string | null;
  targetOrgId: string | null;
  startsAt: string;
  expiresAt: string | null;
  isActive: boolean;
  isDismissible: boolean;
  createdBy: string;
  createdAt: string;
}

export interface CreateAnnouncementInput {
  title: string;
  message: string;
  type?: 'info' | 'warning' | 'critical' | 'maintenance';
  targetRole?: string | null;
  targetOrgId?: string | null;
  startsAt?: string;
  expiresAt?: string | null;
  isActive?: boolean;
  isDismissible?: boolean;
}

export interface UpdateAnnouncementInput {
  title?: string;
  message?: string;
  type?: 'info' | 'warning' | 'critical' | 'maintenance';
  targetRole?: string | null;
  targetOrgId?: string | null;
  startsAt?: string;
  expiresAt?: string | null;
  isActive?: boolean;
  isDismissible?: boolean;
}



// ─── THE DATA PROVIDER INTERFACE ─────────────────────────────────
// Both local.ts and api.ts implement this contract.
// Switching between them only requires changing the factory in index.ts.

export interface DataProvider {
  // ── Auth, Organization & Staff ─────────────────────────────────
  authLogin(input: AuthLoginInput): Promise<AuthResponse>;
  authSignup(input: AuthSignupInput): Promise<AuthResponse>;
  authVerifyMfa(input: { mfaToken: string; code: string }): Promise<AuthResponse>;
  mfaSetup(): Promise<MfaSetupResponse>;
  mfaEnable(input: { code: string }): Promise<MfaEnableResponse>;
  mfaDisable(input: { currentPassword: string; code: string }): Promise<{ success: boolean; message: string }>;
  exportPatientData(patientId: string): Promise<Record<string, unknown>>;
  erasePatient(patientId: string): Promise<{ success: boolean; message: string }>;
  listPhiAccess(params: { page?: number; limit?: number; resource?: string; userId?: string }): Promise<{
    data: PhiAccessLogEntry[];
    meta: { page: number; limit: number; total: number };
  }>;
  updateUser(input: UpdateUserInput): Promise<AuthResponse>;
  forgotPassword(input: ForgotPasswordInput): Promise<ForgotPasswordResponse>;
  resetPassword(input: ResetPasswordInput): Promise<ResetPasswordResponse>;
  getSubscriptionStatus(): Promise<UserSubscription>;
  selectPlan(input: SelectPlanInput): Promise<SubscriptionResponse>;
  createRazorpayOrder(input: RazorpayOrderRequest): Promise<RazorpayOrderResponse>;
  verifyPayment(input: VerifyPaymentInput): Promise<SubscriptionResponse>;
  getOrganizationInfo(): Promise<OrganizationInfoResponse>;
  onboardStaff(input: OnboardStaffInput): Promise<StaffUser>;
  toggleStaffStatus(staffId: string, isActive: boolean): Promise<StaffUser>;
  deleteStaff(staffId: string): Promise<void>;
  listRoles(): Promise<AppRole[]>;
  createRole(input: CreateRoleInput): Promise<AppRole>;
  deleteRole(roleId: string): Promise<void>;

  // ── Patients ───────────────────────────────────────────────────
  listPatients(params?: PatientListParams): Promise<ListPage<Patient>>;
  getPatient(patientId: string): Promise<Patient | undefined>;
  createPatient(input: CreatePatientInput): Promise<Patient>;
  updatePatient(patientId: string, input: UpdatePatientInput): Promise<Patient>;
  /** Soft delete: the patient and their visits are hidden but can be restored. */
  deletePatient(patientId: string): Promise<void>;
  listDeletedPatients(params?: { page?: number; limit?: number }): Promise<ListPage<Patient>>;
  restorePatient(patientId: string): Promise<Patient>;
  generatePatientId(): Promise<string>;

  // ── Visits ─────────────────────────────────────────────────────
  listVisits(params?: VisitListParams): Promise<ListPage<Visit>>;
  getVisit(visitId: string | number): Promise<Visit | undefined>;
  getPatientVisits(patientId: string): Promise<Visit[]>;
  createVisit(input: CreateVisitInput): Promise<Visit>;
  updateVisit(visitId: string | number, input: UpdateVisitInput): Promise<Visit>;
  deleteVisit(visitId: string | number): Promise<void>;
  getTodayVisits(): Promise<Visit[]>;
  getTodayFollowUps(): Promise<FollowUpItem[]>;
  getUpcomingFollowUps(days?: number): Promise<FollowUpItem[]>;
  markFollowUpAttended(visitId: string | number): Promise<Visit>;
  updateFollowUpStatus(visitId: string | number, status: 'ATTENDED' | 'NOT_ATTENDED' | 'RESCHEDULED', newDate?: string): Promise<Visit>;

  // ── Medicines ──────────────────────────────────────────────────
  listMedicines(params?: MedicineListParams): Promise<Medicine[]>;
  createMedicine(input: CreateMedicineInput): Promise<Medicine>;
  bulkCreateMedicines(inputs: CreateMedicineInput[]): Promise<Medicine[]>;
  updateMedicine(id: number, input: UpdateMedicineInput): Promise<Medicine>;
  deleteMedicine(id: number): Promise<void>;
  seedMedicines(): Promise<void>;

  // ── Templates ──────────────────────────────────────────────────
  listTemplates(): Promise<Template[]>;
  createTemplate(input: CreateTemplateInput): Promise<Template>;
  updateTemplate(id: number, input: UpdateTemplateInput): Promise<Template>;
  deleteTemplate(id: number): Promise<void>;

  // ── Settings ───────────────────────────────────────────────────
  getSettings(): Promise<ClinicSettings>;
  updateSettings(settings: Partial<ClinicSettings>): Promise<ClinicSettings>;

  // ── Dashboard ──────────────────────────────────────────────────
  getDashboardStats(): Promise<DashboardStats>;

  // ── App Options ────────────────────────────────────────────────
  listOptions(type?: string): Promise<AppOption[]>;
  createOption(input: CreateAppOptionInput): Promise<AppOption>;
  deleteOption(id: number | string): Promise<void>;

  // ── OPD Queue ──────────────────────────────────────────────────
  getQueue(): Promise<QueueEntry[]>;
  enqueue(input: EnqueueInput): Promise<unknown>;
  callNextInQueue(): Promise<unknown>;
  updateQueueStatus(input: UpdateQueueStatusInput): Promise<unknown>;
  removeFromQueue(id: string): Promise<void>;
  /** Saves the order of today's WAITING items; returns the queue in the new order. */
  reorderQueue(orderedIds: string[], chamberNo?: string): Promise<QueueEntry[]>;

  // ── Billing ─────────────────────────────────────────────────────
  createBill(input: CreateBillInput): Promise<Bill>;
  updateBill(id: string, input: Partial<CreateBillInput>): Promise<Bill>;
  getBillForVisit(visitId: string): Promise<Bill | null>;
  getBillById(id: string): Promise<Bill>;
  getPendingDues(): Promise<PendingDuesResponse>;
  recordBillPayment(billId: string, input: RecordPaymentInput): Promise<Bill>;

  // ── IPD (Inpatient Department) ──────────────────────────────────
  createIpdAdmission(input: CreateIpdAdmissionInput): Promise<IpdAdmission>;
  listIpdAdmissions(params?: { status?: string; patientId?: string; search?: string }): Promise<IpdAdmission[]>;
  getIpdAdmission(id: string): Promise<IpdAdmission>;
  addIpdDayLog(id: string, input: AddIpdDayLogInput): Promise<IpdAdmission>;
  updateIpdDayLog(id: string, dayNumber: number, input: AddIpdDayLogInput): Promise<IpdAdmission>;
  deleteIpdDayLog(id: string, dayNumber: number): Promise<IpdAdmission>;
  transferIpdBed(id: string, input: TransferIpdBedInput): Promise<IpdAdmission>;
  recordIpdPayment(id: string, input: RecordIpdPaymentInput): Promise<IpdAdmission>;
  voidIpdPayment(id: string, paymentId: string, reason: string): Promise<IpdAdmission>;
  addIpdCharge(id: string, input: AddIpdChargeInput): Promise<IpdAdmission>;
  voidIpdCharge(id: string, chargeId: string, reason: string): Promise<IpdAdmission>;
  applyIpdDiscount(id: string, amount: number, reason?: string): Promise<IpdAdmission>;
  updateIpdBedCharge(id: string, input: { dailyRate: number; customAmount?: number | null; segmentIndex?: number }): Promise<IpdAdmission>;
  updateIpdPrintOptions(id: string, input: { hideBedChargesOnPrint: boolean }): Promise<IpdAdmission>;
  dischargeIpd(id: string, input: DischargeIpdInput): Promise<IpdAdmission>;
  deleteIpdAdmission(id: string): Promise<void>;

  // ── Platform operator (AMAN only; backend returns 403 otherwise) ──
  getPlatformStats(): Promise<PlatformStats>;
  listPlatformOrganizations(params?: PlatformListParams): Promise<PlatformPage<PlatformOrganization>>;
  getPlatformOrganization(orgId: string): Promise<PlatformOrganizationDetail>;
  updatePlatformOrganizationSubscription(orgId: string, input: AdminUpdateSubscriptionInput): Promise<AdminUpdateSubscriptionResponse>;
  updatePlatformUserStatus(userId: string, isActive: boolean): Promise<void>;
  listPlatformTransactions(params?: PlatformListParams): Promise<PlatformPage<PlatformTransaction>>;
  impersonateUser(input: ImpersonateUserInput): Promise<ImpersonateResponse>;
  getPlatformOrganizationOnboarding(orgId: string): Promise<PlatformOnboardingResponse>;
  verifyPlatformDoctor(userId: string, input: { isVerified: boolean; verificationNotes?: string }): Promise<any>;
  listPlatformAuditLogs(params?: PlatformAuditQuery): Promise<PlatformAuditResponse>;
  getPlatformAuditMonths(): Promise<PlatformAuditMonth[]>;
  exportMonthlyAudit(input: ExportMonthlyAuditInput): Promise<ExportMonthlyAuditResponse>;
  getPlatformLivePulse(): Promise<PlatformLivePulseData>;
  getPlatformLiveActivity(): Promise<PlatformLiveActivityEvent[]>;
  listPlatformIncidents(params?: IncidentQuery): Promise<IncidentListResponse>;
  resolvePlatformIncident(id: string, input?: ResolveIncidentInput): Promise<IncidentAlertItem>;
  createTestPlatformIncident(input?: CreateTestIncidentInput): Promise<IncidentAlertItem>;
  getPlatformAnalytics(): Promise<SaaSAnalyticsData>;
  listPlatformAnnouncements(): Promise<SystemAnnouncement[]>;
  createPlatformAnnouncement(input: CreateAnnouncementInput): Promise<SystemAnnouncement>;
  updatePlatformAnnouncement(id: string, input: UpdateAnnouncementInput): Promise<SystemAnnouncement>;
  deletePlatformAnnouncement(id: string): Promise<void>;
  getActiveAnnouncements(): Promise<SystemAnnouncement[]>;
  exportPlatformOrganizationData(orgId: string): Promise<{ filename: string; sha256Checksum: string; contentType: string; data: string }>;
  purgePlatformOrganizationTestData(orgId: string, confirmationCode: string): Promise<{ success: boolean; message: string; purged: { visits: number; patients: number; queues: number } }>;
}

