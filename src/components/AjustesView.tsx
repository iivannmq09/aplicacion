import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronRight,
  FileAudio,
  FileCode2,
  FileText,
  GraduationCap,
  History,
  ImagePlus,
  LogOut,
  MessageSquare,
  MessageSquareOff,
  Mic,
  NotebookPen,
  Search,
  SlidersHorizontal,
  Target,
  Trash2,
} from "lucide-react";
import { User } from "firebase/auth";
import { useMemo, useState } from "react";
import {
  AppSettings,
  AppTab,
  ChatMessage,
  ChatSession,
  StudentCourseProfile,
  TutorStyle,
} from "../types";
import { getLocalDateKey } from "../utils/storage";

interface AjustesViewProps {
  user: User;
  courseProfile: StudentCourseProfile | null;
  currentAcademicYear: string;
  settings: AppSettings;
  savedTotalCount: number;
  chatSessions: ChatSession[];
  onUpdateSettings: (next: AppSettings) => void;
  onOpenCourseEditor: () => void;
  onSignOut: () => void;
  onNavigate: (tab: AppTab) => void;
  onOpenChatSession: (sessionId: string) => void;
  onDeleteChatSession: (sessionId: string) => void;
  onClearAllChats: () => void;
  onResetAllHistory: () => void;
}

const TUTOR_STYLES: Array<{ id: TutorStyle; label: string; desc: string }> = [
  { id: "paso_a_paso", label: "Paso a paso", desc: "Detallado" },
  { id: "facil", label: "Muy fácil", desc: "Ejemplos simples" },
  { id: "directo", label: "Directo", desc: "Respuestas cortas" },
];

const DAILY_GOALS = [3, 5, 8, 10];

function formatDayHeading(dateKey: string): string {
  const todayKey = getLocalDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterdayDate.toISOString());

  const dateObj = new Date(dateKey + "T12:00:00");
  const formatted = dateObj.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (dateKey === todayKey) return `Hoy · ${formatted}`;
  if (dateKey === yesterdayKey) return `Ayer · ${formatted}`;

  const weekday = dateObj.toLocaleDateString("es-ES", { weekday: "short" });
  return `${weekday}, ${formatted}`;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

interface DaySessionSlice {
  sessionId: string;
  sessionTitle: string;
  messages: ChatMessage[];
}

interface DayGroup {
  dateKey: string;
  heading: string;
  totalMessages: number;
  slices: DaySessionSlice[];
}

