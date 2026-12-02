import React, { useEffect, useId, useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'inline' | 'compact';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'sidebar'
      ? 'w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer whitespace-nowrap'
      : variant === 'compact'
      ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer whitespace-nowrap shrink-0'
      : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Instalar Control de Diezmos en el celular"
        className={buttonClasses}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Instalar en el celular' : 'Instalar app'}</span>
      </button>

      {showGuide && (
        <PWAInstallGuideModal
          isIOS={isIOS}
          isInstallable={isInstallable}
          onNativeInstall={install}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
}

interface PWAInstallGuideModalProps {
  isIOS: boolean;
  isInstallable: boolean;
  onNativeInstall: () => Promise<boolean>;
  onClose: () => void;
}

export function PWAInstallGuideModal({
  isIOS,
  isInstallable,
  onNativeInstall,
  onClose,
}: PWAInstallGuideModalProps) {
  const modalId = useId();
  const [platformTab, setPlatformTab] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${modalId}-title`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-teal-800 shrink-0" />
            <h2 id={`${modalId}-title`} className="text-base font-semibold text-slate-900">
              Instalar en tu celular
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar instrucciones de instalación"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-600">
            <strong>Control de Diezmos</strong> funciona como una app instalable (PWA): se abre a pantalla completa desde el inicio de tu celular y funciona incluso sin internet.
          </p>

          {isInstallable && (
            <button
              type="button"
              onClick={async () => {
                const ok = await onNativeInstall();
                if (ok) onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Instalar ahora en este dispositivo
            </button>
          )}

          <div
            role="group"
            aria-label="Seleccionar sistema del celular"
            className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              onClick={() => setPlatformTab('android')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                platformTab === 'android'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Android (Chrome)
            </button>
            <button
              type="button"
              onClick={() => setPlatformTab('ios')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                platformTab === 'ios'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              iPhone / iPad (Safari)
            </button>
          </div>

          {platformTab === 'android' ? (
            <ol className="space-y-2.5 text-sm text-slate-700 list-decimal pl-5">
              <li>
                Abre esta aplicación en <strong>Google Chrome</strong> desde tu celular.
              </li>
              <li>
                Toca el botón de menú <strong>(⋮)</strong> en la esquina superior derecha.
              </li>
              <li>
                Selecciona <strong>“Instalar aplicación”</strong> o{' '}
                <strong>“Agregar a la pantalla principal”</strong> y confirma.
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5 text-sm text-slate-700 list-decimal pl-5">
              <li>
                Abre esta aplicación en <strong>Safari</strong> desde tu iPhone o iPad.
              </li>
              <li>
                Toca el botón{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                  <Share className="w-3.5 h-3.5" /> Compartir
                </span>{' '}
                en la barra inferior.
              </li>
              <li>
                Desliza hacia abajo, toca <strong>“Agregar a inicio”</strong> y pulsa{' '}
                <strong>Agregar</strong>.
              </li>
            </ol>
          )}

          <div className="pt-2 border-t border-slate-200 space-y-2">
            <div className="text-xs text-slate-500">
              ¿Estás viéndolo desde un computador? Copia el enlace para enviarlo a tu celular:
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" />
                    Enlace copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copiar enlace de la app
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-900 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Modo sin conexión — tus registros se siguen guardando en este dispositivo.</span>
    </div>
  );
}
