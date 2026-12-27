import { DENIZ_MALL_CENTER, DENIZ_MALL_Z_RANGE, FLAG_CENTER, HILL_RAMP_END_Z, HILL_RAMP_START_Z, SOYUQ_ELLER_Z_RANGE } from '../game/constants';
import type { MinimapTrafficDot } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  traffic: MinimapTrafficDot[];
  streetName: string;
  nextLandmarkLabel: string;
}

// Forward direction (-Z: Deniz Mall 3km ahead & Hilltop Flag Square +8km ahead) is UP (y = 0)
// Matches 3D screen left (-X Old City) and right (+X Caspian Sea)!
function toMapX(wx: number): number {
  return ((wx + 128) / 236) * 136;
}

function toMapY(wz: number): number {
  return ((wz + 1530) / 1790) * 148;
}

export function Minimap({
  playerX,
  playerZ,
  playerYaw,
  traffic,
  streetName,
  nextLandmarkLabel,
}: MinimapProps) {
  const px = toMapX(playerX);
  const py = toMapY(playerZ);
  // Arrow points UP (0°) when facing -Z (playerYaw = PI), RIGHT (+90°) when facing +X (PI/2)
  const headingDeg = (Math.atan2(Math.sin(playerYaw), -Math.cos(playerYaw)) * 180) / Math.PI;

  const yRect = (zTop: number, zBot: number) => ({
    y: Math.min(toMapY(zTop), toMapY(zBot)),
    h: Math.abs(toMapY(zBot) - toMapY(zTop)),
  });

  const bulvar1 = yRect(DENIZ_MALL_Z_RANGE[1], 255);
  const bulvar2 = yRect(HILL_RAMP_START_Z, DENIZ_MALL_Z_RANGE[0]);
  const mallPier = yRect(DENIZ_MALL_Z_RANGE[0], DENIZ_MALL_Z_RANGE[1]);
  const fairRect = yRect(SOYUQ_ELLER_Z_RANGE[0], SOYUQ_ELLER_Z_RANGE[1]);
  const ramp = yRect(HILL_RAMP_END_Z, HILL_RAMP_START_Z);
  const flagPlaza = yRect(-1510, HILL_RAMP_END_Z);
  const mainRoad = yRect(HILL_RAMP_START_Z, 255);
  const oldPlaza = yRect(2, 40);
  const c1 = yRect(92, 112);
  const c2 = yRect(-16, -2);
  const c3 = yRect(-145, -123);
  const westAve = yRect(-144, 112);
  const oldAlley = yRect(-134, -2);

  return (
    <div className="flex flex-col gap-1 select-none pointer-events-none">
      <div
        className="relative w-[116px] h-[130px] sm:w-[136px] sm:h-[148px] rounded-xl overflow-hidden border border-white/15 shadow-lg"
        style={{ backgroundColor: 'rgba(18, 13, 26, 0.80)' }}
      >
        <svg viewBox="0 0 136 148" className="w-full h-full">
          {/* Caspian Sea waterfront (East, X > 34, RIGHT side matching screen!) */}
          <rect x={toMapX(34)} y={0} width={86} height={148} fill="rgba(45, 98, 146, 0.45)" />

          {/* Dənizkənarı Bulvar green seaside park strips */}
          <rect
            x={toMapX(14.5)}
            y={bulvar1.y}
            width={toMapX(34) - toMapX(14.5)}
            height={bulvar1.h}
            fill="rgba(78, 128, 76, 0.36)"
          />
          <rect
            x={toMapX(14.5)}
            y={bulvar2.y}
            width={toMapX(34) - toMapX(14.5)}
            height={bulvar2.h}
            fill="rgba(78, 128, 76, 0.36)"
          />

          {/* Hilltop Flag Square Plateau (TOP of map — straight ahead!) */}
          <rect
            x={toMapX(-26)}
            y={flagPlaza.y}
            width={toMapX(58) - toMapX(-26)}
            height={flagPlaza.h}
            rx={2}
            fill="rgba(218, 200, 178, 0.36)"
            stroke="rgba(245, 224, 192, 0.60)"
            strokeWidth={0.9}
          />

          {/* Uphill climb ramp leading up to Flag Square */}
          <rect
            x={toMapX(-14.5)}
            y={ramp.y}
            width={toMapX(14.5) - toMapX(-14.5)}
            height={ramp.h}
            fill="rgba(235, 168, 86, 0.32)"
            stroke="rgba(245, 185, 100, 0.55)"
            strokeWidth={0.6}
          />

          {/* Soyuq Əllər, İsti Ürək Festive Fair Terrace on Bulvar */}
          <rect
            x={toMapX(14.5)}
            y={fairRect.y}
            width={toMapX(52.5) - toMapX(14.5)}
            height={fairRect.h}
            rx={1.5}
            fill="rgba(182, 42, 46, 0.58)"
            stroke="rgba(255, 224, 132, 0.85)"
            strokeWidth={0.8}
          />

          {/* Deniz Mall Waterfront Pier (3 km ahead on RIGHT seaside!) */}
          <rect
            x={toMapX(14.5)}
            y={mallPier.y}
            width={toMapX(98) - toMapX(14.5)}
            height={mallPier.h}
            rx={2}
            fill="rgba(232, 224, 214, 0.34)"
            stroke="rgba(245, 240, 232, 0.58)"
            strokeWidth={0.9}
          />

          {/* Main Neftçilər prospekti running straight UP toward Deniz Mall & Hill */}
          <rect
            x={toMapX(-14.5)}
            y={mainRoad.y}
            width={toMapX(14.5) - toMapX(-14.5)}
            height={mainRoad.h}
            fill="rgba(255,255,255,0.22)"
          />
          {/* Cross streets: Z = 102, Z = -8 (Old City), Z = -134 (Azneft) */}
          <rect x={toMapX(-102)} y={c1.y} width={toMapX(-12) - toMapX(-102)} height={c1.h} fill="rgba(255,255,255,0.18)" />
          <rect x={toMapX(-100)} y={c2.y} width={toMapX(-12) - toMapX(-100)} height={c2.h} fill="rgba(244, 180, 110, 0.28)" />
          <rect x={toMapX(-102)} y={c3.y} width={toMapX(-12) - toMapX(-102)} height={c3.h} fill="rgba(255,255,255,0.18)" />
          {/* Outer west avenue X = -96 */}
          <rect x={toMapX(-104)} y={westAve.y} width={toMapX(-88) - toMapX(-104)} height={westAve.h} fill="rgba(255,255,255,0.18)" />
          {/* Inner Old City alley X = -64 */}
          <rect x={toMapX(-70)} y={oldAlley.y} width={toMapX(-58) - toMapX(-70)} height={oldAlley.h} fill="rgba(244, 180, 110, 0.22)" />
          {/* Qız Qalası Plaza */}
          <rect x={toMapX(-62)} y={oldPlaza.y} width={toMapX(-14) - toMapX(-62)} height={oldPlaza.h} fill="rgba(244, 180, 110, 0.24)" />

          {/* Landmarks: Flame Towers, Qız Qalası, Grand Hotel, Deniz Mall star, Flag Square tricolor */}
          <circle cx={toMapX(-108)} cy={toMapY(-198)} r={3.4} fill="rgba(255, 132, 56, 0.90)" />
          <circle cx={toMapX(-38)} cy={toMapY(22)} r={2.8} fill="#e8c898" stroke="#4a3826" strokeWidth={0.7} />
          <rect
            x={toMapX(-46)}
            y={toMapY(56) - 2.5}
            width={5}
            height={5}
            rx={1}
            fill="rgba(204, 128, 96, 0.72)"
          />
          {/* Deniz Mall white star circle */}
          <circle
            cx={toMapX(DENIZ_MALL_CENTER.x)}
            cy={toMapY(DENIZ_MALL_CENTER.z)}
            r={4.8}
            fill="#f5f3ef"
            stroke="#36587a"
            strokeWidth={1.1}
          />
          {/* Azerbaijan tricolor marker atop Flag Square hill */}
          <g transform={`translate(${toMapX(FLAG_CENTER.x) - 4.5}, ${toMapY(FLAG_CENTER.z) - 3})`}>
            <rect x={0} y={0} width={9} height={2} fill="#00b5e2" />
            <rect x={0} y={2} width={9} height={2} fill="#ef3340" />
            <rect x={0} y={4} width={9} height={2} fill="#509e2f" />
          </g>

          {/* AI traffic dots */}
          {traffic.map((t, idx) => (
            <circle
              key={idx}
              cx={toMapX(t.x)}
              cy={toMapY(t.z)}
              r={2.0}
              fill={t.color}
              stroke="rgba(0,0,0,0.65)"
              strokeWidth={0.6}
            />
          ))}

          {/* Player arrow */}
          <g transform={`translate(${px}, ${py}) rotate(${headingDeg})`}>
            <polygon
              points="0,-5.5 4.2,4.8 0,2.6 -4.2,4.8"
              fill="#f59e0b"
              stroke="#111015"
              strokeWidth={1.1}
            />
          </g>
        </svg>
      </div>
      <div
        className="w-[116px] sm:w-[136px] px-1.5 py-1 rounded-lg border border-white/10 leading-tight"
        style={{ backgroundColor: 'rgba(18, 13, 26, 0.78)' }}
      >
        <div className="text-[10px] sm:text-[11px] font-medium tracking-wide text-white/95 truncate">
          {streetName}
        </div>
        <div className="text-[10px] font-mono tabular-nums text-amber-300/95 truncate">
          {nextLandmarkLabel}
        </div>
      </div>
    </div>
  );
}
