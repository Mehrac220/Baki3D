import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        onClick={handleClick}
        title="Telefona yüklə"
        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/15 whitespace-nowrap transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#f6b26b]" />
        <span>Yüklə</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto"
          style={{ backgroundColor: 'rgba(10, 7, 16, 0.78)' }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/15 p-5 shadow-2xl text-white"
            style={{ backgroundColor: 'rgba(22, 16, 32, 0.98)' }}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <img
                  src="/src/assets/images/baki_app_icon_1798358161190.jpg"
                  alt="BAKI 3D ikon"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-white/15 shrink-0"
                />
                <h3 className="font-display text-lg font-bold leading-snug">
                  Telefona quraşdırma
                </h3>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                aria-label="Bağla"
                className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-sm text-white/80 leading-relaxed">
                <p>iPhone və ya iPad-da tətbiq kimi quraşdırmaq üçün:</p>
                <ol className="list-decimal list-inside space-y-1.5 text-white/90">
                  <li>Safari-də aşağıdakı <strong>Paylaş</strong> düyməsini bas.</li>
                  <li><strong>Əsas ekrana əlavə et</strong> seç.</li>
                  <li>Yuxarıdan <strong>Əlavə et</strong> vur.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm text-white/80 leading-relaxed">
                <p>
                  Bu veb mühitdə birbaşa <strong>.apk</strong> faylı yığıla bilmir, amma oyunu
                  Android telefonuna tam ekran tətbiq (PWA) kimi quraşdıra bilərsən:
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-white/90">
                  <li>Oyunu Chrome-da ayrı səhifədə (Paylaş linki ilə) aç.</li>
                  <li>Sağ yuxarıdakı <strong>⋮ menyu</strong> düyməsini bas.</li>
                  <li>
                    <strong>Tətbiqi quraşdır</strong> və ya{' '}
                    <strong>Əsas ekrana əlavə et</strong> seç.
                  </li>
                </ol>
                <p className="text-xs text-white/55 pt-1">
                  Quraşdırıldıqdan sonra ikon əsas ekranda görünəcək və oflayn da işləyəcək.
                </p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#e86b4b] hover:bg-[#d85a3a] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Başa düşdüm
            </button>
          </div>
        </div>
      )}
    </>
  );
}
