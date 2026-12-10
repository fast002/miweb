'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

type TipoSaber = 'indicadores' | 'declarativos' | 'procedimentales' | 'actitudinales'

export default function VerPlanificacionPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get('id')
  const formatoURL = searchParams.get('formato')
  const origenURL = searchParams.get('origen')

  const [plan, setPlan] = useState<any>(null)
  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)
  const [usuarioActualId, setUsuarioActualId] = useState<string>('')
  const [docenteVisitante, setDocenteVisitante] = useState<any>(null)
  const [cargando, setCargando] = useState(true)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  const [guardandoCambios, setGuardandoCambios] = useState(false)
  const [clonando, setClonando] = useState(false)

  // Selector entre las pestañas de formato
  const [formatoActivo, setFormatoActivo] = useState<'oficial' | 'actualizado' | 'horizontal'>(
    formatoURL === 'oficial' ? 'oficial' : formatoURL === 'actualizado' ? 'actualizado' : 'horizontal'
  )

  const [editando, setEditando] = useState(false)
  const [tituloSia, setTituloSia] = useState('')
  const [descripcionSia, setDescripcionSia] = useState('')
  const [asignaturasConexion, setAsignaturasConexion] = useState('')
  const [competenciaEspecifica, setCompetenciaEspecifica] = useState('')
  const [bloquesCompetencias, setBloquesCompetencias] = useState<any[]>([])
  const [semanas, setSemanas] = useState<any[]>([])

  useEffect(() => {
    if (planId) {
      cargarPlanificacion()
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

      // Cargar perfil del usuario autenticado (para clonación si viene desde comunidad)
      const { data: docActual } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()
      if (docActual) setDocenteVisitante(docActual)

      // Permitir lectura si el usuario es el dueño O si la planificación está compartida en comunidad
      const { data: planData, error } = await supabase
        .from('planificaciones_microcurriculares')
        .select('*')
        .eq('id', planId)
        .or(`docente_id.eq.${user.id},compartir_comunidad.eq.true`)
        .maybeSingle()

      if (error || !planData) throw error || new Error('No se encontró el plan o no es público')
      setPlan(planData)

      setTituloSia(planData.titulo_sia || '')
      setDescripcionSia(planData.descripcion_sia || '')
      setAsignaturasConexion(planData.asignaturas_conexion || '')
      setCompetenciaEspecifica(planData.competencia_especifica || '')
      setBloquesCompetencias(planData.bloques_competencias || [])
      setSemanas(planData.semanas || [])

      // Datos del autor original para el encabezado y firmas del documento
      if (planData?.docente_id) {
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

  const esDueno = Boolean(plan && usuarioActualId && String(plan.docente_id).trim() === String(usuarioActualId).trim())

  const obtenerValores = (b: any, tipo: TipoSaber): string[] => {
    const selKey = tipo === 'indicadores' ? 'indicadoresSeleccionados' : `${tipo}Seleccionados`
    const dispKey = tipo === 'indicadores' ? 'indicadoresDisponibles' : `${tipo}Disponibles`
    
    const sel = b?.[selKey]
    const disp = b?.[dispKey]

    if (Array.isArray(sel) && sel.length > 0) return sel
    if (Array.isArray(disp) && disp.length > 0) return [disp[0]]
    return []
  }

  const obtenerElementoSemanal = (tipo: TipoSaber, sIdx: number): string => {
    const todos = bloquesCompetencias.flatMap((b: any) => obtenerValores(b, tipo)).filter(Boolean)
    if (todos.length === 0) return 'N/A'
    return todos[sIdx % todos.length]
  }

  const obtenerCompetenciaSemanal = (sIdx: number): string => {
    if (bloquesCompetencias.length === 0) return competenciaEspecifica || 'N/A'
    const b = bloquesCompetencias[sIdx % bloquesCompetencias.length]
    return b.competencia || competenciaEspecifica || 'N/A'
  }

  const guardarCambiosDirectos = async () => {
    // Blindaje: solo el dueño original puede guardar cambios sobre este registro
    if (!esDueno) {
      alert('No tienes permiso para editar esta planificación original. Clónala a tu cuenta para adaptarla.')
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
      alert('¡Cambios guardados con éxito!')
    } catch (e: any) {
      alert('Error al guardar cambios: ' + e.message)
    } finally {
      setGuardandoCambios(false)
    }
  }

  const handleClonarDesdeVista = async () => {
    if (!plan || !usuarioActualId || esDueno) return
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
        throw new Error(error?.message || 'No se pudo crear la copia en tu cuenta.')
      }

      await supabase.rpc('incrementar_copias_microcurricular', { plan_uuid: plan.id })

      router.push(`/docente/planificadorpiloto/ver?id=${nuevaPlanificacion.id}&formato=${formatoActivo}`)
    } catch (e: any) {
      alert('Error al clonar planificación: ' + e.message)
    } finally {
      setClonando(false)
    }
  }

  // Descarga en Word (.doc)
  const generarWordOficial = async () => {
    try {
      const contenedor = document.getElementById('contenedor-imprimible')
      if (!contenedor) return

      const contenidoHtml = contenedor.innerHTML

      const wordTemplate = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
        <head>
          <meta charset='utf-8'>
          <title>Planificación Microcurricular</title>
          <style>
            @page Section1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 24pt; }
            div.Section1 { page: Section1; }
            body { font-family: "Times New Roman", Times, serif; font-size: 9.5pt; color: #000; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10pt; table-layout: fixed; }
            th, td { border: 0.75pt solid #000; padding: 4pt; vertical-align: top; }
            .bg-gray { background-color: #e8e8e8; }
            .text-center { text-align: center; }
            .bold { font-weight: bold; }
            .underline { text-decoration: underline; }
          </style>
        </head>
        <body>
          <div class="Section1">
            ${contenidoHtml}
          </div>
        </body>
        </html>
      `

      const blob = new Blob(['\ufeff', wordTemplate], { type: 'application/msword' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Planificacion_${plan.grado_curso}_${plan.asignatura}.doc`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error(e)
      alert('Error al generar el documento Word.')
    }
  }

  // Descarga en PDF Horizontal A4
  const descargarPDFOficial = async () => {
    if (!plan) return
    setGenerandoPdf(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF('l', 'mm', 'a4')

      // TABLA 1: DATOS INFORMATIVOS
      const t1Body = [
        [
          { content: (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase(), colSpan: 3, styles: { fontStyle: 'bold' as const, fontSize: 10, halign: 'center' as const } },
          { content: `Año lectivo: ${institucion?.anio_lectivo_activo || '2026-2027'}`, colSpan: 2, styles: { fontStyle: 'bold' as const, halign: 'center' as const } }
        ],
        [
          { content: 'Planificación Microcurricular', colSpan: 5, styles: { fontStyle: 'bold' as const, halign: 'center' as const } }
        ],
        [
          { content: 'Datos informativos:', colSpan: 5, styles: { fillColor: [232, 232, 232] as [number, number, number], fontStyle: 'bold' as const, halign: 'center' as const } }
        ],
        [
          { content: `Docente: ${docente?.nombres || ''} ${docente?.apellidos || ''}`, colSpan: 3 },
          { content: `Trimestre: ${plan.trimestre}`, colSpan: 2 }
        ],
        [
          { content: `Nivel / Subnivel: ${plan.subnivel || 'Inicial y Preparatoria'}`, colSpan: 3 },
          { content: `No. de semanas clase: ${plan.no_semanas}`, colSpan: 2 }
        ],
        [
          { content: `Grado / Nivel: ${plan.grado_curso}`, colSpan: 3 },
          { content: `Número de niñas y niños: ${plan.no_ninos || '20'}`, colSpan: 2 }
        ],
        [
          { content: `Paralelo: ${plan.paralelo}`, colSpan: 3 },
          { content: `Ámbito: ${plan.asignatura}`, colSpan: 2 }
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
          { content: 'Conexiones curriculares:\n\nÁmbitos de desarrollo y aprendizaje:', styles: { fontStyle: 'bold' as const } },
          { content: asignaturasConexion || 'N/A', colSpan: 4 }
        ]
      ]

      autoTable(doc, {
        startY: 8,
        theme: 'grid',
        body: t1Body,
        styles: { font: 'times', fontSize: 8, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: [0, 0, 0] },
        columnStyles: {
          0: { cellWidth: 70 },
          1: { cellWidth: 40 },
          2: { cellWidth: 30 },
          3: { cellWidth: 40 },
          4: { cellWidth: 107 }
        }
      })

      // TABLA 2: MATRIZ CURRICULAR DE 8 COLUMNAS
      const bodySemanasHorizontal = semanas.map((sem: any, sIdx: number) => [
        obtenerCompetenciaSemanal(sIdx),
        sem.indicador || sem.codigoIndicador || obtenerElementoSemanal('indicadores', sIdx),
        obtenerElementoSemanal('declarativos', sIdx),
        obtenerElementoSemanal('procedimentales', sIdx),
        obtenerElementoSemanal('actitudinales', sIdx),
        `SEMANA ${sem.numero} · ${sem.tema || ''}\n\nInicio:\n${sem.inicio || 'S/N'}\n\nDesarrollo:\n${sem.desarrollo || 'S/N'}\n\nCierre:\n${sem.cierre || 'S/N'}`,
        sem.recursos || 'Materiales del aula',
        `Técnica: ${sem.tecnica || 'Observación'}\nInstrumento: ${sem.instrumento || 'Lista de cotejo'}`
      ])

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
            { content: 'Recursos\n(Conforme disponibilidad)', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } },
            { content: 'Técnicas e\ninstrumentos\nde evaluación', rowSpan: 2, styles: { valign: 'middle' as const, halign: 'center' as const } }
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
        columnStyles: {
          0: { cellWidth: 40 },
          1: { cellWidth: 38 },
          2: { cellWidth: 32 },
          3: { cellWidth: 32 },
          4: { cellWidth: 28 },
          5: { cellWidth: 55 },
          6: { cellWidth: 31 },
          7: { cellWidth: 31 }
        }
      })

      // TABLA 3: DESARROLLO DE LA EXPERIENCIA DE APRENDIZAJE
      const bodyExperiencia = semanas.map((sem: any) => [
        `SEMANA ${sem.numero} · ${sem.tema || ''}\n\n• Experiencia de Inicio: ${sem.inicio || 'S/N'}\n\n• Experiencia de Desarrollo: ${sem.desarrollo || 'S/N'}\n\n• Experiencia de Cierre: ${sem.cierre || 'S/N'}`,
        sem.recursos || 'Materiales del entorno',
        `Técnicas: ${sem.tecnica || 'Observación'}\nInstrumentos: ${sem.instrumento || 'Lista de cotejo'}`
      ])

      const yExp = (doc as any).lastAutoTable.finalY + 4
      autoTable(doc, {
        startY: yExp,
        theme: 'grid',
        head: [
          [{ content: 'Desarrollo de la experiencia de aprendizaje', colSpan: 3, styles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: 'bold', halign: 'center' as const } }],
          [
            { content: 'Experiencias de aprendizaje y estrategias metodológicas desde el DUA', styles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: 'bold' } },
            { content: 'Recursos', styles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: 'bold' } },
            { content: 'Evaluación', styles: { fillColor: [232, 232, 232], textColor: [0, 0, 0], fontStyle: 'bold' } }
          ]
        ],
        body: bodyExperiencia,
        styles: { font: 'times', fontSize: 7, cellPadding: 2.5, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 147 }, 1: { cellWidth: 70 }, 2: { cellWidth: 70 } }
      })

      // TABLA 4: FIRMAS
      const yFirmas = (doc as any).lastAutoTable.finalY + 4
      autoTable(doc, {
        startY: yFirmas,
        theme: 'grid',
        body: [
          [
            `REALIZADO POR DOCENTE:\nLCDO./A: ${(docente?.nombres || '').toUpperCase()} ${(docente?.apellidos || '').toUpperCase()}\n\nFIRMA:\n\nFECHA: ________________`,
            'REVISADO POR:\nDIRECTOR DE ÁREA O SUB NIVEL:\nLCDO./A:\n\nFIRMA:\n\nFECHA: ________________',
            'APROBADO POR VICERRECTORADO:\nING. JUANA CARANGUI\nLCDA. BÉLGICA CALLE\n\nFIRMA:\n\nFECHA: ________________'
          ]
        ],
        styles: { font: 'times', fontSize: 7.5, cellPadding: 3, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 101 }, 1: { cellWidth: 83 }, 2: { cellWidth: 103 } }
      })

      doc.save(`Planificacion_${plan.grado_curso}_${plan.asignatura}.pdf`)
    } catch (e) {
      console.error(e)
      alert('Error al generar el PDF oficial.')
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
            href={origenURL === 'comunidad' ? '/docente/comunidad' : '/docente/planificador'}
            className="inline-block px-5 py-2.5 bg-[#4b4c99] text-white rounded-xl text-xs font-bold"
          >
            {origenURL === 'comunidad' ? 'Volver al Banco Colaborativo' : 'Volver a Piloto Zona 6'}
          </Link>
        </div>
      </div>
    )
  }

  const vieneDeComunidad = !esDueno || origenURL === 'comunidad'

  return (
    <div className="planificador-app bg-slate-100 min-h-screen p-4 md:p-8 font-sans selection:bg-[#4b4c99] selection:text-white">
      <div className="max-w-[287mm] mx-auto space-y-6">
        
        {/* BARRA SUPERIOR DE ACCIONES */}
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 flex justify-between items-center flex-wrap gap-4 print:hidden">
          <div className="flex items-center gap-4 flex-wrap">
            <Link
              href={vieneDeComunidad ? '/docente/comunidad' : '/docente/planificador'}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-bold transition"
            >
              {vieneDeComunidad ? '← Volver al Banco Colaborativo' : '← Volver a Piloto Zona 6 por Materia'}
            </Link>

            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                onClick={() => setFormatoActivo('horizontal')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  formatoActivo === 'horizontal' ? 'bg-[#4b4c99] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Formato Horizontal Oficial
              </button>
              <button
                onClick={() => setFormatoActivo('oficial')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                  formatoActivo === 'oficial' ? 'bg-[#4b4c99] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Vista Estándar
              </button>
            </div>
          </div>

          <div className="flex gap-2.5 items-center flex-wrap">
            {esDueno ? (
              editando ? (
                <>
                  <button
                    onClick={guardarCambiosDirectos}
                    disabled={guardandoCambios}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50 shadow-2xs"
                  >
                    {guardandoCambios ? 'Guardando...' : '💾 Guardar Cambios'}
                  </button>
                  <button
                    onClick={() => setEditando(false)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setEditando(true)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-2xs"
                >
                  Editar Secciones
                </button>
              )
            ) : (
              <button
                onClick={handleClonarDesdeVista}
                disabled={clonando}
                style={{ backgroundColor: '#f6c358', color: '#262161' }}
                className="px-4 py-2 font-black text-xs rounded-xl shadow-xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
              >
                {clonando ? 'Clonando...' : 'Clonar planificación a mi cuenta'}
              </button>
            )}

            <button
              onClick={generarWordOficial}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              Descargar Word (.doc)
            </button>

            <button
              onClick={descargarPDFOficial}
              disabled={generandoPdf}
              style={{ backgroundColor: '#4b4c99' }}
              className="px-4 py-2 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {generandoPdf ? 'Generando PDF...' : 'Descargar PDF (Horizontal A4)'}
            </button>
          </div>
        </div>

        {/* CONTENEDOR IMPRIMIBLE (DOCUMENTO EXACTO) */}
        <div id="contenedor-imprimible">
          <div 
            className="bg-white rounded-3xl shadow-xl border border-slate-300 p-6 md:p-8 space-y-4 text-black text-[10pt]"
            style={{ fontFamily: '"Times New Roman", Times, serif', lineHeight: '1.2' }}
          >
            
            {/* TABLA 1: DATOS INFORMATIVOS, SITUACIÓN DE APRENDIZAJE Y CONEXIONES */}
            <table className="w-full border-collapse border border-black mb-4 table-fixed">
              <colgroup>
                <col style={{ width: '25.4%' }} />
                <col style={{ width: '13.7%' }} />
                <col style={{ width: '10.2%' }} />
                <col style={{ width: '14.2%' }} />
                <col style={{ width: '36.5%' }} />
              </colgroup>
              <tbody>
                <tr style={{ height: '37.7pt' }}>
                  <td colSpan={3} className="border border-black p-2 font-bold align-top">
                    {institucion?.nombre_institucion || 'UNIDAD EDUCATIVA'}
                  </td>
                  <td colSpan={2} className="border border-black p-2 font-bold align-top">
                    Año lectivo: {institucion?.anio_lectivo_activo || '2026-2027'}
                  </td>
                </tr>

                <tr style={{ height: '24.8pt' }}>
                  <td colSpan={5} className="border border-black p-1 text-center font-bold underline">
                    Planificación Microcurricular
                  </td>
                </tr>

                <tr style={{ height: '24.8pt', backgroundColor: '#e8e8e8' }}>
                  <td colSpan={5} className="border border-black p-1 text-center font-bold">
                    Datos informativos
                  </td>
                </tr>

                <tr style={{ height: '22pt' }}>
                  <td colSpan={3} className="border border-black p-1.5">
                    <span className="font-bold">Docente:</span> {docente?.nombres || ''} {docente?.apellidos || ''}
                  </td>
                  <td colSpan={2} className="border border-black p-1.5">
                    <span className="font-bold">Trimestre:</span> {plan.trimestre}
                  </td>
                </tr>

                <tr style={{ height: '22pt' }}>
                  <td colSpan={3} className="border border-black p-1.5">
                    <span className="font-bold">Nivel / Subnivel:</span> {plan.subnivel || 'Inicial y Preparatoria'}
                  </td>
                  <td colSpan={2} className="border border-black p-1.5">
                    <span className="font-bold">No. de semanas clase:</span> {plan.no_semanas}
                  </td>
                </tr>

                <tr style={{ height: '22pt' }}>
                  <td colSpan={3} className="border border-black p-1.5">
                    <span className="font-bold">Grado:</span> {plan.grado_curso}
                  </td>
                  <td colSpan={2} className="border border-black p-1.5">
                    <span className="font-bold">Número de niñas y niños:</span> {plan.no_ninos || '20'}
                  </td>
                </tr>

                <tr style={{ height: '22pt' }}>
                  <td colSpan={3} className="border border-black p-1.5">
                    <span className="font-bold">Paralelo:</span> {plan.paralelo}
                  </td>
                  <td colSpan={2} className="border border-black p-1.5">
                    <span className="font-bold">Ámbito / Asignatura:</span> {plan.asignatura}
                  </td>
                </tr>

                <tr style={{ height: '24.8pt', backgroundColor: '#e8e8e8' }}>
                  <td colSpan={5} className="border border-black p-1 text-center font-bold">
                    Situación de aprendizaje
                  </td>
                </tr>

                <tr style={{ minHeight: '30pt' }}>
                  <td className="border border-black p-1.5 font-bold">Título:</td>
                  <td colSpan={4} className="border border-black p-1.5 font-bold">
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
                  <td colSpan={4} className="border border-black p-1.5">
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

                <tr style={{ height: '24.8pt', backgroundColor: '#e8e8e8' }}>
                  <td colSpan={5} className="border border-black p-1 text-center font-bold">
                    Conexiones curriculares
                  </td>
                </tr>

                <tr style={{ minHeight: '40pt' }}>
                  <td className="border border-black p-1.5 font-bold">
                    Ámbitos de desarrollo y aprendizaje:
                  </td>
                  <td colSpan={4} className="border border-black p-1.5">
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
            <table className="w-full border-collapse border border-black mb-4 table-fixed text-[9pt]">
              <colgroup>
                <col style={{ width: '13.9%' }} />
                <col style={{ width: '13.9%' }} />
                <col style={{ width: '11.3%' }} />
                <col style={{ width: '11.3%' }} />
                <col style={{ width: '9.6%' }} />
                <col style={{ width: '19.1%' }} />
                <col style={{ width: '10.4%' }} />
                <col style={{ width: '10.5%' }} />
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
                  <th rowSpan={2} className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8', fontSize: '7.5pt' }}>
                    Recursos<br/>(Conforme disponibilidad)
                  </th>
                  <th rowSpan={2} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                    Técnicas e<br/>instrumentos<br/>de evaluación
                  </th>
                </tr>
                <tr>
                  <th className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8', width: '11.3%' }}>Declarativos</th>
                  <th className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8', width: '11.3%' }}>Procedimentales</th>
                  <th className="border border-black p-1 text-center font-bold" style={{ backgroundColor: '#e8e8e8', width: '9.6%' }}>Actitudinales</th>
                </tr>
              </thead>
              <tbody>
                {semanas.map((sem: any, sIdx: number) => {
                  const compFila = obtenerCompetenciaSemanal(sIdx)
                  const indFila = sem.indicador || sem.codigoIndicador || obtenerElementoSemanal('indicadores', sIdx)
                  const decFila = obtenerElementoSemanal('declarativos', sIdx)
                  const procFila = obtenerElementoSemanal('procedimentales', sIdx)
                  const actFila = obtenerElementoSemanal('actitudinales', sIdx)

                  return (
                    <tr key={sIdx} className="align-top">
                      <td className="border border-black p-1.5 text-justify">
                        {compFila}
                      </td>

                      <td className="border border-black p-1.5 text-justify">
                        <strong className="block text-[8pt] mb-1 text-indigo-900">{sem.indicador || sem.codigoIndicador || ''}</strong>
                        {indFila}
                      </td>

                      <td className="border border-black p-1.5">
                        {decFila}
                      </td>

                      <td className="border border-black p-1.5">
                        {procFila}
                      </td>

                      <td className="border border-black p-1.5">
                        {actFila}
                      </td>

                      <td className="border border-black p-1.5">
                        <span className="font-bold text-center block mb-2 underline">
                          SEMANA {sem.numero}
                        </span>
                        {editando && esDueno ? (
                          <div className="space-y-1.5 text-xs">
                            <textarea rows={2} value={sem.inicio} onChange={e => { const n = [...semanas]; n[sIdx].inicio = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Inicio" />
                            <textarea rows={3} value={sem.desarrollo} onChange={e => { const n = [...semanas]; n[sIdx].desarrollo = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Desarrollo" />
                            <textarea rows={2} value={sem.cierre} onChange={e => { const n = [...semanas]; n[sIdx].cierre = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Cierre" />
                          </div>
                        ) : (
                          <div className="space-y-1 text-[8.5pt]">
                            <p><strong>Inicio:</strong> {sem.inicio || 'S/N'}</p>
                            <p><strong>Desarrollo:</strong> {sem.desarrollo || 'S/N'}</p>
                            <p><strong>Cierre:</strong> {sem.cierre || 'S/N'}</p>
                          </div>
                        )}
                      </td>

                      <td className="border border-black p-1.5 text-[8pt]">
                        {editando && esDueno ? (
                          <textarea rows={3} value={sem.recursos} onChange={e => { const n = [...semanas]; n[sIdx].recursos = e.target.value; setSemanas(n); }} className="w-full p-1 border" />
                        ) : (
                          sem.recursos || 'Materiales del aula'
                        )}
                      </td>

                      <td className="border border-black p-1.5 text-[8pt]">
                        {editando && esDueno ? (
                          <div className="space-y-1">
                            <input type="text" value={sem.tecnica} onChange={e => { const n = [...semanas]; n[sIdx].tecnica = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Técnica" />
                            <input type="text" value={sem.instrumento} onChange={e => { const n = [...semanas]; n[sIdx].instrumento = e.target.value; setSemanas(n); }} className="w-full p-1 border" placeholder="Instrumento" />
                          </div>
                        ) : (
                          <>
                            <p><strong>Técnica:</strong> {sem.tecnica || 'Observación sistemática'}</p>
                            <p><strong>Instrumento:</strong> {sem.instrumento || 'Lista de cotejo / Registro anecdótico'}</p>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* TABLA 3: DESARROLLO DE LA EXPERIENCIA DE APRENDIZAJE */}
            <table className="w-full border-collapse border border-black mb-4 table-fixed text-[9pt]">
              <colgroup>
                <col style={{ width: '55%' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '23%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th colSpan={3} className="border border-black p-1.5 text-center font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                    Desarrollo de la experiencia de aprendizaje
                  </th>
                </tr>
                <tr>
                  <th className="border border-black p-1.5 font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                    Experiencias de aprendizaje y estrategias metodológicas desde el DUA
                  </th>
                  <th className="border border-black p-1.5 font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                    Recursos
                  </th>
                  <th className="border border-black p-1.5 font-bold" style={{ backgroundColor: '#e8e8e8' }}>
                    Evaluación
                  </th>
                </tr>
              </thead>
              <tbody>
                {semanas.map((sem: any, sIdx: number) => (
                  <tr key={sIdx} className="align-top">
                    <td className="border border-black p-2 space-y-1">
                      <strong className="block mb-1 text-[9.5pt]">SEMANA {sem.numero} · {sem.tema || ''}</strong>
                      <p className="text-[8.5pt] text-slate-500 font-bold mb-1">Metodología: {sem.metodologia || 'Juego-Trabajo / Aprendizaje Experiencial'}</p>
                      <p><strong>• Experiencia de Inicio:</strong> {sem.inicio || 'S/N'}</p>
                      <p><strong>• Experiencia de Desarrollo:</strong> {sem.desarrollo || 'S/N'}</p>
                      <p><strong>• Experiencia de Cierre:</strong> {sem.cierre || 'S/N'}</p>
                    </td>
                    <td className="border border-black p-2 text-[8.5pt]">
                      {sem.recursos || 'Material concreto, rincones de juego-trabajo, láminas.'}
                    </td>
                    <td className="border border-black p-2 text-[8.5pt]">
                      <p><strong>Técnicas:</strong> {sem.tecnica || 'Observación sistemática'}</p>
                      <p><strong>Instrumentos:</strong> {sem.instrumento || 'Lista de cotejo / Registro anecdótico'}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* TABLA 4: FIRMAS DE RESPONSABILIDAD */}
            <table className="w-full border-collapse border border-black table-fixed text-[10pt]" style={{ fontFamily: '"Calibri", Arial, sans-serif' }}>
              <colgroup>
                <col style={{ width: '35.3%' }} />
                <col style={{ width: '28.8%' }} />
                <col style={{ width: '35.9%' }} />
              </colgroup>
              <tbody>
                <tr>
                  <td className="border border-black p-2.5 align-top" style={{ height: '110pt' }}>
                    REALIZADO POR DOCENTE:<br/>
                    LCDO./A: {docente?.nombres || ''} {docente?.apellidos || ''}<br/><br/><br/>
                    FIRMA:
                  </td>
                  <td className="border border-black p-2.5 align-top" style={{ height: '110pt' }}>
                    REVISADO POR<br/>
                    DIRECTOR DE ÁREA O SUB NIVEL:<br/>
                    LCDO./A.<br/><br/><br/>
                    FIRMA:
                  </td>
                  <td className="border border-black p-2.5 align-top" style={{ height: '110pt' }}>
                    APROBADO POR VICERRECTORADO<br/>
                    ING. JUANA CARANGUI<br/>
                    LCDA. BÉLGICA CALLE<br/><br/>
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
        </div>

      </div>
    </div>
  )
}