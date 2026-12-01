'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

const CUENTAS_BANCARIAS = [
  { banco: 'Cooperativa JEP', tipo: 'Ahorros', numero: '406161358000' },
  { banco: 'Banco Austro', tipo: 'Ahorros', numero: '3000910057' },
  { banco: 'CB Cooperativa', tipo: 'Ahorros', numero: '020101041676' },
  { banco: 'Jardín Azuayo', tipo: 'Ahorros', numero: '2888410' },
  { banco: 'Banco Pichincha', tipo: 'Ahorros', numero: '2202202117' },
  { banco: 'Ban Guayaquil', tipo: 'Ahorros', numero: '0026627384' },
  { banco: 'Produbanco', tipo: 'Ahorros', numero: '20059569563' },
]

const PASOS_GENERACION_IA = [
  { hasta: 22, texto: 'Leyendo saberes e indicadores del trimestre…' },
  { hasta: 45, texto: 'Recortando saberes al número de semanas…' },
  { hasta: 68, texto: 'Redactando la situación de aprendizaje…' },
  { hasta: 88, texto: 'Armando inicio, desarrollo y cierre…' },
  { hasta: 96, texto: 'Ajustando recursos y evaluación…' },
]

export default function PlanificadorInicialPreparatoria() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get('id')

  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)

  // Cuota global compartida entre todos los planificadores: 10/día y 60/mes + créditos extra
  const LIMITE_DIARIO = 10
  const LIMITE_MENSUAL_BASE = 60
  const PRECIO_CREDITO = 0.15

  const [planificacionesHoy, setPlanificacionesHoy] = useState(0)
  const [planificacionesMes, setPlanificacionesMes] = useState(0)
  const [creditosExtraMes, setCreditosExtraMes] = useState(0)

  // Estados Modal Compra de Créditos
  const [mostrarModalCompra, setMostrarModalCompra] = useState(false)
  const [cantidadCompra, setCantidadCompra] = useState(20)
  const [metodoPagoCompra, setMetodoPagoCompra] = useState<'TRANSFERENCIA' | 'DEUNA_QR'>('TRANSFERENCIA')
  const [referenciaCompra, setReferenciaCompra] = useState('')
  const [archivoComprobante, setArchivoComprobante] = useState<File | null>(null)
  const [enviandoCompra, setEnviandoCompra] = useState(false)
  const [mensajeCompra, setMensajeCompra] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [cuentaCopiada, setCuentaCopiada] = useState('')

  const [gradoSeleccionado, setGradoSeleccionado] = useState('1ero Grado EGB')
  const [ambitoSeleccionado, setAmbitoSeleccionado] = useState('Currículo Integrado Preparatoria')
  const [paraleloSeleccionado, setParaleloSeleccionado] = useState('A')

  const ambitosPorGrado: Record<string, string[]> = {
    'Inicial 1': [
      'Identidad y Autonomía',
      'Convivencia',
      'Relaciones con el Medio Natural y Cultural',
      'Relaciones Lógico-Matemáticas',
      'Comprensión y Expresión del Lenguaje',
      'Expresión Artística',
      'Expresión Corporal y Motricidad',
      'Currículo Integrado Inicial'
    ],
    'Inicial 2': [
      'Identidad y Autonomía',
      'Convivencia',
      'Relaciones con el Medio Natural y Cultural',
      'Relaciones Lógico-Matemáticas',
      'Comprensión y Expresión del Lenguaje',
      'Expresión Artística',
      'Expresión Corporal y Motricidad',
      'Currículo Integrado Inicial'
    ],
    '1ero Grado EGB': [
      'Currículo Integrado Preparatoria',
      'Educación Cultural y Artística (ECA)',
      'Educación Física',
      'Inglés'
    ],
    'Preparatoria': [
      'Currículo Integrado Preparatoria',
      'Educación Cultural y Artística (ECA)',
      'Educación Física',
      'Inglés'
    ]
  }

  const [registrosCurriculares, setRegistrosCurriculares] = useState<any[]>([])
  const [competenciasDisponibles, setCompetenciasDisponibles] = useState<string[]>([])
  const [cargandoCurriculo, setCargandoCurriculo] = useState(false)

  const [form, setForm] = useState({
    trimestre: 'Primer Trimestre',
    noSemanas: '8',
    noNinos: '20',
    tituloSia: '',
    descripcionSia: '',
    asignaturasConexion: '- Identidad y Autonomía\n- Convivencia\n- Expresión Artística',
    competenciaEspecifica: ''
  })

  const [bloquesCompetencias, setBloquesCompetencias] = useState([
    {
      id: 1,
      competencia: '',
      indicadoresDisponibles: [] as string[],
      declarativosDisponibles: [] as string[],
      procedimentalesDisponibles: [] as string[],
      actitudinalesDisponibles: [] as string[],
      indicadoresSeleccionados: [] as string[],
      declarativosSeleccionados: [] as string[],
      procedimentalesSeleccionados: [] as string[],
      actitudinalesSeleccionados: [] as string[]
    }
  ])

  const [mostrarIndicadoresManuales, setMostrarIndicadoresManuales] = useState(false)
  const [formatoImpresion, setFormatoImpresion] = useState<'oficial_inicial' | 'horizontal_inicial'>('horizontal_inicial')

  const [semanas, setSemanas] = useState(
    Array.from({ length: 8 }, (_, i) => ({
      numero: i + 1,
      tema: `Experiencia de Aprendizaje ${i + 1}`,
      indicador: '',
      metodologia: 'ABP / Aprendizaje Experiencial y Juego-Trabajo',
      inicio: '',
      desarrollo: '',
      cierre: '',
      recursos: 'Material concreto, rincones de juego-trabajo, láminas, recursos lúdicos.',
      tecnica: 'Observación sistemática',
      instrumento: 'Lista de cotejo / Registro anecdótico'
    }))
  )

  // Estado de carga con progreso del 0 al 100 %
  const [generandoIA, setGenerandoIA] = useState(false)
  const [progresoIA, setProgresoIA] = useState(0)
  const [mensajeEstadoIA, setMensajeEstadoIA] = useState(PASOS_GENERACION_IA[0].texto)
  const intervaloProgresoRef = useRef<NodeJS.Timeout | null>(null)

  const iniciarProgresoVisual = () => {
    setProgresoIA(2)
    setMensajeEstadoIA(PASOS_GENERACION_IA[0].texto)

    if (intervaloProgresoRef.current) clearInterval(intervaloProgresoRef.current)

    intervaloProgresoRef.current = setInterval(() => {
      setProgresoIA((prev) => {
        if (prev >= 96) return 96
        const incremento = prev < 45 ? 2 : prev < 75 ? 1.5 : 0.8
        const siguiente = Math.min(96, Number((prev + incremento).toFixed(1)))

        const pasoActual =
          PASOS_GENERACION_IA.find((p) => siguiente <= p.hasta) ||
          PASOS_GENERACION_IA[PASOS_GENERACION_IA.length - 1]
        setMensajeEstadoIA(pasoActual.texto)

        return siguiente
      })
    }, 650)
  }

  const detenerProgresoVisual = (exito: boolean) => {
    if (intervaloProgresoRef.current) {
      clearInterval(intervaloProgresoRef.current)
      intervaloProgresoRef.current = null
    }
    if (exito) {
      setMensajeEstadoIA('Ajustando recursos y evaluación…')
      setProgresoIA(100)
    } else {
      setProgresoIA(0)
    }
  }

  useEffect(() => {
    return () => {
      if (intervaloProgresoRef.current) clearInterval(intervaloProgresoRef.current)
    }
  }, [])

  const gradosInicialPrepDisponibles = ['Inicial 1', 'Inicial 2', '1ero Grado EGB', 'Preparatoria']

  useEffect(() => {
    cargarDatosDocente()
  }, [])

  useEffect(() => {
    if (gradoSeleccionado && ambitoSeleccionado) {
      cargarCurriculoDesdeBD()
    }
  }, [ambitoSeleccionado, gradoSeleccionado])

  // Consulta unificada de consumo diario (10) y mensual (60 + créditos extra) en toda la tabla
  const consultarCuotasConsumo = async (userId: string) => {
    try {
      const ahora = new Date()
      const inicioDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 0, 0, 0).toISOString()
      const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1, 0, 0, 0).toISOString()

      const [{ count: countDia }, { count: countMes }, { data: docData }] = await Promise.all([
        supabase
          .from('planificaciones_microcurriculares')
          .select('*', { count: 'exact', head: true })
          .eq('docente_id', userId)
          .gte('created_at', inicioDia),
        supabase
          .from('planificaciones_microcurriculares')
          .select('*', { count: 'exact', head: true })
          .eq('docente_id', userId)
          .gte('created_at', inicioMes),
        supabase
          .from('docentes')
          .select('creditos_extra_mes')
          .eq('id', userId)
          .maybeSingle(),
      ])

      const dia = countDia ?? 0
      const mes = countMes ?? 0
      const extra = Number(docData?.creditos_extra_mes || 0)

      setPlanificacionesHoy(dia)
      setPlanificacionesMes(mes)
      setCreditosExtraMes(extra)

      return { dia, mes, extra }
    } catch (e) {
      console.error('Error al consultar cuotas:', e)
      return { dia: 0, mes: 0, extra: 0 }
    }
  }

  const cargarDatosDocente = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    await consultarCuotasConsumo(user.id)

    const { data: doc } = await supabase
      .from('docentes')
      .select('*, instituciones(*)')
      .eq('id', user.id)
      .single()

    if (doc) {
      setDocente(doc)
      setInstitucion(doc.institutions || doc.instituciones)
      setCreditosExtraMes(Number(doc.creditos_extra_mes || 0))
    }
  }

  const cargarCurriculoDesdeBD = async () => {
    if (!gradoSeleccionado || !ambitoSeleccionado) return
    setCargandoCurriculo(true)
    try {
      const gradoBusqueda = gradoSeleccionado === '1ero Grado EGB' ? 'Preparatoria' : gradoSeleccionado
      const { data, error } = await supabase
        .from('matriz_curricular_oficial')
        .select('*')
        .eq('asignatura', ambitoSeleccionado)
        .eq('grado_curso', gradoBusqueda)

      if (error) throw error

      if (data && data.length > 0) {
        setRegistrosCurriculares(data)
        const compsUnicas = Array.from(new Set(data.map(d => d.competencia)))
        setCompetenciasDisponibles(compsUnicas)

        if (compsUnicas.length > 0) {
          actualizarBloqueCompetencia(bloquesCompetencias[0].id, compsUnicas[0], data)
        }
      } else {
        setRegistrosCurriculares([])
        setCompetenciasDisponibles([])
      }
    } catch (e: any) {
      console.error('Error cargando currículo:', e.message || e)
    } finally {
      setCargandoCurriculo(false)
    }
  }

  const actualizarBloqueCompetencia = (bloqueId: number, competenciaTexto: string, fuenteDatos = registrosCurriculares) => {
    const registrosDeCompetencia = fuenteDatos.filter(d => d.competencia === competenciaTexto)
    const extraerListaUnica = (campo: string) => {
      const todos = registrosDeCompetencia.flatMap(d => {
        const val = d[campo]
        if (!val) return []
        return typeof val === 'string' ? val.split('\n').map(s => s.trim()).filter(Boolean) : [val]
      })
      return Array.from(new Set(todos))
    }

    setBloquesCompetencias(prev => prev.map(b => {
      if (b.id === bloqueId) {
        return {
          ...b,
          competencia: competenciaTexto,
          indicadoresDisponibles: extraerListaUnica('indicador'),
          declarativosDisponibles: extraerListaUnica('declarativo'),
          procedimentalesDisponibles: extraerListaUnica('procedimental'),
          actitudinalesDisponibles: extraerListaUnica('actitudinal'),
          indicadoresSeleccionados: [],
          declarativosSeleccionados: [],
          procedimentalesSeleccionados: [],
          actitudinalesSeleccionados: []
        }
      }
      return b
    }))
  }

  const agregarBloqueCompetencia = () => {
    const primeraComp = competenciasDisponibles[0] || ''
    const nuevoId = Date.now()
    setBloquesCompetencias([
      ...bloquesCompetencias,
      {
        id: nuevoId,
        competencia: primeraComp,
        indicadoresDisponibles: [],
        declarativosDisponibles: [],
        procedimentalesDisponibles: [],
        actitudinalesDisponibles: [],
        indicadoresSeleccionados: [],
        declarativosSeleccionados: [],
        procedimentalesSeleccionados: [],
        actitudinalesSeleccionados: []
      }
    ])
    if (primeraComp) actualizarBloqueCompetencia(nuevoId, primeraComp)
  }

  const eliminarBloqueCompetencia = (id: number) => {
    if (bloquesCompetencias.length === 1) return
    setBloquesCompetencias(bloquesCompetencias.filter(b => b.id !== id))
  }

  const toggleSeleccion = (bloqueId: number, campo: 'indicadoresSeleccionados' | 'declarativosSeleccionados' | 'procedimentalesSeleccionados' | 'actitudinalesSeleccionados', valor: string) => {
    setBloquesCompetencias(prev => prev.map(b => {
      if (b.id === bloqueId) {
        const listaActual = b[campo]
        const existe = listaActual.includes(valor)
        const nuevaLista = existe ? listaActual.filter(item => item !== valor) : [...listaActual, valor]
        return { ...b, [campo]: nuevaLista }
      }
      return b
    }))
  }

  const handleNoSemanasChange = (nuevoValor: string) => {
    const num = parseInt(nuevoValor) || 8
    const cantidad = Math.max(1, Math.min(12, num))
    setForm(prev => ({ ...prev, noSemanas: cantidad.toString() }))
    
    setSemanas(prev => {
      if (cantidad === prev.length) return prev
      if (cantidad > prev.length) {
        const extra = Array.from({ length: cantidad - prev.length }, (_, i) => ({
          numero: prev.length + i + 1,
          tema: `Experiencia de Aprendizaje ${prev.length + i + 1}`,
          indicador: '',
          metodologia: 'ABP / Aprendizaje Experiencial y Juego-Trabajo',
          inicio: '',
          desarrollo: '',
          cierre: '',
          recursos: 'Material concreto, rincones de juego-trabajo, láminas, recursos lúdicos.',
          tecnica: 'Observación sistemática',
          instrumento: 'Lista de cotejo / Registro anecdótico'
        }))
        return [...prev, ...extra]
      } else {
        return prev.slice(0, cantidad)
      }
    })
  }

  const handleGradoChange = (nuevoGrado: string) => {
    setGradoSeleccionado(nuevoGrado)
    const ambitosDelGrado = ambitosPorGrado[nuevoGrado] || []
    if (ambitosDelGrado.length > 0) {
      setAmbitoSeleccionado(ambitosDelGrado[0])
    } else {
      setAmbitoSeleccionado('')
    }
  }

  const handleEnviarCompraCreditos = async (e: React.FormEvent) => {
    e.preventDefault()
    setMensajeCompra(null)
    setEnviandoCompra(true)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Sesión no válida. Vuelve a iniciar sesión.')

      if (!archivoComprobante) {
        throw new Error('Debes adjuntar la imagen o captura del comprobante de pago.')
      }

      if (!archivoComprobante.type.startsWith('image/')) {
        throw new Error('El comprobante debe ser una imagen válida (PNG, JPG o WEBP).')
      }

      if (archivoComprobante.size > 6 * 1024 * 1024) {
        throw new Error('La imagen del comprobante no debe superar los 6 MB.')
      }

      const refLimpia = referenciaCompra.replace(/[^a-zA-Z0-9\-_]/g, '').trim()
      if (refLimpia.length < 4) {
        throw new Error('Ingresa el número completo de comprobante o referencia.')
      }

      const ext = archivoComprobante.name.split('.').pop()?.toLowerCase() || 'png'
      const nombreArchivo = `creditos-${session.user.id}-${Date.now()}.${ext}`

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('comprobantes')
        .upload(nombreArchivo, archivoComprobante, { upsert: false })

      if (uploadError) {
        throw new Error(`No se pudo subir el comprobante: ${uploadError.message}`)
      }

      const { data: urlData } = supabase.storage
        .from('comprobantes')
        .getPublicUrl(uploadData.path)

      const res = await fetch('/api/creditos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          cantidadCreditos: cantidadCompra,
          metodoPago: metodoPagoCompra,
          referenciaPago: refLimpia,
          comprobanteUrl: urlData.publicUrl,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al registrar la compra.')

      setMensajeCompra({ tipo: 'exito', texto: data.mensaje })
      setReferenciaCompra('')
      setArchivoComprobante(null)
    } catch (err: any) {
      setMensajeCompra({ tipo: 'error', texto: err.message })
    } finally {
      setEnviandoCompra(false)
    }
  }

  const generarYGuardarPlanificacion = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      alert('No hay una sesión activa.')
      return
    }

    // Verificación global de cuotas (10 diarias / 60 mensuales + extra)
    const { dia, mes, extra } = await consultarCuotasConsumo(user.id)
    const limiteMensualTotal = LIMITE_MENSUAL_BASE + extra

    if (dia >= LIMITE_DIARIO) {
      alert(`Has alcanzado el límite diario de ${LIMITE_DIARIO} planificaciones por día en tu cuenta. Podrás generar más mañana.`)
      return
    }

    if (mes >= limiteMensualTotal) {
      setMostrarModalCompra(true)
      return
    }

    if (generandoIA) return
    setGenerandoIA(true)
    iniciarProgresoVisual()

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 240000)

    try {
      const res = await fetch('/api/generar-plan', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          tipoModelo: 'secuencia_inicial_preparatoria',
          asignatura: ambitoSeleccionado,
          subnivel: gradoSeleccionado.includes('Inicial') ? 'Educación Inicial' : 'Educación General Básica (Preparatoria)',
          grado: gradoSeleccionado,
          trimestre: form.trimestre,
          noSemanas: parseInt(form.noSemanas) || 8,
          bloquesManuales: bloquesCompetencias,
          formatoImpresion: formatoImpresion
        })
      })

      clearTimeout(timeoutId)

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `Error del servidor (${res.status}). Intenta nuevamente.`)
      }

      const data = await res.json()
      if (data.error) throw new Error(data.error)

      const semanasRespuesta = data.semanas || data.planificacion || (Array.isArray(data) ? data : null)

      const semanasGeneradas = Array.isArray(semanasRespuesta) && semanasRespuesta.length > 0 
        ? semanasRespuesta.map((s: any, idx: number) => {
            const txtInicio = s.sugerenciasInicio || s.inicio || s.actividadesInicio || s.experienciaInicio || ''
            const txtDesarrollo = s.sugerenciasDesarrollo || s.desarrollo || s.actividadesDesarrollo || s.experienciaDesarrollo || ''
            const txtCierre = s.sugerenciasCierre || s.cierre || s.actividadesCierre || s.experienciaCierre || ''

            return {
              numero: s.numero || (idx + 1),
              tema: s.temaSemana || s.tema || `Experiencia ${idx + 1}`,
              competencia: s.competencia || '',
              codigoIndicador: s.codigoIndicador || '',
              indicador: s.indicador || s.codigoIndicador || '',
              declarativo: s.declarativo || '',
              procedimental: s.procedimental || '',
              actitudinal: s.actitudinal || '',
              metodologia: s.metodologia || 'Juego-Trabajo / Aprendizaje Experiencial / ABP infantil',
              inicio: String(txtInicio).trim(),
              desarrollo: String(txtDesarrollo).trim(),
              cierre: String(txtCierre).trim(),
              recursos: s.recursos || 'Material concreto, juguetes, recursos lúdicos del entorno.',
              tecnica: s.tecnica || 'Observación sistemática',
              instrumento: s.instrumento || 'Lista de cotejo / Registro anecdótico'
            }
          })
        : semanas

      const paraleloSeguro = (paraleloSeleccionado || 'A').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2) || 'A'

      const datosPlan = {
        docente_id: user.id,
        institucion_id: docente?.institucion_id,
        asignatura: ambitoSeleccionado,
        subnivel: gradoSeleccionado.includes('Inicial') ? 'Educación Inicial' : 'Preparatoria',
        grado_curso: gradoSeleccionado,
        paralelo: paraleloSeguro,
        trimestre: form.trimestre,
        no_semanas: form.noSemanas,
        no_ninos: form.noNinos,
        titulo_sia: data.tituloSia || form.tituloSia,
        descripcion_sia: data.descripcionSia || form.descripcionSia,
        asignaturas_conexion: data.asignaturasConexion || form.asignaturasConexion,
        competencia_especifica: bloquesCompetencias.map(b => b.competencia).filter(Boolean).join(' | '),
        bloques_competencias: bloquesCompetencias,
        semanas: semanasGeneradas
      }

      let queryRes = null
      if (planId) {
        queryRes = await supabase
          .from('planificaciones_microcurriculares')
          .update(datosPlan)
          .eq('id', planId)
          .eq('docente_id', user.id)
          .select()
          .single()
      } else {
        queryRes = await supabase
          .from('planificaciones_microcurriculares')
          .insert([datosPlan])
          .select()
          .single()
      }

      if (queryRes.error) throw queryRes.error

      detenerProgresoVisual(true)
      setPlanificacionesHoy(prev => prev + 1)
      setPlanificacionesMes(prev => prev + 1)

      const nuevoId = queryRes.data.id
      setTimeout(() => {
        router.push(`/docente/planificadorpiloto/ver?id=${nuevoId}&formato=horizontal`)
      }, 450)

    } catch (e: any) {
      clearTimeout(timeoutId)
      detenerProgresoVisual(false)
      if (e.name === 'AbortError') {
        alert('La generación tardó más de lo esperado en responder. Tu cupo NO fue consumido; por favor intenta nuevamente.')
      } else {
        alert('Error al generar planificación: ' + e.message + ' (Tu cupo no fue consumido).')
      }
      setGenerandoIA(false)
    }
  }

  const limiteMensualTotal = LIMITE_MENSUAL_BASE + creditosExtraMes
  const cuposRestantesDia = Math.max(0, LIMITE_DIARIO - planificacionesHoy)
  const cuposRestantesMes = Math.max(0, limiteMensualTotal - planificacionesMes)
  const cupoAgotado = cuposRestantesDia === 0 || cuposRestantesMes === 0
  const progresoRedondeado = Math.round(progresoIA)

  return (
    <div className="planificador-app bg-slate-100 min-h-screen p-6 font-sans relative selection:bg-[#4b4c99] selection:text-white">
      
      {/* VENTANA FLOTANTE DE PROGRESO 0 % A 100 % */}
      {generandoIA && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4">
          <div className="bg-white p-8 rounded-[32px] shadow-2xl border border-slate-200 max-w-md w-full text-center space-y-5">
            <div className="w-16 h-16 bg-indigo-50 text-[#4b4c99] rounded-2xl mx-auto flex items-center justify-center border border-indigo-100 shadow-2xs">
              <span className="text-lg font-black">{progresoRedondeado}%</span>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-black text-slate-900 text-sm uppercase tracking-wider">
                Diseñando Experiencia de Aprendizaje Infantil
              </h3>
              <p className="text-xs text-[#4b4c99] font-bold min-h-[1.25rem] transition-all duration-300">
                {mensajeEstadoIA}
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-full bg-slate-100 h-3.5 rounded-full overflow-hidden border border-slate-200 p-0.5">
                <div
                  style={{
                    width: `${progresoRedondeado}%`,
                    backgroundColor: progresoRedondeado === 100 ? '#45b3a5' : '#4b4c99',
                  }}
                  className="h-full rounded-full transition-all duration-500 ease-out"
                />
              </div>

              <div className="text-left bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80 space-y-1.5">
                {PASOS_GENERACION_IA.map((paso, idx) => {
                  const completado = progresoRedondeado > paso.hasta || progresoRedondeado === 100
                  const activo = !completado && mensajeEstadoIA === paso.texto
                  return (
                    <div key={idx} className="flex items-center gap-2 text-[11px]">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          completado
                            ? 'bg-[#45b3a5]'
                            : activo
                            ? 'bg-[#4b4c99] animate-ping'
                            : 'bg-slate-300'
                        }`}
                      />
                      <span
                        className={
                          completado
                            ? 'text-slate-500 line-through font-medium'
                            : activo
                            ? 'text-slate-900 font-black'
                            : 'text-slate-400 font-medium'
                        }
                      >
                        {paso.texto}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL COMPRA DE CRÉDITOS EXTRA ($0.15 POR PLANIFICACIÓN) */}
      {mostrarModalCompra && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] max-w-2xl w-full p-6 md:p-8 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="flex justify-between items-start border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#f6c358]/30 text-slate-900">
                  Ampliación de Cupo Mensual • $0.15 por planificación
                </span>
                <h2 className="text-lg font-black text-slate-900 mt-1.5">
                  Comprar Planificaciones Adicionales
                </h2>
              </div>
              <button
                onClick={() => {
                  setMostrarModalCompra(false)
                  setMensajeCompra(null)
                }}
                className="text-slate-400 hover:text-slate-700 font-black text-sm px-2.5 py-1 rounded-xl bg-slate-100 cursor-pointer"
              >
                Cerrar
              </button>
            </div>

            {mensajeCompra ? (
              <div className={`p-5 rounded-2xl border text-xs font-bold space-y-3 ${
                mensajeCompra.tipo === 'exito'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border-rose-200'
              }`}>
                <p>{mensajeCompra.texto}</p>
                {mensajeCompra.tipo === 'exito' && (
                  <button
                    onClick={() => {
                      setMostrarModalCompra(false)
                      setMensajeCompra(null)
                    }}
                    style={{ backgroundColor: '#4b4c99' }}
                    className="px-5 py-2.5 text-white rounded-xl font-black text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Entendido
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleEnviarCompraCreditos} className="space-y-5 text-xs">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="font-black text-slate-700 uppercase text-[11px]">
                      ¿Cuántas planificaciones adicionales deseas añadir?
                    </label>
                    <span className="text-xs font-black text-[#4b4c99]">
                      $0.15 USD c/u
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[10, 20, 50, 100].map((pack) => (
                      <button
                        type="button"
                        key={pack}
                        onClick={() => setCantidadCompra(pack)}
                        className={`py-2.5 rounded-xl font-black text-xs border transition cursor-pointer ${
                          cantidadCompra === pack
                            ? 'bg-[#4b4c99] text-white border-[#4b4c99]'
                            : 'bg-white text-slate-800 border-slate-300 hover:border-[#4b4c99]'
                        }`}
                      >
                        +{pack} (${(pack * PRECIO_CREDITO).toFixed(2)})
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-600">Cantidad exacta:</span>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={cantidadCompra}
                        onChange={(e) => setCantidadCompra(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-24 p-2 border-2 border-slate-300 rounded-xl font-black text-slate-900 text-center bg-white outline-none focus:border-[#4b4c99]"
                      />
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase">Total a Depositar</span>
                      <span className="text-xl font-black text-[#4b4c99]">
                        ${(cantidadCompra * PRECIO_CREDITO).toFixed(2)} USD
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMetodoPagoCompra('TRANSFERENCIA')}
                    className={`p-3 rounded-2xl border-2 font-black text-xs uppercase transition cursor-pointer ${
                      metodoPagoCompra === 'TRANSFERENCIA'
                        ? 'border-[#4b4c99] bg-[#4b4c99]/10 text-[#4b4c99]'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Transferencia / Depósito
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetodoPagoCompra('DEUNA_QR')}
                    className={`p-3 rounded-2xl border-2 font-black text-xs uppercase transition cursor-pointer ${
                      metodoPagoCompra === 'DEUNA_QR'
                        ? 'border-[#45b3a5] bg-[#45b3a5]/10 text-[#2e857a]'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Pago QR DeUna
                  </button>
                </div>

                {metodoPagoCompra === 'TRANSFERENCIA' ? (
                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 max-h-48 overflow-y-auto">
                    <div className="text-[10px] font-black text-slate-600 uppercase space-y-0.5 pb-1 border-b border-slate-200">
                      <p>Beneficiario: Romulo Fernando Urgilez Siguencia</p>
                      <p>Cédula: 0350106142 • Correo: educametcap@gmail.com</p>
                    </div>
                    {CUENTAS_BANCARIAS.map((cta) => (
                      <div key={cta.numero} className="flex justify-between items-center bg-white px-3 py-2 rounded-xl border border-slate-200">
                        <div>
                          <span className="font-bold text-slate-800">{cta.banco} ({cta.tipo})</span>
                          <span className="text-slate-600 ml-2 font-mono font-bold">{cta.numero}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(cta.numero)
                            setCuentaCopiada(cta.numero)
                            setTimeout(() => setCuentaCopiada(''), 2000)
                          }}
                          className="text-[10px] font-black text-[#4b4c99] uppercase cursor-pointer"
                        >
                          {cuentaCopiada === cta.numero ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col items-center text-center">
                    <img
                      src="/qr-deuna-educamet.png"
                      alt="QR DeUna Educamet"
                      className="w-40 h-40 object-contain rounded-xl border border-slate-200 bg-white p-2"
                    />
                    <p className="text-[11px] font-bold text-slate-700 mt-2">
                      Escanea desde DeUna o Banca Móvil Pichincha por ${(cantidadCompra * PRECIO_CREDITO).toFixed(2)} USD
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                      Beneficiario: Romulo Fernando Urgilez Siguencia
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                      N.° Comprobante / Referencia *
                    </label>
                    <input
                      type="text"
                      required
                      value={referenciaCompra}
                      onChange={(e) => setReferenciaCompra(e.target.value)}
                      placeholder="Ej: 09482716"
                      className="w-full p-3 border-2 border-slate-200 rounded-xl font-bold text-slate-900 outline-none focus:border-[#4b4c99]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                      Captura del Comprobante *
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      required
                      onChange={(e) => setArchivoComprobante(e.target.files?.[0] || null)}
                      className="w-full p-2 border-2 border-slate-200 rounded-xl font-semibold text-slate-700 bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMostrarModalCompra(false)}
                    className="px-4 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={enviandoCompra}
                    style={{ backgroundColor: '#4b4c99' }}
                    className="px-6 py-2.5 text-white font-black uppercase tracking-wider rounded-xl shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {enviandoCompra ? 'Enviando Comprobante...' : 'Registrar Compra de Créditos'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* ENCABEZADO */}
        <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs flex justify-between items-center flex-wrap gap-4">
          <div>
            <Link href="/docente/planificador" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-semibold mb-2 transition">
              Volver a Piloto Zona 6 por Materia
            </Link>
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
              Planificación Microcurricular — Inicial y Preparatoria
            </h1>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              Acceso abierto a Inicial y Preparatoria • Cuota compartida: 10 planificaciones diarias / {limiteMensualTotal} mensuales
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
              cuposRestantesDia === 0
                ? 'bg-rose-50 text-rose-800 border-rose-200' 
                : 'bg-indigo-50 text-[#4b4c99] border-indigo-200'
            }`}>
              <span className="w-2 h-2 rounded-full bg-current"></span>
              <span>Hoy: {cuposRestantesDia}/{LIMITE_DIARIO}</span>
            </div>

            <div className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
              cuposRestantesMes === 0
                ? 'bg-rose-50 text-rose-800 border-rose-200' 
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}>
              <span className="w-2 h-2 rounded-full bg-current"></span>
              <span>
                Mes: {cuposRestantesMes}/{limiteMensualTotal}
                {creditosExtraMes > 0 ? ` (+${creditosExtraMes} extra)` : ''}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMostrarModalCompra(true)}
              style={{ backgroundColor: '#f6c358', color: '#422006' }}
              className="px-4 py-2.5 font-black text-xs rounded-2xl shadow-2xs hover:opacity-95 transition cursor-pointer uppercase tracking-wider"
            >
              + Comprar Créditos
            </button>

            <button
              type="button"
              onClick={generarYGuardarPlanificacion}
              disabled={generandoIA || cupoAgotado}
              style={{ backgroundColor: cupoAgotado ? '#94a3b8' : '#4b4c99' }}
              className="px-7 py-3.5 text-white font-black text-xs rounded-2xl shadow-md hover:opacity-95 transition active:scale-[0.98] uppercase tracking-wider cursor-pointer border-0 flex items-center justify-center gap-2 disabled:cursor-not-allowed"
            >
              {generandoIA ? 'Procesando...' : cuposRestantesMes === 0 ? 'Cupo mensual agotado' : cuposRestantesDia === 0 ? 'Límite diario (10/10)' : 'Generar planificación'}
            </button>
          </div>
        </div>

        <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
          
          {/* CONTEXTO CURRICULAR */}
          <div className="bg-white p-6 md:p-8 rounded-3xl shadow-xs border border-slate-200/80">
            <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              Datos informativos y contexto
            </h2>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Grado / Nivel</label>
                <select 
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-bold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer text-left"
                  value={gradoSeleccionado}
                  onChange={(e) => handleGradoChange(e.target.value)}
                >
                  {gradosInicialPrepDisponibles.map((g, i) => (
                    <option key={i} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Ámbito de Desarrollo / Asignatura</label>
                <select 
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-bold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer text-left"
                  value={ambitoSeleccionado}
                  onChange={(e) => setAmbitoSeleccionado(e.target.value)}
                >
                  {(ambitosPorGrado[gradoSeleccionado] || []).map((amb, i) => (
                    <option key={i} value={amb}>{amb}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Trimestre</label>
                <select 
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-bold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer text-left"
                  value={form.trimestre}
                  onChange={(e) => setForm({...form, trimestre: e.target.value})}
                >
                  <option value="Primer Trimestre">Primer Trimestre</option>
                  <option value="Segundo Trimestre">Segundo Trimestre</option>
                  <option value="Tercer Trimestre">Tercer Trimestre</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Paralelo</label>
                <input 
                  type="text" 
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-black text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs text-left uppercase"
                  value={paraleloSeleccionado}
                  onChange={(e) => setParaleloSeleccionado(e.target.value)}
                  maxLength={2}
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">No. de semanas</label>
                <input 
                  type="number" 
                  min="1"
                  max="12"
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-black text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs text-left"
                  value={form.noSemanas}
                  onChange={(e) => handleNoSemanasChange(e.target.value)}
                />
              </div>

            </div>
          </div>

          {/* MATRIZ DE COMPETENCIAS / DESTREZAS */}
          <div className="bg-white p-6 md:p-8 rounded-3xl shadow-xs border border-slate-200/80">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100 flex-wrap gap-2">
              <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                Competencias específicas / Destrezas
              </h2>
              <button 
                type="button" 
                onClick={agregarBloqueCompetencia}
                className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl transition border border-indigo-200 cursor-pointer shadow-2xs"
              >
                + Añadir Bloque de Destreza
              </button>
            </div>
            
            <div className="space-y-6">
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Selecciona las destrezas para este trimestre. Si no marcas indicadores manuales, la inteligencia artificial estructurará automáticamente los saberes y experiencias semanales.
              </p>

              {bloquesCompetencias.map((bloque, idx) => (
                <div key={bloque.id} className="p-5 border-2 border-slate-200 rounded-2xl bg-slate-50/50 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-black text-slate-700 uppercase">Bloque de Destreza #{idx + 1}</span>
                    {bloquesCompetencias.length > 1 && (
                      <button 
                        type="button" 
                        onClick={() => eliminarBloqueCompetencia(bloque.id)}
                        className="text-xs font-bold text-rose-600 hover:underline bg-transparent border-0 cursor-pointer"
                      >
                        Eliminar bloque
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Destreza / Competencia:</label>
                    <select 
                      className="w-full p-3.5 border-2 border-slate-300 rounded-xl text-xs font-semibold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer"
                      value={bloque.competencia}
                      onChange={(e) => actualizarBloqueCompetencia(bloque.id, e.target.value)}
                    >
                      <option value="">-- Seleccionar destreza de la matriz oficial --</option>
                      {competenciasDisponibles.map((comp, i) => (
                        <option key={i} value={comp}>{comp}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SELECCIÓN MANUAL 1 A 1 (OPCIONAL) */}
          <div className="bg-indigo-50/40 p-6 rounded-3xl shadow-xs border-2 border-indigo-200">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                Selección detallada de indicadores y saberes: 
                <button 
                  type="button" 
                  onClick={() => setMostrarIndicadoresManuales(!mostrarIndicadoresManuales)}
                  className="text-indigo-600 underline font-bold cursor-pointer bg-transparent border-0 text-xs"
                >
                  {mostrarIndicadoresManuales ? 'Cerrar' : 'Configurar'}
                </button>
              </span>
              <button 
                type="button" 
                onClick={() => setMostrarIndicadoresManuales(!mostrarIndicadoresManuales)}
                className="text-xs text-indigo-600 font-bold bg-transparent border-0 cursor-pointer flex items-center gap-1"
              >
                {mostrarIndicadoresManuales ? 'Ocultar' : 'Desplegar'}
              </button>
            </div>
            
            {mostrarIndicadoresManuales && (
              <div className="mt-4 p-6 bg-white rounded-2xl text-xs space-y-6 border border-indigo-100 shadow-md">
                <div className="border-b pb-2">
                  <h4 className="font-black text-slate-800 text-sm">Selección de Indicadores y Saberes Específicos</h4>
                  <p className="text-slate-500 text-[11px]">Marca los elementos que deseas enfatizar en la experiencia.</p>
                </div>

                {bloquesCompetencias.map((bloque, bIndex) => (
                  <div key={bloque.id} className="space-y-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <h5 className="font-bold text-indigo-900 text-xs uppercase">
                      Bloque #{bIndex + 1}: {bloque.competencia || 'Seleccione una destreza arriba'}
                    </h5>

                    <div className="space-y-2">
                      <span className="font-bold text-slate-700 block uppercase text-[10px]">Indicadores de Evaluación:</span>
                      {bloque.indicadoresDisponibles.map((ind, i) => (
                        <label key={i} className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
                          <input 
                            type="checkbox" 
                            checked={bloque.indicadoresSeleccionados.includes(ind)}
                            onChange={() => toggleSeleccion(bloque.id, 'indicadoresSeleccionados', ind)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer shrink-0"
                          />
                          <span className="text-slate-800 font-medium leading-relaxed">{ind}</span>
                        </label>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <span className="font-bold text-amber-700 block uppercase text-[10px]">Saberes Declarativos:</span>
                      {bloque.declarativosDisponibles.map((sab, i) => (
                        <label key={i} className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
                          <input 
                            type="checkbox" 
                            checked={bloque.declarativosSeleccionados.includes(sab)}
                            onChange={() => toggleSeleccion(bloque.id, 'declarativosSeleccionados', sab)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 cursor-pointer shrink-0"
                          />
                          <span className="text-slate-800 font-medium leading-relaxed">{sab}</span>
                        </label>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <span className="font-bold text-teal-700 block uppercase text-[10px]">Saberes Procedimentales:</span>
                      {bloque.procedimentalesDisponibles.map((sab, i) => (
                        <label key={i} className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
                          <input 
                            type="checkbox" 
                            checked={bloque.procedimentalesSeleccionados.includes(sab)}
                            onChange={() => toggleSeleccion(bloque.id, 'procedimentalesSeleccionados', sab)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 cursor-pointer shrink-0"
                          />
                          <span className="text-slate-800 font-medium leading-relaxed">{sab}</span>
                        </label>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <span className="font-bold text-rose-700 block uppercase text-[10px]">Saberes Actitudinales:</span>
                      {bloque.actitudinalesDisponibles.map((sab, i) => (
                        <label key={i} className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
                          <input 
                            type="checkbox" 
                            checked={bloque.actitudinalesSeleccionados.includes(sab)}
                            onChange={() => toggleSeleccion(bloque.id, 'actitudinalesSeleccionados', sab)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 cursor-pointer shrink-0"
                          />
                          <span className="text-slate-800 font-medium leading-relaxed">{sab}</span>
                        </label>
                      ))}
                    </div>

                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SITUACIÓN DE APRENDIZAJE Y DATOS ADMINISTRATIVOS */}
          <div className="bg-white p-6 md:p-8 rounded-3xl shadow-xs border border-slate-200/80 space-y-4">
            <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2 pb-3 border-b border-slate-100">
              Situación de Aprendizaje y Conexiones
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Título de la Experiencia</label>
                <input 
                  type="text" 
                  value={form.tituloSia}
                  onChange={(e) => setForm({...form, tituloSia: e.target.value})}
                  placeholder="Ej: Jugando aprendo a convivir en armonía..."
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-semibold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs" 
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Número de niñas y niños</label>
                <input 
                  type="text" 
                  value={form.noNinos}
                  onChange={(e) => setForm({...form, noNinos: e.target.value})}
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-semibold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs" 
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Descripción de la Experiencia <span className="text-orange-600 font-bold uppercase text-[9px]">Opcional</span></label>
                <textarea 
                  rows={2} 
                  value={form.descripcionSia}
                  onChange={(e) => setForm({...form, descripcionSia: e.target.value})}
                  placeholder="Opcional: Describe el escenario lúdico de aprendizaje. Si lo dejas vacío, la IA lo generará." 
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-semibold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition resize-none shadow-2xs"
                ></textarea>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5">Conexiones curriculares (Ámbitos relacionados)</label>
                <textarea 
                  rows={2} 
                  value={form.asignaturasConexion}
                  onChange={(e) => setForm({...form, asignaturasConexion: e.target.value})}
                  placeholder="- Identidad y Autonomía&#10;- Convivencia&#10;- Expresión Artística"
                  className="w-full p-3.5 border-2 border-slate-300 rounded-2xl text-xs font-semibold text-slate-800 bg-white focus:border-[#4b4c99] outline-none transition resize-none shadow-2xs"
                ></textarea>
              </div>
            </div>
          </div>

          {/* BOTONES FINALES */}
          <div className="flex justify-end items-center gap-3 pt-3">
            <Link 
              href="/docente/planificador" 
              className="px-7 py-3.5 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-2xl border-2 border-slate-300 transition text-center shadow-2xs flex items-center justify-center"
            >
              Cancelar
            </Link>
            <button 
              type="button"
              onClick={generarYGuardarPlanificacion}
              disabled={generandoIA || cupoAgotado}
              style={{ backgroundColor: cupoAgotado ? '#94a3b8' : '#4b4c99' }}
              className="px-9 py-3.5 text-white font-black text-xs rounded-2xl shadow-lg hover:opacity-95 transition active:scale-[0.98] uppercase tracking-wider cursor-pointer border-0 flex items-center justify-center gap-2 disabled:cursor-not-allowed"
            >
              {generandoIA ? 'Generando...' : cuposRestantesMes === 0 ? 'Cupo mensual agotado' : cuposRestantesDia === 0 ? 'Límite diario (10/10)' : 'Generar planificación'}
            </button>
          </div>

        </form>
      </div>
    </div>
  )
}