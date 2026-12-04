import fs from 'fs';
import path from 'path';
import { BUILTIN_CURSORS } from '../src/data/cursors.ts';
import { CursorImageFrame, encodeAniFile, encodeCurFile } from '../src/utils/cursorBinary.ts';
import { renderCursorFrame } from '../src/utils/cursorRasterizer.ts';

const outDir = path.resolve(process.cwd(), 'public', 'cursors');
fs.mkdirSync(outDir, { recursive: true });

const CUR_SIZES = [32, 48, 64];
const ANI_SIZES = [32, 48];

function buildMultiDpiFrame(
  cursorId: string,
  sizes: number[],
  hotspotX64: number,
  hotspotY64: number,
  frameIdx: number,
  totalFrames: number
): CursorImageFrame[] {
  return sizes.map((size) => {
    const scale = size / 64;
    return {
      width: size,
      height: size,
      hotspotX: Math.round(hotspotX64 * scale),
      hotspotY: Math.round(hotspotY64 * scale),
      rgba: renderCursorFrame(cursorId, size, frameIdx, totalFrames),
    };
  });
}

let curCount = 0;
let aniCount = 0;

for (const cursor of BUILTIN_CURSORS) {
  const staticFrames = buildMultiDpiFrame(
    cursor.id,
    CUR_SIZES,
    cursor.hotspotX,
    cursor.hotspotY,
    0,
    1
  );
  const curBytes = encodeCurFile(staticFrames);
  fs.writeFileSync(path.join(outDir, `${cursor.slug}.cur`), curBytes);
  curCount++;

  if (cursor.format === 'ani' || cursor.format === 'both') {
    const framesCount = cursor.frameCount ?? 8;
    const jiffies = Math.max(2, Math.round(60 / (cursor.fps ?? 12)));
    const frameGroups: CursorImageFrame[][] = [];
    for (let f = 0; f < framesCount; f++) {
      frameGroups.push(
        buildMultiDpiFrame(
          cursor.id,
          ANI_SIZES,
          cursor.hotspotX,
          cursor.hotspotY,
          f,
          framesCount
        )
      );
    }
    const aniBytes = encodeAniFile(frameGroups, jiffies);
    fs.writeFileSync(path.join(outDir, `${cursor.slug}.ani`), aniBytes);
    aniCount++;
  }
}

console.log(`Generated ${curCount} .cur and ${aniCount} .ani files in ${outDir}`);
