'use client'

import { useState, useEffect, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

// Utilidades de fechas laborables (Lunes a Viernes)
function obtenerFechaISO(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parsearFechaLocal(isoStr: string): Date {
  const [y, m, d] = isoStr.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0)
}

function ajustarADiaLaborable(fecha: Date): Date {
  const copia = new Date(fecha)
  const dia = copia.getDay() // 0 = Domingo, 6 = Sábado
  if (dia === 6) {
    copia.setDate(copia.getDate() + 2)
  } else if (dia === 0) {
    copia.setDate(copia.getDate() + 1)
  }
  return copia
}

function obtenerLunesDeSemana(fecha: Date): Date {
  const copia = new Date(fecha)
  const dia = copia.getDay()
  const diff = dia === 0 ? -6 : 1 - dia
  copia.setDate(copia.getDate() + diff)
  return copia
}

function formatearFechaCorta(fecha: Date): string {
  const d = String(fecha.getDate()).padStart(2, '0')
  const m = String(fecha.getMonth() + 1).padStart(2, '0')
  const y = fecha.getFullYear()
  return `${d}/${m}/${y}`
}

function obtenerNombreDiaSemana(fecha: Date): string {
  const dias = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO']
  return dias[fecha.getDay()] || ''
}

export default function CroquisAulaPage() {
  const router = useRouter()
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)

  const [pestanaActiva, setPestanaActiva] = useState<'croquis' | 'aseo' | 'firmas' | 'alimentacion'>('croquis')

  // Control por calendario de días laborables + ciclo de rotación (Semanas 1 a 4)
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(() =>
    obtenerFechaISO(ajustarADiaLaborable(new Date()))
  )
  const [semanaCiclo, setSemanaCiclo] = useState<1 | 2 | 3 | 4>(1)

  const [institucionId, setInstitucionId] = useState('')
  const [nombreInstitucion, setNombreInstitucion] = useState('')
  const [codigoAmie, setCodigoAmie] = useState('00H00000')
  const [logoUrl, setLogoUrl] = useState('')
  const [anioLectivoVigente, setAnioLectivoVigente] = useState('')
  const [misAsignaciones, setMisAsignaciones] = useState<any[]>([])

  const [jornadaActual, setJornadaActual] = useState('MATUTINA')
  const [grado, setGrado] = useState('')
  const [paralelo, setParalelo] = useState('')

  const [estudiantes, setEstudiantes] = useState<any[]>([])

  // 5 bancas: Col 0 a 3 tienen 8 puestos; Col 4 tiene 9 puestos
  const [distribucionAula, setDistribucionAula] = useState<{ [banca: number]: { [asiento: number]: string } }>({
    0: {}, 1: {}, 2: {}, 3: {}, 4: {}
  })

  // Días suspendidos sin clases: { '2026-12-02': 'Feriado / Sin clases' }
  const [diasSuspendidos, setDiasSuspendidos] = useState<{ [fechaISO: string]: string }>({})

  // Comisión de Alimentación Escolar: fechas asignadas por pareja (índice de pareja -> fechaISO)
  const [fechasAlimentacion, setFechasAlimentacion] = useState<{ [grupoIndex: number]: string }>({})

  useEffect(() => {
    async function init() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/')
          return
        }

        const { data: doc } = await supabase.from('docentes').select('*, instituciones(*)').eq('id', user.id).maybeSingle()

        let anioActivo = ''
        if (doc) {
          setInstitucionId(doc.institucion_id || '')
          const inst = doc.instituciones
          if (inst) {
            setNombreInstitucion(inst.nombre_institucion || 'Unidad Educativa')
            setCodigoAmie(inst.codigo_amie || '00H00000')
            setLogoUrl(inst.logo_url || '')
            anioActivo = inst.anio_lectivo_activo || (inst.periodos_disponibles?.[0] || '2026-2027')
            setAnioLectivoVigente(anioActivo)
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

  useEffect(() => {
    async function cargarEstudiantesYCroquis() {
      if (!institucionId || !grado || !paralelo || !anioLectivoVigente) return

      try {
        const { data: estData } = await supabase
          .from('estudiantes')
          .select('*')
          .eq('institucion_id', institucionId)
          .eq('grado_curso', grado)
          .eq('paralelo', paralelo)
          .eq('jornada', jornadaActual)
          .eq('anio_lectivo', anioLectivoVigente)
          .eq('estado', 'activo')
          .order('apellidos', { ascending: true })

        const lista = estData || []
        setEstudiantes(lista)

        const claveBase = `${grado}_${paralelo}_${jornadaActual}_${anioLectivoVigente}`

        const savedCroquis = localStorage.getItem(`croquis_5col_${claveBase}`)
        if (savedCroquis) {
          setDistribucionAula(JSON.parse(savedCroquis))
        } else {
          setDistribucionAula({ 0: {}, 1: {}, 2: {}, 3: {}, 4: {} })
        }

        const savedSuspendidos = localStorage.getItem(`dias_suspendidos_${claveBase}`)
        if (savedSuspendidos) {
          setDiasSuspendidos(JSON.parse(savedSuspendidos))
        } else {
          setDiasSuspendidos({})
        }

        const savedAlimentacion = localStorage.getItem(`comision_alimentacion_${claveBase}`)
        if (savedAlimentacion) {
          setFechasAlimentacion(JSON.parse(savedAlimentacion))
        } else {
          setFechasAlimentacion({})
        }
      } catch (err) {
        console.error('Error al cargar datos del aula:', err)
      }
    }

    cargarEstudiantesYCroquis()
  }, [institucionId, grado, paralelo, jornadaActual, anioLectivoVigente])

  // Manejo del calendario: rechaza fines de semana y ajusta automáticamente al siguiente día laborable
  const handleCambioFechaCalendario = (valorISO: string) => {
    if (!valorISO) return
    const fechaElegida = parsearFechaLocal(valorISO)
    const diaSemana = fechaElegida.getDay()

    if (diaSemana === 0 || diaSemana === 6) {
      const laborableSiguiente = ajustarADiaLaborable(fechaElegida)
      setFechaSeleccionada(obtenerFechaISO(laborableSiguiente))
      setMensaje({
        tipo: 'error',
        texto: `Solo se permiten días laborables (Lunes a Viernes). Se ajustó automáticamente al lunes ${formatearFechaCorta(laborableSiguiente)}.`
      })
      return
    }

    setMensaje(null)
    setFechaSeleccionada(valorISO)

    const semanaDelMes = Math.min(4, Math.ceil(fechaElegida.getDate() / 7)) as 1 | 2 | 3 | 4
    setSemanaCiclo(semanaDelMes)
  }

  const moverSemanaLaborable = (direccion: -1 | 1) => {
    const actual = parsearFechaLocal(fechaSeleccionada)
    actual.setDate(actual.getDate() + direccion * 7)
    const ajustada = ajustarADiaLaborable(actual)
    const nuevoISO = obtenerFechaISO(ajustada)
    setFechaSeleccionada(nuevoISO)
    const semanaDelMes = Math.min(4, Math.ceil(ajustada.getDate() / 7)) as 1 | 2 | 3 | 4
    setSemanaCiclo(semanaDelMes)
    setMensaje(null)
  }

  // Suspender o reactivar un día de clases
  const toggleSuspenderDia = (fechaISO: string, nombreDia: string, fechaTexto: string) => {
    const claveBase = `${grado}_${paralelo}_${jornadaActual}_${anioLectivoVigente}`
    setDiasSuspendidos(prev => {
      const copia = { ...prev }
      if (copia[fechaISO]) {
        delete copia[fechaISO]
        setMensaje({ tipo: 'exito', texto: `Día ${nombreDia} (${fechaTexto}) habilitado nuevamente con clases normales.` })
      } else {
        copia[fechaISO] = 'Día suspendido / Sin clases'
        setMensaje({ tipo: 'exito', texto: `Día ${nombreDia} (${fechaTexto}) marcado como suspendido (sin clases).` })
      }
      localStorage.setItem(`dias_suspendidos_${claveBase}`, JSON.stringify(copia))
      return copia
    })
  }

  const actualizarMotivoSuspension = (fechaISO: string, motivo: string) => {
    const claveBase = `${grado}_${paralelo}_${jornadaActual}_${anioLectivoVigente}`
    setDiasSuspendidos(prev => {
      const copia = { ...prev, [fechaISO]: motivo }
      localStorage.setItem(`dias_suspendidos_${claveBase}`, JSON.stringify(copia))
      return copia
    })
  }

  // Construir los 5 días laborables (Lunes a Viernes) de la semana seleccionada en el calendario
  const fechaBaseObj = parsearFechaLocal(fechaSeleccionada)
  const lunesSemana = obtenerLunesDeSemana(fechaBaseObj)
  const diasLaborablesSemana = [
    { nombre: 'LUNES', banca: 0, color: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
    { nombre: 'MARTES', banca: 1, color: 'bg-blue-50 border-blue-200 text-blue-900' },
    { nombre: 'MIÉRCOLES', banca: 2, color: 'bg-amber-50 border-amber-200 text-amber-900' },
    { nombre: 'JUEVES', banca: 3, color: 'bg-purple-50 border-purple-200 text-purple-900' },
    { nombre: 'VIERNES', banca: 4, color: 'bg-rose-50 border-rose-200 text-rose-900' },
  ].map((item, idx) => {
    const f = new Date(lunesSemana)
    f.setDate(lunesSemana.getDate() + idx)
    const iso = obtenerFechaISO(f)
    const motivoSuspension = diasSuspendidos[iso]
    return {
      ...item,
      fechaObj: f,
      fechaISO: iso,
      fechaTexto: formatearFechaCorta(f),
      esDiaSeleccionado: iso === fechaSeleccionada,
      suspendido: Boolean(motivoSuspension),
      motivoSuspension: motivoSuspension || '',
    }
  })

  const rangoSemanaTexto = `${diasLaborablesSemana[0].fechaTexto} al ${diasLaborablesSemana[4].fechaTexto}`

  // =========================================================================
  // PAREJAS EN ORDEN DE LISTA PARA COMISIÓN DE ALIMENTACIÓN ESCOLAR (COLACIÓN)
  // =========================================================================
  const parejasAlimentacion: { numeroGrupo: number; est1: any; est2: any | null }[] = []
  for (let i = 0; i < estudiantes.length; i += 2) {
    parejasAlimentacion.push({
      numeroGrupo: Math.floor(i / 2) + 1,
      est1: estudiantes[i],
      est2: estudiantes[i + 1] || null,
    })
  }

  const obtenerFechaPorDefectoGrupo = (grupoIndex: number): string => {
    if (fechasAlimentacion[grupoIndex]) return fechasAlimentacion[grupoIndex]
    const inicio = parsearFechaLocal(fechaSeleccionada)
    let cursor = new Date(inicio)
    let avanzados = 0
    while (avanzados < grupoIndex) {
      cursor.setDate(cursor.getDate() + 1)
      const d = cursor.getDay()
      const iso = obtenerFechaISO(cursor)
      if (d !== 0 && d !== 6 && !diasSuspendidos[iso]) {
        avanzados++
      }
    }
    return obtenerFechaISO(cursor)
  }

  const handleCambioFechaAlimentacion = (grupoIndex: number, nuevaFechaISO: string) => {
    if (!nuevaFechaISO) return
    const fechaObj = parsearFechaLocal(nuevaFechaISO)
    const dia = fechaObj.getDay()
    let fechaFinalISO = nuevaFechaISO

    if (dia === 0 || dia === 6) {
      const laborable = ajustarADiaLaborable(fechaObj)
      fechaFinalISO = obtenerFechaISO(laborable)
      setMensaje({
        tipo: 'error',
        texto: `Solo se permiten días laborables (Lunes a Viernes) para la colación. Se ajustó al ${formatearFechaCorta(laborable)}.`
      })
    } else if (diasSuspendidos[nuevaFechaISO]) {
      setMensaje({
        tipo: 'error',
        texto: `La fecha ${formatearFechaCorta(fechaObj)} está marcada como día suspendido sin clases.`
      })
      return
    } else {
      setMensaje(null)
    }

    const claveBase = `${grado}_${paralelo}_${jornadaActual}_${anioLectivoVigente}`
    setFechasAlimentacion(prev => {
      const copia = { ...prev, [grupoIndex]: fechaFinalISO }
      localStorage.setItem(`comision_alimentacion_${claveBase}`, JSON.stringify(copia))
      return copia
    })
  }

  const autogenerarFechasAlimentacion = () => {
    const claveBase = `${grado}_${paralelo}_${jornadaActual}_${anioLectivoVigente}`
    const nuevasFechas: { [idx: number]: string } = {}
    let cursor = parsearFechaLocal(fechaSeleccionada)

    parejasAlimentacion.forEach((_, idx) => {
      while (cursor.getDay() === 0 || cursor.getDay() === 6 || diasSuspendidos[obtenerFechaISO(cursor)]) {
        cursor.setDate(cursor.getDate() + 1)
      }
      nuevasFechas[idx] = obtenerFechaISO(cursor)
      cursor.setDate(cursor.getDate() + 1)
    })

    setFechasAlimentacion(nuevasFechas)
    localStorage.setItem(`comision_alimentacion_${claveBase}`, JSON.stringify(nuevasFechas))
    setMensaje({
      tipo: 'exito',
      texto: 'Fechas laborables consecutivas asignadas automáticamente en orden de lista (omitiendo fines de semana y días suspendidos).'
    })
  }

  const handleAsignarEstudiante = (bancaIndex: number, asientoIndex: number, estudianteId: string) => {
    setDistribucionAula(prev => ({
      ...prev,
      [bancaIndex]: {
        ...prev[bancaIndex],
        [asientoIndex]: estudianteId
      }
    }))
  }

  const handleGuardarCroquis = () => {
    setGuardando(true)
    setMensaje(null)
    try {
      const claveBase = `${grado}_${paralelo}_${jornadaActual}_${anioLectivoVigente}`
      localStorage.setItem(`croquis_5col_${claveBase}`, JSON.stringify(distribucionAula))
      localStorage.setItem(`dias_suspendidos_${claveBase}`, JSON.stringify(diasSuspendidos))
      localStorage.setItem(`comision_alimentacion_${claveBase}`, JSON.stringify(fechasAlimentacion))
      setMensaje({ tipo: 'exito', texto: 'Distribución del aula y comisiones guardadas correctamente.' })
    } catch (e: any) {
      setMensaje({ tipo: 'error', texto: 'Error al guardar: ' + e.message })
    } finally {
      setGuardando(false)
    }
  }

  // ROTACIÓN POR BLOQUES DE 3 ESTUDIANTES (CERO REPETICIÓN EN SEMANAS 1, 2 Y 3)
  const obtenerRolesRotados = (listaEstudiantes: any[], semana: number) => {
    const total = listaEstudiantes.length
    if (total === 0) return { limpiezas: [], trapeadores: [], revisiones: [] }

    const grupo1 = listaEstudiantes.slice(0, 3)
    const grupo2 = listaEstudiantes.slice(3, 6)
    const grupo3 = listaEstudiantes.slice(6, 9)

    const paso = (semana - 1) % 3

    if (paso === 0) {
      return { limpiezas: grupo1, trapeadores: grupo2, revisiones: grupo3 }
    }
    if (paso === 1) {
      return { limpiezas: grupo2, trapeadores: grupo3, revisiones: grupo1 }
    }
    return { limpiezas: grupo3, trapeadores: grupo1, revisiones: grupo2 }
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

  const generarPdfCroquis = async () => {
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('l', 'mm', 'a4')
      const pageWidth = doc.internal.pageSize.getWidth()

      let logoBase64 = null
      if (logoUrl) logoBase64 = await convertirLogoABase64(logoUrl)

      doc.setLineWidth(0.4)
      doc.rect(14, 12, pageWidth - 28, 22)
      doc.line(45, 12, 45, 34)
      doc.line(pageWidth - 45, 12, pageWidth - 45, 34)

      if (logoBase64) doc.addImage(logoBase64 as string, 'PNG', 16, 13, 20, 20)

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
      doc.text('CROQUIS DE AULA', pageWidth - 22, 22, { align: 'center' })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text(`ORGANIZACIÓN DE ESTUDIANTES POR 5 BANCAS - ${grado} "${paralelo}" (${jornadaActual})`, pageWidth / 2, 41, { align: 'center' })

      const headers = ['Puesto', 'Banca 1', 'Banca 2', 'Banca 3', 'Banca 4', 'Banca 5 (9 puestos)']
      const filas = []

      for (let i = 0; i < 9; i++) {
        const puestoNum = i + 1
        const estB1 = i < 8 ? estudiantes.find(e => e.id === distribucionAula[0]?.[i]) : null
        const estB2 = i < 8 ? estudiantes.find(e => e.id === distribucionAula[1]?.[i]) : null
        const estB3 = i < 8 ? estudiantes.find(e => e.id === distribucionAula[2]?.[i]) : null
        const estB4 = i < 8 ? estudiantes.find(e => e.id === distribucionAula[3]?.[i]) : null
        const estB5 = estudiantes.find(e => e.id === distribucionAula[4]?.[i])

        filas.push([
          `Puesto ${puestoNum}`,
          estB1 ? `${estB1.apellidos} ${estB1.nombres}` : (i < 8 ? '(Vacante)' : '-'),
          estB2 ? `${estB2.apellidos} ${estB2.nombres}` : (i < 8 ? '(Vacante)' : '-'),
          estB3 ? `${estB3.apellidos} ${estB3.nombres}` : (i < 8 ? '(Vacante)' : '-'),
          estB4 ? `${estB4.apellidos} ${estB4.nombres}` : (i < 8 ? '(Vacante)' : '-'),
          estB5 ? `${estB5.apellidos} ${estB5.nombres}` : '(Vacante)'
        ])
      }

      autoTable(doc, {
        startY: 46,
        theme: 'grid',
        head: [headers],
        body: filas,
        headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
        bodyStyles: { fontSize: 7 },
        columnStyles: {
          0: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 50 },
          2: { cellWidth: 50 },
          3: { cellWidth: 50 },
          4: { cellWidth: 50 },
          5: { cellWidth: 50 }
        }
      })

      doc.save(`Croquis_Aula_5Bancas_${grado}_${paralelo}_${jornadaActual}.pdf`)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar PDF: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  const generarPdfAseo = async () => {
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('p', 'mm', 'a4')
      const pageWidth = doc.internal.pageSize.getWidth()

      let logoBase64 = null
      if (logoUrl) logoBase64 = await convertirLogoABase64(logoUrl)

      doc.setLineWidth(0.4)
      doc.rect(14, 12, pageWidth - 28, 22)
      doc.line(45, 12, 45, 34)
      doc.line(pageWidth - 45, 12, pageWidth - 45, 34)

      if (logoBase64) doc.addImage(logoBase64 as string, 'PNG', 16, 13, 20, 20)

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
      doc.text('COMISIÓN DE ASEO', pageWidth - 22, 22, { align: 'center' })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.text(
        `ROL DE ASEO (SEMANA ${semanaCiclo}: ${rangoSemanaTexto}) - ${grado} "${paralelo}" (${jornadaActual})`,
        pageWidth / 2,
        41,
        { align: 'center' }
      )

      const filasAseo: any[] = []

      diasLaborablesSemana.forEach(({ nombre, fechaTexto, banca, suspendido, motivoSuspension }) => {
        if (suspendido) {
          filasAseo.push([
            `${nombre}\n${fechaTexto}`,
            `Banca ${banca + 1}`,
            {
              content: `SIN CLASES (${motivoSuspension.toUpperCase()})`,
              colSpan: 3,
              styles: { halign: 'center', fontStyle: 'bold', fillColor: [255, 228, 230], textColor: [159, 18, 57] }
            }
          ])
          return
        }

        const idsBanca = Object.values(distribucionAula[banca] || {})
        const listaEstBanca = idsBanca.map(id => estudiantes.find(e => e.id === id)).filter(Boolean)
        const { limpiezas, trapeadores, revisiones } = obtenerRolesRotados(listaEstBanca, semanaCiclo)

        filasAseo.push([
          `${nombre}\n${fechaTexto}`,
          `Banca ${banca + 1}`,
          limpiezas.map(e => `- ${e.apellidos} ${e.nombres}`).join('\n') || 'Sin asignar',
          trapeadores.map(e => `- ${e.apellidos} ${e.nombres}`).join('\n') || 'Sin asignar',
          revisiones.map(e => `- ${e.apellidos} ${e.nombres}`).join('\n') || 'Sin asignar'
        ])
      })

      autoTable(doc, {
        startY: 46,
        theme: 'grid',
        head: [['Día / Fecha', 'Hilera Turno', 'Limpian (3)', 'Trapean (3)', 'Verifican Bancas (3)']],
        body: filasAseo,
        headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
        bodyStyles: { fontSize: 7, cellPadding: 3 },
        columnStyles: {
          0: { cellWidth: 26, fontStyle: 'bold', halign: 'center' },
          1: { cellWidth: 18, halign: 'center' },
          2: { cellWidth: 48 },
          3: { cellWidth: 48 },
          4: { cellWidth: 42 }
        }
      })

      doc.save(`Rol_Aseo_Semana_${semanaCiclo}_${grado}_${paralelo}_${jornadaActual}.pdf`)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar PDF de aseo: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  const generarPdfFirmas = async () => {
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('p', 'mm', 'a4')
      const pageWidth = doc.internal.pageSize.getWidth()

      let logoBase64 = null
      if (logoUrl) logoBase64 = await convertirLogoABase64(logoUrl)

      doc.setLineWidth(0.4)
      doc.rect(14, 12, pageWidth - 28, 22)
      doc.line(45, 12, 45, 34)
      doc.line(pageWidth - 45, 12, pageWidth - 45, 34)

      if (logoBase64) doc.addImage(logoBase64 as string, 'PNG', 16, 13, 20, 20)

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
      doc.text('CONTROL DE FIRMAS', pageWidth - 22, 22, { align: 'center' })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.text(
        `CONTROL DE FIRMAS (SEMANA ${semanaCiclo}: ${rangoSemanaTexto}) - ${grado} "${paralelo}" (${jornadaActual})`,
        pageWidth / 2,
        41,
        { align: 'center' }
      )

      const filasFirmas: any[] = []

      diasLaborablesSemana.forEach(({ nombre, fechaTexto, banca, suspendido, motivoSuspension }) => {
        if (suspendido) {
          filasFirmas.push([
            `${nombre}\n${fechaTexto}`,
            {
              content: `SIN CLASES (${motivoSuspension.toUpperCase()})`,
              colSpan: 4,
              styles: { halign: 'center', fontStyle: 'bold', fillColor: [255, 228, 230], textColor: [159, 18, 57] }
            }
          ])
          return
        }

        const idsBanca = Object.values(distribucionAula[banca] || {})
        const listaEstBanca = idsBanca.map(id => estudiantes.find(e => e.id === id)).filter(Boolean)
        const { limpiezas, trapeadores, revisiones } = obtenerRolesRotados(listaEstBanca, semanaCiclo)

        const agregarEstudiantesFila = (grupo: any[], rolNombre: string) => {
          grupo.forEach(e => {
            filasFirmas.push([
              `${nombre}\n${fechaTexto}`,
              rolNombre,
              `${e.apellidos} ${e.nombres}`,
              '[  ] Cumplió   [  ] Incumplió',
              ''
            ])
          })
        }

        agregarEstudiantesFila(limpiezas, 'Limpian (3)')
        agregarEstudiantesFila(trapeadores, 'Trapean (3)')
        agregarEstudiantesFila(revisiones, 'Verifican Bancas (3)')
      })

      autoTable(doc, {
        startY: 46,
        theme: 'grid',
        head: [['Día / Fecha', 'Actividad Asignada', 'Apellidos y Nombres', 'Estado', 'Firma de Cumplimiento']],
        body: filasFirmas,
        headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
        bodyStyles: { fontSize: 8, cellPadding: 3.5 },
        columnStyles: {
          0: { cellWidth: 26, fontStyle: 'bold', halign: 'center' },
          1: { cellWidth: 33 },
          2: { cellWidth: 53 },
          3: { cellWidth: 38, halign: 'center' },
          4: { cellWidth: 32 }
        }
      })

      doc.save(`Firmas_Aseo_Semana_${semanaCiclo}_${grado}_${paralelo}_${jornadaActual}.pdf`)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar PDF de firmas: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  // =========================================================================
  // PDF DE COMISIÓN DE ALIMENTACIÓN ESCOLAR (COLACIÓN POR PAREJAS EN ORDEN DE LISTA)
  // =========================================================================
  const generarPdfAlimentacion = async () => {
    if (parejasAlimentacion.length === 0) {
      alert('No hay estudiantes registrados en este curso.')
      return
    }

    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('p', 'mm', 'a4')
      const pageWidth = doc.internal.pageSize.getWidth()

      let logoBase64 = null
      if (logoUrl) logoBase64 = await convertirLogoABase64(logoUrl)

      doc.setLineWidth(0.4)
      doc.rect(14, 12, pageWidth - 28, 22)
      doc.line(45, 12, 45, 34)
      doc.line(pageWidth - 45, 12, pageWidth - 45, 34)

      if (logoBase64) doc.addImage(logoBase64 as string, 'PNG', 16, 13, 20, 20)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text((nombreInstitucion || 'UNIDAD EDUCATIVA').toUpperCase(), pageWidth / 2, 18, { align: 'center' })
      doc.setFontSize(8)
      doc.text(`CÓDIGO AMIE: ${codigoAmie || '00H00000'}`, pageWidth / 2, 24, { align: 'center' })
      doc.setTextColor(75, 76, 153)
      doc.text(`AÑO LECTIVO: ${anioLectivoVigente || '2026-2027'}`, pageWidth / 2, 30, { align: 'center' })
      doc.setTextColor(0, 0, 0)

      doc.setFont('helvetica', 'italic')
      doc.setFontSize(7.5)
      doc.text('ALIMENTACIÓN\nESCOLAR', pageWidth - 22, 21, { align: 'center' })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text(
        `COMISIÓN DE ALIMENTACIÓN ESCOLAR (COLACIÓN) - ${grado} "${paralelo}" (${jornadaActual})`,
        pageWidth / 2,
        41,
        { align: 'center' }
      )

      const filasColacion = parejasAlimentacion.map((pareja, idx) => {
        const fechaISO = obtenerFechaPorDefectoGrupo(idx)
        const fechaObj = parsearFechaLocal(fechaISO)
        const diaNombre = obtenerNombreDiaSemana(fechaObj)
        const fechaCorta = formatearFechaCorta(fechaObj)

        const nombresPareja = pareja.est2
          ? `1. ${pareja.est1.apellidos} ${pareja.est1.nombres}\n2. ${pareja.est2.apellidos} ${pareja.est2.nombres}`
          : `1. ${pareja.est1.apellidos} ${pareja.est1.nombres}`

        return [
          `Grupo ${pareja.numeroGrupo}`,
          `${diaNombre}\n${fechaCorta}`,
          nombresPareja,
          'Retiro y distribución de colación escolar',
          ''
        ]
      })

      autoTable(doc, {
        startY: 46,
        theme: 'grid',
        head: [['Grupo', 'Día y Fecha', 'Estudiantes Responsables (Orden de Lista)', 'Actividad', 'Firma de Recepción']],
        body: filasColacion,
        headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
        bodyStyles: { fontSize: 8, cellPadding: 3.5, valign: 'middle' },
        columnStyles: {
          0: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
          2: { cellWidth: 68 },
          3: { cellWidth: 38 },
          4: { cellWidth: 30 }
        }
      })

      doc.save(`Comision_Alimentacion_Colacion_${grado}_${paralelo}_${jornadaActual}.pdf`)
    } catch (e: any) {
      console.error(e)
      alert('Error al generar PDF de alimentación: ' + e.message)
    } finally {
      setGenerandoPdf(false)
    }
  }

  const jornadasDisponibles = Array.from(new Set(misAsignaciones.map(a => a.jornada || 'MATUTINA')))
  const gradosUnicos = Array.from(new Set(misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaActual).map(a => a.grado_curso)))
  const paralelosDisponibles = Array.from(new Set(misAsignaciones.filter(a => (a.jornada || 'MATUTINA') === jornadaActual && a.grado_curso === grado).map(a => a.paralelo)))

  const idsAsignados = Object.values(distribucionAula).flatMap(banca => Object.values(banca))

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Módulo de Aula...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12 font-sans selection:bg-[#4b4c99]/20 selection:text-[#4b4c99]">
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border text-[#4b4c99] bg-[#4b4c99]/10 border-[#4b4c99]/20 inline-block">
            Periodo: {anioLectivoVigente}
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
            Gestión de Aula, Aseo y Alimentación Escolar
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            Organizador de bancas, control de días laborables/suspendidos, rotación de aseo y comisión de colación
          </p>
        </div>

        <div className="flex gap-2.5 flex-wrap items-center">
          {pestanaActiva === 'croquis' && (
            <>
              <button
                onClick={generarPdfCroquis}
                disabled={generandoPdf || estudiantes.length === 0}
                style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
                className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {generandoPdf ? 'Generando PDF...' : 'Imprimir Croquis PDF'}
              </button>
              <button
                onClick={handleGuardarCroquis}
                disabled={guardando}
                style={{ backgroundColor: '#4b4c99' }}
                className="px-5 py-2.5 text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : 'Guardar Distribución'}
              </button>
            </>
          )}

          {pestanaActiva === 'aseo' && (
            <button
              onClick={generarPdfAseo}
              disabled={generandoPdf || estudiantes.length === 0}
              style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
              className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {generandoPdf ? 'Generando PDF...' : `Imprimir Rol Semana ${semanaCiclo} PDF`}
            </button>
          )}

          {pestanaActiva === 'firmas' && (
            <button
              onClick={generarPdfFirmas}
              disabled={generandoPdf || estudiantes.length === 0}
              style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
              className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {generandoPdf ? 'Generando PDF...' : `Imprimir Hoja de Firmas Semana ${semanaCiclo}`}
            </button>
          )}

          {pestanaActiva === 'alimentacion' && (
            <>
              <button
                type="button"
                onClick={autogenerarFechasAlimentacion}
                disabled={parejasAlimentacion.length === 0}
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs transition cursor-pointer disabled:opacity-50"
              >
                Autocompletar Fechas Laborables
              </button>
              <button
                onClick={generarPdfAlimentacion}
                disabled={generandoPdf || parejasAlimentacion.length === 0}
                style={{ backgroundColor: '#45b3a5', color: '#0f2925' }}
                className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {generandoPdf ? 'Generando PDF...' : 'Imprimir Comisión Alimentación PDF'}
              </button>
            </>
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

      {/* SELECTORES DE FILTRO */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Jornada</label>
          <select
            value={jornadaActual}
            onChange={(e) => setJornadaActual(e.target.value)}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none shadow-2xs"
          >
            {jornadasDisponibles.map(j => <option key={j} value={j}>{j}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Grado / Curso</label>
          <select
            value={grado}
            onChange={(e) => setGrado(e.target.value)}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none shadow-2xs"
          >
            {gradosUnicos.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">Paralelo</label>
          <select
            value={paralelo}
            onChange={(e) => setParalelo(e.target.value)}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none shadow-2xs"
          >
            {paralelosDisponibles.map(p => <option key={p} value={p}>Paralelo {p}</option>)}
          </select>
        </div>
      </div>

      {/* PESTAÑAS Y CALENDARIO DE DÍAS LABORABLES */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-200 pb-3">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setPestanaActiva('croquis')}
            style={pestanaActiva === 'croquis' ? { backgroundColor: '#4b4c99', color: '#ffffff' } : {}}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer border ${
              pestanaActiva === 'croquis' ? 'border-[#4b4c99] shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Croquis de Bancas (5 Columnas)
          </button>
          <button
            onClick={() => setPestanaActiva('aseo')}
            style={pestanaActiva === 'aseo' ? { backgroundColor: '#4b4c99', color: '#ffffff' } : {}}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer border ${
              pestanaActiva === 'aseo' ? 'border-[#4b4c99] shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Comisión de Aseo
          </button>
          <button
            onClick={() => setPestanaActiva('firmas')}
            style={pestanaActiva === 'firmas' ? { backgroundColor: '#4b4c99', color: '#ffffff' } : {}}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer border ${
              pestanaActiva === 'firmas' ? 'border-[#4b4c99] shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Firmas de Cumplimiento
          </button>
          <button
            onClick={() => setPestanaActiva('alimentacion')}
            style={pestanaActiva === 'alimentacion' ? { backgroundColor: '#4b4c99', color: '#ffffff' } : {}}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer border ${
              pestanaActiva === 'alimentacion' ? 'border-[#4b4c99] shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Comisión de Alimentación Escolar
          </button>
        </div>

        {(pestanaActiva === 'aseo' || pestanaActiva === 'firmas') && (
          <div className="flex flex-wrap items-center gap-3 bg-white px-4 py-2.5 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => moverSemanaLaborable(-1)}
                title="Semana laborable anterior"
                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Ant.
              </button>
              <div className="flex items-center gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Fecha Laborable:</label>
                <input
                  type="date"
                  value={fechaSeleccionada}
                  onChange={(e) => handleCambioFechaCalendario(e.target.value)}
                  className="p-1.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-slate-50 outline-none focus:border-[#4b4c99]"
                />
              </div>
              <button
                type="button"
                onClick={() => moverSemanaLaborable(1)}
                title="Siguiente semana laborable"
                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Sig.
              </button>
            </div>

            <div className="h-5 w-px bg-slate-200 hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Ciclo Semana:</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((sem) => (
                  <button
                    key={sem}
                    onClick={() => setSemanaCiclo(sem as any)}
                    style={semanaCiclo === sem ? { backgroundColor: '#4b4c99', color: '#ffffff' } : {}}
                    className={`w-7 h-7 rounded-xl text-xs font-bold transition cursor-pointer border ${
                      semanaCiclo === sem ? 'border-[#4b4c99]' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {sem}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* VISTA 1: CROQUIS DE BANCAS */}
      {pestanaActiva === 'croquis' && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white text-center py-3 rounded-2xl font-bold uppercase tracking-widest text-xs shadow-md">
            Pizarra / Escritorio del Docente (Frente del Aula)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[0, 1, 2, 3, 4].map((bancaIndex) => {
              const cantidadPuestos = bancaIndex === 4 ? 9 : 8
              return (
                <div key={bancaIndex} className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-3">
                  <div className="border-b border-slate-100 pb-2 flex justify-between items-center">
                    <h2 className="text-[11px] font-bold text-[#4b4c99] uppercase tracking-wider">
                      Banca {bancaIndex + 1}
                    </h2>
                    <span className="text-[9px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-lg">
                      {cantidadPuestos} Puestos
                    </span>
                  </div>

                  <div className="space-y-2">
                    {Array.from({ length: cantidadPuestos }).map((_, asientoIndex) => {
                      const estudianteSeleccionadoId = distribucionAula[bancaIndex]?.[asientoIndex] || ''

                      return (
                        <div key={asientoIndex} className="flex items-center gap-1.5">
                          <span className="text-[9px] font-bold text-slate-400 w-4 text-center">
                            {asientoIndex + 1}.
                          </span>
                          <select
                            value={estudianteSeleccionadoId}
                            onChange={(e) => handleAsignarEstudiante(bancaIndex, asientoIndex, e.target.value)}
                            className="w-full p-1.5 border border-slate-200 rounded-xl text-[10px] font-semibold text-slate-800 bg-slate-50 hover:bg-white focus:bg-white outline-none transition shadow-2xs"
                          >
                            <option value="">-- Seleccionar --</option>
                            {estudiantes.map((est) => {
                              const yaAsignadoEnOtroLado = idsAsignados.includes(est.id) && estudianteSeleccionadoId !== est.id
                              return (
                                <option
                                  key={est.id}
                                  value={est.id}
                                  disabled={yaAsignadoEnOtroLado}
                                >
                                  {est.apellidos} {est.nombres} {yaAsignadoEnOtroLado ? ' (Ocupado)' : ''}
                                </option>
                              )
                            })}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* VISTA 2: COMISIÓN DE ASEO (CON OPCIÓN DE SUSPENDER / QUITAR DÍA SIN CLASES) */}
      {pestanaActiva === 'aseo' && (
        <div className="space-y-6">
          <div className="bg-indigo-50 border border-indigo-100 p-5 rounded-3xl flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <h2 className="text-sm font-bold text-indigo-950">
                Calendario Laborable ({rangoSemanaTexto}) • Ciclo Semana {semanaCiclo}
              </h2>
              <p className="text-xs text-indigo-800 mt-0.5">
                Rotación por bloques de 3 estudiantes sin repetir actividad durante 3 semanas. Si un día no hay clases, pulsa "Suspender día" en su tarjeta.
              </p>
            </div>

            <div className="flex gap-1.5 flex-wrap">
              {diasLaborablesSemana.map((d) => (
                <button
                  key={d.fechaISO}
                  type="button"
                  onClick={() => handleCambioFechaCalendario(d.fechaISO)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    d.suspendido
                      ? 'bg-rose-50 text-rose-700 border-rose-300 line-through'
                      : d.esDiaSeleccionado
                      ? 'bg-[#4b4c99] text-white border-[#4b4c99] shadow-2xs'
                      : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-100/50'
                  }`}
                >
                  {d.nombre.slice(0, 3)} {d.fechaTexto.slice(0, 5)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {diasLaborablesSemana.map(({ nombre, fechaISO, fechaTexto, banca, color, esDiaSeleccionado, suspendido, motivoSuspension }) => {
              const idsBanca = Object.values(distribucionAula[banca] || {})
              const listaEstBanca = idsBanca.map(id => estudiantes.find(e => e.id === id)).filter(Boolean)
              const { limpiezas, trapeadores, revisiones } = obtenerRolesRotados(listaEstBanca, semanaCiclo)

              return (
                <div
                  key={nombre}
                  className={`p-5 rounded-3xl border shadow-xs space-y-4 transition flex flex-col justify-between ${
                    suspendido
                      ? 'bg-rose-50/40 border-rose-300'
                      : esDiaSeleccionado
                      ? 'bg-white ring-2 ring-[#4b4c99] border-[#4b4c99]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-4">
                    <div className={`p-3 rounded-2xl text-center border ${suspendido ? 'bg-rose-100 border-rose-300 text-rose-900' : color}`}>
                      <h3 className="text-xs font-black uppercase">{nombre}</h3>
                      <p className="text-[11px] font-extrabold mt-0.5">{fechaTexto}</p>
                      <p className="text-[10px] font-bold mt-0.5 opacity-85">
                        {suspendido ? 'SIN CLASES' : `Hilera / Banca ${banca + 1}`}
                      </p>
                    </div>

                    {suspendido ? (
                      <div className="p-3 bg-white rounded-2xl border border-rose-200 space-y-2 text-center">
                        <span className="text-[10px] font-black uppercase text-rose-700 block">
                          Día Suspendido
                        </span>
                        <input
                          type="text"
                          value={motivoSuspension}
                          onChange={(e) => actualizarMotivoSuspension(fechaISO, e.target.value)}
                          placeholder="Motivo (ej: Feriado)"
                          className="w-full p-1.5 border border-rose-200 rounded-lg text-[10px] font-semibold text-slate-800 text-center outline-none"
                        />
                        <p className="text-[10px] text-slate-500">
                          Este día queda excluido del rol de aseo y de la hoja de firmas.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs">
                        <div>
                          <p className="font-bold text-slate-700 text-[10px] uppercase border-b border-slate-100 pb-1 mb-1">
                            Limpian (3):
                          </p>
                          {limpiezas.length === 0 ? <p className="text-[10px] text-slate-400 italic">Sin estudiantes</p> : (
                            <ul className="space-y-1">
                              {limpiezas.map((e, idx) => <li key={idx} className="text-[11px] font-semibold text-slate-800">- {e.apellidos} {e.nombres}</li>)}
                            </ul>
                          )}
                        </div>

                        <div>
                          <p className="font-bold text-slate-700 text-[10px] uppercase border-b border-slate-100 pb-1 mb-1">
                            Trapean Piso (3):
                          </p>
                          {trapeadores.length === 0 ? <p className="text-[10px] text-slate-400 italic">Sin estudiantes</p> : (
                            <ul className="space-y-1">
                              {trapeadores.map((e, idx) => <li key={idx} className="text-[11px] font-semibold text-slate-800">- {e.apellidos} {e.nombres}</li>)}
                            </ul>
                          )}
                        </div>

                        <div>
                          <p className="font-bold text-slate-700 text-[10px] uppercase border-b border-slate-100 pb-1 mb-1">
                            Verifican Bancas (3):
                          </p>
                          {revisiones.length === 0 ? <p className="text-[10px] text-slate-400 italic">Sin estudiantes</p> : (
                            <ul className="space-y-1">
                              {revisiones.map((e, idx) => <li key={idx} className="text-[11px] font-semibold text-slate-800">- {e.apellidos} {e.nombres}</li>)}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Botón para suspender o reactivar el día */}
                  <button
                    type="button"
                    onClick={() => toggleSuspenderDia(fechaISO, nombre, fechaTexto)}
                    className={`w-full py-2 px-3 rounded-xl text-[10px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                      suspendido
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                    }`}
                  >
                    {suspendido ? 'Reactivar Día de Clases' : 'Suspender Día (Sin Clases)'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* VISTA 3: FIRMAS DE CUMPLIMIENTO */}
      {pestanaActiva === 'firmas' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Hoja de Control y Firmas • Semana {semanaCiclo} ({rangoSemanaTexto})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Los días suspendidos se muestran como "SIN CLASES" y no exigen firma.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-200">
              <thead className="bg-slate-50 text-slate-900 font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-3 border border-slate-200 w-28 text-center">Día / Fecha</th>
                  <th className="p-3 border border-slate-200 w-44">Actividad Asignada</th>
                  <th className="p-3 border border-slate-200">Apellidos y Nombres</th>
                  <th className="p-3 border border-slate-200 text-center w-36">Estado</th>
                  <th className="p-3 border border-slate-200 text-center w-40">Firma</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {diasLaborablesSemana.map(({ nombre, fechaTexto, banca, suspendido, motivoSuspension }) => {
                  if (suspendido) {
                    return (
                      <tr key={nombre} className="bg-rose-50/70">
                        <td className="p-3 font-bold text-center border border-slate-200 text-rose-900">
                          <span className="block">{nombre}</span>
                          <span className="text-[10px] font-semibold">{fechaTexto}</span>
                        </td>
                        <td colSpan={4} className="p-3 text-center font-bold text-rose-800 border border-slate-200 uppercase text-[11px]">
                          SIN CLASES ({motivoSuspension})
                        </td>
                      </tr>
                    )
                  }

                  const idsBanca = Object.values(distribucionAula[banca] || {})
                  const listaEstBanca = idsBanca.map(id => estudiantes.find(e => e.id === id)).filter(Boolean)
                  const { limpiezas, trapeadores, revisiones } = obtenerRolesRotados(listaEstBanca, semanaCiclo)

                  const renderFilasGrupo = (grupo: any[], rol: string) => (
                    grupo.map((e, idx) => (
                      <tr key={`${nombre}-${rol}-${idx}`} className="hover:bg-slate-50">
                        <td className="p-2.5 font-bold text-center border border-slate-200 bg-slate-50/50">
                          {idx === 0 ? (
                            <>
                              <span className="block">{nombre}</span>
                              <span className="text-[10px] font-semibold text-slate-500">{fechaTexto}</span>
                            </>
                          ) : ''}
                        </td>
                        <td className="p-2.5 font-semibold text-slate-700 border border-slate-200">{idx === 0 ? rol : ''}</td>
                        <td className="p-2.5 font-bold text-slate-900 border border-slate-200">{e.apellidos} {e.nombres}</td>
                        <td className="p-2.5 text-center text-slate-500 border border-slate-200 font-medium">[ ] Cumplió</td>
                        <td className="p-2.5 border border-slate-200 text-center text-slate-300">________________</td>
                      </tr>
                    ))
                  )

                  return (
                    <Fragment key={nombre}>
                      {renderFilasGrupo(limpiezas, 'Limpian (3)')}
                      {renderFilasGrupo(trapeadores, 'Trapean (3)')}
                      {renderFilasGrupo(revisiones, 'Verifican Bancas (3)')}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VISTA 4: COMISIÓN DE ALIMENTACIÓN ESCOLAR (COLACIÓN EN PAREJAS POR ORDEN DE LISTA) */}
      {pestanaActiva === 'alimentacion' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Comisión de Alimentación Escolar (Colación) • {grado} "{paralelo}"
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Estudiantes organizados en orden de lista en parejas (grupos de 2). Selecciona la fecha laborable en la que cada grupo retira y reparte la colación.
              </p>
            </div>

            <div className="flex items-center gap-2 bg-slate-50 px-3.5 py-2 rounded-2xl border border-slate-200">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Fecha Inicio Rotación:</label>
              <input
                type="date"
                value={fechaSeleccionada}
                onChange={(e) => handleCambioFechaCalendario(e.target.value)}
                className="p-1.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none"
              />
            </div>
          </div>

          {parejasAlimentacion.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8 font-medium">
              No hay estudiantes activos registrados en este curso y paralelo.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-200">
                <thead className="bg-slate-50 text-slate-900 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-3 border border-slate-200 w-24 text-center">Grupo</th>
                    <th className="p-3 border border-slate-200 w-52 text-center">Fecha Asignada (Laborable)</th>
                    <th className="p-3 border border-slate-200 w-32 text-center">Día</th>
                    <th className="p-3 border border-slate-200">Estudiantes Responsables (Orden de Lista)</th>
                    <th className="p-3 border border-slate-200 w-44 text-center">Firma de Recepción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {parejasAlimentacion.map((pareja, idx) => {
                    const fechaGrupoISO = obtenerFechaPorDefectoGrupo(idx)
                    const fechaGrupoObj = parsearFechaLocal(fechaGrupoISO)
                    const diaGrupo = obtenerNombreDiaSemana(fechaGrupoObj)

                    return (
                      <tr key={pareja.numeroGrupo} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 border border-slate-200 text-center font-bold text-[#4b4c99] bg-indigo-50/30">
                          Pareja #{pareja.numeroGrupo}
                        </td>
                        <td className="p-3 border border-slate-200 text-center">
                          <input
                            type="date"
                            value={fechaGrupoISO}
                            onChange={(e) => handleCambioFechaAlimentacion(idx, e.target.value)}
                            className="p-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white outline-none focus:border-[#4b4c99]"
                          />
                        </td>
                        <td className="p-3 border border-slate-200 text-center font-bold text-slate-700">
                          {diaGrupo}
                        </td>
                        <td className="p-3 border border-slate-200 font-bold text-slate-900 space-y-1">
                          <div>1. {pareja.est1.apellidos} {pareja.est1.nombres}</div>
                          {pareja.est2 && (
                            <div>2. {pareja.est2.apellidos} {pareja.est2.nombres}</div>
                          )}
                        </td>
                        <td className="p-3 border border-slate-200 text-center text-slate-300">
                          ____________________
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}