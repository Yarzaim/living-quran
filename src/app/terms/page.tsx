import Link from "next/link";

export const metadata = {
  title: "Terms of Use — Living Quran",
  description: "Terms of use, content attribution, and disclaimers for Living Quran.",
};

export default function TermsPage() {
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
          <h1 className="text-2xl font-semibold">Terms of Use</h1>
          <p className="text-[13px] text-[var(--muted)]">
            Effective date: [INPUT NEEDED: Effective date] · Operator: [INPUT NEEDED: Your name or
            organization]
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">1. Use of the Service</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Living Quran is provided for personal, non-commercial study, reading, and listening. By
            using this app, you agree to use it respectfully and not attempt to abuse, scrape, or
            disrupt its API routes or upstream providers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">2. Quran Content &amp; Attribution</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Quranic Arabic text, translations, tafsir, word-by-word data, and Arabic recitation
            audio are provided by <strong>Quran Foundation</strong> via the official Quran
            Foundation APIs and Content Sync and remain subject to their respective rights and
            terms. Optional spoken English and Urdu translation audio sources are proxied unaltered
            from <strong>EveryAyah.com</strong>. On Android, user-requested offline Arabic
            recitations and approved English/Urdu translation audio downloads are stored privately
            inside the app for personal offline listening only, are excluded from Android device
            backups, and cannot be exported or redistributed. Any source whose permission is
            revoked or disabled on our server is immediately removed from the app and blocked by our
            proxy.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">3. Locally Authored Notes &amp; Disclaimers</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Short passage summaries, Salah phrase notes, life-moment reflections, and Arabic root
            notes included in the app are provided for general educational reflection only. Entries
            marked <em>&ldquo;Not yet scholar-reviewed&rdquo;</em> have not completed formal
            scholarly review and should not be treated as authoritative religious rulings (fatwa).
            Always consult qualified Islamic scholars for religious guidance.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">4. Your Local Data</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            Your bookmarks, private journal notes, and preferences are stored locally in your
            browser. You are responsible for backing up your notes using the Export JSON feature if
            you wish to preserve them across devices or browser resets.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">5. Availability &amp; Warranty Disclaimer</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            The service is provided &ldquo;as is&rdquo; without warranties of any kind. Upstream
            content availability depends on third-party APIs and may occasionally be interrupted.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">6. Governing Law &amp; Contact</h2>
          <p className="text-[14.5px] text-[var(--muted)]">
            These terms are governed by the laws of [INPUT NEEDED: Governing jurisdiction /
            country]. Questions may be sent to [INPUT NEEDED: Contact email address].
          </p>
        </section>
      </article>
    </main>
  );
}
