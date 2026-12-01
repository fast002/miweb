import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const CORREOS_SUPERADMIN = ["ferchoplay002@gmail.com", "ferchopla002@gmail.com"];
const PRECIO_POR_CREDITO = 0.15;

async function obtenerUsuarioDesdeToken(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.replace("Bearer ", "").trim();
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

// DOCENTE: Solicitar compra de créditos extra
export async function POST(req: Request) {
  try {
    const user = await obtenerUsuarioDesdeToken(req);
    if (!user) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }

    const body = await req.json();
    const cantidad = Number(body.cantidadCreditos || 0);
    const metodoPago = String(body.metodoPago || "TRANSFERENCIA").trim();
    const referenciaPago = String(body.referenciaPago || "").trim();
    const comprobanteUrl = String(body.comprobanteUrl || "").trim();

    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000) {
      return NextResponse.json({ error: "Selecciona una cantidad válida de créditos (mínimo 1)." }, { status: 400 });
    }

    if (referenciaPago.length < 4) {
      return NextResponse.json({ error: "Ingresa el número de comprobante o referencia bancaria." }, { status: 400 });
    }

    const supabaseUrlBase = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    if (!comprobanteUrl.startsWith(`${supabaseUrlBase}/storage/v1/object/public/comprobantes/`)) {
      return NextResponse.json({ error: "Debes adjuntar la captura del comprobante de pago." }, { status: 400 });
    }

    // Evitar reutilización de número de referencia
    const { data: refDup } = await supabaseAdmin
      .from("solicitudes_creditos")
      .select("id")
      .eq("referencia_pago", referenciaPago)
      .maybeSingle();

    if (refDup) {
      return NextResponse.json({ error: "Este número de referencia ya fue registrado anteriormente." }, { status: 400 });
    }

    const { data: doc } = await supabaseAdmin
      .from("docentes")
      .select("nombres, apellidos, email")
      .eq("id", user.id)
      .maybeSingle();

    const montoTotal = Number((cantidad * PRECIO_POR_CREDITO).toFixed(2));

    const { error } = await supabaseAdmin.from("solicitudes_creditos").insert({
      docente_id: user.id,
      docente_nombre: `${doc?.nombres || ""} ${doc?.apellidos || ""}`.trim() || user.email,
      docente_email: (doc?.email || user.email || "").toLowerCase(),
      cantidad_creditos: cantidad,
      precio_unitario: PRECIO_POR_CREDITO,
      monto_total: montoTotal,
      metodo_pago: metodoPago,
      referencia_pago: referenciaPago,
      comprobante_url: comprobanteUrl,
      estado: "REVISION_MANUAL",
    });

    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: `Solicitud por ${cantidad} planificaciones extra ($${montoTotal.toFixed(2)}) enviada. Se acreditarán al verificar tu pago.`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Error al registrar compra." }, { status: 400 });
  }
}

// SUPERADMIN: Listar compras de créditos pendientes
export async function GET(req: Request) {
  const user = await obtenerUsuarioDesdeToken(req);
  if (!user || !CORREOS_SUPERADMIN.includes((user.email || "").toLowerCase().trim())) {
    return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from("solicitudes_creditos")
    .select("*")
    .eq("estado", "REVISION_MANUAL")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ solicitudes: data || [] });
}

// SUPERADMIN: Aprobar, rechazar o asignar créditos extra manualmente
export async function PATCH(req: Request) {
  try {
    const user = await obtenerUsuarioDesdeToken(req);
    if (!user || !CORREOS_SUPERADMIN.includes((user.email || "").toLowerCase().trim())) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const body = await req.json();
    const { accion, solicitudId, docenteId, cantidadManual } = body;

    if (accion === "APROBAR") {
      const { data: sol, error: errSol } = await supabaseAdmin
        .from("solicitudes_creditos")
        .select("*")
        .eq("id", solicitudId)
        .single();

      if (errSol || !sol) throw new Error("Solicitud no encontrada.");
      if (sol.estado !== "REVISION_MANUAL") throw new Error("Esta solicitud ya fue procesada.");

      const { data: doc } = await supabaseAdmin
        .from("docentes")
        .select("creditos_extra_mes")
        .eq("id", sol.docente_id)
        .single();

      const nuevosCreditos = Number(doc?.creditos_extra_mes || 0) + Number(sol.cantidad_creditos);

      await supabaseAdmin
        .from("docentes")
        .update({ creditos_extra_mes: nuevosCreditos })
        .eq("id", sol.docente_id);

      await supabaseAdmin
        .from("solicitudes_creditos")
        .update({ estado: "APROBADO", aprobado_at: new Date().toISOString() })
        .eq("id", solicitudId);

      return NextResponse.json({ ok: true, mensaje: `Se acreditaron +${sol.cantidad_creditos} planificaciones al docente.` });
    }

    if (accion === "RECHAZAR") {
      await supabaseAdmin
        .from("solicitudes_creditos")
        .update({ estado: "RECHAZADO" })
        .eq("id", solicitudId);

      return NextResponse.json({ ok: true, mensaje: "Solicitud rechazada." });
    }

    if (accion === "ASIGNAR_MANUAL") {
      const cant = Number(cantidadManual || 0);
      if (!docenteId || cant <= 0) throw new Error("Datos inválidos para asignación manual.");

      const { data: doc } = await supabaseAdmin
        .from("docentes")
        .select("creditos_extra_mes")
        .eq("id", docenteId)
        .single();

      const nuevosCreditos = Number(doc?.creditos_extra_mes || 0) + cant;
      await supabaseAdmin
        .from("docentes")
        .update({ creditos_extra_mes: nuevosCreditos })
        .eq("id", docenteId);

      return NextResponse.json({ ok: true, mensaje: `Se asignaron +${cant} créditos extra correctamente.` });
    }

    return NextResponse.json({ error: "Acción no reconocida." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Error procesando créditos." }, { status: 400 });
  }
}