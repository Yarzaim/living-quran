import Link from "next/link";

export const metadata = {
  title: "Privacy Policy — Living Quran",
  description: "How Living Quran handles your reading data, bookmarks, notes, and requests.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--text)] px-5 py-10">
      <article className="mx-auto max-w-2xl space-y-6 leading-relaxed">
        <header className="space-y-2 border-b border-[var(--hairline)] pb-5">
          <Link
            href="/"
            className="text-[13px] font-medium text-[var(--accent)] hover:underline"
          >
            ← Back to Living Quran
          </Link>
          <h1 className="text-2xl font-semibold">Privacy Policy</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Effective date: [INPUT NEEDED: Effective date] · Operator: [INPUT NEEDED: Your name or
            organization]
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">1. Overview</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Living Quran is designed as a private, local-first Quran reading and listening web app.
            It does not require an account or login, does not collect personal profiles, and does
            not run third-party advertising or analytics trackers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">2. Data Stored Only on Your Device</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            The following data is stored strictly inside your browser&apos;s{" "}
            <code className="text-[13px]">localStorage</code> and is never transmitted to our
            servers:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-[14.5px] text-[var(--muted)]">
            <li>
              <strong>Reading preferences:</strong> language, theme, Arabic script, font sizes,
              reciter, audio mode, playback speed, and display toggles.
            </li>
            <li>
              <strong>Bookmarks:</strong> verse references (surah number, ayah number, verse key,
              timestamp, and your optional personal note). Bookmarks do not store Quranic text or
              translation snippets.
            </li>
            <li>
              <strong>Private journal notes:</strong> personal reflections you write on any ayah.
            </li>
            <li>
              <strong>Reading progress:</strong> your last-read verse key and dates you opened the
              app.
            </li>
          </ul>
          <p className="text-[14.5px] text-[var(--muted)]">
            You can export these personal records as a JSON file, re-import them later, or clear
            them at any time from Settings or your browser&apos;s site-data controls.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">3. Quran Content &amp; Audio Requests</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            When you read a surah, search verses, or download audio for offline use, the app sends
            requests to our server routes (<code className="text-[13px]">/api/surah</code>,{" "}
            <code className="text-[13px]">/api/resources</code>,{" "}
            <code className="text-[13px]">/api/search</code>,{" "}
            <code className="text-[13px]">/api/translation-audio-sources</code>,{" "}
            <code className="text-[13px]">/api/audio-proxy</code>), which fetch content from the
            Quran Foundation Content API, QuranicAudio, and EveryAyah.com. Standard hosting access
            logs (such as IP address, request path, and timestamp) may be recorded by our hosting
            provider (Cloudflare Workers) in accordance with their standard infrastructure logging
            policies.
          </p>
          <p className="text-[14.5px] text-[var(--muted)]">
            When you stream audio directly during playback, your device connects directly to{" "}
            <code className="text-[13px]">download.quranicaudio.com</code> (for Arabic recitations)
            and <code className="text-[13px]">everyayah.com</code> (when spoken English or Urdu
            translation audio is selected). Those audio hosts receive standard network request
            information from your device (such as IP address, user agent, and the requested audio
            file) under their own privacy practices.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">4. Temporary Caching &amp; Private Offline Storage</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            To keep reading fast and reduce upstream load, ordinary Quran Foundation API responses
            may be temporarily cached across our server, CDN, and browser Service Worker for
            strictly under 7 days (maximum 6 days from the original upstream fetch); expired entries
            are deleted and never served. If you choose to download Quran text, translations,
            tafsir, or word meanings for offline reading, they are stored locally via Quran
            Foundation Content Sync and synced daily (at least every 7 days when reachable) to apply
            updates and removals. On the Android app, optional user-requested offline Arabic
            recitation and approved English/Urdu translation audio downloads are stored strictly in
            app-private storage with no export and are excluded from Android cloud backups and
            device transfers. You can delete all offline text and audio at any time from Settings
            without affecting your bookmarks or notes. Online translation audio streams use{" "}
            <code className="text-[13px]">Cache-Control: no-store</code>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">5. Share Exports</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Image cards (PNG) and audio clips (MP4/WebM) are rendered locally in your browser on an
            HTML canvas and saved directly to your device. We do not upload or retain exported
            files.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">6. Contact</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            For privacy questions or requests, contact: [INPUT NEEDED: Contact email address].
          </p>
        </section>
      </article>
    </main>
  );
}
