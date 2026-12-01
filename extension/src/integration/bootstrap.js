/* Isolated-world loader: one-time local grant survives normal extension updates. */
(() => {
  const session=crypto.randomUUID();
  let initial,loaded=false,revoked=false;
  const revoke=()=>document.dispatchEvent(new CustomEvent('vilafive.permission-changed',{detail:session}));
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!changes.vfLocalPermissionV1)return;
    if(initial!==undefined&&JSON.stringify(changes.vfLocalPermissionV1.newValue??null)===initial)return;
    revoked=true;if(loaded)revoke();
  });
  chrome.storage.local.get('vfLocalPermissionV1').then(stored=>{
    if(revoked)return;
    initial=JSON.stringify(stored.vfLocalPermissionV1??null);
    const script=document.createElement('script');script.type='module';
    script.src=chrome.runtime.getURL('extension/src/integration/entry.js')+'?boot='+session;
    script.dataset.vfConfig=initial;script.dataset.vfSession=session;
    script.onload=()=>{loaded=true;script.remove();if(revoked)revoke();};script.onerror=()=>script.remove();
    (document.head||document.documentElement).append(script);
  });
})();
