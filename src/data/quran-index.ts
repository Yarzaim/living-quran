export interface QuranSurahMeta {
  id: number;
  name: string;
  arabicName: string;
  urduName: string;
  ayahCount: number;
  era: "makki" | "madani";
  preliveAvailable: boolean;
}

export interface QuranJuzMeta {
  id: number;
  name: string;
  arabicName: string;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
}

// Compact tuple format: [id, name, arabicName, ayahCount, era ("m"=makki, "d"=madani)]
const RAW_SURAHS: [number, string, string, number, "m" | "d"][] = [
  [1, "Al-Fatihah", "الفاتحة", 7, "m"],
  [2, "Al-Baqarah", "البقرة", 286, "d"],
  [3, "Aal-i-Imran", "آل عمران", 200, "d"],
  [4, "An-Nisa", "النساء", 176, "d"],
  [5, "Al-Ma'idah", "المائدة", 120, "d"],
  [6, "Al-An'am", "الأنعام", 165, "m"],
  [7, "Al-A'raf", "الأعراف", 206, "m"],
  [8, "Al-Anfal", "الأنفال", 75, "d"],
  [9, "At-Tawbah", "التوبة", 129, "d"],
  [10, "Yunus", "يونس", 109, "m"],
  [11, "Hud", "هود", 123, "m"],
  [12, "Yusuf", "يوسف", 111, "m"],
  [13, "Ar-Ra'd", "الرعد", 43, "d"],
  [14, "Ibrahim", "إبراهيم", 52, "m"],
  [15, "Al-Hijr", "الحجر", 99, "m"],
  [16, "An-Nahl", "النحل", 128, "m"],
  [17, "Al-Isra", "الإسراء", 111, "m"],
  [18, "Al-Kahf", "الكهف", 110, "m"],
  [19, "Maryam", "مريم", 98, "m"],
  [20, "Taha", "طه", 135, "m"],
  [21, "Al-Anbiya", "الأنبياء", 112, "m"],
  [22, "Al-Hajj", "الحج", 78, "d"],
  [23, "Al-Mu'minun", "المؤمنون", 118, "m"],
  [24, "An-Nur", "النور", 64, "d"],
  [25, "Al-Furqan", "الفرقان", 77, "m"],
  [26, "Ash-Shu'ara", "الشعراء", 227, "m"],
  [27, "An-Naml", "النمل", 93, "m"],
  [28, "Al-Qasas", "القصص", 88, "m"],
  [29, "Al-Ankabut", "العنكبوت", 69, "m"],
  [30, "Ar-Rum", "الروم", 60, "m"],
  [31, "Luqman", "لقمان", 34, "m"],
  [32, "As-Sajdah", "السجدة", 30, "m"],
  [33, "Al-Ahzab", "الأحزاب", 73, "d"],
  [34, "Saba", "سبأ", 54, "m"],
  [35, "Fatir", "فاطر", 45, "m"],
  [36, "Yaseen", "يس", 83, "m"],
  [37, "As-Saffat", "الصافات", 182, "m"],
  [38, "Sad", "ص", 88, "m"],
  [39, "Az-Zumar", "الزمر", 75, "m"],
  [40, "Ghafir", "غافر", 85, "m"],
  [41, "Fussilat", "فصلت", 54, "m"],
  [42, "Ash-Shura", "الشورى", 53, "m"],
  [43, "Az-Zukhruf", "الزخرف", 89, "m"],
  [44, "Ad-Dukhan", "الدخان", 59, "m"],
  [45, "Al-Jathiyah", "الجاثية", 37, "m"],
  [46, "Al-Ahqaf", "الأحقاف", 35, "m"],
  [47, "Muhammad", "محمد", 38, "d"],
  [48, "Al-Fath", "الفتح", 29, "d"],
  [49, "Al-Hujurat", "الحجرات", 18, "d"],
  [50, "Qaf", "ق", 45, "m"],
  [51, "Adh-Dhariyat", "الذاريات", 60, "m"],
  [52, "At-Tur", "الطور", 49, "m"],
  [53, "An-Najm", "النجم", 62, "m"],
  [54, "Al-Qamar", "القمر", 55, "m"],
  [55, "Ar-Rahman", "الرحمن", 78, "d"],
  [56, "Al-Waqi'ah", "الواقعة", 96, "m"],
  [57, "Al-Hadid", "الحديد", 29, "d"],
  [58, "Al-Mujadila", "المجادلة", 22, "d"],
  [59, "Al-Hashr", "الحشر", 24, "d"],
  [60, "Al-Mumtahanah", "الممتحنة", 13, "d"],
  [61, "As-Saff", "الصف", 14, "d"],
  [62, "Al-Jumu'ah", "الجمعة", 11, "d"],
  [63, "Al-Munafiqun", "المنافقون", 11, "d"],
  [64, "At-Taghabun", "التغابن", 18, "d"],
  [65, "At-Talaq", "الطلاق", 12, "d"],
  [66, "At-Tahrim", "التحريم", 12, "d"],
  [67, "Al-Mulk", "الملك", 30, "m"],
  [68, "Al-Qalam", "القلم", 52, "m"],
  [69, "Al-Haqqah", "الحاقة", 52, "m"],
  [70, "Al-Ma'arij", "المعارج", 44, "m"],
  [71, "Nuh", "نوح", 28, "m"],
  [72, "Al-Jinn", "الجن", 28, "m"],
  [73, "Al-Muzzammil", "المزمل", 20, "m"],
  [74, "Al-Muddaththir", "المدثر", 56, "m"],
  [75, "Al-Qiyamah", "القيامة", 40, "m"],
  [76, "Al-Insan", "الإنسان", 31, "d"],
  [77, "Al-Mursalat", "المرسلات", 50, "m"],
  [78, "An-Naba", "النبأ", 40, "m"],
  [79, "An-Nazi'at", "النازعات", 46, "m"],
  [80, "Abasa", "عبس", 42, "m"],
  [81, "At-Takwir", "التكوير", 29, "m"],
  [82, "Al-Infitar", "الانفطار", 19, "m"],
  [83, "Al-Mutaffifin", "المطففين", 36, "m"],
  [84, "Al-Inshiqaq", "الانشقاق", 25, "m"],
  [85, "Al-Buruj", "البروج", 22, "m"],
  [86, "At-Tariq", "الطارق", 17, "m"],
  [87, "Al-A'la", "الأعلى", 19, "m"],
  [88, "Al-Ghashiyah", "الغاشية", 26, "m"],
  [89, "Al-Fajr", "الفجر", 30, "m"],
  [90, "Al-Balad", "البلد", 20, "m"],
  [91, "Ash-Shams", "الشمس", 15, "m"],
  [92, "Al-Layl", "الليل", 21, "m"],
  [93, "Ad-Duha", "الضحى", 11, "m"],
  [94, "Ash-Sharh", "الشرح", 8, "m"],
  [95, "At-Tin", "التين", 8, "m"],
  [96, "Al-Alaq", "العلق", 19, "m"],
  [97, "Al-Qadr", "القدر", 5, "m"],
  [98, "Al-Bayyinah", "البينة", 8, "d"],
  [99, "Az-Zalzalah", "الزلزلة", 8, "d"],
  [100, "Al-Adiyat", "العاديات", 11, "m"],
  [101, "Al-Qari'ah", "القارعة", 11, "m"],
  [102, "At-Takathur", "التكاثر", 8, "m"],
  [103, "Al-Asr", "العصر", 3, "m"],
  [104, "Al-Humazah", "الهمزة", 9, "m"],
  [105, "Al-Fil", "الفيل", 5, "m"],
  [106, "Quraysh", "قريش", 4, "m"],
  [107, "Al-Ma'un", "الماعون", 7, "m"],
  [108, "Al-Kawthar", "الكوثر", 3, "m"],
  [109, "Al-Kafirun", "الكافرون", 6, "m"],
  [110, "An-Nasr", "النصر", 3, "d"],
  [111, "Al-Masad", "المسد", 5, "m"],
  [112, "Al-Ikhlas", "الإخلاص", 4, "m"],
  [113, "Al-Falaq", "الفلق", 5, "m"],
  [114, "An-Nas", "الناس", 6, "m"],
];

