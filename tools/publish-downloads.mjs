#!/usr/bin/env node
/* ==========================================================================
   Puts an app's newest installers on the site.

     node tools/publish-downloads.mjs duka light      publish these
     node tools/publish-downloads.mjs --dry-run duka  show what would happen
     node tools/publish-downloads.mjs --bin=<folder> light   take builds from another folder
     node tools/publish-downloads.mjs --only=android laura   leave the other kinds as they are

   For each app it takes the newest build of each kind from the app's bin/,
   uploads it to a GitHub release of this repository (tag <slug>-<version>)
   and records version, size, checksum and link in tools/downloads.json.
   Then run tools/build-projects.mjs, commit and push.

   The binaries are never committed here. Everything uploaded is public, so:
   - an .apk signed with the Android debug key is refused. Anyone who installs
     it could not update to a properly signed version without losing their data.
   - the Maintainer line of a .deb is replaced, because it can hold a private
     email address. The app inside the package is not changed.

   Needs: gh (signed in), dpkg-deb, and apksigner for an .apk.
   Ferry is not here: it has its own download site, linked from projects.mjs.
   ========================================================================== */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEV = join(HERE, '..', '..');
const DATA = join(HERE, 'downloads.json');
const REPO = 'kakaAllord/me-portifolio';
const MAINTAINER = 'kakaAllord <noreply@users.noreply.github.com>';

// where each app keeps its installers
const BIN = {
  duka: 'duka-mauzo/bin',
  kakapips: 'kakapips-offline/bin',
  laura: 'laura/bin',
  light: 'light/bin',
  lockin: 'lockin/bin',
  nyaraka: 'nyaraka/bin',
  shoprex: null // its build/ also holds the shop server, so name a folder with --bin=
};
const KINDS = { '.exe': 'windows', '.deb': 'linux', '.apk': 'android' };

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const byVersion = (a, b) => a.localeCompare(b, 'en', { numeric: true });

function newest(dir) {
  const found = {};
  for (const file of readdirSync(dir)) {
    const kind = KINDS[file.slice(-4)];
    const version = file.match(/\d+\.\d+\.\d+/)?.[0];
    if (!kind || !version) continue;
    if (!found[kind] || byVersion(version, found[kind].version) > 0) found[kind] = { kind, version, path: join(dir, file) };
  }
  return Object.values(found);
}

function refuseDebugKey(apk) {
  const tools = join(process.env.ANDROID_HOME || join(homedir(), 'Android/Sdk'), 'build-tools');
  const latest = readdirSync(tools).sort(byVersion).at(-1);
  if (run(join(tools, latest, 'apksigner'), ['verify', '--print-certs', apk]).includes('CN=Android Debug')) {
    throw new Error(`${basename(apk)} is signed with the debug key. Build it with a release key first.`);
  }
}

function cleanDeb(deb, tmp) {
  const tree = join(tmp, 'deb');
  const out = join(tmp, basename(deb));
  run('dpkg-deb', ['-R', deb, tree]);
  const control = join(tree, 'DEBIAN/control');
  writeFileSync(control, readFileSync(control, 'utf8').replace(/^Maintainer:.*$/m, `Maintainer: ${MAINTAINER}`));
  run('dpkg-deb', ['--root-owner-group', '-Zxz', '-b', tree, out]);
  rmSync(tree, { recursive: true });
  return out;
}

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const other = args.find((a) => a.startsWith('--bin='))?.slice(6);
const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const slugs = args.filter((a) => !a.startsWith('--'));
if (!slugs.length || slugs.some((s) => !(s in BIN) || !(BIN[s] || other)) || (other && slugs.length > 1) || (only && !Object.values(KINDS).includes(only))) {
  console.error(`usage: node tools/publish-downloads.mjs [--dry-run] [--bin=<folder>] [--only=windows|linux|android] <app>...\napps: ${Object.keys(BIN).join(', ')}`);
  process.exit(1);
}

const data = existsSync(DATA) ? JSON.parse(readFileSync(DATA, 'utf8')) : {};
let failed = false;

for (const slug of slugs) {
  const files = only ? (data[slug] || []).filter((f) => f.os !== only) : [];
  for (const build of newest(other || join(DEV, BIN[slug]))) {
    if (only && build.kind !== only) continue;
    const tmp = mkdtempSync(join(tmpdir(), 'downloads-'));
    try {
      if (build.kind === 'android') refuseDebugKey(build.path);
      const ready = build.kind === 'linux' ? cleanDeb(build.path, tmp) : join(tmp, basename(build.path));
      if (build.kind !== 'linux') copyFileSync(build.path, ready);

      const name = basename(ready);
      const tag = `${slug}-${build.version}`;
      const size = statSync(ready).size;
      console.log(`${slug}: ${name}, ${(size / 1e6).toFixed(1)} MB → ${tag}${dry ? ' (dry run)' : ''}`);
      if (!dry) {
        try { run('gh', ['release', 'view', tag, '-R', REPO]); } catch {
          run('gh', ['release', 'create', tag, '-R', REPO, '--title', `${slug[0].toUpperCase()}${slug.slice(1)} ${build.version}`,
            '--notes', `Installers for https://kakaallord.github.io/me-portifolio/projects/${slug}/`]);
        }
        run('gh', ['release', 'upload', tag, ready, '-R', REPO, '--clobber']);
      }
      files.push({
        os: build.kind, version: build.version, name, size,
        sha256: createHash('sha256').update(readFileSync(ready)).digest('hex'),
        built: statSync(build.path).mtime.toISOString().slice(0, 10),
        href: `https://github.com/${REPO}/releases/download/${tag}/${name}`
      });
    } catch (e) {
      failed = true;
      console.error(`${slug}: skipped ${basename(build.path)}. ${e.stderr || e.message}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  if (files.length && !dry) {
    data[slug] = files.sort((a, b) => 'wla'.indexOf(a.os[0]) - 'wla'.indexOf(b.os[0]));
    writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
  }
}
process.exit(failed ? 1 : 0);
