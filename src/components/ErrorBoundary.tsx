import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const rawMessage = error instanceof Error ? error.message : String(error);
    return {
      hasError: true,
      message: rawMessage,
    };
  }

  componentDidCatch(error: unknown) {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      const isQuota = this.state.message.toLowerCase().includes('quota exceeded');
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h1 className="text-lg font-semibold text-slate-900">
              {isQuota
                ? 'Límite diario de base de datos alcanzado'
                : 'Ocurrió un problema inesperado'}
            </h1>
            <p className="text-sm text-slate-600">
              {isQuota
                ? 'Se alcanzó el límite gratuito diario de operaciones en Firestore. La cuota se restablecerá automáticamente mañana.'
                : 'No pudimos completar la operación solicitada. Puedes recargar la aplicación para continuar.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
