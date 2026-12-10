'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

type CategoriaTipo = 'Todos' | 'Proyecto Interdisciplinar' | 'Piloto Zona 6' | 'Piloto Inicial'

interface ModalAlerta {
  tipo: 'info' | 'exito' | 'error'
  titulo: string
  mensaje: string
  accionTexto?: string
  onConfirmar?: () => void
}

const RUTA_VER_PROYECTO = '/docente/proyecto-interdisciplinar/ver'
const RUTA_VER_INICIAL = '/docente/planificadorinicial/ver'
const RUTA_VER_PILOTO = '/docente/planificadorpiloto/ver'

function detectarCategoria(plan: any): Exclude<CategoriaTipo, 'Todos'> {
  const asigUpper = (plan.asignatura || '').trim().toUpperCase()
  const tipoPlan = `${plan.tipo || ''} ${plan.tipo_modelo || ''}`.toLowerCase()

  if (
    asigUpper === 'PROYECTO INTERDISCIPLINAR' ||
    asigUpper.includes('INTERDISCIPLINAR') ||
    tipoPlan.includes('cnc_proyecto') ||
    tipoPlan.includes('interdisciplinar') ||
    (Array.isArray(plan.materias_participantes) && plan.materias_participantes.length > 1) ||
    (Array.isArray(plan.desglose_curricular_interdisciplinar) && plan.desglose_curricular_interdisciplinar.length > 0)
  ) {
    return 'Proyecto Interdisciplinar'
  }

  const nivelTexto = `${plan.subnivel || ''} ${plan.grado_curso || ''} ${plan.asignatura || ''}`.toLowerCase()
  if (
    nivelTexto.includes('inicial') ||
    nivelTexto.includes('preparatoria') ||
    nivelTexto.includes('1ro') ||
    nivelTexto.includes('1ero') ||
    nivelTexto.includes('subnivel 1') ||
    nivelTexto.includes('subnivel 2') ||
    nivelTexto.includes('identidad y autonomía') ||
    nivelTexto.includes('convivencia') ||
    nivelTexto.includes('expresión corporal y motricidad') ||
    nivelTexto.includes('currículo integrado')
  ) {
    return 'Piloto Inicial'
  }

  return 'Piloto Zona 6'
}

function obtenerEtiquetaVisibleCategoria(cat: Exclude<CategoriaTipo, 'Todos'>): {
  texto: string
  style: React.CSSProperties
} {
  if (cat === 'Proyecto Interdisciplinar') {
    // Turquesa / Esmeralda educativo: #45b3a5
    return {
      texto: 'PROYECTO INTERDISCIPLINAR',
      style: {
        backgroundColor: 'rgba(69, 179, 165, 0.16)',
        color: '#115e59',
        borderColor: 'rgba(69, 179, 165, 0.55)',
      },
    }
  }
  if (cat === 'Piloto Inicial') {
    // Amarillo / Ámbar: #f6c358
    return {
      texto: 'PLANIFICACIÓN INICIAL',
      style: {
        backgroundColor: 'rgba(246, 195, 88, 0.24)',
        color: '#3d2c02',
        borderColor: 'rgba(246, 195, 88, 0.75)',
      },
    }
  }
  // Azul / Índigo institucional: #4b4c99
  return {
    texto: 'CNC COMPETENCIAS',
    style: {
      backgroundColor: 'rgba(75, 76, 153, 0.12)',
      color: '#4b4c99',
      borderColor: 'rgba(75, 76, 153, 0.45)',
    },
  }
}

function obtenerUrlVerPlanificacion(plan: any, incluirOrigenComunidad = false): string {
  const cat = detectarCategoria(plan)
  const queryOrigen = incluirOrigenComunidad ? '&origen=comunidad' : ''

  if (cat === 'Proyecto Interdisciplinar') {
    return `${RUTA_VER_PROYECTO}?id=${plan.id}${queryOrigen}`
  }
  if (cat === 'Piloto Inicial') {
    return `${RUTA_VER_INICIAL}?id=${plan.id}${queryOrigen}`
  }
  return `${RUTA_VER_PILOTO}?id=${plan.id}&formato=oficial${queryOrigen}`
}

function formatearTrimestreCorto(valor: any): string {
  const txt = String(valor || '').trim().toLowerCase()
  if (!txt) return 'Trimestre 1'
  if (txt === '1' || txt.includes('primer') || txt.includes('trimestre 1') || txt.includes('1er')) {
    return 'Trimestre 1'
  }
  if (txt === '2' || txt.includes('segundo') || txt.includes('trimestre 2') || txt.includes('2do')) {
    return 'Trimestre 2'
  }
  if (txt === '3' || txt.includes('tercer') || txt.includes('trimestre 3') || txt.includes('3er')) {
    return 'Trimestre 3'
  }
  return String(valor).trim()
}

