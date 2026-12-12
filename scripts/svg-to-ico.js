const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'public', 'favicon.svg');
const out = path.join(__dirname, '..', 'public', 'favicon.ico');
const sizes = [16, 32, 48];

(async () => {
  const pngToIco = (await import('png-to-ico')).default;
  const pngs = await Promise.all(sizes.map((s) =>
    sharp(src, { density: 300 })
      .resize(s, s, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()
  ));
  const ico = await pngToIco(pngs);
  fs.writeFileSync(out, ico);
  console.log('favicon.ico 已生成，尺寸:', sizes.join('/'), '字节:', ico.length);
})().catch((e) => {
  console.error('ICO 生成失败:', e);
  process.exit(1);
});
