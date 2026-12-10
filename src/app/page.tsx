'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'

const PUNTOS_CLAVE = [
  {
    badge: 'PLANIFICACIÓN IA',
    titulo: 'Semanas listas en segundos',
    sub: 'Eliges la competencia y la IA arma la secuencia DUA y ERCA.',
  },
  {
    badge: 'NOTAS Y REPORTES',
    titulo: 'Promedios y PDF al instante',
    sub: 'Calificaciones por categorías, sábanas e informes trimestrales.',
  },
  {
    badge: 'ALERTAS TEMPRANAS',
    titulo: 'Refuerzo oportuno en el aula',
    sub: 'Identifica promedios bajos, asistencia y disciplina en un clic.',
  },
]

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [verPassword, setVerPassword] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [slideActivo, setSlideActivo] = useState(0)

  // Animación por etapas: ícono -> texto progresivo -> salida hacia el login escalonado
  const [mostrarAnimacion, setMostrarAnimacion] = useState(true)
  const [saliendoAnimacion, setSaliendoAnimacion] = useState(false)
  const [loginVisible, setLoginVisible] = useState(false)

  useEffect(() => {
    const timerSlide = setInterval(() => {
      setSlideActivo((prev) => (prev + 1) % PUNTOS_CLAVE.length)
    }, 4500)

    const timerSalida = setTimeout(() => {
      setSaliendoAnimacion(true)
      setLoginVisible(true)
    }, 950)

    const timerFin = setTimeout(() => {
      setMostrarAnimacion(false)
    }, 1600)

    return () => {
      clearInterval(timerSlide)
      clearTimeout(timerSalida)
      clearTimeout(timerFin)
    }
  }, [])

  const omitirAnimacion = () => {
    setSaliendoAnimacion(true)
    setLoginVisible(true)
    setTimeout(() => setMostrarAnimacion(false), 300)
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setMensaje(null)
    setCargando(true)

    const emailLimpio = email.trim().toLowerCase()
    const passwordLimpia = password.trim()

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailLimpio,
          password: passwordLimpia,
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Correo o contraseña incorrectos.')
      }

      const { error: clientAuthError } = await supabase.auth.signInWithPassword({
        email: emailLimpio,
        password: passwordLimpia,
      })

      if (clientAuthError) {
        throw new Error('No se pudo sincronizar la sesión en el navegador.')
      }

      if (data.perfil) {
        localStorage.setItem('usuario', JSON.stringify(data.perfil))
        if (data.perfil.institucion_id) {
          localStorage.setItem('institucion_id', data.perfil.institucion_id)
        } else {
          localStorage.removeItem('institucion_id')
        }
      }

      window.location.replace(data.redirectUrl || '/docente')
    } catch (err: any) {
      setMensaje(err.message || 'Error al iniciar sesión.')
      setCargando(false)
    }
  }

  const puntoActual = PUNTOS_CLAVE[slideActivo]

  return (
    <main className="min-h-screen w-full bg-gradient-to-br from-[#2a2663] via-[#221e54] to-[#191642] flex items-center justify-center p-0 sm:p-6 font-sans selection:bg-[#f6c358] selection:text-[#262161] relative overflow-hidden">
      <style>{`
        @keyframes iconoAparece {
          0% { opacity: 0; transform: scale(0.75) translateY(10px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes revelarTexto {
          0% { opacity: 0; clip-path: inset(0 100% 0 0); transform: translateX(-8px); }
          100% { opacity: 1; clip-path: inset(0 0 0 0); transform: translateX(0); }
        }
        @keyframes subtituloAparece {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes formularioEntra {
          0% { opacity: 0; transform: translateY(22px) scale(0.98); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .icono-etapa-1 {
          animation: iconoAparece 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .marca-etapa-2 {
          opacity: 0;
          animation: revelarTexto 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.25s forwards;
        }
        .sub-etapa-3 {
          opacity: 0;
          animation: subtituloAparece 0.4s ease-out 0.45s forwards;
        }
        .login-escalonado {
          animation: formularioEntra 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .campo-stagger-1 {
          opacity: 0;
          animation: subtituloAparece 0.45s ease-out 0.12s forwards;
        }
        .campo-stagger-2 {
          opacity: 0;
          animation: subtituloAparece 0.45s ease-out 0.22s forwards;
        }
        .campo-stagger-3 {
          opacity: 0;
          animation: subtituloAparece 0.45s ease-out 0.32s forwards;
        }
      `}</style>

      {/* APERTURA POR PARTES: ÍCONO -> NOMBRE PROGRESIVO -> DESLIZAMIENTO */}
      {mostrarAnimacion && (
        <div
          onClick={omitirAnimacion}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#17143b] via-[#201c52] to-[#131030] text-white px-6 text-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
            saliendoAnimacion ? 'opacity-0 -translate-y-8 scale-105 pointer-events-none' : 'opacity-100 translate-y-0 scale-100'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <div className="icono-etapa-1 w-24 h-24 rounded-[28px] bg-white p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] flex items-center justify-center shrink-0">
              <img
                src="/iconos/logo educament amarillo@8x.png"
                alt="Logo Educamet"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="text-center sm:text-left">
              <p className="marca-etapa-2 text-3xl sm:text-4xl font-black tracking-tight text-white">
                educa<span className="text-[#f6c358]">met</span>
              </p>
              <p className="sub-etapa-3 text-xs text-indigo-200/85 font-medium mt-1">
                ayudando a la educación.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* CONTENEDOR PRINCIPAL CON ENTRADA ELEGANTE */}
      <div
        className={`w-full max-w-5xl bg-white sm:rounded-[36px] shadow-[0_28px_70px_-15px_rgba(8,6,28,0.65)] border border-indigo-400/20 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px] ${
          loginVisible ? 'login-escalonado' : 'opacity-0'
        }`}
      >

        {/* =================================================================
            CABECERA / PANEL DE MARCA CON LOGO CENTRADO
            ================================================================= */}
        <section className="lg:col-span-5 bg-gradient-to-b from-[#4b4c99] via-[#3c3d82] to-[#2b2c63] text-white p-8 sm:p-10 flex flex-col justify-between items-center text-center relative">
          <div className="w-full flex items-center justify-between text-[11px]">
            <span className="px-3 py-1 rounded-full bg-white/12 text-indigo-100 font-bold tracking-wide">
              Educamet SGA
            </span>
            <span className="px-3 py-1 rounded-full bg-[#f6c358] text-[#262161] font-black uppercase tracking-wider text-[10px]">
              Ecuador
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
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                educa<span className="text-[#f6c358]">met</span>
              </h1>
              <p className="text-xs text-indigo-200 font-medium">
                ayudando a la educación.
              </p>
            </div>

            <p className="text-xs text-indigo-100/90 max-w-xs leading-relaxed pt-1">
              Planifica en minutos, gestiona calificaciones, asistencia y alertas académicas en un solo espacio.
            </p>
          </div>

          <div className="w-full space-y-3">
            <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-2xl p-4 text-left transition-all duration-300">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#f6c358]">
                  {puntoActual.badge}
                </span>
                <div className="flex items-center gap-1">
                  {PUNTOS_CLAVE.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideActivo(idx)}
                      aria-label={`Beneficio ${idx + 1}`}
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

            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href="/registro"
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#f6c358] hover:bg-[#f8cc70] text-[#262161] font-black text-[11px] uppercase tracking-wider text-center transition"
              >
                Planes desde $10
              </a>
              <a
                href="https://wa.me/593996299273?text=Hola%20Educamet,%20deseo%20activar%20mi%20prueba%20de%201%20d%C3%ADa."
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-white/20 font-bold text-[11px] text-center transition"
              >
                Prueba 1 día →
              </a>
            </div>
          </div>
        </section>

        {/* =================================================================
            PANEL DE INICIO DE SESIÓN CON ENTRADA ESCALONADA
            ================================================================= */}
        <section className="lg:col-span-7 bg-white rounded-t-[32px] lg:rounded-t-none -mt-6 lg:mt-0 p-7 sm:p-12 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div className={loginVisible ? 'campo-stagger-1' : ''}>
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-[#4b4c99] font-extrabold text-[10px] uppercase tracking-wider mb-2.5">
                <span className="w-2 h-2 rounded-full bg-[#45b3a5]" />
                Acceso Docente e Institucional
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Iniciar sesión
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Ingresa tus credenciales para acceder a tu panel educativo.
              </p>
            </div>

            {mensaje && (
              <div className="p-3.5 rounded-2xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-start gap-2.5">
                <svg className="w-4 h-4 shrink-0 mt-0.5 text-[#de5860]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <span className="leading-snug flex-1">{mensaje}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className={`space-y-4 ${loginVisible ? 'campo-stagger-2' : ''}`}>
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu.correo@ejemplo.com"
                  className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                    email
                      ? 'bg-indigo-50/40 border-[#4b4c99]/70'
                      : 'bg-white border-slate-300 hover:border-slate-400'
                  } focus:bg-indigo-50/50 focus:border-[#4b4c99] focus:ring-4 focus:ring-[#4b4c99]/20`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider">
                    Contraseña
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
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold text-slate-950 border-2 outline-none transition-all placeholder-slate-400 shadow-2xs ${
                    password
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
                    Verificando acceso...
                  </span>
                ) : (
                  'Ingresar al Sistema'
                )}
              </button>
            </form>

            <div className={`pt-4 border-t border-slate-100 space-y-3 ${loginVisible ? 'campo-stagger-3' : ''}`}>
              <p className="text-center text-xs font-semibold text-slate-600">
                ¿Aún no tienes cuenta?{' '}
                <a
                  href="/registro"
                  className="text-[#4b4c99] font-black underline decoration-2 underline-offset-2 hover:text-[#262161]"
                >
                  Regístrate aquí
                </a>
              </p>

              <a
                href="https://chat.whatsapp.com/Fs49dOVrZ8g2rfd3JYVFxE"
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: '#45b3a5' }}
                className="w-full py-3 px-4 text-white rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:opacity-95 transition cursor-pointer shadow-xs"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.124-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                </svg>
                Canal Oficial de WhatsApp
              </a>
            </div>
          </div>
        </section>

      </div>
    </main>
  )
}