export const QURAN_SURAH_INDEX: QuranSurahMeta[] = RAW_SURAHS.map(
  ([id, name, arabicName, ayahCount, era]) => ({
    id,
    name,
    arabicName,
    urduName: `سورۃ ${arabicName}`,
    ayahCount,
    era: era === "d" ? "madani" : "makki",
    preliveAvailable: id === 1 || id === 2,
  })
);

export const QURAN_SURAH_MAP: Record<number, QuranSurahMeta> = Object.fromEntries(
  QURAN_SURAH_INDEX.map((s) => [s.id, s])
);

const RAW_JUZ: [number, string, string, number, number, number, number][] = [
  [1, "Alif Lam Meem", "الم", 1, 1, 2, 141],
  [2, "Sayaqul", "سيقول", 2, 142, 2, 252],
  [3, "Tilkal Rusul", "تلك الرسل", 2, 253, 3, 92],
  [4, "Lan Tanalu", "لن تنالوا", 3, 93, 4, 23],
  [5, "Wal Muhsanat", "والمحصنات", 4, 24, 4, 147],
  [6, "La Yuhibbullah", "لا يحب الله", 4, 148, 5, 81],
  [7, "Wa Idha Sami'u", "وإذا سمعوا", 5, 82, 6, 110],
  [8, "Wa Law Annana", "ولو أننا", 6, 111, 7, 87],
  [9, "Qalal Mala'u", "قال الملأ", 7, 88, 8, 40],
  [10, "Wa'lamu", "واعلموا", 8, 41, 9, 92],
  [11, "Ya'tadhirun", "يعتذرون", 9, 93, 11, 5],
  [12, "Wa Ma Min Dabbah", "وما من دابة", 11, 6, 12, 52],
  [13, "Wa Ma Ubarri'u", "وما أبرئ", 12, 53, 14, 52],
  [14, "Rubama", "ربما", 15, 1, 16, 128],
  [15, "Subhanalladhi", "سبحان الذي", 17, 1, 18, 74],
  [16, "Qala Alam", "قال ألم", 18, 75, 20, 135],
  [17, "Iqtaraba", "اقترب", 21, 1, 22, 78],
  [18, "Qad Aflaha", "قد أفلح", 23, 1, 25, 20],
  [19, "Wa Qalalladhina", "وقال الذين", 25, 21, 27, 55],
  [20, "Amman Khalaqa", "أمن خلق", 27, 56, 29, 45],
  [21, "Utlu Ma Uhiya", "اتل ما أوحي", 29, 46, 33, 30],
  [22, "Wa Man Yaqnut", "ومن يقنت", 33, 31, 36, 27],
  [23, "Wa Ma Liya", "وما لي", 36, 28, 39, 31],
  [24, "Faman Azlamu", "فمن أظلم", 39, 32, 41, 46],
  [25, "Ilayhi Yuraddu", "إليه يرد", 41, 47, 45, 37],
  [26, "Ha Meem", "حم", 46, 1, 51, 30],
  [27, "Qala Fama Khatbukum", "قال فما خطبكم", 51, 31, 57, 29],
  [28, "Qad Sami'allah", "قد سمع الله", 58, 1, 66, 12],
  [29, "Tabarakalladhi", "تبارك الذي", 67, 1, 77, 50],
  [30, "Amma", "عم", 78, 1, 114, 6],
];

export const QURAN_JUZ_INDEX: QuranJuzMeta[] = RAW_JUZ.map(
  ([id, name, arabicName, startSurah, startAyah, endSurah, endAyah]) => ({
    id,
    name,
    arabicName,
    startSurah,
    startAyah,
    endSurah,
    endAyah,
  })
);
