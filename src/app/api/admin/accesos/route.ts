import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const CORREOS_SUPERADMIN = ["ferchoplay002@gmail.com", "ferchopla002@gmail.com"];

export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const token = authHeader.replace("Bearer ", "").trim();
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user || !CORREOS_SUPERADMIN.includes((user.email || "").toLowerCase().trim())) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const soloAlertas = searchParams.get("alertas") === "1";

    let query = supabaseAdmin
      .from("historial_accesos")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150);

    if (soloAlertas) {
      query = query.eq("alerta_sospechosa", true);
    }

    const { data, error: dbError } = await query;

    if (dbError) {
      return NextResponse.json({ error: dbError.message }, { status: 500 });
    }

    return NextResponse.json({ accesos: data || [] });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Error interno en auditoría." },
      { status: 500 }
    );
  }
}