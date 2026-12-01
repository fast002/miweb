"use client";

import React, { useState } from "react";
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

  return (
    <main className="relative flex min-h-screen items-center justify-center p-4 py-10 overflow-hidden bg-gradient-to-br from-[#4b4c99] via-indigo-900 to-[#313270]">
      {/* Destellos ambientales idénticos al Login */}
      <div className="absolute top-10 left-10 w-72 h-72 bg-[#f6c358]/30 rounded-full blur-2xl pointer-events-none animate-pulse"></div>
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-[#45b3a5]/25 rounded-full blur-3xl pointer-events-none"></div>

      <div className="relative w-full max-w-2xl bg-white/90 p-7 sm:p-9 rounded-[40px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3),inset_0_2px_6px_rgba(255,255,255,0.8)] border-4 border-white/60 transition-all duration-300 z-10">
        {/* Encabezado con Logo Educamet */}
        <div className="text-center mb-6 flex flex-col items-center">
          <div className="p-4 bg-white rounded-3xl shadow-[inset_0_2px_4px_rgba(0,0,0,0.04),0_8px_16px_rgba(0,0,0,0.08)] border-2 border-slate-100 mb-3">
            <img
              src="/iconos/logo educament amarillo@8x.png"
              alt="Logo Educamet"
              className="h-20 w-auto object-contain drop-shadow-sm"
            />
          </div>
          <h1 className="text-xl font-black text-slate-800 tracking-tight">Crear Cuenta Docente</h1>
          <p className="text-xs text-slate-500 font-bold mt-0.5">
            Completa tus datos y adjunta tu comprobante de pago para solicitar acceso
          </p>
        </div>

        {error && (
          <div className="p-3.5 mb-5 rounded-2xl text-xs font-bold bg-[#de5860]/15 text-[#de5860] border-2 border-[#de5860]/30 shadow-[inset_0_1px_2px_rgba(255,255,255,0.5)] flex items-start gap-2.5">
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <span className="leading-snug flex-1">{error}</span>
          </div>
        )}

        {mensajeExito ? (
          <div className="p-6 bg-[#45b3a5]/15 border-2 border-[#45b3a5]/40 rounded-3xl text-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.6)]">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#45b3a5]/20 text-[#2e857a] flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-lg font-black text-slate-800 mb-2">Solicitud en Revisión</h2>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed mb-5">{mensajeExito}</p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={`https://wa.me/593996299273?text=${mensajeWhatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition"
              >
                Notificar Pago por WhatsApp
              </a>
              <a
                href="/login"
                style={{ backgroundColor: "#4b4c99" }}
                className="px-6 py-3.5 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-[0_10px_25px_rgba(75,76,153,0.35)] border-2 border-white/20 hover:opacity-95 transition"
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
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Nombres
                </label>
                <input
                  required
                  placeholder="Ej. Juan Miguel"
                  value={form.nombres}
                  onChange={(e) => setForm({ ...form, nombres: e.target.value })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Apellidos
                </label>
                <input
                  required
                  placeholder="Ej. Pérez López"
                  value={form.apellidos}
                  onChange={(e) => setForm({ ...form, apellidos: e.target.value })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
                />
              </div>
            </div>

            {/* Cédula y Celular */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Cédula de Identidad
                </label>
                <input
                  required
                  maxLength={10}
                  inputMode="numeric"
                  placeholder="030XXXXXXX"
                  value={form.cedula}
                  onChange={(e) => setForm({ ...form, cedula: e.target.value.replace(/\D/g, "") })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Celular / WhatsApp
                </label>
                <input
                  required
                  maxLength={10}
                  inputMode="numeric"
                  placeholder="099XXXXXXX"
                  value={form.celular}
                  onChange={(e) => setForm({ ...form, celular: e.target.value.replace(/\D/g, "") })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
                />
              </div>
            </div>

            {/* Institución Educativa */}
            <div>
              <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                Unidad Educativa / Institución
              </label>
              <input
                required
                placeholder="Ej. Unidad Educativa 16 de Abril"
                value={form.institucion}
                onChange={(e) => setForm({ ...form, institucion: e.target.value })}
                className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
              />
            </div>

            {/* Correo y Contraseña */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Correo Electrónico
                </label>
                <input
                  required
                  type="email"
                  placeholder="docente@ejemplo.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Contraseña de Acceso
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
                />
              </div>
            </div>

            {/* Selección de Plan y Método de Pago */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Plan de Suscripción
                </label>
                <select
                  value={form.plan}
                  onChange={(e) => setForm({ ...form, plan: e.target.value })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06)] focus:bg-white focus:border-[#4b4c99] outline-none transition cursor-pointer"
                >
                  <option value="mensual">Plan Mensual — $10.00</option>
                  <option value="anual">Plan Anual — $60.00</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Método de Pago
                </label>
                <select
                  value={form.metodoPago}
                  onChange={(e) => setForm({ ...form, metodoPago: e.target.value })}
                  className="w-full p-3.5 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06)] focus:bg-white focus:border-[#4b4c99] outline-none transition cursor-pointer"
                >
                  <option value="TRANSFERENCIA">1. Transferencia Bancaria Directa</option>
                  <option value="DEUNA_QR">2. Pago QR DeUna (Banco Pichincha)</option>
                </select>
              </div>
            </div>

            {/* Panel Condicional de Pago */}
            <div className="p-4 sm:p-5 bg-[#f6c358]/15 border-2 border-[#f6c358]/50 rounded-3xl space-y-4 shadow-[inset_0_1px_3px_rgba(255,255,255,0.7)]">
              {form.metodoPago === "TRANSFERENCIA" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-[#4b4c99] text-white px-4 py-2.5 rounded-2xl shadow-sm">
                    <span className="text-xs font-black uppercase tracking-wider">Cuentas de Ahorro</span>
                    <span className="text-xs font-black bg-[#f6c358] text-slate-900 px-2.5 py-0.5 rounded-lg">
                      Monto: {montoTexto}
                    </span>
                  </div>

                  {/* Grilla con todas las cuentas bancarias */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {CUENTAS_AHORRO.map((cuenta) => (
                      <div
                        key={cuenta.numero}
                        className="bg-white/95 border border-slate-200/90 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-sm hover:border-[#4b4c99]/40 transition"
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
                          className="shrink-0 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-100 hover:bg-[#4b4c99] text-slate-600 hover:text-white transition cursor-pointer"
                          title="Copiar número de cuenta"
                        >
                          {cuentaCopiada === cuenta.numero ? "Copiado" : "Copiar"}
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Datos del Beneficiario */}
                  <div className="bg-white/95 border border-slate-200 rounded-2xl p-3.5 text-xs text-slate-700 space-y-1 shadow-sm">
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
                  <div className="bg-white p-3 rounded-2xl w-56 h-56 mx-auto shadow-md border border-slate-200 flex items-center justify-center">
                    <img
                      src="/qr-deuna-educamet.png"
                      alt="QR DeUna Banco Pichincha"
                      className="w-full h-full object-contain rounded-xl"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Número de Comprobante / Referencia
                </label>
                <input
                  required
                  placeholder="Ej. 00482910"
                  value={form.referenciaPago}
                  onChange={(e) => setForm({ ...form, referenciaPago: e.target.value })}
                  className="w-full p-3 border-2 border-white rounded-2xl text-sm font-semibold text-slate-800 bg-white/90 focus:border-[#4b4c99] outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 ml-1">
                  Adjuntar Captura del Pago (JPG o PNG, máx. 5MB)
                </label>
                <input
                  required
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleArchivoChange}
                  className="w-full text-xs font-semibold text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-[#4b4c99] file:text-white hover:file:opacity-90 cursor-pointer"
                />
              </div>
            </div>

            {/* Botón Principal de Envío */}
            <button
              type="submit"
              disabled={cargando}
              style={{ backgroundColor: "#45b3a5" }}
              className="w-full py-4 text-white rounded-2xl font-black text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-all duration-200 cursor-pointer shadow-[0_10px_25px_rgba(69,179,165,0.35),inset_0_2px_4px_rgba(255,255,255,0.3)] border-2 border-white/20 mt-2 flex items-center justify-center gap-2"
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

        {/* Enlace de regreso al Login */}
        <div className="mt-6 pt-4 border-t-2 border-slate-100 text-center flex flex-col gap-2">
          <a
            href="/login"
            className="text-xs font-black text-[#4b4c99] hover:underline inline-flex items-center justify-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            Ya tengo una cuenta, volver al Login
          </a>
          <p className="text-[10px] text-slate-400 font-bold">
            Plataforma Segura • Currículo Nacional del Ecuador
          </p>
        </div>
      </div>
    </main>
  );
}