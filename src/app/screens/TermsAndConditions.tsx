import React from 'react';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, color: '#1a5c35', margin: '0 0 12px', borderBottom: '2px solid #e5e7eb', paddingBottom: 8 }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function P({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <p style={{ color: '#374151', fontSize: 15, lineHeight: 1.75, margin: '0 0 14px', ...style }}>{children}</p>;
}

function UL({ items }: { items: React.ReactNode[] }) {
  return (
    <ul style={{ margin: '0 0 14px', paddingLeft: 22, color: '#374151', fontSize: 15, lineHeight: 1.75 }}>
      {items.map((item, i) => <li key={i} style={{ marginBottom: 6 }}>{item}</li>)}
    </ul>
  );
}

// ─── Terms & Conditions ───────────────────────────────────────────────────────

export function TermsAndConditions() {
  return (
    <div style={{ minHeight: '100vh', background: '#f9f7f2', padding: '0 0 80px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>

      {/* Header */}
      <div style={{ background: '#1a5c35', padding: '32px 24px 28px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
              <path d="M22 4L10 16h6l-4 12 12-16h-6L22 4z" fill="#c17a34" />
            </svg>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: 18, letterSpacing: 0.5 }}>NUTRA VIDA</span>
          </div>
          <h1 style={{ color: '#fff', fontSize: 30, fontWeight: 800, margin: '0 0 6px' }}>Terms &amp; Conditions</h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, margin: 0 }}>
            Effective date: March 31, 2026 &nbsp;·&nbsp; Last updated: March 31, 2026
          </p>
        </div>
      </div>

      {/* Important notice */}
      <div style={{ background: '#fef3c7', borderBottom: '1px solid #f59e0b', padding: '14px 24px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', fontSize: 13, color: '#92400e', lineHeight: 1.6 }}>
          <strong>⚠️ Not Medical or Nutritional Advice.</strong> Nutra Vida is a general wellness and nutrition-tracking tool.
          Nothing in this app constitutes medical, dietary, or health advice. Always consult a qualified healthcare professional
          before changing your diet, exercise routine, or health regimen.
        </div>
      </div>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '36px 24px' }}>

        {/* Intro */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '20px 24px', marginBottom: 36 }}>
          <P>
            These Terms &amp; Conditions ("Terms") govern your access to and use of the Nutra Vida mobile application,
            website at <a href="https://getsparkd.life" style={{ color: '#1a5c35' }}>getsparkd.life</a>, and all
            associated services (collectively, the <strong>"Service"</strong>), operated by Nutra Vida
            ("we," "our," or "us").
          </P>
          <P style={{ margin: 0 }}>
            <strong>By creating an account or using the Service, you confirm that you have read, understood, and agree
            to be bound by these Terms.</strong> If you do not agree, you must stop using the Service immediately.
            These Terms should be read alongside our{' '}
            <a href="/privacy" style={{ color: '#1a5c35' }}>Privacy Policy</a> and{' '}
            <a href="/cookies" style={{ color: '#1a5c35' }}>Cookie &amp; Storage Policy</a>.
          </P>
        </div>

        {/* Contents */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '20px 24px', marginBottom: 36 }}>
          <p style={{ fontWeight: 700, color: '#1a5c35', margin: '0 0 10px', fontSize: 15 }}>Contents</p>
          <ol style={{ margin: 0, paddingLeft: 20, color: '#374151', lineHeight: 2, fontSize: 14 }}>
            {[
              'About Nutra Vida',
              'Eligibility',
              'Account Registration',
              'Subscription, Billing & Payments',
              'Cancellation & Refunds',
              'Acceptable Use',
              'Health & Medical Disclaimer',
              'Intellectual Property',
              'Privacy',
              'Third-Party Services',
              'Disclaimer of Warranties',
              'Limitation of Liability',
              'Indemnification',
              'Changes to the Service or Terms',
              'Termination',
              'Governing Law & Dispute Resolution',
              'Contact Us',
            ].map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
        </div>

        {/* ── 1 ── */}
        <Section title="1. About Nutra Vida">
          <P>
            Nutra Vida is an AI-powered nutrition coaching and wellness-tracking application available on iOS,
            Android, and web. The Service includes:
          </P>
          <UL items={[
            'Food logging via search, barcode scan, and AI-assisted description',
            'Personalised macro and calorie targets based on your profile',
            'AI coaching chat for nutrition guidance and meal planning',
            'Recipe and meal plan suggestions',
            'Workout programs (30-Min Express, Beginner Shred, and other structured programs)',
            'Progress tracking and analytics',
          ]} />
          <P>
            Nutra Vida is currently available to users in the <strong>United States only</strong>.
          </P>
          <P>
            Nutra Vida does <strong>not</strong> offer individually tailored medical, dietary, or clinical nutrition
            advice. All content is general and informational in nature.
          </P>
        </Section>

        {/* ── 2 ── */}
        <Section title="2. Eligibility">
          <P>
            To use the Service you must:
          </P>
          <UL items={[
            'Be at least 18 years of age.',
            'Be a resident of the United States.',
            'Have the legal capacity to enter into a binding contract.',
            'Not have been previously suspended or removed from the Service for violating these Terms.',
          ]} />
          <P>
            By creating an account you represent and warrant that you meet all of these requirements.
          </P>
        </Section>

        {/* ── 3 ── */}
        <Section title="3. Account Registration">
          <P>
            You must register an account to access most features of the Service. When registering you agree to:
          </P>
          <UL items={[
            'Provide accurate, current, and complete information.',
            'Keep your login credentials confidential and not share them with anyone.',
            'Notify us immediately at support@getsparkd.life if you suspect unauthorised access to your account.',
            'Take responsibility for all activity that occurs under your account.',
          ]} />
          <P>
            We reserve the right to refuse registration or cancel accounts at our discretion.
          </P>
        </Section>

        {/* ── 4 ── */}
        <Section title="4. Subscription, Billing & Payments">

          <p style={{ fontWeight: 700, color: '#1a5c35', fontSize: 15, margin: '0 0 8px' }}>4.1 Subscription Plans</p>
          <P>
            Access to the full Nutra Vida Service requires an active monthly subscription at{' '}
            <strong>$25 USD/month</strong>. Pricing is confirmed at checkout and is subject to change
            with advance notice to subscribers.
          </P>

          <p style={{ fontWeight: 700, color: '#1a5c35', fontSize: 15, margin: '0 0 8px' }}>4.2 Billing</p>
          <P>
            Payments are processed securely by <strong>Stripe</strong>. By providing your payment details
            you authorise us to charge your payment method on a recurring monthly basis until you cancel.
            You are responsible for ensuring your payment details remain valid and up to date.
          </P>

          <p style={{ fontWeight: 700, color: '#1a5c35', fontSize: 15, margin: '0 0 8px' }}>4.3 Workout Programs</p>
          <P>
            Individual workout programs (such as the 30-Min Express or Beginner Shred) may be purchased
            as separate one-time purchases or included within your subscription. Specific pricing and
            access terms are displayed at the point of purchase.
          </P>

          <p style={{ fontWeight: 700, color: '#1a5c35', fontSize: 15, margin: '0 0 8px' }}>4.4 Coupon Codes</p>
          <P>
            Promotional coupon codes may grant free or discounted access. Codes are non-transferable,
            cannot be combined with other offers, and are limited to one use per user unless otherwise
            stated. We reserve the right to invalidate fraudulently obtained codes.
          </P>

          <p style={{ fontWeight: 700, color: '#1a5c35', fontSize: 15, margin: '0 0 8px' }}>4.5 Taxes</p>
          <P>
            All prices are in USD. You are responsible for any applicable taxes, including sales tax,
            where required by law.
          </P>
        </Section>

        {/* ── 5 ── */}
        <Section title="5. Cancellation & Refunds">
          <P>
            You may cancel your subscription at any time from the <strong>Settings → Billing</strong> section
            of the app. Cancellation stops future renewals; you will retain access through the end of your
            current paid billing period.
          </P>
          <P>
            <strong>All sales are final. We do not offer refunds</strong> for unused subscription periods,
            accidental purchases, or change of mind, except where required by applicable law (including
            consumer protection laws). If you believe you are entitled to a refund under applicable law,
            please contact us at{' '}
            <a href="mailto:support@getsparkd.life" style={{ color: '#1a5c35' }}>support@getsparkd.life</a>.
          </P>
          <P>
            If you are diagnosed with a medical condition that prevents you from using the Service, please
            contact us with supporting documentation and we will review your situation on a case-by-case basis.
          </P>
        </Section>

        {/* ── 6 ── */}
        <Section title="6. Acceptable Use">
          <P>You agree not to:</P>
          <UL items={[
            'Use the Service for any unlawful purpose or in violation of these Terms.',
            'Reverse-engineer, decompile, or attempt to extract the source code of the app.',
            'Sell, resell, sublicense, or transfer your account or access to the Service to any third party.',
            'Use automated tools, bots, or scrapers to access or extract data from the Service.',
            'Introduce malware, viruses, or harmful code into the Service or our systems.',
            'Impersonate any person or entity or misrepresent your affiliation.',
            'Attempt to gain unauthorised access to other accounts, our servers, or networks.',
            'Use the Service to harass, abuse, or harm any person.',
          ]} />
          <P>
            Violation of this section may result in immediate account termination without refund.
          </P>
        </Section>

        {/* ── 7 ── */}
        <Section title="7. Health & Medical Disclaimer">
          <P>
            <strong>Nutra Vida is not a medical service and does not provide medical, clinical, or
            individually tailored health advice.</strong> All nutrition information, macro targets,
            meal suggestions, AI coaching responses, and workout programs are general and
            informational only.
          </P>
          <P>
            Before beginning any diet, exercise program, or significant change to your nutrition
            regimen, you must consult a qualified healthcare professional — especially if you:
          </P>
          <UL items={[
            'Have or suspect you have any medical condition.',
            'Are pregnant or breastfeeding.',
            'Are taking prescription medications.',
            'Have a history of eating disorders or disordered eating.',
            'Are recovering from injury or surgery.',
          ]} />
          <P>
            Nutritional values in the app are sourced from third-party databases (Open Food Facts,
            USDA FoodData Central) and user contributions. We do not guarantee their accuracy.
            You are responsible for verifying any nutritional information before relying on it for
            health decisions.
          </P>
          <P>
            <strong>Nutra Vida does not guarantee any specific result</strong> — including weight
            loss, muscle gain, or any other health outcome — from use of the Service.
          </P>
          <P>
            By using the Service you acknowledge and accept these limitations and assume full
            responsibility for your health decisions.
          </P>
        </Section>

        {/* ── 8 ── */}
        <Section title="8. Intellectual Property">
          <P>
            All content within the Service — including but not limited to the Nutra Vida name and logo,
            app design, workout programs, AI coaching content, recipes, written guides, and source code —
            is owned by or licensed to Nutra Vida and is protected by United States and international
            intellectual property laws.
          </P>
          <P>
            We grant you a limited, non-exclusive, non-transferable, revocable licence to access and use
            the Service for your personal, non-commercial purposes only. You may not:
          </P>
          <UL items={[
            'Copy, reproduce, or distribute any content from the Service without our prior written consent.',
            'Use the Nutra Vida name, logo, or trademarks without authorisation.',
            'Create derivative works based on any content from the Service.',
          ]} />
        </Section>

        {/* ── 9 ── */}
        <Section title="9. Privacy">
          <P>
            Your use of the Service is also governed by our{' '}
            <a href="/privacy" style={{ color: '#1a5c35' }}>Privacy Policy</a>, which describes how we
            collect, use, and protect your personal information, and our{' '}
            <a href="/cookies" style={{ color: '#1a5c35' }}>Cookie &amp; Storage Policy</a>.
            By using the Service you consent to our data practices as described in those documents.
          </P>
        </Section>

        {/* ── 10 ── */}
        <Section title="10. Third-Party Services">
          <P>
            The Service integrates with third-party services including:
          </P>
          <UL items={[
            <><strong>Stripe</strong> — payment processing. Subject to Stripe's <a href="https://stripe.com/ssa" target="_blank" rel="noopener noreferrer" style={{ color: '#1a5c35' }}>terms of service</a>.</>,
            <><strong>Open Food Facts</strong> — open-source food nutrition database (CC BY-SA licence).</>,
            <><strong>USDA FoodData Central</strong> — US government nutrition data.</>,
            <><strong>Vercel</strong> — web hosting and API infrastructure.</>,
          ]} />
          <P>
            We are not responsible for the practices, content, or availability of any third-party service.
            Your use of third-party services is at your own risk and subject to their respective terms.
          </P>
        </Section>

        {/* ── 11 ── */}
        <Section title="11. Disclaimer of Warranties">
          <P>
            THE SERVICE IS PROVIDED <strong>"AS IS"</strong> AND <strong>"AS AVAILABLE"</strong> WITHOUT
            WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES
            OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY, OR NON-INFRINGEMENT.
          </P>
          <P>
            We do not warrant that: (a) the Service will be uninterrupted, error-free, or secure;
            (b) any nutritional information is accurate or complete; (c) the Service will meet your
            specific requirements; or (d) any results or outcomes will be achieved.
          </P>
        </Section>

        {/* ── 12 ── */}
        <Section title="12. Limitation of Liability">
          <P>
            TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, NUTRA VIDA AND ITS OFFICERS, DIRECTORS,
            EMPLOYEES, AND AGENTS SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL,
            OR PUNITIVE DAMAGES — INCLUDING LOSS OF PROFITS, DATA, GOODWILL, OR HEALTH OUTCOMES — ARISING
            FROM OR IN CONNECTION WITH YOUR USE OF THE SERVICE, EVEN IF WE HAVE BEEN ADVISED OF THE
            POSSIBILITY OF SUCH DAMAGES.
          </P>
          <P>
            OUR TOTAL AGGREGATE LIABILITY TO YOU FOR ANY CLAIM ARISING OUT OF OR RELATING TO THE SERVICE
            SHALL NOT EXCEED THE GREATER OF (A) THE AMOUNTS YOU PAID TO US IN THE 12 MONTHS PRECEDING
            THE CLAIM, OR (B) $100 USD.
          </P>
          <P>
            Some jurisdictions do not allow the exclusion or limitation of certain warranties or liabilities.
            In such jurisdictions, our liability is limited to the minimum extent permitted by law.
          </P>
        </Section>

        {/* ── 13 ── */}
        <Section title="13. Indemnification">
          <P>
            You agree to defend, indemnify, and hold harmless Nutra Vida and its officers, directors,
            employees, and agents from and against any claims, damages, losses, liabilities, costs, and
            expenses (including reasonable legal fees) arising out of or relating to:
          </P>
          <UL items={[
            'Your use of the Service.',
            'Your violation of these Terms.',
            'Your violation of any applicable law or regulation.',
            'Your violation of any third-party rights.',
            'Any health decision you make based on information from the Service.',
          ]} />
        </Section>

        {/* ── 14 ── */}
        <Section title="14. Changes to the Service or Terms">
          <P>
            We reserve the right to modify, suspend, or discontinue the Service (or any feature) at any
            time with reasonable notice. We will not be liable to you for any modification, suspension, or
            discontinuation.
          </P>
          <P>
            We may update these Terms from time to time. We will notify you of material changes by updating
            the "Last updated" date and, where required, by in-app notification or email. Your continued use
            of the Service after changes take effect constitutes acceptance of the revised Terms.
          </P>
        </Section>

        {/* ── 15 ── */}
        <Section title="15. Termination">
          <P>
            We may suspend or terminate your account and access to the Service immediately, without prior
            notice or liability, if you breach these Terms or for any other reason at our discretion.
          </P>
          <P>
            Upon termination, your licence to use the Service ends. Sections that by their nature should
            survive (including Sections 7, 8, 11, 12, 13, and 16) will remain in effect after termination.
          </P>
          <P>
            You may delete your account at any time by contacting us at{' '}
            <a href="mailto:support@getsparkd.life" style={{ color: '#1a5c35' }}>support@getsparkd.life</a>.
            Deleting your account does not entitle you to a refund of any subscription fees paid.
          </P>
        </Section>

        {/* ── 16 ── */}
        <Section title="16. Governing Law & Dispute Resolution">
          <P>
            These Terms are governed by the laws of the <strong>State of California, United States</strong>,
            without regard to conflict of law principles.
          </P>
          <P>
            <strong>Informal Resolution:</strong> Before filing a formal dispute, you agree to contact us
            at <a href="mailto:support@getsparkd.life" style={{ color: '#1a5c35' }}>support@getsparkd.life</a> and
            attempt to resolve the matter informally for at least 30 days.
          </P>
          <P>
            <strong>Binding Arbitration:</strong> If informal resolution fails, any dispute arising from
            or relating to the Service or these Terms shall be resolved through binding individual
            arbitration administered under the rules of the American Arbitration Association (AAA), rather
            than in court. You agree to waive your right to a jury trial and to participate in a class action.
          </P>
          <P>
            <strong>Exception:</strong> Either party may seek injunctive or other equitable relief in a
            court of competent jurisdiction for matters involving intellectual property or urgent harm.
          </P>
        </Section>

        {/* ── 17 ── */}
        <Section title="17. Contact Us">
          <P>
            For questions about these Terms, billing, or your account, please contact us:
          </P>
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '20px 24px' }}>
            <p style={{ margin: '0 0 6px', fontWeight: 700, color: '#1a5c35', fontSize: 15 }}>Nutra Vida</p>
            <p style={{ margin: '0 0 4px', color: '#374151', fontSize: 14 }}>
              📧 General &amp; billing:{' '}
              <a href="mailto:support@getsparkd.life" style={{ color: '#1a5c35' }}>support@getsparkd.life</a>
            </p>
            <p style={{ margin: '0 0 4px', color: '#374151', fontSize: 14 }}>
              🔒 Privacy:{' '}
              <a href="mailto:privacy@getsparkd.life" style={{ color: '#1a5c35' }}>privacy@getsparkd.life</a>
            </p>
            <p style={{ margin: 0, color: '#6b7280', fontSize: 13 }}>
              We aim to respond to all enquiries within 5 business days.
            </p>
          </div>
        </Section>

      </div>
    </div>
  );
}
