import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Stage,Layer,Image as KImage,Circle,Line,Text} from 'react-konva';
import './style.css';
type Point={x:number;y:number;v:number|null};
type Obj={schema:'wflw98'|'coco17';image_id:string;object_id:string;points:Point[];width?:number|null;height?:number|null};
type Issue={image_id:string;object_id:string;code:string;severity:string;points:number[];message:string};
const API='http://127.0.0.1:8000/api';
const edges=[[5,6],[5,7],[7,9],[6,8],[8,10],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16],[0,1],[0,2],[1,3],[2,4]];
async function post(path:string,data:unknown){
 const r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const body=await r.json();if(!r.ok)throw Error(typeof body.detail==='string'?body.detail:JSON.stringify(body.detail));return body;
}
function App(){
 const [format,setFormat]=useState('coco'),[objects,setObjects]=useState<Obj[]>([]),[issues,setIssues]=useState<Issue[]>([]);
 const [selected,setSelected]=useState(0),[image,setImage]=useState<HTMLImageElement|null>(null),[imageName,setImageName]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[checked,setChecked]=useState(false),[focus,setFocus]=useState<number[]>([]);
 const o=objects[selected], localIssues=issues.filter(i=>i.image_id===o?.image_id&&i.object_id===o?.object_id);
 const matching=image&&o&&imageName===o.image_id.split(/[\\/]/).pop()&&(!o.width||o.width===image.width)&&(!o.height||o.height===image.height);
 const w=matching?image!.width:o?.width||Math.max(1,...(o?.points.map(p=>p.x+20)||[]));
 const h=matching?image!.height:o?.height||Math.max(1,...(o?.points.map(p=>p.y+20)||[]));
 const scale=Math.min(800/w,550/h);
 const active=(p:Point|undefined)=>!!p&&(o?.schema==='wflw98'||p.v===1||p.v===2);
 async function importFile(file?:File){
  if(!file)return;setBusy(true);setError('');setObjects([]);setIssues([]);setChecked(false);setSelected(0);setFocus([]);
  try{if(file.size>20_000_000)throw Error('File quá lớn. Chia batch nhỏ hơn.');
   const data=await post('/import',{format,text:await file.text()});setObjects(data.objects);
  }catch(e){setError(String(e));}finally{setBusy(false);}
 }
 async function run(){setBusy(true);setError('');setChecked(false);setIssues([]);setFocus([]);
  try{const data=await post('/qc',{objects});setIssues(data.issues);setChecked(true);}catch(e){setError(String(e));}finally{setBusy(false);}}
 function loadImage(file?:File){if(!file)return;setImage(null);setImageName('');setError('');
  const url=URL.createObjectURL(file);const img=new window.Image();img.onload=()=>{URL.revokeObjectURL(url);setImage(img);setImageName(file.name);};img.onerror=()=>{URL.revokeObjectURL(url);setError('Không đọc được ảnh');};img.src=url;}
 function download(){const url=URL.createObjectURL(new Blob([JSON.stringify({schema_version:1,objects_checked:objects.length,issues},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='qc-report.json';a.click();URL.revokeObjectURL(url);}
 return <main><header><strong>VilaFive / Landmark QC</strong><span>N2-04B · CPU</span></header>
 <section className="toolbar"><select aria-label="Định dạng" value={format} disabled={busy} onChange={e=>setFormat(e.target.value)}><option value="coco">COCO Keypoints JSON</option><option value="wflw">WFLW TXT</option><option value="normalized">Normalized JSON</option></select>
 <label className="upload">Nhãn <input type="file" accept=".json,.txt" disabled={busy} onChange={e=>{void importFile(e.target.files?.[0]);e.target.value='';}}/></label>
 <label className="upload">Ảnh <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{loadImage(e.target.files?.[0]);e.target.value='';}}/></label>
 <button onClick={run} disabled={busy||!objects.length}>Run QC</button><button disabled={!checked||busy} onClick={download}>Export report</button></section>
 {error&&<p role="alert">{error}</p>}
 <p>{objects.length} objects · {checked?issues.length+' findings': 'Chưa kiểm tra'} {busy&&'· Đang xử lý'}</p>
 {o&&<section className="workspace"><div className="canvas" style={{overflow:'auto',display:'block'}}>
 <p>{o.image_id} / #{o.object_id} · {o.schema}</p>{!matching&&<p>Chưa mở đúng ảnh; chỉ hiển thị tọa độ nhãn.</p>}
 <Stage width={Math.max(1,w*scale)} height={Math.max(1,h*scale)}><Layer>
 {matching&&<KImage image={image!} width={w*scale} height={h*scale}/>}
 {o.schema==='coco17'&&edges.map(([a,b])=>{const p=o.points[a],q=o.points[b];return active(p)&&active(q)?<Line key={a+'-'+b} points={[p.x*scale,p.y*scale,q.x*scale,q.y*scale]} stroke="#60a5fa" strokeWidth={1.5}/>:null;})}
 {o.points.map((p,i)=>active(p)?<Circle key={i} x={p.x*scale} y={p.y*scale} radius={focus.includes(i)?5:2.5} fill={focus.includes(i)?'#fa6474':p.v===1?'#fbbf24':'#45d6a6'} />:null)}
 {focus.map(i=>{const p=o.points[i];return p&&active(p)?<Text key={i} x={p.x*scale+4} y={p.y*scale} text={String(i)} fill="white" fontSize={12}/>:null;})}
 </Layer></Stage></div><aside><h2>Objects</h2><select aria-label="Object" style={{width:'100%'}} value={selected} onChange={e=>{setSelected(Number(e.target.value));setFocus([]);}}>{objects.map((x,i)=><option key={i} value={i}>{x.image_id} / #{x.object_id}</option>)}</select>
 <h2>Findings ({localIssues.length})</h2>{localIssues.map((i,n)=><button key={n} style={{display:'block',width:'100%',textAlign:'left',marginBottom:6}} onClick={()=>setFocus(i.points)}><strong>{i.severity}: {i.code}</strong><br/>{i.message}<br/>Points: {i.points.join(', ')||'object'}</button>)}
 {checked&&!localIssues.length&&<p>Không có cảnh báo theo các rule hiện tại. Không đồng nghĩa nhãn chính xác tuyệt đối.</p>}</aside></section>}</main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
