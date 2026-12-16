// After packaging, ad-hoc sign the Mac app so it opens on Apple Silicon without a paid Developer ID.
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'darwin') return;
  // A real certificate (scripts/build-mac-signed.sh) is applied by electron-builder itself.
  if (ctx.packager.platformSpecificBuildOptions.identity) return;
  const app = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
