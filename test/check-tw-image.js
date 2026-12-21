// 교사 주간 교체 시간표 창: 시간표 부분만 화면 크기의 70% 그림으로 저장·복사되는지 점검
// 실행: node test/check-tw-image.js   (playwright 필요, 가짜 서버라 인터넷·클라우드 불필요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? '✅' : '❌'} ${name}`, ok ? '' : `기대 ${JSON.stringify(want)} / 실제 ${JSON.stringify(got)}`); if (!ok) fail++; };
const pngSize = buf => [buf.readUInt32BE(16), buf.readUInt32BE(20)];   // PNG 머리(IHDR)의 가로·세로
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  for (const dpr of [1, 1.5]) {
    // 그림 복사(클립보드)는 보안 주소에서만 되므로 localhost 로 띄움
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: dpr, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await ctx.newPage();
    const alerts = []; page.on('dialog', d => { alerts.push(d.message()); d.dismiss(); });
    page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
    await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
    await page.goto('http://localhost/'); await page.waitForTimeout(500);
    await page.evaluate(() => { const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; return c.call(this); }; });
    // 대강 한 건을 넣어 빠진 수업(빨간 칸)이 있는 2주 시간표를 띄움
    const t = await page.evaluate(() => { localStorage.setItem('tt_reset_2sem_20260818', '1'); gateHide();
      const t = Object.keys(TIMETABLE).sort((a, b) => a.localeCompare(b, 'ko'))[0], k = Object.keys(TIMETABLE[t]).find(k => k[0] === '월'), s = TIMETABLE[t][k];
      swHistSave([{ isDG: true, tA: t, tB: '대강교사', sA: s.subject, cA: s.class, pA: k.slice(1) + '교시', kA: k, dateISO_sw: '2026-11-30', date: '2026-11-30' }]);
      openTeacherWeek(); document.getElementById('twTeacher').value = t;
      document.getElementById('twFrom').value = '2026-11-30'; document.getElementById('twTo').value = '2026-12-11'; renderTeacherWeek(); return t; });
    // 기대 크기: 주별 표 묶음을 감싼 상자(+테두리 여유 2px씩)의 70% × 화면 배율
    const want = await page.evaluate(() => { const rs = [...document.querySelectorAll('#twPreview .tw-wk-block')].map(b => b.getBoundingClientRect()), k = 0.7 * devicePixelRatio;
      return [Math.ceil((Math.max(...rs.map(r => r.right)) - Math.min(...rs.map(r => r.left)) + 4) * k), Math.ceil((Math.max(...rs.map(r => r.bottom)) - Math.min(...rs.map(r => r.top)) + 4) * k)]; });

    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#teacherWeekModal >> text=그림 저장')]);
    const png = fs.readFileSync(await d.path());
    if (process.env.SHOT) fs.writeFileSync(process.env.SHOT.replace(/(\.png)?$/, `-${dpr}.png`), png);
    eq(`배율 ${dpr}: 저장 그림 크기 = 화면의 70%`, pngSize(png), want);
    eq(`배율 ${dpr}: 파일 이름`, await page.evaluate(() => window.__dlName), `${t}_주간표_2026-11-30~2026-12-11.png`);

    // 그림 내용: 칸 배경색·글자가 화면과 같은 자리에 찍혔는지 (빨간 칸 가운데 위쪽 = 빨간 배경, 표 안에 진한 글자 있음, 조작 단추는 없음)
    const px = await page.evaluate(() => { const cv = twTableCanvas(), g = cv.getContext('2d'), k = 0.7 * devicePixelRatio;
      const rs = [...document.querySelectorAll('#twPreview .tw-wk-block')].map(b => b.getBoundingClientRect()), x0 = Math.min(...rs.map(r => r.left)) - 2, y0 = Math.min(...rs.map(r => r.top)) - 2;
      const at = (x, y) => [...g.getImageData(Math.round((x - x0) * k), Math.round((y - y0) * k), 1, 1).data].slice(0, 3);
      const out = document.querySelector('#twPreview .tw-out').getBoundingClientRect(), oor = document.querySelector('#twPreview .tw-oor').getBoundingClientRect();
      const data = g.getImageData(0, 0, cv.width, cv.height).data; let dark = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 90 && data[i + 1] < 90 && data[i + 2] < 110) dark++;
      return { out: at(out.left + 4, out.top + 4), oor: at(oor.left + oor.width / 2, oor.top + oor.height / 2), dark: dark > 500 }; });
    eq(`배율 ${dpr}: 빠진 수업 칸 배경(#fef2f2)`, px.out, [254, 242, 242]);
    eq(`배율 ${dpr}: 수업 없는 교시 칸 배경(#eef1f7)`, px.oor, [238, 241, 247]);
    eq(`배율 ${dpr}: 글자가 그려짐`, px.dark, true);

    // 그림 복사 → 클립보드에 같은 크기의 PNG
    await page.click('#teacherWeekModal >> text=그림 복사');
    await page.waitForFunction(() => document.querySelector('#teacherWeekModal button[onclick="twCopyImage(this)"]').textContent === '✅ 복사됨');
    const clip = await page.evaluate(async () => { const it = (await navigator.clipboard.read())[0], bmp = await createImageBitmap(await it.getType('image/png')); return [it.types, bmp.width, bmp.height]; });
    eq(`배율 ${dpr}: 복사 = 같은 크기의 PNG`, clip, [['image/png'], ...want]);
    await page.waitForFunction(() => document.querySelector('#teacherWeekModal button[onclick="twCopyImage(this)"]').textContent === '📋 그림 복사');

    // 시간표가 없을 때(없는 교사)는 안내만 하고 아무것도 만들지 않음
    await page.evaluate(() => { document.getElementById('twTeacher').value = '없는사람'; renderTeacherWeek(); window.__dlName = null; twSaveImage(); });
    eq(`배율 ${dpr}: 시간표 없으면 안내`, [alerts, await page.evaluate(() => window.__dlName)], [['교사와 기간을 골라 시간표를 먼저 띄워주세요.'], null]);
    await ctx.close();
  }
  await browser.close();
  console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 모두 통과'); process.exit(fail ? 1 : 0);
})();
