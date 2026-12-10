"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const CUENTAS_AHORRO = [
  { entidad: "COOPERATIVA JEP", numero: "406161358000", color: "#56a832" },
  { entidad: "BANCO AUSTRO", numero: "3000910057", color: "#143475" },
  { entidad: "CB COOPERATIVA", numero: "020101041676", color: "#2d8a4e" },
  { entidad: "JARDÍN AZUAYO", numero: "2888410", color: "#007a3d" },
  { entidad: "BANCO PICHINCHA", numero: "2202202117", color: "#d4a017" },
  { entidad: "BAN GUAYAQUIL", numero: "0026627384", color: "#c2185b" },
  { entidad: "PRODUBANCO", numero: "20059569563", color: "#006633" },
];

const PUNTOS_PLANES = [
  {
    badge: "PLAN MENSUAL • $10.00",
    titulo: "Acceso completo mes a mes",
    sub: "Planificador IA, calificaciones, asistencia, disciplina y reportes PDF.",
  },
  {
    badge: "PLAN ANUAL • $60.00",
    titulo: "Ahorra durante todo el año lectivo",
    sub: "Ideal para docentes e instituciones que buscan continuidad todo el ciclo.",
  },
  {
    badge: "ACTIVACIÓN VERIFICADA",
    titulo: "Revisión rápida de tu comprobante",
    sub: "Sube tu captura de transferencia o QR DeUna y notifica por WhatsApp.",
  },
];

