'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

interface DificultadEstudiante {
  nombre: string
  promedio?: number
  dificultad: string
  causa: string
  medidas: string
}

// Extrae únicamente el código curricular limpio (ej: "CE.M.4.1.", "M.4.1.d.1.", "Ref. M.4.1.p.1.")
function extraerSoloCodigoCurricular(texto: string): string {
  if (!texto) return ''
  const limpio = texto.trim()

  const match = limpio.match(
    /(?:Ref\.\s*)?(?:I\.|SC\.CE\.|CE\.|O\.|CN\.|LL\.|CS\.|ECA\.|EF\.|EFL\.|M\.|B\.|F\.|Q\.|H\.|EC\.|FL\.|EG\.)[A-Z]{0,5}\.?\d+(?:\.[0-9a-zA-Z]+)*\.?/i
  )
  if (match && match[0]) {
    return match[0].trim()
  }

  const tokens = limpio.split(/\s+/)
  const tokenConCodigo = tokens.find((t) => /[a-zA-Z]+\.\d+|\d+\.[a-zA-Z0-9]+/.test(t))
  if (tokenConCodigo) {
    return tokenConCodigo.replace(/[,:;()]+$/, '').trim()
  }

  return ''
}

export default function InformeTrimestralAreaPage() {
  const router = useRouter()

  const [cargando, setCargando] = useState(true)
  const [generandoIA, setGenerandoIA] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)

  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)
  const [anioLectivo, setAnioLectivo] = useState('2026-2027')
  const [nombreVicerrector, setNombreVicerrector] = useState('')

  const gradosDisponibles = [
    '2do Grado EGB',
    '3ro Grado EGB',
    '4to Grado EGB',
    '5to Grado EGB',
    '6to Grado EGB',
    '7mo Grado EGB',
    '8vo Grado EGB',
    '9no Grado EGB',
    '10mo Grado EGB',
    '1er Año Bachillerato',
    '2do Año Bachillerato',
    '3er Año Bachillerato',
  ]

  const materiasDisponibles = [
    'Matemática',
    'Lengua y Literatura',
    'Ciencias Naturales',
    'Estudios Sociales',
    'Educación Física',
    'Educación Cultural y Artística (ECA)',
    'Idioma Extranjero (Inglés)',
    'Biología',
    'Física',
    'Química',
    'Historia y Geografía',
    'Educación para la Ciudadanía',
    'Filosofía',
    'Emprendimiento y Gestión',
  ]

  // Filtros del informe
  const [grado, setGrado] = useState('8vo Grado EGB')
  const [asignatura, setAsignatura] = useState('Matemática')
  const [paralelo, setParalelo] = useState('A')
  const [jornada, setJornada] = useState('MATUTINA')
  const [trimestre, setTrimestre] = useState('Trimestre 1')

  // Datos estadísticos calculados desde calificaciones
  const [numeroEstudiantes, setNumeroEstudiantes] = useState(0)
  const [promedioAsignatura, setPromedioAsignatura] = useState(0)
  const [estudiantesBajoRendimiento, setEstudiantesBajoRendimiento] = useState<{ nombre: string; promedio: number }[]>([])

  // Matriz curricular (Competencias y Saberes por año y materia)
  const [competenciasDisponibles, setCompetenciasDisponibles] = useState<string[]>([])
  const [competenciasSeleccionadas, setCompetenciasSeleccionadas] = useState<string[]>([])

  const [saberesDisponibles, setSaberesDisponibles] = useState<{
    declarativos: string[]
    procedimentales: string[]
    actitudinales: string[]
  }>({ declarativos: [], procedimentales: [], actitudinales: [] })

  const [saberesSeleccionados, setSaberesSeleccionados] = useState<{
    declarativos: string[]
    procedimentales: string[]
    actitudinales: string[]
  }>({ declarativos: [], procedimentales: [], actitudinales: [] })

  // Contadores de logro
  const [numCompPlanificadas, setNumCompPlanificadas] = useState(2)
  const [numCompLogradas, setNumCompLogradas] = useState(2)
  const [numSaberesPlanificados, setNumSaberesPlanificados] = useState(6)
  const [numSaberesLogrados, setNumSaberesLogrados] = useState(5)

  // Tabla 3: Análisis de dificultades de aprendizaje
  const [dificultades, setDificultades] = useState<DificultadEstudiante[]>([
    { nombre: '', dificultad: '', causa: '', medidas: '' },
  ])

  // Secciones narrativas del informe
  const [contextoBreveIA, setContextoBreveIA] = useState('')
  const [conclusiones, setConclusiones] = useState('')
  const [comportamental, setComportamental] = useState('')
  const [recomendaciones, setRecomendaciones] = useState('')
  const [observaciones, setObservaciones] = useState('')

  useEffect(() => {
    inicializar()
  }, [])

  useEffect(() => {
    if (grado && asignatura) {
      cargarMatrizCurricular()
    }
  }, [grado, asignatura])

  useEffect(() => {
    if (institucion?.id && grado && paralelo && asignatura && trimestre && anioLectivo) {
      sincronizarEstadisticasCurso()
    }
  }, [institucion, grado, paralelo, jornada, asignatura, trimestre, anioLectivo])

  const inicializar = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/')
        return
      }

      const { data: doc } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()

      if (doc) {
        setDocente(doc)
        const inst = doc.institutions || doc.instituciones
        setInstitucion(inst)
        if (inst?.anio_lectivo_activo) setAnioLectivo(inst.anio_lectivo_activo)

        if (inst?.id) {
          const { data: autoridades } = await supabase
            .from('docentes')
            .select('nombres, apellidos, rol')
            .eq('institucion_id', inst.id)

          const vice = (autoridades || []).find((a) =>
            (a.rol || '').toLowerCase().includes('vicerrector')
          )
          if (vice) {
            setNombreVicerrector(`${vice.nombres || ''} ${vice.apellidos || ''}`.trim().toUpperCase())
          }
        }
      }
    } catch (e) {
      console.error('Error al inicializar informe:', e)
    } finally {
      setCargando(false)
    }
  }

  const cargarMatrizCurricular = async () => {
    try {
      const equivalenciasGrado: Record<string, string[]> = {
        '8vo Grado EGB': ['8vo Grado EGB', '8vo EGB'],
        '9no Grado EGB': ['9no Grado EGB', '9no EGB'],
        '10mo Grado EGB': ['10mo Grado EGB', '10mo EGB'],
      }
      const variantesGrado = equivalenciasGrado[grado] || [grado]

      const { data, error } = await supabase
        .from('matriz_curricular_oficial')
        .select('*')
        .eq('asignatura', asignatura)
        .in('grado_curso', variantesGrado)

      if (error) throw error

      const filas = data || []
      const comps = Array.from(new Set(filas.map((f) => f.competencia).filter(Boolean)))
      setCompetenciasDisponibles(comps)
      setCompetenciasSeleccionadas(comps.slice(0, 2))
      if (comps.length > 0) {
        setNumCompPlanificadas(Math.min(2, comps.length))
        setNumCompLogradas(Math.min(2, comps.length))
      }

      const extraerUnicos = (campo: string) => {
        const items = filas.flatMap((f) => {
          const val = f[campo]
          if (!val) return []
          return typeof val === 'string'
            ? val.split('\n').map((s) => s.trim()).filter(Boolean)
            : [val]
        })
        return Array.from(new Set(items))
      }

      const decs = extraerUnicos('declarativo')
      const procs = extraerUnicos('procedimental')
      const acts = extraerUnicos('actitudinal')

      setSaberesDisponibles({
        declarativos: decs,
        procedimentales: procs,
        actitudinales: acts,
      })

      const selDec = decs.slice(0, 2)
      const selProc = procs.slice(0, 2)
      const selAct = acts.slice(0, 1)

      setSaberesSeleccionados({
        declarativos: selDec,
        procedimentales: selProc,
        actitudinales: selAct,
      })

      const totalSab = selDec.length + selProc.length + selAct.length
      if (totalSab > 0) {
        setNumSaberesPlanificados(totalSab)
        setNumSaberesLogrados(totalSab)
      }
    } catch (e) {
      console.error('Error cargando matriz curricular:', e)
    }
  }

  const sincronizarEstadisticasCurso = async () => {
    try {
      const equivalenciasGrado: Record<string, string[]> = {
        '8vo Grado EGB': ['8vo Grado EGB', '8vo EGB'],
        '9no Grado EGB': ['9no Grado EGB', '9no EGB'],
        '10mo Grado EGB': ['10mo Grado EGB', '10mo EGB'],
      }
      const variantesGrado = equivalenciasGrado[grado] || [grado]

      const { data: estRaw } = await supabase
        .from('estudiantes')
        .select('id, nombres, apellidos, jornada')
        .eq('institucion_id', institucion.id)
        .in('grado_curso', variantesGrado)
        .eq('paralelo', paralelo)
        .eq('estado', 'activo')
        .order('apellidos', { ascending: true })

      const estCurso = (estRaw || []).filter((e) => {
        const jEst = e.jornada ? e.jornada.trim().toUpperCase() : 'MATUTINA'
        return jEst === jornada.trim().toUpperCase()
      })

      setNumeroEstudiantes(estCurso.length)

      if (estCurso.length === 0) {
        setPromedioAsignatura(0)
        setEstudiantesBajoRendimiento([])
        return
      }

      const ids = estCurso.map((e) => e.id)
      const { data: califs } = await supabase
        .from('calificaciones')
        .select('estudiante_id, promedio_parcial')
        .in('estudiante_id', ids)
        .eq('asignatura', asignatura)
        .eq('trimestre', trimestre)
        .eq('anio_lectivo', anioLectivo)

      const notasValidas = (califs || [])
        .map((c) => ({
          estudiante_id: c.estudiante_id,
          nota: Number(c.promedio_parcial || 0),
        }))
        .filter((n) => n.nota > 0)

      if (notasValidas.length > 0) {
        const suma = notasValidas.reduce((acc, curr) => acc + curr.nota, 0)
        setPromedioAsignatura(Number((suma / notasValidas.length).toFixed(2)))
      } else {
        setPromedioAsignatura(0)
      }

      const bajos = notasValidas
        .filter((n) => n.nota < 7.0)
        .map((n) => {
          const est = estCurso.find((e) => e.id === n.estudiante_id)
          return {
            nombre: est ? `${est.apellidos} ${est.nombres}`.toUpperCase() : 'ESTUDIANTE',
            promedio: n.nota,
          }
        })

      setEstudiantesBajoRendimiento(bajos)

      if (bajos.length > 0) {
        setDificultades(
          bajos.map((b) => ({
            nombre: b.nombre,
            promedio: b.promedio,
            dificultad: '',
            causa: '',
            medidas: '',
          }))
        )
      }
    } catch (e) {
      console.error('Error sincronizando calificaciones:', e)
    }
  }

  const porcentajeCompetencias =
    numCompPlanificadas > 0
      ? Math.min(100, Math.round((numCompLogradas / numCompPlanificadas) * 100))
      : 0

  const porcentajeSaberes =
    numSaberesPlanificados > 0
      ? Math.min(100, Math.round((numSaberesLogrados / numSaberesPlanificados) * 100))
      : 0

  // Códigos extraídos exclusivamente para la columna izquierda de la ficha
  const codigosCompetencias = Array.from(
    new Set(competenciasSeleccionadas.map((c) => extraerSoloCodigoCurricular(c)).filter(Boolean))
  )

  const codigosDeclarativos = Array.from(
    new Set(saberesSeleccionados.declarativos.map((s) => extraerSoloCodigoCurricular(s)).filter(Boolean))
  )
  const codigosProcedimentales = Array.from(
    new Set(saberesSeleccionados.procedimentales.map((s) => extraerSoloCodigoCurricular(s)).filter(Boolean))
  )
  const codigosActitudinales = Array.from(
    new Set(saberesSeleccionados.actitudinales.map((s) => extraerSoloCodigoCurricular(s)).filter(Boolean))
  )

  const textoBloqueSaberesCodigos =
    [
      codigosDeclarativos.length > 0 ? `DECLARATIVO:\n${codigosDeclarativos.join(', ')}` : 'DECLARATIVO:',
      codigosProcedimentales.length > 0 ? `PROCEDIMENTAL:\n${codigosProcedimentales.join(', ')}` : 'PROCEDIMENTAL:',
      codigosActitudinales.length > 0 ? `ACTITUDINAL:\n${codigosActitudinales.join(', ')}` : 'ACTITUDINAL:',
    ].join('\n')

  const toggleCompetencia = (comp: string) => {
    setCompetenciasSeleccionadas((prev) => {
      const existe = prev.includes(comp)
      const nueva = existe ? prev.filter((c) => c !== comp) : [...prev, comp]
      setNumCompPlanificadas(nueva.length || 1)
      setNumCompLogradas(nueva.length || 1)
      return nueva
    })
  }

  const toggleSaber = (tipo: 'declarativos' | 'procedimentales' | 'actitudinales', valor: string) => {
    setSaberesSeleccionados((prev) => {
      const lista = prev[tipo]
      const existe = lista.includes(valor)
      const nuevaLista = existe ? lista.filter((v) => v !== valor) : [...lista, valor]
      const actualizado = { ...prev, [tipo]: nuevaLista }
      const total =
        actualizado.declarativos.length +
        actualizado.procedimentales.length +
        actualizado.actitudinales.length
      if (total > 0) {
        setNumSaberesPlanificados(total)
        setNumSaberesLogrados(total)
      }
      return actualizado
    })
  }

  const redactarInformeConIA = async () => {
    setGenerandoIA(true)
    setMensaje(null)
    try {
      const saberesUnidos = [
        ...saberesSeleccionados.declarativos,
        ...saberesSeleccionados.procedimentales,
        ...saberesSeleccionados.actitudinales,
      ].join(' | ')

      const res = await fetch('/api/generar-informe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asignatura,
          grado,
          paralelo,
          jornada,
          trimestre,
          numeroEstudiantes,
          promedioAsignatura,
          competenciasTexto: competenciasSeleccionadas.join(' | '),
          saberesTexto: saberesUnidos,
          porcentajeCompetencias,
          porcentajeSaberes,
          estudiantesConDificultad: estudiantesBajoRendimiento,
          contextoAulaDocente: contextoBreveIA,
        }),
      })

      const textoRaw = await res.text()
      let data: any = {}
      try {
        data = JSON.parse(textoRaw)
      } catch {
        throw new Error(
          `El servidor devolvió código ${res.status} (HTML en lugar de JSON). Verifica que exista el archivo src/app/api/generar-informe/route.ts.`
        )
      }

      if (!res.ok) throw new Error(data.error || 'Error al generar el informe con IA.')

      if (Array.isArray(data.dificultades_estudiantes) && data.dificultades_estudiantes.length > 0) {
        setDificultades(data.dificultades_estudiantes)
      }
      setConclusiones(data.conclusiones || '')
      setComportamental(data.comportamental || '')
      setRecomendaciones(data.recomendaciones || '')
      setObservaciones(data.observaciones || '')

      setMensaje({
        tipo: 'exito',
        texto: 'Contenido pedagógico del informe redactado. Revisa o edita cualquier campo antes de descargar.',
      })
    } catch (e: any) {
      setMensaje({ tipo: 'error', texto: e.message })
    } finally {
      setGenerandoIA(false)
    }
  }

  const guardarInformeBD = async () => {
    if (!docente?.id) return
    setGuardando(true)
    setMensaje(null)
    try {
      const { error } = await supabase.from('informes_trimestrales').insert({
        docente_id: docente.id,
        institucion_id: institucion?.id || null,
        anio_lectivo: anioLectivo,
        trimestre,
        asignatura,
        grado_curso: grado,
        paralelo,
        jornada,
        numero_estudiantes: numeroEstudiantes,
        promedio_asignatura: promedioAsignatura,
        competencias_seleccionadas: codigosCompetencias,
        num_competencias_planificadas: numCompPlanificadas,
        num_competencias_logradas: numCompLogradas,
        saberes_seleccionados: {
          declarativos: codigosDeclarativos,
          procedimentales: codigosProcedimentales,
          actitudinales: codigosActitudinales,
        },
        num_saberes_planificados: numSaberesPlanificados,
        num_saberes_logrados: numSaberesLogrados,
        dificultades_estudiantes: dificultades,
        conclusiones,
        comportamental,
        recomendaciones,
        observaciones,
      })

      if (error) throw error
      setMensaje({ tipo: 'exito', texto: 'Informe trimestral guardado correctamente en tu historial.' })
    } catch (e: any) {
      setMensaje({ tipo: 'error', texto: 'Error al guardar informe: ' + e.message })
    } finally {
      setGuardando(false)
    }
  }

  // DESCARGAR EN WORD (.doc) CON FORMATO IDÉNTICO A LA FICHA INSTITUCIONAL
  const descargarWordInforme = () => {
    const contenedor = document.getElementById('ficha-informe-trimestral')
    if (!contenedor) return

    const clon = contenedor.cloneNode(true) as HTMLElement
    clon.querySelectorAll('textarea, input').forEach((el: any) => {
      const span = document.createElement('span')
      span.style.whiteSpace = 'pre-wrap'
      if (el.tagName === 'INPUT' && el.getAttribute('step') === '0.01') {
        const val = Number(el.value || 0)
        span.textContent = val > 0 ? val.toFixed(2) : ''
      } else {
        span.textContent = el.value || ''
      }
      el.parentNode?.replaceChild(span, el)
    })

    const wordHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Informe Trimestral por Área</title>
        <style>
          @page Section1 { size: 595.3pt 841.9pt; margin: 36pt; }
          div.Section1 { page: Section1; }
          body { font-family: "Times New Roman", Times, serif; font-size: 9.5pt; color: #000; }
          table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          th, td { border: 0.75pt solid #000; padding: 4pt; vertical-align: top; word-wrap: break-word; }
        </style>
      </head>
      <body>
        <div class="Section1">${clon.innerHTML}</div>
      </body>
      </html>
    `

    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Informe_${asignatura}_${grado}_${paralelo}_${trimestre}.doc`.replace(/\s+/g, '_')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  // DESCARGAR EN PDF CON FORMATO IDÉNTICO A LA FICHA INSTITUCIONAL
  const descargarPdfInforme = async () => {
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('p', 'mm', 'a4')
      const nombreInst = (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA 16 DE ABRIL').toUpperCase()
      const nombreDoc = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim().toUpperCase()

      const textoCompetenciasIzq =
        codigosCompetencias.length > 0
          ? codigosCompetencias.join('\n')
          : '-'

      const textoPromedioEncabezado =
        promedioAsignatura > 0
          ? `PROMEDIO DE ASIGNATURA: ${promedioAsignatura.toFixed(2)}`
          : 'PROMEDIO DE ASIGNATURA:'

      autoTable(doc, {
        startY: 10,
        theme: 'grid',
        styles: {
          font: 'times',
          fontSize: 8,
          cellPadding: 2,
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          textColor: [0, 0, 0],
        },
        body: [
          [
            { content: '', rowSpan: 2, styles: { cellWidth: 24 } },
            { content: nombreInst, colSpan: 3, styles: { fontStyle: 'bold', halign: 'center', fontSize: 10 } },
            { content: anioLectivo, colSpan: 3, styles: { fontStyle: 'bold', halign: 'center', fontSize: 9 } },
          ],
          [
            { content: 'INFORME TRIMESTRE', colSpan: 6, styles: { fontStyle: 'bold', halign: 'center', fontSize: 9.5 } },
          ],
          [
            { content: '1. DATOS INFORMATIVOS:', colSpan: 7, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } },
          ],
          [
            { content: 'DOCENTE:', styles: { fontStyle: 'bold' } },
            { content: 'ÁREA / ASIGNATURA:', styles: { fontStyle: 'bold' } },
            { content: 'TRIMESTRE:', styles: { fontStyle: 'bold' } },
            { content: 'AÑO / CURSO:', styles: { fontStyle: 'bold' } },
            { content: 'JORNADA:', styles: { fontStyle: 'bold' } },
            { content: 'NÚMERO DE ESTUDIANTES:', colSpan: 2, styles: { fontStyle: 'bold' } },
          ],
          [
            { content: nombreDoc },
            { content: asignatura },
            { content: trimestre },
            { content: `${grado} "${paralelo}"` },
            { content: jornada },
            { content: String(numeroEstudiantes), colSpan: 2, styles: { halign: 'center', fontStyle: 'bold' } },
          ],
          [
            { content: '2. ANÁLISIS DE DIFICULTADES DE APRENDIZAJE', colSpan: 4, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } },
            { content: textoPromedioEncabezado, colSpan: 3, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
          ],
          [
            { content: 'COMPETENCIAS', styles: { fontStyle: 'bold', halign: 'center' } },
            { content: 'NÚMERO DE COMPETENCIAS PLANIFICADAS', styles: { fontStyle: 'bold', halign: 'center', fontSize: 7 } },
            { content: 'NÚMERO DE COMPETENCIAS LOGRADAS', styles: { fontStyle: 'bold', halign: 'center', fontSize: 7 } },
            { content: 'PORCENTAJE DE COMPETENCIAS LOGRADAS', styles: { fontStyle: 'bold', halign: 'center', fontSize: 7 } },
            { content: `${porcentajeCompetencias}%`, colSpan: 3, rowSpan: 2, styles: { fontStyle: 'bold', halign: 'center', valign: 'middle', fontSize: 12 } },
          ],
          [
            { content: textoCompetenciasIzq, styles: { fontStyle: 'bold', fontSize: 7.5 } },
            { content: String(numCompPlanificadas), styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
            { content: String(numCompLogradas), styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
            { content: `${porcentajeCompetencias}%`, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
          ],
          [
            { content: 'SABERES', styles: { fontStyle: 'bold', halign: 'center' } },
            { content: 'NÚMERO DE SABERES PLANIFICADOS', styles: { fontStyle: 'bold', halign: 'center', fontSize: 7 } },
            { content: 'NÚMERO DE SABERES LOGRADOS', styles: { fontStyle: 'bold', halign: 'center', fontSize: 7 } },
            { content: 'PORCENTAJE DE SABERES LOGRADOS', styles: { fontStyle: 'bold', halign: 'center', fontSize: 7 } },
            { content: `${porcentajeSaberes}%`, colSpan: 3, rowSpan: 2, styles: { fontStyle: 'bold', halign: 'center', valign: 'middle', fontSize: 12 } },
          ],
          [
            { content: textoBloqueSaberesCodigos, styles: { fontStyle: 'bold', fontSize: 7 } },
            { content: String(numSaberesPlanificados), styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
            { content: String(numSaberesLogrados), styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
            { content: `${porcentajeSaberes}%`, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
          ],
        ],
      })

      const filasDif = (dificultades.length > 0 ? dificultades : [{ nombre: 'Sin estudiantes con bajo rendimiento', dificultad: '-', causa: '-', medidas: '-' }]).map((d) => [
        d.nombre || '-',
        d.dificultad || '-',
        d.causa || '-',
        d.medidas || '-',
      ])

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 3,
        theme: 'grid',
        styles: { font: 'times', fontSize: 8, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        head: [
          [{ content: '3. ANÁLISIS DE DIFICULTADES DE APRENDIZAJE', colSpan: 4, styles: { fillColor: [235, 235, 235], fontStyle: 'bold', halign: 'left' } }],
          [
            { content: 'NÓMINA DE ESTUDIANTES', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'DIFICULTAD EN EL APRENDIZAJE', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'CAUSA', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'MEDIDAS ADOPTADAS POR EL DOCENTE', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
          ],
        ],
        body: filasDif,
      })

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 3,
        theme: 'grid',
        styles: { font: 'times', fontSize: 8, cellPadding: 2.5, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        body: [
          [{ content: '4. CONCLUSIONES', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: conclusiones || ' ', colSpan: 3 }],
          [{ content: '5. COMPORTAMENTAL', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: comportamental || ' ', colSpan: 3 }],
          [{ content: '6. RECOMENDACIONES', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: recomendaciones || ' ', colSpan: 3 }],
          [{ content: '7. OBSERVACIONES', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: observaciones || ' ', colSpan: 3 }],
          [
            { content: 'ELABORADO', styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } },
            { content: 'RECIBIDO', styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } },
            { content: 'SELLO', styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } },
          ],
          [
            { content: `DOCENTE: ${nombreDoc}\n\n\nFIRMA: ______________________`, styles: { minCellHeight: 24 } },
            { content: `VICERRECTOR (A): ${nombreVicerrector}\n\n\nFIRMA: ______________________`, styles: { minCellHeight: 24 } },
            { content: '', styles: { minCellHeight: 24 } },
          ],
        ],
      })

      doc.save(`Informe_${asignatura}_${grado}_${paralelo}_${trimestre}.pdf`.replace(/\s+/g, '_'))
    } catch (e: any) {
      alert('Error al generar PDF: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Módulo de Informes...</p>
        </div>
      </div>
    )
  }

  const nombreInstitucion = (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA 16 DE ABRIL').toUpperCase()
  const nombreDocente = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim().toUpperCase()

  return (
    <div className="space-y-6 pb-12 selection:bg-[#4b4c99]/20 selection:text-[#4b4c99] font-sans">
      {/* CABECERA SUPERIOR */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span
            style={{
              color: '#4b4c99',
              backgroundColor: 'rgba(75, 76, 153, 0.08)',
              borderColor: 'rgba(75, 76, 153, 0.2)',
            }}
            className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border shadow-2xs inline-block"
          >
            2.º EGB a 3.º Bachillerato • Año Lectivo {anioLectivo}
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
            Informe Trimestral por Área / Asignatura
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            Cruce automático con calificaciones, extracción de códigos de competencias/saberes y exportación institucional en Word y PDF.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={redactarInformeConIA}
            disabled={generandoIA}
            style={{ backgroundColor: '#f6c358', color: '#422006' }}
            className="px-4 py-2.5 font-black text-xs rounded-xl shadow-2xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
          >
            {generandoIA ? 'Redactando Análisis...' : 'Completar Análisis con IA'}
          </button>

          <button
            type="button"
            onClick={guardarInformeBD}
            disabled={guardando}
            style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
            className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : 'Guardar Informe'}
          </button>

          <button
            type="button"
            onClick={descargarWordInforme}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer"
          >
            Descargar Word
          </button>

          <button
            type="button"
            onClick={descargarPdfInforme}
            disabled={generandoPdf}
            style={{ backgroundColor: '#4b4c99' }}
            className="px-4 py-2.5 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            {generandoPdf ? 'Generando PDF...' : 'Descargar PDF'}
          </button>
        </div>
      </div>

      {mensaje && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border ${
            mensaje.tipo === 'exito'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      {/* PANEL DE CONFIGURACIÓN CURRICULAR Y SELECTORES */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Año / Curso</label>
            <select
              value={grado}
              onChange={(e) => setGrado(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none"
            >
              {gradosDisponibles.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Asignatura</label>
            <select
              value={asignatura}
              onChange={(e) => setAsignatura(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none"
            >
              {materiasDisponibles.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Paralelo</label>
            <input
              type="text"
              maxLength={2}
              value={paralelo}
              onChange={(e) => setParalelo(e.target.value.toUpperCase())}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none uppercase"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Jornada</label>
            <select
              value={jornada}
              onChange={(e) => setJornada(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none"
            >
              <option value="MATUTINA">MATUTINA</option>
              <option value="VESPERTINA">VESPERTINA</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#4b4c99] uppercase mb-1">Trimestre</label>
            <select
              value={trimestre}
              onChange={(e) => setTrimestre(e.target.value)}
              className="w-full p-2.5 border-2 border-[#4b4c99]/40 rounded-xl text-xs font-bold text-[#4b4c99] bg-indigo-50/30 outline-none"
            >
              <option value="Trimestre 1">Trimestre 1</option>
              <option value="Trimestre 2">Trimestre 2</option>
              <option value="Trimestre 3">Trimestre 3</option>
            </select>
          </div>
        </div>

        {/* Selección de Competencias y Saberes del Año Seleccionado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 max-h-56 overflow-y-auto">
            <span className="text-[10px] font-black uppercase text-[#4b4c99] block">
              Competencias del Año ({competenciasSeleccionadas.length} seleccionadas — se imprimirá solo su código)
            </span>
            {competenciasDisponibles.length === 0 ? (
              <p className="text-xs text-slate-400">No hay competencias cargadas para este curso/asignatura.</p>
            ) : (
              competenciasDisponibles.map((comp, idx) => (
                <label key={idx} className="flex items-start gap-2 p-2 bg-white rounded-xl border border-slate-200 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={competenciasSeleccionadas.includes(comp)}
                    onChange={() => toggleCompetencia(comp)}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="text-slate-800 font-medium">{comp}</span>
                </label>
              ))
            )}
          </div>

          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2.5 max-h-56 overflow-y-auto">
            <span className="text-[10px] font-black uppercase text-[#2e857a] block">
              Saberes del Año (se imprimirá únicamente el código de cada saber)
            </span>

            {(['declarativos', 'procedimentales', 'actitudinales'] as const).map((tipo) => (
              <div key={tipo} className="space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-600 block">{tipo}:</span>
                {saberesDisponibles[tipo].map((saber, i) => (
                  <label key={i} className="flex items-start gap-2 p-1.5 bg-white rounded-lg border border-slate-200 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={saberesSeleccionados[tipo].includes(saber)}
                      onChange={() => toggleSaber(tipo, saber)}
                      className="mt-0.5 shrink-0"
                    />
                    <span className="text-slate-700">{saber}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
            Observaciones rápidas del grupo para el asistente IA (Opcional)
          </label>
          <input
            type="text"
            value={contextoBreveIA}
            onChange={(e) => setContextoBreveIA(e.target.value)}
            placeholder="Ej: Grupo participativo, algunos estudiantes se distraen con facilidad, buen avance con trabajo en equipo y material concreto..."
            className="w-full p-3 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 bg-slate-50 focus:bg-white outline-none"
          />
        </div>
      </div>

      {/* =========================================================================
          VISTA PREVIA EDITABLE DE LA FICHA OFICIAL (IDÉNTICA AL FORMATO WORD/PDF)
          ========================================================================= */}
      <div className="bg-white rounded-3xl shadow-md border border-slate-300 p-6 md:p-10 overflow-x-auto">
        <div
          id="ficha-informe-trimestral"
          className="max-w-[210mm] mx-auto text-black text-[9.5pt]"
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {/* TABLA PRINCIPAL (ENCABEZADO, DATOS INFORMATIVOS Y PORCENTAJES) */}
          <table className="w-full border-collapse border border-black table-fixed mb-3">
            <colgroup>
              <col style={{ width: '16%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td rowSpan={2} className="border border-black p-2 text-center align-middle">
                  {institucion?.logo_url ? (
                    <img src={institucion.logo_url} alt="Escudo Institucional" className="h-16 w-16 object-contain mx-auto" />
                  ) : (
                    <div className="font-bold text-xs">ESCUDO</div>
                  )}
                </td>
                <td colSpan={3} className="border border-black p-2 text-center font-bold text-[11pt] align-middle">
                  {nombreInstitucion}
                </td>
                <td colSpan={3} className="border border-black p-2 text-center font-bold text-[10pt] align-middle">
                  {anioLectivo}
                </td>
              </tr>
              <tr>
                <td colSpan={6} className="border border-black p-1.5 text-center font-bold text-[10.5pt]">
                  INFORME TRIMESTRE
                </td>
              </tr>

              <tr>
                <td colSpan={7} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  1. DATOS INFORMATIVOS:
                </td>
              </tr>

              <tr className="font-bold text-[8.5pt] text-center bg-[#f7f7f7]">
                <td className="border border-black p-1.5">DOCENTE:</td>
                <td className="border border-black p-1.5">ÁREA / ASIGNATURA:</td>
                <td className="border border-black p-1.5">TRIMESTRE</td>
                <td className="border border-black p-1.5">AÑO / CURSO:</td>
                <td className="border border-black p-1.5">JORNADA:</td>
                <td colSpan={2} className="border border-black p-1.5">NÚMERO DE ESTUDIANTES:</td>
              </tr>

              <tr className="text-center text-[9pt]">
                <td className="border border-black p-1.5 font-semibold">{nombreDocente}</td>
                <td className="border border-black p-1.5">{asignatura}</td>
                <td className="border border-black p-1.5">{trimestre}</td>
                <td className="border border-black p-1.5">{grado} "{paralelo}"</td>
                <td className="border border-black p-1.5">{jornada}</td>
                <td colSpan={2} className="border border-black p-1.5 font-bold">
                  <input
                    type="number"
                    min={0}
                    value={numeroEstudiantes}
                    onChange={(e) => setNumeroEstudiantes(Number(e.target.value) || 0)}
                    className="w-16 text-center font-bold border border-slate-300 rounded p-0.5"
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={4} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  2. ANÁLISIS DE DIFICULTADES DE APRENDIZAJE
                </td>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#f7f7f7]">
                  PROMEDIO DE ASIGNATURA:{' '}
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={10}
                    value={promedioAsignatura > 0 ? promedioAsignatura : ''}
                    onChange={(e) => {
                      const val = Math.min(10, Math.max(0, Number(e.target.value) || 0))
                      setPromedioAsignatura(val)
                    }}
                    placeholder="0.00"
                    className="w-16 text-center font-bold border border-slate-300 rounded p-0.5 ml-1 bg-white"
                  />
                </td>
              </tr>

              {/* FILA COMPETENCIAS: CÓDIGOS EN COLUMNA IZQUIERDA, PORCENTAJE EN COLUMNA DERECHA */}
              <tr className="text-center font-bold text-[8pt] bg-[#f7f7f7]">
                <td className="border border-black p-1.5">COMPETENCIAS</td>
                <td className="border border-black p-1.5">NÚMERO DE COMPETENCIAS PLANIFICADAS</td>
                <td className="border border-black p-1.5">NÚMERO DE COMPETENCIAS LOGRADAS</td>
                <td className="border border-black p-1.5">PORCENTAJE DE COMPETENCIAS LOGRADAS</td>
                <td colSpan={3} rowSpan={2} className="border border-black p-2 text-center font-bold text-[12pt] align-middle">
                  {porcentajeCompetencias}%
                </td>
              </tr>
              <tr className="text-center">
                <td className="border border-black p-1.5 font-bold text-[8pt] text-left align-top whitespace-pre-wrap">
                  {codigosCompetencias.length > 0 ? codigosCompetencias.join('\n') : '-'}
                </td>
                <td className="border border-black p-1.5 align-middle">
                  <input
                    type="number"
                    min={1}
                    value={numCompPlanificadas}
                    onChange={(e) => setNumCompPlanificadas(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 text-center font-bold border border-slate-300 rounded p-0.5"
                  />
                </td>
                <td className="border border-black p-1.5 align-middle">
                  <input
                    type="number"
                    min={0}
                    max={numCompPlanificadas}
                    value={numCompLogradas}
                    onChange={(e) => setNumCompLogradas(Math.max(0, Number(e.target.value) || 0))}
                    className="w-14 text-center font-bold border border-slate-300 rounded p-0.5"
                  />
                </td>
                <td className="border border-black p-1.5 font-bold text-[10pt] align-middle">
                  {porcentajeCompetencias}%
                </td>
              </tr>

              {/* FILA SABERES: CÓDIGOS EN COLUMNA IZQUIERDA, PORCENTAJE EN COLUMNA DERECHA */}
              <tr className="text-center font-bold text-[8pt] bg-[#f7f7f7]">
                <td className="border border-black p-1.5">SABERES</td>
                <td className="border border-black p-1.5">NÚMERO DE SABERES PLANIFICADOS</td>
                <td className="border border-black p-1.5">NÚMERO DE SABERES LOGRADOS</td>
                <td className="border border-black p-1.5">PORCENTAJE DE SABERES LOGRADOS</td>
                <td colSpan={3} rowSpan={2} className="border border-black p-2 text-center font-bold text-[12pt] align-middle">
                  {porcentajeSaberes}%
                </td>
              </tr>
              <tr className="text-center">
                <td className="border border-black p-1.5 font-bold text-[7.5pt] text-left align-top whitespace-pre-wrap">
                  {textoBloqueSaberesCodigos}
                </td>
                <td className="border border-black p-1.5 align-middle">
                  <input
                    type="number"
                    min={1}
                    value={numSaberesPlanificados}
                    onChange={(e) => setNumSaberesPlanificados(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 text-center font-bold border border-slate-300 rounded p-0.5"
                  />
                </td>
                <td className="border border-black p-1.5 align-middle">
                  <input
                    type="number"
                    min={0}
                    max={numSaberesPlanificados}
                    value={numSaberesLogrados}
                    onChange={(e) => setNumSaberesLogrados(Math.max(0, Number(e.target.value) || 0))}
                    className="w-14 text-center font-bold border border-slate-300 rounded p-0.5"
                  />
                </td>
                <td className="border border-black p-1.5 font-bold text-[10pt] align-middle">
                  {porcentajeSaberes}%
                </td>
              </tr>
            </tbody>
          </table>

          {/* SECCIÓN 3: ANÁLISIS DE DIFICULTADES DE APRENDIZAJE */}
          <table className="w-full border-collapse border border-black table-fixed mb-3">
            <colgroup>
              <col style={{ width: '25%' }} />
              <col style={{ width: '25%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '28%' }} />
            </colgroup>
            <thead>
              <tr>
                <td colSpan={4} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  <div className="flex justify-between items-center">
                    <span>3. ANÁLISIS DE DIFICULTADES DE APRENDIZAJE</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDificultades([...dificultades, { nombre: '', dificultad: '', causa: '', medidas: '' }])
                      }
                      className="px-2 py-0.5 bg-white border border-slate-400 rounded text-[8pt] font-sans font-bold cursor-pointer print:hidden"
                    >
                      + Añadir Fila
                    </button>
                  </div>
                </td>
              </tr>
              <tr className="bg-[#f7f7f7] font-bold text-[8pt] text-center">
                <th className="border border-black p-1.5">NÓMINA DE ESTUDIANTES</th>
                <th className="border border-black p-1.5">DIFICULTAD EN EL APRENDIZAJE</th>
                <th className="border border-black p-1.5">CAUSA</th>
                <th className="border border-black p-1.5">MEDIDAS ADOPTADAS POR EL DOCENTE</th>
              </tr>
            </thead>
            <tbody>
              {dificultades.map((item, idx) => (
                <tr key={idx}>
                  <td className="border border-black p-1.5">
                    <textarea
                      rows={2}
                      value={item.nombre}
                      onChange={(e) => {
                        const copia = [...dificultades]
                        copia[idx].nombre = e.target.value
                        setDificultades(copia)
                      }}
                      placeholder="Apellidos y Nombres"
                      className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                    />
                  </td>
                  <td className="border border-black p-1.5">
                    <textarea
                      rows={2}
                      value={item.dificultad}
                      onChange={(e) => {
                        const copia = [...dificultades]
                        copia[idx].dificultad = e.target.value
                        setDificultades(copia)
                      }}
                      placeholder="Dificultad detectada"
                      className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                    />
                  </td>
                  <td className="border border-black p-1.5">
                    <textarea
                      rows={2}
                      value={item.causa}
                      onChange={(e) => {
                        const copia = [...dificultades]
                        copia[idx].causa = e.target.value
                        setDificultades(copia)
                      }}
                      placeholder="Causa pedagógica"
                      className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                    />
                  </td>
                  <td className="border border-black p-1.5">
                    <textarea
                      rows={2}
                      value={item.medidas}
                      onChange={(e) => {
                        const copia = [...dificultades]
                        copia[idx].medidas = e.target.value
                        setDificultades(copia)
                      }}
                      placeholder="Medidas adoptadas"
                      className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* SECCIONES 4, 5, 6, 7 Y FIRMAS */}
          <table className="w-full border-collapse border border-black table-fixed">
            <colgroup>
              <col style={{ width: '34%' }} />
              <col style={{ width: '33%' }} />
              <col style={{ width: '33%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  4. CONCLUSIONES
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="border border-black p-1.5">
                  <textarea
                    rows={3}
                    value={conclusiones}
                    onChange={(e) => setConclusiones(e.target.value)}
                    className="w-full p-1.5 text-[9pt] border border-slate-200 rounded resize-y"
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  5. COMPORTAMENTAL
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="border border-black p-1.5">
                  <textarea
                    rows={3}
                    value={comportamental}
                    onChange={(e) => setComportamental(e.target.value)}
                    className="w-full p-1.5 text-[9pt] border border-slate-200 rounded resize-y"
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  6. RECOMENDACIONES
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="border border-black p-1.5">
                  <textarea
                    rows={3}
                    value={recomendaciones}
                    onChange={(e) => setRecomendaciones(e.target.value)}
                    className="w-full p-1.5 text-[9pt] border border-slate-200 rounded resize-y"
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  7. OBSERVACIONES:
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="border border-black p-1.5">
                  <textarea
                    rows={2}
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    className="w-full p-1.5 text-[9pt] border border-slate-200 rounded resize-y"
                  />
                </td>
              </tr>

              <tr className="font-bold text-center bg-[#f7f7f7]">
                <td className="border border-black p-1.5">ELABORADO</td>
                <td className="border border-black p-1.5">RECIBIDO</td>
                <td className="border border-black p-1.5">SELLO</td>
              </tr>
              <tr>
                <td className="border border-black p-2.5 align-top h-28">
                  <p className="font-bold">DOCENTE: {nombreDocente}</p>
                  <p className="mt-10 font-bold">FIRMA:</p>
                </td>
                <td className="border border-black p-2.5 align-top h-28">
                  <p className="font-bold">VICERRECTOR (A): {nombreVicerrector}</p>
                  <p className="mt-10 font-bold">FIRMA:</p>
                </td>
                <td className="border border-black p-2.5 align-top h-28"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}