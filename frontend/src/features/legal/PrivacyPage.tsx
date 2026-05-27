/**
 * PrivacyPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Shield, ArrowLeft } from 'lucide-react';
import { PageHeader, Stack } from '@ledgr/ui';

/* ── Layout ─────────────────────────────────────────────────────────── */

const Page = styled.div`
  min-height: 100vh;
  background: ${({ theme }) => theme.color.background};
`;

const Header = styled.header`
  position: sticky;
  top: 0;
  z-index: 10;
  background: ${({ theme }) => theme.color.card};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  backdrop-filter: blur(8px);
`;

const HeaderInner = styled.div`
  max-width: 64rem;
  margin: 0 auto;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[6]}`};
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Logo = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const LogoBadge = styled.div`
  width: 32px;
  height: 32px;
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
`;

const BackLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: ${({ theme }) => theme.color.mutedForeground};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  text-decoration: none;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 16px; height: 16px; }
`;

const Main = styled.main`
  max-width: 64rem;
  margin: 0 auto;
  padding: ${({ theme }) => `${theme.spacing[12]} ${theme.spacing[6]}`};
`;

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  margin: 0;
  color: ${({ theme }) => theme.color.foreground};
`;

const SubTitle = styled.h3`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  margin: 0;
  color: ${({ theme }) => theme.color.foreground};
`;

const Paragraph = styled.p`
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: ${({ theme }) => theme.typography.lineHeight.relaxed};
  margin: 0;
  & strong { color: ${({ theme }) => theme.color.foreground}; }
  & a { color: ${({ theme }) => theme.color.primary}; text-decoration: none; }
  & a:hover { text-decoration: underline; }
`;

const List = styled.ul`
  margin: 0;
  padding-left: ${({ theme }) => theme.spacing[5]};
  list-style: disc;
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: ${({ theme }) => theme.typography.lineHeight.relaxed};

  & strong { color: ${({ theme }) => theme.color.foreground}; }
`;