export default function RegistroPage() {
  const [form, setForm] = useState({
    nombres: "",
    apellidos: "",
    cedula: "",
    email: "",
    password: "",
    institucion: "",
    celular: "",
    plan: "mensual",
    metodoPago: "TRANSFERENCIA",
    referenciaPago: "",
  });

  const [archivoComprobante, setArchivoComprobante] = useState<File | null>(null);
  const [cargando, setCargando] = useState(false);
  const [mensajeExito, setMensajeExito] = useState("");
  const [error, setError] = useState("");
  const [cuentaCopiada, setCuentaCopiada] = useState<string | null>(null);
  const [slideActivo, setSlideActivo] = useState(0);

  // Animación de apertura al estilo del login
  const [mostrarAnimacion, setMostrarAnimacion] = useState(true);
  const [saliendoAnimacion, setSaliendoAnimacion] = useState(false);
  const [contenidoVisible, setContenidoVisible] = useState(false);

  useEffect(() => {
    const timerSlide = setInterval(() => {
      setSlideActivo((prev) => (prev + 1) % PUNTOS_PLANES.length);
    }, 4500);

    const timerSalida = setTimeout(() => {
      setSaliendoAnimacion(true);
      setContenidoVisible(true);
    }, 850);

    const timerFin = setTimeout(() => {
      setMostrarAnimacion(false);
    }, 1500);

    return () => {
      clearInterval(timerSlide);
      clearTimeout(timerSalida);
      clearTimeout(timerFin);
    };
  }, []);

  const omitirAnimacion = () => {
    setSaliendoAnimacion(true);
    setContenidoVisible(true);
    setTimeout(() => setMostrarAnimacion(false), 300);
  };

  const copiarNumeroCuenta = (numero: string) => {
    navigator.clipboard.writeText(numero);
    setCuentaCopiada(numero);
    setTimeout(() => setCuentaCopiada(null), 2000);
  };

  const handleArchivoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setArchivoComprobante(null);
      return;
    }

    // Filtro de seguridad: solo imágenes reales y máximo 5MB
    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (!tiposPermitidos.includes(file.type)) {
      setError("Formato no válido. Sube una captura en JPG, PNG o WEBP.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("La imagen del comprobante no debe superar los 5 MB.");
      e.target.value = "";
      return;
    }

    setError("");
    setArchivoComprobante(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    setError("");

    try {
      if (!/^\d{10}$/.test(form.cedula.trim())) {
        throw new Error("La cédula de identidad debe tener exactamente 10 dígitos numéricos.");
      }

      if (!/^09\d{8}$/.test(form.celular.trim())) {
        throw new Error("Ingresa un número de celular ecuatoriano válido (10 dígitos, ej. 099XXXXXXX).");
      }

      if (form.referenciaPago.trim().length < 4) {
        throw new Error("Ingresa el número completo de comprobante o referencia bancaria.");
      }

      if (!archivoComprobante) {
        throw new Error("Es obligatorio adjuntar la captura del comprobante de pago.");
      }

      // 1. Subir comprobante al bucket controlado de Supabase Storage
      const extension = archivoComprobante.name.split(".").pop()?.toLowerCase() || "png";
      const nombreArchivo = `${Date.now()}-${form.cedula.trim()}-${Math.random()
        .toString(36)
        .substring(2, 7)}.${extension}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("comprobantes")
        .upload(nombreArchivo, archivoComprobante, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        throw new Error("No se pudo subir la imagen del comprobante. Inténtalo nuevamente.");
      }

      const { data: publicUrl } = supabase.storage
        .from("comprobantes")
        .getPublicUrl(uploadData.path);

      // 2. Enviar solicitud al servidor (nunca crea el usuario directamente)
      const res = await fetch("/api/registro/solicitar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          nombres: form.nombres.trim(),
          apellidos: form.apellidos.trim(),
          cedula: form.cedula.trim(),
          celular: form.celular.trim(),
          institucion: form.institucion.trim(),
          referenciaPago: form.referenciaPago.trim(),
          email: form.email.trim().toLowerCase(),
          comprobanteUrl: publicUrl.publicUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al registrar la solicitud.");

      setMensajeExito(
        "Solicitud enviada correctamente. Nuestro equipo verificará tu comprobante de pago antes de habilitar tu usuario y contraseña en el sistema."
      );
    } catch (err: any) {
      setError(err.message || "Ocurrió un error en el registro.");
    } finally {
      setCargando(false);
    }
  };

  const montoTexto = form.plan === "anual" ? "$60.00" : "$10.00";
  const mensajeWhatsapp = encodeURIComponent(
    `Hola Educamet, acabo de registrar mi solicitud de acceso (${form.nombres} ${form.apellidos} - ${form.email}) en el Plan ${form.plan.toUpperCase()} (${montoTexto}). Método: ${form.metodoPago === "TRANSFERENCIA" ? "Transferencia Bancaria" : "QR DeUna"}. Comprobante #${form.referenciaPago}.`
  );

  const puntoActual = PUNTOS_PLANES[slideActivo];

  return (
    <main className="min-h-screen w-full bg-gradient-to-br from-[#2a2663] via-[#221e54] to-[#191642] flex items-center justify-center p-0 sm:p-6 font-sans selection:bg-[#f6c358] selection:text-[#262161] relative overflow-x-hidden">
      <style>{`
        @keyframes iconoApareceReg {
          0% { opacity: 0; transform: scale(0.75) translateY(10px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes revelarTextoReg {
          0% { opacity: 0; clip-path: inset(0 100% 0 0); transform: translateX(-8px); }
          100% { opacity: 1; clip-path: inset(0 0 0 0); transform: translateX(0); }
        }
        @keyframes subtituloApareceReg {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes formularioEntraReg {
          0% { opacity: 0; transform: translateY(20px) scale(0.985); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .reg-icono-1 {
          animation: iconoApareceReg 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .reg-marca-2 {
          opacity: 0;
          animation: revelarTextoReg 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.22s forwards;
        }
        .reg-sub-3 {
          opacity: 0;
          animation: subtituloApareceReg 0.4s ease-out 0.4s forwards;
        }
        .reg-panel-entra {
          animation: formularioEntraReg 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* ANIMACIÓN DE APERTURA POR ETAPAS */}
      {mostrarAnimacion && (
        <div
          onClick={omitirAnimacion}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#17143b] via-[#201c52] to-[#131030] text-white px-6 text-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
            saliendoAnimacion ? "opacity-0 -translate-y-8 scale-105 pointer-events-none" : "opacity-100 translate-y-0 scale-100"
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <div className="reg-icono-1 w-24 h-24 rounded-[28px] bg-white p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] flex items-center justify-center shrink-0">
              <img
                src="/iconos/logo educament amarillo@8x.png"
                alt="Logo Educamet"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="text-center sm:text-left">
              <p className="reg-marca-2 text-3xl sm:text-4xl font-black tracking-tight text-white">
                educa<span className="text-[#f6c358]">met</span>
              </p>
              <p className="reg-sub-3 text-xs text-indigo-200/85 font-medium mt-1">
                Registro docente e institucional.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* CONTENEDOR PRINCIPAL */}
      <div
        className={`w-full max-w-6xl bg-white sm:rounded-[36px] shadow-[0_28px_70px_-15px_rgba(8,6,28,0.65)] border border-indigo-400/20 overflow-hidden grid grid-cols-1 lg:grid-cols-12 ${
          contenidoVisible ? "reg-panel-entra" : "opacity-0"
        }`}
      >
        {/* =================================================================
            PANEL IZQUIERDO DE MARCA Y PLANES
            ================================================================= */}
        <section className="lg:col-span-4 bg-gradient-to-b from-[#4b4c99] via-[#3c3d82] to-[#2b2c63] text-white p-7 sm:p-8 flex flex-col justify-between items-center text-center relative">
          <div className="w-full flex items-center justify-between text-[11px]">
            <span className="px-3 py-1 rounded-full bg-white/12 text-indigo-100 font-bold tracking-wide">
              Educamet SGA
            </span>
            <span className="px-3 py-1 rounded-full bg-[#f6c358] text-[#262161] font-black uppercase tracking-wider text-[10px]">
              Ecuador
            </span>
          </div>

          <div className="my-6 flex flex-col items-center space-y-3.5">
            <div className="w-20 h-20 rounded-[24px] bg-white p-3 shadow-[0_14px_30px_rgba(16,13,56,0.45)] flex items-center justify-center transition-transform duration-300 hover:scale-105">
              <img
                src="/iconos/logo educament amarillo@8x.png"
                alt="Logo Educamet"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="space-y-0.5">
              <h1 className="text-2xl font-black tracking-tight text-white">
                educa<span className="text-[#f6c358]">met</span>
              </h1>
              <p className="text-xs text-indigo-200 font-medium">
                ayudando a la educación.
              </p>
            </div>

            <p className="text-xs text-indigo-100/90 max-w-xs leading-relaxed">
              Solicita tu cuenta docente y adjunta tu comprobante para activar el sistema.
            </p>

            <div className="px-4 py-2 rounded-2xl bg-[#f6c358] text-[#262161] font-black text-xs uppercase tracking-wider shadow-sm">
              Plan seleccionado: {montoTexto}
            </div>
          </div>

          <div className="w-full space-y-3">
            <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-2xl p-4 text-left transition-all duration-300">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#f6c358]">
                  {puntoActual.badge}
                </span>
                <div className="flex items-center gap-1">
                  {PUNTOS_PLANES.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideActivo(idx)}
                      aria-label={`Información ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        slideActivo === idx ? "w-5 bg-[#f6c358]" : "w-1.5 bg-white/35"
                      }`}
                    />
                  ))}
                </div>
              </div>
              <p className="font-extrabold text-xs text-white">{puntoActual.titulo}</p>
              <p className="text-[11px] text-indigo-100/85 mt-0.5 leading-snug">{puntoActual.sub}</p>
            </div>

            <a
              href="/login"
              className="w-full py-2.5 px-4 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-white/20 font-bold text-xs text-center block transition"
            >
              ← Ya tengo cuenta, ir al Login
            </a>
          </div>
        </section>

        {/* =================================================================
            PANEL DERECHO: FORMULARIO DE REGISTRO
            ================================================================= */}
        <section className="lg:col-span-8 bg-white rounded-t-[32px] lg:rounded-t-none -mt-6 lg:mt-0 p-6 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="mb-6">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-[#4b4c99] font-extrabold text-[10px] uppercase tracking-wider mb-2">
                <span className="w-2 h-2 rounded-full bg-[#45b3a5]" />
                Solicitud de Acceso Docente
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Crear Cuenta Docente
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Completa tus datos y adjunta tu comprobante de pago para solicitar acceso.
              </p>
            </div>

            {error && (
              <div className="p-3.5 mb-5 rounded-2xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-start gap-2.5">
                <svg className="w-4 h-4 shrink-0 mt-0.5 text-[#de5860]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <span className="leading-snug flex-1">{error}</span>
              </div>
            )}

            {mensajeExito ? (
              <div className="p-6 bg-emerald-50/80 border-2 border-emerald-200 rounded-3xl text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#45b3a5]/15 text-[#2e857a] flex items-center justify-center">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="text-lg font-black text-slate-900">Solicitud en Revisión</h3>
                <p className="text-xs font-semibold text-slate-600 leading-relaxed max-w-lg mx-auto">
                  {mensajeExito}
                </p>

                <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                  <a
                    href={`https://wa.me/593996299273?text=${mensajeWhatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ backgroundColor: "#45b3a5" }}
                    className="px-6 py-3.5 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-sm hover:opacity-95 transition"
                  >
                    Notificar Pago por WhatsApp
                  </a>
                  <a
                    href="/login"
                    style={{ backgroundColor: "#4b4c99" }}
                    className="px-6 py-3.5 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-sm hover:opacity-95 transition"
                  >
                    Volver al Inicio de Sesión
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Nombres y Apellidos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Nombres
                    </label>
                    <input
                      required
                      placeholder="Ej. Juan Miguel"
                      value={form.nombres}
                      onChange={(e) => setForm({ ...form, nombres: e.target.value })}
                      className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                        form.nombres ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                      } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Apellidos
                    </label>
                    <input
                      required
                      placeholder="Ej. Pérez López"
                      value={form.apellidos}
                      onChange={(e) => setForm({ ...form, apellidos: e.target.value })}
                      className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                        form.apellidos ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                      } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                    />
                  </div>
                </div>

                {/* Cédula y Celular */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Cédula de Identidad
                    </label>
                    <input
                      required
                      maxLength={10}
                      inputMode="numeric"
                      placeholder="030XXXXXXX"
                      value={form.cedula}
                      onChange={(e) => setForm({ ...form, cedula: e.target.value.replace(/\D/g, "") })}
                      className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                        form.cedula ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                      } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Celular / WhatsApp
                    </label>
                    <input
                      required
                      maxLength={10}
                      inputMode="numeric"
                      placeholder="099XXXXXXX"
                      value={form.celular}
                      onChange={(e) => setForm({ ...form, celular: e.target.value.replace(/\D/g, "") })}
                      className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                        form.celular ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                      } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                    />
                  </div>
                </div>

                {/* Institución Educativa */}
                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                    Unidad Educativa / Institución
                  </label>
                  <input
                    required
                    placeholder="Ej. Unidad Educativa 16 de Abril"
                    value={form.institucion}
                    onChange={(e) => setForm({ ...form, institucion: e.target.value })}
                    className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                      form.institucion ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                    } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                  />
                </div>

                {/* Correo y Contraseña */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Correo Electrónico
                    </label>
                    <input
                      required
                      type="email"
                      placeholder="docente@ejemplo.com"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                        form.email ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                      } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Contraseña de Acceso
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      placeholder="Mínimo 6 caracteres"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                        form.password ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300 hover:border-slate-400"
                      } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                    />
                  </div>
                </div>

                {/* Selección de Plan y Método de Pago */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Plan de Suscripción
                    </label>
                    <select
                      value={form.plan}
                      onChange={(e) => setForm({ ...form, plan: e.target.value })}
                      className="w-full px-4 py-3 border-2 border-slate-300 rounded-2xl text-sm font-bold text-slate-900 bg-white focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20 outline-none transition cursor-pointer"
                    >
                      <option value="mensual">Plan Mensual — $10.00</option>
                      <option value="anual">Plan Anual — $60.00</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Método de Pago
                    </label>
                    <select
                      value={form.metodoPago}
                      onChange={(e) => setForm({ ...form, metodoPago: e.target.value })}
                      className="w-full px-4 py-3 border-2 border-slate-300 rounded-2xl text-sm font-bold text-slate-900 bg-white focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20 outline-none transition cursor-pointer"
                    >
                      <option value="TRANSFERENCIA">1. Transferencia Bancaria Directa</option>
                      <option value="DEUNA_QR">2. Pago QR DeUna (Banco Pichincha)</option>
                    </select>
                  </div>
                </div>

                {/* Panel Condicional de Pago */}
                <div className="p-4 sm:p-5 bg-slate-50 border-2 border-slate-200 rounded-3xl space-y-4">
                  {form.metodoPago === "TRANSFERENCIA" ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between bg-[#4b4c99] text-white px-4 py-2.5 rounded-2xl">
                        <span className="text-xs font-black uppercase tracking-wider">Cuentas de Ahorro</span>
                        <span className="text-xs font-black bg-[#f6c358] text-[#262161] px-2.5 py-0.5 rounded-lg">
                          Monto: {montoTexto}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {CUENTAS_AHORRO.map((cuenta) => (
                          <div
                            key={cuenta.numero}
                            className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center justify-between gap-2 hover:border-[#4b4c99]/50 transition"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: cuenta.color }}
                                ></span>
                                <p className="text-[11px] font-black text-slate-800 truncate">{cuenta.entidad}</p>
                              </div>
                              <p className="text-sm font-mono font-black text-[#4b4c99] tracking-tight mt-0.5">
                                {cuenta.numero}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => copiarNumeroCuenta(cuenta.numero)}
                              className="shrink-0 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-100 hover:bg-[#4b4c99] text-slate-700 hover:text-white transition cursor-pointer"
                              title="Copiar número de cuenta"
                            >
                              {cuentaCopiada === cuenta.numero ? "Copiado" : "Copiar"}
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 text-xs text-slate-700 space-y-1">
                        <p>
                          <span className="font-black text-slate-900">Beneficiario:</span> Romulo Fernando Urgilez Siguencia
                        </p>
                        <p>
                          <span className="font-black text-slate-900">Cédula:</span>{" "}
                          <span className="font-mono font-bold">0350106142</span>
                        </p>
                        <p>
                          <span className="font-black text-slate-900">Correo:</span>{" "}
                          <span className="font-semibold text-[#4b4c99]">educametcap@gmail.com</span>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-700 font-bold leading-relaxed">
                        Abre tu app <span className="text-[#4b4c99] font-black">DeUna o Banca Móvil Pichincha</span>, escanea el código QR y paga el valor exacto de{" "}
                        <span className="text-[#4b4c99] font-black">{montoTexto}</span> a nombre de{" "}
                        <span className="font-black">Romulo Fernando Urgilez Siguencia</span>:
                      </p>
                      <div className="bg-white p-3 rounded-2xl w-56 h-56 mx-auto shadow-sm border border-slate-200 flex items-center justify-center">
                        <img
                          src="/qr-deuna-educamet.png"
                          alt="QR DeUna Banco Pichincha"
                          className="w-full h-full object-contain rounded-xl"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                        Número de Comprobante / Referencia
                      </label>
                      <input
                        required
                        placeholder="Ej. 00482910"
                        value={form.referenciaPago}
                        onChange={(e) => setForm({ ...form, referenciaPago: e.target.value })}
                        className={`w-full px-4 py-3 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 ${
                          form.referenciaPago ? "bg-indigo-50/40 border-[#4b4c99]/70" : "bg-white border-slate-300"
                        } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                        Adjuntar Captura (JPG/PNG, máx. 5MB)
                      </label>
                      <input
                        required
                        type="file"
                        accept="image/png, image/jpeg, image/jpg, image/webp"
                        onChange={handleArchivoChange}
                        className="w-full text-xs font-semibold text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-[#4b4c99] file:text-white hover:file:opacity-90 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* Botón Principal de Envío */}
                <button
                  type="submit"
                  disabled={cargando}
                  style={{ backgroundColor: "#45b3a5" }}
                  className="w-full py-3.5 px-5 text-white rounded-2xl font-black text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer shadow-md mt-2 flex items-center justify-center gap-2"
                >
                  {cargando ? (
                    "Verificando y Enviando..."
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                      </svg>
                      Enviar Comprobante y Solicitar Acceso
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <a
              href="/login"
              className="font-black text-[#4b4c99] hover:underline inline-flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              Ya tengo una cuenta, volver al Login
            </a>
            <span className="text-[11px] text-slate-400 font-bold">
              Plataforma Segura • Currículo Nacional del Ecuador
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}