/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  ArrowLeft,
  Flame,
  Home,
  Loader2,
  MessageCircle,
  Settings,
  Wifi,
} from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import AjustesView from "./components/AjustesView";
import AuthGateView from "./components/AuthGateView";
import ChatView from "./components/ChatView";
import CourseSetupCard from "./components/CourseSetupCard";
import CuadernoView from "./components/CuadernoView";
import EjerciciosView from "./components/EjerciciosView";
import EstudioView from "./components/EstudioView";
import InicioView from "./components/InicioView";
import Modo10View from "./components/Modo10View";
import TareasView from "./components/TareasView";
import { auth } from "./firebase";
import {
  AcademicLevel,
  AppSettings,
  AppTab,
  ChatMessage,
  ChatSession,
  DailyProgress,
  EstudioSubMode,
  ExerciseSession,
  HomeworkSession,
  Modo10SubMode,
  StudentCourseProfile,
  StudyPlanSession,
  SummarySession,
} from "./types";
import {
  deleteChatThreadFromCloud,
  deleteStudyItemFromCloud,
  ensureAndLoadUserProfile,
  loadUserChatsFromCloud,
  loadUserStudyItemsFromCloud,
  saveChatThreadToCloud,
  saveStudyItemToCloud,
  syncCourseProfileToCloud,
  syncProgressToCloud,
  syncSettingsToCloud,
} from "./utils/firestoreSync";
import {
  clearAllChatSessions,
  clearAllStudyHistory,
  getCurrentAcademicYear,
  getLocalDateKey,
  loadActiveChatId,
  loadChatSessions,
  loadCourseProfile,
  loadExerciseHistory,
  loadHomeworkHistory,
  loadLevel,
  loadProgress,
  loadSettings,
  loadStudyPlans,
  loadSummaries,
  recordExerciseProgress,
  recordTaskProgress,
  saveActiveChatId,
  saveChatSessions,
  saveCourseProfile,
  saveExerciseHistory,
  saveHomeworkHistory,
  saveProgress,
  saveSettings,
  saveStudyPlans,
  saveSummaries,
} from "./utils/storage";

const NAV_ITEMS: Array<{ id: "inicio" | "chat" | "ajustes"; label: string; icon: typeof Home }> = [
  { id: "inicio", label: "Inicio", icon: Home },
  { id: "chat", label: "Chat", icon: MessageCircle },
  { id: "ajustes", label: "Ajustes", icon: Settings },
];

const SUB_PAGE_TITLES: Partial<Record<AppTab, string>> = {
  tareas: "Hacer la tarea",
  ejercicios: "Ejercicios",
  estudio: "Plan y Resúmenes",
  cuaderno: "Cuaderno",
  modo10: "Modo 10",
};

