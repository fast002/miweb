import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

const SUPERADMINS = ['ferchopla002@gmail.com', 'ferchoplay002@gmail.com']

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      requesterUserId,
      institucion_id,
      email,
      nombres,
      apellidos,
      rol,
    } = body

    if (!requesterUserId) {
      return NextResponse.json({ error: 'Sesión no autorizada.' }, { status: 401 })
    }

    // Verificar que quien solicita sea Superadmin
    const { data: requesterData, error: reqErr } = await supabaseAdmin.auth.admin.getUserById(requesterUserId)
    const requesterEmail = requesterData?.user?.email?.toLowerCase().trim() || ''

    if (reqErr || !SUPERADMINS.includes(requesterEmail)) {
      return NextResponse.json({ error: 'Acceso denegado: solo el Superadministrador puede crear cuentas.' }, { status: 403 })
    }

    const emailLimpio = String(email || '').trim().toLowerCase()
    if (!emailLimpio || !institucion_id || !nombres || !apellidos) {
      return NextResponse.json({ error: 'Todos los campos son obligatorios.' }, { status: 400 })
    }

    // 1. Crear usuario en Supabase Auth con correo confirmado y clave inicial 123456
    const { data: createdAuth, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: emailLimpio,
      password: '123456',
      email_confirm: true,
      user_metadata: {
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        requiere_cambio_password: true,
      },
    })

    if (createAuthError) {
      return NextResponse.json({ error: createAuthError.message }, { status: 400 })
    }

    const nuevoUserId = createdAuth.user.id

    // 2. Insertar perfil en public.docentes omitiendo bloqueos RLS
    const { error: dbError } = await supabaseAdmin
      .from('docentes')
      .upsert([
        {
          id: nuevoUserId,
          institucion_id,
          email: emailLimpio,
          nombres: nombres.trim(),
          apellidos: apellidos.trim(),
          rol: rol || 'docente',
          es_superadmin: false,
          activo: true,
          estado: 'activo',
          requiere_cambio_password: true,
          requiere_cambio_clave: true,
        },
      ])

    if (dbError) {
      // Revertir usuario en Auth si falla la tabla docentes
      await supabaseAdmin.auth.admin.deleteUser(nuevoUserId)
      return NextResponse.json({ error: dbError.message }, { status: 400 })
    }

    return NextResponse.json({ ok: true, id: nuevoUserId })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error interno al crear usuario.' }, { status: 500 })
  }
}