import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      nombres,
      apellidos,
      cedula,
      email,
      password,
      institucion,
      celular,
      plan,
      metodoPago,
      comprobanteUrl,
      referenciaPago,
    } = body;

    // 1. Validar presencia obligatoria de campos críticos
    if (!nombres || !apellidos || !cedula || !email || !password || !institucion || !celular) {
      return NextResponse.json(
        { error: "Todos los campos personales y académicos son obligatorios." },
        { status: 400 }
      );
    }

    const emailLimpio = email.trim().toLowerCase();
    const cedulaLimpia = cedula.trim();
    const referenciaLimpia = (referenciaPago || "").trim();

    // 2. Validar formatos estrictos
    if (!/^\d{10}$/.test(cedulaLimpia)) {
      return NextResponse.json(
        { error: "La cédula debe tener 10 dígitos numéricos." },
        { status: 400 }
      );
    }

    if (password.trim().length < 6) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 6 caracteres." },
        { status: 400 }
      );
    }

    // 3. Filtro anti-fraude: exigir comprobante real alojado en tu Supabase Storage
    const supabaseUrlBase = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    if (
      !comprobanteUrl ||
      typeof comprobanteUrl !== "string" ||
      !comprobanteUrl.startsWith(`${supabaseUrlBase}/storage/v1/object/public/comprobantes/`)
    ) {
      return NextResponse.json(
        { error: "Comprobante de pago inválido o no adjuntado." },
        { status: 400 }
      );
    }

    if (referenciaLimpia.length < 4) {
      return NextResponse.json(
        { error: "Debes ingresar el número de referencia o comprobante del pago." },
        { status: 400 }
      );
    }

    // 4. Filtro de método y plan permitidos
    const metodosPermitidos = ["TRANSFERENCIA", "DEUNA_QR"];
    const planesPermitidos = ["mensual", "anual"];
    if (!metodosPermitidos.includes(metodoPago) || !planesPermitidos.includes(plan)) {
      return NextResponse.json(
        { error: "Plan o método de pago no reconocido." },
        { status: 400 }
      );
    }

    // 5. Verificar que el correo o la cédula no pertenezcan ya a un docente activo
    const { data: docenteExistente } = await supabaseAdmin
      .from("docentes")
      .select("id")
      .or(`email.ilike.${emailLimpio},cedula.eq.${cedulaLimpia}`)
      .maybeSingle();

    if (docenteExistente) {
      return NextResponse.json(
        { error: "Este correo o número de cédula ya tiene una cuenta activa. Inicia sesión." },
        { status: 400 }
      );
    }

    // 6. Filtro anti-reutilización: impedir usar el mismo número de comprobante en otra solicitud
    const { data: referenciaDuplicada } = await supabaseAdmin
      .from("solicitudes_registro")
      .select("id, email")
      .eq("referencia_pago", referenciaLimpia)
      .neq("email", emailLimpio)
      .maybeSingle();

    if (referenciaDuplicada) {
      return NextResponse.json(
        { error: "Este número de comprobante ya fue utilizado en otra solicitud." },
        { status: 400 }
      );
    }

    // 7. Guardar exclusivamente en revisión manual
    const { error } = await supabaseAdmin.from("solicitudes_registro").upsert(
      {
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        cedula: cedulaLimpia,
        email: emailLimpio,
        password_temporal: password.trim(),
        password_encriptada: password.trim(),
        institucion: institucion.trim(),
        celular: celular.trim(),
        plan,
        metodo_pago: metodoPago,
        comprobante_url: comprobanteUrl,
        referencia_pago: referenciaLimpia,
        estado: "REVISION_MANUAL",
      },
      { onConflict: "email" }
    );

    if (error) throw error;

    return NextResponse.json({
      ok: true,
      mensaje: "Solicitud recibida y pendiente de verificación de pago.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Error al procesar la solicitud." },
      { status: 400 }
    );
  }
}