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

interface BloqueCompetencia {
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

function crearBloqueVacio(id: number, competencia = ''): BloqueCompetencia {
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

export default function PlanificadorPilotoNuevoPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get('id')

  const [mounted, setMounted] = useState(false)
  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)

  const LIMITE_DIARIO = 10
  const LIMITE_MENSUAL_BASE = 60
  const PRECIO_CREDITO = 0.15

  const [planificacionesHoy, setPlanificacionesHoy] = useState(0)
  const [planificacionesMes, setPlanificacionesMes] = useState(0)
  const [creditosExtraMes, setCreditosExtraMes] = useState(0)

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

  const añosPorSubnivel: Record<string, string[]> = {
    'Básica Elemental': ['2do Grado EGB', '3ro Grado EGB', '4to Grado EGB'],
    'Básica Media': ['5to Grado EGB', '6to Grado EGB', '7mo Grado EGB'],
    'Básica Superior': ['8vo Grado EGB', '9no Grado EGB', '10mo Grado EGB'],
    'Bachillerato': ['1er Año Bachillerato', '2do Año Bachillerato', '3er Año Bachillerato'],
    'Educación Inicial': ['Inicial 3-4 años', 'Inicial 4-5 años']
  }

  const subnivelesDisponibles = Object.keys(añosPorSubnivel)

  const [subnivel, setSubnivel] = useState('Básica Media')
  const gradosVisibles = añosPorSubnivel[subnivel] || []

  const [gradoSeleccionado, setGradoSeleccionado] = useState('5to Grado EGB')
  const [materiaSeleccionada, setMateriaSeleccionada] = useState('Matemática')
  const [paraleloSeleccionado, setParaleloSeleccionado] = useState('A')

  const [registrosCurriculares, setRegistrosCurriculares] = useState<any[]>([])
  const [competenciasDisponibles, setCompetenciasDisponibles] = useState<string[]>([])
  const [busquedaCompetencia, setBusquedaCompetencia] = useState('')
  const [cargandoCurriculo, setCargandoCurriculo] = useState(false)

  // Paso guiado activo (1, 2 o 3)
  const [pasoActual, setPasoActual] = useState<1 | 2 | 3>(1)

  const [form, setForm] = useState({
    trimestre: 'Primer Trimestre',
    noSemanas: '7',
    tituloSia: 'Pensamiento crítico, voz ética y creación',
    descripcionSia: '',
    asignaturasConexion: '',
    competenciaEspecifica: ''
  })

  const [bloquesCompetencias, setBloquesCompetencias] = useState<BloqueCompetencia[]>([
    crearBloqueVacio(1)
  ])

  const [mostrarIndicadoresManuales, setMostrarIndicadoresManuales] = useState(true)
  const [formatoImpresion, setFormatoImpresion] = useState<'piloto_oficial' | 'piloto_v2'>('piloto_oficial')
  const [compartirComunidad, setCompartirComunidad] = useState<boolean>(true)

  const [semanas, setSemanas] = useState(
    Array.from({ length: 7 }, (_, i) => ({
      numero: i + 1,
      tema: `Tema ${i + 1}`,
      indicador: '',
      inicio: '',
      desarrollo: '',
      cierre: '',
      recursos: 'Material concreto, soportes visuales, recursos digitales.',
      tecnica: 'Observación sistemática',
      instrumento: 'Rúbrica de evaluación / Lista de cotejo'
    }))
  )

  const materiasDisponibles = [
    'Matemática', 'Lengua y Literatura', 'Ciencias Naturales', 'Estudios Sociales',
    'Educación Física', 'Educación Cultural y Artística (ECA)', 'Idioma Extranjero (Inglés)',
    'Biología', 'Física', 'Química', 'Historia y Geografía', 'Educación para la Ciudadanía', 
    'Filosofía', 'Emprendimiento y Gestión',
  ]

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

  const handleSubnivelChange = (nuevoSubnivel: string) => {
    setSubnivel(nuevoSubnivel)
    const aniosDelSub = añosPorSubnivel[nuevoSubnivel] || []
    if (aniosDelSub.length > 0) {
      setGradoSeleccionado(aniosDelSub[0])
    }
  }

