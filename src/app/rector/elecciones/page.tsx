'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

interface Candidato {
  id?: string
  cargo: string
  nombres_apellidos: string
  foto_url?: string
}

interface ModalInfo {
  abierto: boolean
  titulo: string
  mensaje: string
  tipo: 'alerta' | 'confirmar'
  onConfirmar?: () => void
  textoBotonConfirmar?: string
}

export default function EleccionesRectorPage() {
  const [cargando, setCargando] = useState(true)
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [institucionId, setInstitucionId] = useState('')
  const [nombreInstitucion, setNombreInstitucion] = useState('UNIDAD EDUCATIVA')
  const [logoInstitucion, setLogoInstitucion] = useState('')
  const [anioActivo, setAnioActivo] = useState('')
  const [eleccion, setEleccion] = useState<any>(null)
  const [listas, setListas] = useState<any[]>([])
  const [mesas, setMesas] = useState<any[]>([])
  const [resultados, setResultados] = useState<{ [opcion: string]: number }>({})
  const [totalPadron, setTotalPadron] = useState(0)
  const [totalVotantes, setTotalVotantes] = useState(0)

  // Modal Flotante Unificado
  const [modalAviso, setModalAviso] = useState<ModalInfo>({
    abierto: false,
    titulo: '',
    mensaje: '',
    tipo: 'alerta'
  })

  // Modales funcionales
  const [modalLista, setModalLista] = useState(false)
  const [nombreLista, setNombreLista] = useState('')
  const [numLista, setNumLista] = useState('')
  const [presidente, setPresidente] = useState('')
  const [colorHex, setColorHex] = useState('#4b4c99')

  const [listaSeleccionada, setListaSeleccionada] = useState<any>(null)
  const [candidatosLista, setCandidatosLista] = useState<Candidato[]>([])
  const [nuevoCargo, setNuevoCargo] = useState('Presidente/a')
  const [nuevoNombreCandidato, setNuevoNombreCandidato] = useState('')
  const [archivoFoto, setArchivoFoto] = useState<File | null>(null)

  const [modalMesa, setModalMesa] = useState(false)
  const [nombreMesa, setNombreMesa] = useState('Mesa 01 - Laboratorio')

  // Modal Padrón, Auditoría y Reportes por Aula (Jornada, Grado y Paralelo)
  const [modalCertificados, setModalCertificados] = useState(false)
  const [busquedaCertificado, setBusquedaCertificado] = useState('')
  const [cargandoPadronCertificados, setCargandoPadronCertificados] = useState(false)
  const [padronVotantes, setPadronVotantes] = useState<any[]>([])
  const [votosAuditoria, setVotosAuditoria] = useState<any[]>([])
  const [aulaReporteSeleccionada, setAulaReporteSeleccionada] = useState('')

  const mostrarAlerta = (titulo: string, mensaje: string) => {
    setModalAviso({
      abierto: true,
      titulo,
      mensaje,
      tipo: 'alerta'
    })
  }

  const mostrarConfirmacion = (titulo: string, mensaje: string, onConfirmar: () => void, textoBoton = 'Continuar') => {
    setModalAviso({
      abierto: true,
      titulo,
      mensaje,
      tipo: 'confirmar',
      onConfirmar,
      textoBotonConfirmar: textoBoton
    })
  }

  useEffect(() => {
    cargarContexto()
  }, [])

  const cargarContexto = async () => {
    try {
      setCargando(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: doc } = await supabase
        .from('docentes')
        .select('institucion_id, instituciones(nombre_institucion, logo_url, anio_lectivo_activo)')
        .eq('id', user.id)
        .maybeSingle()

      if (!doc) return
      const instId = doc.institucion_id
      const instData: any = doc.instituciones
      const anio = instData?.anio_lectivo_activo || '2026-2027'
      
      setInstitucionId(instId)
      setNombreInstitucion(instData?.nombre_institucion || 'UNIDAD EDUCATIVA')
      setLogoInstitucion(instData?.logo_url || '')
      setAnioActivo(anio)

      const { data: eleccionesExistentes } = await supabase
        .from('elecciones')
        .select('*')
        .eq('institucion_id', instId)
        .eq('anio_lectivo', anio)
        .order('created_at', { ascending: false })
        .limit(1)

      let elec = eleccionesExistentes && eleccionesExistentes.length > 0 ? eleccionesExistentes[0] : null

      if (!elec) {
        const { data: nuevaElec, error: errNueva } = await supabase
          .from('elecciones')
          .insert({
            institucion_id: instId,
            anio_lectivo: anio,
            titulo: `Elección de Consejo Estudiantil ${anio}`,
            estado: 'configuracion'
          })
          .select()
          .single()

        if (errNueva) throw errNueva
        elec = nuevaElec
      }

      setEleccion(elec)
      if (elec) {
        await cargarDatosEleccion(elec.id)
      }
    } catch (err: any) {
      console.error('Error al inicializar módulo de elecciones:', err)
      mostrarAlerta('Error de Inicialización', err.message || 'No se pudo cargar la elección.')
    } finally {
      setCargando(false)
    }
  }

  const cargarDatosEleccion = async (eleccionId: string) => {
    try {
      const { data: lis } = await supabase
        .from('elecciones_listas')
        .select('*, elecciones_candidatos(*)')
        .eq('eleccion_id', eleccionId)
        .order('numero_lista', { ascending: true })
      setListas(lis || [])

      const { data: mes } = await supabase
        .from('elecciones_mesas')
        .select('*')
        .eq('eleccion_id', eleccionId)
        .order('created_at', { ascending: true })
      setMesas(mes || [])

      const { count: cPadron } = await supabase
        .from('elecciones_padron')
        .select('id', { count: 'exact', head: true })
        .eq('eleccion_id', eleccionId)

      const { count: cVotos } = await supabase
        .from('elecciones_padron')
        .select('id', { count: 'exact', head: true })
        .eq('eleccion_id', eleccionId)
        .eq('ya_voto', true)

      setTotalPadron(cPadron || 0)
      setTotalVotantes(cVotos || 0)

      const { data: votos } = await supabase
        .from('elecciones_votos')
        .select('*')
        .eq('eleccion_id', eleccionId)

      setVotosAuditoria(votos || [])

      const mapa: { [key: string]: number } = { BLANCO: 0, NULO: 0 }
      ;(lis || []).forEach((l: any) => { mapa[l.id] = 0 })
      ;(votos || []).forEach((v: any) => {
        mapa[v.opcion_voto] = (mapa[v.opcion_voto] || 0) + 1
      })
      setResultados(mapa)
    } catch (e: any) {
      console.error('Error cargando datos de la elección:', e)
    }
  }

  // Sincronizar padrón mediante paginación por lotes para superar los 1000 estudiantes
  const sincronizarPadron = async () => {
    mostrarConfirmacion(
      'Sincronizar Padrón Electoral',
      '¿Deseas poblar el padrón con todos los estudiantes activos del año lectivo (excluyendo a los retirados)? Los que ya estén inscritos conservarán su estado.',
      async () => {
        setModalAviso(prev => ({ ...prev, abierto: false }))
        try {
          setCargando(true)
          
          let todosLosEsts: any[] = []
          let pageSize = 1000
          let page = 0
          let continuar = true

          while (continuar) {
            const { data: ests, error: errEsts } = await supabase
              .from('estudiantes')
              .select('id')
              .eq('institucion_id', institucionId)
              .eq('estado', 'activo')
              .eq('anio_lectivo', anioActivo)
              .range(page * pageSize, (page + 1) * pageSize - 1)

            if (errEsts || !ests || ests.length === 0) {
              continuar = false
            } else {
              todosLosEsts = [...todosLosEsts, ...ests]
              if (ests.length < pageSize) {
                continuar = false
              } else {
                page++
              }
            }
          }

          if (todosLosEsts.length === 0) {
            mostrarAlerta('Sin Estudiantes', 'No se encontraron estudiantes matriculados en estado activo para este periodo.')
            return
          }

          const rows = todosLosEsts.map(e => ({
            eleccion_id: eleccion.id,
            estudiante_id: e.id,
            ya_voto: false
          }))

          for (let i = 0; i < rows.length; i += 1000) {
            const lote = rows.slice(i, i + 1000)
            const { error } = await supabase
              .from('elecciones_padron')
              .upsert(lote, { onConflict: 'eleccion_id, estudiante_id' })
            if (error) throw error
          }

          await cargarDatosEleccion(eleccion.id)
          mostrarAlerta('Padrón Actualizado', `Se han sincronizado ${rows.length} estudiantes activos correctamente al padrón electoral (omitiendo retirados).`)
        } catch (e: any) {
          mostrarAlerta('Error de Sincronización', e.message)
        } finally {
          setCargando(false)
        }
      }
    )
  }

  const guardarLista = async () => {
    if (!nombreLista.trim() || !numLista.trim()) {
      mostrarAlerta('Campos Requeridos', 'Por favor llena el número y el nombre de la lista.')
      return
    }

    try {
      const { data: listaInsertada, error } = await supabase
        .from('elecciones_listas')
        .insert({
          eleccion_id: eleccion.id,
          numero_lista: numLista.trim(),
          nombre_lista: nombreLista.trim(),
          candidato_presidente: presidente.trim(),
          color_hex: colorHex
        })
        .select()
        .single()

      if (error) throw error

      if (presidente.trim() && listaInsertada) {
        await supabase.from('elecciones_candidatos').insert({
          lista_id: listaInsertada.id,
          cargo: 'Presidente/a',
          nombres_apellidos: presidente.trim(),
          orden: 1
        })
      }

      setModalLista(false)
      setNombreLista('')
      setNumLista('')
      setPresidente('')
      await cargarDatosEleccion(eleccion.id)
      mostrarAlerta('Lista Registrada', 'La lista candidata ha sido inscrita satisfactoriamente.')
    } catch (e: any) {
      mostrarAlerta('Error al Registrar', e.message)
    }
  }

  const abrirGestionCandidatos = async (lista: any) => {
    setListaSeleccionada(lista)
    const { data } = await supabase
      .from('elecciones_candidatos')
      .select('*')
      .eq('lista_id', lista.id)
      .order('orden', { ascending: true })

    setCandidatosLista(data || [])
    setNuevoCargo('Presidente/a')
    setNuevoNombreCandidato('')
    setArchivoFoto(null)
  }

  const agregarCandidato = async () => {
    if (!nuevoNombreCandidato.trim() || !listaSeleccionada) return
    setSubiendoFoto(true)
    try {
      let fotoUrlFinal = ''

      if (archivoFoto) {
        const fileExt = archivoFoto.name.split('.').pop()
        const fileName = `candidato_${listaSeleccionada.id}_${Date.now()}.${fileExt}`
        const filePath = `${fileName}`

        const { error: uploadError } = await supabase.storage
          .from('elecciones')
          .upload(filePath, archivoFoto, { upsert: true })

        if (uploadError) throw uploadError

        const { data: urlData } = supabase.storage
          .from('elecciones')
          .getPublicUrl(filePath)

        fotoUrlFinal = urlData.publicUrl
      }

      const { data: nuevo, error } = await supabase
        .from('elecciones_candidatos')
        .insert({
          lista_id: listaSeleccionada.id,
          cargo: nuevoCargo,
          nombres_apellidos: nuevoNombreCandidato.trim(),
          foto_url: fotoUrlFinal,
          orden: candidatosLista.length + 1
        })
        .select()
        .single()

      if (error) throw error

      setCandidatosLista(prev => [...prev, nuevo])
      setNuevoNombreCandidato('')
      setArchivoFoto(null)
      await cargarDatosEleccion(eleccion.id)
    } catch (err: any) {
      mostrarAlerta('Error al Subir', err.message)
    } finally {
      setSubiendoFoto(false)
    }
  }

  const eliminarCandidato = (id: string) => {
    mostrarConfirmacion(
      'Retirar Candidato',
      '¿Estás seguro de que deseas eliminar este integrante de la lista electoral?',
      async () => {
        setModalAviso(prev => ({ ...prev, abierto: false }))
        try {
          const { error } = await supabase.from('elecciones_candidatos').delete().eq('id', id)
          if (error) throw error
          setCandidatosLista(prev => prev.filter(c => c.id !== id))
          await cargarDatosEleccion(eleccion.id)
        } catch (err: any) {
          mostrarAlerta('Error al Eliminar', err.message)
        }
      }
    )
  }

  const crearMesa = async () => {
    if (!nombreMesa.trim()) return
    const idGenerado = `MESA-${mesas.length + 1}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`
    try {
      const { error } = await supabase.from('elecciones_mesas').insert({
        eleccion_id: eleccion.id,
        nombre_mesa: nombreMesa.trim(),
        identificador_maquina: idGenerado
      })
      if (error) throw error
      setModalMesa(false)
      await cargarDatosEleccion(eleccion.id)
      mostrarAlerta('Máquina Habilitada', `Se generó el identificador ${idGenerado} con éxito.`)
    } catch (e: any) {
      mostrarAlerta('Error al Crear Máquina', e.message)
    }
  }

  const cambiarEstadoEleccion = (nuevoEstado: string) => {
    const accion = nuevoEstado === 'activa' ? 'iniciar la votación oficial' : 'cerrar definitivamente el sufragio'
    mostrarConfirmacion(
      'Cambio de Estado Electoral',
      `¿Deseas ${accion}? Las cabinas de sufragio se adaptarán inmediatamente.`,
      async () => {
        setModalAviso(prev => ({ ...prev, abierto: false }))
        try {
          const { error } = await supabase
            .from('elecciones')
            .update({ estado: nuevoEstado })
            .eq('id', eleccion.id)

          if (error) throw error
          setEleccion({ ...eleccion, estado: nuevoEstado })
        } catch (e: any) {
          mostrarAlerta('Error de Cambio de Estado', e.message)
        }
      }
    )
  }

  const imprimirActaResultados = async () => {
    const { jsPDF } = await import('jspdf')
    const autoTable = (await import('jspdf-autotable')).default
    const doc = new jsPDF('p', 'mm', 'a4')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.text('ACTA OFICIAL DE ESCRUTINIO ELECTORAL', 105, 16, { align: 'center' })
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(`${eleccion?.titulo || 'Elección Consejo Estudiantil'} • Periodo: ${anioActivo}`, 105, 22, { align: 'center' })

    const totalEmitidos = Object.values(resultados).reduce((a, b) => a + b, 0)
    const filas = listas.map(l => {
      const votos = resultados[l.id] || 0
      const porc = totalEmitidos > 0 ? ((votos / totalEmitidos) * 100).toFixed(2) : '0.00'
      return [l.numero_lista, l.nombre_lista, l.candidato_presidente, String(votos), `${porc}%`]
    })

    filas.push(['-', 'VOTOS BLANCOS', 'N/A', String(resultados['BLANCO'] || 0), totalEmitidos > 0 ? (((resultados['BLANCO'] || 0) / totalEmitidos) * 100).toFixed(2) + '%' : '0.00%'])
    filas.push(['-', 'VOTOS NULOS', 'N/A', String(resultados['NULO'] || 0), totalEmitidos > 0 ? (((resultados['NULO'] || 0) / totalEmitidos) * 100).toFixed(2) + '%' : '0.00%'])

    autoTable(doc, {
      startY: 28,
      theme: 'grid',
      head: [['Lista', 'Nombre de la Lista', 'Candidato Presidencial', 'Votos Obtenidos', 'Porcentaje']],
      body: filas,
      headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
      styles: { fontSize: 8, cellPadding: 3, halign: 'center' },
      columnStyles: { 1: { halign: 'left' }, 2: { halign: 'left' } }
    })

    const finalY = (doc as any).lastAutoTable.finalY + 16
    const ausentismo = totalPadron - totalVotantes
    doc.setFontSize(8)
    doc.text(`Total Padrón Electoral: ${totalPadron} alumnos`, 14, finalY)
    doc.text(`Total Sufragantes que acudieron: ${totalVotantes} (${totalPadron > 0 ? ((totalVotantes / totalPadron) * 100).toFixed(2) : 0}%)`, 14, finalY + 5)
    doc.text(`Ausentismo: ${ausentismo >= 0 ? ausentismo : 0}`, 14, finalY + 10)

    doc.line(30, finalY + 30, 80, finalY + 30)
    doc.text('Rector(a) / Presidente Tribunal', 55, finalY + 34, { align: 'center' })

    doc.line(130, finalY + 30, 180, finalY + 30)
    doc.text('Secretario(a) del Tribunal', 155, finalY + 34, { align: 'center' })

    doc.save(`Acta_Final_Escrutinio_${anioActivo}.pdf`)
  }

  // DESCARGAR ACTA DE RESULTADOS POR JORNADA
  const imprimirActaPorJornada = async (jornadaNombre: string) => {
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default
      const doc = new jsPDF('p', 'mm', 'a4')

      const votosJornadaIds = new Set<string>()
      padronVotantes.forEach(item => {
        const est = item.estudiantes
        const estJornada = (est?.jornada || 'MATUTINA').toUpperCase()
        if (item.ya_voto && item.codigo_papeleta && estJornada === jornadaNombre.toUpperCase()) {
          votosJornadaIds.add(item.codigo_papeleta)
        }
      })

      const votosEstaJornada = votosAuditoria.filter(v => votosJornadaIds.has(v.codigo_papeleta))
      const totalVotosJornada = votosEstaJornada.length

      const resultadosJornada: { [key: string]: number } = { BLANCO: 0, NULO: 0 }
      listas.forEach(l => { resultadosJornada[l.id] = 0 })
      
      votosEstaJornada.forEach(v => {
        if (resultadosJornada[v.opcion_voto] !== undefined) {
          resultadosJornada[v.opcion_voto]++
        } else {
          resultadosJornada[v.opcion_voto] = 1
        }
      })

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(13)
      doc.text(`ACTA DE ESCRUTINIO PARCIAL - JORNADA ${jornadaNombre.toUpperCase()}`, 105, 16, { align: 'center' })
      doc.setFontSize(9)
      doc.setFont('helvetica', 'normal')
      doc.text(`${eleccion?.titulo || 'Elección Consejo Estudiantil'} • Periodo: ${anioActivo}`, 105, 22, { align: 'center' })

      const filas = listas.map(l => {
        const votos = resultadosJornada[l.id] || 0
        const porc = totalVotosJornada > 0 ? ((votos / totalVotosJornada) * 100).toFixed(2) : '0.00'
        return [l.numero_lista, l.nombre_lista, l.candidato_presidente, String(votos), `${porc}%`]
      })

      filas.push(['-', 'VOTOS BLANCOS', 'N/A', String(resultadosJornada['BLANCO'] || 0), totalVotosJornada > 0 ? (((resultadosJornada['BLANCO'] || 0) / totalVotosJornada) * 100).toFixed(2) + '%' : '0.00%'])
      filas.push(['-', 'VOTOS NULOS', 'N/A', String(resultadosJornada['NULO'] || 0), totalVotosJornada > 0 ? (((resultadosJornada['NULO'] || 0) / totalVotosJornada) * 100).toFixed(2) + '%' : '0.00%'])

      autoTable(doc, {
        startY: 28,
        theme: 'grid',
        head: [['Lista', 'Nombre de la Lista', 'Candidato Presidencial', 'Votos Obtenidos', 'Porcentaje']],
        body: filas,
        headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
        styles: { fontSize: 8, cellPadding: 3, halign: 'center' },
        columnStyles: { 1: { halign: 'left' }, 2: { halign: 'left' } }
      })

      const finalY = (doc as any).lastAutoTable.finalY + 16
      doc.setFontSize(8)
      doc.text(`Total Sufragantes en Jornada ${jornadaNombre}: ${totalVotosJornada} alumnos`, 14, finalY)

      doc.line(30, finalY + 30, 80, finalY + 30)
      doc.text('Delegado(a) de Mesa / Jornada', 55, finalY + 34, { align: 'center' })

      doc.line(130, finalY + 30, 180, finalY + 30)
      doc.text('Tribunal Electoral', 155, finalY + 34, { align: 'center' })

      doc.save(`Acta_Resultados_Jornada_${jornadaNombre}_${anioActivo}.pdf`)
    } catch (e: any) {
      mostrarAlerta('Error al Generar Acta', e.message)
    }
  }

  // DESCARGAR ACTA DE ESCRUTINIO POR AULA (INCLUYE LISTAS, BLANCOS Y NULOS POR JORNADA, GRADO Y PARALELO)
  const descargarActaAulaPDF = async (combinacion: string) => {
    try {
      if (!combinacion.includes('|')) return
      const [jornadaSel, gradoCurso, paralelo] = combinacion.split('|')

      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default
      const doc = new jsPDF('p', 'mm', 'a4')

      // Filtrar votos válidos y emitidos en esta aula específica (Jornada + Grado + Paralelo)
      const votosAula = padronVotantes.filter(item => {
        const est = item.estudiantes
        if (!est) return false
        const estJornada = (est.jornada || 'MATUTINA').trim().toUpperCase()
        const coincideJornada = estJornada === jornadaSel.trim().toUpperCase()
        const coincideGrado = (est.grado_curso || '').trim().toUpperCase() === gradoCurso.trim().toUpperCase()
        const coincideParalelo = (est.paralelo || 'A').trim().toUpperCase() === paralelo.trim().toUpperCase()
        return coincideJornada && coincideGrado && coincideParalelo && item.ya_voto && item.codigo_papeleta
      })

      // Contabilizar votos por cada lista, blancos y nulos en esta aula
      const conteoAula: { [key: string]: number } = { BLANCO: 0, NULO: 0 }
      listas.forEach(l => { conteoAula[l.id] = 0 })

      votosAula.forEach(item => {
        const votoUrna = votosAuditoria.find(v => v.codigo_papeleta === item.codigo_papeleta)
        if (votoUrna && conteoAula[votoUrna.opcion_voto] !== undefined) {
          conteoAula[votoUrna.opcion_voto]++
        }
      })

      const totalVotosAula = Object.values(conteoAula).reduce((a, b) => a + b, 0)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(13)
      doc.text(`ACTA DE ESCRUTINIO - ${jornadaSel.toUpperCase()} | ${gradoCurso.toUpperCase()} "${paralelo.toUpperCase()}"`, 105, 16, { align: 'center' })
      doc.setFontSize(9)
      doc.setFont('helvetica', 'normal')
      doc.text(`${nombreInstitucion} • Periodo: ${anioActivo}`, 105, 22, { align: 'center' })

      const filas = listas.map(l => {
        const votosLista = conteoAula[l.id] || 0
        const porcLista = totalVotosAula > 0 ? ((votosLista / totalVotosAula) * 100).toFixed(2) : '0.00'
        return [l.numero_lista, l.nombre_lista, l.candidato_presidente, String(votosLista), `${porcLista}%`]
      })

      // Agregar Votos Blancos
      const votosBlanco = conteoAula['BLANCO'] || 0
      const porcBlanco = totalVotosAula > 0 ? ((votosBlanco / totalVotosAula) * 100).toFixed(2) : '0.00'
      filas.push(['-', 'VOTOS BLANCOS', 'N/A', String(votosBlanco), `${porcBlanco}%`])

      // Agregar Votos Nulos
      const votosNulo = conteoAula['NULO'] || 0
      const porcNulo = totalVotosAula > 0 ? ((votosNulo / totalVotosAula) * 100).toFixed(2) : '0.00'
      filas.push(['-', 'VOTOS NULOS', 'N/A', String(votosNulo), `${porcNulo}%`])

      autoTable(doc, {
        startY: 28,
        theme: 'grid',
        head: [['Lista', 'Nombre de la Lista', 'Candidato Presidencial', 'Votos Obtenidos', 'Porcentaje']],
        body: filas,
        headStyles: { fillColor: [75, 76, 153], fontSize: 8, halign: 'center' },
        styles: { fontSize: 8, cellPadding: 3, halign: 'center' },
        columnStyles: { 1: { halign: 'left' }, 2: { halign: 'left' } }
      })

      const finalY = (doc as any).lastAutoTable.finalY + 16
      doc.setFontSize(8)
      doc.setFont('helvetica', 'bold')
      doc.text(`Total de Sufragantes en esta Aula: ${totalVotosAula} (Incluye Listas, Blancos y Nulos)`, 14, finalY)

      doc.line(30, finalY + 30, 80, finalY + 30)
      doc.text('Delegado(a) de Mesa / Aula', 55, finalY + 34, { align: 'center' })

      doc.line(130, finalY + 30, 180, finalY + 30)
      doc.text('Tribunal Electoral', 155, finalY + 34, { align: 'center' })

      doc.save(`Acta_Escrutinio_${jornadaSel}_${gradoCurso.replace(/\s+/g, '_')}_Paralelo_${paralelo}_${anioActivo}.pdf`)
    } catch (e: any) {
      mostrarAlerta('Error de Generación', e.message)
    }
  }

  // DESCARGAR TALONARIO COMPLETO (VOTOS 1 A 1) FILTRADO POR JORNADA EN UN SOLO PDF
  const imprimirTalonarioPorJornada = async (jornadaNombre: string) => {
    try {
      const tokensJornada = new Set<string>()
      padronVotantes.forEach(item => {
        const est = item.estudiantes
        const estJornada = (est?.jornada || 'MATUTINA').toUpperCase()
        if (item.ya_voto && item.codigo_papeleta && estJornada === jornadaNombre.toUpperCase()) {
          tokensJornada.add(item.codigo_papeleta)
        }
      })

      const votosEstaJornada = votosAuditoria.filter(v => tokensJornada.has(v.codigo_papeleta))

      if (votosEstaJornada.length === 0) {
        mostrarAlerta('Sin Votos', `No se encontraron votos registrados para la jornada ${jornadaNombre}.`)
        return
      }

      const { jsPDF } = await import('jspdf')
      const doc = new jsPDF('p', 'mm', 'a4')

      let logoB64: string | null = null
      if (logoInstitucion) {
        logoB64 = await convertirImagenBase64(logoInstitucion)
      }

      const fotosCandidatosMap = await prepararMapaImagenesCandidatos()

      votosEstaJornada.forEach((voto, idx) => {
        if (idx > 0) doc.addPage()
        const codigoPapeleta = voto.codigo_papeleta || `PAP-${jornadaNombre}-${idx + 1}`
        renderizarPapeletaPagina(doc, voto, codigoPapeleta, logoB64, fotosCandidatosMap, idx + 1, votosEstaJornada.length)
      })

      doc.save(`Talonario_Papeletas_Jornada_${jornadaNombre}_${anioActivo}.pdf`)
    } catch (e: any) {
      mostrarAlerta('Error de Generación', 'No se pudo generar el talonario: ' + e.message)
    }
  }

  // Consulta del Padrón y Auditoría con Paginación por lotes para superar 1000 estudiantes
  const abrirModalCertificados = async () => {
    setModalCertificados(true)
    if (!eleccion) return
    setCargandoPadronCertificados(true)

    try {
      let todosLosPadrons: any[] = []
      let pageSize = 1000
      let page = 0
      let continuar = true

      while (continuar) {
        const { data, error } = await supabase
          .from('elecciones_padron')
          .select(`
            id,
            ya_voto,
            fecha_voto,
            codigo_certificado,
            codigo_papeleta,
            mesa_id,
            estudiantes (
              id,
              apellidos,
              nombres,
              cedula,
              grado_curso,
              paralelo,
              jornada
            ),
            elecciones_mesas (
              nombre_mesa
            )
          `)
          .eq('eleccion_id', eleccion.id)
          .range(page * pageSize, (page + 1) * pageSize - 1)
          .order('ya_voto', { ascending: false })

        if (error || !data || data.length === 0) {
          continuar = false
        } else {
          todosLosPadrons = [...todosLosPadrons, ...data]
          if (data.length < pageSize) {
            continuar = false
          } else {
            page++
          }
        }
      }

      setPadronVotantes(todosLosPadrons)
    } catch (err: any) {
      mostrarAlerta('Error de Carga', err.message)
    } finally {
      setCargandoPadronCertificados(false)
    }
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

  const reimprimirCertificadoIndividual = async (registro: any) => {
    const est = registro.estudiantes
    const mesa = registro.elecciones_mesas?.nombre_mesa || 'Mesa Electoral'
    const fechaStr = registro.fecha_voto 
      ? new Date(registro.fecha_voto).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })
      : new Date().toLocaleDateString('es-EC')
    const codigo = registro.codigo_certificado || `CERT-${Math.random().toString(36).substring(2, 7).toUpperCase()}`

    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({
      orientation: 'l',
      unit: 'mm',
      format: [75, 50]
    })

    doc.setDrawColor(75, 76, 153)
    doc.setLineWidth(0.4)
    doc.rect(2, 2, 71, 46)

    if (logoInstitucion) {
      const logoB64 = await convertirImagenBase64(logoInstitucion)
      if (logoB64) {
        doc.addImage(logoB64, 'PNG', 3.5, 3.5, 7.5, 7.5)
      }
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.5)
    doc.setTextColor(30, 41, 59)
    doc.text(nombreInstitucion.toUpperCase(), 40, 5.5, { align: 'center', maxWidth: 55 })

    doc.setFontSize(4.5)
    doc.setTextColor(75, 76, 153)
    doc.text('TRIBUNAL ELECTORAL ESTUDIANTIL', 40, 8.5, { align: 'center' })

    doc.setFontSize(6)
    doc.setTextColor(0, 0, 0)
    doc.text('CERTIFICADO DE VOTACIÓN (DUPLICADO)', 40, 12, { align: 'center' })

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
    doc.text(`${est.apellidos} ${est.nombres}`, 18, 16.5, { maxWidth: 52 })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(4.2)
    doc.setTextColor(71, 85, 105)
    doc.text('C.I. / Matrícula:', 4, 20.5)
    doc.text('Curso / Paralelo:', 4, 24)
    doc.text('Terminal / Mesa:', 4, 27.5)
    doc.text('Fecha / Emisión:', 4, 31)

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    doc.text(est.cedula || 'S/N', 22, 20.5)
    doc.text(`${est.grado_curso} "${est.paralelo}"`, 22, 24)
    doc.text(mesa, 22, 27.5)
    doc.text(fechaStr, 22, 31)

    doc.line(10, 39, 36, 39)
    doc.setFontSize(3.8)
    doc.setFont('helvetica', 'normal')
    doc.text('Presidente(a) de Mesa', 23, 41.5, { align: 'center' })

    doc.line(42, 39, 68, 39)
    doc.text('Rectorado / Tribunal', 55, 41.5, { align: 'center' })

    doc.setFont('courier', 'bold')
    doc.setFontSize(4.2)
    doc.setTextColor(75, 76, 153)
    doc.text(`VALIDACIÓN: ${codigo}`, 37.5, 45.5, { align: 'center' })

    doc.save(`Certificado_${est.apellidos.replace(/\s+/g, '_')}_${est.nombres.replace(/\s+/g, '_')}.pdf`)
  }

  const hexToRgb = (hex: string): [number, number, number] => {
    const limpia = hex.replace('#', '')
    if (limpia.length === 6) {
      return [
        parseInt(limpia.substring(0, 2), 16),
        parseInt(limpia.substring(2, 4), 16),
        parseInt(limpia.substring(4, 6), 16)
      ]
    }
    return [75, 76, 153]
  }

  const prepararMapaImagenesCandidatos = async () => {
    const mapa: { [id: string]: string } = {}
    for (const l of listas) {
      for (const cand of (l.elecciones_candidatos || [])) {
        if (cand.foto_url) {
          const b64 = await convertirImagenBase64(cand.foto_url)
          if (b64) mapa[cand.id] = b64
        }
      }
    }
    return mapa
  }

  const renderizarPapeletaPagina = (
    doc: any,
    votoEnUrna: any,
    codigoPapeleta: string,
    logoB64: string | null,
    fotosCandidatosMap: { [id: string]: string },
    pageIndex: number,
    totalPapeletas: number
  ) => {
    doc.setDrawColor(75, 76, 153)
    doc.setLineWidth(0.6)
    doc.rect(10, 10, 190, 277)

    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.3)
    doc.rect(14, 13, 182, 23)

    if (logoB64) {
      try {
        doc.addImage(logoB64, 'PNG', 16, 14.5, 20, 20)
      } catch (e) {}
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.setTextColor(30, 41, 59)
    doc.text(nombreInstitucion.toUpperCase(), 105, 19, { align: 'center', maxWidth: 130 })

    doc.setFontSize(8)
    doc.setTextColor(75, 76, 153)
    doc.text('TRIBUNAL ELECTORAL ESTUDIANTIL • CONSEJO ESTUDIANTIL', 105, 24, { align: 'center' })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(15, 23, 42)
    doc.text(`PAPELETA ELECTORAL OFICIAL DE SUFRAGIO (${anioActivo})`, 105, 30, { align: 'center' })

    doc.setFillColor(241, 245, 249)
    doc.rect(14, 38, 182, 10, 'F')
    doc.setFont('courier', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(75, 76, 153)
    doc.text(`IDENTIFICADOR ÚNICO DE URNA: ${codigoPapeleta}`, 105, 43, { align: 'center' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(100, 116, 139)
    doc.text(`* Papeleta anónima para auditoría y reconteo. Papeleta ${pageIndex} de ${totalPapeletas}.`, 105, 46.5, { align: 'center' })

    let yPos = 52

    listas.forEach((lista) => {
      const candidatos = lista.elecciones_candidatos || []
      const esVotoPorEstaLista = votoEnUrna.opcion_voto === lista.id
      const [r, g, b] = hexToRgb(lista.color_hex || '#4b4c99')

      const altoFilaCandidatos = candidatos.length > 0 ? 35 : 12
      const altoTotalTarjeta = 11 + altoFilaCandidatos
      const anchoTarjeta = 182

      doc.setDrawColor(203, 213, 225)
      doc.setLineWidth(0.3)
      doc.rect(14, yPos, anchoTarjeta, altoTotalTarjeta)

      doc.setFillColor(r, g, b)
      doc.rect(14, yPos, anchoTarjeta, 9, 'F')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(255, 255, 255)
      doc.text(`${lista.numero_lista} • ${lista.nombre_lista.toUpperCase()}`, 18, yPos + 6.2)

      doc.setDrawColor(255, 255, 255)
      doc.setLineWidth(0.6)
      doc.rect(179, yPos + 1.2, 14, 6.6)

      if (esVotoPorEstaLista) {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)
        doc.setTextColor(255, 255, 255)
        doc.text('X', 186, yPos + 6.3, { align: 'center' })
      }

      if (candidatos.length > 0) {
        const candMostrados = candidatos.slice(0, 6)
        const espacioPorCand = anchoTarjeta / candMostrados.length

        candMostrados.forEach((cand: any, idxCand: number) => {
          const xCand = 14 + (idxCand * espacioPorCand) + (espacioPorCand / 2)
          const yFoto = yPos + 11

          const fotoB64 = fotosCandidatosMap[cand.id]
          if (fotoB64) {
            try {
              doc.addImage(fotoB64, 'JPEG', xCand - 7.5, yFoto, 15, 17)
            } catch {
              doc.setFillColor(226, 232, 240)
              doc.rect(xCand - 7.5, yFoto, 15, 17, 'F')
            }
          } else {
            doc.setFillColor(226, 232, 240)
            doc.rect(xCand - 7.5, yFoto, 15, 17, 'F')
            doc.setFont('helvetica', 'bold')
            doc.setFontSize(6)
            doc.setTextColor(100, 116, 139)
            doc.text(cand.nombres_apellidos.substring(0, 2).toUpperCase(), xCand, yFoto + 9.5, { align: 'center' })
          }

          doc.setDrawColor(203, 213, 225)
          doc.setLineWidth(0.2)
          doc.rect(xCand - 7.5, yFoto, 15, 17)

          doc.setFont('helvetica', 'bold')
          doc.setFontSize(5.5)
          doc.setTextColor(75, 76, 153)
          doc.text(cand.cargo.toUpperCase(), xCand, yFoto + 21, { align: 'center', maxWidth: espacioPorCand - 2 })

          doc.setFont('helvetica', 'normal')
          doc.setFontSize(5.5)
          doc.setTextColor(15, 23, 42)
          doc.text(cand.nombres_apellidos, xCand, yFoto + 24.5, { align: 'center', maxWidth: espacioPorCand - 2 })
        })
      }

      yPos += altoTotalTarjeta + 4
    })

    const esBlanco = votoEnUrna.opcion_voto === 'BLANCO'
    const esNulo = votoEnUrna.opcion_voto === 'NULO'
    const anchoMitad = 89

    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.3)
    doc.rect(14, yPos, anchoMitad, 16)
    doc.setFillColor(248, 250, 252)
    doc.rect(14, yPos, anchoMitad, 16, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(71, 85, 105)
    doc.text('VOTO EN BLANCO', 18, yPos + 7)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(148, 163, 184)
    doc.text('Opción democrática sin preferencia', 18, yPos + 12)

    doc.setDrawColor(148, 163, 184)
    doc.setLineWidth(0.5)
    doc.rect(14 + anchoMitad - 14, yPos + 3.5, 9, 9)
    if (esBlanco) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(11)
      doc.setTextColor(75, 76, 153)
      doc.text('X', 14 + anchoMitad - 9.5, yPos + 10.5, { align: 'center' })
    }

    const xNulo = 14 + anchoMitad + 4
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.3)
    doc.rect(xNulo, yPos, anchoMitad, 16)
    doc.setFillColor(248, 250, 252)
    doc.rect(xNulo, yPos, anchoMitad, 16, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(225, 29, 72)
    doc.text('VOTO NULO', xNulo + 4, yPos + 7)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(148, 163, 184)
    doc.text('Anulación voluntaria del sufragio', xNulo + 4, yPos + 12)

    doc.setDrawColor(225, 29, 72)
    doc.setLineWidth(0.5)
    doc.rect(xNulo + anchoMitad - 14, yPos + 3.5, 9, 9)
    if (esNulo) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(11)
      doc.setTextColor(225, 29, 72)
      doc.text('X', xNulo + anchoMitad - 9.5, yPos + 10.5, { align: 'center' })
    }

    doc.setDrawColor(148, 163, 184)
    doc.setLineWidth(0.3)
    doc.line(30, 273, 85, 273)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(30, 41, 59)
    doc.text('DELEGADO / TRIBUNAL ELECTORAL', 57.5, 277, { align: 'center' })

    doc.line(125, 273, 180, 273)
    doc.text('SECRETARIO(A) DE AUDITORÍA', 152.5, 277, { align: 'center' })
  }

  const imprimirPapeletaAuditada = async (codigoPapeleta: string) => {
    if (!codigoPapeleta) {
      mostrarAlerta('Sin Papeleta', 'Este registro no cuenta con un código de papeleta asignado.')
      return
    }

    const votoEnUrna = votosAuditoria.find(v => v.codigo_papeleta === codigoPapeleta)
    if (!votoEnUrna) {
      mostrarAlerta('No encontrado', 'No se localizó el voto correspondiente en la urna digital.')
      return
    }

    try {
      const { jsPDF } = await import('jspdf')
      const doc = new jsPDF('p', 'mm', 'a4')

      let logoB64: string | null = null
      if (logoInstitucion) {
        logoB64 = await convertirImagenBase64(logoInstitucion)
      }

      const fotosCandidatosMap = await prepararMapaImagenesCandidatos()
      renderizarPapeletaPagina(doc, votoEnUrna, codigoPapeleta, logoB64, fotosCandidatosMap, 1, 1)
      doc.save(`Papeleta_Auditada_${codigoPapeleta}.pdf`)
    } catch (e: any) {
      mostrarAlerta('Error de Generación', 'Ocurrió un error al crear el PDF: ' + e.message)
    }
  }

  const imprimirTodasLasPapeletasReconteo = async () => {
    if (votosAuditoria.length === 0) {
      mostrarAlerta('Sin Votos', 'Aún no se han depositado votos en la urna electrónica.')
      return
    }

    try {
      const { jsPDF } = await import('jspdf')
      const doc = new jsPDF('p', 'mm', 'a4')

      let logoB64: string | null = null
      if (logoInstitucion) {
        logoB64 = await convertirImagenBase64(logoInstitucion)
      }

      const fotosCandidatosMap = await prepararMapaImagenesCandidatos()

      votosAuditoria.forEach((voto, idx) => {
        if (idx > 0) doc.addPage()
        const codigoPapeleta = voto.codigo_papeleta || `PAP-LOTE-${idx + 1}`
        renderizarPapeletaPagina(doc, voto, codigoPapeleta, logoB64, fotosCandidatosMap, idx + 1, votosAuditoria.length)
      })

      doc.save(`Talonario_Papeletas_Reconteo_${anioActivo}.pdf`)
    } catch (e: any) {
      mostrarAlerta('Error de Generación', 'No se pudo generar el talonario: ' + e.message)
    }
  }

  const votantesFiltrados = padronVotantes.filter(p => {
    const est = p.estudiantes
    if (!est) return false
    const matchTxt = `${est.apellidos} ${est.nombres} ${est.cedula || ''} ${p.codigo_papeleta || ''}`.toLowerCase()
    return matchTxt.includes(busquedaCertificado.toLowerCase())
  })

  if (cargando) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Cargando Centro Electoral...</p>
        </div>
      </div>
    )
  }

  const totalEmitidos = Object.values(resultados).reduce((a, b) => a + b, 0)
  const hayListasCreadas = listas.length > 0
  const votacionIniciada = eleccion?.estado === 'activa' || eleccion?.estado === 'cerrada'

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 font-sans selection:bg-indigo-600 selection:text-white">
      
      {/* CABECERA */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span className="text-[10px] font-bold px-3 py-1 rounded-xl uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 inline-block mb-2">
            Tribunal Electoral Institucional • Consejo Estudiantil
          </span>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">{eleccion?.titulo}</h1>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Estado de la Elección: <span className="uppercase px-2 py-0.5 rounded-lg bg-slate-100 text-indigo-700 font-bold ml-1">{eleccion?.estado}</span>
          </p>
        </div>

        <div className="flex gap-2.5 flex-wrap">
          {eleccion?.estado === 'configuracion' && (
            <button
              onClick={() => cambiarEstadoEleccion('activa')}
              className="px-4.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs flex items-center gap-2"
            >
              <span>▶</span> Iniciar Votaciones Oficiales
            </button>
          )}

          {eleccion?.estado === 'activa' && (
            <button
              onClick={() => cambiarEstadoEleccion('cerrada')}
              className="px-4.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs flex items-center gap-2"
            >
              <span>⏹</span> Finalizar y Cerrar Elecciones
            </button>
          )}

          <button
            onClick={abrirModalCertificados}
            className="px-4.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs flex items-center gap-2"
          >
            <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Padrón, Certificados & Reconteo</span>
          </button>

          <button
            onClick={imprimirActaResultados}
            className="px-4.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Descargar Acta (PDF)</span>
          </button>
        </div>
      </div>

      {/* MÉTRICAS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-3xl border border-slate-200/85 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Padrón Estudiantil</span>
            <button onClick={sincronizarPadron} className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer">
              Sincronizar Alumnos
            </button>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 tracking-tight">{totalPadron}</span>
            <span className="text-xs text-slate-400 font-semibold">matriculados</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200/85 shadow-xs flex flex-col justify-between">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Votos Registrados en Urna</span>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-600 tracking-tight">{totalVotantes}</span>
            <span className="text-xs text-slate-400 font-semibold">papeletas emitidas</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200/85 shadow-xs flex flex-col justify-between">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Participación Electoral</span>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-black text-indigo-700 tracking-tight">
              {totalPadron > 0 ? ((totalVotantes / totalPadron) * 100).toFixed(1) : 0}%
            </span>
            <span className="text-xs text-slate-400 font-semibold">de asistencia</span>
          </div>
        </div>
      </div>

      {/* TERMINALES / MESAS */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/85 shadow-xs space-y-4">
        <div className="flex justify-between items-center border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">Terminales Receptoras del Voto ({mesas.length} máquinas)</h2>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">Asigna este identificador único en cada equipo o tablet para habilitar la cabina de votación secreta.</p>
          </div>
          <button
            onClick={() => setModalMesa(true)}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-2xl transition cursor-pointer"
          >
            + Autorizar Nueva Máquina
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {mesas.map(m => (
            <div key={m.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex justify-between items-center">
              <div>
                <strong className="block text-xs font-bold text-slate-900">{m.nombre_mesa}</strong>
                <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50/80 px-2.5 py-1 rounded-lg border border-indigo-200/70 mt-1.5 inline-block">
                  {m.identificador_maquina}
                </span>
              </div>
              <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-xl ${m.activa ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                {m.activa ? 'Habilitada' : 'Inactiva'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* LISTAS CANDIDATAS Y CONTEO EN VIVO */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/85 shadow-xs space-y-6">
        <div className="flex justify-between items-center border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">Listas Candidatas y Conteo Electoral en Vivo</h2>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">Administra los candidatos, dignidades, fotografías oficiales y visualiza los resultados porcentuales.</p>
          </div>
          <button
            onClick={() => setModalLista(true)}
            className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs rounded-2xl transition cursor-pointer"
          >
            + Inscribir Lista Candidata
          </button>
        </div>

        {!hayListasCreadas || !votacionIniciada ? (
          <div className="p-10 bg-slate-50 rounded-3xl border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto text-xl font-bold">
              i
            </div>
            <h3 className="text-sm font-bold text-slate-900">El conteo en vivo y las opciones de Votos Blancos/Nulos estarán disponibles próximamente</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Para habilitar el monitoreo en tiempo real, asegúrate de haber <strong>inscrito al menos una lista candidata</strong> y de haber hecho clic en <strong>"Iniciar Votaciones Oficiales"</strong> en la parte superior.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {listas.map(l => {
              const v = resultados[l.id] || 0
              const porc = totalEmitidos > 0 ? ((v / totalEmitidos) * 100).toFixed(1) : '0.0'
              const candidatos = l.elecciones_candidatos || []

              return (
                <div key={l.id} className="p-6 rounded-3xl border border-slate-200/90 bg-white shadow-xs flex flex-col justify-between space-y-5 hover:border-slate-300 transition">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span style={{ backgroundColor: l.color_hex }} className="text-white text-xs font-black px-3 py-1.5 rounded-xl shadow-2xs">
                        {l.numero_lista}
                      </span>
                      <div className="text-right">
                        <span className="text-xl font-black text-slate-900 tracking-tight">{v} votos</span>
                        <span className="block text-xs font-bold text-indigo-600">{porc}%</span>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-extrabold text-slate-900 text-base">{l.nombre_lista}</h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Presidente/a: <strong className="text-slate-800">{l.candidato_presidente}</strong></p>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                        Directiva ({candidatos.length} inscritos):
                      </span>
                      <div className="flex items-center -space-x-2.5 overflow-hidden pb-1">
                        {candidatos.slice(0, 5).map((cand: any) => (
                          <div key={cand.id} className="w-9 h-9 rounded-full border-2 border-white bg-slate-200 overflow-hidden shrink-0 shadow-2xs" title={`${cand.cargo}: ${cand.nombres_apellidos}`}>
                            {cand.foto_url ? (
                              <img src={cand.foto_url} alt={cand.nombres_apellidos} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-slate-600 bg-slate-300">
                                {cand.nombres_apellidos.substring(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                        ))}
                        {candidatos.length > 5 && (
                          <div className="w-9 h-9 rounded-full border-2 border-white bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500 shrink-0 shadow-2xs">
                            +{candidatos.length - 5}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                      <div style={{ width: `${porc}%`, backgroundColor: l.color_hex }} className="h-full rounded-full transition-all duration-500"></div>
                    </div>
                  </div>

                  <button
                    onClick={() => abrirGestionCandidatos(l)}
                    className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-2xl border border-slate-200 transition cursor-pointer text-center"
                  >
                    Gestionar Candidatos y Fotos →
                  </button>
                </div>
              )
            })}

            {/* VOTOS BLANCOS */}
            {(() => {
              const vBlanco = resultados['BLANCO'] || 0
              const porcBlanco = totalEmitidos > 0 ? ((vBlanco / totalEmitidos) * 100).toFixed(1) : '0.0'
              return (
                <div className="p-6 rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50/50 shadow-xs flex flex-col justify-between space-y-5">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="bg-slate-600 text-white text-xs font-black px-3 py-1.5 rounded-xl uppercase">
                        Blanco
                      </span>
                      <div className="text-right">
                        <span className="text-xl font-black text-slate-800 tracking-tight">{vBlanco} votos</span>
                        <span className="block text-xs font-bold text-slate-600">{porcBlanco}%</span>
                      </div>
                    </div>
                    <div>
                      <h3 className="font-extrabold text-slate-800 text-base">Votos en Blanco</h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Sufragios emitidos sin inclinación por ninguna lista</p>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                      <div style={{ width: `${porcBlanco}%` }} className="h-full bg-slate-600 rounded-full transition-all duration-500"></div>
                    </div>
                  </div>
                  <div className="py-2.5 text-center text-xs font-bold text-slate-400">
                    Opción Democrática Neutral
                  </div>
                </div>
              )
            })()}

            {/* VOTOS NULOS */}
            {(() => {
              const vNulo = resultados['NULO'] || 0
              const porcNulo = totalEmitidos > 0 ? ((vNulo / totalEmitidos) * 100).toFixed(1) : '0.0'
              return (
                <div className="p-6 rounded-3xl border-2 border-dashed border-rose-300 bg-rose-50/30 shadow-xs flex flex-col justify-between space-y-5">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="bg-rose-600 text-white text-xs font-black px-3 py-1.5 rounded-xl uppercase">
                        Nulo
                      </span>
                      <div className="text-right">
                        <span className="text-xl font-black text-rose-700 tracking-tight">{vNulo} votos</span>
                        <span className="block text-xs font-bold text-rose-600">{porcNulo}%</span>
                      </div>
                    </div>
                    <div>
                      <h3 className="font-extrabold text-rose-900 text-base">Votos Nulos</h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">Papeletas anuladas voluntariamente</p>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                      <div style={{ width: `${porcNulo}%` }} className="h-full bg-rose-600 rounded-full transition-all duration-500"></div>
                    </div>
                  </div>
                  <div className="py-2.5 text-center text-xs font-bold text-rose-400">
                    Opción de Anulación
                  </div>
                </div>
              )
            })()}
          </div>
        )}
      </div>

      {/* MODAL DE AUDITORÍA Y RECONTEO */}
      {modalCertificados && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-6xl w-full p-6 md:p-8 space-y-5 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-start md:items-center border-b border-slate-100 pb-4 flex-col md:flex-row gap-3">
              <div>
                <span className="text-[10px] font-extrabold px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 uppercase tracking-wider">
                  Auditoría Electoral & Transparencia
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-1">
                  Padrón de Sufragantes y Papeletas Criptográficas
                </h2>
              </div>

              {/* ACCIONES DE REPORTES, TALONARIOS Y ACTAS POR AULA Y JORNADA */}
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* SELECTOR Y BOTÓN DE DESCARGA DE ACTA DE ESCRUTINIO POR AULA (JORNADA + GRADO + PARALELO) */}
                <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded-2xl border border-slate-200">
                  <select
                    value={aulaReporteSeleccionada}
                    onChange={e => setAulaReporteSeleccionada(e.target.value)}
                    className="p-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold outline-none text-slate-800"
                  >
                    <option value="">-- Seleccionar Jornada, Grado y Paralelo --</option>
                    {Array.from(new Set(padronVotantes.map(p => {
                      const est = p.estudiantes
                      if (!est) return ''
                      const j = (est.jornada || 'MATUTINA').trim().toUpperCase()
                      const g = (est.grado_curso || '').trim()
                      const par = (est.paralelo || 'A').trim().toUpperCase()
                      return `${j}|${g}|${par}`
                    }))).filter(Boolean).sort().map(comb => {
                      const [j, g, p] = comb.split('|')
                      return <option key={comb} value={comb}>{j} - {g} - "{p}"</option>
                    })}
                  </select>
                  <button
                    onClick={() => {
                      if (!aulaReporteSeleccionada) {
                        mostrarAlerta('Seleccione un Aula', 'Por favor seleccione la jornada, grado y paralelo para descargar el acta de escrutinio.')
                        return
                      }
                      descargarActaAulaPDF(aulaReporteSeleccionada)
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-2xs"
                  >
                    📥 Acta por Aula (Listas, Blancos y Nulos)
                  </button>
                </div>

                <button
                  onClick={imprimirTodasLasPapeletasReconteo}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs"
                >
                  Talonario General
                </button>

                <button
                  onClick={() => imprimirTalonarioPorJornada('MATUTINA')}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs"
                >
                  Talonario Matutino
                </button>

                <button
                  onClick={() => imprimirActaPorJornada('MATUTINA')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl transition cursor-pointer shadow-xs"
                >
                  Acta Matutina
                </button>

                <button 
                  onClick={() => setModalCertificados(false)} 
                  className="text-slate-400 font-bold hover:text-slate-600 text-lg cursor-pointer p-1"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Buscador */}
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Buscar por estudiante, cédula o Token de Papeleta..."
                value={busquedaCertificado}
                onChange={e => setBusquedaCertificado(e.target.value)}
                className="flex-1 p-3.5 border border-slate-300 rounded-2xl text-xs font-semibold outline-none focus:border-indigo-600"
              />
            </div>

            {/* Tabla de Estudiantes */}
            <div className="flex-1 overflow-y-auto border border-slate-200 rounded-2xl">
              {cargandoPadronCertificados ? (
                <div className="p-12 text-center text-xs font-bold text-slate-500">Consultando registros electorales...</div>
              ) : votantesFiltrados.length === 0 ? (
                <div className="p-12 text-center text-xs font-bold text-slate-400">No se encontraron registros con ese criterio.</div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500 sticky top-0">
                    <tr>
                      <th className="p-3.5">Estudiante</th>
                      <th className="p-3.5">Curso / Paralelo</th>
                      <th className="p-3.5 text-center">Estado</th>
                      <th className="p-3.5">Token Único de Urna (Papeleta)</th>
                      <th className="p-3.5 text-center">Acciones de Impresión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {votantesFiltrados.map((item) => {
                      const est = item.estudiantes
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3.5 font-bold text-slate-900">
                            {est.apellidos} {est.nombres}
                          </td>
                          <td className="p-3.5 text-slate-600">
                            {est.grado_curso} "{est.paralelo}"
                          </td>
                          <td className="p-3.5 text-center">
                            {item.ya_voto ? (
                              <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Sufragó
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase bg-slate-100 text-slate-500 border border-slate-200">
                                Pendiente
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 font-mono font-bold text-indigo-700">
                            {item.codigo_papeleta ? (
                              <span className="px-2.5 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px]">
                                {item.codigo_papeleta}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">---</span>
                            )}
                          </td>
                          <td className="p-3.5 text-center">
                            {item.ya_voto ? (
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => reimprimirCertificadoIndividual(item)}
                                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-bold text-[10px] rounded-xl transition cursor-pointer shadow-2xs"
                                  title="Certificado Oficial de Sufragio 7.5x5cm"
                                >
                                  Certificado (7.5x5)
                                </button>
                                <button
                                  onClick={() => imprimirPapeletaAuditada(item.codigo_papeleta)}
                                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] rounded-xl transition cursor-pointer shadow-2xs"
                                  title="Imprime la papeleta con fotos y casillas usando solo el Token (Sin nombres)"
                                >
                                  Papeleta con Fotos
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">No sufragó</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 text-[11px]">
                Las papeletas impresas muestran el <strong>logo institucional</strong>, las <strong>fotos de candidatos</strong> y el <strong>Token de Urna</strong>, garantizando el anonimato del votante.
              </span>
              <button
                onClick={() => setModalCertificados(false)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-2xl cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GESTIÓN DE CANDIDATOS */}
      {listaSeleccionada && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 md:p-8 space-y-5 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span style={{ backgroundColor: listaSeleccionada.color_hex }} className="text-white text-xs font-black px-3 py-1.5 rounded-xl uppercase shadow-2xs">
                  {listaSeleccionada.numero_lista}
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">{listaSeleccionada.nombre_lista}</h2>
                  <p className="text-xs text-slate-500 font-medium">Miembros y Fotografías Oficiales</p>
                </div>
              </div>
              <button onClick={() => setListaSeleccionada(null)} className="text-slate-400 font-bold hover:text-slate-600 text-base cursor-pointer">✕</button>
            </div>

            <div className="p-5 bg-slate-50 rounded-3xl border border-slate-200 space-y-3.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">Agregar Nuevo Integrante a la Papeleta</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1.5">Dignidad / Cargo</label>
                  <select value={nuevoCargo} onChange={e => setNuevoCargo(e.target.value)} className="w-full p-3 bg-white border border-slate-300 rounded-2xl font-semibold">
                    <option value="Presidente/a">Presidente/a</option>
                    <option value="Vicepresidente/a">Vicepresidente/a</option>
                    <option value="Secretario/a">Secretario/a</option>
                    <option value="Tesorero/a">Tesorero/a</option>
                    <option value="1er Vocal Principal">1er Vocal Principal</option>
                    <option value="2do Vocal Principal">2do Vocal Principal</option>
                    <option value="3er Vocal Principal">3er Vocal Principal</option>
                    <option value="1er Vocal Suplente">1er Vocal Suplente</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1.5">Nombres y Apellidos</label>
                  <input
                    type="text"
                    value={nuevoNombreCandidato}
                    onChange={e => setNuevoNombreCandidato(e.target.value)}
                    placeholder="Ej: David Castro"
                    className="w-full p-3 bg-white border border-slate-300 rounded-2xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1.5">Fotografía del Candidato</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={e => setArchivoFoto(e.target.files?.[0] || null)}
                    className="w-full text-[11px] p-2 bg-white border border-slate-300 rounded-2xl file:mr-2 file:py-1 file:px-2.5 file:rounded-xl file:border-0 file:text-[10px] file:font-bold file:bg-indigo-600 file:text-white cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  onClick={agregarCandidato}
                  disabled={subiendoFoto || !nuevoNombreCandidato.trim()}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl disabled:opacity-50 cursor-pointer shadow-2xs"
                >
                  {subiendoFoto ? 'Subiendo fotografía...' : '+ Guardar Candidato'}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 block">Lista de Integrantes Inscritos ({candidatosLista.length})</span>
              {candidatosLista.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">No hay candidatos registrados en esta lista todavía.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {candidatosLista.map(cand => (
                    <div key={cand.id} className="p-3.5 bg-white rounded-2xl border border-slate-200 flex items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-2xs">
                          {cand.foto_url ? (
                            <img src={cand.foto_url} alt={cand.nombres_apellidos} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-slate-400">
                              Sin foto
                            </div>
                          )}
                        </div>
                        <div>
                          <strong className="block text-xs text-slate-900 font-bold">{cand.nombres_apellidos}</strong>
                          <span className="text-[11px] font-semibold text-indigo-600">{cand.cargo}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => eliminarCandidato(cand.id!)}
                        className="text-rose-500 hover:text-rose-700 font-bold text-xs p-1.5 cursor-pointer"
                        title="Retirar"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                onClick={() => setListaSeleccionada(null)}
                className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-2xl cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL INSCRIBIR LISTA */}
      {modalLista && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 md:p-8 space-y-4 shadow-2xl border border-slate-200">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">Inscribir Lista Electoral</h2>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Número / Identificador de Lista</label>
                <input value={numLista} onChange={e => setNumLista(e.target.value)} placeholder="Ej: Lista 1" className="w-full p-3.5 border border-slate-300 rounded-2xl outline-none focus:border-indigo-600" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Nombre del Movimiento o Lista</label>
                <input value={nombreLista} onChange={e => setNombreLista(e.target.value)} placeholder="Ej: Juventud en Acción" className="w-full p-3.5 border border-slate-300 rounded-2xl outline-none focus:border-indigo-600" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Candidato(a) a Presidente</label>
                <input value={presidente} onChange={e => setPresidente(e.target.value)} placeholder="Nombre del alumno..." className="w-full p-3.5 border border-slate-300 rounded-2xl outline-none focus:border-indigo-600" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Color Distintivo</label>
                <input type="color" value={colorHex} onChange={e => setColorHex(e.target.value)} className="w-full h-11 p-1 border border-slate-300 rounded-2xl cursor-pointer bg-white" />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
              <button onClick={() => setModalLista(false)} className="px-4.5 py-2.5 bg-slate-100 text-slate-700 rounded-2xl font-bold text-xs cursor-pointer">Cancelar</button>
              <button onClick={guardarLista} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs cursor-pointer shadow-xs">Guardar Lista</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL NUEVA MESA */}
      {modalMesa && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 md:p-8 space-y-4 shadow-2xl border border-slate-200">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">Autorizar Terminal de Votación</h2>
            <div className="space-y-3 text-xs">
              <label className="block font-bold text-slate-700 uppercase mb-1.5">Ubicación / Nombre del Equipo</label>
              <input value={nombreMesa} onChange={e => setNombreMesa(e.target.value)} placeholder="Ej: Máquina 03 - Biblioteca" className="w-full p-3.5 border border-slate-300 rounded-2xl outline-none focus:border-indigo-600" />
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
              <button onClick={() => setModalMesa(false)} className="px-4.5 py-2.5 bg-slate-100 text-slate-700 rounded-2xl font-bold text-xs cursor-pointer">Cancelar</button>
              <button onClick={crearMesa} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs cursor-pointer shadow-xs">Generar Identificador</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL FLOTANTE DE MENSAJES Y CONFIRMACIONES */}
      {modalAviso.abierto && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-sm w-full p-7 text-center space-y-4 shadow-2xl border border-slate-200">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M21 21l-3.5-3.5m0 0a5 5 0 10-7.072-7.072 5 5 0 007.072 7.072z" />
              </svg>
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                {modalAviso.titulo}
              </h3>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                {modalAviso.mensaje}
              </p>
            </div>

            <div className="pt-2">
              {modalAviso.tipo === 'confirmar' ? (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setModalAviso(prev => ({ ...prev, abierto: false }))}
                    className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-2xl transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={modalAviso.onConfirmar}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl shadow-xs transition cursor-pointer"
                  >
                    {modalAviso.textoBotonConfirmar || 'Continuar'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalAviso(prev => ({ ...prev, abierto: false }))}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-2xl shadow-xs transition cursor-pointer"
                >
                  Entendido
                </button>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  )
}