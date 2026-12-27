import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Car,
  Lightbulb,
  LightbulbOff,
  RotateCcw,
  Sun,
  Moon,
  Sunset,
  Volume2,
  VolumeX,
  Play,
  SlidersHorizontal,
  Image as ImageIcon,
  Download,
  X,
} from 'lucide-react';
import { Minimap } from './components/Minimap';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  CAMERA_LABELS,
  CAR_SPECS,
  PAINT_SWATCHES,
  STORAGE_KEYS,
  TIME_LABELS,
  getPaintSwatch,
} from './game/constants';
import { BakuGameEngine } from './game/engine';
import type {
  CarConfig,
  CarModelId,
  GameScreen,
  HudSnapshot,
  TimeMode,
} from './game/types';

function loadInitialConfig(): CarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.carConfig);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CarConfig>;
      const model: CarModelId =
        parsed.model === '2106' || parsed.model === '2107' || parsed.model === 'f90'
          ? parsed.model
          : '2107';
      const paintId = typeof parsed.paintId === 'string' ? parsed.paintId : CAR_SPECS[model].defaultPaintId;
      const plate = typeof parsed.plate === 'string' && parsed.plate.trim().length > 0
        ? parsed.plate.trim().toUpperCase().slice(0, 10)
        : CAR_SPECS[model].defaultPlate;
      return { model, paintId, plate };
    }
  } catch {
    // Fallback below
  }
  return {
    model: '2107',
    paintId: CAR_SPECS['2107'].defaultPaintId,
    plate: CAR_SPECS['2107'].defaultPlate,
  };
}

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpmNorm: 0.14,
  gearLabel: 'N',
  driftActive: false,
  driftScore: 0,
  driftCombo: 1,
  driftTimerNorm: 0,
  totalScore: 0,
  bestScore: 0,
  distanceKm: 0,
  streetName: 'Neftçilər prospekti',
  headlightsOn: true,
  timeMode: 'sunset',
  cameraMode: 'chase',
  playerX: 4,
  playerZ: 42,
  playerYaw: Math.PI,
  traffic: [],
  lastBankedBonus: 0,
  lastBankedAt: 0,
  webglLost: false,
  isDriftingHard: false,
  nextLandmarkLabel: 'Dəniz Mall · 3.0 km',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BakuGameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('menu');
  const [config, setConfig] = useState<CarConfig>(loadInitialConfig);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches;
  });
  const [nowTs, setNowTs] = useState<number>(0);
  const [showArt, setShowArt] = useState<boolean>(false);

  // Mount Three.js engine once inside isolated ref container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new BakuGameEngine(el, config, (snapshot) => {
      setHud(snapshot);
      if (snapshot.lastBankedAt > 0) {
        setNowTs(performance.now());
      }
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally run once on mount; live updates flow through engineRef methods
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist car config & sync to engine
  const updateConfig = (partial: Partial<CarConfig>) => {
    setConfig((prev) => {
      const next: CarConfig = { ...prev, ...partial };
      try {
        localStorage.setItem(STORAGE_KEYS.carConfig, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      engineRef.current?.setCarConfig(next);
      return next;
    });
  };

  const handleSelectModel = (model: CarModelId) => {
    if (model === config.model) return;
    const spec = CAR_SPECS[model];
    updateConfig({
      model,
      paintId: spec.defaultPaintId,
      plate: spec.defaultPlate,
    });
  };

  const handlePlay = () => {
    setScreen('playing');
    engineRef.current?.setScreen('playing');
  };

  const handleOpenMenu = () => {
    setScreen('menu');
    engineRef.current?.setScreen('menu');
  };

  const handleTimeMode = (mode: TimeMode) => {
    engineRef.current?.setTimeMode(mode);
  };

  const handleCycleCamera = () => {
    engineRef.current?.cycleCamera();
  };

  const handleToggleLights = () => {
    engineRef.current?.toggleHeadlights();
  };

  const handleToggleMute = () => {
    const next = engineRef.current?.toggleMute() ?? !muted;
    setMuted(next);
  };

  const handleReset = () => {
    engineRef.current?.resetCar();
  };

  const activePaint = getPaintSwatch(config.paintId);
  const showBankedBanner =
    screen === 'playing' &&
    !hud.driftActive &&
    hud.lastBankedBonus >= 50 &&
    nowTs - hud.lastBankedAt < 2100;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#120d1a]">
      {/* Isolated WebGL canvas host */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />
      <OfflineIndicator />

      {/* WebGL Context Loss fallback */}
      {hud.webglLost && (
        <div
          className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center"
          style={{ backgroundColor: 'rgba(18, 13, 26, 0.94)' }}
        >
          <p className="font-display text-2xl font-bold text-white mb-2">
            Qrafika müvəqqəti dayandı
          </p>
          <p className="text-sm text-white/70 max-w-sm mb-5">
            Brauzer 3D qrafik kontekstini yenidən başladır. Zəhmət olmasa səhifəni yeniləyin.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 rounded-lg bg-[#e86b4b] hover:bg-[#d85a3a] text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            Yenilə
          </button>
        </div>
      )}

      {/* ---------------- MENU / GARAGE OVERLAY (Open Viewport Center!) ---------------- */}
      {screen === 'menu' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
          {/* Top bar: clean wordmark + time-of-day selector */}
          <div className="flex items-start justify-between gap-4">
            <div className="pointer-events-auto">
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-none"
                style={{ textShadow: '0 2px 14px rgba(0,0,0,0.45)' }}
              >
                BAKI 3D
              </h1>
              <p
                className="mt-1.5 text-xs sm:text-sm text-white/85 font-medium"
                style={{ textShadow: '0 1px 8px rgba(0,0,0,0.5)' }}
              >
                VAZ-2106 · VAZ-2107 · M5 F90 · Virtual Bakı
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                onClick={() => setShowArt(true)}
                title="Oyunun posteri və ikonu"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/15 whitespace-nowrap transition-colors cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#f6b26b]" />
                <span className="hidden sm:inline">Poster</span>
              </button>
              <PWAInstallButton />
              <div
                className="flex items-center gap-1 p-1 rounded-xl border border-white/15"
                style={{ backgroundColor: 'rgba(18, 13, 26, 0.78)' }}
              >
                {(['sunset', 'night', 'morning'] as TimeMode[]).map((mode) => {
                  const active = hud.timeMode === mode;
                  const Icon = mode === 'sunset' ? Sunset : mode === 'night' ? Moon : Sun;
                  return (
                    <button
                      key={mode}
                      onClick={() => handleTimeMode(mode)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#e86b4b] text-white'
                          : 'text-white/75 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{TIME_LABELS[mode]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Unified Control Dock (Leaves center 3D Baku + car 100% open!) */}
          <div className="w-full flex justify-center">
            <div
              className="pointer-events-auto w-full max-w-[920px] rounded-2xl border border-white/15 p-3.5 sm:p-4 shadow-2xl"
              style={{ backgroundColor: 'rgba(18, 13, 26, 0.84)' }}
            >
              <div className="flex flex-col lg:flex-row lg:items-center gap-3.5 lg:gap-5">
                {/* 06 / 07 / F90 Selector */}
                <div className="grid grid-cols-3 sm:flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {(['2106', '2107', 'f90'] as CarModelId[]).map((m) => {
                    const active = config.model === m;
                    const label = m === 'f90' ? 'M5 F90' : `VAZ-${m}`;
                    return (
                      <button
                        key={m}
                        onClick={() => handleSelectModel(m)}
                        className={`flex flex-col items-start px-2.5 sm:px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer sm:min-w-[98px] ${
                          active
                            ? 'bg-white text-[#15101d] border-white'
                            : 'bg-white/5 text-white border-white/10 hover:bg-white/12'
                        }`}
                      >
                        <span className="font-display text-xs sm:text-sm font-bold leading-tight whitespace-nowrap">
                          {label}
                        </span>
                        <span
                          className={`text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap ${
                            active ? 'text-[#15101d]/70' : 'text-white/55'
                          }`}
                        >
                          {CAR_SPECS[m].maxSpeedKmh} km/s
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Paint Swatches */}
                <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[11px] text-white/65">
                    <span>Rəng</span>
                    <span className="text-white/90 font-medium">{activePaint.name}</span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                    {PAINT_SWATCHES.map((sw) => {
                      const active = config.paintId === sw.id;
                      return (
                        <button
                          key={sw.id}
                          onClick={() => updateConfig({ paintId: sw.id })}
                          title={sw.name}
                          aria-label={sw.name}
                          className={`w-7 h-7 rounded-full shrink-0 transition-transform cursor-pointer border-2 ${
                            active
                              ? 'border-white scale-110'
                              : 'border-white/25 hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Custom License Plate */}
                <div className="flex flex-col gap-1 shrink-0 w-full sm:w-auto">
                  <label htmlFor="plate-input" className="text-[11px] text-white/65">
                    Nömrə nişanı
                  </label>
                  <div className="flex items-center rounded-lg overflow-hidden border border-white/20 bg-[#f4f2ec] h-9">
                    <div className="w-7 h-full bg-[#0e3c91] flex flex-col items-center justify-center text-[9px] font-bold text-white leading-none shrink-0">
                      <div className="w-4 h-[2px] bg-[#00b5e2]" />
                      <div className="w-4 h-[2px] bg-[#ef3340]" />
                      <div className="w-4 h-[2px] bg-[#509e2f]" />
                      <span className="mt-0.5">AZ</span>
                    </div>
                    <input
                      id="plate-input"
                      type="text"
                      maxLength={10}
                      value={config.plate}
                      onChange={(e) =>
                        updateConfig({ plate: e.target.value.toUpperCase() })
                      }
                      className="w-full sm:w-[116px] px-2 text-xs font-mono font-bold text-[#141418] bg-transparent outline-none uppercase"
                    />
                  </div>
                </div>

                {/* Play Button */}
                <button
                  onClick={handlePlay}
                  className="flex items-center justify-center gap-2 px-7 h-11 rounded-xl bg-[#e86b4b] hover:bg-[#d85a3a] active:scale-[0.98] text-white font-display font-bold text-base transition-all cursor-pointer shrink-0 shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Oyna</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Poster & Icon Preview Modal */}
      {showArt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 7, 16, 0.84)' }}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-white/15 p-4 sm:p-5 shadow-2xl text-white max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: 'rgba(22, 16, 32, 0.98)' }}
          >
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <h2 className="font-display text-lg font-bold">
                BAKI 3D — Xüsusi Poster və İkon
              </h2>
              <button
                onClick={() => setShowArt(false)}
                aria-label="Bağla"
                className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl overflow-hidden border border-white/15 bg-black/40">
                <img
                  src="/src/assets/images/baki_poster_banner_1798358160612.jpg"
                  alt="BAKI 3D əsas posteri"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-cover"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <img
                    src="/src/assets/images/baki_app_icon_1798358161190.jpg"
                    alt="BAKI 3D ikonu"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-white/20 shrink-0"
                  />
                  <div className="text-xs text-white/75 leading-relaxed">
                    <p className="font-semibold text-white">06 · 07 · M5 F90 · Bakı</p>
                    <p>Divar kağızı və tətbiq ikonu kimi yadda saxlaya bilərsən.</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                  <a
                    href="/src/assets/images/baki_poster_banner_1798358160612.jpg"
                    download="BAKI-3D-Poster.jpg"
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e86b4b] hover:bg-[#d85a3a] text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Posteri endir
                  </a>
                  <a
                    href="/src/assets/images/baki_app_icon_1798358161190.jpg"
                    download="BAKI-3D-Icon.jpg"
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    İkonu endir
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- ACTIVE DRIVING HUD ---------------- */}
      {screen === 'playing' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-3.5 sm:p-5">
          {/* Top Row: Minimap (Left), Drift Banner (Center), Actions & Score (Right) */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <Minimap
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
                traffic={hud.traffic}
                streetName={hud.streetName}
                nextLandmarkLabel={hud.nextLandmarkLabel}
              />
              <div
                className="pointer-events-auto grid grid-cols-2 gap-1 p-1 rounded-lg border border-white/15 w-[116px] sm:w-[136px]"
                style={{ backgroundColor: 'rgba(18, 13, 26, 0.78)' }}
              >
                <button
                  onClick={() => engineRef.current?.teleportToLandmark('qiz-qalasi')}
                  className="px-1.5 py-1 rounded text-[10px] font-medium text-white/85 hover:text-white hover:bg-white/12 whitespace-nowrap transition-colors cursor-pointer"
                >
                  Qız Qalası
                </button>
                <button
                  onClick={() => engineRef.current?.teleportToLandmark('bulvar')}
                  className="px-1.5 py-1 rounded text-[10px] font-medium text-white/85 hover:text-white hover:bg-white/12 whitespace-nowrap transition-colors cursor-pointer"
                >
                  Bulvar
                </button>
                <button
                  onClick={() => engineRef.current?.teleportToLandmark('deniz-mall')}
                  className="px-1.5 py-1 rounded text-[10px] font-medium text-white/85 hover:text-white hover:bg-white/12 whitespace-nowrap transition-colors cursor-pointer"
                >
                  Dəniz Mall
                </button>
                <button
                  onClick={() => engineRef.current?.teleportToLandmark('bayraq')}
                  className="px-1.5 py-1 rounded text-[10px] font-medium text-white/85 hover:text-white hover:bg-white/12 whitespace-nowrap transition-colors cursor-pointer"
                >
                  Bayraq
                </button>
                <button
                  onClick={() => engineRef.current?.teleportToLandmark('soyuq-eller')}
                  className="col-span-2 px-1.5 py-1 rounded text-[10px] font-medium text-amber-200 hover:text-white hover:bg-red-500/25 whitespace-nowrap transition-colors cursor-pointer"
                >
                  Soyuq Əllər, İsti Ürək
                </button>
              </div>
            </div>

            {/* Active Drift Counter */}
            <div className="hidden sm:flex flex-col items-center pt-1 min-w-[160px]">
              {hud.driftActive && hud.driftScore >= 20 && (
                <div
                  className="px-4 py-2 rounded-xl border border-amber-400/35 text-center"
                  style={{ backgroundColor: 'rgba(18, 13, 26, 0.80)' }}
                >
                  <div className="flex items-baseline justify-center gap-2 font-mono tabular-nums">
                    <span className="text-xl font-bold text-amber-300">
                      +{hud.driftScore}
                    </span>
                    <span className="text-sm font-bold text-[#e86b4b]">
                      ×{hud.driftCombo}
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-28 mx-auto rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-75"
                      style={{ width: `${Math.round(hud.driftTimerNorm * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {showBankedBanner && (
                <div
                  className="px-3.5 py-1.5 rounded-lg border border-white/15 font-mono text-sm font-bold text-white tabular-nums"
                  style={{ backgroundColor: 'rgba(18, 13, 26, 0.80)' }}
                >
                  +{hud.lastBankedBonus} xal
                </div>
              )}
            </div>

            {/* Top-Right Score & Compact Utility Controls */}
            <div className="flex flex-col items-end gap-1.5 min-w-0">
              <div
                className="pointer-events-auto flex flex-wrap justify-end items-center gap-0.5 sm:gap-1 p-1 rounded-xl border border-white/15 max-w-[204px] sm:max-w-none"
                style={{ backgroundColor: 'rgba(18, 13, 26, 0.80)' }}
              >
                <button
                  onClick={handleCycleCamera}
                  title={`Kamera: ${CAMERA_LABELS[hud.cameraMode]} (C)`}
                  className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
                </button>
                <button
                  onClick={handleToggleLights}
                  title="Faralar (L)"
                  className="flex items-center justify-center w-8 h-8 rounded-lg text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {hud.headlightsOn ? (
                    <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <LightbulbOff className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  onClick={() =>
                    handleTimeMode(
                      hud.timeMode === 'sunset'
                        ? 'night'
                        : hud.timeMode === 'night'
                          ? 'morning'
                          : 'sunset'
                    )
                  }
                  title={`Vaxt: ${TIME_LABELS[hud.timeMode]}`}
                  className="flex items-center justify-center w-8 h-8 rounded-lg text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {hud.timeMode === 'sunset' ? (
                    <Sunset className="w-3.5 h-3.5 text-orange-300" />
                  ) : hud.timeMode === 'night' ? (
                    <Moon className="w-3.5 h-3.5 text-indigo-300" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-yellow-200" />
                  )}
                </button>
                <button
                  onClick={handleToggleMute}
                  title={muted ? 'Səsi aç' : 'Səsi bağla'}
                  className="flex items-center justify-center w-8 h-8 rounded-lg text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-white/50" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  onClick={handleReset}
                  title="Sıfırla (R)"
                  className="flex items-center justify-center w-8 h-8 rounded-lg text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setShowTouchPad((s) => !s)}
                  title="Ekran düymələri"
                  className={`flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                    showTouchPad
                      ? 'bg-[#e86b4b] text-white'
                      : 'text-white/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleOpenMenu}
                  title="Qaraj"
                  className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                >
                  <Car className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Qaraj</span>
                </button>
              </div>

              {/* Clean unboxed Score Metadata */}
              <div
                className="flex items-center gap-2 text-xs text-white/85 font-mono tabular-nums px-1"
                style={{ textShadow: '0 1px 6px rgba(0,0,0,0.65)' }}
              >
                <span>Xal {hud.totalScore}</span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="text-white/65">Rekord {hud.bestScore}</span>
              </div>
            </div>
          </div>

          {/* Mobile Drift Banner */}
          {hud.driftActive && hud.driftScore >= 20 && (
            <div className="sm:hidden flex justify-center -mt-4">
              <div
                className="px-3.5 py-1.5 rounded-xl border border-amber-400/35 font-mono tabular-nums text-base font-bold text-amber-300"
                style={{ backgroundColor: 'rgba(18, 13, 26, 0.82)' }}
              >
                +{hud.driftScore} <span className="text-[#e86b4b]">×{hud.driftCombo}</span>
              </div>
            </div>
          )}

          {/* Bottom Row: Keys / Touch Pad (Left) & Speedometer (Right) */}
          <div className="flex items-end justify-between gap-3">
            {/* Desktop keyboard hints or Mobile touch steering */}
            {showTouchPad ? (
              <div className="pointer-events-auto flex items-end gap-2">
                <button
                  onPointerDown={() => engineRef.current?.setTouchInput({ left: true })}
                  onPointerUp={() => engineRef.current?.setTouchInput({ left: false })}
                  onPointerLeave={() => engineRef.current?.setTouchInput({ left: false })}
                  onPointerCancel={() => engineRef.current?.setTouchInput({ left: false })}
                  className="w-14 h-14 rounded-2xl border border-white/20 text-white font-bold text-xl active:bg-white/25 cursor-pointer"
                  style={{ backgroundColor: 'rgba(18, 13, 26, 0.78)' }}
                  aria-label="Sola"
                >
                  ‹
                </button>
                <button
                  onPointerDown={() => engineRef.current?.setTouchInput({ right: true })}
                  onPointerUp={() => engineRef.current?.setTouchInput({ right: false })}
                  onPointerLeave={() => engineRef.current?.setTouchInput({ right: false })}
                  onPointerCancel={() => engineRef.current?.setTouchInput({ right: false })}
                  className="w-14 h-14 rounded-2xl border border-white/20 text-white font-bold text-xl active:bg-white/25 cursor-pointer"
                  style={{ backgroundColor: 'rgba(18, 13, 26, 0.78)' }}
                  aria-label="Sağa"
                >
                  ›
                </button>
                <button
                  onPointerDown={() => engineRef.current?.setHorn(true)}
                  onPointerUp={() => engineRef.current?.setHorn(false)}
                  onPointerLeave={() => engineRef.current?.setHorn(false)}
                  onPointerCancel={() => engineRef.current?.setHorn(false)}
                  className="px-3 h-11 rounded-xl border border-white/15 text-xs font-medium text-white/85 active:bg-amber-500/30 cursor-pointer"
                  style={{ backgroundColor: 'rgba(18, 13, 26, 0.78)' }}
                >
                  Siqnal
                </button>
              </div>
            ) : (
              <div
                className="hidden sm:flex items-center gap-2 text-xs text-white/75 px-3 py-1.5 rounded-lg border border-white/10"
                style={{ backgroundColor: 'rgba(18, 13, 26, 0.68)' }}
              >
                <span>WASD / Oxlar: Sürüş</span>
                <span className="text-white/35">·</span>
                <span>Space: Drift</span>
                <span className="text-white/35">·</span>
                <span>C: Kamera</span>
                <span className="text-white/35">·</span>
                <span>H: Siqnal</span>
              </div>
            )}

            {/* Right: Touch Pedals (when enabled) + Speedometer */}
            <div className="flex items-end gap-2.5">
              {showTouchPad && (
                <div className="pointer-events-auto flex items-end gap-2">
                  <button
                    onPointerDown={() => engineRef.current?.setTouchInput({ handbrake: true })}
                    onPointerUp={() => engineRef.current?.setTouchInput({ handbrake: false })}
                    onPointerLeave={() => engineRef.current?.setTouchInput({ handbrake: false })}
                    onPointerCancel={() => engineRef.current?.setTouchInput({ handbrake: false })}
                    className="px-3 h-12 rounded-xl border border-amber-400/35 text-xs font-semibold text-amber-200 active:bg-amber-500/30 cursor-pointer"
                    style={{ backgroundColor: 'rgba(18, 13, 26, 0.80)' }}
                  >
                    Drift
                  </button>
                  <button
                    onPointerDown={() => engineRef.current?.setTouchInput({ brake: true })}
                    onPointerUp={() => engineRef.current?.setTouchInput({ brake: false })}
                    onPointerLeave={() => engineRef.current?.setTouchInput({ brake: false })}
                    onPointerCancel={() => engineRef.current?.setTouchInput({ brake: false })}
                    className="w-14 h-14 rounded-2xl border border-red-400/35 text-xs font-semibold text-red-200 active:bg-red-500/30 cursor-pointer"
                    style={{ backgroundColor: 'rgba(18, 13, 26, 0.80)' }}
                  >
                    Əyləc
                  </button>
                  <button
                    onPointerDown={() => engineRef.current?.setTouchInput({ throttle: true })}
                    onPointerUp={() => engineRef.current?.setTouchInput({ throttle: false })}
                    onPointerLeave={() => engineRef.current?.setTouchInput({ throttle: false })}
                    onPointerCancel={() => engineRef.current?.setTouchInput({ throttle: false })}
                    className="w-16 h-16 rounded-2xl border border-[#e86b4b] bg-[#e86b4b]/90 text-sm font-bold text-white active:bg-[#d85a3a] cursor-pointer"
                  >
                    Qaz
                  </button>
                </div>
              )}

              {/* Minimal Crisp Digital Speedometer & RPM Bar */}
              <div
                className="flex flex-col gap-1.5 px-4 py-2.5 rounded-2xl border border-white/15 min-w-[138px]"
                style={{ backgroundColor: 'rgba(18, 13, 26, 0.82)' }}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums leading-none">
                      {String(hud.speedKmh).padStart(3, '0')}
                    </span>
                    <span className="text-[10px] font-medium text-white/55">
                      KM/S
                    </span>
                  </div>
                  <span className="font-display text-lg font-extrabold text-[#e86b4b] tabular-nums leading-none">
                    {hud.gearLabel}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${Math.round(hud.rpmNorm * 100)}%`,
                      backgroundColor:
                        hud.rpmNorm > 0.82 ? '#ef4444' : hud.rpmNorm > 0.62 ? '#f59e0b' : '#e86b4b',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-white/50 font-mono tabular-nums">
                  <span>{config.model === 'f90' ? 'M5 F90' : `VAZ-${config.model}`}</span>
                  <span>{hud.distanceKm.toFixed(1)} km</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