const Footer = styled.footer`
  margin-top: ${({ theme }) => theme.spacing[10]};
  padding-top: ${({ theme }) => theme.spacing[5]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* ── Page ───────────────────────────────────────────────────────────── */

export function PrivacyPage() {
  const year = new Date().getFullYear();
  return (
    <Page>
      <Header>
        <HeaderInner>
          <Logo>
            <LogoBadge>L</LogoBadge>
            <strong>Ledgr</strong>
          </Logo>
          <BackLink to="/login"><ArrowLeft />Back</BackLink>
        </HeaderInner>
      </Header>

      <Main>
        <Stack gap={10}>
          <PageHeader
            icon={<Shield />}
            title="Privacy Policy"
            subtitle={`Last updated: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`}
          />

          <Stack gap={8}>
            <Section>
              <SectionTitle>1. Introduction</SectionTitle>
              <Paragraph>
                Ledgr Technologies Pvt. Ltd. ("Ledgr", "we", "our", or "us") operates the Ledgr practice management platform accessible at ledgr.io and its subdomains (the "Service"). This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our Service. We are committed to protecting the privacy of Chartered Accountants, their firm staff, and the clients whose data is managed through Ledgr.
              </Paragraph>
            </Section>

            <Section>
              <SectionTitle>2. Information We Collect</SectionTitle>
              <SubTitle>2.1 Information you provide</SubTitle>
              <List>
                <li>Account registration data: name, email, firm name, ICAI membership number</li>
                <li>Client information: PAN, GSTIN, CIN, contact details, financial documents</li>
                <li>Documents uploaded for AI analysis (PDFs, spreadsheets, images)</li>
                <li>Communications through the support ticket system</li>
              </List>
              <SubTitle>2.2 Information collected automatically</SubTitle>
              <List>
                <li>Usage logs and access timestamps</li>
                <li>Browser type, operating system, and IP address</li>
                <li>Feature usage patterns for product improvement</li>
              </List>
            </Section>

            <Section>
              <SectionTitle>3. How We Use Your Information</SectionTitle>
              <List>
                <li>To provide, maintain, and improve the Ledgr Service</li>
                <li>To process AI document analysis via Anthropic's Claude API</li>
                <li>To generate compliance deadlines and practice management workflows</li>
                <li>To send product updates and security alerts (opt-out available)</li>
                <li>To respond to support requests and resolve disputes</li>
                <li>To comply with applicable Indian law including the IT Act, 2000 and DPDP Act, 2023</li>
              </List>
            </Section>

            <Section>
              <SectionTitle>4. Data Security</SectionTitle>
              <Paragraph>
                We implement industry-standard security measures including bcrypt password hashing, JWT-based authentication with firm-level row isolation, TLS 1.3 encryption in transit, and AES-256 encryption at rest via Supabase. Client data is scoped strictly to your firm — no cross-firm data access is possible at the application level.
              </Paragraph>
              <Paragraph>
                <strong>What we do NOT store:</strong> We never store government portal passwords, DSC PINs, banking credentials, or payment card numbers. These are explicitly out of scope.
              </Paragraph>
            </Section>

            <Section>
              <SectionTitle>5. Third-Party Services</SectionTitle>
              <Paragraph>We use the following third-party processors:</Paragraph>
              <List>
                <li><strong>Anthropic (Claude API)</strong> — for AI document analysis. Documents sent for analysis are processed under Anthropic's data processing terms and are not used to train their models.</li>
                <li><strong>Supabase</strong> — PostgreSQL database hosting and file storage. Data is hosted on AWS in the ap-south-1 (Mumbai) region.</li>
                <li><strong>Vercel / Render</strong> — frontend and API hosting.</li>
              </List>
            </Section>

            <Section>
              <SectionTitle>6. Data Retention</SectionTitle>
              <Paragraph>
                We retain your data for as long as your firm account is active or as required by applicable law. You may request deletion of all firm data through Settings → Data Management → Hard Delete Client. Upon account closure, all data is purged within 30 days except where retention is required by law.
              </Paragraph>
            </Section>

            <Section>
              <SectionTitle>7. Your Rights (DPDP Act, 2023)</SectionTitle>
              <Paragraph>Under the Digital Personal Data Protection Act, 2023, you have the right to:</Paragraph>
              <List>
                <li>Access the personal data we hold about you</li>
                <li>Correct inaccurate personal data</li>
                <li>Erase your personal data (right to be forgotten)</li>
                <li>Withdraw consent at any time without affecting prior lawful processing</li>
                <li>Nominate a person to exercise rights on your behalf</li>
              </List>
              <Paragraph>
                To exercise any right, raise a ticket at <Link to="/support">ledgr.io/support</Link> or email <strong>privacy@ledgr.io</strong>.
              </Paragraph>
            </Section>

            <Section id="terms">
              <SectionTitle>8. Terms of Service</SectionTitle>
              <Paragraph>
                By using Ledgr you agree that: (a) you are a licensed Chartered Accountant or authorised staff of a CA firm; (b) you will not use the Service to file returns on clients' behalf without their explicit mandate; (c) all AI-generated outputs are advisory — you remain solely responsible for verifying and acting on any compliance information; (d) Ledgr is not a tax advisor and does not provide legal or audit opinions.
              </Paragraph>
            </Section>

            <Section>
              <SectionTitle>9. Contact Us</SectionTitle>
              <Paragraph>
                Grievance Officer (as required under IT Act Rules 2011 and DPDP Act 2023):<br />
                <strong>Name:</strong> Privacy &amp; Compliance Officer, Ledgr Technologies Pvt. Ltd.<br />
                <strong>Email:</strong> privacy@ledgr.io<br />
                <strong>Response time:</strong> Within 48 hours of receipt
              </Paragraph>
            </Section>
          </Stack>

          <Footer>© {year} Ledgr Technologies Pvt. Ltd. · All rights reserved.</Footer>
        </Stack>
      </Main>
    </Page>
  );
}
