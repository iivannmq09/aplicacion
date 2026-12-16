import {
  AlertTriangle,
  Award,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Layers,
  Loader2,
  Mic,
  Presentation,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  FlashcardDeck,
  GradeUpgradeResult,
  Modo10SubMode,
  PresentationPlan,
} from "../types";
import {
  compressImageFile,
  loadModo10Decks,
  loadModo10Grades,
  loadModo10Presentations,
  saveModo10Decks,
  saveModo10Grades,
  saveModo10Presentations,
} from "../utils/storage";

interface Modo10ViewProps {
  courseLabel: string;
  userSubjects: string[];
  subMode: Modo10SubMode;
  onChangeSubMode: (mode: Modo10SubMode) => void;
}

const DEFAULT_SUBJECTS = [
  "Lengua y Literatura",
  "Historia",
  "Biología y Geología",
  "Física y Química",
  "Matemáticas",
  "Inglés",
  "Filosofía",
  "Tecnología",
];

const WORK_TYPES = [
  "Redacción / Ensayo",
  "Trabajo de investigación",
  "Comentario de texto",
  "Resumen / Informe",
];

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(10, score));
  const pct = clamped / 10;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - pct * circumference;
  const strokeColor =
    clamped >= 8.5 ? "#10B981" : clamped >= 6.5 ? "#7C3AED" : "#F59E0B";

  return (
    <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="rgba(124,58,237,0.14)"
          strokeWidth="6"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 0.5s cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold text-[#1E1B4B] tabular-nums leading-none">
          {clamped.toFixed(1)}
        </span>
        <span className="text-[10px] font-medium text-slate-500 tabular-nums mt-0.5">/ 10</span>
      </div>
    </div>
  );
}

