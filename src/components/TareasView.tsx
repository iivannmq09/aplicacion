import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronRight,
  Dumbbell,
  ImagePlus,
  Lightbulb,
  Loader2,
  Send,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AcademicLevel,
  HomeworkFollowupMessage,
  HomeworkMode,
  HomeworkSession,
} from "../types";
import { compressImageFile } from "../utils/storage";

interface TareasViewProps {
  level: AcademicLevel;
  courseLabel: string;
  userSubjects: string[];
  activeSession: HomeworkSession | null;
  pendingPhoto: { base64: string; mimeType: string; previewUrl: string } | null;
  onConsumePendingPhoto: () => void;
  onSaveSession: (session: HomeworkSession) => void;
  onUpdateSession: (session: HomeworkSession) => void;
  onClearActive: () => void;
  onPracticeTopic: (topic: string, subject: string) => void;
}

const DEFAULT_SUBJECTS = [
  "Automático",
  "Matemáticas",
  "Física",
  "Química",
  "Lengua y Literatura",
  "Historia",
  "Inglés",
  "Programación",
];

const MODES: Array<{ id: HomeworkMode; label: string }> = [
  { id: "paso_a_paso", label: "Paso a paso" },
  { id: "explicar_facil", label: "Fácil" },
  { id: "revisar", label: "Revisar" },
];

const SAMPLE_HOMEWORKS = [
  {
    label: "Ecuación 2º grado",
    subject: "Matemáticas",
    prompt: "Resuelve la ecuación 2x² - 8x + 6 = 0 aplicando la fórmula general.",
  },
  {
    label: "2ª Ley de Newton",
    subject: "Física",
    prompt:
      "Un carrito de 12 kg recibe una fuerza neta de 48 N. ¿Cuál es su aceleración y qué distancia recorre en 4 s partiendo del reposo?",
  },
  {
    label: "Second Conditional",
    subject: "Inglés",
    prompt:
      "Completa con Second Conditional y explica por qué: If I ____ (have) more time, I ____ (learn) Japanese.",
  },
];

