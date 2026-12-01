import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const CORREOS_SUPERADMIN = ["ferchoplay002@gmail.com", "ferchopla002@gmail.com"];

function extraerYoutubeId(url: string): string | null {
  const regex =
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const match = url.match(regex);
  return match ? match[1] : null;
}

async function verificarSuperadmin(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.replace("Bearer ", "").trim();
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user || !CORREOS_SUPERADMIN.includes((user.email || "").toLowerCase().trim())) {
    return null;
  }
  return user;
}

export async function GET(req: Request) {
  const admin = await verificarSuperadmin(req);
  if (!admin) return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });

  const { data, error } = await supabaseAdmin
    .from("tutoriales_sistema")
    .select("*")
    .order("orden", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tutoriales: data || [] });
}

export async function POST(req: Request) {
  try {
    const admin = await verificarSuperadmin(req);
    if (!admin) return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });

    const body = await req.json();
    const titulo = String(body.titulo || "").trim();
    const descripcion = String(body.descripcion || "").trim();
    const categoria = String(body.categoria || "General").trim();
    const youtubeUrl = String(body.youtubeUrl || "").trim();
    const duracion = String(body.duracion || "").trim();
    const orden = Number(body.orden || 1);

    if (!titulo || !youtubeUrl) {
      return NextResponse.json({ error: "El título y el enlace de YouTube son obligatorios." }, { status: 400 });
    }

    const youtubeId = extraerYoutubeId(youtubeUrl);
    if (!youtubeId) {
      return NextResponse.json({ error: "El enlace de YouTube no es válido." }, { status: 400 });
    }

    const { error } = await supabaseAdmin.from("tutoriales_sistema").insert({
      titulo,
      descripcion: descripcion || null,
      categoria,
      youtube_url: youtubeUrl,
      youtube_id: youtubeId,
      duracion: duracion || null,
      orden,
      activo: true,
    });

    if (error) throw error;
    return NextResponse.json({ ok: true, mensaje: "Tutorial publicado correctamente." });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Error al guardar tutorial." }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await verificarSuperadmin(req);
    if (!admin) return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID requerido." }, { status: 400 });

    const { error } = await supabaseAdmin.from("tutoriales_sistema").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ ok: true, mensaje: "Tutorial eliminado." });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Error al eliminar tutorial." }, { status: 400 });
  }
}