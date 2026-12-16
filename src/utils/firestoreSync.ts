import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, FirestoreOperation, throwStructuredFirestoreError } from "../firebase";
import {
  AcademicLevel,
  AppSettings,
  ChatSession,
  DailyProgress,
  ExerciseSession,
  HomeworkSession,
  StudentCourseProfile,
  StudyPlanSession,
  SummarySession,
} from "../types";

const knownChatIds = new Set<string>();
const knownStudyItemIds = new Set<string>();

function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface CloudUserState {
  courseProfile: StudentCourseProfile | null;
  settings: AppSettings;
  progress: DailyProgress;
}

export async function ensureAndLoadUserProfile(
  user: User,
  fallbackSettings: AppSettings
): Promise<CloudUserState> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, "users", user.uid);

  try {
    const snap = await getDoc(userRef);
    const today = getTodayKey();

    if (!snap.exists()) {
      const initialDoc = sanitizeForFirestore({
        uid: user.uid,
        email: (user.email || `${user.uid}@tutoria.app`).slice(0, 254),
        displayName: (user.displayName || "Estudiante").slice(0, 120),
        photoURL: (user.photoURL || "").slice(0, 1000),
        dailyGoal: Math.min(20, Math.max(1, fallbackSettings.dailyGoal)),
        tutorStyle: fallbackSettings.tutorStyle,
        tasksSolved: 0,
        exercisesCompleted: 0,
        correctAnswers: 0,
        streakDays: 0,
        progressDateKey: today,
        activeDates: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(userRef, initialDoc);

      return {
        courseProfile: null,
        settings: fallbackSettings,
        progress: {
          dateKey: today,
          tasksSolved: 0,
          exercisesCompleted: 0,
          correctAnswers: 0,
          streakDays: 0,
          activeDates: [],
        },
      };
    }

    const data = snap.data();
    let courseProfile: StudentCourseProfile | null = null;
    if (
      typeof data.level === "string" &&
      typeof data.grade === "string" &&
      typeof data.academicYear === "string"
    ) {
      courseProfile = {
        academicYear: data.academicYear,
        level: data.level as AcademicLevel,
        grade: data.grade,
        subjects: Array.isArray(data.subjects) ? (data.subjects as string[]) : [],
        updatedAt: new Date().toISOString(),
      };
    }

    const settings: AppSettings = {
      dailyGoal:
        typeof data.dailyGoal === "number" ? data.dailyGoal : fallbackSettings.dailyGoal,
      tutorStyle:
        data.tutorStyle === "facil" || data.tutorStyle === "directo"
          ? data.tutorStyle
          : "paso_a_paso",
    };

    const sameDay = data.progressDateKey === today;
    const progress: DailyProgress = {
      dateKey: today,
      tasksSolved: sameDay && typeof data.tasksSolved === "number" ? data.tasksSolved : 0,
      exercisesCompleted:
        sameDay && typeof data.exercisesCompleted === "number" ? data.exercisesCompleted : 0,
      correctAnswers:
        sameDay && typeof data.correctAnswers === "number" ? data.correctAnswers : 0,
      streakDays: typeof data.streakDays === "number" ? data.streakDays : 0,
      activeDates: Array.isArray(data.activeDates)
        ? (data.activeDates as string[]).slice(-14)
        : [],
    };

    return { courseProfile, settings, progress };
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.GET, userPath);
  }
}

export async function syncCourseProfileToCloud(
  uid: string,
  profile: StudentCourseProfile
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      academicYear: profile.academicYear.slice(0, 20),
      level: profile.level,
      grade: profile.grade.slice(0, 60),
      subjects: profile.subjects.slice(0, 30).map((s) => s.slice(0, 80)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.UPDATE, userPath);
  }
}

export async function syncSettingsToCloud(uid: string, settings: AppSettings): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      dailyGoal: Math.min(20, Math.max(1, Math.round(settings.dailyGoal))),
      tutorStyle: settings.tutorStyle,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.UPDATE, userPath);
  }
}

export async function syncProgressToCloud(uid: string, progress: DailyProgress): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      tasksSolved: Math.max(0, Math.round(progress.tasksSolved)),
      exercisesCompleted: Math.max(0, Math.round(progress.exercisesCompleted)),
      correctAnswers: Math.max(0, Math.round(progress.correctAnswers)),
      streakDays: Math.max(0, Math.round(progress.streakDays)),
      progressDateKey: progress.dateKey.slice(0, 20),
      activeDates: (progress.activeDates ?? []).slice(-14).map((d) => d.slice(0, 20)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.UPDATE, userPath);
  }
}

export async function loadUserChatsFromCloud(uid: string): Promise<ChatSession[]> {
  const colPath = `users/${uid}/chats`;
  try {
    const q = query(collection(db, colPath), where("ownerId", "==", uid), limit(60));
    const snap = await getDocs(q);
    const sessions: ChatSession[] = [];
    snap.forEach((docSnap) => {
      knownChatIds.add(docSnap.id);
      const data = docSnap.data();
      const msgs = Array.isArray(data.messages) ? data.messages : [];
      const updatedMs =
        data.updatedAt && typeof data.updatedAt.toDate === "function"
          ? data.updatedAt.toDate().toISOString()
          : typeof data.startedAt === "string"
          ? data.startedAt
          : new Date().toISOString();

      sessions.push({
        id: docSnap.id,
        title: typeof data.title === "string" ? data.title : "Conversación",
        dateKey: typeof data.dateKey === "string" ? data.dateKey : getTodayKey(),
        startedAt: typeof data.startedAt === "string" ? data.startedAt : updatedMs,
        updatedAt: updatedMs,
        messages: msgs,
      });
    });

    sessions.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    return sessions;
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.LIST, colPath);
  }
}