export default function AjustesView({
  user,
  courseProfile,
  currentAcademicYear,
  settings,
  savedTotalCount,
  chatSessions,
  onUpdateSettings,
  onOpenCourseEditor,
  onSignOut,
  onNavigate,
  onOpenChatSession,
  onDeleteChatSession,
  onClearAllChats,
  onResetAllHistory,
}: AjustesViewProps) {
  const [viewingArchive, setViewingArchive] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState("");
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearChats, setConfirmClearChats] = useState(false);

  const dayGroups = useMemo<DayGroup[]>(() => {
    const q = archiveQuery.trim().toLowerCase();
    const byDay = new Map<string, Map<string, DaySessionSlice>>();

    for (const session of chatSessions) {
      for (const msg of session.messages) {
        if (q) {
          const matchesText = msg.text.toLowerCase().includes(q);
          const matchesTitle = session.title.toLowerCase().includes(q);
          const matchesAtt = (msg.attachments ?? []).some((a) =>
            a.name.toLowerCase().includes(q)
          );
          if (!matchesText && !matchesTitle && !matchesAtt) continue;
        }

        const msgDayKey = getLocalDateKey(msg.createdAt) || session.dateKey;
        if (!byDay.has(msgDayKey)) {
          byDay.set(msgDayKey, new Map());
        }
        const dayMap = byDay.get(msgDayKey)!;
        if (!dayMap.has(session.id)) {
          dayMap.set(session.id, {
            sessionId: session.id,
            sessionTitle: session.title,
            messages: [],
          });
        }
        dayMap.get(session.id)!.messages.push(msg);
      }
    }

    const sortedDays = Array.from(byDay.keys()).sort((a, b) => b.localeCompare(a));
    return sortedDays.map((dateKey) => {
      const slices = Array.from(byDay.get(dateKey)!.values()).map((slice) => ({
        ...slice,
        messages: [...slice.messages].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
      }));
      slices.sort((a, b) => {
        const aTime = new Date(a.messages[a.messages.length - 1]?.createdAt || 0).getTime();
        const bTime = new Date(b.messages[b.messages.length - 1]?.createdAt || 0).getTime();
        return bTime - aTime;
      });
      const totalMessages = slices.reduce((acc, s) => acc + s.messages.length, 0);
      return {
        dateKey,
        heading: formatDayHeading(dateKey),
        totalMessages,
        slices,
      };
    });
  }, [chatSessions, archiveQuery]);

  const totalMessagesCount = useMemo(
    () => chatSessions.reduce((acc, s) => acc + s.messages.length, 0),
    [chatSessions]
  );

  const uniqueDaysCount = useMemo(() => {
    const days = new Set<string>();
    for (const session of chatSessions) {
      for (const msg of session.messages) {
        days.add(getLocalDateKey(msg.createdAt));
      }
    }
    return days.size;
  }, [chatSessions]);

  function toggleDay(dateKey: string, defaultExpanded: boolean) {
    setCollapsedDays((prev) => {
      const currentlyExpanded = prev[dateKey] === undefined ? defaultExpanded : !prev[dateKey];
      return { ...prev, [dateKey]: currentlyExpanded };
    });
  }

  if (viewingArchive) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewingArchive(false)}
            className="min-h-[40px] px-3 rounded-2xl bg-white hover:bg-[#F5F3FF] border border-violet-200 text-xs font-semibold text-[#1E1B4B] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-violet-600" />
            <span>Ajustes</span>
          </button>

          <span className="text-xs font-medium text-slate-600 tabular-nums">
            {uniqueDaysCount} {uniqueDaysCount === 1 ? "día" : "días"} · {totalMessagesCount}{" "}
            {totalMessagesCount === 1 ? "mensaje" : "mensajes"}
          </span>
        </div>

        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1E1B4B]">Chats antiguos</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Todo lo que has hablado cada día con el chat IA.
          </p>
        </div>

        {/* Search archive */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={archiveQuery}
            onChange={(e) => setArchiveQuery(e.target.value)}
            placeholder="Buscar tema, pregunta o archivo..."
            className="w-full min-h-[44px] pl-10 pr-4 bg-white border border-violet-200 rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-300 focus:border-violet-500"
          />
        </div>

        {/* Day-by-Day Groups */}
        {dayGroups.length === 0 ? (
          <div className="bg-white border border-violet-200 rounded-3xl py-10 px-5 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#EDE9FE] text-violet-700 flex items-center justify-center mx-auto">
              <History className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#1E1B4B]">
              {archiveQuery ? "No hay coincidencias" : "Sin chats antiguos todavía"}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              {archiveQuery
                ? "Prueba con otra palabra o borra el buscador."
                : "Todo lo que hables cada día con el chat se guardará aquí automáticamente."}
            </p>
            {!archiveQuery && (
              <button
                type="button"
                onClick={() => onNavigate("chat")}
                className="min-h-[42px] px-4 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer mt-1"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Ir al chat</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {dayGroups.map((day, dayIdx) => {
              const defaultExpanded = dayIdx === 0 || Boolean(archiveQuery.trim());
              const isExpanded =
                collapsedDays[day.dateKey] === undefined
                  ? defaultExpanded
                  : !collapsedDays[day.dateKey];

              return (
                <section
                  key={day.dateKey}
                  className="bg-white border border-violet-200 rounded-3xl overflow-hidden shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleDay(day.dateKey, defaultExpanded)}
                    className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F5F3FF] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-violet-700 flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1E1B4B] truncate">{day.heading}</p>
                        <p className="text-[11px] text-slate-600 tabular-nums">
                          {day.slices.length}{" "}
                          {day.slices.length === 1 ? "conversación" : "conversaciones"} ·{" "}
                          {day.totalMessages}{" "}
                          {day.totalMessages === 1 ? "mensaje" : "mensajes"}
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="border-t border-violet-100 divide-y divide-violet-100">
                      {day.slices.map((slice) => (
                        <div key={`${day.dateKey}_${slice.sessionId}`} className="p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-violet-800 truncate flex-1">
                              {slice.sessionTitle}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onOpenChatSession(slice.sessionId)}
                                className="min-h-[32px] px-2.5 rounded-xl bg-[#EDE9FE] hover:bg-[#DDD6FE] border border-violet-200 text-[11px] font-semibold text-violet-900 cursor-pointer"
                              >
                                Abrir en chat
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteChatSession(slice.sessionId)}
                                aria-label="Eliminar conversación"
                                className="min-h-[32px] min-w-[32px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {slice.messages.map((m) => {
                              const isUser = m.role === "user";
                              return (
                                <div
                                  key={m.id}
                                  className={`rounded-2xl p-2.5 text-xs leading-relaxed ${
                                    isUser
                                      ? "bg-[#EDE9FE] border border-violet-200 text-[#1E1B4B]"
                                      : "bg-[#F8FAFC] border border-slate-200 text-slate-800"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span
                                      className={`text-[10px] font-bold ${
                                        isUser ? "text-violet-800" : "text-emerald-700"
                                      }`}
                                    >
                                      {isUser ? "Tú" : "JeremyStudy IA"}
                                    </span>
                                    <span className="text-[10px] text-slate-500 tabular-nums">
                                      {formatMessageTime(m.createdAt)}
                                    </span>
                                  </div>

                                  {m.isVoice && (
                                    <p className="inline-flex items-center gap-1 text-[10px] text-violet-700 mb-1 mr-2">
                                      <Mic className="w-3 h-3" />
                                      Voz
                                    </p>
                                  )}

                                  {m.attachments && m.attachments.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                                      {m.attachments.map((att, idx) => (
                                        <span
                                          key={`${att.name}_${idx}`}
                                          className="inline-flex items-center gap-1 text-[10px] text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-lg"
                                        >
                                          {att.kind === "pdf" ? (
                                            <FileText className="w-3 h-3 text-orange-600" />
                                          ) : att.kind === "audio" ? (
                                            <FileAudio className="w-3 h-3 text-emerald-600" />
                                          ) : att.kind === "image" ? (
                                            <ImagePlus className="w-3 h-3 text-violet-600" />
                                          ) : (
                                            <FileCode2 className="w-3 h-3 text-sky-600" />
                                          )}
                                          <span className="truncate max-w-[140px]">{att.name}</span>
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const initials = (user.displayName || user.email || "U")
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-4">
      <div className="px-0.5">
        <h1 className="text-xl font-bold tracking-tight text-[#1E1B4B]">Ajustes</h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Tu cuenta, historial diario del chat y preferencias.
        </p>
      </div>

      {/* Account Card */}
      <section className="bg-white border border-violet-200 rounded-3xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center gap-3">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || "Foto de perfil"}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl object-cover border border-violet-200 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-2xl bg-[#EDE9FE] border border-violet-300 text-violet-800 font-bold text-sm flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#1E1B4B] truncate">
              {user.displayName || "Tu cuenta"}
            </p>
            <p className="text-xs text-slate-600 truncate">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[44px] px-3 rounded-2xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-rose-200 text-xs font-semibold text-rose-800 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Cerrar sesión</span>
        </button>
      </section>

      {/* Chats antiguos (Daily Chat History Archive) */}
      <section className="bg-gradient-to-br from-[#EDE9FE] to-[#FAF5FF] border border-violet-300 rounded-3xl p-4 space-y-2.5 shadow-xs">
        <button
          type="button"
          onClick={() => setViewingArchive(true)}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/90 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#1E1B4B]">Chats antiguos</h2>
              <p className="text-xs text-violet-900/75 truncate">
                {totalMessagesCount > 0
                  ? `${uniqueDaysCount} ${uniqueDaysCount === 1 ? "día" : "días"} · ${totalMessagesCount} mensajes guardados`
                  : "Todo lo que hables cada día aparecerá aquí"}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-violet-600 group-hover:text-violet-900 shrink-0 transition-colors" />
        </button>

        {dayGroups.length > 0 && (
          <div className="pt-2 border-t border-violet-200 space-y-1.5">
            {dayGroups.slice(0, 2).map((day) => (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => setViewingArchive(true)}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-2xl bg-white/85 hover:bg-white border border-violet-200 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <span className="text-xs font-medium text-[#1E1B4B] truncate">{day.heading}</span>
                <span className="text-[11px] text-violet-700 tabular-nums shrink-0">
                  {day.totalMessages} msg
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Academic Course & Subjects Card */}
      <section className="bg-[#ECFDF5] border border-emerald-200 rounded-3xl p-4 space-y-3 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-white/90 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-emerald-800 tabular-nums">
              Curso escolar {currentAcademicYear.replace("-", "–")}
            </p>
            <p className="text-sm font-bold text-[#064E3B] truncate">
              {courseProfile ? `${courseProfile.grade} · ${courseProfile.level}` : "Sin configurar"}
            </p>
            <p className="text-xs text-emerald-900/75 mt-0.5 truncate">
              {courseProfile && courseProfile.subjects.length > 0
                ? `${courseProfile.subjects.length} asignaturas: ${courseProfile.subjects.join(", ")}`
                : "Elige tu curso y asignaturas para adaptar las respuestas."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCourseEditor}
          className="w-full min-h-[44px] px-4 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
        >
          <span>Cambiar curso y asignaturas</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>

        <p className="text-[11px] text-emerald-900/70 leading-relaxed">
          Al empezar cada año académico te volveremos a preguntar tu nuevo curso y tus asignaturas.
        </p>
      </section>

      {/* Tutor IA Preferences */}
      <section className="bg-white border border-violet-200 rounded-3xl p-4 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-violet-600" />
          <h2 className="text-xs font-semibold text-[#1E1B4B]">Preferencias del tutor IA</h2>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-700">
            Forma de explicar en el chat
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {TUTOR_STYLES.map((style) => {
              const active = settings.tutorStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, tutorStyle: style.id })}
                  className={`min-h-[54px] px-2 py-2 rounded-2xl border text-center transition-colors cursor-pointer flex flex-col items-center justify-center ${
                    active
                      ? "bg-[#EDE9FE] border-violet-400 text-[#1E1B4B]"
                      : "bg-[#FAF8FF] border-violet-100 text-slate-600 hover:text-[#1E1B4B]"
                  }`}
                >
                  <span className="text-xs font-semibold">{style.label}</span>
                  <span className="text-[10px] text-slate-500 mt-0.5">{style.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-emerald-600" />
              Meta diaria de estudio
            </span>
            <span className="text-xs font-semibold text-[#1E1B4B] tabular-nums">
              {settings.dailyGoal} actividades
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
            {DAILY_GOALS.map((goal) => {
              const active = settings.dailyGoal === goal;
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, dailyGoal: goal })}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? "bg-[#7C3AED] text-white"
                      : "text-violet-900/70 hover:text-violet-950"
                  }`}
                >
                  {goal}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Cuaderno & Data Management */}
      <section className="bg-white border border-violet-200 rounded-3xl p-4 space-y-2.5 shadow-xs">
        <h2 className="text-xs font-semibold text-[#1E1B4B]">Datos y cuaderno</h2>

        <button
          type="button"
          onClick={() => onNavigate("cuaderno")}
          className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#FCE7F3] hover:bg-[#FBCFE8] border border-pink-200 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <NotebookPen className="w-4 h-4 text-pink-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#831843]">Abrir mi cuaderno</p>
              <p className="text-[11px] text-pink-900/75 tabular-nums">
                {savedTotalCount} {savedTotalCount === 1 ? "elemento guardado" : "elementos guardados"}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-pink-600 shrink-0" />
        </button>

        {!confirmClearChats ? (
          <button
            type="button"
            disabled={totalMessagesCount === 0}
            onClick={() => setConfirmClearChats(true)}
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FEF3C7] hover:bg-[#FDE68A] disabled:opacity-40 border border-amber-200 flex items-center justify-between text-xs font-medium text-amber-950 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <MessageSquareOff className="w-4 h-4 text-amber-700" />
              Vaciar chats antiguos
            </span>
            <span className="text-[11px] text-amber-800 tabular-nums">{totalMessagesCount}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-[#FEF3C7] border border-amber-300">
            <span className="flex-1 text-[11px] text-amber-950 pl-1.5">
              ¿Borrar todos los chats?
            </span>
            <button
              type="button"
              onClick={() => setConfirmClearChats(false)}
              className="min-h-[36px] px-3 rounded-xl bg-white text-xs text-slate-700 cursor-pointer"
            >
              No
            </button>
            <button
              type="button"
              onClick={() => {
                onClearAllChats();
                setConfirmClearChats(false);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-amber-600 text-xs font-semibold text-white cursor-pointer"
            >
              Vaciar
            </button>
          </div>
        )}

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FFE4E6] hover:bg-[#FECDD3] border border-rose-200 flex items-center gap-2.5 text-xs font-semibold text-rose-900 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Borrar historial y progreso</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-[#FFE4E6] border border-rose-300">
            <span className="flex-1 text-[11px] text-rose-950 pl-1.5">
              Se borrarán tareas, chats y racha.
            </span>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[36px] px-3 rounded-xl bg-white text-xs text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onResetAllHistory();
                setConfirmReset(false);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-rose-600 text-xs font-semibold text-white cursor-pointer"
            >
              Borrar
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
