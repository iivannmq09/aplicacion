import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Dumbbell,
  HelpCircle,
  Loader2,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  AcademicLevel,
  ExerciseAttemptResult,
  ExerciseDifficulty,
  ExerciseFormat,
  ExerciseSession,
} from "../types";

interface EjerciciosViewProps {
  level: AcademicLevel;
  courseLabel: string;
  userSubjects: string[];
  prefillTopic?: { topic: string; subject: string } | null;
  activeSession: ExerciseSession | null;
  onSaveSession: (session: ExerciseSession) => void;
  onUpdateSession: (session: ExerciseSession) => void;
  onCompleteSet: (totalAnswered: number, correctCount: number) => void;
  onClearActive: () => void;
}

const DEFAULT_SUBJECTS = [
  "Matemáticas",
  "Física",
  "Química",
  "Lengua y Literatura",
  "Historia",
  "Inglés",
  "Programación",
  "General",
];

const TOPIC_SUGGESTIONS = [
  { topic: "Fracciones y porcentajes", subject: "Matemáticas" },
  { topic: "Ecuaciones lineales", subject: "Matemáticas" },
  { topic: "Present Perfect vs Past Simple", subject: "Inglés" },
  { topic: "Movimiento rectilíneo (MRU)", subject: "Física" },
  { topic: "Tabla periódica y enlaces", subject: "Química" },
];

const OPTION_LETTERS = ["A", "B", "C", "D"];

