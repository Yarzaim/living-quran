import { SettingsProvider } from "@/context/SettingsContext";
import { BookmarksProvider } from "@/context/BookmarksContext";
import { JournalProvider } from "@/context/JournalContext";
import { ProgressProvider } from "@/context/ProgressContext";
import { OfflineSyncProvider } from "@/context/OfflineSyncContext";
import { LivingQuranApp } from "@/components/LivingQuranApp";
import { getActiveTranslationAudioSources } from "@/config/translation-audio-sources";

export default function HomePage() {
  // Never bundle the audio source registry into the Android static export (APK).
  // On Capacitor builds, pass [] so the app always fetches live from the hosted server.
  const initialTranslationAudioSources =
    process.env.CAPACITOR_BUILD === "1" ? [] : getActiveTranslationAudioSources();

  return (
    <SettingsProvider>
      <OfflineSyncProvider>
        <BookmarksProvider>
          <JournalProvider>
            <ProgressProvider>
              <LivingQuranApp
                initialTranslationAudioSources={initialTranslationAudioSources}
              />
            </ProgressProvider>
          </JournalProvider>
        </BookmarksProvider>
      </OfflineSyncProvider>
    </SettingsProvider>
  );
}
