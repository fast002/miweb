import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { registrarIntentoAcceso } from "@/lib/auditoriaAcceso";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function validarLicenciaInstitucion(institucionId: string | null | undefined) {
  if (!institucionId) return;

  const { data: inst, error } = await supabaseAdmin
    .from("instituciones")
    .select("nombre_institucion, licencia_activa, licencia_vence_at, fecha_vencimiento_licencia, estado")
    .eq("id", institucionId)
    .maybeSingle();

  if (error || !inst) return;

  if (inst.licencia_activa === false || inst.estado === "suspendido" || inst.estado === "inactivo") {
    throw new Error(
      `La licencia de "${inst.nombre_institucion || "su institución"}" se encuentra inactiva. Comuníquese con administración para renovar su plan anual.`
    );
  }

  const fechaVence = inst.licencia_vence_at || inst.fecha_vencimiento_licencia;
  if (fechaVence) {
    const hoy = new Date();
    const fechaExpiracion = new Date(fechaVence);
    fechaExpiracion.setHours(23, 59, 59, 999);

    if (hoy > fechaExpiracion) {
      const fechaFormateada = new Date(fechaVence).toLocaleDateString("es-EC", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      throw new Error(
        `La licencia anual de "${inst.nombre_institucion || "su institución"}" venció el ${fechaFormateada}. El acceso está bloqueado hasta renovar.`
      );
    }
  }
}

function validarSuscripcionIndividual(docInfo: any) {
  if (!docInfo.institucion_id && docInfo.fecha_vencimiento_individual) {
    const hoy = new Date();
    const fechaExp = new Date(docInfo.fecha_vencimiento_individual);
    fechaExp.setHours(23, 59, 59, 999);

    if (hoy > fechaExp) {
      const fechaFmt = fechaExp.toLocaleDateString("es-EC", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      throw new Error(
        `Tu suscripción individual (${docInfo.plan || "Pro"}) venció el ${fechaFmt}. Renuévala para seguir ingresando.`
      );
    }
  }
}

export async function POST(req: Request) {
  let emailAuditoria = "";
  let nombreAuditoria = "";
  let rolAuditoria = "";
  let institucionAuditoria = "";
  let userIdAuditoria: string | null = null;

  try {
    const { email, password } = await req.json();

    if (!email || !password || typeof email !== "string" || typeof password !== "string") {
      return NextResponse.json({ error: "Credenciales inválidas." }, { status: 400 });
    }

    const emailLimpio = email.trim().toLowerCase();
    const passwordLimpia = password.trim();
    emailAuditoria = emailLimpio;

    // 1. Buscar perfil en DOCENTES (incluyendo datos de institución para auditoría)
    const { data: docInfo } = await supabaseAdmin
      .from("docentes")
      .select("*, instituciones(nombre_institucion)")
      .ilike("email", emailLimpio)
      .maybeSingle();

    if (docInfo) {
      userIdAuditoria = docInfo.id || null;
      nombreAuditoria = `${docInfo.nombres || ""} ${docInfo.apellidos || ""}`.trim();
      rolAuditoria = docInfo.rol || "docente";
      institucionAuditoria = docInfo.instituciones?.nombre_institucion || docInfo.institucion || "";
    }

    const esSuperAdmin =
      docInfo?.es_superadmin === true ||
      docInfo?.rol === "superadmin" ||
      emailLimpio === "ferchopla002@gmail.com" ||
      emailLimpio === "ferchoplay002@gmail.com";

    if (!esSuperAdmin) {
      if (docInfo) {
        if (docInfo.cuenta_bloqueada_hasta && new Date(docInfo.cuenta_bloqueada_hasta) > new Date()) {
          throw new Error("Tu cuenta está bloqueada temporalmente por intentos fallidos. Contacta a tu Rector o Vicerrector.");
        }
        if (docInfo.activo === false || docInfo.estado === "inactivo") {
          throw new Error("Tu cuenta se encuentra bloqueada o inactiva. Contacta a tu Rector o Vicerrector para activarla.");
        }

        await validarLicenciaInstitucion(docInfo.institucion_id);
        validarSuscripcionIndividual(docInfo);
      } else {
        const { data: solPendiente } = await supabaseAdmin
          .from("solicitudes_registro")
          .select("estado")
          .ilike("email", emailLimpio)
          .maybeSingle();

        if (solPendiente) {
          if (solPendiente.estado === "REVISION_MANUAL") {
            throw new Error("Tu comprobante de pago (DeUna / Transferencia) está en revisión. Te activaremos el acceso en breve.");
          }
          if (solPendiente.estado === "PENDIENTE_PAGO") {
            throw new Error("Tu registro está incompleto porque el pago con PayPhone no finalizó. Completa tu registro nuevamente.");
          }
          if (solPendiente.estado === "RECHAZADO") {
            throw new Error("Tu solicitud de registro fue rechazada al no verificar el pago. Contáctanos por WhatsApp.");
          }
        }
      }
    }

    // 1.1. Buscar en REPRESENTANTES si no es docente
    const { data: repInfo } = !docInfo
      ? await supabaseAdmin
          .from("estudiante_representantes")
          .select("*, instituciones(nombre_institucion)")
          .ilike("email", emailLimpio)
          .maybeSingle()
      : { data: null };

    if (repInfo) {
      userIdAuditoria = repInfo.id || null;
      nombreAuditoria = `${repInfo.nombres || ""} ${repInfo.apellidos || ""}`.trim();
      rolAuditoria = "padres";
      institucionAuditoria = repInfo.instituciones?.nombre_institucion || "";

      if (repInfo.cuenta_bloqueada_hasta && new Date(repInfo.cuenta_bloqueada_hasta) > new Date()) {
        throw new Error("Tu cuenta está bloqueada temporalmente por intentos fallidos. Contacta a la institución.");
      }
      if (repInfo.activo === false) {
        throw new Error("Tu cuenta se encuentra bloqueada o inactiva. Contacta a la institución.");
      }
      await validarLicenciaInstitucion(repInfo.institucion_id);
    }

    // 2. Autenticar contra Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.signInWithPassword({
      email: emailLimpio,
      password: passwordLimpia,
    });

    if (authError || !authData?.user || !authData?.session) {
      if (!esSuperAdmin && docInfo) {
        const nuevosIntentos = (docInfo.intentos_fallidos || 0) + 1;
        const bloqueado = nuevosIntentos >= 3;

        await supabaseAdmin
          .from("docentes")
          .update({
            intentos_fallidos: nuevosIntentos,
            activo: bloqueado ? false : true,
            estado: bloqueado ? "inactivo" : "activo",
            cuenta_bloqueada_hasta: bloqueado ? new Date(Date.now() + 86400000).toISOString() : null,
          })
          .eq("id", docInfo.id);

        if (bloqueado) {
          throw new Error("Has superado el límite de 3 intentos. Tu cuenta ha sido bloqueada e inactivada. Contacta a tu Rector o Vicerrector.");
        }
        throw new Error(`Contraseña incorrecta. Te quedan ${3 - nuevosIntentos} intento(s) antes del bloqueo.`);
      }

      if (repInfo) {
        const nuevosIntentos = (repInfo.intentos_fallidos || 0) + 1;
        const bloqueado = nuevosIntentos >= 3;

        await supabaseAdmin
          .from("estudiante_representantes")
          .update({
            intentos_fallidos: nuevosIntentos,
            activo: bloqueado ? false : true,
            cuenta_bloqueada_hasta: bloqueado ? new Date(Date.now() + 86400000).toISOString() : null,
          })
          .eq("id", repInfo.id);

        if (bloqueado) {
          throw new Error("Has superado el límite de 3 intentos. Tu cuenta ha sido bloqueada. Contacta a tu Rector o Vicerrector.");
        }
        throw new Error(`Contraseña incorrecta. Te quedan ${3 - nuevosIntentos} intento(s) antes del bloqueo.`);
      }

      throw new Error("Correo o contraseña incorrectos.");
    }

    // 3. Resetear contador de intentos fallidos tras login exitoso
    if (docInfo && (docInfo.intentos_fallidos > 0 || docInfo.cuenta_bloqueada_hasta)) {
      await supabaseAdmin
        .from("docentes")
        .update({ intentos_fallidos: 0, cuenta_bloqueada_hasta: null })
        .eq("id", docInfo.id);
    }
    if (repInfo && (repInfo.intentos_fallidos > 0 || repInfo.cuenta_bloqueada_hasta)) {
      await supabaseAdmin
        .from("estudiante_representantes")
        .update({ intentos_fallidos: 0, cuenta_bloqueada_hasta: null })
        .eq("id", repInfo.id);
    }

    // 4. Determinar ruta exacta por rol y devolver los campos que tus dashboards esperan
    let redirectUrl = "/docente";
    let perfilUsuario: Record<string, any> | null = null;

    if (esSuperAdmin) {
      redirectUrl = "/admin/dashboard";
      perfilUsuario = {
        ...(docInfo || {}),
        id: authData.user.id,
        email: emailLimpio,
        nombres: docInfo?.nombres || "Superadmin",
        apellidos: docInfo?.apellidos || "Educamet",
        rol: "superadmin",
        es_superadmin: true,
        activo: true,
        estado: "activo",
      };
    } else if (docInfo) {
      // Eliminar únicamente campos de bloqueo interno antes de enviar al cliente
      const { intentos_fallidos, cuenta_bloqueada_hasta, ...datosSegurosDocente } = docInfo;
      perfilUsuario = datosSegurosDocente;

      if (passwordLimpia === "123456" || docInfo.requiere_cambio_password || docInfo.requiere_cambio_clave) {
        redirectUrl = "/cambiar-password";
      } else {
        const rol = (docInfo.rol || "docente").toLowerCase().trim();
        if (rol === "superadmin") {
          redirectUrl = "/admin/dashboard";
        } else if (
          rol === "rector" ||
          rol === "vicerrector" ||
          rol === "director" ||
          rol === "admin_institucional"
        ) {
          redirectUrl = "/rector";
        } else if (rol === "inspector") {
          redirectUrl = "/inspector";
        } else if (rol === "secretaria") {
          redirectUrl = "/secretaria";
        } else if (rol === "padres") {
          redirectUrl = "/padres";
        } else {
          redirectUrl = "/docente";
        }
      }
    } else if (repInfo) {
      const { intentos_fallidos, cuenta_bloqueada_hasta, ...datosSegurosRep } = repInfo;
      perfilUsuario = { ...datosSegurosRep, rol: "padres" };

      if (passwordLimpia === "123456" || repInfo.requiere_cambio_password) {
        redirectUrl = "/cambiar-password";
      } else {
        redirectUrl = "/padres";
      }
    }

    // 5. Registrar ingreso EXITOSO en historial_accesos con IP, ubicación y dispositivo
    await registrarIntentoAcceso({
      req,
      userId: authData.user.id,
      email: emailLimpio,
      nombreCompleto: `${perfilUsuario?.nombres || ""} ${perfilUsuario?.apellidos || ""}`.trim(),
      rol: perfilUsuario?.rol || (esSuperAdmin ? "superadmin" : "docente"),
      institucion:
        perfilUsuario?.instituciones?.nombre_institucion ||
        perfilUsuario?.institucion ||
        institucionAuditoria,
      estado: "EXITOSO",
    });

    return NextResponse.json({
      ok: true,
      session: authData.session,
      perfil: perfilUsuario,
      redirectUrl,
    });
  } catch (err: any) {
    // Registrar cualquier intento FALLIDO o BLOQUEADO (contraseña errónea, licencia vencida, cuenta inactiva)
    if (emailAuditoria) {
      await registrarIntentoAcceso({
        req,
        userId: userIdAuditoria,
        email: emailAuditoria,
        nombreCompleto: nombreAuditoria,
        rol: rolAuditoria,
        institucion: institucionAuditoria,
        estado: "FALLIDO",
        motivoFallo: err.message || "Error al iniciar sesión.",
      });
    }

    return NextResponse.json({ error: err.message || "Error al iniciar sesión." }, { status: 401 });
  }
}