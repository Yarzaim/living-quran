import type { LanguageCode } from "@/types/surah";

export interface UiStrings {
  appName: string;
  close: string;
  done: string;
  cancel: string;
  confirm: string;
  retry: string;
  undo: string;
  edit: string;
  // Home
  weeklyRhythm: string;
  dayVisited: string;
  daysVisited: string;
  ayahs: string;
  surahSingular: string;
  surahs: string;
  saved: string;
  journal: string;
  dayLabels: [string, string, string, string, string, string, string];
  searchPlaceholderHome: string;
  tabContinue: string;
  tabNamaz: string;
  tabMoments: string;
  lastRead: string;
  continueReadingHeading: string;
  dayShort: string;
  beginReading: string;
  resumePrefix: string;
  quickJump: string;
  surahsCountLabel: string;
  paraJuzCountLabel: string;
  preliveLiveHint: string;
  showAllSurahs: string;
  showFewerSurahs: string;
  productionOnly: string;
  productionShort: string;
  availableOnProduction: string;
  openInReader: string;
  startsAt: string;
  // Namaz
  namazHeading: string;
  namazSubheading: string;
  recitedEveryRakah: string;
  coreSalahPhrases: string;
  last10ShortSurahs: string;
  liveOnProduction: string;
  // Moments
  momentsHeading: string;
  momentsSubheading: string;
  whyThisBringsComfort: string;
  loadingVerse: string;
  // Search
  searchTitle: string;
  searchSubtitle: string;
  searchInputPlaceholder: string;
  searchAriaLabel: string;
  recentSearches: string;
  quickVerses: string;
  exploreTopics: string;
  filterAll: string;
  filterVerses: string;
  filterSurahs: string;
  filterSaved: string;
  filterTopics: string;
  showingResultsFor: string;
  loadMoreResults: string;
  showingLabel: string;
  quickExamples: string;
  directVerseJump: string;
  jumpTo: string;
  yourBookmarksAndJournal: string;
  momentsAndNamaz: string;
  quranVerses: string;
  noMatchingVerses: string;
  preliveSearchNotice: string;
  // Bookmarks & Journal
  savedAndJournalTitle: string;
  bookmarksTab: string;
  journalTab: string;
  resumeReading: string;
  savedBookmarksHeading: string;
  sortRecent: string;
  sortSurahOrder: string;
  addNote: string;
  editNote: string;
  noBookmarksTitle: string;
  noBookmarksHint: string;
  privateDeviceOnly: string;
  journalEmptyTitle: string;
  journalEmptyHint: string;
  removedLabel: string;
  // Reader
  makki: string;
  madani: string;
  listen: string;
  pause: string;
  contextLabel: string;
  audioAndTimeline: string;
  loadNext50: string;
  loadRemainingPrefix: string;
  loadingNextAyahs: string;
  tapWordHint: string;
  // Story Card Digest
  moodAndSetting: string;
  coreMessage: string;
  reflectToday: string;
  shareAyahCard: string;
  privateJournalLabel: string;
  savedPrivately: string;
  journalPlaceholder: string;
  draftScholarPending: string;
  // Tafsir
  chapterOverviewHeading: string;
  // Word Tooltip
  arabicRootHeading: string;
  wordGlossEnTag: string;
  // Audio & Timeline Sheet
  speedLabel: string;
  repeatLabel: string;
  reciterLabel: string;
  selectReciterTitle: string;
  selectReciterSubtitle: string;
  sleepTimerLabel: string;
  endOfSurahLabel: string;
  ayahLoopLabel: string;
  wholeSurahLabel: string;
  fromLabel: string;
  toLabel: string;
  passLabel: string;
  ayahWord: string;
  ofWord: string;
  revelationTimelineHeading: string;
  offLabel: string;
  onLabel: string;
  currentAyahLabel: string;
  ayahRangeLabel: string;
  repeatCountLabel: string;
  stopsAfterSurah: string;
  // Surah Picker
  surahPickerSubtitlePrelive: string;
  surahPickerSubtitleProd: string;
  surahSearchPlaceholder: string;
  allFilter: string;
  savedAtAyahLabel: string;
  // Settings
  settingsTitle: string;
  settingsSubtitle: string;
  settingsSecLanguage: string;
  settingsSecTypography: string;
  settingsSecTheme: string;
  settingsSecAudio: string;
  settingsSecDisplay: string;
  settingsSecData: string;
  interfaceLanguage: string;
  showTranslation: string;
  showTranslationHint: string;
  showPronunciation: string;
  showPronunciationHint: string;
  enTranslation: string;
  urTranslation: string;
  enTafsir: string;
  urTafsir: string;
  livePreviewLabel: string;
  arabicScript: string;
  scriptAuto: string;
  scriptUthmani: string;
  scriptIndopak: string;
  arabicFontSize: string;
  translationFontSize: string;
  lineSpacing: string;
  spacingCompact: string;
  spacingComfortable: string;
  spacingAiry: string;
  showBismillah: string;
  paletteTheme: string;
  themeAuto: string;
  themeMakki: string;
  themeMadani: string;
  themeObsidian: string;
  themeParchment: string;
  ambientGlow: string;
  reducedMotion: string;
  reducedMotionHint: string;
  playbackSpeed: string;
  autoScroll: string;
  autoScrollHint: string;
  autoAdvance: string;
  autoAdvanceHint: string;
  showMoodTags: string;
  dataProvider: string;
  clearProgressCache: string;
  cleared: string;
  resetAllSettings: string;
  resetConfirmPrompt: string;
  creditsAttribution: string;
  selectEditionSubtitle: string;
  exportJson: string;
  importJson: string;
  offlineBanner: string;
  offlineCacheLabel: string;
  offlineCacheEmpty: string;
  offlineCacheCount: string;
  clearLabel: string;
  // Share Card
  textCardMode: string;
  audioClipMode: string;
  saveShareCard: string;
  exportAudioClip: string;
  // Phase 1+ Rebuild Plain-Language Keys (Sentence Case, EN / Roman / Urdu)
  startReading: string;
  ayahForToday: string;
  allSurahsAndJuz: string;
  understandYourSalah: string;
  findByMoment: string;
  savedAndNotes: string;
  readOnPrefix: string;
  dayThisWeek: string;
  daysThisWeek: string;
  comingSoon: string;
  lastReadAyahPrefix: string;
  notYetScholarReviewed: string;
  readingDisplayTitle: string;
  languageLabel: string;
  languageRomanLabel: string;
  textSizeLabel: string;
  themeLabel: string;
  themeDarkLabel: string;
  themeParchmentLabel: string;
  themeMadaniLabel: string;
  understandLabel: string;
  understandTabMeaning: string;
  understandTabTafsir: string;
  understandTabNote: string;
  playFromHere: string;
  saveLabel: string;
  shareLabel: string;
  previousWord: string;
  nextWord: string;
  tapWordHintOnce: string;
  settingsGroupReading: string;
  settingsGroupAudio: string;
  settingsGroupData: string;
  advancedLabel: string;
  backLabel: string;
  juzTabLabel: string;
  // Bilingual Audio Mode & Offline Downloads
  audioModeLabel: string;
  audioModeArabic: string;
  audioModeArabicEn: string;
  audioModeArabicUr: string;
  audioModeEn: string;
  audioModeUr: string;
  englishNarratorLabel: string;
  urduNarratorLabel: string;
  offlineTextPackLabel: string;
  downloadAll114: string;
  downloadingSurahs: string;
  clearOfflineData: string;
  storageUsedLabel: string;
  offlineSurahAudioLabel: string;
  savedOfflineLabel: string;
  loadErrorMessage: string;
  searchErrorMessage: string;
  shareTooLongMessage: string;
}

