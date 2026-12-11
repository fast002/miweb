'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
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

interface BloqueDestrezaInicial {
  id: number
  competencia: string
  indicadoresDisponibles: string[]
  declarativosDisponibles: string[]
  procedimentalesDisponibles: string[]
  actitudinalesDisponibles: string[]
  indicadoresSeleccionados: string[]
  declarativosSeleccionados: string[]
  procedimentalesSeleccionados: string[]
  actitudinalesSeleccionados: string[]
}

interface ModalMensaje {
  titulo: string
  texto: string
  tipo?: 'aviso' | 'error'
}

function crearBloqueInicialVacio(id: number, competencia = ''): BloqueDestrezaInicial {
  return {
    id,
    competencia,
    indicadoresDisponibles: [],
    declarativosDisponibles: [],
    procedimentalesDisponibles: [],
    actitudinalesDisponibles: [],
    indicadoresSeleccionados: [],
    declarativosSeleccionados: [],
    procedimentalesSeleccionados: [],
    actitudinalesSeleccionados: [],
  }
}

export default function PlanificadorInicialPreparatoria() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get('id')

  const [mounted, setMounted] = useState(false)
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

  // Ventana flotante para mensajes y avisos del sistema
  const [modalMensaje, setModalMensaje] = useState<ModalMensaje | null>(null)

  const [gradoSeleccionado, setGradoSeleccionado] = useState('1ero Grado EGB')
  const [ambitoSeleccionado, setAmbitoSeleccionado] = useState('Currículo Integrado Preparatoria')
  const [paraleloSeleccionado, setParaleloSeleccionado] = useState('A')

  // Paso guiado activo (1, 2 o 3)
  const [pasoActual, setPasoActual] = useState<1 | 2 | 3>(1)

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
  const [busquedaCompetencia, setBusquedaCompetencia] = useState('')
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

  const [bloquesCompetencias, setBloquesCompetencias] = useState<BloqueDestrezaInicial[]>([
    crearBloqueInicialVacio(1)
  ])

  const [mostrarIndicadoresManuales, setMostrarIndicadoresManuales] = useState(true)
  const [formatoImpresion, setFormatoImpresion] = useState<'oficial_inicial' | 'horizontal_inicial'>('horizontal_inicial')
  const [compartirComunidad, setCompartirComunidad] = useState<boolean>(true)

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

  const abrirMensajeFlotante = (titulo: string, texto: string, tipo: 'aviso' | 'error' = 'aviso') => {
    setModalMensaje({ titulo, texto, tipo })
  }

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
    setMounted(true)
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

    if (planId) {
      const { data: planExistente } = await supabase
        .from('planificaciones_microcurriculares')
        .select('compartir_comunidad')
        .eq('id', planId)
        .eq('docente_id', user.id)
        .maybeSingle()

      if (planExistente && typeof planExistente.compartir_comunidad === 'boolean') {
        setCompartirComunidad(planExistente.compartir_comunidad)
      }
    }
  }

  const construirBloqueDesdeCompetencia = (
    bloqueId: number,
    competenciaTexto: string,
    fuenteDatos = registrosCurriculares
  ): BloqueDestrezaInicial => {
    if (!competenciaTexto) {
      return crearBloqueInicialVacio(bloqueId, '')
    }
    const registrosDeCompetencia = fuenteDatos.filter(d => d.competencia === competenciaTexto)
    const extraerListaUnica = (campo: string) => {
      const todos = registrosDeCompetencia.flatMap(d => {
        const val = d[campo]
        if (!val) return []
        return typeof val === 'string' ? val.split('\n').map(s => s.trim()).filter(Boolean) : [val]
      })
      return Array.from(new Set(todos))
    }

    return {
      id: bloqueId,
      competencia: competenciaTexto,
      indicadoresDisponibles: extraerListaUnica('indicador'),
      declarativosDisponibles: extraerListaUnica('declarativo'),
      procedimentalesDisponibles: extraerListaUnica('procedimental'),
      actitudinalesDisponibles: extraerListaUnica('actitudinal'),
      indicadoresSeleccionados: [],
      declarativosSeleccionados: [],
      procedimentalesSeleccionados: [],
      actitudinalesSeleccionados: [],
    }
  }

  const cargarCurriculoDesdeBD = async () => {
    if (!gradoSeleccionado || !ambitoSeleccionado) return
    setCargandoCurriculo(true)
    setBusquedaCompetencia('')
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
        const compsUnicas = Array.from(new Set(data.map(d => d.competencia).filter(Boolean)))
        setCompetenciasDisponibles(compsUnicas)

        if (compsUnicas.length > 0) {
          setBloquesCompetencias([construirBloqueDesdeCompetencia(Date.now(), compsUnicas[0], data)])
        } else {
          setBloquesCompetencias([crearBloqueInicialVacio(Date.now())])
        }
      } else {
        setRegistrosCurriculares([])
        setCompetenciasDisponibles([])
        setBloquesCompetencias([crearBloqueInicialVacio(Date.now())])
      }
    } catch (e: any) {
      console.error('Error cargando currículo:', e.message || e)
    } finally {
      setCargandoCurriculo(false)
    }
  }

  const toggleCompetenciaEnCajon = (competenciaTexto: string) => {
    setBloquesCompetencias(prev => {
      const existe = prev.some(b => b.competencia === competenciaTexto)
      if (existe) {
        const filtrados = prev.filter(b => b.competencia !== competenciaTexto)
        return filtrados.length > 0 ? filtrados : [crearBloqueInicialVacio(Date.now(), '')]
      }
      const sinVacias = prev.filter(b => Boolean(b.competencia && b.competencia.trim()))
      const nuevoBloque = construirBloqueDesdeCompetencia(
        Date.now() + Math.floor(Math.random() * 1000),
        competenciaTexto,
        registrosCurriculares
      )
      return [...sinVacias, nuevoBloque]
    })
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
    const bloquesValidos = bloquesCompetencias.filter((b) => Boolean(b.competencia && b.competencia.trim()))
    if (bloquesValidos.length === 0) {
      setPasoActual(1)
      abrirMensajeFlotante('Aviso', 'Selecciona al menos una competencias para continuar al siguiente paso.')
      return
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      abrirMensajeFlotante('Sesión no activa', 'No hay una sesión activa.', 'error')
      return
    }

    const { dia, mes, extra } = await consultarCuotasConsumo(user.id)
    const limiteMensualTotal = LIMITE_MENSUAL_BASE + extra

    if (dia >= LIMITE_DIARIO) {
      abrirMensajeFlotante('Límite diario alcanzado', `Has alcanzado el límite diario de ${LIMITE_DIARIO} planificaciones por día en tu cuenta. Podrás generar más mañana.`)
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
          bloquesManuales: bloquesValidos,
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
              recursos: s.recursos || 'Material concreto, rincones de juego-trabajo, láminas, recursos lúdicos.',
              tecnica: s.tecnica || 'Observación sistemática',
              instrumento: s.instrumento || 'Lista de cotejo / Registro anecdótico'
            }
          })
        : semanas

      const paraleloSeguro = (paraleloSeleccionado || 'A').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2) || 'A'
      const nombreAutor = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim() || 'Docente Educamet'

      const datosPlan = {
        docente_id: user.id,
        autor_nombre: nombreAutor,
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
        competencia_especifica: bloquesValidos.map(b => b.competencia).filter(Boolean).join(' | '),
        bloques_competencias: bloquesValidos,
        semanas: semanasGeneradas,
        compartir_comunidad: compartirComunidad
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
        router.push(`/docente/planificadorinicial/ver?id=${nuevoId}&formato=horizontal`)
      }, 450)

    } catch (e: any) {
      clearTimeout(timeoutId)
      detenerProgresoVisual(false)
      if (e.name === 'AbortError') {
        abrirMensajeFlotante('Tiempo de espera agotado', 'La generación tardó más de lo esperado en responder. Tu cupo NO fue consumido; por favor intenta nuevamente.', 'error')
      } else {
        abrirMensajeFlotante('Error al generar planificación', e.message + ' (Tu cupo no fue consumido).', 'error')
      }
      setGenerandoIA(false)
    }
  }

  const limiteMensualTotal = LIMITE_MENSUAL_BASE + creditosExtraMes
  const cuposRestantesDia = Math.max(0, LIMITE_DIARIO - planificacionesHoy)
  const cuposRestantesMes = Math.max(0, limiteMensualTotal - planificacionesMes)
  const cupoAgotado = cuposRestantesDia === 0 || cuposRestantesMes === 0
  const progresoRedondeado = Math.round(progresoIA)
  const bloquesMarcados = bloquesCompetencias.filter(b => Boolean(b.competencia && b.competencia.trim()))
  const sinCompetenciaSeleccionada = bloquesMarcados.length === 0
  const competenciasFiltradas = competenciasDisponibles.filter(comp => {
    const q = busquedaCompetencia.toLowerCase().trim()
    return !q || comp.toLowerCase().includes(q)
  })
  const totalSaberesMarcados = bloquesMarcados.reduce(
    (acc, b) =>
      acc +
      b.indicadoresSeleccionados.length +
      b.declarativosSeleccionados.length +
      b.procedimentalesSeleccionados.length +
      b.actitudinalesSeleccionados.length,
    0
  )

  const intentarCambiarPaso = (destino: 1 | 2 | 3) => {
    if (destino > 1 && sinCompetenciaSeleccionada) {
      setPasoActual(1)
      abrirMensajeFlotante('Aviso', 'Selecciona al menos una competencias para continuar al siguiente paso.')
      return
    }
    setPasoActual(destino)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const irASiguientePaso = () => {
    if (pasoActual === 1) {
      if (sinCompetenciaSeleccionada) {
        abrirMensajeFlotante('Aviso', 'Selecciona al menos una competencias para continuar al siguiente paso.')
        return
      }
      setPasoActual(2)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (pasoActual === 2) {
      if (sinCompetenciaSeleccionada) {
        setPasoActual(1)
        abrirMensajeFlotante('Aviso', 'Selecciona al menos una competencias para continuar al siguiente paso.')
        return
      }
      setPasoActual(3)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const pasosGuia = [
    {
      num: 1 as const,
      titulo: 'Paso 1: Datos y destrezas',
      detalle: `${bloquesMarcados.length} ${bloquesMarcados.length === 1 ? 'seleccionada' : 'seleccionadas'} • ${ambitoSeleccionado || 'Ámbito'}`,
    },
    {
      num: 2 as const,
      titulo: 'Paso 2: Indicadores y saberes',
      detalle: totalSaberesMarcados > 0 ? `${totalSaberesMarcados} seleccionados` : 'Opcional (IA apoya)',
    },
    {
      num: 3 as const,
      titulo: 'Paso 3: Validar y generar',
      detalle: `${form.noNinos || '0'} niños/as • ${form.noSemanas} sem.`,
    },
  ]

  return (
    <div className="planificador-app bg-slate-100 min-h-screen p-3.5 sm:p-6 pb-24 sm:pb-12 font-sans relative selection:bg-[#4b4c99] selection:text-white">
      
      {/* VENTANA FLOTANTE DE MENSAJES / AVISOS */}
      {modalMensaje && mounted && createPortal(
        <div
          onClick={() => setModalMensaje(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[28px] max-w-sm w-full p-6 sm:p-7 shadow-2xl border border-slate-200 text-center space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div
              className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center ${
                modalMensaje.tipo === 'error'
                  ? 'bg-rose-50 text-[#de5860] border border-rose-200'
                  : 'bg-indigo-50 text-[#4b4c99] border border-indigo-200'
              }`}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-black text-slate-950 uppercase tracking-wider">
                {modalMensaje.titulo}
              </h3>
              <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                {modalMensaje.texto}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setModalMensaje(null)}
              style={{ backgroundColor: '#4b4c99' }}
              className="w-full py-2.5 px-5 rounded-xl text-white font-black text-xs uppercase tracking-wider hover:opacity-95 transition cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* VENTANA FLOTANTE DE PROGRESO 0 % A 100 % */}
      {generandoIA && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4">
          <div className="bg-white p-6 sm:p-8 rounded-[28px] sm:rounded-[32px] shadow-2xl border border-slate-200 max-w-md w-full text-center space-y-5">
            <div className="w-16 h-16 bg-indigo-50 text-[#4b4c99] rounded-2xl mx-auto flex items-center justify-center border border-indigo-100 shadow-2xs">
              <span className="text-lg font-black">{progresoRedondeado}%</span>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-black text-slate-900 text-sm uppercase tracking-wider">
                Construyendo Planificación Microcurricular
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
          <div className="bg-white rounded-[28px] sm:rounded-[32px] max-w-2xl w-full p-5 sm:p-8 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="flex justify-between items-start border-b border-slate-100 pb-4 gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#f6c358]/30 text-slate-900 inline-block">
                  Ampliación de Cupo Mensual • $0.15 por planificación
                </span>
                <h2 className="text-base sm:text-lg font-black text-slate-900 mt-1.5">
                  Comprar Planificaciones Adicionales
                </h2>
              </div>
              <button
                onClick={() => {
                  setMostrarModalCompra(false)
                  setMensajeCompra(null)
                }}
                className="text-slate-400 hover:text-slate-700 font-black text-xs px-3 py-1.5 rounded-xl bg-slate-100 cursor-pointer shrink-0"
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
                  <div className="flex justify-between items-center gap-2">
                    <label className="font-black text-slate-700 uppercase text-[11px]">
                      ¿Cuántas planificaciones adicionales deseas añadir?
                    </label>
                    <span className="text-xs font-black text-[#4b4c99] shrink-0">
                      $0.15 USD c/u
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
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
                    <div className="sm:text-right">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase">Total a Depositar</span>
                      <span className="text-xl font-black text-[#4b4c99]">
                        ${(cantidadCompra * PRECIO_CREDITO).toFixed(2)} USD
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      <div key={cta.numero} className="flex justify-between items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800 block sm:inline">{cta.banco} ({cta.tipo})</span>
                          <span className="text-slate-600 sm:ml-2 font-mono font-bold text-[11px]">{cta.numero}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(cta.numero)
                            setCuentaCopiada(cta.numero)
                            setTimeout(() => setCuentaCopiada(''), 2000)
                          }}
                          className="text-[10px] font-black text-[#4b4c99] uppercase cursor-pointer shrink-0"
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

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMostrarModalCompra(false)}
                    className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={enviandoCompra}
                    style={{ backgroundColor: '#4b4c99' }}
                    className="w-full sm:w-auto px-6 py-2.5 text-white font-black uppercase tracking-wider rounded-xl shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {enviandoCompra ? 'Enviando Comprobante...' : 'Registrar Compra de Créditos'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        
        {/* ENCABEZADO + BARRA DE 3 PASOS GUIADOS */}
        <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4">
            <div className="space-y-1">
              <Link href="/docente/planificador" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#4b4c99] font-bold transition">
                ← Volver a Piloto Zona 6 por Materia
              </Link>
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
                Planificación Microcurricular — Inicial y Preparatoria
              </h1>
              <p className="text-xs text-slate-500 font-semibold">
                {institucion?.nombre_institucion ? `${institucion.nombre_institucion} • ` : ''}
                10 planificaciones diarias / {limiteMensualTotal} mensuales
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className={`px-3 py-2 rounded-xl sm:rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                cuposRestantesDia === 0
                  ? 'bg-rose-50 text-rose-800 border-rose-200' 
                  : 'bg-indigo-50 text-[#4b4c99] border-indigo-200'
              }`}>
                <span className="w-2 h-2 rounded-full bg-current"></span>
                <span>Hoy: {cuposRestantesDia}/{LIMITE_DIARIO}</span>
              </div>

              <div className={`px-3 py-2 rounded-xl sm:rounded-2xl border text-xs font-bold flex items-center gap-2 ${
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
                className="px-3.5 py-2 font-black text-[11px] rounded-xl sm:rounded-2xl shadow-2xs hover:opacity-95 transition cursor-pointer uppercase tracking-wider"
              >
                + Créditos
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100">
            {pasosGuia.map((p) => {
              const activo = pasoActual === p.num
              return (
                <button
                  key={p.num}
                  type="button"
                  onClick={() => intentarCambiarPaso(p.num)}
                  className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                    activo
                      ? 'bg-indigo-50/80 border-[#4b4c99] text-slate-950'
                      : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <p className={`text-xs font-black ${activo ? 'text-[#4b4c99]' : 'text-slate-900'}`}>
                      {p.titulo}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      {p.detalle}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                      activo ? 'bg-[#4b4c99] text-white' : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    {p.num}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <form onSubmit={(e) => e.preventDefault()} className="space-y-4 sm:space-y-6">
          
          {/* =====================================================================
              PASO 1: DATOS INFORMATIVOS, ÁMBITO Y CAJÓN DE DESTREZAS/COMPETENCIAS
              ===================================================================== */}
          {pasoActual === 1 && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#4b4c99] text-white text-[10px] font-black uppercase tracking-wider">
                      Paso 1
                    </span>
                    <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
                      Datos informativos y contexto
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold text-[#4b4c99] bg-indigo-50 px-2.5 py-1 rounded-lg">
                    {gradoSeleccionado} "{(paraleloSeleccionado || 'A').toUpperCase()}" • {form.noSemanas} sem.
                  </span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
                  
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Grado / Nivel</label>
                    <select 
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-bold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer text-left"
                      value={gradoSeleccionado}
                      onChange={(e) => handleGradoChange(e.target.value)}
                    >
                      {gradosInicialPrepDisponibles.map((g, i) => (
                        <option key={i} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Ámbito de Desarrollo / Asignatura</label>
                    <select 
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-bold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer text-left"
                      value={ambitoSeleccionado}
                      onChange={(e) => setAmbitoSeleccionado(e.target.value)}
                    >
                      {(ambitosPorGrado[gradoSeleccionado] || []).map((amb, i) => (
                        <option key={i} value={amb}>{amb}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Trimestre</label>
                    <select 
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-bold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer text-left"
                      value={form.trimestre}
                      onChange={(e) => setForm({...form, trimestre: e.target.value})}
                    >
                      <option value="Primer Trimestre">Primer Trimestre</option>
                      <option value="Segundo Trimestre">Segundo Trimestre</option>
                      <option value="Tercer Trimestre">Tercer Trimestre</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Paralelo</label>
                    <input 
                      type="text" 
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-black text-slate-950 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs text-left uppercase"
                      value={paraleloSeleccionado}
                      onChange={(e) => setParaleloSeleccionado(e.target.value)}
                      maxLength={2}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">No. de semanas</label>
                    <input 
                      type="number" 
                      min="1"
                      max="12"
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-black text-slate-950 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs text-left"
                      value={form.noSemanas}
                      onChange={(e) => handleNoSemanasChange(e.target.value)}
                    />
                  </div>

                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>
                    <strong className="text-slate-900">Matriz oficial:</strong>{' '}
                    {cargandoCurriculo
                      ? 'Consultando destrezas...'
                      : `${competenciasDisponibles.length} destrezas disponibles en ${ambitoSeleccionado || 'el ámbito'}`}
                  </span>
                  <span className="font-bold text-[#4b4c99]">
                    {bloquesMarcados.length}{' '}
                    {bloquesMarcados.length === 1 ? 'destreza seleccionada' : 'destrezas seleccionadas'}
                  </span>
                </div>
              </div>

              {/* CAJÓN DE SELECCIÓN DE DESTREZAS / COMPETENCIAS */}
              <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 space-y-4">
                <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Selección de competencias específicas / destrezas
                    </h2>
                    <p className="text-xs font-bold text-[#4b4c99] mt-0.5">
                      {bloquesMarcados.length}{' '}
                      {bloquesMarcados.length === 1 ? 'competencia seleccionada' : 'competencias seleccionadas'}
                    </p>
                  </div>

                  <div className="relative flex items-center">
                    <svg
                      className="w-3.5 h-3.5 text-slate-600 absolute left-3.5 pointer-events-none"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z" />
                    </svg>
                    <input
                      type="text"
                      value={busquedaCompetencia}
                      onChange={(e) => setBusquedaCompetencia(e.target.value)}
                      placeholder="Buscar destreza o competencia..."
                      className="w-full sm:w-64 pl-9 pr-3 py-2 border-2 border-slate-400 rounded-full text-xs font-bold text-slate-950 bg-white focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20 outline-none transition"
                    />
                  </div>
                </div>

                {cargandoCurriculo ? (
                  <div className="py-8 text-center text-xs font-bold text-slate-500">
                    Cargando destrezas de {ambitoSeleccionado}...
                  </div>
                ) : competenciasFiltradas.length === 0 ? (
                  <div className="py-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs font-semibold text-slate-500">
                    No hay destrezas registradas para {ambitoSeleccionado} ({gradoSeleccionado}).
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto pr-1 space-y-2.5 bg-slate-50/50 p-3.5 rounded-2xl border border-slate-200/80">
                    {competenciasFiltradas.map((comp, i) => {
                      const estaMarcada = bloquesMarcados.some(b => b.competencia === comp)
                      return (
                        <label
                          key={i}
                          className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                            estaMarcada
                              ? 'bg-indigo-50/80 border-[#4b4c99] shadow-2xs ring-1 ring-[#4b4c99]/25'
                              : 'bg-white border-slate-200/90 hover:border-[#4b4c99]/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={estaMarcada}
                            onChange={() => toggleCompetenciaEnCajon(comp)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#4b4c99] focus:ring-[#4b4c99] cursor-pointer shrink-0"
                          />
                          <span className={`text-xs leading-relaxed ${estaMarcada ? 'font-bold text-slate-950' : 'font-medium text-slate-800'}`}>
                            {comp}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}

                {/* Botón Siguiente del Paso 1 */}
                <div className="hidden sm:flex justify-between items-center pt-3 border-t border-slate-100">
                  <Link 
                    href="/docente/planificador" 
                    className="px-6 py-3 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-2xl border-2 border-slate-300 transition"
                  >
                    Cancelar
                  </Link>
                  <button
                    type="button"
                    onClick={irASiguientePaso}
                    style={{ backgroundColor: '#4b4c99' }}
                    className="px-8 py-3.5 text-white font-black text-xs rounded-2xl shadow-md hover:opacity-95 transition active:scale-[0.98] uppercase tracking-wider cursor-pointer"
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              PASO 2: SELECCIÓN MANUAL DE INDICADORES Y SABERES (OPCIONAL, IA APOYA)
              ===================================================================== */}
          {pasoActual === 2 && (
            <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 space-y-5">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-[#45b3a5] text-white text-[10px] font-black uppercase tracking-wider">
                    Paso 2
                  </span>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
                    Selección detallada de indicadores y saberes ({totalSaberesMarcados} seleccionados)
                  </h3>
                </div>
                <button 
                  type="button" 
                  onClick={() => setMostrarIndicadoresManuales(!mostrarIndicadoresManuales)}
                  className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer"
                >
                  {mostrarIndicadoresManuales ? 'Ocultar' : 'Desplegar'}
                </button>
              </div>

              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/90 border border-amber-300/80 text-xs text-slate-800 leading-relaxed">
                <strong className="font-black text-amber-950">¿No deseas marcar indicadores o saberes manualmente?</strong>{' '}
                Si no seleccionas indicadores ni saberes, <strong>la IA lo hará por ti</strong> estructurando automáticamente los saberes y experiencias semanales para las {form.noSemanas} semanas.
              </div>
              
              {mostrarIndicadoresManuales && (
                <div className="p-4 sm:p-6 bg-slate-50 rounded-2xl text-xs space-y-6 border border-slate-200">
                  {bloquesMarcados.map((bloque, bIndex) => (
                    <div key={bloque.id} className="space-y-4 p-3.5 sm:p-4 bg-white rounded-xl border border-slate-200">
                      <h5 className="font-bold text-indigo-950 text-xs leading-relaxed">
                        <span className="uppercase text-[10px] font-black text-indigo-700 block mb-0.5">
                          Destreza #{bIndex + 1}
                        </span>
                        {bloque.competencia}
                      </h5>

                      <div className="space-y-2">
                        <span className="font-bold text-slate-700 block uppercase text-[10px]">Indicadores de Evaluación:</span>
                        {bloque.indicadoresDisponibles.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic">Sin indicadores específicos registrados para esta destreza.</p>
                        ) : (
                          bloque.indicadoresDisponibles.map((ind, i) => (
                            <label key={i} className="flex items-start gap-2.5 p-2.5 bg-slate-50/70 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
                              <input 
                                type="checkbox" 
                                checked={bloque.indicadoresSeleccionados.includes(ind)}
                                onChange={() => toggleSeleccion(bloque.id, 'indicadoresSeleccionados', ind)}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer shrink-0"
                              />
                              <span className="text-slate-800 font-medium leading-relaxed">{ind}</span>
                            </label>
                          ))
                        )}
                      </div>

                      <div className="space-y-2">
                        <span className="font-bold text-amber-700 block uppercase text-[10px]">Saberes Declarativos:</span>
                        {bloque.declarativosDisponibles.map((sab, i) => (
                          <label key={i} className="flex items-start gap-2.5 p-2.5 bg-slate-50/70 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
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
                          <label key={i} className="flex items-start gap-2.5 p-2.5 bg-slate-50/70 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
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
                          <label key={i} className="flex items-start gap-2.5 p-2.5 bg-slate-50/70 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition">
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

              {/* Botones Anterior y Siguiente del Paso 2 */}
              <div className="hidden sm:flex justify-between items-center pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setPasoActual(1)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="px-6 py-3 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-2xl border-2 border-slate-300 transition cursor-pointer"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  onClick={irASiguientePaso}
                  style={{ backgroundColor: '#4b4c99' }}
                  className="px-8 py-3.5 text-white font-black text-xs rounded-2xl shadow-md hover:opacity-95 transition active:scale-[0.98] uppercase tracking-wider cursor-pointer"
                >
                  Siguiente →
                </button>
              </div>
            </div>
          )}

          {/* =====================================================================
              PASO 3: VALIDAR, SITUACIÓN DE APRENDIZAJE Y GENERAR PLANIFICACIÓN
              ===================================================================== */}
          {pasoActual === 3 && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#f6c358] text-[#262161] text-[10px] font-black uppercase tracking-wider">
                      Paso 3
                    </span>
                    <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
                      Validar selección y Situación de Aprendizaje
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">
                    {form.noNinos || '0'} niños/as
                  </span>
                </div>

                {/* Resumen de validación */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Grado y ámbito</span>
                    <span className="font-bold text-slate-900">
                      {gradoSeleccionado} • {ambitoSeleccionado}
                    </span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Destrezas / bloques</span>
                    <span className={`font-black ${bloquesMarcados.length > 0 ? 'text-[#4b4c99]' : 'text-rose-600'}`}>
                      {bloquesMarcados.length > 0
                        ? `${bloquesMarcados.length} ${bloquesMarcados.length === 1 ? 'destreza configurada' : 'destrezas configuradas'}`
                        : 'Falta seleccionar destreza (Paso 1)'}
                    </span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Indicadores y saberes</span>
                    <span className="font-bold text-slate-900">
                      {totalSaberesMarcados > 0
                        ? `${totalSaberesMarcados} seleccionados por ti`
                        : 'Se asignarán automáticamente por IA'}
                    </span>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Título de la Experiencia</label>
                    <input 
                      type="text" 
                      value={form.tituloSia}
                      onChange={(e) => setForm({...form, tituloSia: e.target.value})}
                      placeholder="Ej: Jugando aprendo a convivir en armonía..."
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-bold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs" 
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Número de niñas y niños</label>
                    <input 
                      type="text" 
                      value={form.noNinos}
                      onChange={(e) => setForm({...form, noNinos: e.target.value})}
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-black text-slate-950 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs" 
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Formato de vista / exportación</label>
                    <select
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-bold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition shadow-2xs cursor-pointer"
                      value={formatoImpresion}
                      onChange={(e) => setFormatoImpresion(e.target.value as any)}
                    >
                      <option value="horizontal_inicial">Formato horizontal / ficha semanal</option>
                      <option value="oficial_inicial">Formato oficial Inicial / Preparatoria</option>
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Descripción de la Experiencia <span className="text-orange-700 font-bold uppercase text-[9px]">Opcional</span>
                    </label>
                    <textarea 
                      rows={2} 
                      value={form.descripcionSia}
                      onChange={(e) => setForm({...form, descripcionSia: e.target.value})}
                      placeholder="Opcional: Describe el escenario lúdico de aprendizaje. Si lo dejas vacío, la IA lo generará." 
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-semibold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition resize-none shadow-2xs"
                    ></textarea>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Conexiones curriculares (Ámbitos relacionados)</label>
                    <textarea 
                      rows={2} 
                      value={form.asignaturasConexion}
                      onChange={(e) => setForm({...form, asignaturasConexion: e.target.value})}
                      placeholder="- Identidad y Autonomía&#10;- Convivencia&#10;- Expresión Artística"
                      className="w-full p-3 sm:p-3.5 border-2 border-slate-400 rounded-2xl text-xs font-semibold text-slate-900 bg-white focus:border-[#4b4c99] outline-none transition resize-none shadow-2xs"
                    ></textarea>
                  </div>
                </div>
              </div>

              {/* TARJETA UX: COMPARTIR EN EL BANCO COLABORATIVO EDUCAMET */}
              <div
                className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-2 transition-all duration-300 shadow-xs ${
                  compartirComunidad
                    ? 'border-[#45b3a5] bg-gradient-to-r from-[#4b4c99]/[0.05] via-white to-[#45b3a5]/[0.09]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                        compartirComunidad
                          ? 'bg-[#45b3a5] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                      </svg>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#f6c358] text-[#262161] font-black text-[10px] uppercase tracking-wider">
                          Comunidad Educamet
                        </span>
                        <h3 className="text-xs sm:text-sm font-black text-slate-900">
                          ¿Quieres compartir esta planificación con más docentes del país?
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {compartirComunidad ? (
                          <>
                            <strong className="text-[#1b6e64]">Activado:</strong> Tu planificación aparecerá en el{' '}
                            <strong>Banco Colaborativo</strong> para inspirar a otros colegas. Nadie podrá editar tu original y tus datos privados nunca se comparten.
                          </>
                        ) : (
                          <>
                            <strong className="text-slate-700">Modo privado:</strong> Esta planificación se guardará únicamente en tu panel personal y no será visible para otros docentes.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div
                    role="group"
                    aria-label="Compartir planificación con otros docentes"
                    className="grid grid-cols-2 sm:flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/90 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => setCompartirComunidad(true)}
                      className={`px-3.5 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        compartirComunidad
                          ? 'bg-[#45b3a5] text-white shadow-xs'
                          : 'text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.8" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      <span>Sí, compartir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCompartirComunidad(false)}
                      className={`px-3.5 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        !compartirComunidad
                          ? 'bg-slate-800 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <span>No, solo para mí</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* BOTONES FINALES DEL PASO 3: ANTERIOR Y GENERAR PLANIFICACIÓN */}
              <div className="hidden sm:flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPasoActual(2)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="px-6 py-3.5 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-2xl border-2 border-slate-300 transition cursor-pointer"
                >
                  ← Anterior
                </button>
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
            </div>
          )}

        </form>
      </div>

      {/* VENTANA FLOTANTE DE MENSAJES / AVISOS */}
      {modalMensaje && mounted && createPortal(
        <div
          onClick={() => setModalMensaje(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[28px] max-w-sm w-full p-6 sm:p-7 shadow-2xl border border-slate-200 text-center space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div
              className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center ${
                modalMensaje.tipo === 'error'
                  ? 'bg-rose-50 text-[#de5860] border border-rose-200'
                  : 'bg-indigo-50 text-[#4b4c99] border border-indigo-200'
              }`}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-black text-slate-950 uppercase tracking-wider">
                {modalMensaje.titulo}
              </h3>
              <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                {modalMensaje.texto}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setModalMensaje(null)}
              style={{ backgroundColor: '#4b4c99' }}
              className="w-full py-2.5 px-5 rounded-xl text-white font-black text-xs uppercase tracking-wider hover:opacity-95 transition cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* BARRA FIJA INFERIOR PARA CELULAR */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 flex items-center gap-2.5 shadow-lg">
        {pasoActual === 1 ? (
          <>
            <Link
              href="/docente/planificador"
              className="px-4 py-3 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl text-center shrink-0"
            >
              Cancelar
            </Link>
            <button
              type="button"
              onClick={irASiguientePaso}
              style={{ backgroundColor: '#4b4c99' }}
              className="flex-1 py-3 px-4 text-white font-black text-xs rounded-xl uppercase tracking-wider shadow-md cursor-pointer text-center"
            >
              Siguiente →
            </button>
          </>
        ) : pasoActual === 2 ? (
          <>
            <button
              type="button"
              onClick={() => {
                setPasoActual(1)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              className="px-4 py-3 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl text-center shrink-0 cursor-pointer"
            >
              ← Anterior
            </button>
            <button
              type="button"
              onClick={irASiguientePaso}
              style={{ backgroundColor: '#4b4c99' }}
              className="flex-1 py-3 px-4 text-white font-black text-xs rounded-xl uppercase tracking-wider shadow-md cursor-pointer text-center"
            >
              Siguiente →
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setPasoActual(2)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              className="px-4 py-3 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl text-center shrink-0 cursor-pointer"
            >
              ← Anterior
            </button>
            <button
              type="button"
              onClick={generarYGuardarPlanificacion}
              disabled={generandoIA || cupoAgotado}
              style={{ backgroundColor: cupoAgotado ? '#94a3b8' : '#4b4c99' }}
              className="flex-1 py-3 px-4 text-white font-black text-xs rounded-xl uppercase tracking-wider shadow-md cursor-pointer disabled:cursor-not-allowed text-center"
            >
              {generandoIA ? 'Generando...' : cuposRestantesMes === 0 ? 'Cupo agotado' : cuposRestantesDia === 0 ? 'Límite diario' : 'Generar planificación'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}