import { NextResponse } from "next/server";
import OpenAI from "openai";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || "",
  baseURL: "https://api.deepseek.com",
  timeout: 60000,
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "",
});

async function llamarProveedorIA(prompt: string): Promise<string> {
  if (process.env.DEEPSEEK_API_KEY) {
    try {
      const res = await deepseek.chat.completions.create({
        model: "deepseek-chat",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: 2500,
      });
      const content = res.choices[0]?.message?.content;
      if (content && content.trim()) return content;
    } catch (err: any) {
      console.warn("DeepSeek falló en generar-informe, intentando OpenAI:", err.message);
    }
  }

  if (process.env.OPENAI_API_KEY) {
    const res = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.3,
      max_tokens: 2500,
    });
    const content = res.choices[0]?.message?.content;
    if (content && content.trim()) return content;
  }

  throw new Error("No se encontró ninguna API Key válida (DEEPSEEK_API_KEY o OPENAI_API_KEY) en el servidor.");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      asignatura,
      grado,
      paralelo,
      jornada,
      trimestre,
      numeroEstudiantes,
      promedioAsignatura,
      competenciasTexto,
      saberesTexto,
      porcentajeCompetencias,
      porcentajeSaberes,
      estudiantesConDificultad,
      contextoAulaDocente,
    } = body;

    const prompt = `Actúa como un Docente Tutor y Especialista Pedagógico del Ministerio de Educación de Ecuador.
Redacta los apartados técnicos de un INFORME TRIMESTRAL POR ÁREA (2.º EGB a 3.º Bachillerato) con lenguaje formal, pedagógico, objetivo y alineado al Diseño Universal para el Aprendizaje (DUA).

DATOS DEL CURSO:
- Asignatura: ${asignatura}
- Año/Curso: ${grado} "${paralelo}" (${jornada})
- Trimestre: ${trimestre}
- Número de estudiantes: ${numeroEstudiantes}
- Promedio general de la asignatura: ${promedioAsignatura}/10
- Competencias trabajadas (${porcentajeCompetencias}% logradas): ${competenciasTexto || "Según planificación microcurricular"}
- Saberes trabajados (${porcentajeSaberes}% logrados): ${saberesTexto || "Declarativos, procedimentales y actitudinales del trimestre"}
- Contexto breve indicado por el docente: ${contextoAulaDocente || "Grupo participativo con distintos ritmos de aprendizaje"}
- Estudiantes con promedio menor a 7.00 detectados en calificaciones: ${JSON.stringify(estudiantesConDificultad || [])}

INSTRUCCIONES POR SECCIÓN:
1. "dificultades_estudiantes": Para cada estudiante de la lista recibida (si hay), redacta:
   - "nombre": nombre exacto del estudiante
   - "promedio": su nota
   - "dificultad": dificultad específica observada en la asignatura
   - "causa": posible causa pedagógica o socioemocional
   - "medidas": medidas concretas adoptadas por el docente (refuerzo pedagógico individualizado, adaptaciones DUA, tutoría entre pares, comunicación con el representante)
   Si la lista está vacía, devuelve [].
2. "conclusiones": Párrafo técnico de 4 a 6 líneas sintetizando el alcance de las competencias y saberes del trimestre y el rendimiento general (${promedioAsignatura}/10).
3. "comportamental": Párrafo de 3 a 5 líneas describiendo la convivencia, participación, trabajo colaborativo y manejo de normas en el aula.
4. "recomendaciones": 3 recomendaciones concretas dirigidas a estudiantes, representantes legales y coordinación académica para el siguiente trimestre (usando viñetas con guion -).
5. "observaciones": Párrafo breve de 2 a 3 líneas sobre evidencias archivadas en portafolio, cumplimiento del plan de refuerzo y seguimiento.

Responde ÚNICAMENTE en JSON válido sin bloques markdown:
{
  "dificultades_estudiantes": [
    { "nombre": "...", "promedio": 6.2, "dificultad": "...", "causa": "...", "medidas": "..." }
  ],
  "conclusiones": "...",
  "comportamental": "...",
  "recomendaciones": "...",
  "observaciones": "..."
}`;

    const raw = await llamarProveedorIA(prompt);
    const parsed = JSON.parse(raw.replace(/```json/g, "").replace(/```/g, "").trim());
    return NextResponse.json(parsed);
  } catch (err: any) {
    console.error("Error en /api/generar-informe:", err);
    return NextResponse.json(
      { error: err.message || "Error interno al redactar el informe con IA." },
      { status: 500 }
    );
  }
}