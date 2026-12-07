import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base=process.env.CENTER_EDU_TEST_BASE || 'http://127.0.0.1:19369';
const password=process.env.CENTER_EDU_TEST_PASSWORD;
if(!password) throw new Error('CENTER_EDU_TEST_PASSWORD required; run against a disposable DB');
const out=path.resolve('docs/qa/wave3-header-module-audit-20261110');fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Ho_Chi_Minh'});
const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));
const check=name=>{checks.push(name);console.log('PASS',name)};
const shot=name=>page.screenshot({path:path.join(out,`rebuild-${name}-after.png`),fullPage:false});
const icon=title=>page.locator(`.topbar-icon[title="${title}"]`);
try {
 await page.goto(base);await page.locator('[name=login]').fill('admin');await page.locator('[name=password]').fill(password);await page.locator('button[type=submit]').click();await page.locator('#main-view').waitFor();await page.locator('#screen table').first().waitFor();
 await icon('Thông báo').click();const panel=page.locator('.notification-dropdown');await panel.waitFor();
 const names=['Thông báo','Sự kiện','Xin nghỉ','Hỗ trợ khách hàng','Lịch hẹn trễ','Ghi danh mới','Nhận khách hàng','Hợp đồng','Hóa đơn','Ghi danh','Lớp sắp kết thúc','Bình luận','HV hết hạn bảo lưu'];
 const apiNames=names.map(name=>({'Hỗ trợ khách hàng':'Hỗ trợ KH','Nhận khách hàng':'Nhận KH','Lớp sắp kết thúc':'Lớp sắp KT'}[name]||name));
 const expectedNotifications=await page.evaluate(async tabs=>Promise.all(tabs.map(async tab=>(await CenterEdu.api('/api/notifications?tab='+encodeURIComponent(tab))).data)),apiNames);
 for(let i=0;i<names.length;i++){
   const tab=panel.getByRole('tab').nth(i);
   await tab.click();
   await page.waitForFunction(({index,total})=>document.querySelectorAll('.notification-dropdown [role=tab]')[index]?.querySelector('span')?.textContent===String(total),{index:i,total:expectedNotifications[i].total});
   assert.equal(await panel.locator('[aria-selected=true]').count(),1);
   assert.equal(await panel.getByRole('tabpanel').locator('button').count(),expectedNotifications[i].items.length);
 }
 assert.equal(await icon('Thông báo').locator('sup').innerText(),String(expectedNotifications.reduce((sum,data)=>sum+data.total,0)));await shot('header-notifications');check('13 notification tabs: persisted rows, selected state, badge');
 const headerFixtures=await page.evaluate(async()=>{
   const request=async(path,options)=>(await CenterEdu.api(path,options)).data;
   const suffix=Date.now();
   const branch=await request('/api/branch-manager/branches',{method:'POST',body:{code:`W3-${suffix}`,name:`W3 QA ${suffix}`}});
   const student=await request('/api/students',{method:'POST',body:{student_code:`W3-${suffix}`,full_name:`Học viên W3 ${suffix}`,email:`w3-${suffix}@example.test`,branch_id:branch.id}});
   const appointment=await request('/api/finance/appointments',{method:'POST',body:{student_name:student.full_name,parent_name:'Phụ huynh W3',appointment_date:new Date().toISOString().slice(0,10),amount:1000000,reference_code:`W3-APT-${suffix}`,appointment_type:'Theo hóa đơn'}});
   return {student_code:student.student_code,appointment_id:appointment.id};
 });
 await icon('Lịch').click();assert.equal(await page.locator('.topbar-panel').count(),1);await page.waitForFunction(()=>!document.querySelector('.topbar-panel [role=status]'));
 const expected=await page.evaluate(async()=>{const data=(await CenterEdu.api('/api/finance/appointments?page_size=100')).data;return data.items.filter(x=>x.status==='Chưa xử lý').sort((a,b)=>a.appointment_date.localeCompare(b.appointment_date)||a.id-b.id)});
 assert.ok(expected.length>0);assert.equal(await page.locator('[data-appointment-id]').count(),expected.length);assert.equal(await icon('Lịch').locator('sup').innerText(),String(expected.length));await shot('header-calendar');
 const id=await page.locator('[data-appointment-id]').first().getAttribute('data-appointment-id');await page.locator('[data-appointment-id]').first().click();await page.getByRole('dialog').waitFor();assert.ok((await page.getByRole('dialog').innerText()).includes(expected.find(x=>x.id===Number(id)).reference_code));assert.ok(expected.some(x=>x.id===headerFixtures.appointment_id));await shot('header-calendar-detail');await page.keyboard.press('Escape');check('DB calendar count, sorted rows, exact appointment detail');
 await icon('Thông báo').click();await icon('Thông báo').click();assert.equal(await page.locator('.topbar-panel').count(),0);await icon('Thông báo').click();await page.keyboard.press('Escape');assert.equal(await page.locator('.topbar-panel').count(),0);await icon('Thông báo').click();await page.locator('.brand-mark').click();assert.equal(await page.locator('.topbar-panel').count(),0);check('single panel, toggle, Escape, outside click');
 const seedPrefix='W3-'+Date.now();
 await page.evaluate(async prefix=>{for(const [suffix,hours,status] of [['recent',.5,'MISSED'],['day',2,'MISSED'],['old',25,'MISSED'],['future',-1,'MISSED'],['connected',.5,'CONNECTED']]){const d=new Date(Date.now()-hours*3600000);const z=n=>String(n).padStart(2,'0');const called_at=`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;await CenterEdu.api('/api/call-history',{method:'POST',body:{full_name:prefix+'-'+suffix,phone:'0901234567',status,duration_seconds:0,called_at}})}},seedPrefix);
 await icon('Tổng đài').click();await page.getByRole('tab',{name:'cuộc gọi nhỡ 1h qua',exact:true}).waitFor();let text=await page.getByRole('tabpanel').innerText();assert.ok(text.includes(seedPrefix+'-recent'));assert.ok(!text.includes(seedPrefix+'-day'));assert.ok(!text.includes(seedPrefix+'-future'));
 for(let i=0;i<5;i++){await page.getByRole('tab',{name:'Cuộc gọi nhỡ trong vòng 24h',exact:true}).click();text=await page.getByRole('tabpanel').innerText();assert.ok(text.includes(seedPrefix+'-day'));assert.ok(!text.includes(seedPrefix+'-old'));assert.ok(!text.includes(seedPrefix+'-connected'));await page.getByRole('tab',{name:'cuộc gọi nhỡ 1h qua',exact:true}).click()}
 await shot('header-missed');await page.locator('[data-callback]').first().click();await page.getByRole('dialog').waitFor();assert.equal(await page.locator('#call-phone-input').inputValue(),'0901234567');await page.locator('#call-phone-input').fill('abc');await page.locator('#call-dial').click();assert.equal(await page.getByRole('dialog').count(),1);await shot('header-dial');await page.keyboard.press('Escape');check('missed 1h/24h bounds, future/connected exclusion, repeated tabs, callback, invalid dial');
 await icon('Tìm kiếm').click();await page.locator('#global-search-inp').waitFor();await page.locator('#global-search-inp').fill(headerFixtures.student_code);await page.locator('[data-search-result]').first().waitFor();await shot('header-search-results');await page.locator('[data-search-result]').first().click();await page.locator('.modal-backdrop').waitFor();assert.ok((await page.locator('.modal-backdrop').innerText()).includes(headerFixtures.student_code));await page.keyboard.press('Escape');check('global search from searchable screen opens correct student detail');
 await icon('Hỗ trợ').click();await page.getByRole('dialog',{name:'Hỗ trợ'}).waitFor();await shot('header-support');await page.getByRole('dialog').locator('[data-nav="/cso/support"]').click();await page.waitForURL(base+'/cso/support');check('support modal route');
 await page.locator('.language-button').click();await page.locator('[data-lang=EN]').click();await page.waitForURL(base+'/cso/support');await page.waitForFunction(()=>document.documentElement.lang==='en');assert.equal(await page.locator('.language-button').innerText(),'EN');await page.waitForFunction(()=>document.querySelector('#reference-nav')?.innerText.includes('Home'));await page.reload();await page.waitForFunction(()=>document.documentElement.lang==='en');await shot('language-en');
 await page.locator('.language-button').click();await page.locator('[data-lang=VI]').click();await page.waitForFunction(()=>document.documentElement.lang==='vi');assert.equal(await page.locator('.language-button').innerText(),'VI');await shot('language-vi');
 const response=await context.request.get(base+'/change_language/en?next=%2F%2Fevil.example',{maxRedirects:0});assert.equal(response.status(),303);assert.equal(response.headers().location,'/');assert.match(response.headers()['set-cookie'],/center_edu_language=en/);assert.equal((await context.request.get(base+'/change_language/fr',{maxRedirects:0})).status(),404);await context.request.get(base+'/change_language/vi',{maxRedirects:0});check('language real 303 route, return route, cookie, reload, visible English shell, invalid locale, local redirect');
 await page.route('**/api/finance/appointments?*',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:{message:'Test appointment unavailable'}})}));await icon('Lịch').click();await page.getByRole('alert').filter({hasText:'Test appointment unavailable'}).waitFor();assert.equal(await icon('Lịch').locator('sup').innerText(),'—');await shot('header-calendar-error');await page.unroute('**/api/finance/appointments?*');await page.keyboard.press('Escape');check('appointment API failure is explicit, badge unknown');
 await page.setViewportSize({width:390,height:844});await icon('Thông báo').scrollIntoViewIfNeeded();await icon('Thông báo').click();const rect=await page.locator('.notification-dropdown').boundingBox();assert.ok(rect.x>=0 && rect.x+rect.width<=391);await shot('header-notifications-mobile');check('notification panel fits 390px viewport');
 assert.deepEqual(errors,[]);check('no page errors');
 fs.writeFileSync(path.join(out,'header-verification.json'),JSON.stringify({captured_at:new Date().toISOString(),base,viewport:[1440,900],checks,errors,reference:'LOGIN_ONLY_AUTH_UNAVAILABLE'},null,2));
} catch(error) {await shot('verification-failure');throw error} finally {await browser.close()}
