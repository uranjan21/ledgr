import { Link } from 'react-router-dom';
import { Shield, ArrowLeft } from 'lucide-react';

export function PrivacyPage() {
  const year = new Date().getFullYear();
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-serif font-bold">L</span>
            </div>
            <span className="font-bold text-foreground">Ledgr</span>
          </div>
          <Link to="/login" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-10">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-foreground">Privacy Policy</h1>
            <p className="text-sm text-muted-foreground">Last updated: {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        </div>

        <div className="prose prose-sm max-w-none text-foreground space-y-8">
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">1. Introduction</h2>
            <p className="text-muted-foreground leading-relaxed">
              Ledgr Technologies Pvt. Ltd. ("Ledgr", "we", "our", or "us") operates the Ledgr practice management platform accessible at ledgr.io and its subdomains (the "Service"). This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our Service. We are committed to protecting the privacy of Chartered Accountants, their firm staff, and the clients whose data is managed through Ledgr.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">2. Information We Collect</h2>
            <h3 className="text-base font-semibold">2.1 Information you provide</h3>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>Account registration data: name, email, firm name, ICAI membership number</li>
              <li>Client information: PAN, GSTIN, CIN, contact details, financial documents</li>
              <li>Documents uploaded for AI analysis (PDFs, spreadsheets, images)</li>
              <li>Communications through the support ticket system</li>
            </ul>
            <h3 className="text-base font-semibold">2.2 Information collected automatically</h3>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>Usage logs and access timestamps</li>
              <li>Browser type, operating system, and IP address</li>
              <li>Feature usage patterns for product improvement</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">3. How We Use Your Information</h2>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>To provide, maintain, and improve the Ledgr Service</li>
              <li>To process AI document analysis via Anthropic's Claude API</li>
              <li>To generate compliance deadlines and practice management workflows</li>
              <li>To send product updates and security alerts (opt-out available)</li>
              <li>To respond to support requests and resolve disputes</li>
              <li>To comply with applicable Indian law including the IT Act, 2000 and DPDP Act, 2023</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">4. Data Security</h2>
            <p className="text-muted-foreground leading-relaxed">
              We implement industry-standard security measures including bcrypt password hashing, JWT-based authentication with firm-level row isolation, TLS 1.3 encryption in transit, and AES-256 encryption at rest via Supabase. Client data is scoped strictly to your firm — no cross-firm data access is possible at the application level.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              <strong className="text-foreground">What we do NOT store:</strong> We never store government portal passwords, DSC PINs, banking credentials, or payment card numbers. These are explicitly out of scope.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">5. Third-Party Services</h2>
            <p className="text-muted-foreground leading-relaxed">We use the following third-party processors:</p>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li><strong className="text-foreground">Anthropic (Claude API)</strong> — for AI document analysis. Documents sent for analysis are processed under Anthropic's data processing terms and are not used to train their models.</li>
              <li><strong className="text-foreground">Supabase</strong> — PostgreSQL database hosting and file storage. Data is hosted on AWS in the ap-south-1 (Mumbai) region.</li>
              <li><strong className="text-foreground">Vercel / Render</strong> — frontend and API hosting.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">6. Data Retention</h2>
            <p className="text-muted-foreground leading-relaxed">
              We retain your data for as long as your firm account is active or as required by applicable law. You may request deletion of all firm data through Settings → Data Management → Hard Delete Client. Upon account closure, all data is purged within 30 days except where retention is required by law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">7. Your Rights (DPDP Act, 2023)</h2>
            <p className="text-muted-foreground leading-relaxed">
              Under the Digital Personal Data Protection Act, 2023, you have the right to:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>Access the personal data we hold about you</li>
              <li>Correct inaccurate personal data</li>
              <li>Erase your personal data (right to be forgotten)</li>
              <li>Withdraw consent at any time without affecting prior lawful processing</li>
              <li>Nominate a person to exercise rights on your behalf</li>
            </ul>
            <p className="text-muted-foreground leading-relaxed">
              To exercise any right, raise a ticket at <Link to="/support" className="text-primary hover:underline">ledgr.io/support</Link> or email <strong className="text-foreground">privacy@ledgr.io</strong>.
            </p>
          </section>

          <section id="terms" className="space-y-3">
            <h2 className="text-xl font-semibold">8. Terms of Service</h2>
            <p className="text-muted-foreground leading-relaxed">
              By using Ledgr you agree that: (a) you are a licensed Chartered Accountant or authorised staff of a CA firm; (b) you will not use the Service to file returns on clients' behalf without their explicit mandate; (c) all AI-generated outputs are advisory — you remain solely responsible for verifying and acting on any compliance information; (d) Ledgr is not a tax advisor and does not provide legal or audit opinions.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">9. Contact Us</h2>
            <p className="text-muted-foreground leading-relaxed">
              Grievance Officer (as required under IT Act Rules 2011 and DPDP Act 2023):<br />
              <strong className="text-foreground">Name:</strong> Privacy & Compliance Officer, Ledgr Technologies Pvt. Ltd.<br />
              <strong className="text-foreground">Email:</strong> privacy@ledgr.io<br />
              <strong className="text-foreground">Response time:</strong> Within 48 hours of receipt
            </p>
          </section>
        </div>

        <footer className="border-t border-border pt-6 text-xs text-muted-foreground">
          © {year} Ledgr Technologies Pvt. Ltd. · All rights reserved.
        </footer>
      </main>
    </div>
  );
}
