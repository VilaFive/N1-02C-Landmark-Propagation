import {useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Stage,Layer,Image as KImage,Circle,Text} from 'react-konva';
import './style.css';
type Point={x:number|null;y:number|null;confidence:number|null};
type Obj={schema:'wflw98';image_id:string;object_id:string;points:Point[];width?:number|null;height?:number|null};
const API='http://127.0.0.1:8000/api';
const active=(p:Point):p is Point&{x:number;y:number}=>p.x!==null&&p.y!==null;
async function post(path:string,data:unknown){
 const r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const body=await r.json();if(!r.ok)throw Error(typeof body.detail==='string'?body.detail:JSON.stringify(body.detail));return body;
}
function App(){
 const [format,setFormat]=useState('wflw'),[objects,setObjects]=useState<Obj[]>([]),[original,setOriginal]=useState<Obj[]>([]);
 const [selected,setSelected]=useState(0),[image,setImage]=useState<HTMLImageElement|null>(null),[imageName,setImageName]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[editing,setEditing]=useState(false),[pointIndex,setPointIndex]=useState(0);
 const [history,setHistory]=useState<{index:number;previous:Obj}[]>([]);
 const imageRequest=useRef(0);
 const o=objects[selected];
 const matching=!!(image&&o&&imageName===o.image_id.split(/[\\/]/).pop()&&(!o.width||o.width===image.width)&&(!o.height||o.height===image.height));
 const w=matching?image!.width:o?.width||Math.max(1,...(o?.points.filter(active).map(p=>p.x+20)||[]));
 const h=matching?image!.height:o?.height||Math.max(1,...(o?.points.filter(active).map(p=>p.y+20)||[]));
 const scale=Math.min(800/w,550/h);
 async function importFile(file?:File){
  if(!file)return;setBusy(true);setError('');setObjects([]);setOriginal([]);setHistory([]);setEditing(false);setSelected(0);setPointIndex(0);
  try{if(file.size>20_000_000)throw Error('File quá lớn');const data=await post('/import',{format,text:await file.text()});setObjects(data.objects);setOriginal(data.objects);}
  catch(e){setError(String(e));}finally{setBusy(false);}
 }
 function loadImage(file?:File){if(!file)return;const id=++imageRequest.current;setImage(null);setImageName('');setError('');
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>25*1024*1024){setError('Chọn PNG/JPEG/WebP tối đa 25 MB');return;}
  const url=URL.createObjectURL(file),img=new window.Image();img.onload=()=>{URL.revokeObjectURL(url);if(id!==imageRequest.current)return;if(img.width*img.height>40_000_000){setError('Ảnh quá lớn');return;}setImage(img);setImageName(file.name);};img.onerror=()=>{URL.revokeObjectURL(url);if(id===imageRequest.current)setError('Không đọc được ảnh');};img.src=url;
 }
 function movePoint(index:number,x:number,y:number){
  if(busy||!editing||!matching||!o||index<0||index>=o.points.length||!Number.isFinite(x)||!Number.isFinite(y))return;
  const next={...o,points:o.points.map((p,i)=>i===index?{...p,x:Math.max(0,Math.min(w-1,x)),y:Math.max(0,Math.min(h-1,y)),confidence:null}:p)};
  setHistory(v=>[...v,{index:selected,previous:o}]);setObjects(v=>v.map((p,i)=>i===selected?next:p));
 }
 function undo(){const last=history.at(-1);if(!last||busy)return;setObjects(v=>v.map((p,i)=>i===last.index?last.previous:p));setHistory(v=>v.slice(0,-1));setSelected(last.index);setPointIndex(0);}
 function save(data:Obj[],name:string){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
 return <main><header><strong>VilaFive / Face Pre-Labeling</strong><span>M28 · Offline review scaffold</span></header>
 <p>Chỉ dữ liệu được phép. Nhập tọa độ có sẵn không phải inference. Confidence chưa hiệu chỉnh; chưa đánh dấu confidence thấp.</p>
 <section className="toolbar"><select aria-label="Định dạng" value={format} disabled={busy} onChange={e=>setFormat(e.target.value)}><option value="wflw">WFLW TXT</option><option value="normalized">Normalized WFLW JSON</option></select>
 <label className="upload">Nhãn <input type="file" accept=".json,.txt" disabled={busy} onChange={e=>{void importFile(e.target.files?.[0]);e.target.value='';}}/></label>
 <label className="upload">Ảnh <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{loadImage(e.target.files?.[0]);e.target.value='';}}/></label>
 <button disabled={busy||!original.length} onClick={()=>save(original,'before.json')}>Export before</button>
 <button disabled={busy||!objects.length} onClick={()=>save(objects,'after.json')}>Export current</button>
 <button aria-pressed={editing} disabled={!matching||busy} onClick={()=>setEditing(v=>!v)}>{editing?'Thoát sửa':'Sửa điểm'}</button>
 <button disabled={busy||!history.length} onClick={undo}>Undo ({history.length})</button></section>
 {error&&<p role="alert">{error}</p>}
 <p>{objects.length} faces · {busy?'Đang xử lý':'Chưa chạy inference'}</p>
 {o&&<section className="workspace"><div className="canvas" style={{overflow:'auto',display:'block'}}>
 <p>{o.image_id} / #{o.object_id} · {o.schema}</p>{!matching&&<p>Chưa mở đúng ảnh; chỉ hiển thị tọa độ. Xác minh identity thủ công trước khi sửa.</p>}
 <Stage width={Math.max(1,w*scale)} height={Math.max(1,h*scale)} onPointerDown={e=>{if(!editing||!matching||busy||e.evt.button!==0||e.target!==e.target.getStage())return;const p=e.target.getStage()?.getPointerPosition();if(p)movePoint(pointIndex,p.x/scale,p.y/scale);}}><Layer>
 {matching&&<KImage image={image!} width={w*scale} height={h*scale} listening={false}/>}
 {o.points.map((p,i)=>active(p)?<Circle key={i} x={p.x*scale} y={p.y*scale} radius={pointIndex===i?5:2.5} fill={pointIndex===i?'#fbbf24':'#45d6a6'} draggable={matching&&editing&&!busy} onPointerDown={e=>{if(e.evt.button===0)setPointIndex(i);e.cancelBubble=true;}} onDragEnd={e=>{const x=e.target.x()/scale,y=e.target.y()/scale;e.target.position({x:p.x*scale,y:p.y*scale});movePoint(i,x,y);}}/>:null)}
 {active(o.points[pointIndex])&&<Text x={o.points[pointIndex].x!*scale+4} y={o.points[pointIndex].y!*scale} text={String(pointIndex)} fill="white" fontSize={12} listening={false}/>}
 </Layer></Stage></div><aside><h2>Faces</h2><select aria-label="Face" style={{width:'100%'}} value={selected} onChange={e=>{setSelected(Number(e.target.value));setPointIndex(0);}}>{objects.map((x,i)=><option key={i} value={i}>{x.image_id} / #{x.object_id}</option>)}</select>
 <h2>Landmark</h2><select aria-label="Point index" value={pointIndex} onChange={e=>setPointIndex(Number(e.target.value))}>{o.points.map((p,i)=><option key={i} value={i}>#{i} ({p.x??'?'}, {p.y??'?'})</option>)}</select>
 <p>Confidence nhập vào: {o.points[pointIndex].confidence??'unknown'} (chưa xác minh calibration).</p><p>{editing&&matching?'Kéo điểm hoặc click ảnh để đặt điểm đang chọn.':'Chọn ảnh đúng để chỉnh sửa.'}</p>
 </aside></section>}</main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
