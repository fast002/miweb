'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'

interface TutorialSistema {
  id: string
  titulo: string
  descripcion: string | null
  categoria: string
  youtube_url: string
  youtube_id: string
  duracion: string | null
  orden: number | null
  activo: boolean | null
  created_at: string | null
}

interface ResumenAulaExtra {
  faltasHoy: number
  atrasosHoy: number
  totalPlanificaciones: number
  totalNee: number
  incidenciasRecientes: { id: string; titulo: string; detalle: string; fecha?: string }[]
}

interface AlertaEstudiante {
  id: string
  apellidos: string
  nombres: string
  grado_curso: string
  paralelo: string
  jornada?: string
  trimestreEtiqueta: string
  promedio: number
}

type FiltroTrimestre = 'Todos' | 'Trimestre 1' | 'Trimestre 2' | 'Trimestre 3'

function normalizarTrimestre(valor: any): Exclude<FiltroTrimestre, 'Todos'> {
  const txt = String(valor || '').trim().toLowerCase()
  if (txt === '2' || txt.includes('segundo') || txt.includes('trimestre 2') || txt.includes('2do') || txt.includes('2°')) {
    return 'Trimestre 2'
  }
  if (txt === '3' || txt.includes('tercer') || txt.includes('trimestre 3') || txt.includes('3er') || txt.includes('3°')) {
    return 'Trimestre 3'
  }
  return 'Trimestre 1'
}

