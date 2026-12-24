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
  ayahs: string;
  surahSingular: string;
  surahs: string;
  saved: string;
  journal: string;
  searchPlaceholderHome: string;
  lastRead: string;
  continueReadingHeading: string;
  resumePrefix: string;
  productionOnly: string;
  productionShort: string;
  availableOnProduction: string;
  openInReader: string;
  startsAt: string;
  // Namaz
  namazSubheading: string;
  recitedEveryRakah: string;
  coreSalahPhrases: string;
  last10ShortSurahs: string;
  // Moments
  momentsSubheading: string;
  whyThisBringsComfort: string;
  loadingVerse: string;
  // Search
  searchTitle: string;
  searchSubtitle: string;
  searchInputPlaceholder: string;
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
  audioAndTimeline: string;
  loadNext50: string;
  loadRemainingPrefix: string;
  loadingNextAyahs: string;
  // Story Card Digest
  moodAndSetting: string;
  coreMessage: string;
  reflectToday: string;
  shareAyahCard: string;
  savedPrivately: string;
  journalPlaceholder: string;
  // Tafsir
  chapterOverviewHeading: string;
  // Word Tooltip
  arabicRootHeading: string;
  // Audio & Timeline Sheet
  speedLabel: string;
  repeatLabel: string;
  reciterLabel: string;
  selectReciterTitle: string;
  sleepTimerLabel: string;
  endOfSurahLabel: string;
  wholeSurahLabel: string;
  fromLabel: string;
  toLabel: string;
  ayahWord: string;
  ofWord: string;
  offLabel: string;
  onLabel: string;
  currentAyahLabel: string;
  ayahRangeLabel: string;
  // Surah Picker
  surahSearchPlaceholder: string;
  // Settings
  settingsTitle: string;
  showTranslation: string;
  showPronunciation: string;
  showPronunciationHint: string;
  enTranslation: string;
  urTranslation: string;
  enTafsir: string;
  urTafsir: string;
  arabicScript: string;
  scriptUthmani: string;
  scriptIndopak: string;
  arabicFontSize: string;
  translationFontSize: string;
  lineSpacing: string;
  showBismillah: string;
  ambientGlow: string;
  reducedMotion: string;
  playbackSpeed: string;
  autoScroll: string;
  autoAdvance: string;
  showMoodTags: string;
  clearProgressCache: string;
  cleared: string;
  resetAllSettings: string;
  resetConfirmPrompt: string;
  creditsAttribution: string;
  exportJson: string;
  importJson: string;
  offlineBanner: string;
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
  translationAudioFallbackNotice: string;
  shareIncludeTranslationAudio: string;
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
  ayahs: "Ayahs",
  surahSingular: "Surah",
  surahs: "Surahs",
  saved: "Saved",
  journal: "Journal",
  searchPlaceholderHome: "Search ayahs, 2:255, Surahs, or notes…",
  lastRead: "Last Read",
  continueReadingHeading: "Continue Reading",
  resumePrefix: "Resume",
  productionOnly: "Coming soon",
  productionShort: "Coming soon",
  availableOnProduction: "Coming soon",
  openInReader: "Open in Reader",
  startsAt: "Starts",
  namazSubheading: "A calm 5-minute refresher on the words you recite in every prayer.",
  recitedEveryRakah: "Recited in every rak'ah",
  coreSalahPhrases: "Core Salah Phrases",
  last10ShortSurahs: "Last 10 Short Surahs (105–114)",
  momentsSubheading: "Choose what you are carrying and sit with a verse that speaks to it.",
  whyThisBringsComfort: "Why this brings comfort",
  loadingVerse: "Loading verse",
  searchTitle: "Search Quran",
  searchSubtitle: "Ayahs, 2:255, Surahs, Bookmarks & Journal",
  searchInputPlaceholder: "Try 2:255, sabr, kursi, mercy…",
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
  audioAndTimeline: "Audio & Timeline",
  loadNext50: "Load next 50 ayahs",
  loadRemainingPrefix: "Load remaining",
  loadingNextAyahs: "Loading next ayahs…",
  moodAndSetting: "Mood & Setting",
  coreMessage: "Core Message",
  reflectToday: "Reflect Today",
  shareAyahCard: "Share Ayah Card",
  savedPrivately: "Saved privately",
  journalPlaceholder: "How did this connect with you today?",
  chapterOverviewHeading: "Chapter Overview & Context",
  arabicRootHeading: "Arabic Root",
  speedLabel: "Speed",
  repeatLabel: "Repeat",
  reciterLabel: "Reciter",
  selectReciterTitle: "Select Reciter",
  sleepTimerLabel: "Sleep Timer",
  endOfSurahLabel: "End of Surah",
  wholeSurahLabel: "Whole Surah",
  fromLabel: "From",
  toLabel: "To",
  ayahWord: "Ayah",
  ofWord: "of",
  offLabel: "Off",
  onLabel: "On",
  currentAyahLabel: "Current Ayah",
  ayahRangeLabel: "Ayah Range",
  surahSearchPlaceholder: "Search all 114 Surahs by name or number…",
  settingsTitle: "Settings",
  showTranslation: "Show Translation",
  showPronunciation: "Show Pronunciation (Transliteration)",
  showPronunciationHint: "Pronunciation — not Roman Urdu translation",
  enTranslation: "English Translation",
  urTranslation: "Urdu Translation",
  enTafsir: "English Tafsir",
  urTafsir: "Urdu Tafsir",
  arabicScript: "Arabic Script",
  scriptUthmani: "Uthmani",
  scriptIndopak: "IndoPak Nastaleeq",
  arabicFontSize: "Arabic Font Size",
  translationFontSize: "Translation Font Size",
  lineSpacing: "Line Spacing",
  showBismillah: "Show Bismillah",
  ambientGlow: "Ambient Background Glow",
  reducedMotion: "Reduced Motion",
  playbackSpeed: "Playback Speed",
  autoScroll: "Auto-scroll active ayah",
  autoAdvance: "Auto-advance to next ayah",
  showMoodTags: "Show Mood Tags",
  clearProgressCache: "Clear Saved Progress & Cache",
  cleared: "Cleared",
  resetAllSettings: "Reset All Settings",
  resetConfirmPrompt: "Reset all preferences?",
  creditsAttribution: "Credits & Attribution",
  exportJson: "Export JSON",
  importJson: "Import JSON",
  offlineBanner: "Offline · Showing saved Surahs",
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
  translationAudioFallbackNotice:
    "Selected translation audio is unavailable. Switched to Arabic only.",
  shareIncludeTranslationAudio: "Arabic + Translation audio",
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
  ayahs: "Ayat",
  surahSingular: "Surah",
  surahs: "Suratein",
  saved: "Mehfooz",
  journal: "Journal",
  searchPlaceholderHome: "Ayat, 2:255, Surah ya notes talash karein…",
  lastRead: "Aakhiri Tilawat",
  continueReadingHeading: "Tilawat Jari Rakhein",
  resumePrefix: "Jari rakhein",
  openInReader: "Reader mein kholein",
  namazSubheading: "5 minute ka sukoon-bhara khulasa — namaz ke alfaaz aur dil ki kaifiyat.",
  recitedEveryRakah: "Har rak'at mein parhi jati hai",
  coreSalahPhrases: "Namaz ke bunyadi azkar",
  last10ShortSurahs: "Aakhiri 10 Chhoti Suratein (105–114)",
  momentsSubheading: "Apni kaifiyat chunein aur Quran ki tasalli parhein.",
  whyThisBringsComfort: "Dil ki Tasalli",
  searchTitle: "Quran Talash",
  searchSubtitle: "Ayat, 2:255, Suratein, Bookmarks aur Journal",
  searchInputPlaceholder: "2:255, sabr, kursi, rehmat likhein…",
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
  audioAndTimeline: "Audio aur Timeline",
  loadNext50: "Agli 50 ayat load karein",
  loadRemainingPrefix: "Baqi load karein",
  loadingNextAyahs: "Agli ayat load ho rahi hain…",
  moodAndSetting: "Kis Haal Mein Aayi?",
  coreMessage: "Seedha Paigham",
  reflectToday: "Aaj Ka Sabaq",
  shareAyahCard: "Ayat Card Share Karein",
  savedPrivately: "Mehfooz ho gaya",
  journalPlaceholder: "Ye baat aaj mujh se kaise juri?",
  chapterOverviewHeading: "Surah ka Taaruf aur Pas-e-Manzar",
  arabicRootHeading: "Arbi Maadah (Root)",
  speedLabel: "Raftar",
  repeatLabel: "Duhrai",
  reciterLabel: "Qari",
  selectReciterTitle: "Qari Chunein",
  sleepTimerLabel: "Sleep Timer",
  endOfSurahLabel: "Surah ke Ikhtitam par",
  wholeSurahLabel: "Poori Surah",
  fromLabel: "Se",
  toLabel: "Tak",
  ayahWord: "Ayat",
  ofWord: "az",
  offLabel: "Band",
  onLabel: "On",
  currentAyahLabel: "Maujooda Ayat",
  ayahRangeLabel: "Ayat Range",
  surahSearchPlaceholder: "Naam ya number se 114 Suratein talash karein…",
  settingsTitle: "Settings",
  showTranslation: "Tarjuma Dikhayein",
  showPronunciation: "Talaffuz (Transliteration) Dikhayein",
  showPronunciationHint: "Sirf talaffuz — Roman Urdu tarjuma nahi",
  enTranslation: "English Tarjuma",
  urTranslation: "Urdu Tarjuma",
  enTafsir: "English Tafsir",
  urTafsir: "Urdu Tafsir",
  arabicScript: "Arbi Rasm-ul-Khat",
  scriptUthmani: "Usmani",
  scriptIndopak: "IndoPak Nastaleeq",
  arabicFontSize: "Arbi Font Size",
  translationFontSize: "Tarjuma Font Size",
  lineSpacing: "Satar ka Fasla",
  showBismillah: "Bismillah Dikhayein",
  ambientGlow: "Halka Ambient Glow",
  reducedMotion: "Kam Harakat (Reduced Motion)",
  playbackSpeed: "Tilawat ki Raftar",
  autoScroll: "Active Ayat par Auto-scroll",
  autoAdvance: "Agli Ayat par Khud-ba-Khud Jayein",
  showMoodTags: "Mood Tags Dikhayein",
  clearProgressCache: "Mehfooz Progress aur Cache Saaf Karein",
  cleared: "Saaf ho gaya",
  resetAllSettings: "Tamam Settings Reset Karein",
  resetConfirmPrompt: "Tamam tarjeehat reset karein?",
  creditsAttribution: "Maakhiz aur Credits",
  offlineBanner: "Offline · Mehfooz Suratein dastyab hain",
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
  translationAudioFallbackNotice:
    "Muntakhab tarjuma audio dastyab nahi. Sirf Arbi tilawat par muntaqil kar diya gaya hai.",
  shareIncludeTranslationAudio: "Arbi + Tarjuma audio",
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
  ayahs: "آیات",
  surahSingular: "سورت",
  surahs: "سورتیں",
  saved: "محفوظ",
  journal: "جرنل",
  searchPlaceholderHome: "آیات، 2:255، سورتیں یا ذاتی نوٹس تلاش کریں…",
  lastRead: "آخری تلاوت",
  continueReadingHeading: "تلاوت جاری رکھیں",
  resumePrefix: "جاری رکھیں",
  productionOnly: "جلد دستیاب",
  productionShort: "جلد دستیاب",
  availableOnProduction: "جلد دستیاب",
  openInReader: "تلاوت میں کھولیں",
  startsAt: "آغاز",
  namazSubheading: "پانچ منٹ کا پرسکون خلاصہ — ہر رکن کا مفہوم اور دل کی کیفیت۔",
  recitedEveryRakah: "ہر رکعت میں پڑھی جاتی ہے",
  coreSalahPhrases: "نماز کے بنیادی اذکار",
  last10ShortSurahs: "آخری 10 مختصر سورتیں (105–114)",
  momentsSubheading: "اپنی کیفیت منتخب کریں اور قرآن کی براہِ راست تسلی پڑھیں۔",
  whyThisBringsComfort: "دل کی تسلی",
  loadingVerse: "آیت لوڈ ہو رہی ہے",
  searchTitle: "قرآن تلاش",
  searchSubtitle: "آیات، 2:255، سورتیں، محفوظات اور جرنل",
  searchInputPlaceholder: "مثال: صبر، رحمت یا 2:255 تلاش کریں…",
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
  audioAndTimeline: "آڈیو اور ٹائم لائن",
  loadNext50: "اگلی 50 آیات لوڈ کریں",
  loadRemainingPrefix: "باقی آیات لوڈ کریں",
  loadingNextAyahs: "اگلی آیات لوڈ ہو رہی ہیں…",
  moodAndSetting: "کس حال میں نازل ہوئی؟",
  coreMessage: "سیدھا پیغام",
  reflectToday: "آج کا سبق",
  shareAyahCard: "آیت کارڈ شیئر کریں",
  savedPrivately: "محفوظ ہو گیا",
  journalPlaceholder: "آج یہ آیت آپ کے دل سے کیسے جڑی؟",
  chapterOverviewHeading: "سورت کا تعارف اور پسِ منظر",
  arabicRootHeading: "عربی مادہ",
  speedLabel: "رفتار",
  repeatLabel: "دہرائی",
  reciterLabel: "قاری",
  selectReciterTitle: "قاری منتخب کریں",
  sleepTimerLabel: "سلیپ ٹائمر",
  endOfSurahLabel: "سورت کے آخر پر",
  wholeSurahLabel: "مکمل سورت",
  fromLabel: "سے",
  toLabel: "تک",
  ayahWord: "آیت",
  ofWord: "از",
  offLabel: "بند",
  onLabel: "فعال",
  currentAyahLabel: "موجودہ آیت",
  ayahRangeLabel: "آیات کی حد",
  surahSearchPlaceholder: "نام یا نمبر سے 114 سورتیں تلاش کریں…",
  settingsTitle: "ترتیبات",
  showTranslation: "ترجمہ دکھائیں",
  showPronunciation: "تلفظ (Transliteration) دکھائیں",
  showPronunciationHint: "صرف تلفظ — رومن اردو ترجمہ نہیں",
  enTranslation: "انگریزی ترجمہ",
  urTranslation: "اردو ترجمہ",
  enTafsir: "انگریزی تفسیر",
  urTafsir: "اردو تفسیر",
  arabicScript: "عربی رسم الخط",
  scriptUthmani: "عثمانی",
  scriptIndopak: "انڈوپاک نستعلیق",
  arabicFontSize: "عربی فونٹ سائز",
  translationFontSize: "ترجمہ فونٹ سائز",
  lineSpacing: "سطروں کا فاصلہ",
  showBismillah: "بسم اللہ دکھائیں",
  ambientGlow: "ہلکی پس منظر روشنی",
  reducedMotion: "کم حرکت (Reduced Motion)",
  playbackSpeed: "تلاوت کی رفتار",
  autoScroll: "موجودہ آیت پر خودکار اسکرول",
  autoAdvance: "اگلی آیت پر خودکار منتقلی",
  showMoodTags: "کیفیاتی ٹیگز دکھائیں",
  clearProgressCache: "محفوظ پیش رفت اور کیش صاف کریں",
  cleared: "صاف ہو گیا",
  resetAllSettings: "تمام ترتیبات ری سیٹ کریں",
  resetConfirmPrompt: "تمام ترجیحات ری سیٹ کریں؟",
  creditsAttribution: "ماخذ اور کریڈٹس",
  exportJson: "بیک اپ محفوظ کریں",
  importJson: "بیک اپ بحال کریں",
  offlineBanner: "آف لائن · محفوظ سورتیں دستیاب ہیں",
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
  translationAudioFallbackNotice:
    "منتخب ترجمہ آڈیو دستیاب نہیں۔ صرف عربی تلاوت پر منتقل کر دیا گیا ہے۔",
  shareIncludeTranslationAudio: "عربی + ترجمہ آڈیو",
};

const DICTIONARIES: Record<LanguageCode, UiStrings> = {
  en: EN_STRINGS,
  roman: ROMAN_STRINGS,
  ur: UR_STRINGS,
};

export function getUiStrings(lang: LanguageCode): UiStrings {
  return DICTIONARIES[lang] ?? EN_STRINGS;
}

