'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

type CategoriaInsumo = 'Deberes / Indiv.' | 'Tareas en Clase' | 'Actividades Grupales' | 'Lecciones' | 'Refuerzo Pedagógico'

interface ColumnaInsumo {
  id: string
  categoria: CategoriaInsumo
  numero: number
  descripcion: string
}

interface DesgloseNotas {
  promFormativo10: number
  equiv70: number
  promSumativo10: number
  equiv30: number
  promFinal: number
  tieneSumativas: boolean
}

export default function RegistroCalificacionesPage() {
  const router = useRouter()
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [generandoExcel, setGenerandoExcel] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)

  const [docenteId, setDocenteId] = useState('')
  const [institucionId, setInstitucionId] = useState('')
  const [nombreInstitucion, setNombreInstitucion] = useState('')
  const [codigoAmie, setCodigoAmie] = useState('00H00000')
  const [logoUrl, setLogoUrl] = useState('')

  const [anioLectivoVigente, setAnioLectivoVigente] = useState('')
  const [anosCerrados, setAnosCerrados] = useState<string[]>([])
  const [misAsignaciones, setMisAsignaciones] = useState<any[]>([])
  const [materiasOficiales, setMateriasOficiales] = useState<any[]>([])

  const [subnivel, setSubnivel] = useState<'Básica Elemental' | 'Básica Media' | 'Básica Superior' | 'Bachillerato'>('Básica Media')
  const [jornadaActual, setJornadaActual] = useState('MATUTINA')
  const [grado, setGrado] = useState('')
  const [paralelo, setParalelo] = useState('')
  const [asignatura, setAsignatura] = useState('')
  const [trimestre, setTrimestre] = useState('Trimestre 1')

  const [columnasInsumos, setColumnasInsumos] = useState<ColumnaInsumo[]>([])
  const [mostrarModalNuevaColumna, setMostrarModalNuevaColumna] = useState(false)
  const [nuevaCat, setNuevaCat] = useState<CategoriaInsumo>('Deberes / Indiv.')
  const [nuevaDesc, setNuevaDesc] = useState('')

  const [estudiantes, setEstudiantes] = useState<any[]>([])
  const [notasMap, setNotasMap] = useState<{ [estudianteId: string]: { [insumoId: string]: number } }>({})
  const [sumativasMap, setSumativasMap] = useState<{ [estudianteId: string]: { proyecto_interdisciplinar: number; evaluacion_estructurada: number } }>({})
  const [nombresDocente, setNombresDocente] = useState('')

  useEffect(() => {
    async function init() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/')
          return
        }
        setDocenteId(user.id)
        
        const [{ data: doc }, { data: mats }] = await Promise.all([
          supabase.from('docentes').select('*, instituciones(*)').eq('id', user.id).maybeSingle(),
          supabase.from('asignaturas').select('*')
        ])

        setMateriasOficiales(mats || [])
        
        let anioActivo = ''
        let cerradosList: string[] = []

        if (doc) {
          setDocenteId(doc.id)
          setNombresDocente(`${doc.nombres || ''} ${doc.apellidos || ''}`.trim())
          setInstitucionId(doc.institucion_id || '')
          setNombreInstitucion(doc.instituciones?.nombre_institucion || 'Unidad Educativa')
          setCodigoAmie(doc.instituciones?.codigo_amie || '00H00000')
          setLogoUrl(doc.instituciones?.logo_url || '')

          const inst = doc.instituciones
          if (inst) {
            const periodosInst = inst.periodos_disponibles || []
            if (inst.anio_lectivo_activo && periodosInst.includes(inst.anio_lectivo_activo)) {
              anioActivo = inst.anio_lectivo_activo
            } else if (periodosInst.length > 0) {
              anioActivo = periodosInst[0]
            }

            setAnioLectivoVigente(anioActivo)
            if (inst.anos_cerrados) {
              cerradosList = inst.anos_cerrados
              setAnosCerrados(cerradosList)
            }
          }
        }

        if (anioActivo) {
          const { data: asignacionesData } = await supabase
            .from('docente_asignaciones')
            .select('*')
            .eq('docente_id', user.id)
            .eq('anio_lectivo', anioActivo)

          if (asignacionesData && asignacionesData.length > 0) {
            setMisAsignaciones(asignacionesData)
            setJornadaActual(asignacionesData[0].jornada || 'MATUTINA')
            setGrado(asignacionesData[0].grado_curso)
            setParalelo(asignacionesData[0].paralelo)
            setAsignatura(asignacionesData[0].asignatura)
            detectarSubnivel(asignacionesData[0].grado_curso)
          }
        }
      } catch (err) {
        console.error('Error al iniciar:', err)
      } finally {
        setCargando(false)
      }
    }
    init()
  }, [router])

  const materiasFiltradas = materiasOficiales
    .filter(m => !m.curso_nivel || m.curso_nivel.includes(grado.split(' ')[0]))
    .map(m => m.nombre)

  const detectarSubnivel = (gradoStr: string) => {
    if (['2do Grado EGB', '3ro Grado EGB', '4to Grado EGB'].includes(gradoStr)) {
      setSubnivel('Básica Elemental')
    } else if (['5to Grado EGB', '6to Grado EGB', '7mo Grado EGB'].includes(gradoStr)) {
      setSubnivel('Básica Media')
    } else if (['8vo EGB', '9no EGB', '10mo EGB'].includes(gradoStr)) {
      setSubnivel('Básica Superior')
    } else {
      setSubnivel('Bachillerato')
    }
  }

  const handleJornadaChange = (nuevaJornada: string) => {
    setJornadaActual(nuevaJornada)
    const asigJornada = misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === nuevaJornada)
    if (asigJornada.length > 0) {
      setGrado(asigJornada[0].grado_curso)
      detectarSubnivel(asigJornada[0].grado_curso)
      setParalelo(asigJornada[0].paralelo)
      setAsignatura(asigJornada[0].asignatura)
    }
  }

  const handleGradoChange = (nuevoGrado: string) => {
    setGrado(nuevoGrado)
    detectarSubnivel(nuevoGrado)
    const paralelosDeGrado = Array.from(new Set(misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaActual && a.grado_curso === nuevoGrado).map(a => a.paralelo)))
    if (paralelosDeGrado.length > 0) {
      setParalelo(paralelosDeGrado[0])
      const asigMatch = misAsignaciones.find(a => (a.jornada || 'MATUTINA') === jornadaActual && a.grado_curso === nuevoGrado && a.paralelo === paralelosDeGrado[0])
      if (asigMatch) setAsignatura(asigMatch.asignatura)
    }
  }

  useEffect(() => {
    async function cargarDatosCompletos() {
      if (!institucionId || !docenteId || !grado || !paralelo || !asignatura || !anioLectivoVigente) return

      try {
        const { data: estDataRaw } = await supabase
          .from('estudiantes')
          .select('*')
          .eq('institucion_id', institucionId)
          .eq('grado_curso', grado)
          .eq('paralelo', paralelo)
          .eq('estado', 'activo')
          .order('apellidos', { ascending: true })

        const estData = (estDataRaw || []).filter(e => {
          const jEst = e.jornada ? e.jornada.trim().toUpperCase() : 'MATUTINA'
          return jEst === jornadaActual.trim().toUpperCase()
        })

        setEstudiantes(estData)
        const idsEstudiantes = estData.map(e => e.id)

        const { data: insumosData } = await supabase
          .from('configuracion_insumos')
          .select('*')
          .eq('docente_id', docenteId)
          .eq('asignatura', asignatura.trim())
          .eq('trimestre', trimestre)
          .eq('grado_curso', grado)
          .eq('paralelo', paralelo)
          .eq('jornada', jornadaActual)
          .eq('anio_lectivo', anioLectivoVigente)
          .order('created_at', { ascending: true })

        const cols: ColumnaInsumo[] = (insumosData || []).map((item, idx) => ({
          id: item.id,
          categoria: item.categoria as CategoriaInsumo,
          numero: idx + 1,
          descripcion: item.descripcion
        }))
        setColumnasInsumos(cols)

        const insumosIds = cols.map(c => c.id)

        let detallesNotas: any[] = []
        if (insumosIds.length > 0 && idsEstudiantes.length > 0) {
          const { data: detData } = await supabase
            .from('calificaciones_detalle')
            .select('*')
            .in('configuracion_insumo_id', insumosIds)
            .in('estudiante_id', idsEstudiantes)

          detallesNotas = detData || []
        }

        let calResumen: any[] = []
        if (idsEstudiantes.length > 0) {
          const { data: resData } = await supabase
            .from('calificaciones')
            .select('*')
            .in('estudiante_id', idsEstudiantes)
            .eq('docente_id', docenteId)
            .eq('asignatura', asignatura.trim())
            .eq('trimestre', trimestre)
            .eq('anio_lectivo', anioLectivoVigente)

          calResumen = resData || []
        }

        const mapaNotas: { [estId: string]: { [insId: string]: number } } = {}
        const mapaSum: { [estId: string]: any } = {}

        estData.forEach(est => {
          mapaNotas[est.id] = {}
          cols.forEach(c => {
            const registroNota = detallesNotas.find(d => d.estudiante_id === est.id && d.configuracion_insumo_id === c.id)
            mapaNotas[est.id][c.id] = registroNota ? Number(registroNota.nota) : 0
          })

          const regSum = calResumen.find(r => r.estudiante_id === est.id)
          mapaSum[est.id] = {
            proyecto_interdisciplinar: regSum ? Number(regSum.proyecto_interdisciplinar || 0) : 0,
            evaluacion_estructurada: regSum ? Number(regSum.evaluacion_estructurada || 0) : 0
          }
        })

        setNotasMap(mapaNotas)
        setSumativasMap(mapaSum)

      } catch (err) {
        console.error('Error al cargar datos de calificaciones:', err)
      }
    }

    cargarDatosCompletos()
  }, [institucionId, docenteId, grado, paralelo, asignatura, trimestre, jornadaActual, anioLectivoVigente])

  const esAnioCerrado = anosCerrados.includes(anioLectivoVigente)

  const handleNotaDetalleChange = (estudianteId: string, insumoId: string, valor: string) => {
    if (esAnioCerrado) return
    const num = Math.min(10, Math.max(0, parseFloat(valor) || 0))
    setNotasMap(prev => ({
      ...prev,
      [estudianteId]: {
        ...(prev[estudianteId] || {}),
        [insumoId]: num
      }
    }))
  }

  const handleNotaSumativaChange = (estudianteId: string, campo: 'proyecto_interdisciplinar' | 'evaluacion_estructurada', valor: string) => {
    if (esAnioCerrado) return
    const num = Math.min(10, Math.max(0, parseFloat(valor) || 0))
    setSumativasMap(prev => ({
      ...prev,
      [estudianteId]: {
        ...(prev[estudianteId] || { proyecto_interdisciplinar: 0, evaluacion_estructurada: 0 }),
        [campo]: num
      }
    }))
  }

  const handleAgregarColumna = async () => {
    if (esAnioCerrado) {
      alert('Este año lectivo está cerrado.')
      return
    }
    if (!nuevaDesc.trim()) return

    const nuevoId = `ins_${Date.now()}`
    const insumosMismaCat = columnasInsumos.filter(c => c.categoria === nuevaCat)
    const nuevoNumero = insumosMismaCat.length + 1

    const nuevaCol: ColumnaInsumo = {
      id: nuevoId,
      categoria: nuevaCat,
      numero: nuevoNumero,
      descripcion: nuevaDesc.trim()
    }

    try {
      const { error } = await supabase.from('configuracion_insumos').insert({
        id: nuevoId,
        docente_id: docenteId,
        institucion_id: institucionId,
        asignatura: asignatura.trim(),
        trimestre,
        grado_curso: grado,
        paralelo,
        jornada: jornadaActual,
        categoria: nuevaCat,
        numero: nuevoNumero,
        descripcion: nuevaDesc.trim(),
        anio_lectivo: anioLectivoVigente
      })

      if (error) throw error

      setColumnasInsumos(prev => [...prev, nuevaCol])
      setNuevaDesc('')
      setMostrarModalNuevaColumna(false)
    } catch (err: any) {
      alert('Error al crear insumo: ' + err.message)
    }
  }

  const handleEliminarColumna = async (insumoId: string) => {
    if (esAnioCerrado) {
      alert('Periodo cerrado.')
      return
    }
    if (!confirm('¿Eliminar este insumo y todas las notas asociadas a él?')) return

    try {
      const { error } = await supabase.from('configuracion_insumos').delete().eq('id', insumoId)
      if (error) throw error

      setColumnasInsumos(prev => prev.filter(c => c.id !== insumoId))
      
      setNotasMap(prev => {
        const copia = { ...prev }
        Object.keys(copia).forEach(estId => {
          if (copia[estId]) delete copia[estId][insumoId]
        })
        return copia
      })
    } catch (err: any) {
      alert('Error al eliminar: ' + err.message)
    }
  }

  const ordenCategorias: CategoriaInsumo[] = ['Deberes / Indiv.', 'Tareas en Clase', 'Actividades Grupales', 'Lecciones', 'Refuerzo Pedagógico']

  const columnasOrdenadas = [...columnasInsumos].sort((a, b) => {
    const idxA = ordenCategorias.indexOf(a.categoria)
    const idxB = ordenCategorias.indexOf(b.categoria)
    if (idxA !== idxB) return idxA - idxB
    return a.numero - b.numero
  })

  const gruposHeader = ordenCategorias.map(cat => {
    const cols = columnasOrdenadas.filter(c => c.categoria === cat)
    return {
      categoria: cat,
      count: cols.length,
      cols
    }
  }).filter(g => g.count > 0)

  // =========================================================================
  // DESGLOSE COMPLETO DE CALIFICACIONES:
  // - promFormativo10: Promedio puro sobre 10.00 de los insumos formativos
  // - equiv70: Equivalente ponderado al 70% (sobre 7.00 pts)
  // - promSumativo10: Promedio puro sobre 10.00 de aportes sumativos
  // - equiv30: Equivalente ponderado al 30% (sobre 3.00 pts)
  // - promFinal: Suma de equiv70 + equiv30 (o promedio simple en Básica Elemental)
  // =========================================================================
  const calcularDesgloseNotas = (estId: string): DesgloseNotas => {
    const notasIns = notasMap[estId] || {}
    const sum = sumativasMap[estId] || { proyecto_interdisciplinar: 0, evaluacion_estructurada: 0 }

    const tieneAlgunaNotaInsumos = columnasInsumos.some(col => (notasIns[col.id] || 0) > 0)
    const tieneAlgunaNotaSumativa = (sum.proyecto_interdisciplinar > 0) || (sum.evaluacion_estructurada > 0)

    if (!tieneAlgunaNotaInsumos && !tieneAlgunaNotaSumativa) {
      return {
        promFormativo10: 0,
        equiv70: 0,
        promSumativo10: 0,
        equiv30: 0,
        promFinal: 0,
        tieneSumativas: false,
      }
    }

    const valoresInsumos: number[] = columnasInsumos.map(col => Number(notasIns[col.id] || 0))
    const promFormativoRaw = valoresInsumos.length > 0
      ? valoresInsumos.reduce((a, b) => a + b, 0) / valoresInsumos.length
      : 0

    const notasSumativasReales: number[] = []
    if (Number(sum.proyecto_interdisciplinar || 0) > 0) {
      notasSumativasReales.push(Number(sum.proyecto_interdisciplinar))
    }
    if (Number(sum.evaluacion_estructurada || 0) > 0) {
      notasSumativasReales.push(Number(sum.evaluacion_estructurada))
    }

    const promSumativoRaw = notasSumativasReales.length > 0
      ? notasSumativasReales.reduce((a, b) => a + b, 0) / notasSumativasReales.length
      : 0

    const promFormativo10 = parseFloat(promFormativoRaw.toFixed(2))
    const equiv70 = parseFloat((promFormativoRaw * 0.70).toFixed(2))
    const promSumativo10 = parseFloat(promSumativoRaw.toFixed(2))
    const equiv30 = parseFloat((promSumativoRaw * 0.30).toFixed(2))

    if (subnivel === 'Básica Elemental') {
      const todas = [...valoresInsumos, ...notasSumativasReales]
      const suma = todas.reduce((a, b) => a + b, 0)
      const promSimple = todas.length > 0 ? parseFloat((suma / todas.length).toFixed(2)) : 0
      return {
        promFormativo10,
        equiv70,
        promSumativo10,
        equiv30,
        promFinal: promSimple,
        tieneSumativas: notasSumativasReales.length > 0,
      }
    }

    const promFinal = notasSumativasReales.length === 0
      ? equiv70
      : parseFloat((equiv70 + equiv30).toFixed(2))

    return {
      promFormativo10,
      equiv70,
      promSumativo10,
      equiv30,
      promFinal,
      tieneSumativas: notasSumativasReales.length > 0,
    }
  }

  const calcularNotaFinal = (estId: string) => {
    return calcularDesgloseNotas(estId).promFinal
  }

  const obtenerEscalaCualitativa = (prom: number, tieneSumativas: boolean) => {
    if (!tieneSumativas && subnivel !== 'Básica Elemental') {
      if (prom >= 6.30) return { label: 'DAR (70%)', color: 'bg-emerald-100 text-emerald-800 border border-emerald-200' }
      if (prom >= 4.90) return { label: 'AAR (70%)', color: 'bg-blue-100 text-blue-800 border border-blue-200' }
      if (prom >= 2.80) return { label: 'PA (70%)', color: 'bg-amber-100 text-amber-800 border border-amber-200' }
      return { label: 'NA (70%)', color: 'bg-rose-100 text-rose-800 border border-rose-200' }
    }

    if (prom >= 9.00) return { label: 'DAR', color: 'bg-emerald-100 text-emerald-800 border border-emerald-200' }
    if (prom >= 7.00) return { label: 'AAR', color: 'bg-blue-100 text-blue-800 border border-blue-200' }
    if (prom >= 4.01) return { label: 'PA', color: 'bg-amber-100 text-amber-800 border border-amber-200' }
    return { label: 'NA', color: 'bg-rose-100 text-rose-800 border border-rose-200' }
  }

  // Cálculo del promedio general de todos los estudiantes con calificación
  const calcularPromedioGeneralCurso = () => {
    if (estudiantes.length === 0) return { promedioGeneral: 0, tieneSumativasGlobal: false }
    const desgloses = estudiantes.map(e => calcularDesgloseNotas(e.id)).filter(d => d.promFinal > 0)
    if (desgloses.length === 0) return { promedioGeneral: 0, tieneSumativasGlobal: false }
    const suma = desgloses.reduce((acc, d) => acc + d.promFinal, 0)
    const promedioGeneral = parseFloat((suma / desgloses.length).toFixed(2))
    const tieneSumativasGlobal = desgloses.some(d => d.tieneSumativas)
    return { promedioGeneral, tieneSumativasGlobal }
  }

  const { promedioGeneral: promedioGeneralCurso, tieneSumativasGlobal } = calcularPromedioGeneralCurso()
  const escalaGeneralCurso = obtenerEscalaCualitativa(promedioGeneralCurso, tieneSumativasGlobal)

  const getHeaderColor = (cat: CategoriaInsumo) => {
    switch (cat) {
      case 'Deberes / Indiv.': return 'bg-[#4b4c99] text-white'
      case 'Tareas en Clase': return 'bg-indigo-700 text-white'
      case 'Actividades Grupales': return 'bg-[#45b3a5] text-slate-950'
      case 'Lecciones': return 'bg-teal-700 text-white'
      case 'Refuerzo Pedagógico': return 'bg-amber-600 text-white'
      default: return 'bg-slate-800 text-white'
    }
  }

  const handleGuardarCalificaciones = async () => {
    if (esAnioCerrado) {
      alert('Periodo cerrado.')
      return
    }
    setGuardando(true)
    setMensaje(null)

    try {
      const payloadDetalles: any[] = []
      estudiantes.forEach(est => {
        columnasInsumos.forEach(col => {
          const notaVal = notasMap[est.id]?.[col.id] || 0
          payloadDetalles.push({
            configuracion_insumo_id: col.id,
            estudiante_id: est.id,
            docente_id: docenteId,
            nota: notaVal,
            updated_at: new Date().toISOString()
          })
        })
      })

      if (payloadDetalles.length > 0) {
        const { error: errDetalles } = await supabase
          .from('calificaciones_detalle')
          .upsert(payloadDetalles, { onConflict: 'configuracion_insumo_id, estudiante_id' })

        if (errDetalles) throw errDetalles
      }

      const payloadResumen = estudiantes.map(est => {
        const sum = sumativasMap[est.id] || { proyecto_interdisciplinar: 0, evaluacion_estructurada: 0 }
        const desglose = calcularDesgloseNotas(est.id)
        const cuali = obtenerEscalaCualitativa(desglose.promFinal, desglose.tieneSumativas).label

        const ins1 = columnasInsumos[0] ? (notasMap[est.id]?.[columnasInsumos[0].id] || 0) : 0
        const ins2 = columnasInsumos[1] ? (notasMap[est.id]?.[columnasInsumos[1].id] || 0) : 0
        const ins3 = columnasInsumos[2] ? (notasMap[est.id]?.[columnasInsumos[2].id] || 0) : 0
        const ins4 = columnasInsumos[3] ? (notasMap[est.id]?.[columnasInsumos[3].id] || 0) : 0

        return {
          estudiante_id: est.id,
          docente_id: docenteId,
          institucion_id: institucionId,
          asignatura: asignatura.trim(),
          trimestre,
          paralelo,
          insumo_1: ins1,
          insumo_2: ins2,
          insumo_3: ins3,
          insumo_4: ins4,
          refuerzo_pedagogico: 0,
          proyecto_interdisciplinar: sum.proyecto_interdisciplinar,
          evaluacion_estructurada: sum.evaluacion_estructurada,
          promedio_parcial: desglose.promFinal,
          cualitativa: cuali,
          anio_lectivo: anioLectivoVigente,
          updated_at: new Date().toISOString()
        }
      })

      const { error: errResumen } = await supabase
        .from('calificaciones')
        .upsert(payloadResumen, {
          onConflict: 'estudiante_id, asignatura, trimestre, docente_id, anio_lectivo'
        })

      if (errResumen) throw errResumen

      setMensaje({ tipo: 'exito', texto: 'Todas las calificaciones se guardaron correctamente.' })
    } catch (err: any) {
      setMensaje({ tipo: 'error', texto: 'Error al guardar: ' + err.message })
    } finally {
      setGuardando(false)
    }
  }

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

  const generarPdfCalificaciones = async () => {
    if (estudiantes.length === 0) {
      alert('No hay estudiantes para generar el reporte.')
      return
    }

    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('l', 'mm', 'a4')
      const pageWidth = doc.internal.pageSize.getWidth()

      let logoBase64 = null
      if (logoUrl) {
        logoBase64 = await convertirLogoABase64(logoUrl)
      }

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
      doc.text('REPORTE DE CALIFICACIONES', pageWidth - 22, 22, { align: 'center' })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text(`REGISTRO DE EVALUACIÓN - ${trimestre.toUpperCase()}`, pageWidth / 2, 41, { align: 'center' })

      autoTable(doc, {
        startY: 45,
        theme: 'grid',
        headStyles: { fillColor: [75, 76, 153], fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        body: [
          [`Docente: ${nombresDocente}`, `Asignatura: ${asignatura}`],
          [`Grado / Curso: ${grado}`, `Paralelo: ${paralelo} (${jornadaActual})`],
          [`Subnivel: ${subnivel}`, `Periodo: ${trimestre}`]
        ]
      })

      const headersTabla = [
        '#',
        'Apellidos y Nombres',
        ...columnasOrdenadas.map(c => `${c.descripcion.substring(0, 12)} (${c.categoria === 'Refuerzo Pedagógico' ? 'Ref.' : c.categoria.substring(0, 4)})`),
        'Prom. Form (/10)',
        'Equiv. 70%',
        'Proy. Inter.',
        'Ev. Estruct.',
        'Prom. Sum (/10)',
        'Equiv. 30%',
        'Prom. Final',
        'Escala'
      ]

      const filasTabla = estudiantes.map((est, index) => {
        const sum = sumativasMap[est.id] || { proyecto_interdisciplinar: 0, evaluacion_estructurada: 0 }
        const d = calcularDesgloseNotas(est.id)
        const cuali = obtenerEscalaCualitativa(d.promFinal, d.tieneSumativas)

        const filaValores: any = [
          index + 1,
          `${est.apellidos} ${est.nombres}`
        ]

        columnasOrdenadas.forEach(col => {
          const val = notasMap[est.id]?.[col.id] || 0
          filaValores.push(val > 0 ? val.toFixed(2) : '0.00')
        })

        filaValores.push(d.promFormativo10.toFixed(2))
        filaValores.push(subnivel !== 'Básica Elemental' ? d.equiv70.toFixed(2) : '-')
        filaValores.push(sum.proyecto_interdisciplinar > 0 ? sum.proyecto_interdisciplinar.toFixed(2) : '-')
        filaValores.push(sum.evaluacion_estructurada > 0 ? sum.evaluacion_estructurada.toFixed(2) : '-')
        filaValores.push(d.tieneSumativas ? d.promSumativo10.toFixed(2) : '-')
        filaValores.push(subnivel !== 'Básica Elemental' && d.tieneSumativas ? d.equiv30.toFixed(2) : '-')
        filaValores.push(d.promFinal.toFixed(2))
        filaValores.push(cuali.label)

        return filaValores
      })

      // Fila resumen de Promedio General en PDF
      const filaResumenPdf: any[] = [
        {
          content: 'PROMEDIO GENERAL DEL CURSO',
          colSpan: 2 + columnasOrdenadas.length + 6,
          styles: { halign: 'right' as const, fontStyle: 'bold' as const, fillColor: [238, 242, 255] }
        },
        {
          content: promedioGeneralCurso.toFixed(2),
          styles: { halign: 'center' as const, fontStyle: 'bold' as const, fillColor: [238, 242, 255], textColor: [75, 76, 153] }
        },
        {
          content: promedioGeneralCurso > 0 ? escalaGeneralCurso.label : '-',
          styles: { halign: 'center' as const, fontStyle: 'bold' as const, fillColor: [238, 242, 255] }
        }
      ]
      filasTabla.push(filaResumenPdf)

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 4,
        theme: 'grid',
        head: [headersTabla],
        body: filasTabla,
        headStyles: { fillColor: [75, 76, 153], fontSize: 6.5, halign: 'center' },
        bodyStyles: { fontSize: 6.5 },
        columnStyles: {
          0: { cellWidth: 7, halign: 'center' },
          1: { cellWidth: 48 }
        }
      })

      const finalY = (doc as any).lastAutoTable.finalY + 20
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.line(pageWidth / 2 - 40, finalY, pageWidth / 2 + 40, finalY)
      doc.text(nombresDocente, pageWidth / 2, finalY + 4, { align: 'center' })
      doc.setFont('helvetica', 'normal')
      doc.text('DOCENTE RESPONSABLE', pageWidth / 2, finalY + 8, { align: 'center' })

      doc.save(`Calificaciones_${asignatura}_${grado}_${paralelo}_${trimestre}.pdf`)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar PDF: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  // =========================================================================
  // EXPORTAR INFORME DE CALIFICACIONES EN FORMATO EXCEL CON LOGO Y DISEÑO
  // =========================================================================
  const generarExcelCalificaciones = async () => {
    if (estudiantes.length === 0) {
      alert('No hay estudiantes para generar el reporte en Excel.')
      return
    }

    setGenerandoExcel(true)
    try {
      const ExcelJS = (await import('exceljs')).default
      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'Educamet SGA'
      workbook.created = new Date()

      const nombreHoja = trimestre.replace(/[^a-zA-Z0-9 ]/g, '').substring(0, 31) || 'Calificaciones'
      const ws = workbook.addWorksheet(nombreHoja, {
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
      })

      const numColsInsumos = columnasOrdenadas.length
      // #, Estudiante, Insumos..., PromForm10, Equiv70, Proy, Eval, PromSum10, Equiv30, PromFinal, Escala
      const totalCols = 2 + numColsInsumos + 8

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

      ws.getCell(3, 3).value = `REGISTRO DE EVALUACIÓN Y CALIFICACIONES — ${trimestre.toUpperCase()}`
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

      // 2. FICHA INFORMATIVA DEL DOCENTE Y CURSO (Filas 5 a 7)
      const colMitad = Math.max(3, Math.ceil(totalCols / 2))
      const datosFicha = [
        { label1: 'DOCENTE:', val1: nombresDocente || 'Docente', label2: 'ASIGNATURA:', val2: asignatura },
        { label1: 'GRADO / CURSO:', val1: grado, label2: 'PARALELO / JORNADA:', val2: `${paralelo} (${jornadaActual})` },
        { label1: 'SUBNIVEL:', val1: subnivel, label2: 'PERIODO:', val2: trimestre }
      ]

      datosFicha.forEach((item, i) => {
        const rowNum = 5 + i
        ws.getRow(rowNum).height = 20

        ws.getCell(rowNum, 1).value = item.label1
        ws.getCell(rowNum, 1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF4B4C99' } }
        ws.getCell(rowNum, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }

        if (colMitad > 2) {
          ws.mergeCells(rowNum, 2, rowNum, colMitad)
        }
        ws.getCell(rowNum, 2).value = item.val1
        ws.getCell(rowNum, 2).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } }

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

      // 3. ENCABEZADOS DE LA TABLA DE CALIFICACIONES (Filas 9 y 10)
      const rowCat = 9
      const rowSub = 10
      ws.getRow(rowCat).height = 24
      ws.getRow(rowSub).height = 34

      ws.mergeCells(rowCat, 1, rowSub, 1)
      ws.getCell(rowCat, 1).value = '#'

      ws.mergeCells(rowCat, 2, rowSub, 2)
      ws.getCell(rowCat, 2).value = 'APELLIDOS Y NOMBRES'

      const colorCategoriaExcel = (cat: CategoriaInsumo) => {
        switch (cat) {
          case 'Deberes / Indiv.': return 'FF4B4C99'
          case 'Tareas en Clase': return 'FF4338CA'
          case 'Actividades Grupales': return 'FF2E857A'
          case 'Lecciones': return 'FF0F766E'
          case 'Refuerzo Pedagógico': return 'FFD97706'
          default: return 'FF334155'
        }
      }

      let colCursor = 3
      gruposHeader.forEach((grupo) => {
        const startCol = colCursor
        const endCol = colCursor + grupo.count - 1
        if (endCol > startCol) {
          ws.mergeCells(rowCat, startCol, rowCat, endCol)
        }
        const cellCat = ws.getCell(rowCat, startCol)
        cellCat.value = grupo.categoria.toUpperCase()
        const bgHex = colorCategoriaExcel(grupo.categoria)

        for (let c = startCol; c <= endCol; c++) {
          const cell = ws.getCell(rowCat, c)
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } }
          cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
          cell.border = bordeDelgado
        }
        colCursor = endCol + 1
      })

      // Bloque Resumen Formativo (Prom /10 y Equiv 70%)
      const colPromForm10 = colCursor
      const colEquiv70 = colCursor + 1
      ws.mergeCells(rowCat, colPromForm10, rowCat, colEquiv70)
      ws.getCell(rowCat, colPromForm10).value = 'RESUMEN FORMATIVO (70%)'
      for (let c = colPromForm10; c <= colEquiv70; c++) {
        const cell = ws.getCell(rowCat, c)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E857A' } }
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
        cell.border = bordeDelgado
      }

      // Bloque Aportes Sumativos (Proy, Eval, Prom Sum /10, Equiv 30%)
      const colProy = colCursor + 2
      const colEval = colCursor + 3
      const colPromSum10 = colCursor + 4
      const colEquiv30 = colCursor + 5
      ws.mergeCells(rowCat, colProy, rowCat, colEquiv30)
      ws.getCell(rowCat, colProy).value = subnivel !== 'Básica Elemental' ? 'APORTES SUMATIVOS (30%)' : 'APORTES SUMATIVOS'
      for (let c = colProy; c <= colEquiv30; c++) {
        const cell = ws.getCell(rowCat, c)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF313270' } }
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
        cell.border = bordeDelgado
      }

      // Promedio Final y Escala
      const colProm = colCursor + 6
      const colEscala = colCursor + 7
      ws.mergeCells(rowCat, colProm, rowSub, colProm)
      ws.getCell(rowCat, colProm).value = 'PROM.\nFINAL'

      ws.mergeCells(rowCat, colEscala, rowSub, colEscala)
      ws.getCell(rowCat, colEscala).value = 'ESCALA'

      // Sub-encabezados (Fila 10)
      columnasOrdenadas.forEach((col, i) => {
        const cIdx = 3 + i
        const cell = ws.getCell(rowSub, cIdx)
        cell.value = `${col.descripcion}\n(#${col.numero})`
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
        cell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF1E293B' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = bordeDelgado
      })

      ws.getCell(rowSub, colPromForm10).value = 'Prom. Form.\n(Sobre 10)'
      ws.getCell(rowSub, colEquiv70).value = 'Equiv. 70%\n(Sobre 7.00)'
      ;[colPromForm10, colEquiv70].forEach((cIdx) => {
        const cell = ws.getCell(rowSub, cIdx)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } }
        cell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF115E59' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = bordeDelgado
      })

      ws.getCell(rowSub, colProy).value = 'Proyecto\nInterdisciplinar'
      ws.getCell(rowSub, colEval).value = 'Evaluación\nBase Estructurada'
      ws.getCell(rowSub, colPromSum10).value = 'Prom. Sum.\n(Sobre 10)'
      ws.getCell(rowSub, colEquiv30).value = 'Equiv. 30%\n(Sobre 3.00)'

      ;[colProy, colEval, colPromSum10, colEquiv30].forEach((cIdx) => {
        const cell = ws.getCell(rowSub, cIdx)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } }
        cell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF1E1B4B' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = bordeDelgado
      })

      ;[1, 2, colProm, colEscala].forEach((cIdx) => {
        const cell = ws.getCell(rowCat, cIdx)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        ws.getCell(rowCat, cIdx).border = bordeDelgado
        ws.getCell(rowSub, cIdx).border = bordeDelgado
      })

      // 4. FILAS DE ESTUDIANTES (Desde Fila 11)
      estudiantes.forEach((est, index) => {
        const rowNum = 11 + index
        const row = ws.getRow(rowNum)
        row.height = 20
        const esPar = index % 2 === 1
        const bgFila = esPar ? 'FFF8FAFC' : 'FFFFFFFF'

        const sum = sumativasMap[est.id] || { proyecto_interdisciplinar: 0, evaluacion_estructurada: 0 }
        const d = calcularDesgloseNotas(est.id)
        const cuali = obtenerEscalaCualitativa(d.promFinal, d.tieneSumativas)

        row.getCell(1).value = index + 1
        row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
        row.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF64748B' } }

        row.getCell(2).value = `${est.apellidos} ${est.nombres}`
        row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
        row.getCell(2).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } }

        columnasOrdenadas.forEach((col, i) => {
          const val = Number(notasMap[est.id]?.[col.id] || 0)
          const cell = row.getCell(3 + i)
          cell.value = Number(val.toFixed(2))
          cell.numFmt = '0.00'
          cell.alignment = { vertical: 'middle', horizontal: 'center' }
          cell.font = { name: 'Calibri', size: 9.5, color: { argb: val > 0 ? 'FF0F172A' : 'FF94A3B8' } }
        })

        // Promedio Formativo sobre 10 y Equivalente 70%
        const cellForm10 = row.getCell(colPromForm10)
        cellForm10.value = Number(d.promFormativo10.toFixed(2))
        cellForm10.numFmt = '0.00'
        cellForm10.alignment = { vertical: 'middle', horizontal: 'center' }
        cellForm10.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF115E59' } }

        const cellEq70 = row.getCell(colEquiv70)
        cellEq70.value = subnivel !== 'Básica Elemental' ? Number(d.equiv70.toFixed(2)) : 0
        cellEq70.numFmt = '0.00'
        cellEq70.alignment = { vertical: 'middle', horizontal: 'center' }
        cellEq70.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F766E' } }

        // Sumativas, Promedio Sumativo sobre 10 y Equivalente 30%
        const cellProy = row.getCell(colProy)
        cellProy.value = sum.proyecto_interdisciplinar > 0 ? Number(sum.proyecto_interdisciplinar.toFixed(2)) : 0
        cellProy.numFmt = '0.00'
        cellProy.alignment = { vertical: 'middle', horizontal: 'center' }
        cellProy.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF1E1B4B' } }

        const cellEval = row.getCell(colEval)
        cellEval.value = sum.evaluacion_estructurada > 0 ? Number(sum.evaluacion_estructurada.toFixed(2)) : 0
        cellEval.numFmt = '0.00'
        cellEval.alignment = { vertical: 'middle', horizontal: 'center' }
        cellEval.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF1E1B4B' } }

        const cellSum10 = row.getCell(colPromSum10)
        cellSum10.value = d.tieneSumativas ? Number(d.promSumativo10.toFixed(2)) : 0
        cellSum10.numFmt = '0.00'
        cellSum10.alignment = { vertical: 'middle', horizontal: 'center' }
        cellSum10.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E1B4B' } }

        const cellEq30 = row.getCell(colEquiv30)
        cellEq30.value = subnivel !== 'Básica Elemental' && d.tieneSumativas ? Number(d.equiv30.toFixed(2)) : 0
        cellEq30.numFmt = '0.00'
        cellEq30.alignment = { vertical: 'middle', horizontal: 'center' }
        cellEq30.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF313270' } }

        const cellProm = row.getCell(colProm)
        cellProm.value = Number(d.promFinal.toFixed(2))
        cellProm.numFmt = '0.00'
        cellProm.alignment = { vertical: 'middle', horizontal: 'center' }
        cellProm.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } }

        const cellEscala = row.getCell(colEscala)
        cellEscala.value = cuali.label
        cellEscala.alignment = { vertical: 'middle', horizontal: 'center' }

        let bgEscala = 'FFF1F5F9'
        let fgEscala = 'FF334155'
        if (cuali.label.startsWith('DAR')) { bgEscala = 'FFD1FAE5'; fgEscala = 'FF065F46' }
        else if (cuali.label.startsWith('AAR')) { bgEscala = 'FFDBEAFE'; fgEscala = 'FF1E40AF' }
        else if (cuali.label.startsWith('PA')) { bgEscala = 'FFFEF3C7'; fgEscala = 'FF92400E' }
        else if (cuali.label.startsWith('NA')) { bgEscala = 'FFFFE4E6'; fgEscala = 'FF9F1239' }

        for (let c = 1; c <= totalCols; c++) {
          const cell = row.getCell(c)
          cell.border = bordeDelgado
          if (c === colEscala) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgEscala } }
            cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: fgEscala } }
          } else if (c === colPromForm10 || c === colEquiv70) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDFA' } }
          } else if (c === colPromSum10 || c === colEquiv30) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }
          } else if (c === colProm) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
          } else {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgFila } }
          }
        }
      })

      // 4.5 FILA DE PROMEDIO GENERAL DEL CURSO EN EXCEL
      const filaPromGen = 11 + estudiantes.length
      const rowPromGen = ws.getRow(filaPromGen)
      rowPromGen.height = 22
      ws.mergeCells(filaPromGen, 1, filaPromGen, colProm - 1)
      ws.getCell(filaPromGen, 1).value = 'PROMEDIO GENERAL DEL CURSO'
      ws.getCell(filaPromGen, 1).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
      ws.getCell(filaPromGen, 1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF313270' } }

      const cellPromGenVal = rowPromGen.getCell(colProm)
      cellPromGenVal.value = Number(promedioGeneralCurso.toFixed(2))
      cellPromGenVal.numFmt = '0.00'
      cellPromGenVal.alignment = { vertical: 'middle', horizontal: 'center' }
      cellPromGenVal.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF4B4C99' } }

      const cellPromGenEsc = rowPromGen.getCell(colEscala)
      cellPromGenEsc.value = promedioGeneralCurso > 0 ? escalaGeneralCurso.label : '-'
      cellPromGenEsc.alignment = { vertical: 'middle', horizontal: 'center' }
      cellPromGenEsc.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF313270' } }

      for (let c = 1; c <= totalCols; c++) {
        const cell = rowPromGen.getCell(c)
        cell.border = bordeDelgado
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }
      }

      // 5. BLOQUE DE FIRMA DEL DOCENTE AL PIE
      const filaFirma = 14 + estudiantes.length
      ws.mergeCells(filaFirma, 2, filaFirma, 4)
      ws.getCell(filaFirma, 2).value = '________________________________________'
      ws.getCell(filaFirma, 2).alignment = { horizontal: 'center' }

      ws.mergeCells(filaFirma + 1, 2, filaFirma + 1, 4)
      ws.getCell(filaFirma + 1, 2).value = (nombresDocente || 'DOCENTE RESPONSABLE').toUpperCase()
      ws.getCell(filaFirma + 1, 2).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } }
      ws.getCell(filaFirma + 1, 2).alignment = { horizontal: 'center' }

      ws.mergeCells(filaFirma + 2, 2, filaFirma + 2, 4)
      ws.getCell(filaFirma + 2, 2).value = 'DOCENTE RESPONSABLE'
      ws.getCell(filaFirma + 2, 2).font = { name: 'Calibri', size: 8.5, color: { argb: 'FF64748B' } }
      ws.getCell(filaFirma + 2, 2).alignment = { horizontal: 'center' }

      // Anchos de columna
      ws.getColumn(1).width = 6
      ws.getColumn(2).width = 36
      for (let i = 0; i < numColsInsumos; i++) {
        ws.getColumn(3 + i).width = 16
      }
      ws.getColumn(colPromForm10).width = 15
      ws.getColumn(colEquiv70).width = 15
      ws.getColumn(colProy).width = 17
      ws.getColumn(colEval).width = 19
      ws.getColumn(colPromSum10).width = 15
      ws.getColumn(colEquiv30).width = 15
      ws.getColumn(colProm).width = 14
      ws.getColumn(colEscala).width = 15

      // Descargar archivo .xlsx
      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Calificaciones_${asignatura}_${grado}_${paralelo}_${trimestre}.xlsx`.replace(/\s+/g, '_')
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar Excel: ' + e.message)
    } finally {
      setGenerandoExcel(false)
    }
  }

  const jornadasDisponibles = Array.from(new Set(misAsignaciones.map(a => a.jornada || 'MATUTINA')))
  const gradosUnicos = Array.from(new Set(misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaActual).map(a => a.grado_curso)))
  const paralelosDisponibles = Array.from(new Set(misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaActual && a.grado_curso === grado).map(a => a.paralelo)))
  
  const asignaturasDisponibles = materiasFiltradas.length > 0 
    ? materiasFiltradas 
    : Array.from(new Set(misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaActual && a.grado_curso === grado && a.paralelo === paralelo).map(a => a.asignatura)))

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Calificaciones...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12 selection:bg-[#4b4c99]/20 selection:text-[#4b4c99] font-sans">

      {/* ENCABEZADO */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span 
            style={{ color: '#4b4c99', backgroundColor: 'rgba(75, 76, 153, 0.08)', borderColor: 'rgba(75, 76, 153, 0.2)' }}
            className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border shadow-2xs inline-block"
          >
            Año Lectivo Vigente: {anioLectivoVigente || 'Sin año activo'} ({trimestre})
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
            Registro de Calificaciones
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            {nombreInstitucion} • Ordenamiento por categorías de insumos (70% Formativo / 30% Sumativo)
          </p>
        </div>

        <div className="flex gap-2.5 flex-wrap items-center">
          <button
            onClick={() => router.push('/docente/calificaciones/consolidado')}
            className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs transition cursor-pointer"
          >
            Consolidado
          </button>

          <button
            onClick={generarExcelCalificaciones}
            disabled={generandoExcel || estudiantes.length === 0}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {generandoExcel ? 'Generando Excel...' : 'Exportar Excel'}
          </button>
          
          <button
            onClick={generarPdfCalificaciones}
            disabled={generandoPdf || estudiantes.length === 0}
            style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
            className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            {generandoPdf ? 'Generando PDF...' : 'Imprimir / PDF'}
          </button>

          {!esAnioCerrado && anioLectivoVigente && (
            <button
              onClick={() => setMostrarModalNuevaColumna(true)}
              style={{ backgroundColor: '#f6c358', color: '#594107' }}
              className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
              </svg>
              Nuevo Insumo
            </button>
          )}

          {!esAnioCerrado && anioLectivoVigente && (
            <button
              onClick={handleGuardarCalificaciones}
              disabled={guardando || estudiantes.length === 0}
              style={{ backgroundColor: '#4b4c99' }}
              className="px-5 py-2.5 text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {guardando ? 'Guardando...' : 'Guardar Calificaciones'}
            </button>
          )}
        </div>
      </div>

      {mensaje && (
        <div className={`p-4 rounded-2xl text-xs font-bold border shadow-2xs ${
          mensaje.tipo === 'exito' ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'
        }`}>
          {mensaje.texto}
        </div>
      )}

      {/* FILTROS */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3.5">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Jornada</label>
          <select
            value={jornadaActual}
            onChange={(e) => handleJornadaChange(e.target.value)}
            disabled={jornadasDisponibles.length <= 1}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none disabled:bg-slate-100 disabled:cursor-not-allowed shadow-2xs"
          >
            {jornadasDisponibles.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Subnivel</label>
          <input
            type="text"
            disabled
            value={subnivel}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-slate-50 outline-none cursor-not-allowed shadow-2xs"
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Año / Grado</label>
          <select
            value={grado}
            onChange={(e) => handleGradoChange(e.target.value)}
            disabled={gradosUnicos.length <= 1}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none disabled:bg-slate-100 disabled:cursor-not-allowed shadow-2xs"
          >
            {gradosUnicos.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Paralelo</label>
          <select
            value={paralelo}
            onChange={(e) => setParalelo(e.target.value)}
            disabled={paralelosDisponibles.length <= 1}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none disabled:bg-slate-100 disabled:cursor-not-allowed shadow-2xs"
          >
            {paralelosDisponibles.map((p) => <option key={p} value={p}>Paralelo {p}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Asignatura</label>
          <select
            value={asignatura}
            onChange={(e) => setAsignatura(e.target.value)}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none shadow-2xs"
          >
            {asignaturasDisponibles.map((asig) => <option key={asig} value={asig}>{asig}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-[#4b4c99] uppercase mb-1.5">Trimestre</label>
          <select
            value={trimestre}
            onChange={(e) => setTrimestre(e.target.value)}
            style={{ color: '#4b4c99', backgroundColor: 'rgba(75, 76, 153, 0.05)', borderColor: 'rgba(75, 76, 153, 0.3)' }}
            className="w-full p-2.5 border-2 rounded-xl text-xs font-bold outline-none shadow-2xs"
          >
            <option value="Trimestre 1">Trimestre 1</option>
            <option value="Trimestre 2">Trimestre 2</option>
            <option value="Trimestre 3">Trimestre 3</option>
          </select>
        </div>
      </div>

      {/* TABLA PRINCIPAL DE NOTAS ORGANIZADA POR CATEGORÍAS */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-x-auto">
        {cargando ? (
          <div className="p-12 text-center text-slate-500 font-semibold text-xs">
            Cargando notas de {trimestre}...
          </div>
        ) : estudiantes.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-2">
            <p className="font-semibold text-sm">No hay estudiantes activos en este curso ({grado} "{paralelo}").</p>
          </div>
        ) : (
          <table className="w-full text-xs text-left border-collapse border border-slate-200">
            <thead className="text-slate-900 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-3 w-10 text-center bg-slate-50 border border-slate-200" rowSpan={2}>#</th>
                <th className="p-3 min-w-52 bg-slate-50 border border-slate-200" rowSpan={2}>Estudiante</th>

                {gruposHeader.length === 0 ? (
                  <th className="p-3 text-center bg-amber-50 text-amber-900 border border-slate-200 italic" colSpan={1}>
                    Sin insumos creados. Haz clic en "+ Nuevo Insumo" para empezar.
                  </th>
                ) : (
                  gruposHeader.map((g) => (
                    <th 
                      key={g.categoria} 
                      className={`p-2 text-center border border-slate-200 text-xs font-bold uppercase ${getHeaderColor(g.categoria)}`}
                      colSpan={g.count}
                    >
                      {g.categoria} {g.categoria === 'Refuerzo Pedagógico' && '(Form.)'}
                    </th>
                  ))
                )}

                {/* BLOQUE RESUMEN FORMATIVO (70%) */}
                <th className="p-2 text-center bg-[#45b3a5] text-slate-950 border border-slate-200 font-bold" colSpan={2}>
                  RESUMEN FORMATIVO (70%)
                </th>

                {/* BLOQUE APORTES SUMATIVOS (30%) */}
                <th className="p-2 text-center bg-[#4b4c99] text-white border border-slate-200 font-bold" colSpan={4}>
                  APORTES SUMATIVOS {subnivel !== 'Básica Elemental' && '(30% - ' + trimestre + ')'}
                </th>

                <th className="p-3 text-center w-28 bg-slate-100 border border-slate-200 font-bold" rowSpan={2}>
                  Prom. Final
                  <span className="block text-[8px] font-normal text-slate-500 lowercase">(sobre 10.00)</span>
                </th>
                <th className="p-3 text-center w-20 bg-slate-100 border border-slate-200 font-bold" rowSpan={2}>Escala</th>
              </tr>

              <tr className="bg-slate-50 text-slate-800 text-[9px] font-bold">
                {columnasOrdenadas.length === 0 ? (
                  <th className="p-2 text-center text-slate-400 border border-slate-200">Pulsa "+ Nuevo Insumo"</th>
                ) : (
                  columnasOrdenadas.map((col) => (
                    <th key={col.id} className="p-2 text-center border border-slate-200 min-w-28 bg-white">
                      <span className="block font-bold text-slate-900 truncate" title={col.descripcion}>
                        {col.descripcion}
                      </span>
                      <span className="block text-[8px] font-medium text-slate-500">
                        {col.categoria === 'Refuerzo Pedagógico' ? 'Refuerzo' : col.categoria} #{col.numero}
                      </span>
                      {!esAnioCerrado && (
                        <button
                          onClick={() => handleEliminarColumna(col.id)}
                          title="Eliminar este insumo"
                          className="text-rose-500 hover:text-rose-700 font-bold text-[10px] mt-0.5 cursor-pointer"
                        >
                          ✕ Quitar
                        </button>
                      )}
                    </th>
                  ))
                )}

                <th className="p-1.5 text-center bg-teal-50/70 text-teal-950 border border-slate-200 min-w-24">
                  Prom. Form.
                  <span className="block text-[8px] font-normal text-teal-700 lowercase">(sobre 10)</span>
                </th>
                <th className="p-1.5 text-center bg-teal-100/70 text-teal-950 border border-slate-200 min-w-24">
                  Equiv. 70%
                  <span className="block text-[8px] font-normal text-teal-800 lowercase">(sobre 7.00)</span>
                </th>

                <th className="p-1.5 text-center bg-indigo-50/50 border border-slate-200 min-w-28">Proy. Interdisciplinar</th>
                <th className="p-1.5 text-center bg-indigo-50/50 border border-slate-200 min-w-28">Ev. Base Estructurada</th>
                <th className="p-1.5 text-center bg-indigo-50 text-indigo-950 border border-slate-200 min-w-24">
                  Prom. Sum.
                  <span className="block text-[8px] font-normal text-indigo-700 lowercase">(sobre 10)</span>
                </th>
                <th className="p-1.5 text-center bg-indigo-100/80 text-indigo-950 border border-slate-200 min-w-24">
                  Equiv. 30%
                  <span className="block text-[8px] font-normal text-indigo-700 lowercase">(sobre 3.00)</span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {estudiantes.map((est, idx) => {
                const sum = sumativasMap[est.id] || { proyecto_interdisciplinar: 0, evaluacion_estructurada: 0 }
                const d = calcularDesgloseNotas(est.id)
                const cuali = obtenerEscalaCualitativa(d.promFinal, d.tieneSumativas)

                return (
                  <tr key={est.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-2 font-bold text-slate-400 text-center border border-slate-200">{idx + 1}</td>
                    <td className="p-2 font-bold text-slate-800 border border-slate-200 whitespace-nowrap">
                      {est.apellidos} {est.nombres}
                    </td>

                    {columnasOrdenadas.length === 0 ? (
                      <td className="p-2 text-center text-slate-300 border border-slate-200">-</td>
                    ) : (
                      columnasOrdenadas.map((col) => (
                        <td key={col.id} className={`p-1 text-center border border-slate-200 ${col.categoria === 'Refuerzo Pedagógico' ? 'bg-amber-50/30' : ''}`}>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10"
                            disabled={esAnioCerrado}
                            value={notasMap[est.id]?.[col.id] > 0 ? notasMap[est.id][col.id] : ''}
                            onChange={(e) => handleNotaDetalleChange(est.id, col.id, e.target.value)}
                            placeholder="0.00"
                            className="w-14 p-1 text-center border border-slate-300 rounded-lg font-semibold text-slate-900 outline-none focus:border-[#4b4c99] focus:ring-1 focus:ring-[#4b4c99] bg-white disabled:bg-slate-100 shadow-2xs placeholder:text-slate-300"
                          />
                        </td>
                      ))
                    )}

                    {/* PROMEDIO FORMATIVO SOBRE 10 */}
                    <td className="p-2 text-center bg-teal-50/40 font-bold text-teal-900 border border-slate-200">
                      {d.promFormativo10.toFixed(2)}
                    </td>

                    {/* EQUIVALENTE 70% */}
                    <td className="p-2 text-center bg-teal-100/40 font-bold text-teal-950 border border-slate-200">
                      {subnivel !== 'Básica Elemental' ? d.equiv70.toFixed(2) : '-'}
                    </td>

                    {/* PROYECTO INTERDISCIPLINAR */}
                    <td className="p-1 text-center bg-indigo-50/20 border border-slate-200">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        disabled={esAnioCerrado}
                        value={sum.proyecto_interdisciplinar > 0 ? sum.proyecto_interdisciplinar : ''}
                        onChange={(e) => handleNotaSumativaChange(est.id, 'proyecto_interdisciplinar', e.target.value)}
                        placeholder="0.00"
                        className="w-16 p-1 text-center border border-indigo-200 rounded-lg font-semibold text-indigo-950 outline-none focus:ring-1 focus:ring-[#4b4c99] bg-white disabled:bg-slate-100 shadow-2xs placeholder:text-slate-300"
                      />
                    </td>

                    {/* EVALUACIÓN DE BASE ESTRUCTURADA */}
                    <td className="p-1 text-center bg-indigo-50/20 border border-slate-200">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        disabled={esAnioCerrado}
                        value={sum.evaluacion_estructurada > 0 ? sum.evaluacion_estructurada : ''}
                        onChange={(e) => handleNotaSumativaChange(est.id, 'evaluacion_estructurada', e.target.value)}
                        placeholder="0.00"
                        className="w-16 p-1 text-center border border-indigo-200 rounded-lg font-semibold text-indigo-950 outline-none focus:ring-1 focus:ring-[#4b4c99] bg-white disabled:bg-slate-100 shadow-2xs placeholder:text-slate-300"
                      />
                    </td>

                    {/* PROMEDIO SUMATIVO SOBRE 10 */}
                    <td className="p-2 text-center bg-indigo-50/50 font-bold text-indigo-900 border border-slate-200">
                      {d.tieneSumativas ? d.promSumativo10.toFixed(2) : '-'}
                    </td>

                    {/* EQUIVALENTE 30% */}
                    <td className="p-2 text-center bg-indigo-100/40 font-bold text-indigo-950 border border-slate-200">
                      {subnivel !== 'Básica Elemental' && d.tieneSumativas ? d.equiv30.toFixed(2) : '-'}
                    </td>

                    {/* PROMEDIO FINAL */}
                    <td className="p-2 text-center bg-slate-50 font-bold text-sm text-slate-900 border border-slate-200">
                      <span className="block">{d.promFinal.toFixed(2)}</span>
                      {!d.tieneSumativas && subnivel !== 'Básica Elemental' && d.promFinal > 0 && (
                        <span className="text-[9px] font-semibold text-amber-700 bg-amber-50 px-1 py-0.2 rounded border border-amber-200 inline-block">
                          Aporte 70%
                        </span>
                      )}
                    </td>

                    <td className="p-2 text-center bg-slate-50 border border-slate-200">
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${cuali.color} shadow-2xs inline-block`}>
                        {cuali.label}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>

            {/* PIE DE TABLA: PROMEDIO GENERAL DE LOS ESTUDIANTES */}
            <tfoot>
              <tr className="bg-indigo-50/70 border-t-2 border-[#4b4c99]/30">
                <td
                  colSpan={2 + Math.max(1, columnasOrdenadas.length) + 6}
                  className="p-3 text-right font-bold uppercase text-[11px] text-[#4b4c99] tracking-wide border border-slate-200"
                >
                  Promedio General de los Estudiantes ({estudiantes.length})
                </td>
                <td className="p-3 text-center bg-indigo-100/80 font-extrabold text-sm text-[#4b4c99] border border-slate-200">
                  {promedioGeneralCurso.toFixed(2)}
                </td>
                <td className="p-3 text-center bg-indigo-50/70 border border-slate-200">
                  {promedioGeneralCurso > 0 ? (
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${escalaGeneralCurso.color} shadow-2xs inline-block`}>
                      {escalaGeneralCurso.label}
                    </span>
                  ) : (
                    <span className="text-slate-400 font-bold text-[10px]">-</span>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* MODAL NUEVO INSUMO (INCLUYE REFUERZO PEDAGÓGICO) */}
      {mostrarModalNuevaColumna && !esAnioCerrado && (
        <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wide">Crear Nuevo Insumo ({trimestre})</h2>
              <button onClick={() => setMostrarModalNuevaColumna(false)} className="text-slate-400 font-bold hover:text-slate-600 cursor-pointer">✕</button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1.5">Categoría:</label>
                <select
                  value={nuevaCat}
                  onChange={(e: any) => setNuevaCat(e.target.value)}
                  className="w-full p-3 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 bg-white outline-none shadow-2xs cursor-pointer"
                >
                  <option value="Deberes / Indiv.">Deberes / Actividades Individuales</option>
                  <option value="Tareas en Clase">Tareas en Clase</option>
                  <option value="Actividades Grupales">Actividades Grupales</option>
                  <option value="Lecciones">Lecciones</option>
                  <option value="Refuerzo Pedagógico">Refuerzo Pedagógico (Nivelación)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1.5">Nombre / Descripción del Insumo:</label>
                <input
                  type="text"
                  value={nuevaDesc}
                  onChange={(e) => setNuevaDesc(e.target.value)}
                  placeholder="Ej: Refuerzo 1 - Taller de Nivelación"
                  className="w-full p-3 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 bg-white outline-none shadow-2xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                onClick={() => setMostrarModalNuevaColumna(false)}
                className="px-4 py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-200 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleAgregarColumna}
                disabled={!nuevaDesc.trim()}
                style={{ backgroundColor: '#4b4c99' }}
                className="px-5 py-2.5 text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                Crear Insumo
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}