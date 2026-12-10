import React from 'react';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--sazon-burgundy)', margin: '0 0 12px', borderBottom: '2px solid var(--sazon-border)', paddingBottom: 8 }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p style={{ color: 'var(--sazon-cocoa)', fontSize: 15, lineHeight: 1.75, margin: '0 0 14px' }}>{children}</p>;
}

function UL({ items }: { items: React.ReactNode[] }) {
  return (
    <ul style={{ margin: '0 0 14px', paddingLeft: 22, color: 'var(--sazon-cocoa)', fontSize: 15, lineHeight: 1.75 }}>
      {items.map((item, i) => <li key={i} style={{ marginBottom: 6 }}>{item}</li>)}
    </ul>
  );
}

// ─── Cookie Policy ────────────────────────────────────────────────────────────

export function CookiePolicy() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--sazon-cream)', padding: '0 0 80px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>

      {/* Header */}
      <div style={{ background: 'var(--sazon-burgundy)', padding: '32px 24px 28px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
              <path d="M22 4L10 16h6l-4 12 12-16h-6L22 4z" fill="#96682F" />
            </svg>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: 18, letterSpacing: 0.5 }}>SPARK'D SAZON</span>
          </div>
          <h1 style={{ color: '#fff', fontSize: 30, fontWeight: 800, margin: '0 0 6px' }}>Cookie &amp; Storage Policy</h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, margin: 0 }}>
            Effective date: March 31, 2026 &nbsp;·&nbsp; Last updated: March 31, 2026
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '36px 24px' }}>

        {/* Intro */}
        <div style={{ background: '#fff', border: '1px solid var(--sazon-border)', borderRadius: 12, padding: '20px 24px', marginBottom: 36 }}>
          <P>
            This Cookie &amp; Storage Policy explains how Spark'd Sazon ("we," "our," or "us") uses cookies,
            local storage, and similar technologies when you use our mobile application and website
            (collectively, the <strong>"Service"</strong>). It should be read together with our{' '}
            <a href="/privacy" style={{ color: 'var(--sazon-burgundy)', fontWeight: 600 }}>Privacy Policy</a>.
          </P>
          <P style={{ margin: 0 }}>
            By continuing to use the Service, you consent to our use of these technologies as described
            in this policy.
          </P>
        </div>

        {/* Contents */}
        <div style={{ background: '#fff', border: '1px solid var(--sazon-border)', borderRadius: 12, padding: '20px 24px', marginBottom: 36 }}>
          <p style={{ fontWeight: 700, color: 'var(--sazon-burgundy)', margin: '0 0 10px', fontSize: 15 }}>Contents</p>
          <ol style={{ margin: 0, paddingLeft: 20, color: 'var(--sazon-cocoa)', lineHeight: 2, fontSize: 14 }}>
            {[
              'What are cookies and local storage?',
              "How Spark'd Sazon uses storage technologies",
              'Types of storage we use and why',
              'Third-party services',
              'Your authentication session',
              'How long does stored data last?',
              'Your choices and controls',
              'Changes to this policy',
              'Contact us',
            ].map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
        </div>

        {/* ── 1 ── */}
        <Section title="1. What Are Cookies and Local Storage?">
          <P>
            <strong>Cookies</strong> are small data files placed on your device by a website or app
            that help the service recognise your device, remember your preferences, and understand
            how you interact with the service.
          </P>
          <P>
            <strong>Local storage</strong> is a browser and app mechanism that allows us to store
            larger amounts of data on your device between sessions without an expiry date — unless
            you clear it manually. Unlike cookies, local storage data is never automatically sent to
            our servers; it stays on your device until the app reads it explicitly.
          </P>
          <P>
            Spark'd Sazon is a <strong>mobile web app</strong>. We rely more heavily on browser local storage than on
            traditional browser cookies. The principles and your rights are the same regardless of
            the technology used.
          </P>
        </Section>

        {/* ── 2 ── */}
        <Section title="2. How Spark'd Sazon Uses Storage Technologies">
          <P>
            When you use the Spark'd Sazon app or visit our website, we may store small pieces of
            information on your device to:
          </P>
          <UL items={[
            <><strong>Keep you signed in</strong> — so you don't need to log in every time you open the app.</>,
            <><strong>Remember your preferences</strong> — such as your chosen unit system (metric or imperial), language, and notification settings.</>,
            <><strong>Speed up your experience</strong> — by caching recently logged foods so they load instantly without a network request.</>,
            <><strong>Support your nutrition tracking</strong> — by temporarily storing in-progress meal log entries so your data isn't lost if you switch screens.</>,
            <><strong>Maintain app stability</strong> — by recording minimal diagnostic information to help us identify and fix crashes or errors.</>,
          ]} />
          <P>
            We do <strong>not</strong> use cookies or storage for behavioural advertising,
            cross-site tracking, or selling your data to third parties.
          </P>
        </Section>

        {/* ── 3 ── */}
        <Section title="3. Types of Storage We Use and Why">

          <p style={{ fontWeight: 700, color: 'var(--sazon-burgundy)', fontSize: 15, margin: '0 0 8px' }}>
            3.1 Strictly Necessary Storage
          </p>
          <P>
            These items are essential for the Service to function and cannot be disabled. Without
            them, core features such as logging in and saving your nutrition data would not work.
          </P>
          <div style={{ background: 'var(--sazon-cream)', border: '1px solid var(--sazon-border)', borderRadius: 10, overflow: 'hidden', marginBottom: 20 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ background: 'var(--sazon-burgundy)', color: '#fff' }}>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600 }}>Name / Key</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600 }}>Purpose</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600 }}>Duration</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['auth_token / JWT', 'Authenticates your session so you stay logged in securely across app opens.', 'Until you sign out or token expires'],
                  ['user_id', 'Identifies your account locally to route API requests correctly.', 'Until you sign out'],
                  ['onboarding_complete', 'Remembers whether you have completed the initial setup flow.', 'Persistent'],
                ].map(([name, purpose, duration], i) => (
                  <tr key={i} style={{ borderTop: '1px solid var(--sazon-border)', background: i % 2 === 0 ? '#fff' : 'var(--sazon-cream)' }}>
                    <td style={{ padding: '10px 16px', fontFamily: 'monospace', color: 'var(--sazon-burgundy)', fontWeight: 600 }}>{name}</td>
                    <td style={{ padding: '10px 16px', color: 'var(--sazon-cocoa)' }}>{purpose}</td>
                    <td style={{ padding: '10px 16px', color: 'var(--sazon-muted)' }}>{duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p style={{ fontWeight: 700, color: 'var(--sazon-burgundy)', fontSize: 15, margin: '0 0 8px' }}>
            3.2 Functional Storage (Preference &amp; UX)
          </p>
          <P>
            These items remember your choices and personalise your experience. Disabling them may
            reduce convenience but will not prevent you from using the app.
          </P>
          <div style={{ background: 'var(--sazon-cream)', border: '1px solid var(--sazon-border)', borderRadius: 10, overflow: 'hidden', marginBottom: 20 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ background: 'var(--sazon-burgundy)', color: '#fff' }}>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600 }}>Name / Key</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 600 }}>Purpose</th>
                  <th style={{ padding: '10px 16px', fontWeight: 600, textAlign: 'left' }}>Duration</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['sparkd_recent_logged_foods', 'Stores up to 8 recently logged foods locally so you can quickly re-log favourite items without searching.', 'Persistent (cleared manually or via "Clear" button)'],
                  ['sparkd_user_settings', 'Saves your unit preference (metric/imperial), language, notification preferences, and privacy choices.', 'Persistent'],
                  ['sparkd_macro_targets', 'Caches your daily calorie and macro targets so the home screen loads instantly.', 'Refreshed on login / settings change'],
                  ['i18n_language', 'Remembers your chosen display language.', 'Persistent'],
                ].map(([name, purpose, duration], i) => (
                  <tr key={i} style={{ borderTop: '1px solid var(--sazon-border)', background: i % 2 === 0 ? '#fff' : 'var(--sazon-cream)' }}>
                    <td style={{ padding: '10px 16px', fontFamily: 'monospace', color: 'var(--sazon-burgundy)', fontWeight: 600 }}>{name}</td>
                    <td style={{ padding: '10px 16px', color: 'var(--sazon-cocoa)' }}>{purpose}</td>
                    <td style={{ padding: '10px 16px', color: 'var(--sazon-muted)' }}>{duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </Section>

        {/* ── 4 ── */}
        <Section title="4. Third-Party Services">
          <P>
            Spark'd Sazon uses a limited number of third-party services that may interact with storage
            on your device:
          </P>
          <UL items={[
            <><strong>Open Food Facts &amp; USDA FoodData Central</strong> — food databases used for nutrition data lookups. These are read-only API calls; no cookies are set on your device by these services through our app.</>,
          ]} />
          <P>
            We do <strong>not</strong> use Google Analytics, Meta Pixel, TikTok Pixel, or any
            other behavioural advertising or tracking pixels.
          </P>
        </Section>

        {/* ── 5 ── */}
        <Section title="5. Your Authentication Session">
          <P>
            When you sign in to Spark'd Sazon, we issue a JSON Web Token (JWT) that is stored
            securely on your device. This token:
          </P>
          <UL items={[
            'Expires automatically after a set period, requiring you to sign in again.',
            'Is invalidated immediately when you tap "Sign Out."',
            'Is never shared with advertisers or analytics providers.',
            'Is transmitted only to our own servers (this app) over encrypted HTTPS connections.',
          ]} />
        </Section>

        {/* ── 6 ── */}
        <Section title="6. How Long Does Stored Data Last?">
          <P>
            Different items have different lifetimes:
          </P>
          <UL items={[
            <><strong>Session storage</strong> — cleared when you close the app or browser tab.</>,
            <><strong>Persistent local storage</strong> — remains on your device until you clear app data, uninstall the app, or manually remove it (e.g. via the "Clear" button next to recent foods).</>,
            <><strong>Auth tokens</strong> — expire on a rolling basis; you'll be asked to sign in again when they do.</>,
          ]} />
          <P>
            None of our storage technologies collect any data when you are not actively using the
            Service.
          </P>
        </Section>

        {/* ── 7 ── */}
        <Section title="7. Your Choices and Controls">
          <P>
            You have several ways to manage what is stored on your device:
          </P>
          <UL items={[
            <><strong>Clear recent foods</strong> — tap the "Clear" button next to "Most Recent" on the food log screen to remove your locally cached food history.</>,
            <><strong>Sign out</strong> — signing out of Spark'd Sazon invalidates your session token and clears your locally cached session data.</>,
            <><strong>Clear app data</strong> — on your device, go to Settings → Apps → Spark'd Sazon → Clear Storage/Data. Note: this will sign you out and reset your local preferences.</>,
            <><strong>Uninstall the app</strong> — removes all locally stored data associated with Spark'd Sazon from your device.</>,
            <><strong>Browser cookies (web)</strong> — if you use Spark'd Sazon via a web browser, you can configure your browser to block or delete cookies. Note that blocking strictly necessary cookies will prevent you from staying signed in.</>,
          ]} />
          <P>
            To request deletion of the personal data we hold about you on our servers (not just
            local device storage), please contact us at{' '}
            <a href="mailto:privacy@example.com" style={{ color: 'var(--sazon-burgundy)' }}>privacy@example.com</a>.
          </P>
        </Section>

        {/* ── 8 ── */}
        <Section title="8. Changes to This Policy">
          <P>
            We may update this Cookie &amp; Storage Policy from time to time to reflect changes in
            the technologies we use or applicable regulations. When we make material changes, we will
            update the "Last updated" date at the top of this page. We encourage you to review this
            policy periodically.
          </P>
          <P>
            Continued use of the Service after any changes constitutes your acceptance of the
            updated policy.
          </P>
        </Section>

        {/* ── 9 ── */}
        <Section title="9. Contact Us">
          <P>
            If you have any questions about this Cookie &amp; Storage Policy or our data practices,
            please contact us:
          </P>
          <div style={{ background: '#fff', border: '1px solid var(--sazon-border)', borderRadius: 12, padding: '20px 24px' }}>
            <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--sazon-burgundy)', fontSize: 15 }}>Spark'd Sazon</p>
            <p style={{ margin: '0 0 4px', color: 'var(--sazon-cocoa)', fontSize: 14 }}>
              📧 <a href="mailto:privacy@example.com" style={{ color: 'var(--sazon-burgundy)' }}>privacy@example.com</a>
            </p>
            <p style={{ margin: 0, color: 'var(--sazon-muted)', fontSize: 13 }}>
              We aim to respond to all privacy-related enquiries within 30 days.
            </p>
          </div>
        </Section>

      </div>
    </div>
  );
}
