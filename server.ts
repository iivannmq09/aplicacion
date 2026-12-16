import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = "gemini-4-hydrogen";

function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function handleApiError(res: express.Response, err: unknown) {
  console.error("Gemini API error:", err);
  const message = err instanceof Error ? err.message : String(err);

  if (message.includes("MISSING_API_KEY") || message.includes("API_KEY_INVALID") || message.includes("403")) {
    return res.status(500).json({
      error: "No se pudo autenticar con el servicio de IA. Verifica la clave GEMINI_API_KEY en Settings > Secrets.",
    });
  }
  if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
    return res.status(429).json({
      error: "Se alcanzó el límite temporal de solicitudes. Espera unos segundos e inténtalo de nuevo.",
    });
  }
  return res.status(500).json({
    error: "Ocurrió un problema al procesar tu solicitud con la IA. Inténtalo de nuevo.",
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // Healthcheck
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // App URL metadata for QR code mobile launch
  app.get("/api/app-info", (_req, res) => {
    res.json({
      appUrl: process.env.APP_URL || "",
    });
  });

  // 1. Solve or explain homework (text and/or image)
  app.post("/api/homework/solve", async (req, res) => {
    try {
      const { prompt, subject, level, mode, imageBase64, imageMimeType } = req.body as {
        prompt?: string;
        subject?: string;
        level?: string;
        mode?: "paso_a_paso" | "explicar_facil" | "revisar";
        imageBase64?: string;
        imageMimeType?: string;
      };

      const cleanPrompt = (prompt ?? "").trim();
      if (!cleanPrompt && !imageBase64) {
        return res.status(400).json({
          error: "Escribe el enunciado de tu tarea o sube una foto para poder ayudarte.",
        });
      }

      const modeInstruction =
        mode === "explicar_facil"
          ? "Explica la idea principal de forma muy sencilla, con analogías cotidianas y sin tecnicismos innecesarios, antes de mostrar cómo se resuelve."
          : mode === "revisar"
          ? "El estudiante quiere que revises su procedimiento o intento. Señala qué hizo bien, dónde hay algún error si existe, y cómo corregirlo con amabilidad."
          : "Resuelve la tarea paso a paso de manera clara, pedagógica y ordenada, ayudando al estudiante a comprender cada transformación o razonamiento.";

      const systemInstruction = `Eres Tutoria, un tutor académico cercano, paciente y muy claro que habla en español natural.
Nivel del estudiante: ${level || "Secundaria"}.
Materia indicada: ${subject || "Automático"}.
Objetivo: ${modeInstruction}
Reglas:
- Si hay una imagen, léela con precisión (incluyendo fórmulas, enunciados manuscritos o impresos) antes de resolver.
- No inventes datos que no estén en el problema; si algo en la foto es ilegible, indícalo con claridad.
- Escribe fórmulas de manera limpia y legible en texto plano (ej. "x = (-b ± √(b² - 4ac)) / 2a").`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({
        text: cleanPrompt
          ? `Tarea del estudiante: ${cleanPrompt}`
          : "Analiza la imagen de esta tarea y ayúdame según las instrucciones.",
      });

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titulo: {
                type: Type.STRING,
                description: "Título corto y descriptivo de la tarea (3 a 7 palabras).",
              },
              materiaDetectada: {
                type: Type.STRING,
                description: "Materia académica principal (ej. Matemáticas, Física, Lengua, Inglés).",
              },
              resumen: {
                type: Type.STRING,
                description: "Resumen breve en 1 o 2 frases de qué trata el problema y cómo lo vamos a abordar.",
              },
              pasos: {
                type: Type.ARRAY,
                description: "Lista ordenada de pasos claros para entender y resolver la tarea.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    numero: { type: Type.INTEGER },
                    titulo: { type: Type.STRING },
                    contenido: { type: Type.STRING },
                    formula: {
                      type: Type.STRING,
                      description: "Fórmula o ejemplo corto opcional de este paso. Dejar vacío si no aplica.",
                    },
                  },
                  required: ["numero", "titulo", "contenido"],
                },
              },
              respuestaFinal: {
                type: Type.STRING,
                description: "Resultado final concreto o conclusión clara.",
              },
              consejoEstudio: {
                type: Type.STRING,
                description: "Un consejo breve y práctico para no olvidar este tema en el examen.",
              },
            },
            required: ["titulo", "materiaDetectada", "resumen", "pasos", "respuestaFinal", "consejoEstudio"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 2. Follow-up question about a solved homework
  app.post("/api/homework/followup", async (req, res) => {
    try {
      const { question, contextTitle, contextSummary, history } = req.body as {
        question?: string;
        contextTitle?: string;
        contextSummary?: string;
        history?: Array<{ role: "user" | "model"; text: string }>;
      };

      const cleanQ = (question ?? "").trim();
      if (!cleanQ) {
        return res.status(400).json({ error: "Escribe tu duda para continuar." });
      }

      const historyText = (history ?? [])
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Estudiante" : "Tutoria"}: ${m.text}`)
        .join("\n");

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Contexto de la tarea: "${contextTitle || "Tarea actual"}" — ${contextSummary || ""}
${historyText ? `\nConversación previa:\n${historyText}\n` : ""}
Nueva duda del estudiante: ${cleanQ}`,
        config: {
          systemInstruction:
            "Eres Tutoria, un tutor paciente que responde en español claro y conciso (máximo 150 palabras salvo que se requiera un cálculo detallado). Responde directamente a la duda específica del estudiante sin repetir todo desde cero.",
        },
      });

      return res.json({ reply: (response.text ?? "").trim() });
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 3. Generate interactive practice exercises
  app.post("/api/exercises/generate", async (req, res) => {
    try {
      const { topic, subject, level, difficulty, type, count } = req.body as {
        topic?: string;
        subject?: string;
        level?: string;
        difficulty?: "basico" | "intermedio" | "avanzado";
        type?: "multiple" | "abierta" | "mixto";
        count?: number;
      };

      const cleanTopic = (topic ?? "").trim();
      if (!cleanTopic) {
        return res.status(400).json({ error: "Indica el tema sobre el que quieres practicar." });
      }

      const safeCount = Math.min(Math.max(Number(count) || 5, 2), 8);
      const typeRule =
        type === "multiple"
          ? "Todos los ejercicios deben ser de tipo 'multiple' con exactamente 4 opciones distintas."
          : type === "abierta"
          ? "Todos los ejercicios deben ser de tipo 'abierta' (el estudiante escribe la respuesta) con lista de opciones vacía."
          : "Combina ejercicios de tipo 'multiple' (4 opciones) y 'abierta' (respuesta escrita).";

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Genera exactamente ${safeCount} ejercicios interactivos en español sobre: "${cleanTopic}".
Materia: ${subject || "General"}.
Nivel escolar: ${level || "Secundaria"}.
Dificultad: ${difficulty || "intermedio"}.
Formato: ${typeRule}`,
        config: {
          systemInstruction:
            "Eres un profesor experto creando baterías de ejercicios prácticos para móvil. Cada enunciado debe ser claro, conciso y resoluble sin ambigüedades. Las pistas ayudan sin regalar la respuesta.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tituloSet: {
                type: Type.STRING,
                description: "Título atractivo del set de práctica (ej. Ecuaciones Lineales · Nivel Medio).",
              },
              ejercicios: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    tipo: {
                      type: Type.STRING,
                      description: "Debe ser exactamente 'multiple' o 'abierta'.",
                    },
                    enunciado: { type: Type.STRING },
                    opciones: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "4 opciones si es 'multiple'; arreglo vacío si es 'abierta'.",
                    },
                    respuestaCorrecta: {
                      type: Type.STRING,
                      description: "Si es 'multiple', debe coincidir exactamente con una de las opciones.",
                    },
                    pista: { type: Type.STRING },
                    explicacion: { type: Type.STRING },
                  },
                  required: ["id", "tipo", "enunciado", "opciones", "respuestaCorrecta", "pista", "explicacion"],
                },
              },
            },
            required: ["tituloSet", "ejercicios"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 4. Check open-ended exercise answer with AI
  app.post("/api/exercises/check", async (req, res) => {
    try {
      const { enunciado, respuestaCorrecta, respuestaUsuario, level } = req.body as {
        enunciado?: string;
        respuestaCorrecta?: string;
        respuestaUsuario?: string;
        level?: string;
      };

      if (!respuestaUsuario?.trim()) {
        return res.status(400).json({ error: "Escribe una respuesta antes de comprobar." });
      }

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Nivel: ${level || "Secundaria"}
Enunciado del ejercicio: ${enunciado}
Respuesta esperada de referencia: ${respuestaCorrecta}
Respuesta del estudiante: ${respuestaUsuario}`,
        config: {
          systemInstruction:
            "Evalúa con justicia la respuesta del estudiante en español. Acepta equivalencias matemáticas o expresiones sinónimas válidas (por ejemplo 'x = 5' y '5', o respuestas bien explicadas con otras palabras). Da retroalimentación breve, motivadora y útil.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              esCorrecta: { type: Type.BOOLEAN },
              retroalimentacion: {
                type: Type.STRING,
                description: "Comentario breve y claro dirigido al estudiante (1-2 frases).",
              },
              explicacionBreve: {
                type: Type.STRING,
                description: "Cómo llegar a la respuesta correcta si falló o cómo reforzarla si acertó.",
              },
            },
            required: ["esCorrecta", "retroalimentacion", "explicacionBreve"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 5. Generate personalized AI study plan
  app.post("/api/study-plan/generate", async (req, res) => {
    try {
      const { goal, subjects, days, hoursPerDay, level } = req.body as {
        goal?: string;
        subjects?: string;
        days?: number;
        hoursPerDay?: string;
        level?: string;
      };

      const cleanGoal = (goal ?? "").trim();
      if (!cleanGoal) {
        return res.status(400).json({ error: "Indica tu objetivo o examen para crear el plan." });
      }

      const safeDays = Math.min(Math.max(Number(days) || 5, 2), 14);
      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Crea un plan de estudios realista y estructurado en español.
Objetivo del estudiante: ${cleanGoal}
Materias o temas incluidos: ${(subjects ?? "").trim() || "Los indicados en el objetivo"}
Días disponibles: ${safeDays} días
Tiempo diario disponible: ${hoursPerDay || "1 hora"}
Nivel académico: ${level || "Secundaria"}`,
        config: {
          systemInstruction:
            "Eres Tutoria, un planificador académico experto. Diseña planes realistas, equilibrados y accionables para móvil. Reparte carga nueva, práctica de ejercicios y repaso activo antes del final. Cada día debe tener 2 o 3 bloques concretos que sumen aproximadamente el tiempo diario indicado.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titulo: {
                type: Type.STRING,
                description: "Título claro del plan de estudios.",
              },
              estrategia: {
                type: Type.STRING,
                description: "Consejo breve en 1-2 frases sobre cómo seguir este plan.",
              },
              dias: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    diaNumero: { type: Type.INTEGER },
                    enfoque: { type: Type.STRING },
                    duracionTotal: { type: Type.STRING },
                    tareas: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          titulo: { type: Type.STRING },
                          tipo: {
                            type: Type.STRING,
                            description: "Uno de: 'lectura', 'resumen', 'ejercicios', 'repaso'.",
                          },
                          duracion: { type: Type.STRING },
                          descripcion: { type: Type.STRING },
                        },
                        required: ["id", "titulo", "tipo", "duracion", "descripcion"],
                      },
                    },
                  },
                  required: ["diaNumero", "enfoque", "duracionTotal", "tareas"],
                },
              },
            },
            required: ["titulo", "estrategia", "dias"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 6. Generate AI summary & study cards (from topic, pasted notes, or photo)
  app.post("/api/summary/generate", async (req, res) => {
    try {
      const { content, format, level, imageBase64, imageMimeType } = req.body as {
        content?: string;
        format?: "esquema" | "corto" | "tarjetas";
        level?: string;
        imageBase64?: string;
        imageMimeType?: string;
      };

      const cleanContent = (content ?? "").trim();
      if (!cleanContent && !imageBase64) {
        return res.status(400).json({
          error: "Escribe un tema, pega tus apuntes o sube una foto para resumir.",
        });
      }

      const formatGuide =
        format === "corto"
          ? "Haz un resumen muy directo y condensado (lo imprescindible en 4-5 puntos clave y definiciones breves)."
          : format === "tarjetas"
          ? "Prioriza conceptos claros tipo ficha de estudio y preguntas de autoevaluación muy útiles para memorizar."
          : "Organiza un esquema claro y jerárquico con puntos clave bien desarrollados, conceptos esenciales y preguntas de repaso.";

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({
        text: cleanContent
          ? `Resume y estructura el siguiente contenido o tema para estudiar:\n${cleanContent}`
          : "Lee el texto o apuntes de la imagen y crea un resumen claro y completo para estudiar.",
      });

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: { parts },
        config: {
          systemInstruction: `Eres Tutoria, un tutor académico experto en técnicas de estudio. Nivel del estudiante: ${
            level || "Secundaria"
          }. ${formatGuide} Responde siempre en español claro y natural.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titulo: { type: Type.STRING },
              materia: { type: Type.STRING },
              ideaCentral: {
                type: Type.STRING,
                description: "Síntesis del tema completo en 1 o 2 frases claras.",
              },
              puntosClave: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    titulo: { type: Type.STRING },
                    detalle: { type: Type.STRING },
                  },
                  required: ["titulo", "detalle"],
                },
              },
              conceptos: {
                type: Type.ARRAY,
                description: "De 3 a 6 términos o fórmulas clave con su explicación breve.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    termino: { type: Type.STRING },
                    definicion: { type: Type.STRING },
                  },
                  required: ["termino", "definicion"],
                },
              },
              preguntasRepaso: {
                type: Type.ARRAY,
                description: "De 2 a 4 preguntas cortas de autoevaluación con su respuesta.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pregunta: { type: Type.STRING },
                    respuesta: { type: Type.STRING },
                  },
                  required: ["pregunta", "respuesta"],
                },
              },
            },
            required: ["titulo", "materia", "ideaCentral", "puntosClave", "conceptos", "preguntasRepaso"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 7. General conversational AI tutor chat (text, history, photos, PDFs, files, audio)
  app.post("/api/chat", async (req, res) => {
    try {
      const {
        message,
        history,
        courseLabel,
        subjects,
        tutorStyle,
        imageBase64,
        imageMimeType,
        attachments,
      } = req.body as {
        message?: string;
        history?: Array<{ role: "user" | "model"; text: string }>;
        courseLabel?: string;
        subjects?: string[];
        tutorStyle?: "paso_a_paso" | "facil" | "directo";
        imageBase64?: string;
        imageMimeType?: string;
        attachments?: Array<{
          name: string;
          kind: "image" | "pdf" | "text" | "audio";
          mimeType: string;
          base64?: string;
          textContent?: string;
        }>;
      };

      const cleanMsg = (message ?? "").trim();
      const hasLegacyImage = Boolean(imageBase64 && imageMimeType);
      const safeAttachments = Array.isArray(attachments) ? attachments.slice(0, 5) : [];

      if (!cleanMsg && !hasLegacyImage && safeAttachments.length === 0) {
        return res.status(400).json({
          error: "Escribe un mensaje, habla o adjunta una foto o documento para continuar.",
        });
      }

      const styleInstruction =
        tutorStyle === "facil"
          ? "Explica con palabras muy sencillas, ejemplos cotidianos y tono cercano."
          : tutorStyle === "directo"
          ? "Sé conciso, ve directo al grano en pocos pasos o viñetas claras, ideal para leer rápido en móvil."
          : "Explica paso a paso con claridad pedagógica para que el estudiante entienda el porqué de cada paso.";

      const subjectsText =
        Array.isArray(subjects) && subjects.length > 0 ? subjects.join(", ") : "Todas las materias escolares";

      const historyText = (history ?? [])
        .slice(-10)
        .map((m) => `${m.role === "user" ? "Estudiante" : "Tutoria"}: ${m.text}`)
        .join("\n");

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (hasLegacyImage && imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }

      const textFileBlocks: string[] = [];
      for (const att of safeAttachments) {
        if ((att.kind === "image" || att.kind === "pdf" || att.kind === "audio") && att.base64) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64,
            },
          });
        } else if (att.kind === "text" && att.textContent) {
          textFileBlocks.push(`--- Archivo adjunto: ${att.name} ---\n${att.textContent.slice(0, 45000)}`);
        }
      }

      const defaultPrompt =
        safeAttachments.length > 0
          ? `Analiza ${safeAttachments.length === 1 ? "el archivo adjunto" : "los archivos adjuntos"} y explícame o ayúdame con su contenido.`
          : "Ayúdame con esta foto por favor.";

      const userTurnText = [
        historyText ? `Historial reciente de la conversación:\n${historyText}` : "",
        textFileBlocks.length > 0 ? textFileBlocks.join("\n\n") : "",
        `Mensaje del estudiante: ${cleanMsg || defaultPrompt}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      parts.push({ text: userTurnText });

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: { parts },
        config: {
          systemInstruction: `Eres Tutoria, un tutor escolar con IA diseñado para móvil que ayuda a hacer deberes, practicar ejercicios, preparar exámenes, analizar PDFs/documentos/archivos de código, resumir apuntes y resolver dudas.
Curso del estudiante: ${courseLabel || "Secundaria"}.
Asignaturas del estudiante: ${subjectsText}.
Estilo preferido: ${styleInstruction}
Reglas:
- Responde siempre en español natural y bien estructurado para pantalla de móvil (párrafos cortos, listas claras cuando ayuden, fórmulas legibles en texto plano).
- Si hay imágenes, PDFs, audios o archivos de texto/código adjuntos, léelos y analízalos con precisión antes de responder.
- Si el estudiante pide ejercicios, correcciones o un resumen rápido en el chat, dáselo directamente de forma práctica.`,
        },
      });

      const reply = (response.text ?? "").trim();
      if (!reply) {
        return res.status(500).json({ error: "La IA no devolvió respuesta. Inténtalo otra vez." });
      }
      return res.json({ reply });
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 8. Transcribe voice recording for chat
  app.post("/api/chat/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64) {
        return res.status(400).json({ error: "No se recibió audio para transcribir." });
      }

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/webm",
                data: audioBase64,
              },
            },
            {
              text: "Transcribe exactamente lo que dice el estudiante en español. Devuelve solo la transcripción limpia, sin comillas ni comentarios adicionales.",
            },
          ],
        },
      });

      const transcript = (response.text ?? "").trim();
      if (!transcript) {
        return res.status(422).json({ error: "No se escuchó voz clara. Intenta hablar un poco más cerca." });
      }
      return res.json({ transcript });
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 9. Text-to-Speech playback for Tutoria chat replies
  app.post("/api/chat/tts", async (req, res) => {
    try {
      const { text } = req.body as { text?: string };
      const cleanText = (text ?? "").trim().slice(0, 1800);
      if (!cleanText) {
        return res.status(400).json({ error: "No hay texto para leer en voz alta." });
      }

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: "Tutor cercano, claro y amable hablando en español",
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
            },
          },
        },
      });

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        return res.status(500).json({ error: "No se pudo generar el audio de voz." });
      }

      return res.json({ audioBase64, mimeType: "audio/wav" });
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 10. Modo 10: Grade student work (0-10 rubric) and generate a 10/10 upgrade
  app.post("/api/profe/grade", async (req, res) => {
    try {
      const { content, subject, workType, courseLabel, imageBase64, imageMimeType } = req.body as {
        content?: string;
        subject?: string;
        workType?: string;
        courseLabel?: string;
        imageBase64?: string;
        imageMimeType?: string;
      };

      const cleanContent = (content ?? "").trim();
      if (!cleanContent && !imageBase64) {
        return res.status(400).json({
          error: "Pega tu trabajo, redacción o sube una foto para evaluarlo.",
        });
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({
        text: cleanContent
          ? `Trabajo del estudiante (${workType || "Trabajo / Redacción"}):\n${cleanContent}`
          : `Lee con precisión el trabajo de la imagen (${workType || "Trabajo / Redacción"}) y evalúalo.`,
      });

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: { parts },
        config: {
          systemInstruction: `Eres un profesor exigente pero cercano que corrige trabajos en español para ayudar al estudiante a sacar un 10 sobre 10.
Curso del estudiante: ${courseLabel || "Secundaria"}.
Asignatura: ${subject || "General"}.
Tipo de entrega: ${workType || "Trabajo escrito / Redacción"}.
Evalúa con rigor y realismo (sin regalar el 10 si faltan datos, estructura o vocabulario) y luego genera una versión mejorada digna de matrícula de honor manteniendo la voz y nivel del estudiante para que pueda defenderla en clase.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              notaActual: {
                type: Type.NUMBER,
                description: "Nota realista de 0 a 10 con un decimal (ej. 6.8).",
              },
              veredicto: {
                type: Type.STRING,
                description: "Frase corta resumiendo qué pensaría el profesor ahora mismo.",
              },
              criterios: {
                type: Type.ARRAY,
                description: "Exactamente 4 criterios de rúbrica (ej. Contenido y rigor, Estructura, Vocabulario y estilo, Ortografía y presentación).",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    nombre: { type: Type.STRING },
                    nota: { type: Type.NUMBER },
                    comentario: { type: Type.STRING },
                  },
                  required: ["nombre", "nota", "comentario"],
                },
              },
              puntosFuertes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "De 2 a 3 cosas que ya están bien hechas.",
              },
              fallosQuitanNota: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "De 2 a 4 fallos concretos que harían que el profesor baje la nota.",
              },
              versionDiez: {
                type: Type.STRING,
                description: "Versión completa mejorada al nivel 10/10, bien redactada y estructurada.",
              },
              toquesProfe: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 detalles, conectores cultos, citas o datos clave que impresionan al maestro.",
              },
            },
            required: [
              "notaActual",
              "veredicto",
              "criterios",
              "puntosFuertes",
              "fallosQuitanNota",
              "versionDiez",
              "toquesProfe",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 11. Modo 10: Oral presentation script + hard teacher Q&A defense
  app.post("/api/profe/presentation", async (req, res) => {
    try {
      const { topic, subject, minutes, style, courseLabel } = req.body as {
        topic?: string;
        subject?: string;
        minutes?: number;
        style?: "dinamico" | "riguroso" | "creativo";
        courseLabel?: string;
      };

      const cleanTopic = (topic ?? "").trim();
      if (!cleanTopic) {
        return res.status(400).json({ error: "Escribe el tema de tu exposición para prepararla." });
      }

      const safeMinutes = Math.min(Math.max(Number(minutes) || 5, 2), 15);
      const styleGuide =
        style === "riguroso"
          ? "Tono académico, preciso, con vocabulario técnico adaptado al curso y citas o datos exactos."
          : style === "creativo"
          ? "Enfoque memorable con storytelling, analogías visuales y participación breve de la clase."
          : "Tono claro, seguro y natural que engancha desde el primer segundo sin sonar memorizado.";

      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Prepara una exposición oral de sobresaliente (10/10) en español.
Tema: "${cleanTopic}"
Asignatura: ${subject || "General"}
Curso: ${courseLabel || "Secundaria"}
Duración objetivo: ${safeMinutes} minutos
Estilo: ${styleGuide}`,
        config: {
          systemInstruction:
            "Eres un coach de oratoria escolar experto en ayudar a estudiantes a sacar un 10 en exposiciones orales. Diseña un guion práctico con gancho inicial impactante, tiempos realistas, indicaciones de qué poner en la pizarra o diapositiva, y las preguntas difíciles que suele hacer el profesor con respuestas brillantes.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titulo: { type: Type.STRING },
              ganchoInicial: {
                type: Type.STRING,
                description: "Los primeros 15 segundos exactos para captar toda la atención del profesor y la clase.",
              },
              bloques: {
                type: Type.ARRAY,
                description: "De 3 a 5 bloques ordenados cronológicamente.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    orden: { type: Type.INTEGER },
                    titulo: { type: Type.STRING },
                    tiempo: { type: Type.STRING },
                    guionHablado: {
                      type: Type.STRING,
                      description: "Qué decir exactamente con lenguaje natural y seguro.",
                    },
                    apoyoVisual: {
                      type: Type.STRING,
                      description: "Qué mostrar en la diapositiva, cartulina o pizarra durante este bloque.",
                    },
                  },
                  required: ["orden", "titulo", "tiempo", "guionHablado", "apoyoVisual"],
                },
              },
              cierreMemorable: {
                type: Type.STRING,
                description: "Frase final potente para cerrar la exposición dejando huella.",
              },
              preguntasProfe: {
                type: Type.ARRAY,
                description: "De 3 a 4 preguntas difíciles que puede hacer el maestro y cómo responder para sacar un 10.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pregunta: { type: Type.STRING },
                    respuestaCrack: { type: Type.STRING },
                  },
                  required: ["pregunta", "respuestaCrack"],
                },
              },
              trucoEscena: {
                type: Type.STRING,
                description: "Consejo concreto de postura, voz o ritmo para esta exposición.",
              },
            },
            required: ["titulo", "ganchoInicial", "bloques", "cierreMemorable", "preguntasProfe", "trucoEscena"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // 12. Modo 10: Interactive 3D Flashcards generator
  app.post("/api/profe/flashcards", async (req, res) => {
    try {
      const { topic, subject, count, courseLabel } = req.body as {
        topic?: string;
        subject?: string;
        count?: number;
        courseLabel?: string;
      };

      const cleanTopic = (topic ?? "").trim();
      if (!cleanTopic) {
        return res.status(400).json({ error: "Escribe el tema o pega apuntes para crear las tarjetas." });
      }

      const safeCount = Math.min(Math.max(Number(count) || 6, 4), 10);
      const ai = getAIClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Genera exactamente ${safeCount} tarjetas de estudio (flashcards) en español sobre:
"${cleanTopic}"
Asignatura: ${subject || "General"}
Curso: ${courseLabel || "Secundaria"}`,
        config: {
          systemInstruction:
            "Crea tarjetas de memoria rápida de alta calidad para sacar un 10 en exámenes orales o tipo test. En el anverso pon una pregunta directa o concepto clave; en el reverso pon la respuesta precisa, clara y fácil de recordar, más un truco mnemotécnico corto cuando ayude.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tituloMazo: { type: Type.STRING },
              tarjetas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    frente: { type: Type.STRING },
                    reverso: { type: Type.STRING },
                    truco: { type: Type.STRING },
                  },
                  required: ["id", "frente", "reverso", "truco"],
                },
              },
            },
            required: ["tituloMazo", "tarjetas"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  const distPath = path.resolve(__dirname, "dist");
  if (process.env.NODE_ENV === "production" && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Tutoria server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
