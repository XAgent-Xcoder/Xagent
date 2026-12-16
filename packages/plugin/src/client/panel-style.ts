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
.xcodexManagedComposer{display:grid;gap:8px;min-width:0;border:1px solid var(--dsw-alias-border-l2,ButtonBorder);border-radius:12px;background:var(--dsw-alias-bg-layer-2,Canvas);padding:12px;color:var(--dsw-alias-label-primary,CanvasText);font:inherit}
.xcodexManagedComposerInput{box-sizing:border-box;width:100%;min-height:50px;resize:vertical;background:transparent;border:0;padding:6px;font:inherit;color:inherit}
.xcodexManagedComposerInput:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,Highlight);outline-offset:2px;border-radius:6px}
.xcodexManagedComposerActions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.xcodexManagedComposerActions small{color:var(--dsw-alias-label-secondary,CanvasText);font-size:12px}
.xcodexManagedComposerActions small[data-state=queued]{color:var(--dsw-alias-brand-primary,Highlight)}
.xcodexManagedComposerActions button{margin-inline-start:0;font:inherit;color:inherit;border:1px solid var(--dsw-alias-border-l2,ButtonBorder);border-radius:7px;background:var(--dsw-alias-bg-layer-2,Canvas);padding:7px 11px;cursor:pointer}
.xcodexManagedComposerActions button:hover:enabled{background:var(--dsw-alias-interactive-bg-hover)}
.xcodexManagedComposerActions button:disabled{opacity:.5;cursor:default}
.xcodexManagedComposerActions button[data-testid=managed-composer-send]{margin-inline-start:auto;background:var(--dsw-alias-label-primary,ButtonText);color:var(--dsw-alias-label-primary-inverted,ButtonFace)}
.xcodexManagedComposerImages{display:flex;gap:8px;flex-wrap:wrap;min-width:0}
.xcodexManagedComposerImage{position:relative;display:inline-flex;width:72px;height:72px;border-radius:8px;overflow:hidden;border:1px solid var(--dsw-alias-border-l2,ButtonBorder);background:var(--dsw-alias-bg-layer-2,Canvas)}
.xcodexManagedComposerImage img{width:100%;height:100%;object-fit:cover;display:block}
.xcodexManagedComposerImage button{position:absolute;top:2px;inset-inline-end:2px;width:20px;height:20px;line-height:1;border:0;border-radius:50%;background:var(--dsw-alias-label-primary,ButtonText);color:var(--dsw-alias-label-primary-inverted,ButtonFace);font:inherit;cursor:pointer;padding:0}
.xcodexManagedComposerModel{position:relative;margin-inline-end:2px}
.xcodexManagedComposerModelButton{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary,CanvasText);border:1px solid var(--dsw-alias-border-l2,ButtonBorder);border-radius:7px;background:var(--dsw-alias-bg-layer-2,Canvas);padding:5px 9px;cursor:pointer}
.xcodexManagedComposerModelButton:hover:enabled{background:var(--dsw-alias-interactive-bg-hover)}
.xcodexManagedComposerModelButton:disabled{opacity:.6;cursor:default}
.xcodexManagedComposerModelMenu{position:absolute;bottom:calc(100% + 6px);inset-inline-start:0;z-index:20;min-width:200px;max-height:280px;overflow:auto;display:grid;gap:2px;padding:6px;border:1px solid var(--dsw-alias-border-l2,ButtonBorder);border-radius:10px;background:var(--dsw-alias-bg-layer-2,Canvas);box-shadow:0 6px 20px rgb(0 0 0 / 18%)}
.xcodexManagedComposerModelMenu [role=menuitem]{font:inherit;font-size:13px;text-align:start;color:inherit;border:0;border-radius:6px;background:transparent;padding:6px 10px;cursor:pointer}
.xcodexManagedComposerModelMenu [role=menuitem]:hover{background:var(--dsw-alias-interactive-bg-hover)}
.xcodexManagedComposerModelMenu [aria-pressed=true]{font-weight:600}
.xcodexManagedComposerEffortOption{padding-inline-start:24px}
.xcodexManagedComposerModelMenu [role=status]{color:var(--dsw-alias-label-secondary,CanvasText);font-size:12px;padding:6px 10px}
.xcodexManagedComposer .xaError{color:var(--dsw-alias-state-error-primary,CanvasText);overflow-wrap:anywhere;margin:0}
.xcodexManagedComposer p{margin:0;color:var(--dsw-alias-label-secondary,CanvasText);overflow-wrap:anywhere}
.xaConversation{display:grid;grid-template-columns:minmax(170px,1fr) minmax(0,2.5fr);gap:18px;align-items:start}.xaConversation>.xaTree{max-height:calc(100dvh - 145px);overflow:auto}.xaPanel .xaSession[aria-current=page]{background:color-mix(in srgb,var(--xa-accent) 20%,transparent)}
@container(max-width:750px){.xaConversation{display:block}.xaConversation>.xaTree{display:none}}
@container(max-width:600px){.xaSplit{grid-template-columns:1fr}.xaContent{padding:16px}.xaSwitch{margin-left:0}.xaHosts{max-height:200px;overflow:auto}.xaCard{padding:14px}}
`
