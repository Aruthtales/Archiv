async(page)=>{
 const checks=[];const check=(n,p)=>{if(!p)throw Error(n);checks.push(n)};
 await page.addInitScript(()=>{window.calls=[];window.__TAURI__={core:{invoke:async(cmd,args)=>{window.calls.push({cmd,args});return cmd==='list_accounts'?[{id:'default',name:'Matheus',unread:2,loaded:true},{id:'acct-1',name:'VS Prestadora de Serviços',unread:0,loaded:true}]:null;}}};});
 await page.emulateMedia({colorScheme:'dark'});
 await page.goto(__SHELL_URL__);
 for(const width of [480,560,1920]){
  await page.setViewportSize({width,height:48});
  check('compact_shell_no_scroll_'+width,await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth&&getComputedStyle(document.querySelector('main')).display==='none'));
 }
 check('tabs_render_accounts',await page.locator('.tab').count()===2);
 check('unread_badge_on_tab',await page.locator('.tab[data-id="default"] .tab-badge').textContent()==='2');
 await page.locator('.tab[data-id="acct-1"]').click({button:'right'});
 check('tab_context_menu',await page.locator('.tab-menu [role="menuitem"]').count()>=3);
 await page.keyboard.press('Escape');
 await page.locator('.tab[data-id="acct-1"]').click();
 check('account_switch_preserved',await page.evaluate(()=>window.calls.some(c=>c.cmd==='open_account'&&c.args.id==='acct-1')));
 await page.getByRole('button',{name:'Configurações do Archiv',exact:true}).click();
 check('settings_access_preserved',await page.evaluate(()=>window.calls.some(c=>c.cmd==='open_app_panel')));
 await page.setViewportSize({width:1000,height:800});
 check('full_window_empty_state',await page.getByRole('heading',{name:'Escolha uma conta para continuar'}).isVisible());
 check('neutral_dark_background',await page.evaluate(()=>getComputedStyle(document.body).backgroundColor==='rgb(22, 23, 23)'));
 await page.evaluate(()=>window.refresh('acct-1'));
 check('selected_account_tracks_active_window',await page.locator('.tab[data-id="acct-1"]').getAttribute('aria-selected')==='true');
 await page.addInitScript(()=>{window.__TAURI__.core.invoke=(cmd)=>cmd==='list_accounts'?new Promise(resolve=>window.__releaseList=resolve):Promise.resolve();});
 await page.reload();
 await page.evaluate(async()=>{window.refresh('default');window.refresh('acct-1');window.__releaseList([{id:'default',name:'Matheus',loaded:true},{id:'acct-1',name:'Empresa',loaded:false}]);});
 await page.waitForFunction(()=>document.querySelectorAll('.tab').length===2);
 check('delayed_refresh_keeps_latest_active_account',await page.locator('.tab[data-id="acct-1"]').getAttribute('aria-selected')==='true');
 check('loading_spinner_on_lazy_tab',await page.locator('.tab[data-id="acct-1"] .tab-spinner').count()===1);
 return {passed:true,checks};
}
