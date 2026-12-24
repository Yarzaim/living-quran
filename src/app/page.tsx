import { SettingsProvider } from "@/context/SettingsContext";
import { BookmarksProvider } from "@/context/BookmarksContext";
import { JournalProvider } from "@/context/JournalContext";
import { ProgressProvider } from "@/context/ProgressContext";
import { LivingQuranApp } from "@/components/LivingQuranApp";
import { getActiveTranslationAudioSources } from "@/config/translation-audio-sources";

export default function HomePage() {
  const initialTranslationAudioSources = getActiveTranslationAudioSources();

  return (
    <SettingsProvider>
      <BookmarksProvider>
        <JournalProvider>
          <ProgressProvider>
            <LivingQuranApp
              initialTranslationAudioSources={initialTranslationAudioSources}
            />
          </ProgressProvider>
        </JournalProvider>
      </BookmarksProvider>
    </SettingsProvider>
  );
}
