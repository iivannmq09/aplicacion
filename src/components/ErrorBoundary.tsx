import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ErrorInfo, ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Error inesperado en la aplicación.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Tutoria ErrorBoundary:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#FAF8FF] text-[#1E1B4B] flex items-center justify-center p-6">
          <div className="w-full max-w-sm bg-white border border-rose-300 shadow-sm rounded-3xl p-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFE4E6] text-rose-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-bold text-[#1E1B4B]">Algo salió mal</h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ocurrió un problema al cargar tus datos. Pulsa recargar para intentarlo de nuevo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
