"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const CORREO_SUPERADMIN = "ferchoplay002@gmail.com";

interface RegistroAcceso {
  id: string;
  email: string;
  nombre_completo: string | null;
  rol: string | null;
  institucion: string | null;
  ip: string;
  ciudad: string;
  region: string;
  pais: string;
  dispositivo: string;
  navegador: string;
  estado: "EXITOSO" | "FALLIDO";
  motivo_fallo: string | null;
  alerta_sospechosa: boolean;
  created_at: string;
}

export default function AdminAccesosPage() {
  const [accesos, setAccesos] = useState<RegistroAcceso[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorPantalla, setErrorPantalla] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [soloAlertas, setSoloAlertas] = useState(false);

  useEffect(() => {
    let montado = true;

    const cargar = async (session: any) => {
      if (!montado) return;
      const emailActual = session?.user?.email?.toLowerCase().trim();
      if (!session || emailActual !== CORREO_SUPERADMIN) {
        setErrorPantalla(`Acceso exclusivo para ${CORREO_SUPERADMIN}.`);
        setCargando(false);
        return;
      }

      try {
        const res = await fetch("/api/admin/accesos", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al consultar accesos.");
        if (montado) setAccesos(data.accesos || []);
      } catch (err: any) {
        if (montado) setErrorPantalla(err.message);
      } finally {
        if (montado) setCargando(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) cargar(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) cargar(session);
    });

    return () => {
      montado = false;
      subscription.unsubscribe();
    };
  }, []);

  const accesosFiltrados = accesos.filter((item) => {
    if (soloAlertas && !item.alerta_sospechosa) return false;
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      item.email.toLowerCase().includes(q) ||
      (item.nombre_completo || "").toLowerCase().includes(q) ||
      (item.institucion || "").toLowerCase().includes(q) ||
      item.ip.toLowerCase().includes(q) ||
      item.ciudad.toLowerCase().includes(q)
    );
  });

  const totalAlertas = accesos.filter((a) => a.alerta_sospechosa).length;

  if (cargando) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#4b4c99] via-indigo-900 to-[#313270] text-white flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 border-4 border-[#f6c358] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-xs font-black uppercase tracking-widest">Cargando Auditoría de Accesos...</p>
      </div>
    );
  }

  if (errorPantalla) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-[32px] p-8 border-2 border-[#de5860]/30 shadow-lg text-center">
          <h2 className="text-lg font-black text-[#de5860] mb-2">Acceso Restringido</h2>
          <p className="text-xs font-semibold text-slate-600 mb-6">{errorPantalla}</p>
          <a
            href="/login"
            style={{ backgroundColor: "#4b4c99" }}
            className="inline-block px-6 py-3 text-white rounded-2xl font-black text-xs uppercase tracking-wider"
          >
            Ir al Login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Cabecera */}
        <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-sm border border-slate-200/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/iconos/logo educament amarillo@8x.png"
              alt="Logo Educamet"
              className="h-12 w-auto object-contain"
            />
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-[#4b4c99]">
                Seguridad y Auditoría • {CORREO_SUPERADMIN}
              </span>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">
                Monitor de Ubicación y Sesiones
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/admin/aprobaciones"
              className="px-4 py-2.5 bg-[#4b4c99]/10 hover:bg-[#4b4c99]/20 text-[#4b4c99] rounded-2xl text-xs font-black uppercase tracking-wider transition"
            >
              Aprobaciones
            </a>
            <a
              href="/admin/dashboard"
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition"
            >
              Dashboard
            </a>
          </div>
        </div>

        {/* Barra de búsqueda y filtro de alertas */}
        <div className="bg-white rounded-[32px] p-5 shadow-sm border border-slate-200/80 flex flex-col sm:flex-row gap-4 justify-between items-center">
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por docente, correo, institución, IP o ciudad..."
            className="w-full sm:max-w-md p-3.5 border-2 border-slate-100 rounded-2xl text-xs font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:border-[#4b4c99] outline-none transition"
          />

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              onClick={() => setSoloAlertas(!soloAlertas)}
              className={`px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-wider border transition cursor-pointer ${
                soloAlertas
                  ? "bg-[#de5860] text-white border-[#de5860]"
                  : "bg-[#de5860]/10 text-[#de5860] border-[#de5860]/30 hover:bg-[#de5860]/20"
              }`}
            >
              Alertas de Mal Uso ({totalAlertas})
            </button>
          </div>
        </div>

        {/* Tabla de Auditoría */}
        <div className="bg-white rounded-[32px] shadow-sm border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="p-4">Fecha y Hora</th>
                <th className="p-4">Usuario / Institución</th>
                <th className="p-4">Ubicación e IP</th>
                <th className="p-4">Dispositivo</th>
                <th className="p-4 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accesosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-400 font-bold">
                    No se encontraron registros de acceso con ese filtro.
                  </td>
                </tr>
              ) : (
                accesosFiltrados.map((item) => (
                  <tr
                    key={item.id}
                    className={item.alerta_sospechosa ? "bg-rose-50/60" : "hover:bg-slate-50/70"}
                  >
                    <td className="p-4 whitespace-nowrap font-semibold text-slate-600">
                      {new Date(item.created_at).toLocaleString("es-EC", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="p-4">
                      <p className="font-black text-slate-800">
                        {item.nombre_completo || item.email}
                      </p>
                      <p className="text-[11px] text-slate-500 font-semibold">{item.email}</p>
                      {item.institucion && (
                        <p className="text-[10px] text-[#4b4c99] font-bold mt-0.5">{item.institucion}</p>
                      )}
                    </td>
                    <td className="p-4">
                      <p className="font-black text-slate-800">
                        {item.ciudad}
                        {item.region ? `, ${item.region}` : ""} ({item.pais})
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">{item.ip}</p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-slate-700">{item.dispositivo}</p>
                      <p className="text-[11px] text-slate-400 font-semibold">{item.navegador}</p>
                    </td>
                    <td className="p-4 text-center">
                      {item.alerta_sospechosa ? (
                        <span className="px-3 py-1 rounded-xl text-[10px] font-black uppercase bg-[#de5860] text-white inline-block">
                          Uso Compartido Detectado
                        </span>
                      ) : item.estado === "EXITOSO" ? (
                        <span className="px-3 py-1 rounded-xl text-[10px] font-black uppercase bg-[#45b3a5]/15 text-[#2e857a] inline-block">
                          Exitoso
                        </span>
                      ) : (
                        <span
                          title={item.motivo_fallo || "Intento fallido"}
                          className="px-3 py-1 rounded-xl text-[10px] font-black uppercase bg-amber-100 text-amber-800 inline-block"
                        >
                          Fallido
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}