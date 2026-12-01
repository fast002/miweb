'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [cargando, setCargando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setMensaje(null)
    setCargando(true)

    const emailLimpio = email.trim().toLowerCase()
    const passwordLimpia = password.trim()

    try {
      // 1. Validación blindada en servidor (intentos fallidos, licencias y pagos)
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

      // 2. Establecer sesión nativa en el navegador para compatibilidad total con layouts y middleware
      const { error: clientAuthError } = await supabase.auth.signInWithPassword({
        email: emailLimpio,
        password: passwordLimpia,
      })

      if (clientAuthError) {
        throw new Error('No se pudo sincronizar la sesión en el navegador.')
      }

      // 3. Guardar perfil en localStorage para los dashboards internos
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

  return (
    <main className="relative flex min-h-screen items-center justify-center p-4 overflow-hidden bg-gradient-to-br from-[#4b4c99] via-indigo-900 to-[#313270]">
      <div className="absolute top-10 left-10 w-72 h-72 bg-[#f6c358]/30 rounded-full blur-2xl pointer-events-none animate-pulse"></div>
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-[#45b3a5]/25 rounded-full blur-3xl pointer-events-none"></div>

      <div className="relative w-full max-w-md bg-white/90 p-8 rounded-[40px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3),inset_0_2px_6px_rgba(255,255,255,0.8)] border-4 border-white/60 transition-all duration-300 z-10">
        <div className="text-center mb-8 flex flex-col items-center">
          <div className="p-4 bg-white rounded-3xl shadow-[inset_0_2px_4px_rgba(0,0,0,0.04),0_8px_16px_rgba(0,0,0,0.08)] border-2 border-slate-100 mb-3">
            <img
              src="/iconos/logo educament amarillo@8x.png"
              alt="Logo Educamet"
              className="h-14 w-auto object-contain drop-shadow-sm"
            />
          </div>
          <h1 className="text-xl font-black text-slate-800 tracking-tight">Bienvenido a Educamet</h1>
          <p className="text-xs text-slate-500 font-bold mt-0.5">Sistema Pedagógico e Institucional</p>
        </div>

        {mensaje && (
          <div className="p-3.5 mb-5 rounded-2xl text-xs font-bold bg-[#de5860]/15 text-[#de5860] border-2 border-[#de5860]/30 shadow-[inset_0_1px_2px_rgba(255,255,255,0.5)] flex items-start gap-2.5">
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <span className="leading-snug flex-1">{mensaje}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5 ml-1">
              Correo Electrónico
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu.correo@ejemplo.com"
              className="w-full p-4 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1.5 ml-1">
              Contraseña
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full p-4 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-800 bg-slate-100/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.06),0_2px_4px_rgba(255,255,255,0.8)] focus:bg-white focus:border-[#4b4c99] focus:ring-2 focus:ring-[#4b4c99]/20 outline-none transition placeholder-slate-400"
            />
          </div>

          <button
            type="submit"
            disabled={cargando}
            style={{ backgroundColor: '#4b4c99' }}
            className="w-full py-4 text-white rounded-2xl font-black text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-all duration-200 cursor-pointer shadow-[0_10px_25px_rgba(75,76,153,0.4),inset_0_2px_4px_rgba(255,255,255,0.3)] border-2 border-white/20 mt-3"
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

        {/* BOTÓN DE AUTORREGISTRO */}
        <div className="mt-4">
          <a
            href="/registro"
            style={{ backgroundColor: '#f6c358' }}
            className="w-full py-3.5 px-4 text-slate-900 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(246,195,88,0.35),inset_0_2px_4px_rgba(255,255,255,0.6)] border-2 border-white/50 hover:opacity-95 transition-all duration-200 active:scale-[0.98]"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM3 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 019.374 21c-2.331 0-4.512-.645-6.374-1.766z" />
            </svg>
            Crear Cuenta Docente / Suscribirme
          </a>
        </div>

        {/* BOTÓN CANAL OFICIAL DE WHATSAPP */}
        <div className="mt-3">
          <a
            href="https://chat.whatsapp.com/Fs49dOVrZ8g2rfd3JYVFxE"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(5,150,105,0.3)] border-2 border-white/20 transition-all duration-200 active:scale-[0.98]"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.124-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
            </svg>
            Unirse al Canal de WhatsApp
          </a>
        </div>

        <div className="mt-8 pt-4 border-t-2 border-slate-100 text-center">
          <p className="text-[10px] text-slate-400 font-bold">
            Plataforma Segura • Currículo Nacional del Ecuador
          </p>
        </div>
      </div>
    </main>
  )
}