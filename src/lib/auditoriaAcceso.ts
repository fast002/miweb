import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function parsearUserAgent(ua: string) {
  let dispositivo = "Computadora";
  if (/iPhone/i.test(ua)) dispositivo = "iPhone";
  else if (/iPad/i.test(ua)) dispositivo = "iPad";
  else if (/Android/i.test(ua)) dispositivo = "Celular Android";
  else if (/Macintosh|Mac OS X/i.test(ua)) dispositivo = "Mac";
  else if (/Windows/i.test(ua)) dispositivo = "Windows PC";
  else if (/Linux/i.test(ua)) dispositivo = "Linux";

  let navegador = "Otro";
  if (/Edg\//i.test(ua)) navegador = "Edge";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) navegador = "Chrome";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) navegador = "Safari";
  else if (/Firefox\//i.test(ua)) navegador = "Firefox";

  return { dispositivo, navegador };
}

async function geolocalizarIpUniversal(ip: string) {
  const esIpLocal =
    !ip ||
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip.startsWith("192.168.") ||
    ip.startsWith("10.");

  if (esIpLocal) {
    return { ciudad: "Red Local / Desarrollo", region: "", pais: "EC" };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);

    // Consulta gratuita por IP (sin API key, funciona en Hostinger, cPanel, VPS, etc.)
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const geo = await res.json();
      if (geo.success !== false) {
        return {
          ciudad: geo.city || "No determinada",
          region: geo.region || "",
          pais: geo.country_code || "EC",
        };
      }
    }
  } catch {
    // Si hay timeout o error de red, no bloquea el login
  }

  return { ciudad: "No determinada", region: "", pais: "EC" };
}

export async function registrarIntentoAcceso(params: {
  req: Request;
  userId?: string | null;
  email: string;
  nombreCompleto?: string;
  rol?: string;
  institucion?: string;
  estado: "EXITOSO" | "FALLIDO";
  motivoFallo?: string;
}) {
  try {
    const { req, userId, email, nombreCompleto, rol, institucion, estado, motivoFallo } = params;

    // Extraer IP real detrás de proxy/Nginx/Apache/Cloudflare
    const forwarded = req.headers.get("x-forwarded-for");
    const realIp = req.headers.get("x-real-ip") || req.headers.get("cf-connecting-ip");
    const ipRaw = (forwarded ? forwarded.split(",")[0] : realIp || "127.0.0.1").trim();
    const ip = ipRaw.replace(/^::ffff:/, "");

    // Si hay cabecera de Cloudflare se usa directo; si no, geolocalizamos la IP en tu servidor
    const cfCity = req.headers.get("cf-ipcity");
    let ciudad = "No determinada";
    let region = "";
    let pais = req.headers.get("cf-ipcountry") || "EC";

    if (cfCity) {
      ciudad = decodeURIComponent(cfCity);
    } else {
      const geo = await geolocalizarIpUniversal(ip);
      ciudad = geo.ciudad;
      region = geo.region;
      pais = geo.pais;
    }

    const userAgent = req.headers.get("user-agent") || "";
    const { dispositivo, navegador } = parsearUserAgent(userAgent);

    // Detección automática de mal uso: múltiples ciudades o IPs en las últimas 2 horas
    let alertaSospechosa = false;
    if (estado === "EXITOSO") {
      const haceDosHoras = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      const { data: recientes } = await supabaseAdmin
        .from("historial_accesos")
        .select("ip, ciudad")
        .eq("email", email.toLowerCase().trim())
        .eq("estado", "EXITOSO")
        .gte("created_at", haceDosHoras);

      if (recientes && recientes.length > 0) {
        const ipsDistintas = new Set([...recientes.map((r) => r.ip), ip]);
        const ciudadesValidas = new Set(
          [...recientes.map((r) => r.ciudad), ciudad].filter(
            (c) => c && c !== "No determinada" && c !== "Red Local / Desarrollo"
          )
        );

        if (ciudadesValidas.size >= 2 || ipsDistintas.size >= 3) {
          alertaSospechosa = true;
        }
      }
    }

    await supabaseAdmin.from("historial_accesos").insert({
      user_id: userId || null,
      email: email.toLowerCase().trim(),
      nombre_completo: nombreCompleto || null,
      rol: rol || null,
      institucion: institucion || null,
      ip,
      ciudad,
      region,
      pais,
      dispositivo,
      navegador,
      user_agent: userAgent.slice(0, 300),
      estado,
      motivo_fallo: motivoFallo || null,
      alerta_sospechosa: alertaSospechosa,
    });
  } catch (err) {
    console.error("Error silencioso en auditoría de acceso:", err);
  }
}