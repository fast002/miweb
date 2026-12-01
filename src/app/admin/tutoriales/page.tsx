"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const CORREOS_SUPERADMIN = ["ferchoplay002@gmail.com", "ferchopla002@gmail.com"];

export default function AdminTutorialesPage() {
  const [tutoriales, setTutoriales] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [token, setToken] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);

  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [categoria, setCategoria] = useState("Primeros Pasos");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [duracion, setDuracion] = useState("");
  const [orden, setOrden] = useState(1);

  const cargarLista = async (accessToken: string) => {
    try {
      const res = await fetch("/api/admin/tutoriales", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (res.ok) setTutoriales(data.tutoriales || []);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const email = (session?.user?.email || "").toLowerCase().trim();
      if (session && CORREOS_SUPERADMIN.includes(email)) {
        setToken(session.access_token);
        cargarLista(session.access_token);
      } else {
        setCargando(false);
      }
    });
  }, []);

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);
    setGuardando(true);

    try {
      const res = await fetch("/api/admin/tutoriales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          titulo,
          descripcion,
          categoria,
          youtubeUrl,
          duracion,
          orden,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al publicar.");

      setMensaje({ tipo: "exito", texto: data.mensaje });
      setTitulo("");
      setDescripcion("");
      setYoutubeUrl("");
      setDuracion("");
      setOrden((prev) => prev + 1);
      await cargarLista(token);
    } catch (err: any) {
      setMensaje({ tipo: "error", texto: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async (id: string) => {
    if (!confirm("¿Eliminar este videotutorial del catálogo docente?")) return;
    const res = await fetch(`/api/admin/tutoriales?id=${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setTutoriales((prev) => prev.filter((t) => t.id !== id));
    }
  };

  if (cargando) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-[#4b4c99] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-sm border border-slate-200/80">
        <span className="text-[11px] font-black uppercase tracking-wider text-[#4b4c99]">
          Gestión Audiovisual • Canal Educamet
        </span>
        <h1 className="text-2xl font-black text-slate-800 tracking-tight mt-1">
          Publicar Videotutoriales de YouTube
        </h1>
      </div>

      {mensaje && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border ${
            mensaje.tipo === "exito"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      <form
        onSubmit={handleCrear}
        className="bg-white rounded-[32px] p-6 md:p-8 shadow-sm border border-slate-200/80 space-y-4 text-xs"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
              Título del Tutorial *
            </label>
            <input
              type="text"
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej: Cómo generar una planificación microcurricular con IA"
              className="w-full p-3 border-2 border-slate-200 rounded-2xl font-semibold text-slate-900 outline-none focus:border-[#4b4c99]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
              Módulo / Categoría *
            </label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-slate-900 bg-white outline-none focus:border-[#4b4c99]"
            >
              <option value="Primeros Pasos">Primeros Pasos</option>
              <option value="Planificador IA">Planificador IA</option>
              <option value="Registro de Calificaciones">Registro de Calificaciones</option>
              <option value="Sábana y Consolidado">Sábana y Consolidado</option>
              <option value="Asistencia y Tutoría">Asistencia y Tutoría</option>
              <option value="Compra de Créditos">Compra de Créditos</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
              Enlace de YouTube *
            </label>
            <input
              type="url"
              required
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full p-3 border-2 border-slate-200 rounded-2xl font-semibold text-slate-900 outline-none focus:border-[#4b4c99]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
              Duración (Opcional)
            </label>
            <input
              type="text"
              value={duracion}
              onChange={(e) => setDuracion(e.target.value)}
              placeholder="Ej: 03:45"
              className="w-full p-3 border-2 border-slate-200 rounded-2xl font-semibold text-slate-900 outline-none focus:border-[#4b4c99]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
              Orden de Aparición
            </label>
            <input
              type="number"
              min={1}
              value={orden}
              onChange={(e) => setOrden(Number(e.target.value) || 1)}
              className="w-full p-3 border-2 border-slate-200 rounded-2xl font-black text-slate-900 outline-none focus:border-[#4b4c99]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
            Descripción Breve (Opcional)
          </label>
          <textarea
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Explica qué aprenderá el docente en este video..."
            className="w-full p-3 border-2 border-slate-200 rounded-2xl font-semibold text-slate-900 outline-none focus:border-[#4b4c99] resize-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={guardando}
            style={{ backgroundColor: "#4b4c99" }}
            className="px-6 py-3 text-white font-black uppercase tracking-wider rounded-2xl shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
          >
            {guardando ? "Publicando..." : "Publicar Tutorial"}
          </button>
        </div>
      </form>

      {/* Lista de Tutoriales Publicados */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tutoriales.map((tut) => (
          <div
            key={tut.id}
            className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
          >
            <div className="space-y-2">
              <img
                src={`https://img.youtube.com/vi/${tut.youtube_id}/mqdefault.jpg`}
                alt={tut.titulo}
                className="w-full h-36 object-cover rounded-2xl border border-slate-200"
              />
              <span className="text-[10px] font-black uppercase text-[#4b4c99]">
                #{tut.orden} • {tut.categoria}
              </span>
              <h3 className="text-xs font-black text-slate-900">{tut.titulo}</h3>
            </div>
            <button
              onClick={() => handleEliminar(tut.id)}
              className="w-full py-2 bg-rose-50 hover:bg-rose-100 text-[#de5860] rounded-xl font-black text-[11px] uppercase cursor-pointer"
            >
              Eliminar Video
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}