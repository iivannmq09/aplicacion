import {
  AcademicLevel,
  AppSettings,
  ChatMessage,
  ChatSession,
  DailyProgress,
  ExerciseSession,
  FlashcardDeck,
  GradeUpgradeResult,
  HomeworkSession,
  PresentationPlan,
  StudentCourseProfile,
  StudyPlanSession,
  SummarySession,
} from "../types";

const HOMEWORK_KEY = "tutoria_homework_v1";
const EXERCISES_KEY = "tutoria_exercises_v1";
const PLANS_KEY = "tutoria_plans_v1";
const SUMMARIES_KEY = "tutoria_summaries_v1";
const PROGRESS_KEY = "tutoria_progress_v1";
const LEVEL_KEY = "tutoria_level_v1";
const COURSE_PROFILE_KEY = "tutoria_course_profile_v1";
const CHAT_KEY = "tutoria_chat_v1";
const CHAT_SESSIONS_KEY = "tutoria_chat_sessions_v1";
const ACTIVE_CHAT_ID_KEY = "tutoria_active_chat_id_v1";
const SETTINGS_KEY = "tutoria_settings_v1";
const MODO10_GRADES_KEY = "tutoria_modo10_grades_v1";
const MODO10_PRESENTATIONS_KEY = "tutoria_modo10_presentations_v1";
const MODO10_DECKS_KEY = "tutoria_modo10_decks_v1";

export const GRADES_BY_LEVEL: Record<AcademicLevel, string[]> = {
  Primaria: ["1º Primaria", "2º Primaria", "3º Primaria", "4º Primaria", "5º Primaria", "6º Primaria"],
  Secundaria: ["1º ESO", "2º ESO", "3º ESO", "4º ESO"],
  Bachillerato: ["1º Bachillerato", "2º Bachillerato"],
  Universidad: ["1º Grado", "2º Grado", "3º Grado", "4º Grado", "FP Grado Medio", "FP Grado Superior", "Máster"],
};

export const AVAILABLE_SUBJECTS = [
  "Matemáticas",
  "Lengua y Literatura",
  "Inglés",
  "Física y Química",
  "Física",
  "Química",
  "Biología y Geología",
  "Historia",
  "Geografía",
  "Filosofía",
  "Economía",
  "Tecnología",
  "Programación",
  "Dibujo Técnico",
  "Francés",
];

export function getCurrentAcademicYear(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  if (month >= 8) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}

