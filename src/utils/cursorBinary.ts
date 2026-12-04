/**
 * Windows .cur & .ani Binary Encoder
 * Produces spec-compliant 32-bit BGRA DIB cursors (multi-DPI) and RIFF ACON animated cursors.
 */

export interface CursorImageFrame {
  width: number;
  height: number;
  hotspotX: number;
  hotspotY: number;
  /** Straight RGBA pixel buffer (length = width * height * 4) */
  rgba: Uint8Array | Uint8ClampedArray;
}

function writeUint16LE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
}

function writeUint32LE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
  buf[offset + 2] = (val >>> 16) & 0xff;
  buf[offset + 3] = (val >>> 24) & 0xff;
}

function writeInt32LE(buf: Uint8Array, offset: number, val: number): void {
  writeUint32LE(buf, offset, val | 0);
}

function writeAscii(buf: Uint8Array, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    buf[offset + i] = str.charCodeAt(i) & 0xff;
  }
}

function encodeDibEntry(frame: CursorImageFrame): Uint8Array {
  const { width, height, rgba } = frame;
  const headerSize = 40;
  const xorSize = width * height * 4;
  const andRowStride = Math.ceil(width / 32) * 4;
  const andSize = andRowStride * height;
  const totalSize = headerSize + xorSize + andSize;

  const out = new Uint8Array(totalSize);

  // BITMAPINFOHEADER (40 bytes)
  writeUint32LE(out, 0, 40); // biSize
  writeInt32LE(out, 4, width); // biWidth
  writeInt32LE(out, 8, height * 2); // biHeight (XOR + AND)
  writeUint16LE(out, 12, 1); // biPlanes
  writeUint16LE(out, 14, 32); // biBitCount (32-bit BGRA)
  writeUint32LE(out, 16, 0); // biCompression = BI_RGB
  writeUint32LE(out, 20, xorSize); // biSizeImage
  writeInt32LE(out, 24, 0); // biXPelsPerMeter
  writeInt32LE(out, 28, 0); // biYPelsPerMeter
  writeUint32LE(out, 32, 0); // biClrUsed
  writeUint32LE(out, 36, 0); // biClrImportant

  // XOR mask: bottom-up BGRA
  let dst = headerSize;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const r = rgba[src];
      const g = rgba[src + 1];
      const b = rgba[src + 2];
      const a = rgba[src + 3];
      out[dst++] = b;
      out[dst++] = g;
      out[dst++] = r;
      out[dst++] = a;
    }
  }

  // AND mask: bottom-up 1-bit per pixel (1 = transparent, 0 = opaque/alpha)
  const andOffset = headerSize + xorSize;
  for (let y = height - 1; y >= 0; y--) {
    const rowOut = andOffset + (height - 1 - y) * andRowStride;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const alpha = rgba[src + 3];
      // Mark fully transparent pixels (alpha === 0) as 1 in AND mask
      if (alpha === 0) {
        const byteIdx = rowOut + (x >> 3);
        const bitMask = 0x80 >> (x & 7);
        out[byteIdx] |= bitMask;
      }
    }
  }

  return out;
}

/**
 * Encodes one or more resolution frames (e.g. 32x32, 48x48, 64x64) into a single
 * multi-DPI Windows .cur binary file.
 */
