'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'

const REQUISITOS_SEGURIDAD = [
  {
    badge: 'SEGURIDAD DE ACCESO',
    titulo: 'Protege tu cuenta institucional',
    sub: 'Define una clave única que combine mayúsculas, minúsculas, números y símbolos.',
  },
  {
    badge: 'DATOS ACADÉMICOS',
    titulo: 'Resguardo de información',
    sub: 'Mantén a salvo notas, asistencia, planificaciones y reportes de tus estudiantes.',
  },
  {
    badge: 'USO PERSONAL',
    titulo: 'Credenciales intransferibles',
    sub: 'Evita compartir tu contraseña y cámbiala periódicamente si lo consideras necesario.',
  },
]

export default function CambiarPasswordPage() {
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [verPassword, setVerPassword] = useState(false)
  const [verConfirmar, setVerConfirmar] = useState(false)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [slideActivo, setSlideActivo] = useState(0)

  // Animación de apertura al mismo estilo del Login y Registro
  const [mostrarAnimacion, setMostrarAnimacion] = useState(true)
  const [saliendoAnimacion, setSaliendoAnimacion] = useState(false)
  const [contenidoVisible, setContenidoVisible] = useState(false)

  useEffect(() => {
    const timerSlide = setInterval(() => {
      setSlideActivo((prev) => (prev + 1) % REQUISITOS_SEGURIDAD.length)
    }, 4500)

    const timerSalida = setTimeout(() => {
      setSaliendoAnimacion(true)
      setContenidoVisible(true)
    }, 850)

    const timerFin = setTimeout(() => {
      setMostrarAnimacion(false)
    }, 1500)

    return () => {
      clearInterval(timerSlide)
      clearTimeout(timerSalida)
      clearTimeout(timerFin)
    }
  }, [])

  const omitirAnimacion = () => {
    setSaliendoAnimacion(true)
    setContenidoVisible(true)
    setTimeout(() => setMostrarAnimacion(false), 300)
  }

  // Validación estricta: mínimo 10 caracteres, mayúscula, minúscula, número y carácter especial
  const validarClaveSegura = (pwd: string) => {
    const tieneMinimo = pwd.length >= 10
    const tieneMayuscula = /[A-Z]/.test(pwd)
    const tieneMinuscula = /[a-z]/.test(pwd)
    const tieneNumero = /[0-9]/.test(pwd)
    const tieneEspecial = /[!@#$%^&*(),.?":{}|<>]/.test(pwd)

    // Rechazar claves comunes o débiles
    const clavesComunes = ['1234567890', 'password123', 'educamet2026', 'admin12345']
    if (clavesComunes.includes(pwd.toLowerCase())) return false

    return tieneMinimo && tieneMayuscula && tieneMinuscula && tieneNumero && tieneEspecial
  }

  const handleGuardarNuevaClave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    const pwdLimpia = nuevaPassword.trim()
    const confLimpia = confirmarPassword.trim()

    if (pwdLimpia !== confLimpia) {
      setError('Las contraseñas no coinciden.')
      return
    }

    if (!validarClaveSegura(pwdLimpia)) {
      setError('La contraseña debe tener al menos 10 caracteres, una letra mayúscula, una letra minúscula, un número y un carácter especial.')
      return
    }

    setCargando(true)

    try {
      const { data: { user }, error: sessionError } = await supabase.auth.getUser()

      if (sessionError || !user) {
        throw new Error('Sesión expirada o no autorizada. Por favor, vuelve a iniciar sesión.')
      }

      const { error: authError } = await supabase.auth.updateUser({
        password: pwdLimpia,
        data: { requiere_cambio_password: false }
      })

      if (authError) throw authError

      const { data: perfilDocente } = await supabase
        .from('docentes')
        .update({
          requiere_cambio_password: false,
          requiere_cambio_clave: false,
          intentos_fallidos: 0,
          cuenta_bloqueada_hasta: null
        })
        .or(`id.eq.${user.id},email.ilike.${user.email}`)
        .select('rol')
        .maybeSingle()

      await supabase
        .from('estudiante_representantes')
        .update({
          requiere_cambio_password: false,
          intentos_fallidos: 0,
          cuenta_bloqueada_hasta: null
        })
        .or(`user_id.eq.${user.id},email.ilike.${user.email}`)

      const rol = (perfilDocente?.rol || '').toLowerCase().trim()
      if (rol.includes('rector') || rol.includes('vicerrector') || rol.includes('director')) {
        window.location.href = '/rector'
      } else if (rol === 'inspector') {
        window.location.href = '/inspector'
      } else if (rol === 'secretaria') {
        window.location.href = '/secretaria'
      } else if (rol === 'docente') {
        window.location.href = '/docente'
      } else {
        window.location.href = '/padres'
      }

    } catch (err: any) {
      console.error('Error al cambiar contraseña:', err)
      setError(err.message || 'Error al actualizar contraseña por motivos de seguridad.')
      setCargando(false)
    }
  }

  const puntoActual = REQUISITOS_SEGURIDAD[slideActivo]

  return (
    <main className="min-h-screen w-full bg-gradient-to-br from-[#2a2663] via-[#221e54] to-[#191642] flex items-center justify-center p-0 sm:p-6 font-sans selection:bg-[#f6c358] selection:text-[#262161] relative overflow-x-hidden">
      <style>{`
        @keyframes iconoAparecePwd {
          0% { opacity: 0; transform: scale(0.75) translateY(10px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes revelarTextoPwd {
          0% { opacity: 0; clip-path: inset(0 100% 0 0); transform: translateX(-8px); }
          100% { opacity: 1; clip-path: inset(0 0 0 0); transform: translateX(0); }
        }
        @keyframes subtituloAparecePwd {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes panelEntraPwd {
          0% { opacity: 0; transform: translateY(20px) scale(0.985); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .pwd-icono-1 {
          animation: iconoAparecePwd 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .pwd-marca-2 {
          opacity: 0;
          animation: revelarTextoPwd 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.22s forwards;
        }
        .pwd-sub-3 {
          opacity: 0;
          animation: subtituloAparecePwd 0.4s ease-out 0.4s forwards;
        }
        .pwd-panel-entra {
          animation: panelEntraPwd 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* ANIMACIÓN DE APERTURA POR ETAPAS */}
      {mostrarAnimacion && (
        <div
          onClick={omitirAnimacion}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#17143b] via-[#201c52] to-[#131030] text-white px-6 text-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
            saliendoAnimacion ? 'opacity-0 -translate-y-8 scale-105 pointer-events-none' : 'opacity-100 translate-y-0 scale-100'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <div className="pwd-icono-1 w-24 h-24 rounded-[28px] bg-white p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] flex items-center justify-center shrink-0">
              <img
                src="/iconos/logo educament amarillo@8x.png"
                alt="Logo Educamet"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="text-center sm:text-left">
              <p className="pwd-marca-2 text-3xl sm:text-4xl font-black tracking-tight text-white">
                educa<span className="text-[#f6c358]">met</span>
              </p>
              <p className="pwd-sub-3 text-xs text-indigo-200/85 font-medium mt-1">
                Actualización de seguridad.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* CONTENEDOR PRINCIPAL */}
      <div
        className={`w-full max-w-5xl bg-white sm:rounded-[36px] shadow-[0_28px_70px_-15px_rgba(8,6,28,0.65)] border border-indigo-400/20 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px] ${
          contenidoVisible ? 'pwd-panel-entra' : 'opacity-0'
        }`}
      >
        {/* =================================================================
            PANEL IZQUIERDO DE MARCA Y SEGURIDAD
            ================================================================= */}
        <section className="lg:col-span-5 bg-gradient-to-b from-[#4b4c99] via-[#3c3d82] to-[#2b2c63] text-white p-8 sm:p-10 flex flex-col justify-between items-center text-center relative">
          <div className="w-full flex items-center justify-between text-[11px]">
            <span className="px-3 py-1 rounded-full bg-white/12 text-indigo-100 font-bold tracking-wide">
              Educamet SGA
            </span>
            <span className="px-3 py-1 rounded-full bg-[#f6c358] text-[#262161] font-black uppercase tracking-wider text-[10px]">
              Seguridad
            </span>
          </div>

          <div className="my-8 flex flex-col items-center space-y-4">
            <div className="w-24 h-24 rounded-[28px] bg-white p-3.5 shadow-[0_14px_30px_rgba(16,13,56,0.45)] flex items-center justify-center transition-transform duration-300 hover:scale-105">
              <img
                src="/iconos/logo educament amarillo@8x.png"
                alt="Logo Educamet"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                educa<span className="text-[#f6c358]">met</span>
              </h2>
              <p className="text-xs text-indigo-200 font-medium">
                ayudando a la educación.
              </p>
            </div>

            <p className="text-xs text-indigo-100/90 max-w-xs leading-relaxed pt-1">
              Crea una contraseña fuerte para proteger tu cuenta y acceder a tu panel.
            </p>
          </div>

          <div className="w-full space-y-3">
            <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-2xl p-4 text-left transition-all duration-300">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#f6c358]">
                  {puntoActual.badge}
                </span>
                <div className="flex items-center gap-1">
                  {REQUISITOS_SEGURIDAD.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideActivo(idx)}
                      aria-label={`Consejo ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        slideActivo === idx ? 'w-5 bg-[#f6c358]' : 'w-1.5 bg-white/35'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <p className="font-extrabold text-xs text-white">{puntoActual.titulo}</p>
              <p className="text-[11px] text-indigo-100/85 mt-0.5 leading-snug">{puntoActual.sub}</p>
            </div>
          </div>
        </section>

        {/* =================================================================
            PANEL DERECHO: FORMULARIO DE CAMBIO DE CONTRASEÑA
            ================================================================= */}
        <section className="lg:col-span-7 bg-white rounded-t-[32px] lg:rounded-t-none -mt-6 lg:mt-0 p-7 sm:p-12 flex flex-col justify-between">
          <div className="max-w-md w-full mx-auto space-y-5">
            <div>
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-[#4b4c99] font-extrabold text-[10px] uppercase tracking-wider mb-2.5">
                <span className="w-2 h-2 rounded-full bg-[#45b3a5]" />
                Protección de Cuenta
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Crear Nueva Contraseña
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Por seguridad, define una contraseña robusta para proteger tu cuenta institucional.
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-start gap-2.5">
                <svg className="w-4 h-4 shrink-0 mt-0.5 text-[#de5860]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <span className="leading-snug flex-1">{error}</span>
              </div>
            )}

            <form onSubmit={handleGuardarNuevaClave} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider">
                    Nueva Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => setVerPassword(!verPassword)}
                    className="text-[11px] font-bold text-[#4b4c99] hover:underline cursor-pointer"
                  >
                    {verPassword ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <input
                  type={verPassword ? 'text' : 'password'}
                  required
                  value={nuevaPassword}
                  onChange={(e) => setNuevaPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                    nuevaPassword
                      ? 'bg-indigo-50/40 border-[#4b4c99]/70'
                      : 'bg-white border-slate-300 hover:border-slate-400'
                  } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                />

                {/* Guía visual de pautas para el usuario */}
                <div className="mt-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1 text-[10.5px] font-bold">
                  <p className={nuevaPassword.length >= 10 ? 'text-emerald-600' : 'text-slate-500'}>
                    {nuevaPassword.length >= 10 ? '✓' : '•'} Mínimo 10 caracteres
                  </p>
                  <p className={/[A-Z]/.test(nuevaPassword) ? 'text-emerald-600' : 'text-slate-500'}>
                    {/[A-Z]/.test(nuevaPassword) ? '✓' : '•'} Al menos una letra mayúscula
                  </p>
                  <p className={/[a-z]/.test(nuevaPassword) ? 'text-emerald-600' : 'text-slate-500'}>
                    {/[a-z]/.test(nuevaPassword) ? '✓' : '•'} Al menos una letra minúscula
                  </p>
                  <p className={/[0-9]/.test(nuevaPassword) ? 'text-emerald-600' : 'text-slate-500'}>
                    {/[0-9]/.test(nuevaPassword) ? '✓' : '•'} Al menos un número
                  </p>
                  <p className={/[!@#$%^&*(),.?":{}|<>]/.test(nuevaPassword) ? 'text-emerald-600' : 'text-slate-500'}>
                    {/[!@#$%^&*(),.?":{}|<>]/.test(nuevaPassword) ? '✓' : '•'} Al menos un carácter especial (!@#$%^&*)
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider">
                    Confirmar Nueva Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => setVerConfirmar(!verConfirmar)}
                    className="text-[11px] font-bold text-[#4b4c99] hover:underline cursor-pointer"
                  >
                    {verConfirmar ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <input
                  type={verConfirmar ? 'text' : 'password'}
                  required
                  value={confirmarPassword}
                  onChange={(e) => setConfirmarPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                    confirmarPassword
                      ? 'bg-indigo-50/40 border-[#4b4c99]/70'
                      : 'bg-white border-slate-300 hover:border-slate-400'
                  } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                />
              </div>

              <button
                type="submit"
                disabled={cargando}
                style={{ backgroundColor: '#4b4c99' }}
                className="w-full py-3.5 px-5 text-white rounded-2xl font-black text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer shadow-md mt-2"
              >
                {cargando ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Actualizando clave...
                  </span>
                ) : (
                  'Actualizar e Ingresar al Sistema'
                )}
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <p className="text-[11px] text-slate-400 font-bold">
              Plataforma Segura • Currículo Nacional del Ecuador
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}