export async function saveChatThreadToCloud(
  uid: string,
  session: ChatSession
): Promise<void> {
  if (!session.messages || session.messages.length === 0) return;
  const docPath = `users/${uid}/chats/${session.id}`;
  const docRef = doc(db, docPath);

  const compactMsgs = session.messages.slice(-80).map((m) =>
    sanitizeForFirestore({
      id: m.id,
      role: m.role,
      text: (m.text || "").slice(0, 8000),
      createdAt: m.createdAt,
      hasImage: Boolean(m.hasImage),
      isVoice: Boolean(m.isVoice),
      attachments: m.attachments?.slice(0, 5).map((a) => ({
        name: a.name.slice(0, 120),
        kind: a.kind,
        sizeLabel: a.sizeLabel.slice(0, 30),
      })),
    })
  );

  const safeTitle = (session.title || "Conversación").trim().slice(0, 120) || "Conversación";
  const safeDateKey = (session.dateKey || getTodayKey()).slice(0, 20);
  const safeStartedAt = (session.startedAt || new Date().toISOString()).slice(0, 50);

  try {
    const alreadyExists = knownChatIds.has(session.id) || (await getDoc(docRef)).exists();
    if (alreadyExists) {
      knownChatIds.add(session.id);
      await updateDoc(docRef, {
        title: safeTitle,
        messages: compactMsgs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        title: safeTitle,
        dateKey: safeDateKey,
        startedAt: safeStartedAt,
        messages: compactMsgs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownChatIds.add(session.id);
    }
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.WRITE, docPath);
  }
}

export async function deleteChatThreadFromCloud(uid: string, chatId: string): Promise<void> {
  const docPath = `users/${uid}/chats/${chatId}`;
  try {
    await deleteDoc(doc(db, docPath));
    knownChatIds.delete(chatId);
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.DELETE, docPath);
  }
}

export interface LoadedStudyItems {
  homeworkHistory: HomeworkSession[];
  exerciseHistory: ExerciseSession[];
  planHistory: StudyPlanSession[];
  summaryHistory: SummarySession[];
}

export async function loadUserStudyItemsFromCloud(uid: string): Promise<LoadedStudyItems> {
  const colPath = `users/${uid}/studyItems`;
  try {
    const q = query(collection(db, colPath), where("ownerId", "==", uid), limit(60));
    const snap = await getDocs(q);

    const homeworkHistory: HomeworkSession[] = [];
    const exerciseHistory: ExerciseSession[] = [];
    const planHistory: StudyPlanSession[] = [];
    const summaryHistory: SummarySession[] = [];

    snap.forEach((docSnap) => {
      knownStudyItemIds.add(docSnap.id);
      const data = docSnap.data();
      const payload = data.payload;
      if (!payload || typeof payload !== "object") return;

      if (data.kind === "homework") {
        homeworkHistory.push(payload as HomeworkSession);
      } else if (data.kind === "exercise") {
        exerciseHistory.push(payload as ExerciseSession);
      } else if (data.kind === "plan") {
        planHistory.push(payload as StudyPlanSession);
      } else if (data.kind === "summary") {
        summaryHistory.push(payload as SummarySession);
      }
    });

    const sortByCreated = <T extends { createdAt: string }>(arr: T[]) =>
      arr.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    return {
      homeworkHistory: sortByCreated(homeworkHistory),
      exerciseHistory: sortByCreated(exerciseHistory),
      planHistory: sortByCreated(planHistory),
      summaryHistory: sortByCreated(summaryHistory),
    };
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.LIST, colPath);
  }
}

export async function saveStudyItemToCloud(
  uid: string,
  kind: "homework" | "exercise" | "plan" | "summary",
  id: string,
  title: string,
  clientCreatedAt: string,
  payload: object
): Promise<void> {
  const docPath = `users/${uid}/studyItems/${id}`;
  const docRef = doc(db, docPath);

  const cleanPayload = sanitizeForFirestore(payload as Record<string, unknown>);
  const safeTitle = (title || "Elemento de estudio").trim().slice(0, 180) || "Elemento";
  const safeCreated = (clientCreatedAt || new Date().toISOString()).slice(0, 50);

  try {
    const alreadyExists = knownStudyItemIds.has(id) || (await getDoc(docRef)).exists();
    if (alreadyExists) {
      knownStudyItemIds.add(id);
      await updateDoc(docRef, {
        title: safeTitle,
        payload: cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        kind,
        title: safeTitle,
        clientCreatedAt: safeCreated,
        payload: cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownStudyItemIds.add(id);
    }
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.WRITE, docPath);
  }
}

export async function deleteStudyItemFromCloud(uid: string, itemId: string): Promise<void> {
  const docPath = `users/${uid}/studyItems/${itemId}`;
  try {
    await deleteDoc(doc(db, docPath));
    knownStudyItemIds.delete(itemId);
  } catch (err) {
    throwStructuredFirestoreError(err, FirestoreOperation.DELETE, docPath);
  }
}