const EN_STRINGS: UiStrings = {
  appName: "Living Quran",
  close: "Close",
  done: "Done",
  cancel: "Cancel",
  confirm: "Confirm",
  retry: "Retry",
  undo: "Undo",
  edit: "Edit",
  weeklyRhythm: "Weekly Rhythm",
  dayVisited: "day visited",
  daysVisited: "days visited",
  ayahs: "Ayahs",
  surahSingular: "Surah",
  surahs: "Surahs",
  saved: "Saved",
  journal: "Journal",
  dayLabels: ["S", "M", "T", "W", "T", "F", "S"],
  searchPlaceholderHome: "Search ayahs, 2:255, Surahs, or notes…",
  tabContinue: "Continue",
  tabNamaz: "Namaz",
  tabMoments: "Moments",
  lastRead: "Last Read",
  continueReadingHeading: "Continue Reading",
  dayShort: "d",
  beginReading: "Begin Reading",
  resumePrefix: "Resume",
  quickJump: "Quick Jump",
  surahsCountLabel: "Surahs (114)",
  paraJuzCountLabel: "Para / Juz (30)",
  preliveLiveHint: "Prelive: 1–2 live",
  showAllSurahs: "Show all 114 Surahs",
  showFewerSurahs: "Show fewer Surahs",
  productionOnly: "Coming soon",
  productionShort: "Coming soon",
  availableOnProduction: "Coming soon",
  openInReader: "Open in Reader",
  startsAt: "Starts",
  namazHeading: "Understand Your Daily Salah",
  namazSubheading: "A calm 5-minute refresher on the words you recite in every prayer.",
  recitedEveryRakah: "Recited in every rak'ah",
  coreSalahPhrases: "Core Salah Phrases",
  last10ShortSurahs: "Last 10 Short Surahs (105–114)",
  liveOnProduction: "Live on Production",
  momentsHeading: "How is your heart today?",
  momentsSubheading: "Choose what you are carrying and sit with a verse that speaks to it.",
  whyThisBringsComfort: "Why this brings comfort",
  loadingVerse: "Loading verse",
  searchTitle: "Search Quran",
  searchSubtitle: "Ayahs, 2:255, Surahs, Bookmarks & Journal",
  searchInputPlaceholder: "Try 2:255, sabr, kursi, mercy…",
  searchAriaLabel: "Search Quran",
  recentSearches: "Recent Searches",
  quickVerses: "Quick Verses",
  exploreTopics: "Explore Topics",
  filterAll: "All",
  filterVerses: "Verses",
  filterSurahs: "Surahs",
  filterSaved: "Saved",
  filterTopics: "Topics",
  showingResultsFor: "Showing results for",
  loadMoreResults: "Load more results",
  showingLabel: "Showing",
  quickExamples: "Quick examples",
  directVerseJump: "Direct Verse Jump",
  jumpTo: "Jump to",
  yourBookmarksAndJournal: "Your Bookmarks & Journal",
  momentsAndNamaz: "Moments & Namaz",
  quranVerses: "Quran Verses",
  noMatchingVerses: "No matching verses found.",
  preliveSearchNotice:
    "Prelive search scope is limited to Surahs 1–2 — full 114-Surah search activates with Production keys.",
  savedAndJournalTitle: "Saved & Journal",
  bookmarksTab: "Bookmarks",
  journalTab: "Journal",
  resumeReading: "Resume Reading",
  savedBookmarksHeading: "Saved Bookmarks",
  sortRecent: "Recent",
  sortSurahOrder: "Surah Order",
  addNote: "+ Add note",
  editNote: "Edit note",
  noBookmarksTitle: "No bookmarks yet",
  noBookmarksHint: "Tap any ayah to bookmark it.",
  privateDeviceOnly: "Stored privately on this device only.",
  journalEmptyTitle: "Your private journal is quiet",
  journalEmptyHint: "Open Context on any ayah to write a personal reflection.",
  removedLabel: "Removed",
  makki: "Makki",
  madani: "Madani",
  listen: "Listen",
  pause: "Pause",
  contextLabel: "Context",
  audioAndTimeline: "Audio & Timeline",
  loadNext50: "Load next 50 ayahs",
  loadRemainingPrefix: "Load remaining",
  loadingNextAyahs: "Loading next ayahs…",
  tapWordHint: "Tap any Arabic word for meaning & root",
  moodAndSetting: "Mood & Setting",
  coreMessage: "Core Message",
  reflectToday: "Reflect Today",
  shareAyahCard: "Share Ayah Card",
  privateJournalLabel: "Private Journal",
  savedPrivately: "Saved privately",
  journalPlaceholder: "How did this connect with you today?",
  draftScholarPending: "Not yet scholar-reviewed",
  chapterOverviewHeading: "Chapter Overview & Context",
  arabicRootHeading: "Arabic Root",
  wordGlossEnTag: "EN gloss",
  speedLabel: "Speed",
  repeatLabel: "Repeat",
  reciterLabel: "Reciter",
  selectReciterTitle: "Select Reciter",
  selectReciterSubtitle: "Live Quran Foundation reciters",
  sleepTimerLabel: "Sleep Timer",
  endOfSurahLabel: "End of Surah",
  ayahLoopLabel: "Repeat & Hifz Loop",
  wholeSurahLabel: "Whole Surah",
  fromLabel: "From",
  toLabel: "To",
  passLabel: "Pass",
  ayahWord: "Ayah",
  ofWord: "of",
  revelationTimelineHeading: "Revelation Timeline",
  offLabel: "Off",
  onLabel: "On",
  currentAyahLabel: "Current Ayah",
  ayahRangeLabel: "Ayah Range",
  repeatCountLabel: "Repeat Count",
  stopsAfterSurah: "Stops after Surah",
  surahPickerSubtitlePrelive: "Prelive: Surahs 1–2 live · All 114 unlock on Production",
  surahPickerSubtitleProd: "All 114 chapters · Live Quran Foundation",
  surahSearchPlaceholder: "Search all 114 Surahs by name or number…",
  allFilter: "All (114)",
  savedAtAyahLabel: "Saved at Ayah",
  settingsTitle: "Settings",
  settingsSubtitle: "Preferences apply instantly and save locally",
  settingsSecLanguage: "Language & Editions",
  settingsSecTypography: "Script & Typography",
  settingsSecTheme: "Theme & Atmosphere",
  settingsSecAudio: "Audio & Playback",
  settingsSecDisplay: "Display & Seerah",
  settingsSecData: "Data, Storage & Credits",
  interfaceLanguage: "Interface Language",
  showTranslation: "Show Translation",
  showTranslationHint: "Turn off for focused Arabic-only reading",
  showPronunciation: "Show Pronunciation (Transliteration)",
  showPronunciationHint: "Pronunciation — not Roman Urdu translation",
  enTranslation: "English Translation",
  urTranslation: "Urdu Translation",
  enTafsir: "English Tafsir",
  urTafsir: "Urdu Tafsir",
  livePreviewLabel: "Live Preview",
  arabicScript: "Arabic Script",
  scriptAuto: "Auto",
  scriptUthmani: "Uthmani",
  scriptIndopak: "IndoPak Nastaleeq",
  arabicFontSize: "Arabic Font Size",
  translationFontSize: "Translation Font Size",
  lineSpacing: "Line Spacing",
  spacingCompact: "Compact",
  spacingComfortable: "Comfortable",
  spacingAiry: "Airy",
  showBismillah: "Show Bismillah",
  paletteTheme: "Palette Theme",
  themeAuto: "Auto by Era",
  themeMakki: "Makki Gold",
  themeMadani: "Madani Emerald",
  themeObsidian: "Pure Obsidian",
  themeParchment: "Warm Parchment",
  ambientGlow: "Ambient Background Glow",
  reducedMotion: "Reduced Motion",
  reducedMotionHint: "Disables springs and heavy blurs for smoother performance",
  playbackSpeed: "Playback Speed",
  autoScroll: "Auto-scroll active ayah",
  autoScrollHint: "Gently keeps the reciting verse in view",
  autoAdvance: "Auto-advance to next ayah",
  autoAdvanceHint: "Continue reciting seamlessly through the Surah",
  showMoodTags: "Show Mood Tags",
  dataProvider: "Data Provider",
  clearProgressCache: "Clear Saved Progress & Cache",
  cleared: "Cleared",
  resetAllSettings: "Reset All Settings",
  resetConfirmPrompt: "Reset all preferences?",
  creditsAttribution: "Credits & Attribution",
  selectEditionSubtitle: "Select live Quran Foundation edition",
  exportJson: "Export JSON",
  importJson: "Import JSON",
  offlineBanner: "Offline · Showing saved Surahs",
  offlineCacheLabel: "Offline Cache",
  offlineCacheEmpty: "No saved pages yet",
  offlineCacheCount: "saved responses",
  clearLabel: "Clear",
  textCardMode: "Image",
  audioClipMode: "Audio clip",
  saveShareCard: "Save or share",
  exportAudioClip: "Export audio clip",
  startReading: "Start reading",
  ayahForToday: "Ayah for today",
  allSurahsAndJuz: "All Surahs and Juz",
  understandYourSalah: "Understand your Salah",
  findByMoment: "Find by moment",
  savedAndNotes: "Saved and notes",
  readOnPrefix: "Read on",
  dayThisWeek: "day this week",
  daysThisWeek: "days this week",
  comingSoon: "Coming soon",
  lastReadAyahPrefix: "Last read: ayah",
  notYetScholarReviewed: "Not yet scholar-reviewed",
  readingDisplayTitle: "Reading display",
  languageLabel: "Language",
  languageRomanLabel: "Roman",
  textSizeLabel: "Text size",
  themeLabel: "Theme",
  themeDarkLabel: "Dark",
  themeParchmentLabel: "Parchment",
  themeMadaniLabel: "Madani",
  understandLabel: "Understand",
  understandTabMeaning: "Meaning",
  understandTabTafsir: "Tafsir",
  understandTabNote: "My note",
  playFromHere: "Play from here",
  saveLabel: "Save",
  shareLabel: "Share",
  previousWord: "Previous word",
  nextWord: "Next word",
  tapWordHintOnce: "Tap any word to see its meaning",
  settingsGroupReading: "Reading",
  settingsGroupAudio: "Audio",
  settingsGroupData: "Your data",
  advancedLabel: "Advanced",
  backLabel: "Back",
  juzTabLabel: "Juz",
  audioModeLabel: "Audio mode",
  audioModeArabic: "Arabic only",
  audioModeArabicEn: "Arabic + English",
  audioModeArabicUr: "Arabic + Urdu",
  audioModeEn: "English only",
  audioModeUr: "Urdu only",
  englishNarratorLabel: "English narrator",
  urduNarratorLabel: "Urdu narrator",
  offlineTextPackLabel: "Offline Quran text (114 surahs)",
  downloadAll114: "Download all 114 surahs",
  downloadingSurahs: "Downloading",
  clearOfflineData: "Clear offline data",
  storageUsedLabel: "Device storage",
  offlineSurahAudioLabel: "Offline audio for this surah",
  savedOfflineLabel: "Saved offline",
  loadErrorMessage: "Could not load this surah. Check your connection and try again.",
  searchErrorMessage: "Could not complete your search right now. Please try again.",
  shareTooLongMessage:
    "This selection is too long to stay readable on a share card. Try Arabic only, Translation only, or a shorter ayah.",
};

