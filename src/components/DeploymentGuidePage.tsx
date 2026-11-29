type DeploymentGuidePageProps = {
  onOpenHome: () => void;
};

export default function DeploymentGuidePage({ onOpenHome }: DeploymentGuidePageProps) {
  return (
    <div className="deployment-guide">
      <section className="guide-heading">
        <div>
          <span className="guide-kicker">AIRWATCH SETUP</span>
          <h1>Deployment guide</h1>
          <p>
            Deploy the public website and readings API on Render, store readings in Supabase, and publish
            an Android APK download.
          </p>
        </div>
        <button className="guide-home-button" onClick={onOpenHome}>Back to Home</button>
      </section>

      <div className="guide-callout">
        <b>There are three parts:</b> Render hosts the website and upload API; Supabase stores
        public readings and activity. The ESP32 can upload directly over Wi-Fi; the APK also
        relays readings over Bluetooth as a fallback.
      </div>

      <div className="guide-steps">
        <section className="guide-card">
          <div className="guide-step-number">01</div>
          <div>
            <h2>Create the Supabase table</h2>
            <ol>
              <li>Create a project at <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com/dashboard</a>.</li>
              <li>Open <b>SQL Editor → New query</b> and run the project's <a href="https://github.com/Devon35K/AirWatchIoTMonitoringPlatform/blob/main/supabase/schema.sql" target="_blank" rel="noreferrer">schema.sql</a> once.</li>
              <li>Run <code>supabase/cloud-history-migration.sql</code> to create cloud activity tables and idempotent reading uploads.</li>
              <li>In <b>Table Editor</b>, confirm that <code>airwatch_readings</code> exists. The Render API writes readings; dashboard visitors can view them.</li>
            </ol>
            <p className="guide-note">If the table already exists, run <code>supabase/public-dashboard-migration.sql</code> too.</p>
          </div>
        </section>

        <section className="guide-card">
          <div className="guide-step-number">02</div>
          <div>
            <h2>Create the Render website</h2>
            <ol>
              <li>Push the project to the GitHub <code>main</code> branch.</li>
              <li>In <a href="https://dashboard.render.com" target="_blank" rel="noreferrer">Render</a>, select <b>New + → Blueprint</b> and connect this repository.</li>
              <li>Choose <code>main</code> and keep the Blueprint path as <code>render.yaml</code>. Deploy the Blueprint and wait for both services to show <b>Live</b>.</li>
              <li>Copy the <code>airwatch-dashboard</code> URL and <code>airwatch-api</code> URL separately.</li>
            </ol>
          </div>
        </section>

        <section className="guide-card">
          <div className="guide-step-number">03</div>
          <div>
            <h2>Configure the Render API</h2>
            <p>In Supabase, get the Project URL and service-role key. In Render, open <b>airwatch-api → Environment</b> and set:</p>
            <pre><code>{`SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
AIRWATCH_DEVICE_TOKEN=YOUR_LONG_RANDOM_TOKEN
AIRWATCH_ALLOWED_ORIGINS=https://YOUR_DASHBOARD.onrender.com`}</code></pre>
            <p className="guide-note">Keep the service-role key only on Render. The device token is included in the APK and can be extracted, so rotate it if the APK is widely distributed.</p>
            <p>In <b>airwatch-dashboard → Environment</b>, set <code>VITE_AIRWATCH_CLOUD_ENABLED=true</code> and <code>VITE_AIRWATCH_CLOUD_API_URL</code> to the API service URL. Save and redeploy.</p>
          </div>
        </section>

        <section className="guide-card">
          <div className="guide-step-number">04</div>
          <div>
            <h2>Keep the readings public</h2>
            <p>The website does not require an account to read the public dashboard. Do not send private or identifying information in sensor fields.</p>
          </div>
        </section>

        <section className="guide-card">
          <div className="guide-step-number">05</div>
          <div>
            <h2>Build and publish the APK</h2>
            <p>On your Windows computer, copy <code>.env.example</code> to <code>.env</code>, set the Render API URL and the same device token configured on Render, then run:</p>
            <pre><code>{`pnpm install --frozen-lockfile
pnpm run build:apk
New-Item -ItemType Directory -Force public\\downloads
Copy-Item android\\app\\build\\outputs\\apk\\debug\\app-debug.apk public\\downloads\\airwatch.apk -Force`}</code></pre>
            <p>Commit and push the updated APK at <code>public/downloads/airwatch.apk</code> to <code>main</code>. Render will redeploy the site and include the download.</p>
            <p className="guide-note">Keep <code>.env</code> private. Never include the Supabase service-role key in the APK.</p>
          </div>
        </section>

        <section className="guide-card">
          <div className="guide-step-number">06</div>
          <div>
            <h2>Test the complete flow</h2>
            <ol>
              <li>Open the public Render dashboard; no account is required to view readings.</li>
              <li>Install the APK. No account page is required; it connects over BLE and uploads valid readings about every 30 seconds when online.</li>
              <li>Copy <code>firmware/cloud_secrets.example.h</code> to <code>firmware/cloud_secrets.h</code>, set the Render API URL and device token, then compile and flash the firmware.</li>
              <li>Configure the ESP32 Wi-Fi from APK Settings. The ESP32 uploads readings directly while online; the phone relay is an optional fallback.</li>
              <li>Check Supabase's readings and activity tables, then confirm the website's Historical measurements page shows readings and device activity.</li>
            </ol>
          </div>
        </section>
      </div>

      <section className="guide-troubleshooting">
        <h2>If deployment fails</h2>
        <ul>
          <li>For <code>ERR_PNPM_OUTDATED_LOCKFILE</code>, update and push <code>pnpm-lock.yaml</code> with the package changes.</li>
          <li>If the APK link returns 404, make sure <code>public/downloads/airwatch.apk</code> is in GitHub <code>main</code> and redeploy.</li>
          <li>If no readings appear, check the API URL and device token in the APK, Render API logs, and the Supabase project URL.</li>
        </ul>
      </section>
    </div>
  );
}
