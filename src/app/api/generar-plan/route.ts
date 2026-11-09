import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { supabase } from '@/lib/supabase'

export const maxDuration = 300
export const dynamic = 'force-dynamic'

const deepseek = new OpenAI({ 
  apiKey: process.env.DEEPSEEK_API_KEY || '',
  baseURL: 'https://api.deepseek.com',
  timeout: 110000
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || ''
});

async function generarConIA(promptText: string, maxTokens = 9500): Promise<string> {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: "Actúa como un Diseñador Curricular Senior y Especialista en Metodologías Activas (ABP) y Diseño Universal para el Aprendizaje (DUA) del Ministerio de Educación de Ecuador. Tu misión es generar una Planificación Curricular Completa de Proyecto Interdisciplinar para la Evaluación Sumativa (2 semanas / 10 días lectivos) replicando exactamente la estructura curricular, taxonómica, operativa y evaluativa de la plataforma oficial CNC (con matriz curricular de saberes, 5 fases ABP, cronograma diario, desarrollo disciplinar de aula y doble sistema de rúbricas). PROHIBIDO iniciar actividades con frases vacías como 'Analizar el desafío...', 'Implicación DUA:...', 'Representación DUA:...'. No cites códigos curriculares dentro de las actividades de aula; describe la acción real que realiza el estudiante. Responde ÚNICAMENTE en JSON válido sin bloques markdown ni texto introductorio."
    },
    {
      role: "user",
      content: promptText
    }
  ];

  if (process.env.DEEPSEEK_API_KEY) {
    try {
      console.log('⚡ Solicitando generación pedagógica con DeepSeek...');
      const completion = await deepseek.chat.completions.create({
        model: "deepseek-chat",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: maxTokens,
      });

      const contenido = completion.choices[0]?.message?.content;
      if (contenido && contenido.trim() !== '') {
        return contenido;
      }
    } catch (error: any) {
      console.warn(`⚠️ DeepSeek falló (${error.message}). Conmutando a OpenAI Backup...`);
    }
  }

  if (process.env.OPENAI_API_KEY) {
    try {
      console.log('🚀 Ejecutando con OpenAI Backup (gpt-4o-mini)...');
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: maxTokens,
      });

      const contenido = completion.choices[0]?.message?.content;
      if (contenido && contenido.trim() !== '') {
        return contenido;
      }
    } catch (openaiError: any) {
      console.error('❌ Error en OpenAI Backup:', openaiError);
      throw new Error(`Error en OpenAI: ${openaiError.message}`);
    }
  }

  throw new Error('No se pudo conectar con ningún proveedor de IA.');
}

function limpiarCodigoCurricular(texto: string): string {
  if (!texto) return ''
  return texto
    .replace(/^(?:Ref\.\s*)?(?:I\.[A-Z]{1,4}|SC\.CE\.[A-Z]{1,4}|CE\.[A-Z]{1,4}|[A-Z]{1,4})\.\d+(?:\.[0-9a-z]+)*\.?\s*/i, '')
    .trim()
}

// =========================================================================
// FUNCIÓN SANEADORA: Garantiza que NINGUNA celda de la rúbrica quede vacía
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
    apoyo: String(txtApoyo).trim() || `Evidencia dificultades significativas en ${cDesc}; requiere acompañamiento pedagógico directo para alcanzar el estándar. (1 pt)`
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
        formula: "Calificación disciplinar = (puntaje obtenido ÷ 16) × 10",
        criterios: encontrada.criterios.map((c: any, idx: number) => normalizarCriterioRubrica(c, m, idx + 1))
      }
    }

    return {
      asignatura: m,
      indicador: indLimpio,
      formula: "Calificación disciplinar = (puntaje obtenido ÷ 16) × 10",
      criterios: construirRubricaDisciplinarEspecifica(
        m,
        d?.indicadores || [],
        d?.declarativos || [],
        d?.procedimentales || [],
        d?.actitudinales || [],
        productoNombre
      ).map((c: any, idx: number) => normalizarCriterioRubrica(c, m, idx + 1))
    }
  })
}

function normalizarRubricaInterdisciplinar(rubricaRecibida: any[]) {
  const criteriosTransversales = [
    { id: "Integración de aprendizajes", d4: "La propuesta integra de forma explícita, articulada y armónica saberes de las asignaturas participantes en sus contenidos, datos y gráficos. (4 pts)", d3: "Integra aprendizajes de la mayoría de las áreas con conexiones claras, aunque algunas secundarias sean implícitas. (3 pts)", d2: "Presenta saberes de materias aisladas con escasa conexión entre sí o con el producto. (2 pts)", d1: "Contenidos dispersos sin articulación ni justificación interdisciplinar. (1 pt)" },
    { id: "Respuesta al desafío", d4: "Responde de manera directa, completa, innovadora y viable a la problemática central planteada en el entorno escolar. (4 pts)", d3: "Responde claramente al desafío con propuestas pertinentes que cubren la mayoría de aristas del problema. (3 pts)", d2: "Responde parcialmente al desafío con propuestas genéricas o poco viables en la práctica. (2 pts)", d1: "No responde a la problemática o plantea ideas inconexas con el contexto escolar. (1 pt)" },
    { id: "Uso de evidencias", d4: "Sustenta todas sus propuestas con datos rigurosos, observaciones de campo, encuestas y fuentes académicas citadas. (4 pts)", d3: "Sustenta la mayoría de propuestas con datos u observaciones de campo verificables. (3 pts)", d2: "Emplea pocas evidencias o datos descontextualizados sin relación directa con la propuesta. (2 pts)", d1: "Afirmaciones y propuestas sin sustento empírico ni documental. (1 pt)" },
    { id: "Comunicación del producto", d4: "Presentación con formato limpio, visualmente accesible (DUA), redacción sintética, ortografía impecable y sustentación oral fluida. (4 pts)", d3: "Formato adecuado y legible; comunica con claridad y orden, presentando errores menores que no afectan la comprensión. (3 pts)", d2: "Formato descuidado o poco aprovechado; redacción confusa y presentación oral con vacilaciones notables. (2 pts)", d1: "Desorganización severa, errores de redacción continuos y presentación oral incomprensible. (1 pt)" },
    { id: "Creatividad y pertinencia", d4: "Soluciones originales, contextualizadas, viables con recursos disponibles y adaptadas a la diversidad del estudiantado. (4 pts)", d3: "Propuestas creativas y viables para el entorno, atendiendo a la mayoría de las necesidades detectadas. (3 pts)", d2: "Propuestas convencionales, poco creativas o con limitada adaptabilidad al entorno institucional. (2 pts)", d1: "Propuestas inviables, repetitivas o ajenas a las posibilidades de la institución. (1 pt)" },
    { id: "Trabajo colaborativo", d4: "Co-responsabilidad demostrada, roles rotativos funcionales, apoyo mutuo visible y participación equitativa en la defensa del producto. (4 pts)", d3: "Trabajo en equipo evidente con roles definidos y aportes compartidos, con pequeños desequilibrios en la ejecución. (3 pts)", d2: "Participación desigual en el equipo; concentración de responsabilidades en uno o dos integrantes. (2 pts)", d1: "Falta total de coordinación y división del trabajo; evidencia de trabajo individual fragmentado. (1 pt)" }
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
        apoyo: String(coincidencia.apoyo || coincidencia.necesita_mejora || coincidencia.nivel1 || ct.d1).trim()
      }
    }

    return {
      criterio: ct.id,
      destacado: ct.d4,
      esperado: ct.d3,
      proceso: ct.d2,
      apoyo: ct.d1
    }
  })
}