function formatearFechaCorta(fechaIso: string | null | undefined): string {
  if (!fechaIso) return 'Sin fecha'
  const fecha = new Date(fechaIso)
  if (isNaN(fecha.getTime())) return 'Sin fecha'
  return `${fecha.getDate()}/${fecha.getMonth() + 1}/${fecha.getFullYear()}`
}

function obtenerListaMaterias(plan: any): string {
  const cat = detectarCategoria(plan)

  if (cat === 'Proyecto Interdisciplinar') {
    const materiasSet = new Set<string>()

    if (Array.isArray(plan.materias_participantes)) {
      plan.materias_participantes.forEach((m: any) => {
        if (m) materiasSet.add(String(m).trim())
      })
    }

    if (materiasSet.size === 0 && Array.isArray(plan.bloques_competencias)) {
      plan.bloques_competencias.forEach((b: any) => {
        if (b?.asignatura) materiasSet.add(String(b.asignatura).trim())
      })
    }

    if (materiasSet.size === 0 && typeof plan.asignaturas_conexion === 'string' && plan.asignaturas_conexion.trim()) {
      plan.asignaturas_conexion
        .split(/[\n,]+/)
        .map((m: string) => m.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean)
        .forEach((m: string) => materiasSet.add(m))
    }

    if (materiasSet.size === 0 && typeof plan.competencia_especifica === 'string') {
      const matches = plan.competencia_especifica.match(/\[([^\]]+)\]/g)
      if (matches) {
        matches.forEach((m: string) => materiasSet.add(m.replace(/[\[\]]/g, '').trim()))
      }
    }

    if (materiasSet.size > 0) {
      return Array.from(materiasSet)
        .sort((a, b) => a.localeCompare(b, 'es'))
        .join(', ')
    }
    return 'Proyecto Interdisciplinar'
  }

  return plan.asignatura || 'Asignatura'
}

