"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function ContenidoResultado() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [estado, setEstado] = useState<"verificando" | "exito" | "error">("verificando");
  const [mensaje, setMensaje] = useState("Verificando tu pago con PayPhone, por favor espera...");

  useEffect(() => {
    const id = searchParams.get("id");
    const clientTransactionId = searchParams.get("clientTransactionId");

    if (!id || !clientTransactionId) {
      setEstado("error");
      setMensaje("No se recibieron los códigos de confirmación de PayPhone.");
      return;
    }

    fetch("/api/payphone/confirmar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, clientTransactionId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.aprobado) {
          setEstado("exito");
          setMensaje(data.mensaje);
        } else {
          setEstado("error");
          setMensaje(data.error || "No se pudo confirmar la transacción.");
        }
      })
      .catch(() => {
        setEstado("error");
        setMensaje("Error de conexión al validar el pago.");
      });
  }, [searchParams]);

  return (
    <div className="max-w-md w-full bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 text-center shadow-2xl">
      {estado === "verificando" && (
        <div className="py-6">
          <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-indigo-300 font-semibold">{mensaje}</p>
        </div>
      )}

      {estado === "exito" && (
        <>
          <div className="text-5xl mb-4">🎉</div>
          <h1 className="text-2xl font-bold mb-2 text-emerald-400">¡Cuenta Creada y Activa!</h1>
          <p className="text-slate-300 text-sm mb-6 leading-relaxed">{mensaje}</p>
          <button
            onClick={() => router.push("/login")}
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 rounded-2xl font-bold transition cursor-pointer"
          >
            Iniciar Sesión Ahora →
          </button>
        </>
      )}

      {estado === "error" && (
        <>
          <div className="text-5xl mb-4">⚠️</div>
          <h1 className="text-2xl font-bold mb-2 text-red-400">Pago no verificado</h1>
          <p className="text-slate-400 text-sm mb-6">{mensaje}</p>
          <button
            onClick={() => router.push("/registro")}
            className="w-full py-3.5 bg-slate-800 hover:bg-slate-700 rounded-2xl font-semibold transition cursor-pointer"
          >
            Volver al Registro
          </button>
        </>
      )}
    </div>
  );
}

export default function PagoResultadoPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <Suspense fallback={<p className="text-slate-400">Cargando comprobante...</p>}>
        <ContenidoResultado />
      </Suspense>
    </div>
  );
}