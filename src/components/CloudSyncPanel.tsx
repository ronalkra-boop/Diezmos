import React from 'react';
import type { User } from 'firebase/auth';
import { Cloud, CloudOff, LogIn, LogOut } from 'lucide-react';

interface CloudSyncCardProps {
  user: User | null;
  authReady: boolean;
  syncing: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  variant: 'sidebar' | 'banner' | 'settings';
}

export function CloudSyncCard({
  user,
  authReady,
  syncing,
  authError,
  onSignIn,
  onSignOut,
  variant,
}: CloudSyncCardProps) {
  if (!authReady) {
    return (
      <div className="text-xs text-slate-500">
        Verificando sesión...
      </div>
    );
  }

  if (variant === 'sidebar') {
    if (user) {
      return (
        <div className="space-y-2 pb-3 border-b border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-teal-900 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Sincronizado en la nube</span>
              </div>
              <div className="text-xs text-slate-500 truncate" title={user.email ?? ''}>
                {user.email ?? user.displayName ?? 'Cuenta Google'}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Cerrar sesión de Google"
              title="Cerrar sesión"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2 pb-3 border-b border-slate-200">
        <div className="text-xs text-slate-600 flex items-center gap-1.5">
          <CloudOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>Solo guardado en este equipo</span>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          disabled={syncing}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogIn className="w-3.5 h-3.5 shrink-0" />
          <span>{syncing ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
        </button>
        {authError && (
          <p role="alert" className="text-[11px] text-red-700 leading-snug">
            {authError}
          </p>
        )}
      </div>
    );
  }

  if (variant === 'banner') {
    if (user) return null;
    return (
      <section
        aria-label="Sincronización en la nube"
        className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-slate-900">
            Sincroniza tus diezmos entre celular y computador
          </p>
          <p className="text-xs text-slate-600">
            Inicia sesión con tu cuenta de Google para guardar tus ingresos en la nube y verlos actualizados en todos tus dispositivos.
          </p>
          {authError && (
            <p role="alert" className="text-xs font-medium text-red-700 pt-1">
              {authError}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onSignIn}
          disabled={syncing}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{syncing ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
        </button>
      </section>
    );
  }

  // Settings variant
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-slate-900">
          Sincronización en la nube (Firebase)
        </h2>
        {user ? (
          <p className="text-sm text-slate-600">
            Sesión iniciada como <strong className="text-slate-900">{user.email}</strong>. Tus ingresos, entregas y configuración se sincronizan en tiempo real en todos tus dispositivos.
          </p>
        ) : (
          <p className="text-sm text-slate-500">
            Actualmente tus datos se guardan solo en este navegador. Inicia sesión con Google para sincronizarlos automáticamente entre computador, celular y Vercel.
          </p>
        )}
        {authError && (
          <p role="alert" className="text-xs font-medium text-red-700 pt-1">
            {authError}
          </p>
        )}
      </div>

      <div className="shrink-0">
        {user ? (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            {syncing ? 'Conectando...' : 'Iniciar sesión con Google'}
          </button>
        )}
      </div>
    </section>
  );
}
