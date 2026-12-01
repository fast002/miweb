"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const CORREOS_SUPERADMIN = ["ferchoplay002@gmail.com", "ferchopla002@gmail.com"];

interface SolicitudCredito {
  id: string;
  docente_id: string;
  docente_nombre: string | null;
  docente_email: string;
  cantidad_creditos: number;
  precio_unitario: number;
  monto_total: number;
  metodo_pago: string;
  referencia_pago: string;
  comprobante_url: string;
  estado: string;
  created_at: string;
}

export default function AdminCreditosPage() {
  const [solicitudes, setSolicitudes] = useState<SolicitudCredito[]>([]);
  const [cargando, setCargando] = useState(true);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [errorPantalla, setErrorPantalla] = useState<string | null>(null);
  const [tokenActual, setTokenActual] = useState<string>("");
  const [imagenAmpliada, setImagenAmpliada] = useState<string | null>(null);
  const [alerta, setAlerta] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);

  // Estados para acreditación manual directa por correo
  const [emailManual, setEmailManual] = useState("");
  const [cantidadManual, setCantidadManual] = useState(20);
  const [asignandoManual, setAsignandoManual] = useState(false);

  const cargarSolicitudes = async (token: string) => {
    try {
      const res = await fetch("/api/creditos", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al consultar solicitudes de créditos.");
      setSolicitudes(data.solicitudes || []);
    } catch (err: any) {
      setErrorPantalla(err.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    let montado = true;

    const init = async (session: any) => {
      if (!montado) return;
      const email = (session?.user?.email || "").toLowerCase().trim();
      if (!session || !CORREOS_SUPERADMIN.includes(email)) {
        setErrorPantalla("Acceso exclusivo para Superadministrador.");
        setCargando(false);
        return;
      }
      setTokenActual(session.access_token);
      await cargarSolicitudes(session.access_token);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) init(session);
      else {
        setCargando(false);
        setErrorPantalla("No hay sesión activa.");
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) init(session);
    });

    return () => {
      montado = false;
      subscription.unsubscribe();
    };
  }, []);

  const procesarSolicitud = async (solicitudId: string, accion: "APROBAR" | "RECHAZAR") => {
    if (accion === "RECHAZAR" && !confirm("¿Confirmas rechazar esta solicitud de compra de créditos?")) {
      return;
    }

    setProcesandoId(solicitudId);
    setAlerta(null);

    try {
      const res = await fetch("/api/creditos", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenActual}`,
        },
        body: JSON.stringify({ solicitudId, accion }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al procesar la solicitud.");

      setAlerta({ tipo: "exito", texto: data.mensaje });
      setSolicitudes((prev) => prev.filter((s) => s.id !== solicitudId));
    } catch (err: any) {
      setAlerta({ tipo: "error", texto: err.message });
    } finally {
      setProcesandoId(null);
    }
  };

  const handleAsignarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailManual.trim() || cantidadManual < 1) return;

    setAsignandoManual(true);
    setAlerta(null);

    try {
      const res = await fetch("/api/creditos", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenActual}`,
        },
        body: JSON.stringify({
          accion: "ASIGNAR_MANUAL",
          emailDocente: emailManual.trim().toLowerCase(),
          cantidadManual: Number(cantidadManual),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al acreditar cupos.");

      setAlerta({ tipo: "exito", texto: data.mensaje });
      setEmailManual("");
      setCantidadManual(20);
    } catch (err: any) {
      setAlerta({ tipo: "error", texto: err.message });
    } finally {
      setAsignandoManual(false);
    }
  };

  if (cargando) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 border-4 border-[#4b4c99] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-xs font-black uppercase tracking-widest text-slate-600">
          Cargando Solicitudes de Créditos IA...
        </p>
      </div>
    );
  }

  if (errorPantalla) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-[32px] p-8 border-2 border-[#de5860]/30 shadow-lg text-center">
          <h2 className="text-lg font-black text-[#de5860] mb-2">Acceso Restringido</h2>
          <p className="text-xs font-semibold text-slate-600 mb-6">{errorPantalla}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Modal Vista Previa Comprobante */}
      {imagenAmpliada && (
        <div
          onClick={() => setImagenAmpliada(null)}
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[32px] p-4 max-w-2xl w-full shadow-2xl space-y-3"
          >
            <div className="flex justify-between items-center px-2">
              <span className="text-xs font-black uppercase text-slate-700">
                Comprobante de Pago de Créditos IA
              </span>
              <button
                onClick={() => setImagenAmpliada(null)}
                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-black text-slate-700 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <img
              src={imagenAmpliada}
              alt="Comprobante ampliado"
              className="w-full max-h-[75vh] object-contain rounded-2xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>
      )}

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
              Control de Consumo IA • $0.15 USD por planificación
            </span>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">
              Aprobación de Créditos Extra
            </h1>
          </div>
        </div>

        <span className="px-4 py-2 bg-[#f6c358]/25 text-slate-900 rounded-2xl text-xs font-black uppercase tracking-wider">
          Pendientes: {solicitudes.length}
        </span>
      </div>

      {alerta && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border ${
            alerta.tipo === "exito"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          {alerta.texto}
        </div>
      )}

      {/* Acreditación Manual Directa por Correo */}
      <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-200/80">
        <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3">
          Acreditar Cupos Manualmente a un Docente
        </h2>
        <form onSubmit={handleAsignarManual} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
              Correo Electrónico del Docente
            </label>
            <input
              type="email"
              required
              value={emailManual}
              onChange={(e) => setEmailManual(e.target.value)}
              placeholder="docente@ejemplo.com"
              className="w-full p-3 border-2 border-slate-200 rounded-2xl text-xs font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:border-[#4b4c99] outline-none transition"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
              Cantidad de Planificaciones (+Cupos)
            </label>
            <input
              type="number"
              min={1}
              max={1000}
              required
              value={cantidadManual}
              onChange={(e) => setCantidadManual(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full p-3 border-2 border-slate-200 rounded-2xl text-xs font-black text-slate-900 bg-slate-50 focus:bg-white focus:border-[#4b4c99] outline-none transition"
            />
          </div>

          <button
            type="submit"
            disabled={asignandoManual}
            style={{ backgroundColor: "#4b4c99" }}
            className="w-full py-3.5 px-5 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
          >
            {asignandoManual ? "Acreditando..." : "Sumar Créditos"}
          </button>
        </form>
      </div>

      {/* Listado de Compras Pendientes de Verificación */}
      {solicitudes.length === 0 ? (
        <div className="bg-white rounded-[32px] p-12 text-center border border-slate-200/80 shadow-sm">
          <p className="text-sm font-black text-slate-700">
            No hay compras de créditos pendientes de verificación.
          </p>
          <p className="text-xs font-semibold text-slate-400 mt-1">
            Cuando un docente envíe un comprobante para ampliar su cupo mensual, aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {solicitudes.map((sol) => (
            <div
              key={sol.id}
              className="bg-white rounded-[32px] p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-800">
                      {sol.docente_nombre || "Docente"}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500">{sol.docente_email}</p>
                  </div>
                  <span className="px-3 py-1 bg-[#f6c358]/30 text-slate-900 rounded-xl text-[11px] font-black uppercase shrink-0">
                    +{sol.cantidad_creditos} Cupos (${Number(sol.monto_total).toFixed(2)})
                  </span>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-1 text-xs text-slate-600">
                  <p>
                    <strong className="text-slate-800">Canal:</strong>{" "}
                    {sol.metodo_pago === "DEUNA_QR" ? "QR DeUna (Banco Pichincha)" : "Transferencia Bancaria"}
                  </p>
                  <p>
                    <strong className="text-slate-800">Comprobante N.°:</strong>{" "}
                    <span className="font-mono font-bold text-[#4b4c99]">{sol.referencia_pago}</span>
                  </p>
                  <p>
                    <strong className="text-slate-800">Tarifa:</strong> {sol.cantidad_creditos} × $
                    {Number(sol.precio_unitario).toFixed(2)} ={" "}
                    <strong className="text-emerald-700">${Number(sol.monto_total).toFixed(2)} USD</strong>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(sol.created_at).toLocaleString("es-EC", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </p>
                </div>

                {/* Vista previa del comprobante */}
                <div
                  onClick={() => setImagenAmpliada(sol.comprobante_url)}
                  className="relative group rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-100 h-44 cursor-pointer"
                >
                  <img
                    src={sol.comprobante_url}
                    alt={`Comprobante ${sol.referencia_pago}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                    <span className="px-3 py-1.5 bg-white text-slate-900 rounded-xl text-[11px] font-black uppercase">
                      Ampliar Comprobante
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  onClick={() => procesarSolicitud(sol.id, "RECHAZAR")}
                  disabled={procesandoId === sol.id}
                  className="py-3 px-3 bg-rose-50 hover:bg-rose-100 text-[#de5860] rounded-2xl font-black text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
                >
                  Rechazar
                </button>
                <button
                  onClick={() => procesarSolicitud(sol.id, "APROBAR")}
                  disabled={procesandoId === sol.id}
                  style={{ backgroundColor: "#45b3a5", color: "#0f2925" }}
                  className="py-3 px-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-xs hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                >
                  {procesandoId === sol.id ? "Procesando..." : `Aprobar (+${sol.cantidad_creditos})`}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}