export default function DocenteDashboardPage() {
  const router = useRouter()

  const [mounted, setMounted] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [docenteInfo, setDocenteInfo] = useState<any>(null)
  const [institucionNombre, setInstitucionNombre] = useState('')
  const [anioActivo, setAnioActivo] = useState('')
  const [misAsignaciones, setMisAsignaciones] = useState<any[]>([])

  // Datos base para recalcular alertas al cambiar de trimestre
  const [estudiantesActivos, setEstudiantesActivos] = useState<any[]>([])
  const [calificacionesDocente, setCalificacionesDocente] = useState<any[]>([])
  const [materiasDocente, setMateriasDocente] = useState<string[]>([])
  const [trimestreAlerta, setTrimestreAlerta] = useState<FiltroTrimestre>('Todos')

  const [resumenAula, setResumenAula] = useState<ResumenAulaExtra>({
    faltasHoy: 0,
    atrasosHoy: 0,
    totalPlanificaciones: 0,
    totalNee: 0,
    incidenciasRecientes: [],
  })

  const [nuevoTutorial, setNuevoTutorial] = useState<TutorialSistema | null>(null)
  const [mostrarAlertaTutorial, setMostrarAlertaTutorial] = useState(false)

  useEffect(() => {
    setMounted(true)
    cargarDatosDocente()
  }, [])

  const verificarNuevoTutorial = async (userId: string) => {
    try {
      const { data: tuts, error } = await supabase
        .from('tutoriales_sistema')
        .select('*')
        .eq('activo', true)
        .order('created_at', { ascending: false })
        .limit(1)

      if (error || !tuts || tuts.length === 0) return

      const ultimo = tuts[0] as TutorialSistema
      const fechaCreacion = ultimo.created_at ? new Date(ultimo.created_at).getTime() : Date.now()
      const hace7Dias = Date.now() - 7 * 24 * 60 * 60 * 1000
      const claveVista = `educamet_tutorial_visto_${userId}_${ultimo.id}`
      const yaLoVio = typeof window !== 'undefined' && window.localStorage.getItem(claveVista) === 'true'

      if (!isNaN(fechaCreacion) && fechaCreacion >= hace7Dias && !yaLoVio) {
        setNuevoTutorial(ultimo)
        setMostrarAlertaTutorial(true)
      }
    } catch (err) {
      console.error('Error consultando tutoriales_sistema:', err)
    }
  }

  const cerrarAlertaTutorial = (irATutoriales: boolean) => {
    if (nuevoTutorial && docenteInfo?.id && typeof window !== 'undefined') {
      window.localStorage.setItem(`educamet_tutorial_visto_${docenteInfo.id}_${nuevoTutorial.id}`, 'true')
    }
    setMostrarAlertaTutorial(false)
    if (irATutoriales) {
      router.push('/docente/tutoriales')
    }
  }

  const cargarPulsoAula = async (userId: string, institucionId: string, anioInstitucion: string) => {
    let faltasHoy = 0
    let atrasosHoy = 0
    let totalPlanificaciones = 0
    let totalNee = 0
    const incidenciasRecientes: { id: string; titulo: string; detalle: string; fecha?: string }[] = []

    try {
      const { count } = await supabase
        .from('planificaciones_microcurriculares')
        .select('*', { count: 'exact', head: true })
        .eq('docente_id', userId)
      if (typeof count === 'number') totalPlanificaciones = count
    } catch {}

    try {
      const hoyISO = new Date().toISOString().slice(0, 10)
      const resAsis = await supabase
        .from('asistencia')
        .select('estado, tipo, fecha')
        .eq('docente_id', userId)
        .eq('fecha', hoyISO)

      const filas = !resAsis.error && resAsis.data ? resAsis.data : []
      if (filas.length > 0) {
        filas.forEach((f: any) => {
          const val = String(f.estado || f.tipo || '').toLowerCase()
          if (val.includes('falta') || val.includes('ausente') || val === 'f') faltasHoy++
          if (val.includes('atraso') || val.includes('tarde') || val === 'a') atrasosHoy++
        })
      }
    } catch {}

    try {
      let qNee = supabase
        .from('nee_estudiantes')
        .select('*', { count: 'exact', head: true })
        .eq('institucion_id', institucionId)
      if (anioInstitucion) qNee = qNee.eq('anio_lectivo', anioInstitucion)
      const { count } = await qNee
      if (typeof count === 'number') totalNee = count
    } catch {}

    try {
      const { data: disc } = await supabase
        .from('disciplina')
        .select('*')
        .eq('docente_id', userId)
        .order('created_at', { ascending: false })
        .limit(4)

      if (disc && disc.length > 0) {
        disc.forEach((d: any, idx: number) => {
          incidenciasRecientes.push({
            id: d.id || String(idx),
            titulo: d.motivo || d.tipo_falta || d.categoria || 'Registro disciplinario',
            detalle: d.observacion || d.descripcion || d.detalle || 'Seguimiento registrado en el aula',
            fecha: d.fecha || (d.created_at ? new Date(d.created_at).toLocaleDateString('es-EC') : undefined),
          })
        })
      }
    } catch {}

    setResumenAula({
      faltasHoy,
      atrasosHoy,
      totalPlanificaciones,
      totalNee,
      incidenciasRecientes,
    })
  }

  const cargarDatosDocente = async () => {
    try {
      setCargando(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/')

      await verificarNuevoTutorial(user.id)

      const { data: doc } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()

      if (doc) {
        setDocenteInfo(doc)
        setInstitucionNombre(doc.instituciones?.nombre_institucion || 'Unidad Educativa')
        const anioInstitucion = doc.instituciones?.anio_lectivo_activo || ''
        setAnioActivo(anioInstitucion)

        await cargarPulsoAula(doc.id, doc.institucion_id, anioInstitucion)

        const { data: asigs } = await supabase
          .from('docente_asignaciones')
          .select('*')
          .eq('docente_id', doc.id)
          .eq('anio_lectivo', anioInstitucion)

        if (asigs) {
          setMisAsignaciones(asigs)

          if (asigs.length > 0) {
            const institucionId = doc.institucion_id
            const cursosDocente = Array.from(new Set(asigs.map(a => a.grado_curso).filter(Boolean)))
            const listaMaterias = Array.from(new Set(asigs.map(a => a.asignatura.trim().toUpperCase()).filter(Boolean)))
            setMateriasDocente(listaMaterias)

            let queryEsts = supabase
              .from('estudiantes')
              .select('*')
              .eq('institucion_id', institucionId)
              .eq('estado', 'activo')

            if (anioInstitucion) queryEsts = queryEsts.eq('anio_lectivo', anioInstitucion)
            if (cursosDocente.length > 0) queryEsts = queryEsts.in('grado_curso', cursosDocente)

            const { data: ests } = await queryEsts
            if (ests) setEstudiantesActivos(ests)

            let queryCals = supabase
              .from('calificaciones')
              .select('*')
              .eq('docente_id', doc.id)

            if (anioInstitucion) queryCals = queryCals.eq('anio_lectivo', anioInstitucion)

            const { data: cals } = await queryCals
            if (cals) setCalificacionesDocente(cals)
          }
        }
      }
    } catch (err) {
      console.error('Error cargando dashboard docente:', err)
    } finally {
      setCargando(false)
    }
  }

  // Cálculo de alertas (< 8.0) filtrado por trimestre seleccionado
  const calcularAlertasPorTrimestre = (filtro: FiltroTrimestre): AlertaEstudiante[] => {
    if (estudiantesActivos.length === 0 || calificacionesDocente.length === 0) return []

    const alertas: AlertaEstudiante[] = []

    estudiantesActivos.forEach((est) => {
      const registrosBase = calificacionesDocente.filter((c) =>
        c.estudiante_id === est.id &&
        c.trimestre !== 'SUPLETORIO' &&
        materiasDocente.includes((c.asignatura || '').trim().toUpperCase())
      )

      if (registrosBase.length === 0) return

      if (filtro === 'Todos') {
        const notasBase10: number[] = []
        const trimestresEnAlerta: string[] = []

        ;(['Trimestre 1', 'Trimestre 2', 'Trimestre 3'] as const).forEach((trimNombre) => {
          const regsTrim = registrosBase.filter((r) => normalizarTrimestre(r.trimestre) === trimNombre)
          const notasTrim: number[] = []

          regsTrim.forEach((reg) => {
            const insumos = [reg.insumo_1, reg.insumo_2, reg.insumo_3, reg.insumo_4]
              .map(Number)
              .filter((n) => !isNaN(n) && n > 0)

            if (reg.refuerzo_pedagogico && Number(reg.refuerzo_pedagogico) > 0) {
              insumos.push(Number(reg.refuerzo_pedagogico))
            }

            const evalProyecto = Number(reg.proyecto_interdisciplinar) || 0
            const evalEstructurada = Number(reg.evaluacion_estructurada) || 0
            const tieneSumativa = evalProyecto > 0 || evalEstructurada > 0

            if (tieneSumativa) {
              const promTrimestral = Number(reg.promedio_parcial) || 0
              if (promTrimestral > 0) notasTrim.push(promTrimestral)
            } else if (insumos.length > 0) {
              const promFormativoPuro = insumos.reduce((a, b) => a + b, 0) / insumos.length
              if (promFormativoPuro > 0) notasTrim.push(promFormativoPuro)
            }
          })

          if (notasTrim.length > 0) {
            const promT = Number((notasTrim.reduce((a, b) => a + b, 0) / notasTrim.length).toFixed(2))
            notasBase10.push(promT)
            if (promT < 8.0) trimestresEnAlerta.push(trimNombre.replace('Trimestre ', 'T'))
          }
        })

        if (notasBase10.length > 0) {
          const promedioGeneral = Number((notasBase10.reduce((a, b) => a + b, 0) / notasBase10.length).toFixed(2))
          if (promedioGeneral < 8.0 && promedioGeneral > 0) {
            alertas.push({
              ...est,
              trimestreEtiqueta: trimestresEnAlerta.length > 0 ? trimestresEnAlerta.join(', ') : 'General',
              promedio: promedioGeneral,
            })
          }
        }
      } else {
        const regsTrim = registrosBase.filter((r) => normalizarTrimestre(r.trimestre) === filtro)
        const notasTrim: number[] = []

        regsTrim.forEach((reg) => {
          const insumos = [reg.insumo_1, reg.insumo_2, reg.insumo_3, reg.insumo_4]
            .map(Number)
            .filter((n) => !isNaN(n) && n > 0)

          if (reg.refuerzo_pedagogico && Number(reg.refuerzo_pedagogico) > 0) {
            insumos.push(Number(reg.refuerzo_pedagogico))
          }

          const evalProyecto = Number(reg.proyecto_interdisciplinar) || 0
          const evalEstructurada = Number(reg.evaluacion_estructurada) || 0
          const tieneSumativa = evalProyecto > 0 || evalEstructurada > 0

          if (tieneSumativa) {
            const promTrimestral = Number(reg.promedio_parcial) || 0
            if (promTrimestral > 0) notasTrim.push(promTrimestral)
          } else if (insumos.length > 0) {
            const promFormativoPuro = insumos.reduce((a, b) => a + b, 0) / insumos.length
            if (promFormativoPuro > 0) notasTrim.push(promFormativoPuro)
          }
        })

        if (notasTrim.length > 0) {
          const promedioTrim = Number((notasTrim.reduce((a, b) => a + b, 0) / notasTrim.length).toFixed(2))
          if (promedioTrim < 8.0 && promedioTrim > 0) {
            alertas.push({
              ...est,
              trimestreEtiqueta: filtro.replace('Trimestre ', 'T'),
              promedio: promedioTrim,
            })
          }
        }
      }
    })

    return alertas
  }

  const estudiantesRiesgo = calcularAlertasPorTrimestre(trimestreAlerta)
  const totalEstudiantes = estudiantesActivos.length
  const cantidadAlerta = estudiantesRiesgo.length
  const cantidadSinAlerta = Math.max(0, totalEstudiantes - cantidadAlerta)

  const porcentajeAlerta = totalEstudiantes > 0
    ? Number(((cantidadAlerta / totalEstudiantes) * 100).toFixed(1))
    : 0
  const porcentajeSinAlerta = totalEstudiantes > 0
    ? Number((100 - porcentajeAlerta).toFixed(1))
    : 0

  // Geometría SVG accesible y de alto contraste (radio 44, circunferencia ≈ 276.46)
  const radioPie = 44
  const circunferencia = 2 * Math.PI * radioPie
  const gapEntreSegmentos = totalEstudiantes > 0 && porcentajeAlerta > 0 && porcentajeSinAlerta > 0 ? 6 : 0
  const trazoAlerta = Math.max(0, (porcentajeAlerta / 100) * circunferencia - gapEntreSegmentos)
  const trazoSinAlerta = Math.max(0, (porcentajeSinAlerta / 100) * circunferencia - gapEntreSegmentos)

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Panel Docente...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 w-full pb-12 selection:bg-[#f6c358]/30 selection:text-slate-950 font-sans">

      {/* MODAL FLOTANTE DE NUEVO TUTORIAL / ACTUALIZACIÓN DEL SISTEMA */}
      {mostrarAlertaTutorial && nuevoTutorial && mounted && createPortal(
        <div
          onClick={() => cerrarAlertaTutorial(false)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-4 transition-all duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[32px] max-w-md w-full p-7 md:p-8 shadow-2xl border border-slate-200/90 text-center space-y-5 animate-in zoom-in-95 duration-200"
          >
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#f6c358]/20 text-[#966b14] border border-[#f6c358]/50 flex items-center justify-center shadow-2xs">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <span className="inline-block px-3 py-0.5 rounded-full bg-[#4b4c99]/10 text-[#4b4c99] font-black text-[10px] uppercase tracking-wider">
                  Nueva actualización
                </span>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-bold text-[10px]">
                  {nuevoTutorial.categoria || 'General'}
                </span>
                {nuevoTutorial.duracion && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono font-bold text-[10px]">
                    {nuevoTutorial.duracion}
                  </span>
                )}
              </div>

              <h3 className="text-base font-black text-slate-900 tracking-tight uppercase">
                {nuevoTutorial.titulo}
              </h3>

              <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                {nuevoTutorial.descripcion || 'Se ha publicado un nuevo tutorial en el sistema para ayudarte con las herramientas docentes.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => cerrarAlertaTutorial(false)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                Más tarde
              </button>
              <button
                type="button"
                onClick={() => cerrarAlertaTutorial(true)}
                style={{ backgroundColor: '#4b4c99' }}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-black text-xs uppercase tracking-wider hover:opacity-95 transition shadow-sm cursor-pointer"
              >
                Ver tutorial
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 1. CABECERA DE BIENVENIDA + PULSO RÁPIDO DEL AULA */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <span
              style={{ color: '#4b4c99', backgroundColor: 'rgba(75, 76, 153, 0.08)', borderColor: 'rgba(75, 76, 153, 0.2)' }}
              className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border shadow-2xs inline-block"
            >
              Periodo Lectivo: {anioActivo || 'Sin periodo activo'}
            </span>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
              ¡Bienvenido/a, Prof. {docenteInfo?.nombres} {docenteInfo?.apellidos}!
            </h1>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              {institucionNombre} • Resumen en tiempo real de tu aula
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/docente/comunidad"
              className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-bold text-xs transition"
            >
              Banco Comunidad
            </Link>
            <Link
              href="/docente/tutoriales"
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition"
            >
              Tutoriales
            </Link>
          </div>
        </div>

        {/* Métricas clave del aula al iniciar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
          <div className="bg-slate-50 px-3.5 py-3 rounded-2xl border border-slate-200/80">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Mis Alumnos</p>
            <p className="text-base font-black text-slate-900 mt-0.5">{totalEstudiantes}</p>
          </div>

          <div
            style={{ backgroundColor: 'rgba(200, 35, 51, 0.07)', borderColor: 'rgba(200, 35, 51, 0.3)' }}
            className="px-3.5 py-3 rounded-2xl border"
          >
            <p className="text-[10px] font-extrabold text-[#b91c1c] uppercase tracking-wider">
              Alerta (&lt; 8.0) • {trimestreAlerta === 'Todos' ? 'General' : trimestreAlerta.replace('Trimestre ', 'T')}
            </p>
            <p className="text-base font-black text-[#b91c1c] mt-0.5">
              {cantidadAlerta} <span className="text-xs font-extrabold">({porcentajeAlerta}%)</span>
            </p>
          </div>

          <div className="bg-slate-50 px-3.5 py-3 rounded-2xl border border-slate-200/80">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Faltas / Atrasos Hoy</p>
            <p className="text-base font-black text-slate-900 mt-0.5">
              {resumenAula.faltasHoy} <span className="text-xs font-semibold text-slate-500">/ {resumenAula.atrasosHoy}</span>
            </p>
          </div>

          <div className="bg-slate-50 px-3.5 py-3 rounded-2xl border border-slate-200/80">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Planificaciones</p>
            <p className="text-base font-black text-[#4b4c99] mt-0.5">{resumenAula.totalPlanificaciones}</p>
          </div>

          <div className="bg-slate-50 px-3.5 py-3 rounded-2xl border border-slate-200/80 col-span-2 sm:col-span-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Registros NEE</p>
            <p className="text-base font-black text-[#0f766e] mt-0.5">{resumenAula.totalNee}</p>
          </div>
        </div>
      </div>

      {/* 2. TARJETAS DE ACCESOS RÁPIDOS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        <Link
          href="/docente/calificaciones"
          className="group bg-white p-6 rounded-3xl border border-slate-200/80 shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col justify-between"
        >
          <div>
            <div
              style={{ backgroundColor: '#4b4c99' }}
              className="w-12 h-12 rounded-2xl text-white flex items-center justify-center mb-4 shadow-sm group-hover:scale-105 transition-transform"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path>
              </svg>
            </div>
            <h2 className="font-bold text-slate-900 text-sm tracking-tight group-hover:text-[#4b4c99] transition-colors">Calificaciones</h2>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed font-medium">Registrar notas, tareas, lecciones y evaluaciones sumativas.</p>
          </div>
          <div style={{ color: '#4b4c99' }} className="mt-4 flex items-center text-[11px] font-bold gap-1">
            <span>Acceder al módulo</span> →
          </div>
        </Link>

        <Link
          href="/docente/asistencia"
          className="group bg-white p-6 rounded-3xl border border-slate-200/80 shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col justify-between"
        >
          <div>
            <div
              style={{ backgroundColor: '#0f766e' }}
              className="w-12 h-12 rounded-2xl text-white flex items-center justify-center mb-4 shadow-sm group-hover:scale-105 transition-transform"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012-2m-6 9l2 2 4-4"></path>
              </svg>
            </div>
            <h2 className="font-bold text-slate-900 text-sm tracking-tight group-hover:text-[#0f766e] transition-colors">Control de Asistencia</h2>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed font-medium">Llevar el registro diario de faltas y atrasos.</p>
          </div>
          <div style={{ color: '#0f766e' }} className="mt-4 flex items-center text-[11px] font-bold gap-1">
            <span>Acceder al módulo</span> →
          </div>
        </Link>

        <Link
          href="/docente/planificador"
          className="group bg-white p-6 rounded-3xl border border-slate-200/80 shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col justify-between"
        >
          <div>
            <div
              style={{ backgroundColor: '#4b4c99' }}
              className="w-12 h-12 rounded-2xl text-white flex items-center justify-center mb-4 shadow-sm group-hover:scale-105 transition-transform"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
              </svg>
            </div>
            <h2 className="font-bold text-slate-900 text-sm tracking-tight group-hover:text-[#4b4c99] transition-colors">Planificador Curricular</h2>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed font-medium">Crear planificaciones regulares y piloto por competencias.</p>
          </div>
          <div style={{ color: '#4b4c99' }} className="mt-4 flex items-center text-[11px] font-bold gap-1">
            <span>Acceder al módulo</span> →
          </div>
        </Link>

        <Link
          href="/docente/disciplina"
          className="group bg-white p-6 rounded-3xl border border-slate-200/80 shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col justify-between"
        >
          <div>
            <div
              style={{ backgroundColor: '#f6c358', color: '#3d2c02' }}
              className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 shadow-sm group-hover:scale-105 transition-transform font-black"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
              </svg>
            </div>
            <h2 className="font-bold text-slate-900 text-sm tracking-tight group-hover:text-[#966b14] transition-colors">Control Disciplina</h2>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed font-medium">Registrar incidencias, reportes verbales y méritos estudiantiles.</p>
          </div>
          <div style={{ color: '#966b14' }} className="mt-4 flex items-center text-[11px] font-bold gap-1">
            <span>Acceder al módulo</span> →
          </div>
        </Link>

      </div>

      {/* 3. SECCIÓN DE ALERTAS POR TRIMESTRE, GRÁFICO ACCESIBLE Y CURSOS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Panel de Alertas por Trimestre (< 8.0) + Gráfico de Alta Visibilidad */}
        <div className="bg-white rounded-3xl border-2 border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4 lg:col-span-1">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="font-black text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                Alertas (&lt; 8.0) por Trimestre
              </h2>
              <span className="text-[11px] text-slate-600 font-semibold">Selecciona un trimestre para ver su detalle</span>
            </div>
            <span
              className="font-black text-xs px-3 py-1 rounded-xl bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5]"
            >
              {porcentajeAlerta}%
            </span>
          </div>

          {/* Selector de Trimestre de Alto Contraste */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Filtrar alertas por trimestre">
            {(['Todos', 'Trimestre 1', 'Trimestre 2', 'Trimestre 3'] as FiltroTrimestre[]).map((trim) => {
              const activo = trimestreAlerta === trim
              const etiquetaCorta = trim === 'Todos' ? 'Todos' : trim.replace('Trimestre ', 'Trim. ')
              return (
                <button
                  key={trim}
                  type="button"
                  onClick={() => setTrimestreAlerta(trim)}
                  className={`py-2 px-2.5 rounded-xl text-[11px] font-black transition cursor-pointer border text-center ${
                    activo
                      ? 'bg-[#4b4c99] text-white border-[#4b4c99] shadow-xs'
                      : 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {etiquetaCorta}
                </button>
              )
            })}
          </div>

          {/* GRÁFICO DE PASTEL + BARRA DE ALTA VISIBILIDAD */}
          <div className="bg-slate-50 rounded-2xl p-4 border-2 border-slate-200 space-y-3.5">
            <div className="flex items-center gap-4">
              <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 110 110" className="w-28 h-28 -rotate-90" aria-label="Gráfico de estudiantes en alerta">
                  {/* Fondo neutro */}
                  <circle
                    cx="55"
                    cy="55"
                    r={radioPie}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="18"
                  />
                  {/* Segmento Sin Alerta (>= 8.0) */}
                  {totalEstudiantes > 0 && porcentajeSinAlerta > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={radioPie}
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth="18"
                      strokeDasharray={`${trazoSinAlerta} ${circunferencia}`}
                      strokeDashoffset={-trazoAlerta}
                    />
                  )}
                  {/* Segmento En Alerta (< 8.0) */}
                  {totalEstudiantes > 0 && porcentajeAlerta > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={radioPie}
                      fill="none"
                      stroke="#c82333"
                      strokeWidth="18"
                      strokeDasharray={`${trazoAlerta} ${circunferencia}`}
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-sm font-black text-slate-950">{porcentajeAlerta}%</span>
                  <span className="text-[10px] font-black text-[#b91c1c] uppercase">Alerta</span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5">
                <div className="bg-white p-2.5 rounded-xl border border-[#fca5a5] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-extrabold text-slate-900 text-xs">
                    <span className="w-3.5 h-3.5 rounded-sm bg-[#c82333] inline-block shrink-0" aria-hidden="true"></span>
                    <span>En alerta (&lt; 8.0)</span>
                  </span>
                  <span className="font-black text-slate-950 text-xs whitespace-nowrap">
                    {cantidadAlerta} ({porcentajeAlerta}%)
                  </span>
                </div>

                <div className="bg-white p-2.5 rounded-xl border border-[#99f6e4] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-extrabold text-slate-900 text-xs">
                    <span className="w-3.5 h-3.5 rounded-sm bg-[#0f766e] inline-block shrink-0" aria-hidden="true"></span>
                    <span>Sin alerta (&ge; 8.0)</span>
                  </span>
                  <span className="font-black text-slate-950 text-xs whitespace-nowrap">
                    {cantidadSinAlerta} ({porcentajeSinAlerta}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Barra horizontal de apoyo visual */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-700">
                <span>Proporción sobre {totalEstudiantes} alumnos</span>
                <span>{trimestreAlerta === 'Todos' ? 'Todos los trimestres' : trimestreAlerta}</span>
              </div>
              <div className="w-full h-3.5 rounded-full bg-[#0f766e] overflow-hidden flex border border-slate-300">
                <div
                  className="bg-[#c82333] h-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, porcentajeAlerta))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Lista de Estudiantes en Alerta para el Trimestre Elegido */}
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {estudiantesRiesgo.length === 0 ? (
              <div className="text-center py-6 bg-slate-50 rounded-2xl border border-slate-200">
                <p className="text-xs font-black text-[#0f766e]">¡Sin alertas en {trimestreAlerta === 'Todos' ? 'el periodo' : trimestreAlerta}!</p>
                <p className="text-xs text-slate-600 mt-1 px-4 font-semibold">
                  No hay estudiantes con promedio inferior a 8.0 en este filtro.
                </p>
              </div>
            ) : (
              estudiantesRiesgo.map((alerta) => (
                <div
                  key={`${alerta.id}-${alerta.trimestreEtiqueta}`}
                  className="p-3 rounded-2xl bg-[#fff5f5] border-2 border-[#fecaca] flex justify-between items-center gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-black text-slate-950 text-xs truncate">
                      {alerta.apellidos} {alerta.nombres}
                    </p>
                    <p className="text-[11px] text-slate-700 font-bold mt-0.5">
                      {alerta.grado_curso} "{alerta.paralelo}" • <span className="text-[#4b4c99]">{alerta.trimestreEtiqueta}</span>
                    </p>
                  </div>
                  <span className="font-black text-xs px-3 py-1 rounded-xl bg-[#c82333] text-white shrink-0">
                    {alerta.promedio.toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Columna derecha: Mis Asignaciones + Novedades / Disciplina Reciente */}
        <div className="space-y-6 lg:col-span-2">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
              <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                Mis Cursos y Asignaturas Asignadas
              </h2>
              <span
                style={{ color: '#4b4c99', backgroundColor: 'rgba(75, 76, 153, 0.08)', borderColor: 'rgba(75, 76, 153, 0.2)' }}
                className="font-bold text-[10px] px-2.5 py-0.5 rounded-lg border"
              >
                {misAsignaciones.length} Cursos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
              {misAsignaciones.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 col-span-full font-medium">No tienes asignaturas registradas para este periodo.</p>
              ) : (
                misAsignaciones.map((asig) => (
                  <div key={asig.id} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/60 shadow-2xs flex justify-between items-center transition-all hover:bg-slate-100/70">
                    <div>
                      <p className="font-bold text-slate-900 text-xs uppercase tracking-tight">{asig.asignatura}</p>
                      <p className="text-[11px] text-slate-500 font-semibold mt-0.5">{asig.grado_curso} "{asig.paralelo}" • {asig.jornada || 'Matutina'}</p>
                    </div>
                    <span
                      style={{ color: '#0f766e', backgroundColor: 'rgba(15, 118, 110, 0.1)', borderColor: 'rgba(15, 118, 110, 0.3)' }}
                      className="font-bold text-[10px] px-2.5 py-1 rounded-xl border"
                    >
                      Activo
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Actividad reciente de disciplina / seguimiento */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-3.5">
            <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
              <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                Seguimiento Reciente del Aula
              </h2>
              <Link href="/docente/disciplina" className="text-[11px] font-bold text-[#4b4c99] hover:underline">
                Ver disciplina →
              </Link>
            </div>

            {resumenAula.incidenciasRecientes.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center font-medium">
                Sin novedades disciplinarias recientes registradas.
              </p>
            ) : (
              <div className="space-y-2">
                {resumenAula.incidenciasRecientes.map((item) => (
                  <div key={item.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/60 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{item.titulo}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{item.detalle}</p>
                    </div>
                    {item.fecha && (
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">{item.fecha}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  )
}