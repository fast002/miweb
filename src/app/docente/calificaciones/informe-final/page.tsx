'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

interface RegistroEstudianteInforme {
  id: string
  numero: number
  apellidos: string
  nombres: string
  nombreCompleto: string
  insumo1: number
  insumo2: number
  insumo3: number
  insumo4: number
  proyecto: number
  evaluacion: number
  promedioFinal: number
  cualitativa: string
  enRojo: boolean
  presentes: number
  atrasos: number
  faltasJustificadas: number
  faltasInjustificadas: number
  porcentajeAsistencia: number
}

interface PlanMejoraEstudiante {
  nombre: string
  promedio: number
  dificultad: string
  causa: string
  plan_mejora: string
}

function calcularEscalaCualitativa(nota: number): string {
  if (nota >= 9.0) return 'DAR'
  if (nota >= 7.0) return 'AAR'
  if (nota > 4.0) return 'PA'
  return 'NA'
}

export default function InformeFinalTrimestrePage() {
  const router = useRouter()

  const [cargando, setCargando] = useState(true)
  const [sincronizando, setSincronizando] = useState(false)
  const [generandoIA, setGenerandoIA] = useState(false)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)

  // Perfil Institucional y Autoridades
  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)
  const [anioLectivo, setAnioLectivo] = useState('2026-2027')
  const [nombreRector, setNombreRector] = useState('')
  const [nombreVicerrector, setNombreVicerrector] = useState('')

  // Asignaciones y Selectores
  const [misAsignaciones, setMisAsignaciones] = useState<any[]>([])
  const [jornada, setJornada] = useState('MATUTINA')
  const [grado, setGrado] = useState('')
  const [paralelo, setParalelo] = useState('')
  const [asignatura, setAsignatura] = useState('')
  const [subnivel, setSubnivel] = useState('Educación General Básica')
  const [trimestre, setTrimestre] = useState('Trimestre 1')

  // Datos consolidados del curso
  const [registrosEstudiantes, setRegistrosEstudiantes] = useState<RegistroEstudianteInforme[]>([])
  const [promedioGeneralAula, setPromedioGeneralAula] = useState(0)
  const [resumenEscala, setResumenEscala] = useState({ DAR: 0, AAR: 0, PA: 0, NA: 0 })
  const [resumenAsistenciaAula, setResumenAsistenciaAula] = useState({
    totalRegistros: 0,
    presentes: 0,
    atrasos: 0,
    faltasJustificadas: 0,
    faltasInjustificadas: 0,
    porcentajeAsistencia: 100,
  })

  // Secciones narrativas editables y asistidas por IA
  const [destrezasInput, setDestrezasInput] = useState('')
  const [contextoDocente, setContextoDocente] = useState('')
  const [antecedentes, setAntecedentes] = useState('')
  const [asistenciaComportamiento, setAsistenciaComportamiento] = useState('')
  const [planesMejora, setPlanesMejora] = useState<PlanMejoraEstudiante[]>([])
  const [conclusiones, setConclusiones] = useState('')
  const [recomendaciones, setRecomendaciones] = useState('')

  useEffect(() => {
    inicializarModulo()
  }, [])

  useEffect(() => {
    if (institucion?.id && docente?.id && grado && paralelo && asignatura && trimestre && anioLectivo) {
      cargarDatosConsolidadosCurso()
    }
  }, [institucion, docente, jornada, grado, paralelo, asignatura, trimestre, anioLectivo])

  const inicializarModulo = async () => {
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
        const inst = doc.instituciones
        setInstitucion(inst)
        const anioActivo = inst?.anio_lectivo_activo || '2026-2027'
        setAnioLectivo(anioActivo)

        if (inst?.id) {
          const { data: autoridades } = await supabase
            .from('docentes')
            .select('nombres, apellidos, rol')
            .eq('institucion_id', inst.id)

          const rector = (autoridades || []).find((a) =>
            ['rector', 'director'].includes((a.rol || '').toLowerCase())
          )
          const vice = (autoridades || []).find((a) =>
            (a.rol || '').toLowerCase().includes('vicerrector')
          )

          if (rector) {
            setNombreRector(`${rector.nombres || ''} ${rector.apellidos || ''}`.trim().toUpperCase())
          }
          if (vice) {
            setNombreVicerrector(`${vice.nombres || ''} ${vice.apellidos || ''}`.trim().toUpperCase())
          }
        }

        const { data: asigs } = await supabase
          .from('docente_asignaciones')
          .select('*')
          .eq('docente_id', user.id)
          .eq('anio_lectivo', anioActivo)

        if (asigs && asigs.length > 0) {
          setMisAsignaciones(asigs)
          setJornada(asigs[0].jornada || 'MATUTINA')
          setGrado(asigs[0].grado_curso)
          setParalelo(asigs[0].paralelo)
          setAsignatura(asigs[0].asignatura)
        }
      }
    } catch (e) {
      console.error('Error al inicializar Informe Final:', e)
    } finally {
      setCargando(false)
    }
  }

  const cargarDatosConsolidadosCurso = async () => {
    setSincronizando(true)
    try {
      // 1. Obtener nómina activa del curso
      const { data: estRaw } = await supabase
        .from('estudiantes')
        .select('id, apellidos, nombres, subnivel, jornada')
        .eq('institucion_id', institucion.id)
        .eq('grado_curso', grado)
        .eq('paralelo', paralelo)
        .eq('anio_lectivo', anioLectivo)
        .eq('estado', 'activo')
        .order('apellidos', { ascending: true })

      const estCurso = (estRaw || []).filter((e) => {
        const jEst = e.jornada ? e.jornada.trim().toUpperCase() : 'MATUTINA'
        return jEst === jornada.trim().toUpperCase()
      })

      if (estCurso.length > 0 && estCurso[0].subnivel) {
        setSubnivel(estCurso[0].subnivel)
      }

      if (estCurso.length === 0) {
        setRegistrosEstudiantes([])
        setPromedioGeneralAula(0)
        setResumenEscala({ DAR: 0, AAR: 0, PA: 0, NA: 0 })
        setPlanesMejora([])
        return
      }

      const idsEstudiantes = estCurso.map((e) => e.id)

      // 2. Obtener calificaciones del trimestre y asignatura
      const { data: califsData } = await supabase
        .from('calificaciones')
        .select('*')
        .in('estudiante_id', idsEstudiantes)
        .eq('asignatura', asignatura.trim())
        .eq('trimestre', trimestre)
        .eq('anio_lectivo', anioLectivo)

      // 3. Obtener asistencias del trimestre (priorizando asignatura; si no hay por materia, toma general del trimestre)
      const { data: asistenciasRaw } = await supabase
        .from('asistencias')
        .select('estudiante_id, estado, asignatura, trimestre')
        .in('estudiante_id', idsEstudiantes)
        .eq('anio_lectivo', anioLectivo)
        .eq('trimestre', trimestre)

      const asistenciasMateria = (asistenciasRaw || []).filter(
        (a) => (a.asignatura || '').trim().toUpperCase() === asignatura.trim().toUpperCase()
      )
      const asistenciasAplicables =
        asistenciasMateria.length > 0 ? asistenciasMateria : asistenciasRaw || []

      let sumaPromedios = 0
      let conteoConNota = 0
      const escalaContador = { DAR: 0, AAR: 0, PA: 0, NA: 0 }

      let totalPresGlobal = 0
      let totalAtrGlobal = 0
      let totalFJGlobal = 0
      let totalFIGlobal = 0

      const consolidado: RegistroEstudianteInforme[] = estCurso.map((est, index) => {
        const cal = (califsData || []).find((c) => c.estudiante_id === est.id)
        const prom = Number(cal?.promedio_parcial || 0)
        const cuali = prom > 0 ? (cal?.cualitativa || calcularEscalaCualitativa(prom)) : '-'

        if (prom > 0) {
          sumaPromedios += prom
          conteoConNota++
          const escBase = calcularEscalaCualitativa(prom) as 'DAR' | 'AAR' | 'PA' | 'NA'
          escalaContador[escBase]++
        }

        const asisEst = asistenciasAplicables.filter((a) => a.estudiante_id === est.id)
        const presentes = asisEst.filter((a) => a.estado === 'Presente').length
        const atrasos = asisEst.filter((a) => a.estado === 'Atraso').length
        const faltasJustificadas = asisEst.filter((a) => a.estado === 'Falta Justificada').length
        const faltasInjustificadas = asisEst.filter((a) => a.estado === 'Falta Injustificada').length
        const totalDias = asisEst.length

        totalPresGlobal += presentes
        totalAtrGlobal += atrasos
        totalFJGlobal += faltasJustificadas
        totalFIGlobal += faltasInjustificadas

        const pctAsis =
          totalDias > 0 ? Math.round(((presentes + atrasos) / totalDias) * 100) : 100

        return {
          id: est.id,
          numero: index + 1,
          apellidos: est.apellidos,
          nombres: est.nombres,
          nombreCompleto: `${est.apellidos} ${est.nombres}`.toUpperCase(),
          insumo1: Number(cal?.insumo_1 || 0),
          insumo2: Number(cal?.insumo_2 || 0),
          insumo3: Number(cal?.insumo_3 || 0),
          insumo4: Number(cal?.insumo_4 || 0),
          proyecto: Number(cal?.proyecto_interdisciplinar || 0),
          evaluacion: Number(cal?.evaluacion_estructurada || 0),
          promedioFinal: prom,
          cualitativa: cuali,
          enRojo: prom > 0 && prom < 7.0,
          presentes,
          atrasos,
          faltasJustificadas,
          faltasInjustificadas,
          porcentajeAsistencia: pctAsis,
        }
      })

      setRegistrosEstudiantes(consolidado)
      const promCurso = conteoConNota > 0 ? Number((sumaPromedios / conteoConNota).toFixed(2)) : 0
      setPromedioGeneralAula(promCurso)
      setResumenEscala(escalaContador)

      const totalEventosAsis = totalPresGlobal + totalAtrGlobal + totalFJGlobal + totalFIGlobal
      const pctAsistenciaCurso =
        totalEventosAsis > 0
          ? Math.round(((totalPresGlobal + totalAtrGlobal) / totalEventosAsis) * 100)
          : 100

      setResumenAsistenciaAula({
        totalRegistros: totalEventosAsis,
        presentes: totalPresGlobal,
        atrasos: totalAtrGlobal,
        faltasJustificadas: totalFJGlobal,
        faltasInjustificadas: totalFIGlobal,
        porcentajeAsistencia: pctAsistenciaCurso,
      })

      // Precargar estudiantes en rojo (< 7.00) para la tabla de bajo rendimiento
      const enRiesgo = consolidado.filter((r) => r.enRojo)
      setPlanesMejora(
        enRiesgo.map((r) => ({
          nombre: r.nombreCompleto,
          promedio: r.promedioFinal,
          dificultad: '',
          causa:
            r.faltasInjustificadas > 0
              ? `Registra ${r.faltasInjustificadas} falta(s) injustificada(s) y bajo cumplimiento de insumos.`
              : '',
          plan_mejora: 'Refuerzo pedagógico individualizado y compromiso con el representante legal.',
        }))
      )
    } catch (e) {
      console.error('Error sincronizando datos del informe:', e)
    } finally {
      setSincronizando(false)
    }
  }

  const completarAnalisisConIA = async () => {
    setGenerandoIA(true)
    setMensaje(null)
    try {
      const estudiantesRojos = registrosEstudiantes
        .filter((r) => r.enRojo)
        .map((r) => ({
          nombre: r.nombreCompleto,
          promedio: r.promedioFinal,
          faltasInjustificadas: r.faltasInjustificadas,
          faltasJustificadas: r.faltasJustificadas,
          atrasos: r.atrasos,
        }))

      const res = await fetch('/api/generar-informe-final', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asignatura,
          subnivel,
          grado,
          paralelo,
          jornada,
          trimestre,
          anioLectivo,
          totalEstudiantes: registrosEstudiantes.length,
          promedioGeneralAula,
          estadisticasEscala: resumenEscala,
          resumenAsistencia: resumenAsistenciaAula,
          estudiantesBajoRendimiento: estudiantesRojos,
          destrezasTrabajadas: destrezasInput,
          contextoDocente,
        }),
      })

      const textoRaw = await res.text()
      let data: any = {}
      try {
        data = JSON.parse(textoRaw)
      } catch {
        throw new Error(`El servidor devolvió código ${res.status}. Verifica /api/generar-informe-final.`)
      }

      if (!res.ok) throw new Error(data.error || 'Error al redactar con IA.')

      setAntecedentes(data.antecedentes || '')
      setAsistenciaComportamiento(data.asistencia_comportamiento || '')
      if (Array.isArray(data.analisis_bajo_rendimiento) && data.analisis_bajo_rendimiento.length > 0) {
        setPlanesMejora(data.analisis_bajo_rendimiento)
      }
      setConclusiones(data.conclusiones || '')
      setRecomendaciones(data.recomendaciones || '')

      setMensaje({
        tipo: 'exito',
        texto: 'Informe redactado con base en las calificaciones y asistencias reales del curso.',
      })
    } catch (e: any) {
      setMensaje({ tipo: 'error', texto: e.message })
    } finally {
      setGenerandoIA(false)
    }
  }

  const descargarWord = () => {
    const contenedor = document.getElementById('documento-informe-final')
    if (!contenedor) return

    const clon = contenedor.cloneNode(true) as HTMLElement
    clon.querySelectorAll('textarea, input').forEach((el: any) => {
      const div = document.createElement('div')
      div.style.whiteSpace = 'pre-wrap'
      div.textContent = el.value || ''
      el.parentNode?.replaceChild(div, el)
    })

    const htmlWord = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Informe Final de Trimestre</title>
        <style>
          @page Section1 { size: 595.3pt 841.9pt; margin: 36pt; }
          div.Section1 { page: Section1; }
          body { font-family: "Times New Roman", Times, serif; font-size: 9.5pt; color: #000; }
          table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 8pt; }
          th, td { border: 0.75pt solid #000; padding: 4pt; vertical-align: top; word-wrap: break-word; }
        </style>
      </head>
      <body>
        <div class="Section1">${clon.innerHTML}</div>
      </body>
      </html>
    `

    const blob = new Blob(['\ufeff', htmlWord], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Informe_Final_${asignatura}_${grado}_${paralelo}_${trimestre}.doc`.replace(/\s+/g, '_')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const descargarPdf = async () => {
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('p', 'mm', 'a4')
      const nombreInst = (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase()
      const nombreDoc = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim().toUpperCase()

      let logoBase64: string | null = null
      if (institucion?.logo_url) {
        try {
          const resp = await fetch(institucion.logo_url)
          const blob = await resp.blob()
          logoBase64 = await new Promise((resolve) => {
            const reader = new FileReader()
            reader.onloadend = () => resolve(String(reader.result || ''))
            reader.readAsDataURL(blob)
          })
        } catch {
          logoBase64 = null
        }
      }

      // 1. Encabezado y Datos Informativos
      autoTable(doc, {
        startY: 10,
        theme: 'grid',
        styles: { font: 'times', fontSize: 8, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        body: [
          [
            { content: '', rowSpan: 2, styles: { cellWidth: 24, minCellHeight: 16 } },
            { content: nombreInst, colSpan: 3, styles: { fontStyle: 'bold', halign: 'center', fontSize: 10 } },
          ],
          [
            {
              content: `INFORME FINAL DE ASIGNATURA — ${trimestre.toUpperCase()} (${anioLectivo})`,
              colSpan: 3,
              styles: { fontStyle: 'bold', halign: 'center', fontSize: 9, fillColor: [235, 240, 250] },
            },
          ],
          [{ content: '1. DATOS INFORMATIVOS', colSpan: 4, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [
            { content: 'DOCENTE:', styles: { fontStyle: 'bold' } },
            { content: nombreDoc },
            { content: 'SUBNIVEL / NIVEL:', styles: { fontStyle: 'bold' } },
            { content: subnivel },
          ],
          [
            { content: 'ASIGNATURA:', styles: { fontStyle: 'bold' } },
            { content: asignatura },
            { content: 'GRADO / PARALELO:', styles: { fontStyle: 'bold' } },
            { content: `${grado} "${paralelo}" (${jornada})` },
          ],
          [
            { content: 'ESTUDIANTES:', styles: { fontStyle: 'bold' } },
            { content: String(registrosEstudiantes.length) },
            { content: 'PROMEDIO GENERAL AULA:', styles: { fontStyle: 'bold' } },
            { content: `${promedioGeneralAula.toFixed(2)} / 10.00 (${calcularEscalaCualitativa(promedioGeneralAula)})`, styles: { fontStyle: 'bold' } },
          ],
        ],
        didDrawCell: (data) => {
          if (data.row.index === 0 && data.column.index === 0 && logoBase64) {
            doc.addImage(logoBase64, 'PNG', data.cell.x + 4, data.cell.y + 1, 15, 15)
          }
        },
      })

      // 2. Antecedentes
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 3,
        theme: 'grid',
        styles: { font: 'times', fontSize: 8, cellPadding: 2.2, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        body: [
          [{ content: '2. ANTECEDENTES Y DESCRIPCIÓN DEL TRABAJO DESARROLLADO', styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: antecedentes || ' ' }],
        ],
      })

      // 3. Nómina consolidada de Rendimiento y Asistencia
      const filasNomina = registrosEstudiantes.map((r) => [
        String(r.numero),
        r.nombreCompleto,
        r.promedioFinal > 0 ? r.promedioFinal.toFixed(2) : '-',
        r.cualitativa,
        `${r.presentes}`,
        `${r.atrasos}`,
        `${r.faltasJustificadas}`,
        `${r.faltasInjustificadas}`,
        `${r.porcentajeAsistencia}%`,
      ])

      filasNomina.push([
        '',
        'PROMEDIO GENERAL DEL AULA / ASISTENCIA GLOBAL',
        promedioGeneralAula.toFixed(2),
        calcularEscalaCualitativa(promedioGeneralAula),
        String(resumenAsistenciaAula.presentes),
        String(resumenAsistenciaAula.atrasos),
        String(resumenAsistenciaAula.faltasJustificadas),
        String(resumenAsistenciaAula.faltasInjustificadas),
        `${resumenAsistenciaAula.porcentajeAsistencia}%`,
      ])

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 3,
        theme: 'grid',
        styles: { font: 'times', fontSize: 7.5, cellPadding: 1.8, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        head: [
          [{ content: '3. CONSOLIDADO DE RENDIMIENTO ACADÉMICO Y ASISTENCIA POR ESTUDIANTE', colSpan: 9, styles: { fillColor: [235, 235, 235], fontStyle: 'bold', halign: 'left' } }],
          [
            { content: '#', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'APELLIDOS Y NOMBRES', styles: { fillColor: [245, 245, 245], fontStyle: 'bold' } },
            { content: 'PROM.', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'ESCALA', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'ASIST.', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'ATRAS.', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'F. JUST.', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: 'F. INJUST.', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
            { content: '% ASIS.', styles: { fillColor: [245, 245, 245], fontStyle: 'bold', halign: 'center' } },
          ],
        ],
        body: filasNomina,
        didParseCell: (data) => {
          if (data.section === 'body') {
            const esUltima = data.row.index === filasNomina.length - 1
            if (esUltima) {
              data.cell.styles.fontStyle = 'bold'
              data.cell.styles.fillColor = [238, 242, 255]
            } else {
              const reg = registrosEstudiantes[data.row.index]
              if (reg?.enRojo && (data.column.index === 2 || data.column.index === 3)) {
                data.cell.styles.textColor = [185, 28, 28]
                data.cell.styles.fontStyle = 'bold'
                data.cell.styles.fillColor = [254, 226, 226]
              }
            }
          }
        },
      })

      // 4. Estudiantes en rojo / bajo rendimiento
      const filasRojos =
        planesMejora.length > 0
          ? planesMejora.map((p) => [
              `${p.nombre}\n(Prom: ${Number(p.promedio || 0).toFixed(2)})`,
              p.dificultad || '-',
              p.causa || '-',
              p.plan_mejora || '-',
            ])
          : [['Ningún estudiante registra promedio inferior a 7.00 en este trimestre.', '-', '-', '-']]

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 3,
        theme: 'grid',
        styles: { font: 'times', fontSize: 7.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        head: [
          [{ content: '4. ANÁLISIS DE ESTUDIANTES CON BAJO RENDIMIENTO (< 7.00 / NOTAS EN ROJO)', colSpan: 4, styles: { fillColor: [235, 235, 235], fontStyle: 'bold', halign: 'left' } }],
          [
            { content: 'ESTUDIANTE / PROMEDIO', styles: { fillColor: [245, 245, 245], fontStyle: 'bold' } },
            { content: 'DIFICULTAD DETECTADA', styles: { fillColor: [245, 245, 245], fontStyle: 'bold' } },
            { content: 'POSIBLE CAUSA', styles: { fillColor: [245, 245, 245], fontStyle: 'bold' } },
            { content: 'MEDIDAS Y PLAN DE REFUERZO', styles: { fillColor: [245, 245, 245], fontStyle: 'bold' } },
          ],
        ],
        body: filasRojos,
      })

      // 5. Asistencia, Conclusiones, Recomendaciones y Firmas
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 3,
        theme: 'grid',
        styles: { font: 'times', fontSize: 8, cellPadding: 2.2, lineColor: [0, 0, 0], lineWidth: 0.25, textColor: [0, 0, 0] },
        body: [
          [{ content: '5. INFORME DE ASISTENCIA Y COMPORTAMIENTO', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: asistenciaComportamiento || ' ', colSpan: 3 }],
          [{ content: '6. CONCLUSIONES', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: conclusiones || ' ', colSpan: 3 }],
          [{ content: '7. RECOMENDACIONES', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }],
          [{ content: recomendaciones || ' ', colSpan: 3 }],
          [
            { content: 'ELABORADO POR:', styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } },
            { content: 'REVISADO POR:', styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } },
            { content: 'APROBADO POR:', styles: { fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] } },
          ],
          [
            { content: `DOCENTE: ${nombreDoc}\n\n\nFIRMA: ______________________`, styles: { minCellHeight: 22 } },
            { content: `VICERRECTOR/A: ${nombreVicerrector}\n\n\nFIRMA: ______________________`, styles: { minCellHeight: 22 } },
            { content: `RECTOR/A: ${nombreRector}\n\n\nFIRMA: ______________________`, styles: { minCellHeight: 22 } },
          ],
        ],
      })

      doc.save(`Informe_Final_${asignatura}_${grado}_${paralelo}_${trimestre}.pdf`.replace(/\s+/g, '_'))
    } catch (e: any) {
      alert('Error al generar PDF: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  const jornadasDisponibles = Array.from(new Set(misAsignaciones.map((a) => a.jornada || 'MATUTINA')))
  const gradosDisponibles = Array.from(
    new Set(misAsignaciones.filter((a) => (a.jornada || 'MATUTINA') === jornada).map((a) => a.grado_curso))
  )
  const paralelosDisponibles = Array.from(
    new Set(
      misAsignaciones
        .filter((a) => (a.jornada || 'MATUTINA') === jornada && a.grado_curso === grado)
        .map((a) => a.paralelo)
    )
  )
  const asignaturasDisponibles = Array.from(
    new Set(
      misAsignaciones
        .filter((a) => (a.jornada || 'MATUTINA') === jornada && a.grado_curso === grado && a.paralelo === paralelo)
        .map((a) => a.asignatura)
    )
  )

  const estudiantesEnRojo = registrosEstudiantes.filter((r) => r.enRojo)

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Informe Final Trimestral...</p>
        </div>
      </div>
    )
  }

  const nombreInstitucion = (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase()
  const nombreDocente = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim().toUpperCase()

  return (
    <div className="space-y-6 pb-12 font-sans selection:bg-[#4b4c99]/20 selection:text-[#4b4c99]">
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
            Consolidado Integral • Año Lectivo {anioLectivo}
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
            Informe Final de Trimestre por Asignatura
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            Promedios individuales y generales del aula, alertas de bajo rendimiento, cruce de asistencias y exportación oficial.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={completarAnalisisConIA}
            disabled={generandoIA || registrosEstudiantes.length === 0}
            style={{ backgroundColor: '#f6c358', color: '#422006' }}
            className="px-4 py-2.5 font-black text-xs rounded-xl shadow-2xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
          >
            {generandoIA ? 'Redactando Informe...' : 'Redactar Análisis con IA'}
          </button>

          <button
            type="button"
            onClick={descargarWord}
            disabled={registrosEstudiantes.length === 0}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            Descargar Word
          </button>

          <button
            type="button"
            onClick={descargarPdf}
            disabled={generandoPdf || registrosEstudiantes.length === 0}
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

      {/* SELECTORES DEL CURSO Y CONTEXTO PARA IA */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Jornada</label>
            <select
              value={jornada}
              onChange={(e) => setJornada(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none"
            >
              {(jornadasDisponibles.length > 0 ? jornadasDisponibles : ['MATUTINA', 'VESPERTINA']).map((j) => (
                <option key={j} value={j}>{j}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Grado / Curso</label>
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
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Paralelo</label>
            <select
              value={paralelo}
              onChange={(e) => setParalelo(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none"
            >
              {paralelosDisponibles.map((p) => (
                <option key={p} value={p}>Paralelo {p}</option>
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
              {asignaturasDisponibles.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Destrezas / Contenidos principales trabajados en el trimestre (Opcional)
            </label>
            <input
              type="text"
              value={destrezasInput}
              onChange={(e) => setDestrezasInput(e.target.value)}
              placeholder="Ej: Operaciones combinadas, fracciones, resolución de problemas cotidianos..."
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 bg-slate-50 focus:bg-white outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Observaciones de comportamiento o asistencia para la IA (Opcional)
            </label>
            <input
              type="text"
              value={contextoDocente}
              onChange={(e) => setContextoDocente(e.target.value)}
              placeholder="Ej: Buen clima de aula, se llamó a representantes de estudiantes con inasistencias..."
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 bg-slate-50 focus:bg-white outline-none"
            />
          </div>
        </div>
      </div>

      {/* TARJETAS KPI RESUMEN RÁPIDO */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Promedio General Aula</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#4b4c99]">{promedioGeneralAula.toFixed(2)}</span>
            <span className="text-xs font-bold text-slate-500">/ 10.00</span>
          </div>
          <span className="text-[11px] font-bold text-indigo-700 mt-1 inline-block">
            Escala: {calcularEscalaCualitativa(promedioGeneralAula)}
          </span>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Asistencia del Curso</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#2e857a]">{resumenAsistenciaAula.porcentajeAsistencia}%</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 mt-1 block">
            {resumenAsistenciaAula.faltasInjustificadas} faltas inj. • {resumenAsistenciaAula.atrasos} atrasos
          </span>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Aprobados (&ge; 7.00)</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-emerald-700">
              {resumenEscala.DAR + resumenEscala.AAR}
            </span>
            <span className="text-xs font-bold text-slate-500">de {registrosEstudiantes.length}</span>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700 mt-1 block">
            DAR: {resumenEscala.DAR} • AAR: {resumenEscala.AAR}
          </span>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-rose-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">Notas en Rojo (&lt; 7.00)</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-rose-700">{estudiantesEnRojo.length}</span>
            <span className="text-xs font-bold text-rose-600">estudiantes</span>
          </div>
          <span className="text-[11px] font-semibold text-rose-600 mt-1 block">
            PA: {resumenEscala.PA} • NA: {resumenEscala.NA}
          </span>
        </div>
      </div>

      {/* =========================================================================
          FICHA OFICIAL EDITABLE DEL INFORME FINAL DE TRIMESTRE
          ========================================================================= */}
      <div className="bg-white rounded-3xl shadow-md border border-slate-300 p-6 md:p-10 overflow-x-auto">
        <div
          id="documento-informe-final"
          className="max-w-[210mm] mx-auto text-black text-[9.5pt]"
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {/* 1. ENCABEZADO Y DATOS INFORMATIVOS */}
          <table className="w-full border-collapse border border-black table-fixed mb-3">
            <colgroup>
              <col style={{ width: '18%' }} />
              <col style={{ width: '32%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '28%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td rowSpan={2} className="border border-black p-2 text-center align-middle">
                  {institucion?.logo_url ? (
                    <img src={institucion.logo_url} alt="Escudo" className="h-14 w-14 object-contain mx-auto" />
                  ) : (
                    <span className="font-bold text-xs">ESCUDO</span>
                  )}
                </td>
                <td colSpan={3} className="border border-black p-2 text-center font-bold text-[11pt]">
                  {nombreInstitucion}
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="border border-black p-1.5 text-center font-bold text-[10pt] bg-[#eef2ff]">
                  INFORME FINAL DE ASIGNATURA — {trimestre.toUpperCase()} ({anioLectivo})
                </td>
              </tr>
              <tr>
                <td colSpan={4} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  1. DATOS INFORMATIVOS
                </td>
              </tr>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-[#f7f7f7]">DOCENTE:</td>
                <td className="border border-black p-1.5">{nombreDocente}</td>
                <td className="border border-black p-1.5 font-bold bg-[#f7f7f7]">SUBNIVEL / NIVEL:</td>
                <td className="border border-black p-1.5">{subnivel}</td>
              </tr>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-[#f7f7f7]">ASIGNATURA:</td>
                <td className="border border-black p-1.5 font-bold">{asignatura}</td>
                <td className="border border-black p-1.5 font-bold bg-[#f7f7f7]">GRADO / PARALELO:</td>
                <td className="border border-black p-1.5">{grado} "{paralelo}" ({jornada})</td>
              </tr>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-[#f7f7f7]">N.º ESTUDIANTES:</td>
                <td className="border border-black p-1.5 font-bold">{registrosEstudiantes.length}</td>
                <td className="border border-black p-1.5 font-bold bg-[#f7f7f7]">PROMEDIO DEL AULA:</td>
                <td className="border border-black p-1.5 font-bold">
                  {promedioGeneralAula.toFixed(2)} / 10.00 ({calcularEscalaCualitativa(promedioGeneralAula)})
                </td>
              </tr>
            </tbody>
          </table>

          {/* 2. ANTECEDENTES - DESCRIPCIÓN DEL TRABAJO */}
          <table className="w-full border-collapse border border-black table-fixed mb-3">
            <tbody>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-[#ececec]">
                  2. ANTECEDENTES — DESCRIPCIÓN DEL TRABAJO DESARROLLADO
                </td>
              </tr>
              <tr>
                <td className="border border-black p-2">
                  <textarea
                    rows={5}
                    value={antecedentes}
                    onChange={(e) => setAntecedentes(e.target.value)}
                    placeholder="Pulsa 'Redactar Análisis con IA' o describe las actividades planificadas, refuerzos y recursos empleados..."
                    className="w-full p-1.5 text-[9pt] border border-slate-200 rounded resize-y"
                  />
                </td>
              </tr>
            </tbody>
          </table>

          {/* 3. CONSOLIDADO DE RENDIMIENTO POR ESTUDIANTE Y ASISTENCIA */}
          <table className="w-full border-collapse border border-black table-fixed mb-3 text-[8.5pt]">
            <colgroup>
              <col style={{ width: '5%' }} />
              <col style={{ width: '37%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '8%' }} />
            </colgroup>
            <thead>
              <tr>
                <td colSpan={9} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  3. RESUMEN DE RENDIMIENTO ACADÉMICO Y ASISTENCIA POR ESTUDIANTE
                </td>
              </tr>
              <tr className="bg-[#f7f7f7] font-bold text-center text-[7.5pt]">
                <th className="border border-black p-1">#</th>
                <th className="border border-black p-1 text-left">APELLIDOS Y NOMBRES</th>
                <th className="border border-black p-1">PROM.</th>
                <th className="border border-black p-1">ESCALA</th>
                <th className="border border-black p-1">ASIST.</th>
                <th className="border border-black p-1">ATRAS.</th>
                <th className="border border-black p-1">F. JUST.</th>
                <th className="border border-black p-1">F. INJUST.</th>
                <th className="border border-black p-1">% ASIS.</th>
              </tr>
            </thead>
            <tbody>
              {sincronizando ? (
                <tr>
                  <td colSpan={9} className="border border-black p-4 text-center italic">
                    Sincronizando calificaciones y asistencias...
                  </td>
                </tr>
              ) : registrosEstudiantes.length === 0 ? (
                <tr>
                  <td colSpan={9} className="border border-black p-4 text-center italic">
                    No existen estudiantes activos en este curso.
                  </td>
                </tr>
              ) : (
                <>
                  {registrosEstudiantes.map((reg) => (
                    <tr key={reg.id} className={reg.enRojo ? 'bg-rose-50' : ''}>
                      <td className="border border-black p-1 text-center">{reg.numero}</td>
                      <td className="border border-black p-1 font-semibold">{reg.nombreCompleto}</td>
                      <td
                        className={`border border-black p-1 text-center font-bold ${
                          reg.enRojo ? 'text-red-700 bg-red-100' : ''
                        }`}
                      >
                        {reg.promedioFinal > 0 ? reg.promedioFinal.toFixed(2) : '-'}
                      </td>
                      <td
                        className={`border border-black p-1 text-center font-bold ${
                          reg.enRojo ? 'text-red-700' : ''
                        }`}
                      >
                        {reg.cualitativa}
                      </td>
                      <td className="border border-black p-1 text-center">{reg.presentes}</td>
                      <td className="border border-black p-1 text-center">{reg.atrasos}</td>
                      <td className="border border-black p-1 text-center">{reg.faltasJustificadas}</td>
                      <td className="border border-black p-1 text-center">{reg.faltasInjustificadas}</td>
                      <td className="border border-black p-1 text-center font-bold">
                        {reg.porcentajeAsistencia}%
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#eef2ff] font-bold">
                    <td colSpan={2} className="border border-black p-1.5 text-right">
                      PROMEDIO GENERAL DEL AULA / ASISTENCIA GLOBAL:
                    </td>
                    <td className="border border-black p-1.5 text-center text-[9.5pt]">
                      {promedioGeneralAula.toFixed(2)}
                    </td>
                    <td className="border border-black p-1.5 text-center">
                      {calcularEscalaCualitativa(promedioGeneralAula)}
                    </td>
                    <td className="border border-black p-1.5 text-center">{resumenAsistenciaAula.presentes}</td>
                    <td className="border border-black p-1.5 text-center">{resumenAsistenciaAula.atrasos}</td>
                    <td className="border border-black p-1.5 text-center">{resumenAsistenciaAula.faltasJustificadas}</td>
                    <td className="border border-black p-1.5 text-center">{resumenAsistenciaAula.faltasInjustificadas}</td>
                    <td className="border border-black p-1.5 text-center">{resumenAsistenciaAula.porcentajeAsistencia}%</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>

          {/* 4. ANÁLISIS DE ESTUDIANTES CON BAJO RENDIMIENTO (NOTAS EN ROJO < 7.00) */}
          <table className="w-full border-collapse border border-black table-fixed mb-3 text-[8.5pt]">
            <colgroup>
              <col style={{ width: '26%' }} />
              <col style={{ width: '24%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '28%' }} />
            </colgroup>
            <thead>
              <tr>
                <td colSpan={4} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  4. ESTUDIANTES CON BAJO RENDIMIENTO ACADÉMICO (PROMEDIO INFERIOR A 7.00)
                </td>
              </tr>
              <tr className="bg-[#f7f7f7] font-bold text-center text-[7.5pt]">
                <th className="border border-black p-1">ESTUDIANTE / PROMEDIO</th>
                <th className="border border-black p-1">DIFICULTAD DETECTADA</th>
                <th className="border border-black p-1">CAUSA IDENTIFICADA</th>
                <th className="border border-black p-1">MEDIDAS Y REFUERZO PEDAGÓGICO</th>
              </tr>
            </thead>
            <tbody>
              {planesMejora.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-black p-2 text-center italic">
                    Ningún estudiante registra promedio menor a 7.00 en este trimestre.
                  </td>
                </tr>
              ) : (
                planesMejora.map((item, idx) => (
                  <tr key={idx}>
                    <td className="border border-black p-1.5 font-bold text-red-800 bg-rose-50/40">
                      {item.nombre}
                      <span className="block text-[8pt] text-red-700">
                        Promedio: {Number(item.promedio || 0).toFixed(2)} / 10.00
                      </span>
                    </td>
                    <td className="border border-black p-1">
                      <textarea
                        rows={2}
                        value={item.dificultad}
                        onChange={(e) => {
                          const copia = [...planesMejora]
                          copia[idx].dificultad = e.target.value
                          setPlanesMejora(copia)
                        }}
                        className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                      />
                    </td>
                    <td className="border border-black p-1">
                      <textarea
                        rows={2}
                        value={item.causa}
                        onChange={(e) => {
                          const copia = [...planesMejora]
                          copia[idx].causa = e.target.value
                          setPlanesMejora(copia)
                        }}
                        className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                      />
                    </td>
                    <td className="border border-black p-1">
                      <textarea
                        rows={2}
                        value={item.plan_mejora}
                        onChange={(e) => {
                          const copia = [...planesMejora]
                          copia[idx].plan_mejora = e.target.value
                          setPlanesMejora(copia)
                        }}
                        className="w-full p-1 text-[8.5pt] border border-slate-200 rounded resize-y"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* 5. ASISTENCIA, 6. CONCLUSIONES, 7. RECOMENDACIONES Y FIRMAS */}
          <table className="w-full border-collapse border border-black table-fixed">
            <colgroup>
              <col style={{ width: '34%' }} />
              <col style={{ width: '33%' }} />
              <col style={{ width: '33%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  5. INFORME DE ASISTENCIA Y COMPORTAMIENTO
                </td>
              </tr>
              <tr>
                <td colSpan={3} className="border border-black p-1.5">
                  <textarea
                    rows={3}
                    value={asistenciaComportamiento}
                    onChange={(e) => setAsistenciaComportamiento(e.target.value)}
                    className="w-full p-1.5 text-[9pt] border border-slate-200 rounded resize-y"
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={3} className="border border-black p-1.5 font-bold bg-[#ececec]">
                  6. CONCLUSIONES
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
                  7. RECOMENDACIONES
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

              <tr className="font-bold text-center bg-[#f7f7f7] text-[8pt]">
                <td className="border border-black p-1.5">ELABORADO POR:</td>
                <td className="border border-black p-1.5">REVISADO POR:</td>
                <td className="border border-black p-1.5">APROBADO POR:</td>
              </tr>
              <tr className="text-[8pt]">
                <td className="border border-black p-2 align-top h-24">
                  <p className="font-bold">DOCENTE: {nombreDocente}</p>
                  <p className="mt-9 font-bold">FIRMA: _____________________</p>
                </td>
                <td className="border border-black p-2 align-top h-24">
                  <p className="font-bold">VICERRECTOR/A: {nombreVicerrector}</p>
                  <p className="mt-9 font-bold">FIRMA: _____________________</p>
                </td>
                <td className="border border-black p-2 align-top h-24">
                  <p className="font-bold">RECTOR/A: {nombreRector}</p>
                  <p className="mt-9 font-bold">FIRMA: _____________________</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}