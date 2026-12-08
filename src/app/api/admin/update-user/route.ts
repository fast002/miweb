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
    const { requesterUserId, targetUserId, updates } = body

    if (!requesterUserId || !targetUserId || !updates) {
      return NextResponse.json({ error: 'Datos incompletos para actualizar usuario.' }, { status: 400 })
    }

    const { data: requesterData, error: reqErr } = await supabaseAdmin.auth.admin.getUserById(requesterUserId)
    const requesterEmail = requesterData?.user?.email?.toLowerCase().trim() || ''

    if (reqErr || !SUPERADMINS.includes(requesterEmail)) {
      return NextResponse.json({ error: 'Acceso denegado: solo el Superadministrador puede modificar usuarios.' }, { status: 403 })
    }

    const { error: updateError } = await supabaseAdmin
      .from('docentes')
      .update(updates)
      .eq('id', targetUserId)

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 400 })
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error interno al actualizar usuario.' }, { status: 500 })
  }
}