import { SettingsProvider } from "@/context/SettingsContext";
import { BookmarksProvider } from "@/context/BookmarksContext";
import { JournalProvider } from "@/context/JournalContext";
import { ProgressProvider } from "@/context/ProgressContext";
import { LivingQuranApp } from "@/components/LivingQuranApp";

export default function HomePage() {
  return (
    <SettingsProvider>
      <BookmarksProvider>
        <JournalProvider>
          <ProgressProvider>
            <LivingQuranApp />
          </ProgressProvider>
        </JournalProvider>
      </BookmarksProvider>
    </SettingsProvider>
  );
}
