/** One stylesheet inside a shadow root (isolated from the CVAT page). Light by default like CVAT, dark when the
 * OS prefers it. No animation, no web fonts, no idle cost. Group colours are also used by the overlay. */
export const GROUP_COLORS = ["#f59e0b", "#3b82f6", "#06b6d4", "#22c55e", "#a855f7", "#ef4444", "#ec4899"];
export const CSS = `
:host{all:initial}
[hidden]{display:none!important}
.box{--bg:#ffffff;--bg2:#f6f7f9;--line:#e3e6eb;--fg:#1f2329;--mut:#667085;--pri:#1f6feb;--pri-fg:#fff;--ok:#12805c;--ok-bg:#e8f6f0;--warn:#a15c07;--warn-bg:#fff4e0;--err:#b42318;--err-bg:#fdecea;--busy:#1f6feb;--busy-bg:#e8f0fe;--chip:#eef1f5;--shadow:0 8px 28px rgba(16,24,40,.18)}
@media (prefers-color-scheme:dark){.box{--bg:#1c2028;--bg2:#232833;--line:#353c4a;--fg:#e6e9ef;--mut:#9aa3b5;--pri:#4c8dff;--pri-fg:#fff;--ok:#4cc38a;--ok-bg:#183326;--warn:#f0b357;--warn-bg:#3a2c12;--err:#ff8a80;--err-bg:#3d1d1b;--busy:#7aa7ff;--busy-bg:#1d2a44;--chip:#2a303c;--shadow:0 8px 28px rgba(0,0,0,.5)}}
.ov{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible;z-index:2147483646}
.halo{fill:none;stroke:rgba(0,0,0,.55);stroke-width:3.2}
.ring{fill:none;stroke-width:1.5}
.ov[data-stale="true"] .ring{stroke:#c8ccd4!important;stroke-dasharray:2 2}
.ring.hl{stroke-width:2.6}
.lbl{font:600 11px system-ui,sans-serif;fill:#fff;stroke:rgba(0,0,0,.8);stroke-width:3;paint-order:stroke}
.box{position:fixed;left:0;top:0;z-index:2147483647;box-sizing:border-box;width:316px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);display:flex;flex-direction:column;
 font:12.5px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow)}
.box[data-open="false"]{width:auto;background:none;border:0;box-shadow:none}
.box *{box-sizing:border-box}
.hd{display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;border-bottom:1px solid var(--line);flex:none}
.box[data-open="false"] .hd{padding:0;border:0}
.hd:active{cursor:grabbing}
.logo{flex:none;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;background:var(--pri);color:#fff;font-weight:800;font-size:16px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.box[data-open="false"] .logo{width:36px;height:36px;font-size:18px}
.title{display:flex;flex-direction:column;min-width:0;flex:1}
.name{font-weight:700;font-size:13px}
.sub{color:var(--mut);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st{flex:none;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--chip);color:var(--mut)}
.st[data-tone="ok"]{background:var(--ok-bg);color:var(--ok)}.st[data-tone="busy"]{background:var(--busy-bg);color:var(--busy)}
.st[data-tone="warn"]{background:var(--warn-bg);color:var(--warn)}.st[data-tone="error"]{background:var(--err-bg);color:var(--err)}
.tag{font-size:10.5px;padding:0 6px;border:1px solid #c9a227;color:#a07d10;border-radius:4px}
.box[data-open="false"] .title,.box[data-open="false"] .st,.box[data-open="false"] .tag{display:none}
.hd:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
.bd{padding:10px;overflow:auto;display:flex;flex-direction:column;gap:9px}
.bd p{margin:0}
.bar{height:4px;background:var(--chip);border-radius:3px;overflow:hidden}
.bar i{display:block;height:100%;background:var(--pri);transform-origin:left;transform:scaleX(0)}
.banner{border-radius:8px;padding:7px 9px;font-size:12px;background:var(--bg2);color:var(--fg);border:1px solid var(--line)}
.banner[data-tone="warn"]{background:var(--warn-bg);border-color:transparent;color:var(--warn)}
.banner[data-tone="busy"]{background:var(--busy-bg);border-color:transparent;color:var(--busy)}
.banner[data-tone="ok"]{background:var(--ok-bg);border-color:transparent;color:var(--ok)}
.chips{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.chip{background:var(--bg2);border:1px solid var(--line);border-radius:8px;padding:5px 6px;display:flex;flex-direction:column;align-items:flex-start;min-width:0}
.chip b{font-size:15px;line-height:1.1;font-variant-numeric:tabular-nums}
.chip span{font-size:10.5px;color:var(--mut);white-space:nowrap}
.sec{display:flex;flex-direction:column;gap:4px}
.sec-h{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;color:var(--mut)}
.link{border:0;background:none;color:var(--pri);font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;padding:2px 4px;text-transform:none;letter-spacing:0}
.link:disabled{color:var(--mut);cursor:not-allowed;opacity:.6}
.groups{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;border:1px solid var(--line);border-radius:9px;overflow:hidden}
.row{display:grid;grid-template-columns:18px 10px 1fr auto auto;align-items:center;gap:7px;padding:5px 8px;border-top:1px solid var(--line);cursor:pointer;min-height:30px}
.row:first-child{border-top:0}
.row[data-sel="true"]{background:var(--busy-bg)}
.row[data-dis="true"]{cursor:default}
.row input{margin:0;width:15px;height:15px;cursor:inherit;accent-color:var(--pri)}
.sw{width:10px;height:10px;border-radius:50%}
.gname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcount{color:var(--mut);font-variant-numeric:tabular-nums;font-size:11.5px}
.badge{font-size:10.5px;font-weight:600;padding:1px 7px;border-radius:999px;white-space:nowrap;background:var(--chip);color:var(--mut)}
.badge[data-s="ready"]{background:var(--ok-bg);color:var(--ok)}
.badge[data-s="lost"],.badge[data-s="stale"]{background:var(--warn-bg);color:var(--warn)}
.badge[data-s="native"]{background:var(--chip);color:var(--fg)}
.badge[data-s="applied"]{background:var(--busy-bg);color:var(--busy)}
.btn{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:8px 10px;border-radius:8px;font:inherit;font-weight:650;cursor:pointer;border:1px solid var(--line);background:var(--bg);color:var(--fg)}
.btn:hover:not(:disabled){background:var(--bg2)}
.btn.primary{background:var(--pri);border-color:var(--pri);color:var(--pri-fg)}
.btn.primary:hover:not(:disabled){filter:brightness(1.07);background:var(--pri)}
.btn.danger{color:var(--err)}
.btn:disabled{background:var(--chip);border-color:transparent;color:var(--mut);cursor:not-allowed}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.why{color:var(--mut);font-size:11.5px}
.grant{color:var(--mut);font-size:11px}
.visnote{margin:4px 0;padding:5px 7px;border-left:3px solid #b26a00;background:rgba(178,106,0,.12);font-size:11px;line-height:1.35}
details{border:1px solid var(--line);border-radius:8px;padding:0 8px}
details[open]{padding-bottom:8px}
summary{cursor:pointer;padding:6px 0;font-weight:600;font-size:12px;list-style-position:inside}
.scope{display:flex;flex-direction:column;gap:3px;margin:2px 0 6px}
.scope label{display:flex;align-items:center;gap:6px;font-size:12px}
.scope input[type=number]{width:58px;font:inherit;padding:1px 4px;border:1px solid var(--line);border-radius:5px;background:var(--bg);color:var(--fg)}
.preview{font-size:11.5px;color:var(--fg);background:var(--bg2);border-radius:6px;padding:6px 8px;margin-bottom:6px;white-space:pre-line}
.fb{display:flex;gap:6px;align-items:flex-start;border-radius:8px;padding:7px 9px;font-size:12px;background:var(--bg2)}
.fb[data-tone="ok"]{background:var(--ok-bg);color:var(--ok)}.fb[data-tone="warn"]{background:var(--warn-bg);color:var(--warn)}
.fb[data-tone="error"]{background:var(--err-bg);color:var(--err)}.fb[data-tone="info"]{background:var(--busy-bg);color:var(--busy)}
.fb p{flex:1}
.x{border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer;padding:0 2px;line-height:1}
.foot{color:var(--mut);font-size:10.5px;border-top:1px solid var(--line);padding-top:6px}
@media (max-height:640px){.chips{display:none}.row{min-height:26px;padding:3px 8px}}
`;
