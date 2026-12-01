"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const CORREO_SUPERADMIN = "ferchoplay002@gmail.com";

interface Solicitud {
  id: string;
  nombres: string;
  apellidos: string;
  cedula: string;
  email: string;
  institucion: string;
  celular: string;
  plan: string;
  metodo_pago: string;
  comprobante_url: string;
  referencia_pago: string;
  created_at: string;
}

export default function AdminAprobacionesPage() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorPantalla, setErrorPantalla] = useState<string | null>(null);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [imagenAmpliada, setImagenAmpliada] = useState<string | null>(null);

  useEffect(() => {
    let montado = true;

    const cargarConSesion = async (session: any) => {
      if (!montado) return;

      const emailActual = session?.user?.email?.toLowerCase().trim();
      if (!session || emailActual !== CORREO_SUPERADMIN) {
        setErrorPantalla(
          `Sesión no válida para esta ruta (${emailActual || "sin sesión"}). Inicia sesión con ${CORREO_SUPERADMIN}.`
        );
        setCargando(false);
        return;
      }

      setAccessToken(session.access_token);

      try {
        const res = await fetch("/api/admin/solicitudes", {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });

        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          if (montado) {
            setErrorPantalla(
              `Respuesta inesperada del servidor (HTTP ${res.status}). Verifica app/api/admin/solicitudes/route.ts.`
            );
          }
          return;
        }

        const data = await res.json();
        if (!montado) return;

        if (!res.ok) {
          setErrorPantalla(data.error || "El servidor rechazó la consulta.");
        } else {
          setSolicitudes(data.solicitudes || []);
        }
      } catch (err: any) {
        if (montado) setErrorPantalla(err.message || "Error de red.");
      } finally {
        if (montado) setCargando(false);
      }
    };

    // 1. Intentar leer la sesión actual
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        cargarConSesion(session);
      }
    });

    // 2. Escuchar cuando Supabase termine de hidratar la sesión desde localStorage
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        cargarConSesion(session);
      } else if (montado) {
        setCargando(false);
        setErrorPantalla("No se detectó sesión activa. Vuelve a iniciar sesión.");
      }
    });

    return () => {
      montado = false;
      subscription.unsubscribe();
    };
  }, []);

  const gestionarSolicitud = async (solicitudId: string, accion: "APROBAR" | "RECHAZAR") => {
    if (!accessToken) return;
    const confirmar = confirm(
      accion === "APROBAR"
        ? "¿Confirmas que el pago ingresó a tu cuenta y deseas crear este usuario?"
        : "¿Seguro que deseas rechazar esta solicitud?"
    );
    if (!confirmar) return;

    setProcesandoId(solicitudId);
    try {
      const res = await fetch("/api/admin/solicitudes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ solicitudId, accion }),
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      alert(data.mensaje);
      setSolicitudes((prev) => prev.filter((s) => s.id !== solicitudId));
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setProcesandoId(null);
    }
  };

  if (cargando) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#4b4c99] via-indigo-900 to-[#313270] text-white flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 border-4 border-[#f6c358] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-xs font-black uppercase tracking-widest text-white/90">
          Verificando credenciales de administrador...
        </p>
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
      <div className="max-w-6xl mx-auto">
        {/* Cabecera Institucional */}
        <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-sm border border-slate-200/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div className="flex items-center gap-4">
            <img
              src="/iconos/logo educament amarillo@8x.png"
              alt="Logo Educamet"
              className="h-12 w-auto object-contain"
            />
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-[#4b4c99]">
                Panel Superadmin • {CORREO_SUPERADMIN}
              </span>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">
                Aprobación de Pagos y Registros
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="bg-[#4b4c99]/10 text-[#4b4c99] px-4 py-2 rounded-2xl text-xs font-black uppercase tracking-wider">
              Pendientes: {solicitudes.length}
            </span>
            <a
              href="/admin/dashboard"
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition"
            >
              Ir al Dashboard
            </a>
          </div>
        </div>

        {solicitudes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-[32px] p-12 text-center shadow-sm">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#45b3a5]/15 text-[#2e857a] flex items-center justify-center">
              <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
            <h2 className="text-xl font-black text-slate-800">Sin solicitudes pendientes</h2>
            <p className="text-slate-500 text-xs font-semibold mt-1">
              No hay comprobantes de pago por revisar en este momento.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {solicitudes.map((sol) => (
              <div
                key={sol.id}
                className="bg-white border border-slate-200/90 rounded-[32px] p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-4">
                    <div>
                      <h2 className="font-black text-base text-slate-800 leading-snug">
                        {sol.nombres} {sol.apellidos}
                      </h2>
                      <p className="text-xs font-semibold text-slate-500">
                        {sol.institucion || "Docente Independiente"}
                      </p>
                    </div>
                    <span className="px-3 py-1 bg-[#f6c358]/30 text-slate-900 rounded-xl text-[11px] font-black uppercase shrink-0">
                      {sol.plan === "anual" ? "Anual ($90)" : "Mensual ($10)"}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 border border-slate-100 p-4 rounded-2xl mb-4">
                    <p><strong className="text-slate-800">Cédula:</strong> {sol.cedula}</p>
                    <p><strong className="text-slate-800">Correo:</strong> {sol.email}</p>
                    <p><strong className="text-slate-800">Canal:</strong> {sol.metodo_pago}</p>
                    <p>
                      <strong className="text-slate-800">Referencia:</strong>{" "}
                      <span className="text-[#4b4c99] font-mono font-bold">{sol.referencia_pago}</span>
                    </p>
                    <p>
                      <strong className="text-slate-800">WhatsApp:</strong>{" "}
                      <a
                        href={`https://wa.me/593${sol.celular.replace(/^0/, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-600 font-bold underline"
                      >
                        {sol.celular} (Contactar)
                      </a>
                    </p>
                  </div>

                  {sol.comprobante_url && (
                    <div className="mb-5">
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                        Comprobante (clic para ampliar)
                      </p>
                      <img
                        src={sol.comprobante_url}
                        alt="Comprobante de pago"
                        onClick={() => setImagenAmpliada(sol.comprobante_url)}
                        className="w-full h-44 object-cover rounded-2xl border border-slate-200 cursor-zoom-in hover:opacity-90 transition"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    onClick={() => gestionarSolicitud(sol.id, "RECHAZAR")}
                    disabled={procesandoId === sol.id}
                    className="py-3 bg-[#de5860]/10 hover:bg-[#de5860]/20 border border-[#de5860]/30 text-[#de5860] rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
                  >
                    Rechazar
                  </button>
                  <button
                    onClick={() => gestionarSolicitud(sol.id, "APROBAR")}
                    disabled={procesandoId === sol.id}
                    style={{ backgroundColor: "#45b3a5" }}
                    className="py-3 hover:opacity-95 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-sm transition cursor-pointer"
                  >
                    {procesandoId === sol.id ? "Creando..." : "Aprobar y Crear"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {imagenAmpliada && (
        <div
          onClick={() => setImagenAmpliada(null)}
          className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6 z-50 cursor-zoom-out"
        >
          <img
            src={imagenAmpliada}
            alt="Comprobante ampliado"
            className="max-h-[90vh] max-w-full rounded-3xl shadow-2xl border-4 border-white/20"
          />
        </div>
      )}
    </div>
  );
}