// Fallback directo sin clichés ni códigos pegados en el texto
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
  const esSociales = norm.includes('SOCIALES') || norm.includes('HISTORIA') || norm.includes('CIUDADANÍA') || norm.includes('FILOSOFÍA')
  const esEca = norm.includes('ARTÍSTICA') || norm.includes('ECA') || norm.includes('ARTE')
  const esMate = norm.includes('MATEMÁTICA') || norm.includes('MATEMATICA')
  const esEdFisica = norm.includes('FÍSICA') && norm.includes('EDUCACIÓN')
  const esIngles = norm.includes('INGLÉS') || norm.includes('ENGLISH') || norm.includes('EXTRANJERO') || norm.includes('EFL')

  const decLimpio = decs.map(d => limpiarCodigoCurricular(d)).filter(Boolean)
  const procLimpio = procs.map(p => limpiarCodigoCurricular(p)).filter(Boolean)
  const actLimpio = acts.map(a => limpiarCodigoCurricular(a)).filter(Boolean)

  const saberDec = decLimpio[0] || `los contenidos fundamentales de ${asig}`
  const saberProc = procLimpio[0] || `la aplicación procedimental de ${asig}`
  const saberAct = actLimpio[0] || `el trabajo cooperativo y el cuidado del entorno escolar`

  if (esCiencias && !esEdFisica) {
    return [
      {
        fase_titulo: "1. Planificación",
        pregunta_orientadora: "¿Qué vamos a investigar y para qué?",
        resultado_fase: "Propósito, desafío y preguntas",
        actividades: `• Explorar directamente el entorno escolar con lupa y bitácora para registrar zonas verdes, plantas, exposición solar y pequeños seres vivos.\n• Formular preguntas investigativas de campo sobre la función de ${saberDec} y acordar las fichas biológicas que aportará la materia al "${productoFinal}".`,
        recursos: "Bitácora de equipo, ficha de observación in situ, lupa, plano simple del patio escolar, frascos para muestras."
      },
      {
        fase_titulo: "2. Organización e investigación",
        pregunta_orientadora: "¿Cómo vamos a hacerlo?",
        resultado_fase: "Plan de trabajo",
        actividades: `• Elaborar instrumentos de indagación: ficha de conteo de especies, registro de temperatura/sombra y guía de observación de campo.\n• Recolectar hojas caídas y muestras del terreno durante los recreos, catalogando datos sobre ${saberDec} en tablas de registro.`,
        recursos: "Fichas de conteo, bolsas de recolección de muestras, termómetro simple, libreta de campo, guantes."
      },
      {
        fase_titulo: "3. Ejecución e integración de saberes",
        pregunta_orientadora: "¿Cómo resolvemos el desafío?",
        resultado_fase: "Producto + evidencias",
        actividades: `• Montar muestras en portaobjetos y comparar estructuras biológicas aplicando ${saberProc} con lupa o microscopio para fundamentar el bienestar ambiental.\n• Redactar y maquetar la sección técnica de Ciencias Naturales dentro del "${productoFinal}" (infografías de flora, fauna y microambientes).\n• Validar el borrador de la sección con docentes y pares para verificar la exactitud de las afirmaciones científicas.`,
        recursos: "Microscopio escolar o lupa de mano, portaobjetos, láminas didácticas, plantilla del folleto, lista de cotejo de validación."
      },
      {
        fase_titulo: "4. Socialización, presentación y difusión",
        pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?",
        resultado_fase: "Presentación del producto",
        actividades: `• Elaborar tarjetas de apoyo mnemotécnico y ensayar la sustentación oral de las evidencias biológicas recolectadas.\n• Demostrar y defender públicamente la sección de Ciencias Naturales ante la comunidad escolar durante la feria del proyecto.`,
        recursos: `"${productoFinal}" terminado, cartel de exhibición, tarjetas de apoyo visual, fichas de retroalimentación.`
      },
      {
        fase_titulo: "5. Evaluación, reflexión y metacognición",
        pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?",
        resultado_fase: "Metacognición y compromisos",
        actividades: `• Autoevaluar los aprendizajes logrados mediante la rúbrica disciplinar analítica sobre ${saberDec}.\n• Redactar un compromiso personal sobre ${saberAct} para conservar los espacios verdes y archivar las fichas de campo en el portafolio.`,
        recursos: "Rúbrica analítica disciplinar, cuestionario de reflexión metacognitiva, portafolio de equipo."
      }
    ]
  }

  if (esSociales) {
    return [
      {
        fase_titulo: "1. Planificación",
        pregunta_orientadora: "¿Qué vamos a investigar y para qué?",
        resultado_fase: "Propósito, desafío y preguntas",
        actividades: `• Observar in situ las dinámicas de convivencia en los patios para identificar situaciones de exclusión, ocupación desigual o roces interpersonales.\n• Plantear preguntas de indagación sobre cómo los principios de ${saberDec} fundamentan la creación de espacios justos y democráticos.`,
        recursos: "Bitácora de equipo, libreta de notas de campo, mapa del patio escolar, tarjetas de preguntas investigativas."
      },
      {
        fase_titulo: "2. Organización e investigación",
        pregunta_orientadora: "¿Cómo vamos a hacerlo?",
        resultado_fase: "Plan de trabajo",
        actividades: `• Diseñar una encuesta breve y una guía de observación de campo sobre el uso equitativo del patio y la resolución de conflictos.\n• Aplicar el sondeo a estudiantes de diversos cursos durante los recreos, tabulando causas de disputa y niveles de participación por género.`,
        recursos: "Modelos de encuesta breve impresos, tablas de registro de actores sociales, libreta de campo."
      },
      {
        fase_titulo: "3. Ejecución e integración de saberes",
        pregunta_orientadora: "¿Cómo resolvemos el desafío?",
        resultado_fase: "Producto + evidencias",
        actividades: `• Analizar los datos del diagnóstico aplicando categorías históricas y sociales de ${saberProc} (causas, consecuencias, actores y acuerdos).\n• Redactar las normas y propuestas de convivencia activa para la sección de Ciencias Sociales en el "${productoFinal}".\n• Validar las recomendaciones con estudiantes usuarios mediante una ronda de lectura crítica y ajustar el contenido.`,
        recursos: "Matrices de análisis causal, plantilla de maquetación del folleto, lista de cotejo de validación."
      },
      {
        fase_titulo: "4. Socialización, presentación y difusión",
        pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?",
        resultado_fase: "Presentación del producto",
        actividades: `• Estructurar el discurso oral sobre los acuerdos de convivencia y ensayar la sustentación con tarjetas de apoyo.\n• Presentar las propuestas de recreación inclusiva ante la comunidad educativa, promoviendo la firma del acta de compromisos.`,
        recursos: `"${productoFinal}" impreso, acta de compromisos escolares, guion de sustentación oral.`
      },
      {
        fase_titulo: "5. Evaluación, reflexión y metacognición",
        pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?",
        resultado_fase: "Metacognición y compromisos",
        actividades: `• Autoevaluar los desempeños alcanzados con la rúbrica analítica de la materia.\n• Redactar una reflexión metacognitiva sobre la práctica cotidiana de ${saberAct} y archivar los borradores en el portafolio.`,
        recursos: "Rúbrica analítica de Ciencias Sociales, ficha de autoevaluación, portafolio de equipo."
      }
    ]
  }

  if (esEca) {
    return [
      {
        fase_titulo: "1. Planificación",
        pregunta_orientadora: "¿Qué vamos a investigar y para qué?",
        resultado_fase: "Propósito, desafío y preguntas",
        actividades: `• Recorrer el patio escolar realizando bocetos rápidos de texturas, luz, zonas saturadas y elementos visuales existentes.\n• Acordar en la bitácora la paleta cromática accesible, tipografía legible y referentes estéticos vinculados a ${saberDec}.`,
        recursos: "Cuaderno de bocetos, lápices de grafito, cámara o teléfono para registro fotográfico, carta de colores."
      },
      {
        fase_titulo: "2. Organización e investigación",
        pregunta_orientadora: "¿Cómo vamos a hacerlo?",
        resultado_fase: "Plan de trabajo",
        actividades: `• Elaborar una ficha técnica de referentes visuales para registrar autoría, estilo y pertinencia de señaléticas o murales a incorporar.\n• Seleccionar y catalogar iconografía universal y texturas visuales que faciliten la accesibilidad DUA en el diseño del producto.`,
        recursos: "Fichas de registro de fuentes visuales, revistas o catálogo digital de señalética, croquis del patio."
      },
      {
        fase_titulo: "3. Ejecución e integración de saberes",
        pregunta_orientadora: "¿Cómo resolvemos el desafío?",
        resultado_fase: "Producto + evidencias",
        actividades: `• Diseñar los croquis conceptuales y pictogramas aplicando ${saberProc} con colores contrastantes y formatos accesibles.\n• Maquetar y ensamblar físicamente las 4 páginas del folleto A4 del "${productoFinal}", distribuyendo armónicamente textos e imágenes.\n• Realizar una prueba de legibilidad visual con compañeros de otros grados y ajustar el contraste y la diagramación.`,
        recursos: "Plantilla A4 doblada por la mitad, marcadores, reglas, papel de dibujo, lista de cotejo de validación visual."
      },
      {
        fase_titulo: "4. Socialización, presentación y difusión",
        pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?",
        resultado_fase: "Presentación del producto",
        actividades: `• Preparar la exhibición visual del producto montando un stand o panel demostrativo con los bocetos y el folleto final.\n• Explicar a los visitantes las decisiones de diseño estético, paleta de colores e iconografía aplicadas en el folleto.`,
        recursos: `"${productoFinal}" impreso, paneles o carteles de exhibición visual, guion de presentación.`
      },
      {
        fase_titulo: "5. Evaluación, reflexión y metacognición",
        pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?",
        resultado_fase: "Metacognición y compromisos",
        actividades: `• Evaluar el acabado artístico y la accesibilidad del producto mediante la rúbrica disciplinar.\n• Reflexionar sobre el papel del arte como transformador de la convivencia (${saberAct}) y archivar los bocetos en el portafolio.`,
        recursos: "Rúbrica analítica de ECA, formato de compromisos artísticos, portafolio de equipo."
      }
    ]
  }

  if (esMate) {
    return [
      {
        fase_titulo: "1. Planificación",
        pregunta_orientadora: "¿Qué vamos a investigar y para qué?",
        resultado_fase: "Propósito, desafío y banco de preguntas",
        actividades: `• Inspeccionar el patio con instrumentos métricos para planificar el levantamiento de medidas de canchas, caminerías y áreas libres.\n• Formular preguntas matemáticas sobre la densidad de ocupación por estudiante y la superficie requerida para actividades seguras.`,
        recursos: "Cinta métrica de 30 o 50 metros, flexómetro, plano cuadriculado del patio, calculadora, bitácora de registro."
      },
      {
        fase_titulo: "2. Organización e investigación",
        pregunta_orientadora: "¿Cómo vamos a hacerlo?",
        resultado_fase: "Plan de trabajo",
        actividades: `• Diseñar una tabla de registro de medidas perimétricas y muestreo de aforos estudiantiles durante los recreos.\n• Medir en el terreno las dimensiones de cada zona del patio y registrar la cantidad de alumnos que ocupan cada sector en horas pico.`,
        recursos: "Fichas de medición métrica, tablas de frecuencias, cinta métrica, cronómetro, libreta de campo."
      },
      {
        fase_titulo: "3. Ejecución e integración de saberes",
        pregunta_orientadora: "¿Cómo resolvemos el desafío?",
        resultado_fase: "Producto + evidencias",
        actividades: `• Calcular áreas, perímetros, porcentajes de aforo y densidades aplicando ${saberProc} para optimizar el espacio disponible.\n• Elaborar un plano a escala acotado y tablas estadísticas comparativas para la sección matemática del "${productoFinal}".\n• Validar con docentes del área los cálculos de escalas, superficies y porcentajes antes de la diagramación final.`,
        recursos: "Juego geométrico, papel milimetrado, calculadora científica, plantilla del folleto, tabla de validación."
      },
      {
        fase_titulo: "4. Socialización, presentación y difusión",
        pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?",
        resultado_fase: "Presentación del producto",
        actividades: `• Preparar tarjetas de apoyo numérico para sustentar la viabilidad métrica del rediseño espacial propuesto.\n• Exponer los gráficos estadísticos y el plano a escala durante la feria escolar demostrando la redistribución equitativa del patio.`,
        recursos: `Plano a escala ampliado, gráficos estadísticos impresos, "${productoFinal}", tarjetas mnemotécnicas.`
      },
      {
        fase_titulo: "5. Evaluación, reflexión y metacognición",
        pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?",
        resultado_fase: "Metacognición y compromisos",
        actividades: `• Autoevaluar con la rúbrica disciplinar la exactitud de los cálculos métricos y la interpretación estadística realizada.\n• Reflexionar sobre la importancia del rigor matemático y la honestidad en el manejo de datos empíricos (${saberAct}).`,
        recursos: "Rúbrica analítica de Matemática, cuestionario de reflexión, portafolio de memorias de cálculo."
      }
    ]
  }

  if (esIngles) {
    return [
      {
        fase_titulo: "1. Planificación",
        pregunta_orientadora: "¿Qué vamos a investigar y para qué?",
        resultado_fase: "Propósito, desafío y preguntas",
        language_focus: "Wh- questions for inquiry, descriptive adjectives for school spaces, modal verbs (can, should, must).",
        actividades: `• Tour the schoolyard taking observational notes in English about spatial interactions, games, and recreation habits.\n• Draft inquiry questions in English regarding how ${saberDec} can be communicated bilingually in the "${productoFinal}".`,
        recursos: "Team logbook, English inquiry flashcards, yard map, vocabulary sticky notes."
      },
      {
        fase_titulo: "2. Organización e investigación",
        pregunta_orientadora: "¿Cómo vamos a hacerlo?",
        resultado_fase: "Plan de trabajo",
        language_focus: "Simple present and continuous for field actions, vocabulary of nature, sports, and coexistence.",
        actividades: `• Design a bilingual inquiry checklist to register spatial use, active zones, and safety conditions during recess.\n• Collect field data, photograph key areas, and organize vocabulary related to ${saberDec} into classified lexical banks.`,
        recursos: "Bilingual observation checklist, English-Spanish dictionary, clipboard, field notebook."
      },
      {
        fase_titulo: "3. Ejecución e integración de saberes",
        pregunta_orientadora: "¿Cómo resolvemos el desafío?",
        resultado_fase: "Producto + evidencias",
        language_focus: "Imperatives for rules and guidelines, sequence connectors (first, next, furthermore, finally).",
        actividades: `• Write illustrated bilingual recommendations and slogans applying ${saberProc} to promote an active and safe yard.\n• Layout the English section within the "${productoFinal}" and run a peer-editing workshop to verify grammar and clarity.`,
        recursos: `Draft layout template for "${productoFinal}", colored pens, editing checklist.`
      },
      {
        fase_titulo: "4. Socialización, presentación y difusión",
        pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?",
        resultado_fase: "Presentación del producto",
        language_focus: "Formal speech connectors (Good morning, our project aims to..., In conclusion), courteous rejoinders.",
        actividades: `• Rehearse oral speech using cue cards to explain the English section of the product clearly and confidently.\n• Present the bilingual proposals to students, teachers, and visitors during the showcase, answering audience questions.`,
        recursos: `Printed "${productoFinal}", cue cards, presentation display board.`
      },
      {
        fase_titulo: "5. Evaluación, reflexión y metacognición",
        pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?",
        resultado_fase: "Metacognición y compromisos",
        language_focus: "Evaluative phrases (I learned that..., We improved on...), past reflective statements.",
        actividades: `• Self-assess English communicative performance using the rubric to check vocabulary and grammatical accuracy.\n• Write a short personal reflection in the portfolio regarding the value of ${saberAct} in team achievements.`,
        recursos: "English analytical rubric, reflection worksheet, team portfolio."
      }
    ]
  }

  // LENGUA Y LITERATURA / EDUCACIÓN FÍSICA / OTRAS MATERIAS
  return [
    {
      fase_titulo: "1. Planificación",
      pregunta_orientadora: "¿Qué vamos a investigar y para qué?",
      resultado_fase: "Propósito, desafío y preguntas",
      actividades: `• Explorar de manera directa el entorno escolar identificando situaciones reales comunicativas o motrices vinculadas a ${saberDec}.\n• Formular un banco de preguntas investigativas y delimitar en la bitácora los componentes específicos a aportar al "${productoFinal}".`,
      recursos: "Bitácora de equipo, ficha de exploración diagnóstica, libreta de apuntes."
    },
    {
      fase_titulo: "2. Organización e investigación",
      pregunta_orientadora: "¿Cómo vamos a hacerlo?",
      resultado_fase: "Plan de trabajo",
      actividades: `• Diseñar guías de entrevista estructurada o fichas de registro de pruebas físicas/comunicativas sobre ${saberDec}.\n• Aplicar los instrumentos durante los recreos o tiempos de clase, registrando testimonios o mediciones del desempeño en planillas.`,
      recursos: "Guías de entrevista impresas, cronómetro o grabadora de audio, fichas de registro."
    },
    {
      fase_titulo: "3. Ejecución e integración de saberes",
      pregunta_orientadora: "¿Cómo resolvemos el desafío?",
      resultado_fase: "Producto + evidencias",
      actividades: `• Redactar los artículos formativos, pautas de juego o reglamentos inclusivos aplicando las destrezas de ${saberProc}.\n• Maquetar y diagramar la sección de ${asig} en el "${productoFinal}", verificando la claridad del mensaje y la cohesión textual.\n• Validar el borrador con lectores de otros cursos y corregir el estilo y la diagramación según sus observaciones.`,
      recursos: `Plantilla del folleto, borradores de texto, diccionario escolar, lista de cotejo de corrección.`
    },
    {
      fase_titulo: "4. Socialización, presentación y difusión",
      pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?",
      resultado_fase: "Presentación del producto",
      actividades: `• Elaborar tarjetas de apoyo mnemotécnico y ensayar la oratoria/demostración práctica cuidando la modulación y la claridad.\n• Exponer y difundir el "${productoFinal}" ante la comunidad educativa durante la feria escolar, explicando las recomendaciones.`,
      recursos: `"${productoFinal}" impreso, tarjetas de apoyo oral, cartel o circuito demostrativo.`
    },
    {
      fase_titulo: "5. Evaluación, reflexión y metacognición",
      pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?",
      resultado_fase: "Metacognición y compromisos",
      actividades: `• Autoevaluar los aprendizajes alcanzados mediante la aplicación de la rúbrica disciplinar analítica.\n• Redactar una reflexión metacognitiva sobre la importancia de practicar ${saberAct} y archivar las evidencias en el portafolio.`,
      recursos: "Rúbrica analítica disciplinar, ficha de reflexión personal, portafolio de equipo."
    }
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
      apoyo: `No demuestra comprensión de los conceptos básicos o requiere acompañamiento continuo para identificarlos. (1 pt)`
    },
    {
      criterio: `2. Precisión Procedimental y Técnica (${procPrincipal.substring(0, 42)})`,
      destacado: `Ejecuta con excelencia y rigurosidad los procedimientos de ${procPrincipal} en la elaboración de sus tareas. (4 pts)`,
      esperado: `Desarrolla correctamente las tareas procedimentales aplicando ${procPrincipal} con pequeños detalles de forma. (3 pts)`,
      en_proceso: `Ejecuta los procedimientos de forma incompleta o con errores técnicos en la aplicación práctica. (2 pts)`,
      apoyo: `No logra ejecutar las tareas procedimentales requeridas o necesita guía paso a paso. (1 pt)`
    },
    {
      criterio: `3. Aplicación Directa al Producto Final ("${productoFinal.substring(0, 30)}")`,
      destacado: `La sección de ${asig} aporta evidencias concretas, verificadas y de alta calidad visual al "${productoFinal}". (4 pts)`,
      esperado: `Aporta una sección completa, ordenada y pertinente dentro del "${productoFinal}". (3 pts)`,
      en_proceso: `La sección luce desarticulada del producto común o presenta descuidos en la presentación. (2 pts)`,
      apoyo: `Entrega una sección incompleta o que no aporta a la solución del desafío común. (1 pt)`
    },
    {
      criterio: `4. Actitud Colaborativa y Reflexión Metacognitiva (${actPrincipal.substring(0, 35)})`,
      destacado: `Cumple sus roles de equipo con responsabilidad activa, evidencia ${actPrincipal} y reflexiona a profundidad en la Fase 5. (4 pts)`,
      esperado: `Cumple sus responsabilidades en el equipo y completa una reflexión metacognitiva adecuada. (3 pts)`,
      en_proceso: `Participación irregular en las tareas del equipo o reflexión metacognitiva superficial. (2 pts)`,
      apoyo: `Requiere intervención constante del docente para colaborar con sus pares y reflexionar. (1 pt)`
    }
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
      bloquesManuales 
    } = body

    const gradoFinal = grado || grado_curso || '8vo Grado EGB'
    const semanasFinal = Number(numero_semanas || noSemanas || 2)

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
        const parsed = JSON.parse(resIa.replace(/```json/g, '').replace(/```/g, '').trim())
        return NextResponse.json(parsed)
      } catch (e) {
        return NextResponse.json({
          titulo: titulo || `Espacios Seguros y Convivencia Activa`,
          situacion_aprendizaje: situacion_aprendizaje || `En la institución educativa se aborda la necesidad de conectar los saberes para rediseñar espacios y resolver problemáticas del entorno.`,
          desafio: desafio || `¿Cómo integramos los conocimientos de nuestras asignaturas para proponer soluciones verificadas y viables?`,
          producto: producto || `Guía de Convivencia y Rediseño de Espacios en Folleto Físico A4 de 4 páginas`
        })
      }
    }

    // =========================================================================
    // 2. PROYECTO INTERDISCIPLINAR COMPLETO (MODELO MINISTERIAL OFICIAL CNC)
    // =========================================================================
    if (tipo === 'cnc_proyecto' || tipoModelo === 'cnc_proyecto') {
      const materiasLista = (materias_participantes && materias_participantes.length > 0) 
        ? materias_participantes 
        : ['Lengua y Literatura', 'Ciencias Naturales', 'Ciencias Sociales', 'Educación Cultural y Artística', 'Matemática', 'Educación Física', 'Lengua Extranjera - English']

      const desgloseSeguro: any[] = Array.isArray(desglose_curricular_interdisciplinar) && desglose_curricular_interdisciplinar.length > 0
        ? desglose_curricular_interdisciplinar
        : materiasLista.map((m: string) => {
            const compObj = competencias_a_evaluar?.find((c: any) => c.asignatura === m)
            return {
              asignatura: m,
              competencia: compObj?.competencia || `Desarrollar y aplicar destrezas de ${m} orientadas al proyecto.`,
              indicadores: compObj?.indicadores_disponibles || [],
              declarativos: compObj?.declarativos_disponibles || [],
              procedimentales: compObj?.procedimentales_disponibles || [],
              actitudinales: compObj?.actitudinales_disponibles || []
            }
          })

      const productoNombre = producto || "Guía de Convivencia y Recreación Activa 'Patios en Armonía' (folleto de 4 páginas en formato A4 doblado por la mitad)"
      const tituloNombre = titulo || 'Espacios Seguros y Convivencia Activa: rediseñando los patios escolares para el bienestar y la inclusión'
      const desafioNombre = desafio || '¿Cómo podemos rediseñar los espacios escolares para fomentar una convivencia pacífica, inclusiva y saludable?'

      const matrizCurricularOficial = materiasLista.map((m: string) => {
        const itemDesglose = desgloseSeguro.find(d => d.asignatura.toUpperCase() === m.toUpperCase())
        const itemComp = competencias_a_evaluar?.find((c: any) => c.asignatura.toUpperCase() === m.toUpperCase())

        const indsRaw = Array.isArray(itemDesglose?.indicadores) && itemDesglose.indicadores.length > 0 
          ? itemDesglose.indicadores 
          : (Array.isArray(itemComp?.indicadores_disponibles) ? itemComp.indicadores_disponibles : [itemComp?.indicador || ''])

        const decsRaw = Array.isArray(itemDesglose?.declarativos) && itemDesglose.declarativos.length > 0 
          ? itemDesglose.declarativos 
          : (Array.isArray(itemComp?.declarativos_disponibles) ? itemComp.declarativos_disponibles : [itemComp?.declarativo || ''])

        const procsRaw = Array.isArray(itemDesglose?.procedimentales) && itemDesglose.procedimentales.length > 0 
          ? itemDesglose.procedimentales 
          : (Array.isArray(itemComp?.procedimentales_disponibles) ? itemComp.procedimentales_disponibles : [itemComp?.procedimental || ''])

        const actsRaw = Array.isArray(itemDesglose?.actitudinales) && itemDesglose.actitudinales.length > 0 
          ? itemDesglose.actitudinales 
          : (Array.isArray(itemComp?.actitudinales_disponibles) ? itemComp.actitudinales_disponibles : [itemComp?.actitudinal || ''])

        const indTexto = indsRaw.join('\n')
        const aporteTexto = `Aporte: Sostiene la elaboración de la sección de ${m} dentro de '${productoNombre}', aportando evidencias y datos empíricos de campo.`

        return {
          asignatura: m,
          competencias_especificas: itemDesglose?.competencia || itemComp?.competencia || `Competencia oficial de ${m}`,
          indicadores_evaluacion: `${indTexto}\n${aporteTexto}`,
          saberes_declarativos: decsRaw.join('\n'),
          saberes_procedimentales: procsRaw.join('\n'),
          saberes_actitudinales: actsRaw.join('\n')
        }
      })

      const desgloseCurricularDetallado = desgloseSeguro.map((d: any, idx: number) => {
        const decLimpio = Array.isArray(d.declarativos) ? d.declarativos.map((s: string) => limpiarCodigoCurricular(s)).filter(Boolean) : []
        const procLimpio = Array.isArray(d.procedimentales) ? d.procedimentales.map((s: string) => limpiarCodigoCurricular(s)).filter(Boolean) : []
        const actLimpio = Array.isArray(d.actitudinales) ? d.actitudinales.map((s: string) => limpiarCodigoCurricular(s)).filter(Boolean) : []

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
      }).join('\n')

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
   - Prohibido iniciar actividades con frases vacías como: "Analizar el desafío...", "Implicación DUA:...", "Representación DUA:...".
   - No cites códigos curriculares (ej. "CE.CN.4.1", "I.M.4.2.1") dentro del texto de las actividades de aula; describe la acción real que realiza el estudiante.
   - Cada materia debe reflejar su naturaleza empírica:
     * Ciencias Naturales: recolección de muestras biológicas, lupas, microscopía, registro de variables ambientales, diseño de fichas biológicas para el producto.
     * Ciencias Sociales: aplicación de categorías de derechos/igualdad, diseño de encuestas sobre participación y exclusión, análisis causal de conflictos y propuestas de convivencia.
     * ECA: bocetos in situ, definición de paleta cromática accesible, iconografía, tipografía legible y maquetación visual del producto físico.
     * Matemática: mediciones de campo con cinta métrica, cálculo de áreas/perímetros, optimización mediante productos notables/factorización, tablas de frecuencias estadísticas y planos a escala.
     * Lengua y Literatura: entrevistas a actores escolares, redacción sintética de textos/normas, corrección de estilo y oratoria.
     * Educación Física: testeo motriz, registro de sensaciones físicas, diseño y prueba de circuitos activos, juegos inclusivos y acuerdos de seguridad corporal.
     * Lengua Extranjera - English: redacción 100% en inglés con inclusión obligatoria de columna 'Language focus' (fórmulas comunicativas, conectores y vocabulario clave).
2. APORTE CURRICULAR EXPLÍCITO: En cada Indicador de Evaluación incluye el campo 'Aporte:', detallando cómo esa destreza sostiene técnicamente el producto final.
3. FASES DEL PROYECTO (10 Días):
   - Fase 1. Planificación (Semana 1): Propósito, desafío y preguntas.
   - Fase 2. Organización e investigación (Semana 1): Plan de trabajo.
   - Fase 3. Ejecución e integración de saberes (Semana 2): Producto + evidencias.
   - Fase 4. Socialización, presentación y difusión (Semana 2): Presentación del producto.
   - Fase 5. Evaluación, reflexión y metacognición: Metacognición y compromisos.
4. SISTEMA DUAL DE EVALUACIÓN:
   - Rúbrica Disciplinar: 4 criterios sobre 16 puntos convertidos con la fórmula: Calificación disciplinar = (puntaje obtenido ÷ 16) × 10.
   - Rúbrica Interdisciplinar: 6 criterios transversales sobre 24 puntos convertidos con la fórmula: Calificación interdisciplinar = (puntaje obtenido ÷ 24) × 10.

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
    { "dia": "Día 1 · Lunes", "fase": "1. Planificación", "actividad_integradora": "Lanzamiento del desafío y acuerdos de equipo: Presentación del reto vivencial, conformación de equipos cooperativos de 3 a 4 integrantes con roles rotativos y levantamiento de acuerdos y preguntas de indagación.", "producto_dia": "Acta de acuerdos, equipos conformados y banco de preguntas de investigación." },
    { "dia": "Día 2 · Martes", "fase": "2. Organización e investigación", "actividad_integradora": "Plan de trabajo e instrumentos de indagación: Elaboración del cronograma interno, asignación de tareas por rol y diseño de instrumentos de recolección (fichas de campo, encuestas, tablas métricas).", "producto_dia": "Plan de trabajo e instrumentos de indagación listos y validados." },
    { "dia": "Día 3 · Miércoles", "fase": "2. Organización e investigación", "actividad_integradora": "Recogida de datos en el entorno escolar: Aplicación de fichas de observación directa, entrevistas, medición de espacios y recolección de muestras biológicas o datos estadísticos.", "producto_dia": "Registro de observación, bitácora de campo y tabulación inicial." },
    { "dia": "Día 4 · Jueves", "fase": "3. Ejecución e integración de saberes", "actividad_integradora": "Análisis interdisciplinar del diagnóstico: Procesamiento matemático de datos, correlación con bienestar físico y celular, análisis sociocrítico y redacción de hallazgos.", "producto_dia": "Informe diagnóstico con tablas estadísticas, cálculos y hallazgos redactados." },
    { "dia": "Día 5 · Viernes", "fase": "3. Ejecución e integración de saberes", "actividad_integradora": "Diseño conceptual y zonificación espacial: Creación de bocetos visuales, croquis del espacio a escala, formulación de actividades/juegos inclusivos y lemas clave en inglés.", "producto_dia": "Mapa de zonificación, croquis a escala y fichas de propuestas técnicas." },
    { "dia": "Día 6 · Lunes", "fase": "3. Ejecución e integración de saberes", "actividad_integradora": "Redacción y maquetación del producto final: Ensamble físico/editorial del producto (folleto, mural o diorama), redacción sintética por áreas, tipografía legible y paleta de colores.", "producto_dia": "Borrador avanzado del producto interdisciplinar ensamblado." },
    { "dia": "Día 7 · Martes", "fase": "3. Ejecución e integración de saberes", "actividad_integradora": "Validación con usuarios y ajuste final: Prueba del producto con pares y docentes, recojo de observaciones sobre claridad y pertinencia, y corrección técnica del producto.", "producto_dia": "Versión final del producto ajustada tras retroalimentación." },
    { "dia": "Día 8 · Miércoles", "fase": "4. Socialización, presentación y difusión", "actividad_integradora": "Preparación de la socialización: Redacción del guion oral de exposición colectiva, asignación de turnos, elaboración de tarjetas mnemotécnicas y ensayo de la defensa.", "producto_dia": "Guion estructurado y tarjetas de apoyo para la sustentación." },
    { "dia": "Día 9 · Jueves", "fase": "4. Socialización, presentación y difusión", "actividad_integradora": "Socialización y difusión del proyecto: Presentación formal del producto ante la comunidad educativa, demostración práctica/feria y firma de acuerdos institucionales.", "producto_dia": "Producto final exhibido/entregado y acta comunitaria de socialización." },
    { "dia": "Día 10 · Viernes", "fase": "5. Evaluación, reflexión y metacognición", "actividad_integradora": "Evaluación, reflexión y compromisos: Aplicación de rúbricas analíticas disciplinares e interdisciplinares, autoevaluación, coevaluación y redacción de compromisos para el portafolio.", "producto_dia": "Rúbricas calificadas, acta de metacognición y compromisos firmados." }
  ],
  "actividades_por_materia": [
    {
      "asignatura": "Nombre Exacto de la Materia",
      "fases": [
        {
          "fase_titulo": "1. Planificación",
          "pregunta_orientadora": "¿Qué vamos a investigar y para qué?",
          "resultado_fase": "Propósito, desafío y preguntas",
          "actividades": "• Acción concreta de observación/diagnóstico con la mirada disciplinar.\\n• Formulación del banco de preguntas y delimitación del aporte al producto.",
          "recursos": "Bitácora de equipo, ficha de observación, plano escolar, recursos específicos de la materia."
        },
        {
          "fase_titulo": "2. Organización e investigación",
          "pregunta_orientadora": "¿Cómo vamos a hacerlo?",
          "resultado_fase": "Plan de trabajo",
          "actividades": "• Diseño y calibración de instrumentos de recolección propios del área.\\n• Toma de datos, muestras o evidencias en el terreno escolar.",
          "recursos": "Modelos de fichas, encuestas impresas, libreta de campo, instrumentos de medición/observación."
        },
        {
          "fase_titulo": "3. Ejecución e integración de saberes",
          "pregunta_orientadora": "¿Cómo resolvemos el desafío?",
          "resultado_fase": "Producto + evidencias",
          "actividades": "• Análisis técnico de datos aplicando los procedimientos seleccionados.\\n• Redacción y ensamble de la sección asignada a la materia en el producto final.\\n• Validación con pares y corrección de observaciones.",
          "recursos": "Plantilla del producto, fichas de análisis, materiales de maquetación, lista de cotejo de validación."
        },
        {
          "fase_titulo": "4. Socialización, presentación y difusión",
          "pregunta_orientadora": "¿Qué descubrimos y cómo lo comunicamos?",
          "resultado_fase": "Presentación del producto",
          "actividades": "• Preparación del discurso oral, demostración técnica y apoyos visuales.\\n• Sustentación del componente disciplinar ante el público escolar.",
          "recursos": "Producto final impreso, guion de presentación, tarjetas de apoyo, cartel de exhibición."
        },
        {
          "fase_titulo": "5. Evaluación, reflexión y metacognición",
          "pregunta_orientadora": "¿Qué aprendimos y qué podemos mejorar?",
          "resultado_fase": "Metacognición y compromisos",
          "actividades": "• Autoevaluar con la rúbrica disciplinar.\\n• Reflexión sobre los valores actitudinales y archivo en el portafolio.",
          "recursos": "Rúbrica analítica disciplinar, ficha de reflexión, portafolio de equipo."
        }
      ]
    }
  ],
  "rubricas_disciplinares_por_materia": [
    {
      "asignatura": "Nombre Exacto de la Materia",
      "indicador": "Código y texto oficial con aporte al producto",
      "formula": "Calificación disciplinar = (puntaje obtenido ÷ 16) × 10",
      "criterios": [
        {
          "criterio": "Criterio 1: Dominio Conceptual",
          "destacado": "Descriptor con rigor teórico total y aplicación contextual (4 pts)",
          "esperado": "Descriptor con comprensión adecuada y errores menores (3 pts)",
          "proceso": "Descriptor con confusiones conceptuales parciales (2 pts)",
          "apoyo": "Descriptor sin comprensión de nociones básicas (1 pt)"
        },
        {
          "criterio": "Criterio 2: Precisión Procedimental",
          "destacado": "Descriptor con ejecución técnica y metodológica impecable (4 pts)",
          "esperado": "Descriptor con desarrollo procedimental correcto (3 pts)",
          "proceso": "Descriptor con errores técnicos o ejecución incompleta (2 pts)",
          "apoyo": "Descriptor sin logro de los procedimientos requeridos (1 pt)"
        },
        {
          "criterio": "Criterio 3: Aplicación al Producto Final",
          "destacado": "Descriptor del aporte concreto al producto, verificado y de alta calidad (4 pts)",
          "esperado": "Descriptor de aporte completo, pertinente y ordenado (3 pts)",
          "proceso": "Descriptor de sección desarticulada o descuidos formales (2 pts)",
          "apoyo": "Descriptor de sección incompleta o desvinculada (1 pt)"
        },
        {
          "criterio": "Criterio 4: Actitud y Metacognición",
          "destacado": "Descriptor de liderazgo en roles rotativos, empatía y reflexión profunda (4 pts)",
          "esperado": "Descriptor de cumplimiento de roles y reflexión básica (3 pts)",
          "proceso": "Descriptor de trabajo irregular en equipo o reflexión superficial (2 pts)",
          "apoyo": "Descriptor de dependencia de terceros y falta de autocrítica (1 pt)"
        }
      ]
    }
  ],
  "rubrica_interdisciplinar": [
    { "criterio": "Integración de aprendizajes", "destacado": "La propuesta integra de forma explícita, coherente y articulada aprendizajes de las asignaturas participantes en sus secciones, datos, textos, imágenes y propuestas, evidenciando conexiones conceptuales y metodológicas. (4 pts)", "esperado": "Integra aprendizajes de la mayoría de las asignaturas en sus contenidos y propuestas, aunque algunas conexiones son implícitas o menos desarrolladas. (3 pts)", "proceso": "Presenta aprendizajes de algunas asignaturas de forma aislada o superficial, con escasas conexiones entre ellas y sin articularlas al propósito del producto. (2 pts)", "apoyo": "No evidencia integración de aprendizajes o lo hace de manera muy limitada, mostrando contenidos dispersos o sin relación con el producto. (1 pt)" },
    { "criterio": "Respuesta al desafío", "destacado": "Responde de forma directa, completa, innovadora y viable a la problemática central planteada en el entorno escolar, abordando todas sus aristas de manera aplicable al contexto. (4 pts)", "esperado": "Responde claramente al desafío con propuestas pertinentes que cubren la mayoría de los aspectos prioritarios, aunque alguno quede menos desarrollado. (3 pts)", "proceso": "Responde parcialmente al desafío; presenta propuestas generales o poco articuladas y omite aspectos centrales de la problemática. (2 pts)", "apoyo": "No responde al desafío planteado o lo hace de manera vaga; las propuestas no se relacionan con la realidad del entorno institucional. (1 pt)" },
    { "criterio": "Uso de evidencias", "destacado": "Sustenta todas sus propuestas con datos rigurosos, observaciones de campo, encuestas, cálculos matemáticos, fuentes consultadas y testimonios verificables. (4 pts)", "esperado": "Utiliza evidencias relevantes (datos, observaciones o fuentes) para justificar la mayoría de sus propuestas, aunque su presentación o vinculación sea parcial. (3 pts)", "proceso": "Incluye pocas evidencias o estas son débiles, descontextualizadas o escasamente relacionadas con las propuestas. (2 pts)", "apoyo": "No presenta evidencias o estas son insuficientes; las afirmaciones y propuestas carecen de respaldo empírico o documental. (1 pt)" },
    { "criterio": "Comunicación del producto", "destacado": "Presentación con formato limpio, visualmente accesible (DUA), organización clara, redacción sintética y correcta, lenguaje adecuado al público y sustentación oral fluida y coordinada. (4 pts)", "esperado": "Cumple con el formato y comunica con claridad; la organización, redacción y diseño son adecuados, con errores menores que no afectan la comprensión. (3 pts)", "proceso": "Es comprensible pero presenta desorganización, errores de redacción o diseño poco cuidado; la presentación oral es limitada o vacilante. (2 pts)", "apoyo": "No comunica claramente el mensaje; presenta desorganización severa, errores frecuentes, diseño inadecuado o exposición incomprensible. (1 pt)" },
    { "criterio": "Creatividad y pertinencia", "destacado": "Propuestas de solución originales, creativas, viables y pertinentes al contexto institucional, promoviendo soluciones novedosas adaptadas a los recursos disponibles. (4 pts)", "esperado": "Las propuestas son creativas y pertinentes al contexto; en su mayoría son viables y atienden los propósitos planteados con menor originalidad. (3 pts)", "proceso": "Presentan alguna creatividad, pero son poco viables, genéricas o parcialmente pertinentes a las condiciones reales de la institución. (2 pts)", "apoyo": "Carecen de creatividad y pertinencia; no son viables o no se relacionan con las necesidades detectadas en el diagnóstico. (1 pt)" },
    { "criterio": "Trabajo colaborativo", "destacado": "Evidencia colaboración efectiva y equitativa: roles rotativos cumplidos con corresponsabilidad, toma de decisiones conjunta y aportes visibles de cada estudiante en el ensamble y la defensa. (4 pts)", "esperado": "Muestra trabajo colaborativo con participación de la mayoría de los integrantes y roles parcialmente definidos; aportes conjuntos con leves desequilibrios. (3 pts)", "proceso": "Evidencia colaboración limitada: participación desigual, roles poco claros o escasa coordinación; la presentación concentra la voz en pocos integrantes. (2 pts)", "apoyo": "No evidencia trabajo colaborativo; producto realizado de forma fragmentada o individual sin coordinación de equipo. (1 pt)" }
  ],
  "recomendaciones_pedagogicas": [
    "Coordinación interinstitucional de tiempos para las observaciones de campo sin interrumpir la jornada pedagógica.",
    "Provisión de andamiajes DUA (plantillas prediseñadas, guías de entrevista estructuradas, formatos de cálculo y organizadores gráficos).",
    "Supervisión formativa diaria de la rotación efectiva de roles cooperativos.",
    "Enfoque sumativo procesual centrado en la calidad del producto final ensamblado y en el portafolio de evidencias, evitando pruebas teóricas aisladas."
  ]
}`

      let objetoProyecto: any = null

      try {
        const respuestaIa = await generarConIA(promptProyectoArticulado, 9500)
        const jsonLimpio = respuestaIa.replace(/```json/g, '').replace(/```/g, '').trim()
        objetoProyecto = JSON.parse(jsonLimpio)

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
            )
          }
        })

        // Saneamiento BLINDADO de Rúbricas por Asignatura (Cero celdas vacías)
        objetoProyecto.rubricas_disciplinares_por_materia = normalizarRubricasDisciplinas(
          objetoProyecto.rubricas_disciplinares_por_materia,
          materiasLista,
          desgloseSeguro,
          productoNombre
        )

        // Saneamiento BLINDADO de Rúbrica Interdisciplinar General
        objetoProyecto.rubrica_interdisciplinar = normalizarRubricaInterdisciplinar(
          objetoProyecto.rubrica_interdisciplinar || objetoProyecto.rubrica_general_producto
        )

      } catch (errorIa: any) {
        console.warn('⚠️ IA incompleta o timeout, aplicando contingencia blindada:', errorIa.message)
        
        const cronogramaFallback = [
          { dia: "Día 1 · Lunes", fase: "1. Planificación", actividad_integradora: "Lanzamiento del desafío y acuerdos de equipo: Presentación del reto vivencial, conformación de equipos cooperativos de 3 a 4 integrantes con roles rotativos y levantamiento de acuerdos y preguntas de indagación.", producto_dia: "Acta de acuerdos, equipos conformados y banco de preguntas de investigación." },
          { dia: "Día 2 · Martes", fase: "2. Organización e investigación", actividad_integradora: "Plan de trabajo e instrumentos de indagación: Elaboración del cronograma interno, asignación de tareas por rol y diseño de instrumentos de recolección (fichas de campo, encuestas, tablas métricas).", producto_dia: "Plan de trabajo e instrumentos de indagación listos y validados." },
          { dia: "Día 3 · Miércoles", fase: "2. Organización e investigación", actividad_integradora: "Recogida de datos en el entorno escolar: Aplicación de fichas de observation directa, entrevistas, medición de espacios y recolección de muestras biológicas o datos estadísticos.", producto_dia: "Registro de observación, bitácora de campo y tabulación inicial." },
          { dia: "Día 4 · Jueves", fase: "3. Ejecución e integración de saberes", actividad_integradora: "Análisis interdisciplinar del diagnóstico: Procesamiento matemático de datos, correlación con bienestar físico y celular, análisis sociocrítico y redacción de hallazgos.", producto_dia: "Informe diagnóstico con tablas estadísticas, cálculos y hallazgos redactados." },
          { dia: "Día 5 · Viernes", fase: "3. Ejecución e integración de saberes", actividad_integradora: "Diseño conceptual y zonificación espacial: Creación de bocetos visuales, croquis del espacio a escala, formulación de actividades/juegos inclusivos y lemas clave en inglés.", producto_dia: "Mapa de zonificación, croquis a escala y fichas de propuestas técnicas." },
          { dia: "Día 6 · Lunes", fase: "3. Ejecución e integración de saberes", actividad_integradora: "Redacción y maquetación del producto final: Ensamble físico/editorial del producto (folleto, mural o diorama), redacción sintética por áreas, tipografía legible y paleta de colores.", producto_dia: "Borrador avanzado del producto interdisciplinar ensamblado." },
          { dia: "Día 7 · Martes", fase: "3. Ejecución e integración de saberes", actividad_integradora: "Validación con usuarios y ajuste final: Prueba del producto con pares y docentes, recojo de observaciones sobre claridad y pertinencia, y corrección técnica del producto.", producto_dia: "Versión final del producto ajustada tras retroalimentación." },
          { dia: "Día 8 · Miércoles", fase: "4. Socialización, presentación y difusión", actividad_integradora: "Preparación de la socialización: Redacción del guion oral de exposición colectiva, asignación de turnos, elaboración de tarjetas mnemotécnicas y ensayo de la defensa.", producto_dia: "Guion estructurado y tarjetas de apoyo para la sustentación." },
          { dia: "Día 9 · Jueves", fase: "4. Socialización, presentación y difusión", actividad_integradora: "Socialización y difusión del proyecto: Presentación formal del producto ante la comunidad educativa, demostración práctica/feria y firma de acuerdos institucionales.", producto_dia: "Producto final exhibido/entregado y acta comunitaria de socialización." },
          { dia: "Día 10 · Viernes", fase: "5. Evaluación, reflexión y metacognición", actividad_integradora: "Evaluación, reflexión y compromisos: Aplicación de rúbricas analíticas disciplinares e interdisciplinares, autoevaluación, coevaluación y redacción de compromisos para el portafolio.", producto_dia: "Rúbricas calificadas, acta de metacognición y compromisos firmados." }
        ]

        const rubricaInterdisciplinarFallback = [
          { criterio: "Integración de aprendizajes", destacado: "La propuesta integra de forma explícita, coherente y articulada aprendizajes de las asignaturas participantes en sus secciones, datos, textos, imágenes y propuestas, evidenciando conexiones conceptuales y metodológicas. (4 pts)", esperado: "Integra aprendizajes de la mayoría de las asignaturas en sus contenidos y propuestas, aunque algunas conexiones son implícitas o menos desarrolladas. (3 pts)", proceso: "Presenta aprendizajes de algunas asignaturas de forma aislada o superficial, con escasas conexiones entre ellas y sin articularlas al propósito del producto. (2 pts)", apoyo: "No evidencia integración de aprendizajes o lo hace de manera muy limitada, mostrando contenidos dispersos o sin relación con el producto. (1 pt)" },
          { criterio: "Respuesta al desafío", destacado: "Responde de forma directa, completa, innovadora y viable a la problemática central planteada en el entorno escolar, abordando todas sus aristas de manera aplicable al contexto. (4 pts)", esperado: "Responde claramente al desafío con propuestas pertinentes que cubren la mayoría de los aspectos prioritarios, aunque alguno quede menos desarrollado. (3 pts)", proceso: "Responde parcialmente al desafío; presenta propuestas generales o poco articuladas y omite aspectos centrales de la problemática. (2 pts)", apoyo: "No responde al desafío planteado o lo hace de manera vaga; las propuestas no se relacionan con la realidad del entorno institucional. (1 pt)" },
          { criterio: "Uso de evidencias", destacado: "Sustenta todas sus propuestas con datos rigurosos, observaciones de campo, encuestas, cálculos matemáticos, fuentes consultadas y testimonios verificables. (4 pts)", esperado: "Utiliza evidencias relevantes (datos, observaciones o fuentes) para justificar la mayoría de sus propuestas, aunque su presentación o vinculación sea parcial. (3 pts)", proceso: "Incluye pocas evidencias o estas son débiles, descontextualizadas o escasamente relacionadas con las propuestas. (2 pts)", apoyo: "No presenta evidencias o estas son insuficientes; las afirmaciones y propuestas carecen de respaldo empírico o documental. (1 pt)" },
          { criterio: "Comunicación del producto", destacado: "Presentación con formato limpio, visualmente accesible (DUA), organización clara, redacción sintética y correcta, lenguaje adecuado al público y sustentación oral fluida y coordinada. (4 pts)", esperado: "Cumple con el formato y comunica con claridad; la organización, redacción y diseño son adecuados, con errores menores que no afectan la comprensión. (3 pts)", process: "Es comprensible pero presenta desorganización, errores de redacción o diseño poco cuidado; la presentación oral es limitada o vacilante. (2 pts)", apoyo: "No comunica claramente el mensaje; presenta desorganización severa, errores frecuentes, diseño inadecuado o exposición incomprensible. (1 pt)" },
          { criterio: "Creatividad y pertinencia", destacado: "Propuestas de solución originales, creativas, viables y pertinentes al contexto institucional, promoviendo soluciones novedosas adaptadas a los recursos disponibles. (4 pts)", esperado: "Las propuestas son creativas y pertinentes al contexto; en su mayoría son viables y atienden los propósitos planteados con menor originalidad. (3 pts)", proceso: "Presentan alguna creatividad, pero son poco viables, genéricas o parcialmente pertinentes a las condiciones reales de la institución. (2 pts)", apoyo: "Carecen de creatividad y pertinencia; no son viables o no se relacionan con las necesidades detectadas en el diagnóstico. (1 pt)" },
          { criterio: "Trabajo colaborativo", destacado: "Evidencia colaboración efectiva y equitativa: roles rotativos cumplidos con corresponsabilidad, toma de decisiones conjunta y aportes visibles de cada estudiante en el ensamble y la defensa. (4 pts)", esperado: "Muestra trabajo colaborativo con participación de la mayoría de los integrantes y roles parcialmente definidos; aportes conjuntos con leves desequilibrios. (3 pts)", proceso: "Evidencia colaboración limitada: participación desigual, roles poco claros o escasa coordinación; la presentación concentra la voz en pocos integrantes. (2 pts)", apoyo: "No evidencia trabajo colaborativo; producto realizado de forma fragmentada o individual sin coordinación de equipo. (1 pt)" }
        ]

        objetoProyecto = {
          titulo: tituloNombre,
          objetivo_proyecto: `Diseñar y sustentar colaborativamente '${productoNombre}' articulando saberes de ${materiasLista.join(', ')} para responder a '${desafioNombre}'.`,
          descripcion_proyecto: situacion_aprendizaje || `Proyecto de evaluación sumativa de 2 semanas estructurado en 10 días lectivos con enfoque DUA.`,
          desafio: desafioNombre,
          producto: productoNombre,
          matriz_curricular: matrizCurricularOficial,
          fases_proyecto: [
            { fase: "1. Planificación", pregunta_orientadora: "¿Qué vamos a investigar y para qué?", resultado: "Propósito, desafío y preguntas" },
            { fase: "2. Organización e investigación", pregunta_orientadora: "¿Cómo vamos a hacerlo?", resultado: "Plan de trabajo" },
            { fase: "3. Ejecución e integración de saberes", pregunta_orientadora: "¿Cómo resolvemos el desafío?", resultado: "Producto + evidencias" },
            { fase: "4. Socialización, presentación y difusión", pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?", resultado: "Presentación del producto" },
            { fase: "5. Evaluación, reflexión y metacognición", pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?", resultado: "Metacognición y compromisos" }
          ],
          cronograma_diario: cronogramaFallback,
          actividades_por_materia: materiasLista.map((m: string) => {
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
              )
            }
          }),
          rubricas_disciplinares_por_materia: normalizarRubricasDisciplinas([], materiasLista, desgloseSeguro, productoNombre),
          rubrica_interdisciplinar: normalizarRubricaInterdisciplinar([]),
          recomendaciones_pedagogicas: [
            "Coordinación interinstitucional de tiempos para las observaciones de campo sin interrumpir la jornada pedagógica.",
            "Provisión de andamiajes DUA (plantillas prediseñadas, guías de entrevista estructuradas, formatos de cálculo y organizadores gráficos).",
            "Supervisión formativa diaria de la rotación efectiva de roles cooperativos.",
            "Enfoque sumativo procesual centrado en la calidad del producto final ensamblado y en el portafolio de evidencias, evitando pruebas teóricas aisladas."
          ]
        }
      }

      // Guardado seguro en Supabase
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
            filas_saberes: objetoProyecto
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
          ...objetoProyecto
        })
      }

      return NextResponse.json(objetoProyecto)
    }

    // =========================================================================
    // 3. MODELOS DISCIPLINARIOS PREVIOS (MULTIGRADO, COPISI, PILOTO, INICIAL)
    // =========================================================================
    const esIngles = asignatura && (
      asignatura.toLowerCase().includes('inglés') || 
      asignatura.toLowerCase().includes('ingles') || 
      asignatura.toLowerCase().includes('foreign language')
    )
    
    const instruccionIdioma = esIngles 
      ? "CRITICAL: Subject is English. Generate ALL fields STRICTLY IN ENGLISH."
      : "Genera todo en español formal adaptado al currículo de Ecuador."

    let promptText = ''
    let jsonText = ''

    if (tipoModelo === 'multigrado_eje') {
      let gradosSubnivel = ['5to Grado EGB', '6to Grado EGB', '7mo Grado EGB']
      const subNorm = (subnivel || '').toUpperCase()

      if (subNorm.includes('ELEMENTAL') || subNorm.includes('2DO') || subNorm.includes('3RO') || subNorm.includes('4TO')) {
        gradosSubnivel = ['2do Grado EGB', '3ro Grado EGB', '4to Grado EGB']
      } else if (subNorm.includes('MEDIA') || subNorm.includes('5TO') || subNorm.includes('6TO') || subNorm.includes('7MO')) {
        gradosSubnivel = ['5to Grado EGB', '6to Grado EGB', '7mo Grado EGB']
      } else if (subNorm.includes('SUPERIOR') || subNorm.includes('8VO') || subNorm.includes('9NO') || subNorm.includes('10MO')) {
        gradosSubnivel = ['8vo EGB', '9no EGB', '10mo EGB']
      } else if (subNorm.includes('BACHILLERATO') || subNorm.includes('BGU')) {
        gradosSubnivel = ['1er Curso BGU', '2do Curso BGU', '3er Curso BGU']
      }

      const objetivoDocente = body.objetivos || body.objetivo || ''
      const destrezasDocente = body.criterios || body.destrezas || ''
      const indicadoresDocente = body.indicadores || ''

      const contextoInsumosDocente = `
INSUMOS PREVIOS PROPORCIONADOS POR EL DOCENTE (OBLIGATORIO RESPETAR SI NO ESTÁN VACÍOS):
- Objetivo de Aprendizaje: ${objetivoDocente ? `"${objetivoDocente}"` : 'NO PROPORCIONADO (Formúlalo alineado al Currículo Priorizado por Competencias de Ecuador)'}
- Destrezas con Criterios de Desempeño (DCD): ${destrezasDocente ? `"${destrezasDocente}"` : `NO PROPORCIONADO (Selecciona DCD oficiales con su código ministerial, ej: LL.3.3.2, M.3.1.5, correspondientes a ${subnivel || 'Básica Media'})`}
- Indicadores de Evaluación: ${indicadoresDocente ? `"${indicadoresDocente}"` : `NO PROPORCIONADO (Selecciona indicadores oficiales con su código ministerial, ej: I.LL.3.3.1, I.M.3.1.2)`}
`

      promptText = `
Eres un Asesor Pedagógico y Especialista Curricular del Ministerio de Educación del Ecuador.
Tu tarea es formular la planificación microcurricular MULTIGRADO POR EJE TEMÁTICO estructurada bajo el CURRÍCULO PRIORIZADO POR COMPETENCIAS.

DATOS DEL CURSO Y CONTEXTO:
- Eje Temático: "${ejeTematico || '1. El Yo y la Identidad'}"
- Subnivel Educativo: "${subnivel || 'Básica Media'}"
- Asignatura: "${asignatura || 'Lengua y Literatura'}"
- Tema / Unidad Didáctica: "${tema || titulo || 'Comprensión y producción textual'}"
- Grados a articular simultáneamente: ${gradosSubnivel.join(', ')}

${contextoInsumosDocente}

REGLAS PEDAGÓGICAS ESTRICTAS:
1. DESTREZAS (DCD) E INDICADORES:
   - Prohibido usar códigos de Criterios (los que inician con "CE."). Usa EXCLUSIVAMENTE Destrezas con Criterio de Desempeño con código oficial (ej: LL.3.1.1, M.3.2.1) e Indicadores de Evaluación (ej: I.LL.3.1.1).
   - Si el docente proporcionó el Objetivo, DCD o Indicadores, utilízalos como base inamovible. Si no los proporcionó, selecciónalos del Currículo Priorizado por Competencias de Ecuador para el subnivel "${subnivel || 'Básica Media'}".
   - En el campo "criterios" debes colocar la DCD común integradora o articulada para el subnivel.

2. ORIENTACIONES METODOLÓGICAS (MOMENTOS DE LA CLASE MULTIGRADO):
   Para CADA UNO de los 3 grados (${gradosSubnivel.join(', ')}), las "orientaciones" DEBEN estructurarse OBLIGATORIAMENTE en 3 momentos pedagógicos secuenciales con enfoque DUA:
   • ANTICIPACIÓN: Actividades iniciales de motivación, activación de conocimientos previos y planteamiento del desafío común en el aula.
   • CONSTRUCCIÓN: Trabajo autónomo o colaborativo diferenciado por grado para conceptualizar, experimentar y resolver la destreza según su nivel de complejidad.
   • CONSOLIDACIÓN: Aplicación del aprendizaje, elaboración del producto/evidencia y puesta en común de los 3 grados.

3. EVALUACIÓN Y ADAPTACIONES:
   - "evaluacion": Actividades e instrumentos de evaluación (formativa y sumativa) con técnicas concretas (rúbricas, listas de cotejo, fichas de observación).
   - "grados": Debe contener EXACTAMENTE 3 elementos, uno para cada grado: ${gradosSubnivel.join(', ')}.

Devuelve EXCLUSIVAMENTE este JSON válido (sin markdown, sin texto extra):
{
  "objetivos": "Objetivo de aprendizaje del subnivel...",
  "criterios": "DCD seleccionada con su código oficial del MinEduc (ej: M.3.1.1. ...)",
  "evaluacion": "Técnicas e instrumentos de evaluación...",
  "grados": [
    {
      "grado": "${gradosSubnivel[0]}",
      "indicadores": "Indicador oficial con código para este grado (ej: I.M.3.1.1...)",
      "orientaciones": "• ANTICIPACIÓN:\\n- Actividad motivadora y lluvia de ideas...\\n\\n• CONSTRUCCIÓN:\\n- Trabajo guiado con material concreto...\\n\\n• CONSOLIDACIÓN:\\n- Ficha de aplicación y socialización..."
    },
    {
      "grado": "${gradosSubnivel[1]}",
      "indicadores": "Indicador oficial con código para este grado...",
      "orientaciones": "• ANTICIPACIÓN:\\n- Activación de conocimientos previos y diálogo...\\n\\n• CONSTRUCCIÓN:\\n- Resolución en parejas y análisis en cuaderno...\\n\\n• CONSOLIDACIÓN:\\n- Ejercicios prácticos de aplicación..."
    },
    {
      "grado": "${gradosSubnivel[2]}",
      "indicadores": "Indicador oficial con código para este grado...",
      "orientaciones": "• ANTICIPACIÓN:\\n- Preguntas retadoras sobre el tema...\\n\\n• CONSTRUCCIÓN:\\n- Indagación autónoma y desarrollo de ejercicios complejos...\\n\\n• CONSOLIDACIÓN:\\n- Síntesis grupal y sustentación..."
    }
  ]
}`

      jsonText = await generarConIA(promptText, 4500)

    } else if (tipoModelo === 'estructura_tematica') {
      const saberesValidos = filasSaberes?.filter((f: any) => f && (f.indicador || f.declarativo || f.procedimental)) || []
      
      const saberesTexto = saberesValidos.map((f: any, idx: number) => `
-[${idx + 1}] Comp: "${f.competenciaFila || 'Competencia general'}" | Ind: "${f.indicador || 'N/A'}" | Dec: "${f.declarativo || 'N/A'}" | Proc: "${f.procedimental || 'N/A'}" | Act: "${f.actitudinal || 'N/A'}"
      `).join('\n') || 'Sin saberes específicos'

      promptText = `
Estructura temas secuenciados bajo Currículo por Competencias de Ecuador:
- Asignatura: "${asignatura || 'Matemática'}" | Grado: "${gradoFinal}" | Trimestre: "${trimestre || 'Trimestre 1'}"
- Datos de entrada seleccionados por el docente:
${saberesTexto}
${instruccionIdioma}

Regla estricta: Devuelve un objeto JSON que contenga una propiedad principal llamada "temas" que sea un arreglo con elementos que cubran secuencialmente los saberes proporcionados. Cada elemento debe tener exactamente estas llaves:
{
  "temas": [
    {
      "orden": "Tema 1: ...",
      "subtitulo": "...",
      "indicadores": "...",
      "conceptual": "...",
      "procedimental": "...",
      "actitudinal": "..."
    }
  ]
}`
      jsonText = await generarConIA(promptText, 3500)

    } else if (tipoModelo === 'secuencia_copisi') {
      const saberesTexto = filasSaberes?.map((f: any, idx: number) => `
-[${idx + 1}] Comp: "${f.competenciaFila || ''}" | Ind: "${f.indicador || ''}" | Dec: "${f.declarativo || ''}" | Proc: "${f.procedimental || ''}" | Act: "${f.actitudinal || ''}"
      `).join('\n') || 'Sin saberes'

      const totalSemanas = noSemanas || 8
      const contextoDatos = estructuraTematicaPrevia?.length > 0 ? JSON.stringify(estructuraTematicaPrevia) : saberesTexto

      promptText = `
Genera planificación trimestral ${totalSemanas} semanas (DUA y COPISI, Currículo por Competencias):
- Asignatura: "${asignatura}" | Subnivel: "${subnivel}" | Grado: "${gradoFinal}"
- Competencias: ${competenciasPrincipales?.join(', ') || 'Base'}
- Datos: ${contextoDatos}
${instruccionIdioma}

Requisitos: Cero campos vacíos, múltiples códigos de referencia (ej: Ref. M.3.1.d.1.), YouTube format en recursos.
JSON exacto con arreglo "semanas" de ${totalSemanas} elementos:
{
  "tituloSia": "...",
  "descripcionSia": "...",
  "asignaturasConexion": "...",
  "semanas": [
    {
      "numero": 1,
      "sugerenciasInicio": "[Principio DUA] ...",
      "sugerenciasDesarrollo": "[Principio DUA] ...",
      "sugerenciasCierre": "[Principio DUA] ...",
      "recursos": "- Video: [Tema](https://www.youtube.com/results?search_query=...) \\n - Web: [Sitio](https://...)",
      "tecnica": "...",
      "instrumento": "..."
    }
  ]
}`
      jsonText = await generarConIA(promptText, 5800)

    } else if (tipoModelo === 'secuencia_piloto_zona6') {
      const bloques = bloquesManuales || []
      
      const listaDeclarativosDisponibles: string[] = []
      const listaIndicadoresDisponibles: string[] = []

      const resumenBloques = bloques.map((b: any, idx: number) => {
        const inds = b.indicadoresSeleccionados?.length > 0 ? b.indicadoresSeleccionados : (b.indicadoresDisponibles || [])
        const decs = b.declarativosSeleccionados?.length > 0 ? b.declarativosSeleccionados : (b.declarativosDisponibles || [])
        const procs = b.procedimentalesSeleccionados?.length > 0 ? b.procedimentalesSeleccionados : (b.procedimentalesDisponibles || [])
        const acts = b.actitudinalesSeleccionados?.length > 0 ? b.actitudinalesSeleccionados : (b.actitudinalesDisponibles || [])

        decs.forEach((d: string) => { if (d && !listaDeclarativosDisponibles.includes(d)) listaDeclarativosDisponibles.push(d) })
        inds.forEach((i: string) => { if (i && !listaIndicadoresDisponibles.includes(i)) listaIndicadoresDisponibles.push(i) })

        return `Bloque #${idx + 1} (Competencia: "${b.competencia || 'General'}"):
- Indicadores disponibles/seleccionados: ${inds.join(' | ') || 'N/A'}
- Saberes Declarativos (TEMAS A DISTRIBUIR): ${decs.join(' | ') || 'N/A'}
- Saberes Procedimentales (Metodología cómo dar la clase): ${procs.join(' | ') || 'N/A'}
- Saberes Actitudinales (Valores y convivencia en clase): ${acts.join(' | ') || 'N/A'}`
      }).join('\n\n')

      const totalSemanas = Number(noSemanas) || 7
      const esInglesPiloto = String(asignatura).toLowerCase().includes('inglés') || String(asignatura).toLowerCase().includes('ingles') || String(asignatura).toLowerCase().includes('english')
      const esLenguaPiloto = String(asignatura).toLowerCase().includes('lengua')

      const instruccionEnfoque = esInglesPiloto 
        ? "CRITICAL REQUIREMENT: Generate ALL text in ENGLISH, structuring tasks around the 4 macro-skills (Listening, Speaking, Reading, Writing)." 
        : esLenguaPiloto 
        ? "REQUISITO OBLIGATORIO: Estructura las actividades en torno a las macrodestrezas de Lengua y Literatura: Hablar, Escuchar, Leer y Escribir." 
        : ""

      promptText = `Eres especialista curricular del Ministerio de Educación de Ecuador (Piloto Zona 6, DUA y metodología ERCA).
Diseña una planificación microcurricular secuenciada cronológicamente de ${totalSemanas} semanas.
- Asignatura: "${asignatura}" | Subnivel: "${subnivel}" | Grado: "${gradoFinal}" | Trimestre: "${trimestre}"
${instruccionEnfoque}

CURRÍCULO BASE Y SABERES CARGADOS DESDE LA MATRIZ OFICIAL:
${resumenBloques}

LISTA DE SABERES DECLARATIVOS (TEMAS OFICIALES):
${listaDeclarativosDisponibles.length > 0 ? listaDeclarativosDisponibles.map((t, i) => `${i + 1}.${t}`).join('\n') : 'Distribuir temas según la competencia seleccionada'}

LISTA DE INDICADORES:
${listaIndicadoresDisponibles.length > 0 ? listaIndicadoresDisponibles.join(' | ') : 'Asignar indicador oficial correspondiente'}

REGLAS OBLIGATORIAS PARA CADA UNA DE LAS ${totalSemanas} SEMANAS:
1. 'temaSemana': DEBE SER OBLIGATORIAMENTE un saber declarativo de la lista anterior.
2. 'codigoIndicador': Asigna el código oficial exacto del indicador (ej: "I.M.2.1.1").
3. 'sugerenciasInicio', 'sugerenciasDesarrollo', 'sugerenciasCierre': Desarrolla actividades pedagógicas completas para cubrir la carga horaria semanal.

Devuelve EXCLUSIVAMENTE este JSON válido:
{
  "tituloSia": "Título llamativo para la situación de aprendizaje trimestral",
  "descripcionSia": "Descripción contextualizada del trimestre",
  "asignaturasConexion": "Conexión interdisciplinar sugerida",
  "semanas": [
    {
      "numero": 1,
      "temaSemana": "Nombre del Saber Declarativo concreto a impartir",
      "codigoIndicador": "I.M.2.1.1",
      "sugerenciasInicio": "- Actividad motivadora DUA...\\n- Pregunta retadora...",
      "sugerenciasDesarrollo": "- Modelado del docente...\\n- Práctica guiada...\\n- Trabajo en parejas...",
      "sugerenciasCierre": "- Presentación de la evidencia...\\n- Preguntas de reflexión metacognitiva...",
      "recursos": "Material concreto, fichas de trabajo, papelotes, cuadernos.",
      "tecnica": "Observación sistemática",
      "instrumento": "Lista de cotejo"
    }
  ]
}`

      jsonText = await generarConIA(promptText, 6500)

    } else if (tipoModelo === 'secuencia_inicial_preparatoria') {
      const bloques = bloquesManuales || []
      const totalSemanas = Number(noSemanas) || 8

      const resumenBloques = bloques.map((b: any, idx: number) => {
        const inds = b.indicadoresSeleccionados?.length > 0 ? b.indicadoresSeleccionados : (b.indicadoresDisponibles || [])
        const decs = b.declarativosSeleccionados?.length > 0 ? b.declarativosSeleccionados : (b.declarativosDisponibles || [])
        const procs = b.procedimentalesSeleccionados?.length > 0 ? b.procedimentalesSeleccionados : (b.procedimentalesDisponibles || [])
        const acts = b.actitudinalesSeleccionados?.length > 0 ? b.actitudinalesSeleccionados : (b.actitudinalesDisponibles || [])

        return `Bloque #${idx + 1} (Destreza / Competencia: "${b.competencia || 'General'}"):
- Indicadores: ${inds.join(' | ') || 'Indicador oficial del ámbito'}
- Saberes Conceptuales / Declarativos: ${decs.join(' | ') || 'Nociones básicas infantiles'}
- Saberes Procedimentales: ${procs.join(' | ') || 'Juegos y actividades sensoriales/motrices'}
- Saberes Actitudinales: ${acts.join(' | ') || 'Convivencia armónica y autonomía'}`
      }).join('\n\n')

      promptText = `
Eres un Especialista en Educación Inicial (3-5 años) y Preparatoria (1ero Grado EGB) del Ministerio de Educación de Ecuador y experto en Diseño Universal para el Aprendizaje (DUA) infantil[cite: 2].

Tu tarea es diseñar una PLANIFICACIÓN MICROCURRICULAR DE EXPERIENCIA DE APRENDIZAJE para los niveles de Inicial o Preparatoria[cite: 2].
REGLA PEDAGÓGICA FUNDAMENTAL: 
A diferencia de los niveles superiores, aquí NO se dictan clases tradicionales. Las experiencias deben ser 100% lúdicas, vivenciales y adaptadas al ritmo de niñas y niños pequeños, basadas en:
- Metodología Juego-Trabajo y rincones de aprendizaje (construcción, dramatización, arte, lectura, motricidad fina y gruesa)[cite: 2].
- Metodologías activas: ABP infantil (Aprendizaje Basado en Proyectos lúdicos), Aprendizaje Experiencial y Dialógico[cite: 2].
- Canciones infantiles de bienvenida, rondas tradicionales, cuentos motores, exploración multisensorial, manipulación de material concreto y expresión corporal.

DATOS DEL CURSO:
- Nivel / Grado: ${gradoFinal} (${subnivel || 'Inicial y Preparatoria'})
- Ámbito de Desarrollo y Aprendizaje: ${asignatura || 'Currículo Integrador'}
- Trimestre: ${trimestre || 'Primer Trimestre'}
- Número de Semanas a planificar: ${totalSemanas}
- Destrezas y saberes cargados:
${resumenBloques}

REGLA ESTRICTA DE CANTIDAD DE ACTIVIDADES:
En CADA SEMANA, los campos "sugerenciasInicio", "sugerenciasDesarrollo" y "sugerenciasCierre" DEBEN TENER OBLIGATORIAMENTE AL MENOS 3 ACTIVIDADES LÚDICAS DETALLADAS (formateadas con viñetas "- "), separadas por doble salto de línea:
1. "sugerenciasInicio" (MÍNIMO 3 ACTIVIDADES):
   - Actividad 1: Canción infantil de bienvenida o ronda con movimientos corporales.
   - Actividad 2: Activación sensorial o caja mágica / sorpresa con objetos reales del entorno.
   - Actividad 3: Preguntas exploratorias de curiosidad o rima interactiva con títeres.
2. "sugerenciasDesarrollo" (MÍNIMO 3 ACTIVIDADES):
   - Actividad 1: Juego vivencial central o circuito psicomotor / dramático.
   - Actividad 2: Experiencia de manipulación en rincones (modelado con plastilina/masa, pintura, bloques, ensamble).
   - Actividad 3: Trabajo cooperativo infantil o juego de roles guiado aplicando la destreza.
3. "sugerenciasCierre" (MÍNIMO 3 ACTIVIDADES):
   - Actividad 1: Diálogo y asamblea infantil en círculo para mostrar lo realizado.
   - Actividad 2: Rutina de orden y limpieza cantando "A guardar, a guardar cada cosa en su lugar".
   - Actividad 3: Canción de despedida afectiva y autoevaluación lúdica con gestos/caritas.

ESTRUCTURA DE RESPUESTA REQUERIDA (ÚNICAMENTE JSON VÁLIDO SIN TEXTO ADICIONAL):
{
  "tituloSia": "Título lúdico, creativo y motivador para la experiencia de aprendizaje (ej: 'Mis pequeños exploradores de la naturaleza')",
  "descripcionSia": "Descripción del escenario lúdico y formativo de la experiencia de aprendizaje para el trimestre.",
  "asignaturasConexion": "• Identidad y Autonomía\\n• Convivencia\\n• Comprensión y Expresión del Lenguaje\\n• Expresión Artística\\n• Expresión Corporal y Motricidad",
  "semanas": [
    ${Array.from({ length: totalSemanas }, (_, i) => `{
      "numero": ${i + 1},
      "temaSemana": "Título lúdico de la experiencia o juego central de la semana ${i + 1}",
      "codigoIndicador": "Indicador de logro o código de destreza adaptado a niños pequeños",
      "metodologia": "Juego-Trabajo / Aprendizaje Experiencial / ABP infantil",
      "sugerenciasInicio": "- Canción de bienvenida con palmas...\\n\\n- Descubrimiento de la caja sorpresa con texturas...\\n\\n- Preguntas exploratorias con títere de mano...",
      "sugerenciasDesarrollo": "- Circuito psicomotor explorando...\\n\\n- Trabajo en rincón de arte modelando con masa...\\n\\n- Juego de roles cooperativo en parejas...",
      "sugerenciasCierre": "- Asamblea infantil en alfombra para socializar los trabajos...\\n\\n- Ronda de orden cantando 'A guardar, a guardar'...\\n\\n- Despedida con canción motriz y felicitación gestual...",
      "recursos": "Material concreto, disfraces, juguetes, plastilina, títeres, láminas grandes, canciones infantiles.",
      "tecnica": "Observación sistemática",
      "instrumento": "Lista de cotejo / Registro anecdótico"
    }`).join(',\n    ')}
  ]
}
`
      jsonText = await generarConIA(promptText, 7500)

if (tipo === 'refinar_proyecto_chat' || tipoModelo === 'refinar_proyecto_chat') {
      const { planActual, instruccionDocente } = body

      const promptRefinamiento = `
Eres un Diseñador Curricular Senior del Ministerio de Educación de Ecuador.
Modifica el siguiente proyecto JSON basándote exclusivamente en esta orden del docente:
"${instruccionDocente}"

PROYECTO ACTUAL (JSON):
${JSON.stringify(planActual)}

INSTRUCCIONES CLAVE:
- Sé sumamente directo y conciso en la redacción de los cambios para evitar exceder el límite de longitud.
- Devuelve ÚNICAMENTE un JSON válido y completo, sin explicaciones ni bloques markdown.
`
      try {
        // Solicitamos utilizando el modelo optimizado con 9500 tokens
        const resIa = await generarConIA(promptRefinamiento, 9500)
        
        let jsonLimpio = resIa
          .replace(/```json/g, '')
          .replace(/```/g, '')
          .trim();

        // Corrección de caracteres y saltos de línea conflictivos
        jsonLimpio = jsonLimpio.replace(/[\u0000-\u001F]+/g, " ");

        const planModificado = JSON.parse(jsonLimpio)
        return NextResponse.json(planModificado)

      } catch (parseError: any) {
        console.warn("⚠️ Error de parseo por extensión, reintentando con resumen inteligente...");
        
        try {
          // Segundo intento de respaldo: le pedimos a la IA una versión más ligera y directa
          const promptEmergencia = `
Modifica este proyecto JSON aplicando estrictamente: "${instruccionDocente}". 
Escribe textos cortos y directos. Devuelve SOLO JSON válido:
${JSON.stringify({
  titulo: planActual.titulo,
  objetivo_proyecto: planActual.objetivo_proyecto,
  desafio: planActual.desafio,
  producto: planActual.producto,
  fases_proyecto: planActual.fases_proyecto,
  actividades_por_materia: planActual.actividades_por_materia
})}
`
          const resEmergencia = await generarConIA(promptEmergencia, 6000);
          let limpioEmergencia = resEmergencia.replace(/```json/g, '').replace(/```/g, '').trim();
          limpioEmergencia = limpioEmergencia.replace(/[\u0000-\u001F]+/g, " ");
          
          const planRescatado = JSON.parse(limpioEmergencia);
          
          // Fusionamos manteniendo las rúbricas originales para no perder estructura
          planActual.titulo = planRescatado.titulo || planActual.titulo;
          planActual.objetivo_proyecto = planRescatado.objetivo_proyecto || planActual.objetivo_proyecto;
          planActual.desafio = planRescatado.desafio || planActual.desafio;
          planActual.producto = planRescatado.producto || planActual.producto;
          if (planRescatado.actividades_por_materia) {
            planActual.actividades_por_materia = planRescatado.actividades_por_materia;
          }

          return NextResponse.json(planActual);

        } catch (innerError) {
          console.error("❌ Falló el respaldo de chat:", innerError);
          return NextResponse.json({ 
            error: "La instrucción es muy compleja o extensa. Por favor, selecciona un solo apartado (ej: haz clic en una sola fase de Ciencias Naturales) y dale una orden más directa al chat." 
          }, { status: 400 });
        }
      }
    }
    } else {
      const objetivoDocente = body.objetivos || body.objetivo || ''
      const destrezaDocente = body.criterios || body.destrezas || body.criterio || ''
      const indicadorDocente = body.indicadores || body.indicador || ''

      const contextoInsumosDocente = `
INSUMOS CURRICULARES PROPORCIONADOS POR EL DOCENTE (OBLIGATORIO RESPETAR SI NO ESTÁN VACÍOS):
- Objetivo de Aprendizaje: ${objetivoDocente ? `"${objetivoDocente}"` : `NO PROPORCIONADO (Formúlalo alineado al Currículo Priorizado por Competencias de Ecuador para ${gradoFinal})`}
- Destreza con Criterio de Desempeño (DCD): ${destrezaDocente ? `"${destrezaDocente}"` : `NO PROPORCIONADO (Selecciona una DCD oficial con su código ministerial, ej: M.3.1.2., LL.4.3.1., correspondiente a ${asignatura} en ${gradoFinal})`}
- Indicador de Evaluación: ${indicadorDocente ? `"${indicadorDocente}"` : `NO PROPORCIONADO (Selecciona un indicador oficial con su código ministerial, ej: I.M.3.1.2., I.LL.4.3.1.)`}
`

      promptText = `
Planificación microcurricular disciplinar (Currículo por Competencias):
- Modelo seleccionado: Modelo 1: Trimestral Disciplinar
- Asignatura: "${asignatura || 'Matemática'}"
- Subnivel Educativo: "${subnivel || 'Básica Media'}"
- Grado / Curso: "${gradoFinal}"
- Tema / Unidad Didáctica: "${tema || titulo || 'Desarrollo de aprendizajes disciplinares'}"

${contextoInsumosDocente}

REGLAS PEDAGÓGICAS ESTRICTAS:
1. DESTREZAS (DCD) E INDICADORES:
   - Prohibido utilizar Criterios de Evaluación generales (los códigos que inician con "CE."). Usa EXCLUSIVAMENTE Destrezas con Criterio de Desempeño oficiales (ej: LL.3.2.1, M.4.1.3, CN.2.2.1) con su respectivo código ministerial.
   - Si el docente proporcionó el Objetivo, la DCD o el Indicador, utilízalos como eje rector inamovible.
   - Devuelve la DCD seleccionada tanto en la clave "destrezas" como en "criterios" para garantizar compatibilidad con la vista del sistema.

2. ESTRATEGIAS METODOLÓGICAS (ANTICIPACIÓN, CONSTRUCCIÓN Y CONSOLIDACIÓN):
   En el campo "estrategiasDua", DEBES estructurar obligatoriamente las actividades de aprendizaje en los tres momentos pedagógicos del ciclo con enfoque DUA y metodología activa:
   • ANTICIPACIÓN: Actividades motivadoras, preguntas generadoras, exploración sensorial o activación de conocimientos previos.
   • CONSTRUCCIÓN DEL APRENDIZAJE: Actividades secuenciadas donde los estudiantes experimentan, analizan, resuelven problemas, leen o manipulan material concreto.
   • CONSOLIDACIÓN: Actividades prácticas de aplicación, resolución autónoma o colaborativa, síntesis en el cuaderno/papelógrafo y puesta en común de lo aprendido.

3. RECURSOS Y EVALUACIÓN:
   - "recursos": Útiles y materiales reales del entorno escolar ecuatoriano.
   - "evaluacion": Actividades e instrumentos concretos (técnica: ej. observación sistemática, análisis de producciones; instrumento: ej. lista de cotejo, rúbrica analítica).
   - "adaptaciones": Sugerencias prácticas para adaptaciones curriculares / NEE no asociadas a la discapacidad en el aula ordinaria.

Devuelve EXCLUSIVAMENTE este JSON válido:
{
  "objetivos": "Objetivo de aprendizaje del currículo priorizado...",
  "destrezas": "DCD oficial con su código (ej: M.3.1.2. Describir y reproducir...)",
  "criterios": "DCD oficial con su código (la misma DCD anterior para compatibilidad con la vista)",
  "indicadores": "Indicador oficial con su código (ej: I.M.3.1.2...)",
  "estrategiasDua": "• ANTICIPACIÓN:\\n- Actividad motivadora y preguntas exploratorias sobre el tema...\\n\\n• CONSTRUCCIÓN:\\n- Trabajo guiado con el texto del MinEduc y resolución paso a paso de...\\n- Práctica en parejas aplicando el concepto...\\n\\n• CONSOLIDACIÓN:\\n- Ejercicios prácticos en el cuaderno de trabajo y socialización colectiva de dudas...",
  "recursos": "Texto escolar del Ministerio de Educación, cuaderno de trabajo, material concreto, marcadores, pizarra.",
  "evaluacion": "Técnica: Análisis del desempeño.\\nInstrumento: Rúbrica de evaluación formativa sobre la precisión en la resolución y participación.",
  "adaptaciones": "Otorgar tiempo adicional para la entrega, apoyos visuales y tutoría entre pares para la resolución de ejercicios."
}`

      jsonText = await generarConIA(promptText, 5800)
    }

    const jsonLimpio = jsonText.replace(/```json/g, '').replace(/```/g, '').trim()
    const objetoParseado = JSON.parse(jsonLimpio)
    
    return NextResponse.json(objetoParseado)

  } catch (error: any) {
    console.error('Error en API route IA:', error)
    return NextResponse.json({ error: error.message || 'Error interno al procesar con la IA' }, { status: 500 })
  }
}