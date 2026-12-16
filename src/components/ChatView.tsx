import {
  BookOpenCheck,
  Camera,
  CheckCircle2,
  FileAudio,
  FileCode2,
  FileText,
  FolderOpen,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Mic,
  Plus,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ChatAttachment, ChatMessage, TutorStyle } from "../types";
import { compressImageFile } from "../utils/storage";

interface ChatViewProps {
  courseLabel: string;
  userSubjects: string[];
  tutorStyle: TutorStyle;
  messages: ChatMessage[];
  onSendMessage: (msg: ChatMessage) => void;
  onClearChat: () => void;
}

const STARTER_PROMPTS = [
  "Explícame un tema paso a paso como si empezara desde cero",
  "Ponme 3 ejercicios rápidos para practicar hoy",
  "Ayúdame a entender por qué fallé este problema",
  "Dame trucos para memorizar mejor antes de un examen",
];

const QUICK_ACTIONS = [
  {
    label: "Subir nota al 10",
    prompt:
      "Evalúa esto como un profesor exigente de 0 a 10 y dame una versión mejorada de matrícula de honor: ",
  },
  {
    label: "Preguntas del profe",
    prompt:
      "Hazme 4 preguntas difíciles que me podría hacer el maestro en clase sobre este tema y dime cómo responderlas para sacar un 10: ",
  },
  {
    label: "Resumir tema o archivo",
    prompt: "Hazme un resumen claro con puntos clave de esto: ",
  },
  {
    label: "Ponme un quiz rápido",
    prompt: "Hazme un mini test de 3 preguntas rápidas sobre ",
  },
];

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function isTextLikeFile(file: File): boolean {
  if (file.type.startsWith("text/")) return true;
  if (file.type === "application/json" || file.type === "application/xml") return true;
  return /\.(txt|md|markdown|csv|json|js|jsx|ts|tsx|py|html|htm|css|scss|xml|yaml|yml|sql|java|c|cpp|h|cs|php|rb|go|rs|sh|log)$/i.test(
    file.name
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}.`));
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.split(",")[1] || "";
      resolve(base64);
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}.`));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsText(file);
  });
}

