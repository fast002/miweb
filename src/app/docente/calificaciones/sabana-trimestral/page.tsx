'use client'

import { useState, useEffect, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

export default function SabanaTrimestralPage() {
  const router = useRouter()

  const [cargando, setCargando] = useState(true)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [generandoExcel, setGenerandoExcel] = useState(false)
  const [institucionId, setInstitucionId] = useState('')
  const [nombreInstitucion, setNombreInstitucion] = useState('')
  const [codigoAmie, setCodigoAmie] = useState('00H00000')
  const [logoUrl, setLogoUrl] = useState('')
  const [docenteId, setDocenteId] = useState('')
  const [nombresDocente, setNombresDocente] = useState('')

  // Control Dinámico de Años Lectivos Sincronizado con periodos_disponibles de la Institución
  const [anioLectivoVigente, setAnioLectivoVigente] = useState('')
  const [periodosDisponibles, setPeriodosDisponibles] = useState<string[]>([])
  const [anosCerrados, setAnosCerrados] = useState<string[]>([])

  // Asignaciones permitidas por el Rector para el año vigente
  const [asignaciones, setAsignaciones] = useState<any[]>([])
  
  // Filtros principales (Incluyendo Jornada)
  const [jornadaSeleccionada, setJornadaSeleccionada] = useState('MATUTINA')
  const [gradoSeleccionado, setGradoSeleccionado] = useState('')
  const [paraleloSeleccionado, setParaleloSeleccionado] = useState('')
  const [trimestreSeleccionado, setTrimestreSeleccionado] = useState('Trimestre 1')

  // Datos de la tabla
  const [estudiantes, setEstudiantes] = useState<any[]>([])
  const [materiasUnicas, setMateriasUnicas] = useState<string[]>([])
  const [matrizCalificaciones, setMatrizCalificaciones] = useState<{ [estudianteId: string]: { [asignatura: string]: { formativo: number, formativo70: number, sumativo: number, sumativo30: number, promedio: number } } }>({})

  useEffect(() => {
    cargarDatosDocente()
  }, [])

  useEffect(() => {
    if (jornadaSeleccionada && gradoSeleccionado && paraleloSeleccionado && trimestreSeleccionado && institucionId && anioLectivoVigente) {
      cargarEstudiantesYMatrizTrimestral()
    }
  }, [jornadaSeleccionada, gradoSeleccionado, paraleloSeleccionado, trimestreSeleccionado, anioLectivoVigente, institucionId])

  const cargarDatosDocente = async () => {
    try {
      setCargando(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/')

      setDocenteId(user.id)

      const { data: doc } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()

      let anioActivo = ''
      let periodosList: string[] = []
      let cerradosList: string[] = []

      if (doc?.institucion_id) {
        setInstitucionId(doc.institucion_id)
        setNombreInstitucion(doc.instituciones?.nombre_institucion || 'Unidad Educativa')
        setCodigoAmie(doc.instituciones?.codigo_amie || '00H00000')
        setLogoUrl(doc.instituciones?.logo_url || '')
        setNombresDocente(`${doc.nombres || ''} ${doc.apellidos || ''}`.trim())

        const inst = doc.instituciones
        if (inst) {
          periodosList = inst.periodos_disponibles || []
          setPeriodosDisponibles(periodosList)

          if (inst.anio_lectivo_activo && periodosList.includes(inst.anio_lectivo_activo)) {
            anioActivo = inst.anio_lectivo_activo
          } else if (periodosList.length > 0) {
            anioActivo = periodosList[0]
          }

          setAnioLectivoVigente(anioActivo)

          if (inst.anos_cerrados && Array.isArray(inst.anos_cerrados)) {
            cerradosList = inst.anos_cerrados
            setAnosCerrados(cerradosList)
          }
        }

        if (anioActivo) {
          const { data: asigs } = await supabase
            .from('docente_asignaciones')
            .select('*')
            .eq('docente_id', user.id)
            .eq('anio_lectivo', anioActivo)

          if (asigs && asigs.length > 0) {
            setAsignaciones(asigs)
            const primeraJornada = asigs[0].jornada || 'MATUTINA'
            setJornadaSeleccionada(primeraJornada)

            const asigJornada = asigs.find(a => (a.jornada || 'MATUTINA') === primeraJornada) || asigs[0]
            setGradoSeleccionado(asigJornada.grado_curso)
            setParaleloSeleccionado(asigJornada.paralelo)
          } else {
            setAsignaciones([])
          }
        } else {
          setAsignaciones([])
        }
      }
    } catch (err) {
      console.error('Error al cargar datos del docente:', err)
    } finally {
      setCargando(false)
    }
  }

  const handleCambiarPeriodo = async (nuevoAnio: string) => {
    setAnioLectivoVigente(nuevoAnio)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: asigs } = await supabase
        .from('docente_asignaciones')
        .select('*')
        .eq('docente_id', user.id)
        .eq('anio_lectivo', nuevoAnio)

      if (asigs && asigs.length > 0) {
        setAsignaciones(asigs)
        const primeraJ = asigs[0].jornada || 'MATUTINA'
        setJornadaSeleccionada(primeraJ)
        setGradoSeleccionado(asigs[0].grado_curso)
        setParaleloSeleccionado(asigs[0].paralelo)
      } else {
        setAsignaciones([])
        setGradoSeleccionado('')
        setParaleloSeleccionado('')
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleJornadaChange = (nuevaJornada: string) => {
    setJornadaSeleccionada(nuevaJornada)
    const asigJornada = asignaciones.filter(a => (a.jornada || 'MATUTINA') === nuevaJornada)
    if (asigJornada.length > 0) {
      const g = asigJornada[0].grado_curso
      setGradoSeleccionado(g)
      const p = asigJornada.find(a => a.grado_curso === g)?.paralelo || 'A'
      setParaleloSeleccionado(p)
    }
  }

  const cargarEstudiantesYMatrizTrimestral = async () => {
    try {
      setCargando(true)

      const materiasDelCurso = Array.from(new Set(
        asignaciones
          .filter(a => (a.jornada || 'MATUTINA') === jornadaSeleccionada && a.grado_curso === gradoSeleccionado && a.paralelo === paraleloSeleccionado)
          .map(a => a.asignatura)
      ))
      setMateriasUnicas(materiasDelCurso)

      const { data: estDataRaw } = await supabase
        .from('estudiantes')
        .select('*')
        .eq('institucion_id', institucionId)
        .eq('grado_curso', gradoSeleccionado)
        .eq('paralelo', paraleloSeleccionado)
        .eq('anio_lectivo', anioLectivoVigente)
        .eq('estado', 'activo')
        .order('apellidos', { ascending: true })

      const estData = (estDataRaw || []).filter(e => {
        const jEst = e.jornada ? e.jornada.trim().toUpperCase() : 'MATUTINA'
        return jEst === jornadaSeleccionada.trim().toUpperCase()
      })

      if (estData) {
        setEstudiantes(estData)
        const estIds = estData.map(e => e.id)

        const { data: calData } = await supabase
          .from('calificaciones')
          .select('*')
          .eq('docente_id', docenteId)
          .eq('trimestre', trimestreSeleccionado)
          .eq('anio_lectivo', anioLectivoVigente)
          .in('estudiante_id', estIds.length > 0 ? estIds : ['none'])

        const mapaMatriz: any = {}

        estData.forEach(est => {
          mapaMatriz[est.id] = {}
          materiasDelCurso.forEach(materia => {
            const reg = calData?.find(c => c.estudiante_id === est.id && c.asignatura.trim() === materia.trim())
            
            const prom = reg?.promedio_parcial !== undefined && reg?.promedio_parcial !== null ? Number(reg.promedio_parcial) : 0
            
            const ins1 = reg?.insumo_1 !== undefined && reg?.insumo_1 !== null ? Number(reg.insumo_1) : 0
            const ins2 = reg?.insumo_2 !== undefined && reg?.insumo_2 !== null ? Number(reg.insumo_2) : 0
            const formativo = (ins1 > 0 || ins2 > 0) ? (ins1 + ins2) / 2 : 0
            const formativo70 = Number((formativo * 0.70).toFixed(2))
            
            const sumativo = reg?.proyecto_interdisciplinar !== undefined && reg?.proyecto_interdisciplinar !== null && Number(reg.proyecto_interdisciplinar) > 0 
              ? Number(reg.proyecto_interdisciplinar) 
              : (reg?.evaluacion_estructurada !== undefined && reg?.evaluacion_estructurada !== null ? Number(reg.evaluacion_estructurada) : 0)
            const sumativo30 = Number((sumativo * 0.30).toFixed(2))

            mapaMatriz[est.id][materia] = {
              formativo: Number(formativo.toFixed(2)),
              formativo70,
              sumativo: Number(sumativo.toFixed(2)),
              sumativo30,
              promedio: Number(prom.toFixed(2))
            }
          })
        })

        setMatrizCalificaciones(mapaMatriz)
      }
    } catch (err) {
      console.error('Error al cargar matriz trimestral:', err)
    } finally {
      setCargando(false)
    }
  }

  // Convertir logo institucional a base64 para el PDF
  const convertirLogoABase64 = async (url: string) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result)
        reader.readAsDataURL(blob)
      })
    } catch (e) {
      return null
    }
  }

  // FUNCIÓN PROFESIONAL DE DESCARGA DIRECTA DE PDF PARA LA SÁBANA
  const generarPdfSabana = async () => {
    if (estudiantes.length === 0 || materiasUnicas.length === 0) {
      alert('No hay datos suficientes para generar el reporte de la sábana trimestral.')
      return
    }

    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('l', 'mm', 'a4') // Horizontal
      const pageWidth = doc.internal.pageSize.getWidth()

      let logoBase64 = null
      if (logoUrl) {
        logoBase64 = await convertirLogoABase64(logoUrl)
      }

      // Encabezado institucional estilo membrete
      doc.setLineWidth(0.4)
      doc.rect(14, 12, pageWidth - 28, 22)
      doc.line(45, 12, 45, 34)
      doc.line(pageWidth - 45, 12, pageWidth - 45, 34)

      if (logoBase64) {
        doc.addImage(logoBase64 as string, 'PNG', 16, 13, 20, 20)
      }

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text((nombreInstitucion || 'UNIDAD EDUCATIVA').toUpperCase(), pageWidth / 2, 18, { align: 'center' })
      doc.setFontSize(8)
      doc.text(`CÓDIGO AMIE: ${codigoAmie || '00H00000'}`, pageWidth / 2, 24, { align: 'center' })
      doc.setTextColor(75, 76, 153)
      doc.text(`AÑO LECTIVO: ${anioLectivoVigente || '2026-2027'}`, pageWidth / 2, 30, { align: 'center' })
      doc.setTextColor(0, 0, 0)

      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8)
      doc.text('SÁBANA TRIMESTRAL', pageWidth - 25, 22, { align: 'center' })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text(`MATRIZ GENERAL DE RENDIMIENTO - ${trimestreSeleccionado.toUpperCase()}`, pageWidth / 2, 41, { align: 'center' })

      // Datos informativos
      autoTable(doc, {
        startY: 45,
        theme: 'grid',
        headStyles: { fillColor: [75, 76, 153], fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        body: [
          [`Curso: ${gradoSeleccionado} "${paraleloSeleccionado}"`, `Jornada: ${jornadaSeleccionada}`],
          [`Total Estudiantes: ${estudiantes.length}`, `Periodo: ${trimestreSeleccionado}`]
        ]
      })

      // Construir cabeceras dinámicas para la sábana
      const headersTabla = ['#', 'Cédula', 'Apellidos y Nombres']
      materiasUnicas.forEach(mat => {
        if (esBasicaElemental) {
          headersTabla.push(`${mat} (Prom)`, `${mat} (Cuali)`)
        } else {
          headersTabla.push(`${mat} (Form)`, `${mat} (70%)`, `${mat} (Sum)`, `${mat} (30%)`, `${mat} (Prom)`)
        }
      })

      const filasTabla = estudiantes.map((est, index) => {
        const notasEst = matrizCalificaciones[est.id] || {}
        const fila: any = [
          index + 1,
          est.cedula || 'S/N',
          `${est.apellidos} ${est.nombres}`
        ]

        materiasUnicas.forEach(materia => {
          const val = notasEst[materia] || { formativo: 0, formativo70: 0, sumativo: 0, sumativo30: 0, promedio: 0 }
          if (esBasicaElemental) {
            fila.push(val.promedio > 0 ? val.promedio.toFixed(2) : '0.00')
            fila.push(obtenerEscalaElemental(val.promedio) || '0.00')
          } else {
            fila.push(val.formativo > 0 ? val.formativo.toFixed(2) : '0.00')
            fila.push(val.formativo70 > 0 ? val.formativo70.toFixed(2) : '0.00')
            fila.push(val.sumativo > 0 ? val.sumativo.toFixed(2) : '0.00')
            fila.push(val.sumativo30 > 0 ? val.sumativo30.toFixed(2) : '0.00')
            fila.push(val.promedio > 0 ? val.promedio.toFixed(2) : '0.00')
          }
        })

        return fila
      })

      const tablaY = (doc as any).lastAutoTable.finalY + 4

      autoTable(doc, {
        startY: tablaY,
        theme: 'grid',
        head: [headersTabla],
        body: filasTabla,
        headStyles: { fillColor: [75, 76, 153], fontSize: 6, halign: 'center' },
        bodyStyles: { fontSize: 6 },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 20 },
          2: { cellWidth: 45 }
        }
      })

      // Firma de responsabilidad
      const finalY = (doc as any).lastAutoTable.finalY + 15
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.line(pageWidth / 2 - 40, finalY, pageWidth / 2 + 40, finalY)
      doc.text(nombresDocente.toUpperCase(), pageWidth / 2, finalY + 4, { align: 'center' })
      doc.setFont('helvetica', 'normal')
      doc.text('DOCENTE RESPONSABLE / TUTOR', pageWidth / 2, finalY + 8, { align: 'center' })

      doc.save(`Sabana_${gradoSeleccionado}_${paraleloSeleccionado}_${trimestreSeleccionado}.pdf`)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar el PDF de la sábana: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  // FUNCIÓN PROFESIONAL DE DESCARGA EN EXCEL CON LOGO Y DISEÑO INSTITUCIONAL
  const generarExcelSabana = async () => {
    if (estudiantes.length === 0 || materiasUnicas.length === 0) {
      alert('No hay datos suficientes para generar el reporte en Excel de la sábana trimestral.')
      return
    }

    setGenerandoExcel(true)
    try {
      const ExcelJS = (await import('exceljs')).default
      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'Educamet SGA'
      workbook.created = new Date()

      const nombreHoja = `Sabana_${trimestreSeleccionado}`.replace(/[^a-zA-Z0-9_]/g, '').substring(0, 31)
      const ws = workbook.addWorksheet(nombreHoja, {
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
      })

      const colsPorMateria = esBasicaElemental ? 2 : 5
      const totalCols = 3 + materiasUnicas.length * colsPorMateria

      const bordeDelgado = {
        top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } }
      }

      // 1. ENCABEZADO INSTITUCIONAL (Filas 1 a 3)
      ws.getRow(1).height = 24
      ws.getRow(2).height = 18
      ws.getRow(3).height = 20

      ws.mergeCells(1, 1, 3, 2)
      ws.mergeCells(1, 3, 1, totalCols)
      ws.mergeCells(2, 3, 2, totalCols)
      ws.mergeCells(3, 3, 3, totalCols)

      ws.getCell(1, 3).value = (nombreInstitucion || 'UNIDAD EDUCATIVA').toUpperCase()
      ws.getCell(1, 3).font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF1E293B' } }
      ws.getCell(1, 3).alignment = { vertical: 'middle', horizontal: 'center' }

      ws.getCell(2, 3).value = `CÓDIGO AMIE: ${codigoAmie || '00H00000'}   •   AÑO LECTIVO: ${anioLectivoVigente || '2026-2027'}`
      ws.getCell(2, 3).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF4B4C99' } }
      ws.getCell(2, 3).alignment = { vertical: 'middle', horizontal: 'center' }

      ws.getCell(3, 3).value = `SÁBANA CONSOLIDADA DE RENDIMIENTO — ${trimestreSeleccionado.toUpperCase()}`
      ws.getCell(3, 3).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
      ws.getCell(3, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4B4C99' } }
      ws.getCell(3, 3).alignment = { vertical: 'middle', horizontal: 'center' }

      for (let r = 1; r <= 3; r++) {
        for (let c = 1; c <= totalCols; c++) {
          const cell = ws.getCell(r, c)
          cell.border = bordeDelgado
          if (r < 3) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
          }
        }
      }

      if (logoUrl) {
        try {
          const response = await fetch(logoUrl)
          if (response.ok) {
            const arrayBuffer = await response.arrayBuffer()
            const extLower = logoUrl.toLowerCase()
            const extension: 'png' | 'jpeg' = extLower.includes('.jpg') || extLower.includes('.jpeg') ? 'jpeg' : 'png'
            const imageId = workbook.addImage({
              buffer: arrayBuffer,
              extension
            })
            ws.addImage(imageId, {
              tl: { col: 0.35, row: 0.15 },
              ext: { width: 64, height: 64 }
            })
          }
        } catch (logoErr) {
          console.warn('No se pudo incrustar el logo en Excel:', logoErr)
        }
      }

      ws.getRow(4).height = 8

      // 2. FICHA INFORMATIVA DEL CURSO (Filas 5 a 7)
      const colMitad = Math.max(4, Math.ceil(totalCols / 2))
      const datosFicha = [
        { label1: 'DOCENTE / TUTOR:', val1: nombresDocente || 'Docente', label2: 'CURSO / PARALELO:', val2: `${gradoSeleccionado} "${paraleloSeleccionado}"` },
        { label1: 'JORNADA:', val1: jornadaSeleccionada, label2: 'PERIODO:', val2: trimestreSeleccionado },
        { label1: 'TOTAL ESTUDIANTES:', val1: `${estudiantes.length} Estudiantes`, label2: 'ASIGNATURAS:', val2: `${materiasUnicas.length} Asignaturas` }
      ]

      datosFicha.forEach((item, i) => {
        const rowNum = 5 + i
        ws.getRow(rowNum).height = 20

        ws.mergeCells(rowNum, 1, rowNum, 2)
        ws.getCell(rowNum, 1).value = item.label1
        ws.getCell(rowNum, 1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF4B4C99' } }
        ws.getCell(rowNum, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }

        if (colMitad > 3) {
          ws.mergeCells(rowNum, 3, rowNum, colMitad)
        }
        ws.getCell(rowNum, 3).value = item.val1
        ws.getCell(rowNum, 3).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } }

        const colLabel2 = colMitad + 1
        ws.getCell(rowNum, colLabel2).value = item.label2
        ws.getCell(rowNum, colLabel2).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF4B4C99' } }
        ws.getCell(rowNum, colLabel2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }

        if (totalCols > colLabel2 + 1) {
          ws.mergeCells(rowNum, colLabel2 + 1, rowNum, totalCols)
        }
        ws.getCell(rowNum, colLabel2 + 1).value = item.val2
        ws.getCell(rowNum, colLabel2 + 1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } }

        for (let c = 1; c <= totalCols; c++) {
          const cell = ws.getCell(rowNum, c)
          cell.border = bordeDelgado
          cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
        }
      })

      ws.getRow(8).height = 10

      // 3. ENCABEZADOS DE LA SÁBANA (Filas 9 y 10)
      const rowMat = 9
      const rowSub = 10
      ws.getRow(rowMat).height = 24
      ws.getRow(rowSub).height = 28

      ws.mergeCells(rowMat, 1, rowSub, 1)
      ws.getCell(rowMat, 1).value = 'NRO'

      ws.mergeCells(rowMat, 2, rowSub, 2)
      ws.getCell(rowMat, 2).value = 'CÉDULA'

      ws.mergeCells(rowMat, 3, rowSub, 3)
      ws.getCell(rowMat, 3).value = 'APELLIDOS Y NOMBRES'

      ;[1, 2, 3].forEach((cIdx) => {
        const cell = ws.getCell(rowMat, cIdx)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        ws.getCell(rowMat, cIdx).border = bordeDelgado
        ws.getCell(rowSub, cIdx).border = bordeDelgado
      })

      const paletaExcel = [
        { headerArgb: 'FF4B4C99', subArgb: 'FFEEF2FF', promArgb: 'FFE0E7FF', textArgb: 'FF313270' },
        { headerArgb: 'FF389186', subArgb: 'FFF0FDFA', promArgb: 'FFCCFBF1', textArgb: 'FF115E59' },
        { headerArgb: 'FFD99B1E', subArgb: 'FFFFFBEB', promArgb: 'FFFEF3C7', textArgb: 'FF92400E' },
        { headerArgb: 'FF4A5568', subArgb: 'FFF8FAFC', promArgb: 'FFE2E8F0', textArgb: 'FF1E293B' },
        { headerArgb: 'FF2B6CB0', subArgb: 'FFEFF6FF', promArgb: 'FFDBEAFE', textArgb: 'FF1E40AF' },
        { headerArgb: 'FF7B341E', subArgb: 'FFFFF7ED', promArgb: 'FFFFEDD5', textArgb: 'FF9A3412' },
        { headerArgb: 'FF553C9A', subArgb: 'FFF5F3FF', promArgb: 'FFEDE9FE', textArgb: 'FF4C1D95' }
      ]

      materiasUnicas.forEach((materia, idxMat) => {
        const pal = paletaExcel[idxMat % paletaExcel.length]
        const startCol = 4 + idxMat * colsPorMateria
        const endCol = startCol + colsPorMateria - 1

        ws.mergeCells(rowMat, startCol, rowMat, endCol)
        ws.getCell(rowMat, startCol).value = materia.toUpperCase()

        for (let c = startCol; c <= endCol; c++) {
          const cell = ws.getCell(rowMat, c)
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pal.headerArgb } }
          cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
          cell.border = bordeDelgado
        }

        if (esBasicaElemental) {
          ws.getCell(rowSub, startCol).value = 'PROMEDIO'
          ws.getCell(rowSub, startCol + 1).value = 'CALF. CUALI.'
          ;[startCol, startCol + 1].forEach((c) => {
            const subCell = ws.getCell(rowSub, c)
            subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pal.subArgb } }
            subCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: pal.textArgb } }
            subCell.alignment = { vertical: 'middle', horizontal: 'center' }
            subCell.border = bordeDelgado
          })
        } else {
          const labelsSub = ['EVA. FORM.', '70%', 'EVA. SUM.', '30%', 'PROM.']
          labelsSub.forEach((lbl, offset) => {
            const subCell = ws.getCell(rowSub, startCol + offset)
            subCell.value = lbl
            const esProm = offset === 4
            subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: esProm ? pal.headerArgb : pal.subArgb } }
            subCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: esProm ? 'FFFFFFFF' : 'FF1E293B' } }
            subCell.alignment = { vertical: 'middle', horizontal: 'center' }
            subCell.border = bordeDelgado
          })
        }
      })

      // 4. FILAS DE ESTUDIANTES (Desde Fila 11)
      estudiantes.forEach((est, index) => {
        const rowNum = 11 + index
        const row = ws.getRow(rowNum)
        row.height = 20
        const notasEstudiante = matrizCalificaciones[est.id] || {}

        row.getCell(1).value = index + 1
        row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
        row.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF64748B' } }
        row.getCell(1).border = bordeDelgado

        row.getCell(2).value = est.cedula || 'S/N'
        row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' }
        row.getCell(2).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } }
        row.getCell(2).border = bordeDelgado

        row.getCell(3).value = `${est.apellidos} ${est.nombres}`.toUpperCase()
        row.getCell(3).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
        row.getCell(3).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } }
        row.getCell(3).border = bordeDelgado

        materiasUnicas.forEach((materia, idxMat) => {
          const pal = paletaExcel[idxMat % paletaExcel.length]
          const startCol = 4 + idxMat * colsPorMateria
          const valMateria = notasEstudiante[materia] || { formativo: 0, formativo70: 0, sumativo: 0, sumativo30: 0, promedio: 0 }
          const escalaCuali = obtenerEscalaElemental(valMateria.promedio)

          if (esBasicaElemental) {
            const cProm = row.getCell(startCol)
            cProm.value = Number(valMateria.promedio.toFixed(2))
            cProm.numFmt = '0.00'
            cProm.alignment = { vertical: 'middle', horizontal: 'center' }
            cProm.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } }
            cProm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pal.subArgb } }
            cProm.border = bordeDelgado

            const cCuali = row.getCell(startCol + 1)
            cCuali.value = escalaCuali || '0.00'
            cCuali.alignment = { vertical: 'middle', horizontal: 'center' }
            cCuali.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: pal.textArgb } }
            cCuali.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pal.promArgb } }
            cCuali.border = bordeDelgado
          } else {
            const valores = [
              valMateria.formativo,
              valMateria.formativo70,
              valMateria.sumativo,
              valMateria.sumativo30,
              valMateria.promedio
            ]
            valores.forEach((v, offset) => {
              const cell = row.getCell(startCol + offset)
              cell.value = Number(v.toFixed(2))
              cell.numFmt = '0.00'
              cell.alignment = { vertical: 'middle', horizontal: 'center' }
              const esProm = offset === 4
              cell.font = {
                name: 'Calibri',
                size: 9.5,
                bold: esProm || offset === 1 || offset === 3,
                color: { argb: esProm ? pal.textArgb : 'FF1E293B' }
              }
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: esProm ? pal.promArgb : pal.subArgb } }
              cell.border = bordeDelgado
            })
          }
        })
      })

      // 5. FIRMA DE RESPONSABILIDAD AL PIE
      const filaFirma = 13 + estudiantes.length
      ws.mergeCells(filaFirma, 2, filaFirma, 4)
      ws.getCell(filaFirma, 2).value = '________________________________________'
      ws.getCell(filaFirma, 2).alignment = { horizontal: 'center' }

      ws.mergeCells(filaFirma + 1, 2, filaFirma + 1, 4)
      ws.getCell(filaFirma + 1, 2).value = (nombresDocente || 'DOCENTE RESPONSABLE / TUTOR').toUpperCase()
      ws.getCell(filaFirma + 1, 2).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } }
      ws.getCell(filaFirma + 1, 2).alignment = { horizontal: 'center' }

      ws.mergeCells(filaFirma + 2, 2, filaFirma + 2, 4)
      ws.getCell(filaFirma + 2, 2).value = 'DOCENTE RESPONSABLE / TUTOR'
      ws.getCell(filaFirma + 2, 2).font = { name: 'Calibri', size: 8.5, color: { argb: 'FF64748B' } }
      ws.getCell(filaFirma + 2, 2).alignment = { horizontal: 'center' }

      // Anchos de columna
      ws.getColumn(1).width = 6
      ws.getColumn(2).width = 16
      ws.getColumn(3).width = 36
      for (let c = 4; c <= totalCols; c++) {
        ws.getColumn(c).width = 11
      }

      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Sabana_${gradoSeleccionado}_${paraleloSeleccionado}_${trimestreSeleccionado}.xlsx`.replace(/\s+/g, '_')
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar el Excel de la sábana: ' + e.message)
    } finally {
      setGenerandoExcel(false)
    }
  }

  const esAnioCerrado = anosCerrados.includes(anioLectivoVigente)

  const obtenerEscalaElemental = (nota: number) => {
    if (nota === undefined || nota === null || isNaN(nota) || nota <= 0) return ''
    if (nota >= 9.01) return 'A+'
    if (nota >= 8.01) return 'A-'
    if (nota >= 7.01) return 'B+'
    if (nota >= 6.01) return 'B-'
    if (nota >= 5.01) return 'C+'
    if (nota >= 4.01) return 'C-'
    if (nota >= 3.01) return 'D+'
    if (nota >= 2.01) return 'D-'
    if (nota >= 1.01) return 'E+'
    return 'E-'
  }

  if (cargando && estudiantes.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 font-sans">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Sábana Trimestral...</p>
        </div>
      </div>
    )
  }

  const jornadasDisponibles = Array.from(new Set(asignaciones.map(a => a.jornada || 'MATUTINA')))
  const gradosUnicos = Array.from(new Set(asignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaSeleccionada).map(a => a.grado_curso)))
  const paralelosPermitidos = Array.from(new Set(asignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaSeleccionada && a.grado_curso === gradoSeleccionado).map(a => a.paralelo)))
  const esBasicaElemental = ['2do Grado EGB', '3ro Grado EGB', '4to Grado EGB'].includes(gradoSeleccionado)

  const getTrimestreColorStyle = (tri: string) => {
    switch (tri) {
      case 'Trimestre 1':
        return { backgroundColor: '#4b4c99', color: '#ffffff' }
      case 'Trimestre 2':
        return { backgroundColor: '#389186', color: '#ffffff' }
      case 'Trimestre 3':
        return { backgroundColor: '#d99b1e', color: '#ffffff' }
      default:
        return { backgroundColor: '#4b4c99', color: '#ffffff' }
    }
  }

  const paletaMaterias = [
    { headerBg: '#4b4c99', text: '#ffffff', subBg: 'rgba(75, 76, 153, 0.04)' },
    { headerBg: '#389186', text: '#ffffff', subBg: 'rgba(56, 145, 134, 0.04)' },
    { headerBg: '#d99b1e', text: '#ffffff', subBg: 'rgba(217, 155, 30, 0.04)' },
    { headerBg: '#4a5568', text: '#ffffff', subBg: 'rgba(74, 85, 104, 0.04)' },
    { headerBg: '#2b6cb0', text: '#ffffff', subBg: 'rgba(43, 108, 176, 0.04)' },
    { headerBg: '#7b341e', text: '#ffffff', subBg: 'rgba(123, 52, 30, 0.04)' },
    { headerBg: '#553c9a', text: '#ffffff', subBg: 'rgba(85, 60, 154, 0.04)' }
  ]

  return (
    <div className="space-y-6 pb-12 selection:bg-[#4b4c99]/20 selection:text-[#4b4c99] font-sans">

      {/* ENCABEZADO INSTITUCIONAL */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span 
            style={{ color: '#4b4c99', backgroundColor: 'rgba(75, 76, 153, 0.08)', borderColor: 'rgba(75, 76, 153, 0.2)' }}
            className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border shadow-2xs inline-block"
          >
            Año Lectivo Vigente: {anioLectivoVigente || 'Sin año activo'}
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
            Sábana Consolidada Trimestral ({trimestreSeleccionado})
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            {nombreInstitucion} • Jornada: {jornadaSeleccionada} • Curso: {gradoSeleccionado} "{paraleloSeleccionado}" {esBasicaElemental && '• [Básica Elemental - Cualitativa]'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* SELECTOR DE PERIODO */}
          <div className="bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-300 flex items-center gap-2 shadow-2xs">
            <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-[10px] font-bold text-slate-500 uppercase">Periodo:</span>
            {periodosDisponibles.length === 0 ? (
              <span className="text-xs font-bold text-amber-700 italic">Sin años creados</span>
            ) : (
              <select
                value={anioLectivoVigente}
                onChange={(e) => handleCambiarPeriodo(e.target.value)}
                style={{ color: '#4b4c99' }}
                className="bg-transparent text-xs font-bold outline-none cursor-pointer"
              >
                {periodosDisponibles.map(p => (
                  <option key={p} value={p}>{p} {anosCerrados.includes(p) ? '(Cerrado)' : ''}</option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={() => router.push('/docente/calificaciones/informe-final')}
            style={{ backgroundColor: '#4b4c99' }}
            className="px-4 py-2.5 hover:opacity-95 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer flex items-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Informe Final de Trimestre
          </button>

          {/* BOTÓN DESCARGAR EXCEL */}
          <button
            onClick={generarExcelSabana}
            disabled={generandoExcel || estudiantes.length === 0 || !anioLectivoVigente}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {generandoExcel ? 'Generando Excel...' : 'Descargar Sábana Excel'}
          </button>

          {/* BOTÓN DESCARGAR PDF */}
          <button
            onClick={generarPdfSabana}
            disabled={generandoPdf || estudiantes.length === 0 || !anioLectivoVigente}
            style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
            className="px-5 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            {generandoPdf ? 'Generando PDF...' : 'Descargar Sábana PDF'}
          </button>
        </div>
      </div>

      {/* AVISO SI NO HAY AÑO ACTIVO */}
      {!anioLectivoVigente && !cargando && (
        <div 
          style={{ backgroundColor: 'rgba(246, 195, 88, 0.1)', borderColor: 'rgba(246, 195, 88, 0.4)', color: '#855d11' }}
          className="border p-4 rounded-2xl text-xs font-bold shadow-2xs flex items-center gap-2.5"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>La Dirección aún no ha aperturado ni establecido un año lectivo activo en el sistema. Por favor, solicite al rector que configure y active el periodo escolar.</span>
        </div>
      )}

      {/* AVISO SI EL PERIODO VIGENTE ESTÁ CERRADO */}
      {esAnioCerrado && anioLectivoVigente && (
        <div 
          style={{ backgroundColor: 'rgba(222, 88, 96, 0.08)', borderColor: 'rgba(222, 88, 96, 0.3)', color: '#9b2c2c' }}
          className="border p-4 rounded-2xl text-xs font-bold flex items-center justify-between shadow-2xs"
        >
          <span>El año lectivo vigente ({anioLectivoVigente}) ha sido cerrado y bloqueado por la Dirección. La sábana trimestral está en modo de solo lectura.</span>
          <span className="bg-rose-200/80 px-2.5 py-1 rounded-lg text-[10px] font-bold text-rose-900">Periodo Cerrado</span>
        </div>
      )}

      {/* SELECTORES DE FILTRO */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Jornada</label>
          <select
            value={jornadaSeleccionada}
            onChange={(e) => handleJornadaChange(e.target.value)}
            disabled={jornadasDisponibles.length <= 1}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none disabled:bg-slate-100 disabled:cursor-not-allowed shadow-2xs cursor-pointer"
          >
            {jornadasDisponibles.map(j => (
              <option key={j} value={j}>{j}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Grado / Curso</label>
          <select
            value={gradoSeleccionado}
            onChange={(e) => {
              const nuevoGrado = e.target.value
              setGradoSeleccionado(nuevoGrado)
              const par = asignaciones.find(a => (a.jornada || 'MATUTINA') === jornadaSeleccionada && a.grado_curso === nuevoGrado)?.paralelo || 'A'
              setParaleloSeleccionado(par)
            }}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none shadow-2xs cursor-pointer"
          >
            {gradosUnicos.length === 0 ? (
              <option value="">Sin carga asignada</option>
            ) : (
              gradosUnicos.map(g => (
                <option key={g} value={g}>{g}</option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Paralelo</label>
          <select
            value={paraleloSeleccionado}
            onChange={(e) => setParaleloSeleccionado(e.target.value)}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none shadow-2xs cursor-pointer"
          >
            {paralelosPermitidos.map(p => (
              <option key={p} value={p}>Paralelo {p}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase mb-1.5" style={{ color: getTrimestreColorStyle(trimestreSeleccionado).backgroundColor }}>Trimestre Activo</label>
          <select
            value={trimestreSeleccionado}
            onChange={(e) => setTrimestreSeleccionado(e.target.value)}
            style={{ 
              backgroundColor: `${getTrimestreColorStyle(trimestreSeleccionado).backgroundColor}15`, 
              color: getTrimestreColorStyle(trimestreSeleccionado).backgroundColor, 
              borderColor: `${getTrimestreColorStyle(trimestreSeleccionado).backgroundColor}50` 
            }}
            className="w-full p-2.5 border-2 rounded-xl text-xs font-bold outline-none shadow-2xs cursor-pointer"
          >
            <option value="Trimestre 1" style={{ color: '#000' }}>Trimestre 1</option>
            <option value="Trimestre 2" style={{ color: '#000' }}>Trimestre 2</option>
            <option value="Trimestre 3" style={{ color: '#000' }}>Trimestre 3</option>
          </select>
        </div>
      </div>

      {/* TABLA SÁBANA GENERAL */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden space-y-4">
        <div 
          style={getTrimestreColorStyle(trimestreSeleccionado)}
          className="p-4 px-6 flex justify-between items-center"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider">
            MATRIZ GENERAL DE RENDIMIENTO • {jornadaSeleccionada} • {gradoSeleccionado || 'Curso'} "{paraleloSeleccionado}" ({trimestreSeleccionado} - {anioLectivoVigente || 'Sin periodo'})
          </h2>
          <span className="text-xs font-bold bg-white/20 px-3 py-1 rounded-xl">
            {estudiantes.length} Estudiantes • {materiasUnicas.length} Asignaturas
          </span>
        </div>

        <div className="overflow-x-auto p-4">
          <table className="w-full text-xs text-left border-collapse border border-slate-200">
            <thead className="bg-slate-50 text-slate-900 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-3 border border-slate-200 text-center w-12" rowSpan={2}>Nro</th>
                <th className="p-3 border border-slate-200 w-32" rowSpan={2}>Cédula</th>
                <th className="p-3 border border-slate-200 min-w-[220px]" rowSpan={2}>Apellidos y Nombres</th>
                
                {/* Cabeceras dinámicas por Materia con colores distintivos */}
                {materiasUnicas.map((materia, idx) => {
                  const colorMat = paletaMaterias[idx % paletaMaterias.length]
                  return (
                    <th 
                      key={materia} 
                      style={{ backgroundColor: colorMat.headerBg, color: colorMat.text }}
                      className="p-2.5 border border-slate-200 text-center font-bold tracking-tight shadow-2xs" 
                      colSpan={esBasicaElemental ? 2 : 5}
                    >
                      {materia}
                    </th>
                  )
                })}
              </tr>

              <tr className="bg-slate-100 text-[9px] text-center font-semibold text-slate-700">
                {materiasUnicas.map((materia, idx) => {
                  const colorMat = paletaMaterias[idx % paletaMaterias.length]
                  return esBasicaElemental ? (
                    <Fragment key={`${materia}-elemental`}>
                      <th className="border border-slate-200 p-1.5" style={{ backgroundColor: colorMat.subBg }}>PROMEDIO</th>
                      <th className="border border-slate-200 p-1.5 font-bold" style={{ backgroundColor: colorMat.subBg, color: colorMat.headerBg }}>CALF. CUALI.</th>
                    </Fragment>
                  ) : (
                    <Fragment key={`${materia}-normal`}>
                      <th className="border border-slate-200 p-1.5" style={{ backgroundColor: colorMat.subBg }} title="Evaluación Formativa">EVA. FORM.</th>
                      <th className="border border-slate-200 p-1.5 font-bold" style={{ backgroundColor: colorMat.subBg }}>70%</th>
                      <th className="border border-slate-200 p-1.5" style={{ backgroundColor: colorMat.subBg }} title="Evaluación Sumativa">EVA. SUM.</th>
                      <th className="border border-slate-200 p-1.5 font-bold" style={{ backgroundColor: colorMat.subBg }}>30%</th>
                      <th className="border border-slate-200 p-1.5 font-black shadow-inner" style={{ backgroundColor: colorMat.headerBg, color: colorMat.text }}>PROM.</th>
                    </Fragment>
                  )
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {!anioLectivoVigente ? (
                <tr>
                  <td colSpan={3 + (materiasUnicas.length * (esBasicaElemental ? 2 : 5))} className="p-8 text-center text-amber-800 font-bold bg-amber-50">
                    No hay un año lectivo activo configurado en la institución.
                  </td>
                </tr>
              ) : asignaciones.length === 0 ? (
                <tr>
                  <td colSpan={3 + (materiasUnicas.length * (esBasicaElemental ? 2 : 5))} className="p-8 text-center text-amber-800 font-bold bg-amber-50">
                    No tienes carga horaria asignada para el periodo vigente ({anioLectivoVigente}).
                  </td>
                </tr>
              ) : estudiantes.length === 0 ? (
                <tr>
                  <td colSpan={3 + (materiasUnicas.length * (esBasicaElemental ? 2 : 5))} className="p-8 text-center text-slate-500 font-medium">
                    No hay estudiantes registrados o asignaturas disponibles para esta jornada, curso y paralelo en el periodo {anioLectivoVigente}.
                  </td>
                </tr>
              ) : (
                estudiantes.map((est, idx) => {
                  const notasEstudiante = matrizCalificaciones[est.id] || {}

                  return (
                    <tr key={est.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-2 border border-slate-200 text-center font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-2 border border-slate-200 text-slate-600 font-mono">{est.cedula || 'S/N'}</td>
                      <td className="p-2 border border-slate-200 font-bold text-slate-800 uppercase whitespace-nowrap">
                        {est.apellidos} {est.nombres}
                      </td>

                      {materiasUnicas.map((materia, idxMat) => {
                        const valMateria = notasEstudiante[materia] || { formativo: 0, formativo70: 0, sumativo: 0, sumativo30: 0, promedio: 0 }
                        const escalaCuali = obtenerEscalaElemental(valMateria.promedio)
                        const colorMat = paletaMaterias[idxMat % paletaMaterias.length]

                        return (
                          esBasicaElemental ? (
                            <Fragment key={`${est.id}-${materia}-elem-val`}>
                              <td className="p-2 border border-slate-200 text-center font-semibold text-slate-800" style={{ backgroundColor: colorMat.subBg }}>
                                {valMateria.promedio > 0 ? valMateria.promedio.toFixed(2) : '0.00'}
                              </td>
                              <td className="p-2 border border-slate-200 text-center font-bold shadow-2xs" style={{ backgroundColor: colorMat.subBg, color: colorMat.headerBg }}>
                                {escalaCuali || '0.00'}
                              </td>
                            </Fragment>
                          ) : (
                            <Fragment key={`${est.id}-${materia}-norm-val`}>
                              <td className="p-2 border border-slate-200 text-center font-medium text-slate-700" style={{ backgroundColor: colorMat.subBg }}>
                                {valMateria.formativo > 0 ? valMateria.formativo.toFixed(2) : '0.00'}
                              </td>
                              <td className="p-2 border border-slate-200 text-center font-semibold text-slate-800" style={{ backgroundColor: colorMat.subBg }}>
                                {valMateria.formativo70 > 0 ? valMateria.formativo70.toFixed(2) : '0.00'}
                              </td>
                              <td className="p-2 border border-slate-200 text-center font-medium text-slate-700" style={{ backgroundColor: colorMat.subBg }}>
                                {valMateria.sumativo > 0 ? valMateria.sumativo.toFixed(2) : '0.00'}
                              </td>
                              <td className="p-2 border border-slate-200 text-center font-semibold text-slate-800" style={{ backgroundColor: colorMat.subBg }}>
                                {valMateria.sumativo30 > 0 ? valMateria.sumativo30.toFixed(2) : '0.00'}
                              </td>
                              <td className="p-2 border border-slate-200 text-center font-bold shadow-2xs" style={{ backgroundColor: `${colorMat.headerBg}15`, color: colorMat.headerBg }}>
                                {valMateria.promedio > 0 ? valMateria.promedio.toFixed(2) : '0.00'}
                              </td>
                            </Fragment>
                          )
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  )
}