  useEffect(() => {
    cargarDatosDocente()
  }, [])

  useEffect(() => {
    if (gradoSeleccionado && materiaSeleccionada) {
      cargarCurriculoDesdeBD()
    }
  }, [materiaSeleccionada, gradoSeleccionado])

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
  ): BloqueCompetencia => {
    if (!competenciaTexto) {
      return crearBloqueVacio(bloqueId, '')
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
    if (!gradoSeleccionado || !materiaSeleccionada) return
    setCargandoCurriculo(true)
    setBusquedaCompetencia('')
    try {
      const { data, error } = await supabase
        .from('matriz_curricular_oficial')
        .select('*')
        .eq('asignatura', materiaSeleccionada)
        .eq('grado_curso', gradoSeleccionado)

      if (error) throw error

      if (data && data.length > 0) {
        setRegistrosCurriculares(data)
        const compsUnicas = Array.from(new Set(data.map(d => d.competencia).filter(Boolean)))
        setCompetenciasDisponibles(compsUnicas)

        if (compsUnicas.length > 0) {
          setBloquesCompetencias([construirBloqueDesdeCompetencia(Date.now(), compsUnicas[0], data)])
        } else {
          setBloquesCompetencias([crearBloqueVacio(Date.now())])
        }
      } else {
        setRegistrosCurriculares([])
        setCompetenciasDisponibles([])
        setBloquesCompetencias([crearBloqueVacio(Date.now())])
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
        return filtrados.length > 0 ? filtrados : [crearBloqueVacio(Date.now(), '')]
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

  const toggleSeleccion = (
    bloqueId: number,
    campo: 'indicadoresSeleccionados' | 'declarativosSeleccionados' | 'procedimentalesSeleccionados' | 'actitudinalesSeleccionados',
    valor: string
  ) => {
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

  const toggleTodosEnCategoria = (
    bloqueId: number,
    campo: 'indicadoresSeleccionados' | 'declarativosSeleccionados' | 'procedimentalesSeleccionados' | 'actitudinalesSeleccionados',
    disponibles: string[]
  ) => {
    setBloquesCompetencias(prev => prev.map(b => {
      if (b.id !== bloqueId) return b
      const actuales = b[campo]
      const todosMarcados = disponibles.length > 0 && disponibles.every(item => actuales.includes(item))
      return {
        ...b,
        [campo]: todosMarcados ? [] : [...disponibles],
      }
    }))
  }

  const handleNoSemanasChange = (nuevoValor: string) => {
    const num = parseInt(nuevoValor) || 7
    const cantidad = Math.max(1, Math.min(12, num))
    setForm(prev => ({ ...prev, noSemanas: cantidad.toString() }))
    
    setSemanas(prev => {
      if (cantidad === prev.length) return prev
      if (cantidad > prev.length) {
        const extra = Array.from({ length: cantidad - prev.length }, (_, i) => ({
          numero: prev.length + i + 1,
          tema: `Tema ${prev.length + i + 1}`,
          indicador: '',
          inicio: '',
          desarrollo: '',
          cierre: '',
          recursos: 'Material concreto, soportes visuales, recursos digitales.',
          tecnica: 'Observación sistemática',
          instrumento: 'Rúbrica de evaluación / Lista de cotejo'
        }))
        return [...prev, ...extra]
      } else {
        return prev.slice(0, cantidad)
      }
    })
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
      abrirMensajeFlotante('Sesión no activa', 'No hay una sesión activa de docente.', 'error')
      return
    }

    const { dia, mes, extra } = await consultarCuotasConsumo(user.id)
    const limiteMensualTotal = LIMITE_MENSUAL_BASE + extra

    if (dia >= LIMITE_DIARIO) {
      abrirMensajeFlotante('Límite diario alcanzado', `Has alcanzado el límite diario de ${LIMITE_DIARIO} planificaciones por día. Podrás generar más mañana.`)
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
          tipoModelo: 'secuencia_piloto_zona6',
          asignatura: materiaSeleccionada,
          subnivel: subnivel,
          grado: gradoSeleccionado,
          trimestre: form.trimestre,
          noSemanas: parseInt(form.noSemanas) || 7,
          bloquesManuales: bloquesValidos,
          formatoImpresion: formatoImpresion,
          tituloSiaUsuario: form.tituloSia,
          descripcionSiaUsuario: form.descripcionSia,
          temasTrimestreUsuario: form.asignaturasConexion
        })
      })

      clearTimeout(timeoutId)

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `Error del servidor (${res.status}). Intenta nuevamente.`)
      }

      const data = await res.json()
      if (data.error) throw new Error(data.error)

      const semanasGeneradas = data.semanas && Array.isArray(data.semanas) 
        ? data.semanas.map((s: any, idx: number) => ({
            numero: s.numero || (idx + 1),
            tema: s.temaSemana || s.tema || `Tema ${idx + 1}`,
            competencia: s.competencia || '',
            codigoIndicador: s.codigoIndicador || '',
            indicador: s.indicador || s.codigoIndicador || '',
            declarativo: s.declarativo || '',
            procedimental: s.procedimental || '',
            actitudinal: s.actitudinal || '',
            inicio: s.sugerenciasInicio || '',
            desarrollo: s.sugerenciasDesarrollo || '',
            cierre: s.sugerenciasCierre || '',
            recursos: s.recursos || 'Material concreto, soportes visuales, recursos digitales.',
            tecnica: s.tecnica || 'Análisis de desempeño y Coevaluación',
            instrumento: s.instrumento || 'Escala descriptiva y Rúbrica sintética'
          }))
        : semanas

      const paraleloSeguro = (paraleloSeleccionado || 'A').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2) || 'A'
      const nombreAutor = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim() || 'Docente Educamet'

      const datosPlan = {
        docente_id: user.id,
        autor_nombre: nombreAutor,
        institucion_id: docente?.institucion_id,
        asignatura: materiaSeleccionada,
        subnivel: subnivel,
        grado_curso: gradoSeleccionado,
        paralelo: paraleloSeguro,
        trimestre: form.trimestre,
        no_semanas: form.noSemanas,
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
      const formatoParam = formatoImpresion === 'piloto_v2' ? 'actualizado' : 'oficial'

      setTimeout(() => {
        router.push(`/docente/planificadorpiloto/ver?id=${nuevoId}&formato=${formatoParam}`)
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
  const cantidadCompetenciasSeleccionadas = bloquesMarcados.length
  const sinCompetenciaSeleccionada = cantidadCompetenciasSeleccionadas === 0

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

  const claseCajonVisible =
    'w-full px-4 py-3.5 border-2 border-slate-500 rounded-2xl text-sm font-bold text-slate-950 bg-white focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/25 outline-none transition shadow-2xs'

  const claseItemCurricular =
    'flex items-start gap-3 p-3.5 bg-white border border-slate-200/90 rounded-xl cursor-pointer hover:border-[#4b4c99]/60 transition text-xs leading-relaxed'

  const pasosGuia = [
    {
      num: 1 as const,
      titulo: 'Paso 1: Datos y competencias',
      detalle: `${cantidadCompetenciasSeleccionadas} ${cantidadCompetenciasSeleccionadas === 1 ? 'competencia' : 'competencias'}`,
    },
    {
      num: 2 as const,
      titulo: 'Paso 2: Indicadores y saberes',
      detalle: totalSaberesMarcados > 0 ? `${totalSaberesMarcados} seleccionados` : 'Opcional (IA apoya)',
    },
    {
      num: 3 as const,
      titulo: 'Paso 3: Validar y generar',
      detalle: 'Revisión y creación',
    },
  ]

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
        
        {/* CABECERA ELEGANTE + BARRA DE 3 PASOS GUIADOS */}
        <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4">
            <div className="space-y-1">
              <Link href="/docente/planificadorpiloto" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#4b4c99] font-bold transition">
                ← Volver al listado
              </Link>
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
                Nueva microcurricular por competencias (Piloto Zona 6)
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

          {/* Guía visual en 3 pasos para nuevos usuarios */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100">
            {pasosGuia.map((p) => {
              const activo = pasoActual === p.num
              const bloqueado = p.num > 1 && sinCompetenciaSeleccionada
              return (
                <button
                  key={p.num}
                  type="button"
                  onClick={() => intentarCambiarPaso(p.num)}
                  className={`p-3 rounded-2xl border-2 text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                    activo
                      ? 'bg-indigo-50/80 border-[#4b4c99] text-slate-950'
                      : bloqueado
                      ? 'bg-slate-50/80 border-slate-200 text-slate-500 hover:border-slate-300'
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
              PASO 1: SELECCIÓN DE DATOS Y COMPETENCIAS
              ===================================================================== */}
          {pasoActual === 1 && (
            <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-[#4b4c99] text-white text-[10px] font-black uppercase tracking-wider">
                    Paso 1
                  </span>
                  <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
                    Selección de datos y competencias
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4b4c99] bg-indigo-50/90 border border-indigo-200/70 px-3 py-1 rounded-full self-start sm:self-auto">
                  {materiaSeleccionada} • {gradoSeleccionado} "{(paraleloSeleccionado || 'A').toUpperCase()}" • {form.noSemanas} sem.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider mr-1">
                  Trimestre:
                </span>
                {(['Primer Trimestre', 'Segundo Trimestre', 'Tercer Trimestre'] as const).map((trim) => {
                  const activo = form.trimestre === trim
                  return (
                    <button
                      key={trim}
                      type="button"
                      onClick={() => setForm({ ...form, trimestre: trim })}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                        activo
                          ? 'bg-[#4b4c99] text-white border-[#4b4c99] shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#4b4c99]/40 hover:bg-indigo-50/40'
                      }`}
                    >
                      {trim}
                    </button>
                  )
                })}
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
                
                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Subnivel</label>
                  <select 
                    className={claseCajonVisible + ' cursor-pointer'}
                    value={subnivel}
                    onChange={(e) => handleSubnivelChange(e.target.value)}
                  >
                    {subnivelesDisponibles.map((sub, i) => (
                      <option key={i} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Grado / Curso</label>
                  <select 
                    className={claseCajonVisible + ' cursor-pointer'}
                    value={gradoSeleccionado}
                    onChange={(e) => setGradoSeleccionado(e.target.value)}
                  >
                    {gradosVisibles.map((g, i) => (
                      <option key={i} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Asignatura</label>
                  <select 
                    className={claseCajonVisible + ' cursor-pointer'}
                    value={materiaSeleccionada}
                    onChange={(e) => setMateriaSeleccionada(e.target.value)}
                  >
                    {materiasDisponibles.map((mat, i) => (
                      <option key={i} value={mat}>{mat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">Paralelo</label>
                  <input 
                    type="text" 
                    className={claseCajonVisible + ' uppercase'}
                    value={paraleloSeleccionado}
                    onChange={(e) => setParaleloSeleccionado(e.target.value)}
                    maxLength={2}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">N.° de semanas</label>
                  <input 
                    type="number" 
                    min="1"
                    max="12"
                    className={claseCajonVisible}
                    value={form.noSemanas}
                    onChange={(e) => handleNoSemanasChange(e.target.value)}
                  />
                </div>

              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Competencias específicas ({competenciasDisponibles.length} disponibles)
                    </h3>
                    <p className="text-xs font-bold text-[#4b4c99] mt-0.5">
                      {cantidadCompetenciasSeleccionadas}{' '}
                      {cantidadCompetenciasSeleccionadas === 1 ? 'competencia seleccionada' : 'competencias seleccionadas'}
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
                      placeholder="Buscar competencia..."
                      className="w-full sm:w-64 pl-9 pr-3 py-2 border-2 border-slate-400 rounded-full text-xs font-bold text-slate-950 bg-white focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20 outline-none transition"
                    />
                  </div>
                </div>

                {cargandoCurriculo ? (
                  <div className="py-8 text-center text-xs font-bold text-slate-500">
                    Cargando competencias de {materiaSeleccionada}...
                  </div>
                ) : competenciasFiltradas.length === 0 ? (
                  <div className="py-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs font-semibold text-slate-500">
                    No hay competencias que coincidan con la búsqueda en {materiaSeleccionada} ({gradoSeleccionado}).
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
                    href="/docente/planificadorpiloto"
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
              PASO 2: SELECCIÓN DE INDICADORES Y SABERES (OPCIONAL, IA APOYA)
              ===================================================================== */}
          {pasoActual === 2 && (
            <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 space-y-5">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-[#45b3a5] text-white text-[10px] font-black uppercase tracking-wider">
                    Paso 2
                  </span>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
                      Selección individual de indicadores y saberes ({totalSaberesMarcados} seleccionados)
                    </h3>
                  </div>
                </div>
                <button 
                  type="button" 
                  onClick={() => setMostrarIndicadoresManuales(!mostrarIndicadoresManuales)}
                  className="self-start sm:self-auto px-3.5 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-[#4b4c99] border border-indigo-200/80 text-xs font-bold cursor-pointer transition"
                >
                  {mostrarIndicadoresManuales ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>

              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/90 border border-amber-300/80 text-xs text-slate-800 leading-relaxed">
                <strong className="font-black text-amber-950">¿No deseas marcar indicadores o saberes manualmente?</strong>{' '}
                Si no seleccionas indicadores ni saberes, <strong>la IA lo hará por ti</strong> eligiendo y organizando los más adecuados para las {form.noSemanas} semanas según las competencias elegidas.
              </div>
              
              {mostrarIndicadoresManuales && (
                <div className="space-y-5">
                  {bloquesMarcados.length === 0 ? (
                    <p className="text-xs text-slate-500 font-semibold text-center py-5 bg-slate-50 rounded-2xl border border-slate-200/70">
                      Selecciona una o más competencias en el Paso 1 para ver sus indicadores y saberes.
                    </p>
                  ) : (
                    bloquesMarcados.map((bloque, bIndex) => (
                      <div key={bloque.id} className="space-y-5 p-4 sm:p-5 bg-slate-50/80 rounded-2xl border border-slate-200/90">
                        <div className="pb-3 border-b border-slate-200/80 space-y-1.5">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-indigo-100/80 text-[#4b4c99] uppercase text-[10px] font-black tracking-wider">
                            Competencia #{bIndex + 1}
                          </span>
                          <h5 className="font-bold text-slate-950 text-xs leading-relaxed">
                            {bloque.competencia}
                          </h5>
                        </div>

                        {/* Indicadores de Evaluación */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-slate-800 uppercase text-[10px] tracking-wider">
                              Indicadores de Evaluación ({bloque.indicadoresSeleccionados.length}/{bloque.indicadoresDisponibles.length})
                            </span>
                            {bloque.indicadoresDisponibles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleTodosEnCategoria(bloque.id, 'indicadoresSeleccionados', bloque.indicadoresDisponibles)}
                                className="text-xs font-bold text-[#4b4c99] hover:underline cursor-pointer"
                              >
                                {bloque.indicadoresDisponibles.every(i => bloque.indicadoresSeleccionados.includes(i)) ? 'Quitar todos' : 'Seleccionar todos'}
                              </button>
                            )}
                          </div>
                          {bloque.indicadoresDisponibles.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Sin indicadores específicos registrados para esta competencia.</p>
                          ) : (
                            <div className="space-y-2">
                              {bloque.indicadoresDisponibles.map((ind, i) => (
                                <label key={i} className={claseItemCurricular}>
                                  <input 
                                    type="checkbox" 
                                    checked={bloque.indicadoresSeleccionados.includes(ind)}
                                    onChange={() => toggleSeleccion(bloque.id, 'indicadoresSeleccionados', ind)}
                                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#4b4c99] focus:ring-[#4b4c99] cursor-pointer shrink-0"
                                  />
                                  <span className="text-slate-800 font-medium leading-relaxed">{ind}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Saberes Declarativos */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-amber-800 uppercase text-[10px] tracking-wider">
                              Saberes Declarativos ({bloque.declarativosSeleccionados.length}/{bloque.declarativosDisponibles.length})
                            </span>
                            {bloque.declarativosDisponibles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleTodosEnCategoria(bloque.id, 'declarativosSeleccionados', bloque.declarativosDisponibles)}
                                className="text-xs font-bold text-amber-800 hover:underline cursor-pointer"
                              >
                                {bloque.declarativosDisponibles.every(i => bloque.declarativosSeleccionados.includes(i)) ? 'Quitar todos' : 'Seleccionar todos'}
                              </button>
                            )}
                          </div>
                          {bloque.declarativosDisponibles.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Sin saberes declarativos registrados para esta competencia.</p>
                          ) : (
                            <div className="space-y-2">
                              {bloque.declarativosDisponibles.map((sab, i) => (
                                <label key={i} className={claseItemCurricular}>
                                  <input 
                                    type="checkbox" 
                                    checked={bloque.declarativosSeleccionados.includes(sab)}
                                    onChange={() => toggleSeleccion(bloque.id, 'declarativosSeleccionados', sab)}
                                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer shrink-0"
                                  />
                                  <span className="text-slate-800 font-medium leading-relaxed">{sab}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Saberes Procedimentales */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-teal-800 uppercase text-[10px] tracking-wider">
                              Saberes Procedimentales ({bloque.procedimentalesSeleccionados.length}/{bloque.procedimentalesDisponibles.length})
                            </span>
                            {bloque.procedimentalesDisponibles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleTodosEnCategoria(bloque.id, 'procedimentalesSeleccionados', bloque.procedimentalesDisponibles)}
                                className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                              >
                                {bloque.procedimentalesDisponibles.every(i => bloque.procedimentalesSeleccionados.includes(i)) ? 'Quitar todos' : 'Seleccionar todos'}
                              </button>
                            )}
                          </div>
                          {bloque.procedimentalesDisponibles.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Sin saberes procedimentales registrados para esta competencia.</p>
                          ) : (
                            <div className="space-y-2">
                              {bloque.procedimentalesDisponibles.map((sab, i) => (
                                <label key={i} className={claseItemCurricular}>
                                  <input 
                                    type="checkbox" 
                                    checked={bloque.procedimentalesSeleccionados.includes(sab)}
                                    onChange={() => toggleSeleccion(bloque.id, 'procedimentalesSeleccionados', sab)}
                                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer shrink-0"
                                  />
                                  <span className="text-slate-800 font-medium leading-relaxed">{sab}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Saberes Actitudinales */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-rose-800 uppercase text-[10px] tracking-wider">
                              Saberes Actitudinales ({bloque.actitudinalesSeleccionados.length}/{bloque.actitudinalesDisponibles.length})
                            </span>
                            {bloque.actitudinalesDisponibles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleTodosEnCategoria(bloque.id, 'actitudinalesSeleccionados', bloque.actitudinalesDisponibles)}
                                className="text-xs font-bold text-rose-800 hover:underline cursor-pointer"
                              >
                                {bloque.actitudinalesDisponibles.every(i => bloque.actitudinalesSeleccionados.includes(i)) ? 'Quitar todos' : 'Seleccionar todos'}
                              </button>
                            )}
                          </div>
                          {bloque.actitudinalesDisponibles.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Sin saberes actitudinales registrados para esta competencia.</p>
                          ) : (
                            <div className="space-y-2">
                              {bloque.actitudinalesDisponibles.map((sab, i) => (
                                <label key={i} className={claseItemCurricular}>
                                  <input 
                                    type="checkbox" 
                                    checked={bloque.actitudinalesSeleccionados.includes(sab)}
                                    onChange={() => toggleSeleccion(bloque.id, 'actitudinalesSeleccionados', sab)}
                                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                                  />
                                  <span className="text-slate-800 font-medium leading-relaxed">{sab}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>

                      </div>
                    ))
                  )}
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
              PASO 3: VALIDAR LO SELECCIONADO, DATOS ADMINISTRATIVOS Y GENERAR
              ===================================================================== */}
          {pasoActual === 3 && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-xs border-2 border-slate-300 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b-2 border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg bg-[#f6c358] text-[#262161] text-[10px] font-black uppercase tracking-wider">
                      Paso 3
                    </span>
                    <h2 className="text-sm font-black text-slate-950 uppercase tracking-wider">
                      Validar selección y datos administrativos
                    </h2>
                  </div>
                  <span className="text-xs font-extrabold text-slate-900 bg-slate-200 px-3 py-1 rounded-lg self-start sm:self-auto">
                    {formatoImpresion === 'piloto_oficial' ? 'Formato oficial' : 'Formato actualizado'}
                  </span>
                </div>

                {/* Cuadro de validación previa antes de generar */}
                <div className="p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 space-y-2 text-xs">
                  <p className="font-black text-slate-950 uppercase text-[11px] tracking-wider">
                    Resumen de validación antes de generar:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Curso y periodo</span>
                      <span className="font-bold text-slate-900">
                        {materiaSeleccionada} • {gradoSeleccionado} "{(paraleloSeleccionado || 'A').toUpperCase()}" ({form.noSemanas} sem.)
                      </span>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Competencias</span>
                      <span className={`font-black ${cantidadCompetenciasSeleccionadas > 0 ? 'text-[#4b4c99]' : 'text-rose-600'}`}>
                        {cantidadCompetenciasSeleccionadas > 0
                          ? `${cantidadCompetenciasSeleccionadas} ${cantidadCompetenciasSeleccionadas === 1 ? 'competencia lista' : 'competencias listas'}`
                          : 'Falta seleccionar competencia (Paso 1)'}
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
                </div>
                
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-slate-950 uppercase tracking-wider mb-1.5">
                        Formato Word / PDF
                      </label>
                      <select 
                        className={claseCajonVisible + ' cursor-pointer'}
                        value={formatoImpresion}
                        onChange={(e) => setFormatoImpresion(e.target.value as any)}
                      >
                        <option value="piloto_oficial">Formato piloto oficial (inicio / desarrollo / cierre)</option>
                        <option value="piloto_v2">Formato actualizado (semana / fase)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-950 uppercase tracking-wider mb-1.5">
                        Título
                      </label>
                      <input 
                        type="text" 
                        value={form.tituloSia}
                        onChange={(e) => setForm({...form, tituloSia: e.target.value})}
                        className={claseCajonVisible} 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-slate-950 uppercase tracking-wider mb-1.5">
                        Situación de aprendizaje{' '}
                        <span className="text-amber-900 bg-[#f6c358] px-2 py-0.5 rounded font-black uppercase text-[10px]">
                          Opcional
                        </span>
                      </label>
                      <textarea 
                        rows={3} 
                        value={form.descripcionSia}
                        onChange={(e) => setForm({...form, descripcionSia: e.target.value})}
                        placeholder="Opcional. Si lo dejas vacío, la IA redacta la descripción del trimestre." 
                        className={claseCajonVisible + ' resize-none placeholder-slate-500'}
                      ></textarea>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-950 uppercase tracking-wider mb-1.5">
                        Temas del trimestre{' '}
                        <span className="text-amber-900 bg-[#f6c358] px-2 py-0.5 rounded font-black uppercase text-[10px]">
                          Opcional
                        </span>
                      </label>
                      <textarea 
                        rows={3} 
                        value={form.asignaturasConexion}
                        onChange={(e) => setForm({...form, asignaturasConexion: e.target.value})}
                        placeholder="Escribe un tema por línea..." 
                        className={claseCajonVisible + ' resize-none placeholder-slate-500'}
                      ></textarea>
                    </div>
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
                  className="px-9 py-3.5 text-white font-black text-xs rounded-2xl shadow-lg hover:opacity-95 transition active:scale-[0.98] uppercase tracking-wider cursor-pointer border-0 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {generandoIA ? 'Generando...' : cuposRestantesMes === 0 ? 'Cupo mensual agotado' : cuposRestantesDia === 0 ? 'Límite diario (10/10)' : 'Generar planificación'}
                </button>
              </div>
            </div>
          )}

        </form>
      </div>

      {/* BARRA FIJA INFERIOR PARA CELULAR */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 flex items-center gap-2.5 shadow-lg">
        {pasoActual === 1 ? (
          <>
            <Link
              href="/docente/planificadorpiloto"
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
              className="flex-1 py-3 px-4 text-white font-black text-xs rounded-xl uppercase tracking-wider shadow-md cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed text-center"
            >
              {generandoIA ? 'Generando...' : cuposRestantesMes === 0 ? 'Cupo agotado' : cuposRestantesDia === 0 ? 'Límite diario' : 'Generar planificación'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}