export default function TareasView({
  courseLabel,
  userSubjects,
  activeSession,
  pendingPhoto,
  onConsumePendingPhoto,
  onSaveSession,
  onUpdateSession,
  onClearActive,
  onPracticeTopic,
}: TareasViewProps) {
  const subjectOptions = Array.from(
    new Set(["Automático", ...userSubjects, ...DEFAULT_SUBJECTS])
  );
  const [prompt, setPrompt] = useState("");
  const [subject, setSubject] = useState("Automático");
  const [mode, setMode] = useState<HomeworkMode>("paso_a_paso");

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [revealedSteps, setRevealedSteps] = useState<number>(99);
  const [followupInput, setFollowupInput] = useState("");
  const [followupLoading, setFollowupLoading] = useState(false);
  const [followupError, setFollowupError] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingPhoto) {
      setImageBase64(pendingPhoto.base64);
      setImageMimeType(pendingPhoto.mimeType);
      setImagePreview(pendingPhoto.previewUrl);
      setError(null);
      onConsumePendingPhoto();
    }
  }, [pendingPhoto, onConsumePendingPhoto]);

  useEffect(() => {
    if (activeSession) {
      setRevealedSteps(activeSession.pasos.length);
      setFollowupError(null);
    }
  }, [activeSession?.id]);

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      setImageBase64(compressed.base64);
      setImageMimeType(compressed.mimeType);
      setImagePreview(compressed.previewUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la imagen.");
    }
  }

  function clearPhoto() {
    setImageBase64(null);
    setImageMimeType(null);
    setImagePreview(null);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  }

  async function handleSolve(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() && !imageBase64) {
      setError("Escribe el enunciado de tu tarea o toma una foto para empezar.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/homework/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          subject,
          level: courseLabel,
          mode,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo resolver la tarea.");
      }

      const session: HomeworkSession = {
        id: `hw_${Date.now()}`,
        createdAt: new Date().toISOString(),
        prompt: prompt.trim() || "Tarea desde fotografía",
        subject,
        level: (courseLabel.includes("Primaria")
          ? "Primaria"
          : courseLabel.includes("Bachillerato")
          ? "Bachillerato"
          : courseLabel.includes("Universidad") || courseLabel.includes("Grado")
          ? "Universidad"
          : "Secundaria"),
        mode,
        hasImage: Boolean(imageBase64),
        titulo: data.titulo || "Resolución de tarea",
        materiaDetectada: data.materiaDetectada || subject,
        resumen: data.resumen || "",
        pasos: Array.isArray(data.pasos) ? data.pasos : [],
        respuestaFinal: data.respuestaFinal || "",
        consejoEstudio: data.consejoEstudio || "",
        followups: [],
      };

      setRevealedSteps(session.pasos.length);
      onSaveSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error inesperado.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFollowup(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSession || !followupInput.trim() || followupLoading) return;

    const userMsg: HomeworkFollowupMessage = { role: "user", text: followupInput.trim() };
    setFollowupInput("");
    setFollowupLoading(true);
    setFollowupError(null);

    const updatedWithUser: HomeworkSession = {
      ...activeSession,
      followups: [...activeSession.followups, userMsg],
    };
    onUpdateSession(updatedWithUser);

    try {
      const res = await fetch("/api/homework/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: userMsg.text,
          contextTitle: activeSession.titulo,
          contextSummary: `${activeSession.resumen}\nResultado: ${activeSession.respuestaFinal}`,
          history: activeSession.followups,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo responder tu duda.");
      }

      const modelMsg: HomeworkFollowupMessage = {
        role: "model",
        text: data.reply || "No pude generar una respuesta.",
      };
      onUpdateSession({
        ...updatedWithUser,
        followups: [...updatedWithUser.followups, modelMsg],
      });
    } catch (err) {
      setFollowupError(err instanceof Error ? err.message : "Error al enviar la duda.");
    } finally {
      setFollowupLoading(false);
    }
  }

  function handleResetNewTask() {
    onClearActive();
    setPrompt("");
    clearPhoto();
    setError(null);
    setFollowupError(null);
  }

  // Loading View
  if (loading) {
    return (
      <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-8 text-center space-y-3 my-4">
        <Loader2 className="w-8 h-8 text-violet-600 animate-spin mx-auto" />
        <p className="text-base font-semibold text-[#1E1B4B]">Analizando tu tarea...</p>
        <p className="text-xs text-slate-600 leading-relaxed">
          JeremyStudy está leyendo el problema y preparando cada paso para que sea fácil de entender.
        </p>
      </div>
    );
  }

  // Solution View (Dedicated mobile screen when solved/opened)
  if (activeSession) {
    return (
      <div className="space-y-4">
        {/* Top Mobile Back Action Bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleResetNewTask}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-violet-200 hover:bg-[#F5F3FF] text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Nueva tarea</span>
          </button>

          {activeSession.pasos.length > 1 && (
            <button
              type="button"
              onClick={() =>
                setRevealedSteps((prev) =>
                  prev < activeSession.pasos.length ? activeSession.pasos.length : 1
                )
              }
              className="min-h-[40px] px-3 text-xs font-semibold text-violet-700 bg-[#EDE9FE] hover:bg-violet-200 rounded-xl transition-colors cursor-pointer"
            >
              {revealedSteps < activeSession.pasos.length ? "Ver todos" : "Paso a paso"}
            </button>
          )}
        </div>

        {/* Solution Card */}
        <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-5">
          <div className="space-y-1.5 border-b border-violet-100 pb-3.5">
            <p className="text-xs font-semibold text-violet-700">
              {activeSession.materiaDetectada} · {activeSession.level}
            </p>
            <h2 className="text-lg font-bold text-[#1E1B4B] text-balance leading-snug">
              {activeSession.titulo}
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {activeSession.resumen}
            </p>
          </div>

          {/* Steps */}
          <div className="space-y-3">
            {activeSession.pasos.slice(0, revealedSteps).map((step, idx) => (
              <div
                key={`${step.numero}_${idx}`}
                className="p-3.5 rounded-2xl bg-[#F8F7FF] border border-violet-200 space-y-2"
              >
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xs font-bold text-violet-700 tabular-nums shrink-0">
                    {String(step.numero || idx + 1).padStart(2, "0")}.
                  </span>
                  <h3 className="text-sm font-semibold text-[#1E1B4B]">{step.titulo}</h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {step.contenido}
                </p>
                {step.formula && step.formula.trim() !== "" && (
                  <div className="mt-1.5 px-3 py-2 rounded-xl bg-[#EDE9FE] border border-violet-300 font-mono text-xs text-violet-950 overflow-x-auto">
                    {step.formula}
                  </div>
                )}
              </div>
            ))}

            {revealedSteps < activeSession.pasos.length && (
              <button
                type="button"
                onClick={() => setRevealedSteps((prev) => prev + 1)}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-violet-300 bg-[#EDE9FE] hover:bg-violet-200 text-violet-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>
                  Siguiente paso ({revealedSteps + 1}/{activeSession.pasos.length})
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Final Answer & Study Tip */}
          {revealedSteps >= activeSession.pasos.length && (
            <div className="space-y-3 pt-1 border-t border-violet-100">
              <div className="p-3.5 rounded-2xl bg-[#D1FAE5] border border-emerald-300 space-y-1">
                <div className="flex items-center gap-1.5 text-[#065F46] text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Resultado final</span>
                </div>
                <p className="text-sm font-semibold text-[#064E3B] whitespace-pre-line">
                  {activeSession.respuestaFinal}
                </p>
              </div>

              {activeSession.consejoEstudio && (
                <div className="p-3.5 rounded-2xl bg-[#FEF3C7] border border-amber-300 space-y-1">
                  <div className="flex items-center gap-1.5 text-[#92400E] text-xs font-bold">
                    <Lightbulb className="w-4 h-4 shrink-0" />
                    <span>Consejo para recordar</span>
                  </div>
                  <p className="text-xs text-[#78350F] leading-relaxed">
                    {activeSession.consejoEstudio}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onPracticeTopic(activeSession.titulo, activeSession.materiaDetectada)
                }
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Dumbbell className="w-4 h-4" />
                <span>Practicar con ejercicios</span>
              </button>
            </div>
          )}

          {/* Follow-up Chat */}
          <div className="pt-3 border-t border-violet-100 space-y-3">
            <h3 className="text-xs font-semibold text-[#1E1B4B]">
              ¿Te quedó alguna duda sobre un paso?
            </h3>

            {activeSession.followups.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar">
                {activeSession.followups.map((msg, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[#7C3AED] text-white ml-6 rounded-br-md"
                        : "bg-[#F5F3FF] border border-violet-200 text-[#1E1B4B] mr-6 rounded-bl-md"
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                  </div>
                ))}
              </div>
            )}

            {followupError && (
              <p className="text-xs text-rose-700" role="alert">
                {followupError}
              </p>
            )}

            <form onSubmit={handleFollowup} className="flex items-center gap-2">
              <input
                type="text"
                value={followupInput}
                onChange={(e) => setFollowupInput(e.target.value)}
                placeholder="Pregunta sobre cualquier paso..."
                className="flex-1 min-h-[44px] px-3.5 bg-[#F5F3FF] border border-violet-200 rounded-2xl text-xs sm:text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={followupLoading || !followupInput.trim()}
                aria-label="Enviar duda"
                className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:bg-violet-100 disabled:text-violet-400 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {followupLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Composer View (Default Mobile Screen)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#1E1B4B]">Ayuda con la tarea</h1>
        <p className="text-xs text-slate-600 mt-0.5">Curso activo: {courseLabel}</p>
      </div>

      <form onSubmit={handleSolve} className="space-y-4">
        {/* Camera / Image Upload Card */}
        <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3">
          <span className="block text-xs font-semibold text-[#1E1B4B]">
            Escanea tu cuaderno o libro
          </span>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />

          {imagePreview ? (
            <div className="relative rounded-2xl overflow-hidden border border-violet-200 bg-[#F5F3FF]">
              <img
                src={imagePreview}
                alt="Vista previa de la tarea subida"
                referrerPolicy="no-referrer"
                className="w-full max-h-52 object-contain"
              />
              <button
                type="button"
                onClick={clearPhoto}
                aria-label="Quitar foto"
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
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[56px] px-3 py-2.5 rounded-2xl border border-sky-300 bg-[#E0F2FE] hover:bg-sky-200 text-[#0C4A6E] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-sky-700 shrink-0" />
                <span>Usar cámara</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[56px] px-3 py-2.5 rounded-2xl border border-violet-200 bg-[#F5F3FF] hover:bg-[#EDE9FE] text-[#1E1B4B] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-violet-700 shrink-0" />
                <span>Subir foto</span>
              </button>
            </div>
          )}
        </div>

        {/* Prompt Input Card */}
        <div className="bg-white border border-violet-200 shadow-xs rounded-3xl p-4 space-y-3.5">
          <div className="space-y-2">
            <label htmlFor="homework-prompt" className="block text-xs font-semibold text-[#1E1B4B]">
              O escribe el enunciado
            </label>
            <textarea
              id="homework-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Escribe el problema, operación o tu intento para que te lo expliquemos..."
              className="w-full p-3.5 bg-[#F8F7FF] border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500 resize-none"
            />
            {!prompt && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {SAMPLE_HOMEWORKS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setPrompt(sample.prompt);
                      setSubject(sample.subject);
                    }}
                    className="min-h-[34px] px-3 text-xs font-medium text-violet-900 bg-[#F3E8FF] hover:bg-[#EDE9FE] border border-violet-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Segmented Mode */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#1E1B4B]">Modo de ayuda</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === m.id
                      ? "bg-[#7C3AED] text-white"
                      : "text-violet-900/75 hover:text-[#1E1B4B]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Horizontal Subject Scroller */}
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
                        ? "border-violet-400 bg-[#EDE9FE] text-violet-950 font-semibold"
                        : "border-violet-200 bg-white text-slate-600 hover:bg-[#F5F3FF] hover:text-[#1E1B4B]"
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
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
          className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
        >
          <span>{mode === "revisar" ? "Revisar mi solución" : "Explicar y resolver"}</span>
        </button>
      </form>
    </div>
  );
}