function getFormattedClock(): string {
  const now = new Date();
  return now.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

export default function App() {
  const currentAcademicYear = getCurrentAcademicYear();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);

  const [clockText, setClockText] = useState<string>(() => getFormattedClock());
  const [activeTab, setActiveTab] = useState<AppTab>("inicio");
  const [estudioSubMode, setEstudioSubMode] = useState<EstudioSubMode>("plan");
  const [modo10SubMode, setModo10SubMode] = useState<Modo10SubMode>("nota");
  const [courseProfile, setCourseProfile] = useState<StudentCourseProfile | null>(() =>
    loadCourseProfile()
  );
  const [dismissedYearlyCheck, setDismissedYearlyCheck] = useState(false);
  const [courseEditorOpen, setCourseEditorOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() => loadChatSessions());
  const [activeChatId, setActiveChatId] = useState<string | null>(() => loadActiveChatId());
  const activeChatIdRef = useRef<string | null>(activeChatId);
  const chatSessionsRef = useRef<ChatSession[]>(chatSessions);
  const userRef = useRef<User | null>(user);

  const screenScrollRef = useRef<HTMLElement>(null);

  const level: AcademicLevel = courseProfile?.level || loadLevel();
  const courseLabel = courseProfile ? `${courseProfile.grade} (${courseProfile.level})` : level;
  const userSubjects = courseProfile?.subjects ?? [];
  const needsYearlyCheck = !courseProfile || courseProfile.academicYear !== currentAcademicYear;

  const [progress, setProgress] = useState<DailyProgress>(() => loadProgress());

  const [homeworkHistory, setHomeworkHistory] = useState<HomeworkSession[]>(() =>
    loadHomeworkHistory()
  );
  const [exerciseHistory, setExerciseHistory] = useState<ExerciseSession[]>(() =>
    loadExerciseHistory()
  );
  const [planHistory, setPlanHistory] = useState<StudyPlanSession[]>(() => loadStudyPlans());
  const [summaryHistory, setSummaryHistory] = useState<SummarySession[]>(() => loadSummaries());

  const [activeHomework, setActiveHomework] = useState<HomeworkSession | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);

  const [activeExercise, setActiveExercise] = useState<ExerciseSession | null>(null);
  const [prefillExerciseTopic, setPrefillExerciseTopic] = useState<{
    topic: string;
    subject: string;
  } | null>(null);

  const [activePlan, setActivePlan] = useState<StudyPlanSession | null>(null);
  const [activeSummary, setActiveSummary] = useState<SummarySession | null>(null);

  useEffect(() => {
    chatSessionsRef.current = chatSessions;
  }, [chatSessions]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(getFormattedClock());
    }, 30000);
    return () => clearInterval(id);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      userRef.current = firebaseUser;
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Sync user's data from Firestore when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;
    setCloudLoading(true);

    async function hydrateUserFromCloud() {
      if (!user) return;
      try {
        const [profileState, cloudChats, cloudItems] = await Promise.all([
          ensureAndLoadUserProfile(user, loadSettings()),
          loadUserChatsFromCloud(uid),
          loadUserStudyItemsFromCloud(uid),
        ]);

        if (cancelled) return;

        if (profileState.courseProfile) {
          setCourseProfile(profileState.courseProfile);
          saveCourseProfile(profileState.courseProfile);
        } else {
          setCourseProfile(null);
        }

        setSettings(profileState.settings);
        saveSettings(profileState.settings);

        setProgress(profileState.progress);
        saveProgress(profileState.progress);

        setChatSessions(cloudChats);
        saveChatSessions(cloudChats);
        if (cloudChats.length > 0 && !cloudChats.some((c) => c.id === activeChatIdRef.current)) {
          activeChatIdRef.current = null;
          setActiveChatId(null);
          saveActiveChatId(null);
        }

        setHomeworkHistory(cloudItems.homeworkHistory);
        saveHomeworkHistory(cloudItems.homeworkHistory);

        setExerciseHistory(cloudItems.exerciseHistory);
        saveExerciseHistory(cloudItems.exerciseHistory);

        setPlanHistory(cloudItems.planHistory);
        saveStudyPlans(cloudItems.planHistory);

        setSummaryHistory(cloudItems.summaryHistory);
        saveSummaries(cloudItems.summaryHistory);
      } catch (err) {
        console.error("Error syncing user cloud data:", err);
      } finally {
        if (!cancelled) {
          setCloudLoading(false);
        }
      }
    }

    void hydrateUserFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid]);

  function handleSaveCourseProfile(profile: StudentCourseProfile) {
    setCourseProfile(profile);
    saveCourseProfile(profile);
    setDismissedYearlyCheck(false);
    setCourseEditorOpen(false);
    if (userRef.current) {
      void syncCourseProfileToCloud(userRef.current.uid, profile).catch(console.error);
    }
  }

  function handleNavigate(tab: AppTab) {
    setActiveTab(tab);
    screenScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleUpdateSettings(next: AppSettings) {
    setSettings(next);
    saveSettings(next);
    if (userRef.current) {
      void syncSettingsToCloud(userRef.current.uid, next).catch(console.error);
    }
  }

  const handleAddChatMessage = useCallback((msg: ChatMessage) => {
    const existingId = activeChatIdRef.current;
    const prevSessions = chatSessionsRef.current;
    const uid = userRef.current?.uid;

    if (existingId && prevSessions.some((s) => s.id === existingId)) {
      let updatedTarget: ChatSession | null = null;
      const updated = prevSessions.map((s) => {
        if (s.id !== existingId) return s;
        const nextMsgs = [...s.messages, msg];
        const isPlaceholderTitle =
          s.title === "Nueva conversación" || s.title === "Conversación guardada";
        const nextTitle =
          isPlaceholderTitle && msg.role === "user" && msg.text.trim()
            ? msg.text.trim().slice(0, 52)
            : s.title;
        updatedTarget = {
          ...s,
          title: nextTitle,
          updatedAt: msg.createdAt,
          messages: nextMsgs,
        };
        return updatedTarget;
      });

      chatSessionsRef.current = updated;
      setChatSessions(updated);
      saveChatSessions(updated);
      if (uid && updatedTarget) {
        void saveChatThreadToCloud(uid, updatedTarget).catch(console.error);
      }
      return;
    }

    const newId = existingId || `chat_s_${Date.now()}`;
    activeChatIdRef.current = newId;
    setActiveChatId(newId);
    saveActiveChatId(newId);

    const newSession: ChatSession = {
      id: newId,
      title:
        msg.role === "user" && msg.text.trim()
          ? msg.text.trim().slice(0, 52)
          : "Nueva conversación",
      dateKey: getLocalDateKey(msg.createdAt),
      startedAt: msg.createdAt,
      updatedAt: msg.createdAt,
      messages: [msg],
    };

    const updated = [newSession, ...prevSessions];
    chatSessionsRef.current = updated;
    setChatSessions(updated);
    saveChatSessions(updated);
    if (uid) {
      void saveChatThreadToCloud(uid, newSession).catch(console.error);
    }
  }, []);

  function handleStartNewChat() {
    activeChatIdRef.current = null;
    setActiveChatId(null);
    saveActiveChatId(null);
  }

  function handleOpenChatSession(sessionId: string) {
    activeChatIdRef.current = sessionId;
    setActiveChatId(sessionId);
    saveActiveChatId(sessionId);
    handleNavigate("chat");
  }

  function handleDeleteChatSession(sessionId: string) {
    const updated = chatSessions.filter((s) => s.id !== sessionId);
    chatSessionsRef.current = updated;
    setChatSessions(updated);
    saveChatSessions(updated);
    if (activeChatIdRef.current === sessionId) {
      activeChatIdRef.current = null;
      setActiveChatId(null);
      saveActiveChatId(null);
    }
    if (userRef.current) {
      void deleteChatThreadFromCloud(userRef.current.uid, sessionId).catch(console.error);
    }
  }

  function handleClearAllChats() {
    const toDelete = [...chatSessions];
    chatSessionsRef.current = [];
    setChatSessions([]);
    activeChatIdRef.current = null;
    setActiveChatId(null);
    clearAllChatSessions();
    if (userRef.current) {
      const uid = userRef.current.uid;
      for (const s of toDelete) {
        void deleteChatThreadFromCloud(uid, s.id).catch(console.error);
      }
    }
  }

  function handleResetAllHistory() {
    const chatsToDelete = [...chatSessions];
    const itemsToDelete = [
      ...homeworkHistory.map((h) => h.id),
      ...exerciseHistory.map((e) => e.id),
      ...planHistory.map((p) => p.id),
      ...summaryHistory.map((s) => s.id),
    ];

    clearAllStudyHistory();
    setHomeworkHistory([]);
    setExerciseHistory([]);
    setPlanHistory([]);
    setSummaryHistory([]);
    chatSessionsRef.current = [];
    setChatSessions([]);
    activeChatIdRef.current = null;
    setActiveChatId(null);
    setActiveHomework(null);
    setActiveExercise(null);
    setActivePlan(null);
    setActiveSummary(null);
    const freshProgress = loadProgress();
    setProgress(freshProgress);

    if (userRef.current) {
      const uid = userRef.current.uid;
      void syncProgressToCloud(uid, freshProgress).catch(console.error);
      for (const c of chatsToDelete) {
        void deleteChatThreadFromCloud(uid, c.id).catch(console.error);
      }
      for (const itemId of itemsToDelete) {
        void deleteStudyItemFromCloud(uid, itemId).catch(console.error);
      }
    }
  }

  async function handleSignOut() {
    try {
      await signOut(auth);
      setActiveTab("inicio");
      setActiveHomework(null);
      setActiveExercise(null);
      setActivePlan(null);
      setActiveSummary(null);
      activeChatIdRef.current = null;
      setActiveChatId(null);
    } catch (err) {
      console.error("Sign out error:", err);
    }
  }

  function handleSaveHomework(session: HomeworkSession) {
    setActiveHomework(session);
    const updated = [session, ...homeworkHistory.filter((h) => h.id !== session.id)];
    setHomeworkHistory(updated);
    saveHomeworkHistory(updated);
    const nextProgress = recordTaskProgress(progress);
    setProgress(nextProgress);

    if (userRef.current) {
      const uid = userRef.current.uid;
      void saveStudyItemToCloud(uid, "homework", session.id, session.titulo, session.createdAt, session).catch(
        console.error
      );
      void syncProgressToCloud(uid, nextProgress).catch(console.error);
    }
  }

  function handleUpdateHomework(session: HomeworkSession) {
    setActiveHomework(session);
    const updated = homeworkHistory.map((h) => (h.id === session.id ? session : h));
    setHomeworkHistory(updated);
    saveHomeworkHistory(updated);
    if (userRef.current) {
      void saveStudyItemToCloud(
        userRef.current.uid,
        "homework",
        session.id,
        session.titulo,
        session.createdAt,
        session
      ).catch(console.error);
    }
  }

  function handleDeleteHomework(id: string) {
    const updated = homeworkHistory.filter((h) => h.id !== id);
    setHomeworkHistory(updated);
    saveHomeworkHistory(updated);
    if (activeHomework?.id === id) setActiveHomework(null);
    if (userRef.current) {
      void deleteStudyItemFromCloud(userRef.current.uid, id).catch(console.error);
    }
  }

  function handleSaveExercise(session: ExerciseSession) {
    setActiveExercise(session);
    const updated = [session, ...exerciseHistory.filter((e) => e.id !== session.id)];
    setExerciseHistory(updated);
    saveExerciseHistory(updated);
    if (userRef.current) {
      void saveStudyItemToCloud(
        userRef.current.uid,
        "exercise",
        session.id,
        session.tituloSet,
        session.createdAt,
        session
      ).catch(console.error);
    }
  }

  function handleUpdateExercise(session: ExerciseSession) {
    setActiveExercise(session);
    const updated = exerciseHistory.map((e) => (e.id === session.id ? session : e));
    setExerciseHistory(updated);
    saveExerciseHistory(updated);
    if (userRef.current) {
      void saveStudyItemToCloud(
        userRef.current.uid,
        "exercise",
        session.id,
        session.tituloSet,
        session.createdAt,
        session
      ).catch(console.error);
    }
  }

  function handleDeleteExercise(id: string) {
    const updated = exerciseHistory.filter((e) => e.id !== id);
    setExerciseHistory(updated);
    saveExerciseHistory(updated);
    if (activeExercise?.id === id) setActiveExercise(null);
    if (userRef.current) {
      void deleteStudyItemFromCloud(userRef.current.uid, id).catch(console.error);
    }
  }

  function handleSavePlan(plan: StudyPlanSession) {
    setActivePlan(plan);
    const updated = [plan, ...planHistory.filter((p) => p.id !== plan.id)];
    setPlanHistory(updated);
    saveStudyPlans(updated);
    if (userRef.current) {
      void saveStudyItemToCloud(
        userRef.current.uid,
        "plan",
        plan.id,
        plan.titulo,
        plan.createdAt,
        plan
      ).catch(console.error);
    }
  }

  function handleUpdatePlan(plan: StudyPlanSession) {
    setActivePlan(plan);
    const updated = planHistory.map((p) => (p.id === plan.id ? plan : p));
    setPlanHistory(updated);
    saveStudyPlans(updated);
    if (userRef.current) {
      void saveStudyItemToCloud(
        userRef.current.uid,
        "plan",
        plan.id,
        plan.titulo,
        plan.createdAt,
        plan
      ).catch(console.error);
    }
  }

  function handleDeletePlan(id: string) {
    const updated = planHistory.filter((p) => p.id !== id);
    setPlanHistory(updated);
    saveStudyPlans(updated);
    if (activePlan?.id === id) setActivePlan(null);
    if (userRef.current) {
      void deleteStudyItemFromCloud(userRef.current.uid, id).catch(console.error);
    }
  }

  function handleSaveSummary(summary: SummarySession) {
    setActiveSummary(summary);
    const updated = [summary, ...summaryHistory.filter((s) => s.id !== summary.id)];
    setSummaryHistory(updated);
    saveSummaries(updated);
    if (userRef.current) {
      void saveStudyItemToCloud(
        userRef.current.uid,
        "summary",
        summary.id,
        summary.titulo,
        summary.createdAt,
        summary
      ).catch(console.error);
    }
  }

  function handleDeleteSummary(id: string) {
    const updated = summaryHistory.filter((s) => s.id !== id);
    setSummaryHistory(updated);
    saveSummaries(updated);
    if (activeSummary?.id === id) setActiveSummary(null);
    if (userRef.current) {
      void deleteStudyItemFromCloud(userRef.current.uid, id).catch(console.error);
    }
  }

  function handleCompleteExerciseSet(totalAnswered: number, correctCount: number) {
    const nextProgress = recordExerciseProgress(progress, totalAnswered, correctCount);
    setProgress(nextProgress);
    if (userRef.current) {
      void syncProgressToCloud(userRef.current.uid, nextProgress).catch(console.error);
    }
  }

  function handleQuickExercise(topic: string, subject: string) {
    setActiveExercise(null);
    setPrefillExerciseTopic({ topic, subject });
    handleNavigate("ejercicios");
  }

  function handleQuickCameraPhoto(photo: {
    base64: string;
    mimeType: string;
    previewUrl: string;
  }) {
    setActiveHomework(null);
    setPendingPhoto(photo);
    handleNavigate("tareas");
  }

  const handleConsumePendingPhoto = useCallback(() => {
    setPendingPhoto(null);
  }, []);

  function handleOpenEstudio(mode: EstudioSubMode) {
    setEstudioSubMode(mode);
    handleNavigate("estudio");
  }

  function handleOpenModo10(mode: Modo10SubMode) {
    setModo10SubMode(mode);
    handleNavigate("modo10");
  }

  function handleOpenHomework(session: HomeworkSession) {
    setActiveHomework(session);
    handleNavigate("tareas");
  }

  function handleOpenExercise(session: ExerciseSession) {
    setActiveExercise(session);
    handleNavigate("ejercicios");
  }

  function handleOpenPlan(session: StudyPlanSession) {
    setActivePlan(session);
    setEstudioSubMode("plan");
    handleNavigate("estudio");
  }

  function handleOpenSummary(session: SummarySession) {
    setActiveSummary(session);
    setEstudioSubMode("resumen");
    handleNavigate("estudio");
  }

  const savedTotalCount =
    homeworkHistory.length +
    exerciseHistory.length +
    planHistory.length +
    summaryHistory.length;

  const subPageTitle = SUB_PAGE_TITLES[activeTab];
  const isChatTab = activeTab === "chat" && Boolean(user);

  return (
    <MotionConfig reducedMotion="user">
      {/* Pastel Studio Backdrop on Desktop, Edge-to-Edge on actual Mobile */}
      <div className="min-h-dvh w-full bg-[#FAF8FF] sm:bg-gradient-to-br sm:from-[#FFE4E6] sm:via-[#EDE9FE] sm:to-[#D1FAE5] flex items-center justify-center sm:p-4">
        {/* Realistic Pastel-Pearl Smartphone Chassis */}
        <div className="relative w-full h-dvh sm:w-[412px] sm:h-[min(860px,calc(100dvh-2rem))] sm:rounded-[52px] sm:p-[10px] sm:bg-gradient-to-b sm:from-[#FFFFFF] sm:via-[#F3E8FF] sm:to-[#DBEAFE] sm:shadow-[0_28px_80px_rgba(91,33,182,0.22),0_0_0_1px_rgba(167,139,250,0.45)] flex flex-col">
          {/* Side Hardware Buttons (Desktop Phone Frame only) */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[3px] top-[118px] w-[3px] h-7 rounded-l-sm bg-[#C4B5FD]"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[3px] top-[168px] w-[3px] h-12 rounded-l-sm bg-[#C4B5FD]"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[3px] top-[228px] w-[3px] h-12 rounded-l-sm bg-[#C4B5FD]"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -right-[3px] top-[185px] w-[3px] h-16 rounded-r-sm bg-[#C4B5FD]"
          />

          {/* Smartphone Screen */}
          <div className="relative flex-1 w-full h-full bg-[#FAF8FF] text-[#1E1B4B] sm:rounded-[42px] sm:ring-1 sm:ring-violet-200 overflow-hidden flex flex-col">
            {/* Realistic Top Phone Status Bar & Dynamic Island (Desktop Preview Frame) */}
            <div
              aria-hidden="true"
              className="hidden sm:flex shrink-0 h-11 px-7 pt-1.5 items-center justify-between bg-[#FAF8FF] select-none"
            >
              <span className="text-[12px] font-semibold tracking-tight text-[#1E1B4B] tabular-nums w-12">
                {clockText}
              </span>

              {/* Dynamic Island */}
              <div className="w-[104px] h-[27px] rounded-full bg-[#1E1B4B] flex items-center justify-end pr-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#312E81] ring-1 ring-violet-400/50" />
              </div>

              {/* Signal, Wi-Fi & Battery */}
              <div className="flex items-center justify-end gap-1.5 w-14 text-[#1E1B4B]">
                <div className="flex items-end gap-[1.5px] h-2.5">
                  <span className="w-[2px] h-1 rounded-xs bg-[#1E1B4B]" />
                  <span className="w-[2px] h-1.5 rounded-xs bg-[#1E1B4B]" />
                  <span className="w-[2px] h-2 rounded-xs bg-[#1E1B4B]" />
                  <span className="w-[2px] h-2.5 rounded-xs bg-[#1E1B4B]" />
                </div>
                <Wifi className="w-3.5 h-3.5" strokeWidth={2.25} />
                <div className="w-5 h-2.5 rounded-[3px] border border-[#1E1B4B]/70 p-[1.5px] flex items-center">
                  <div className="w-full h-full rounded-[1px] bg-[#1E1B4B]" />
                </div>
              </div>
            </div>

            {!authReady ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
                <Loader2 className="w-7 h-7 animate-spin text-violet-600" />
                <p className="text-xs text-slate-600">Cargando tu cuenta...</p>
              </div>
            ) : !user ? (
              <main className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 flex flex-col">
                <AuthGateView />
              </main>
            ) : (
              <>
                {/* App Top Bar inside the Phone Screen */}
                <header className="shrink-0 h-12 px-4 bg-white/85 backdrop-blur-xl border-b border-violet-100 flex items-center justify-between gap-2">
                  {subPageTitle ? (
                    <button
                      type="button"
                      onClick={() => handleNavigate("inicio")}
                      className="inline-flex items-center gap-2 min-h-[38px] pr-2 text-sm font-semibold text-[#1E1B4B] hover:text-violet-700 transition-colors cursor-pointer truncate"
                    >
                      <ArrowLeft className="w-4 h-4 text-violet-600 shrink-0" />
                      <span className="truncate">{subPageTitle}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleNavigate("inicio")}
                      className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#1E1B4B] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <svg
                        className="w-6 h-6 shrink-0"
                        viewBox="0 0 28 28"
                        fill="none"
                        aria-hidden="true"
                      >
                        <rect width="28" height="28" rx="8" fill="#8B5CF6" />
                        <path
                          d="M17 8.5V16.5C17 18.433 15.433 20 13.5 20C11.567 20 10 18.433 10 16.5"
                          stroke="white"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span>JeremyStudy</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    {cloudLoading && (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin text-violet-600"
                        aria-label="Sincronizando"
                      />
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 tabular-nums px-1">
                      <Flame className="w-3.5 h-3.5" />
                      {progress.streakDays}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCourseEditorOpen(true)}
                      className="min-h-[32px] px-2.5 text-[11px] font-semibold text-violet-900 bg-[#EDE9FE] hover:bg-[#DDD6FE] border border-violet-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {courseProfile ? courseProfile.grade : "Elegir curso"}
                    </button>
                  </div>
                </header>

                {/* Scrollable Mobile App Screen Viewport */}
                <main
                  ref={screenScrollRef}
                  className={`flex-1 min-h-0 px-4 ${
                    isChatTab
                      ? "overflow-hidden py-3 flex flex-col"
                      : "overflow-y-auto no-scrollbar py-4"
                  }`}
                >
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className={isChatTab ? "flex-1 flex flex-col min-h-0" : undefined}
                  >
                    {activeTab === "inicio" && (
                      <InicioView
                        level={level}
                        courseProfile={courseProfile}
                        currentAcademicYear={currentAcademicYear}
                        needsYearlyCheck={needsYearlyCheck}
                        dismissedYearlyCheck={dismissedYearlyCheck}
                        onSaveCourseProfile={handleSaveCourseProfile}
                        onDismissYearlyCheck={() => setDismissedYearlyCheck(true)}
                        onOpenCourseEditor={() => setCourseEditorOpen(true)}
                        progress={progress}
                        dailyGoal={settings.dailyGoal}
                        homeworkHistory={homeworkHistory}
                        exerciseHistory={exerciseHistory}
                        planHistory={planHistory}
                        summaryHistory={summaryHistory}
                        onNavigate={handleNavigate}
                        onOpenEstudio={handleOpenEstudio}
                        onOpenModo10={handleOpenModo10}
                        onQuickExercise={handleQuickExercise}
                        onQuickCameraPhoto={handleQuickCameraPhoto}
                        onOpenHomework={handleOpenHomework}
                        onOpenExercise={handleOpenExercise}
                        onOpenPlan={handleOpenPlan}
                        onOpenSummary={handleOpenSummary}
                      />
                    )}

                    {activeTab === "chat" && (
                      <ChatView
                        courseLabel={courseLabel}
                        userSubjects={userSubjects}
                        tutorStyle={settings.tutorStyle}
                        messages={
                          chatSessions.find((s) => s.id === activeChatId)?.messages ?? []
                        }
                        onSendMessage={handleAddChatMessage}
                        onClearChat={handleStartNewChat}
                      />
                    )}

                    {activeTab === "ajustes" && (
                      <AjustesView
                        user={user}
                        courseProfile={courseProfile}
                        currentAcademicYear={currentAcademicYear}
                        settings={settings}
                        savedTotalCount={savedTotalCount}
                        chatSessions={chatSessions}
                        onUpdateSettings={handleUpdateSettings}
                        onOpenCourseEditor={() => setCourseEditorOpen(true)}
                        onSignOut={handleSignOut}
                        onNavigate={handleNavigate}
                        onOpenChatSession={handleOpenChatSession}
                        onDeleteChatSession={handleDeleteChatSession}
                        onClearAllChats={handleClearAllChats}
                        onResetAllHistory={handleResetAllHistory}
                      />
                    )}

                    {activeTab === "tareas" && (
                      <TareasView
                        level={level}
                        courseLabel={courseLabel}
                        userSubjects={userSubjects}
                        activeSession={activeHomework}
                        pendingPhoto={pendingPhoto}
                        onConsumePendingPhoto={handleConsumePendingPhoto}
                        onSaveSession={handleSaveHomework}
                        onUpdateSession={handleUpdateHomework}
                        onClearActive={() => setActiveHomework(null)}
                        onPracticeTopic={handleQuickExercise}
                      />
                    )}

                    {activeTab === "ejercicios" && (
                      <EjerciciosView
                        level={level}
                        courseLabel={courseLabel}
                        userSubjects={userSubjects}
                        prefillTopic={prefillExerciseTopic}
                        activeSession={activeExercise}
                        onSaveSession={handleSaveExercise}
                        onUpdateSession={handleUpdateExercise}
                        onCompleteSet={handleCompleteExerciseSet}
                        onClearActive={() => setActiveExercise(null)}
                      />
                    )}

                    {activeTab === "estudio" && (
                      <EstudioView
                        level={level}
                        courseLabel={courseLabel}
                        userSubjects={userSubjects}
                        subMode={estudioSubMode}
                        onChangeSubMode={setEstudioSubMode}
                        activePlan={activePlan}
                        activeSummary={activeSummary}
                        onSavePlan={handleSavePlan}
                        onUpdatePlan={handleUpdatePlan}
                        onClearPlan={() => setActivePlan(null)}
                        onSaveSummary={handleSaveSummary}
                        onClearSummary={() => setActiveSummary(null)}
                        onPracticeTopic={handleQuickExercise}
                      />
                    )}

                    {activeTab === "cuaderno" && (
                      <CuadernoView
                        homeworkHistory={homeworkHistory}
                        exerciseHistory={exerciseHistory}
                        planHistory={planHistory}
                        summaryHistory={summaryHistory}
                        onOpenHomework={handleOpenHomework}
                        onOpenExercise={handleOpenExercise}
                        onOpenPlan={handleOpenPlan}
                        onOpenSummary={handleOpenSummary}
                        onDeleteHomework={handleDeleteHomework}
                        onDeleteExercise={handleDeleteExercise}
                        onDeletePlan={handleDeletePlan}
                        onDeleteSummary={handleDeleteSummary}
                      />
                    )}

                    {activeTab === "modo10" && (
                      <Modo10View
                        courseLabel={courseLabel}
                        userSubjects={userSubjects}
                        subMode={modo10SubMode}
                        onChangeSubMode={setModo10SubMode}
                      />
                    )}
                  </motion.div>
                </main>

                {/* Fixed Native 3-Tab Bottom Bar inside the Phone Screen: Inicio · Chat · Ajustes */}
                <nav
                  aria-label="Menú inferior"
                  className="shrink-0 bg-white/90 backdrop-blur-xl border-t border-violet-100 pb-safe"
                >
                  <div className="grid grid-cols-3 h-[58px]">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active =
                        item.id === "inicio"
                          ? activeTab !== "chat" && activeTab !== "ajustes"
                          : activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.id)}
                          className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                            active ? "text-violet-700" : "text-slate-400 hover:text-violet-600"
                          }`}
                        >
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute top-0 w-10 h-0.5 rounded-full bg-violet-500"
                            />
                          )}
                          <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.25 : 1.75} />
                          <span className="text-[11px] font-semibold tracking-tight mt-1 whitespace-nowrap">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Phone Home Gesture Indicator (Desktop Frame) */}
                  <div className="hidden sm:flex justify-center pb-2 pt-0.5" aria-hidden="true">
                    <div className="w-28 h-1 rounded-full bg-violet-950/20" />
                  </div>
                </nav>

                {/* Course Editor Bottom Sheet inside the Phone Screen */}
                {courseEditorOpen && (
                  <div className="absolute inset-0 z-50 flex items-end bg-indigo-950/35 backdrop-blur-xs">
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Configurar curso y asignaturas"
                      className="w-full max-h-[88%] overflow-y-auto no-scrollbar bg-[#FAF8FF] border-t border-violet-200 rounded-t-3xl p-5 pb-safe shadow-2xl"
                    >
                      <div className="w-10 h-1.5 bg-violet-300 rounded-full mx-auto mb-4" />
                      <CourseSetupCard
                        currentAcademicYear={currentAcademicYear}
                        existingProfile={courseProfile}
                        isNewSchoolYear={needsYearlyCheck}
                        onSave={handleSaveCourseProfile}
                        onCancel={() => setCourseEditorOpen(false)}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Home Gesture Indicator on Login Screen too (Desktop Frame) */}
            {(!authReady || !user) && (
              <div className="hidden sm:flex justify-center pb-2.5 pt-1 shrink-0" aria-hidden="true">
                <div className="w-28 h-1 rounded-full bg-violet-950/20" />
              </div>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
