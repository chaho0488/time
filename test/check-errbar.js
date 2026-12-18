// 화면 오류 알림 띠 점검: 평소엔 안 보이고, 칸 클릭 처리 중 오류가 나면 아래쪽에 빨간 띠로 뜨는지
// 실행: node test/check-errbar.js   (playwright 필요, 크롬은 CHROME=경로. 인터넷·클라우드 불필요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const ok = (name, cond, info) => { console.log(`${cond ? '✅' : '❌'} ${name}`, cond ? '' : JSON.stringify(info)); if (!cond) fail++; };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  for (const vp of [{ width: 1920, height: 1000 }, { width: 360, height: 740 }]) {
    const page = await browser.newPage({ viewport: vp });
    await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
    await page.goto('http://fake.test/'); await page.waitForTimeout(500);
    const shown = () => page.evaluate(() => getComputedStyle(document.getElementById('errBar')).display !== 'none');
    await page.evaluate(() => { localStorage.setItem('tt_reset_2sem_20260818', '1'); gateHide();
      document.getElementById('teacherSel').value = '박세은'; onTeacher('박세은');
      document.getElementById('dateInput').value = '2026-12-18'; onDate(); });
    ok(`${vp.width}px: 처음엔 띠 없음`, !(await shown()));
    // 폰 폭에서는 PC용 결강 표가 숨겨져 있어, 오류는 화면 코드에서 바로 낸다
    const mobile = vp.width < 768;
    const fire = () => mobile
      ? page.evaluate(() => { setTimeout(() => { throw new Error('시험용 오류'); }); }).then(() => page.waitForTimeout(100))
      : page.click('td[onclick="clickSlot(\'금5\')"]').then(() => page.waitForTimeout(100));
    if (!mobile) {   // 정상 클릭: 띠가 뜨지 않아야 함
      await page.click('td[onclick="clickSlot(\'금5\')"]');
      ok(`${vp.width}px: 정상 클릭 후 띠 없음`, !(await shown()), await page.evaluate(() => S.keyA));
      await page.evaluate(() => { window.recompute = () => { throw new Error('시험용 오류'); }; S.keyA = null; renderAll(); });
    }
    await fire();
    const t1 = await page.textContent('#errBarMsg');
    ok(`${vp.width}px: 오류 나면 띠가 뜸`, (await shown()) && t1.includes('시험용 오류') && /\d+행/.test(t1), t1);
    await page.evaluate(() => { S.keyA = null; });
    await fire();
    ok(`${vp.width}px: 같은 오류 반복 횟수`, (await page.textContent('#errBarMsg')).includes('2번째'), await page.textContent('#errBarMsg'));
    const box = await page.evaluate(() => { const r = document.getElementById('errBar').getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom }; });
    ok(`${vp.width}px: 띠가 화면 안에 들어옴`, box.l >= 0 && box.r <= vp.width && box.b <= vp.height, box);
    await page.click('#errBarClose');
    ok(`${vp.width}px: 닫기`, !(await shown()));
    await page.close();
  }
  await browser.close();
  console.log(fail ? `❌ ${fail}개 실패` : '✅ 모두 통과'); process.exit(fail ? 1 : 0);
})();
