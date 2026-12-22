import { spawnSync } from 'node:child_process';

const deneme = process.argv.includes('--dry-run');
const { DEPLOY_HOST: sunucu, DEPLOY_PATH: dizin, DEPLOY_SERVICE: hizmet,
  DEPLOY_REVISION: surum = 'HEAD' } = process.env;
if (deneme) {
  console.log('Dağıtım ön izlemesi: SSH bağlantısı → Git sürümü → npm ci → şema geçişi → hizmet yeniden başlatma.');
} else {
  // Shell komutuna giren alanları dar bir biçimle sınırlarız. SSH sunucu anahtarı doğrulaması açık kalır.
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$/.test(sunucu ?? '') ||
      !/^\/[a-zA-Z0-9_./-]+$/.test(dizin ?? '') || !/^[a-zA-Z0-9_.@-]+\.service$/.test(hizmet ?? '') ||
      !/^[a-f0-9]{40}$/i.test(surum)) {
    console.error('DEPLOY_HOST, DEPLOY_PATH, DEPLOY_SERVICE ve tam DEPLOY_REVISION gerekli.');
    process.exitCode = 1;
  } else {
    const komut = [
      `cd '${dizin}'`, 'git fetch --all --prune', `git merge --ff-only '${surum}'`, `test "$(git rev-parse HEAD)" = '${surum}'`,
      'cd rota-provasi', 'npm ci --omit=dev', 'npm run migrate:veri-ve-rapor', 'npm run migrate:yorum-ve-goruntuleme', 'npm run migrate:blog', 'npm run migrate:sosyal', 'npm run migrate:akis',
      `systemctl restart '${hizmet}'`, `systemctl is-active --quiet '${hizmet}'`,
    ].join(' && ');
    const sonuc = spawnSync('ssh', ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', sunucu, komut], { stdio: 'inherit' });
    if (sonuc.error) console.error(sonuc.error.message);
    process.exitCode = sonuc.status ?? 1;
  }
}
