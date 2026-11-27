import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Stage, Layer, Image as KImage, Circle } from 'react-konva';
import './style.css';

type Point = { x: number; y: number; label: 0 | 1 };
function App() {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [label, setLabel] = useState<0 | 1>(1);
  const [health, setHealth] = useState('Đang kiểm tra API…');
  const [error, setError] = useState('');
  const request = useRef(0);
  const [viewport, setViewport] = useState({width: 800, height: 550});
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewport({width: Math.max(1, entry.contentRect.width), height: 550});
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    fetch('http://127.0.0.1:8000/api/health')
      .then(r => { if (!r.ok) throw Error('API'); return r.json(); })
      .then(data => setHealth(data.status === 'ok' ? 'API online · Model chưa tích hợp' : 'API lỗi'))
      .catch(() => setHealth('API offline'));
  }, []);
  const scale = image ? Math.min(viewport.width / image.width, viewport.height / image.height) : 1;
  const width = image ? Math.max(1, image.width * scale) : viewport.width;
  const height = image ? Math.max(1, image.height * scale) : viewport.height;
  function load(file?: File) {
    if (!file) return;
    const id = ++request.current;
    setError('');
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024) {
      setError('Chọn PNG/JPEG/WebP tối đa 25 MB.'); return;
    }
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (id !== request.current) return;
      if (img.width * img.height > 40_000_000) { setError('Ảnh quá lớn.'); return; }
      setImage(img); setPoints([]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); if (id === request.current) setError('Không đọc được ảnh.'); };
    img.src = url;
  }
  return <main>
    <header><strong>VilaFive / M26</strong><span>{health}</span></header>
    <section className="toolbar">
      <label className="upload">Mở ảnh <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => load(e.target.files?.[0])}/></label>
      <button aria-pressed={label===1} onClick={()=>setLabel(1)}>Point +</button>
      <button aria-pressed={label===0} onClick={()=>setLabel(0)}>Point −</button>
      <button disabled={!points.length} onClick={()=>setPoints(p=>p.slice(0,-1))}>Undo</button>
      <button disabled={!points.length} onClick={()=>setPoints([])}>Clear</button>
    </section>
    {error && <p role="alert">{error}</p>}
    <section className="workspace">
      <div className="canvas" ref={canvas}>
        {image ? <Stage width={width} height={height} onPointerDown={e=>{
          const pos=e.target.getStage()?.getPointerPosition(); if (!pos) return;
          const x=Math.min(image.width-1,Math.max(0,Math.floor(pos.x/scale)));
          const y=Math.min(image.height-1,Math.max(0,Math.floor(pos.y/scale)));
          setPoints(p=>[...p,{x,y,label}]);
        }}><Layer><KImage image={image} width={width} height={height} listening={false}/>
          {points.map((p,i)=><Circle key={i} x={p.x*scale} y={p.y*scale} radius={5} fill={p.label?'#45d6a6':'#fa6474'} stroke="white" strokeWidth={1} listening={false}/>)}
        </Layer></Stage> : <div className="empty">Mở ảnh để bắt đầu đặt prompt</div>}
      </div>
      <aside><h2>Prompts</h2><p>{image ? image.width+' × '+image.height+' px' : 'Chưa có ảnh'}</p>
      <p>{points.length} điểm</p>
      <ol>{points.map((p,i)=><li key={i}>{p.label?'+':'−'} ({p.x}, {p.y})</li>)}</ol>
      <button disabled>Tạo mask — chưa tích hợp model</button></aside>
    </section>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