export default function ChatView({
  courseLabel,
  userSubjects,
  tutorStyle,
  messages,
  onSendMessage,
  onClearChat,
}: ChatViewProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [trayOpen, setTrayOpen] = useState(false);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);

  // Audio playback (TTS) state
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const anyFileRef = useRef<HTMLInputElement>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading, transcribing]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      audioPlayerRef.current?.pause();
    };
  }, []);

  async function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setTrayOpen(false);

    const added: ChatAttachment[] = [];
    for (const file of Array.from(fileList)) {
      if (file.size > MAX_FILE_BYTES) {
        setError(`"${file.name}" pesa más de 10 MB. Prueba con un archivo más ligero.`);
        continue;
      }

      try {
        if (file.type.startsWith("image/")) {
          const compressed = await compressImageFile(file);
          added.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name || "Foto",
            kind: "image",
            mimeType: compressed.mimeType,
            sizeLabel: formatBytes(file.size),
            base64: compressed.base64,
            previewUrl: compressed.previewUrl,
          });
        } else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          const base64 = await readFileAsBase64(file);
          added.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: "pdf",
            mimeType: "application/pdf",
            sizeLabel: formatBytes(file.size),
            base64,
          });
        } else if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|webm|aac)$/i.test(file.name)) {
          const base64 = await readFileAsBase64(file);
          added.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: "audio",
            mimeType: file.type || "audio/mpeg",
            sizeLabel: formatBytes(file.size),
            base64,
          });
        } else if (isTextLikeFile(file)) {
          const textContent = await readFileAsText(file);
          added.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            kind: "text",
            mimeType: file.type || "text/plain",
            sizeLabel: formatBytes(file.size),
            textContent,
          });
        } else {
          setError(
            `Formato no compatible para "${file.name}". Puedes enviar fotos, PDF, audio o archivos de texto/código (.txt, .md, .csv, .py, etc.).`
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : `Error al procesar ${file.name}.`);
      }
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 5));
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }

  async function sendText(overrideText?: string, opts?: { isVoice?: boolean }) {
    const textToSend = (overrideText ?? input).trim();
    const currentAttachments = overrideText ? [] : attachments;

    if ((!textToSend && currentAttachments.length === 0) || loading) return;

    const firstImg = currentAttachments.find((a) => a.kind === "image");
    const defaultLabel =
      currentAttachments.length > 0
        ? `Revisa ${currentAttachments.length === 1 ? "este archivo" : "estos archivos"} por favor.`
        : "Ayúdame con esta foto por favor.";

    const userMsg: ChatMessage = {
      id: `chat_u_${Date.now()}`,
      role: "user",
      text: textToSend || defaultLabel,
      createdAt: new Date().toISOString(),
      hasImage: Boolean(firstImg),
      imagePreview: firstImg?.previewUrl,
      isVoice: opts?.isVoice,
      attachments: currentAttachments.map((a) => ({
        name: a.name,
        kind: a.kind,
        sizeLabel: a.sizeLabel,
        previewUrl: a.previewUrl,
      })),
    };

    const historyPayload = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    onSendMessage(userMsg);
    if (!overrideText) {
      setInput("");
      setAttachments([]);
    }
    setTrayOpen(false);
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          courseLabel,
          subjects: userSubjects,
          tutorStyle,
          attachments: currentAttachments.map((a) => ({
            name: a.name,
            kind: a.kind,
            mimeType: a.mimeType,
            base64: a.base64,
            textContent: a.textContent,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo responder en el chat.");
      }

      const modelMsg: ChatMessage = {
        id: `chat_m_${Date.now()}`,
        role: "model",
        text: data.reply,
        createdAt: new Date().toISOString(),
      };
      onSendMessage(modelMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de conexión con la IA.");
    } finally {
      setLoading(false);
    }
  }

  async function startVoiceRecording() {
    if (recording || loading || transcribing) return;
    setError(null);
    setTrayOpen(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Tu navegador no permite usar el micrófono aquí.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setRecording(false);

        if (discardRecordingRef.current) {
          audioChunksRef.current = [];
          return;
        }

        const finalMime = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        audioChunksRef.current = [];

        if (blob.size < 400) {
          setError("El audio fue demasiado corto. Mantén pulsado o habla unos segundos.");
          return;
        }

        setTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("No se pudo procesar el audio."));
            reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
            reader.readAsDataURL(blob);
          });

          const res = await fetch("/api/chat/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: finalMime.split(";")[0],
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "No se pudo transcribir tu voz.");
          }

          setTranscribing(false);
          await sendText(data.transcript, { isVoice: true });
        } catch (err) {
          setTranscribing(false);
          setError(err instanceof Error ? err.message : "Error al transcribir el audio.");
        }
      };

      recorder.start();
      setRecordSeconds(0);
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError("No se pudo acceder al micrófono. Revisa los permisos del navegador.");
    }
  }

  function stopAndSendVoice() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;
    discardRecordingRef.current = false;
    mediaRecorderRef.current.stop();
  }

  function cancelVoiceRecording() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") {
      setRecording(false);
      return;
    }
    discardRecordingRef.current = true;
    mediaRecorderRef.current.stop();
  }

  async function toggleSpeakMessage(msg: ChatMessage) {
    if (speakingMsgId === msg.id) {
      audioPlayerRef.current?.pause();
      setSpeakingMsgId(null);
      return;
    }

    audioPlayerRef.current?.pause();
    setSpeakingMsgId(null);
    setLoadingTtsId(msg.id);
    setError(null);

    try {
      const res = await fetch("/api/chat/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg.text }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo reproducir el audio.");
      }

      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      setSpeakingMsgId(msg.id);
      audio.onended = () => setSpeakingMsgId(null);
      audio.onerror = () => setSpeakingMsgId(null);
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo reproducir la voz.");
    } finally {
      setLoadingTtsId(null);
    }
  }

  function handleQuickActionInsert(prefix: string) {
    setTrayOpen(false);
    setInput(prefix);
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendText();
  }

  const canSend = (input.trim().length > 0 || attachments.length > 0) && !loading && !transcribing;

  return (
    <div
      className="flex flex-col h-full min-h-0"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        processFiles(e.dataTransfer.files);
      }}
    >
      {/* Chat Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-violet-200">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-[#1E1B4B] truncate">Chat con JeremyStudy</h1>
          <p className="text-[11px] text-violet-700 truncate">
            {courseLabel}
            {userSubjects.length > 0 ? ` · ${userSubjects.slice(0, 2).join(", ")}` : ""}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              audioPlayerRef.current?.pause();
              setSpeakingMsgId(null);
              onClearChat();
            }}
            className="min-h-[36px] px-2.5 rounded-xl bg-[#EDE9FE] hover:bg-[#DDD6FE] text-[11px] font-semibold text-violet-900 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-violet-700" />
            <span>Nuevo</span>
          </button>
        )}
      </div>

      {/* Scrollable Messages Area */}
      <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="py-2 space-y-4">
            <div className="bg-gradient-to-br from-[#EDE9FE] via-[#FCE7F3] to-[#E0F2FE] border border-violet-200 rounded-3xl p-4 space-y-1.5">
              <p className="text-sm font-bold text-[#1E1B4B]">Habla, escribe o manda archivos</p>
              <p className="text-xs text-[#312E81] leading-relaxed">
                Toca el micrófono para hablar con tu tutor, saca una foto a tu libreta o adjunta documentos PDF, apuntes y código.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-violet-700 px-1">Ideas para empezar</p>
              <div className="space-y-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendText(prompt)}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-[#F5F3FF] border border-violet-200 text-left text-xs font-medium text-[#1E1B4B] transition-colors cursor-pointer shadow-xs"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const msgAttachments = msg.attachments || [];
            const isSpeaking = speakingMsgId === msg.id;
            const isLoadingAudio = loadingTtsId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"} gap-1`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                    isUser
                      ? "bg-[#7C3AED] text-white rounded-br-sm shadow-xs"
                      : "bg-white border border-violet-200 text-[#1E1B4B] rounded-bl-sm shadow-xs"
                  }`}
                >
                  {msg.isVoice && (
                    <div className="flex items-center gap-1.5 text-[10px] text-violet-100 font-medium mb-1">
                      <Mic className="w-3 h-3" />
                      <span>Mensaje de voz</span>
                    </div>
                  )}

                  {/* Image previews */}
                  {msgAttachments.filter((a) => a.kind === "image" && a.previewUrl).length > 0 ? (
                    <div className="space-y-1.5 mb-2">
                      {msgAttachments
                        .filter((a) => a.kind === "image" && a.previewUrl)
                        .map((img, i) => (
                          <img
                            key={`${img.name}_${i}`}
                            src={img.previewUrl}
                            alt={img.name}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-40 object-contain rounded-xl bg-black/10"
                          />
                        ))}
                    </div>
                  ) : (
                    msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Foto enviada al chat"
                        referrerPolicy="no-referrer"
                        className="w-full max-h-40 object-contain rounded-xl mb-2 bg-black/10"
                      />
                    )
                  )}

                  {/* Non-image or saved attachment rows */}
                  {msgAttachments.filter((a) => !a.previewUrl).length > 0 && (
                    <div className="space-y-1 mb-2">
                      {msgAttachments
                        .filter((a) => !a.previewUrl)
                        .map((att, idx) => (
                          <div
                            key={`${att.name}_${idx}`}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] ${
                              isUser
                                ? "bg-violet-800/60 text-white"
                                : "bg-[#F5F3FF] text-[#1E1B4B]"
                            }`}
                          >
                            {att.kind === "pdf" ? (
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                            ) : att.kind === "audio" ? (
                              <FileAudio className="w-3.5 h-3.5 shrink-0" />
                            ) : att.kind === "image" ? (
                              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="truncate flex-1 font-medium">{att.name}</span>
                            <span className="text-[10px] opacity-80 shrink-0 tabular-nums">
                              {att.sizeLabel}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}

                  {msg.text}
                </div>

                {/* Listen aloud affordance on JeremyStudy replies */}
                {!isUser && (
                  <button
                    type="button"
                    onClick={() => toggleSpeakMessage(msg)}
                    disabled={isLoadingAudio}
                    className="min-h-[30px] px-2.5 rounded-xl text-[11px] font-medium text-violet-700 hover:bg-[#EDE9FE] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isLoadingAudio ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin text-violet-600" />
                        <span>Preparando voz...</span>
                      </>
                    ) : isSpeaking ? (
                      <>
                        <Square className="w-3 h-3 text-violet-600 fill-violet-600" />
                        <span className="text-violet-900">Detener voz</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Escuchar</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })
        )}

        {transcribing && (
          <div className="flex justify-end">
            <div className="rounded-2xl rounded-br-sm px-3.5 py-2 bg-[#EDE9FE] border border-violet-300 text-xs text-violet-900 inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-700" />
              <span>Escuchando tu audio...</span>
            </div>
          </div>
        )}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-white border border-violet-200 text-xs text-[#312E81] inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-600" />
              <span>JeremyStudy está escribiendo...</span>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FFE4E6] border border-rose-300 px-3.5 py-2.5 text-xs text-rose-900 flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Cerrar aviso"
              className="p-1 text-rose-700 hover:text-rose-950 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Expandable Attachments & More Tools Drawer */}
      {trayOpen && (
        <div className="shrink-0 mb-2 bg-white border border-violet-200 rounded-3xl p-3 space-y-3 shadow-xl">
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="min-h-[64px] rounded-2xl bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-sky-200 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-sky-950 transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4 text-sky-700" />
              <span>Cámara</span>
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="min-h-[64px] rounded-2xl bg-[#D1FAE5] hover:bg-[#A7F3D0] border border-emerald-200 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-950 transition-colors cursor-pointer"
            >
              <ImagePlus className="w-4 h-4 text-emerald-700" />
              <span>Fotos</span>
            </button>
            <button
              type="button"
              onClick={() => pdfRef.current?.click()}
              className="min-h-[64px] rounded-2xl bg-[#FFEDD5] hover:bg-[#FED7AA] border border-orange-200 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-orange-950 transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-orange-700" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => anyFileRef.current?.click()}
              className="min-h-[64px] rounded-2xl bg-[#EDE9FE] hover:bg-[#DDD6FE] border border-violet-200 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold text-violet-950 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-violet-700" />
              <span>Archivo</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold text-slate-600">Más opciones</span>
              <button
                type="button"
                onClick={() => audioFileRef.current?.click()}
                className="text-[11px] font-semibold text-violet-700 hover:text-violet-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <FileAudio className="w-3.5 h-3.5" />
                <span>Subir audio</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_ACTIONS.map((act, idx) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => handleQuickActionInsert(act.prompt)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#FAF8FF] hover:bg-[#EDE9FE] border border-violet-200 text-left text-[11px] font-medium text-[#1E1B4B] inline-flex items-center gap-1.5 transition-colors cursor-pointer truncate"
                >
                  {idx === 0 ? (
                    <BookOpenCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : idx === 1 ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  )}
                  <span className="truncate">{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pinned Mobile Chat Composer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 pt-2 border-t border-violet-200 space-y-2"
      >
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={pdfRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={audioFileRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={anyFileRef}
          type="file"
          accept=".pdf,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.xml,.sql,.java,.c,.cpp,text/*,application/pdf,image/*,audio/*"
          multiple
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {/* Pending Attachments Strip */}
        {attachments.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 p-1.5 pr-2 rounded-2xl bg-white border border-violet-200 shrink-0 max-w-[200px]"
              >
                {att.kind === "image" && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover shrink-0 bg-violet-50"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-[#F5F3FF] text-violet-700 flex items-center justify-center shrink-0">
                    {att.kind === "pdf" ? (
                      <FileText className="w-4 h-4 text-orange-600" />
                    ) : att.kind === "audio" ? (
                      <FileAudio className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <FileCode2 className="w-4 h-4 text-sky-600" />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#1E1B4B] truncate">{att.name}</p>
                  <p className="text-[10px] text-slate-500 tabular-nums">{att.sizeLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  aria-label={`Quitar ${att.name}`}
                  className="min-h-[28px] min-w-[28px] rounded-lg bg-[#F5F3FF] hover:bg-[#EDE9FE] text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Active Voice Recording Bar OR Normal Composer */}
        {recording ? (
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#FFE4E6] border border-rose-300">
            <button
              type="button"
              onClick={cancelVoiceRecording}
              aria-label="Cancelar grabación"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white hover:bg-rose-50 text-rose-900 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex-1 flex items-center justify-center gap-2 text-xs font-semibold text-rose-900 tabular-nums">
              <Mic className="w-4 h-4 text-rose-600" />
              <span>Grabando · {formatTimer(recordSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={stopAndSendVoice}
              aria-label="Enviar audio de voz"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTrayOpen((prev) => !prev)}
              aria-label={trayOpen ? "Cerrar opciones" : "Adjuntar archivos y más opciones"}
              aria-expanded={trayOpen}
              className={`min-h-[44px] min-w-[40px] rounded-2xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                trayOpen
                  ? "bg-[#7C3AED] border-[#7C3AED] text-white"
                  : "bg-[#EDE9FE] hover:bg-[#DDD6FE] border-violet-200 text-violet-900"
              }`}
            >
              {trayOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              aria-label="Hacer foto"
              className="min-h-[44px] min-w-[40px] rounded-2xl bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-sky-200 text-sky-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Camera className="w-4 h-4" />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe o habla..."
              className="flex-1 min-w-0 min-h-[44px] px-3 bg-white border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-300 focus:border-violet-500"
            />

            <button
              type="button"
              onClick={startVoiceRecording}
              disabled={loading || transcribing}
              aria-label="Hablar con el micrófono"
              className="min-h-[44px] min-w-[40px] rounded-2xl bg-[#D1FAE5] hover:bg-[#A7F3D0] disabled:opacity-40 border border-emerald-200 text-emerald-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={!canSend}
              aria-label="Enviar mensaje"
              className="min-h-[44px] min-w-[42px] rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
