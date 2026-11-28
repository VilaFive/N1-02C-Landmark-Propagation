import type {ReadOnlyAdapter,AdapterState} from "../adapter/types.js";
/** VF-043: synthetic status only; overlay/review not implemented. */
export function mountUi(root:HTMLElement,adapter:ReadOnlyAdapter):()=>void{
 const status=document.createElement("p");status.setAttribute("role","status");root.append(status);
 const render=(state:AdapterState)=>{
  status.textContent=state.status==="unavailable"?state.reason:
   state.frame.source==="mock"?"Fixture mô phỏng — chưa tracking video / overlay":"Đã nhận frame; overlay chưa triển khai";
 };
 const unsubscribe=adapter.subscribe(render);render(adapter.getState());
 return ()=>{unsubscribe();status.remove();};
}