export function encodeCurFile(frames: CursorImageFrame[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('encodeCurFile requires at least one frame.');
  }

  const count = frames.length;
  const dirHeaderSize = 6 + count * 16;
  const dibs = frames.map(encodeDibEntry);
  const totalBytes = dirHeaderSize + dibs.reduce((sum, b) => sum + b.length, 0);

  const file = new Uint8Array(totalBytes);

  // ICONDIR
  writeUint16LE(file, 0, 0); // idReserved
  writeUint16LE(file, 2, 2); // idType = 2 (Cursor)
  writeUint16LE(file, 4, count); // idCount

  let dataOffset = dirHeaderSize;
  for (let i = 0; i < count; i++) {
    const f = frames[i];
    const dib = dibs[i];
    const entryOffset = 6 + i * 16;

    file[entryOffset] = f.width >= 256 ? 0 : f.width;
    file[entryOffset + 1] = f.height >= 256 ? 0 : f.height;
    file[entryOffset + 2] = 0; // bColorCount
    file[entryOffset + 3] = 0; // bReserved
    writeUint16LE(file, entryOffset + 4, Math.max(0, Math.min(f.width - 1, Math.round(f.hotspotX))));
    writeUint16LE(file, entryOffset + 6, Math.max(0, Math.min(f.height - 1, Math.round(f.hotspotY))));
    writeUint32LE(file, entryOffset + 8, dib.length);
    writeUint32LE(file, entryOffset + 12, dataOffset);

    file.set(dib, dataOffset);
    dataOffset += dib.length;
  }

  return file;
}

/**
 * Encodes a sequence of frames (each frame can contain multi-DPI sizes) into a
 * Windows RIFF ACON (.ani) animated cursor binary file.
 * @param frameGroups Array of frames; each frame is an array of multi-DPI resolutions.
 * @param jiffies Frame display duration in 1/60s ticks (default 5 = ~12 fps).
 */
export function encodeAniFile(
  frameGroups: CursorImageFrame[][],
  jiffies = 5
): Uint8Array {
  if (frameGroups.length === 0) {
    throw new Error('encodeAniFile requires at least one frame.');
  }

  const curBlobs = frameGroups.map((group) => encodeCurFile(group));

  // Calculate frame chunk sizes (RIFF chunks must be word-aligned)
  const paddedChunkSizes = curBlobs.map((blob) => 8 + blob.length + (blob.length % 2));
  const framListPayloadSize = 4 + paddedChunkSizes.reduce((a, b) => a + b, 0);
  const anihPayloadSize = 36;
  const anihChunkSize = 8 + anihPayloadSize;
  const listChunkSize = 8 + framListPayloadSize;
  const totalFileSize = 12 + anihChunkSize + listChunkSize; // RIFF + size + ACON + chunks

  const out = new Uint8Array(totalFileSize);
  let pos = 0;

  // RIFF header
  writeAscii(out, pos, 'RIFF');
  pos += 4;
  writeUint32LE(out, pos, totalFileSize - 8);
  pos += 4;
  writeAscii(out, pos, 'ACON');
  pos += 4;

  // anih chunk
  writeAscii(out, pos, 'anih');
  pos += 4;
  writeUint32LE(out, pos, anihPayloadSize);
  pos += 4;

  writeUint32LE(out, pos, 36); // cbSizeof
  writeUint32LE(out, pos + 4, curBlobs.length); // cFrames
  writeUint32LE(out, pos + 8, curBlobs.length); // cSteps
  writeUint32LE(out, pos + 12, 0); // iWidth
  writeUint32LE(out, pos + 16, 0); // iHeight
  writeUint32LE(out, pos + 20, 0); // iBitCount
  writeUint32LE(out, pos + 24, 1); // cPlanes
  writeUint32LE(out, pos + 28, jiffies); // iDispRate (1/60s jiffies)
  writeUint32LE(out, pos + 32, 1); // bfAttributes = AF_ICON (1)
  pos += anihPayloadSize;

  // LIST fram chunk
  writeAscii(out, pos, 'LIST');
  pos += 4;
  writeUint32LE(out, pos, framListPayloadSize);
  pos += 4;
  writeAscii(out, pos, 'fram');
  pos += 4;

  for (let i = 0; i < curBlobs.length; i++) {
    const blob = curBlobs[i];
    writeAscii(out, pos, 'icon');
    pos += 4;
    writeUint32LE(out, pos, blob.length);
    pos += 4;
    out.set(blob, pos);
    pos += blob.length;
    if (blob.length % 2 === 1) {
      out[pos++] = 0;
    }
  }

  return out;
}

