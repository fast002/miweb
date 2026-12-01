import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function crearYActivarDocente(solicitudId: string) {
  const { data: sol, error: errSol } = await supabaseAdmin
    .from('solicitudes_registro')
    .select('*')
    .eq('id', solicitudId)
    .single()

  if (errSol || !sol) throw new Error('Solicitud no encontrada.')
  if (sol.estado === 'APROBADO') return { yaExistia: true }

  const emailLimpio = sol.email.trim().toLowerCase()

  // 1. Crear el usuario oficial en auth.users
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: emailLimpio,
    password: sol.password_temporal,
    email_confirm: true,
    user_metadata: {
      nombres: sol.nombres,
      apellidos: sol.apellidos,
    },
  })

  if (authError) throw new Error('Error creando usuario en Auth: ' + authError.message)

  // 2. Calcular vencimiento individual (30 o 365 días)
  const dias = sol.plan === 'anual' ? 365 : 30
  const fechaVencimiento = new Date()
  fechaVencimiento.setDate(fechaVencimiento.getDate() + dias)

  // 3. Insertar en public.docentes respetando exactamente tu esquema
  const { error: docError } = await supabaseAdmin.from('docentes').insert({
    id: authData.user.id,
    institucion_id: null,
    email: emailLimpio,
    nombres: sol.nombres,
    apellidos: sol.apellidos,
    rol: 'docente',
    es_superadmin: false,
    activo: true,
    cedula: sol.cedula,
    estado: 'activo',
    requiere_cambio_password: false,
    requiere_cambio_clave: false,
    terminos_aceptados_at: new Date().toISOString(),
    celular: sol.celular,
    plan: sol.plan,
    fecha_vencimiento_individual: fechaVencimiento.toISOString(),
  })

  if (docError) {
    // Si falla la inserción en docentes, revertimos el usuario de Auth para no dejar registros huérfanos
    await supabaseAdmin.auth.admin.deleteUser(authData.user.id)
    throw new Error('Error insertando en public.docentes: ' + docError.message)
  }

  // 4. Marcar solicitud como APROBADA y borrar la clave en texto plano
  await supabaseAdmin
    .from('solicitudes_registro')
    .update({
      estado: 'APROBADO',
      password_temporal: '***',
    })
    .eq('id', solicitudId)

  return { ok: true, userId: authData.user.id }
}