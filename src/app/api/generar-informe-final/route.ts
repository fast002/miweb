import { NextResponse } from 'next/server'
import OpenAI from 'openai'

export const maxDuration = 120
export const dynamic = 'force-dynamic'

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || '',
  baseURL: 'https://api.deepseek.com',
  timeout: 60000,
})

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
})

async function llamarProveedorIA(prompt: string): Promise<string> {
  if (process.env.DEEPSEEK_API_KEY) {
    try {
      const res = await deepseek.chat.completions.create({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 3000,
      })
      const content = res.choices[0]?.message?.content
      if (content && content.trim()) return content
    } catch (err: any) {
      console.warn('DeepSeek falló en generar-informe-final, usando OpenAI:', err.message)
    }
  }

  if (process.env.OPENAI_API_KEY) {
    const res = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 3000,
    })
    const content = res.choices[0]?.message?.content
    if (content && content.trim()) return content
  }

  throw new Error('No se encontró ninguna API Key válida (DEEPSEEK_API_KEY o OPENAI_API_KEY).')
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      asignatura,
      subnivel,
      grado,
      paralelo,
      jornada,
      trimestre,
      anioLectivo,
      totalEstudiantes,
      promedioGeneralAula,
      estadisticasEscala,
      resumenAsistencia,
      estudiantesBajoRendimiento,
      destrezasTrabajadas,
      contextoDocente,
    } = body

    const prompt = `Actúa como Docente Tutor y Especialista Pedagógico del Ministerio de Educación de Ecuador (Acuerdo MINEDUC-2024-00031-A y enfoque DUA).
Redacta los apartados técnicos de un INFORME FINAL DE TRIMESTRE POR ASIGNATURA con redacción formal, objetiva, sintética y profesional.

DATOS DEL CURSO Y RESULTADOS REALES DEL SISTEMA:
- Año Lectivo: ${anioLectivo} | Trimestre: ${trimestre}
- Asignatura: ${asignatura}
- Subnivel / Curso: ${subnivel} — ${grado} "${paralelo}" (${jornada})
- Total de estudiantes matriculados: ${totalEstudiantes}
- Promedio general del aula en la asignatura: ${promedioGeneralAula}/10
- Distribución cualitativa: DAR (9.00-10): ${estadisticasEscala?.DAR || 0}, AAR (7.00-8.99): ${estadisticasEscala?.AAR || 0}, PA (4.01-6.99): ${estadisticasEscala?.PA || 0}, NA (<=4.00): ${estadisticasEscala?.NA || 0}
- Estadísticas de Asistencia del Trimestre: ${JSON.stringify(resumenAsistencia || {})}
- Estudiantes con promedio menor a 7.00 (notas en rojo): ${JSON.stringify(estudiantesBajoRendimiento || [])}
- Destrezas / Temas abordados indicados por el docente: ${destrezasTrabajadas || 'Destrezas imprescindibles del Currículo Priorizado correspondientes al trimestre'}
- Observaciones adicionales del docente: ${contextoDocente || 'Grupo participativo con distintos ritmos de aprendizaje'}

INSTRUCCIONES POR SECCIÓN:
1. "antecedentes": Un párrafo introductorio formal de 2 a 3 líneas seguido de 5 viñetas con guion (-) detallando las acciones pedagógicas ejecutadas (planificación microcurricular DUA/ERCA, refuerzo académico oportuno, uso de material concreto/digital, evaluaciones formativas y sumativas).
2. "asistencia_comportamiento": Un párrafo técnico de 4 a 5 líneas integrando exactamente los porcentajes y cifras de asistencia (${resumenAsistencia?.porcentajeAsistencia || 100}% de asistencia, faltas justificadas/injustificadas y atrasos) junto con la valoración de la convivencia y disciplina en el aula.
3. "analisis_bajo_rendimiento": Para cada estudiante recibido en "estudiantesBajoRendimiento" (si hay), devuelve un objeto con:
   - "nombre": nombre exacto del estudiante
   - "promedio": su nota numérica
   - "dificultad": dificultad académica puntual observada
   - "causa": posible causa pedagógica, inasistencia o falta de acompañamiento en casa
   - "plan_mejora": acciones de refuerzo pedagógico, adaptaciones DUA y compromiso con el representante legal
   Si no hay estudiantes menores a 7.00, devuelve [].
4. "conclusiones": 3 viñetas con guion (-) sintetizando el alcance de aprendizajes, el promedio general obtenido (${promedioGeneralAula}/10) y el nivel de cumplimiento trimestral.
5. "recomendaciones": 3 viñetas con guion (-) dirigidas a estudiantes, representantes legales y autoridades académicas para el siguiente trimestre.

Responde ÚNICAMENTE en JSON válido sin bloques markdown:
{
  "antecedentes": "...",
  "asistencia_comportamiento": "...",
  "analisis_bajo_rendimiento": [
    { "nombre": "...", "promedio": 6.45, "dificultad": "...", "causa": "...", "plan_mejora": "..." }
  ],
  "conclusiones": "...",
  "recomendaciones": "..."
}`

    const raw = await llamarProveedorIA(prompt)
    const parsed = JSON.parse(raw.replace(/```json/g, '').replace(/```/g, '').trim())
    return NextResponse.json(parsed)
  } catch (err: any) {
    console.error('Error en /api/generar-informe-final:', err)
    return NextResponse.json(
      { error: err.message || 'Error interno al redactar el informe final.' },
      { status: 500 }
    )
  }
}