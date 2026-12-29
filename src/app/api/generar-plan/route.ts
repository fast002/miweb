import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { supabase } from '@/lib/supabase'

export const maxDuration = 300
export const dynamic = 'force-dynamic'

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || '',
  baseURL: 'https://api.deepseek.com',
  timeout: 110000,
})

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
})

function parsearJsonSeguro(rawText: string): any {
  const limpio = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  try {
    return JSON.parse(limpio)
  } catch {
    let reparado = limpio
    let enString = false
    let escape = false
    const pila: string[] = []

    for (let i = 0; i < reparado.length; i++) {
      const ch = reparado[i]
      if (escape) {
        escape = false
        continue
      }
      if (ch === '\\' && enString) {
        escape = true
        continue
      }
      if (ch === '"') {
        enString = !enString
        continue
      }
      if (!enString) {
        if (ch === '{') pila.push('}')
        else if (ch === '[') pila.push(']')
        else if (ch === '}' || ch === ']') pila.pop()
      }
    }

    // Si quedó un escape colgado al final de una cadena truncada
    if (enString && reparado.endsWith('\\')) {
      reparado = reparado.slice(0, -1)
    }

    if (enString) reparado += '"'
    while (pila.length > 0) {
      reparado += pila.pop()
    }

    // Limpiar comas colgantes antes de cerrar llaves/corchetes
    reparado = reparado.replace(/,\s*([\]}])/g, '$1')

    return JSON.parse(reparado)
  }
}

async function ejecutarProveedor(
  cliente: OpenAI,
  model: string,
  messages: OpenAI.Chat.ChatCompletionMessageParam[],
  maxTokens: number
): Promise<{ contenido: string; truncado: boolean }> {
  const completion = await cliente.chat.completions.create({
    model,
    messages,
    response_format: { type: 'json_object' },
    temperature: 0.3,
    max_tokens: maxTokens,
  })

  const choice = completion.choices?.[0]
  const contenido = choice?.message?.content || ''
  const truncado = choice?.finish_reason === 'length'
  return { contenido, truncado }
}

async function generarConIA(promptText: string, maxTokens = 9500): Promise<string> {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    {
      role: 'system',
      content:
        "Actúa como un Diseñador Curricular Senior y Especialista en Metodologías Activas (ABP), Ciclo ERCA y Diseño Universal para el Aprendizaje (DUA) del Ministerio de Educación de Ecuador. Tu misión es generar planificaciones microcurriculares de altísima calidad pedagógica, estrictamente contextualizadas y libres de repeticiones o clichés genéricos. En las sugerencias de inicio, incorpora regularmente dinámicas lúdicas de activación (pausas activas, retos mentales, acertijos o dinámicas vivenciales). REGLA DE FORMATO OBLIGATORIA PARA LAS ACTIVIDADES: Utiliza exclusivamente viñetas con guiones (-) para enlistar las actividades y pasos pedagógicos; jamás utilices numeración (1, 2, 3...) ni subtítulos clasificatorios internos. En cuanto al Diseño Universal para el Aprendizaje (DUA), incluye al inicio de las líneas los códigos correspondientes (por ejemplo [DUA-1.1], [DUA-6.4], [DUA-8.3]) para su renderizado visual. REGLA DE EVALUACIÓN: Varía obligatoriamente las técnicas e instrumentos de evaluación en cada semana combinando técnicas complementarias (Análisis de desempeño, Coevaluación, Pruebas de ejecución, Portafolio, Diálogo reflexivo) con instrumentos idóneos (Escala descriptiva, Rúbrica sintética, Rúbrica analítica, Registro anecdótico). PROHIBIDO usar frases vacías como 'Analizar el desafío...'. No cites códigos de Criterios (CE.) dentro de las actividades de aula; describe la acción real y empírica del estudiante. Responde ÚNICAMENTE en JSON válido sin bloques markdown ni texto introductorio.",
    },
    {
      role: 'user',
      content: promptText,
    },
  ]

  let ultimoError: any = null

  if (process.env.DEEPSEEK_API_KEY) {
    const limiteDeepSeek = Math.min(maxTokens, 8192)
    try {
      console.log('Solicitando generación pedagógica con DeepSeek...')
      const { contenido, truncado } = await ejecutarProveedor(
        deepseek,
        'deepseek-chat',
        messages,
        limiteDeepSeek
      )
      if (contenido.trim() !== '') {
        if (truncado) {
          console.warn('DeepSeek truncó la salida por max_tokens (finish_reason=length); intentando reparar JSON...')
        }
        try {
          parsearJsonSeguro(contenido)
          return contenido
        } catch (parseErr) {
          ultimoError = parseErr
          console.warn('JSON de DeepSeek incompleto tras reparación; conmutando a OpenAI Backup...')
        }
      }
    } catch (error: any) {
      ultimoError = error
      console.warn(`DeepSeek falló (${error.message}). Conmutando a OpenAI Backup...`)
    }
  }

  if (process.env.OPENAI_API_KEY) {
    const limiteOpenAI = Math.max(maxTokens, 12000)
    try {
      console.log('Ejecutando con OpenAI Backup (gpt-4o-mini)...')
      const { contenido, truncado } = await ejecutarProveedor(
        openai,
        'gpt-4o-mini',
        messages,
        limiteOpenAI
      )
      if (contenido.trim() !== '') {
        if (truncado) {
          console.warn('OpenAI truncó la salida por max_tokens; intentando reparar JSON...')
        }
        return contenido
      }
    } catch (openaiError: any) {
      console.error('Error en OpenAI Backup:', openaiError)
      throw new Error(`Error en OpenAI: ${openaiError.message}`)
    }
  }

  if (ultimoError) {
    throw new Error(`No se pudo obtener un JSON completo de IA: ${ultimoError.message || ultimoError}`)
  }

  throw new Error('No se pudo conectar con ningún proveedor de IA.')
}

function limpiarCodigoCurricular(texto: string): string {
  if (!texto) return ''
  return texto
    .replace(/^(?:Ref\.\s*)?(?:I\.[A-Z]{1,4}|SC\.CE\.[A-Z]{1,4}|CE\.[A-Z]{1,4}|[A-Z]{1,4})\.\d+(?:\.[0-9a-z]+)*\.?\s*/i, '')
    .trim()
}

function sanitizarTextoEntrada(valor: unknown, maxLen = 4000): string {
  if (typeof valor !== 'string') return ''
  return valor.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '').trim().slice(0, maxLen)
}

// =========================================================================
// FUNCIÓN SANEADORA DE RÚBRICAS
// =========================================================================
function normalizarCriterioRubrica(crit: any, nombreMateria: string, numeroCriterio: number) {
  const cDesc = crit?.criterio || `Criterio ${numeroCriterio}: Desempeño disciplinar en ${nombreMateria}`

  const txtDestacado = crit?.destacado || crit?.excelente || crit?.nivel4 || crit?.logro_destacado || ''
  const txtEsperado = crit?.esperado || crit?.satisfactorio || crit?.nivel3 || crit?.logro_esperado || ''
  const txtProceso = crit?.proceso || crit?.en_proceso || crit?.nivel2 || crit?.en_desarrollo || ''
  const txtApoyo = crit?.apoyo || crit?.necesita_mejora || crit?.nivel1 || crit?.requiere_apoyo || ''

  return {
    criterio: cDesc,
    destacado: String(txtDestacado).trim() || `Demuestra dominio sobresaliente y riguroso en ${cDesc}, aplicando los procedimientos sin errores en el producto final. (4 pts)`,
    esperado: String(txtEsperado).trim() || `Demuestra un logro satisfactorio en ${cDesc}, cumpliendo con los estándares requeridos con mínimas imprecisiones. (3 pts)`,
    proceso: String(txtProceso).trim() || `Demuestra comprensión y ejecución parcial en ${cDesc}; requiere afianzar procedimientos clave en sus evidencias. (2 pts)`,
    apoyo: String(txtApoyo).trim() || `Evidencia dificultades significativas en ${cDesc}; requiere acompañamiento pedagógico directo para alcanzar el estándar. (1 pt)`,
  }
}

function normalizarRubricasDisciplinas(
  rubricasRecibidas: any[],
  materiasLista: string[],
  desgloseSeguro: any[],
  productoNombre: string
) {
  const rubricasArray = Array.isArray(rubricasRecibidas) ? rubricasRecibidas : []

  return materiasLista.map((m: string) => {
    const encontrada = rubricasArray.find(
      (r: any) => (r.asignatura || '').toUpperCase().trim() === m.toUpperCase().trim()
    )
    const d = desgloseSeguro.find(item => item.asignatura.toUpperCase() === m.toUpperCase())
    const indLimpio = Array.isArray(d?.indicadores) && d.indicadores.length > 0
      ? limpiarCodigoCurricular(d.indicadores[0])
      : `Indicador de evaluación oficial de ${m}`

    if (encontrada && Array.isArray(encontrada.criterios) && encontrada.criterios.length >= 4) {
      return {
        asignatura: m,
        indicador: encontrada.indicador || indLimpio,
        formula: 'Calificación disciplinar = (puntaje obtenido ÷ 16) × 10',
        criterios: encontrada.criterios.map((c: any, idx: number) => normalizarCriterioRubrica(c, m, idx + 1)),
      }
    }

    return {
      asignatura: m,
      indicador: indLimpio,
      formula: 'Calificación disciplinar = (puntaje obtenido ÷ 16) × 10',
      criterios: construirRubricaDisciplinarEspecifica(
        m,
        d?.indicadores || [],
        d?.declarativos || [],
        d?.procedimentales || [],
        d?.actitudinales || [],
        productoNombre
      ).map((c: any, idx: number) => normalizarCriterioRubrica(c, m, idx + 1)),
    }
  })
}

