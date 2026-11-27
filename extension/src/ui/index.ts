import type {ReadOnlyAdapter,AdapterState} from "../adapter/types.js";
import {evaluate,propose} from "../../../packages/qc-core/src/index.js";
import type {RuleModule} from "../../../packages/qc-core/src/contracts/types.js";
// VF-004: replace only this UI with compact V, list and passive overlay.
export function mountUi(root:HTMLElement,adapter:ReadOnlyAdapter,rules:RuleModule={evaluate,propose}):()=>void{
 const status=document.createElement("p"); status.setAttribute("role","status"); root.append(status);
 const render=(state:AdapterState)=>{
  if(state.status==="unavailable"){status.textContent=state.reason;return;}
  const result=rules.evaluate(state.snapshot);
  status.textContent=result.status==="unavailable"?result.reason:`${result.findings.length} cảnh báo theo rule hiện tại`;
 };
 const unsubscribe=adapter.subscribe(render);render(adapter.getState());
 return ()=>{unsubscribe();status.remove();};
}
