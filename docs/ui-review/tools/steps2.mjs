const U = "http://127.0.0.1:8765";
const btnY = `(()=>{const b=[...document.querySelectorAll('sgds-button')].find(x=>x.textContent.includes('Shortlist'));return b?Math.round(b.getBoundingClientRect().top):null})()`;
export default async (b) => {
  await b.size(1440, 900);
  await b.go(U + "/review"); await b.sleep(1500);
  b.log("label buttons top before:", await b.eval(btnY));
  // choose a non-suggested label with the mouse
  await b.eval(`[...document.querySelectorAll('sgds-button')].find(x=>x.textContent.includes('Shortlist')).click()`);
  await b.sleep(500);
  b.log("label buttons top after reason panel:", await b.eval(btnY));
  await b.eval(`window.scrollTo(0, document.body.scrollHeight)`); await b.sleep(300);
  await b.shot("06-reason-panel");
  // click another label while the panel is open
  await b.eval(`[...document.querySelectorAll('sgds-button')].find(x=>x.textContent.includes('Not relevant')).click()`); await b.sleep(400);
  b.log("panel text now:", await b.eval(`document.querySelector('.review-reason p')?.textContent`));
  await b.key("Escape"); await b.sleep(1200);
  b.log("after Esc selected:", await b.eval(`document.querySelector('.review-detail-name')?.textContent`), "| queue title:", await b.eval(`document.querySelector('.review-queue-title').textContent`));
  await b.eval(`window.scrollTo(0,0)`); await b.shot("07-after-esc");
  // Enter accepts suggestion
  await b.key("Enter", "Enter", "\r"); await b.sleep(1200);
  b.log("after Enter:", await b.eval(`document.querySelector('.review-queue-title').textContent`));
  // type a note, then press j
  await b.eval(`(()=>{const t=document.getElementById('review-note');t.focus();})()`);
  await b.eval(`(()=>{const t=document.getElementById('review-note');const s=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;s.call(t,'call them');t.dispatchEvent(new Event('input',{bubbles:true}));t.blur();})()`);
  await b.sleep(200);
  await b.key("j"); await b.sleep(800); await b.key("k"); await b.sleep(800);
  b.log("note after j/k:", JSON.stringify(await b.eval(`document.getElementById('review-note')?.value`)));
  // undo
  await b.key("u"); await b.sleep(1200);
  b.log("after u:", await b.eval(`document.querySelector('.review-queue-title').textContent`));
  await b.key("u"); await b.sleep(1200);
  b.log("after 2nd u:", await b.eval(`document.querySelector('.review-queue-title').textContent`));
  b.log("visible shortcut hints:", await b.eval(`/\\bj\\b.*\\bk\\b|shortcut/i.test(document.body.innerText)`));
  b.log("queue panel height:", await b.eval(`document.querySelector('.review-queue').getBoundingClientRect().height`));
  b.log("fonts: nav item / sign out / queue item / select:", await b.eval(`[getComputedStyle(document.querySelector('.review-list-item')).fontSize, getComputedStyle(document.querySelector('.review-list-item')).fontFamily.slice(0,30)].join(' | ')`));
  await b.go(U + "/library"); await b.sleep(1000);
  b.log("library heights search/select:", await b.eval(`[document.getElementById('library-search').offsetHeight, document.getElementById('library-pillar').offsetHeight, getComputedStyle(document.getElementById('library-pillar')).fontSize, getComputedStyle(document.getElementById('library-search')).fontSize]`));
  for (const [w,h,n] of [[1024,768,"tablet"],[390,844,"phone"]]) {
    await b.size(w,h);
    await b.go(U + "/"); await b.sleep(1000); await b.shot(`08-overview-${n}`, true);
    await b.go(U + "/review"); await b.sleep(1500); await b.shot(`09-review-${n}`);
    b.log(n, "horizontal overflow review:", await b.eval(`document.documentElement.scrollWidth - innerWidth`));
    await b.go(U + "/library"); await b.sleep(1000); await b.shot(`10-library-${n}`);
    b.log(n, "horizontal overflow library:", await b.eval(`document.documentElement.scrollWidth - innerWidth`));
  }
};
