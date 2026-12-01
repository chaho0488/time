// 교사 주간 교체 시간표 창: 여러 교사를 담아 한 엑셀(한 시트에 이어 붙임)로 내려받는지 점검
// 실행: node test/check-tw-multi.js   (playwright 필요, 가짜 서버라 인터넷·클라우드 불필요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? '✅' : '❌'} ${name}`, ok ? '' : `기대 ${JSON.stringify(want)} / 실제 ${JSON.stringify(got)}`); if (!ok) fail++; };
// xlsx(zip)에서 파일 하나 꺼내기 — 중앙 디렉터리를 따라감
function unzip(buf, name) {
  let p = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), n = buf.readUInt16LE(p + 10), o = buf.readUInt32LE(p + 16);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(o + 10), csz = buf.readUInt32LE(o + 20), nl = buf.readUInt16LE(o + 28), el = buf.readUInt16LE(o + 30), cl = buf.readUInt16LE(o + 32), lo = buf.readUInt32LE(o + 42);
    if (buf.slice(o + 46, o + 46 + nl).toString() === name) {
      const ds = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), d = buf.slice(ds, ds + csz);
      return (method ? zlib.inflateRawSync(d) : d).toString('utf8');
    }
    o += 46 + nl + el + cl;
  }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  // 가짜 주소에서는 내려받기 이름이 'download'로만 잡혀서, 앱이 붙인 파일 이름을 따로 적어 둠
  await page.evaluate(() => { const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; return c.call(this); }; });
  const names = await page.evaluate(() => { localStorage.setItem('tt_reset_2sem_20260818', '1'); openTeacherWeek();
    document.getElementById('twFrom').value = '2026-11-30'; document.getElementById('twTo').value = '2026-12-04';
    return Object.keys(TIMETABLE).sort((a, b) => a.localeCompare(b, 'ko')).slice(0, 4); });
  const pick = async t => page.evaluate(t => { const i = document.getElementById('twTeacher'); i.value = t; i.onchange(); }, t);
  const dl = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => downloadTeacherRangeXlsx())]);
    const sheet = unzip(fs.readFileSync(await d.path()), 'xl/worksheets/sheet1.xml');
    // 표마다 둘째 줄 D칸이 교사 이름
    const who = [...sheet.matchAll(/<c r="D\d+" s="3" t="inlineStr"><is><t[^>]*>([^<]*)</g)].map(m => m[1]);
    return { file: await page.evaluate(() => window.__dlName), who, rows: (sheet.match(/<row /g) || []).length }; };

  // 아무도 담지 않으면 예전처럼 지금 보는 교사 한 명
  let r = await dl();
  eq('담지 않음 = 보는 교사 한 명', [r.who, r.rows, r.file], [[names[0]], 18, `${names[0]}_주간시간표_2026-11-30~2026-12-04.xlsx`]);
  // 세 명 담기(같은 이름 두 번은 한 번만), 없는 이름은 무시
  for (const t of [names[2], names[0], names[2], names[1], '없는사람']) await pick(t);
  eq('담은 순서', await page.evaluate(() => TW_PICK), [names[2], names[0], names[1]]);
  r = await dl();
  eq('세 명 한 시트(고른 순서, 표 3개)', [r.who, r.rows, r.file], [[names[2], names[0], names[1]], 54, '교사3명_주간시간표_2026-11-30~2026-12-04.xlsx']);
  // 2주면 교사마다 표 2개씩
  await page.evaluate(() => { document.getElementById('twTo').value = '2026-12-11'; });
  r = await dl();
  eq('2주 = 교사마다 2개', r.who, [names[2], names[2], names[0], names[0], names[1], names[1]]);
  // ✕로 빼기, 이름 눌러 보기, 전체 교사, 비우기
  await page.evaluate(() => document.querySelector('#twPicked [aria-label$="빼기"]').click());
  eq('✕로 빼기', await page.evaluate(() => TW_PICK), [names[0], names[1]]);
  await page.evaluate(() => document.querySelectorAll('#twPicked [title="이 교사 시간표 보기"]')[1].click());
  eq('이름 누르면 그 교사 보기', await page.evaluate(() => document.getElementById('twTeacher').value), names[1]);
  await page.evaluate(() => twPickAll());
  const all = await page.evaluate(() => Object.keys(TIMETABLE).length);
  await page.evaluate(() => { document.getElementById('twTo').value = '2026-12-04'; });
  r = await dl();
  eq('전체 교사', [r.who.length, r.rows], [all, all * 18]);
  await page.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => {});
  await page.evaluate(() => [...document.querySelectorAll('#twPicked button')].find(b => b.textContent === '비우기').click());
  eq('비우기', await page.evaluate(() => TW_PICK.length), 0);
  await browser.close();
  console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 모두 통과'); process.exit(fail ? 1 : 0);
})();
