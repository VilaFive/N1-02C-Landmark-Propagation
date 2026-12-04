/* Isolated-world loader: one-time local grant survives normal extension updates. */
(() => {
  const session=crypto.randomUUID();
  let initial,initialApprovals,initialApply,loaded=false,revoked=false;
  const revoke=()=>document.dispatchEvent(new CustomEvent('vilafive.permission-changed',{detail:session}));
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!changes.vfLocalPermissionV1&&!changes.vfSeedApprovalsV1&&!changes.vfSyntheticApplyV1)return;
    const grantChanged=changes.vfLocalPermissionV1&&(initial===undefined||JSON.stringify(changes.vfLocalPermissionV1.newValue??null)!==initial);
    const approvalChanged=changes.vfSeedApprovalsV1&&(initialApprovals===undefined||JSON.stringify(changes.vfSeedApprovalsV1.newValue??null)!==initialApprovals);
    const applyChanged=changes.vfSyntheticApplyV1&&(initialApply===undefined||JSON.stringify(changes.vfSyntheticApplyV1.newValue??null)!==initialApply);
    if(!grantChanged&&!approvalChanged&&!applyChanged)return;
    revoked=true;if(loaded)revoke();
  });
  chrome.storage.local.get(['vfLocalPermissionV1','vfSeedApprovalsV1','vfSyntheticApplyV1']).then(stored=>{
    if(revoked)return;
    initial=JSON.stringify(stored.vfLocalPermissionV1??null);
    initialApprovals=JSON.stringify(stored.vfSeedApprovalsV1??null);
    initialApply=JSON.stringify(stored.vfSyntheticApplyV1??null);
    const script=document.createElement('script');script.type='module';
    script.src=chrome.runtime.getURL('extension/src/integration/entry.js')+'?boot='+session;
    script.dataset.vfConfig=initial;script.dataset.vfApprovals=initialApprovals;script.dataset.vfApply=initialApply;script.dataset.vfSession=session;
    script.onload=()=>{loaded=true;script.remove();if(revoked)revoke();};script.onerror=()=>script.remove();
    (document.head||document.documentElement).append(script);
  });
})();