export default function EjerciciosView({
  level,
  courseLabel,
  userSubjects,
  prefillTopic,
  activeSession,
  onSaveSession,
  onUpdateSession,
  onCompleteSet,
  onClearActive,
}: EjerciciosViewProps) {
  const subjectOptions = Array.from(new Set([...userSubjects, ...DEFAULT_SUBJECTS]));
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState(userSubjects[0] || "Matemáticas");
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>("intermedio");
  const [format, setFormat] = useState<ExerciseFormat>("mixto");
  const [count, setCount] = useState<number>(5);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [openAnswer, setOpenAnswer] = useState("");
  const [checkingOpen, setCheckingOpen] = useState(false);

  useEffect(() => {
    if (prefillTopic) {
      setTopic(prefillTopic.topic);
      if (subjectOptions.includes(prefillTopic.subject)) {
        setSubject(prefillTopic.subject);
      } else {
        setSubject(prefillTopic.subject || "General");
      }
    }
  }, [prefillTopic]);

  useEffect(() => {
    if (activeSession) {
      const answeredCount = activeSession.results.length;
      if (activeSession.completed) {
        setCurrentIndex(activeSession.ejercicios.length);
      } else {
        setCurrentIndex(Math.min(answeredCount, activeSession.ejercicios.length - 1));
      }
      setShowHint(false);
      setOpenAnswer("");
    } else {
      setCurrentIndex(0);
      setShowHint(false);
      setOpenAnswer("");
    }
  }, [activeSession?.id]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) {
      setError("Escribe el tema que quieres practicar.");
      return;
    }

    setGenerating(true);
    setError(null);

    try {
      const res = await fetch("/api/exercises/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          subject,
          level: courseLabel,
          difficulty,
          type: format,
          count,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudieron crear los ejercicios.");
      }

      const ejercicios = Array.isArray(data.ejercicios) ? data.ejercicios : [];
      if (ejercicios.length === 0) {
        throw new Error("La IA no devolvió ejercicios válidos. Intenta concretar un poco más el tema.");
      }

      const session: ExerciseSession = {
        id: `ex_${Date.now()}`,
        createdAt: new Date().toISOString(),
        topic: topic.trim(),
        subject,
        level,
        difficulty,
        tituloSet: data.tituloSet || topic.trim(),
        ejercicios,
        results: [],
        completed: false,
      };

      setCurrentIndex(0);
      setShowHint(false);
      setOpenAnswer("");
      onSaveSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error al generar ejercicios.");
    } finally {
      setGenerating(false);
    }
  }

  function handleSelectMultiple(option: string) {
    if (!activeSession) return;
    const exercise = activeSession.ejercicios[currentIndex];
    if (!exercise) return;
    const alreadyAnswered = activeSession.results.some((r) => r.exerciseId === exercise.id);
    if (alreadyAnswered) return;

    const isCorrect =
      option.trim().toLowerCase() === exercise.respuestaCorrecta.trim().toLowerCase();

    const result: ExerciseAttemptResult = {
      exerciseId: exercise.id,
      userAnswer: option,
      isCorrect,
      feedback: isCorrect ? "¡Bien hecho! Respuesta correcta." : "No exactamente, revisa la explicación.",
      explanation: exercise.explicacion,
    };

    onUpdateSession({
      ...activeSession,
      results: [...activeSession.results, result],
    });
  }

  async function handleSubmitOpen(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSession || !openAnswer.trim() || checkingOpen) return;
    const exercise = activeSession.ejercicios[currentIndex];
    if (!exercise) return;

    setCheckingOpen(true);
    setError(null);

    try {
      const res = await fetch("/api/exercises/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enunciado: exercise.enunciado,
          respuestaCorrecta: exercise.respuestaCorrecta,
          respuestaUsuario: openAnswer.trim(),
          level: courseLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo comprobar tu respuesta.");
      }

      const result: ExerciseAttemptResult = {
        exerciseId: exercise.id,
        userAnswer: openAnswer.trim(),
        isCorrect: Boolean(data.esCorrecta),
        feedback: data.retroalimentacion || (data.esCorrecta ? "Respuesta correcta." : "Revisa la solución."),
        explanation: data.explicacionBreve || exercise.explicacion,
      };

      onUpdateSession({
        ...activeSession,
        results: [...activeSession.results, result],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al comprobar la respuesta.");
    } finally {
      setCheckingOpen(false);
    }
  }

  function handleNextExercise() {
    if (!activeSession) return;
    if (currentIndex + 1 >= activeSession.ejercicios.length) {
      const correctCount = activeSession.results.filter((r) => r.isCorrect).length;
      const completedSession: ExerciseSession = {
        ...activeSession,
        completed: true,
      };
      onUpdateSession(completedSession);
      onCompleteSet(activeSession.ejercicios.length, correctCount);
      setCurrentIndex(activeSession.ejercicios.length);
    } else {
      setCurrentIndex((i) => i + 1);
      setShowHint(false);
      setOpenAnswer("");
    }
  }

  function handleRetrySameSet() {
    if (!activeSession) return;
    const resetSession: ExerciseSession = {
      ...activeSession,
      id: `ex_${Date.now()}`,
      createdAt: new Date().toISOString(),
      results: [],
      completed: false,
    };
    setCurrentIndex(0);
    setShowHint(false);
    setOpenAnswer("");
    onSaveSession(resetSession);
  }

  // 1. Setup Screen
  if (!activeSession) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E1B4B]">Practicar ejercicios</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Entrena con preguntas personalizadas y corrección al instante.
          </p>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-4">
            <div className="space-y-2">
              <label htmlFor="exercise-topic" className="block text-xs font-semibold text-[#1E1B4B]">
                ¿Qué tema quieres practicar?
              </label>
              <input
                id="exercise-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Ej. Ecuaciones de 2º grado, phrasal verbs..."
                className="w-full min-h-[46px] px-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
              />

              {/* Horizontal suggestion chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                {TOPIC_SUGGESTIONS.map((item) => (
                  <button
                    key={item.topic}
                    type="button"
                    onClick={() => {
                      setTopic(item.topic);
                      setSubject(item.subject);
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-[#F3E8FF] hover:bg-[#EDE9FE] border border-violet-200 text-xs font-medium text-violet-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {item.topic}
                  </button>
                ))}
              </div>
            </div>

            {/* Horizontal Subject Selector */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#1E1B4B]">Asignatura</span>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {subjectOptions.map((s) => {
                  const active = subject === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubject(s)}
                      className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? "border-emerald-400 bg-[#D1FAE5] text-[#064E3B] font-semibold"
                          : "border-violet-200 bg-white text-slate-600 hover:bg-[#F5F3FF] hover:text-[#1E1B4B]"
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty & Format */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#1E1B4B]">Dificultad</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
                  {(
                    [
                      { id: "basico", label: "Fácil" },
                      { id: "intermedio", label: "Medio" },
                      { id: "avanzado", label: "Pro" },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`min-h-[36px] rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                        difficulty === d.id
                          ? "bg-[#7C3AED] text-white"
                          : "text-violet-900/75 hover:text-[#1E1B4B]"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#1E1B4B]">Cantidad</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
                  {[3, 5, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={`min-h-[36px] rounded-xl text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        count === n
                          ? "bg-[#7C3AED] text-white"
                          : "text-violet-900/75 hover:text-[#1E1B4B]"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#1E1B4B]">Formato</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
                {(
                  [
                    { id: "multiple", label: "Test" },
                    { id: "abierta", label: "Escrita" },
                    { id: "mixto", label: "Mixto" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFormat(t.id)}
                    className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      format === t.id
                        ? "bg-[#7C3AED] text-white"
                        : "text-violet-900/75 hover:text-[#1E1B4B]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#FFE4E6] border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.98] disabled:bg-emerald-300 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Creando {count} ejercicios...</span>
              </>
            ) : (
              <>
                <Dumbbell className="w-4 h-4" />
                <span>Empezar serie ({count} ejercicios)</span>
              </>
            )}
          </button>
        </form>
      </div>
    );
  }

  // 2. Results Summary Screen
  if (activeSession.completed || currentIndex >= activeSession.ejercicios.length) {
    const total = activeSession.ejercicios.length;
    const correctCount = activeSession.results.filter((r) => r.isCorrect).length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    return (
      <div className="space-y-4">
        <section className="bg-white border border-violet-200 shadow-xs rounded-3xl p-5 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] border border-emerald-200 text-[#065F46] flex items-center justify-center mx-auto">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-violet-700">
              {activeSession.subject} · {activeSession.level}
            </p>
            <h1 className="mt-1 text-xl font-bold text-[#1E1B4B] text-balance">
              {activeSession.tituloSet}
            </h1>
          </div>

          <div className="inline-flex items-baseline gap-2 px-5 py-2.5 rounded-2xl bg-[#D1FAE5] border border-emerald-300 tabular-nums">
            <span className="text-3xl font-bold text-[#064E3B]">
              {correctCount}/{total}
            </span>
            <span className="text-sm font-semibold text-[#047857]">({pct}%)</span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600">
            {pct >= 80
              ? "Excelente dominio del tema. ¡Sigue así!"
              : pct >= 50
              ? "Buen avance. Repasa abajo las explicaciones para afianzar."
              : "Buen calentamiento. Revisa cada paso abajo e inténtalo de nuevo."}
          </p>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleRetrySameSet}
              className="min-h-[46px] px-3 rounded-2xl border border-violet-200 bg-[#F5F3FF] hover:bg-[#EDE9FE] text-[#1E1B4B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Repetir</span>
            </button>
            <button
              type="button"
              onClick={onClearActive}
              className="min-h-[46px] px-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Dumbbell className="w-4 h-4" />
              <span>Nueva serie</span>
            </button>
          </div>
        </section>

        <section className="bg-white border border-violet-200 shadow-xs rounded-3xl divide-y divide-violet-100">
          {activeSession.ejercicios.map((ex, idx) => {
            const res = activeSession.results.find((r) => r.exerciseId === ex.id);
            const ok = res?.isCorrect ?? false;
            return (
              <div key={ex.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs sm:text-sm font-semibold text-[#1E1B4B]">
                    <span className="font-mono text-violet-600 mr-1.5 tabular-nums">
                      {String(idx + 1).padStart(2, "0")}.
                    </span>
                    {ex.enunciado}
                  </p>
                  {ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                </div>

                {res && (
                  <p className="text-xs text-slate-600">
                    Tu respuesta: <span className="text-[#1E1B4B] font-semibold">{res.userAnswer}</span>
                    {!ok && (
                      <>
                        {" · "}Correcta:{" "}
                        <span className="text-emerald-700 font-semibold">{ex.respuestaCorrecta}</span>
                      </>
                    )}
                  </p>
                )}

                <p className="text-xs text-slate-700 bg-[#F8F7FF] border border-violet-200 p-3 rounded-2xl leading-relaxed">
                  {res?.explanation || ex.explicacion}
                </p>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  // 3. Active Exercise Player
  const currentExercise = activeSession.ejercicios[currentIndex];
  const currentResult = activeSession.results.find((r) => r.exerciseId === currentExercise.id);
  const totalExercises = activeSession.ejercicios.length;
  const correctSoFar = activeSession.results.filter((r) => r.isCorrect).length;

  return (
    <div className="space-y-4">
      {/* Segmented Top Progress Header */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClearActive}
            className="min-h-[36px] px-2.5 rounded-xl bg-white border border-violet-200 hover:bg-[#F5F3FF] text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>

          <p className="text-xs font-bold text-[#1E1B4B] tabular-nums">
            {currentIndex + 1} / {totalExercises}
          </p>

          <span className="text-xs font-bold text-emerald-700 tabular-nums">
            {correctSoFar} aciertos
          </span>
        </div>

        {/* Segmented pill bars */}
        <div className="flex items-center gap-1">
          {activeSession.ejercicios.map((ex, i) => {
            const res = activeSession.results.find((r) => r.exerciseId === ex.id);
            let barColor = "bg-violet-200";
            if (res) {
              barColor = res.isCorrect ? "bg-emerald-500" : "bg-rose-500";
            } else if (i === currentIndex) {
              barColor = "bg-[#7C3AED]";
            }
            return <div key={ex.id} className={`h-1.5 flex-1 rounded-full transition-colors ${barColor}`} />;
          })}
        </div>
      </div>

      {/* Question Card */}
      <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-violet-700">
              {currentExercise.tipo === "multiple" ? "Elige la correcta" : "Respuesta escrita"}
            </span>
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="min-h-[36px] px-2.5 text-xs font-semibold text-amber-800 bg-[#FEF3C7] hover:bg-amber-200 rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{showHint ? "Ocultar pista" : "Pista"}</span>
            </button>
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-[#1E1B4B] leading-snug">
            {currentExercise.enunciado}
          </h2>

          {showHint && (
            <div className="p-3 rounded-2xl bg-[#FEF3C7] border border-amber-300 text-xs text-[#78350F]">
              <span className="font-bold text-[#92400E]">Pista: </span>
              {currentExercise.pista}
            </div>
          )}
        </div>

        {/* Options or Open input */}
        {currentExercise.tipo === "multiple" ? (
          <div className="space-y-2">
            {currentExercise.opciones.map((option, idx) => {
              const isSelected = currentResult?.userAnswer === option;
              const isCorrectOption =
                option.trim().toLowerCase() ===
                currentExercise.respuestaCorrecta.trim().toLowerCase();

              let cardStyle =
                "border-violet-200 bg-[#F8F7FF] hover:bg-[#EDE9FE] text-[#1E1B4B]";
              if (currentResult) {
                if (isCorrectOption) {
                  cardStyle = "border-emerald-400 bg-[#D1FAE5] text-[#064E3B]";
                } else if (isSelected && !currentResult.isCorrect) {
                  cardStyle = "border-rose-400 bg-[#FFE4E6] text-rose-950";
                } else {
                  cardStyle = "border-violet-100 bg-slate-50 text-slate-400";
                }
              }

              return (
                <button
                  key={`${currentExercise.id}_opt_${idx}`}
                  type="button"
                  disabled={Boolean(currentResult)}
                  onClick={() => handleSelectMultiple(option)}
                  className={`w-full min-h-[52px] p-3 rounded-2xl border text-left text-xs sm:text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer disabled:cursor-default ${cardStyle}`}
                >
                  <span className="w-7 h-7 rounded-lg bg-white border border-violet-200 text-xs font-mono font-bold text-violet-900 flex items-center justify-center shrink-0">
                    {OPTION_LETTERS[idx] || idx + 1}
                  </span>
                  <span className="flex-1">{option}</span>
                  {currentResult && isCorrectOption && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  {currentResult && isSelected && !currentResult.isCorrect && (
                    <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleSubmitOpen} className="space-y-3">
            <label htmlFor="open-answer" className="sr-only">
              Tu respuesta
            </label>
            <textarea
              id="open-answer"
              rows={3}
              disabled={Boolean(currentResult) || checkingOpen}
              value={currentResult ? currentResult.userAnswer : openAnswer}
              onChange={(e) => setOpenAnswer(e.target.value)}
              placeholder="Escribe aquí tu respuesta..."
              className="w-full p-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500 disabled:opacity-75 resize-none"
            />
            {!currentResult && (
              <button
                type="submit"
                disabled={checkingOpen || !openAnswer.trim()}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:bg-violet-100 disabled:text-violet-400 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {checkingOpen ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Comprobando...</span>
                  </>
                ) : (
                  <span>Comprobar respuesta</span>
                )}
              </button>
            )}
          </form>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-[#FFE4E6] border border-rose-300 text-rose-900 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {currentResult && (
          <div className="space-y-3 pt-2 border-t border-violet-100">
            <div
              className={`p-3.5 rounded-2xl border space-y-1.5 ${
                currentResult.isCorrect
                  ? "bg-[#D1FAE5] border-emerald-300 text-[#064E3B]"
                  : "bg-[#FFE4E6] border-rose-300 text-rose-950"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {currentResult.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                )}
                <span>{currentResult.feedback}</span>
              </div>
              {!currentResult.isCorrect && (
                <p className="text-xs font-semibold text-rose-950">
                  Correcta: {currentExercise.respuestaCorrecta}
                </p>
              )}
              <p className="text-xs leading-relaxed opacity-90">
                {currentResult.explanation}
              </p>
            </div>

            <button
              type="button"
              onClick={handleNextExercise}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {currentIndex + 1 >= totalExercises ? "Ver resultados" : "Siguiente ejercicio"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
