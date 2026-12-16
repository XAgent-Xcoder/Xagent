export const panelStyle = `
.xaPanel{height:100%;min-height:0;overflow:auto;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1,Canvas);color:var(--dsw-alias-label-primary,CanvasText);font:inherit;container-type:inline-size;--xa-edge:var(--dsw-alias-border-l2,ButtonBorder);--xa-surface:var(--dsw-alias-bg-layer-2,Canvas);--xa-muted:var(--dsw-alias-label-secondary,CanvasText);--xa-accent:var(--dsw-alias-brand-primary,Highlight)}
.xaContent{box-sizing:border-box;max-width:1060px;margin:0 auto;padding:clamp(20px,4cqw,52px);display:grid;align-content:start;gap:16px;min-height:100%}
.xaPanel h1,.xaPanel h2,.xaPanel h3,.xaPanel p{margin:0}.xaPanel h1{font-size:27px;letter-spacing:-.035em;margin-bottom:8px}.xaPanel h2{font-size:18px}.xaPanel h3{font-size:14px}.xaPanel small,.xaPanel p{color:var(--xa-muted)}.xaPanel small{font-size:12px}.xaCard,.xaComposer{min-width:0;border:1px solid var(--xa-edge);border-radius:12px;background:var(--xa-surface);padding:20px}.xaCard{display:grid;align-content:start;gap:16px}
.xaRow,.xaClient,.xaSwitch,.xaPanel form{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.xaRow>button:last-child,.xaSwitch{margin-inline-start:auto}.xaPanel button,.xaPanel select,.xaPanel input,.xaPanel textarea{font:inherit;color:inherit}.xaPanel button,.xaPanel select{border:1px solid var(--xa-edge);border-radius:7px;background:var(--xa-surface);padding:7px 11px;cursor:pointer}.xaPanel button:hover:enabled{background:var(--dsw-alias-interactive-bg-hover)}.xaPanel button:disabled{opacity:.5;cursor:default}.xaPanel :focus-visible{outline:2px solid var(--xa-accent);outline-offset:2px}.xaPanel .xaBack,.xaPanel .xaLink{justify-self:start;background:transparent;border:0;padding-inline:0}.xaPanel .xaLink{color:var(--xa-accent)}.xaPanel .xaBack{color:var(--xa-muted)}
.xaPhoneList{list-style:none;margin:0;padding:0;border:1px solid var(--xa-edge);border-radius:10px;overflow:hidden}.xaPhoneList li{padding:10px 14px;border-top:1px solid var(--xa-edge);background:var(--dsw-alias-bg-layer-1)}.xaPhoneList li:first-child{border-top:0}.xaCheck{display:flex;align-items:center;gap:10px}.xaCheck input{appearance:auto;width:16px;height:16px;flex:0 0 auto;margin:0}
.xaPhoneListHead{display:flex;align-items:center;justify-content:space-between;gap:12px}.xaPhoneListHead p{margin:0}.xaSmallButton{font-size:12px}
.xaSwitch input{appearance:none;width:34px;height:20px;position:relative;background:var(--xa-edge);border:0;border-radius:12px;cursor:pointer}.xaSwitch input:checked{background:var(--xa-accent)}.xaSwitch input:before{content:'';position:absolute;inset:3px auto 3px 3px;width:14px;border-radius:50%;background:var(--dsw-alias-label-primary,CanvasText)}.xaSwitch input:checked:before{background:var(--dsw-alias-label-primary-inverted,Canvas);transform:translateX(14px)}.xaState{display:flex;align-items:center;gap:6px;margin-top:3px}.xaState:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary,GrayText)}.xaState[data-online=true]:before{background:var(--dsw-alias-state-success-primary,currentColor)}
.xaContent { grid-template-columns:minmax(0,1fr); }
.xaWelcome { display:grid; grid-template-rows:auto 1fr auto; min-height:calc(100% - 4px); gap:40px; align-self:stretch; }
.xaContent:has(>.xaWelcome) { grid-template-rows:1fr; align-content:stretch; }
.xaWelcome .xcodexRemoteBrowserLogin { justify-self:center; align-self:center; justify-items:center; text-align:center; padding:32px 0; }
.xaWelcome svg { margin-bottom:20px; max-width:100%; }
.xaWelcome h1 { margin:0; }
.xaWelcome button.xaPrimary { margin-top:14px; padding:10px 20px; width:auto; }
.xaBrand { display:flex; align-items:center; gap:12px; font-size:22px; letter-spacing:-.03em; font-weight:600; }
.xaBrand img { border-radius:20%; }
.xaHome { line-height:1.55; overflow-wrap:anywhere; font-size:14px; }
.xaHome>nav { display:flex; gap:26px; border-bottom:1px solid var(--xa-edge); margin:18px 0 24px; }
.xaHome>nav button { border:0; border-radius:0; background:none; padding:12px 0; color:var(--xa-muted); }
.xaHome>nav button[aria-pressed=true] { color:inherit; box-shadow:inset 0 -2px currentColor; font-weight:600; }
.xaHome>section[hidden] { display:none; }
.xaHome h3 { margin:22px 0 12px; font-size:15px; }
.xaHome .xaMachine { padding:8px 0 22px; margin-bottom:18px; border-bottom:1px solid var(--xa-edge); }
.xaHome .xaClient { padding:8px 0; }
.xaHome .xaClient small { margin-inline-start:auto; }
.xaHome footer { display:flex; flex-wrap:wrap; gap:14px; align-items:baseline; justify-content:space-between; padding:18px 0; }
.xaGuide { flex:1; }
.xaGuide summary { cursor:pointer; }
.xaGuide p { margin-top:10px; }
.xaPreferences p { margin:10px 0 18px; font-size:13px; }
.xaPreferences .xaCheck { border-bottom:1px solid var(--xa-edge); padding:13px 0; cursor:pointer; }
.xaPreferences .xaCheck input:last-child { margin-inline-start:auto; }
.xaPreferences footer { justify-content:flex-end; }
.xaHome input { accent-color:var(--xa-accent); }
.xaSplit{display:grid;grid-template-columns:minmax(160px,1fr) minmax(0,2.4fr);gap:14px;align-items:start}.xaHosts{gap:5px;padding:10px}.xaHosts .xaRow{padding:4px}.xaHosts>button,.xaPanel .xaSession{border:0;background:transparent;text-align:left;display:flex;align-items:center;gap:12px;width:100%}.xaHosts>button[aria-pressed=true]{background:color-mix(in srgb,var(--xa-accent) 21%,transparent)}.xaTree header{padding-bottom:16px;border-bottom:1px solid var(--xa-edge)}.xaTree details{border-top:1px solid var(--xa-edge);padding-top:10px}.xaTree summary{cursor:pointer;font-weight:600;padding:6px}.xaTree summary small{float:right}.xaSession small{margin-left:auto;border-radius:5px;background:var(--xa-edge);padding:2px 6px}.xaSession [data-agent=codex]{color:var(--xa-accent)}.xaSession [data-agent^=claude]{color:var(--dsw-alias-state-warn-label,var(--xa-muted))}.xaSession span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xaPanel .xaError{color:var(--dsw-alias-state-error-primary,CanvasText);overflow-wrap:anywhere}
.xaChat{display:flex;flex-direction:column;gap:16px;min-height:0;height:calc(100dvh - 145px)}.xaChat>.xaBack{align-self:flex-start}.xaTranscript{flex:1;min-height:70px;overflow:auto;display:flex;flex-direction:column;gap:16px}.xaTranscript article{border-radius:10px;padding:12px 15px;max-width:86%;background:var(--xa-surface);align-self:flex-start}.xaTranscript article[data-role=user]{align-self:flex-end;background:color-mix(in srgb,var(--xa-accent) 22%,var(--xa-surface))}.xaTranscript article p{color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:5px}.xaComposer{padding:12px}.xaComposer textarea,.xaTree input{box-sizing:border-box;background:transparent;border:0;padding:6px}.xaComposer textarea{width:100%;resize:vertical;min-height:50px}.xaPanel .xaPrimary{background:var(--dsw-alias-label-primary,ButtonText);color:var(--dsw-alias-label-primary-inverted,ButtonFace)}.xaPanel .xaPrimary:hover:enabled{background:color-mix(in srgb,var(--dsw-alias-label-primary,ButtonText) 90%,var(--xa-surface))}.xaTree input{border:1px solid var(--xa-edge);border-radius:5px;min-width:0}
.xcodexManagedAgentButton[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover,ButtonFace);color:var(--dsw-alias-label-primary,ButtonText)}.xcodexManagedAgentMenu{padding:10px}.xcodexManagedAgentItemIcon,.xcodexManagedAgentItemAvatar{width:22px;height:22px;flex-basis:22px}
.xaManagedSeat{
  --xa-gutter:var(--dsh-composer-side-clearance,16px);
  box-sizing:border-box;display:flex;flex-direction:column;align-items:center;min-width:0;width:100%;
  padding:0 var(--xa-gutter) 14px;margin-inline:auto
}
.xaManagedHeading{display:none}
.xcodexManagedQueueDock{
  --ink:var(--dsw-alias-label-primary,CanvasText);
  --sub:var(--dsw-alias-label-secondary,color-mix(in srgb,var(--ink) 64%,transparent));
  --line:var(--dsw-alias-border-l2,color-mix(in srgb,var(--ink) 14%,transparent));
  --paper:var(--dsw-alias-bg-layer-2,Canvas);
  --hover:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--ink) 6%,transparent));
  box-sizing:border-box;width:100%;max-width:min(760px,var(--dsh-composer-card-max-width,760px));margin:0 0 10px;padding:4px 0 10px;border-bottom:1px solid var(--line)
}
.xcodexManagedQueueDock ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.xcodexManagedQueueRow{display:flex;align-items:center;gap:10px;box-sizing:border-box;padding:6px 10px;border-radius:9px;background:color-mix(in srgb,var(--ink) 3%,transparent)}
.xcodexManagedQueuePreview{flex:1;min-width:0;color:var(--sub);font-size:13px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xcodexManagedQueueRow button{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:transparent;color:var(--sub);font-size:16px;line-height:1;cursor:pointer}
.xcodexManagedQueueRow button:hover:enabled{background:var(--hover);color:var(--ink)}
.xcodexManagedQueueResume{width:100%;max-width:min(760px,var(--dsh-composer-card-max-width,760px));margin:0 0 10px;text-align:center}
.xcodexManagedQueueResume button{background:transparent;border:0;color:var(--dsw-alias-accent-label,#23996e);font:inherit;font-size:13px;font-weight:500;cursor:pointer;padding:4px 8px;border-radius:7px}
.xcodexManagedQueueResume button:hover:enabled{background:color-mix(in srgb,var(--dsw-alias-accent-label,#23996e) 10%,transparent)}
:is([data-content-phase=hero],[data-phase=hero]) .xaManagedSeat{padding-bottom:32px}
:is([data-content-phase=hero],[data-phase=hero]) .xaManagedHeading{display:flex;align-items:center;justify-content:center;gap:10px;margin:0 0 22px;font-size:23px;font-weight:600;line-height:1.3;letter-spacing:-.03em;color:var(--dsw-alias-label-primary,CanvasText)}
.xaManagedHeading img{width:26px;height:26px}
.xcodexManagedComposer{
  --ink:var(--dsw-alias-label-primary,CanvasText);
  --sub:var(--dsw-alias-label-secondary,color-mix(in srgb,var(--ink) 64%,transparent));
  --line:var(--dsw-alias-border-l2,color-mix(in srgb,var(--ink) 14%,transparent));
  --paper:var(--dsw-specific-input-major,var(--dsw-alias-bg-layer-2,Canvas));
  --hover:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--ink) 6%,transparent));
  --green:#08754e;
  box-sizing:border-box;container-type:inline-size;position:relative;display:grid;grid-template-columns:minmax(0,1fr);
  width:100%;max-width:min(760px,var(--dsh-composer-card-max-width,760px));min-width:0;gap:10px;padding:17px 14px 12px;border:1px solid var(--line);border-radius:20px;
  background:var(--paper);color:var(--ink);font:inherit;box-shadow:var(--dsw-elevation-soft,0 2px 7px #00000008,0 1px 2px #00000005);
  transition:border-color .16s,box-shadow .16s
}
:is([data-content-phase=hero],[data-phase=hero]) .xcodexManagedComposer{max-width:min(760px,var(--dsh-composer-card-max-width,760px))}
.xcodexManagedComposer:focus-within{border-color:color-mix(in srgb,var(--ink) 24%,transparent);box-shadow:0 3px 12px #0000000b}
.xcodexManagedComposer[data-dragging=true]{outline:2px dashed #23996e;outline-offset:-4px;background:color-mix(in srgb,#23996e 7%,var(--paper))}
.xcodexManagedComposerInput{box-sizing:border-box;display:block;width:100%;field-sizing:content;min-height:45px;max-height:var(--dsh-composer-text-max-height,260px);overflow-y:auto;resize:none;background:transparent;border:0;outline:none;padding:0 6px;font:inherit;font-size:var(--dsh-content-font-size,15px);line-height:1.55;color:inherit;caret-color:currentColor}
.xcodexManagedComposerInput::placeholder{color:var(--dsw-alias-label-tertiary,var(--sub));opacity:.86}
.xcodexManagedComposerActions{display:flex;align-items:center;gap:8px;min-width:0}
.xcodexManagedComposer button{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;flex:none;gap:6px;color:inherit;background:transparent;border:0;border-radius:18px;cursor:pointer;font:inherit;font-size:13px;line-height:18px;padding:0;transition:background .14s}
.xcodexManagedComposer button:focus-visible{outline:2px solid #23996e;outline-offset:2px}
.xcodexManagedComposer button:disabled{cursor:default;opacity:.55}
.xcodexManagedComposer button:hover:enabled,.xcodexManagedComposer button[aria-expanded=true]{background:var(--hover)}
.xcodexManagedComposer .xaAttach,.xcodexManagedComposer .xaSend,.xcodexManagedComposer .xaStop{width:34px;height:34px;border-radius:50%}
.xcodexManagedComposer .xaAttach{border:1px solid var(--line)}
.xcodexManagedComposer .xaSend{background:var(--green);color:white}
.xcodexManagedComposer .xaSend:hover:enabled{background:#065d40}
.xcodexManagedComposer .xaSend:disabled{background:color-mix(in srgb,var(--ink) 9%,transparent);color:var(--sub);opacity:1}
.xcodexManagedComposer .xaStop{background:var(--hover)}
.xcodexManagedComposer .xaComposerSpace{flex:1}
.xcodexManagedComposer .xaSignature{display:flex;align-items:center;gap:5px;letter-spacing:-.02em;font-size:12px;font-weight:500;color:var(--sub);margin:0 7px;white-space:nowrap}
.xcodexManagedComposer .xaSignature img{border-radius:4px}
.xcodexManagedComposer .xaSrOnly{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.xcodexManagedComposerActions small{font-size:12px;color:var(--sub);white-space:nowrap}
.xcodexManagedComposerImages{display:flex;gap:9px;flex-wrap:wrap;padding:1px 5px}
.xcodexManagedComposerImage{position:relative;display:inline-flex;width:58px;height:58px;border-radius:11px;border:1px solid var(--line)}
.xcodexManagedComposerImage img{width:100%;height:100%;object-fit:cover;border-radius:inherit}
.xcodexManagedComposerImage button,.xcodexManagedComposerImage button:hover:enabled{position:absolute;top:-5px;right:-5px;width:19px;height:19px;background:var(--ink);color:var(--paper);border:1px solid var(--paper);font-size:15px}
.xcodexManagedComposerModel{display:flex;flex-direction:column;align-items:flex-start;min-width:0;flex:0 1 auto;max-width:55%}
.xcodexManagedComposerModel:has([data-kind=effort]) .xcodexManagedComposerModelButton{padding-block:3px;border-radius:7px}
.xcodexManagedComposerModelButton[data-kind=effort]{color:var(--sub);font-size:12px;font-weight:400}
.xcodexManagedComposerModelMenu strong{padding:6px 11px;font-size:12px;color:var(--sub);font-weight:500}
.xcodexManagedComposerModelMenu[data-kind=effort]{width:min(196px,calc(100% - 24px))}
.xcodexManagedComposerModel:has([data-kind=effort]) .xcodexManagedComposerModelMenu{bottom:66px}
.xcodexManagedComposer .xcodexManagedComposerModelButton{display:block;text-align:start;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;position:relative;padding:7px 26px 7px 10px;font-weight:500}
.xcodexManagedComposerModelButton:after{content:'';position:absolute;right:11px;top:calc(50% - 4px);width:5px;height:5px;border:solid var(--sub);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.xcodexManagedComposerModelMenu{position:absolute;bottom:53px;left:12px;z-index:20;width:min(276px,calc(100% - 24px));box-sizing:border-box;max-height:min(300px,38vh);overflow:auto;display:grid;grid-template-columns:minmax(0,1fr);gap:2px;padding:6px;border:1px solid var(--line);border-radius:15px;background:var(--dsw-alias-bg-layer-2,Canvas);box-shadow:0 8px 32px #0002,0 2px 6px #0001}
.xcodexManagedComposerModelMenu button[role=menuitem]{justify-content:flex-start;text-align:start;border-radius:9px;padding:8px 12px;overflow-wrap:anywhere}
.xcodexManagedComposerModelMenu button[aria-pressed=true]{background:color-mix(in srgb,#22a575 11%,transparent);font-weight:500}
.xcodexManagedComposerModelMenu button[aria-pressed=true]:after{content:'✓';margin-inline-start:auto;color:#22a575}
.xcodexManagedComposerModelMenu [role=status]{color:var(--sub);font-size:12px;padding:6px 10px}
.xcodexManagedComposer .xaError{color:var(--dsw-alias-state-error-primary,#d55149);overflow-wrap:anywhere;margin:0 6px;font-size:13px;line-height:1.5}
@container(max-width:410px){.xcodexManagedComposerActions .xaSignature{display:none}.xcodexManagedComposerActions{gap:3px}.xcodexManagedComposerModel{max-width:48%}}
.xaConversation{display:grid;grid-template-columns:minmax(170px,1fr) minmax(0,2.5fr);gap:18px;align-items:start}.xaConversation>.xaTree{max-height:calc(100dvh - 145px);overflow:auto}.xaPanel .xaSession[aria-current=page]{background:color-mix(in srgb,var(--xa-accent) 20%,transparent)}
@container(max-width:750px){.xaConversation{display:block}.xaConversation>.xaTree{display:none}}
@container(max-width:600px){.xaSplit{grid-template-columns:1fr}.xaContent{padding:16px}.xaSwitch{margin-left:0}.xaHosts{max-height:200px;overflow:auto}.xaCard{padding:14px}}
`
