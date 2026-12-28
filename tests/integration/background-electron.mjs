// Offline test. Bundle with scripts/test-background.mjs before starting Electron.
import { app, BrowserWindow, session } from 'electron';
import assert from 'node:assert/strict';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { HcmusPortalAdapter } from '../../src/main/connectors/HcmusPortalAdapter';
import { FacebookGroupAdapter } from '../../src/main/connectors/FacebookGroupAdapter';
import { OutlookMailAdapter } from '../../src/main/connectors/OutlookMailAdapter';
import { FitMoodleMcpAdapter } from '../../src/main/connectors/FitMoodleMcpAdapter';

const shell = body => new Response('<!doctype html><meta charset="UTF-8">' + body,
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const row = cells => '<table><tr>' + cells.map(v => '<td>' + v + '</td>').join('') + '</tr></table>';
const pages = {
  '/': '<a href="/tkb">Thời khóa biểu</a><a href="/exam">Lịch thi</a><a href="/grade">Bảng điểm</a><a href="/fees">Học phí</a>',
  '/tkb': row(['CSC10001','Tin học','Thứ 4','1-3','E11','CS2']),
  '/exam': row(['CSC10001','Tin học','15/03/2028','13:00','E12','CS2']),
  '/grade': row(['HK2 2027-2028','CSC10001','Tin học','4','8.5']),
  '/fees': row(['Học phí phải nộp trước 28/03/2028']),
};
const mock = (name, respond) => session.fromPartition('persist:' + name).protocol.handle('https',
  req => respond(new URL(req.url)));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const db = new DatabaseManager(':memory:');
  const repo = new AcademicRepository(db);
  let visible = false;
  app.on('browser-window-created', (_, win) => win.on('show', () => { visible = true; }));
  let loggedIn = true;
  mock('hcmus-portal', url => shell(loggedIn ? pages[url.pathname] : '<input type=password>'));
  mock('hcmus-outlook', () => shell(Array.from({length: 32}, (_, i) =>
    '<div data-convid="mail-' + i + '">Giảng viên<br>Thông báo số ' + i + '<br>Đổi phòng học sang E11</div>').join('') +
    `<button role="tab" onclick="document.body.innerHTML='<div data-convid=extra>Thông báo khác</div>'">Khác</button>`));
  mock('ustodate-facebook', () => shell('<h1>Nhóm trường</h1><div role="feed"><div role="article"><h3>Admin</h3><div data-ad-preview="message">Thông báo đăng ký chuyên đề dành cho sinh viên</div></div></div>'));
  mock('hcmus-moodle-fit', url => url.pathname === '/my/' ?
    shell('<script>window.M={cfg:{sesskey:"fixture",userid:99}}</script>') : Response.json([
      {error:false,data:{courses:[]}},
      {error:false,data:{events:[{id:42,name:'Bài tập FIT',timesort:1850000000,eventtype:'due'}]}},
      {error:false,data:{events:[]}},
      {error:false,data:{notifications:[{id:65,subject:'Thông báo đổi phòng',timecreated:1840000000}]}},
    ]));
  const portal = new HcmusPortalAdapter(repo, () => true);
  const result = await portal.sync();
  assert.equal(result.notes, undefined);
  assert.equal(result.importedRows, 3);
  assert.equal(result.items.length, 1);
  assert.equal(result.academicChanges.length, 3);
  assert.equal((await portal.sync()).academicChanges.length, 0);
  loggedIn = false;
  assert.ok((await portal.sync()).notes);
  assert.equal(repo.getExamSchedules()[0].room, 'E12');
  console.log('Portal OK, expired session retained schedule');
  const mail = await new OutlookMailAdapter(null, () => true).sync();
  assert.equal(mail.notes, undefined);
  assert.equal(mail.items.length, 33);
  console.log('Outlook OK, 32 main and one other');
  const fb = await new FacebookGroupAdapter(() => ({ facebookSessionConnected:true,
    facebookGroupUrls:['https://www.facebook.com/groups/students/'] })).sync();
  assert.equal(fb.notes, undefined);
  assert.equal(fb.items.length, 1);
  console.log('Facebook OK');
  const fit = await new FitMoodleMcpAdapter(() => ({ sessionConnected:true })).sync();
  assert.equal(fit.notes, undefined);
  assert.equal(fit.items.length, 2);
  assert.ok(fit.items.some(i => i.externalId === 'fit-notif-65'));
  console.log('FIT Moodle OK');
  assert.equal(visible, false);
  assert.equal(BrowserWindow.getAllWindows().length, 0);
  db.close();
  console.log('BACKGROUND_OK no visible or residual windows');
  app.exit(0);
}).catch(err => { console.error(err); app.exit(1); });
