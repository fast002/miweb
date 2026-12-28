'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '@/lib/supabase'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

type TipoSaber = 'indicadores' | 'declarativos' | 'procedimentales' | 'actitudinales'

interface ModalAlerta {
  tipo: 'info' | 'exito' | 'error'
  titulo: string
  mensaje: string
  accionTexto?: string
  onConfirmar?: () => void
}

function DuaBoxIndicator({ principios, activo }: { principios: number[]; activo: boolean }) {
  if (!activo) return null
  return (
    <span className="inline-flex items-center gap-0.5 border border-slate-400 p-0.5 bg-white rounded-2xs shadow-2xs mr-1.5 align-middle print:inline-flex">
      <span className={`w-3 h-3 border border-slate-400 block ${principios.includes(1) ? 'bg-[#55a055]' : 'bg-white'}`} title="Principio 1: Representación" />
      <span className={`w-3 h-3 border border-slate-400 block ${principios.includes(2) ? 'bg-[#6b21a8]' : 'bg-white'}`} title="Principio 2: Acción y Expresión" />
      <span className={`w-3 h-3 border border-slate-400 block ${principios.includes(3) ? 'bg-[#2563eb]' : 'bg-white'}`} title="Principio 3: Implicación" />
    </span>
  )
}

export default function VerPlanificacionPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get('id')
  const formatoURL = searchParams.get('formato')
  const origenURL = searchParams.get('origen')

  const [mounted, setMounted] = useState(false)
  const [plan, setPlan] = useState<any>(null)
  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)
  const [usuarioActualId, setUsuarioActualId] = useState<string>('')
  const [docenteVisitante, setDocenteVisitante] = useState<any>(null)
  const [cargando, setCargando] = useState(true)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [generandoWord, setGenerandoWord] = useState(false)
  const [guardandoCambios, setGuardandoCambios] = useState(false)
  const [clonando, setClonando] = useState(false)
  const [modalAlerta, setModalAlerta] = useState<ModalAlerta | null>(null)
  const [semanaActiva, setSemanaActiva] = useState<number>(0)

  const [formatoActivo, setFormatoActivo] = useState<'oficial' | 'actualizado' | 'horizontal'>(
    formatoURL === 'horizontal' ? 'horizontal' : formatoURL === 'actualizado' ? 'actualizado' : 'oficial'
  )

  const [mostrarDua, setMostrarDua] = useState(true)

  const [editando, setEditando] = useState(false)
  const [tituloSia, setTituloSia] = useState('')
  const [descripcionSia, setDescripcionSia] = useState('')
  const [asignaturasConexion, setAsignaturasConexion] = useState('')
  const [competenciaEspecifica, setCompetenciaEspecifica] = useState('')
  const [bloquesCompetencias, setBloquesCompetencias] = useState<any[]>([])
  const [semanas, setSemanas] = useState<any[]>([])

  useEffect(() => {
    setMounted(true)
    if (planId) {
      cargarPlanificacion()
    } else {
      setCargando(false)
    }
  }, [planId])

  const cargarPlanificacion = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/')
        return
      }
      setUsuarioActualId(user.id)

      const { data: docVisitante } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()

      if (docVisitante) {
        setDocenteVisitante(docVisitante)
      }

      const { data: planData, error } = await supabase
        .from('planificaciones_microcurriculares')
        .select('*')
        .eq('id', planId)
        .or(`docente_id.eq.${user.id},compartir_comunidad.eq.true`)
        .maybeSingle()

      if (error || !planData) throw error || new Error('No se encontró el plan o no tienes permisos para verlo.')
      setPlan(planData)

      setTituloSia(planData.titulo_sia || '')
      setDescripcionSia(planData.descripcion_sia || '')
      setAsignaturasConexion(planData.asignaturas_conexion || '')
      setCompetenciaEspecifica(planData.competencia_especifica || '')
      setBloquesCompetencias(planData.bloques_competencias || [])
      setSemanas(planData.semanas || [])

      if (planData.docente_id) {
        const { data: docData } = await supabase
          .from('docentes')
          .select('*, instituciones(*)')
          .eq('id', planData.docente_id)
          .maybeSingle()

        if (docData) {
          setDocente(docData)
          setInstitucion(docData.institutions || docData.instituciones)
        }
      }
    } catch (e) {
      console.error('Error al cargar la planificación:', e)
    } finally {
      setCargando(false)
    }
  }

  const esDueno = Boolean(
    plan &&
    usuarioActualId &&
    String(plan.docente_id || '').trim() === String(usuarioActualId).trim()
  )

  const obtenerValores = (b: any, tipo: TipoSaber): string[] => {
    const selKey = tipo === 'indicadores' ? 'indicadoresSeleccionados' : `${tipo}Seleccionados`
    const dispKey = tipo === 'indicadores' ? 'indicadoresDisponibles' : `${tipo}Disponibles`

    const sel = b?.[selKey]
    const disp = b?.[dispKey]

    if (Array.isArray(sel) && sel.length > 0) return sel
    if (Array.isArray(disp) && disp.length > 0) return [disp[0]]
    return []
  }

  const unirSaberes = (tipo: TipoSaber, separador: string) => {
    const claveSemanal =
      tipo === 'indicadores'
        ? 'indicador'
        : tipo === 'declarativos'
        ? 'declarativo'
        : tipo === 'procedimentales'
        ? 'procedimental'
        : 'actitudinal'

    const desdeSemanas = semanas.map((s: any) => s?.[claveSemanal]).filter(Boolean)
    if (desdeSemanas.length > 0) {
      return Array.from(new Set(desdeSemanas)).join(separador)
    }

    const todos = bloquesCompetencias.flatMap((b: any) => obtenerValores(b, tipo))
    const unicos = Array.from(new Set(todos.filter(Boolean)))
    return unicos.length > 0 ? unicos.join(separador) : 'N/A'
  }

  const obtenerElementoSemanal = (tipo: TipoSaber, sIdx: number): string => {
    const sem = semanas[sIdx]
    const claveSemanal =
      tipo === 'indicadores'
        ? 'indicador'
        : tipo === 'declarativos'
        ? 'declarativo'
        : tipo === 'procedimentales'
        ? 'procedimental'
        : 'actitudinal'

    if (sem && typeof sem[claveSemanal] === 'string' && sem[claveSemanal].trim().length > 0) {
      return sem[claveSemanal].trim()
    }

    const todos = bloquesCompetencias.flatMap((b: any) => obtenerValores(b, tipo)).filter(Boolean)
    if (todos.length === 0) return 'N/A'
    return todos[sIdx % todos.length]
  }

  const obtenerCompetenciaSemanal = (sIdx: number): string => {
    const sem = semanas[sIdx]
    if (sem && typeof sem.competencia === 'string' && sem.competencia.trim().length > 0) {
      return sem.competencia.trim()
    }
    if (bloquesCompetencias.length === 0) return competenciaEspecifica || 'N/A'
    const b = bloquesCompetencias[sIdx % bloquesCompetencias.length]
    return b.competencia || competenciaEspecifica || 'N/A'
  }

  const obtenerIndicadorSemanal = (sem: any, sIdx: number): string => {
    const codigo = sem.codigoIndicador || ''
    const descDesdeSemana = typeof sem.indicador === 'string' ? sem.indicador.trim() : ''
    const descDesdeBloque = obtenerElementoSemanal('indicadores', sIdx)

    if (descDesdeSemana.length > 15) {
      if (codigo && !descDesdeSemana.includes(codigo)) {
        return `${codigo} - ${descDesdeSemana}`
      }
      return descDesdeSemana
    }
    if (descDesdeBloque && descDesdeBloque !== 'N/A') {
      if (codigo && !descDesdeBloque.includes(codigo)) {
        return `${codigo} - ${descDesdeBloque}`
      }
      return descDesdeBloque
    }
    return codigo || descDesdeSemana || 'Indicador de evaluación oficial'
  }

  const renderizarTextoConDua = (texto: string) => {
    if (!texto) return null
    return texto.split('\n').map((linea, idx) => {
      let lineaLimpia = linea.trim()
      if (!lineaLimpia) return null

      if (!lineaLimpia.startsWith('-') && !lineaLimpia.startsWith('•')) {
        lineaLimpia = `- ${lineaLimpia}`
      }

      let principios: number[] = [1]
      if (lineaLimpia.includes('[DUA-1') || lineaLimpia.toLowerCase().includes('representación')) principios = [1]
      else if (lineaLimpia.includes('[DUA-2') || lineaLimpia.toLowerCase().includes('expresión')) principios = [2]
      else if (lineaLimpia.includes('[DUA-3') || lineaLimpia.toLowerCase().includes('implicación') || lineaLimpia.toLowerCase().includes('motivación')) principios = [3]
      else if (lineaLimpia.includes('[DUA-4') || lineaLimpia.includes('[DUA-5')) principios = [1, 2]
      else if (lineaLimpia.includes('[DUA-6') || lineaLimpia.includes('[DUA-7')) principios = [1, 3]
      else if (lineaLimpia.includes('[DUA-8') || lineaLimpia.includes('[DUA-9')) {
        principios = [1, 2, 3]
      } else {
        principios = [(idx % 3) + 1]
      }

      const textoFinal = lineaLimpia.replace(/\[DUA-[\d\.]+\]/g, '').trim()

      return (
        <div key={idx} className="flex items-start gap-1.5 my-1 text-[9.5pt] leading-relaxed break-words overflow-hidden" style={{ wordBreak: 'break-word', overflowWrap: 'break-word' }}>
          <DuaBoxIndicator principios={principios} activo={mostrarDua} />
          <span className="flex-1">{textoFinal.startsWith('-') ? textoFinal : `- ${textoFinal}`}</span>
        </div>
      )
    })
  }

  const renderizarRecursosEstructurados = (recursosTexto: string) => {
    if (!recursosTexto) return 'Materiales del aula'
    const bloques = recursosTexto.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean)

    return (
      <div className="space-y-2">
        {bloques.map((bloque, i) => {
          const lineas = bloque.split('\n').map(l => l.trim()).filter(Boolean)
          if (lineas.length >= 2 && ['elaborado por el docente', 'disponible en el aula', 'mineduc'].includes(lineas[1].toLowerCase())) {
            const nombre = lineas[0]
            const origen = lineas[1]
            const enlace = lineas[2] || ''
            const esUrlValida = enlace.startsWith('http://') || enlace.startsWith('https://')

            return (
              <div key={i} className="border-b border-slate-200/80 pb-1.5 last:border-b-0 last:pb-0">
                <p className="font-bold text-slate-900 leading-snug">{nombre}</p>
                <p className="text-[8pt] uppercase font-semibold text-slate-600">{origen}</p>
                {esUrlValida ? (
                  <a
                    href={enlace}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[8pt] text-[#4b4c99] underline break-all block"
                  >
                    {enlace}
                  </a>
                ) : enlace ? (
                  <p className="text-[8pt] text-slate-500 italic">{enlace}</p>
                ) : null}
              </div>
            )
          }

          return (
            <p key={i} className="whitespace-pre-wrap leading-snug">
              {bloque}
            </p>
          )
        })}
      </div>
    )
  }

  const irASemana = (sIdx: number) => {
    setSemanaActiva(sIdx)
    const el = document.getElementById(`semana-anchor-${sIdx}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const guardarCambiosDirectos = async () => {
    if (!planId || !usuarioActualId || !esDueno) {
      setModalAlerta({
        tipo: 'info',
        titulo: 'Modo solo lectura',
        mensaje: 'Esta planificación pertenece a otro docente. Clónala a tu cuenta para editarla libremente.',
      })
      return
    }

    setGuardandoCambios(true)
    try {
      const datosActualizados = {
        titulo_sia: tituloSia,
        descripcion_sia: descripcionSia,
        asignaturas_conexion: asignaturasConexion,
        competencia_especifica: competenciaEspecifica,
        bloques_competencias: bloquesCompetencias,
        semanas: semanas
      }

      const { error } = await supabase
        .from('planificaciones_microcurriculares')
        .update(datosActualizados)
        .eq('id', planId)
        .eq('docente_id', usuarioActualId)

      if (error) throw error

      setPlan({ ...plan, ...datosActualizados })
      setEditando(false)
      setModalAlerta({
        tipo: 'exito',
        titulo: 'Cambios guardados',
        mensaje: 'Tus modificaciones se guardaron correctamente.',
      })
    } catch (e: any) {
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al guardar',
        mensaje: e.message || 'No se pudieron guardar los cambios.',
      })
    } finally {
      setGuardandoCambios(false)
    }
  }

  const handleClonarPlanificacion = async () => {
    if (!plan || !usuarioActualId) return

    if (esDueno) {
      setModalAlerta({
        tipo: 'info',
        titulo: 'No se puede clonar',
        mensaje: 'Esta planificación te pertenece y no se puede clonar.',
      })
      return
    }

    setClonando(true)
    try {
      const instVisitante = docenteVisitante?.institutions || docenteVisitante?.instituciones
      const anioDestino = instVisitante?.anio_lectivo_activo || plan.anio_lectivo || '2026-2027'
      const nombreNuevoDueno =
        `${docenteVisitante?.nombres || ''} ${docenteVisitante?.apellidos || ''}`.trim() ||
        'Docente Educamet'

      const payloadNuevoRegistro: Record<string, any> = {
        docente_id: usuarioActualId,
        institucion_id: docenteVisitante?.institucion_id || null,
        autor_nombre: nombreNuevoDueno,
        anio_lectivo: anioDestino,
        asignatura: plan.asignatura,
        subnivel: plan.subnivel,
        grado_curso: plan.grado_curso,
        paralelo: plan.paralelo || 'A',
        trimestre: plan.trimestre,
        no_semanas: plan.no_semanas,
        titulo_sia: `${plan.titulo_sia || plan.asignatura || 'Planificación'} (Copia)`,
        descripcion_sia: plan.descripcion_sia || '',
        asignaturas_conexion: plan.asignaturas_conexion || '',
        competencia_especifica: plan.competencia_especifica || '',
        bloques_competencias: plan.bloques_competencias ? JSON.parse(JSON.stringify(plan.bloques_competencias)) : [],
        semanas: plan.semanas ? JSON.parse(JSON.stringify(plan.semanas)) : [],
        compartir_comunidad: false,
        copias_count: 0,
      }

      if (plan.no_ninos !== undefined && plan.no_ninos !== null) {
        payloadNuevoRegistro.no_ninos = plan.no_ninos
      }

      const { data: nuevaPlanificacion, error } = await supabase
        .from('planificaciones_microcurriculares')
        .insert([payloadNuevoRegistro])
        .select('id')
        .single()

      if (error || !nuevaPlanificacion?.id) {
        throw new Error(error?.message || 'No se pudo copiar la planificación en tu cuenta.')
      }

      await supabase.rpc('incrementar_copias_microcurricular', { plan_uuid: plan.id })

      setModalAlerta({
        tipo: 'exito',
        titulo: '¡Planificación clonada con éxito!',
        mensaje: 'Se ha guardado una copia independiente en tu cuenta personal para que la edites con tus datos.',
        accionTexto: 'Abrir mi copia',
        onConfirmar: () => {
          setModalAlerta(null)
          router.push(`/docente/planificadorpiloto/ver?id=${nuevaPlanificacion.id}&formato=${formatoActivo}`)
        },
      })
    } catch (e: any) {
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al clonar',
        mensaje: e.message || 'No se pudo clonar la planificación.',
      })
    } finally {
      setClonando(false)
    }
  }

  // Exportación nativa a .DOCX (OpenXML) con tablas estructuradas y diseño limpio
  const generarDocxOficial = async () => {
    if (!plan) return
    setGenerandoWord(true)
    try {
      const docx = await import('docx')
      const {
        Document,
        Packer,
        Paragraph,
        Table,
        TableRow,
        TableCell,
        TextRun,
        WidthType,
        AlignmentType,
        BorderStyle,
        VerticalAlign,
        PageOrientation,
      } = docx

      const bordeNegro = { style: BorderStyle.SINGLE, size: 6, color: '000000' }
      const bordesCelda = { top: bordeNegro, bottom: bordeNegro, left: bordeNegro, right: bordeNegro }
      const margenesCelda = { top: 80, bottom: 80, left: 110, right: 110 }

      const esHorizontal = formatoActivo === 'horizontal'
      const colorEncabezado = esHorizontal ? 'E8E8E8' : 'DBEA8A'

      const limpiarLineas = (texto: string) =>
        (texto || '')
          .split('\n')
          .map((l) => l.replace(/\[DUA-[\d\.]+\]/g, '').trim())
          .filter(Boolean)

      const crearParrafos = (texto: string, opts?: { bold?: boolean; size?: number; align?: any; underline?: boolean }) => {
        const lineas = limpiarLineas(texto)
        if (lineas.length === 0) {
          return [
            new Paragraph({
              alignment: opts?.align || AlignmentType.LEFT,
              spacing: { after: 40 },
              children: [
                new TextRun({
                  text: 'N/A',
                  bold: opts?.bold,
                  size: opts?.size || 18,
                  font: 'Times New Roman',
                }),
              ],
            }),
          ]
        }
        return lineas.map(
          (linea) =>
            new Paragraph({
              alignment: opts?.align || AlignmentType.LEFT,
              spacing: { after: 40 },
              children: [
                new TextRun({
                  text: linea,
                  bold: opts?.bold,
                  underline: opts?.underline ? {} : undefined,
                  size: opts?.size || 18,
                  font: 'Times New Roman',
                }),
              ],
            })
        )
      }

      const celda = (
        children: any[],
        opts?: {
          colSpan?: number
          rowSpan?: number
          fill?: string
          widthPct?: number
          vAlign?: any
        }
      ) =>
        new TableCell({
          columnSpan: opts?.colSpan,
          rowSpan: opts?.rowSpan,
          borders: bordesCelda,
          margins: margenesCelda,
          verticalAlign: opts?.vAlign || VerticalAlign.TOP,
          shading: opts?.fill ? { fill: opts.fill } : undefined,
          width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
          children,
        })

      const nombreInst = (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase()
      const anioLectivo = institucion?.anio_lectivo_activo || '2026-2027'
      const nombreDocente = `${docente?.nombres || ''} ${docente?.apellidos || ''}`.trim()

      const tablaDatos = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              celda(crearParrafos(nombreInst, { bold: true, size: 20, align: AlignmentType.CENTER }), { colSpan: 3, widthPct: 70 }),
              celda(crearParrafos(`Año lectivo: ${anioLectivo}`, { bold: true, size: 18, align: AlignmentType.CENTER }), { colSpan: 2, widthPct: 30 }),
            ],
          }),
          new TableRow({
            children: [
              celda(
                crearParrafos(`Planificación Microcurricular (${formatoActivo.toUpperCase()})`, {
                  bold: true,
                  underline: true,
                  size: 19,
                  align: AlignmentType.CENTER,
                }),
                { colSpan: 5 }
              ),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos('Datos informativos:', { bold: true, size: 18, align: AlignmentType.CENTER }), {
                colSpan: 5,
                fill: colorEncabezado,
              }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(`Docente: ${nombreDocente}`, { size: 18 }), { colSpan: 5 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(`Área y Asignatura: ${plan.asignatura}`, { size: 18 }), { colSpan: 2 }),
              celda(crearParrafos(`Grado/Curso: ${plan.grado_curso}`, { size: 18 }), { colSpan: 2 }),
              celda(crearParrafos(`Paralelo: ${plan.paralelo}`, { size: 18 })),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos(`Trimestre: ${plan.trimestre}`, { size: 18 }), { colSpan: 2 }),
              celda(crearParrafos(`No. de semanas: ${plan.no_semanas}`, { size: 18 }), { colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos('Situación de aprendizaje', { bold: true, size: 18, align: AlignmentType.CENTER }), {
                colSpan: 5,
                fill: colorEncabezado,
              }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos('Título:', { bold: true, size: 18 }), { widthPct: 22 }),
              celda(crearParrafos(tituloSia || 'S/T', { bold: true, size: 18 }), { colSpan: 4, widthPct: 78 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos('Descripción:', { bold: true, size: 18 }), { widthPct: 22 }),
              celda(crearParrafos(descripcionSia || 'S/D', { size: 18 }), { colSpan: 4, widthPct: 78 }),
            ],
          }),
          new TableRow({
            children: [
              celda(crearParrafos('Conexión interdisciplinar:\nASIGNATURAS', { bold: true, size: 18 }), { widthPct: 22 }),
              celda(crearParrafos(asignaturasConexion || 'N/A', { size: 18 }), { colSpan: 4, widthPct: 78 }),
            ],
          }),
        ],
      })

      const elementosDoc: any[] = [
        tablaDatos,
        new Paragraph({ text: '', spacing: { after: 140 } }),
      ]

      if (esHorizontal) {
        const filasSemanas = semanas.map((sem: any, sIdx: number) => {
          const compFila = obtenerCompetenciaSemanal(sIdx)
          const indFila = obtenerIndicadorSemanal(sem, sIdx)
          const decFila = obtenerElementoSemanal('declarativos', sIdx)
          const procFila = obtenerElementoSemanal('procedimentales', sIdx)
          const actFila = obtenerElementoSemanal('actitudinales', sIdx)

          const parrafosEstrategia = [
            ...crearParrafos(`SEMANA ${sem.numero} · ${sem.tema || sem.temaSemana || `Tema ${sem.numero}`}`, {
              bold: true,
              underline: true,
              size: 17,
              align: AlignmentType.CENTER,
            }),
            ...crearParrafos('- Inicio:', { bold: true, underline: true, size: 16 }),
            ...crearParrafos(sem.inicio || 'S/N', { size: 16 }),
            ...crearParrafos('- Desarrollo:', { bold: true, underline: true, size: 16 }),
            ...crearParrafos(sem.desarrollo || 'S/N', { size: 16 }),
            ...crearParrafos('- Cierre:', { bold: true, underline: true, size: 16 }),
            ...crearParrafos(sem.cierre || 'S/N', { size: 16 }),
          ]

          return new TableRow({
            children: [
              celda(crearParrafos(compFila, { size: 16 }), { widthPct: 13 }),
              celda(crearParrafos(indFila, { size: 16 }), { widthPct: 15 }),
              celda(crearParrafos(decFila, { size: 16 }), { widthPct: 11 }),
              celda(crearParrafos(procFila, { size: 16 }), { widthPct: 11 }),
              celda(crearParrafos(actFila, { size: 16 }), { widthPct: 9 }),
              celda(parrafosEstrategia, { widthPct: 20 }),
              celda(crearParrafos(sem.recursos || 'Materiales del aula', { size: 16 }), { widthPct: 11 }),
              celda(
                crearParrafos(
                  `Técnica: ${sem.tecnica || 'Análisis de desempeño'}\nInstrumento: ${sem.instrumento || 'Escala descriptiva'}`,
                  { size: 16 }
                ),
                { widthPct: 10 }
              ),
            ],
          })
        })

        const tablaMatrizHorizontal = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                celda(crearParrafos('COMPETENCIAS', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                  rowSpan: 2,
                  fill: colorEncabezado,
                  vAlign: VerticalAlign.CENTER,
                  widthPct: 13,
                }),
                celda(crearParrafos('Indicadores de evaluación', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                  rowSpan: 2,
                  fill: colorEncabezado,
                  vAlign: VerticalAlign.CENTER,
                  widthPct: 15,
                }),
                celda(crearParrafos('Saberes', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                  colSpan: 3,
                  fill: colorEncabezado,
                  vAlign: VerticalAlign.CENTER,
                  widthPct: 31,
                }),
                celda(crearParrafos('Estrategias metodológicas desde el DUA', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                  rowSpan: 2,
                  fill: colorEncabezado,
                  vAlign: VerticalAlign.CENTER,
                  widthPct: 20,
                }),
                celda(crearParrafos('Recursos', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                  rowSpan: 2,
                  fill: colorEncabezado,
                  vAlign: VerticalAlign.CENTER,
                  widthPct: 11,
                }),
                celda(crearParrafos('Técnicas e instrumentos de evaluación', { bold: true, size: 16, align: AlignmentType.CENTER }), {
                  rowSpan: 2,
                  fill: colorEncabezado,
                  vAlign: VerticalAlign.CENTER,
                  widthPct: 10,
                }),
              ],
            }),
            new TableRow({
              tableHeader: true,
              children: [
                celda(crearParrafos('Declarativos', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: colorEncabezado, widthPct: 11 }),
                celda(crearParrafos('Procedimentales', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: colorEncabezado, widthPct: 11 }),
                celda(crearParrafos('Actitudinales', { bold: true, size: 16, align: AlignmentType.CENTER }), { fill: colorEncabezado, widthPct: 9 }),
              ],
            }),
            ...filasSemanas,
          ],
        })

        elementosDoc.push(tablaMatrizHorizontal)
      } else {
        const textoCompetencias =
          competenciaEspecifica ||
          (bloquesCompetencias ? bloquesCompetencias.map((b: any, i: number) => `[Bloque ${i + 1}] ${b.competencia}`).join('\n') : 'N/A')

        const tablaSaberes = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                celda(crearParrafos('Competencias específicas', { bold: true, size: 18, align: AlignmentType.CENTER }), {
                  colSpan: 4,
                  fill: colorEncabezado,
                }),
              ],
            }),
            new TableRow({
              children: [celda(crearParrafos(textoCompetencias, { size: 17 }), { colSpan: 4 })],
            }),
            new TableRow({
              children: [
                celda(crearParrafos('Indicadores de evaluación', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 25,
                }),
                celda(crearParrafos('Saberes Declarativos', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 25,
                }),
                celda(crearParrafos('Saberes Procedimentales', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 25,
                }),
                celda(crearParrafos('Saberes Actitudinales', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 25,
                }),
              ],
            }),
            new TableRow({
              children: [
                celda(crearParrafos(unirSaberes('indicadores', '\n'), { size: 17 }), { widthPct: 25 }),
                celda(crearParrafos(unirSaberes('declarativos', '\n'), { size: 17 }), { widthPct: 25 }),
                celda(crearParrafos(unirSaberes('procedimentales', '\n'), { size: 17 }), { widthPct: 25 }),
                celda(crearParrafos(unirSaberes('actitudinales', '\n'), { size: 17 }), { widthPct: 25 }),
              ],
            }),
          ],
        })

        const filasDua = semanas.map((sem: any) => {
          const parrafosEst = [
            ...crearParrafos(`Semana ${sem.numero} · ${sem.tema || sem.temaSemana || `Tema ${sem.numero}`}`, {
              bold: true,
              size: 17,
            }),
            ...crearParrafos('- Inicio:', { bold: true, underline: true, size: 17 }),
            ...crearParrafos(sem.inicio || 'S/N', { size: 17 }),
            ...crearParrafos('- Desarrollo:', { bold: true, underline: true, size: 17 }),
            ...crearParrafos(sem.desarrollo || 'S/N', { size: 17 }),
            ...crearParrafos('- Cierre:', { bold: true, underline: true, size: 17 }),
            ...crearParrafos(sem.cierre || 'S/N', { size: 17 }),
          ]

          return new TableRow({
            children: [
              celda(parrafosEst, { widthPct: 50 }),
              celda(crearParrafos(sem.recursos || 'Materiales del aula', { size: 17 }), { widthPct: 25 }),
              celda(
                crearParrafos(`Técnica: ${sem.tecnica || ''}\nInstrumento: ${sem.instrumento || ''}`, { size: 17 }),
                { widthPct: 25 }
              ),
            ],
          })
        })

        const tablaDua = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                celda(crearParrafos('Estrategias metodológicas desde el DUA', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 50,
                }),
                celda(crearParrafos('Recursos', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 25,
                }),
                celda(crearParrafos('Técnicas e instrumentos de evaluación', { bold: true, size: 17, align: AlignmentType.CENTER }), {
                  fill: colorEncabezado,
                  widthPct: 25,
                }),
              ],
            }),
            ...filasDua,
          ],
        })

        elementosDoc.push(tablaSaberes, new Paragraph({ text: '', spacing: { after: 140 } }), tablaDua)
      }

      const tablaFirmas = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              celda(
                crearParrafos(`REALIZADO POR DOCENTE:\nLCDO./A: ${nombreDocente}\n\n\nFIRMA:\n\nFECHA: ___________________`, { size: 17 }),
                { widthPct: 35 }
              ),
              celda(
                crearParrafos('REVISADO POR DIRECTOR DE ÁREA O SUB NIVEL:\nLCDO./A:\n\n\nFIRMA:\n\nFECHA: ___________________', { size: 17 }),
                { widthPct: 30 }
              ),
              celda(
                crearParrafos('APROBADO POR VICERRECTORADO:\nING. JUANA CARANGUI\n\n\nFIRMA:\n\nFECHA: ___________________', { size: 17 }),
                { widthPct: 35 }
              ),
            ],
          }),
        ],
      })

      elementosDoc.push(new Paragraph({ text: '', spacing: { after: 160 } }), tablaFirmas)

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                size: {
                  orientation: esHorizontal ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
                },
                margin: {
                  top: 600,
                  right: 600,
                  bottom: 600,
                  left: 600,
                },
              },
            },
            children: elementosDoc,
          },
        ],
      })

      const blob = await Packer.toBlob(doc)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Planificacion_${formatoActivo}_${plan.asignatura}_${plan.grado_curso}.docx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (e: any) {
      console.error(e)
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al exportar Word (.docx)',
        mensaje: e.message || 'No se pudo generar el documento Word.',
      })
    } finally {
      setGenerandoWord(false)
    }
  }

  const descargarPDFOficial = async () => {
    if (!plan) return
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF(formatoActivo === 'horizontal' ? 'l' : 'p', 'mm', 'a4')

      if (formatoActivo === 'horizontal') {
        const t1Body = [
          [
            { content: (institucion?.nombre_institucion || 'Unidad Educativa 16 de Abril').toUpperCase(), colSpan: 3, styles: { fontStyle: 'bold' as const, fontSize: 10, halign: 'center' as const } },
            { content: `Año lectivo: ${institucion?.anio_lectivo_activo || '2026-2027'}`, colSpan: 2, styles: { fontStyle: 'bold' as const, halign: 'center' as const } }
          ],
          [
            { content: 'Planificación Microcurricular', colSpan: 5, styles: { fontStyle: 'bold' as const, halign: 'center' as const } }
          ],
          [
            { content: 'Datos informativos:', colSpan: 5, styles: { fillColor: [232, 232, 232] as [number, number, number], fontStyle: 'bold' as const, halign: 'center' as const } }
          ],
          [
            { content: `Docente: ${docente?.nombres || ''} ${docente?.apellidos || ''}`, colSpan: 5 }
          ],
          [
            { content: `Área y Asignatura: ${plan.asignatura}`, colSpan: 2 },
            { content: `Grado/Curso: ${plan.grado_curso}`, colSpan: 2 },
            { content: `Paralelo: ${plan.paralelo}` }
          ],
          [
            { content: `Trimestre: ${plan.trimestre}`, colSpan: 2 },
            { content: `No. de semanas: ${plan.no_semanas}`, colSpan: 3 }
          ],
          [
            { content: 'Situación de aprendizaje', colSpan: 5, styles: { fillColor: [232, 232, 232] as [number, number, number], fontStyle: 'bold' as const, halign: 'center' as const } }
          ],
          [
            { content: 'Título:', styles: { fontStyle: 'bold' as const } },
            { content: tituloSia || 'S/T', colSpan: 4 }
          ],
          [
            { content: 'Descripción:', styles: { fontStyle: 'bold' as const } },
            { content: descripcionSia || 'S/D', colSpan: 4 }
          ],
          [
            { content: 'Conexión interdisciplinar:\n\nASIGNATURAS', styles: { fontStyle: 'bold' as const } },
            { content: asignaturasConexion || 'N/A', colSpan: 4 }
          ]
        ]

        autoTable(doc, {
          startY: 8,
          theme: 'grid',
          body: t1Body,
          styles: { font: 'times', fontSize: 8, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: [0, 0, 0] },
          columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 40 }, 2: { cellWidth: 30 }, 3: { cellWidth: 40 }, 4: { cellWidth: 107 } }
        })

        const bodySemanasHorizontal = semanas.map((sem: any, sIdx: number) => {
          const formatearBloquePdf = (texto: string) => {
            if (!texto) return 'S/N'
            return texto.split('\n').map((l) => {
              let limpia = l.replace(/\[DUA-[\d\.]+\]/g, '').trim()
              if (!limpia) return ''
              if (!limpia.startsWith('-') && !limpia.startsWith('•')) limpia = `- ${limpia}`
              return limpia
            }).filter(Boolean).join('\n')
          }

          const txtEstrategias = `SEMANA ${sem.numero} · ${sem.tema || sem.temaSemana || ''}\n\n- Inicio:\n${formatearBloquePdf(sem.inicio)}\n\n- Desarrollo:\n${formatearBloquePdf(sem.desarrollo)}\n\n- Cierre:\n${formatearBloquePdf(sem.cierre)}`

          return [
            obtenerCompetenciaSemanal(sIdx),
            obtenerIndicadorSemanal(sem, sIdx),
            obtenerElementoSemanal('declarativos', sIdx),
            obtenerElementoSemanal('procedimentales', sIdx),
            obtenerElementoSemanal('actitudinales', sIdx),
            txtEstrategias,
            sem.recursos || 'Materiales del aula',
            `Técnica: ${sem.tecnica || 'Análisis de desempeño'}\nInstrumento: ${sem.instrumento || 'Escala descriptiva'}`
          ]
        })

        const yCurricular = (doc as any).lastAutoTable.finalY + 4
        autoTable(doc, {
          startY: yCurricular,
          theme: 'grid',
          head: [
            [
              { content: 'COMPETENCIAS', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
              { content: 'Indicadores de\nevaluación', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
              { content: 'Saberes', colSpan: 3, styles: { halign: 'center' as const } },
              { content: 'Estrategias metodológicas\ndesde el DUA', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
              { content: 'Recursos', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
              { content: 'Técnicas e instrumentos', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } }
            ],
            [
              { content: 'Declarativos', styles: { halign: 'center' as const } },
              { content: 'Procedimentales', styles: { halign: 'center' as const } },
              { content: 'Actitudinales', styles: { halign: 'center' as const } }
            ]
          ],
          body: bodySemanasHorizontal,
          headStyles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], font: 'times', fontStyle: 'bold', fontSize: 7, lineColor: [0, 0, 0], lineWidth: 0.2 },
          styles: { font: 'times', fontSize: 6.5, cellPadding: 2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
          columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 38 }, 2: { cellWidth: 28 }, 3: { cellWidth: 28 }, 4: { cellWidth: 25 }, 5: { cellWidth: 60 }, 6: { cellWidth: 31 }, 7: { cellWidth: 30 } },

          didDrawCell: function (data) {
            if (mostrarDua && data.section === 'body' && data.column.index === 5) {
              const cell = data.cell
              const textLines = cell.text
              let currentY = cell.y + 4
              doc.setFontSize(6)

              textLines.forEach((line: string, idx: number) => {
                if (line.trim().startsWith('-')) {
                  const pNum = (idx % 3) + 1
                  const xPos = cell.x + 2
                  const yPos = currentY - 2.2

                  for (let box = 1; box <= 3; box++) {
                    doc.setDrawColor(100, 100, 100)
                    doc.setLineWidth(0.2)
                    if ((pNum === 1 && box === 1) || (pNum === 2 && box === 2) || (pNum === 3 && box === 3)) {
                      if (box === 1) doc.setFillColor(85, 160, 85)
                      else if (box === 2) doc.setFillColor(107, 33, 168)
                      else doc.setFillColor(37, 99, 235)
                      doc.rect(xPos + (box - 1) * 2.5, yPos, 2.2, 2.2, 'FD')
                    } else {
                      doc.setFillColor(255, 255, 255)
                      doc.rect(xPos + (box - 1) * 2.5, yPos, 2.2, 2.2, 'FD')
                    }
                  }
                }
                currentY += 3.2
              })
            }
          }
        })

        const yFirmas = (doc as any).lastAutoTable.finalY + 4
        autoTable(doc, {
          startY: yFirmas,
          theme: 'grid',
          body: [[
            'REALIZADO POR DOCENTE.\nLCDO./A:\n\n\nFIRMA:\n\nFECHA: ________________',
            'REVISADO POR DIRECTOR DE ÁREA:\nLCDO./A:\n\n\nFIRMA:\n\nFECHA: ________________',
            'APROBADO POR VICERRECTORADO.\nING. JUANA CARANGUI\n\n\nFIRMA:\n\nFECHA: ________________'
          ]],
          styles: { font: 'times', fontSize: 7, cellPadding: 3, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
          columnStyles: { 0: { cellWidth: 101 }, 1: { cellWidth: 83 }, 2: { cellWidth: 103 } }
        })
      } else {
        const bodyDatosInformativos = [
          [
            { content: (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase(), colSpan: 2, styles: { halign: 'center' as const, fontStyle: 'bold' as const, fontSize: 10 } },
            { content: `Año lectivo: ${institucion?.anio_lectivo_activo || '2026-2027'}`, styles: { halign: 'right' as const, fontSize: 8 } }
          ],
          [{ content: `Planificación microcurricular (${formatoActivo.toUpperCase()})`, colSpan: 3, styles: { fillColor: [218, 234, 138] as [number, number, number], halign: 'center' as const, fontStyle: 'bold' as const } }],
          [{ content: 'Datos informativos:', colSpan: 3, styles: { fontStyle: 'bold' as const } }],
          [{ content: `Docente: ${docente?.nombres || ''} ${docente?.apellidos || ''}`, colSpan: 3 }],
          [`Asignatura: ${plan.asignatura}`, `Grado/Curso: ${plan.grado_curso}`, `Paralelo: ${plan.paralelo}`],
          [`Trimestre: ${plan.trimestre}`, { content: `No. de semanas: ${plan.no_semanas}`, colSpan: 2 }, ''],
          [{ content: 'Situación de aprendizaje', colSpan: 3, styles: { fillColor: [218, 234, 138] as [number, number, number], halign: 'center' as const, fontStyle: 'bold' as const } }],
          ['Título:', { content: tituloSia || 'S/T', colSpan: 2, styles: { fontStyle: 'bold' as const } }],
          ['Descripción:', { content: descripcionSia || 'S/D', colSpan: 2 }]
        ]

        autoTable(doc, {
          startY: 10,
          theme: 'grid',
          headStyles: { fillColor: [218, 234, 138], textColor: [30, 41, 59], fontSize: 8 },
          bodyStyles: { fontSize: 7.5, cellPadding: 2, fillColor: [255, 255, 255] },
          body: bodyDatosInformativos
        })

        const tableSemanasY = (doc as any).lastAutoTable.finalY + 4
        const bodySemanas = semanas.map((sem: any) => [
          `Semana ${sem.numero} · ${sem.tema || sem.temaSemana || ''}\n\nInicio:\n${sem.inicio || 'S/N'}\n\nDesarrollo:\n${sem.desarrollo || 'S/N'}\n\nCierre:\n${sem.cierre || 'S/N'}`,
          sem.recursos || 'Materiales del aula',
          `Técnica: ${sem.tecnica || 'Análisis de desempeño'}\nInstrumento: ${sem.instrumento || 'Escala descriptiva'}`
        ])

        autoTable(doc, {
          startY: tableSemanasY,
          theme: 'grid',
          head: [['Estrategias metodológicas desde el DUA', 'Recursos', 'Técnicas e instrumentos de evaluación']],
          body: bodySemanas,
          headStyles: { fillColor: [218, 234, 138], textColor: [30, 41, 59], fontStyle: 'bold', fontSize: 7.5, halign: 'center' as const },
          styles: { fontSize: 7, cellPadding: 2, fillColor: [255, 255, 255] }
        })
      }

      doc.save(`Planificacion_${formatoActivo}_${plan.asignatura}_${plan.grado_curso}.pdf`)
    } catch (e) {
      console.error(e)
      setModalAlerta({
        tipo: 'error',
        titulo: 'Error al generar PDF',
        mensaje: 'No se pudo generar el PDF oficial.',
      })
    } finally {
      setGenerandoPdf(false)
    }
  }

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center font-sans">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto"></div>
          <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">Cargando planificación...</p>
        </div>
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center font-sans">
        <div className="bg-white p-8 rounded-3xl shadow-md text-center space-y-4">
          <h2 className="text-base font-bold text-slate-800">No se encontró la planificación solicitada.</h2>
          <Link
            href={origenURL === 'comunidad' ? '/docente/comunidad' : '/docente/planificadorpiloto'}
            className="inline-block px-5 py-2.5 bg-[#4b4c99] text-white rounded-xl text-xs font-bold"
          >
            {origenURL === 'comunidad' ? 'Volver al Banco Colaborativo' : 'Volver al listado'}
          </Link>
        </div>
      </div>
    )
  }

  const vieneDeComunidad = !esDueno || origenURL === 'comunidad'

  return (
    <div className="planificador-app bg-[#f8fafc] min-h-screen p-4 md:p-8 font-sans selection:bg-[#4b4c99] selection:text-white">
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

      <div className="max-w-[287mm] mx-auto space-y-5">

        {/* BARRA SUPERIOR ORGANIZADA EN NIVELES CLAROS */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-xs border border-slate-200/80 space-y-3.5 print:hidden">

          {/* Nivel 1: Navegación de regreso + Acciones de edición y exportación */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <Link
              href={vieneDeComunidad ? '/docente/comunidad' : '/docente/planificadorpiloto'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs text-slate-700 hover:text-[#4b4c99] font-bold transition shrink-0 w-fit"
            >
              <span>←</span>
              <span>{vieneDeComunidad ? 'Volver al Banco Colaborativo' : 'Volver a la lista'}</span>
            </Link>

            <div className="flex items-center gap-2 flex-wrap justify-start lg:justify-end">
              {esDueno ? (
                editando ? (
                  <>
                    <button
                      onClick={guardarCambiosDirectos}
                      disabled={guardandoCambios}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#45b3a5] hover:bg-[#3a9b8e] text-white font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50 shadow-2xs"
                    >
                      {guardandoCambios ? 'Guardando...' : 'Guardar Cambios'}
                    </button>
                    <button
                      onClick={() => setEditando(false)}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setEditando(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#f6c358]/20 hover:bg-[#f6c358]/35 text-[#7a540c] border border-[#f6c358]/60 font-extrabold text-xs rounded-xl transition cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
                    </svg>
                    <span>Editar Secciones</span>
                  </button>
                )
              ) : (
                <button
                  onClick={handleClonarPlanificacion}
                  disabled={clonando}
                  style={{ backgroundColor: '#f6c358', color: '#262161' }}
                  className="px-3.5 py-2 font-black text-xs rounded-xl shadow-2xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                >
                  {clonando ? 'Clonando...' : 'Clonar planificación a mi cuenta'}
                </button>
              )}

              <button
                onClick={generarDocxOficial}
                disabled={generandoWord}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span>{generandoWord ? 'Generando Word...' : 'Descargar Word (.docx)'}</span>
              </button>

              <button
                onClick={descargarPDFOficial}
                disabled={generandoPdf}
                style={{ backgroundColor: '#4b4c99' }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-white font-bold text-xs rounded-xl shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                <span>{generandoPdf ? 'Generando PDF...' : 'Descargar PDF'}</span>
              </button>
            </div>
          </div>

          {/* Nivel 2: Selector de formato + Interruptor DUA */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Formato:</span>
              <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80 overflow-x-auto max-w-full">
                <button
                  onClick={() => setFormatoActivo('oficial')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                    formatoActivo === 'oficial' ? 'bg-[#4b4c99] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formato Oficial
                </button>
                <button
                  onClick={() => setFormatoActivo('actualizado')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                    formatoActivo === 'actualizado' ? 'bg-[#4b4c99] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formato Actualizado (v2)
                </button>
                <button
                  onClick={() => setFormatoActivo('horizontal')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                    formatoActivo === 'horizontal' ? 'bg-[#4b4c99] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formato Horizontal
                </button>
              </div>
            </div>

            <div className="inline-flex items-center justify-between sm:justify-start gap-2.5 bg-slate-50 px-3.5 py-1.5 rounded-xl border border-slate-200/80 shrink-0">
              <span className="text-[11px] font-bold text-slate-700">Indicadores DUA</span>
              <button
                type="button"
                onClick={() => setMostrarDua(!mostrarDua)}
                className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                  mostrarDua ? 'bg-[#4b4c99]' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${
                    mostrarDua ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Nivel 3: Ficha resumida + Leyenda DUA y salto rápido por semana */}
          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#45b3a5]/12 text-[#0f766e] font-extrabold text-[11px] border border-[#45b3a5]/25 whitespace-nowrap">
                Lista para revisar
              </span>
              <span className="font-black text-slate-900 whitespace-nowrap">{plan.asignatura}</span>
              <span className="text-slate-300">•</span>
              <span className="font-semibold text-slate-600 whitespace-nowrap">{plan.grado_curso} "{plan.paralelo}"</span>
              <span className="text-slate-300">•</span>
              <span className="font-semibold text-slate-600 whitespace-nowrap">{plan.trimestre}</span>
              <span className="text-slate-300">•</span>
              <span className="font-bold text-[#4b4c99] whitespace-nowrap">{semanas.length || plan.no_semanas || 0} semanas</span>
              {!esDueno && plan.autor_nombre && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-600 font-semibold whitespace-nowrap">Autor: {plan.autor_nombre}</span>
                </>
              )}
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1">
              {mostrarDua ? (
                <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[10.5px] font-semibold text-slate-600 w-fit">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-2xs bg-[#55a055] inline-block" />Representación</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-2xs bg-[#6b21a8] inline-block" />Expresión</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-2xs bg-[#2563eb] inline-block" />Implicación</span>
                </div>
              ) : (
                <div />
              )}

              {semanas.length > 1 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10.5px] font-bold text-slate-400 mr-0.5">Ir a semana:</span>
                  {semanas.map((sem: any, idx: number) => {
                    const activa = semanaActiva === idx
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => irASemana(idx)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          activa
                            ? 'bg-[#4b4c99] text-white border-[#4b4c99]'
                            : 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-[#4b4c99] border-slate-200'
                        }`}
                      >
                        Sem. {sem.numero || idx + 1}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

        </div>

        {/* CONTENEDOR PRINCIPAL (NO ALTERAR PARA MANTENER EXPORTACIÓN PDF / WORD / PRINT FIEL) */}
        <div id="contenedor-imprimible">
          {formatoActivo === 'horizontal' ? (
            /* =========================================================================
               FORMATO HORIZONTAL (8 COLUMNAS Y SABERES RECORTADOS POR SEMANA)
               ========================================================================= */
            <div 
              className="bg-white rounded-3xl shadow-xl border border-slate-300 p-6 md:p-8 space-y-4 text-black text-[10.5pt]"
              style={{ fontFamily: '"Times New Roman", Times, serif', lineHeight: '1.18', width: '277mm', margin: '0 auto', wordBreak: 'break-word', overflowWrap: 'break-word' }}
            >
              
              <table className="w-full border-collapse border border-black mb-4 table-fixed" style={{ tableLayout: 'fixed', wordBreak: 'break-word' }}>
                <colgroup>
                  <col style={{ width: '25.4%' }} />
                  <col style={{ width: '13.7%' }} />
                  <col style={{ width: '10.2%' }} />
                  <col style={{ width: '14.2%' }} />
                  <col style={{ width: '36.5%' }} />
                </colgroup>
                <tbody>
                  <tr style={{ height: '37.7pt' }}>
                    <td colSpan={3} className="border border-black p-2 font-bold align-top break-words">
                      {institucion?.nombre_institucion || 'Unidad Educativa 16 de Abril'}
                    </td>
                    <td colSpan={2} className="border border-black p-2 font-bold align-top break-words">
                      Año lectivo: {institucion?.anio_lectivo_activo || '2026-2027'}
                    </td>
                  </tr>

                  <tr style={{ height: '24.8pt' }}>
                    <td colSpan={5} className="border border-black p-1 text-center font-bold underline break-words">
                      Planificación Microcurricular
                    </td>
                  </tr>

                  <tr style={{ height: '24.8pt', backgroundColor: '#e8e8e8' }}>
                    <td colSpan={5} className="border border-black p-1 text-center font-bold">
                      Datos informativos:
                    </td>
                  </tr>

                  <tr style={{ height: '24.8pt' }}>
                    <td colSpan={5} className="border border-black p-1.5 break-words">
                      <span className="font-bold">Docente:</span> {docente?.nombres || ''} {docente?.apellidos || ''}
                    </td>
                  </tr>

                  <tr style={{ height: '24.8pt' }}>
                    <td colSpan={2} className="border border-black p-1.5 break-words">
                      <span className="font-bold">Área y Asignatura:</span> {plan.asignatura}
                    </td>
                    <td colSpan={2} className="border border-black p-1.5 break-words">
                      <span className="font-bold">Grado/Curso:</span> {plan.grado_curso}
                    </td>
                    <td className="border border-black p-1.5 break-words">
                      <span className="font-bold">Paralelo:</span> {plan.paralelo}
                    </td>
                  </tr>

                  <tr style={{ height: '24.8pt' }}>
                    <td colSpan={2} className="border border-black p-1.5 break-words">
                      <span className="font-bold">Trimestre:</span> {plan.trimestre}
                    </td>
                    <td colSpan={3} className="border border-black p-1.5 break-words">
                      <span className="font-bold">No. de semanas:</span> {plan.no_semanas}
                    </td>
                  </tr>

                  <tr style={{ height: '24.8pt', backgroundColor: '#e8e8e8' }}>
                    <td colSpan={5} className="border border-black p-1 text-center font-bold">
                      Situación de aprendizaje
                    </td>
                  </tr>

                  <tr style={{ minHeight: '30pt' }}>
                    <td className="border border-black p-1.5 font-bold">Título:</td>
                    <td colSpan={4} className="border border-black p-1.5 font-bold break-words">
                      {editando && esDueno ? (
                        <input 
                          type="text" 
                          value={tituloSia} 
                          onChange={e => setTituloSia(e.target.value)} 
                          className="w-full p-1 border font-bold"
                        />
                      ) : (
                        tituloSia || 'S/T'
                      )}
                    </td>
                  </tr>

                  <tr style={{ minHeight: '30pt' }}>
                    <td className="border border-black p-1.5 font-bold">Descripción:</td>
                    <td colSpan={4} className="border border-black p-1.5 break-words">
                      {editando && esDueno ? (
                        <textarea 
                          rows={3} 
                          value={descripcionSia} 
                          onChange={e => setDescripcionSia(e.target.value)} 
                          className="w-full p-1 border text-xs"
                        />
                      ) : (
                        descripcionSia || 'S/D'
                      )}
                    </td>
                  </tr>

                  <tr style={{ minHeight: '54.5pt' }}>
                    <td className="border border-black p-1.5 font-bold">
                      Conexión interdisciplinar:<br/><br/>
                      ASIGNATURAS
                    </td>
                    <td colSpan={4} className="border border-black p-1.5 break-words">
                      {editando && esDueno ? (
                        <textarea 
                          rows={2} 
                          value={asignaturasConexion} 
                          onChange={e => setAsignaturasConexion(e.target.value)} 
                          className="w-full p-1 border text-xs"
                        />
                      ) : (
                        asignaturasConexion || 'N/A'
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* TABLA 2: MATRIZ CURRICULAR DE 8 COLUMNAS */}
              <table className="w-full border-collapse border border-black mb-4 table-fixed text-[9.5pt]" style={{ tableLayout: 'fixed', wordBreak: 'break-word' }}>
                <colgroup>
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '20%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '10%' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                      COMPETENCIAS
                    </th>
                    <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                      Indicadores de<br/>evaluación
                    </th>
                    <th colSpan={3} className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8', height: '25pt' }}>
                      Saberes
                    </th>
                    <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                      Estrategias metodológicas<br/>desde el DUA
                    </th>
                    <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8', fontSize: '8pt' }}>
                      Recursos<br/>(Se podrán emplear de acuerdo con la disponibilidad)
                    </th>
                    <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                      Técnicas e<br/>instrumentos<br/>de evaluación
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>Declarativos</th>
                    <th className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>Procedimentales</th>
                    <th className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>Actitudinales</th>
                  </tr>
                </thead>
                <tbody>
                  {semanas.map((sem: any, sIdx: number) => {
                    const compFila = obtenerCompetenciaSemanal(sIdx)
                    const indFila = obtenerIndicadorSemanal(sem, sIdx)
                    const decFila = obtenerElementoSemanal('declarativos', sIdx)
                    const procFila = obtenerElementoSemanal('procedimentales', sIdx)
                    const actFila = obtenerElementoSemanal('actitudinales', sIdx)

                    return (
                      <tr key={sIdx} id={`semana-anchor-${sIdx}`} className="align-top">
                        <td className="border border-black p-1.5 text-justify break-words">
                          {editando && esDueno ? (
                            <textarea rows={3} value={sem.competencia ?? compFila} onChange={e => { const n = [...semanas]; n[sIdx].competencia = e.target.value; setSemanas(n); }} className="w-full p-1 border text-xs" />
                          ) : compFila}
                        </td>

                        <td className="border border-black p-1.5 text-justify break-words">
                          {editando && esDueno ? (
                            <textarea rows={3} value={sem.indicador ?? indFila} onChange={e => { const n = [...semanas]; n[sIdx].indicador = e.target.value; setSemanas(n); }} className="w-full p-1 border text-xs" />
                          ) : indFila}
                        </td>

                        <td className="border border-black p-1.5 break-words">
                          {editando && esDueno ? (
                            <textarea rows={3} value={sem.declarativo ?? decFila} onChange={e => { const n = [...semanas]; n[sIdx].declarativo = e.target.value; setSemanas(n); }} className="w-full p-1 border text-xs" />
                          ) : decFila}
                        </td>

                        <td className="border border-black p-1.5 break-words">
                          {editando && esDueno ? (
                            <textarea rows={3} value={sem.procedimental ?? procFila} onChange={e => { const n = [...semanas]; n[sIdx].procedimental = e.target.value; setSemanas(n); }} className="w-full p-1 border text-xs" />
                          ) : procFila}
                        </td>

                        <td className="border border-black p-1.5 break-words">
                          {editando && esDueno ? (
                            <textarea rows={3} value={sem.actitudinal ?? actFila} onChange={e => { const n = [...semanas]; n[sIdx].actitudinal = e.target.value; setSemanas(n); }} className="w-full p-1 border text-xs" />
                          ) : actFila}
                        </td>

                        <td className="border border-black p-1.5 break-words">
                          <span className="font-bold text-center block mb-2 underline">
                            SEMANA {sem.numero} · {sem.tema || sem.temaSemana || `Tema ${sem.numero}`}
                          </span>
                          {editando && esDueno ? (
                            <div className="space-y-1.5 text-xs">
                              <textarea rows={3} value={sem.inicio} onChange={e => { const n = [...semanas]; n[sIdx].inicio = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Inicio" />
                              <textarea rows={3} value={sem.desarrollo} onChange={e => { const n = [...semanas]; n[sIdx].desarrollo = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Desarrollo" />
                              <textarea rows={3} value={sem.cierre} onChange={e => { const n = [...semanas]; n[sIdx].cierre = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Cierre" />
                            </div>
                          ) : (
                            <div className="space-y-2 text-[9pt]">
                              <div>
                                <span className="font-bold underline block mb-0.5">- Inicio:</span>
                                {renderizarTextoConDua(sem.inicio || 'S/N')}
                              </div>
                              <div>
                                <span className="font-bold underline block mb-0.5">- Desarrollo:</span>
                                {renderizarTextoConDua(sem.desarrollo || 'S/N')}
                              </div>
                              <div>
                                <span className="font-bold underline block mb-0.5">- Cierre:</span>
                                {renderizarTextoConDua(sem.cierre || 'S/N')}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="border border-black p-1.5 text-[8.5pt] break-words">
                          {editando && esDueno ? (
                            <textarea rows={4} value={sem.recursos} onChange={e => { const n = [...semanas]; n[sIdx].recursos = e.target.value; setSemanas(n); }} className="w-full p-1 border" />
                          ) : (
                            renderizarRecursosEstructurados(sem.recursos)
                          )}
                        </td>

                        <td className="border border-black p-1.5 text-[8.5pt] break-words">
                          {editando && esDueno ? (
                            <div className="space-y-1">
                              <input type="text" value={sem.tecnica} onChange={e => { const n = [...semanas]; n[sIdx].tecnica = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Técnica" />
                              <input type="text" value={sem.instrumento} onChange={e => { const n = [...semanas]; n[sIdx].instrumento = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Instrumento" />
                            </div>
                          ) : (
                            <>
                              <p><strong>Técnica:</strong> {sem.tecnica || 'Análisis de desempeño'}</p>
                              <p className="mt-1"><strong>Instrumento:</strong> {sem.instrumento || 'Escala descriptiva'}</p>
                            </>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              {/* TABLA 3: FIRMAS DE RESPONSABILIDAD */}
              <table className="w-full border-collapse border border-black table-fixed text-[10pt]" style={{ fontFamily: '"Calibri", Arial, sans-serif', tableLayout: 'fixed', wordBreak: 'break-word' }}>
                <colgroup>
                  <col style={{ width: '35.3%' }} />
                  <col style={{ width: '28.8%' }} />
                  <col style={{ width: '35.9%' }} />
                </colgroup>
                <tbody>
                  <tr>
                    <td className="border border-black p-2.5 align-top break-words" style={{ height: '110pt' }}>
                      REALIZADO POR DOCENTE.<br/>
                      LCDO./A: {docente?.nombres || ''} {docente?.apellidos || ''}<br/><br/><br/>
                      FIRMA:
                    </td>
                    <td className="border border-black p-2.5 align-top break-words" style={{ height: '110pt' }}>
                      REVISADO POR DIRECTOR DE ÁREA O SUB NIVEL:<br/>
                      LCDO./A.<br/><br/><br/>
                      FIRMA:
                    </td>
                    <td className="border border-black p-2.5 align-top break-words" style={{ height: '110pt' }}>
                      APROBADO POR VICERRECTORADO.<br/>
                      ING. JUANA CARANGUI<br/>
                      FIRMA:
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black px-2 py-1 align-middle text-[9pt]">FECHA: ___________________</td>
                    <td className="border border-black px-2 py-1 align-middle text-[9pt]">FECHA: ___________________</td>
                    <td className="border border-black px-2 py-1 align-middle text-[9pt]">FECHA: ___________________</td>
                  </tr>
                </tbody>
              </table>

            </div>
          ) : (
            /* =========================================================================
               PESTAÑAS 'OFICIAL' Y 'ACTUALIZADO'
               ========================================================================= */
            <div className="bg-white rounded-3xl shadow-xl border border-slate-300 p-6 md:p-10 space-y-6 text-slate-800 text-xs">
              
              {/* TABLA 1 */}
              <table className="w-full border-collapse border border-slate-500 bg-white table-fixed" style={{ tableLayout: 'fixed', wordBreak: 'break-word' }}>
                <colgroup>
                  <col className="w-[15%]" />
                  <col className="w-[35%]" />
                  <col className="w-[35%]" />
                  <col className="w-[15%]" />
                </colgroup>
                <tbody>
                  <tr>
                    <td className="border border-slate-500 p-6 text-center align-middle bg-white h-32">
                      {institucion?.logo_url ? (
                        <img src={institucion.logo_url} alt="Logo" className="h-16 w-16 object-contain mx-auto" />
                      ) : (
                        <div className="h-14 w-14 bg-[#4b4c99] text-white rounded-xl flex items-center justify-center font-black mx-auto">UE</div>
                      )}
                    </td>
                    <td colSpan={2} className="border border-slate-500 p-6 text-center align-middle bg-white break-words">
                      <strong className="text-sm uppercase block">{institucion?.nombre_institucion || 'Unidad Educativa'}</strong>
                      <span className="text-[11px] text-slate-600">Código AMIE: {institucion?.codigo_amie || '03H00106'}</span>
                    </td>
                    <td className="border border-slate-500 p-6 text-right align-middle font-bold text-slate-600 bg-white break-words">
                      Año lectivo: {institucion?.anio_lectivo_activo || '2026-2027'}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                      Planificación microcurricular ({formatoActivo.toUpperCase()})
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="border border-slate-500 p-2 font-bold bg-white">Datos informativos:</td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="border border-slate-500 p-2 bg-white break-words">Docente: {docente?.nombres || ''} {docente?.apellidos || ''}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-2 bg-white break-words">Asignatura: {plan.asignatura}</td>
                    <td colSpan={2} className="border border-slate-500 p-2 bg-white break-words">Grado/Curso: {plan.grado_curso}</td>
                    <td className="border border-slate-500 p-2 bg-white break-words">Paralelo: {plan.paralelo}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-2 bg-white break-words">Trimestre: {plan.trimestre}</td>
                    <td colSpan={3} className="border border-slate-500 p-2 bg-white break-words">No. de semanas: {plan.no_semanas}</td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                      Situación de aprendizaje
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-2 font-bold bg-white">Título:</td>
                    <td colSpan={3} className="border border-slate-500 p-2 font-semibold bg-white break-words">
                      {editando && esDueno ? (
                        <input 
                          type="text" 
                          value={tituloSia} 
                          onChange={e => setTituloSia(e.target.value)} 
                          className="w-full p-2 border border-indigo-400 rounded-lg bg-indigo-50/50 font-bold outline-none"
                        />
                      ) : (
                        tituloSia || 'S/T'
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-500 p-2 font-bold bg-white">Descripción:</td>
                    <td colSpan={3} className="border border-slate-500 p-2 leading-relaxed bg-white break-words">
                      {editando && esDueno ? (
                        <textarea 
                          rows={4} 
                          value={descripcionSia} 
                          onChange={e => setDescripcionSia(e.target.value)} 
                          className="w-full p-2 border border-indigo-400 rounded-lg bg-indigo-50/50 outline-none resize-y"
                        />
                      ) : (
                        descripcionSia || 'S/D'
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* TABLA 2: SABERES */}
              {formatoActivo === 'oficial' ? (
                <table className="w-full border-collapse border border-slate-500 table-fixed" style={{ tableLayout: 'fixed', wordBreak: 'break-word' }}>
                  <colgroup>
                    <col className="w-[25%]" />
                    <col className="w-[25%]" />
                    <col className="w-[25%]" />
                    <col className="w-[25%]" />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td colSpan={4} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                        Conexión interdisciplinar
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="border border-slate-500 p-2 bg-white break-words">
                        <strong>Asignaturas / Temas:</strong> {asignaturasConexion || 'N/A'}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                        Competencias específicas
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="border border-slate-500 p-2 leading-relaxed bg-white break-words">
                        {competenciaEspecifica || (bloquesCompetencias ? bloquesCompetencias.map((b: any, i: number) => `[Bloque ${i+1}] ${b.competencia}`).join('\n') : '')}
                      </td>
                    </tr>
                    <tr>
                      <td rowSpan={2} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a] align-middle">
                        Indicadores de evaluación
                      </td>
                      <td colSpan={3} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                        Saberes
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">Declarativos</td>
                      <td className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">Procedimentales</td>
                      <td className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">Actitudinales</td>
                    </tr>

                    {bloquesCompetencias && bloquesCompetencias.map((bloque: any, bIdx: number) => {
                      const ind = unirSaberes('indicadores', '\n')
                      const dec = unirSaberes('declarativos', '\n')
                      const proc = unirSaberes('procedimentales', '\n')
                      const act = unirSaberes('actitudinales', '\n')

                      if (bIdx > 0 && semanas.some((s: any) => s.declarativo)) return null

                      return (
                        <tr key={bIdx}>
                          <td className="border border-slate-500 p-2 whitespace-pre-wrap bg-white break-words">{ind !== 'N/A' ? ind : (obtenerValores(bloque, 'indicadores').join('\n') || 'N/A')}</td>
                          <td className="border border-slate-500 p-2 whitespace-pre-wrap bg-white break-words">{dec !== 'N/A' ? dec : (obtenerValores(bloque, 'declarativos').join('\n') || 'N/A')}</td>
                          <td className="border border-slate-500 p-2 whitespace-pre-wrap bg-white break-words">{proc !== 'N/A' ? proc : (obtenerValores(bloque, 'procedimentales').join('\n') || 'N/A')}</td>
                          <td className="border border-slate-500 p-2 whitespace-pre-wrap bg-white break-words">{act !== 'N/A' ? act : (obtenerValores(bloque, 'actitudinales').join('\n') || 'N/A')}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full border-collapse border border-slate-500 table-fixed" style={{ tableLayout: 'fixed', wordBreak: 'break-word' }}>
                  <colgroup>
                    <col className="w-[30%]" />
                    <col className="w-[70%]" />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td colSpan={2} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                        Conexión interdisciplinar
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-500 p-2 bg-white break-words">
                        <strong>Asignaturas / Temas:</strong> {asignaturasConexion || 'N/A'}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a]">
                        Competencias específicas
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-500 p-2 leading-relaxed bg-white break-words">
                        {competenciaEspecifica || (bloquesCompetencias ? bloquesCompetencias.map((b: any, i: number) => `[Bloque ${i+1}] ${b.competencia}`).join('\n') : '')}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a] align-middle">
                        Indicadores de evaluación
                      </td>
                      <td className="border border-slate-500 p-2 bg-white whitespace-pre-wrap break-words">
                        {unirSaberes('indicadores', '\n')}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 p-2 font-bold bg-[#dbea8a]">Saberes Declarativos</td>
                      <td className="border border-slate-500 p-2 bg-white whitespace-pre-wrap break-words">
                        {unirSaberes('declarativos', '\n')}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 p-2 font-bold bg-[#dbea8a]">Saberes Procedimentales</td>
                      <td className="border border-slate-500 p-2 bg-white whitespace-pre-wrap break-words">
                        {unirSaberes('procedimentales', '\n')}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-500 p-2 font-bold bg-[#dbea8a]">Saberes Actitudinales</td>
                      <td className="border border-slate-500 p-2 bg-white whitespace-pre-wrap break-words">
                        {unirSaberes('actitudinales', '\n')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}

              {/* TABLA 3: DUA */}
              <table className="w-full border-collapse border border-slate-500 table-fixed" style={{ tableLayout: 'fixed', wordBreak: 'break-word' }}>
                <colgroup>
                  <col className="w-[50%]" />
                  <col className="w-[25%]" />
                  <col className="w-[25%]" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a] text-slate-800">Estrategias metodológicas desde el DUA</th>
                    <th className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a] text-slate-800">Recursos</th>
                    <th className="border border-slate-500 p-2 font-bold text-center bg-[#dbea8a] text-slate-800">Técnicas e instrumentos de evaluación</th>
                  </tr>
                </thead>
                <tbody>
                  {semanas && semanas.map((sem: any, sIdx: number) => (
                    <tr key={sIdx} id={`semana-anchor-${sIdx}`}>
                      <td className="border border-slate-500 p-2 space-y-1 bg-white align-top break-words">
                        <strong className="block text-slate-900 font-bold">
                          Semana {sem.numero} · {sem.tema || sem.temaSemana || `Tema ${sem.numero}`}
                        </strong>
                        <div className="space-y-1 mt-2">
                          <div>
                            <span className="font-bold underline">- Inicio:</span>
                            {renderizarTextoConDua(sem.inicio || 'S/N')}
                          </div>
                          <div>
                            <span className="font-bold underline">- Desarrollo:</span>
                            {renderizarTextoConDua(sem.desarrollo || 'S/N')}
                          </div>
                          <div>
                            <span className="font-bold underline">- Cierre:</span>
                            {renderizarTextoConDua(sem.cierre || 'S/N')}
                          </div>
                        </div>
                      </td>
                      <td className="border border-slate-500 p-2 bg-white break-words">
                        {renderizarRecursosEstructurados(sem.recursos)}
                      </td>
                      <td className="border border-slate-500 p-2 bg-white break-words">
                        <strong>Técnica:</strong> {sem.tecnica}<br/>
                        <strong>Instrumento:</strong> {sem.instrumento}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="text-[10px] italic text-slate-500 pt-2 border-t border-slate-200">
                Esta herramienta pedagógica genera propuestas de planificación basadas en los lineamientos técnicos y formatos socializados en la fase de pilotaje. Es responsabilidad del docente validar y ajustar el contenido conforme a las disposiciones específicas de su institución educativa y distrito.
              </div>

            </div>
          )}
        </div>

      </div>
    </div>
  )
}