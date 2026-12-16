import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  Dumbbell,
  FileText,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  ExerciseSession,
  HomeworkSession,
  StudyPlanSession,
  SummarySession,
} from "../types";
import { formatRelativeDate } from "../utils/storage";

interface CuadernoViewProps {
  homeworkHistory: HomeworkSession[];
  exerciseHistory: ExerciseSession[];
  planHistory: StudyPlanSession[];
  summaryHistory: SummarySession[];
  onOpenHomework: (session: HomeworkSession) => void;
  onOpenExercise: (session: ExerciseSession) => void;
  onOpenPlan: (session: StudyPlanSession) => void;
  onOpenSummary: (session: SummarySession) => void;
  onDeleteHomework: (id: string) => void;
  onDeleteExercise: (id: string) => void;
  onDeletePlan: (id: string) => void;
  onDeleteSummary: (id: string) => void;
}

type FilterKind = "todo" | "tareas" | "ejercicios" | "planes" | "resumenes";

export default function CuadernoView({
  homeworkHistory,
  exerciseHistory,
  planHistory,
  summaryHistory,
  onOpenHomework,
  onOpenExercise,
  onOpenPlan,
  onOpenSummary,
  onDeleteHomework,
  onDeleteExercise,
  onDeletePlan,
  onDeleteSummary,
}: CuadernoViewProps) {
  const [filter, setFilter] = useState<FilterKind>("todo");
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hw =
      filter === "todo" || filter === "tareas"
        ? homeworkHistory.map((h) => ({ kind: "homework" as const, date: h.createdAt, item: h }))
        : [];
    const ex =
      filter === "todo" || filter === "ejercicios"
        ? exerciseHistory.map((e) => ({ kind: "exercise" as const, date: e.createdAt, item: e }))
        : [];
    const pl =
      filter === "todo" || filter === "planes"
        ? planHistory.map((p) => ({ kind: "plan" as const, date: p.createdAt, item: p }))
        : [];
    const sm =
      filter === "todo" || filter === "resumenes"
        ? summaryHistory.map((s) => ({ kind: "summary" as const, date: s.createdAt, item: s }))
        : [];

    return [...hw, ...ex, ...pl, ...sm]
      .filter((entry) => {
        if (!q) return true;
        if (entry.kind === "homework") {
          return (
            entry.item.titulo.toLowerCase().includes(q) ||
            entry.item.materiaDetectada.toLowerCase().includes(q) ||
            entry.item.prompt.toLowerCase().includes(q)
          );
        }
        if (entry.kind === "exercise") {
          return (
            entry.item.tituloSet.toLowerCase().includes(q) ||
            entry.item.topic.toLowerCase().includes(q) ||
            entry.item.subject.toLowerCase().includes(q)
          );
        }
        if (entry.kind === "plan") {
          return (
            entry.item.titulo.toLowerCase().includes(q) ||
            entry.item.goal.toLowerCase().includes(q) ||
            entry.item.subjects.toLowerCase().includes(q)
          );
        }
        return (
          entry.item.titulo.toLowerCase().includes(q) ||
          entry.item.materia.toLowerCase().includes(q) ||
          entry.item.ideaCentral.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [filter, query, homeworkHistory, exerciseHistory, planHistory, summaryHistory]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#1E1B4B]">Tu cuaderno</h1>
        <p className="mt-0.5 text-xs text-slate-600">
          Tareas, ejercicios, planes y resúmenes guardados.
        </p>
      </div>

      {/* Search & Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por tema o materia..."
            className="w-full min-h-[44px] pl-10 pr-4 bg-white border border-violet-200 shadow-xs rounded-2xl text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
          />
        </div>

        <div
          role="group"
          aria-label="Filtrar cuaderno"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(
            [
              { id: "todo", label: "Todo" },
              { id: "tareas", label: "Tareas" },
              { id: "ejercicios", label: "Ejercicios" },
              { id: "planes", label: "Planes" },
              { id: "resumenes", label: "Resúmenes" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? "border-violet-600 bg-[#7C3AED] text-white"
                  : "border-violet-200 bg-white text-violet-900/75 hover:bg-[#F5F3FF] hover:text-[#1E1B4B]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results List */}
      <div className="bg-white border border-violet-200 shadow-xs rounded-3xl divide-y divide-violet-100">
        {items.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#1E1B4B]">No hay elementos</p>
            <p className="text-xs text-slate-600">
              {query
                ? "Prueba con otra palabra de búsqueda."
                : "Lo que resuelvas o generes con la IA quedará guardado aquí."}
            </p>
          </div>
        ) : (
          items.map((entry) => {
            if (entry.kind === "homework") {
              const h = entry.item;
              return (
                <div key={h.id} className="flex items-center justify-between gap-1 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenHomework(h)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[48px] cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1E1B4B] truncate">
                        {h.titulo}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        Tarea · {h.materiaDetectada} · {formatRelativeDate(h.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => onDeleteHomework(h.id)}
                      aria-label={`Eliminar ${h.titulo}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenHomework(h)}
                      aria-label={`Abrir ${h.titulo}`}
                      className="min-h-[40px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-[#1E1B4B] rounded-xl transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            }

            if (entry.kind === "exercise") {
              const e = entry.item;
              const score = e.results.filter((r) => r.isCorrect).length;
              return (
                <div key={e.id} className="flex items-center justify-between gap-1 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenExercise(e)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[48px] cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#D1FAE5] border border-emerald-200 text-[#065F46] flex items-center justify-center shrink-0">
                      <Dumbbell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1E1B4B] truncate">
                        {e.tituloSet}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate tabular-nums">
                        Ejercicios · {score}/{e.ejercicios.length} · {formatRelativeDate(e.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => onDeleteExercise(e.id)}
                      aria-label={`Eliminar ${e.tituloSet}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExercise(e)}
                      aria-label={`Abrir ${e.tituloSet}`}
                      className="min-h-[40px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-[#1E1B4B] rounded-xl transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            }

            if (entry.kind === "plan") {
              const p = entry.item;
              const total = p.dias.reduce((a, d) => a + d.tareas.length, 0);
              const done = p.dias.reduce((a, d) => a + d.tareas.filter((t) => t.done).length, 0);
              return (
                <div key={p.id} className="flex items-center justify-between gap-1 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenPlan(p)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[48px] cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#FFEDD5] border border-orange-200 text-[#9A3412] flex items-center justify-center shrink-0">
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1E1B4B] truncate">
                        {p.titulo}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate tabular-nums">
                        Plan · {done}/{total} · {p.days}d · {formatRelativeDate(p.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => onDeletePlan(p.id)}
                      aria-label={`Eliminar ${p.titulo}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlan(p)}
                      aria-label={`Abrir ${p.titulo}`}
                      className="min-h-[40px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-[#1E1B4B] rounded-xl transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            }

            const s = entry.item;
            return (
              <div key={s.id} className="flex items-center justify-between gap-1 px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => onOpenSummary(s)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[48px] cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] border border-sky-200 text-[#0369A1] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#1E1B4B] truncate">
                      {s.titulo}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      Resumen · {s.materia} · {formatRelativeDate(s.createdAt)}
                    </p>
                  </div>
                </button>

                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => onDeleteSummary(s.id)}
                    aria-label={`Eliminar ${s.titulo}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSummary(s)}
                    aria-label={`Abrir ${s.titulo}`}
                    className="min-h-[40px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-[#1E1B4B] rounded-xl transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
