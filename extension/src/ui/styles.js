/** One stylesheet inside a shadow root (isolated from the CVAT page). No animation, no idle cost. */
export const CSS = `
:host{all:initial}
[hidden]{display:none!important}
.ov{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible;z-index:2147483646}
.halo{fill:none;stroke:rgba(0,0,0,.6);stroke-width:3.2}
.ring{fill:none;stroke:#fff;stroke-width:1.3}
.box{position:fixed;left:0;top:0;z-index:2147483647;box-sizing:border-box;width:232px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;
 font:13px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#e8eaf0;background:#1d222c;border:1px solid #3a4152;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.35)}
.box[data-open="false"]{width:auto;overflow:visible;background:none;border:0;box-shadow:none}
.hd{display:flex;align-items:center;gap:8px;padding:6px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.box[data-open="false"] .hd{padding:0}
.hd:active{cursor:grabbing}
.logo{flex:none;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;background:#2f6df6;color:#fff;font-weight:800;font-size:17px;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.name{font-weight:600}
.tag{margin-left:auto;font-size:11px;padding:0 6px;border:1px solid #c9a227;color:#f1d36b;border-radius:4px}
.box[data-open="false"] .name,.box[data-open="false"] .tag{display:none}
.hd:focus-visible,.act:focus-visible{outline:2px solid #8fb0ff;outline-offset:2px}
.bd{padding:0 10px 10px}
.bd p{margin:0}
.st{font-weight:600}
.meta,.why,.note{color:#9aa3b5;font-size:12px}
.bar{height:3px;margin-top:6px;background:#333b4d;border-radius:2px;overflow:hidden}
.bar i{display:block;height:100%;background:#5b8cff;transform-origin:left;transform:scaleX(0)}
.act{display:block;width:100%;margin-top:8px;padding:7px 10px;border:0;border-radius:7px;font:inherit;font-weight:600;color:#fff;background:#2f6df6;cursor:pointer}
.act:disabled{background:#333b4d;color:#8b93a5;cursor:not-allowed}
.why,.note{margin-top:4px}
select{display:block;box-sizing:border-box;width:100%;font:inherit}label{font-size:12px}
`;
