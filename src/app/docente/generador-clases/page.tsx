"use client";

import React, { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

// Inicializa tu cliente de Supabase (usa tus variables de entorno)
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface Diapositiva {
  numero: number;
  layout: "portada" | "imagen_izquierda" | "tarjetas_3_columnas" | "imagen_derecha" | "reto_interactivo";
  titulo: string;
  subtitulo?: string;
  contenido?: string;
  boton_interactivo?: string;
  info_oculta?: string;
  tarjetas?: { titulo: string; texto: string }[];
  imagenUrl?: string;
}

export default function GeneradorClasesPage() {
  const [idea, setIdea] = useState("");
  const [cargando, setCargando] = useState(false);
  const [diapositivas, setDiapositivas] = useState<Diapositiva[]>([]);
  const [indiceActual, setIndiceActual] = useState(0);
  const [mostrarPopup, setMostrarPopup] = useState(false);
  const [uso, setUso] = useState({ hoy: 0, mes: 0 });
  const [errorMsg, setErrorMsg] = useState("");

  // Cargar el consumo actual del docente al entrar
  useEffect(() => {
    consultarCupo();
  }, []);

  const consultarCupo = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const res = await fetch(`/api/generar-clase?userId=${user.id}`);
    if (res.ok) {
      const data = await res.json();
      setUso({ hoy: data.usoHoy, mes: data.usoMes });
    }
  };

  const handleGenerar = async () => {
    if (!idea.trim()) return;
    setCargando(true);
    setErrorMsg("");

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setErrorMsg("Debes iniciar sesión para generar presentaciones.");
        setCargando(false);
        return;
      }

      const res = await fetch("/api/generar-clase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, idea }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Ocurrió un error al generar la clase.");
      } else {
        setDiapositivas(data.diapositivas);
        setIndiceActual(0);
        setMostrarPopup(false);
        setUso({ hoy: data.usoHoy, mes: data.usoMes });
      }
    } catch (err) {
      setErrorMsg("Error de conexión con el servidor.");
    } finally {
      setCargando(false);
    }
  };

  const slideActual = diapositivas[indiceActual];

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
      {/* VISTA 1: CUADRO DE TEXTO DEL DOCENTE */}
      {diapositivas.length === 0 ? (
        <div className="w-full max-w-2xl bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
          <div className="flex justify-between items-center mb-4">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-400">
              Educamet Studio IA
            </span>
            <span className="text-xs bg-indigo-500/20 text-indigo-300 px-3 py-1 rounded-full font-medium">
              Hoy: {uso.hoy}/5 · Mes: {uso.mes}/30
            </span>
          </div>

          <h1 className="text-3xl font-bold mb-2">Crea tu clase interactiva</h1>
          <p className="text-slate-400 text-sm mb-6">
            Pega tu destreza, tema o idea de clase y generaremos una presentación visual estilo Genially al instante.
          </p>

          <textarea
            rows={5}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="Ej: Productos notables y factorización para 9no EGB, incluyendo un reto práctico sobre cálculo de áreas..."
            className="w-full bg-slate-900/90 border border-slate-700 rounded-2xl p-4 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition resize-none"
          />

          {errorMsg && (
            <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
              {errorMsg}
            </div>
          )}

          <button
            onClick={handleGenerar}
            disabled={cargando || uso.hoy >= 5 || uso.mes >= 30}
            className="mt-5 w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white font-semibold py-4 rounded-2xl shadow-lg transition cursor-pointer"
          >
            {cargando
              ? "✨ Diseñando diapositivas con DeepSeek..."
              : uso.hoy >= 5 || uso.mes >= 30
              ? "Límite de presentaciones alcanzado"
              : "✨ Generar Presentación Interactiva"}
          </button>
        </div>
      ) : (
        /* VISTA 2: VISOR INTERACTIVO ESTILO GENIALLY */
        <div className="w-full max-w-5xl">
          <div className="flex justify-between items-center mb-4">
            <button
              onClick={() => setDiapositivas([])}
              className="text-sm text-slate-400 hover:text-white transition"
            >
              ← Volver al editor
            </button>
            <span className="text-sm font-semibold text-indigo-400">
              Lámina {indiceActual + 1} de {diapositivas.length}
            </span>
          </div>

          <div className="bg-white/5 backdrop-blur-xl border border-white/15 rounded-3xl p-10 min-h-[500px] flex flex-col justify-center shadow-2xl transition-all">
            {slideActual.layout === "portada" && (
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div>
                  <span className="px-3 py-1 bg-indigo-500/20 text-indigo-300 rounded-full text-xs font-bold uppercase">
                    Clase Interactiva
                  </span>
                  <h2 className="text-4xl font-extrabold mt-4 mb-4 leading-tight">
                    {slideActual.titulo}
                  </h2>
                  <p className="text-slate-300 text-lg">{slideActual.subtitulo}</p>
                </div>
                {slideActual.imagenUrl && (
                  <img
                    src={slideActual.imagenUrl}
                    alt={slideActual.titulo}
                    className="rounded-2xl shadow-xl object-cover h-80 w-full"
                  />
                )}
              </div>
            )}

            {slideActual.layout === "tarjetas_3_columnas" && (
              <div>
                <h2 className="text-3xl font-bold mb-8 text-center text-indigo-300">
                  {slideActual.titulo}
                </h2>
                <div className="grid md:grid-cols-3 gap-6">
                  {slideActual.tarjetas?.map((t, i) => (
                    <div
                      key={i}
                      className="bg-slate-900/80 border border-slate-700/70 p-6 rounded-2xl hover:border-indigo-500 transition"
                    >
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold mb-4">
                        {i + 1}
                      </div>
                      <h3 className="font-bold text-lg mb-2">{t.titulo}</h3>
                      <p className="text-slate-400 text-sm leading-relaxed">{t.texto}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(slideActual.layout === "imagen_izquierda" ||
              slideActual.layout === "imagen_derecha" ||
              slideActual.layout === "reto_interactivo") && (
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div className={slideActual.layout === "imagen_izquierda" ? "order-2" : ""}>
                  <h2 className="text-3xl font-bold mb-4 text-indigo-300">
                    {slideActual.titulo}
                  </h2>
                  <p className="text-slate-200 text-lg leading-relaxed mb-6">
                    {slideActual.contenido}
                  </p>

                  {slideActual.boton_interactivo && (
                    <div>
                      <button
                        onClick={() => setMostrarPopup(!mostrarPopup)}
                        className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-lg transition"
                      >
                        {slideActual.boton_interactivo}
                      </button>
                      {mostrarPopup && (
                        <div className="mt-4 p-4 bg-slate-900 border border-amber-500/40 rounded-xl text-amber-200 text-sm">
                          {slideActual.info_oculta}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {slideActual.imagenUrl && (
                  <img
                    src={slideActual.imagenUrl}
                    alt={slideActual.titulo}
                    className={`rounded-2xl shadow-xl object-cover h-80 w-full ${
                      slideActual.layout === "imagen_izquierda" ? "order-1" : ""
                    }`}
                  />
                )}
              </div>
            )}
          </div>

          {/* CONTROLES DE NAVEGACIÓN */}
          <div className="flex justify-center gap-4 mt-6">
            <button
              onClick={() => {
                setIndiceActual((prev) => Math.max(0, prev - 1));
                setMostrarPopup(false);
              }}
              disabled={indiceActual === 0}
              className="px-6 py-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-30 rounded-xl transition"
            >
              ← Anterior
            </button>
            <button
              onClick={() => {
                setIndiceActual((prev) => Math.min(diapositivas.length - 1, prev + 1));
                setMostrarPopup(false);
              }}
              disabled={indiceActual === diapositivas.length - 1}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 rounded-xl font-medium transition"
            >
              Siguiente →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}