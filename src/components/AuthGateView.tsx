import { signInWithPopup } from "firebase/auth";
import { BookCheck, Cloud, Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { auth, googleProvider } from "../firebase";

export default function AuthGateView() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleLogin() {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      if (code.includes("popup-closed-by-user")) {
        setError("Cerraste la ventana antes de elegir tu cuenta. Vuelve a intentarlo.");
      } else if (code.includes("popup-blocked")) {
        setError(
          "Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes para iniciar sesión."
        );
      } else {
        setError("No se pudo iniciar sesión con tu cuenta. Inténtalo de nuevo.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col justify-between py-6 px-2">
      <div className="space-y-6 my-auto">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#EDE9FE] to-[#FCE7F3] border border-violet-300 flex items-center justify-center mx-auto shadow-md shadow-violet-200/70">
            <svg className="w-9 h-9" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <rect width="28" height="28" rx="8" fill="#8B5CF6" />
              <path
                d="M17 8.5V16.5C17 18.433 15.433 20 13.5 20C11.567 20 10 18.433 10 16.5"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1E1B4B]">Entra en JeremyStudy</h1>
            <p className="text-xs text-slate-600 leading-relaxed max-w-[290px] mx-auto">
              Mete tu cuenta para usar la aplicación y guardar tus tareas, resúmenes y chats antiguos.
            </p>
          </div>
        </div>

        {/* Account Benefits */}
        <div className="bg-white border border-violet-200 rounded-3xl p-4 space-y-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-sky-700 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1E1B4B]">Sincronizado móvil y PC</p>
              <p className="text-[11px] text-slate-600">
                Tus chats de cada día y tu cuaderno siempre contigo.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#D1FAE5] text-emerald-700 flex items-center justify-center shrink-0">
              <BookCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1E1B4B]">Tu curso y asignaturas</p>
              <p className="text-[11px] text-slate-600">
                La IA adapta ejercicios, planes y explicaciones a tu nivel.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-amber-700 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1E1B4B]">Cuenta privada</p>
              <p className="text-[11px] text-slate-600">
                Solo tú puedes ver tu historial y apuntes guardados.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FFE4E6] border border-rose-300 p-3 text-xs text-rose-900 text-center"
          >
            {error}
          </div>
        )}

        {/* Primary Google Sign-In CTA */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full min-h-[52px] px-5 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-lg shadow-violet-300/60"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Abriendo tu cuenta...</span>
            </>
          ) : (
            <>
              <span className="w-5 h-5 rounded-full bg-white text-[#7C3AED] text-xs font-extrabold flex items-center justify-center shrink-0">
                G
              </span>
              <span>Entrar con Google</span>
            </>
          )}
        </button>
      </div>

      <p className="text-[11px] text-center text-slate-500 pt-4">
        Acceso obligatorio con cuenta para proteger tu progreso.
      </p>
    </div>
  );
}