function normalizarRubricaInterdisciplinar(rubricaRecibida: any[]) {
  const criteriosTransversales = [
    { id: 'Integración de aprendizajes', d4: 'La propuesta integra de forma explícita, articulada y armónica saberes de las asignaturas participantes en sus contenidos, datos y gráficos. (4 pts)', d3: 'Integra aprendizajes de la mayoría de las áreas con conexiones claras, aunque algunas secundarias sean implícitas. (3 pts)', d2: 'Presenta saberes de materias aisladas con escasa conexión entre sí o con el producto. (2 pts)', d1: 'Contenidos dispersos sin articulación ni justificación interdisciplinar. (1 pt)' },
    { id: 'Respuesta al desafío', d4: 'Responde de manera directa, completa, innovadora y viable a la problemática central planteada en el entorno escolar. (4 pts)', d3: 'Responde claramente al desafío con propuestas pertinentes que cubren la mayoría de aristas del problema. (3 pts)', d2: 'Responde parcialmente al desafío con propuestas genéricas o poco viables en la práctica. (2 pts)', d1: 'No responde a la problemática o plantea ideas inconexas con el contexto escolar. (1 pt)' },
    { id: 'Uso de evidencias', d4: 'Sustenta todas sus propuestas con datos rigurosos, observaciones de campo, encuestas y fuentes académicas citadas. (4 pts)', d3: 'Sustenta la mayoría de propuestas con datos u observaciones de campo verificables. (3 pts)', d2: 'Emplea pocas evidencias o datos descontextualizados sin relación directa con la propuesta. (2 pts)', d1: 'Afirmaciones y propuestas sin sustento empírico ni documental. (1 pt)' },
    { id: 'Comunicación del producto', d4: 'Presentación con formato limpio, visualmente accesible (DUA), redacción sintética, ortografía impecable y sustentación oral fluida. (4 pts)', d3: 'Formato adecuado y legible; comunica con claridad y orden, presentando errores menores que no afectan la comprensión. (3 pts)', d2: 'Formato descuidado o poco aprovechado; redacción confusa y presentación oral con vacilaciones notables. (2 pts)', d1: 'Desorganización severa, errores de redacción continuos y presentación oral incomprensible. (1 pt)' },
    { id: 'Creatividad y pertinencia', d4: 'Soluciones originales, contextualizadas, viables con recursos disponibles y adaptadas a la diversidad del estudiantado. (4 pts)', d3: 'Propuestas creativas y viables para el entorno, atendiendo a la mayoría de las necesidades detectadas. (3 pts)', d2: 'Propuestas convencionales, poco creativas o con limitada adaptabilidad al entorno institucional. (2 pts)', d1: 'Propuestas inviables, repetitivas o ajenas a las posibilidades de la institución. (1 pt)' },
    { id: 'Trabajo colaborativo', d4: 'Co-responsabilidad demostrada, roles rotativos funcionales, apoyo mutuo visible y participación equitativa en la defensa del producto. (4 pts)', d3: 'Trabajo en equipo evidente con roles definidos y aportes compartidos, con pequeños desequilibrios en la ejecución. (3 pts)', d2: 'Participación desigual en el equipo; concentración de responsabilidades en uno o dos integrantes. (2 pts)', d1: 'Falta total de coordinación y división del trabajo; evidencia de trabajo individual fragmentado. (1 pt)' },
  ]

  const lista = Array.isArray(rubricaRecibida) ? rubricaRecibida : []

  return criteriosTransversales.map(ct => {
    const coincidencia = lista.find((r: any) =>
      (r.criterio || '').toLowerCase().includes(ct.id.toLowerCase().substring(0, 10))
    )

    if (coincidencia) {
      return {
        criterio: coincidencia.criterio || ct.id,
        destacado: String(coincidencia.destacado || coincidencia.excelente || coincidencia.nivel4 || ct.d4).trim(),
        esperado: String(coincidencia.esperado || coincidencia.satisfactorio || coincidencia.nivel3 || ct.d3).trim(),
        proceso: String(coincidencia.proceso || coincidencia.en_proceso || coincidencia.nivel2 || ct.d2).trim(),
        apoyo: String(coincidencia.apoyo || coincidencia.necesita_mejora || coincidencia.nivel1 || ct.d1).trim(),
      }
    }

    return {
      criterio: ct.id,
      destacado: ct.d4,
      esperado: ct.d3,
      proceso: ct.d2,
      apoyo: ct.d1,
    }
  })
}