const ROMAN_STRINGS: UiStrings = {
  ...EN_STRINGS,
  close: "Band karein",
  done: "Mukammal",
  cancel: "Mansookh",
  confirm: "Tasdeeq",
  retry: "Dobara koshish",
  undo: "Wapas karein",
  edit: "Tabdeel karein",
  weeklyRhythm: "Haftawar Tasalsul",
  dayVisited: "din haziri",
  daysVisited: "din haziri",
  ayahs: "Ayat",
  surahSingular: "Surah",
  surahs: "Suratein",
  saved: "Mehfooz",
  journal: "Journal",
  dayLabels: ["S", "M", "T", "W", "T", "F", "S"],
  searchPlaceholderHome: "Ayat, 2:255, Surah ya notes talash karein…",
  tabContinue: "Tilawat",
  tabNamaz: "Namaz",
  tabMoments: "Kaifiyat",
  lastRead: "Aakhiri Tilawat",
  continueReadingHeading: "Tilawat Jari Rakhein",
  dayShort: "d",
  beginReading: "Tilawat Shuru Karein",
  resumePrefix: "Jari rakhein",
  quickJump: "Fori Rasai",
  surahsCountLabel: "Suratein (114)",
  paraJuzCountLabel: "Para / Juz (30)",
  showAllSurahs: "Tamam 114 Suratein dekhein",
  showFewerSurahs: "Kam Suratein dekhein",
  openInReader: "Reader mein kholein",
  namazHeading: "Apni Rozmarra Namaz Samjhein",
  namazSubheading: "5 minute ka sukoon-bhara khulasa — namaz ke alfaaz aur dil ki kaifiyat.",
  recitedEveryRakah: "Har rak'at mein parhi jati hai",
  coreSalahPhrases: "Namaz ke bunyadi azkar",
  last10ShortSurahs: "Aakhiri 10 Chhoti Suratein (105–114)",
  momentsHeading: "Aaj dil ki kaifiyat kya hai?",
  momentsSubheading: "Apni kaifiyat chunein aur Quran ki tasalli parhein.",
  whyThisBringsComfort: "Dil ki Tasalli",
  searchTitle: "Quran Talash",
  searchSubtitle: "Ayat, 2:255, Suratein, Bookmarks aur Journal",
  searchInputPlaceholder: "2:255, sabr, kursi, rehmat likhein…",
  searchAriaLabel: "Quran Talash Karein",
  recentSearches: "Haaliya Talash",
  quickVerses: "Fori Ayat",
  exploreTopics: "Mauzuaat",
  filterAll: "Sab",
  filterVerses: "Ayat",
  filterSurahs: "Suratein",
  filterSaved: "Mehfooz",
  filterTopics: "Mauzuaat",
  showingResultsFor: "Nataij baraye",
  loadMoreResults: "Mazeed nataij dekhein",
  showingLabel: "Nataij",
  quickExamples: "Fori misalein",
  directVerseJump: "Seedha Ayat par Jayein",
  jumpTo: "Kholein",
  yourBookmarksAndJournal: "Aap ke Bookmarks aur Journal",
  momentsAndNamaz: "Kaifiyat aur Namaz",
  quranVerses: "Qurani Ayat",
  preliveSearchNotice:
    "Prelive talash sirf Surah 1–2 tak mehdood hai — tamam 114 Suraton ki talash Production keys se shuru hogi.",
  savedAndJournalTitle: "Mehfooz aur Journal",
  resumeReading: "Tilawat Jari Rakhein",
  savedBookmarksHeading: "Mehfooz Ayat",
  sortRecent: "Haaliya",
  sortSurahOrder: "Surah Tarteeb",
  addNote: "+ Note likhein",
  editNote: "Note badlein",
  noBookmarksTitle: "Abhi koi bookmark nahi",
  noBookmarksHint: "Kisi bhi ayat par tap kar ke mehfooz karein.",
  privateDeviceOnly: "Sirf aap ke device par mehfooz rehta hai.",
  journalEmptyTitle: "Aap ka zati journal khali hai",
  journalEmptyHint: "Kisi bhi ayat ka Pas-e-Manzar khol kar apna khayal likhein.",
  removedLabel: "Hata diya gaya",
  listen: "Sunein",
  pause: "Rokein",
  contextLabel: "Pas-e-Manzar",
  audioAndTimeline: "Audio aur Timeline",
  loadNext50: "Agli 50 ayat load karein",
  loadRemainingPrefix: "Baqi load karein",
  loadingNextAyahs: "Agli ayat load ho rahi hain…",
  tapWordHint: "Lafz ka maani aur root dekhne ke liye kisi Arbi lafz par tap karein",
  moodAndSetting: "Kis Haal Mein Aayi?",
  coreMessage: "Seedha Paigham",
  reflectToday: "Aaj Ka Sabaq",
  shareAyahCard: "Ayat Card Share Karein",
  privateJournalLabel: "Zati Journal",
  savedPrivately: "Mehfooz ho gaya",
  journalPlaceholder: "Ye baat aaj mujh se kaise juri?",
  draftScholarPending: "Abhi aalim ki tasdeeq baqi hai",
  chapterOverviewHeading: "Surah ka Taaruf aur Pas-e-Manzar",
  arabicRootHeading: "Arbi Maadah (Root)",
  speedLabel: "Raftar",
  repeatLabel: "Duhrai",
  reciterLabel: "Qari",
  selectReciterTitle: "Qari Chunein",
  selectReciterSubtitle: "Live Quran Foundation Qari",
  sleepTimerLabel: "Sleep Timer",
  endOfSurahLabel: "Surah ke Ikhtitam par",
  ayahLoopLabel: "Duhrai aur Hifz Loop",
  wholeSurahLabel: "Poori Surah",
  fromLabel: "Se",
  toLabel: "Tak",
  passLabel: "Daur",
  ayahWord: "Ayat",
  ofWord: "az",
  revelationTimelineHeading: "Nuzool-e-Wahi Timeline",
  offLabel: "Band",
  onLabel: "On",
  currentAyahLabel: "Maujooda Ayat",
  ayahRangeLabel: "Ayat Range",
  repeatCountLabel: "Tadad",
  surahSearchPlaceholder: "Naam ya number se 114 Suratein talash karein…",
  savedAtAyahLabel: "Ayat par mehfooz",
  settingsTitle: "Settings",
  settingsSubtitle: "Tabdeelian foran laagu aur mehfooz hoti hain",
  settingsSecLanguage: "Zuban aur Tarajim",
  settingsSecTypography: "Rasm-ul-Khat aur Font",
  settingsSecTheme: "Theme aur Rang",
  settingsSecAudio: "Audio aur Tilawat",
  settingsSecDisplay: "Display aur Seerah",
  settingsSecData: "Data, Backup aur Maakhiz",
  interfaceLanguage: "App ki Zuban",
  showTranslation: "Tarjuma Dikhayein",
  showTranslationHint: "Sirf Arbi tilawat ke liye band karein",
  showPronunciation: "Talaffuz (Transliteration) Dikhayein",
  showPronunciationHint: "Sirf talaffuz — Roman Urdu tarjuma nahi",
  enTranslation: "English Tarjuma",
  urTranslation: "Urdu Tarjuma",
  enTafsir: "English Tafsir",
  urTafsir: "Urdu Tafsir",
  livePreviewLabel: "Live Namoona",
  arabicScript: "Arbi Rasm-ul-Khat",
  scriptAuto: "Auto",
  scriptUthmani: "Usmani",
  scriptIndopak: "IndoPak Nastaleeq",
  arabicFontSize: "Arbi Font Size",
  translationFontSize: "Tarjuma Font Size",
  lineSpacing: "Satar ka Fasla",
  spacingCompact: "Qareeb",
  spacingComfortable: "Munasib",
  spacingAiry: "Khula",
  showBismillah: "Bismillah Dikhayein",
  paletteTheme: "Theme ka Rang",
  themeAuto: "Daur ke Mutabiq",
  themeMakki: "Makki Gold",
  themeMadani: "Madani Emerald",
  themeObsidian: "Khalis Obsidian",
  themeParchment: "Warm Parchment",
  ambientGlow: "Halka Ambient Glow",
  reducedMotion: "Kam Harakat (Reduced Motion)",
  reducedMotionHint: "Behtar battery aur tez performance ke liye",
  playbackSpeed: "Tilawat ki Raftar",
  autoScroll: "Active Ayat par Auto-scroll",
  autoScrollHint: "Tilawat ke sath ayat nazar mein rakhe",
  autoAdvance: "Agli Ayat par Khud-ba-Khud Jayein",
  autoAdvanceHint: "Surah ki lagatar tilawat jari rakhe",
  showMoodTags: "Mood Tags Dikhayein",
  dataProvider: "Data Provider",
  clearProgressCache: "Mehfooz Progress aur Cache Saaf Karein",
  cleared: "Saaf ho gaya",
  resetAllSettings: "Tamam Settings Reset Karein",
  resetConfirmPrompt: "Tamam tarjeehat reset karein?",
  creditsAttribution: "Maakhiz aur Credits",
  selectEditionSubtitle: "Live Quran Foundation edition chunein",
  offlineBanner: "Offline · Mehfooz Suratein dastyab hain",
  offlineCacheLabel: "Offline Cache",
  offlineCacheEmpty: "Abhi koi page mehfooz nahi",
  offlineCacheCount: "mehfooz safhaat",
  clearLabel: "Saaf karein",
  textCardMode: "Tasveer",
  audioClipMode: "Audio clip",
  saveShareCard: "Mehfooz ya share karein",
  exportAudioClip: "Audio clip export karein",
  startReading: "Tilawat shuru karein",
  ayahForToday: "Aaj ki ayat",
  allSurahsAndJuz: "Tamam Suratein aur Juz",
  understandYourSalah: "Apni namaz samjhein",
  findByMoment: "Kaifiyat ke mutabiq",
  savedAndNotes: "Mehfooz aur notes",
  readOnPrefix: "Is hafte parha",
  dayThisWeek: "din",
  daysThisWeek: "din",
  comingSoon: "Jald dastyab",
  lastReadAyahPrefix: "Aakhiri tilawat: ayat",
  notYetScholarReviewed: "Abhi aalim ki tasdeeq baqi hai",
  readingDisplayTitle: "Tilawat ki zahiri shakal",
  languageLabel: "Zuban",
  languageRomanLabel: "Roman",
  textSizeLabel: "Text size",
  themeLabel: "Theme",
  themeDarkLabel: "Dark",
  themeParchmentLabel: "Parchment",
  themeMadaniLabel: "Madani",
  understandLabel: "Samjhein",
  understandTabMeaning: "Mafhoom",
  understandTabTafsir: "Tafsir",
  understandTabNote: "Mera note",
  playFromHere: "Yahan se chalayein",
  saveLabel: "Mehfooz",
  shareLabel: "Share",
  previousWord: "Pichla lafz",
  nextWord: "Agla lafz",
  tapWordHintOnce: "Maani dekhne ke liye kisi lafz par tap karein",
  settingsGroupReading: "Tilawat",
  settingsGroupAudio: "Audio",
  settingsGroupData: "Aap ka data",
  advancedLabel: "Mazeed",
  backLabel: "Wapas",
  juzTabLabel: "Juz",
  audioModeLabel: "Audio ka andaz",
  audioModeArabic: "Sirf Arbi",
  audioModeArabicEn: "Arbi + English",
  audioModeArabicUr: "Arbi + Urdu",
  audioModeEn: "Sirf English",
  audioModeUr: "Sirf Urdu",
  englishNarratorLabel: "English awaaz",
  urduNarratorLabel: "Urdu awaaz",
  offlineTextPackLabel: "Offline Quran matan (114 suratein)",
  downloadAll114: "Tamam 114 suratein download karein",
  downloadingSurahs: "Download ho raha hai",
  clearOfflineData: "Offline data saaf karein",
  storageUsedLabel: "Device storage",
  offlineSurahAudioLabel: "Is surah ki offline audio",
  savedOfflineLabel: "Offline mehfooz",
  loadErrorMessage: "Yeh surah load nahi ho saki. Internet check karein aur dobara koshish karein.",
  searchErrorMessage: "Is waqt talash mukammal nahi ho saki. Dobara koshish karein.",
  shareTooLongMessage:
    "Yeh muntakhab ayat share card par saaf parhne ke liye bohat lambi hai. Sirf Arbi, sirf Tarjuma, ya chhoti ayat chunein.",
};

