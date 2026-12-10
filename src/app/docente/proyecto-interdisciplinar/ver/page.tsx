'use client'

import { useEffect, useState, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'

interface ModalAlerta {
  tipo: 'info' | 'exito' | 'error'
  titulo: string
  mensaje: string
  accionTexto?: string
  onConfirmar?: () => void
}

function ContenidoVerProyecto() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const proyectoId = searchParams.get('id')
  const origenURL = searchParams.get('origen')

  const [mounted, setMounted] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [clonando, setClonando] = useState(false)
  const [modoEdicion, setModoEdicion] = useState(false)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [generandoWord, setGenerandoWord] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [modalAlerta, setModalAlerta] = useState<ModalAlerta | null>(null)

  const [usuarioActualId, setUsuarioActualId] = useState<string>('')
  const [docenteVisitante, setDocenteVisitante] = useState<any>(null)
  const [proyectoRaw, setProyectoRaw] = useState<any>(null)
  const [docente, setDocente] = useState<any>(null)
  const [plan, setPlan] = useState<any>(null)

  const normalizarTexto = (valor: any): string => {
    if (!valor) return ''
    if (Array.isArray(valor)) return valor.filter(Boolean).join('\n\n')
    return String(valor).trim()
  }

  const construirRubricasPorMateriaFallback = (matriz: any[], productoFinal: string) => {
    return matriz.map((m: any) => {
      const asig = m.asignatura || 'Asignatura'
      const dec = (m.saberes_declarativos || '').split('\n')[0] || `saberes conceptuales de ${asig}`
      const proc = (m.saberes_procedimentales || '').split('\n')[0] || `procedimientos prácticos de ${asig}`
      const ind = (m.indicadores_evaluacion || '').split('\n')[0] || `indicador de evaluación de ${asig}`
      const act = (m.saberes_actitudinales || '').split('\n')[0] || `compromiso y trabajo cooperativo`

      return {
        asignatura: asig,
        criterios: [
          {
            criterio: `1. Dominio Conceptual (${dec.substring(0, 48)}...)`,
            destacado: `Comprende y explica con solvencia los conceptos de "${dec}" aplicándolos al desafío.`,
            esperado: `Comprende y aplica adecuadamente los conceptos principales de "${dec}".`,
            proceso: `Identifica de forma parcial o con imprecisiones los conceptos de "${dec}".`,
            apoyo: `Requiere acompañamiento personalizado para comprender los saberes básicos de ${asig}.`
          },
          {
            criterio: `2. Ejecución Procedimental (${proc.substring(0, 48)}...)`,
            destacado: `Ejecuta de manera autónoma, ordenada y rigurosa las actividades de "${proc}".`,
            esperado: `Aplica satisfactoriamente los procedimientos de "${proc}" en las fases del proyecto.`,
            proceso: `Desarrolla parcialmente los procedimientos o presenta errores metodológicos.`,
            apoyo: `Necesita guía paso a paso para completar las actividades prácticas de ${asig}.`
          },
          {
            criterio: `3. Logro del Indicador (${ind.substring(0, 45)}...)`,
            destacado: `Evidencia de forma sobresaliente el desempeño establecido en: "${ind}".`,
            esperado: `Alcanza satisfactoriamente el nivel de logro esperado en el indicador de ${asig}.`,
            proceso: `Evidencia un avance parcial respecto al indicador de evaluación seleccionado.`,
            apoyo: `Aún no alcanza el desempeño mínimo requerido por el indicador de ${asig}.`
          },
          {
            criterio: `4. Aporte de ${asig} al Producto Final`,
            destacado: `El insumo elaborado en ${asig} para "${productoFinal}" destaca por su rigor técnico y claridad.`,
            esperado: `Entrega el aporte disciplinar de ${asig} completo y articulado al producto común.`,
            proceso: `El aporte elaborado en ${asig} es básico o poco articulado con el producto final.`,
            apoyo: `Requiere apoyo directo para elaborar la sección correspondiente de ${asig}.`
          },
          {
            criterio: `5. Desempeño Actitudinal (${act.substring(0, 45)}...)`,
            destacado: `Demuestra liderazgo, empatía y vivencia constante de: "${act}".`,
            esperado: `Cumple su rol en el equipo practicando responsablemente: "${act}".`,
            proceso: `Participa de manera intermitente en las tareas colaborativas del equipo.`,
            apoyo: `Requiere mediación continua del docente para integrarse al trabajo grupal.`
          }
        ]
      }
    })
  }

  useEffect(() => {
    setMounted(true)
    async function cargar() {
      if (!proyectoId) {
        setCargando(false)
        return
      }

      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/')
          return
        }
        setUsuarioActualId(user.id)

        // Cargar perfil del docente visitante para permitir clonación si es compartido
        const { data: docActual } = await supabase
          .from('docentes')
          .select('*, instituciones(*)')
          .eq('id', user.id)
          .maybeSingle()

        if (docActual) {
          setDocenteVisitante(docActual)
        }

        // Permitir lectura si el usuario es el dueño O si el proyecto está compartido en la comunidad
        const { data, error } = await supabase
          .from('planificaciones_microcurriculares')
          .select('*, instituciones(*)')
          .eq('id', proyectoId)
          .or(`docente_id.eq.${user.id},compartir_comunidad.eq.true`)
          .maybeSingle()

        if (error || !data) {
          console.error('Error cargando proyecto:', error)
          setCargando(false)
          return
        }

        setProyectoRaw(data)

        if (data?.docente_id) {
          const { data: docData } = await supabase
            .from('docentes')
            .select('*')
            .eq('id', data.docente_id)
            .maybeSingle()

          if (docData) setDocente(docData)
        }

        let estructura = data.filas_saberes
        if (typeof estructura === 'string') {
          try {
            estructura = JSON.parse(estructura)
          } catch (e) {
            estructura = null
          }
        }

        const listaMaterias = (data.asignaturas_conexion || 'Matemática, Lengua y Literatura, Ciencias Naturales, Estudios Sociales, Inglés, Educación Física, ECA')
          .split(',')
          .map((m: string) => m.trim())
          .filter(Boolean)

        const matrizFuente = (Array.isArray(data.bloques_competencias) && data.bloques_competencias.length > 0)
          ? data.bloques_competencias
          : (Array.isArray(estructura?.matriz_curricular) ? estructura.matriz_curricular : [])

        const matrizNormalizada = matrizFuente.length > 0
          ? matrizFuente.map((item: any) => ({
              asignatura: item.asignatura || 'General',
              competencias_especificas: normalizarTexto(item.competencias_especificas || item.competencia),
              indicadores_evaluacion: normalizarTexto(item.indicadores_evaluacion || item.indicador || item.indicadores),
              saberes_declarativos: normalizarTexto(item.saberes_declarativos || item.declarativo || item.declarativos),
              saberes_procedimentales: normalizarTexto(item.saberes_procedimentales || item.procedimental || item.procedimentales),
              saberes_actitudinales: normalizarTexto(item.saberes_actitudinales || item.actitudinal || item.actitudinales)
            }))
          : listaMaterias.map((m: string) => ({
              asignatura: m,
              competencias_especificas: `Competencias específicas de ${m}`,
              indicadores_evaluacion: `Indicadores de evaluación de ${m}`,
              saberes_declarativos: `Saberes declarativos de ${m}`,
              saberes_procedimentales: `Saberes procedimentales de ${m}`,
              saberes_actitudinales: `Saberes actitudinales de ${m}`
            }))

        if (!estructura || typeof estructura !== 'object') {
          estructura = {
            titulo: data.titulo_sia || 'Proyecto Interdisciplinar Oficial',
            objetivo_proyecto: `Investigar y aplicar saberes en ${data.grado_curso} para resolver el desafío propuesto.`,
            descripcion_proyecto: data.descripcion_sia || '',
            desafio: data.competencia_especifica || '¿Cómo podemos integrar los saberes de las asignaturas para responder al desafío?',
            producto: 'Guía colectiva o muestra demostrativa integradora',
            matriz_curricular: matrizNormalizada,
            fases_proyecto: [
              { fase: "1. Planificación", pregunta_orientadora: "¿Qué vamos a investigar y para qué?", resultado: "Propósito, desafío y preguntas" },
              { fase: "2. Organización e investigación", pregunta_orientadora: "¿Cómo vamos a hacerlo?", resultado: "Plan de trabajo" },
              { fase: "3. Ejecución e integración de saberes", pregunta_orientadora: "¿Cómo resolvemos el desafío?", resultado: "Producto + evidencias" },
              { fase: "4. Socialización, presentación y difusión", pregunta_orientadora: "¿Qué descubrimos y cómo lo comunicamos?", resultado: "Presentación del producto" },
              { fase: "5. Evaluación, reflexión y metacognición", pregunta_orientadora: "¿Qué aprendimos y qué podemos mejorar?", resultado: "Metacognición y compromisos" }
            ],
            actividades_por_materia: Array.isArray(data.semanas) && data.semanas.length > 0 ? data.semanas : [],
            rubricas_disciplinares_por_materia: construirRubricasPorMateriaFallback(matrizNormalizada, 'Producto integrador'),
            rubrica_interdisciplinar: [
              { criterio: "Integración de aprendizajes", destacado: "El producto integra de manera clara y coherente aprendizajes de varias asignaturas.", esperado: "El producto relaciona aprendizajes de varias asignaturas de manera adecuada.", proceso: "Aportes de distintas asignaturas poco relacionados entre sí.", apoyo: "Los aportes aparecen aislados y no evidencian integración." },
              { criterio: "Respuesta al desafío", destacado: "Las propuestas responden claramente al desafío sustentadas en la investigación.", esperado: "Las propuestas responden al desafío y a los principales hallazgos.", proceso: "Las propuestas responden parcialmente o con poca relación.", apoyo: "Las propuestas no responden claramente al desafío planteado." },
              { criterio: "Uso de evidencias", destacado: "Utiliza datos, observaciones y evidencias para explicar y justificar conclusiones.", esperado: "Utiliza evidencias pertinentes para sustentar la mayoría de conclusiones.", proceso: "Utiliza algunas evidencias pero no siempre las relaciona.", apoyo: "Presenta conclusiones sin utilizar evidencias recogidas." },
              { criterio: "Comunicación del producto", destacado: "Comunica hallazgos de manera clara y organizada mediante recursos multimodales.", esperado: "Comunica de manera clara los principales hallazgos y propuestas.", proceso: "La comunicación presenta dificultades de organización o claridad.", apoyo: "Requiere acompañamiento para comunicar los principales hallazgos." },
              { criterio: "Creatividad y pertinencia", destacado: "Presenta acciones creativas, realistas y posibles de aplicar en la vida cotidiana.", esperado: "Presenta acciones pertinentes y posibles de aplicar.", proceso: "Presenta acciones generales o poco contextualizadas.", apoyo: "Las acciones propuestas son poco viables o desarticuladas." },
              { criterio: "Trabajo colaborativo", destacado: "Todos los integrantes participan, asumen responsabilidades y contribuyen activamente.", esperado: "La mayoría participa y cumple las responsabilidades acordadas.", proceso: "La participación y distribución de responsabilidades es desigual.", apoyo: "El equipo requiere acompañamiento constante para trabajar conjuntamente." }
            ]
          }
        } else {
          estructura.matriz_curricular = matrizNormalizada

          if (!Array.isArray(estructura.rubricas_disciplinares_por_materia) || estructura.rubricas_disciplinares_por_materia.length === 0) {
            estructura.rubricas_disciplinares_por_materia = construirRubricasPorMateriaFallback(
              matrizNormalizada,
              estructura.producto || 'Producto final común'
            )
          }
        }

        if ((!estructura.actividades_por_materia || estructura.actividades_por_materia.length === 0) && Array.isArray(data.semanas) && data.semanas.length > 0) {
          estructura.actividades_por_materia = data.semanas
        }

        setPlan(estructura)
      } catch (err) {
        console.error('Error general al cargar:', err)
      } finally {
        setCargando(false)
      }
    }
    cargar()
  }, [proyectoId, router])

  // Verificación estricta de propiedad del documento
  const esDueno = Boolean(
    proyectoRaw &&
    usuarioActualId &&
    String(proyectoRaw.docente_id || '').trim() === String(usuarioActualId).trim()
  )

  const handleGuardarCambios = async () => {
    if (!esDueno || !proyectoId || !usuarioActualId) {
      setModalAlerta({
        tipo: 'info',
        titulo: 'Modo solo lectura',
        mensaje: 'Este proyecto interdisciplinar pertenece a otro docente. Clónalo a tu cuenta para editarlo libremente.',
      })
      return
    }

    setGuardando(true)
    setMensaje(null)
    try {
      const { error } = await supabase
        .from('planificaciones_microcurriculares')
        .update({
          titulo_sia: plan.titulo,
          descripcion_sia: plan.descripcion_proyecto,
          competencia_especifica: plan.desafio,
          bloques_competencias: plan.matriz_curricular,
          semanas: plan.actividades_por_materia,
          filas_saberes: plan
        })
        .eq('id', proyectoId)
        .eq('docente_id', usuarioActualId)

      if (error) throw error

      setMensaje({ tipo: 'exito', texto: '¡Cambios guardados con éxito en la base de datos!' })
      setModoEdicion(false)
    } catch (e: any) {
      setMensaje({ tipo: 'error', texto: 'Error al guardar los cambios: ' + e.message })
    } finally {
      setGuardando(false)
    }
  }

  const handleClonarProyecto = async () => {
    if (!proyectoRaw || !usuarioActualId) return

    if (esDueno) {
      setModalAlerta({
        tipo: 'info',
        titulo: 'No se puede clonar',
        mensaje: 'Este proyecto te pertenece y no se puede clonar.',
      })
      return
    }

    setClonando(true)
    try {
      const instVisitante = docenteVisitante?.institutions || docenteVisitante?.instituciones
      const anioDestino = instVisitante?.anio_lectivo_activo || proyectoRaw.anio_lectivo || '2026-2027'
      const nombreNuevoDueno =
        `${docenteVisitante?.nombres || ''} ${docenteVisitante?.apellidos || ''}`.trim() ||
        'Docente Educamet'

      const copiaProfunda = JSON.parse(JSON.stringify(proyectoRaw))
      const { id, created_at, updated_at, copias_count, instituciones, ...camposHeredados } = copiaProfunda

      const payloadNuevoProyecto: Record<string, any> = {
        ...camposHeredados,
        docente_id: usuarioActualId,
        institucion_id: docenteVisitante?.institucion_id || null,
        autor_nombre: nombreNuevoDueno,
        anio_lectivo: anioDestino,
        paralelo: proyectoRaw.paralelo || 'A',
        titulo_sia: `${proyectoRaw.titulo_sia || plan?.titulo || 'Proyecto Interdisciplinar'} (Copia)`,
        compartir_comunidad: false,
        copias_count: 0,
      }

      const { data: nuevoRegistro, error } = await supabase
        .from('planificaciones_microcurriculares')
        .insert([payloadNuevoProyecto])
        .select('id')
        .single()

      if (error || !nuevoRegistro?.id) {
        throw new Error(error?.message || 'No se pudo copiar el proyecto en tu cuenta.')
      }

      await supabase.rpc('incrementar_copias_microcurricular', { plan_uuid: proyectoRaw.id })

      setModalAlerta({
        tipo: 'exito',
        titulo: '¡Proyecto clonado con éxito!',
        mensaje: 'Se ha guardado una copia independiente en tu cuenta personal para que lo edites con tus datos. El proyecto original permanece intacto.',
        accionTexto: 'Abrir mi copia',
        onConfirmar: () => {
          setModalAlerta(null)
          router.push(`/docente/proyecto-interdisciplinar/ver?id=${nuevoRegistro.id}`)
        },
      })
    } catch (e: any) {
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al clonar',
        mensaje: e.message || 'No se pudo clonar el proyecto interdisciplinar.',
      })
    } finally {
      setClonando(false)
    }
  }

  const nombreDocenteStr = docente ? `${docente.nombres || ''} ${docente.apellidos || ''}`.trim() : 'Docente Responsable'

  const handleDescargarPDF = async () => {
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('p', 'mm', 'a4')

      const colorAzulEncabezado = [217, 226, 243] as [number, number, number]
      const colorGrisSub = [237, 237, 237] as [number, number, number]
      const colorTexto = [0, 0, 0] as [number, number, number]

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text('PROYECTO INTERDISCIPLINAR PARA LA EVALUACIÓN SUMATIVA', 105, 14, { align: 'center' })

      const infoBody = [
        [
          { content: `Institución educativa: ${proyectoRaw?.instituciones?.nombre_institucion || '16 DE ABRIL'}`, styles: { fontStyle: 'bold' as const } },
          { content: `Año lectivo: ${proyectoRaw?.instituciones?.anio_lectivo_activo || '2026–2027'}`, styles: { fontStyle: 'bold' as const } }
        ],
        [
          `Grado/Curso y paralelo: ${proyectoRaw?.grado_curso || ''} "${proyectoRaw?.paralelo || 'A'}"`,
          `Docentes: ${nombreDocenteStr}`
        ],
        [
          `Duración: ${proyectoRaw?.no_semanas || 2} semanas`,
          `Trimestre: ${proyectoRaw?.trimestre || '1'}`
        ],
        [
          { content: `Asignaturas: ${proyectoRaw?.asignaturas_conexion || ''}`, colSpan: 2 }
        ],
        [
          { content: `Proyecto interdisciplinar: “${plan.titulo || ''}”`, colSpan: 2, styles: { fontStyle: 'bold' as const } }
        ],
        [
          { content: `Objetivo del proyecto: ${plan.objetivo_proyecto || ''}`, colSpan: 2 }
        ],
        [
          { content: `Descripción del proyecto: ${plan.descripcion_proyecto || ''}`, colSpan: 2 }
        ],
        [
          { content: `Desafío: ${plan.desafio || ''}`, colSpan: 2, styles: { fontStyle: 'italic' as const } }
        ],
        [
          { content: `Producto: ${plan.producto || ''}`, colSpan: 2, styles: { fontStyle: 'bold' as const } }
        ]
      ]

      autoTable(doc, {
        startY: 18,
        theme: 'grid',
        body: infoBody,
        styles: { fontSize: 7, cellPadding: 2, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 93 }, 1: { cellWidth: 93 } }
      })

      const matrizRows = (plan.matriz_curricular || []).map((m: any) => [
        m.asignatura || '',
        m.competencias_especificas || '',
        m.indicadores_evaluacion || '',
        m.saberes_declarativos || '',
        m.saberes_procedimentales || '',
        m.saberes_actitudinales || ''
      ])

      const yMatriz = (doc as any).lastAutoTable.finalY + 4
      doc.setFontSize(8.5)
      doc.text('Planificación del proyecto interdisciplinar', 12, yMatriz)

      autoTable(doc, {
        startY: yMatriz + 2,
        theme: 'grid',
        head: [
          [
            { content: 'Asignatura', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
            { content: 'Competencias específicas', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
            { content: 'Indicadores de evaluación', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
            { content: 'Saberes', colSpan: 3, styles: { halign: 'center' as const } }
          ],
          [
            { content: 'Declarativos', styles: { halign: 'center' as const } },
            { content: 'Procedimentales', styles: { halign: 'center' as const } },
            { content: 'Actitudinales', styles: { halign: 'center' as const } }
          ]
        ],
        body: matrizRows,
        headStyles: { fillColor: colorAzulEncabezado, textColor: colorTexto, fontStyle: 'bold', fontSize: 6.5, lineColor: [0, 0, 0], lineWidth: 0.2 },
        styles: { fontSize: 6, cellPadding: 1.8, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: {
          0: { cellWidth: 22 },
          1: { cellWidth: 42 },
          2: { cellWidth: 38 },
          3: { cellWidth: 28 },
          4: { cellWidth: 30 },
          5: { cellWidth: 26 }
        }
      })

      const yFases = (doc as any).lastAutoTable.finalY + 4
      doc.setFontSize(8.5)
      doc.text('FASES', 12, yFases)

      const fasesRows = (plan.fases_proyecto || []).map((f: any) => [
        f.fase,
        f.pregunta_orientadora,
        f.resultado
      ])

      autoTable(doc, {
        startY: yFases + 2,
        theme: 'grid',
        head: [['Fase', 'Pregunta orientadora', 'Resultado']],
        body: fasesRows,
        headStyles: { fillColor: colorAzulEncabezado, textColor: colorTexto, fontStyle: 'bold', fontSize: 7, lineColor: [0, 0, 0], lineWidth: 0.2 },
        styles: { fontSize: 6.5, cellPadding: 2, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 55 }, 1: { cellWidth: 70 }, 2: { cellWidth: 61 } }
      })

      let yActual = (doc as any).lastAutoTable.finalY + 4

      ;(plan.actividades_por_materia || []).forEach((asigItem: any, idx: number) => {
        const bodyMateria = (asigItem.fases || []).map((f: any) => [
          f.fase_titulo,
          `Pregunta orientadora: ${f.pregunta_orientadora}\n\nActividades:\n${f.actividades}`,
          f.recursos
        ])

        autoTable(doc, {
          startY: yActual + 2,
          theme: 'grid',
          head: [
            [{ content: `${idx + 1}. (${asigItem.asignatura.toUpperCase()}): PROYECTO INTERDISCIPLINARIO – SEMANA 1 y 2`, colSpan: 3, styles: { fillColor: colorAzulEncabezado, textColor: colorTexto, fontStyle: 'bold', fontSize: 7.5, halign: 'left' as const } }],
            ['FASE:', 'ACTIVIDADES', 'RECURSOS']
          ],
          body: bodyMateria,
          headStyles: { fillColor: colorGrisSub, textColor: colorTexto, fontStyle: 'bold', fontSize: 7, lineColor: [0, 0, 0], lineWidth: 0.2 },
          styles: { fontSize: 6.2, cellPadding: 2, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
          columnStyles: { 0: { cellWidth: 42 }, 1: { cellWidth: 104 }, 2: { cellWidth: 40 } }
        })

        yActual = (doc as any).lastAutoTable.finalY + 4
      })

      doc.setFontSize(8.5)
      doc.text('1. Instrumentos de Evaluación Disciplinar por Asignatura (Rúbricas Analíticas)', 12, yActual)
      yActual += 2

      ;(plan.rubricas_disciplinares_por_materia || []).forEach((rubAsig: any, rIdx: number) => {
        const filasCriterios = (rubAsig.criterios || []).map((c: any) => [
          c.criterio || '',
          c.destacado || '',
          c.esperado || '',
          c.proceso || '',
          c.apoyo || ''
        ])

        autoTable(doc, {
          startY: yActual + 2,
          theme: 'grid',
          head: [
            [{ content: `1.${rIdx + 1}. RÚBRICA ANALÍTICA DISCIPLINAR – ${String(rubAsig.asignatura || '').toUpperCase()} (Puntaje máx: 16 pts)`, colSpan: 5, styles: { fillColor: colorAzulEncabezado, textColor: colorTexto, fontStyle: 'bold', fontSize: 7, halign: 'left' as const } }],
            ['Criterio Disciplinar (' + rubAsig.asignatura + ')', '4 – Logro destacado', '3 – Logro esperado', '2 – En proceso', '1 – Requiere apoyo']
          ],
          body: filasCriterios,
          headStyles: { fillColor: colorGrisSub, textColor: colorTexto, fontStyle: 'bold', fontSize: 6.5, lineColor: [0, 0, 0], lineWidth: 0.2 },
          styles: { fontSize: 6, cellPadding: 1.8, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
          columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 37 }, 2: { cellWidth: 37 }, 3: { cellWidth: 37 }, 4: { cellWidth: 37 } }
        })

        yActual = (doc as any).lastAutoTable.finalY + 3
      })

      doc.setFontSize(8.5)
      doc.text('2. Instrumento de Evaluación Interdisciplinar (Producto Final Común)', 12, yActual + 2)

      const rubRows = (plan.rubrica_interdisciplinar || []).map((r: any) => [
        r.criterio,
        r.destacado,
        r.esperado,
        r.proceso,
        r.apoyo
      ])

      autoTable(doc, {
        startY: yActual + 4,
        theme: 'grid',
        head: [['Criterio Interdisciplinar', '4 – Logro destacado', '3 – Logro esperado', '2 – En proceso', '1 – Requiere apoyo']],
        body: rubRows,
        headStyles: { fillColor: colorAzulEncabezado, textColor: colorTexto, fontStyle: 'bold', fontSize: 6.5, lineColor: [0, 0, 0], lineWidth: 0.2 },
        styles: { fontSize: 6, cellPadding: 1.8, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 37 }, 2: { cellWidth: 37 }, 3: { cellWidth: 37 }, 4: { cellWidth: 37 } }
      })

      const yFirmas = (doc as any).lastAutoTable.finalY + 6
      autoTable(doc, {
        startY: yFirmas,
        theme: 'grid',
        body: [
          [
            `REALIZADO POR:\n\n\n\n${nombreDocenteStr}\nFECHA: ___________________`,
            'REVISADO POR:\n\n\n\nComisión Técnico-Pedagógica\nFECHA: ___________________',
            'APROBADO POR:\n\n\n\nAutoridad Institucional\nFECHA: ___________________'
          ]
        ],
        styles: { fontSize: 7, cellPadding: 3, textColor: colorTexto, lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 62 }, 2: { cellWidth: 62 } }
      })

      doc.save(`Proyecto_Interdisciplinar_${proyectoRaw?.grado_curso || '8vo_EGB'}.pdf`)
    } catch (e) {
      console.error(e)
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al generar PDF',
        mensaje: 'No se pudo generar el archivo PDF del proyecto.',
      })
    } finally {
      setGenerandoPdf(false)
    }
  }

  // Exportación nativa a .DOCX (OpenXML) con tablas y rúbricas completas
  const handleDescargarWord = async () => {
    if (!plan) return
    setGenerandoWord(true)
    try {
      const docx = await import('docx')
      const {
        Document,
        Packer,
        Paragraph,
        Table,
        TableRow,
        TableCell,
        TextRun,
        WidthType,
        AlignmentType,
        BorderStyle,
        VerticalAlign,
      } = docx

      const bordeNegro = { style: BorderStyle.SINGLE, size: 6, color: '000000' }
      const bordesCelda = { top: bordeNegro, bottom: bordeNegro, left: bordeNegro, right: bordeNegro }
      const margenesCelda = { top: 75, bottom: 75, left: 100, right: 100 }

      const COLOR_AZUL = 'D9E2F3'
      const COLOR_GRIS = 'EDEDED'
      const COLOR_NOTA = 'F8FAFC'

      const crearParrafos = (
        texto: string,
        opts?: { bold?: boolean; italic?: boolean; size?: number; align?: any; prefixBold?: string }
      ) => {
        const lineas = String(texto || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)

        if (lineas.length === 0) {
          return [
            new Paragraph({
              alignment: opts?.align || AlignmentType.LEFT,
              spacing: { after: 35 },
              children: [
                ...(opts?.prefixBold
                  ? [new TextRun({ text: opts.prefixBold, bold: true, size: opts?.size || 17, font: 'Calibri' })]
                  : []),
                new TextRun({
                  text: 'N/A',
                  bold: opts?.bold,
                  italics: opts?.italic,
                  size: opts?.size || 17,
                  font: 'Calibri',
                }),
              ],
            }),
          ]
        }

        return lineas.map(
          (linea, idx) =>
            new Paragraph({
              alignment: opts?.align || AlignmentType.LEFT,
              spacing: { after: 35 },
              children: [
                ...(idx === 0 && opts?.prefixBold
                  ? [new TextRun({ text: opts.prefixBold, bold: true, size: opts?.size || 17, font: 'Calibri' })]
                  : []),
                new TextRun({
                  text: linea,
                  bold: opts?.bold,
                  italics: opts?.italic,
                  size: opts?.size || 17,
                  font: 'Calibri',
                }),
              ],
            })
        )
      }

      const celda = (
        children: any[],
        opts?: {
          colSpan?: number
          rowSpan?: number
          fill?: string
          widthPct?: number
          vAlign?: any
        }
      ) =>
        new TableCell({
          columnSpan: opts?.colSpan,
          rowSpan: opts?.rowSpan,
          borders: bordesCelda,
          margins: margenesCelda,
          verticalAlign: opts?.vAlign || VerticalAlign.TOP,
          shading: opts?.fill ? { fill: opts.fill } : undefined,
          width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
          children,
        })

      const nombreInst = proyectoRaw?.instituciones?.nombre_institucion || '16 DE ABRIL'
      const anioLectivo = proyectoRaw?.instituciones?.anio_lectivo_activo || '2026–2027'
      const gradoParalelo = `${proyectoRaw?.grado_curso || ''} "${proyectoRaw?.paralelo || 'A'}"`

      // 1. TABLA DATOS INFORMATIVOS
      const tablaDatos = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              celda(crearParrafos('DATOS INFORMATIVOS', { bold: true, size: 18 }), { colSpan: 2, fill: COLOR_AZUL }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(nombreInst, { prefixBold: 'Institución educativa: ', size: 17 }), { widthPct: 50 }),
              celda(crearParrafos(anioLectivo, { prefixBold: 'Año lectivo: ', size: 17 }), { widthPct: 50 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(gradoParalelo, { prefixBold: 'Grado/Curso y paralelo: ', size: 17 }), { widthPct: 50 }),
              celda(crearParrafos(nombreDocenteStr, { prefixBold: 'Docentes: ', size: 17 }), { widthPct: 50 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(`${proyectoRaw?.no_semanas || 2} semanas`, { prefixBold: 'Duración: ', size: 17 }), { widthPct: 50 }),
              celda(crearParrafos(`${proyectoRaw?.trimestre || '1'}`, { prefixBold: 'Trimestre: ', size: 17 }), { widthPct: 50 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(proyectoRaw?.asignaturas_conexion || 'N/A', { prefixBold: 'Asignaturas: ', size: 17 }), { colSpan: 2 }),
            ],
          }),
          new TableRow({
            children: [
              celda(
                crearParrafos(`“${plan.titulo || ''}”`, { prefixBold: 'Proyecto interdisciplinar: ', bold: true, size: 18 }),
                { colSpan: 2 }
              ),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(plan.objetivo_proyecto || '', { prefixBold: 'Objetivo del proyecto: ', size: 17 }), { colSpan: 2 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(plan.descripcion_proyecto || '', { prefixBold: 'Descripción del proyecto: ', size: 17 }), { colSpan: 2 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(plan.desafio || '', { prefixBold: 'Desafío: ', italic: true, size: 17 }), { colSpan: 2 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(plan.producto || '', { prefixBold: 'Producto: ', bold: true, size: 17 }), { colSpan: 2 }),
            ],
          }),
        ],
      })

      // 2. TABLA MATRIZ CURRICULAR
      const filasMatriz = (plan.matriz_curricular || []).map(
        (m: any) =>
          new TableRow({
            children: [
              celda(crearParrafos(m.asignatura || '', { bold: true, size: 16 }), { widthPct: 13 }),
              celda(crearParrafos(m.competencias_especificas || '', { size: 16 }), { widthPct: 22 }),
              celda(crearParrafos(m.indicadores_evaluacion || '', { size: 16 }), { widthPct: 20 }),
              celda(crearParrafos(m.saberes_declarativos || '', { size: 16 }), { widthPct: 15 }),
              celda(crearParrafos(m.saberes_procedimentales || '', { size: 16 }), { widthPct: 15 }),
              celda(crearParrafos(m.saberes_actitudinales || '', { size: 16 }), { widthPct: 15 }),
            ],
          })
      )

      const tablaMatriz = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              celda(crearParrafos('Asignatura', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                rowSpan: 2,
                fill: COLOR_AZUL,
                vAlign: VerticalAlign.CENTER,
                widthPct: 13,
              }),
              celda(crearParrafos('Competencias específicas', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                rowSpan: 2,
                fill: COLOR_AZUL,
                vAlign: VerticalAlign.CENTER,
                widthPct: 22,
              }),
              celda(crearParrafos('Indicadores de evaluación', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                rowSpan: 2,
                fill: COLOR_AZUL,
                vAlign: VerticalAlign.CENTER,
                widthPct: 20,
              }),
              celda(crearParrafos('Saberes', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                colSpan: 3,
                fill: COLOR_AZUL,
                vAlign: VerticalAlign.CENTER,
                widthPct: 45,
              }),
            ],
          }),
          new TableRow({
            tableHeader: true,
            children: [
              celda(crearParrafos('Declarativos', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 15 }),
              celda(crearParrafos('Procedimentales', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 15 }),
              celda(crearParrafos('Actitudinales', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 15 }),
            ],
          }),
          ...filasMatriz,
        ],
      })

      // 3. TABLA FASES GENERALES
      const tablaFases = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              celda(crearParrafos('Fase', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 25 }),
              celda(crearParrafos('Pregunta orientadora', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 40 }),
              celda(crearParrafos('Resultado', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 35 }),
            ],
          }),
          ...(plan.fases_proyecto || []).map(
            (f: any) =>
              new TableRow({
                children: [
                  celda(crearParrafos(f.fase || '', { bold: true, size: 16 }), { widthPct: 25 }),
                  celda(crearParrafos(f.pregunta_orientadora || '', { italic: true, size: 16 }), { widthPct: 40 }),
                  celda(crearParrafos(f.resultado || '', { bold: true, size: 16 }), { widthPct: 35 }),
                ],
              })
          ),
        ],
      })

      const elementosDoc: any[] = [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 140 },
          children: [
            new TextRun({
              text: 'PROYECTO INTERDISCIPLINAR PARA LA EVALUACIÓN SUMATIVA',
              bold: true,
              size: 22,
              font: 'Calibri',
            }),
          ],
        }),
        tablaDatos,
        new Paragraph({
          spacing: { before: 140, after: 80 },
          children: [new TextRun({ text: 'Planificación del proyecto interdisciplinar', bold: true, size: 19, font: 'Calibri' })],
        }),
        tablaMatriz,
        new Paragraph({
          spacing: { before: 140, after: 80 },
          children: [new TextRun({ text: 'FASES', bold: true, size: 19, font: 'Calibri' })],
        }),
        tablaFases,
        new Paragraph({
          spacing: { before: 160, after: 80 },
          children: [
            new TextRun({
              text: 'PLANIFICACIÓN POR ASIGNATURA (FASES, ACTIVIDADES Y RECURSOS)',
              bold: true,
              size: 19,
              font: 'Calibri',
            }),
          ],
        }),
      ]

      // 4. TABLAS POR ASIGNATURA
      ;(plan.actividades_por_materia || []).forEach((asigItem: any, idx: number) => {
        const tablaAsig = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                celda(
                  crearParrafos(`${idx + 1}. (${String(asigItem.asignatura || '').toUpperCase()}): PROYECTO INTERDISCIPLINARIO – SEMANA 1 y 2`, {
                    bold: true,
                    size: 17,
                  }),
                  { colSpan: 3, fill: COLOR_AZUL }
                ),
              ],
            }),
            new TableRow({
              tableHeader: true,
              children: [
                celda(crearParrafos('FASE:', { bold: true, size: 16 }), { fill: COLOR_GRIS, widthPct: 22 }),
                celda(crearParrafos('ACTIVIDADES', { bold: true, size: 16 }), { fill: COLOR_GRIS, widthPct: 54 }),
                celda(crearParrafos('RECURSOS', { bold: true, size: 16 }), { fill: COLOR_GRIS, widthPct: 24 }),
              ],
            }),
            ...(asigItem.fases || []).map(
              (f: any) =>
                new TableRow({
                  children: [
                    celda(crearParrafos(f.fase_titulo || '', { bold: true, size: 16 }), { widthPct: 22 }),
                    celda(
                      [
                        ...crearParrafos(f.pregunta_orientadora || '', { prefixBold: 'Pregunta orientadora: ', italic: true, size: 16 }),
                        ...crearParrafos('Actividades:', { bold: true, size: 16 }),
                        ...crearParrafos(f.actividades || '', { size: 16 }),
                      ],
                      { widthPct: 54 }
                    ),
                    celda(crearParrafos(f.recursos || '', { size: 16 }), { widthPct: 24 }),
                  ],
                })
            ),
          ],
        })

        elementosDoc.push(tablaAsig, new Paragraph({ text: '', spacing: { after: 120 } }))
      })

      // 5. RÚBRICAS ANALÍTICAS DISCIPLINARES
      elementosDoc.push(
        new Paragraph({
          spacing: { before: 120, after: 80 },
          children: [
            new TextRun({
              text: '1. INSTRUMENTOS DE EVALUACIÓN DISCIPLINAR POR ASIGNATURA (RÚBRICAS ANALÍTICAS)',
              bold: true,
              size: 19,
              font: 'Calibri',
            }),
          ],
        })
      )

      ;(plan.rubricas_disciplinares_por_materia || []).forEach((rubAsig: any, rIdx: number) => {
        const tablaRub = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                celda(
                  crearParrafos(
                    `1.${rIdx + 1}. RÚBRICA ANALÍTICA DISCIPLINAR: ${String(rubAsig.asignatura || '').toUpperCase()} (Puntaje máximo: 16 puntos)`,
                    { bold: true, size: 16 }
                  ),
                  { colSpan: 5, fill: COLOR_AZUL }
                ),
              ],
            }),
            new TableRow({
              tableHeader: true,
              children: [
                celda(crearParrafos(`Criterio disciplinar (${rubAsig.asignatura})`, { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_GRIS, widthPct: 20 }),
                celda(crearParrafos('4 – Logro destacado', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_GRIS, widthPct: 20 }),
                celda(crearParrafos('3 – Logro esperado', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_GRIS, widthPct: 20 }),
                celda(crearParrafos('2 – En proceso', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_GRIS, widthPct: 20 }),
                celda(crearParrafos('1 – Requiere apoyo', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_GRIS, widthPct: 20 }),
              ],
            }),
            ...(rubAsig.criterios || []).map(
              (crit: any) =>
                new TableRow({
                  children: [
                    celda(crearParrafos(crit.criterio || '', { bold: true, size: 15 }), { widthPct: 20 }),
                    celda(crearParrafos(crit.destacado || '', { size: 15 }), { widthPct: 20 }),
                    celda(crearParrafos(crit.esperado || '', { size: 15 }), { widthPct: 20 }),
                    celda(crearParrafos(crit.proceso || '', { size: 15 }), { widthPct: 20 }),
                    celda(crearParrafos(crit.apoyo || '', { size: 15 }), { widthPct: 20 }),
                  ],
                })
            ),
          ],
        })

        elementosDoc.push(tablaRub, new Paragraph({ text: '', spacing: { after: 100 } }))
      })

      // 6. RÚBRICA INTERDISCIPLINAR ÚNICA
      elementosDoc.push(
        new Paragraph({
          spacing: { before: 120, after: 80 },
          children: [
            new TextRun({
              text: '2. INSTRUMENTO DE EVALUACIÓN INTERDISCIPLINAR (PRODUCTO FINAL COMÚN)',
              bold: true,
              size: 19,
              font: 'Calibri',
            }),
          ],
        })
      )

      const tablaRubInter = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              celda(crearParrafos('Criterio interdisciplinar', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 20 }),
              celda(crearParrafos('4 – Logro destacado', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 20 }),
              celda(crearParrafos('3 – Logro esperado', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 20 }),
              celda(crearParrafos('2 – En proceso', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 20 }),
              celda(crearParrafos('1 – Requiere apoyo', { bold: true, size: 15, align: AlignmentType.CENTER }), { fill: COLOR_AZUL, widthPct: 20 }),
            ],
          }),
          ...(plan.rubrica_interdisciplinar || []).map(
            (r: any) =>
              new TableRow({
                children: [
                  celda(crearParrafos(r.criterio || '', { bold: true, size: 15 }), { widthPct: 20 }),
                  celda(crearParrafos(r.destacado || '', { size: 15 }), { widthPct: 20 }),
                  celda(crearParrafos(r.esperado || '', { size: 15 }), { widthPct: 20 }),
                  celda(crearParrafos(r.proceso || '', { size: 15 }), { widthPct: 20 }),
                  celda(crearParrafos(r.apoyo || '', { size: 15 }), { widthPct: 20 }),
                ],
              })
          ),
        ],
      })

      const tablaEscalaNota = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              celda(
                crearParrafos(
                  'Puntaje máximo interdisciplinar: 24 puntos (6 criterios × 4 pts). Conversión sobre 10: Calificación interdisciplinar = (puntaje obtenido ÷ 24) × 10.\nCálculo de la Nota Final de Evaluación Sumativa en cada asignatura: Nota Final = (Calificación Disciplinar de la Materia + Calificación Interdisciplinar del Producto) ÷ 2.',
                  { size: 15 }
                ),
                { fill: COLOR_NOTA }
              ),
            ],
          }),
        ],
      })

      // 7. FIRMAS DE RESPONSABILIDAD
      const tablaFirmas = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              celda(
                crearParrafos(`REALIZADO POR:\n\n\n\n${nombreDocenteStr}\nFECHA: ______________________`, { size: 16 }),
                { widthPct: 33.33 }
              ),
              celda(
                crearParrafos('REVISADO POR:\n\n\n\nComisión Técnico-Pedagógica\nFECHA: ______________________', { size: 16 }),
                { widthPct: 33.33 }
              ),
              celda(
                crearParrafos('APROBADO POR:\n\n\n\nAutoridad Institucional\nFECHA: ______________________', { size: 16 }),
                { widthPct: 33.34 }
              ),
            ],
          }),
        ],
      })

      elementosDoc.push(
        tablaRubInter,
        new Paragraph({ text: '', spacing: { after: 80 } }),
        tablaEscalaNota,
        new Paragraph({ text: '', spacing: { after: 160 } }),
        tablaFirmas
      )

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                margin: { top: 650, right: 650, bottom: 650, left: 650 },
              },
            },
            children: elementosDoc,
          },
        ],
      })

      const blob = await Packer.toBlob(doc)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Proyecto_Interdisciplinar_${proyectoRaw?.grado_curso || '8vo_EGB'}.docx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e: any) {
      console.error(e)
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al exportar Word (.docx)',
        mensaje: e.message || 'No se pudo generar el documento Word.',
      })
    } finally {
      setGenerandoWord(false)
    }
  }

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Proyecto Interdisciplinar...</p>
        </div>
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="p-12 text-center text-xs font-bold text-slate-500 bg-white rounded-3xl border border-slate-200 max-w-xl mx-auto my-12 space-y-3">
        <p>No se encontró la información del proyecto interdisciplinar (ID: {proyectoId || 'Sin ID'}).</p>
        <button
          onClick={() => router.push(origenURL === 'comunidad' ? '/docente/comunidad' : '/docente/planificador')}
          className="px-4 py-2 bg-[#4b4c99] text-white rounded-xl text-xs font-bold cursor-pointer"
        >
          {origenURL === 'comunidad' ? 'Volver al Banco Colaborativo' : 'Volver a Mis Planificaciones'}
        </button>
      </div>
    )
  }

  const vieneDeComunidad = !esDueno || origenURL === 'comunidad'

  return (
    <div className="min-h-screen bg-slate-100 p-3 md:p-6 print:p-0 print:bg-white font-sans space-y-4 w-full relative">
      
      {/* MODAL FLOTANTE CON FONDO DESENFOCADO */}
      {modalAlerta && mounted && createPortal(
        <div
          onClick={() => setModalAlerta(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-4 transition-all duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[32px] max-w-md w-full p-7 md:p-8 shadow-2xl border border-slate-200/90 text-center space-y-5 animate-in zoom-in-95 duration-200"
          >
            <div
              className={`mx-auto w-16 h-16 rounded-2xl flex items-center justify-center shadow-2xs ${
                modalAlerta.tipo === 'exito'
                  ? 'bg-[#45b3a5]/15 text-[#2e857a] border border-[#45b3a5]/30'
                  : modalAlerta.tipo === 'error'
                  ? 'bg-[#de5860]/15 text-[#de5860] border border-[#de5860]/30'
                  : 'bg-[#4b4c99]/10 text-[#4b4c99] border border-[#4b4c99]/20'
              }`}
            >
              {modalAlerta.tipo === 'exito' ? (
                <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.8" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : modalAlerta.tipo === 'error' ? (
                <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
              ) : (
                <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
                </svg>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-black text-slate-900 tracking-tight uppercase">
                {modalAlerta.titulo}
              </h3>
              <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                {modalAlerta.mensaje}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalAlerta(null)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                Cerrar
              </button>

              {modalAlerta.accionTexto && modalAlerta.onConfirmar && (
                <button
                  type="button"
                  onClick={modalAlerta.onConfirmar}
                  style={{ backgroundColor: '#4b4c99' }}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-black text-xs uppercase tracking-wider hover:opacity-95 transition shadow-sm cursor-pointer"
                >
                  {modalAlerta.accionTexto}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* BARRA SUPERIOR DE ACCIONES */}
      <div className="w-full bg-white p-4 md:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 print:hidden">
        <div>
          <button
            onClick={() => router.push(vieneDeComunidad ? '/docente/comunidad' : '/docente/planificador')}
            className="text-xs font-bold text-slate-500 hover:text-[#4b4c99] transition flex items-center gap-1.5 cursor-pointer mb-1"
          >
            {vieneDeComunidad ? '← Volver al Banco Colaborativo' : '← Volver al Panel'}
          </button>
          <h1 className="text-base font-bold text-slate-900">
            {plan.titulo || 'Proyecto Interdisciplinar Oficial'}
          </h1>
          <p className="text-[11px] text-slate-500">
            {!esDueno
              ? 'Vista previa compartida (solo lectura) • Clona este proyecto para adaptarlo a tu aula'
              : modoEdicion
              ? 'Modo Edición Activo: Modifica los campos de texto directamente'
              : 'Evaluación Sumativa Trimestral'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-start lg:justify-end">
          {esDueno ? (
            <>
              <button
                type="button"
                onClick={() => setModoEdicion(!modoEdicion)}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl transition cursor-pointer border ${
                  modoEdicion ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                }`}
              >
                {modoEdicion ? '✕ Terminar Edición' : 'Editar Planificación'}
              </button>

              {modoEdicion && (
                <button
                  type="button"
                  onClick={handleGuardarCambios}
                  disabled={guardando}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  {guardando ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleClonarProyecto}
              disabled={clonando}
              style={{ backgroundColor: '#f6c358', color: '#262161' }}
              className="px-4 py-2 font-black text-xs rounded-xl shadow-2xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
            >
              {clonando ? 'Clonando...' : 'Clonar proyecto a mi cuenta'}
            </button>
          )}

          <button
            type="button"
            onClick={handleDescargarPDF}
            disabled={generandoPdf}
            style={{ backgroundColor: '#4b4c99' }}
            className="px-3.5 py-2 text-white font-bold text-xs rounded-xl shadow-2xs hover:opacity-95 transition cursor-pointer flex items-center gap-1.5"
          >
            {generandoPdf ? 'Generando PDF...' : 'PDF'}
          </button>

          <button
            type="button"
            onClick={handleDescargarWord}
            disabled={generandoWord}
            className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer flex items-center gap-1.5"
          >
            {generandoWord ? 'Generando Word...' : 'Descargar Word (.docx)'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer flex items-center gap-1.5"
          >
            Imprimir
          </button>
        </div>
      </div>

      {mensaje && (
        <div className={`w-full p-4 rounded-2xl text-xs font-bold border shadow-2xs print:hidden ${
          mensaje.tipo === 'exito' ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'
        }`}>
          {mensaje.texto}
        </div>
      )}

      {/* CONTENEDOR VISUALIZADOR */}
      <div 
        id="imprimible-proyecto"
        className="w-full bg-white p-6 md:p-10 shadow-md border border-slate-200 text-black print:p-0 print:border-none print:shadow-none print:max-w-[186mm] print:mx-auto"
        style={{ fontFamily: '"Calibri", "Arial", sans-serif', fontSize: '9pt', lineHeight: '1.25' }}
      >

        {/* TÍTULO PRINCIPAL */}
        <div className="font-bold text-center uppercase mb-3" style={{ fontSize: '11.5pt' }}>
          PROYECTO INTERDISCIPLINAR PARA LA EVALUACIÓN SUMATIVA
        </div>

        {/* 1. DATOS INFORMATIVOS */}
        <div className="border border-black p-3.5 mb-3.5 text-justify">
          <div className="font-bold uppercase mb-2 border-b border-black pb-1">
            Datos informativos
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1.5 mb-2">
            <div><strong>Institución educativa:</strong> {proyectoRaw?.instituciones?.nombre_institucion || '16 DE ABRIL'}</div>
            <div><strong>Año lectivo:</strong> {proyectoRaw?.instituciones?.anio_lectivo_activo || '2026–2027'}</div>
            <div><strong>Grado/Curso y paralelo:</strong> {proyectoRaw?.grado_curso} "{proyectoRaw?.paralelo || 'A'}"</div>
            <div><strong>Docentes:</strong> {nombreDocenteStr}</div>
            <div><strong>Duración:</strong> {proyectoRaw?.no_semanas || 2} semanas</div>
            <div><strong>Trimestre:</strong> {proyectoRaw?.trimestre || '1'}</div>
          </div>
          <p className="my-1.5">
            <strong>Asignaturas:</strong> {proyectoRaw?.asignaturas_conexion || ''}
          </p>
          <hr className="border-t border-black my-2" />
          
          <div className="my-1.5">
            <strong>Proyecto interdisciplinar:</strong>{' '}
            {modoEdicion && esDueno ? (
              <input
                type="text"
                value={plan.titulo || ''}
                onChange={(e) => setPlan({ ...plan, titulo: e.target.value })}
                className="w-full p-1.5 border border-slate-300 font-bold mt-1 text-sm bg-white"
              />
            ) : (
              <span>“{plan.titulo}”</span>
            )}
          </div>

          <div className="my-1.5">
            <strong>Objetivo del proyecto:</strong>{' '}
            {modoEdicion && esDueno ? (
              <textarea
                rows={3}
                value={plan.objetivo_proyecto || ''}
                onChange={(e) => setPlan({ ...plan, objetivo_proyecto: e.target.value })}
                className="w-full p-1.5 border border-slate-300 mt-1 bg-white"
              />
            ) : (
              <span>{plan.objetivo_proyecto}</span>
            )}
          </div>

          <div className="my-1.5">
            <strong>Descripción del proyecto:</strong>{' '}
            {modoEdicion && esDueno ? (
              <textarea
                rows={4}
                value={plan.descripcion_proyecto || ''}
                onChange={(e) => setPlan({ ...plan, descripcion_proyecto: e.target.value })}
                className="w-full p-1.5 border border-slate-300 mt-1 bg-white"
              />
            ) : (
              <span>{plan.descripcion_proyecto}</span>
            )}
          </div>

          <div className="my-1.5">
            <strong>Desafío:</strong>{' '}
            {modoEdicion && esDueno ? (
              <textarea
                rows={2}
                value={plan.desafio || ''}
                onChange={(e) => setPlan({ ...plan, desafio: e.target.value })}
                className="w-full p-1.5 border border-slate-300 italic mt-1 bg-white"
              />
            ) : (
              <span className="italic">{plan.desafio}</span>
            )}
          </div>

          <div className="my-1.5">
            <strong>Producto:</strong>{' '}
            {modoEdicion && esDueno ? (
              <textarea
                rows={2}
                value={plan.producto || ''}
                onChange={(e) => setPlan({ ...plan, producto: e.target.value })}
                className="w-full p-1.5 border border-slate-300 font-bold mt-1 bg-white"
              />
            ) : (
              <span>{plan.producto}</span>
            )}
          </div>
        </div>

        {/* 2. MATRIZ CURRICULAR */}
        <div className="font-bold my-2" style={{ fontSize: '9.5pt' }}>
          Planificación del proyecto interdisciplinar
        </div>
        <div className="w-full overflow-x-auto mb-3.5">
          <table className="w-full border-collapse border border-black text-left">
            <thead>
              <tr>
                <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3', width: '13%' }}>Asignatura</th>
                <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3', width: '22%' }}>Competencias específicas</th>
                <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3', width: '20%' }}>Indicadores de evaluación</th>
                <th colSpan={3} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3' }}>Saberes</th>
              </tr>
              <tr>
                <th className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3', width: '15%' }}>Declarativos</th>
                <th className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3', width: '15%' }}>Procedimentales</th>
                <th className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#d9e2f3', width: '15%' }}>Actitudinales</th>
              </tr>
            </thead>
            <tbody>
              {(plan.matriz_curricular || []).map((item: any, idx: number) => (
                <tr key={idx} className="align-top">
                  <td className="border border-black p-1.5 font-bold">{item.asignatura}</td>
                  <td className="border border-black p-1.5 text-justify">
                    {modoEdicion && esDueno ? (
                      <textarea
                        rows={5}
                        value={item.competencias_especificas || ''}
                        onChange={(e) => {
                          const nueva = [...plan.matriz_curricular]
                          nueva[idx] = { ...nueva[idx], competencias_especificas: e.target.value }
                          setPlan({ ...plan, matriz_curricular: nueva })
                        }}
                        className="w-full p-1 border text-[8pt] bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-line leading-relaxed">{item.competencias_especificas}</p>
                    )}
                  </td>
                  <td className="border border-black p-1.5 text-justify">
                    {modoEdicion && esDueno ? (
                      <textarea
                        rows={5}
                        value={item.indicadores_evaluacion || ''}
                        onChange={(e) => {
                          const nueva = [...plan.matriz_curricular]
                          nueva[idx] = { ...nueva[idx], indicadores_evaluacion: e.target.value }
                          setPlan({ ...plan, matriz_curricular: nueva })
                        }}
                        className="w-full p-1 border text-[8pt] bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-line leading-relaxed">{item.indicadores_evaluacion}</p>
                    )}
                  </td>
                  <td className="border border-black p-1.5">
                    {modoEdicion && esDueno ? (
                      <textarea
                        rows={5}
                        value={item.saberes_declarativos || ''}
                        onChange={(e) => {
                          const nueva = [...plan.matriz_curricular]
                          nueva[idx] = { ...nueva[idx], saberes_declarativos: e.target.value }
                          setPlan({ ...plan, matriz_curricular: nueva })
                        }}
                        className="w-full p-1 border text-[8pt] bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-line leading-relaxed">{item.saberes_declarativos}</p>
                    )}
                  </td>
                  <td className="border border-black p-1.5">
                    {modoEdicion && esDueno ? (
                      <textarea
                        rows={5}
                        value={item.saberes_procedimentales || ''}
                        onChange={(e) => {
                          const nueva = [...plan.matriz_curricular]
                          nueva[idx] = { ...nueva[idx], saberes_procedimentales: e.target.value }
                          setPlan({ ...plan, matriz_curricular: nueva })
                        }}
                        className="w-full p-1 border text-[8pt] bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-line leading-relaxed">{item.saberes_procedimentales}</p>
                    )}
                  </td>
                  <td className="border border-black p-1.5">
                    {modoEdicion && esDueno ? (
                      <textarea
                        rows={5}
                        value={item.saberes_actitudinales || ''}
                        onChange={(e) => {
                          const nueva = [...plan.matriz_curricular]
                          nueva[idx] = { ...nueva[idx], saberes_actitudinales: e.target.value }
                          setPlan({ ...plan, matriz_curricular: nueva })
                        }}
                        className="w-full p-1 border text-[8pt] bg-white"
                      />
                    ) : (
                      <p className="whitespace-pre-line leading-relaxed">{item.saberes_actitudinales}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 3. FASES GENERALES */}
        <div className="font-bold my-2" style={{ fontSize: '9.5pt' }}>FASES</div>
        <div className="w-full overflow-x-auto mb-4">
          <table className="w-full border-collapse border border-black text-left">
            <thead>
              <tr style={{ backgroundColor: '#d9e2f3' }}>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '25%' }}>Fase</th>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '40%' }}>Pregunta orientadora</th>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '35%' }}>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {(plan.fases_proyecto || []).map((f: any, i: number) => (
                <tr key={i} className="align-top">
                  <td className="border border-black p-1.5 font-bold">{f.fase}</td>
                  <td className="border border-black p-1.5 italic">{f.pregunta_orientadora}</td>
                  <td className="border border-black p-1.5 font-semibold">{f.resultado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 4. TABLAS INDIVIDUALES DE ACTIVIDADES POR ASIGNATURA */}
        <div className="font-bold my-3" style={{ fontSize: '10pt', textTransform: 'uppercase' }}>
          Planificación por Asignatura (Fases, Actividades y Recursos)
        </div>

        {(plan.actividades_por_materia || []).map((asigItem: any, asigIdx: number) => (
          <div key={asigIdx} className="mb-4 page-break-inside-avoid w-full overflow-x-auto">
            <table className="w-full border-collapse border border-black text-left">
              <thead>
                <tr>
                  <th 
                    colSpan={3} 
                    className="border border-black p-2 font-bold text-left uppercase"
                    style={{ backgroundColor: '#d9e2f3', fontSize: '9pt' }}
                  >
                    {asigIdx + 1}. ({asigItem.asignatura.toUpperCase()}): PROYECTO INTERDISCIPLINARIO – SEMANA 1 y 2
                  </th>
                </tr>
                <tr style={{ backgroundColor: '#ededed' }}>
                  <th className="border border-black p-1.5 font-bold text-left" style={{ width: '22%' }}>FASE:</th>
                  <th className="border border-black p-1.5 font-bold text-left" style={{ width: '54%' }}>ACTIVIDADES</th>
                  <th className="border border-black p-1.5 font-bold text-left" style={{ width: '24%' }}>RECURSOS</th>
                </tr>
              </thead>
              <tbody>
                {(asigItem.fases || []).map((fase: any, fIdx: number) => (
                  <tr key={fIdx} className="align-top">
                    <td className="border border-black p-2 font-bold">
                      {fase.fase_titulo}
                    </td>
                    <td className="border border-black p-2 text-justify">
                      <p className="italic text-slate-700 mb-1.5 text-[8.5pt]">
                        <strong>Pregunta orientadora:</strong> {fase.pregunta_orientadora}
                      </p>
                      <strong className="block text-[8.5pt] uppercase mb-1">Actividades:</strong>
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={4}
                          value={fase.actividades || ''}
                          onChange={(e) => {
                            const copia = [...plan.actividades_por_materia]
                            copia[asigIdx].fases[fIdx].actividades = e.target.value
                            setPlan({ ...plan, actividades_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] bg-white"
                        />
                      ) : (
                        <p className="whitespace-pre-line text-[8.5pt] leading-relaxed">{fase.actividades}</p>
                      )}
                    </td>
                    <td className="border border-black p-2">
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={4}
                          value={fase.recursos || ''}
                          onChange={(e) => {
                            const copia = [...plan.actividades_por_materia]
                            copia[asigIdx].fases[fIdx].recursos = e.target.value
                            setPlan({ ...plan, actividades_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] bg-white"
                        />
                      ) : (
                        <p className="whitespace-pre-line text-[8.5pt]">{fase.recursos}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {/* 5. RÚBRICAS ANALÍTICAS DISCIPLINARES */}
        <div className="font-bold mt-5 mb-2" style={{ fontSize: '10pt', textTransform: 'uppercase' }}>
          1. Instrumentos de Evaluación Disciplinar por Asignatura (Rúbricas Analíticas)
        </div>
        <p className="text-[8pt] mb-3">
          <strong>Proyecto:</strong> {plan.titulo} | <strong>Grado:</strong> {proyectoRaw?.grado_curso} | <strong>Técnica:</strong> Análisis del desempeño disciplinar | <strong>Instrumento:</strong> Rúbrica analítica específica por materia.
        </p>

        {(plan.rubricas_disciplinares_por_materia || []).map((rubAsig: any, rIdx: number) => (
          <div key={rIdx} className="mb-4 page-break-inside-avoid w-full overflow-x-auto">
            <table className="w-full border-collapse border border-black text-left">
              <thead>
                <tr>
                  <th 
                    colSpan={5} 
                    className="border border-black p-2 font-bold text-left uppercase"
                    style={{ backgroundColor: '#d9e2f3', fontSize: '8.5pt' }}
                  >
                    1.{rIdx + 1}. RÚBRICA ANALÍTICA DISCIPLINAR: {String(rubAsig.asignatura || '').toUpperCase()} (Puntaje máximo: 16 puntos)
                  </th>
                </tr>
                <tr style={{ backgroundColor: '#ededed' }}>
                  <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>Criterio disciplinar ({rubAsig.asignatura})</th>
                  <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>4 – Logro destacado</th>
                  <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>3 – Logro esperado</th>
                  <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>2 – En proceso</th>
                  <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>1 – Requiere apoyo</th>
                </tr>
              </thead>
              <tbody>
                {(rubAsig.criterios || []).map((crit: any, cIdx: number) => (
                  <tr key={cIdx} className="align-top text-[8pt]">
                    <td className="border border-black p-1.5 font-bold">
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={3}
                          value={crit.criterio || ''}
                          onChange={(e) => {
                            const copia = [...plan.rubricas_disciplinares_por_materia]
                            copia[rIdx].criterios[cIdx].criterio = e.target.value
                            setPlan({ ...plan, rubricas_disciplinares_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] font-bold bg-white"
                        />
                      ) : (
                        crit.criterio
                      )}
                    </td>
                    <td className="border border-black p-1.5">
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={3}
                          value={crit.destacado || ''}
                          onChange={(e) => {
                            const copia = [...plan.rubricas_disciplinares_por_materia]
                            copia[rIdx].criterios[cIdx].destacado = e.target.value
                            setPlan({ ...plan, rubricas_disciplinares_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] bg-white"
                        />
                      ) : (
                        crit.destacado
                      )}
                    </td>
                    <td className="border border-black p-1.5">
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={3}
                          value={crit.esperado || ''}
                          onChange={(e) => {
                            const copia = [...plan.rubricas_disciplinares_por_materia]
                            copia[rIdx].criterios[cIdx].esperado = e.target.value
                            setPlan({ ...plan, rubricas_disciplinares_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] bg-white"
                        />
                      ) : (
                        crit.esperado
                      )}
                    </td>
                    <td className="border border-black p-1.5">
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={3}
                          value={crit.proceso || ''}
                          onChange={(e) => {
                            const copia = [...plan.rubricas_disciplinares_por_materia]
                            copia[rIdx].criterios[cIdx].proceso = e.target.value
                            setPlan({ ...plan, rubricas_disciplinares_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] bg-white"
                        />
                      ) : (
                        crit.proceso
                      )}
                    </td>
                    <td className="border border-black p-1.5">
                      {modoEdicion && esDueno ? (
                        <textarea
                          rows={3}
                          value={crit.apoyo || ''}
                          onChange={(e) => {
                            const copia = [...plan.rubricas_disciplinares_por_materia]
                            copia[rIdx].criterios[cIdx].apoyo = e.target.value
                            setPlan({ ...plan, rubricas_disciplinares_por_materia: copia })
                          }}
                          className="w-full p-1 border text-[8pt] bg-white"
                        />
                      ) : (
                        crit.apoyo
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        <div className="border border-black bg-slate-50 p-2 text-[8pt] mb-4">
          <strong>Puntaje máximo disciplinar en cada asignatura:</strong> 16 puntos (4 criterios × 4 pts). Conversión sobre 10: <strong>Calificación disciplinar = (puntaje obtenido ÷ 16) × 10</strong>.
        </div>

        {/* 6. RÚBRICA INTERDISCIPLINAR ÚNICA */}
        <div className="font-bold mt-4 mb-2" style={{ fontSize: '10pt', textTransform: 'uppercase' }}>
          2. Instrumento de evaluación interdisciplinar (Producto Final Común)
        </div>
        <p className="text-[8pt] mb-1">
          <strong>Producto final común:</strong> {plan.producto} | <strong>Técnica:</strong> Análisis del producto integrador | <strong>Instrumento:</strong> Rúbrica interdisciplinar única para todo el proyecto.
        </p>
        <div className="w-full overflow-x-auto mb-2">
          <table className="w-full border-collapse border border-black text-left">
            <thead>
              <tr style={{ backgroundColor: '#d9e2f3' }}>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>Criterio interdisciplinar</th>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>4 – Logro destacado</th>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>3 – Logro esperado</th>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>2 – En proceso</th>
                <th className="border border-black p-1.5 font-bold text-center" style={{ width: '20%' }}>1 – Requiere apoyo</th>
              </tr>
            </thead>
            <tbody>
              {(plan.rubrica_interdisciplinar || []).map((r: any, i: number) => (
                <tr key={i} className="align-top text-[8pt]">
                  <td className="border border-black p-1.5 font-bold">{r.criterio}</td>
                  <td className="border border-black p-1.5">{r.destacado}</td>
                  <td className="border border-black p-1.5">{r.esperado}</td>
                  <td className="border border-black p-1.5">{r.proceso}</td>
                  <td className="border border-black p-1.5">{r.apoyo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border border-black bg-slate-50 p-2 text-[8pt] mb-4">
          <strong>Puntaje máximo interdisciplinar:</strong> 24 puntos (6 criterios × 4 pts). Conversión sobre 10: <strong>Calificación interdisciplinar = (puntaje obtenido ÷ 24) × 10</strong>.<br />
          <strong>Cálculo de la Nota Final de Evaluación Sumativa en cada asignatura:</strong> <strong>Nota Final = (Calificación Disciplinar de la Materia + Calificación Interdisciplinar del Producto) ÷ 2</strong>.
        </div>

        {/* 7. FIRMAS DE RESPONSABILIDAD */}
        <div className="w-full overflow-x-auto mt-6">
          <table className="w-full border-collapse border border-black text-left">
            <tbody>
              <tr>
                <td className="border border-black p-2.5 align-top" style={{ width: '33.33%', height: '70pt' }}>
                  <strong>REALIZADO POR:</strong><br /><br /><br /><br />
                  {nombreDocenteStr}<br />
                  <strong>FECHA:</strong> ______________________
                </td>
                <td className="border border-black p-2.5 align-top" style={{ width: '33.33%', height: '70pt' }}>
                  <strong>REVISADO POR:</strong><br /><br /><br /><br />
                  Comisión Técnico-Pedagógica<br />
                  <strong>FECHA:</strong> ______________________
                </td>
                <td className="border border-black p-2.5 align-top" style={{ width: '33.33%', height: '70pt' }}>
                  <strong>APROBADO POR:</strong><br /><br /><br /><br />
                  Autoridad Institucional<br />
                  <strong>FECHA:</strong> ______________________
                </td>
              </tr>
            </tbody>
          </table>
        </div>

      </div>

    </div>
  )
}

export default function VerProyectoInterdisciplinarPage() {
  return (
    <Suspense fallback={
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando...</p>
        </div>
      </div>
    }>
      <ContenidoVerProyecto />
    </Suspense>
  )
}