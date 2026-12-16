import {
  AlertCircle,
  ArrowLeft,
  BookMarked,
  CalendarDays,
  Camera,
  Check,
  CheckSquare,
  Copy,
  Dumbbell,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Lightbulb,
  Loader2,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AcademicLevel,
  EstudioSubMode,
  StudyPlanSession,
  SummaryFormat,
  SummarySession,
} from "../types";
import { compressImageFile } from "../utils/storage";

interface EstudioViewProps {
  level: AcademicLevel;
  courseLabel: string;
  userSubjects: string[];
  subMode: EstudioSubMode;
  onChangeSubMode: (mode: EstudioSubMode) => void;
  activePlan: StudyPlanSession | null;
  activeSummary: SummarySession | null;
  onSavePlan: (plan: StudyPlanSession) => void;
  onUpdatePlan: (plan: StudyPlanSession) => void;
  onClearPlan: () => void;
  onSaveSummary: (summary: SummarySession) => void;
  onClearSummary: () => void;
  onPracticeTopic: (topic: string, subject: string) => void;
}

const PLAN_EXAMPLES = [
  {
    label: "Examen Mates (5d)",
    goal: "Aprobar el examen de álgebra y funciones",
    subjects: "Ecuaciones de segundo grado, sistemas de ecuaciones, funciones lineales",
    days: 5,
    hours: "1 hora",
  },
  {
    label: "Trimestrales (7d)",
    goal: "Preparar exámenes trimestrales sin agobios",
    subjects: "Historia contemporánea, Física (cinemática), Inglés",
    days: 7,
    hours: "2 horas",
  },
];

const SUMMARY_EXAMPLES = [
  {
    label: "Revolución Industrial",
    content: "La Primera y Segunda Revolución Industrial: causas, inventos clave y consecuencias sociales.",
  },
  {
    label: "Célula animal y vegetal",
    content: "Diferencias estructurales y funciones de los orgánulos entre célula animal y célula vegetal.",
  },
];

