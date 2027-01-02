import { ClockSnapshot, Season } from '@/core';

interface SeasonPalette {
  readonly grassBase: string;
  readonly grassAccent: string;
  readonly foliageDark: string;
  readonly foliageLight: string;
  readonly blossom: string;
  readonly pathLight: string;
  readonly pathDark: string;
  readonly roofMain: string;
  readonly roofHighlight: string;
}

const SEASON_PALETTES: Record<Season, SeasonPalette> = {
  Spring: {
    grassBase: '#5d9b4d',
    grassAccent: '#74b65e',
    foliageDark: '#2f6d3c',
    foliageLight: '#4f9954',
    blossom: '#f7b2d9',
    pathLight: '#d8c29d',
    pathDark: '#b89f78',
    roofMain: '#a64d3c',
    roofHighlight: '#c76450',
  },
  Summer: {
    grassBase: '#4c8f3f',
    grassAccent: '#69ad4f',
    foliageDark: '#235e32',
    foliageLight: '#3c8545',
    blossom: '#f9d65c',
    pathLight: '#dfca9f',
    pathDark: '#bea476',
    roofMain: '#9b4a36',
    roofHighlight: '#bc624a',
  },
  Autumn: {
    grassBase: '#8f7d3a',
    grassAccent: '#a89246',
    foliageDark: '#8c3b24',
    foliageLight: '#d46b2c',
    blossom: '#f2a649',
    pathLight: '#cdb692',
    pathDark: '#a78d69',
    roofMain: '#7d3a2f',
    roofHighlight: '#9d4c3e',
  },
  Winter: {
    grassBase: '#c6d6e2',
    grassAccent: '#dce8f0',
    foliageDark: '#365863',
    foliageLight: '#5a8391',
    blossom: '#ffffff',
    pathLight: '#9eaab8',
    pathDark: '#7d8a99',
    roofMain: '#5d4a66',
    roofHighlight: '#7c6588',
  },
};

interface DaylightTint {
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly overlayColor: string;
  readonly lanternGlowAlpha: number;
}

function getDaylightTint(minuteOfDay: number): DaylightTint {
  // 06:00 - 09:00: Golden Dawn
  if (minuteOfDay < 9 * 60) {
    return {
      skyTop: '#5b82b8',
      skyBottom: '#f2be85',
      overlayColor: 'rgba(255, 200, 120, 0.10)',
      lanternGlowAlpha: 0.35,
    };
  }
  // 09:00 - 17:00: Cozy Daylight
  if (minuteOfDay < 17 * 60) {
    return {
      skyTop: '#4e8cc9',
      skyBottom: '#a7d6f5',
      overlayColor: 'rgba(255, 255, 240, 0.03)',
      lanternGlowAlpha: 0.1,
    };
  }
  // 17:00 - 20:00: Warm Sunset
  if (minuteOfDay < 20 * 60) {
    return {
      skyTop: '#4e4278',
      skyBottom: '#e57c58',
      overlayColor: 'rgba(215, 105, 55, 0.18)',
      lanternGlowAlpha: 0.65,
    };
  }
  // 20:00 - 02:00: Starry Night
  return {
    skyTop: '#131836',
    skyBottom: '#262d57',
    overlayColor: 'rgba(15, 20, 56, 0.42)',
    lanternGlowAlpha: 0.95,
  };
}

/**
 * Renders a crisp pixel-art cozy fantasy homestead clearing on an HTML5 2D Canvas.
 * Uses a low-res internal virtual grid (320x180) scaled smoothly onto the target canvas
 * to preview seasonal palettes, daylight progression, and Arcane Waystone glow.
 */
