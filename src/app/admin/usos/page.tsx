'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'

const LIMITE_DIARIO = 10
const LIMITE_MENSUAL = 60

interface DocenteCredito {
  id: string
  email: string
  nombres: string
  apellidos: string
  rol: string
  plan: string
  institucion_nombre: string
  codigo_amie: string
  creditos_extra_mes: number
  usadas_hoy: number
  usadas_mes: number
  cupo_mensual_total: number
  restantes_hoy: number
  restantes_mes: number
  tiene_creditos: boolean
}

function getRangosTiempo() {
  const ahora = new Date()
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 0, 0, 0, 0)
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1, 0, 0, 0, 0)
  return { inicioHoyISO: inicioHoy.toISOString(), inicioMesISO: inicioMes.toISOString() }
}

export default function SuperadminCreditosPage() {
  const [cargando, setCargando] = useState(true)
  const [docentes, setDocentes] = useState<DocenteCredito[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState<'todos' | 'con_credito' | 'sin_credito' | 'tope_diario'>('todos')
  const [guardandoId, setGuardandoId] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)

  const cargarCreditos = async () => {
    setCargando(true)
    setMensaje(null)
    try {
      const { inicioHoyISO, inicioMesISO } = getRangosTiempo()

      const [{ data: docsData, error: docsError }, { data: planesMes, error: planesError }] =
        await Promise.all([
          supabase
            .from('docentes')
            .select(`
              id,
              email,
              nombres,
              apellidos,
              rol,
              plan,
              creditos_extra_mes,
              instituciones (
                nombre_institucion,
                codigo_amie
              )
            `)
            .order('apellidos', { ascending: true }),
          supabase
            .from('planificaciones_microcurriculares')
            .select('docente_id, created_at')
            .gte('created_at', inicioMesISO)
            .not('docente_id', 'is', null),
        ])

      if (docsError) throw docsError
      if (planesError) throw planesError

      const usadasMesMap = new Map<string, number>()
      const usadasHoyMap = new Map<string, number>()
      const inicioHoyMs = new Date(inicioHoyISO).getTime()

      for (const p of (planesMes || []) as { docente_id: string; created_at: string | null }[]) {
        if (!p.docente_id) continue
        usadasMesMap.set(p.docente_id, (usadasMesMap.get(p.docente_id) || 0) + 1)

        if (p.created_at) {
          const t = new Date(p.created_at).getTime()
          if (!Number.isNaN(t) && t >= inicioHoyMs) {
            usadasHoyMap.set(p.docente_id, (usadasHoyMap.get(p.docente_id) || 0) + 1)
          }
        }
      }

      const mapeados: DocenteCredito[] = (docsData || []).map((row: any) => {
        const inst = Array.isArray(row.instituciones) ? row.instituciones[0] : row.instituciones
        const extraMes = Math.max(0, Number(row.creditos_extra_mes ?? 0))
        const usadasHoy = usadasHoyMap.get(row.id) || 0
        const usadasMes = usadasMesMap.get(row.id) || 0

        const cupoMensualTotal = LIMITE_MENSUAL + extraMes
        const restantesHoy = Math.max(0, LIMITE_DIARIO - usadasHoy)
        const restantesMes = Math.max(0, cupoMensualTotal - usadasMes)
        const tieneCreditos = restantesHoy > 0 && restantesMes > 0

        return {
          id: row.id,
          email: row.email || '',
          nombres: row.nombres || '',
          apellidos: row.apellidos || '',
          rol: row.rol || 'docente',
          plan: row.plan || 'institucional',
          institucion_nombre: inst?.nombre_institucion || 'Sin institución',
          codigo_amie: inst?.codigo_amie || 'S/N',
          creditos_extra_mes: extraMes,
          usadas_hoy: usadasHoy,
          usadas_mes: usadasMes,
          cupo_mensual_total: cupoMensualTotal,
          restantes_hoy: restantesHoy,
          restantes_mes: restantesMes,
          tiene_creditos: tieneCreditos,
        }
      })

      setDocentes(mapeados)
    } catch (err: any) {
      setMensaje(err.message || 'No se pudieron calcular los créditos de docentes.')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    cargarCreditos()
  }, [])

  const ajustarCreditosExtra = async (docente: DocenteCredito, delta: number) => {
    const nuevoExtra = Math.max(0, docente.creditos_extra_mes + delta)
    setGuardandoId(docente.id)
    setMensaje(null)

    try {
      const { error } = await supabase
        .from('docentes')
        .update({ creditos_extra_mes: nuevoExtra })
        .eq('id', docente.id)

      if (error) throw error

      setDocentes((prev) =>
        prev.map((d) => {
          if (d.id !== docente.id) return d
          const cupoMensualTotal = LIMITE_MENSUAL + nuevoExtra
          const restantesMes = Math.max(0, cupoMensualTotal - d.usadas_mes)
          return {
            ...d,
            creditos_extra_mes: nuevoExtra,
            cupo_mensual_total: cupoMensualTotal,
            restantes_mes: restantesMes,
            tiene_creditos: d.restantes_hoy > 0 && restantesMes > 0,
          }
        })
      )
      setMensaje(`Créditos extra actualizados para ${docente.apellidos} ${docente.nombres}: +${nuevoExtra} al mes.`)
    } catch (err: any) {
      setMensaje(err.message || 'Error al actualizar créditos extra.')
    } finally {
      setGuardandoId(null)
    }
  }

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return docentes.filter((d) => {
      const coincideTexto =
        !q ||
        `${d.apellidos} ${d.nombres}`.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.institucion_nombre.toLowerCase().includes(q) ||
        d.codigo_amie.toLowerCase().includes(q)

      if (!coincideTexto) return false
      if (estadoFiltro === 'con_credito') return d.tiene_creditos
      if (estadoFiltro === 'sin_credito') return !d.tiene_creditos
      if (estadoFiltro === 'tope_diario') return d.usadas_hoy >= LIMITE_DIARIO
      return true
    })
  }, [docentes, busqueda, estadoFiltro])

  const resumen = useMemo(() => {
    const conCredito = docentes.filter((d) => d.tiene_creditos).length
    const sinCredito = docentes.filter((d) => !d.tiene_creditos).length
    const totalPlanesMes = docentes.reduce((acc, d) => acc + d.usadas_mes, 0)
    const totalPlanesHoy = docentes.reduce((acc, d) => acc + d.usadas_hoy, 0)
    return { conCredito, sinCredito, totalPlanesMes, totalPlanesHoy }
  }, [docentes])

  const exportarExcel = async () => {
    const XLSX = await import('xlsx')
    const filas = filtrados.map((d, i) => ({
      '#': i + 1,
      Docente: `${d.apellidos} ${d.nombres}`.trim(),
      Correo: d.email,
      Institución: d.institucion_nombre,
      AMIE: d.codigo_amie,
      'Usadas Hoy': d.usadas_hoy,
      'Límite Diario': LIMITE_DIARIO,
      'Restantes Hoy': d.restantes_hoy,
      'Usadas Mes': d.usadas_mes,
      'Cupo Mensual (60+Extra)': d.cupo_mensual_total,
      'Restantes Mes': d.restantes_mes,
      'Créditos Extra Mes': d.creditos_extra_mes,
      Estado: d.tiene_creditos ? 'CON CRÉDITOS' : 'SIN CRÉDITOS',
    }))
    const ws = XLSX.utils.json_to_sheet(filas)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Creditos_Planificaciones')
    XLSX.writeFile(wb, 'creditos_docentes_educamet.xlsx')
  }

  return (
    <div className="space-y-6 p-4 md:p-8 font-sans bg-[#f8fafc] min-h-screen">
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#4b4c99]/10 text-[#4b4c99]">
            Superadmin • Regla: {LIMITE_DIARIO}/día · {LIMITE_MENSUAL}/mes
          </span>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 mt-2">
            Disponibilidad de créditos por docente
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculado en tiempo real desde <code className="font-mono">planificaciones_microcurriculares</code> +{' '}
            <code className="font-mono">creditos_extra_mes</code>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cargarCreditos}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Actualizar
          </button>
          <button
            type="button"
            onClick={exportarExcel}
            className="px-4 py-2 rounded-xl bg-[#45b3a5] hover:bg-[#3a9b8e] text-white text-xs font-bold cursor-pointer"
          >
            Exportar Excel
          </button>
        </div>
      </div>

      {mensaje && (
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200 text-xs font-bold text-slate-800">
          {mensaje}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-slate-400">Con créditos disponibles</p>
          <p className="text-2xl font-black text-[#0f766e] mt-1 tabular-nums">{resumen.conCredito}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-slate-400">Sin créditos / bloqueados</p>
          <p className="text-2xl font-black text-[#de5860] mt-1 tabular-nums">{resumen.sinCredito}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-slate-400">Creadas hoy</p>
          <p className="text-2xl font-black text-[#4b4c99] mt-1 tabular-nums">{resumen.totalPlanesHoy}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-slate-400">Creadas este mes</p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{resumen.totalPlanesMes}</p>
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row gap-3 justify-between">
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por docente, correo, institución o AMIE..."
          className="w-full sm:max-w-sm px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium outline-none focus:border-[#4b4c99]"
        />
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'con_credito', label: 'Con créditos' },
            { id: 'sin_credito', label: 'Sin créditos' },
            { id: 'tope_diario', label: 'Tope diario (10/10)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEstadoFiltro(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${
                estadoFiltro === tab.id
                  ? 'bg-[#4b4c99] text-white border-[#4b4c99]'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-600">
            <tr>
              <th className="p-3.5">Docente</th>
              <th className="p-3.5 text-center">Hoy (max 10)</th>
              <th className="p-3.5 text-center">Mes (60 + extra)</th>
              <th className="p-3.5 text-center">Estado</th>
              <th className="p-3.5 text-right">Extra mes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cargando ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-400 font-semibold">
                  Calculando créditos...
                </td>
              </tr>
            ) : filtrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-400 font-semibold">
                  No se encontraron docentes con ese filtro.
                </td>
              </tr>
            ) : (
              filtrados.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5">
                    <span className="block font-bold text-slate-900">
                      {d.apellidos} {d.nombres}
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {d.institucion_nombre} · AMIE {d.codigo_amie}
                    </span>
                  </td>
                  <td className="p-3.5 text-center tabular-nums">
                    <span className="font-black text-slate-900">
                      {d.usadas_hoy}/{LIMITE_DIARIO}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Quedan {d.restantes_hoy}
                    </span>
                  </td>
                  <td className="p-3.5 text-center tabular-nums">
                    <span className="font-black text-[#4b4c99]">
                      {d.usadas_mes}/{d.cupo_mensual_total}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Quedan {d.restantes_mes} (extra +{d.creditos_extra_mes})
                    </span>
                  </td>
                  <td className="p-3.5 text-center">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                        d.tiene_creditos
                          ? 'bg-[#45b3a5]/15 text-[#0f766e]'
                          : 'bg-[#de5860]/15 text-[#b91c1c]'
                      }`}
                    >
                      {d.tiene_creditos ? 'Disponible' : 'Sin saldo'}
                    </span>
                  </td>
                  <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      disabled={guardandoId === d.id || d.creditos_extra_mes <= 0}
                      onClick={() => ajustarCreditosExtra(d, -10)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer disabled:opacity-40"
                    >
                      -10
                    </button>
                    <button
                      type="button"
                      disabled={guardandoId === d.id}
                      onClick={() => ajustarCreditosExtra(d, 10)}
                      className="px-2.5 py-1 rounded-lg bg-[#4b4c99] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      disabled={guardandoId === d.id}
                      onClick={() => ajustarCreditosExtra(d, 20)}
                      className="px-2.5 py-1 rounded-lg bg-[#f6c358] text-[#262161] font-black cursor-pointer disabled:opacity-50"
                    >
                      +20
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}