// Run test-v27-browser.mjs with CM_SAVE_NOTE_ONLY=1 in a clean browser profile.
import assert from 'node:assert/strict';

export async function checkSaveNote({evaluate, send, until, delay, screenshot}) {
  const menu = '!!window.CM?.ui && !!document.querySelector(".start-menu")';
  const visible = '!!document.querySelector(".start-save-note")';
  const reload = async () => {
    await evaluate('window.beforeReload=true');
    await send('Page.reload');
    // The first evaluation can race destruction of the previous document during reload.
    const ready = '!window.beforeReload && ' + menu;
    try { await until(ready); }
    catch (error) {
      if (!/Inspected target navigated or closed|Execution context was destroyed/.test(error.message)) throw error;
      await until(ready);
    }
  };
  assert.ok(await evaluate(visible));
  for (const [width, height, lang] of [
    [1280, 720, 'zh-CN'], [820, 580, 'en'], [390, 844, 'zh-TW'],
    [320, 568, 'en'], [568, 320, 'en'], [844, 390, 'zh-CN']
  ]) {
    await send('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:1,mobile:width<900});
    await evaluate(`CM.Settings.set('language','${lang}'); CM.ui.showStart(null,true); true`);
    // Wait for the menu to use the new viewport after a simulated rotation.
    await until(`document.getElementById("screen").clientWidth === ${width} && document.getElementById("screen").clientHeight === ${height}`, 8000);
    await delay(300);
    const result = await evaluate(`(() => {
      const note=document.querySelector('.start-save-note'), start=document.querySelector('.start-btn.primary');
      const r=note.getBoundingClientRect(), b=start.getBoundingClientRect();
      const tappable=[start, note.querySelector('input'),note.querySelector('button')].every(e=>{
        const p=e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(p.x+p.width/2,p.y+p.height/2));
      });
      return {text:note.innerText, fits:r.left>=0 && r.right<=innerWidth && r.top>=0 &&
        r.bottom<=innerHeight && b.bottom<=innerHeight && (r.left>=b.right || r.bottom<=b.top),
        tappable, note:r.toJSON(), start:b.toJSON()};
    })()`);
    assert.ok(result.fits && result.tappable, JSON.stringify({width,height,result}));
    assert.match(result.text, lang==='en' ? /Cloud saves/ : lang==='zh-TW' ? /雲存檔/ : /云存档/);
    const entry = await evaluate(`(() => {
      const screen = document.getElementById('screen');
      return {
        toy: !!screen.querySelector('a.start-toy'),
        socials: [...screen.querySelectorAll('.start-corner a')].map(a => a.hostname),
        bili: (() => { const a = screen.querySelector('.start-corner a[aria-label="改版作者的B站主页"]'); return a ? { href: a.href, target: a.target, safe: a.relList.contains('noopener') } : null; })(),
        theme: !!screen.querySelector('.start-corner .corner-btn[aria-label="切换深浅模式"]')
      };
    })()`);
    assert.equal(entry.toy, false, 'B站 toy 入口应已移除');
    assert.deepEqual(entry.socials, ['space.bilibili.com'], '开始界面右上角只保留 B站主页一个外链');
    assert.ok(entry.bili && entry.bili.href === 'https://space.bilibili.com/3546728441580298' && entry.bili.target === '_blank' && entry.bili.safe, JSON.stringify(entry.bili));
    assert.ok(entry.theme, '主题切换按钮应保留');
    await screenshot('menu-' + width);
    await evaluate('document.getElementById("screen").scrollTop=0');
    console.log('PASS menu links and save reminder layout',width,height,lang);
  }
  const confirm = () => evaluate('document.querySelector(".start-save-note button").click()');
  const toggle = () => evaluate('document.querySelector(".start-save-note label").click()');
  await confirm();
  assert.ok(!await evaluate(visible));
  await evaluate('CM.ui.showStart(null,true)');
  assert.ok(!await evaluate(visible));
  await reload();
  assert.ok(await evaluate(visible));
  await toggle();
  await toggle();
  await confirm();
  await reload();
  assert.ok(await evaluate(visible));
  await toggle();
  await confirm();
  await reload();
  assert.ok(!await evaluate(visible));
  await evaluate('document.querySelector(".start-btn.primary").click()');
  await until('!!document.querySelector(".ms2-stage")');
  console.log('PASS dismissal, menu return, reload, opt-out, unchecking and opening city selection');
}
