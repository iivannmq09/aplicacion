export type AppTab =
  | "inicio"
  | "chat"
  | "ajustes"
  | "tareas"
  | "ejercicios"
  | "estudio"
  | "cuaderno"
  | "modo10";

export type EstudioSubMode = "plan" | "resumen";
export type Modo10SubMode = "nota" | "exposicion" | "flashcards";

export type AcademicLevel = "Primaria" | "Secundaria" | "Bachillerato" | "Universidad";

export interface StudentCourseProfile {
  academicYear: string;
  level: AcademicLevel;
  grade: string;
  subjects: string[];
  updatedAt: string;
}

export type HomeworkMode = "paso_a_paso" | "explicar_facil" | "revisar";

export interface HomeworkStep {
  numero: number;
  titulo: string;
  contenido: string;
  formula?: string;
}

export interface HomeworkFollowupMessage {
  role: "user" | "model";
  text: string;
}

export interface HomeworkSession {
  id: string;
  createdAt: string;
  prompt: string;
  subject: string;
  level: AcademicLevel;
  mode: HomeworkMode;
  hasImage: boolean;
  titulo: string;
  materiaDetectada: string;
  resumen: string;
  pasos: HomeworkStep[];
  respuestaFinal: string;
  consejoEstudio: string;
  followups: HomeworkFollowupMessage[];
}

export type ExerciseDifficulty = "basico" | "intermedio" | "avanzado";
export type ExerciseFormat = "multiple" | "abierta" | "mixto";

export interface ExerciseItem {
  id: string;
  tipo: "multiple" | "abierta";
  enunciado: string;
  opciones: string[];
  respuestaCorrecta: string;
  pista: string;
  explicacion: string;
}

export interface ExerciseAttemptResult {
  exerciseId: string;
  userAnswer: string;
  isCorrect: boolean;
  feedback: string;
  explanation: string;
}

export interface ExerciseSession {
  id: string;
  createdAt: string;
  topic: string;
  subject: string;
  level: AcademicLevel;
  difficulty: ExerciseDifficulty;
  tituloSet: string;
  ejercicios: ExerciseItem[];
  results: ExerciseAttemptResult[];
  completed: boolean;
}

export interface StudyPlanTask {
  id: string;
  titulo: string;
  tipo: "lectura" | "resumen" | "ejercicios" | "repaso";
  duracion: string;
  descripcion: string;
  done?: boolean;
}

export interface StudyPlanDay {
  diaNumero: number;
  enfoque: string;
  duracionTotal: string;
  tareas: StudyPlanTask[];
}

export interface StudyPlanSession {
  id: string;
  createdAt: string;
  goal: string;
  subjects: string;
  days: number;
  hoursPerDay: string;
  level: AcademicLevel;
  titulo: string;
  estrategia: string;
  dias: StudyPlanDay[];
}

export type SummaryFormat = "esquema" | "corto" | "tarjetas";

export interface SummaryKeyPoint {
  titulo: string;
  detalle: string;
}

export interface SummaryConcept {
  termino: string;
  definicion: string;
}

export interface SummaryReviewQuestion {
  pregunta: string;
  respuesta: string;
}

export interface SummarySession {
  id: string;
  createdAt: string;
  sourceText: string;
  format: SummaryFormat;
  level: AcademicLevel;
  hasImage: boolean;
  titulo: string;
  materia: string;
  ideaCentral: string;
  puntosClave: SummaryKeyPoint[];
  conceptos: SummaryConcept[];
  preguntasRepaso: SummaryReviewQuestion[];
}

export interface DailyProgress {
  dateKey: string;
  tasksSolved: number;
  exercisesCompleted: number;
  correctAnswers: number;
  streakDays: number;
  activeDates?: string[];
}

export interface ChatAttachment {
  id: string;
  name: string;
  kind: "image" | "pdf" | "text" | "audio";
  mimeType: string;
  sizeLabel: string;
  base64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: string;
  hasImage?: boolean;
  imagePreview?: string;
  isVoice?: boolean;
  attachments?: Array<{
    name: string;
    kind: "image" | "pdf" | "text" | "audio";
    sizeLabel: string;
    previewUrl?: string;
  }>;
}

export interface ChatSession {
  id: string;
  title: string;
  dateKey: string;
  startedAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type TutorStyle = "paso_a_paso" | "facil" | "directo";

export interface AppSettings {
  dailyGoal: number;
  tutorStyle: TutorStyle;
}

export interface RubricCriterion {
  nombre: string;
  nota: number;
  comentario: string;
}

export interface GradeUpgradeResult {
  id: string;
  createdAt: string;
  subject: string;
  workType: string;
  notaActual: number;
  veredicto: string;
  criterios: RubricCriterion[];
  puntosFuertes: string[];
  fallosQuitanNota: string[];
  versionDiez: string;
  toquesProfe: string[];
}

export interface PresentationBlock {
  orden: number;
  titulo: string;
  tiempo: string;
  guionHablado: string;
  apoyoVisual: string;
}

export interface PresentationQuestion {
  pregunta: string;
  respuestaCrack: string;
}

export interface PresentationPlan {
  id: string;
  createdAt: string;
  topic: string;
  subject: string;
  minutes: number;
  titulo: string;
  ganchoInicial: string;
  bloques: PresentationBlock[];
  cierreMemorable: string;
  preguntasProfe: PresentationQuestion[];
  trucoEscena: string;
}

export interface FlashcardItem {
  id: string;
  frente: string;
  reverso: string;
  truco: string;
}

export interface FlashcardDeck {
  id: string;
  createdAt: string;
  topic: string;
  subject: string;
  tituloMazo: string;
  tarjetas: FlashcardItem[];
}

