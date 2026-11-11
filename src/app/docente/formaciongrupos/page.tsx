'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'

interface Estudiante {
  id: string
  apellidos: string
  nombres: string
  grado_curso: string
  paralelo: string
  jornada: string
  cedula: string
}

interface GrupoTrabajo {
  id: string
  nombre: string
  integrantes: Estudiante[]
}

export default function FormacionGruposProyecto({ proyectoId, institucionId, anioLectivo }: { proyectoId?: string; institucionId?: string; anioLectivo?: string }) {
  const [cargando, setCargando] = useState(true)
  const [guardandoDB, setGuardandoDB] = useState(false)
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  
  // Datos de la institución y logo
  const [nombreInstitucion, setNombreInstitucion] = useState('UNIDAD EDUCATIVA')
  const [logoInstitucion, setLogoInstitucion] = useState('')

  // Filtros de selección
  const [jornadasDisponibles, setJornadasDisponibles] = useState<string[]>([])
  const [jornadaFiltro, setJornadaFiltro] = useState('')
  const [cursosDisponibles, setCursosDisponibles] = useState<string[]>([])
  const [cursoFiltro, setCursoFiltro] = useState('')
  const [paraleloFiltro, setParaleloFiltro] = useState('')

  // Configuración de grupos
  const [tamanioGrupo, setTamanioGrupo] = useState(4)
  const [gruposFormados, setGruposFormados] = useState<GrupoTrabajo[]>([])
  
  // Estado para edición manual / cambio de integrantes
  const [estudianteSeleccionado, setEstudianteSeleccionado] = useState<Estudiante | null>(null)

  useEffect(() => {
    cargarDatosInstitucionYEstudiantes()
  }, [institucionId, anioLectivo, proyectoId])

  const cargarDatosInstitucionYEstudiantes = async () => {
    try {
      setCargando(true)
      setErrorMsg(null)

      let instFinal = institucionId
      let anioFinal = anioLectivo || '2026-2027'

      if (!instFinal) {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data: doc } = await supabase
            .from('docentes')
            .select('institucion_id, instituciones(nombre_institucion, logo_url, anio_lectivo_activo)')
            .eq('id', user.id)
            .maybeSingle()

          if (doc?.institucion_id) {
            instFinal = doc.institucion_id
            const instData: any = doc.instituciones
            if (instData) {
              setNombreInstitucion(instData.nombre_institucion || 'UNIDAD EDUCATIVA')
              setLogoInstitucion(instData.logo_url || '')
              if (instData.anio_lectivo_activo) anioFinal = instData.anio_lectivo_activo
            }
          }
        }
      } else {
        const { data: inst } = await supabase
          .from('instituciones')
          .select('nombre_institucion, logo_url')
          .eq('id', instFinal)
          .maybeSingle()

        if (inst) {
          setNombreInstitucion(inst.nombre_institucion || 'UNIDAD EDUCATIVA')
          setLogoInstitucion(inst.logo_url || '')
        }
      }

      if (!instFinal) {
        setErrorMsg('No se encontró el identificador de la institución para cargar los estudiantes.')
        setCargando(false)
        return
      }
      
      // 1. Cargar lista de estudiantes activos
      const { data, error } = await supabase
        .from('estudiantes')
        .select('id, apellidos, nombres, grado_curso, paralelo, jornada, cedula')
        .eq('institucion_id', instFinal)
        .eq('estado', 'activo')
        .eq('anio_lectivo', anioFinal)
        .order('apellidos', { ascending: true })

      if (error) throw error

      const lista = (data || []).map(e => ({
        ...e,
        jornada: (e.jornada || 'MATUTINA').toUpperCase()
      }))

      setEstudiantes(lista)

      const jornadasUnicas = Array.from(new Set(lista.map(e => e.jornada))).filter(Boolean) as string[]
      jornadasUnicas.sort()
      setJornadasDisponibles(jornadasUnicas)
      if (jornadasUnicas.length > 0 && !jornadaFiltro) {
        setJornadaFiltro(jornadasUnicas[0])
      }

      const cursosUnicos = Array.from(new Set(lista.map(e => e.grado_curso))).filter(Boolean) as string[]
      cursosUnicos.sort()
      setCursosDisponibles(cursosUnicos)

      // 2. Si hay proyectoId, intentar cargar grupos previamente guardados en la BD
      if (proyectoId) {
        const { data: gruposGuardados } = await supabase
          .from('proyectos_grupos')
          .select('*')
          .eq('proyecto_id', proyectoId)

        if (gruposGuardados && gruposGuardados.length > 0) {
          const gruposMapeados: GrupoTrabajo[] = gruposGuardados.map(g => ({
            id: g.id,
            nombre: g.nombre_grupo,
            integrantes: g.integrantes || []
          }))
          setGruposFormados(gruposMapeados)
        }
      }

    } catch (err: any) {
      console.error('Error cargando estudiantes:', err.message)
      setErrorMsg(err.message || 'Error al conectar con la base de datos.')
    } finally {
      setCargando(false)
    }
  }

  const estudiantesFiltrados = estudiantes.filter(e => {
    if (jornadaFiltro && e.jornada.toUpperCase() !== jornadaFiltro.toUpperCase()) return false
    if (cursoFiltro && e.grado_curso !== cursoFiltro) return false
    if (paraleloFiltro.trim() && e.paralelo?.toUpperCase() !== paraleloFiltro.trim().toUpperCase()) return false
    return true
  })

  // Generador automático con nomenclatura formateada (Ej: 9no "A" Matutino)
  const generarGruposSugeridos = () => {
    if (estudiantesFiltrados.length === 0) {
      alert('No hay estudiantes activos en el filtro seleccionado para armar grupos.')
      return
    }

    const copiaEstudiantes = [...estudiantesFiltrados]
    copiaEstudiantes.sort(() => Math.random() - 0.5)

    const jornadaFormateada = jornadaFiltro ? jornadaFiltro.charAt(0) + jornadaFiltro.slice(1).toLowerCase() : 'Matutina'
    const paraleloTexto = paraleloFiltro.trim() ? `"${paraleloFiltro.trim()}"` : ''
    const cursoTexto = cursoFiltro || 'General'

    const nuevosGrupos: GrupoTrabajo[] = []
    let contadorGrupo = 1

    while (copiaEstudiantes.length > 0) {
      const integrantesLote = copiaEstudiantes.splice(0, tamanioGrupo)
      nuevosGrupos.push({
        id: `grupo-${Date.now()}-${contadorGrupo}`,
        nombre: `Equipo ${contadorGrupo} - ${cursoTexto} ${paraleloTexto} (${jornadaFormateada})`.replace(/\s+/g, ' ').trim(),
        integrantes: integrantesLote
      })
      contadorGrupo++
    }

    setGruposFormados(nuevosGrupos)
  }

  // Guardar grupos en Supabase
  const guardarGruposEnDB = async () => {
    if (!proyectoId) {
      alert('Este proyecto aún no está guardado en la base de datos. Guarda la planificación general primero.')
      return
    }
    if (gruposFormados.length === 0) {
      alert('No hay grupos formados para guardar.')
      return
    }

    setGuardandoDB(true)
    try {
      // Eliminar anteriores para evitar duplicados en re-guardados
      await supabase.from('proyectos_grupos').delete().eq('proyecto_id', proyectoId)

      const filasInsertar = gruposFormados.map(g => ({
        proyecto_id: proyectoId,
        nombre_grupo: g.nombre,
        jornada: jornadaFiltro || 'MATUTINA',
        grado_curso: cursoFiltro || 'General',
        integrantes: g.integrantes
      }))

      const { error } = await supabase.from('proyectos_grupos').insert(filasInsertar)
      if (error) throw error

      alert('¡Equipos guardados exitosamente en la base de datos!')
    } catch (err: any) {
      alert('Error al guardar grupos: ' + err.message)
    } finally {
      setGuardandoDB(false)
    }
  }

  const moverEstudianteAGrupo = (estudiante: Estudiante, grupoDestinoId: string) => {
    setGruposFormados(prev => {
      return prev.map(grupo => {
        const sinEstudiante = grupo.integrantes.filter(i => i.id !== estudiante.id)
        if (grupo.id === grupoDestinoId) {
          return { ...grupo, integrantes: [...sinEstudiante, estudiante] }
        }
        return { ...grupo, integrantes: sinEstudiante }
      })
    })
    setEstudianteSeleccionado(null)
  }

  const convertirImagenBase64 = async (url: string) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      return new Promise<string | null>((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.onerror = () => resolve(null)
        reader.readAsDataURL(blob)
      })
    } catch {
      return null
    }
  }

  // Exportar PDF con Logo y Nomenclatura Correcta
  const descargarPDFGrupos = async () => {
    if (gruposFormados.length === 0) {
      alert('No hay grupos formados para exportar.')
      return
    }

    const { jsPDF } = await import('jspdf')
    const autoTable = (await import('jspdf-autotable')).default
    const doc = new jsPDF('p', 'mm', 'a4')

    if (logoInstitucion) {
      const logoB64 = await convertirImagenBase64(logoInstitucion)
      if (logoB64) {
        try {
          doc.addImage(logoB64, 'PNG', 14, 10, 18, 18)
        } catch (e) {}
      }
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(30, 41, 59)
    doc.text(nombreInstitucion.toUpperCase(), 105, 14, { align: 'center', maxWidth: 120 })

    doc.setFontSize(10)
    doc.text('DISTRIBUCIÓN DE EQUIPOS DE TRABAJO COLABORATIVO', 105, 20, { align: 'center' })
    
    doc.setFontSize(8.5)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(75, 76, 153)
    const detalleJornada = jornadaFiltro ? `Jornada: ${jornadaFiltro.charAt(0) + jornadaFiltro.slice(1).toLowerCase()}` : 'Todas las Jornadas'
    doc.text(`Proyecto Interdisciplinar • ${detalleJornada} | Curso: ${cursoFiltro || 'General'} "${paraleloFiltro || 'Único'}"`, 105, 25, { align: 'center' })

    const bodyData: any[] = []
    gruposFormados.forEach((grupo) => {
      grupo.integrantes.forEach((est, idx) => {
        bodyData.push([
          idx === 0 ? grupo.nombre : '',
          String(idx + 1),
          `${est.apellidos} ${est.nombres}`,
          est.cedula || 'S/N',
          `${est.grado_curso} "${est.paralelo}" (${est.jornada || 'Matutina'})`
        ])
      })
    })

    autoTable(doc, {
      startY: 32,
      theme: 'grid',
      head: [['Equipo / Grupo', 'N°', 'Apellidos y Nombres del Estudiante', 'Cédula', 'Curso / Paralelo']],
      body: bodyData,
      headStyles: { fillColor: [75, 76, 153], fontSize: 8.5, halign: 'center' },
      styles: { fontSize: 8, cellPadding: 3, halign: 'left' },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 50 },
        1: { halign: 'center', cellWidth: 10 },
        3: { halign: 'center', cellWidth: 28 },
        4: { halign: 'center', cellWidth: 42 }
      }
    })

    const finalY = (doc as any).lastAutoTable.finalY + 20
    doc.setFontSize(8)
    doc.setTextColor(0, 0, 0)
    doc.line(35, finalY, 90, finalY)
    doc.text('Docente Tutor / Responsable', 62, finalY + 5, { align: 'center' })

    doc.line(120, finalY, 175, finalY)
    doc.text('Comisión Técnico Pedagógica', 147.5, finalY + 5, { align: 'center' })

    doc.save(`Grupos_Proyecto_${cursoFiltro || 'General'}_${paraleloFiltro || 'Unico'}.pdf`)
  }

  if (cargando) {
    return (
      <div className="flex h-[40vh] items-center justify-center bg-white rounded-3xl border border-slate-200">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Cargando lista de estudiantes...</p>
        </div>
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-rose-200 text-center space-y-3">
        <div className="text-rose-600 font-bold text-sm">⚠️ {errorMsg}</div>
        <button 
          onClick={cargarDatosInstitucionYEstudiantes}
          className="px-4 py-2 bg-indigo-600 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
        >
          Reintentar Carga
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/85 shadow-sm space-y-6 font-sans">
      
      {/* CABECERA CON LOGO */}
      <div className="border-b border-slate-100 pb-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          {logoInstitucion && (
            <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 p-1">
              <img src={logoInstitucion} alt="Logo" className="w-full h-full object-contain" />
            </div>
          )}
          <div>
            <span className="text-[10px] font-extrabold px-3 py-1 rounded-xl uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 inline-block mb-1">
              Metodología Activa • Trabajo Colaborativo DUA
            </span>
            <h2 className="text-lg font-extrabold text-slate-900">Conformación de Equipos para el Proyecto Interdisciplinar</h2>
            <p className="text-xs text-slate-500 font-medium mt-0.5">{nombreInstitucion} • Filtra por jornada y año de básica, genera la distribución y personaliza libremente.</p>
          </div>
        </div>

        {gruposFormados.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={guardarGruposEnDB}
              disabled={guardandoDB}
              className="px-4.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-2xl transition cursor-pointer shadow-xs flex items-center gap-2 disabled:opacity-50"
            >
              <span>💾</span> {guardandoDB ? 'Guardando...' : 'Guardar Equipos'}
            </button>
            <button
              onClick={descargarPDFGrupos}
              className="px-4.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-2xl transition cursor-pointer shadow-xs flex items-center gap-2"
            >
              <span>📥</span> Descargar PDF
            </button>
          </div>
        )}
      </div>

      {/* FILTROS DE SELECCIÓN */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-5 bg-slate-50 rounded-3xl border border-slate-200 text-xs">
        <div>
          <label className="block font-bold text-slate-700 uppercase mb-1.5">1. Jornada</label>
          <select
            value={jornadaFiltro}
            onChange={e => setJornadaFiltro(e.target.value)}
            className="w-full p-3 bg-white border border-slate-300 rounded-2xl font-bold outline-none focus:border-indigo-600"
          >
            <option value="">-- Todas las Jornadas --</option>
            {jornadasDisponibles.map(j => (
              <option key={j} value={j}>{j}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-700 uppercase mb-1.5">2. Grado / Curso</label>
          <select
            value={cursoFiltro}
            onChange={e => setCursoFiltro(e.target.value)}
            className="w-full p-3 bg-white border border-slate-300 rounded-2xl font-bold outline-none focus:border-indigo-600"
          >
            <option value="">-- Seleccionar Curso --</option>
            {cursosDisponibles.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-700 uppercase mb-1.5">3. Paralelo</label>
          <input
            type="text"
            placeholder="Ej: A, B..."
            value={paraleloFiltro}
            onChange={e => setParaleloFiltro(e.target.value.toUpperCase())}
            className="w-full p-3 bg-white border border-slate-300 rounded-2xl uppercase font-bold outline-none focus:border-indigo-600"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 uppercase mb-1.5">4. Integrantes por Grupo</label>
          <input
            type="number"
            min={2}
            max={8}
            value={tamanioGrupo}
            onChange={e => setTamanioGrupo(Number(e.target.value))}
            className="w-full p-3 bg-white border border-slate-300 rounded-2xl font-bold outline-none focus:border-indigo-600"
          />
        </div>
      </div>

      <div className="flex justify-between items-center bg-indigo-50/70 p-4 rounded-2xl border border-indigo-100 text-xs">
        <div>
          <strong className="text-indigo-950 font-bold">Estudiantes activos encontrados: </strong>
          <span className="font-extrabold text-indigo-700">{estudiantesFiltrados.length} alumno(s) listos para agrupar.</span>
        </div>
        <button
          onClick={generarGruposSugeridos}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-2xl transition cursor-pointer shadow-xs uppercase tracking-wider text-[11px]"
        >
          ✨ Generar Sugerencia de Grupos
        </button>
      </div>

      {/* VISUALIZACIÓN Y EDICIÓN MANUAL DE GRUPOS */}
      {gruposFormados.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              Equipos Conformados ({gruposFormados.length} grupos)
            </h3>
            <span className="text-[11px] text-slate-400 italic font-medium">
              * Haz clic en un estudiante para seleccionarlo y luego haz clic en "Mover aquí" en otro equipo para cambiar la recomendación.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {gruposFormados.map((grupo) => (
              <div key={grupo.id} className="bg-slate-50/80 p-5 rounded-3xl border border-slate-200 space-y-3.5 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center border-b border-slate-200 pb-2.5 mb-3">
                    <input
                      type="text"
                      value={grupo.nombre}
                      onChange={e => {
                        const nuevoNombre = e.target.value
                        setGruposFormados(prev => prev.map(g => g.id === grupo.id ? { ...g, nombre: nuevoNombre } : g))
                      }}
                      className="font-bold text-xs bg-transparent border-b border-dashed border-slate-400 outline-none text-slate-900 w-3/4"
                    />
                    <span className="text-[10px] font-extrabold bg-indigo-100 text-indigo-800 px-2.5 py-1 rounded-xl">
                      {grupo.integrantes.length} miem.
                    </span>
                  </div>

                  <ul className="space-y-2">
                    {grupo.integrantes.map(est => (
                      <li
                        key={est.id}
                        onClick={() => setEstudianteSeleccionado(est)}
                        className={`text-xs p-3 rounded-2xl border transition cursor-pointer flex justify-between items-center shadow-2xs ${
                          estudianteSeleccionado?.id === est.id
                            ? 'bg-amber-100 border-amber-400 text-amber-950 font-extrabold ring-2 ring-amber-300'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        <div>
                          <strong className="block font-bold text-slate-900">{est.apellidos} {est.nombres}</strong>
                          <span className="text-[10px] text-slate-500 font-medium">Jornada: {est.jornada || 'Matutina'}</span>
                        </div>
                        <span className="text-[10px] font-mono font-bold bg-slate-100 px-2 py-1 rounded-lg text-slate-600">{est.grado_curso} "{est.paralelo}"</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Si hay un estudiante seleccionado para mover, mostrar botón de destino */}
                {estudianteSeleccionado && (
                  <button
                    onClick={() => moverEstudianteAGrupo(estudianteSeleccionado, grupo.id)}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] rounded-2xl transition cursor-pointer shadow-xs uppercase tracking-wider mt-2"
                  >
                    Mover aquí a "{estudianteSeleccionado.apellidos}" ↙
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}