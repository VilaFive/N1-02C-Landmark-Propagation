import {parsePermission,GRANT_KEY} from "./permission.js";
declare const chrome:{storage:{local:{get:(key:string)=>Promise<Record<string,unknown>>;set:(value:Record<string,unknown>)=>Promise<void>;remove:(key:string)=>Promise<void>}}};
const status=document.getElementById("status")!;
const file=document.getElementById("grant") as HTMLInputElement;
async function show():Promise<void>{
  try{
    const stored=await chrome.storage.local.get(GRANT_KEY),grant=parsePermission(stored[GRANT_KEY]);
    status.textContent=`Đã cấp quyền ${Object.keys(grant.jobs).length} job trên ${grant.origin}.`;
  }catch{status.textContent="Chưa cấp quyền job local.";}
}
document.getElementById("save")!.addEventListener("click",async()=>{
  try{
    const selected=file.files?.[0];if(!selected||selected.size>4_000_000)throw new Error();
    const grant=parsePermission(JSON.parse(await selected.text()));
    await chrome.storage.local.set({[GRANT_KEY]:grant});await show();status.textContent+=" Làm mới tab CVAT để dùng quyền này.";
  }catch{status.textContent="Tệp không hợp lệ. Chỉ nhận quyền và mapping CVAT local 2.83.0.";}
});
document.getElementById("revoke")!.addEventListener("click",async()=>{
  await chrome.storage.local.remove(GRANT_KEY);status.textContent="Đã thu hồi quyền. Làm mới tab CVAT.";
});
void show();
