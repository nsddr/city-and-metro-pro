// Capture the existing four README subjects from the actual game in the launcher's isolated profile.
export async function captureReadme({E,send,until,screenshot,delay,settle,close,task,fs,path}){
 const report={version:await E('CM.CFG.GAME_VERSION'),capturedAt:new Date().toISOString(),size:[1600,1000],screenshots:[]};
 await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Page.bringToFront');
 await E('CM.Settings.set("language","zh-CN");CM.Settings.set("uiScale",1);CM.Settings.set("theme","light");CM.Settings.set("gfx","high");CM.Settings.set("labels","all");CM.Settings.set("immersive",false);CM.Settings.set("autosave",false);true');await E('document.fonts.ready.then(()=>true)');
 const warm=async()=>{await delay(700);await until('CM.R.sharpReady()',120000);await delay(350)};
 // Keep Hong Kong selected and verify every registered map is available.
 await close();await E('CM.endGame();CM.ui.showMapSelect("hk");true');await until('!!document.querySelector(".ms2-poster img")&&[...document.querySelectorAll(".ms2 img")].every(e=>e.complete&&e.naturalWidth>0)',120000);await settle();
 const map=await E('({expected:CM.MAP_ORDER,shown:[...document.querySelectorAll(".ms2-item:not(.hidden-el)")].map(el=>el.dataset.id),text:document.querySelector(".ms2-count").textContent,selected:document.querySelector(".ms2-item.on")?.dataset.id})');
 if(!map.expected.length||map.shown.length!==map.expected.length||map.expected.some(id=>!map.shown.includes(id))||map.selected!=='hk')throw Error('README map catalogue did not show every map with Hong Kong selected');
 await screenshot('screenshot-map-selection');report.screenshots.push({file:'screenshot-map-selection.png',count:map.shown.length,text:map.text,selected:map.selected});console.log('CAPTURE catalogue with '+map.shown.length+' maps');
 // The inherited Ginza Line is shown at its real 1950 starting state.
 await E('CM.newGame({map:"tk",mode:"challenge",seed:19500101});true');await until('!CM.isLoading()&&CM.game?.mapId==="tk"&&!CM.game.pending',180000);await close();
 await E('CM.game.setSpeed(0);CM.R.cam.view=CM.R.cam.t=0;CM.R.cam.under=CM.R.cam.tu=0;CM.R.computeTransform();var s=CM.game.compiled.stations;CM.ui.fitBox(Math.min(...s.map(s=>s.x))-10,Math.min(...s.map(s=>s.y))-8,Math.max(...s.map(s=>s.x))+12,Math.max(...s.map(s=>s.y))+10,24);CM.ui.clearCelebrations();true');await warm();await until('!CM.R.cam.fly');
 const tokyo=await E('({map:CM.game.mapId,clock:{...CM.game.clock},stations:CM.game.compiled.stations.length,lines:Object.keys(CM.game.net.lines).length,view:CM.R.cam.t})');if(tokyo.stations!==18||tokyo.clock.y!==1950||tokyo.view!==0)throw Error('Unexpected Tokyo fixture');await settle();await screenshot('screenshot-tokyo-day');report.screenshots.push({file:'screenshot-tokyo-day.png',...tokyo});console.log('CAPTURE Tokyo 1950, 18 inherited stations');
 // V1.5: Changsha 3D view across the Xiang River, Orange Isle and Yuelu Mountain, UI hidden.
 await E('CM.endGame();CM.ui.closeScreen();CM.Settings.set("theme","light");CM.Settings.set("labels","all");CM.Settings.set("mapView","3d");true');
 await E('CM.newGame({map:"changsha",mode:"challenge",seed:20080101});true');await until('!CM.isLoading()&&CM.game?.mapId==="changsha"&&!CM.game.pending',240000);await close();
 await E('CM.game.setSpeed(0);CM.ui.clearCelebrations();CM.ui.toasts.replaceChildren();CM.R.setMapView("3d");CM.Settings.set("mapView","3d");true');await delay(1000);
 await E('(()=>{const s=document.createElement("style");s.id="readme-hide-ui";s.textContent="#app,#menubg,.toast{display:none!important}";document.head.appendChild(s);const R=CM.R,c=R.cam;Object.assign(c,{cx:66.0,cy:65.0,zoom:40,tz:40,yaw:0.9,tyaw:0.9,pitch:27,tpitch:27,view:1,t:1,under:0,tu:0,fly:null,anchor:null});R.computeTransform();R.warm(600);return true})()');
 for(let i=0;i<10;i++){await delay(700);await E('try{CM.R.render(0.016,CM.ui)}catch(e){};true')}
 await screenshot('screenshot-changsha-3d');
 report.screenshots.push({file:'screenshot-changsha-3d.png',map:'changsha',view:'3d',theme:'light'});
 await E('document.getElementById("readme-hide-ui")?.remove();CM.R.setMapView("2d");CM.Settings.set("mapView","2d");true');
 console.log('CAPTURE Changsha 3D view');
 // V1.4 new map showcase: Nanchang 2010 with the Gan River and the pre-opening rail state.
 await E('CM.newGame({map:"nanchang",mode:"challenge",seed:20100101});true');await until('!CM.isLoading()&&CM.game?.mapId==="nanchang"&&!CM.game.pending',240000);await close();
 await E('CM.game.setSpeed(0);CM.R.cam.view=CM.R.cam.t=0;CM.R.cam.under=CM.R.cam.tu=0;CM.computeTransform&&CM.computeTransform();CM.ui.fitBox(14,16,136,140,42);CM.ui.clearCelebrations();CM.ui.toasts.replaceChildren();true');await warm();await until('!CM.R.cam.fly');
 const nanchang=await E('({map:CM.game.mapId,clock:{...CM.game.clock},startYear:CM.game.startYear,stations:CM.game.compiled.stations.length,lines:Object.keys(CM.game.net.lines).length,view:CM.R.cam.t,water:CM.Geo.water.length})');if(nanchang.map!=='nanchang'||nanchang.clock.y!==2010||nanchang.view!==0)throw Error('Unexpected Nanchang fixture');
 await settle();await screenshot('screenshot-nanchang-2010');report.screenshots.push({file:'screenshot-nanchang-2010.png',...nanchang});console.log('CAPTURE Nanchang 2010 with Gan River');
 await fs.writeFile(path.join(task,'report.json'),JSON.stringify(report,null,2));
}