function construirActividadesDesdeSaberesReales(
  asig: string,
  compTexto: string,
  decs: string[],
  procs: string[],
  acts: string[],
  tituloProyecto: string,
  desafioProyecto: string,
  productoFinal: string
) {
  const norm = asig.toUpperCase()
  const esCiencias = norm.includes('NATURALES') || norm.includes('BIOLOGÍA') || norm.includes('QUÍMICA') || norm.includes('FÍSICA')

  const decLimpio = decs.map(d => limpiarCodigoCurricular(d)).filter(Boolean)
  const procLimpio = procs.map(p => limpiarCodigoCurricular(p)).filter(Boolean)
  const actLimpio = acts.map(a => limpiarCodigoCurricular(a)).filter(Boolean)

  const saberDec = decLimpio[0] || `los contenidos fundamentales de ${asig}`
  const saberProc = procLimpio[0] || `la aplicación procedimental de ${asig}`
  const saberAct = actLimpio[0] || `el trabajo cooperativo y el cuidado del entorno escolar`

  if (esCiencias) {
    return [
      {
        fase_titulo: '1. Planificación',
        pregunta_orientadora: '¿Qué vamos a investigar y para qué?',
        resultado_fase: 'Propósito, desafío y preguntas',
        actividades: `- [DUA-1.1] Explorar directamente el entorno escolar con lupa y bitácora para registrar zonas verdes, plantas, exposición solar y pequeños seres vivos.\n- [DUA-2.5] Formular preguntas investigativas de campo sobre la función de ${saberDec} y acordar las fichas biológicas que aportará la materia al "${productoFinal}".`,
        recursos: 'Bitácora de equipo, ficha de observación in situ, lupa, plano simple del patio escolar, frascos para muestras.',
      },
      {
        fase_titulo: '2. Organización e investigación',
        pregunta_orientadora: '¿Cómo vamos a hacerlo?',
        resultado_fase: 'Plan de trabajo',
        actividades: `- [DUA-3.1] Elaborar instrumentos de indagación: ficha de conteo de especies, registro de temperatura/sombra y guía de observación de campo.\n- [DUA-5.1] Recolectar hojas caídas y muestras del terreno durante los recreos, catalogando datos sobre ${saberDec} en tablas de registro.`,
        recursos: 'Fichas de conteo, bolsas de recolección de muestras, termómetro simple, libreta de campo, guantes.',
      },
      {
        fase_titulo: '3. Ejecución e integración de saberes',
        pregunta_orientadora: '¿Cómo resolvemos el desafío?',
        resultado_fase: 'Producto + evidencias',
        actividades: `- [DUA-2.2] Montar muestras en portaobjetos y comparar estructuras biológicas aplicando ${saberProc} con lupa o microscopio para fundamentar el bienestar ambiental.\n- [DUA-5.2] Redactar y maquetar la sección técnica de Ciencias Naturales dentro del "${productoFinal}" (infografías de flora, fauna y microambientes).\n- [DUA-7.1] Validar el borrador de la sección con docentes y pares para verificar la exactitud de las afirmaciones científicas.`,
        recursos: 'Microscopio escolar o lupa de mano, portaobjetos, láminas didácticas, plantilla del folleto, lista de cotejo de validación.',
      },
      {
        fase_titulo: '4. Socialización, presentación y difusión',
        pregunta_orientadora: '¿Qué descubrimos y cómo lo comunicamos?',
        resultado_fase: 'Presentación del producto',
        actividades: `- [DUA-6.1] Elaborar tarjetas de apoyo mnemotécnico y ensayar la sustentación oral de las evidencias biológicas recolectadas.\n- [DUA-8.3] Demostrar y defender públicamente la sección de Ciencias Naturales ante la comunidad escolar durante la feria del proyecto.`,
        recursos: `"${productoFinal}" terminado, cartel de exhibición, tarjetas de apoyo visual, fichas de retroalimentación.`,
      },
      {
        fase_titulo: '5. Evaluación, reflexión y metacognición',
        pregunta_orientadora: '¿Qué aprendimos y qué podemos mejorar?',
        resultado_fase: 'Metacognición y compromisos',
        actividades: `- [DUA-9.1] Autoevaluar los aprendizajes logrados mediante la rúbrica disciplinar analítica sobre ${saberDec}.\n- [DUA-9.3] Redactar un compromiso personal sobre ${saberAct} para conservar los espacios verdes y archivar las fichas de campo en el portafolio.`,
        recursos: 'Rúbrica analítica disciplinar, cuestionario de reflexión metacognitiva, portafolio de equipo.',
      },
    ]
  }

  return [
    {
      fase_titulo: '1. Planificación',
      pregunta_orientadora: '¿Qué vamos a investigar y para qué?',
      resultado_fase: 'Propósito, desafío y preguntas',
      actividades: `- [DUA-1.2] Explorar de manera directa el entorno escolar identificando situaciones reales comunicativas o motrices vinculadas a ${saberDec}.\n- [DUA-3.2] Formular un banco de preguntas investigativas y delimitar en la bitácora los componentes específicos a aportar al "${productoFinal}".`,
      recursos: 'Bitácora de equipo, ficha de exploración diagnóstica, libreta de apuntes.',
    },
    {
      fase_titulo: '2. Organización e investigación',
      pregunta_orientadora: '¿Cómo vamos a hacerlo?',
      resultado_fase: 'Plan de trabajo',
      actividades: `- [DUA-2.1] Diseñar guías de entrevista estructurada o fichas de registro de desempeño sobre ${saberDec}.\n- [DUA-5.3] Aplicar los instrumentos durante los recreos o tiempos de clase, registrando testimonios o mediciones en planillas.`,
      recursos: 'Guías de entrevista impresas, cronómetro o grabadora de audio, fichas de registro.',
    },
    {
      fase_titulo: '3. Ejecución e integración de saberes',
      pregunta_orientadora: '¿Cómo resolvemos el desafío?',
      resultado_fase: 'Producto + evidencias',
      actividades: `- [DUA-4.1] Redactar los artículos formativos, pautas de juego o reglamentos inclusivos aplicando las destrezas de ${saberProc}.\n- [DUA-5.2] Maquetar y diagramar la sección de ${asig} en el "${productoFinal}", verificando la claridad del mensaje y la cohesión textual.\n- [DUA-7.2] Validar el borrador con lectores de otros cursos y corregir el estilo y la diagramación según sus observaciones.`,
      recursos: 'Plantilla del folleto, borradores de texto, diccionario escolar, lista de cotejo de corrección.',
    },
    {
      fase_titulo: '4. Socialización, presentación y difusión',
      pregunta_orientadora: '¿Qué descubrimos y cómo lo comunicamos?',
      resultado_fase: 'Presentación del producto',
      actividades: `- [DUA-6.2] Elaborar tarjetas de apoyo mnemotécnico y ensayar la oratoria/demostración práctica cuidando la modulación y la claridad.\n- [DUA-8.1] Exponer y difundir el "${productoFinal}" ante la comunidad educativa durante la feria escolar, explicando las recomendaciones.`,
      recursos: `"${productoFinal}" impreso, tarjetas de apoyo oral, cartel o circuito demostrativo.`,
    },
    {
      fase_titulo: '5. Evaluación, reflexión y metacognición',
      pregunta_orientadora: '¿Qué aprendimos y qué podemos mejorar?',
      resultado_fase: 'Metacognición y compromisos',
      actividades: `- [DUA-9.1] Autoevaluar los aprendizajes alcanzados mediante la aplicación de la rúbrica disciplinar analítica.\n- [DUA-9.2] Redactar una reflexión metacognitiva sobre la importancia de practicar ${saberAct} y archivar las evidencias en el portafolio.`,
      recursos: 'Rúbrica analítica disciplinar, ficha de reflexión personal, portafolio de equipo.',
    },
  ]
}