export default function Modo10View({
  courseLabel,
  userSubjects,
  subMode,
  onChangeSubMode,
}: Modo10ViewProps) {
  const subjectsList = userSubjects.length > 0 ? userSubjects : DEFAULT_SUBJECTS;

  // Shared TTS audio player for reading improved essay or presentation hook
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [loadingAudioKey, setLoadingAudioKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  async function toggleSpeak(key: string, text: string) {
    if (speakingKey === key) {
      audioRef.current?.pause();
      setSpeakingKey(null);
      return;
    }

    audioRef.current?.pause();
    setSpeakingKey(null);
    setLoadingAudioKey(key);
    try {
      const res = await fetch("/api/chat/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo generar el audio.");
      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      audioRef.current = audio;
      setSpeakingKey(key);
      audio.onended = () => setSpeakingKey(null);
      audio.onerror = () => setSpeakingKey(null);
      await audio.play();
    } catch {
      setSpeakingKey(null);
    } finally {
      setLoadingAudioKey(null);
    }
  }

  // ---- TAB 1: SUBIR AL 10 (RUBRIC GRADER & REWRITE) ----
  const [workText, setWorkText] = useState("");
  const [workSubject, setWorkSubject] = useState(subjectsList[0] || "Lengua y Literatura");
  const [workType, setWorkType] = useState(WORK_TYPES[0]);
  const [workPhoto, setWorkPhoto] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeHistory, setGradeHistory] = useState<GradeUpgradeResult[]>(() => loadModo10Grades());
  const [activeGrade, setActiveGrade] = useState<GradeUpgradeResult | null>(() => {
    const saved = loadModo10Grades();
    return saved[0] ?? null;
  });
  const [copiedVersion, setCopiedVersion] = useState(false);
  const gradePhotoRef = useRef<HTMLInputElement>(null);

  async function handleGradePhotoSelect(file: File | undefined) {
    if (!file) return;
    setGradeError(null);
    try {
      const compressed = await compressImageFile(file);
      setWorkPhoto(compressed);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : "No se pudo cargar la foto.");
    }
  }

  async function handleRunGrade(e: React.FormEvent) {
    e.preventDefault();
    if ((!workText.trim() && !workPhoto) || grading) return;
    setGradeError(null);
    setGrading(true);

    try {
      const res = await fetch("/api/profe/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: workText,
          subject: workSubject,
          workType,
          courseLabel,
          imageBase64: workPhoto?.base64,
          imageMimeType: workPhoto?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo corregir el trabajo.");

      const savedItem: GradeUpgradeResult = {
        id: `grade_${Date.now()}`,
        createdAt: new Date().toISOString(),
        subject: workSubject,
        workType,
        notaActual: Number(data.notaActual) || 7.0,
        veredicto: data.veredicto,
        criterios: Array.isArray(data.criterios) ? data.criterios : [],
        puntosFuertes: Array.isArray(data.puntosFuertes) ? data.puntosFuertes : [],
        fallosQuitanNota: Array.isArray(data.fallosQuitanNota) ? data.fallosQuitanNota : [],
        versionDiez: data.versionDiez || "",
        toquesProfe: Array.isArray(data.toquesProfe) ? data.toquesProfe : [],
      };
      const updated = [savedItem, ...gradeHistory].slice(0, 10);
      setGradeHistory(updated);
      saveModo10Grades(updated);
      setActiveGrade(savedItem);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : "Error de conexión.");
    } finally {
      setGrading(false);
    }
  }

  async function handleCopyVersion(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedVersion(true);
      window.setTimeout(() => setCopiedVersion(false), 2000);
    } catch {
      // ignore
    }
  }

  // ---- TAB 2: EXPOSICIÓN ORAL 10 ----
  const [presTopic, setPresTopic] = useState("");
  const [presSubject, setPresSubject] = useState(subjectsList[0] || "Historia");
  const [presMinutes, setPresMinutes] = useState(5);
  const [presStyle, setPresStyle] = useState<"dinamico" | "riguroso" | "creativo">("dinamico");
  const [buildingPres, setBuildingPres] = useState(false);
  const [presError, setPresError] = useState<string | null>(null);
  const [presHistory, setPresHistory] = useState<PresentationPlan[]>(() =>
    loadModo10Presentations()
  );
  const [activePres, setActivePres] = useState<PresentationPlan | null>(() => {
    const saved = loadModo10Presentations();
    return saved[0] ?? null;
  });
  const [revealedQuestions, setRevealedQuestions] = useState<Record<number, boolean>>({});

  async function handleBuildPresentation(e: React.FormEvent) {
    e.preventDefault();
    if (!presTopic.trim() || buildingPres) return;
    setPresError(null);
    setBuildingPres(true);

    try {
      const res = await fetch("/api/profe/presentation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: presTopic,
          subject: presSubject,
          minutes: presMinutes,
          style: presStyle,
          courseLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo preparar la exposición.");

      const plan: PresentationPlan = {
        id: `pres_${Date.now()}`,
        createdAt: new Date().toISOString(),
        topic: presTopic.trim(),
        subject: presSubject,
        minutes: presMinutes,
        titulo: data.titulo || presTopic.trim(),
        ganchoInicial: data.ganchoInicial || "",
        bloques: Array.isArray(data.bloques) ? data.bloques : [],
        cierreMemorable: data.cierreMemorable || "",
        preguntasProfe: Array.isArray(data.preguntasProfe) ? data.preguntasProfe : [],
        trucoEscena: data.trucoEscena || "",
      };
      const updated = [plan, ...presHistory].slice(0, 10);
      setPresHistory(updated);
      saveModo10Presentations(updated);
      setActivePres(plan);
      setRevealedQuestions({});
    } catch (err) {
      setPresError(err instanceof Error ? err.message : "Error de conexión.");
    } finally {
      setBuildingPres(false);
    }
  }

  // ---- TAB 3: FLASHCARDS 3D ----
  const [deckTopic, setDeckTopic] = useState("");
  const [deckSubject, setDeckSubject] = useState(subjectsList[0] || "Biología y Geología");
  const [deckCount, setDeckCount] = useState(6);
  const [buildingDeck, setBuildingDeck] = useState(false);
  const [deckError, setDeckError] = useState<string | null>(null);
  const [deckHistory, setDeckHistory] = useState<FlashcardDeck[]>(() => loadModo10Decks());
  const [activeDeck, setActiveDeck] = useState<FlashcardDeck | null>(() => {
    const saved = loadModo10Decks();
    return saved[0] ?? null;
  });
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [knownIds, setKnownIds] = useState<Record<string, boolean>>({});
  const [reviewIds, setReviewIds] = useState<Record<string, boolean>>({});

  async function handleBuildDeck(e: React.FormEvent) {
    e.preventDefault();
    if (!deckTopic.trim() || buildingDeck) return;
    setDeckError(null);
    setBuildingDeck(true);

    try {
      const res = await fetch("/api/profe/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: deckTopic,
          subject: deckSubject,
          count: deckCount,
          courseLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudieron crear las tarjetas.");

      const deck: FlashcardDeck = {
        id: `deck_${Date.now()}`,
        createdAt: new Date().toISOString(),
        topic: deckTopic.trim(),
        subject: deckSubject,
        tituloMazo: data.tituloMazo || deckTopic.trim(),
        tarjetas: Array.isArray(data.tarjetas) ? data.tarjetas : [],
      };
      const updated = [deck, ...deckHistory].slice(0, 10);
      setDeckHistory(updated);
      saveModo10Decks(updated);
      setActiveDeck(deck);
      setCardIndex(0);
      setIsFlipped(false);
      setKnownIds({});
      setReviewIds({});
    } catch (err) {
      setDeckError(err instanceof Error ? err.message : "Error de conexión.");
    } finally {
      setBuildingDeck(false);
    }
  }

  function handleMarkCard(status: "known" | "review") {
    if (!activeDeck) return;
    const card = activeDeck.tarjetas[cardIndex];
    if (!card) return;

    if (status === "known") {
      setKnownIds((prev) => ({ ...prev, [card.id]: true }));
      setReviewIds((prev) => {
        const next = { ...prev };
        delete next[card.id];
        return next;
      });
    } else {
      setReviewIds((prev) => ({ ...prev, [card.id]: true }));
      setKnownIds((prev) => {
        const next = { ...prev };
        delete next[card.id];
        return next;
      });
    }

    setIsFlipped(false);
    if (cardIndex < activeDeck.tarjetas.length - 1) {
      window.setTimeout(() => setCardIndex((i) => i + 1), 120);
    }
  }

  function handleShuffleDeck() {
    if (!activeDeck) return;
    const shuffled = [...activeDeck.tarjetas].sort(() => Math.random() - 0.5);
    setActiveDeck({ ...activeDeck, tarjetas: shuffled });
    setCardIndex(0);
    setIsFlipped(false);
  }

  const currentCard = activeDeck?.tarjetas[cardIndex] ?? null;
  const knownCount = activeDeck
    ? activeDeck.tarjetas.filter((c) => knownIds[c.id]).length
    : 0;
  const reviewCount = activeDeck
    ? activeDeck.tarjetas.filter((c) => reviewIds[c.id]).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Header & Segmented Switcher */}
      <div className="space-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1E1B4B]">Modo 10 · Impresiona al profe</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Pule tus entregas antes de darlas, borda exposiciones y memoriza en minutos.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
          <button
            type="button"
            onClick={() => onChangeSubMode("nota")}
            className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subMode === "nota"
                ? "bg-[#7C3AED] text-white"
                : "text-violet-900/75 hover:text-[#1E1B4B]"
            }`}
          >
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span>Subir al 10</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubMode("exposicion")}
            className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subMode === "exposicion"
                ? "bg-[#7C3AED] text-white"
                : "text-violet-900/75 hover:text-[#1E1B4B]"
            }`}
          >
            <Presentation className="w-3.5 h-3.5 shrink-0" />
            <span>Exposición</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubMode("flashcards")}
            className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subMode === "flashcards"
                ? "bg-[#7C3AED] text-white"
                : "text-violet-900/75 hover:text-[#1E1B4B]"
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Flashcards</span>
          </button>
        </div>
      </div>

      {/* ============================================================
          TAB 1: SUBIR AL 10 (RUBRIC GRADER & REWRITE)
         ============================================================ */}
      {subMode === "nota" && (
        <div className="space-y-4">
          {!activeGrade ? (
            <form
              onSubmit={handleRunGrade}
              className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#1E1B4B]">Corrector con rúbrica de profe</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Pega tu texto o saca foto antes de entregarlo y te lo subimos al 10.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#1E1B4B]">Asignatura</span>
                  <select
                    value={workSubject}
                    onChange={(e) => setWorkSubject(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 bg-[#F8F7FF] border border-violet-200 rounded-xl text-xs text-[#1E1B4B] focus:outline-none focus:border-violet-500"
                  >
                    {subjectsList.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#1E1B4B]">Tipo de entrega</span>
                  <select
                    value={workType}
                    onChange={(e) => setWorkType(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 bg-[#F8F7FF] border border-violet-200 rounded-xl text-xs text-[#1E1B4B] focus:outline-none focus:border-violet-500"
                  >
                    {WORK_TYPES.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <textarea
                value={workText}
                onChange={(e) => setWorkText(e.target.value)}
                rows={5}
                placeholder="Pega aquí tu redacción, respuesta larga o trabajo..."
                className="w-full p-3 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-xs sm:text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500 resize-y"
              />

              <input
                ref={gradePhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleGradePhotoSelect(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              {workPhoto ? (
                <div className="relative rounded-2xl overflow-hidden border border-violet-200 bg-[#F5F3FF]">
                  <img
                    src={workPhoto.previewUrl}
                    alt="Trabajo fotografiado"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-40 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setWorkPhoto(null)}
                    aria-label="Quitar foto"
                    className="absolute top-2 right-2 min-h-[34px] min-w-[34px] rounded-full bg-white/90 border border-violet-200 text-[#1E1B4B] flex items-center justify-center cursor-pointer shadow-xs"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => gradePhotoRef.current?.click()}
                  className="w-full min-h-[44px] px-3 rounded-2xl bg-[#E0F2FE] hover:bg-sky-200 border border-sky-300 text-xs font-semibold text-[#0C4A6E] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-sky-700" />
                  <span>O subir foto del cuaderno</span>
                </button>
              )}

              {gradeError && (
                <p role="alert" className="text-xs text-rose-900 bg-[#FFE4E6] border border-rose-300 rounded-xl p-2.5">
                  {gradeError}
                </p>
              )}

              <button
                type="submit"
                disabled={grading || (!workText.trim() && !workPhoto)}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                {grading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Evaluando como tu profe...</span>
                  </>
                ) : (
                  <>
                    <Award className="w-4 h-4" />
                    <span>Evaluar y mejorar al 10</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3.5">
              {/* Top Score & Reset Action */}
              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-violet-700">
                      {activeGrade.subject} · {activeGrade.workType}
                    </p>
                    <h2 className="text-base font-bold text-[#1E1B4B] mt-0.5">
                      Nota actual estimada
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {activeGrade.veredicto}
                    </p>
                  </div>
                  <ScoreRing score={activeGrade.notaActual} />
                </div>

                {/* 4 Criteria Rubric Bars */}
                <div className="space-y-2.5 pt-2 border-t border-violet-100">
                  {activeGrade.criterios.map((c) => {
                    const pct = Math.max(0, Math.min(100, (c.nota / 10) * 100));
                    return (
                      <div key={c.nombre} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#1E1B4B]">{c.nombre}</span>
                          <span className="font-mono font-bold text-violet-700 tabular-nums">
                            {Number(c.nota).toFixed(1)}/10
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F3E8FF] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#7C3AED]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-600">{c.comentario}</p>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveGrade(null)}
                  className="w-full min-h-[42px] rounded-2xl bg-[#F3E8FF] hover:bg-[#EDE9FE] border border-violet-200 text-xs font-semibold text-[#1E1B4B] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Corregir otro trabajo</span>
                </button>
              </div>

              {/* Strengths & Mistakes */}
              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3">
                <div className="p-3 rounded-2xl bg-[#ECFDF5] border border-emerald-200 space-y-1.5">
                  <p className="text-xs font-bold text-[#065F46] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Lo que ya está bien</span>
                  </p>
                  <ul className="space-y-1 text-xs text-[#064E3B]">
                    {activeGrade.puntosFuertes.map((pt, i) => (
                      <li key={i} className="leading-relaxed">
                        • {pt}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-2xl bg-[#FEF3C7] border border-amber-300 space-y-1.5">
                  <p className="text-xs font-bold text-[#92400E] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Lo que te quitaba nota</span>
                  </p>
                  <ul className="space-y-1 text-xs text-[#78350F]">
                    {activeGrade.fallosQuitanNota.map((f, i) => (
                      <li key={i} className="leading-relaxed">
                        • {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 10/10 Upgraded Version */}
              <div className="bg-gradient-to-br from-[#D1FAE5] via-[#FAF5FF] to-[#E0F2FE] border border-emerald-300 shadow-xs rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-[#065F46]">Listo para impresionar</p>
                    <h3 className="text-sm font-bold text-[#1E1B4B]">Versión mejorada nivel 10</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleSpeak("grade_10", activeGrade.versionDiez)}
                      disabled={loadingAudioKey === "grade_10"}
                      aria-label="Escuchar versión mejorada"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white/90 border border-violet-200 hover:bg-white text-[#1E1B4B] flex items-center justify-center cursor-pointer"
                    >
                      {loadingAudioKey === "grade_10" ? (
                        <Loader2 className="w-4 h-4 animate-spin text-violet-700" />
                      ) : speakingKey === "grade_10" ? (
                        <Square className="w-3.5 h-3.5 text-violet-700 fill-violet-700" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-violet-700" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyVersion(activeGrade.versionDiez)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedVersion ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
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
                </div>

                <div className="p-3.5 rounded-2xl bg-white/90 border border-emerald-200 text-xs sm:text-[13px] text-[#1E1B4B] leading-relaxed whitespace-pre-wrap">
                  {activeGrade.versionDiez}
                </div>

                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-bold text-violet-800 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>3 toques extra para matrícula de honor</span>
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#1E1B4B]/85">
                    {activeGrade.toquesProfe.map((t, i) => (
                      <li key={i} className="leading-relaxed">
                        {i + 1}. {t}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 2: EXPOSICIÓN ORAL DE 10
         ============================================================ */}
      {subMode === "exposicion" && (
        <div className="space-y-4">
          {!activePres ? (
            <form
              onSubmit={handleBuildPresentation}
              className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3.5"
            >
              <div>
                <h2 className="text-sm font-bold text-[#1E1B4B]">Prepara una exposición de 10</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Guion con gancho inicial, tiempos exactos y las preguntas trampa que hará el profe.
                </p>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#1E1B4B]">Tema de la exposición</span>
                <input
                  type="text"
                  value={presTopic}
                  onChange={(e) => setPresTopic(e.target.value)}
                  placeholder="Ej. La Segunda Revolución Industrial, el cambio climático..."
                  className="w-full min-h-[44px] px-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#1E1B4B]">Asignatura</span>
                  <select
                    value={presSubject}
                    onChange={(e) => setPresSubject(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 bg-[#F8F7FF] border border-violet-200 rounded-xl text-xs text-[#1E1B4B] focus:outline-none focus:border-violet-500"
                  >
                    {subjectsList.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[#1E1B4B]">Duración</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-xl">
                    {[3, 5, 8].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPresMinutes(m)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                          presMinutes === m
                            ? "bg-[#7C3AED] text-white"
                            : "text-violet-900/75 hover:text-[#1E1B4B]"
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-[#1E1B4B]">Estilo en clase</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "dinamico", label: "Dinámico" },
                      { id: "riguroso", label: "Científico" },
                      { id: "creativo", label: "Creativo" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPresStyle(st.id)}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer ${
                        presStyle === st.id
                          ? "bg-[#EDE9FE] border-violet-400 text-violet-950"
                          : "bg-white border-violet-200 text-slate-600 hover:bg-[#F5F3FF]"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {presError && (
                <p role="alert" className="text-xs text-rose-900 bg-[#FFE4E6] border border-rose-300 rounded-xl p-2.5">
                  {presError}
                </p>
              )}

              <button
                type="submit"
                disabled={buildingPres || !presTopic.trim()}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                {buildingPres ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creando guion y defensa...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Generar exposición de 10</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3.5">
              {/* Presentation Header + Hook */}
              <div className="bg-gradient-to-br from-[#FEF3C7] via-[#FCE7F3] to-[#E0E7FF] border border-amber-300 shadow-xs rounded-3xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#92400E] tabular-nums">
                      {activePres.subject} · {activePres.minutes} min
                    </p>
                    <h2 className="text-base font-bold text-[#1E1B4B] mt-0.5">{activePres.titulo}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePres(null)}
                    className="min-h-[36px] px-2.5 rounded-xl bg-white/90 border border-amber-200 hover:bg-white text-[11px] font-semibold text-[#1E1B4B] cursor-pointer shrink-0"
                  >
                    Nueva
                  </button>
                </div>

                <div className="p-3 rounded-2xl bg-white/85 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#92400E]">
                      Gancho inicial (primeros 15 s)
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSpeak("pres_hook", activePres.ganchoInicial)}
                      disabled={loadingAudioKey === "pres_hook"}
                      className="min-h-[30px] px-2 rounded-lg bg-[#EDE9FE] text-[11px] font-semibold text-violet-950 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {loadingAudioKey === "pres_hook" ? (
                        <Loader2 className="w-3 h-3 animate-spin text-violet-700" />
                      ) : speakingKey === "pres_hook" ? (
                        <Square className="w-3 h-3 fill-violet-700 text-violet-700" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-violet-700" />
                      )}
                      <span>{speakingKey === "pres_hook" ? "Parar" : "Escuchar"}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[#1E1B4B] leading-relaxed">
                    “{activePres.ganchoInicial}”
                  </p>
                </div>
              </div>

              {/* Timed Script Blocks */}
              <div className="space-y-2.5">
                {activePres.bloques.map((b) => (
                  <div
                    key={b.orden}
                    className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-[#1E1B4B]">
                        {b.orden}. {b.titulo}
                      </h3>
                      <span className="text-[11px] font-mono font-bold text-violet-700 tabular-nums shrink-0">
                        {b.tiempo}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{b.guionHablado}</p>
                    <p className="text-[11px] text-slate-600 pt-1.5 border-t border-violet-100">
                      Pizarra / Diapositiva: {b.apoyoVisual}
                    </p>
                  </div>
                ))}
              </div>

              {/* Closing & Stage Tip */}
              <div className="bg-[#ECFDF5] border border-emerald-300 shadow-xs rounded-3xl p-4 space-y-2.5">
                <div>
                  <p className="text-[11px] font-bold text-[#065F46]">Cierre memorable</p>
                  <p className="text-xs text-[#064E3B] leading-relaxed mt-1">
                    “{activePres.cierreMemorable}”
                  </p>
                </div>
                <div className="pt-2 border-t border-emerald-200">
                  <p className="text-[11px] font-semibold text-[#065F46]">
                    Truco de puesta en escena:{" "}
                    <span className="text-[#064E3B] font-normal">{activePres.trucoEscena}</span>
                  </p>
                </div>
              </div>

              {/* Hard Teacher Questions Defense */}
              <div className="bg-white border border-amber-300 shadow-xs rounded-3xl p-4 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-[#92400E]">
                    Preguntas difíciles que hará el maestro
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Piensa tu respuesta y toca para ver cómo contestar como un 10.
                  </p>
                </div>

                <div className="space-y-2">
                  {activePres.preguntasProfe.map((pq, idx) => {
                    const open = Boolean(revealedQuestions[idx]);
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl bg-[#FFFBEB] border border-amber-200 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedQuestions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="w-full min-h-[46px] p-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-[#1E1B4B] leading-snug">
                            {pq.pregunta}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-amber-700 shrink-0 transition-transform ${
                              open ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {open && (
                          <div className="px-3 pb-3 pt-2 border-t border-amber-200 bg-[#ECFDF5] text-xs text-[#064E3B] leading-relaxed">
                            {pq.respuestaCrack}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 3: FLASHCARDS 3D INTERACTIVAS
         ============================================================ */}
      {subMode === "flashcards" && (
        <div className="space-y-4">
          {!activeDeck ? (
            <form
              onSubmit={handleBuildDeck}
              className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3.5"
            >
              <div>
                <h2 className="text-sm font-bold text-[#1E1B4B]">Tarjetas Flash 3D de repaso</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Memoriza fechas, fórmulas y definiciones para bordar preguntas orales o test sorpresa.
                </p>
              </div>

              <textarea
                value={deckTopic}
                onChange={(e) => setDeckTopic(e.target.value)}
                rows={3}
                placeholder="Tema o pega tus apuntes (ej. Partes de la célula, verbos modales en inglés, fórmulas de física)..."
                className="w-full p-3 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-xs sm:text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:border-violet-500 resize-y"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#1E1B4B]">Asignatura</span>
                  <select
                    value={deckSubject}
                    onChange={(e) => setDeckSubject(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 bg-[#F8F7FF] border border-violet-200 rounded-xl text-xs text-[#1E1B4B] focus:outline-none focus:border-violet-500"
                  >
                    {subjectsList.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[#1E1B4B]">Tarjetas</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-xl">
                    {[6, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDeckCount(n)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                          deckCount === n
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

              {deckError && (
                <p role="alert" className="text-xs text-rose-900 bg-[#FFE4E6] border border-rose-300 rounded-xl p-2.5">
                  {deckError}
                </p>
              )}

              <button
                type="submit"
                disabled={buildingDeck || !deckTopic.trim()}
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                {buildingDeck ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creando mazo 3D...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    <span>Crear tarjetas flash</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3.5">
              {/* Deck Header & Mastery Progress */}
              <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-violet-700 tabular-nums">
                      {activeDeck.subject} · Dominadas {knownCount}/{activeDeck.tarjetas.length}
                      {reviewCount > 0 ? ` · Repasar ${reviewCount}` : ""}
                    </p>
                    <h2 className="text-sm font-bold text-[#1E1B4B] truncate mt-0.5">
                      {activeDeck.tituloMazo}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleShuffleDeck}
                      aria-label="Mezclar tarjetas"
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F3E8FF] border border-violet-200 hover:bg-[#EDE9FE] text-violet-900 flex items-center justify-center cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDeck(null)}
                      className="min-h-[36px] px-2.5 rounded-xl bg-[#F3E8FF] border border-violet-200 hover:bg-[#EDE9FE] text-[11px] font-semibold text-violet-900 cursor-pointer"
                    >
                      Nuevo
                    </button>
                  </div>
                </div>

                <div className="h-1.5 rounded-full bg-[#F3E8FF] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-transform duration-300 origin-left"
                    style={{
                      transform: `scaleX(${
                        activeDeck.tarjetas.length > 0
                          ? knownCount / activeDeck.tarjetas.length
                          : 0
                      })`,
                    }}
                  />
                </div>
              </div>

              {/* 3D Interactive Flip Card */}
              {currentCard && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setIsFlipped((f) => !f)}
                    className="w-full text-left cursor-pointer focus:outline-none"
                    style={{ perspective: "1000px" }}
                    aria-label="Tocar tarjeta para girar entre pregunta y respuesta"
                  >
                    <div
                      className="relative w-full min-h-[236px]"
                      style={{
                        transformStyle: "preserve-3d",
                        transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
                        transition: "transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    >
                      {/* Front Face */}
                      <div
                        className="absolute inset-0 rounded-3xl bg-gradient-to-br from-[#EDE9FE] via-[#FCE7F3] to-[#E0F2FE] border border-violet-300 shadow-xs p-5 flex flex-col justify-between"
                        style={{ backfaceVisibility: "hidden" }}
                      >
                        <div className="flex items-center justify-between text-[11px] text-violet-800 font-bold tabular-nums">
                          <span>
                            Tarjeta {cardIndex + 1} de {activeDeck.tarjetas.length}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                            <Eye className="w-3.5 h-3.5" />
                            Toca para ver respuesta
                          </span>
                        </div>

                        <p className="text-base sm:text-lg font-bold text-[#1E1B4B] text-center leading-snug my-auto px-1">
                          {currentCard.frente}
                        </p>

                        <div className="text-center text-[11px] font-medium text-violet-900/75">
                          {knownIds[currentCard.id]
                            ? "Marcada como aprendida"
                            : reviewIds[currentCard.id]
                            ? "Marcada para repasar"
                            : "Intenta decirla en voz alta"}
                        </div>
                      </div>

                      {/* Back Face */}
                      <div
                        className="absolute inset-0 rounded-3xl bg-gradient-to-br from-[#D1FAE5] via-[#ECFDF5] to-[#E0F2FE] border border-emerald-300 shadow-xs p-5 flex flex-col justify-between"
                        style={{
                          backfaceVisibility: "hidden",
                          transform: "rotateY(180deg)",
                        }}
                      >
                        <div className="flex items-center justify-between text-[11px] text-[#065F46] font-bold">
                          <span>Respuesta clave</span>
                          <span className="text-emerald-800/75 font-medium">Toca para volver</span>
                        </div>

                        <p className="text-sm sm:text-base font-semibold text-[#064E3B] leading-relaxed text-center my-auto px-1">
                          {currentCard.reverso}
                        </p>

                        {currentCard.truco && (
                          <div className="p-2.5 rounded-2xl bg-[#FEF3C7] border border-amber-300 text-[11px] text-[#78350F] text-center">
                            Truco: {currentCard.truco}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Card Actions */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleMarkCard("review")}
                      className="min-h-[46px] px-3 rounded-2xl bg-[#FEF3C7] hover:bg-amber-200 border border-amber-300 text-xs font-bold text-[#92400E] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Repasar luego</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkCard("known")}
                      className="min-h-[46px] px-3 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>¡Ya me la sé!</span>
                    </button>
                  </div>

                  {/* Card Index Stepper */}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={cardIndex === 0}
                      onClick={() => {
                        setIsFlipped(false);
                        setCardIndex((i) => Math.max(0, i - 1));
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-white disabled:opacity-35 border border-violet-200 text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Anterior</span>
                    </button>

                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      {cardIndex + 1} / {activeDeck.tarjetas.length}
                    </span>

                    <button
                      type="button"
                      disabled={cardIndex >= activeDeck.tarjetas.length - 1}
                      onClick={() => {
                        setIsFlipped(false);
                        setCardIndex((i) =>
                          Math.min(activeDeck.tarjetas.length - 1, i + 1)
                        );
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-white disabled:opacity-35 border border-violet-200 text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Siguiente</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Saved History Switcher for Current Sub-Mode */}
      {subMode === "nota" && gradeHistory.length > 0 && !activeGrade && (
        <section className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-2">
          <p className="text-xs font-bold text-[#1E1B4B]">Correcciones anteriores</p>
          <div className="divide-y divide-violet-100">
            {gradeHistory.slice(0, 4).map((g) => (
              <div key={g.id} className="flex items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => setActiveGrade(g)}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#1E1B4B] truncate">
                    {g.subject} · {g.workType}
                  </p>
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    Nota inicial {g.notaActual.toFixed(1)}/10
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const updated = gradeHistory.filter((item) => item.id !== g.id);
                    setGradeHistory(updated);
                    saveModo10Grades(updated);
                  }}
                  aria-label="Eliminar corrección"
                  className="min-h-[34px] min-w-[34px] rounded-xl text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {subMode === "exposicion" && presHistory.length > 0 && !activePres && (
        <section className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-2">
          <p className="text-xs font-bold text-[#1E1B4B]">Exposiciones guardadas</p>
          <div className="divide-y divide-violet-100">
            {presHistory.slice(0, 4).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setActivePres(p);
                    setRevealedQuestions({});
                  }}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#1E1B4B] truncate">{p.titulo}</p>
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    {p.subject} · {p.minutes} min
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const updated = presHistory.filter((item) => item.id !== p.id);
                    setPresHistory(updated);
                    saveModo10Presentations(updated);
                  }}
                  aria-label="Eliminar exposición"
                  className="min-h-[34px] min-w-[34px] rounded-xl text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {subMode === "flashcards" && deckHistory.length > 0 && !activeDeck && (
        <section className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-2">
          <p className="text-xs font-bold text-[#1E1B4B]">Mazos guardados</p>
          <div className="divide-y divide-violet-100">
            {deckHistory.slice(0, 4).map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveDeck(d);
                    setCardIndex(0);
                    setIsFlipped(false);
                    setKnownIds({});
                    setReviewIds({});
                  }}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#1E1B4B] truncate">{d.tituloMazo}</p>
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    {d.subject} · {d.tarjetas.length} tarjetas
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const updated = deckHistory.filter((item) => item.id !== d.id);
                    setDeckHistory(updated);
                    saveModo10Decks(updated);
                  }}
                  aria-label="Eliminar mazo"
                  className="min-h-[34px] min-w-[34px] rounded-xl text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
