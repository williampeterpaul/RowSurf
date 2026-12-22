import type { Configuration } from 'electron-builder';

/** What electron-vite built. The modules it leaves to require are package.json's dependencies, which electron-builder adds, with only the native binaries for the platform and architecture being built. Each platform takes the whole list, since electron-builder reads a list of exclusions alone as every other file in the project. */
const files = (platform: string) => [
  'out/**',
  '!node_modules/better-sqlite3/{build,deps,src}/**',
  `!node_modules/better-sqlite3/prebuilds/!(${platform}-\${arch}.node)`,
  '!node_modules/node-pty/{build,deps,scripts,src,third_party}/**',
  `!node_modules/node-pty/prebuilds/!(${platform}-\${arch})/**`
];

const config: Configuration = {
  appId: 'com.rowsurf.desktop',
  productName: 'RowSurf',
  directories: { output: 'dist' },
  icon: 'build/icon.png',
  /** Without the version, so a link to the latest release's file never changes. */
  artifactName: '${productName}-${os}-${arch}.${ext}',
  /** Where a release goes, and where installed copies look for the next. They read it without signing in, so the repository has to be public. */
  publish: { provider: 'github', owner: 'williampeterpaul', repo: 'RowSurf' },
  /** Native binaries load, and node-pty's spawn-helper runs, from disk. QuickJS goes with them, as the sandbox's worker requires it. */
  asarUnpack: [
    'node_modules/better-sqlite3/**',
    'node_modules/node-pty/**',
    'node_modules/quickjs-emscripten-core/**',
    'node_modules/@jitl/**'
  ],
  npmRebuild: false,
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableCookieEncryption: true,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
    /** Flipping the fuses edits Electron Framework, and electron-builder re-signs it only with a signing identity, so this re-signs ad hoc first. Without it, a build on a Mac with no identity is killed at launch for an invalid page. */
    resetAdHocDarwinSignature: true
  },
  mac: {
    /** The DMG is for people, and the updater installs from the ZIP. */
    target: [
      { target: 'dmg', arch: ['arm64', 'x64'] },
      { target: 'zip', arch: ['arm64', 'x64'] }
    ],
    files: files('darwin'),
    hardenedRuntime: true,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist'
  },
  win: {
    target: [{ target: 'nsis', arch: ['x64', 'arm64'] }],
    files: files('win32')
  },
  /** An installer for each architecture, rather than one that holds both. */
  nsis: { buildUniversalInstaller: false },
  linux: {
    target: [{ target: 'AppImage', arch: ['x64', 'arm64'] }],
    files: files('linux'),
    /** Names the launcher too, which has to match package.json's desktopName. */
    executableName: 'rowsurf',
    category: 'Office'
  },
  /** The default AppImage tools need FUSE 2, which current distributions leave out, and always turn Chromium's sandbox off. */
  toolsets: { appimage: '1.0.3' }
};

export default config;
