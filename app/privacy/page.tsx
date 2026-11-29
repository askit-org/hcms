import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Notice — HCMS',
  description: 'How HCMS processes clinic and patient data.',
};

/*
 * TEMPLATE NOTICE — review with legal counsel before publishing. Replace the bracketed values and
 * confirm hosting region, sub-processors and retention periods match your deployment.
 */

const sectionStyle = { marginBottom: 24 } as const;
const h2Style = { fontSize: '1.1rem', margin: '0 0 8px 0' } as const;

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '40px 16px 64px', lineHeight: 1.6, color: 'var(--text-primary)' }}>
      <p style={{ margin: '0 0 8px 0' }}>
        <Link href="/login" style={{ color: 'var(--accent)', textDecoration: 'none' }}>← Back to sign in</Link>
      </p>
      <h1 style={{ fontSize: '1.6rem', margin: '0 0 4px 0' }}>Privacy Notice</h1>
      <p style={{ color: 'var(--text-secondary)', margin: '0 0 28px 0' }}>Last updated: [date]</p>

      <section style={sectionStyle}>
        <h2 style={h2Style}>Who we are and our role</h2>
        <p>
          HCMS is a clinic and hospital management service operated by [ASKIT Studio, legal entity name, address].
          Each clinic using HCMS decides what patient information it records and why — the clinic is the
          <strong> data controller / data fiduciary</strong>. HCMS processes that information only on the clinic&apos;s
          instructions, as a <strong>data processor</strong>. Patients should contact their clinic first about their records.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>What we process</h2>
        <ul>
          <li><strong>Clinic accounts:</strong> name, email, phone, registration number, clinic details, staff roles.</li>
          <li><strong>Patient records entered by the clinic:</strong> identity and contact details, ABHA number (optional), visits, vitals, diagnoses, prescriptions, inpatient (IPD) records, bills and payments.</li>
          <li><strong>Security records:</strong> sign-in events and an audit log of who viewed or changed patient data.</li>
          <li><strong>Payments for the HCMS subscription</strong> are handled by Razorpay; we never see full card details.</li>
        </ul>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>How the data is protected</h2>
        <ul>
          <li>Encrypted connections (HTTPS/HSTS) and a verified, encrypted database connection.</li>
          <li>Each clinic&apos;s data is isolated; staff only see what their role permits.</li>
          <li>Optional two-factor sign-in, account lockout after repeated failed attempts, automatic sign-out after inactivity.</li>
          <li>An append-only access log the clinic&apos;s administrator can review.</li>
          <li>Platform support can only access a clinic&apos;s data in a time-limited, logged support session.</li>
        </ul>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>Voice dictation</h2>
        <p>
          The optional voice-input button uses your browser&apos;s built-in speech recognition. Depending on the browser,
          audio may be sent to the browser vendor (for example Google or Apple) to be converted to text. Do not use
          dictation if your clinic&apos;s policy does not allow this.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>Sub-processors and location</h2>
        <p>[Hosting provider, database provider and region], [email provider], Razorpay (subscription payments), [secrets manager].</p>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>Retention</h2>
        <p>
          Patient records are kept for as long as the clinic keeps its account, or as required by applicable medical
          record retention rules. Deleted patients can be restored by the clinic until they are permanently erased.
          Security audit records are kept for at least 6 years.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>Your rights</h2>
        <p>
          Depending on where you live (for example India&apos;s Digital Personal Data Protection Act, 2023, or the EU GDPR) you
          may have the right to access, correct, export or erase your personal data, and to withdraw consent. Clinics can
          export a patient&apos;s complete record and permanently erase a patient&apos;s identifying data from within HCMS.
          Contact your clinic, or our grievance officer at [email].
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 style={h2Style}>Cookies</h2>
        <p>HCMS uses one strictly necessary, HttpOnly sign-in cookie. No advertising or analytics cookies are used.</p>
      </section>

      <section>
        <h2 style={h2Style}>Data breaches</h2>
        <p>If a breach affects personal data, we will notify the affected clinics without undue delay so they can meet their own notification duties.</p>
      </section>
    </main>
  );
}