export default function EstudioView({
  level,
  courseLabel,
  userSubjects,
  subMode,
  onChangeSubMode,
  activePlan,
  activeSummary,
  onSavePlan,
  onUpdatePlan,
  onClearPlan,
  onSaveSummary,
  onClearSummary,
  onPracticeTopic,
}: EstudioViewProps) {
  // Plan state
  const [goal, setGoal] = useState("");
  const [subjects, setSubjects] = useState("");
  const [days, setDays] = useState(5);
  const [hoursPerDay, setHoursPerDay] = useState("1 hora");
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);

  // Summary state
  const [summaryInput, setSummaryInput] = useState("");
  const [summaryFormat, setSummaryFormat] = useState<SummaryFormat>("esquema");
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedDayIndex(0);
  }, [activePlan?.id]);

  useEffect(() => {
    setRevealedAnswers({});
    setCopied(false);
  }, [activeSummary?.id]);

  async function handleGeneratePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!goal.trim()) {
      setPlanError("Escribe tu objetivo o examen para organizar el plan.");
      return;
    }

    setPlanLoading(true);
    setPlanError(null);

    try {
      const res = await fetch("/api/study-plan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: goal.trim(),
          subjects: subjects.trim(),
          days,
          hoursPerDay,
          level: courseLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo crear el plan de estudios.");
      }

      const plan: StudyPlanSession = {
        id: `plan_${Date.now()}`,
        createdAt: new Date().toISOString(),
        goal: goal.trim(),
        subjects: subjects.trim(),
        days,
        hoursPerDay,
        level,
        titulo: data.titulo || goal.trim(),
        estrategia: data.estrategia || "",
        dias: Array.isArray(data.dias)
          ? data.dias.map((d: StudyPlanSession["dias"][number]) => ({
              ...d,
              tareas: Array.isArray(d.tareas)
                ? d.tareas.map((t) => ({ ...t, done: false }))
                : [],
            }))
          : [],
      };

      setSelectedDayIndex(0);
      onSavePlan(plan);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Error al generar el plan.");
    } finally {
      setPlanLoading(false);
    }
  }

  function handleTogglePlanTask(dayIdx: number, taskId: string) {
    if (!activePlan) return;
    const updated: StudyPlanSession = {
      ...activePlan,
      dias: activePlan.dias.map((day, idx) =>
        idx !== dayIdx
          ? day
          : {
              ...day,
              tareas: day.tareas.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
            }
      ),
    };
    onUpdatePlan(updated);
  }

  function handleSummarizeFromPlanTask(taskTitle: string, taskDesc: string) {
    onClearSummary();
    setSummaryInput(`${taskTitle}: ${taskDesc}`);
    onChangeSubMode("resumen");
  }

  async function handleSummaryFile(file: File | undefined) {
    if (!file) return;
    setSummaryError(null);
    try {
      const compressed = await compressImageFile(file);
      setImageBase64(compressed.base64);
      setImageMimeType(compressed.mimeType);
      setImagePreview(compressed.previewUrl);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "No se pudo cargar la imagen.");
    }
  }

  function clearSummaryPhoto() {
    setImageBase64(null);
    setImageMimeType(null);
    setImagePreview(null);
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  }

  async function handleGenerateSummary(e: React.FormEvent) {
    e.preventDefault();
    if (!summaryInput.trim() && !imageBase64) {
      setSummaryError("Escribe un tema, pega tus apuntes o sube una foto para resumir.");
      return;
    }

    setSummaryLoading(true);
    setSummaryError(null);

    try {
      const res = await fetch("/api/summary/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: summaryInput.trim(),
          format: summaryFormat,
          level: courseLabel,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo generar el resumen.");
      }

      const summary: SummarySession = {
        id: `sum_${Date.now()}`,
        createdAt: new Date().toISOString(),
        sourceText: summaryInput.trim() || "Apuntes desde fotografía",
        format: summaryFormat,
        level,
        hasImage: Boolean(imageBase64),
        titulo: data.titulo || "Resumen de estudio",
        materia: data.materia || "General",
        ideaCentral: data.ideaCentral || "",
        puntosClave: Array.isArray(data.puntosClave) ? data.puntosClave : [],
        conceptos: Array.isArray(data.conceptos) ? data.conceptos : [],
        preguntasRepaso: Array.isArray(data.preguntasRepaso) ? data.preguntasRepaso : [],
      };

      onSaveSummary(summary);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Error al crear el resumen.");
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleCopySummary() {
    if (!activeSummary) return;
    const text = [
      activeSummary.titulo,
      `Idea central: ${activeSummary.ideaCentral}`,
      "",
      "Puntos clave:",
      ...activeSummary.puntosClave.map((p, i) => `${i + 1}. ${p.titulo}: ${p.detalle}`),
      "",
      "Conceptos:",
      ...activeSummary.conceptos.map((c) => `- ${c.termino}: ${c.definicion}`),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  const totalPlanTasks =
    activePlan?.dias.reduce((acc, d) => acc + d.tareas.length, 0) ?? 0;
  const donePlanTasks =
    activePlan?.dias.reduce((acc, d) => acc + d.tareas.filter((t) => t.done).length, 0) ?? 0;
  const planPct = totalPlanTasks > 0 ? Math.round((donePlanTasks / totalPlanTasks) * 100) : 0;

  const activeDay = activePlan?.dias[selectedDayIndex] || activePlan?.dias[0];

  return (
    <div className="space-y-4">
      {/* Top Segmented Mode Switcher */}
      <div
        role="tablist"
        aria-label="Herramientas de estudio"
        className="grid grid-cols-2 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subMode === "plan"}
          onClick={() => onChangeSubMode("plan")}
          className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            subMode === "plan"
              ? "bg-[#7C3AED] text-white"
              : "text-violet-900/75 hover:text-[#1E1B4B]"
          }`}
        >
          <CalendarDays className="w-4 h-4 shrink-0" />
          <span>Plan de estudios</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subMode === "resumen"}
          onClick={() => onChangeSubMode("resumen")}
          className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            subMode === "resumen"
              ? "bg-[#7C3AED] text-white"
              : "text-violet-900/75 hover:text-[#1E1B4B]"
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>Resúmenes IA</span>
        </button>
      </div>

      {/* MODE 1: PLAN DE ESTUDIOS */}
      {subMode === "plan" && (
        <>
          {planLoading ? (
            <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-8 text-center space-y-3 my-4">
              <Loader2 className="w-8 h-8 text-violet-600 animate-spin mx-auto" />
              <p className="text-base font-semibold text-[#1E1B4B]">Organizando tu calendario...</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Repartiendo lectura, resúmenes y bloques de ejercicios según tus días disponibles.
              </p>
            </div>
          ) : activePlan ? (
            <div className="space-y-4">
              {/* Top Back Bar */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearPlan();
                    setGoal("");
                    setSubjects("");
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-white border border-violet-200 hover:bg-[#F5F3FF] text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Nuevo plan</span>
                </button>
                <span className="text-xs font-bold text-emerald-700 tabular-nums">
                  {donePlanTasks}/{totalPlanTasks} bloques ({planPct}%)
                </span>
              </div>

              {/* Plan Summary Header */}
              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3">
                <p className="text-xs font-semibold text-violet-700 tabular-nums">
                  {activePlan.days} días · {activePlan.hoursPerDay}/día · {activePlan.level}
                </p>
                <h2 className="text-lg font-bold text-[#1E1B4B] text-balance">{activePlan.titulo}</h2>
                <div className="h-2 w-full bg-[#F3E8FF] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: `${planPct}%` }}
                  />
                </div>
                {activePlan.estrategia && (
                  <div className="p-3 rounded-2xl bg-[#FEF3C7] border border-amber-300 text-xs text-[#78350F] flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{activePlan.estrategia}</span>
                  </div>
                )}
              </div>

              {/* Horizontal Day Selector Pills */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {activePlan.dias.map((day, idx) => {
                  const selected = idx === selectedDayIndex;
                  const allDone =
                    day.tareas.length > 0 && day.tareas.every((t) => Boolean(t.done));
                  return (
                    <button
                      key={day.diaNumero}
                      type="button"
                      onClick={() => setSelectedDayIndex(idx)}
                      className={`min-h-[42px] px-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                        selected
                          ? "border-violet-600 bg-[#7C3AED] text-white"
                          : allDone
                          ? "border-emerald-300 bg-[#D1FAE5] text-[#065F46]"
                          : "border-violet-200 bg-white text-[#1E1B4B] hover:bg-[#F5F3FF]"
                      }`}
                    >
                      <span>Día {day.diaNumero}</span>
                      {allDone && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>

              {/* Selected Day Tasks */}
              {activeDay && (
                <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-violet-100 pb-2.5">
                    <h3 className="text-sm font-bold text-[#1E1B4B]">
                      Día {activeDay.diaNumero} · {activeDay.enfoque}
                    </h3>
                    <span className="text-xs text-slate-600 shrink-0 tabular-nums">
                      {activeDay.duracionTotal}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {activeDay.tareas.map((task) => (
                      <div
                        key={task.id}
                        className={`p-3.5 rounded-2xl border transition-colors ${
                          task.done
                            ? "bg-[#D1FAE5] border-emerald-300"
                            : "bg-[#F8F7FF] border-violet-200"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => handleTogglePlanTask(selectedDayIndex, task.id)}
                            aria-label={
                              task.done
                                ? `Desmarcar ${task.titulo}`
                                : `Completar ${task.titulo}`
                            }
                            className="min-h-[36px] min-w-[36px] -ml-1 -mt-1 flex items-center justify-center text-violet-700 hover:text-[#1E1B4B] cursor-pointer shrink-0"
                          >
                            {task.done ? (
                              <CheckSquare className="w-5 h-5 text-emerald-700" />
                            ) : (
                              <Square className="w-5 h-5 text-violet-400" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-sm font-semibold ${
                                  task.done ? "line-through text-emerald-900/65" : "text-[#1E1B4B]"
                                }`}
                              >
                                {task.titulo}
                              </p>
                              <span className="text-xs text-slate-600 shrink-0 tabular-nums">
                                {task.duracion}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {task.descripcion}
                            </p>

                            <div className="pt-1">
                              {task.tipo === "ejercicios" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPracticeTopic(task.titulo, activePlan.subjects || "General")
                                  }
                                  className="min-h-[34px] px-2.5 text-xs font-semibold text-[#065F46] bg-[#D1FAE5] hover:bg-emerald-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Dumbbell className="w-3.5 h-3.5" />
                                  <span>Practicar ahora</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSummarizeFromPlanTask(task.titulo, task.descripcion)
                                  }
                                  className="min-h-[34px] px-2.5 text-xs font-semibold text-violet-800 bg-[#EDE9FE] hover:bg-violet-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Crear resumen</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleGeneratePlan} className="space-y-4">
              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">Crear plan de estudios</h2>
                  <p className="text-xs text-slate-600 mt-0.5">Adaptado a {courseLabel}</p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="plan-goal" className="block text-xs font-semibold text-[#1E1B4B]">
                    Objetivo o examen
                  </label>
                  <input
                    id="plan-goal"
                    type="text"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="Ej. Aprobar el examen de Química e Historia"
                    className="w-full min-h-[46px] px-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="plan-subjects"
                      className="block text-xs font-semibold text-[#1E1B4B]"
                    >
                      Temas o asignaturas
                    </label>
                    {userSubjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSubjects(userSubjects.join(", "))}
                        className="text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
                      >
                        Usar mis asignaturas
                      </button>
                    )}
                  </div>
                  <textarea
                    id="plan-subjects"
                    rows={3}
                    value={subjects}
                    onChange={(e) => setSubjects(e.target.value)}
                    placeholder="Ej. Enlace químico, estequiometría, Revolución Francesa..."
                    className="w-full p-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500 resize-none"
                  />
                  {!goal && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                      {PLAN_EXAMPLES.map((ex) => (
                        <button
                          key={ex.label}
                          type="button"
                          onClick={() => {
                            setGoal(ex.goal);
                            setSubjects(ex.subjects);
                            setDays(ex.days);
                            setHoursPerDay(ex.hours);
                          }}
                          className="min-h-[34px] px-3 text-xs font-medium text-violet-900 bg-[#F3E8FF] hover:bg-[#EDE9FE] border border-violet-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#1E1B4B]">
                    ¿Cuántos días tienes?
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
                    {[3, 5, 7, 14].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDays(d)}
                        className={`min-h-[38px] rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          days === d
                            ? "bg-[#7C3AED] text-white"
                            : "text-violet-900/75 hover:text-[#1E1B4B]"
                        }`}
                      >
                        {d} d
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#1E1B4B]">
                    Tiempo disponible al día
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
                    {["30 min", "1 hora", "2 horas", "3+ horas"].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setHoursPerDay(h)}
                        className={`min-h-[38px] px-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          hoursPerDay === h
                            ? "bg-[#7C3AED] text-white"
                            : "text-violet-900/75 hover:text-[#1E1B4B]"
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {planError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-[#FFE4E6] border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{planError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
              >
                <CalendarDays className="w-4 h-4" />
                <span>Generar plan con IA</span>
              </button>
            </form>
          )}
        </>
      )}

      {/* MODE 2: RESÚMENES CON IA */}
      {subMode === "resumen" && (
        <>
          {summaryLoading ? (
            <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-8 text-center space-y-3 my-4">
              <Loader2 className="w-8 h-8 text-violet-600 animate-spin mx-auto" />
              <p className="text-base font-semibold text-[#1E1B4B]">Sintetizando ideas clave...</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Extrayendo los puntos esenciales, definiciones y preguntas para repasar rápido.
              </p>
            </div>
          ) : activeSummary ? (
            <div className="space-y-4">
              {/* Top Back Bar */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearSummary();
                    setSummaryInput("");
                    clearSummaryPhoto();
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-white border border-violet-200 hover:bg-[#F5F3FF] text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Nuevo resumen</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="min-h-[40px] px-3 text-xs font-semibold text-violet-900 bg-[#EDE9FE] hover:bg-violet-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-5">
                <div className="space-y-2.5 border-b border-violet-100 pb-4">
                  <span className="text-xs font-semibold text-sky-700">
                    {activeSummary.materia} · {activeSummary.level}
                  </span>
                  <h2 className="text-lg font-bold text-[#1E1B4B] text-balance">
                    {activeSummary.titulo}
                  </h2>
                  <div className="p-3.5 rounded-2xl bg-[#E0F2FE] border border-sky-300">
                    <p className="text-xs font-bold text-[#0369A1] mb-1">Idea central</p>
                    <p className="text-xs sm:text-sm text-[#0C4A6E] leading-relaxed">
                      {activeSummary.ideaCentral}
                    </p>
                  </div>
                </div>

                {/* Key Points */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-[#1E1B4B]">Puntos clave</h3>
                  <div className="space-y-2">
                    {activeSummary.puntosClave.map((punto, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-[#F8F7FF] border border-violet-200 space-y-1"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs font-bold text-violet-700 tabular-nums shrink-0">
                            {String(idx + 1).padStart(2, "0")}.
                          </span>
                          <h4 className="text-sm font-semibold text-[#1E1B4B]">{punto.titulo}</h4>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {punto.detalle}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Key Concepts */}
                {activeSummary.conceptos.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-[#1E1B4B]">Conceptos esenciales</h3>
                    <div className="space-y-2">
                      {activeSummary.conceptos.map((c, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-emerald-200 space-y-1"
                        >
                          <p className="text-xs font-bold text-[#065F46]">{c.termino}</p>
                          <p className="text-xs text-[#064E3B] leading-relaxed">{c.definicion}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Self-check Questions */}
                {activeSummary.preguntasRepaso.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-violet-100">
                    <h3 className="text-xs font-bold text-[#1E1B4B]">
                      Comprueba lo que recuerdas
                    </h3>
                    <div className="space-y-2">
                      {activeSummary.preguntasRepaso.map((q, idx) => {
                        const open = Boolean(revealedAnswers[idx]);
                        return (
                          <div
                            key={idx}
                            className="p-3.5 rounded-2xl bg-[#F8F7FF] border border-violet-200 space-y-2"
                          >
                            <p className="text-xs sm:text-sm font-semibold text-[#1E1B4B]">
                              {q.pregunta}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedAnswers((prev) => ({ ...prev, [idx]: !open }))
                              }
                              className="min-h-[36px] px-3 rounded-xl bg-[#EDE9FE] hover:bg-violet-200 text-xs font-semibold text-violet-900 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {open ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Ocultar</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Ver respuesta</span>
                                </>
                              )}
                            </button>
                            {open && (
                              <p className="text-xs text-[#064E3B] bg-[#D1FAE5] border border-emerald-300 p-3 rounded-xl leading-relaxed">
                                {q.respuesta}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onPracticeTopic(activeSummary.titulo, activeSummary.materia)}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Dumbbell className="w-4 h-4" />
                  <span>Practicar con ejercicios</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleGenerateSummary} className="space-y-4">
              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">Hacer resumen con IA</h2>
                  <p className="text-xs text-slate-600 mt-0.5">De apuntes, fotos o temas</p>
                </div>

                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleSummaryFile(e.target.files?.[0])}
                />
                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleSummaryFile(e.target.files?.[0])}
                />

                {imagePreview ? (
                  <div className="relative rounded-2xl overflow-hidden border border-violet-200 bg-[#F5F3FF]">
                    <img
                      src={imagePreview}
                      alt="Apuntes subidos para resumir"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-48 object-contain"
                    />
                    <button
                      type="button"
                      onClick={clearSummaryPhoto}
                      aria-label="Quitar imagen"
                      className="absolute top-2.5 right-2.5 min-h-[38px] px-3 rounded-xl bg-white/90 border border-violet-200 text-[#1E1B4B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <X className="w-4 h-4" />
                      <span>Quitar</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => cameraRef.current?.click()}
                      className="min-h-[52px] px-3 py-2.5 rounded-2xl border border-sky-300 bg-[#E0F2FE] hover:bg-sky-200 text-[#0C4A6E] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-sky-700 shrink-0" />
                      <span>Hacer foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryRef.current?.click()}
                      className="min-h-[52px] px-3 py-2.5 rounded-2xl border border-violet-200 bg-[#F5F3FF] hover:bg-[#EDE9FE] text-[#1E1B4B] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-violet-700 shrink-0" />
                      <span>Subir foto</span>
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="summary-content"
                    className="block text-xs font-semibold text-[#1E1B4B]"
                  >
                    Tema o texto a resumir
                  </label>
                  <textarea
                    id="summary-content"
                    rows={4}
                    value={summaryInput}
                    onChange={(e) => setSummaryInput(e.target.value)}
                    placeholder="Pega tus apuntes o escribe el tema que necesitas resumir..."
                    className="w-full p-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500 resize-none"
                  />
                  {!summaryInput && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                      {SUMMARY_EXAMPLES.map((ex) => (
                        <button
                          key={ex.label}
                          type="button"
                          onClick={() => setSummaryInput(ex.content)}
                          className="min-h-[34px] px-3 text-xs font-medium text-violet-900 bg-[#F3E8FF] hover:bg-[#EDE9FE] border border-violet-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#1E1B4B]">Estilo</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
                    {(
                      [
                        { id: "esquema", label: "Esquema" },
                        { id: "corto", label: "Corto" },
                        { id: "tarjetas", label: "Tarjetas" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSummaryFormat(f.id)}
                        className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          summaryFormat === f.id
                            ? "bg-[#7C3AED] text-white"
                            : "text-violet-900/75 hover:text-[#1E1B4B]"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {summaryError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-[#FFE4E6] border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{summaryError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
              >
                <BookMarked className="w-4 h-4" />
                <span>Generar resumen con IA</span>
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
