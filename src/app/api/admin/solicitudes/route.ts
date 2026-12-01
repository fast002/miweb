import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { crearYActivarDocente } from "@/lib/activarUsuario";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const CORREO_SUPERADMIN = "ferchoplay002@gmail.com";

async function verificarSuperAdmin(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.replace("Bearer ", "").trim();
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !user || user.email?.toLowerCase().trim() !== CORREO_SUPERADMIN) {
    return null;
  }

  return user;
}

export async function GET(req: Request) {
  const adminUser = await verificarSuperAdmin(req);

  if (!adminUser) {
    return NextResponse.json(
      { error: "Acceso denegado. Solo autorizado para ferchoplay002@gmail.com" },
      { status: 403 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("solicitudes_registro")
    .select(
      "id, nombres, apellidos, cedula, email, institucion, celular, plan, metodo_pago, comprobante_url, referencia_pago, estado, created_at"
    )
    .eq("estado", "REVISION_MANUAL")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ solicitudes: data || [] });
}

export async function POST(req: Request) {
  try {
    const adminUser = await verificarSuperAdmin(req);

    if (!adminUser) {
      return NextResponse.json(
        { error: "No tienes permisos de administrador." },
        { status: 403 }
      );
    }

    const { solicitudId, accion } = await req.json();

    if (!solicitudId) {
      return NextResponse.json({ error: "Falta el ID de la solicitud." }, { status: 400 });
    }

    if (accion === "APROBAR") {
      await crearYActivarDocente(solicitudId);
      return NextResponse.json({
        ok: true,
        mensaje: "Usuario creado y activado correctamente.",
      });
    } else if (accion === "RECHAZAR") {
      await supabaseAdmin
        .from("solicitudes_registro")
        .update({
          estado: "RECHAZADO",
          password_temporal: "***",
          password_encriptada: "***",
        })
        .eq("id", solicitudId);
      return NextResponse.json({
        ok: true,
        mensaje: "Solicitud rechazada.",
      });
    }

    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Error procesando solicitud." },
      { status: 500 }
    );
  }
}