export function loadCourseProfile(): StudentCourseProfile | null {
  try {
    const raw = localStorage.getItem(COURSE_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudentCourseProfile;
    if (!parsed || !parsed.level || !Array.isArray(parsed.subjects)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCourseProfile(profile: StudentCourseProfile): void {
  try {
    localStorage.setItem(COURSE_PROFILE_KEY, JSON.stringify(profile));
    localStorage.setItem(LEVEL_KEY, profile.level);
  } catch {
    // ignore
  }
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function loadLevel(): AcademicLevel {
  try {
    const val = localStorage.getItem(LEVEL_KEY) as AcademicLevel | null;
    if (val === "Primaria" || val === "Secundaria" || val === "Bachillerato" || val === "Universidad") {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return "Secundaria";
}

export function saveLevel(level: AcademicLevel): void {
  try {
    localStorage.setItem(LEVEL_KEY, level);
  } catch {
    // ignore
  }
}

export function loadHomeworkHistory(): HomeworkSession[] {
  try {
    const raw = localStorage.getItem(HOMEWORK_KEY);
    return raw ? (JSON.parse(raw) as HomeworkSession[]) : [];
  } catch {
    return [];
  }
}

export function saveHomeworkHistory(items: HomeworkSession[]): void {
  try {
    localStorage.setItem(HOMEWORK_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadExerciseHistory(): ExerciseSession[] {
  try {
    const raw = localStorage.getItem(EXERCISES_KEY);
    return raw ? (JSON.parse(raw) as ExerciseSession[]) : [];
  } catch {
    return [];
  }
}

export function saveExerciseHistory(items: ExerciseSession[]): void {
  try {
    localStorage.setItem(EXERCISES_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadStudyPlans(): StudyPlanSession[] {
  try {
    const raw = localStorage.getItem(PLANS_KEY);
    return raw ? (JSON.parse(raw) as StudyPlanSession[]) : [];
  } catch {
    return [];
  }
}

export function saveStudyPlans(items: StudyPlanSession[]): void {
  try {
    localStorage.setItem(PLANS_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // ignore
  }
}

export function loadSummaries(): SummarySession[] {
  try {
    const raw = localStorage.getItem(SUMMARIES_KEY);
    return raw ? (JSON.parse(raw) as SummarySession[]) : [];
  } catch {
    return [];
  }
}

export function saveSummaries(items: SummarySession[]): void {
  try {
    localStorage.setItem(SUMMARIES_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadProgress(): DailyProgress {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyProgress;
      const prevDates = Array.isArray(parsed.activeDates) ? parsed.activeDates : [];
      if (parsed.dateKey === today) {
        return { ...parsed, activeDates: prevDates };
      }
      const prevDate = new Date(parsed.dateKey + "T00:00:00");
      const currDate = new Date(today + "T00:00:00");
      const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
      const hadActivity = parsed.tasksSolved > 0 || parsed.exercisesCompleted > 0;
      const nextStreak = diffDays === 1 && hadActivity ? parsed.streakDays : 0;
      const reset: DailyProgress = {
        dateKey: today,
        tasksSolved: 0,
        exercisesCompleted: 0,
        correctAnswers: 0,
        streakDays: nextStreak,
        activeDates: prevDates.slice(-14),
      };
      saveProgress(reset);
      return reset;
    }
  } catch {
    // ignore
  }
  return {
    dateKey: today,
    tasksSolved: 0,
    exercisesCompleted: 0,
    correctAnswers: 0,
    streakDays: 0,
    activeDates: [],
  };
}

export function saveProgress(progress: DailyProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

function appendToday(activeDates?: string[]): string[] {
  const today = getTodayKey();
  const base = Array.isArray(activeDates) ? activeDates : [];
  if (base.includes(today)) return base;
  return [...base, today].slice(-14);
}

export function recordTaskProgress(current: DailyProgress): DailyProgress {
  const hadToday = current.tasksSolved > 0 || current.exercisesCompleted > 0;
  const updated: DailyProgress = {
    ...current,
    dateKey: getTodayKey(),
    tasksSolved: current.tasksSolved + 1,
    streakDays: hadToday ? Math.max(current.streakDays, 1) : current.streakDays + 1,
    activeDates: appendToday(current.activeDates),
  };
  saveProgress(updated);
  return updated;
}

export function recordExerciseProgress(
  current: DailyProgress,
  totalAnswered: number,
  correctCount: number
): DailyProgress {
  const hadToday = current.tasksSolved > 0 || current.exercisesCompleted > 0;
  const updated: DailyProgress = {
    ...current,
    dateKey: getTodayKey(),
    exercisesCompleted: current.exercisesCompleted + totalAnswered,
    correctAnswers: current.correctAnswers + correctCount,
    streakDays: hadToday ? Math.max(current.streakDays, 1) : current.streakDays + 1,
    activeDates: appendToday(current.activeDates),
  };
  saveProgress(updated);
  return updated;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Ahora mismo";
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours} h`;
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

export async function compressImageFile(
  file: File,
  maxDimension = 1280
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen no compatible."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        const base64 = dataUrl.split(",")[1] || "";
        resolve({ base64, mimeType: "image/jpeg", previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function loadChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_KEY);
    return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

export function saveChatMessages(messages: ChatMessage[]): void {
  try {
    const compact = messages.slice(-40).map((m) => ({
      ...m,
      imagePreview: undefined,
      attachments: m.attachments?.map((att) => ({
        name: att.name,
        kind: att.kind,
        sizeLabel: att.sizeLabel,
      })),
    }));
    localStorage.setItem(CHAT_KEY, JSON.stringify(compact));
  } catch {
    // ignore
  }
}

export function clearChatMessages(): void {
  try {
    localStorage.removeItem(CHAT_KEY);
  } catch {
    // ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        dailyGoal: typeof parsed.dailyGoal === "number" ? parsed.dailyGoal : 5,
        tutorStyle:
          parsed.tutorStyle === "facil" || parsed.tutorStyle === "directo"
            ? parsed.tutorStyle
            : "paso_a_paso",
      };
    }
  } catch {
    // ignore
  }
  return { dailyGoal: 5, tutorStyle: "paso_a_paso" };
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function clearAllStudyHistory(): void {
  try {
    localStorage.removeItem(HOMEWORK_KEY);
    localStorage.removeItem(EXERCISES_KEY);
    localStorage.removeItem(PLANS_KEY);
    localStorage.removeItem(SUMMARIES_KEY);
    localStorage.removeItem(CHAT_KEY);
    localStorage.removeItem(CHAT_SESSIONS_KEY);
    localStorage.removeItem(ACTIVE_CHAT_ID_KEY);
    localStorage.removeItem(PROGRESS_KEY);
  } catch {
    // ignore
  }
}

export function getLocalDateKey(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return getTodayKey();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function compactMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((m) => ({
    ...m,
    imagePreview: undefined,
    attachments: m.attachments?.map((att) => ({
      name: att.name,
      kind: att.kind,
      sizeLabel: att.sizeLabel,
    })),
  }));
}

export function loadChatSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(CHAT_SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatSession[];
      if (Array.isArray(parsed)) return parsed;
    }

    // Migrate legacy single-thread chat history if present
    const legacyRaw = localStorage.getItem(CHAT_KEY);
    if (legacyRaw) {
      const legacyMsgs = JSON.parse(legacyRaw) as ChatMessage[];
      if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
        const firstUser = legacyMsgs.find((m) => m.role === "user");
        const firstDate = legacyMsgs[0]?.createdAt || new Date().toISOString();
        const lastDate = legacyMsgs[legacyMsgs.length - 1]?.createdAt || firstDate;
        const migrated: ChatSession = {
          id: `chat_s_migrated_${Date.now()}`,
          title: firstUser ? firstUser.text.slice(0, 50) : "Conversación guardada",
          dateKey: getLocalDateKey(firstDate),
          startedAt: firstDate,
          updatedAt: lastDate,
          messages: compactMessages(legacyMsgs),
        };
        saveChatSessions([migrated]);
        saveActiveChatId(migrated.id);
        return [migrated];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveChatSessions(sessions: ChatSession[]): void {
  try {
    const compact = sessions.slice(0, 60).map((s) => ({
      ...s,
      messages: compactMessages(s.messages.slice(-80)),
    }));
    localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(compact));
  } catch {
    // ignore
  }
}

export function loadActiveChatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHAT_ID_KEY);
  } catch {
    return null;
  }
}

export function saveActiveChatId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_CHAT_ID_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_CHAT_ID_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearAllChatSessions(): void {
  try {
    localStorage.removeItem(CHAT_KEY);
    localStorage.removeItem(CHAT_SESSIONS_KEY);
    localStorage.removeItem(ACTIVE_CHAT_ID_KEY);
  } catch {
    // ignore
  }
}

export function loadModo10Grades(): GradeUpgradeResult[] {
  try {
    const raw = localStorage.getItem(MODO10_GRADES_KEY);
    return raw ? (JSON.parse(raw) as GradeUpgradeResult[]) : [];
  } catch {
    return [];
  }
}

export function saveModo10Grades(items: GradeUpgradeResult[]): void {
  try {
    localStorage.setItem(MODO10_GRADES_KEY, JSON.stringify(items.slice(0, 10)));
  } catch {
    // ignore
  }
}

export function loadModo10Presentations(): PresentationPlan[] {
  try {
    const raw = localStorage.getItem(MODO10_PRESENTATIONS_KEY);
    return raw ? (JSON.parse(raw) as PresentationPlan[]) : [];
  } catch {
    return [];
  }
}

export function saveModo10Presentations(items: PresentationPlan[]): void {
  try {
    localStorage.setItem(MODO10_PRESENTATIONS_KEY, JSON.stringify(items.slice(0, 10)));
  } catch {
    // ignore
  }
}

export function loadModo10Decks(): FlashcardDeck[] {
  try {
    const raw = localStorage.getItem(MODO10_DECKS_KEY);
    return raw ? (JSON.parse(raw) as FlashcardDeck[]) : [];
  } catch {
    return [];
  }
}

export function saveModo10Decks(items: FlashcardDeck[]): void {
  try {
    localStorage.setItem(MODO10_DECKS_KEY, JSON.stringify(items.slice(0, 10)));
  } catch {
    // ignore
  }
}

