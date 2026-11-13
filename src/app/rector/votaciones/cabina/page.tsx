'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'

export default function CabinaVotacionPage() {
  const [identificadorMaquina, setIdentificadorMaquina] = useState('')
  const [mesaAutenticada, setMesaAutenticada] = useState<any>(null)
  
  // Estados para búsqueda por texto y filtros por Jornada, Curso / Paralelo
  const [busqueda, setBusqueda] = useState('')
  const [jornadasDisponibles, setJornadasDisponibles] = useState<string[]>([])
  const [jornadaSeleccionada, setJornadaSeleccionada] = useState('')
  const [cursosDisponibles, setCursosDisponibles] = useState<string[]>([])
  const [cursoSeleccionado, setCursoSeleccionado] = useState('')
  const [paraleloSeleccionado, setParaleloSeleccionado] = useState('')
  const [filtroEstadoVoto, setFiltroEstadoVoto] = useState<'todos' | 'pendientes' | 'votados'>('pendientes')
  
  const [estudiantesCoincidentes, setEstudiantesCoincidentes] = useState<any[]>([])
  const [estudianteSeleccionado, setEstudianteSeleccionado] = useState<any>(null)
  const [listas, setListas] = useState<any[]>([])
  const [votoProcesado, setVotoProcesado] = useState(false)
  const [certificadoActual, setCertificadoActual] = useState<any>(null)
  const [guardandoVoto, setGuardandoVoto] = useState(false)

  // Estado para la ventana flotante de confirmación de voto
  const [modalConfirmacion, setModalConfirmacion] = useState<{
    abierto: boolean
    opcionId: string
    nombreOpcion: string
    color?: string
  }>({
    abierto: false,
    opcionId: '',
    nombreOpcion: '',
    color: '#4b4c99'
  })

  // Estado para la ventana flotante de "Estudiante Ya Votó"
  const [modalYaVoto, setModalYaVoto] = useState<{
    abierto: boolean
    estudiante: string
    hora: string
  }>({
    abierto: false,
    estudiante: '',
    hora: ''
  })

  // 1. Autenticar equipo en la mesa y cargar filtros de la institución
  const verificarMaquina = async () => {
    const idLimpio = identificadorMaquina.trim()
    if (!idLimpio) return

    try {
      const { data: mesa, error } = await supabase
        .from('elecciones_mesas')
        .select(`
          id,
          nombre_mesa,
          identificador_maquina,
          eleccion_id,
          activa,
          elecciones (
            id,
            titulo,
            estado,
            institucion_id,
            anio_lectivo
          )
        `)
        .eq('identificador_maquina', idLimpio)
        .eq('activa', true)
        .maybeSingle()

      if (error || !mesa) {
        alert('Identificador de máquina no encontrado o terminal no autorizada.')
        return
      }

      const eleccionAsociada = mesa.elecciones as any
      if (!eleccionAsociada) {
        alert('La máquina no tiene un proceso electoral vinculado.')
        return
      }

      // Validar si las elecciones ya finalizaron desde el ingreso
      if (eleccionAsociada.estado === 'finalizado') {
        setMesaAutenticada({ ...mesa, elecciones: eleccionAsociada })
        return
      }

      if (eleccionAsociada.estado !== 'activa') {
        alert(`El proceso electoral está en estado "${eleccionAsociada.estado.toUpperCase()}". Debe ser iniciado desde el panel Rector.`)
        return
      }

      let instData: any = { nombre_institucion: 'UNIDAD EDUCATIVA', logo_url: '' }
      if (eleccionAsociada.institucion_id) {
        const { data: inst } = await supabase
          .from('instituciones')
          .select('nombre_institucion, logo_url')
          .eq('id', eleccionAsociada.institucion_id)
          .maybeSingle()

        if (inst) instData = inst
      }

      setMesaAutenticada({
        ...mesa,
        elecciones: {
          ...eleccionAsociada,
          instituciones: instData
        }
      })

      const { data: lis } = await supabase
        .from('elecciones_listas')
        .select('*, elecciones_candidatos(*)')
        .eq('eleccion_id', mesa.eleccion_id)
        .order('numero_lista', { ascending: true })

      setListas(lis || [])

      await cargarFiltrosInstitucion(eleccionAsociada.institucion_id, eleccionAsociada.anio_lectivo)

    } catch (err: any) {
      alert('Error de conexión: ' + err.message)
    }
  }

  // Opcional: Escuchar en tiempo real si el estado cambia a 'finalizado' mientras la cabina está abierta
  useEffect(() => {
    if (!mesaAutenticada || !mesaAutenticada.eleccion_id) return

    const channel = supabase
      .channel('cambios-estado-eleccion')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'elecciones',
          filter: `id=eq.${mesaAutenticada.elecciones.id}`
        },
        (payload) => {
          if (payload.new && payload.new.estado) {
            setMesaAutenticada((prev: any) => ({
              ...prev,
              elecciones: {
                ...prev.elecciones,
                estado: payload.new.estado
              }
            }))
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [mesaAutenticada?.elecciones?.id])

  const cargarFiltrosInstitucion = async (institucionId: string, anioLectivo: string) => {
    try {
      let todosLosEsts: any[] = []
      let pageSize = 1000
      let page = 0
      let continuar = true

      while (continuar) {
        const { data } = await supabase
          .from('estudiantes')
          .select('grado_curso, jornada')
          .eq('institucion_id', institucionId)
          .eq('estado', 'activo')
          .eq('anio_lectivo', anioLectivo)
          .range(page * pageSize, (page + 1) * pageSize - 1)

        if (!data || data.length === 0) {
          continuar = false
        } else {
          todosLosEsts = [...todosLosEsts, ...data]
          if (data.length < pageSize) {
            continuar = false
          } else {
            page++
          }
        }
      }

      if (todosLosEsts.length > 0) {
        const cursosUnicos = Array.from(new Set(todosLosEsts.map(d => d?.grado_curso))).filter(Boolean) as string[]
        cursosUnicos.sort()
        setCursosDisponibles(cursosUnicos)

        const jornadasUnicas = Array.from(new Set(todosLosEsts.map(d => d?.jornada))).filter(Boolean) as string[]
        jornadasUnicas.sort()
        setJornadasDisponibles(jornadasUnicas)
      }
    } catch (e) {
      console.error('Error cargando filtros de cursos y jornadas:', e)
    }
  }

  // 2. Cargar estudiantes filtrados por jornada, curso, paralelo y estado con paginación por lotes
  useEffect(() => {
    if (!mesaAutenticada || mesaAutenticada.elecciones?.estado === 'finalizado') return
    buscarEstudiantesConFiltros()
  }, [jornadaSeleccionada, cursoSeleccionado, paraleloSeleccionado, filtroEstadoVoto, busqueda])

  const buscarEstudiantesConFiltros = async () => {
    try {
      const elecId = mesaAutenticada.eleccion_id

      let todosLosPadronRows: any[] = []
      let pageSize = 1000
      let page = 0
      let continuar = true

      while (continuar) {
        const { data: padronRows, error } = await supabase
          .from('elecciones_padron')
          .select(`
            id,
            ya_voto,
            fecha_voto,
            estudiantes (
              id,
              apellidos,
              nombres,
              cedula,
              grado_curso,
              paralelo,
              jornada
            )
          `)
          .eq('eleccion_id', elecId)
          .range(page * pageSize, (page + 1) * pageSize - 1)

        if (error || !padronRows || padronRows.length === 0) {
          continuar = false
        } else {
          todosLosPadronRows = [...todosLosPadronRows, ...padronRows]
          if (padronRows.length < pageSize) {
            continuar = false
          } else {
            page++
          }
        }
      }

      let filtrados = todosLosPadronRows
        .map(p => {
          const estudiante = Array.isArray(p.estudiantes) ? p.estudiantes[0] : p.estudiantes
          return estudiante && estudiante.id
            ? {
                ...estudiante,
                padron_id: p.id,
                ya_voto: p.ya_voto,
                fecha_voto: p.fecha_voto
              }
            : null
        })
        .filter((e): e is NonNullable<typeof e> => e !== null)

      if (jornadaSeleccionada) {
        filtrados = filtrados.filter(e => e?.jornada === jornadaSeleccionada)
      }

      if (cursoSeleccionado) {
        filtrados = filtrados.filter(e => e?.grado_curso === cursoSeleccionado)
      }

      if (paraleloSeleccionado.trim()) {
        filtrados = filtrados.filter(e => e?.paralelo?.toUpperCase() === paraleloSeleccionado.trim().toUpperCase())
      }

      if (filtroEstadoVoto === 'pendientes') {
        filtrados = filtrados.filter(e => !e?.ya_voto)
      } else if (filtroEstadoVoto === 'votados') {
        filtrados = filtrados.filter(e => e?.ya_voto)
      }

      if (busqueda.trim().length >= 2) {
        const txt = busqueda.toLowerCase()
        filtrados = filtrados.filter(e => 
          `${e?.apellidos || ''} ${e?.nombres || ''} ${e?.cedula || ''}`.toLowerCase().includes(txt)
        )
      }

      filtrados.sort((a, b) => {
        const apA = a?.apellidos || ''
        const apB = b?.apellidos || ''
        return apA.localeCompare(apB)
      })

      setEstudiantesCoincidentes(filtrados)
    } catch (e) {
      console.error('Error al filtrar estudiantes:', e)
    }
  }

  // 3. Seleccionar estudiante y chequear padrón
  const seleccionarEstudiante = async (est: any) => {
    if (est.ya_voto) {
      const horaStr = est.fecha_voto 
        ? new Date(est.fecha_voto).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : 'Horario no registrado'

      setModalYaVoto({
        abierto: true,
        estudiante: `${est.apellidos} ${est.nombres}`,
        hora: horaStr
      })
      return
    }

    setEstudianteSeleccionado(est)
    setBusqueda('')
  }

  // 4. Abrir ventana flotante de confirmación
  const solicitarConfirmacionVoto = (opcionId: string, nombreOpcion: string, color?: string) => {
    setModalConfirmacion({
      abierto: true,
      opcionId,
      nombreOpcion,
      color: color || '#4b4c99'
    })
  }

  // 5. Sufragar anónimamente tras confirmar en el modal
  const ejecutarEmisionVoto = async () => {
    const { opcionId } = modalConfirmacion
    setGuardandoVoto(true)

    try {
      const codigoCert = `CERT-${Math.random().toString(36).substring(2, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`
      const codigoPapeleta = `PAP-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Date.now().toString().slice(-4)}`

      const { error: errVoto } = await supabase.from('elecciones_votos').insert({
        eleccion_id: mesaAutenticada.eleccion_id,
        mesa_id: mesaAutenticada.id,
        opcion_voto: opcionId,
        codigo_papeleta: codigoPapeleta
      })
      if (errVoto) throw errVoto

      const { error: errPadron } = await supabase
        .from('elecciones_padron')
        .update({
          ya_voto: true,
          fecha_voto: new Date().toISOString(),
          mesa_id: mesaAutenticada.id,
          codigo_certificado: codigoCert,
          codigo_papeleta: codigoPapeleta
        })
        .eq('eleccion_id', mesaAutenticada.eleccion_id)
        .eq('estudiante_id', estudianteSeleccionado.id)
      if (errPadron) throw errPadron

      const datosCertificado = {
        institucion: mesaAutenticada.elecciones.instituciones.nombre_institucion,
        logo_url: mesaAutenticada.elecciones.instituciones.logo_url,
        proceso: mesaAutenticada.elecciones.titulo,
        estudiante: `${estudianteSeleccionado.apellidos} ${estudianteSeleccionado.nombres}`,
        cedula: estudianteSeleccionado.cedula || 'S/N',
        curso: `${estudianteSeleccionado.grado_curso} "${estudianteSeleccionado.paralelo}"`,
        mesa: mesaAutenticada.nombre_mesa,
        fecha: new Date().toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' }),
        codigo: codigoCert
      }

      setCertificadoActual(datosCertificado)
      setModalConfirmacion({ abierto: false, opcionId: '', nombreOpcion: '' })
      setVotoProcesado(true)
    } catch (err: any) {
      alert('Error registrando voto: ' + err.message)
    } finally {
      setGuardandoVoto(false)
    }
  }

  const convertirImagenBase64 = async (url: string) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result)
        reader.readAsDataURL(blob)
      })
    } catch {
      return null
    }
  }

  // 6. Descargar Certificado
  const imprimirCertificado = async () => {
    if (!certificadoActual) return
    const { jsPDF } = await import('jspdf')

    const doc = new jsPDF({
      orientation: 'l',
      unit: 'mm',
      format: [75, 50]
    })

    doc.setDrawColor(75, 76, 153)
    doc.setLineWidth(0.4)
    doc.rect(2, 2, 71, 46)

    if (certificadoActual.logo_url) {
      const logoB64 = await convertirImagenBase64(certificadoActual.logo_url)
      if (logoB64) {
        doc.addImage(logoB64 as string, 'PNG', 3.5, 3.5, 7.5, 7.5)
      }
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.5)
    doc.setTextColor(30, 41, 59)
    doc.text((certificadoActual.institucion || 'UNIDAD EDUCATIVA').toUpperCase(), 40, 5.5, { align: 'center', maxWidth: 55 })

    doc.setFontSize(4.5)
    doc.setTextColor(75, 76, 153)
    doc.text('TRIBUNAL ELECTORAL ESTUDIANTIL', 40, 8.5, { align: 'center' })

    doc.setFontSize(6)
    doc.setTextColor(0, 0, 0)
    doc.text('CERTIFICADO DE VOTACIÓN', 40, 12, { align: 'center' })

    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.2)
    doc.line(4, 13.5, 71, 13.5)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(4.2)
    doc.setTextColor(71, 85, 105)
    doc.text('Estudiante:', 4, 16.5)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.2)
    doc.setTextColor(15, 23, 42)
    doc.text(certificadoActual.estudiante, 18, 16.5, { maxWidth: 52 })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(4.2)
    doc.setTextColor(71, 85, 105)
    doc.text('C.I. / Matrícula:', 4, 20.5)
    doc.text('Curso / Paralelo:', 4, 24)
    doc.text('Terminal / Mesa:', 4, 27.5)
    doc.text('Fecha / Emisión:', 4, 31)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    doc.text(certificadoActual.cedula, 22, 20.5)
    doc.text(certificadoActual.curso, 22, 24)
    doc.text(certificadoActual.mesa, 22, 27.5)
    doc.text(certificadoActual.fecha, 22, 31)

    doc.line(10, 39, 36, 39)
    doc.setFontSize(3.8)
    doc.setFont('helvetica', 'normal')
    doc.text('Presidente(a) de Mesa', 23, 41.5, { align: 'center' })

    doc.line(42, 39, 68, 39)
    doc.text('Secretario(a) Electoral', 55, 41.5, { align: 'center' })

    doc.setFont('courier', 'bold')
    doc.setFontSize(4.2)
    doc.setTextColor(75, 76, 153)
    doc.text(`VALIDACIÓN: ${certificadoActual.codigo}`, 37.5, 45.5, { align: 'center' })

    doc.save(`Certificado_${certificadoActual.estudiante.replace(/\s+/g, '_')}.pdf`)
  }

  const reiniciarParaSiguiente = () => {
    setEstudianteSeleccionado(null)
    setVotoProcesado(false)
    setCertificadoActual(null)
    setBusqueda('')
    buscarEstudiantesConFiltros()
  }

  // PANTALLA 1: Identificación de la Máquina
  if (!mesaAutenticada) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-10 rounded-3xl border border-slate-200/90 max-w-md w-full shadow-xl space-y-6 text-center">
          <div className="w-16 h-16 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center mx-auto text-2xl font-black shadow-xs border border-indigo-100">
            🗳️
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Cabina de Votación Segura</h1>
            <p className="text-xs text-slate-500 mt-1">Ingresa el identificador de la terminal asignado por el Tribunal Electoral.</p>
          </div>

          <input
            type="text"
            placeholder="Ej: MESA-01-A4B7"
            value={identificadorMaquina}
            onChange={e => setIdentificadorMaquina(e.target.value.toUpperCase())}
            className="w-full p-4 font-mono font-bold text-center text-base tracking-widest bg-slate-50 border-2 border-slate-300 rounded-2xl outline-none focus:border-indigo-600 transition"
          />

          <button
            onClick={verificarMaquina}
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-2xl transition cursor-pointer shadow-md uppercase tracking-wider"
          >
            Habilitar Terminal de Voto
          </button>
        </div>
      </div>
    )
  }

  // PANTALLA DE BLOQUEO: Proceso Electoral Finalizado
  if (mesaAutenticada.elecciones?.estado === 'finalizado') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans text-white">
        <div className="bg-slate-800 p-10 rounded-3xl border border-slate-700 max-w-md w-full shadow-2xl text-center space-y-6">
          <div className="w-20 h-20 bg-rose-500/10 text-rose-500 rounded-full flex items-center justify-center mx-auto text-3xl font-black border border-rose-500/20 shadow-inner">
            🔒
          </div>
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-xl bg-rose-500/20 text-rose-400">
              Terminal Bloqueada
            </span>
            <h1 className="text-2xl font-black tracking-tight mt-2">El proceso electoral ha finalizado</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Las votaciones para este proceso han concluido oficialmente por disposición del Tribunal Electoral. Gracias por tu participación democrática.
            </p>
          </div>

          <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-700 text-xs font-mono text-left space-y-1">
            <p className="text-slate-400"><strong>Terminal:</strong> {mesaAutenticada.nombre_mesa}</p>
            <p className="text-slate-400"><strong>Identificador:</strong> {mesaAutenticada.identificador_maquina}</p>
          </div>

          <button
            onClick={() => window.location.reload()}
            className="w-full py-3.5 bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs rounded-2xl transition cursor-pointer"
          >
            Volver a Verificar Terminal
          </button>
        </div>
      </div>
    )
  }

  // PANTALLA 2: Voto emitido con éxito
  if (votoProcesado) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-10 rounded-3xl border border-slate-200/90 max-w-md w-full shadow-xl text-center space-y-5 animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-3xl font-black shadow-inner">
            ✓
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">¡Sufragio Registrado!</h2>
            <p className="text-xs text-slate-500 mt-1">Tu voto ha sido depositado de forma 100% anónima y secreta.</p>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-mono text-left space-y-1.5">
            <p className="text-slate-600"><strong>Estudiante:</strong> {certificadoActual?.estudiante}</p>
            <p className="text-slate-600"><strong>Formato:</strong> Credencial 7.5cm × 5cm</p>
            <p className="text-indigo-700 font-bold"><strong>Token:</strong> {certificadoActual?.codigo}</p>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              onClick={imprimirCertificado}
              className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer flex items-center justify-center gap-2 shadow-md"
            >
              <span>Descargar Certificado</span>
            </button>
            <button
              onClick={reiniciarParaSiguiente}
              className="flex-1 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-md"
            >
              Siguiente Alumno →
            </button>
          </div>
        </div>
      </div>
    )
  }

  // PANTALLA 3: Padrón filtrado y Papeleta Electoral Estilizada
  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8 font-sans selection:bg-indigo-600 selection:text-white">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* ENCABEZADO DE CABINA */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200/85 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-xl bg-indigo-100 text-indigo-800">
              {mesaAutenticada.nombre_mesa}
            </span>
            <h1 className="text-lg md:text-xl font-extrabold text-slate-900 mt-1.5">{mesaAutenticada.elecciones.titulo}</h1>
          </div>
          <div className="flex items-center gap-2 bg-slate-100 px-4 py-2 rounded-2xl border border-slate-200">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-xs font-mono font-bold text-slate-700">{mesaAutenticada.identificador_maquina}</span>
          </div>
        </div>

        {/* 1. SELECCIÓN DE ESTUDIANTE CON FILTROS AVANZADOS */}
        {!estudianteSeleccionado ? (
          <div className="bg-white p-6 md:p-10 rounded-3xl border border-slate-200/85 shadow-xl space-y-6 max-w-5xl mx-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4 flex-col md:flex-row gap-4">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">Paso 1: Seleccionar Estudiante del Padrón</h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Filtra por jornada, curso/paralelo o busca por nombre para habilitar la papeleta de sufragio.</p>
              </div>
              <div className="flex gap-1 bg-slate-100 p-1.5 rounded-2xl text-xs font-bold">
                <button 
                  onClick={() => setFiltroEstadoVoto('pendientes')}
                  className={`px-4 py-2 rounded-xl transition cursor-pointer ${filtroEstadoVoto === 'pendientes' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
                >
                  Pendientes ({estudiantesCoincidentes.filter(e => !e.ya_voto).length})
                </button>
                <button 
                  onClick={() => setFiltroEstadoVoto('votados')}
                  className={`px-4 py-2 rounded-xl transition cursor-pointer ${filtroEstadoVoto === 'votados' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'}`}
                >
                  Ya Votaron
                </button>
                <button 
                  onClick={() => setFiltroEstadoVoto('todos')}
                  className={`px-4 py-2 rounded-xl transition cursor-pointer ${filtroEstadoVoto === 'todos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
                >
                  Todos
                </button>
              </div>
            </div>

            {/* FILTROS Y BUSCADOR */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">Jornada</label>
                <select
                  value={jornadaSeleccionada}
                  onChange={e => setJornadaSeleccionada(e.target.value)}
                  className="w-full p-3.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-bold outline-none focus:border-indigo-600"
                >
                  <option value="">-- Todas las Jornadas --</option>
                  {jornadasDisponibles.map(j => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">Grado / Curso</label>
                <select
                  value={cursoSeleccionado}
                  onChange={e => setCursoSeleccionado(e.target.value)}
                  className="w-full p-3.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-bold outline-none focus:border-indigo-600"
                >
                  <option value="">-- Todos los Cursos --</option>
                  {cursosDisponibles.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">Paralelo</label>
                <input
                  type="text"
                  placeholder="Ej: A, B..."
                  value={paraleloSeleccionado}
                  onChange={e => setParaleloSeleccionado(e.target.value.toUpperCase())}
                  className="w-full p-3.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-bold outline-none focus:border-indigo-600 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">Búsqueda Rápida</label>
                <input
                  type="text"
                  placeholder="Apellido o nombre..."
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  className="w-full p-3.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-semibold outline-none focus:border-indigo-600"
                />
              </div>
            </div>

            {/* LISTADO DE ESTUDIANTES */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-105 overflow-y-auto shadow-inner bg-slate-50/50">
              {estudiantesCoincidentes.length === 0 ? (
                <div className="p-16 text-center text-xs font-bold text-slate-400">
                  No se encontraron estudiantes con los filtros seleccionados.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {estudiantesCoincidentes.map(est => (
                    <div
                      key={est.id}
                      onClick={() => seleccionarEstudiante(est)}
                      className="p-4 hover:bg-indigo-50/80 transition cursor-pointer flex justify-between items-center bg-white"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className={`w-3.5 h-3.5 rounded-full ${est.ya_voto ? 'bg-emerald-500' : 'bg-amber-400'}`} title={est.ya_voto ? 'Ya sufragó' : 'Pendiente'}></div>
                        <div>
                          <strong className="text-sm text-slate-900 block font-bold">{est.apellidos} {est.nombres}</strong>
                          <span className="text-xs text-slate-500 font-medium">Jornada: {est.jornada || 'General'} | Curso: {est.grado_curso} "{est.paralelo}" • Cédula: {est.cedula || 'S/N'}</span>
                        </div>
                      </div>

                      <div>
                        {est.ya_voto ? (
                          <span className="px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Ya Sufragó
                          </span>
                        ) : (
                          <span className="px-4 py-2 rounded-xl text-xs font-bold uppercase bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition inline-block">
                            Habilitar Voto →
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="text-xs text-slate-500 flex items-center justify-between pt-2">
              <span className="font-semibold">Mostrando {estudiantesCoincidentes.length} estudiante(s) en total.</span>
              <span className="flex items-center gap-3 font-semibold">
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-amber-400 inline-block"></span> Pendiente</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span> Ya Votó</span>
              </span>
            </div>
          </div>
        ) : (
          /* 2. PAPELETA ELECTRÓNICA CON FOTOGRAFÍAS Y DISEÑO PREMIUM */
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 p-5 rounded-3xl flex justify-between items-center shadow-md">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">Estudiante habilitado frente a la cabina:</span>
                <p className="text-sm md:text-base font-black text-slate-900 mt-0.5">
                  {estudianteSeleccionado.apellidos} {estudianteSeleccionado.nombres} ({estudianteSeleccionado.grado_curso} "{estudianteSeleccionado.paralelo}")
                </p>
              </div>
              <button onClick={() => setEstudianteSeleccionado(null)} className="px-4 py-2 bg-slate-100 hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs">
                Cambiar Estudiante
              </button>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">Papeleta Electoral Oficial</h2>
              <p className="text-xs text-slate-600 font-semibold">Selecciona la opción de tu preferencia para emitir el voto de manera secreta</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {listas.map(lista => {
                const candidatos = lista.elecciones_candidatos || []
                return (
                  <div
                    key={lista.id}
                    className="bg-white rounded-3xl border-2 border-slate-200 hover:border-indigo-600 hover:shadow-2xl transition flex flex-col justify-between overflow-hidden"
                  >
                    {/* ENCABEZADO DE LISTA */}
                    <div style={{ backgroundColor: lista.color_hex }} className="p-5 text-white flex justify-between items-center shadow-xs">
                      <span className="text-lg font-black uppercase tracking-wider">{lista.numero_lista}</span>
                      <h3 className="font-extrabold text-base tracking-tight">{lista.nombre_lista}</h3>
                    </div>

                    {/* DIRECTIVA CON FOTOS */}
                    <div className="p-6 space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                        {candidatos.map((cand: any) => (
                          <div key={cand.id} className="p-3 rounded-2xl border border-slate-200/85 bg-slate-50 text-center flex flex-col items-center shadow-2xs">
                            <div className="w-20 h-20 rounded-2xl bg-slate-200 overflow-hidden mb-2.5 border border-slate-300 shadow-xs">
                              {cand.foto_url ? (
                                <img src={cand.foto_url} alt={cand.nombres_apellidos} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-slate-400">
                                  Sin foto
                                </div>
                              )}
                            </div>
                            <span className="text-[10px] font-extrabold text-indigo-800 uppercase block line-clamp-1">{cand.cargo}</span>
                            <span className="text-xs font-bold text-slate-900 block line-clamp-2 leading-tight mt-0.5">{cand.nombres_apellidos}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* BOTÓN SUFRAGAR */}
                    <div className="p-5 bg-slate-50 border-t border-slate-100">
                      <button
                        onClick={() => solicitarConfirmacionVoto(lista.id, `${lista.numero_lista} - ${lista.nombre_lista}`, lista.color_hex)}
                        style={{ backgroundColor: lista.color_hex }}
                        className="w-full py-3.5 text-white font-extrabold text-xs rounded-2xl shadow-md hover:opacity-95 transition cursor-pointer uppercase tracking-wider"
                      >
                        Votar por {lista.numero_lista}
                      </button>
                    </div>
                  </div>
                )
              })}

              {/* OPCIONES BLANCO Y NULO */}
              <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-8 flex flex-col justify-between space-y-5 text-center shadow-md">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Opción Democrática</span>
                  <h3 className="text-xl font-extrabold text-slate-800 mt-1">Voto en Blanco</h3>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">No respaldar a ninguna lista candidata postulada en este proceso electoral.</p>
                </div>
                <button
                  onClick={() => solicitarConfirmacionVoto('BLANCO', 'Voto en Blanco', '#64748b')}
                  className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs rounded-2xl transition cursor-pointer uppercase tracking-wider shadow-xs"
                >
                  Votar en Blanco
                </button>
              </div>

              <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-8 flex flex-col justify-between space-y-5 text-center shadow-md">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-500">Opción Democrática</span>
                  <h3 className="text-xl font-extrabold text-rose-700 mt-1">Anular el Voto</h3>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">Invalidar voluntariamente la papeleta de votación de acuerdo con los reglamentos.</p>
                </div>
                <button
                  onClick={() => solicitarConfirmacionVoto('NULO', 'Voto Nulo', '#e11d48')}
                  className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-2xl transition cursor-pointer uppercase tracking-wider shadow-md"
                >
                  Votar Nulo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: CONFIRMACIÓN DE VOTO                                            */}
      {/* ========================================================================= */}
      {modalConfirmacion.abierto && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-8 text-center space-y-5 shadow-2xl border border-slate-200">
            <div className="w-20 h-20 rounded-3xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600 shadow-inner">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 19h14M8 19v2m8-2v2" />
              </svg>
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-950 tracking-tight">
                Confirmación de Sufragio
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Estás a punto de depositar tu voto en la urna digital por:
              </p>
              <div 
                style={{ borderColor: modalConfirmacion.color }}
                className="mt-3 p-4 rounded-2xl bg-slate-50 border-2 font-black text-sm text-slate-900 shadow-xs"
              >
                {modalConfirmacion.nombreOpcion}
              </div>
              <p className="text-[11px] text-slate-400 mt-2.5">
                Haz clic en <strong>"Continuar"</strong> para registrar tu voto de forma irreversible, o en <strong>"Cancelar"</strong> para volver.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={guardandoVoto}
                onClick={() => setModalConfirmacion({ abierto: false, opcionId: '', nombreOpcion: '' })}
                className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-2xl transition cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={guardandoVoto}
                onClick={ejecutarEmisionVoto}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 uppercase tracking-wider"
              >
                {guardandoVoto ? 'Emitiendo...' : 'Continuar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ADVERTENCIA "EL ESTUDIANTE YA VOTÓ"                              */}
      {/* ========================================================================= */}
      {modalYaVoto.abierto && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-8 text-center space-y-5 shadow-2xl border border-slate-200">
            
            <div className="w-20 h-20 rounded-3xl bg-amber-50 border border-amber-100 flex items-center justify-center mx-auto text-amber-600 shadow-inner">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-950 tracking-tight">
                Sufragio Ya Registrado
              </h3>
              
              <div className="my-3 p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 font-extrabold text-xs text-amber-950">
                {modalYaVoto.estudiante}
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Este estudiante ya ejerció su derecho al voto en el sistema a las <span className="font-mono font-black text-indigo-700">{modalYaVoto.hora}</span>.
              </p>
              <p className="text-[11px] text-slate-400 mt-1.5">
                El padrón electoral digital bloquea el acceso para impedir duplicar votos y garantizar absoluta transparencia.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setModalYaVoto({ abierto: false, estudiante: '', hora: '' })}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition cursor-pointer uppercase tracking-wider"
              >
                Entendido
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}