export function drawCozyMeadow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clock: ClockSnapshot,
  elapsedSeconds: number
): void {
  const palette = SEASON_PALETTES[clock.season];
  const lighting = getDaylightTint(clock.minuteOfDay);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const scaleX = width / 320;
  const scaleY = height / 180;
  ctx.scale(scaleX, scaleY);

  // 1. Sky Horizon Band
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 54);
  skyGrad.addColorStop(0, lighting.skyTop);
  skyGrad.addColorStop(1, lighting.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 320, 54);

  // Twinkling stars at evening/night
  if (clock.minuteOfDay >= 19 * 60) {
    ctx.fillStyle = '#fff5d1';
    const stars = [
      [28, 12], [74, 22], [116, 9], [164, 18], [218, 11], [268, 24], [296, 10],
    ] as const;
    for (let i = 0; i < stars.length; i += 1) {
      const star = stars[i];
      if (star === undefined) continue;
      const pulse = Math.sin(elapsedSeconds * 2.4 + i * 1.3) > -0.2 ? 2 : 1;
      ctx.fillRect(star[0], star[1], pulse, pulse);
    }
  }

  // Distant Fantasy Mountain Ridge
  ctx.fillStyle = clock.season === 'Winter' ? '#6d8299' : '#4a5a75';
  ctx.beginPath();
  ctx.moveTo(0, 54);
  ctx.lineTo(44, 30);
  ctx.lineTo(92, 48);
  ctx.lineTo(156, 22);
  ctx.lineTo(222, 46);
  ctx.lineTo(278, 28);
  ctx.lineTo(320, 48);
  ctx.lineTo(320, 54);
  ctx.closePath();
  ctx.fill();

  // 2. Top-Down Meadow Ground Tiles (16x16 grid below horizon)
  ctx.fillStyle = palette.grassBase;
  ctx.fillRect(0, 52, 320, 128);

  const tileSize = 16;
  for (let row = 3; row < 12; row += 1) {
    for (let col = 0; col < 20; col += 1) {
      const x = col * tileSize;
      const y = row * tileSize;
      if ((row + col) % 2 === 0) {
        ctx.fillStyle = palette.grassAccent;
        ctx.fillRect(x + 2, y + 4, 4, 2);
        ctx.fillRect(x + 10, y + 11, 3, 2);
      }
      if ((row * 7 + col * 13) % 11 === 0) {
        ctx.fillStyle = palette.blossom;
        ctx.fillRect(x + 7, y + 6, 3, 3);
      }
    }
  }

  // 3. Cobblestone Village Road
  ctx.fillStyle = palette.pathDark;
  ctx.fillRect(0, 126, 320, 20);
  ctx.fillStyle = palette.pathLight;
  for (let x = 4; x < 320; x += 14) {
    ctx.fillRect(x, 129, 10, 6);
    ctx.fillRect(x + 5, 137, 9, 6);
  }
  // Branch path up to cottage door
  ctx.fillStyle = palette.pathDark;
  ctx.fillRect(102, 108, 18, 20);
  ctx.fillStyle = palette.pathLight;
  ctx.fillRect(105, 111, 12, 6);
  ctx.fillRect(105, 119, 12, 6);

  // 4. Cozy Homestead Cottage
  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fillRect(74, 108, 72, 6);
  // Timber Walls
  ctx.fillStyle = '#e7d5b5';
  ctx.fillRect(76, 76, 68, 34);
  ctx.fillStyle = '#8b6242';
  ctx.fillRect(76, 76, 4, 34);
  ctx.fillRect(140, 76, 4, 34);
  ctx.fillRect(76, 106, 68, 4);
  // Pitched Roof
  ctx.fillStyle = palette.roofMain;
  ctx.fillRect(70, 58, 80, 20);
  ctx.fillStyle = palette.roofHighlight;
  ctx.fillRect(74, 62, 72, 4);
  ctx.fillRect(74, 70, 72, 4);
  // Chimney + gentle smoke puff
  ctx.fillStyle = '#736d78';
  ctx.fillRect(126, 46, 10, 14);
  const smokeOffset = Math.floor((elapsedSeconds * 8) % 14);
  ctx.fillStyle = 'rgba(240, 240, 248, 0.55)';
  ctx.fillRect(129, 40 - smokeOffset, 5, 4);
  ctx.fillRect(131, 32 - smokeOffset, 4, 4);
  // Door
  ctx.fillStyle = '#6c4229';
  ctx.fillRect(104, 88, 14, 22);
  ctx.fillStyle = '#f2c96b';
  ctx.fillRect(114, 98, 2, 2);
  // Glowing Windows
  ctx.fillStyle = '#4e3524';
  ctx.fillRect(84, 84, 14, 12);
  ctx.fillRect(124, 84, 12, 12);
  ctx.fillStyle = clock.minuteOfDay >= 17 * 60 ? '#ffd873' : '#9fd5e8';
  ctx.fillRect(86, 86, 10, 8);
  ctx.fillRect(126, 86, 8, 8);

  // 5. Cozy Tilled Farm Plot (6x3 soil rows)
  ctx.fillStyle = '#6b472d';
  ctx.fillRect(166, 84, 64, 34);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      const sx = 170 + c * 10;
      const sy = 88 + r * 10;
      ctx.fillStyle = '#533520';
      ctx.fillRect(sx, sy, 8, 7);
      // Crop sprout grows with day of season
      const growthStage = Math.min(3, Math.floor((clock.day - 1) / 7) + 1);
      ctx.fillStyle = clock.season === 'Winter' ? '#a7d2e8' : '#74cf59';
      ctx.fillRect(sx + 2, sy + (5 - growthStage), 4, growthStage + 1);
      if (growthStage >= 3 && clock.season !== 'Winter') {
        ctx.fillStyle = palette.blossom;
        ctx.fillRect(sx + 3, sy + 1, 2, 2);
      }
    }
  }

  // 6. Arcane Waystone Monolith (right clearing)
  const runePulse = 0.55 + 0.45 * Math.sin(elapsedSeconds * 3.0);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(256, 108, 22, 6);
  ctx.fillStyle = '#5c667a';
  ctx.fillRect(260, 74, 14, 36);
  ctx.fillStyle = '#7c89a3';
  ctx.fillRect(262, 70, 10, 6);
  // Glowing Arcane Runes
  ctx.fillStyle = `rgba(96, 225, 255, ${runePulse.toFixed(2)})`;
  ctx.fillRect(265, 80, 4, 4);
  ctx.fillRect(266, 88, 2, 10);
  ctx.fillRect(264, 92, 6, 2);

  // 7. Pixel-Art Fantasy Trees
  const treeCoords = [
    [26, 72],
    [48, 96],
    [288, 74],
    [22, 152],
    [290, 150],
  ] as const;
  for (const [tx, ty] of treeCoords) {
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(tx + 5, ty + 14, 6, 10);
    ctx.fillStyle = palette.foliageDark;
    ctx.fillRect(tx, ty + 2, 16, 14);
    ctx.fillStyle = palette.foliageLight;
    ctx.fillRect(tx + 2, ty, 12, 10);
  }

  // 8. Daylight / Night Atmospheric Tint + Warm Lantern Halo
  ctx.fillStyle = lighting.overlayColor;
  ctx.fillRect(0, 0, 320, 180);

  if (lighting.lanternGlowAlpha > 0.15) {
    const glow = ctx.createRadialGradient(111, 96, 4, 111, 96, 44);
    glow.addColorStop(0, `rgba(255, 210, 110, ${(lighting.lanternGlowAlpha * 0.45).toFixed(2)})`);
    glow.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(60, 48, 104, 96);
  }

  // Paused soft vignette badge inside canvas
  if (clock.status === 'PAUSED') {
    ctx.fillStyle = 'rgba(14, 12, 24, 0.35)';
    ctx.fillRect(0, 0, 320, 180);
  }

  ctx.restore();
}
