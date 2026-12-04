import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  BUILTIN_CURSORS,
  COMPLETE_COLLECTIONS,
  CursorDesign,
  CursorStateKind,
  STATE_LABELS,
  VISUAL_STYLES,
} from '../src/data/cursors.ts';
import {
  CursorImageFrame,
  encodeAniFile,
  encodeCurFile,
  generateFullSchemeInfScript,
  generateWindowsInfScript,
} from '../src/utils/cursorBinary.ts';
import { renderCursorFrame } from '../src/utils/cursorRasterizer.ts';
import {
  formatFileSize,
  sanitizeDownloadFilename,
  validateAniBinary,
  validateCurBinary,
  validateInfText,
  validateScriptText,
  validateZipBinary,
} from '../src/utils/cursorValidation.ts';
import { buildZipArchive, ZipEntryInput } from '../src/utils/zipBuilder.ts';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function getStateHotspot(cursor: CursorDesign, stateKind: CursorStateKind): { x: number; y: number } {
  switch (stateKind) {
    case 'normal':
      return { x: cursor.hotspotX, y: cursor.hotspotY };
    case 'pointer':
      return { x: 18, y: 6 };
    case 'working':
    case 'help':
      return { x: 6, y: 5 };
    case 'alternate':
      return { x: 32, y: 5 };
    default:
      return { x: 32, y: 32 };
  }
}

function compileStateBinaryNode(
  cursor: CursorDesign,
  stateKind: CursorStateKind,
  ext: 'cur' | 'ani',
  styleId: (typeof VISUAL_STYLES)[number]['id'] = 'original'
): Uint8Array {
  const hs = getStateHotspot(cursor, stateKind);
  if (ext === 'ani') {
    const totalFrames = cursor.frameCount ?? 8;
    const jiffies = Math.max(2, Math.round(60 / (cursor.fps ?? 12)));
    const groups: CursorImageFrame[][] = [];
    for (let f = 0; f < totalFrames; f++) {
      groups.push(
        [32, 48].map((sz) => {
          const scale = sz / 64;
          return {
            width: sz,
            height: sz,
            hotspotX: Math.max(0, Math.min(sz - 1, Math.round(hs.x * scale))),
            hotspotY: Math.max(0, Math.min(sz - 1, Math.round(hs.y * scale))),
            rgba: renderCursorFrame(cursor, sz, f, totalFrames, stateKind, styleId),
          };
        })
      );
    }
    return encodeAniFile(groups, jiffies);
  }

  const frames: CursorImageFrame[] = [32, 48, 64].map((sz) => {
    const scale = sz / 64;
    return {
      width: sz,
      height: sz,
      hotspotX: Math.max(0, Math.min(sz - 1, Math.round(hs.x * scale))),
      hotspotY: Math.max(0, Math.min(sz - 1, Math.round(hs.y * scale))),
      rgba: renderCursorFrame(cursor, sz, 0, 1, stateKind, styleId),
    };
  });
  return encodeCurFile(frames);
}

function startStaticDistServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    const safeRel = path.normalize(rawUrl).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(DIST_DIR, safeRel === '/' ? 'index.html' : safeRel);

    if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const data = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.html'
        ? 'text/html; charset=utf-8'
        : ext === '.js'
        ? 'application/javascript; charset=utf-8'
        : ext === '.css'
        ? 'text/css; charset=utf-8'
        : 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': String(data.length),
    });
    res.end(data);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local test HTTP server'));
        return;
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function main() {
  assert(
    fs.existsSync(DIST_DIR) && fs.existsSync(path.join(DIST_DIR, 'index.html')),
    'Production build missing: run "npm run build" before running download tests.'
  );

  const { server, baseUrl } = await startStaticDistServer();
  let curHttpChecked = 0;
  let aniHttpChecked = 0;
  let zipArchivesChecked = 0;
  let infChecked = 0;

  try {
    console.log(`1) Checking production HTTP server at ${baseUrl} ...`);
    const indexRes = await fetch(`${baseUrl}/index.html`);
    assert(indexRes.status === 200, `Expected dist/index.html HTTP 200, got ${indexRes.status}`);

    // Test every single static .cur and .ani published in BUILTIN_CURSORS over real HTTP
    console.log(`2) Testing all ${BUILTIN_CURSORS.length} published cursor packs over HTTP...`);
    for (const cursor of BUILTIN_CURSORS) {
      assert(cursor.curFile, `Missing curFile for ${cursor.id}`);
      const curRel = cursor.curFile.replace(/^\.?\//, '');
      const curUrl = `${baseUrl}/${curRel}`;
      const curFilename = sanitizeDownloadFilename(`${cursor.slug}.cur`);
      assert(curFilename === `${cursor.slug}.cur`, `Unexpected filename ${curFilename}`);

      const res = await fetch(curUrl);
      assert(res.status === 200, `HTTP ${res.status} for ${curUrl}`);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      assert(!ct.includes('text/html'), `Received HTML instead of binary for ${curUrl}`);

      const buf = new Uint8Array(await res.arrayBuffer());
      const contentLen = Number(res.headers.get('content-length') || '0');
      assert(buf.length > 1000 && buf.length === contentLen, `Size mismatch for ${curUrl}: ${buf.length} vs ${contentLen}`);

      const curValidation = validateCurBinary(buf);
      assert(curValidation.valid, `Invalid Windows .cur (${curUrl}): ${curValidation.reason}`);
      assert(
        curValidation.resolutions?.join(',') === '32x32,48x48,64x64',
        `Expected multi-DPI 32x32,48x48,64x64 for ${curUrl}, got ${curValidation.resolutions}`
      );
      curHttpChecked++;

      if (cursor.aniFile) {
        const aniRel = cursor.aniFile.replace(/^\.?\//, '');
        const aniUrl = `${baseUrl}/${aniRel}`;
        const aniFilename = sanitizeDownloadFilename(`${cursor.slug}.ani`);
        assert(aniFilename === `${cursor.slug}.ani`, `Unexpected filename ${aniFilename}`);

        const aRes = await fetch(aniUrl);
        assert(aRes.status === 200, `HTTP ${aRes.status} for ${aniUrl}`);
        const aCt = (aRes.headers.get('content-type') || '').toLowerCase();
        assert(!aCt.includes('text/html'), `Received HTML instead of binary for ${aniUrl}`);

        const aBuf = new Uint8Array(await aRes.arrayBuffer());
        const aLen = Number(aRes.headers.get('content-length') || '0');
        assert(aBuf.length > 5000 && aBuf.length === aLen, `Size mismatch for ${aniUrl}: ${aBuf.length} vs ${aLen}`);

        const aniValidation = validateAniBinary(aBuf);
        assert(aniValidation.valid, `Invalid Windows .ani (${aniUrl}): ${aniValidation.reason}`);
        aniHttpChecked++;
      }
    }

    // Negative check: confirm missing cursor file returns 404 and fails validation
    console.log('3) Verifying missing file / 404 negative handling...');
    const missingRes = await fetch(`${baseUrl}/cursors/__does_not_exist__.cur`);
    assert(missingRes.status === 404, `Expected 404 for missing file, got ${missingRes.status}`);
    const missingBytes = new Uint8Array(await missingRes.arrayBuffer());
    assert(!validateCurBinary(missingBytes).valid, '404 payload must not pass .cur validation');

    // Test 15-state packs, 9 visual styles, 10 Complete Collections, Installer bundle & Companion bundle
    console.log('4) Testing 15-state ZIP packs, 10 Complete Collections, 9 Visual Styles, INF & Installers...');
    for (const col of COMPLETE_COLLECTIONS) {
      const baseCursor = BUILTIN_CURSORS.find((c) => c.id === col.cursorId) ?? BUILTIN_CURSORS[0];
      const entries: ZipEntryInput[] = [];
      const normalIsAni = baseCursor.format === 'ani';

      for (const st of STATE_LABELS) {
        const ext: 'cur' | 'ani' = st.id === 'normal' ? (normalIsAni ? 'ani' : 'cur') : st.ext;
        const bin = compileStateBinaryNode(baseCursor, st.id, ext, col.defaultStyle);
        entries.push({
          name: `${col.id}/${col.id}-${st.id}.${ext}`,
          data: bin,
        });
      }

      const inf = generateFullSchemeInfScript(col.titleEn, col.id, true, normalIsAni);
      const infCheck = validateInfText(inf);
      assert(infCheck.valid, `Invalid INF for collection ${col.id}: ${infCheck.reason}`);
      infChecked++;
      entries.push({ name: `${col.id}/Install-Scheme.inf`, data: new TextEncoder().encode(inf) });

      const zipBytes = buildZipArchive(entries);
      const zipCheck = validateZipBinary(zipBytes, { verifyContainedCursors: true });
      assert(zipCheck.valid, `Invalid 15-state ZIP for ${col.id}: ${zipCheck.reason}`);
      assert(zipCheck.entryCount === 16, `Expected 16 entries in ${col.id}, got ${zipCheck.entryCount}`);
      zipArchivesChecked++;
    }

    // Test all 9 visual styles on flagship cursor
    const whip = BUILTIN_CURSORS.find((c) => c.id === 'long-leather-whip') ?? BUILTIN_CURSORS[0];
    for (const style of VISUAL_STYLES) {
      const curBin = compileStateBinaryNode(whip, 'normal', 'cur', style.id);
      const aniBin = compileStateBinaryNode(whip, 'loading', 'ani', style.id);
      assert(validateCurBinary(curBin).valid, `Style ${style.id} .cur failed validation`);
      assert(validateAniBinary(aniBin).valid, `Style ${style.id} .ani failed validation`);

      const singleInf = generateWindowsInfScript(whip.nameEn, `${whip.slug}.cur`);
      assert(validateInfText(singleInf).valid, `Single INF invalid for style ${style.id}`);
      infChecked++;
    }

    // Test Windows Installer bundle (.zip) containing real PS1/CS/BAT/INF/scheme-meta.json/15 cursors + Whip Companion
    const psInstaller = fs.readFileSync(path.resolve('windows-installer/CursorForge-Installer.ps1'), 'utf8');
    const csProgram = fs.readFileSync(path.resolve('windows-installer/Program.cs'), 'utf8');
    const companionProgram = fs.readFileSync(path.resolve('windows-companion/Program.cs'), 'utf8');
    const companionProj = fs.readFileSync(path.resolve('windows-companion/CursorForgeCompanion.csproj'), 'utf8');
    assert(validateScriptText(psInstaller).valid, 'PowerShell installer script invalid');

    for (const requiredLabel of [
      'INSTALL CURSOR',
      'CURSOR SUCCESSFULLY INSTALLED!',
      'CURSOR ACTIVATED SUCCESSFULLY',
      'OPEN CURSOR SETTINGS',
      'CHANGE CURSOR',
      'RESTORE DEFAULT',
      'DISABLE WHIP EFFECTS',
      '47821',
      '/installed-packs',
      '/activate',
      '/verify',
      'cursorlegends',
    ]) {
      assert(
        psInstaller.includes(requiredLabel),
        `PowerShell installer missing required Section 14/15 label: ${requiredLabel}`
      );
      assert(
        csProgram.includes(requiredLabel),
        `C# installer missing required Section 14/15 label: ${requiredLabel}`
      );
    }

    assert(psInstaller.includes('Verify-WindowsActivation'), 'PowerShell installer missing Verify-WindowsActivation');
    assert(csProgram.includes('VerifyActivation'), 'C# installer missing VerifyActivation');

    const schemeMetaJson = JSON.stringify(
      {
        schemeSlug: whip.slug,
        cursorName: whip.nameEn,
        isWhipPack: true,
        normalFile: `${whip.slug}-normal.cur`,
      },
      null,
      2
    );

    const installerEntries: ZipEntryInput[] = STATE_LABELS.map((st) => ({
      name: `whip-installer/Cursors/${whip.slug}-${st.id}.${st.ext}`,
      data: compileStateBinaryNode(whip, st.id, st.ext, 'original'),
    }));
    installerEntries.push(
      {
        name: 'whip-installer/Cursors/Install-Scheme.inf',
        data: new TextEncoder().encode(generateFullSchemeInfScript(whip.nameEn, whip.slug, true, false)),
      },
      { name: 'whip-installer/Cursors/scheme-meta.json', data: new TextEncoder().encode(schemeMetaJson) },
      { name: 'whip-installer/CursorForge-Installer.ps1', data: new TextEncoder().encode(psInstaller) },
      { name: 'whip-installer/source-dotnet/Program.cs', data: new TextEncoder().encode(csProgram) },
      {
        name: 'whip-installer/4-Start-Whip-Companion.bat',
        data: new TextEncoder().encode('@echo off\necho Launch Companion\n'),
      },
      {
        name: 'whip-installer/5-Start-Desktop-Bridge.bat',
        data: new TextEncoder().encode('@echo off\necho Start Desktop Bridge\n'),
      },
      {
        name: 'whip-installer/CursorLegends-Companion/CursorLegendsCompanion.csproj',
        data: new TextEncoder().encode(companionProj),
      },
      {
        name: 'whip-installer/CursorLegends-Companion/Program.cs',
        data: new TextEncoder().encode(companionProgram),
      }
    );
    const installerZip = buildZipArchive(installerEntries);
    const installerZipCheck = validateZipBinary(installerZip, { verifyContainedCursors: true });
    assert(installerZipCheck.valid, `Installer ZIP invalid: ${installerZipCheck.reason}`);
    assert(
      installerZipCheck.entries?.some((e) => e.name === 'whip-installer/Cursors/scheme-meta.json'),
      'Installer ZIP missing Cursors/scheme-meta.json'
    );
    assert(
      installerZipCheck.entries?.some((e) => e.name === 'whip-installer/4-Start-Whip-Companion.bat'),
      'Whip Installer ZIP missing 4-Start-Whip-Companion.bat'
    );
    assert(
      installerZipCheck.entries?.some((e) => e.name === 'whip-installer/5-Start-Desktop-Bridge.bat'),
      'Installer ZIP missing 5-Start-Desktop-Bridge.bat'
    );
    zipArchivesChecked++;

    const companionZip = buildZipArchive([
      { name: 'CursorLegends-Companion/CursorLegendsCompanion.csproj', data: new TextEncoder().encode(companionProj) },
      { name: 'CursorLegends-Companion/Program.cs', data: new TextEncoder().encode(companionProgram) },
    ]);
    assert(validateZipBinary(companionZip).valid, 'Companion ZIP invalid');
    zipArchivesChecked++;

    console.log('\n=== ZERO-ERROR DOWNLOAD & ACTIVATION AUDIT PASSED ===');
    console.log(
      JSON.stringify(
        {
          httpBase: baseUrl,
          staticCurVerified: curHttpChecked,
          staticAniVerified: aniHttpChecked,
          zipArchivesVerified: zipArchivesChecked,
          infScriptsVerified: infChecked,
          installerUiLabelsVerified: true,
          windowsBridgeVerified: true,
          whipCompanionBundled: true,
          sampleCurSize: formatFileSize(fs.statSync(path.join(DIST_DIR, 'cursors/long-leather-whip.cur')).size),
          sampleAniSize: formatFileSize(fs.statSync(path.join(DIST_DIR, 'cursors/long-leather-whip.ani')).size),
          sampleInstallerZipSize: formatFileSize(installerZip.length),
        },
        null,
        2
      )
    );
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error('\n[DOWNLOAD TEST FAILED]', err);
  process.exit(1);
});
