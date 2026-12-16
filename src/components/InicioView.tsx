import {
  Award,
  BookOpen,
  CalendarDays,
  Camera,
  ChevronRight,
  Dumbbell,
  FileText,
  Flame,
  GraduationCap,
  Layers,
  NotebookPen,
  PenLine,
  Presentation,
  ScanLine,
  Target,
} from "lucide-react";
import { useRef } from "react";
import {
  AcademicLevel,
  AppTab,
  DailyProgress,
  EstudioSubMode,
  ExerciseSession,
  HomeworkSession,
  Modo10SubMode,
  StudentCourseProfile,
  StudyPlanSession,
  SummarySession,
} from "../types";
import { compressImageFile, formatRelativeDate } from "../utils/storage";
import CourseSetupCard from "./CourseSetupCard";

interface InicioViewProps {
  level: AcademicLevel;
  courseProfile: StudentCourseProfile | null;
  currentAcademicYear: string;
  needsYearlyCheck: boolean;
  dismissedYearlyCheck: boolean;
  onSaveCourseProfile: (profile: StudentCourseProfile) => void;
  onDismissYearlyCheck: () => void;
  onOpenCourseEditor: () => void;
  progress: DailyProgress;
  dailyGoal: number;
  homeworkHistory: HomeworkSession[];
  exerciseHistory: ExerciseSession[];
  planHistory: StudyPlanSession[];
  summaryHistory: SummarySession[];
  onNavigate: (tab: AppTab) => void;
  onOpenEstudio: (mode: EstudioSubMode) => void;
  onOpenModo10: (mode: Modo10SubMode) => void;
  onQuickExercise: (topic: string, subject: string) => void;
  onQuickCameraPhoto: (photo: { base64: string; mimeType: string; previewUrl: string }) => void;
  onOpenHomework: (session: HomeworkSession) => void;
  onOpenExercise: (session: ExerciseSession) => void;
  onOpenPlan: (session: StudyPlanSession) => void;
  onOpenSummary: (session: SummarySession) => void;
}

const DEFAULT_QUICK_STARTERS = [
  { subject: "Matemáticas", topic: "Ecuaciones de 1º y 2º grado" },
  { subject: "Inglés", topic: "Verbos irregulares y tiempos" },
  { subject: "Física", topic: "Leyes de Newton y MRU" },
  { subject: "Lengua y Literatura", topic: "Análisis sintáctico" },
  { subject: "Química", topic: "Tabla periódica y enlaces" },
  { subject: "Programación", topic: "Bucles y funciones" },
];

const WEEK_LABELS = ["L", "M", "X", "J", "V", "S", "D"];

function getWeekDays(activeDates: string[] = [], todayKey: string) {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon);

  return WEEK_LABELS.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
    return {
      label,
      dayNum: d.getDate(),
      key,
      isToday: key === todayKey,
      active: activeDates.includes(key) || (key === todayKey && activeDates.includes(todayKey)),
    };
  });
}