const UR_STRINGS: UiStrings = {
  appName: "لیونگ قرآن",
  close: "بند کریں",
  done: "مکمل",
  cancel: "منسوخ",
  confirm: "تصدیق",
  retry: "دوبارہ کوشش",
  undo: "واپس لائیں",
  edit: "ترمیم",
  weeklyRhythm: "ہفتہ وار تسلسل",
  dayVisited: "دن حاضری",
  daysVisited: "دن حاضری",
  ayahs: "آیات",
  surahSingular: "سورت",
  surahs: "سورتیں",
  saved: "محفوظ",
  journal: "جرنل",
  dayLabels: ["اتوار", "پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ"],
  searchPlaceholderHome: "آیات، 2:255، سورتیں یا ذاتی نوٹس تلاش کریں…",
  tabContinue: "تلاوت",
  tabNamaz: "نماز",
  tabMoments: "کیفیات",
  lastRead: "آخری تلاوت",
  continueReadingHeading: "تلاوت جاری رکھیں",
  dayShort: "دن",
  beginReading: "تلاوت شروع کریں",
  resumePrefix: "جاری رکھیں",
  quickJump: "فوری رسائی",
  surahsCountLabel: "سورتیں (114)",
  paraJuzCountLabel: "پارے (30)",
  preliveLiveHint: "پری لائیو: 1–2 دستیاب",
  showAllSurahs: "تمام 114 سورتیں دیکھیں",
  showFewerSurahs: "کم سورتیں دیکھیں",
  productionOnly: "جلد دستیاب",
  productionShort: "جلد دستیاب",
  availableOnProduction: "جلد دستیاب",
  openInReader: "تلاوت میں کھولیں",
  startsAt: "آغاز",
  namazHeading: "اپنی روزمرہ نماز کو سمجھیں",
  namazSubheading: "پانچ منٹ کا پرسکون خلاصہ — ہر رکن کا مفہوم اور دل کی کیفیت۔",
  recitedEveryRakah: "ہر رکعت میں پڑھی جاتی ہے",
  coreSalahPhrases: "نماز کے بنیادی اذکار",
  last10ShortSurahs: "آخری 10 مختصر سورتیں (105–114)",
  liveOnProduction: "پروڈکشن پر لائیو",
  momentsHeading: "آج دل کی کیفیت کیا ہے؟",
  momentsSubheading: "اپنی کیفیت منتخب کریں اور قرآن کی براہِ راست تسلی پڑھیں۔",
  whyThisBringsComfort: "دل کی تسلی",
  loadingVerse: "آیت لوڈ ہو رہی ہے",
  searchTitle: "قرآن تلاش",
  searchSubtitle: "آیات، 2:255، سورتیں، محفوظات اور جرنل",
  searchInputPlaceholder: "مثال: صبر، رحمت یا 2:255 تلاش کریں…",
  searchAriaLabel: "قرآن تلاش کریں",
  recentSearches: "حالیہ تلاش",
  quickVerses: "فوری آیات",
  exploreTopics: "موضوعات",
  filterAll: "سب",
  filterVerses: "آیات",
  filterSurahs: "سورتیں",
  filterSaved: "محفوظ",
  filterTopics: "موضوعات",
  showingResultsFor: "نتائج برائے",
  loadMoreResults: "مزید نتائج دیکھیں",
  showingLabel: "دکھائے گئے",
  quickExamples: "فوری مثالیں",
  directVerseJump: "براہِ راست آیت پر جائیں",
  jumpTo: "کھولیں",
  yourBookmarksAndJournal: "آپ کے محفوظات اور جرنل",
  momentsAndNamaz: "کیفیات اور نماز",
  quranVerses: "قرآنی آیات",
  noMatchingVerses: "کوئی متعلقہ آیت نہیں ملی۔",
  preliveSearchNotice:
    "پری لائیو تلاش صرف سورت 1 تا 2 تک محدود ہے — تمام 114 سورتوں کی تلاش پروڈکشن کیز کے ساتھ فعال ہوگی۔",
  savedAndJournalTitle: "محفوظات اور جرنل",
  bookmarksTab: "محفوظ آیات",
  journalTab: "جرنل",
  resumeReading: "تلاوت جاری رکھیں",
  savedBookmarksHeading: "محفوظ آیات",
  sortRecent: "حالیہ",
  sortSurahOrder: "ترتیبِ سورت",
  addNote: "+ نوٹ لکھیں",
  editNote: "نوٹ بدلیں",
  noBookmarksTitle: "ابھی کوئی آیت محفوظ نہیں",
  noBookmarksHint: "کسی بھی آیت پر ٹیپ کر کے محفوظ کریں۔",
  privateDeviceOnly: "یہ تحریریں صرف آپ کے ڈیوائس پر محفوظ رہتی ہیں۔",
  journalEmptyTitle: "آپ کا ذاتی جرنل خالی ہے",
  journalEmptyHint: "کسی بھی آیت کا پسِ منظر کھول کر اپنا احساس لکھیں۔",
  removedLabel: "ہٹا دیا گیا",
  makki: "مکی",
  madani: "مدنی",
  listen: "سنیں",
  pause: "روکیں",
  contextLabel: "پسِ منظر",
  audioAndTimeline: "آڈیو اور ٹائم لائن",
  loadNext50: "اگلی 50 آیات لوڈ کریں",
  loadRemainingPrefix: "باقی آیات لوڈ کریں",
  loadingNextAyahs: "اگلی آیات لوڈ ہو رہی ہیں…",
  tapWordHint: "معنی اور مادہ دیکھنے کے لیے کسی عربی لفظ پر ٹیپ کریں",
  moodAndSetting: "کس حال میں نازل ہوئی؟",
  coreMessage: "سیدھا پیغام",
  reflectToday: "آج کا سبق",
  shareAyahCard: "آیت کارڈ شیئر کریں",
  privateJournalLabel: "ذاتی جرنل",
  savedPrivately: "محفوظ ہو گیا",
  journalPlaceholder: "آج یہ آیت آپ کے دل سے کیسے جڑی؟",
  draftScholarPending: "ابھی علما کا جائزہ باقی ہے",
  chapterOverviewHeading: "سورت کا تعارف اور پسِ منظر",
  arabicRootHeading: "عربی مادہ",
  wordGlossEnTag: "انگریزی معنی",
  speedLabel: "رفتار",
  repeatLabel: "دہرائی",
  reciterLabel: "قاری",
  selectReciterTitle: "قاری منتخب کریں",
  selectReciterSubtitle: "قرآن فاؤنڈیشن کے لائیو قاری",
  sleepTimerLabel: "سلیپ ٹائمر",
  endOfSurahLabel: "سورت کے آخر پر",
  ayahLoopLabel: "دہرائی اور حفظ لوپ",
  wholeSurahLabel: "مکمل سورت",
  fromLabel: "سے",
  toLabel: "تک",
  passLabel: "مرتبہ",
  ayahWord: "آیت",
  ofWord: "از",
  revelationTimelineHeading: "نزولِ وحی کی ٹائم لائن",
  offLabel: "بند",
  onLabel: "فعال",
  currentAyahLabel: "موجودہ آیت",
  ayahRangeLabel: "آیات کی حد",
  repeatCountLabel: "تعداد",
  stopsAfterSurah: "سورت کے اختتام پر رک جائے گا",
  surahPickerSubtitlePrelive: "پری لائیو: سورت 1–2 لائیو · تمام 114 پروڈکشن پر",
  surahPickerSubtitleProd: "تمام 114 سورتیں · قرآن فاؤنڈیشن",
  surahSearchPlaceholder: "نام یا نمبر سے 114 سورتیں تلاش کریں…",
  allFilter: "تمام (114)",
  savedAtAyahLabel: "محفوظ آیت",
  settingsTitle: "ترتیبات",
  settingsSubtitle: "ترجیحات فوراً لاگو اور محفوظ ہو جاتی ہیں",
  settingsSecLanguage: "زبان اور تراجم",
  settingsSecTypography: "رسم الخط اور فونٹ",
  settingsSecTheme: "تھیم اور ماحول",
  settingsSecAudio: "آڈیو اور تلاوت",
  settingsSecDisplay: "ڈسپلے اور سیرت",
  settingsSecData: "ڈیٹا، بیک اپ اور ماخذ",
  interfaceLanguage: "ایپ کی زبان",
  showTranslation: "ترجمہ دکھائیں",
  showTranslationHint: "صرف عربی تلاوت کے لیے بند کریں",
  showPronunciation: "تلفظ (Transliteration) دکھائیں",
  showPronunciationHint: "صرف تلفظ — رومن اردو ترجمہ نہیں",
  enTranslation: "انگریزی ترجمہ",
  urTranslation: "اردو ترجمہ",
  enTafsir: "انگریزی تفسیر",
  urTafsir: "اردو تفسیر",
  livePreviewLabel: "لائیو نمونہ",
  arabicScript: "عربی رسم الخط",
  scriptAuto: "خودکار",
  scriptUthmani: "عثمانی",
  scriptIndopak: "انڈوپاک نستعلیق",
  arabicFontSize: "عربی فونٹ سائز",
  translationFontSize: "ترجمہ فونٹ سائز",
  lineSpacing: "سطروں کا فاصلہ",
  spacingCompact: "قریب",
  spacingComfortable: "مناسب",
  spacingAiry: "کشادہ",
  showBismillah: "بسم اللہ دکھائیں",
  paletteTheme: "تھیم کا رنگ",
  themeAuto: "دورِ نزول کے مطابق",
  themeMakki: "مکی گولڈ",
  themeMadani: "مدنی زمرد",
  themeObsidian: "خالص آبسیڈین",
  themeParchment: "وارم پارچمنٹ",
  ambientGlow: "ہلکی پس منظر روشنی",
  reducedMotion: "کم حرکت (Reduced Motion)",
  reducedMotionHint: "بہتر بیٹری اور تیز کارکردگی کے لیے",
  playbackSpeed: "تلاوت کی رفتار",
  autoScroll: "موجودہ آیت پر خودکار اسکرول",
  autoScrollHint: "تلاوت کے ساتھ آیت کو سامنے رکھتا ہے",
  autoAdvance: "اگلی آیت پر خودکار منتقلی",
  autoAdvanceHint: "سورت کی مسلسل تلاوت جاری رکھتا ہے",
  showMoodTags: "کیفیاتی ٹیگز دکھائیں",
  dataProvider: "ڈیٹا فراہم کنندہ",
  clearProgressCache: "محفوظ پیش رفت اور کیش صاف کریں",
  cleared: "صاف ہو گیا",
  resetAllSettings: "تمام ترتیبات ری سیٹ کریں",
  resetConfirmPrompt: "تمام ترجیحات ری سیٹ کریں؟",
  creditsAttribution: "ماخذ اور کریڈٹس",
  selectEditionSubtitle: "قرآن فاؤنڈیشن کا لائیو ایڈیشن منتخب کریں",
  exportJson: "بیک اپ محفوظ کریں",
  importJson: "بیک اپ بحال کریں",
  offlineBanner: "آف لائن · محفوظ سورتیں دستیاب ہیں",
  offlineCacheLabel: "آف لائن کیش",
  offlineCacheEmpty: "ابھی کوئی صفحہ محفوظ نہیں",
  offlineCacheCount: "محفوظ صفحات",
  clearLabel: "صاف کریں",
  textCardMode: "تصویر",
  audioClipMode: "آڈیو کلپ",
  saveShareCard: "محفوظ یا شیئر کریں",
  exportAudioClip: "آڈیو کلپ محفوظ کریں",
  startReading: "تلاوت شروع کریں",
  ayahForToday: "آج کی آیت",
  allSurahsAndJuz: "تمام سورتیں اور پارے",
  understandYourSalah: "اپنی نماز سمجھیں",
  findByMoment: "کیفیت کے مطابق",
  savedAndNotes: "محفوظات اور نوٹس",
  readOnPrefix: "اس ہفتے تلاوت",
  dayThisWeek: "دن",
  daysThisWeek: "دن",
  comingSoon: "جلد دستیاب",
  lastReadAyahPrefix: "آخری تلاوت: آیت",
  notYetScholarReviewed: "ابھی علما کا جائزہ باقی ہے",
  readingDisplayTitle: "تلاوت کی ترتیب",
  languageLabel: "زبان",
  languageRomanLabel: "Roman",
  textSizeLabel: "حروف کا سائز",
  themeLabel: "تھیم",
  themeDarkLabel: "تاریک",
  themeParchmentLabel: "کاغذی",
  themeMadaniLabel: "مدنی",
  understandLabel: "سمجھیں",
  understandTabMeaning: "مفہوم",
  understandTabTafsir: "تفسیر",
  understandTabNote: "میرا نوٹ",
  playFromHere: "یہاں سے سنیں",
  saveLabel: "محفوظ",
  shareLabel: "شیئر",
  previousWord: "پچھلا لفظ",
  nextWord: "اگلا لفظ",
  tapWordHintOnce: "معنی دیکھنے کے لیے کسی لفظ پر ٹیپ کریں",
  settingsGroupReading: "تلاوت",
  settingsGroupAudio: "آڈیو",
  settingsGroupData: "آپ کا ڈیٹا",
  advancedLabel: "مزید",
  backLabel: "واپس",
  juzTabLabel: "پارے",
  audioModeLabel: "آڈیو کا انداز",
  audioModeArabic: "صرف عربی",
  audioModeArabicEn: "عربی + انگریزی",
  audioModeArabicUr: "عربی + اردو",
  audioModeEn: "صرف انگریزی",
  audioModeUr: "صرف اردو",
  englishNarratorLabel: "انگریزی آواز",
  urduNarratorLabel: "اردو آواز",
  offlineTextPackLabel: "آف لائن قرآن متن (114 سورتیں)",
  downloadAll114: "تمام 114 سورتیں ڈاؤن لوڈ کریں",
  downloadingSurahs: "ڈاؤن لوڈ ہو رہا ہے",
  clearOfflineData: "آف لائن ڈیٹا صاف کریں",
  storageUsedLabel: "ڈیوائس اسٹوریج",
  offlineSurahAudioLabel: "اس سورت کی آف لائن آڈیو",
  savedOfflineLabel: "آف لائن محفوظ",
  loadErrorMessage: "یہ سورت لوڈ نہیں ہو سکی۔ اپنا انٹرنیٹ چیک کریں اور دوبارہ کوشش کریں۔",
  searchErrorMessage: "اس وقت تلاش مکمل نہیں ہو سکی۔ براہِ کرم دوبارہ کوشش کریں۔",
  shareTooLongMessage:
    "یہ منتخب آیت شیئر کارڈ پر صاف پڑھنے کے لیے بہت طویل ہے۔ صرف عربی، صرف ترجمہ، یا مختصر آیت منتخب کریں۔",
};

const DICTIONARIES: Record<LanguageCode, UiStrings> = {
  en: EN_STRINGS,
  roman: ROMAN_STRINGS,
  ur: UR_STRINGS,
};

export function getUiStrings(lang: LanguageCode): UiStrings {
  return DICTIONARIES[lang] ?? EN_STRINGS;
}
