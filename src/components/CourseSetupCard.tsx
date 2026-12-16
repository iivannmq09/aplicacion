import { Check, GraduationCap, Plus, X } from "lucide-react";
import { useState } from "react";
import { AcademicLevel, StudentCourseProfile } from "../types";
import { AVAILABLE_SUBJECTS, GRADES_BY_LEVEL } from "../utils/storage";

interface CourseSetupCardProps {
  currentAcademicYear: string;
  existingProfile: StudentCourseProfile | null;
  isNewSchoolYear: boolean;
  onSave: (profile: StudentCourseProfile) => void;
  onCancel?: () => void;
}

const LEVELS: AcademicLevel[] = ["Primaria", "Secundaria", "Bachillerato", "Universidad"];

export default function CourseSetupCard({
  currentAcademicYear,
  existingProfile,
  isNewSchoolYear,
  onSave,
  onCancel,
}: CourseSetupCardProps) {
  const initialLevel: AcademicLevel = existingProfile?.level || "Secundaria";
  const initialGrades = GRADES_BY_LEVEL[initialLevel];

  const [level, setLevel] = useState<AcademicLevel>(initialLevel);
  const [grade, setGrade] = useState<string>(
    existingProfile?.grade && initialGrades.includes(existingProfile.grade)
      ? existingProfile.grade
      : initialGrades[0]
  );
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    existingProfile?.subjects && existingProfile.subjects.length > 0
      ? existingProfile.subjects
      : ["Matemáticas", "Lengua y Literatura", "Inglés"]
  );
  const [customSubject, setCustomSubject] = useState("");
  const [error, setError] = useState<string | null>(null);

  const allSubjectChoices = Array.from(new Set([...AVAILABLE_SUBJECTS, ...selectedSubjects]));

  function handleSelectLevel(nextLevel: AcademicLevel) {
    setLevel(nextLevel);
    const grades = GRADES_BY_LEVEL[nextLevel];
    if (!grades.includes(grade)) {
      setGrade(grades[0]);
    }
  }

  function toggleSubject(subject: string) {
    setError(null);
    setSelectedSubjects((prev) =>
      prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject]
    );
  }

  function handleAddCustomSubject() {
    const clean = customSubject.trim();
    if (!clean) return;
    setError(null);
    if (!selectedSubjects.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSelectedSubjects((prev) => [...prev, clean]);
    }
    setCustomSubject("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedSubjects.length === 0) {
      setError("Selecciona al menos una asignatura para personalizar tu estudio.");
      return;
    }

    onSave({
      academicYear: currentAcademicYear,
      level,
      grade,
      subjects: selectedSubjects,
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EDE9FE] border border-violet-300 text-violet-700 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-violet-700 tabular-nums">
              Curso escolar {currentAcademicYear.replace("-", "–")}
            </p>
            <h2 className="text-lg font-bold text-[#1E1B4B] leading-snug">
              {isNewSchoolYear && existingProfile
                ? "¡Nuevo año! ¿En qué curso estás ahora?"
                : "¿En qué curso estás y qué asignaturas tienes?"}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Te preguntaremos al iniciar cada curso anual para adaptar tus tareas, ejercicios y planes.
            </p>
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-[#1E1B4B] rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Stage selector */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-[#312E81]">Etapa educativa</span>
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F3E8FF] border border-violet-200 rounded-2xl">
          {LEVELS.map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => handleSelectLevel(lv)}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                level === lv
                  ? "bg-[#7C3AED] text-white"
                  : "text-violet-900/70 hover:text-violet-950"
              }`}
            >
              {lv}
            </button>
          ))}
        </div>
      </div>

      {/* Specific Grade selector */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-[#312E81]">Curso concreto</span>
        <div className="flex flex-wrap gap-2">
          {GRADES_BY_LEVEL[level].map((g) => {
            const active = grade === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGrade(g)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-violet-400 bg-[#EDE9FE] text-violet-900"
                    : "border-violet-200 bg-white text-slate-700 hover:bg-[#F5F3FF]"
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subjects multi-select */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#312E81]">
            Tus asignaturas de este año
          </span>
          <span className="text-xs text-slate-600 tabular-nums">
            {selectedSubjects.length} seleccionadas
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {allSubjectChoices.map((subj) => {
            const selected = selectedSubjects.includes(subj);
            return (
              <button
                key={subj}
                type="button"
                onClick={() => toggleSubject(subj)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selected
                    ? "border-emerald-300 bg-[#D1FAE5] text-emerald-950"
                    : "border-violet-200 bg-white text-slate-700 hover:bg-[#F5F3FF]"
                }`}
              >
                {selected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                <span>{subj}</span>
              </button>
            );
          })}
        </div>

        {/* Add custom subject */}
        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={customSubject}
            onChange={(e) => setCustomSubject(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustomSubject();
              }
            }}
            placeholder="Añadir otra asignatura (ej. Latín, Música...)"
            className="flex-1 min-h-[42px] px-3.5 bg-white border border-violet-200 rounded-xl text-xs sm:text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-300 focus:border-violet-500"
          />
          <button
            type="button"
            onClick={handleAddCustomSubject}
            disabled={!customSubject.trim()}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#EDE9FE] hover:bg-[#DDD6FE] disabled:opacity-40 text-xs font-semibold text-violet-900 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-rose-700" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="sm:w-auto min-h-[46px] px-4 rounded-2xl border border-violet-200 bg-white hover:bg-[#F5F3FF] text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Más tarde
          </button>
        )}
        <button
          type="submit"
          className="flex-1 min-h-[46px] px-5 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          Guardar curso {currentAcademicYear.replace("-", "–")}
        </button>
      </div>
    </form>
  );
}
