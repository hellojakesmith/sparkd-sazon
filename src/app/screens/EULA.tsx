import React from 'react';

const sectionStyle: React.CSSProperties = { marginBottom: 32 };
const titleStyle: React.CSSProperties = { fontSize: 18, fontWeight: 700, color: '#1a5c35', margin: '0 0 12px' };
const pStyle: React.CSSProperties = { color: '#374151', fontSize: 15, lineHeight: 1.7, margin: '0 0 12px' };
const listStyle: React.CSSProperties = { color: '#374151', fontSize: 15, lineHeight: 1.8, margin: '0 0 12px', paddingLeft: 22 };
const subHeadStyle: React.CSSProperties = { fontSize: 15, fontWeight: 700, color: '#111827', margin: '16px 0 6px' };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={sectionStyle}>
      <h2 style={titleStyle}>{title}</h2>
      {children}
    </div>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p style={pStyle}>{children}</p>;
}

function Sub({ children }: { children: React.ReactNode }) {
  return <p style={subHeadStyle}>{children}</p>;
}

export function EULA() {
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
          <h1 style={{ color: '#fff', fontSize: 30, fontWeight: 800, margin: '0 0 6px' }}>End User License Agreement</h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, margin: 0 }}>
            Effective date: April 1, 2026 &nbsp;·&nbsp; Last updated: April 1, 2026
          </p>
        </div>
      </div>

      {/* Notice banner */}
      <div style={{ background: '#fef3c7', borderBottom: '1px solid #f59e0b', padding: '14px 24px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', fontSize: 13, color: '#92400e', lineHeight: 1.6 }}>
          <strong>Important.</strong> This End User License Agreement ("EULA") is a legal agreement between you and
          Nutra Vida. Please read it carefully before using the app. By downloading, installing, or using the Nutra
          Vida application you agree to be bound by these terms. If you do not agree, do not use the app.
        </div>
      </div>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '36px 24px' }}>

        {/* TOC */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '20px 24px', marginBottom: 36 }}>
          <p style={{ fontWeight: 700, color: '#1a5c35', margin: '0 0 10px', fontSize: 15 }}>Contents</p>
          <ol style={{ margin: 0, paddingLeft: 20, color: '#374151', lineHeight: 2, fontSize: 14 }}>
            {[
              'Parties & Acceptance',
              'License Grant',
              'Restrictions',
              'In-App Purchases & Subscriptions',
              'Free Trials',
              'Refunds',
              'Apple App Store — Additional Terms',
              'User Accounts',
              'User Content',
              'Intellectual Property',
              'Disclaimer of Warranties',
              'Limitation of Liability',
              'Indemnification',
              'Health & Nutrition Disclaimer',
              'Third-Party Services',
              'Privacy',
              'Updates & Changes to the App',
              'Termination',
              'Governing Law & Dispute Resolution',
              'Severability & Entire Agreement',
              'Contact Us',
            ].map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
        </div>

        {/* ── 1 ── */}
        <Section title="1. Parties & Acceptance">
          <P>
            This End User License Agreement ("EULA" or "Agreement") is entered into between you ("User," "you," or
            "your") and Nutra Vida ("Company," "we," "our," or "us"), the developer and operator of the Nutra Vida
            mobile application (the "App").
          </P>
          <P>
            <strong>By downloading, installing, creating an account in, or otherwise accessing or using the App,
            you agree to be legally bound by this EULA in its entirety.</strong> If you do not agree to these terms,
            you must not download, install, or use the App and must delete any existing installation.
          </P>
          <P>
            You must be at least 13 years of age to use the App. If you are under 18, you represent that your parent
            or legal guardian has reviewed and agreed to this EULA on your behalf.
          </P>
        </Section>

        {/* ── 2 ── */}
        <Section title="2. License Grant">
          <P>
            Subject to your compliance with this EULA, we grant you a limited, non-exclusive, non-transferable,
            revocable license to download and use the App on any Apple-branded device that you own or control,
            solely for your personal, non-commercial purposes.
          </P>
          <P>
            This license does not include the right to sublicense, sell, resell, transfer, assign, or otherwise
            exploit the App or any content or features within it. All rights not expressly granted are reserved by
            Nutra Vida.
          </P>
        </Section>

        {/* ── 3 ── */}
        <Section title="3. Restrictions">
          <P>You agree that you will not:</P>
          <ul style={listStyle}>
            <li>Copy, modify, adapt, translate, reverse-engineer, disassemble, decompile, or create derivative works based on the App;</li>
            <li>Remove, alter, or obscure any proprietary notices (including copyright notices) in or on the App;</li>
            <li>Use the App for any unlawful purpose or in violation of any applicable laws or regulations;</li>
            <li>Use the App to transmit any unsolicited or unauthorised advertising or promotional material;</li>
            <li>Attempt to gain unauthorised access to any portion of the App or its related systems or networks;</li>
            <li>Use automated scripts, bots, or other means to scrape content from or interact with the App;</li>
            <li>Interfere with or disrupt the integrity or performance of the App or any content therein;</li>
            <li>Use the App to collect or harvest any personally identifiable information of other users.</li>
          </ul>
        </Section>

        {/* ── 4 ── */}
        <Section title="4. In-App Purchases & Subscriptions">
          <Sub>4.1 Paid Features</Sub>
          <P>
            The App may offer paid products, features, workout programmes, coaching services, or nutrition plans
            (collectively, "Paid Content") available as one-time purchases or on a recurring subscription basis.
            Prices are displayed within the App and are subject to change.
          </P>
          <Sub>4.2 Subscriptions</Sub>
          <P>
            Subscriptions automatically renew at the end of each billing period (e.g., monthly or annually) unless
            cancelled at least 24 hours before the renewal date. Your iTunes/Apple ID account will be charged for
            renewal within 24 hours prior to the end of the current period. You can manage and cancel your
            subscription at any time in your Apple ID Account Settings.
          </P>
          <Sub>4.3 Price Changes</Sub>
          <P>
            We reserve the right to change subscription prices. We will provide reasonable advance notice of any
            price change. Your continued use of the App after a price change takes effect constitutes your agreement
            to pay the new price.
          </P>
        </Section>

        {/* ── 5 ── */}
        <Section title="5. Free Trials">
          <P>
            We may offer free trials for certain subscriptions. At the end of a free trial period, your subscription
            will automatically convert to a paid subscription and your payment method will be charged unless you cancel
            before the trial ends. Cancellation of a free trial must occur at least 24 hours before the trial period
            ends to avoid being charged.
          </P>
          <P>
            Free trial eligibility is determined by Nutra Vida at its sole discretion. We reserve the right to limit
            free trials to one per user or device, and to revoke a free trial if we determine abuse of the offer.
          </P>
        </Section>

        {/* ── 6 ── */}
        <Section title="6. Refunds">
          <P>
            All purchases made through the Apple App Store are subject to Apple's refund policy. We do not process
            refunds directly; all refund requests must be submitted to Apple. You can request a refund at
            reportaproblem.apple.com.
          </P>
          <P>
            We have no obligation to provide refunds or credits except where required by applicable law or as
            expressly stated in this EULA.
          </P>
        </Section>

        {/* ── 7 ── */}
        <Section title="7. Apple App Store — Additional Terms">
          <P>
            The following terms apply with respect to your use of the App obtained through the Apple App Store:
          </P>
          <ul style={listStyle}>
            <li>
              <strong>Acknowledgement.</strong> You and Nutra Vida acknowledge that this EULA is concluded between
              you and Nutra Vida only, and not with Apple, Inc. ("Apple"). Apple is not responsible for the App or
              the content thereof.
            </li>
            <li>
              <strong>Scope of License.</strong> The license granted to you for the App is limited to a
              non-transferable license to use the App on any Apple-branded products that you own or control,
              as permitted by the Usage Rules set forth in the Apple Media Services Terms and Conditions.
            </li>
            <li>
              <strong>Maintenance and Support.</strong> Apple has no obligation whatsoever to furnish any maintenance
              and support services with respect to the App. Any maintenance and support obligations are solely the
              responsibility of Nutra Vida.
            </li>
            <li>
              <strong>Warranty.</strong> In the event of any failure of the App to conform to any applicable
              warranty, you may notify Apple, and Apple will refund the purchase price for the App (if any).
              To the maximum extent permitted by applicable law, Apple will have no other warranty obligation with
              respect to the App.
            </li>
            <li>
              <strong>Product Claims.</strong> Nutra Vida, not Apple, is responsible for addressing any claims by
              you or any third party relating to the App or your possession and/or use of the App, including:
              (i) product liability claims; (ii) any claim that the App fails to conform to any applicable legal
              or regulatory requirement; and (iii) claims arising under consumer protection, privacy, or similar
              legislation.
            </li>
            <li>
              <strong>Intellectual Property Rights.</strong> In the event of any third-party claim that the App
              or your possession and use of the App infringes that third party's intellectual property rights,
              Nutra Vida, not Apple, will be solely responsible for the investigation, defence, settlement, and
              discharge of any such claim.
            </li>
            <li>
              <strong>Legal Compliance.</strong> You represent and warrant that (i) you are not located in a
              country that is subject to a U.S. Government embargo or that has been designated by the U.S.
              Government as a "terrorist supporting" country; and (ii) you are not listed on any U.S. Government
              list of prohibited or restricted parties.
            </li>
            <li>
              <strong>Third-Party Beneficiary.</strong> Apple and Apple's subsidiaries are third-party beneficiaries
              of this EULA. Upon your acceptance of the terms of this EULA, Apple will have the right (and will be
              deemed to have accepted the right) to enforce this EULA against you as a third-party beneficiary.
            </li>
          </ul>
        </Section>

        {/* ── 8 ── */}
        <Section title="8. User Accounts">
          <P>
            To access certain features of the App you must create an account. You agree to provide accurate,
            current, and complete information during registration and to update such information to keep it accurate
            and complete.
          </P>
          <P>
            You are responsible for maintaining the confidentiality of your account credentials and for all
            activities that occur under your account. You agree to notify us immediately at{' '}
            <strong>support@getsparkd.life</strong> of any unauthorised use of your account. We are not liable for
            any loss arising from your failure to protect your credentials.
          </P>
          <P>
            We reserve the right to suspend or terminate your account at any time for violation of this EULA or
            any other applicable policies.
          </P>
        </Section>

        {/* ── 9 ── */}
        <Section title="9. User Content">
          <P>
            "User Content" means any data, information, or content you submit to, upload to, or create within the
            App, including food logs, meal plans, profile data, and custom recipes.
          </P>
          <P>
            You retain ownership of your User Content. By submitting User Content, you grant Nutra Vida a
            worldwide, royalty-free, non-exclusive licence to use, store, process, and display your User Content
            solely to provide and improve the App and its features.
          </P>
          <P>
            You represent and warrant that your User Content does not violate any third-party rights or applicable
            laws. We reserve the right to remove any User Content that we determine, in our sole discretion,
            violates this EULA or is otherwise objectionable.
          </P>
        </Section>

        {/* ── 10 ── */}
        <Section title="10. Intellectual Property">
          <P>
            The App and all content, features, and functionality therein — including but not limited to text,
            graphics, logos, icons, images, audio clips, and software — are and will remain the exclusive property
            of Nutra Vida and its licensors, and are protected by copyright, trademark, and other intellectual
            property laws.
          </P>
          <P>
            "Nutra Vida" and the Nutra Vida logo are trademarks of Nutra Vida. You may not use our trademarks
            without our prior written permission.
          </P>
        </Section>

        {/* ── 11 ── */}
        <Section title="11. Disclaimer of Warranties">
          <P>
            THE APP IS PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS WITHOUT WARRANTIES OF ANY KIND, EITHER
            EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
            PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT.
          </P>
          <P>
            WE DO NOT WARRANT THAT THE APP WILL BE UNINTERRUPTED, ERROR-FREE, SECURE, OR FREE FROM VIRUSES OR
            OTHER HARMFUL COMPONENTS. WE DO NOT WARRANT THE ACCURACY, COMPLETENESS, OR RELIABILITY OF ANY CONTENT
            AVAILABLE THROUGH THE APP, INCLUDING NUTRITIONAL DATA.
          </P>
          <P>
            SOME JURISDICTIONS DO NOT ALLOW THE EXCLUSION OF CERTAIN WARRANTIES, SO SOME OF THE ABOVE EXCLUSIONS
            MAY NOT APPLY TO YOU.
          </P>
        </Section>

        {/* ── 12 ── */}
        <Section title="12. Limitation of Liability">
          <P>
            TO THE FULLEST EXTENT PERMITTED BY APPLICABLE LAW, IN NO EVENT SHALL NUTRA VIDA, ITS OFFICERS,
            DIRECTORS, EMPLOYEES, AGENTS, OR LICENSORS BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL,
            CONSEQUENTIAL, OR PUNITIVE DAMAGES — INCLUDING LOSS OF PROFITS, DATA, GOODWILL, OR OTHER INTANGIBLE
            LOSSES — ARISING OUT OF OR RELATING TO YOUR ACCESS TO OR USE OF (OR INABILITY TO ACCESS OR USE) THE APP,
            EVEN IF NUTRA VIDA HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.
          </P>
          <P>
            IN NO EVENT SHALL OUR TOTAL LIABILITY TO YOU FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THIS EULA OR
            YOUR USE OF THE APP EXCEED THE GREATER OF (A) THE AMOUNT YOU PAID TO NUTRA VIDA IN THE TWELVE (12)
            MONTHS PRIOR TO THE EVENT GIVING RISE TO THE CLAIM OR (B) ONE HUNDRED US DOLLARS (USD $100).
          </P>
          <P>
            SOME JURISDICTIONS DO NOT ALLOW THE LIMITATION OF LIABILITY FOR CERTAIN TYPES OF DAMAGES, SO SOME OF
            THE ABOVE LIMITATIONS MAY NOT APPLY TO YOU.
          </P>
        </Section>

        {/* ── 13 ── */}
        <Section title="13. Indemnification">
          <P>
            You agree to indemnify, defend, and hold harmless Nutra Vida and its officers, directors, employees,
            agents, and licensors from and against any and all claims, liabilities, damages, losses, costs, and
            expenses (including reasonable legal fees) arising out of or relating to: (a) your use of or access to
            the App; (b) your violation of this EULA; (c) your violation of any third-party rights, including
            intellectual property rights or privacy rights; or (d) any User Content you submit.
          </P>
        </Section>

        {/* ── 14 ── */}
        <Section title="14. Health & Nutrition Disclaimer">
          <P>
            <strong>The App is a wellness and nutrition-tracking tool only and does not constitute medical, dietary,
            or clinical advice.</strong> Nutritional information provided within the App — including calorie counts,
            macro targets, and meal suggestions — is for general informational purposes only and is not a substitute
            for advice from a qualified healthcare provider, registered dietitian, or other licensed professional.
          </P>
          <P>
            Always consult a qualified healthcare professional before making changes to your diet, exercise routine,
            or health regimen. Do not disregard or delay seeking professional medical advice because of something
            you have read or tracked in the App.
          </P>
          <P>
            Nutra Vida makes no representations or warranties regarding the accuracy of third-party nutritional
            databases used within the App. Results may vary; we make no guarantee that use of the App will produce
            any specific health, weight, or fitness outcome.
          </P>
        </Section>

        {/* ── 15 ── */}
        <Section title="15. Third-Party Services">
          <P>
            The App may integrate with or contain links to third-party services (including but not limited to
            payment processors and food databases). These third-party services are governed by their own terms and
            privacy policies, and we are not responsible for their content, accuracy, or practices.
          </P>
          <P>
            Your use of third-party services is at your own risk. We encourage you to review the terms and privacy
            policies of any third-party service you use in connection with the App.
          </P>
        </Section>

        {/* ── 16 ── */}
        <Section title="16. Privacy">
          <P>
            Your use of the App is also governed by our Privacy Policy, which is incorporated into this EULA by
            reference. By using the App, you consent to the collection and use of your information as described in
            the Privacy Policy. Our Privacy Policy is available at{' '}
            <strong>getsparkd.life/privacy</strong> and within the App.
          </P>
        </Section>

        {/* ── 17 ── */}
        <Section title="17. Updates & Changes to the App">
          <P>
            We may from time to time release updates, patches, or new versions of the App. Such updates may be
            required to continue using the App. We reserve the right to modify or discontinue the App (or any
            feature or portion thereof) at any time, with or without notice.
          </P>
          <P>
            We may update this EULA from time to time. We will notify you of material changes by updating the
            "Last updated" date at the top of this document and, where appropriate, by providing notice within
            the App. Your continued use of the App after changes take effect constitutes your acceptance of the
            revised EULA.
          </P>
        </Section>

        {/* ── 18 ── */}
        <Section title="18. Termination">
          <P>
            This EULA is effective until terminated. Your rights under this EULA will terminate automatically and
            without notice if you fail to comply with any term herein. Upon termination you must cease all use of
            the App and delete all copies of the App from your devices.
          </P>
          <P>
            We may also terminate or suspend your access to the App at our discretion, with or without cause or
            notice, without liability to you. Sections 10, 11, 12, 13, 14, and 19 survive termination.
          </P>
        </Section>

        {/* ── 19 ── */}
        <Section title="19. Governing Law & Dispute Resolution">
          <Sub>19.1 Governing Law</Sub>
          <P>
            This EULA shall be governed by and construed in accordance with the laws of the State of Delaware,
            United States, without regard to its conflict of law provisions. If you are located in a jurisdiction
            with mandatory consumer protection laws that cannot be waived by contract, those laws will apply to the
            extent required.
          </P>
          <Sub>19.2 Informal Resolution</Sub>
          <P>
            Before filing any formal legal claim, you agree to contact us at{' '}
            <strong>support@getsparkd.life</strong> and attempt to resolve the dispute informally for at least
            30 days.
          </P>
          <Sub>19.3 Binding Arbitration</Sub>
          <P>
            If the dispute is not resolved informally, any dispute, claim, or controversy arising out of or
            relating to this EULA or the App shall be resolved by binding individual arbitration under the rules
            of the American Arbitration Association. You and Nutra Vida both waive the right to a trial by jury
            and the right to participate in a class-action lawsuit or class-wide arbitration.
          </P>
          <Sub>19.4 Exceptions</Sub>
          <P>
            Either party may seek emergency injunctive relief in any court of competent jurisdiction to protect
            its intellectual property rights pending arbitration. Nothing herein prevents either party from
            pursuing claims in small claims court for eligible disputes.
          </P>
        </Section>

        {/* ── 20 ── */}
        <Section title="20. Severability & Entire Agreement">
          <P>
            If any provision of this EULA is found to be invalid or unenforceable, the remaining provisions will
            continue in full force and effect, and the invalid provision will be modified to the minimum extent
            necessary to make it enforceable.
          </P>
          <P>
            This EULA, together with our Privacy Policy, constitutes the entire agreement between you and Nutra Vida
            with respect to the App, and supersedes all prior agreements, representations, and understandings.
          </P>
        </Section>

        {/* ── 21 ── */}
        <Section title="21. Contact Us">
          <P>If you have any questions about this EULA, please contact us:</P>
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '20px 24px' }}>
            <p style={{ margin: '0 0 6px', fontWeight: 700, color: '#111827' }}>Nutra Vida</p>
            <p style={{ margin: '0 0 4px', color: '#374151', fontSize: 15 }}>Email: <strong>support@getsparkd.life</strong></p>
            <p style={{ margin: 0, color: '#374151', fontSize: 15 }}>Website: <strong>getsparkd.life</strong></p>
          </div>
        </Section>

        <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 24, marginTop: 8 }}>
          <p style={{ color: '#9ca3af', fontSize: 13, textAlign: 'center', margin: 0 }}>
            &copy; {new Date().getFullYear()} Nutra Vida. All rights reserved.
          </p>
        </div>

      </div>
    </div>
  );
}