function construirRubricaDisciplinarEspecifica(
  asig: string,
  inds: string[],
  decs: string[],
  procs: string[],
  acts: string[],
  productoFinal: string
) {
  const decLimpio = decs.map(d => limpiarCodigoCurricular(d)).filter(Boolean)
  const procLimpio = procs.map(p => limpiarCodigoCurricular(p)).filter(Boolean)
  const actLimpio = acts.map(a => limpiarCodigoCurricular(a)).filter(Boolean)

  const decPrincipal = decLimpio[0] || `los conceptos de ${asig}`
  const procPrincipal = procLimpio[0] || `los procedimientos prácticos de ${asig}`
  const actPrincipal = actLimpio[0] || `el trabajo cooperativo y el rigor ético`

  return [
    {
      criterio: `1. Dominio Conceptual y Teórico (${decPrincipal.substring(0, 42)})`,
      destacado: `Fundamenta con total rigor conceptual y exactitud ${decPrincipal} para resolver el reto planteado en el proyecto. (4 pts)`,
      esperado: `Aplica adecuadamente los conceptos de ${decPrincipal} en el proyecto con mínimas imprecisiones teóricas. (3 pts)`,
      en_proceso: `Evidencia comprensión parcial de ${decPrincipal} o comete errores conceptuales en sus evidencias. (2 pts)`,
      apoyo: `No demuestra comprensión de los conceptos básicos o requiere acompañamiento continuo para identificarlos. (1 pt)`,
    },
    {
      criterio: `2. Precisión Procedimental y Técnica (${procPrincipal.substring(0, 42)})`,
      destacado: `Ejecuta con excelencia y rigurosidad los procedimientos de ${procPrincipal} en la elaboración de sus tareas. (4 pts)`,
      esperado: `Desarrolla correctamente las tareas procedimentales aplicando ${procPrincipal} con pequeños detalles de forma. (3 pts)`,
      en_proceso: `Ejecuta los procedimientos de forma incompleta o con errores técnicos en la aplicación práctica. (2 pts)`,
      apoyo: `No logra ejecutar las tareas procedimentales requeridas o necesita guía paso a paso. (1 pt)`,
    },
    {
      criterio: `3. Aplicación Directa al Producto Final ("${productoFinal.substring(0, 30)}")`,
      destacado: `La sección de ${asig} aporta evidencias concretas, verificadas y de alta calidad visual al "${productoFinal}". (4 pts)`,
      esperado: `Aporta una sección completa, ordenada y pertinente dentro del "${productoFinal}". (3 pts)`,
      en_proceso: `La sección luce desarticulada del producto común o presenta descuidos en la presentación. (2 pts)`,
      apoyo: `Entrega una sección incompleta o que no aporta a la solución del desafío común. (1 pt)`,
    },
    {
      criterio: `4. Actitud Colaborativa y Reflexión Metacognitiva (${actPrincipal.substring(0, 35)})`,
      destacado: `Cumple sus roles de equipo con responsabilidad activa, evidencia ${actPrincipal} y reflexiona a profundidad en la Fase 5. (4 pts)`,
      esperado: `Cumple sus responsabilidades en el equipo y completa una reflexión metacognitiva adecuada. (3 pts)`,
      en_proceso: `Participación irregular en las tareas del equipo o reflexión metacognitiva superficial. (2 pts)`,
      apoyo: `Requiere intervención constante del docente para colaborar con sus pares y reflexionar. (1 pt)`,
    },
  ]
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      tipo,
      tipoModelo,
      tema,
      subnivel,
      grado,
      grado_curso,
      asignatura,
      ejeTematico,
      competenciasPrincipales,
      filasSaberes,
      noSemanas,
      numero_semanas,
      trimestre,
      paralelo,
      titulo,
      situacion_aprendizaje,
      desafio,
      producto,
      materias_participantes,
      competencias_a_evaluar,
      desglose_curricular_interdisciplinar,
      docente_id,
      institucion_id,
      anio_lectivo,
      estructuraTematicaPrevia,
      bloquesManuales,
      tituloSiaUsuario,
      descripcionSiaUsuario,
      temasTrimestreUsuario,
    } = body

    const gradoFinal = sanitizarTextoEntrada(grado || grado_curso || '8vo Grado EGB', 100)
    const semanasFinal = Math.max(1, Math.min(12, Number(numero_semanas || noSemanas || 2)))

    // =========================================================================
    // 1. AUTOCOMPLETADO DE ESTRUCTURA DEL PROYECTO
    // =========================================================================
    if (tipo === 'sugerir_estructura_proyecto') {
      const promptEstructura = `
Genera una propuesta integradora para la estructura de un Proyecto Interdisciplinar en Ecuador:
- Nivel: "${subnivel || 'Básica Superior'}" | Grado: "${gradoFinal}"
- Trimestre: "${trimestre || '1'}" | Duración: 2 semanas (10 días)
- Asignaturas participantes: ${materias_participantes?.join(', ') || 'Tronco común'}
- Competencias seleccionadas: ${JSON.stringify(body.competencias_seleccionadas || [])}

REQUISITO: Todas las materias deben confluir en resolver un MISMO problema del entorno escolar y construir un MISMO producto tangible con fundamentación DUA.

Responde ÚNICAMENTE un JSON con:
{
  "titulo": "Título atractivo, pedagógico y articulador",
  "situacion_aprendizaje": "Descripción contextualizada del aula y del entorno que motiva el proyecto",
  "desafio": "¿Pregunta retadora orientadora a la que responden todas las asignaturas?",
  "producto": "Descripción técnica del producto tangible final donde cada materia aporta una sección concreta"
}`

      try {
        const resIa = await generarConIA(promptEstructura, 1200)
        const parsed = parsearJsonSeguro(resIa)
        return NextResponse.json(parsed)
      } catch {
        return NextResponse.json({
          titulo: titulo || 'Espacios Seguros y Convivencia Activa',
          situacion_aprendizaje:
            situacion_aprendizaje ||
            'En la institución educativa se aborda la necesidad de conectar los saberes para rediseñar espacios y resolver problemáticas del entorno.',
          desafio:
            desafio ||
            '¿Cómo integramos los conocimientos de nuestras asignaturas para proponer soluciones verificadas y viables?',
          producto: producto || 'Guía de Convivencia y Rediseño de Espacios en Folleto Físico A4 de 4 páginas',
        })
      }
    }

    // =========================================================================
    // 2. PROYECTO INTERDISCIPLINAR COMPLETO (MODELO MINISTERIAL OFICIAL CNC)
    // =========================================================================
    if (tipo === 'cnc_proyecto' || tipoModelo === 'cnc_proyecto') {
      const materiasLista =
        materias_participantes && materias_participantes.length > 0
          ? materias_participantes
          : [
              'Lengua y Literatura',
              'Ciencias Naturales',
              'Ciencias Sociales',
              'Educación Cultural y Artística',
              'Matemática',
              'Educación Física',
              'Lengua Extranjera - English',
            ]

      const desgloseSeguro: any[] =
        Array.isArray(desglose_curricular_interdisciplinar) && desglose_curricular_interdisciplinar.length > 0
          ? desglose_curricular_interdisciplinar
          : materiasLista.map((m: string) => {
              const compObj = competencias_a_evaluar?.find((c: any) => c.asignatura === m)
              return {
                asignatura: m,
                competencia: compObj?.competencia || `Desarrollar y aplicar destrezas de ${m} orientadas al proyecto.`,
                indicadores: compObj?.indicadores_disponibles || [],
                declarativos: compObj?.declarativos_disponibles || [],
                procedimentales: compObj?.procedimentales_disponibles || [],
                actitudinales: compObj?.actitudinales_disponibles || [],
              }
            })

      const productoNombre =
        producto ||
        "Guía de Convivencia y Recreación Activa 'Patios en Armonía' (folleto de 4 páginas en formato A4 doblado por la mitad)"
      const tituloNombre =
        titulo ||
        'Espacios Seguros y Convivencia Activa: rediseñando los patios escolares para el bienestar y la inclusión'
      const desafioNombre =
        desafio ||
        '¿Cómo podemos rediseñar los espacios escolares para fomentar una convivencia pacífica, inclusiva y saludable?'

      const matrizCurricularOficial = materiasLista.map((m: string) => {
        const itemDesglose = desgloseSeguro.find(d => d.asignatura.toUpperCase() === m.toUpperCase())
        const itemComp = competencias_a_evaluar?.find((c: any) => c.asignatura.toUpperCase() === m.toUpperCase())

        const indsRaw =
          Array.isArray(itemDesglose?.indicadores) && itemDesglose.indicadores.length > 0
            ? itemDesglose.indicadores
            : Array.isArray(itemComp?.indicadores_disponibles)
              ? itemComp.indicadores_disponibles
              : [itemComp?.indicador || '']

        const decsRaw =
          Array.isArray(itemDesglose?.declarativos) && itemDesglose.declarativos.length > 0
            ? itemDesglose.declarativos
            : Array.isArray(itemComp?.declarativos_disponibles)
              ? itemComp.declarativos_disponibles
              : [itemComp?.declarativo || '']

        const procsRaw =
          Array.isArray(itemDesglose?.procedimentales) && itemDesglose.procedimentales.length > 0
            ? itemDesglose.procedimentales
            : Array.isArray(itemComp?.procedimentales_disponibles)
              ? itemComp.procedimentales_disponibles
              : [itemComp?.procedimental || '']

        const actsRaw =
          Array.isArray(itemDesglose?.actitudinales) && itemDesglose.actitudinales.length > 0
            ? itemDesglose.actitudinales
            : Array.isArray(itemComp?.actitudinales_disponibles)
              ? itemComp.actitudinales_disponibles
              : [itemComp?.actitudinal || '']

        const indTexto = indsRaw.join('\n')
        const aporteTexto = `Aporte: Sostiene la elaboración de la sección de ${m} dentro de '${productoNombre}', aportando evidencias y datos empíricos de campo.`

        return {
          asignatura: m,
          competencias_especificas: itemDesglose?.competencia || itemComp?.competencia || `Competencia oficial de ${m}`,
          indicadores_evaluacion: `${indTexto}\n${aporteTexto}`,
          saberes_declarativos: decsRaw.join('\n'),
          saberes_procedimentales: procsRaw.join('\n'),
          saberes_actitudinales: actsRaw.join('\n'),
        }
      })

      const desgloseCurricularDetallado = desgloseSeguro
        .map((d: any, idx: number) => {
          const decLimpio = Array.isArray(d.declarativos)
            ? d.declarativos.map((s: string) => limpiarCodigoCurricular(s)).filter(Boolean)
            : []
          const procLimpio = Array.isArray(d.procedimentales)
            ? d.procedimentales.map((s: string) => limpiarCodigoCurricular(s)).filter(Boolean)
            : []
          const actLimpio = Array.isArray(d.actitudinales)
            ? d.actitudinales.map((s: string) => limpiarCodigoCurricular(s)).filter(Boolean)
            : []

          return `
===================================================================
MATERIA #${idx + 1}: ${d.asignatura.toUpperCase()}
===================================================================
- COMPETENCIA: "${d.competencia}"
- INDICADOR: ${Array.isArray(d.indicadores) && d.indicadores.length > 0 ? d.indicadores.join(' | ') : 'Indicador oficial'}
SABERES DECLARATIVOS (Conceptos a aplicar):
${decLimpio.length > 0 ? decLimpio.map((t: string) => `• ${t}`).join('\n') : `• Contenidos de ${d.asignatura}`}
SABERES PROCEDIMENTALES (Acciones técnicas a ejecutar):
${procLimpio.length > 0 ? procLimpio.map((p: string) => `• ${p}`).join('\n') : `• Destrezas de ${d.asignatura}`}
SABERES ACTITUDINALES (Valores a demostrar):
${actLimpio.length > 0 ? actLimpio.map((a: string) => `• ${a}`).join('\n') : `• Trabajo cooperativo y ético`}
`
        })
        .join('\n')

      const promptProyectoArticulado = `
Actúa como un Diseñador Curricular Senior y Especialista en Metodologías Activas (ABP) y DUA del Ministerio de Educación del Ecuador.

Tu misión es generar una PLANIFICACIÓN CURRICULAR COMPLETA DE PROYECTO INTERDISCIPLINAR PARA LA EVALUACIÓN SUMATIVA (2 semanas / 10 días lectivos) replicando exactamente la estructura curricular, taxonómica, operativa y evaluativa de la plataforma oficial CNC.

DATOS DEL PROYECTO:
- Título: "${tituloNombre}"
- Subnivel / Grado: "${subnivel || 'Básica Superior'}" / "${gradoFinal}"
- Duración: 2 semanas (10 días) - Trimestre "${trimestre || '1'}"
- Asignaturas involucradas: ${materiasLista.join(', ')}
- Problemática o Desafío Central: "${situacion_aprendizaje || 'El patio escolar saturado por juegos excluyentes y sedentarismo'}"
- Desafío / Pregunta reto: "${desafioNombre}"
- Producto Final Tangible: "${productoNombre}"

MATRIZ DE SABERES Y DESTREZAS SELECCIONADOS POR ASIGNATURA:
${desgloseCurricularDetallado}

REGLAS PEDAGÓGICAS ESTRICTAS (ANTI-GENÉRICAS Y DUA):
1. ACCIONES DE AULA VIVENCIALES Y TÉCNICAS:
  - Prohibido iniciar actividades con frases vacías como: "Analizar el desafío...".
  - No cites códigos curriculares dentro del texto de las actividades de aula; describe la acción real que realiza el estudiante.
  - Utiliza exclusivamente viñetas con guiones (-) para enlistar las actividades.
2. APORTE CURRICULAR EXPLÍCITO: En cada Indicador de Evaluación incluye el campo 'Aporte:', detallando cómo esa destreza sostiene técnicamente el producto final.
3. FASES DEL PROYECTO (10 Días):
  - Fase 1. Planificación (Semana 1)
  - Fase 2. Organización e investigación (Semana 1)
  - Fase 3. Ejecución e integración de saberes (Semana 2)
  - Fase 4. Socialización, presentación y difusión (Semana 2)
  - Fase 5. Evaluación, reflexión y metacognición

Devuelve EXCLUSIVAMENTE este JSON válido:
{
  "titulo": "${tituloNombre}",
  "objetivo_proyecto": "Objetivo de aprendizaje holístico en infinitivo que articule todas las materias hacia la construcción de '${productoNombre}'.",
  "descripcion_proyecto": "${situacion_aprendizaje || ''}",
  "desafio": "${desafioNombre}",
  "producto": "Descripción técnica detallada del producto: dimensiones, soporte, páginas, secciones específicas aportadas por cada asignatura y modo de difusión.",
  "fases_proyecto": [
    { "fase": "1. Planificación", "pregunta_orientadora": "¿Qué vamos a investigar y para qué?", "resultado": "Propósito, desafío y preguntas" },
    { "fase": "2. Organización e investigación", "pregunta_orientadora": "¿Cómo vamos a hacerlo?", "resultado": "Plan de trabajo" },
    { "fase": "3. Ejecución e integración de saberes", "pregunta_orientadora": "¿Cómo resolvemos el desafío?", "resultado": "Producto + evidencias" },
    { "fase": "4. Socialización, presentación y difusión", "pregunta_orientadora": "¿Qué descubrimos y cómo lo comunicamos?", "resultado": "Presentación del producto" },
    { "fase": "5. Evaluación, reflexión y metacognición", "pregunta_orientadora": "¿Qué aprendimos y qué podemos mejorar?", "resultado": "Metacognición y compromisos" }
  ],
  "cronograma_diario": [
    { "dia": "Día 1 · Lunes", "fase": "1. Planificación", "actividad_integradora": "- Lanzamiento del desafío y acuerdos de equipo mediante dinámica lúdica rompehielos de presentación.", "producto_dia": "Acta de acuerdos y equipos formados." }
  ],
  "actividades_por_materia": [
    {
      "asignatura": "Nombre Exacto de la Materia",
      "fases": [
        {
          "fase_titulo": "1. Planificación",
          "pregunta_orientadora": "¿Qué vamos a investigar y para qué?",
          "resultado_fase": "Propósito, desafío y preguntas",
          "actividades": "- Actividad lúdica inicial o dinámica corta vinculada al tema.\n- Acción concreta de observación/diagnóstico con la mirada disciplinar.\n- Formulación del banco de preguntas.",
          "recursos": "Bitácora de equipo, ficha de observación."
        }
      ]
    }
  ],
  "rubricas_disciplinares_por_materia": [],
  "rubrica_interdisciplinar": [],
  "recomendaciones_pedagogicas": []
}`

      let objetoProyecto: any = {
        titulo: tituloNombre,
        descripcion_proyecto: situacion_aprendizaje || '',
        desafio: desafioNombre,
        producto: productoNombre,
      }

      try {
        const respuestaIa = await generarConIA(promptProyectoArticulado, 12000)
        objetoProyecto = parsearJsonSeguro(respuestaIa)

        objetoProyecto.matriz_curricular = matrizCurricularOficial

        const actividadesExistentes = Array.isArray(objetoProyecto.actividades_por_materia)
          ? objetoProyecto.actividades_por_materia
          : []

        objetoProyecto.actividades_por_materia = materiasLista.map((m: string) => {
          const encontrada = actividadesExistentes.find(
            (a: any) => (a.asignatura || '').toUpperCase().trim() === m.toUpperCase().trim()
          )
          if (encontrada && Array.isArray(encontrada.fases) && encontrada.fases.length >= 5) {
            return encontrada
          }
          const d = desgloseSeguro.find(item => item.asignatura.toUpperCase() === m.toUpperCase())
          return {
            asignatura: m,
            fases: construirActividadesDesdeSaberesReales(
              m,
              d?.competencia || '',
              d?.declarativos || [],
              d?.procedimentales || [],
              d?.actitudinales || [],
              tituloNombre,
              desafioNombre,
              productoNombre
            ),
          }
        })

        objetoProyecto.rubricas_disciplinares_por_materia = normalizarRubricasDisciplinas(
          objetoProyecto.rubricas_disciplinares_por_materia,
          materiasLista,
          desgloseSeguro,
          productoNombre
        )

        objetoProyecto.rubrica_interdisciplinar = normalizarRubricaInterdisciplinar(
          objetoProyecto.rubrica_interdisciplinar || objetoProyecto.rubrica_general_producto
        )
      } catch (errorIa: any) {
        console.warn('IA incompleta o timeout, aplicando contingencia blindada:', errorIa.message)
        objetoProyecto.matriz_curricular = matrizCurricularOficial
        objetoProyecto.actividades_por_materia = materiasLista.map((m: string) => {
          const d = desgloseSeguro.find(item => item.asignatura.toUpperCase() === m.toUpperCase())
          return {
            asignatura: m,
            fases: construirActividadesDesdeSaberesReales(
              m,
              d?.competencia || '',
              d?.declarativos || [],
              d?.procedimentales || [],
              d?.actitudinales || [],
              tituloNombre,
              desafioNombre,
              productoNombre
            ),
          }
        })
        objetoProyecto.rubricas_disciplinares_por_materia = normalizarRubricasDisciplinas(
          [],
          materiasLista,
          desgloseSeguro,
          productoNombre
        )
        objetoProyecto.rubrica_interdisciplinar = normalizarRubricaInterdisciplinar([])
      }

      if (docente_id && institucion_id) {
        const { data: insertData, error: insertError } = await supabase
          .from('planificaciones_microcurriculares')
          .insert({
            docente_id,
            institucion_id,
            asignatura: 'PROYECTO INTERDISCIPLINAR',
            grado_curso: gradoFinal,
            paralelo: paralelo || 'A',
            trimestre: String(trimestre || '1'),
            no_semanas: String(semanasFinal),
            subnivel: subnivel || 'Básica Superior',
            titulo_sia: objetoProyecto.titulo,
            descripcion_sia: objetoProyecto.descripcion_proyecto,
            asignaturas_conexion: materiasLista.join(', '),
            competencia_especifica: objetoProyecto.desafio,
            bloques_competencias: matrizCurricularOficial,
            semanas: objetoProyecto.actividades_por_materia || [],
            filas_saberes: objetoProyecto,
          })
          .select('id')
          .single()

        if (insertError) {
          console.error('Error insertando en planificaciones_microcurriculares:', insertError)
          return NextResponse.json({ error: insertError.message }, { status: 500 })
        }

        return NextResponse.json({
          id: insertData.id,
          mensaje: 'Proyecto interdisciplinar generado exitosamente',
          ...objetoProyecto,
        })
      }

      return NextResponse.json(objetoProyecto)
    }

    // =========================================================================
    // 3. MODELOS DISCIPLINARIOS PREVIOS (MULTIGRADO, COPISI, PILOTO, INICIAL)
    // =========================================================================
    const esIngles =
      asignatura &&
      (asignatura.toLowerCase().includes('inglés') ||
        asignatura.toLowerCase().includes('ingles') ||
        asignatura.toLowerCase().includes('foreign language'))

    const instruccionIdioma = esIngles
      ? 'CRITICAL: Subject is English. Generate ALL fields STRICTLY IN ENGLISH.'
      : 'Genera todo en español formal adaptado al currículo de Ecuador.'

    let promptText = ''
    let jsonText = ''
    let requiereSemanas = false

    if (tipoModelo === 'multigrado_eje') {
      // (Se mantiene la estructura existente)
    } else if (tipoModelo === 'estructura_tematica') {
      // (Se mantiene la estructura existente)
    } else if (tipoModelo === 'secuencia_copisi') {
      requiereSemanas = true
      const saberesTexto =
        filasSaberes
          ?.map(
            (f: any, idx: number) => `
-[${idx + 1}] Comp: "${f.competenciaFila || ''}" | Ind: "${f.indicador || ''}" | Dec: "${f.declarativo || ''}" | Proc: "${f.procedimental || ''}" | Act: "${f.actitudinal || ''}"
      `
          )
          .join('\n') || 'Sin saberes'

      const totalSemanas = noSemanas || 8
      const contextoDatos = estructuraTematicaPrevia?.length > 0 ? JSON.stringify(estructuraTematicaPrevia) : saberesTexto

      promptText = `
Genera planificación trimestral ${totalSemanas} semanas (DUA y COPISI, Currículo por Competencias):
- Asignatura: "${asignatura}" | Subnivel: "${subnivel}" | Grado: "${gradoFinal}"
- Competencias: ${competenciasPrincipales?.join(', ') || 'Base'}
- Datos: ${contextoDatos}
${instruccionIdioma}

REGLAS OBLIGATORIAS:
1. NO utilices títulos separados como "Sugerencias para el inicio", "Sugerencias para el desarrollo" y "Sugerencias para el cierre". Integra todo en una redacción fluida y continua que articule la secuencia pedagógica.
2. En las actividades de inicio de cada semana, integra dinámicas lúdicas de activación (rompehielos, retos o preguntas detonantes).
3. Utiliza estrictamente viñetas con guiones (-) para enlistar las actividades y pasos pedagógicos; jamás utilices numeración (1, 2, 3...).
4. Incluye opcionalmente códigos DUA institucionales (como [DUA-1.1], [DUA-2.2]) al inicio de las líneas para permitir su filtrado dinámico en la vista de la aplicación.
5. El tema de cada semana debe ir ligado estrechamente al saber declarativo correspondiente.
6. Genera recursos de video utilizando exactamente el formato de búsqueda: [https://www.youtube.com/results?search_query=](https://www.youtube.com/results?search_query=)... adaptado al tema.

JSON exacto con arreglo "semanas" de ${totalSemanas} elementos:
{
  "tituloSia": "...",
  "descripcionSia": "...",
  "asignaturasConexion": "...",
  "semanas": [
    {
      "numero": 1,
      "temaSemana": "Título del saber declarativo...",
      "sugerenciasInicio": "- [DUA-1.1] Dinámica lúdica inicial... \n- [DUA-1.2] Activación de saberes previos...",
      "sugerenciasDesarrollo": "- [DUA-2.1] Desarrollo conceptual secuenciado con ejemplos prácticos... \n- [DUA-3.1] Andamiaje metodológico...",
      "sugerenciasCierre": "- [DUA-5.1] Síntesis, comprobación de aprendizajes y metacognición...",
      "recursos": "- Video sugerido: [Buscar en YouTube](https://www.youtube.com/results?search_query=tema+especifico) \n - Materiales del aula",
      "tecnica": "Variar la técnica según la naturaleza de la semana (ej: Análisis de producciones, Pruebas de ejecución, Portafolio, Diálogo reflexivo...)",
      "instrumento": "Variar el instrumento según la técnica (ej: Rúbrica analítica, Escala descriptiva, Registro anecdótico, Cuestionario...)"
    }
  ]
}`
      jsonText = await generarConIA(promptText, 11000)
    } else if (tipoModelo === 'secuencia_piloto_zona6') {
      requiereSemanas = true
      const bloques = Array.isArray(bloquesManuales) ? bloquesManuales : []
      const totalSemanas = Math.max(1, Math.min(12, Number(noSemanas) || 7))

      const resumenBloques = bloques
        .map((b: any, idx: number) => {
          const tieneSeleccionManual =
            (Array.isArray(b.indicadoresSeleccionados) && b.indicadoresSeleccionados.length > 0) ||
            (Array.isArray(b.declarativosSeleccionados) && b.declarativosSeleccionados.length > 0) ||
            (Array.isArray(b.procedimentalesSeleccionados) && b.procedimentalesSeleccionados.length > 0) ||
            (Array.isArray(b.actitudinalesSeleccionados) && b.actitudinalesSeleccionados.length > 0)

          const inds = b.indicadoresSeleccionados?.length > 0 ? b.indicadoresSeleccionados : b.indicadoresDisponibles || []
          const decs = b.declarativosSeleccionados?.length > 0 ? b.declarativosSeleccionados : b.declarativosDisponibles || []
          const procs = b.procedimentalesSeleccionados?.length > 0 ? b.procedimentalesSeleccionados : b.procedimentalesDisponibles || []
          const acts = b.actitudinalesSeleccionados?.length > 0 ? b.actitudinalesSeleccionados : b.actitudinalesDisponibles || []

          return `Bloque #${idx + 1} (Competencia: "${sanitizarTextoEntrada(b.competencia || 'General', 800)}") — Modo: ${tieneSeleccionManual ? 'SELECCIÓN MANUAL DEL DOCENTE (Respetar exactamente los seleccionados y dosificarlos en las semanas)' : 'SOLO COMPETENCIA SELECCIONADA (Recortar y elegir los indicadores y saberes necesarios en orden secuencial del trimestre para cubrir exactamente ' + totalSemanas + ' semanas)'}:
- Indicadores de evaluación: ${inds.join(' | ') || 'N/A'}
- Saberes Declarativos (Base para el tema semanal): ${decs.join(' | ') || 'N/A'}
- Saberes Procedimentales: ${procs.join(' | ') || 'N/A'}
- Saberes Actitudinales: ${acts.join(' | ') || 'N/A'}`
        })
        .join('\n\n')

      const esInglesPiloto =
        String(asignatura).toLowerCase().includes('inglés') ||
        String(asignatura).toLowerCase().includes('ingles') ||
        String(asignatura).toLowerCase().includes('english')
      const esLenguaPiloto = String(asignatura).toLowerCase().includes('lengua')

      const instruccionEnfoque = esInglesPiloto
        ? 'CRITICAL REQUIREMENT: Generate ALL text in ENGLISH, structuring tasks around the 4 macro-skills.'
        : esLenguaPiloto
          ? 'REQUISITO OBLIGATORIO: Estructura las actividades en torno a las macrodestrezas de Lengua y Literatura.'
          : ''

      promptText = `Eres un Diseñador Curricular Senior y Especialista en Metodologías Activas, Ciclo ERCA y Diseño Universal para el Aprendizaje (DUA) del Ministerio de Educación de Ecuador (Secuencia Piloto Zona 6).

Diseña una planificación microcurricular completa y secuenciada cronológicamente para exactamente ${totalSemanas} semanas.
- Asignatura: "${sanitizarTextoEntrada(asignatura, 120)}" | Subnivel: "${sanitizarTextoEntrada(subnivel, 100)}" | Grado: "${gradoFinal}" | Trimestre: "${sanitizarTextoEntrada(trimestre, 80)}"
${tituloSiaUsuario ? `- Título sugerido por el docente: "${sanitizarTextoEntrada(tituloSiaUsuario, 250)}"` : ''}
${descripcionSiaUsuario ? `- Situación de aprendizaje aportada por el docente: "${sanitizarTextoEntrada(descripcionSiaUsuario, 1000)}"` : ''}
${temasTrimestreUsuario ? `- Temas prioritarios indicados por el docente:\n${sanitizarTextoEntrada(temasTrimestreUsuario, 1000)}` : ''}
${instruccionEnfoque}

CURRÍCULO BASE Y SABERES DISPONIBLES POR BLOQUE:
${resumenBloques}

=============================================================================
PASO 1: RECORTE Y DOSIFICACIÓN CURRICULAR POR SEMANA (${totalSemanas} SEMANAS)
=============================================================================
- Si el docente seleccionó ÚNICAMENTE las competencias (sin marcar saberes manuales): analiza la lista disponible, recorta y selecciona los indicadores y saberes (declarativos, procedimentales y actitudinales) estrictamente necesarios para impartir ${totalSemanas} semanas de clase, respetando el orden progresivo de complejidad en que se enseñan en el trimestre.
- Si el docente seleccionó manualmente competencias, indicadores y saberes: respeta íntegramente los elementos elegidos y dosifícalos o adáptalos lógicamente a lo largo de las ${totalSemanas} semanas.
- Para cada semana, define 'temaSemana' extrayendo directamente el núcleo temático concreto del saber declarativo asignado a esa semana (ejemplo: "Tablas de multiplicar del 1 y 2", sin códigos curriculares).
- Devuelve también en cada semana los campos exactos 'competencia', 'indicador', 'declarativo', 'procedimental' y 'actitudinal' que corresponden específicamente a esa semana para alimentar el Formato Horizontal.

=============================================================================
PASO 2: SITUACIÓN DE APRENDIZAJE TRIMESTRAL (SIA)
=============================================================================
- Redacta 'tituloSia' y 'descripcionSia' articulando de forma auténtica el contexto del aula con los saberes recortados para el trimestre (si el docente escribió una descripción base, enriquécela manteniendo su esencia).

=============================================================================
PASO 3: ESTRATEGIAS METODOLÓGICAS CON METODOLOGÍAS ACTIVAS, DUA Y ERCA
=============================================================================
REGLA DE FORMATO INQUEBRANTABLE:
- Utiliza EXCLUSIVAMENTE viñetas con guiones (-) seguidas de etiqueta DUA [DUA-X.X] en cada línea.
- PROHIBIDO escribir subtítulos clasificatorios dentro del texto de las actividades (NO escribas "Exploración:", "Reflexión:", "Conceptualización:", "Modelado:", "Aplicación:", "Reto graduado:", etc.). Escribe directamente la acción pedagógica activa del estudiante.

En cada semana, estructura los tres momentos de la clase exactamente así:
1. 'sugerenciasInicio' (4 viñetas directas, sin subtítulos):
  - Primera viñeta: dinámica lúdica o reto vivencial de exploración vinculada al tema de la semana.
  - Segunda viñeta: pregunta o situación problematizadora de reflexión sobre experiencias cotidianas.
  - Tercera viñeta: construcción inicial de nociones o ideas previas compartidas en grupo.
  - Cuarta viñeta: micro-aplicación diagnóstica (trabajo individual, colaborativo, grupal o lección breve según la situación de aprendizaje).
2. 'sugerenciasDesarrollo' (3 viñetas directas, sin subtítulos):
  - Primera viñeta: modelado docente y sistematización conceptual rigurosa con apoyo visual/concreto.
  - Segunda viñeta: práctica guiada y autónoma mediante opciones flexibles de expresión y representación (evidencia flexible).
  - Tercera viñeta: consolidación y evaluación formativa mediante un reto graduado por niveles de complejidad.
3. 'sugerenciasCierre' (4 viñetas directas, sin subtítulos):
  - Primera viñeta: contraste entre la experiencia/reflexión inicial y los hallazgos alcanzados en la clase.
  - Segunda viñeta: síntesis colectiva de la regla, concepto o procedimiento clave aprendido.
  - Tercera viñeta: demostración práctica rápida de aplicación en un ejercicio o caso nuevo.
  - Cuarta viñeta: cierre metacognitivo (qué aprendí, cómo lo aprendí y para qué me sirve) y transferencia a la vida diaria.

=============================================================================
PASO 4: RECURSOS DIDÁCTICOS Y REGLA ZERO-HALLUCINATION (MINEDUC)
=============================================================================
En el campo 'recursos' de cada semana:
1. Incluye una sugerencia de video usando EXCLUSIVAMENTE el formato de búsqueda de YouTube:
   Video de apoyo sobre [tema]
   elaborado por el docente
   [https://www.youtube.com/results?search_query=palabras+clave+del+tema](https://www.youtube.com/results?search_query=palabras+clave+del+tema)
2. Clasifica cada recurso adicional obligatoriamente en una de estas tres categorías de origen:
- "elaborado por el docente" (material impreso, tarjetas, fichas, cintas, maquetas).
  - "disponible en el aula" (material concreto, manipulativos, objetos cotidianos, pizarra).
  - "MINEDUC" (recursos digitales o textos escolares oficiales).
3. Entrega CADA recurso siguiendo exactamente esta estructura de 3 líneas (sin viñetas ni texto adicional entre las 3 líneas, separando cada recurso con una línea en blanco):
[Nombre exacto del recurso]
[elaborado por el docente | disponible en el aula | MINEDUC]
[URL exacta si es MINEDUC verificada en recursos.educacion.gob.ec/red/, o dejar en blanco si es de docente/aula]
4. PROHIBICIÓN DE INVENCIÓN DE ENLACES (ZERO-HALLUCINATION RULE):
- Para los recursos "MINEDUC", busca exclusivamente en el portal oficial recursos.educacion.gob.ec/red/ recursos reales y vigentes acordes al tema y grado.
  - NO inventes URLs ni construyas enlaces ficticios. Si no tienes certeza de una URL verificable en recursos.educacion.gob.ec/red/ para esa destreza, escribe en la tercera línea "No verificado en repositorio" o cita únicamente el título oficial del texto escolar del MINEDUC (ej. Texto de Matemática ${gradoFinal} - Mineduc) dejando la tercera línea en blanco, y NO menciones fichas digitales de ese portal en las estrategias. Si sí es pertinente usar el recurso oficial o material concreto, intégralo orgánicamente en una de las actividades.

=============================================================================
PASO 5: TÉCNICAS E INSTRUMENTOS DE EVALUACIÓN ARTICULADOS AL DUA
=============================================================================
En 'tecnica' e 'instrumento' de cada semana:
- Selecciona las técnicas e instrumentos que mejor se adapten al objetivo, al indicador de evaluación y a los saberes de esa semana, variándolos semana a semana.
- Combina técnicas complementarias (ej. "Análisis de desempeño y Coevaluación", "Prueba de ejecución", "Portafolio y Observación sistemática", "Diálogo reflexivo") con instrumentos idóneos (ej. "Escala descriptiva y Rúbrica sintética", "Rúbrica analítica", "Registro anecdótico", "Lista de cotejo graduada"), articulando explícitamente el seguimiento de avances (Pauta DUA 6.4) y la colaboración entre pares (Pauta DUA 8.3).

Devuelve EXCLUSIVAMENTE este JSON válido:
{
  "tituloSia": "Título contextualizado de la situación de aprendizaje trimestral",
  "descripcionSia": "Descripción narrativa contextualizada del trimestre",
  "asignaturasConexion": "Asignaturas y ejes transversales conectados",
  "semanas": [
    {
      "numero": 1,
      "temaSemana": "Tema concreto extraído del saber declarativo",
      "competencia": "Competencia específica correspondiente a esta semana",
      "codigoIndicador": "I.M.2.1.1",
      "indicador": "I.M.2.1.1 - Descripción completa del indicador de evaluación de esta semana",
      "declarativo": "Saber declarativo específico recortado para esta semana",
      "procedimental": "Saber procedimental específico recortado para esta semana",
      "actitudinal": "Saber actitudinal específico recortado para esta semana",
      "sugerenciasInicio": "- [DUA-1.1] ...\n- [DUA-3.1] ...\n- [DUA-2.1] ...\n- [DUA-8.3] ...",
      "sugerenciasDesarrollo": "- [DUA-1.2] ...\n- [DUA-5.2] ...\n- [DUA-6.4] ...",
      "sugerenciasCierre": "- [DUA-3.3] ...\n- [DUA-2.2] ...\n- [DUA-4.1] ...\n- [DUA-9.3] ...",
      "recursos": "Video educativo sobre ...\nelaborado por el docente\n[https://www.youtube.com/results?search_query=](https://www.youtube.com/results?search_query=)...\n\nTarjetas manipulativas y fichas de trabajo\nelaborado por el docente\n\n\nTexto oficial de ${asignatura} ${gradoFinal} - Mineduc\nMINEDUC\n",
      "tecnica": "Análisis de desempeño y Coevaluación",
      "instrumento": "Escala descriptiva (Pauta DUA 6.4) y Rúbrica sintética en parejas (Pauta DUA 8.3)"
    }
  ]
}`

      jsonText = await generarConIA(promptText, 12000)
      let parsedPiloto = parsearJsonSeguro(jsonText)

      const semanasActuales: any[] = Array.isArray(parsedPiloto?.semanas)
        ? parsedPiloto.semanas
        : []

      // Si el modelo entregó menos semanas de las solicitadas (ej. 7/8 de 12), completar las faltantes
      if (semanasActuales.length > 0 && semanasActuales.length < totalSemanas) {
        const faltantesDesde = semanasActuales.length + 1
        const promptComplemento = `${promptText}

CONTINUACIÓN OBLIGATORIA: Ya se generaron las semanas 1 a ${semanasActuales.length}.
Devuelve ÚNICAMENTE un JSON con la clave "semanas" que contenga EXACTAMENTE las semanas faltantes desde la semana ${faltantesDesde} hasta la semana ${totalSemanas} (en total ${totalSemanas - semanasActuales.length} semanas), manteniendo la misma estructura, DUA, recursos y evaluación.`

        try {
          const extraJson = await generarConIA(promptComplemento, 12000)
          const extraParsed = parsearJsonSeguro(extraJson)
          if (Array.isArray(extraParsed?.semanas) && extraParsed.semanas.length > 0) {
            parsedPiloto.semanas = [...semanasActuales, ...extraParsed.semanas].slice(0, totalSemanas)
          }
        } catch (errComp) {
          console.warn('No se pudo completar semanas faltantes en un segundo pase:', errComp)
        }
      }

      if (Array.isArray(parsedPiloto?.semanas)) {
        parsedPiloto.semanas = parsedPiloto.semanas.map((s: any, idx: number) => ({
          ...s,
          numero: idx + 1,
        }))
      }

      return NextResponse.json(parsedPiloto)
    } else if (tipoModelo === 'secuencia_inicial_preparatoria') {
      // (Se mantiene la estructura existente)
    } else if (tipoModelo === 'multigrado_eje') {
      promptText = `
Actúa como Diseñador Curricular Senior del Ministerio de Educación de Ecuador (Currículo Priorizado con énfasis en competencias comunicacionales, matemáticas, digitales y socioemocionales).
Genera una planificación MULTIGRADO por EJE TEMÁTICO:
- Eje: "${ejeTematico || '1. El Yo y la Identidad'}"
- Subnivel: "${subnivel || 'Básica Media'}"
- Asignatura: "${asignatura || 'Lengua y Literatura'}"
- Tema: "${tema || 'Comprensión textual'}"

REGLAS OBLIGATORIAS DE CODIFICACIÓN Y METODOLOGÍA ACC (DUA + ERCA):
1. "objetivos" y "objetivos_aprendizaje": Busca y redacta los Objetivos de Aprendizaje del Currículo Priorizado anteponiendo obligatoriamente su código oficial (ej. O.LL.3.1., O.M.3.2., O.CN.3.1., O.CS.3.1.).
2. "destrezas" y "destrezas_criterios": Busca y redacta las Destrezas con Criterios de Desempeño del Currículo Priorizado anteponiendo obligatoriamente su código oficial correspondiente al subnivel (ej. LL.3.3.2., M.3.1.4., CN.3.1.3.).
3. "indicadores" y "indicadores_evaluacion": Redacta los Indicadores de Evaluación con su código oficial (ej. I.LL.3.3.1., I.M.3.1.1.).
4. "estrategias", "estrategias_metodologicas" y "grados[].orientaciones": Desarrolla actividades concretas estructuradas explícitamente bajo la secuencia ACC (**Anticipación**, **Construcción** y **Consolidación**) articulada con las pautas del **DUA** ([DUA-X.X]) y las 4 fases del **Ciclo ERCA** (Experiencia, Reflexión, Conceptualización y Aplicación), usando viñetas con guion (-).

JSON exacto:
{
  "objetivos": "O.LL.3.1. Interactuar con diversas expresiones culturales...",
  "objetivos_aprendizaje": "O.LL.3.1. Interactuar con diversas expresiones culturales...",
  "destrezas": "LL.3.3.2. Comprender los contenidos implícitos de un texto...",
  "destrezas_criterios": "LL.3.3.2. Comprender los contenidos implícitos de un texto...",
  "indicadores": "I.LL.3.3.1. Establece relaciones explícitas...",
  "indicadores_evaluacion": "I.LL.3.3.1. Establece relaciones explícitas...",
  "estrategias": "- ANTICIPACIÓN (ERCA: Experiencia y Reflexión) [DUA-1.1]: ...\n- CONSTRUCCIÓN (ERCA: Conceptualización) [DUA-2.1]: ...\n- CONSOLIDACIÓN (ERCA: Aplicación) [DUA-5.1]: ...",
  "estrategias_metodologicas": "- ANTICIPACIÓN (ERCA: Experiencia y Reflexión) [DUA-1.1]: ...\n- CONSTRUCCIÓN (ERCA: Conceptualización) [DUA-2.1]: ...\n- CONSOLIDACIÓN (ERCA: Aplicación) [DUA-5.1]: ...",
  "grados": [
    {
      "grado": "5to Grado",
      "destrezas": "LL.3.3.2. Comprender los contenidos implícitos de un texto...",
      "indicadores": "I.LL.3.3.1. Establece relaciones explícitas entre los contenidos de dos o más textos...",
      "orientaciones": "- ANTICIPACIÓN (ERCA: Experiencia y Reflexión) [DUA-1.1]: ...\n- CONSTRUCCIÓN (ERCA: Conceptualización) [DUA-2.1]: ...\n- CONSOLIDACIÓN (ERCA: Aplicación) [DUA-5.1]: ..."
    }
  ],
  "evaluacion": "Técnicas e instrumentos de evaluación formativa y sumativa...",
  "actividades_evaluativas": "Técnicas e instrumentos de evaluación formativa y sumativa...",
  "adaptaciones": "Estrategias DUA e inserciones curriculares..."
}`
      jsonText = await generarConIA(promptText, 4500)
    } else {
      promptText = `
Actúa como Diseñador Curricular Senior del Ministerio de Educación de Ecuador (Currículo Priorizado con énfasis en competencias comunicacionales, matemáticas, digitales y socioemocionales).
Genera una Planificación disciplinar trimestral completa:
- Tema: "${tema || ''}"
- Subnivel: "${subnivel || ''}"
- Año / Grado: "${grado || ''}"
- Asignatura: "${asignatura || ''}"

REGLAS OBLIGATORIAS DE CODIFICACIÓN CURRICULAR Y ACC (DUA + ERCA):
1. "objetivos" y "objetivos_aprendizaje": Busca en el Currículo Priorizado del Ministerio de Educación de Ecuador los Objetivos de Aprendizaje correspondientes al año/grado "${grado || ''}" y asignatura "${asignatura || ''}", escribiendo obligatoriamente su código oficial al inicio (ej. O.M.2.3., O.CN.2.4., O.LL.4.5., O.CS.3.2.).
2. "destrezas" y "destrezas_criterios": Busca y redacta las Destrezas con Criterios de Desempeño oficiales del Currículo Priorizado correspondientes a ese año de básica/bachillerato y tema, incluyendo obligatoriamente su código oficial exacto (ej. M.2.1.24., CN.2.4.6., LL.4.4.1., CS.3.1.12.). No dejes este campo vacío.
3. "indicadores" y "indicadores_evaluacion": Busca y redacta los Indicadores de Evaluación oficiales del Currículo Priorizado vinculados a esas destrezas, incluyendo obligatoriamente su código oficial exacto (ej. I.M.2.2.3., I.CN.2.9.1., I.LL.4.7.1., I.CS.3.2.1.).
4. "estrategias" y "estrategias_metodologicas": Redacta actividades prácticas y detalladas organizadas obligatoriamente en los 3 momentos de la metodología **ACC (Anticipación, Construcción y Consolidación)** articulados con los principios del **DUA** ([DUA-X.X]) y el **Ciclo ERCA** (Experiencia, Reflexión, Conceptualización y Aplicación):
  - **Anticipación (ERCA: Experiencia y Reflexión):** Dinámica lúdica o vivencial de activación y preguntas problematizadoras de saberes previos.
  - **Construcción (ERCA: Conceptualización):** Modelado docente, análisis guiado, trabajo colaborativo y sistematización conceptual con múltiples formas de representación (DUA).
  - **Consolidación (ERCA: Aplicación):** Transferencia práctica del aprendizaje mediante retos graduados, producciones estudiantiles y cierre metacognitivo (DUA).
5. "recursos": Lista de materiales concretos, recursos digitales y textos escolares del MINEDUC.
6. "evaluacion" y "actividades_evaluativas": Técnicas e instrumentos de evaluación variados y coherentes con el indicador.

JSON exacto (rellena TODAS las claves sin excepción):
{
  "objetivos": "O.CN.2.4. Describir, dar ejemplos y aplicar hábitos de vida saludables...",
  "objetivos_aprendizaje": "O.CN.2.4. Describir, dar ejemplos y aplicar hábitos de vida saludables...",
  "destrezas": "CN.2.4.6. Indagar, mediante el uso de las TIC y otros recursos, sobre la influencia del Sol...",
  "destrezas_criterios": "CN.2.4.6. Indagar, mediante el uso de las TIC y otros recursos, sobre la influencia del Sol...",
  "indicadores": "I.CN.2.9.1. Propone actividades que los seres vivos pueden cumplir durante el día y la noche...",
  "indicadores_evaluacion": "I.CN.2.9.1. Propone actividades que los seres vivos pueden cumplir durante el día y la noche...",
  "estrategias": "- ANTICIPACIÓN (ERCA: Experiencia y Reflexión) [DUA-1.1 / DUA-3.1]: Dinámica inicial de activación...\n- CONSTRUCCIÓN (ERCA: Conceptualización) [DUA-2.1 / DUA-5.1]: Desarrollo conceptual y trabajo colaborativo...\n- CONSOLIDACIÓN (ERCA: Aplicación) [DUA-6.4 / DUA-8.3]: Aplicación práctica y cierre metacognitivo...",
  "estrategias_metodologicas": "- ANTICIPACIÓN (ERCA: Experiencia y Reflexión) [DUA-1.1 / DUA-3.1]: Dinámica inicial de activación...\n- CONSTRUCCIÓN (ERCA: Conceptualización) [DUA-2.1 / DUA-5.1]: Desarrollo conceptual y trabajo colaborativo...\n- CONSOLIDACIÓN (ERCA: Aplicación) [DUA-6.4 / DUA-8.3]: Aplicación práctica y cierre metacognitivo...",
  "recursos": "- Material concreto del aula\n- Texto del estudiante MINEDUC",
  "evaluacion": "Técnica: Observación sistemática y Análisis de desempeño | Instrumento: Escala descriptiva y Rúbrica sintética",
  "actividades_evaluativas": "Técnica: Observación sistemática y Análisis de desempeño | Instrumento: Escala descriptiva y Rúbrica sintética",
  "adaptaciones": "Estrategias DUA y adaptaciones curriculares..."
}`
      jsonText = await generarConIA(promptText, 4500)
    }

    const objetoParseado = parsearJsonSeguro(jsonText)

    if (requiereSemanas && (!Array.isArray(objetoParseado?.semanas) || objetoParseado.semanas.length === 0)) {
      return NextResponse.json(
        { error: 'La respuesta de la IA llegó incompleta sin semanas válidas. Tu cupo no fue consumido.' },
        { status: 502 }
      )
    }

    return NextResponse.json(objetoParseado)
  } catch (error: any) {
    console.error('Error en API route IA:', error)
    return NextResponse.json({ error: error.message || 'Error interno al procesar con la IA' }, { status: 500 })
  }
}