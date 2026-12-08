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

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideActivo((prev) => (prev + 1) % PUNTOS_CLAVE.length)
    }, 4500)
    return () => clearInterval(timer)
  }, [])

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
    <main className="min-h-screen w-full bg-[#3B358A] flex items-center justify-center p-4 sm:p-8 font-sans selection:bg-[#f6c358] selection:text-[#262161]">
      {/* Contenedor Clay Principal sobre fondo morado institucional */}
      <div className="w-full max-w-4xl bg-[#433E96] rounded-[44px] p-3.5 sm:p-5 border-2 border-[#5954B2] shadow-[20px_24px_50px_rgba(16,13,56,0.65),inset_0_4px_10px_rgba(255,255,255,0.18),inset_0_-6px_14px_rgba(22,18,68,0.55)] grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        
        {/* =================================================================
            BLOQUE IZQUIERDO: PIEZA CLAY EN ÍNDIGO EDUCAMET
            ================================================================= */}
        <section className="lg:col-span-6 bg-[#4b4c99] rounded-[34px] p-7 sm:p-9 text-white flex flex-col justify-between border-2 border-[#6365bd] shadow-[0_18px_36px_-10px_rgba(16,13,56,0.55),inset_0_6px_14px_rgba(255,255,255,0.25),inset_0_-8px_16px_rgba(28,29,74,0.5)]">
          {/* Cabecera Marca */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-3 bg-[#3c3d82] px-4 py-2.5 rounded-2xl shadow-[inset_0_3px_6px_rgba(20,21,58,0.5),0_2px_4px_rgba(255,255,255,0.12)]">
              <div className="bg-white p-1.5 rounded-xl shadow-[0_4px_10px_rgba(0,0,0,0.18),inset_0_2px_4px_rgba(255,255,255,1)]">
                <img
                  src="/iconos/logo educament amarillo@8x.png"
                  alt="Logo Educamet"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <div>
                <span className="block font-black text-base tracking-tight leading-none text-white">
                  educa<span className="text-[#f6c358]">met</span>
                </span>
                <span className="text-[10px] text-indigo-200 font-semibold">
                  ayudando a la educación.
                </span>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-[#f6c358] text-[#262161] font-black text-[10px] uppercase tracking-wider shadow-[0_6px_14px_rgba(20,21,58,0.35),inset_0_2px_4px_rgba(255,255,255,0.8)]">
              Ecuador
            </span>
          </div>

          {/* Titular Principal */}
          <div className="my-6 space-y-3.5">
            <a
              href="/registro"
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#f6c358] hover:bg-[#f8cc70] text-[#262161] font-black text-xs sm:text-sm uppercase tracking-wider border-2 border-[#fde09b] shadow-[0_10px_22px_-4px_rgba(246,195,88,0.5),inset_0_3px_5px_rgba(255,255,255,0.85),inset_0_-3px_5px_rgba(184,128,18,0.3)] transition-all active:scale-[0.98]"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-[#262161]" />
              <span>Planes desde $10 dólares</span>
            </a>

            <h1 className="text-3xl sm:text-[34px] font-black leading-[1.12] tracking-tight text-white">
              Planifica y califica{' '}
              <span className="text-[#f6c358]">en minutos</span>, no en horas.
            </h1>
            <p className="text-xs text-indigo-100/90 font-medium leading-relaxed">
              Currículo Priorizado, notas, sábanas e informes trimestrales en un solo lugar.
            </p>
          </div>

          {/* Cápsula Clay interna rotativa */}
          <div className="space-y-4">
            <div className="bg-[#5657a8] rounded-[26px] p-5 border border-[#6e70c4] shadow-[0_12px_24px_-6px_rgba(22,23,66,0.45),inset_0_4px_8px_rgba(255,255,255,0.22),inset_0_-5px_10px_rgba(28,29,74,0.45)] transition-all duration-300">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#f6c358]">
                  ✓ {puntoActual.badge}
                </span>
                <div className="flex items-center gap-1.5">
                  {PUNTOS_CLAVE.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideActivo(idx)}
                      aria-label={`Beneficio ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        slideActivo === idx
                          ? 'w-6 bg-[#f6c358]'
                          : 'w-2 bg-[#37387a] hover:bg-white/40'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <p className="font-extrabold text-sm text-white">{puntoActual.titulo}</p>
              <p className="text-xs text-indigo-100 mt-1 font-medium leading-relaxed">{puntoActual.sub}</p>
            </div>

            {/* Botón Clay Prueba 1 día */}
            <a
              href="https://wa.me/593996299273?text=Hola%20Educamet,%20deseo%20activar%20mi%20prueba%20de%201%20d%C3%ADa."
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-5 rounded-2xl bg-[#f6c358] hover:bg-[#f8cc70] text-[#262161] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-[0_12px_22px_-6px_rgba(20,21,58,0.5),inset_0_4px_6px_rgba(255,255,255,0.85),inset_0_-4px_6px_rgba(184,128,18,0.28)]"
            >
              Activa tu prueba de 1 día →
            </a>
          </div>
        </section>

        {/* =================================================================
            BLOQUE DERECHO: FORMULARIO CLAY CLARO Y TÁCTIL
            ================================================================= */}
        <section className="lg:col-span-6 bg-[#F7F8FD] rounded-[34px] p-6 sm:p-8 flex flex-col justify-center border-2 border-white shadow-[0_18px_36px_-10px_rgba(16,13,56,0.5),inset_0_6px_12px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(75,76,153,0.12)]">
          <div className="mb-5">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECEEF9] text-[#4b4c99] font-extrabold text-[10px] uppercase tracking-wider mb-3 shadow-[inset_0_2px_4px_rgba(255,255,255,1),0_4px_10px_rgba(75,76,153,0.08)]">
              <span className="w-2 h-2 rounded-full bg-[#45b3a5]" />
              Acceso Docente e Institucional
            </span>
            <h2 className="text-2xl font-black text-[#262161] tracking-tight">
              Bienvenido de nuevo
            </h2>
          </div>

          {mensaje && (
            <div className="p-3.5 mb-5 rounded-2xl text-xs font-bold bg-[#FCECEF] text-[#b93840] shadow-[inset_0_2px_5px_rgba(255,255,255,0.9),0_6px_14px_rgba(222,88,96,0.12)] flex items-start gap-2.5">
              <svg className="w-4 h-4 shrink-0 mt-0.5 text-[#de5860]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              <span className="leading-snug flex-1">{mensaje}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[11px] font-black text-[#262161] uppercase tracking-wider mb-1.5 ml-1">
                Correo Electrónico
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu.correo@ejemplo.com"
                className="w-full px-4 py-3.5 rounded-2xl text-sm font-semibold text-slate-900 bg-[#ECEEF8] shadow-[inset_4px_4px_9px_#d5d8ea,inset_-4px_-4px_9px_#ffffff] focus:bg-[#F3F4FC] focus:ring-2 focus:ring-[#4b4c99]/30 outline-none transition placeholder-slate-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <label className="block text-[11px] font-black text-[#262161] uppercase tracking-wider">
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
                className="w-full px-4 py-3.5 rounded-2xl text-sm font-semibold text-slate-900 bg-[#ECEEF8] shadow-[inset_4px_4px_9px_#d5d8ea,inset_-4px_-4px_9px_#ffffff] focus:bg-[#F3F4FC] focus:ring-2 focus:ring-[#4b4c99]/30 outline-none transition placeholder-slate-400"
              />
            </div>

            <button
              type="submit"
              disabled={cargando}
              className="w-full py-4 bg-[#4b4c99] hover:bg-[#41428a] text-white rounded-2xl font-black text-xs uppercase tracking-wider active:scale-[0.98] disabled:opacity-50 transition-all duration-200 cursor-pointer shadow-[0_14px_26px_-8px_rgba(75,76,153,0.55),inset_0_4px_8px_rgba(255,255,255,0.35),inset_0_-5px_10px_rgba(28,29,74,0.45)] mt-2"
            >
              {cargando ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Verificando Acceso...
                </span>
              ) : (
                'Ingresar al Sistema'
              )}
            </button>
          </form>

          {/* Guía clara para nuevos usuarios + Canal Oficial de WhatsApp */}
          <div className="mt-5 pt-4 border-t border-slate-200/80 space-y-3">
            <p className="text-center text-xs font-bold text-slate-600">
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
              className="w-full py-3.5 px-4 bg-[#45b3a5] hover:bg-[#3ca396] text-white rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_12px_22px_-8px_rgba(69,179,165,0.55),inset_0_4px_8px_rgba(255,255,255,0.45),inset_0_-4px_8px_rgba(24,92,83,0.35)] transition-all active:scale-[0.98]"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.124-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
              </svg>
              Canal Oficial de WhatsApp
            </a>
          </div>
        </section>

      </div>
    </main>
  )
}