'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'

interface TutorialItem {
  id: string
  titulo: string
  descripcion: string | null
  categoria: string
  youtube_url: string
  youtube_id: string
  duracion: string | null
  orden: number
}

export default function DocenteTutorialesPage() {
  const [tutoriales, setTutoriales] = useState<TutorialItem[]>([])
  const [cargando, setCargando] = useState(true)
  const [videoActivo, setVideoActivo] = useState<TutorialItem | null>(null)
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todas')
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    cargarTutoriales()
  }, [])

  const cargarTutoriales = async () => {
    try {
      setCargando(true)
      const { data, error } = await supabase
        .from('tutoriales_sistema')
        .select('*')
        .eq('activo', true)
        .order('orden', { ascending: true })
        .order('created_at', { ascending: false })

      if (error) throw error
      const lista = data || []
      setTutoriales(lista)
      if (lista.length > 0) {
        setVideoActivo(lista[0])
      }
    } catch (err) {
      console.error('Error al cargar tutoriales:', err)
    } finally {
      setCargando(false)
    }
  }

  const categorias = ['Todas', ...Array.from(new Set(tutoriales.map((t) => t.categoria)))]

  const tutorialesFiltrados = tutoriales.filter((t) => {
    const pasaCat = categoriaFiltro === 'Todas' || t.categoria === categoriaFiltro
    const q = busqueda.toLowerCase().trim()
    const pasaBusq =
      !q ||
      t.titulo.toLowerCase().includes(q) ||
      (t.descripcion || '').toLowerCase().includes(q) ||
      t.categoria.toLowerCase().includes(q)
    return pasaCat && pasaBusq
  })

  if (cargando) {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center font-sans">
        <div className="text-center bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4b4c99] border-t-transparent mx-auto mb-3"></div>
          <p className="text-slate-700 font-bold text-xs uppercase tracking-wider">Cargando Centro de Tutoriales...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12 selection:bg-[#4b4c99]/20 selection:text-[#4b4c99] font-sans">
      {/* Encabezado */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span
            style={{
              color: '#4b4c99',
              backgroundColor: 'rgba(75, 76, 153, 0.08)',
              borderColor: 'rgba(75, 76, 153, 0.2)',
            }}
            className="font-bold text-[10px] px-3 py-1 rounded-xl uppercase tracking-wider border shadow-2xs inline-block"
          >
            Capacitación y Soporte Docente
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
            Videotutoriales de Uso del Sistema
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            Guías paso a paso para dominar el planificador con IA, registro de notas, sábanas y reportes institucionales.
          </p>
        </div>

        <div className="w-full md:w-72">
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar tutorial..."
            className="w-full p-3 border border-slate-300 rounded-2xl text-xs font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:border-[#4b4c99] outline-none transition"
          />
        </div>
      </div>

      {/* Filtros por Categoría */}
      {categorias.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap">
          {categorias.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoriaFiltro(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                categoriaFiltro === cat
                  ? 'bg-[#4b4c99] text-white border-[#4b4c99] shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {tutoriales.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-xs space-y-2">
          <p className="text-sm font-bold text-slate-800">Aún no hay videotutoriales publicados.</p>
          <p className="text-xs text-slate-500 font-medium">
            Pronto encontrarás aquí las guías audiovisuales de cada módulo de Educamet SGA.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Reproductor Principal (2 columnas en escritorio) */}
          <div className="lg:col-span-2 space-y-4">
            {videoActivo && (
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="aspect-video w-full bg-slate-900">
                  <iframe
                    className="w-full h-full"
                    src={`https://www.youtube.com/embed/${videoActivo.youtube_id}?rel=0`}
                    title={videoActivo.titulo}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                </div>
                <div className="p-6 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#45b3a5]/15 text-[#2e857a]">
                      {videoActivo.categoria}
                    </span>
                    {videoActivo.duracion && (
                      <span className="text-[11px] font-bold text-slate-400">
                        Duración: {videoActivo.duracion}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">{videoActivo.titulo}</h2>
                  {videoActivo.descripcion && (
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      {videoActivo.descripcion}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Lista de Reproducción (1 columna en escritorio) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 space-y-3 h-fit max-h-[75vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Lista de Guías ({tutorialesFiltrados.length})
              </h3>
            </div>

            {tutorialesFiltrados.length === 0 ? (
              <p className="text-xs text-slate-400 font-semibold py-6 text-center">
                No hay videos que coincidan con tu búsqueda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {tutorialesFiltrados.map((item, idx) => {
                  const seleccionado = videoActivo?.id === item.id
                  return (
                    <button
                      key={item.id}
                      onClick={() => setVideoActivo(item)}
                      className={`w-full text-left p-3 rounded-2xl border transition flex items-start gap-3 cursor-pointer ${
                        seleccionado
                          ? 'bg-[#4b4c99]/10 border-[#4b4c99] shadow-2xs'
                          : 'bg-slate-50/60 border-slate-200/80 hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="relative w-24 h-14 rounded-xl overflow-hidden bg-slate-200 shrink-0 border border-slate-300/60">
                        <img
                          src={`https://img.youtube.com/vi/${item.youtube_id}/mqdefault.jpg`}
                          alt={item.titulo}
                          className="w-full h-full object-cover"
                        />
                        {item.duracion && (
                          <span className="absolute bottom-1 right-1 bg-slate-900/85 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            {item.duracion}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <span className="text-[9px] font-bold uppercase text-[#4b4c99] block">
                          {idx + 1}. {item.categoria}
                        </span>
                        <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug mt-0.5">
                          {item.titulo}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}