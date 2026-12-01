import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { crearYActivarDocente } from "@/lib/activarUsuario";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  try {
    const { id, clientTransactionId } = await req.json();

    if (!id || !clientTransactionId) {
      return NextResponse.json({ error: "Faltan parámetros de PayPhone." }, { status: 400 });
    }

    // 1. Buscar la solicitud pendiente en Supabase
    const { data: solicitud, error: errSol } = await supabaseAdmin
      .from("solicitudes_registro")
      .select("*")
      .eq("client_transaction_id", clientTransactionId)
      .single();

    if (errSol || !solicitud) {
      return NextResponse.json({ error: "No se encontró la solicitud de registro." }, { status: 404 });
    }

    if (solicitud.estado === "APROBADO") {
      return NextResponse.json({
        aprobado: true,
        mensaje: "Tu cuenta ya fue activada anteriormente. Ya puedes iniciar sesión.",
      });
    }

    // 2. Verificar la transacción directamente con los servidores de PayPhone
    const payphoneRes = await fetch("https://pay.payphonetodoesposible.com/api/button/V2/Confirm", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.PAYPHONE_TOKEN}`,
      },
      body: JSON.stringify({
        id: Number(id),
        clientTxId: clientTransactionId,
      }),
    });

    const dataPayphone = await payphoneRes.json();
    const montoEsperado = solicitud.plan === "anual" ? 9000 : 1000;

    // 3. Validar aprobación (statusCode 3) y monto exacto
    if (dataPayphone.statusCode === 3 && dataPayphone.amount === montoEsperado) {
      // Crear usuario en Supabase Auth y activar perfil docente
      await crearYActivarDocente(solicitud.id);

      return NextResponse.json({
        aprobado: true,
        mensaje: `¡Bienvenido/a ${solicitud.nombres}! Tu pago fue verificado y tu cuenta ya está lista.`,
      });
    } else {
      await supabaseAdmin
        .from("solicitudes_registro")
        .update({ estado: "RECHAZADO" })
        .eq("id", solicitud.id);

      return NextResponse.json(
        { aprobado: false, error: "El pago no fue aprobado o fue cancelado en PayPhone." },
        { status: 400 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { aprobado: false, error: error.message || "Error interno verificando el pago." },
      { status: 500 }
    );
  }
}