/**
 * Generates a clean Windows .inf installer file that sets the downloaded cursor
 * as the active scheme or primary pointer when right-clicked -> Install.
 */
export function generateWindowsInfScript(cursorName: string, fileName: string): string {
  const safeName = cursorName.replace(/[^\w\s-]/g, '').trim() || 'CustomCursor';
  return `[Version]
signature="$CHICAGO$"

[DefaultInstall]
CopyFiles = Scheme.Cur
AddReg    = Scheme.Reg

[DestinationDirs]
Scheme.Cur = 10,"%CUR_DIR%"

[Scheme.Reg]
HKCU,"Control Panel\\Cursors\\Schemes","%SCHEME_NAME%",,""%10%\\%CUR_DIR%\\%pointer%""

[Scheme.Cur]
"${fileName}"

[Strings]
CUR_DIR     = "Cursors\\${safeName}"
SCHEME_NAME = "${safeName}"
pointer     = "${fileName}"
`;
}

export function generateFullSchemeInfScript(
  cursorName: string,
  slug: string,
  loadingIsAni: boolean,
  normalIsAni = false
): string {
  const safeName = cursorName.replace(/[^\w\s-]/g, '').trim() || 'CursorLegendsPack';
  const loadingExt = loadingIsAni ? 'ani' : 'cur';
  const normalExt = normalIsAni ? 'ani' : 'cur';
  return `[Version]
signature="$CHICAGO$"

[DefaultInstall]
CopyFiles = Scheme.Cur
AddReg    = Scheme.Reg

[DestinationDirs]
Scheme.Cur = 10,"%CUR_DIR%"

[Scheme.Reg]
HKCU,"Control Panel\\Cursors\\Schemes","%SCHEME_NAME%",,"%10%\\%CUR_DIR%\\%pointer%,%10%\\%CUR_DIR%\\%help%,%10%\\%CUR_DIR%\\%work%,%10%\\%CUR_DIR%\\%busy%,%10%\\%CUR_DIR%\\%cross%,%10%\\%CUR_DIR%\\%text%,%10%\\%CUR_DIR%\\%hand%,%10%\\%CUR_DIR%\\%unavail%,%10%\\%CUR_DIR%\\%vert%,%10%\\%CUR_DIR%\\%horz%,%10%\\%CUR_DIR%\\%dgn1%,%10%\\%CUR_DIR%\\%dgn2%,%10%\\%CUR_DIR%\\%move%,%10%\\%CUR_DIR%\\%alternate%,%10%\\%CUR_DIR%\\%link%"

[Scheme.Cur]
"${slug}-normal.${normalExt}"
"${slug}-help.cur"
"${slug}-working.${loadingExt}"
"${slug}-loading.${loadingExt}"
"${slug}-precision.cur"
"${slug}-text.cur"
"${slug}-universal.cur"
"${slug}-unavailable.cur"
"${slug}-vert.cur"
"${slug}-horz.cur"
"${slug}-dgn1.cur"
"${slug}-dgn2.cur"
"${slug}-move.cur"
"${slug}-alternate.cur"
"${slug}-pointer.cur"

[Strings]
CUR_DIR     = "Cursors\\${safeName}"
SCHEME_NAME = "${safeName} (CURSOR LEGENDS)"
pointer     = "${slug}-normal.${normalExt}"
help        = "${slug}-help.cur"
work        = "${slug}-working.${loadingExt}"
busy        = "${slug}-loading.${loadingExt}"
cross       = "${slug}-precision.cur"
text        = "${slug}-text.cur"
hand        = "${slug}-universal.cur"
unavail     = "${slug}-unavailable.cur"
vert        = "${slug}-vert.cur"
horz        = "${slug}-horz.cur"
dgn1        = "${slug}-dgn1.cur"
dgn2        = "${slug}-dgn2.cur"
move        = "${slug}-move.cur"
alternate   = "${slug}-alternate.cur"
link        = "${slug}-pointer.cur"
`;
}
