// 이미지 크기 확인(webp/png) — 자동 갱신 작업이 받은 카드 이미지가 게임별 규격인지 볼 때 씀.
// 사용: node tools/version-sync/imgsize.js <파일>...   출력: <파일> <가로>x<세로> <형식>[ alpha]
const fs = require('fs');

function size(buf) {
  if (buf.toString('ascii', 1, 4) === 'PNG') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), t: 'png' };
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  const alpha = buf.includes('ALPH') || (chunk === 'VP8X' && (buf[20] & 0x10) !== 0);
  if (chunk === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3), t: 'webp', alpha };
  if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, t: 'webp', alpha };
  if (chunk === 'VP8L') { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff), t: 'webp', alpha: true }; }
  return null;
}

module.exports = size;
if (require.main === module) {
  for (const f of process.argv.slice(2)) {
    const s = fs.existsSync(f) ? size(fs.readFileSync(f)) : null;
    console.log(f, s ? `${s.w}x${s.h} ${s.t}${s.alpha ? ' alpha' : ''}` : '읽을 수 없음(이미지 아님/없음)');
  }
}