export default function BancoComunidadPage() {
  const router = useRouter()

  const [mounted, setMounted] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [clonandoId, setClonandoId] = useState<string | null>(null)
  const [usuarioAuthId, setUsuarioAuthId] = useState<string>('')
  const [docenteActual, setDocenteActual] = useState<any>(null)

  const [planesCompartidos, setPlanesCompartidos] = useState<any[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [categoriaFiltro, setCategoriaFiltro] = useState<CategoriaTipo>('Todos')
  const [asignaturaFiltro, setAsignaturaFiltro] = useState('Todas')
  const [gradoFiltro, setGradoFiltro] = useState('Todos')
  const [trimestreFiltro, setTrimestreFiltro] = useState('Todos')

  const [modalAlerta, setModalAlerta] = useState<ModalAlerta | null>(null)

  useEffect(() => {
    setMounted(true)
    cargarBancoComunidad()
  }, [])

  const cargarBancoComunidad = async () => {
    try {
      setCargando(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/')

      setUsuarioAuthId(user.id)

      const { data: doc } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()

      setDocenteActual(doc || { id: user.id })

      const { data, error } = await supabase
        .from('planificaciones_microcurriculares')
        .select('*')
        .eq('compartir_comunidad', true)
        .order('created_at', { ascending: false })

      if (!error && data) {
        setPlanesCompartidos(data)
      }
    } catch (err) {
      console.error('Error cargando Banco Colaborativo:', err)
    } finally {
      setCargando(false)
    }
  }

  const esPlanificacionPropia = (plan: any): boolean => {
    const idActual = (usuarioAuthId || docenteActual?.id || '').trim()
    const idPlan = String(plan?.docente_id || '').trim()
    return Boolean(idActual && idPlan && idActual === idPlan)
  }

  const handleVerPlanificacion = (plan: any) => {
    const urlDestino = obtenerUrlVerPlanificacion(plan, true)
    router.push(urlDestino)
  }

  const handleClonarPlanificacion = async (plan: any) => {
    const { data: { user } } = await supabase.auth.getUser()
    const idDocenteDestino = user?.id || usuarioAuthId || docenteActual?.id

    if (!idDocenteDestino) {
      setModalAlerta({
        tipo: 'error',
        titulo: 'Sesión no detectada',
        mensaje: 'Por favor vuelve a iniciar sesión para clonar planificaciones en tu cuenta.',
      })
      return
    }

    if (String(plan.docente_id || '').trim() === String(idDocenteDestino).trim()) {
      setModalAlerta({
        tipo: 'info',
        titulo: 'No se puede clonar',
        mensaje: 'Esta planificación te pertenece y no se puede clonar.',
        accionTexto: 'Ir a Mis Planificaciones',
        onConfirmar: () => {
          setModalAlerta(null)
          router.push('/docente/planificador')
        },
      })
      return
    }

    setClonandoId(plan.id)

    try {
      const nombreNuevoDueno =
        `${docenteActual?.nombres || ''} ${docenteActual?.apellidos || ''}`.trim() ||
        'Docente Educamet'

      const copiaProfunda = JSON.parse(JSON.stringify(plan))
      const {
        id,
        created_at,
        updated_at,
        copias_count,
        anio_lectivo,
        instituciones,
        ...camposHeredados
      } = copiaProfunda

      const payloadNuevoRegistro: Record<string, any> = {
        ...camposHeredados,
        docente_id: idDocenteDestino,
        institucion_id: docenteActual?.institucion_id || null,
        autor_nombre: nombreNuevoDueno,
        paralelo: plan.paralelo || 'A',
        titulo_sia: `${plan.titulo_sia || plan.asignatura || 'Planificación'} (Copia)`,
        compartir_comunidad: false,
        copias_count: 0,
      }

      const { data: nuevaPlanificacion, error: errorInsert } = await supabase
        .from('planificaciones_microcurriculares')
        .insert([payloadNuevoRegistro])
        .select('id')
        .single()

      if (errorInsert) {
        throw new Error(errorInsert.message || 'Error de permisos al guardar la copia en tu cuenta.')
      }

      if (!nuevaPlanificacion?.id) {
        throw new Error('La base de datos no confirmó la creación de la copia.')
      }

      await supabase.rpc('incrementar_copias_microcurricular', { plan_uuid: plan.id })

      setPlanesCompartidos((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, copias_count: (p.copias_count || 0) + 1 } : p))
      )

      const urlAbrirCopia = obtenerUrlVerPlanificacion({ ...plan, id: nuevaPlanificacion.id }, false)

      setModalAlerta({
        tipo: 'exito',
        titulo: '¡Planificación clonada con éxito!',
        mensaje: 'La planificación se ha copiado correctamente a tu banco personal. La planificación original permanece intacta.',
        accionTexto: 'Abrir mi planificación',
        onConfirmar: () => {
          setModalAlerta(null)
          router.push(urlAbrirCopia)
        },
      })
    } catch (err: any) {
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al clonar',
        mensaje: err.message || 'No se pudo copiar la planificación a tu cuenta.',
      })
    } finally {
      setClonandoId(null)
    }
  }

  const limpiarTodosFiltros = () => {
    setBusqueda('')
    setCategoriaFiltro('Todos')
    setAsignaturaFiltro('Todas')
    setGradoFiltro('Todos')
    setTrimestreFiltro('Todos')
  }

  const asignaturasUnicas = Array.from(
    new Set(
      planesCompartidos
        .map((p) => p.asignatura)
        .filter((a) => a && a !== 'PROYECTO INTERDISCIPLINAR')
    )
  )
  const gradosUnicos = Array.from(new Set(planesCompartidos.map((p) => p.grado_curso).filter(Boolean)))

  const planesFiltrados = planesCompartidos.filter((plan) => {
    const cat = detectarCategoria(plan)
    const trimNormalizado = formatearTrimestreCorto(plan.trimestre)

    const cumpleCategoria = categoriaFiltro === 'Todos' || cat === categoriaFiltro
    const cumpleAsig = asignaturaFiltro === 'Todas' || plan.asignatura === asignaturaFiltro
    const cumpleGrado = gradoFiltro === 'Todos' || plan.grado_curso === gradoFiltro
    const cumpleTrimestre = trimestreFiltro === 'Todos' || trimNormalizado === trimestreFiltro

    const q = busqueda.toLowerCase().trim()
    const titulo = (plan.titulo_sia || '').toLowerCase()
    const materiasTexto = obtenerListaMaterias(plan).toLowerCase()
    const desc = (plan.descripcion_sia || '').toLowerCase()
    const comp = (plan.competencia_especifica || '').toLowerCase()
    const autor = (plan.autor_nombre || '').toLowerCase()
    const cumpleTexto =
      !q ||
      titulo.includes(q) ||
      materiasTexto.includes(q) ||
      desc.includes(q) ||
      comp.includes(q) ||
      autor.includes(q)

    return cumpleCategoria && cumpleAsig && cumpleGrado && cumpleTrimestre && cumpleTexto
  })

  const chipsActivos: { etiqueta: string; onQuitar: () => void }[] = []
  if (categoriaFiltro !== 'Todos') {
    chipsActivos.push({ etiqueta: categoriaFiltro, onQuitar: () => setCategoriaFiltro('Todos') })
  }
  if (trimestreFiltro !== 'Todos') {
    chipsActivos.push({ etiqueta: trimestreFiltro, onQuitar: () => setTrimestreFiltro('Todos') })
  }
  if (asignaturaFiltro !== 'Todas') {
    chipsActivos.push({ etiqueta: asignaturaFiltro, onQuitar: () => setAsignaturaFiltro('Todas') })
  }
  if (gradoFiltro !== 'Todos') {
    chipsActivos.push({ etiqueta: gradoFiltro, onQuitar: () => setGradoFiltro('Todos') })
  }
  if (busqueda.trim()) {
    chipsActivos.push({ etiqueta: `“${busqueda.trim()}”`, onQuitar: () => setBusqueda('') })
  }

  if (cargando) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">
            Cargando Banco Colaborativo Educamet...
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-12 font-sans selection:bg-[#4b4c99] selection:text-white">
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

      {/* CABECERA */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span
            style={{ color: '#4b4c99', backgroundColor: 'rgba(75, 76, 153, 0.08)', borderColor: 'rgba(75, 76, 153, 0.2)' }}
            className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border inline-block mb-1.5"
          >
            Red Colaborativa Docente • Ecuador
          </span>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Banco de Planificaciones Compartidas
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            Proyectos Interdisciplinares, Planificaciones Piloto Zona 6 y Piloto Inicial compartidos por colegas del país.
          </p>
        </div>

        <button
          onClick={() => router.push('/docente/planificador')}
          className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition cursor-pointer shrink-0"
        >
          ← Mis Planificaciones
        </button>
      </div>

      {/* PESTAÑAS POR MODELO COMPARTIDO */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2 overflow-x-auto">
        {(['Todos', 'Proyecto Interdisciplinar', 'Piloto Zona 6', 'Piloto Inicial'] as CategoriaTipo[]).map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoriaFiltro(cat)}
            className={`py-2.5 px-4 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
              categoriaFiltro === cat
                ? 'bg-[#4b4c99] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* BARRA DE BÚSQUEDA, SELECTORES Y CHIPS ADICIONALES */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Buscar por título, materia, competencia o docente
            </label>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Ej: Guardianes del Agua, Ciencias Naturales, fracciones..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:border-[#4b4c99] outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Asignatura</label>
            <select
              value={asignaturaFiltro}
              onChange={(e) => setAsignaturaFiltro(e.target.value)}
              className="w-full p-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white outline-none cursor-pointer"
            >
              <option value="Todas">Todas las Asignaturas</option>
              {asignaturasUnicas.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Grado / Nivel</label>
            <select
              value={gradoFiltro}
              onChange={(e) => setGradoFiltro(e.target.value)}
              className="w-full p-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white outline-none cursor-pointer"
            >
              <option value="Todos">Todos los Grados</option>
              {gradosUnicos.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#4b4c99] uppercase mb-1">Trimestre</label>
            <select
              value={trimestreFiltro}
              onChange={(e) => setTrimestreFiltro(e.target.value)}
              className="w-full p-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white outline-none focus:border-[#4b4c99] cursor-pointer"
            >
              <option value="Todos">Todos los Trimestres</option>
              <option value="Trimestre 1">Trimestre 1</option>
              <option value="Trimestre 2">Trimestre 2</option>
              <option value="Trimestre 3">Trimestre 3</option>
            </select>
          </div>
        </div>

        {/* Chips rápidos adicionales de Trimestre */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1 shrink-0">
              Acceso rápido:
            </span>
            {(['Todos', 'Trimestre 1', 'Trimestre 2', 'Trimestre 3'] as const).map((trim) => {
              const activa = trimestreFiltro === trim
              return (
                <button
                  type="button"
                  key={trim}
                  onClick={() => setTrimestreFiltro(trim)}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer border ${
                    activa
                      ? 'bg-[#4b4c99] text-white border-[#4b4c99] shadow-2xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#4b4c99]/40 hover:bg-indigo-50/40'
                  }`}
                >
                  {trim === 'Todos' ? 'Todos los trimestres' : trim}
                </button>
              )
            })}
          </div>

          {/* Chips activos removibles cuando hay algún filtro aplicado */}
          {chipsActivos.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {chipsActivos.map((chip, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={chip.onQuitar}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-[#4b4c99] border border-indigo-200/80 font-bold text-[11px] transition cursor-pointer"
                >
                  <span>{chip.etiqueta}</span>
                  <span className="font-black text-xs leading-none">×</span>
                </button>
              ))}
              <button
                type="button"
                onClick={limpiarTodosFiltros}
                className="px-2 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-900 underline cursor-pointer"
              >
                Limpiar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* GRID DE 3 EN 3 COLUMNAS COMPACTAS */}
      {planesFiltrados.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-3xl border border-slate-200/80 shadow-xs space-y-2">
          <p className="text-slate-700 font-bold text-sm">
            No se encontraron planificaciones compartidas con estos filtros.
          </p>
          <p className="text-xs text-slate-400">
            Cuando tú u otros docentes marquen «Sí, compartir», aparecerán automáticamente aquí.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {planesFiltrados.map((plan) => {
            const cat = detectarCategoria(plan)
            const badgeCat = obtenerEtiquetaVisibleCategoria(cat)
            const trimTexto = formatearTrimestreCorto(plan.trimestre).toUpperCase()
            const anioTexto = docenteActual?.instituciones?.anio_lectivo_activo || '2026-2027'
            const tituloLimpio = (plan.titulo_sia || plan.asignatura || 'Planificación')
              .replace(/^["“]+|["”]+$/g, '')
              .toUpperCase()
            const numSemanas = Number(plan.no_semanas) || (Array.isArray(plan.semanas) ? plan.semanas.length : 1)
            const paraleloTexto = (plan.paralelo || 'A').trim()
            const materiasLista = obtenerListaMaterias(plan)
            const fechaCreado = formatearFechaCorta(plan.created_at)
            const esMia = esPlanificacionPropia(plan)

            return (
              <div
                key={plan.id}
                className="bg-white rounded-[26px] border border-slate-200/85 p-5 shadow-[0_6px_24px_rgb(0,0,0,0.03)] hover:shadow-md transition flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold text-slate-400 tracking-wide">
                      {anioTexto}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        style={badgeCat.style}
                        className="px-2.5 py-0.5 rounded-lg border font-black text-[10px] uppercase tracking-wider"
                      >
                        {badgeCat.texto}
                      </span>
                      <span
                        style={{
                          backgroundColor: 'rgba(222, 88, 96, 0.12)',
                          color: '#9f1239',
                          borderColor: 'rgba(222, 88, 96, 0.35)',
                        }}
                        className="px-2.5 py-0.5 rounded-lg border font-black text-[10px] uppercase tracking-wider"
                      >
                        {trimTexto}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-black text-slate-900 text-xs sm:text-[13px] leading-snug tracking-tight line-clamp-2 min-h-[2.4rem]">
                    “{tituloLimpio}”
                  </h3>

                  <p className="text-[11px] text-slate-600 font-medium">
                    Curso:{' '}
                    <strong className="font-black text-slate-900">
                      {plan.grado_curso} "{paraleloTexto}"
                    </strong>{' '}
                    ({numSemanas} {numSemanas === 1 ? 'Semana' : 'Semanas'})
                  </p>

                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    Materias: {materiasLista}
                  </p>

                  <div className="pt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                    <span>Creado: {fechaCreado}</span>
                    {plan.autor_nombre && (
                      <span className="font-sans text-[10px] text-slate-400 font-semibold truncate max-w-[52%]">
                        Por: {plan.autor_nombre}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center gap-2">
                  {esMia ? (
                    <button
                      type="button"
                      onClick={() => handleClonarPlanificacion(plan)}
                      className="flex-1 py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-[#4b4c99] border border-indigo-200 font-black text-[11px] rounded-xl transition cursor-pointer text-center truncate"
                    >
                      Te pertenece
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleClonarPlanificacion(plan)}
                      disabled={clonandoId === plan.id}
                      style={{ backgroundColor: '#4b4c99' }}
                      className="flex-1 py-2.5 px-3 text-white font-black text-[11px] rounded-xl shadow-xs hover:opacity-95 active:scale-[0.99] transition cursor-pointer disabled:opacity-50 text-center truncate"
                    >
                      {clonandoId === plan.id ? 'Clonando...' : 'Clonar planificación'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleVerPlanificacion(plan)}
                    className="py-2.5 px-3.5 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black text-[11px] rounded-xl transition cursor-pointer shrink-0"
                  >
                    Ver planificación
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}