export default function InicioView({
  level,
  courseProfile,
  currentAcademicYear,
  needsYearlyCheck,
  dismissedYearlyCheck,
  onSaveCourseProfile,
  onDismissYearlyCheck,
  onOpenCourseEditor,
  progress,
  dailyGoal,
  homeworkHistory,
  exerciseHistory,
  planHistory,
  summaryHistory,
  onNavigate,
  onOpenEstudio,
  onOpenModo10,
  onQuickExercise,
  onQuickCameraPhoto,
  onOpenHomework,
  onOpenExercise,
  onOpenPlan,
  onOpenSummary,
}: InicioViewProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const totalToday = progress.tasksSolved + progress.exercisesCompleted;
  const goalPct = Math.min(100, Math.round((totalToday / dailyGoal) * 100));
  const ringRadius = 19;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (goalPct / 100) * ringCircumference;

  const weekDays = getWeekDays(progress.activeDates, progress.dateKey);

  const quickSubjects =
    courseProfile && courseProfile.subjects.length > 0
      ? courseProfile.subjects.map((subj) => {
          const preset = DEFAULT_QUICK_STARTERS.find(
            (d) => d.subject.toLowerCase() === subj.toLowerCase()
          );
          return {
            subject: subj,
            topic: preset ? preset.topic : `Repaso general de ${subj}`,
          };
        })
      : DEFAULT_QUICK_STARTERS;

  const savedTotalCount =
    homeworkHistory.length +
    exerciseHistory.length +
    planHistory.length +
    summaryHistory.length;

  const recentCombined = [
    ...homeworkHistory.map((h) => ({ kind: "homework" as const, date: h.createdAt, item: h })),
    ...exerciseHistory.map((e) => ({ kind: "exercise" as const, date: e.createdAt, item: e })),
    ...planHistory.map((p) => ({ kind: "plan" as const, date: p.createdAt, item: p })),
    ...summaryHistory.map((s) => ({ kind: "summary" as const, date: s.createdAt, item: s })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 3);

  async function handleQuickPhotoChange(file: File | undefined) {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      onQuickCameraPhoto(compressed);
    } catch {
      onNavigate("tareas");
    }
  }

  return (
    <div className="space-y-4">
      {/* Greeting + Course Switcher */}
      <section className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-violet-700 truncate">
            {courseProfile
              ? `${courseProfile.grade} · Curso ${courseProfile.academicYear.replace("-", "–")}`
              : `Tu tutor personal · ${level}`}
          </p>
          <h1 className="text-xl font-bold tracking-tight text-[#1E1B4B] truncate">
            ¿Qué estudiamos hoy?
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenCourseEditor}
          className="min-h-[38px] px-3 py-1.5 rounded-2xl bg-white hover:bg-[#F5F3FF] border border-violet-200 text-[11px] font-semibold text-violet-900 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
        >
          <GraduationCap className="w-3.5 h-3.5 text-violet-600 shrink-0" />
          <span>{courseProfile ? `${courseProfile.subjects.length} mat.` : "Curso"}</span>
        </button>
      </section>

      {/* Yearly Course & Subjects Check-In Card */}
      {needsYearlyCheck && !dismissedYearlyCheck && (
        <section className="bg-gradient-to-br from-[#EDE9FE] via-[#FAF5FF] to-[#FCE7F3] border border-violet-300 rounded-3xl p-4 shadow-xs">
          <CourseSetupCard
            currentAcademicYear={currentAcademicYear}
            existingProfile={courseProfile}
            isNewSchoolYear={Boolean(courseProfile)}
            onSave={onSaveCourseProfile}
            onCancel={onDismissYearlyCheck}
          />
        </section>
      )}

      {/* Primary Hero Card: Hacer la tarea */}
      <section className="relative overflow-hidden rounded-3xl border border-violet-300 bg-gradient-to-br from-[#E9D5FF] via-[#E0E7FF] to-[#FCE7F3] p-4 space-y-4 shadow-xs">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleQuickPhotoChange(e.target.files?.[0])}
        />

        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/85 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
            <ScanLine className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#1E1B4B] leading-tight">Hacer la tarea</h2>
            <p className="mt-1 text-xs text-[#312E81] leading-relaxed">
              Saca una foto a tu libreta o escribe el problema para verlo paso a paso.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="min-h-[46px] px-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Hacer foto</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("tareas")}
            className="min-h-[46px] px-3 rounded-2xl bg-white/90 hover:bg-white border border-violet-200 active:scale-[0.98] text-[#312E81] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
          >
            <PenLine className="w-4 h-4 shrink-0" />
            <span>Escribir</span>
          </button>
        </div>
      </section>

      {/* 2x2 Mobile Bento Tool Grid (Mint, Peach, Sky, Rose Pastels) */}
      <section className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate("ejercicios")}
          className="bg-[#D1FAE5] hover:bg-[#A7F3D0] active:scale-[0.98] border border-emerald-300 rounded-3xl p-3.5 text-left space-y-2.5 transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-white/85 text-emerald-700 flex items-center justify-center">
            <Dumbbell className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#064E3B]">Ejercicios</p>
            <p className="text-[11px] text-emerald-900/80 leading-snug mt-0.5">Test y preguntas</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenEstudio("plan")}
          className="bg-[#FFEDD5] hover:bg-[#FED7AA] active:scale-[0.98] border border-orange-300 rounded-3xl p-3.5 text-left space-y-2.5 transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-white/85 text-orange-600 flex items-center justify-center">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#7C2D12]">Plan IA</p>
            <p className="text-[11px] text-orange-900/80 leading-snug mt-0.5">Calendario diario</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenEstudio("resumen")}
          className="bg-[#E0F2FE] hover:bg-[#BAE6FD] active:scale-[0.98] border border-sky-300 rounded-3xl p-3.5 text-left space-y-2.5 transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-white/85 text-sky-700 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0C4A6E]">Resúmenes</p>
            <p className="text-[11px] text-sky-900/80 leading-snug mt-0.5">Esquemas y fichas</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("cuaderno")}
          className="bg-[#FCE7F3] hover:bg-[#FBCFE8] active:scale-[0.98] border border-pink-300 rounded-3xl p-3.5 text-left space-y-2.5 transition-all cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-white/85 text-pink-600 flex items-center justify-center">
            <NotebookPen className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#831843]">Cuaderno</p>
            <p className="text-[11px] text-pink-900/80 leading-snug mt-0.5 tabular-nums">
              {savedTotalCount} {savedTotalCount === 1 ? "guardado" : "guardados"}
            </p>
          </div>
        </button>
      </section>

      {/* Modo 10 · Impresiona al profe */}
      <section className="bg-gradient-to-br from-[#FEF3C7] via-[#FCE7F3] to-[#E0E7FF] border border-amber-300 rounded-3xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-amber-800">Para sacar sobresaliente</p>
            <h2 className="text-base font-bold text-[#1E1B4B] leading-tight">
              Modo 10 · Impresiona al profe
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenModo10("nota")}
            className="min-h-[36px] px-3 rounded-xl bg-white/90 hover:bg-white border border-amber-300 text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer"
          >
            Abrir
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onOpenModo10("nota")}
            className="min-h-[74px] p-2.5 rounded-2xl bg-white/90 hover:bg-white border border-emerald-200 flex flex-col items-start justify-between text-left transition-colors cursor-pointer"
          >
            <Award className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#064E3B] leading-tight">Subir al 10</p>
              <p className="text-[10px] text-emerald-800/80 mt-0.5">Corrector IA</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenModo10("exposicion")}
            className="min-h-[74px] p-2.5 rounded-2xl bg-white/90 hover:bg-white border border-violet-200 flex flex-col items-start justify-between text-left transition-colors cursor-pointer"
          >
            <Presentation className="w-4 h-4 text-violet-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#312E81] leading-tight">Exposición</p>
              <p className="text-[10px] text-violet-800/80 mt-0.5">Guion + defensa</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenModo10("flashcards")}
            className="min-h-[74px] p-2.5 rounded-2xl bg-white/90 hover:bg-white border border-amber-200 flex flex-col items-start justify-between text-left transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#78350F] leading-tight">Flashcards</p>
              <p className="text-[10px] text-amber-800/80 mt-0.5">Tarjetas 3D</p>
            </div>
          </button>
        </div>
      </section>

      {/* Weekly Streak & Goal Strip */}
      <section className="bg-white border border-violet-200 rounded-3xl p-4 space-y-3.5 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#1E1B4B]">Tu semana</h2>
          <span className="text-[11px] text-slate-600 tabular-nums">
            Meta hoy: {totalToday}/{dailyGoal}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {weekDays.map((d) => (
            <div
              key={d.key}
              className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 border text-center ${
                d.active
                  ? "bg-[#EDE9FE] border-violet-400 text-violet-900"
                  : d.isToday
                  ? "bg-[#FEF3C7] border-amber-300 text-amber-950"
                  : "bg-[#F8F7FF] border-violet-100 text-slate-500"
              }`}
            >
              <span className="text-[10px] font-semibold">{d.label}</span>
              <span className="text-[11px] font-mono font-semibold tabular-nums">{d.dayNum}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#F5F3FF] border border-violet-200 p-2.5 flex items-center gap-2.5">
            <svg className="w-10 h-10 shrink-0 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#DDD6FE"
                strokeWidth="4"
              />
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#7C3AED"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div>
              <p className="text-lg font-bold text-[#1E1B4B] tabular-nums leading-none">
                {progress.exercisesCompleted}
              </p>
              <p className="mt-1 text-[11px] text-slate-600">Ejercicios</p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFFBEB] border border-amber-200 p-2.5 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FEF3C7] text-amber-600 flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <p className="text-lg font-bold text-[#78350F] tabular-nums leading-none">
                {progress.streakDays}
              </p>
              <p className="mt-1 text-[11px] text-amber-800/80">
                {progress.streakDays === 1 ? "Día racha" : "Días racha"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal Swipeable Subjects Carousel */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-semibold text-[#1E1B4B]">
            {courseProfile ? `Practicar · ${courseProfile.grade}` : "Práctica rápida"}
          </h2>
          <button
            type="button"
            onClick={courseProfile ? onOpenCourseEditor : () => onNavigate("ejercicios")}
            className="text-[11px] font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
          >
            {courseProfile ? "Editar" : "Ver más"}
          </button>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {quickSubjects.map((item, idx) => {
            const cardTints = [
              "bg-[#E0F2FE] border-sky-200 hover:bg-[#BAE6FD]",
              "bg-[#D1FAE5] border-emerald-200 hover:bg-[#A7F3D0]",
              "bg-[#FCE7F3] border-pink-200 hover:bg-[#FBCFE8]",
              "bg-[#FFEDD5] border-orange-200 hover:bg-[#FED7AA]",
              "bg-[#EDE9FE] border-violet-200 hover:bg-[#DDD6FE]",
              "bg-[#FEF3C7] border-amber-200 hover:bg-[#FDE68A]",
            ];
            const tint = cardTints[idx % cardTints.length];
            return (
              <button
                key={item.subject}
                type="button"
                onClick={() => onQuickExercise(item.topic, item.subject)}
                className={`min-w-[164px] max-w-[180px] p-3 rounded-2xl border text-left space-y-2 transition-colors cursor-pointer shrink-0 ${tint}`}
              >
                <div className="w-8 h-8 rounded-xl bg-white/85 text-violet-700 flex items-center justify-center">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#1E1B4B] truncate">{item.subject}</p>
                  <p className="text-[11px] text-slate-700 truncate mt-0.5">{item.topic}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section className="bg-white border border-violet-200 rounded-3xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-semibold text-[#1E1B4B]">Actividad reciente</h2>
          {recentCombined.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("cuaderno")}
              className="text-[11px] font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
            >
              Ver todo
            </button>
          )}
        </div>

        {recentCombined.length === 0 ? (
          <div className="py-5 text-center space-y-1.5">
            <p className="text-xs font-medium text-[#312E81]">Sin sesiones guardadas todavía</p>
            <p className="text-[11px] text-slate-500">
              Tus tareas, ejercicios, planes y resúmenes aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-violet-100">
            {recentCombined.map((entry) => {
              if (entry.kind === "homework") {
                const h = entry.item;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onOpenHomework(h)}
                    className="w-full min-h-[54px] py-2 flex items-center justify-between gap-2.5 text-left hover:bg-[#F5F3FF] -mx-1.5 px-1.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-violet-700 flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E1B4B] truncate">{h.titulo}</p>
                        <p className="text-[11px] text-slate-600 truncate">
                          Tarea · {h.materiaDetectada} · {formatRelativeDate(h.createdAt)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              }
              if (entry.kind === "exercise") {
                const e = entry.item;
                const score = e.results.filter((r) => r.isCorrect).length;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onOpenExercise(e)}
                    className="w-full min-h-[54px] py-2 flex items-center justify-between gap-2.5 text-left hover:bg-[#ECFDF5] -mx-1.5 px-1.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#D1FAE5] text-emerald-700 flex items-center justify-center shrink-0">
                        <Dumbbell className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E1B4B] truncate">{e.tituloSet}</p>
                        <p className="text-[11px] text-slate-600 truncate tabular-nums">
                          Ejercicios · {score}/{e.ejercicios.length} · {formatRelativeDate(e.createdAt)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              }
              if (entry.kind === "plan") {
                const p = entry.item;
                const total = p.dias.reduce((a, d) => a + d.tareas.length, 0);
                const done = p.dias.reduce((a, d) => a + d.tareas.filter((t) => t.done).length, 0);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenPlan(p)}
                    className="w-full min-h-[54px] py-2 flex items-center justify-between gap-2.5 text-left hover:bg-[#FFF7ED] -mx-1.5 px-1.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#FFEDD5] text-orange-600 flex items-center justify-center shrink-0">
                        <CalendarDays className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E1B4B] truncate">{p.titulo}</p>
                        <p className="text-[11px] text-slate-600 truncate tabular-nums">
                          Plan · {done}/{total} · {formatRelativeDate(p.createdAt)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              }
              const s = entry.item;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenSummary(s)}
                  className="w-full min-h-[54px] py-2 flex items-center justify-between gap-2.5 text-left hover:bg-[#F0F9FF] -mx-1.5 px-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-sky-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1E1B4B] truncate">{s.titulo}</p>
                      <p className="text-[11px] text-slate-600 truncate">
                        Resumen · {s.materia} · {formatRelativeDate(s.createdAt)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
