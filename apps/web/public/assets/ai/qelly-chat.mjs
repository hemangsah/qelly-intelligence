import {storeDecisionContext} from '../decision-context-bridge.mjs';
import {routeIdentityFor} from '../route-registry.mjs';
const sourceObservationLabel=source=>source?.observedDate?`reference date ${source.observedDate} · exact publication time unavailable`:source?.observedAt??'';
const STORAGE_KEY='qelly.intelligence.chat.v1';
const DECISION_DRAFT_KEY='qelly.decision.draft.v1';
const MAX_MESSAGES=24;
const CHAT_MODES=Object.freeze([
  {id:'ask',label:'Ask'},{id:'research',label:'Research'},{id:'compare',label:'Compare'},{id:'explain',label:'Explain'},
  {id:'calculate',label:'Calculate'},{id:'decision',label:'Decision'},{id:'asset',label:'Asset'},{id:'india',label:'India'}
]);
const CHAT_ASSETS=Object.freeze(['BTC','ETH','SOL','HYPE','XRP','DOGE']);
const CHAT_TIMEFRAMES=Object.freeze(['1m','5m','15m','30m','1h','4h','1d']);
const CHAT_CALCULATORS=Object.freeze([
  ['cagr','CAGR'],['position-size','Position size'],['risk-reward','Risk / reward'],['black-scholes','Black–Scholes'],
  ['kelly-criterion','Kelly criterion'],['maximum-drawdown','Maximum drawdown'],['sip-future-value','SIP future value'],['loan-emi','Loan EMI']
]);
const MODE_SUGGESTIONS=Object.freeze({
  ask:['What is BTC trading at right now?','Which QELLY datasets are connected?','What evidence is unavailable for ETH?'],
  research:['Research the current market context for Bitcoin.','Build a source-aware Ethereum research brief.','What should I verify next for Solana?'],
  compare:['Compare BTC, ETH and SOL using available evidence.','Compare the evidence quality for BTC and ETH.','Which comparison dimensions are missing?'],
  explain:['Explain the current BTC market state step by step.','Explain the latest ECB reference-rate evidence.','Separate observation from inference for ETH.'],
  calculate:['Show me the input schema for this calculator.','Use the selected calculator with the JSON inputs I provide.','Open the full calculator library.'],
  decision:['Explain the current QELLY Decision Intelligence view.','Which evidence blocks a directional view?','What changes the invalidation condition?'],
  asset:['Summarize the supported BTC Asset Dossier evidence.','Which ETH evidence tracks are unavailable?','Show independent context and its limits.'],
  india:['What India evidence can QELLY verify now?','Separate live display coverage from delayed India reference data.','Explain the latest available India macro evidence.']
});

const esc=(value)=>String(value??'').replace(/[&<>'"]/g,(character)=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[character]));
const safeUrl=(value)=>{
  try{
    const url=new URL(String(value));
    if(url.protocol!=='https:'||url.username||url.password)return '#';
    // Evidence receipts must not place signed URLs or provider credentials
    // into visible citations, browser navigation or the clipboard.
    for(const name of url.searchParams.keys()){
      if(/^(?:token|access_token|api_key|apikey|key|secret|signature|sig|auth)$/i.test(name))return '#';
    }
    return url.toString();
  }catch{return '#';}
};
const suggestionsFor=(mode)=>MODE_SUGGESTIONS[mode]||MODE_SUGGESTIONS.ask;
const DECISION_HORIZONS=new Set(['1h','4h','12h','1d','3d','7d']);
const DECISION_RR=new Set(['auto','1','2','3','4','custom']);
const DECISION_SNAPSHOT_KEYS=Object.freeze([
  'observedAt','asset','interval','price','truthState','freshnessState','trendState','action','confidence','evidenceQuality','calibrationState','calibrationEligible',
  'calibrationBrierScore','calibrationReliabilityGap','regime','volatilityRegime','structureState','structureBias',
  'timeframeDirection','timeframeAgreement','liquidityState','liquiditySpreadBps','liquidityDepthConsensus','derivativesState','fundingPct','fundingChangeBps','openInterestNotionalUsd','openInterestChangeState',
  'macroState','macroLevel','macroUsdInr','eventRiskState','eventRiskLevel','newsState','contradictionState','contradictionScore',
  'tradeStatus','lifecycle','entryMethod','entryPreferred','selectedRr','selectedRrFeasibility','selectedTarget','invalidationPrice','stopPrice','expiryAt'
]);
const normalizeDecisionContext=(value)=>{
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const horizon=DECISION_HORIZONS.has(String(value.horizon||''))?String(value.horizon):null;
  const rr=DECISION_RR.has(String(value.rr||''))?String(value.rr):'auto';
  const rawCustom=Number(value.customRr);
  const customRr=rr==='custom'&&Number.isFinite(rawCustom)&&rawCustom>=.5&&rawCustom<=10?Number(rawCustom.toFixed(2)):null;
  const selection=(()=>{
    if(!value.selection||typeof value.selection!=='object'||Array.isArray(value.selection))return null;
    const start=Number(value.selection.start),end=Number(value.selection.end);
    return Number.isFinite(start)&&Number.isFinite(end)&&start<end&&end-start<=90*86_400_000?{start,end}:null;
  })();
  const previousSnapshot=(()=>{
    const source=value.previousSnapshot;
    if(!source||typeof source!=='object'||Array.isArray(source))return null;
    const out={};
    for(const key of DECISION_SNAPSHOT_KEYS){
      const item=source[key];
      if(item===undefined||(!['string','number','boolean'].includes(typeof item)&&item!==null))continue;
      out[key]=typeof item==='string'?item.slice(0,160):item;
    }
    return Object.keys(out).length?out:null;
  })();
  return {horizon,rr:rr==='custom'&&customRr===null?'auto':rr,customRr,selection,previousSnapshot};
};

function restore(){
  try{
    const value=JSON.parse(sessionStorage.getItem(STORAGE_KEY)||'[]');
    if(!Array.isArray(value))return [];
    return value.slice(-MAX_MESSAGES).filter((item)=>['user','assistant'].includes(item?.role)&&typeof item?.content==='string');
  }catch{return [];}
}

function persist(messages){
  try{
    sessionStorage.setItem(STORAGE_KEY,JSON.stringify(messages.slice(-MAX_MESSAGES).map(({
      id=null,role,content,sources=[],actions=[],truthState=null,generatedAt=null,evidence=null,inference=null,mode='ask',
      asset='BTC',timeframe='15m',tools=[],followUps=[],retryable=false,requestContext=null
    })=>({id,role,content,sources,actions,truthState,generatedAt,evidence,inference,mode,asset,timeframe,tools,followUps,retryable,requestContext}))));
  }catch{}
}

const truthLabel=(value)=>({
  conversational:'QELLY AI',grounded_model_inference:'GROUNDED AI',grounded_fallback:'DATASET ANSWER',
  grounding_validation_fallback:'VERIFIED DATASET ANSWER',grounded_registry_answer:'GOVERNED REGISTRY',
  model_unavailable_fallback:'MODEL DEGRADED',grounded_calculator:'DETERMINISTIC CALC',cancelled:'CANCELLED'
}[value]||'QELLY');

const conversationalReply=(message)=>{
  const normalized=String(message??'').trim().toLowerCase().replace(/[.!?]+$/g,'').trim();
  if(/^(hi|hello|hey|hiya|good morning|good afternoon|good evening)$/.test(normalized))return 'Hi! What would you like to explore?';
  if(/^(who are you|what are you|what is qelly|tell me about yourself)$/.test(normalized))return 'I’m Qelly Intelligence AI, the evidence-first research assistant for Qelly Intelligence. I use connected, source-labelled datasets and bounded QELLY tools, and I disclose delayed, display-only, restricted or unavailable coverage.';
  if(/^(thanks|thank you|thankyou|cheers)$/.test(normalized))return 'You’re welcome. I’m ready to research, compare, explain, calculate with registered tools, review Decision Intelligence, or inspect an Asset Dossier.';
  return null;
};

function sourceList(sources=[]){
  const available=sources.filter((source)=>source?.truthState&&source.truthState!=='unavailable'&&safeUrl(source.url)!=='#');
  if(!available.length)return '';
  return `<details class="q-ai-message-sources"><summary>${available.length} ${available.length===1?'source':'sources'} and freshness</summary><div>${available.map((source,index)=>`<a href="${esc(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer nofollow"><span>${index+1}</span><strong>${esc(source.title)}</strong><small>${esc(source.truthState)}${sourceObservationLabel(source)?` · ${esc(sourceObservationLabel(source))}`:''}</small></a>`).join('')}</div></details>`;
}

function toolList(tools=[]){
  if(!Array.isArray(tools)||!tools.length)return '';
  return `<details class="q-ai-message-tools-used"><summary>${tools.length} QELLY tool ${tools.length===1?'receipt':'receipts'}</summary><div>${tools.map((tool)=>`<article><span>${esc(tool.id)}</span><strong>${esc(tool.label||tool.id)}</strong><em data-state="${esc(tool.truthState||'unavailable')}">${esc(tool.truthState||'unavailable')}</em><small>${esc(tool.source||'QELLY')} · freshness ${esc(tool.freshness||tool.truthState||'unavailable')}${tool.observedAt?` · ${esc(tool.observedAt)}`:''}</small>${tool.limitations?.[0]?`<p>${esc(tool.limitations[0])}</p>`:''}</article>`).join('')}</div></details>`;
}

const routeActionLabel=(action)=>['market','news-research'].includes(action?.route)?`Open ${routeIdentityFor(action.route).pageTitle}`:action?.label;
function actionList(actions=[],messageIndex=-1){
  if(!actions.length)return '';
  return `<div class="q-ai-message-actions">${actions.map((action)=>`<button type="button" data-q-ai-route="${esc(action.route)}" data-q-ai-action-message="${messageIndex}">${esc(routeActionLabel(action))} <span aria-hidden="true">→</span></button>`).join('')}</div>`;
}
function followUpList(items=[]){
  if(!items.length)return '';
  return `<div class="q-ai-followups" aria-label="Follow-up suggestions">${items.slice(0,3).map(item=>`<button type="button" data-q-ai-followup="${esc(item)}">${esc(item)}</button>`).join('')}</div>`;
}

function evidenceMarkup(message){
  if(message.role!=='assistant')return '';
  const used=Number(message.evidence?.used??message.sources?.filter((source)=>source?.truthState&&source.truthState!=='unavailable').length??0);
  const time=message.generatedAt?new Date(message.generatedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'now';
  return `<div class="q-ai-message-evidence"><span>${used} evidence item${used===1?'':'s'}</span><span>${esc(message.mode||'ask')} mode</span><span>${esc(message.asset||'BTC')} · ${esc(message.timeframe||'15m')}</span><span>${esc(time)}</span></div>`;
}

// Deliberately small presentation grammar. Model text never supplies HTML,
// links, images, attributes, styles, executable code or evidence receipts.
const escapeText=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

function inline(text){
  const pattern=/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;
  let output='',start=0;
  for(const match of text.matchAll(pattern)){
    output+=escapeText(text.slice(start,match.index));
    const code=match[0][0]==='`',offset=code?1:2,tag=code?'code':'strong';
    output+=`<${tag}>${escapeText(match[0].slice(offset,-offset))}</${tag}>`;
    start=match.index+match[0].length;
  }
  return output+escapeText(text.slice(start));
}

function cells(line){
  let value=line.trim();
  if(value.startsWith('|'))value=value.slice(1);
  if(value.endsWith('|')&&!value.endsWith('\\|'))value=value.slice(0,-1);
  const result=[];let cell='',ticks=0;
  for(let i=0;i<value.length;i++){
    const ch=value[i];
    if(ch==='\\'&&value[i+1]==='|'&&!ticks){cell+='|';i++;continue;}
    if(ch==='`'){
      let length=1;while(value[i+length]==='`')length++;
      if(!ticks)ticks=length;else if(ticks===length)ticks=0;
      cell+='`'.repeat(length);i+=length-1;continue;
    }
    if(ch==='|'&&!ticks){result.push(cell.trim());cell='';}else cell+=ch;
  }
  result.push(cell.trim());return result;
}

function tableAt(lines,index){
  if(index+1>=lines.length||!lines[index].includes('|'))return null;
  const heading=cells(lines[index]),separator=cells(lines[index+1]);
  if(heading.length<2||heading.length!==separator.length||!separator.every(cell=>/^:?-{3,}:?$/.test(cell)))return null;
  return {heading,columns:heading.length,tooWide:heading.length>16};
}

const openingFence=line=>line.match(/^ {0,3}(`{3,}|~{3,})([a-zA-Z0-9_-]{0,32})\s*$/);
const listItem=line=>line.match(/^ {0,3}([-+*]|\d{1,6}[.)])\s+(.+)$/);
function headingLine(line){
  const prefix=line.match(/^ {0,3}#{1,6}[ \t]+/);if(!prefix)return null;
  let value=line.slice(prefix[0].length).trimEnd(),end=value.length;
  while(end>0&&value[end-1]==='#')end--;
  // Markdown closing markers need a separating space. Preserve names such as C#.
  if(end<value.length&&end>0&&/[ \t]/.test(value[end-1]))value=value.slice(0,end).trimEnd();
  return value?[null,value]:null;
}

export function renderChatResponseContent(value){
  const original=String(value??'');
  // Large answers retain all text using the previous plain-text behavior;
  // bounded parsing limits DOM amplification without truncating evidence.
  if(original.length>64000)return `<p class="q-ai-rich-plain">${escapeText(original)}</p>`;
  const text=original.replace(/\r\n?/g,'\n'),lines=text.split('\n');
  if(lines.length>800)return `<p class="q-ai-rich-plain">${escapeText(text)}</p>`;
  const output=[];let index=0;
  while(index<lines.length){
    if(!lines[index].trim()){index++;continue;}
    const fence=openingFence(lines[index]);
    if(fence){
      const code=[],character=fence[1][0],length=fence[1].length;index++;
      while(index<lines.length){
        const closing=lines[index].trim();
        if(closing.length>=length&&[...closing].every(ch=>ch===character)){index++;break;}
        code.push(lines[index++]);
      }
      output.push(`<div class="q-ai-rich-code" role="region" tabindex="0" aria-label="Response code block"><pre><code>${escapeText(code.join('\n'))}</code></pre></div>`);continue;
    }
    const table=tableAt(lines,index);
    if(table){
      if(table.tooWide)return `<p class="q-ai-rich-plain">${escapeText(text)}</p>`;
      index+=2;const rows=[];
      while(index<lines.length&&lines[index].trim()&&rows.length<100){
        const row=cells(lines[index]);if(row.length!==table.columns)break;
        rows.push(`<tr>${row.map(cell=>`<td>${inline(cell)}</td>`).join('')}</tr>`);index++;
      }
      if(rows.length===100&&index<lines.length&&cells(lines[index]).length===table.columns)return `<p class="q-ai-rich-plain">${escapeText(text)}</p>`;
      output.push(`<div class="q-ai-rich-table" role="region" aria-label="Response table" tabindex="0"><table><thead><tr>${table.heading.map(cell=>`<th scope="col">${inline(cell)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`);continue;
    }
    const heading=headingLine(lines[index]);
    if(heading){output.push(`<h3>${inline(heading[1])}</h3>`);index++;continue;}
    const item=listItem(lines[index]);
    if(item){
      const ordered=/^\d/.test(item[1]),tag=ordered?'ol':'ul',items=[];
      const start=ordered?` start="${Number.parseInt(item[1],10)}"`:'';
      while(index<lines.length){const next=listItem(lines[index]);if(!next||/^\d/.test(next[1])!==ordered)break;items.push(`<li${ordered?` value="${Number.parseInt(next[1],10)}"`:''}>${inline(next[2])}</li>`);index++;}
      output.push(`<${tag}${start}>${items.join('')}</${tag}>`);continue;
    }
    const paragraph=[lines[index++]];
    while(index<lines.length&&lines[index].trim()&&!openingFence(lines[index])&&!tableAt(lines,index)&&!headingLine(lines[index])&&!listItem(lines[index]))paragraph.push(lines[index++]);
    output.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
  }
  const html=output.join('');
  // Dense inline formatting can amplify a bounded answer into thousands of DOM
  // elements. Preserve the whole answer in the existing plain mode instead.
  if((html.match(/<[a-z][^>]*>/gi)||[]).length>4096)return `<p class="q-ai-rich-plain">${escapeText(text)}</p>`;
  return html;
}

function messageMarkup(message,index){
  const assistant=message.role==='assistant';
  return `<article class="q-ai-message q-ai-message--${assistant?'assistant':'user'}" data-q-ai-message-role="${message.role}" data-q-ai-message-index="${index}">
    <header><span>${assistant?'Qelly Intelligence':'You'}</span>${assistant&&message.truthState?`<em>${esc(truthLabel(message.truthState))}</em>`:''}</header>
    <div class="q-ai-message-copy${assistant?' q-ai-message-copy--rich':''}">${assistant?renderChatResponseContent(message.content):esc(message.content)}</div>
    ${assistant?evidenceMarkup(message):''}${assistant?toolList(message.tools):''}${assistant?sourceList(message.sources):''}${assistant?actionList(message.actions,index):''}${assistant?followUpList(message.followUps):''}
    ${assistant?`<div class="q-ai-message-tools"><button type="button" data-q-ai-copy="${index}">Copy</button>${message.sources?.some(source=>safeUrl(source.url)!=='#')?`<button type="button" data-q-ai-copy-sources="${index}">Copy citations</button>`:''}<button type="button" data-q-ai-compact="${index}">Compact</button><button type="button" data-q-ai-verify="${index}">Verify evidence</button><button type="button" data-q-ai-decision="${index}">Build decision</button>${message.retryable?`<button type="button" data-q-ai-retry="${index}">Retry</button>`:''}</div>`:''}
  </article>`;
}

const brandUrl=new URL('../brand/qelly-symbol.svg',import.meta.url).href;
function shellMarkup(){
  return `<button class="q-ai-launcher" type="button" data-q-ai-launcher data-q-ai-dock-toggle aria-controls="qelly-ai-assistant" aria-expanded="false"><img src="${esc(brandUrl)}" width="38" height="38" alt=""><span><small data-q-ai-launch-state>QELLY CHAT</small><strong data-q-ai-launch-title>Ask Qelly</strong><em data-q-ai-launch-meta>Current page context</em></span><i aria-hidden="true">⌘ /</i></button>
  <aside class="q-ai-assistant" id="qelly-ai-assistant" data-q-ai-assistant role="dialog" aria-label="Qelly Intelligence financial research assistant" aria-modal="false" hidden>
    <header class="q-ai-header"><div class="q-ai-brand"><img src="${esc(brandUrl)}" width="36" height="36" alt=""><span><strong>Qelly Intelligence</strong><small><i data-q-ai-status-dot></i><span data-q-ai-status>Connecting to datasets…</span></small></span></div><div><button type="button" data-q-ai-new>New</button><button type="button" data-q-ai-expand aria-pressed="false">Expand</button><button type="button" data-q-ai-datasets aria-expanded="false" aria-controls="q-ai-dataset-panel">Evidence</button><button type="button" data-q-ai-close aria-label="Close Qelly Intelligence">×</button></div></header>
    <section class="q-ai-dataset-panel" id="q-ai-dataset-panel" data-q-ai-dataset-panel hidden><div><strong>Finance data coverage</strong><span data-q-ai-dataset-summary>Checking source registry…</span></div><div data-q-ai-dataset-list></div><p>Qelly connects only authorized sources. Restricted institutional datasets remain clearly labelled and are never scraped.</p></section>
    <div class="q-ai-modebar" role="toolbar" aria-label="Qelly analysis mode">${CHAT_MODES.map((item)=>`<button type="button" data-q-ai-mode="${item.id}" aria-pressed="${item.id==='ask'?'true':'false'}">${item.label}</button>`).join('')}</div>
    <div class="q-ai-contextbar" aria-label="Qelly research context"><label><span>Asset</span><select data-q-ai-asset>${CHAT_ASSETS.map(item=>`<option value="${item}">${item}</option>`).join('')}</select></label><label><span>Timeframe</span><select data-q-ai-timeframe>${CHAT_TIMEFRAMES.map(item=>`<option value="${item}" ${item==='15m'?'selected':''}>${item}</option>`).join('')}</select></label><label data-q-ai-calculator-field hidden><span>Calculator</span><select data-q-ai-calculator>${CHAT_CALCULATORS.map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label></div>
    <div class="q-ai-thread" data-q-ai-thread aria-live="polite" aria-relevant="additions text"></div>
    <div class="q-ai-suggestions" data-q-ai-suggestions></div>
    <form class="q-ai-composer" data-q-ai-form><label><span class="q-visually-hidden">Ask Qelly a finance question</span><textarea name="message" rows="1" maxlength="2400" placeholder="Ask about markets, evidence, risk or QELLY tools…" aria-describedby="q-ai-composer-help" required></textarea><span class="q-visually-hidden" id="q-ai-composer-help">Enter sends your question. Shift plus Enter inserts a new line. Escape closes the assistant.</span></label><button type="button" aria-label="Stop response" data-q-ai-stop hidden><span>Stop</span><b aria-hidden="true">■</b></button><button type="submit" aria-label="Send question" data-q-ai-send><span>Send</span><b aria-hidden="true">↑</b></button></form>
    <footer><span>Connected evidence + QELLY tool receipts + model inference</span><div><button type="button" data-q-ai-export>Export</button><button type="button" data-q-ai-clear>Clear</button></div><small>Research only · no trade execution · unvalidated streaming disabled</small></footer>
  </aside>`;
}

const currentRoute=()=>routeIdentityFor(globalThis.document?.body?.dataset?.qellyChatRoute)?.route||(/^\/calculators(?:\/|$)/.test(globalThis.location?.pathname||'')?'calculator-center':String(globalThis.location?.hash||'').replace(/^#\/?/,'').split(/[/?#]/)[0]||'feature-universe');
const safeDockText=(value,fallback,max=96)=>String(value??fallback).replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max)||fallback;
const normalizeDockContext=(value={})=>{
  const route=safeDockText(value.route,currentRoute(),64);
  const identity=routeIdentityFor(route);
  const mode=CHAT_MODES.some(item=>item.id===value.mode)?value.mode:'ask';
  const asset=CHAT_ASSETS.includes(value.asset)?value.asset:null;
  const timeframe=CHAT_TIMEFRAMES.includes(value.timeframe)?value.timeframe:null;
  return Object.freeze({
    route,
    contextType:safeDockText(value.contextType,identity?.chatContextType||'page',48),
    stateLabel:safeDockText(value.stateLabel,(identity?.categoryLabel||'QELLY CHAT').toUpperCase(),48),
    actionLabel:safeDockText(value.actionLabel,'Ask QELLY',80),
    meta:safeDockText(value.meta,identity?.shortTitle||'Current page context',96),
    prompt:safeDockText(value.prompt,'',1200),
    mode,
    asset,
    timeframe,
    calculatorId:CHAT_CALCULATORS.some(([id])=>id===value.calculatorId)?value.calculatorId:null,
    decisionContext:value.decisionContext?normalizeDecisionContext(value.decisionContext):null
  });
};

export function dockOverlapsControls(dock,controls=[]){
  return controls.some(box=>box.width>0&&box.height>0&&box.left<dock.right&&box.right>dock.left&&box.top<dock.bottom&&box.bottom>dock.top);
}

export function installQellyChat({api,navigate,toast,staticVisualPreview=false}={}){
  if(document.querySelector('[data-q-ai-launcher]'))return;
  const root=document.createElement('div');root.className='q-ai-root';root.innerHTML=shellMarkup();document.body.append(root);
  const launcher=root.querySelector('[data-q-ai-launcher]'),panel=root.querySelector('[data-q-ai-assistant]'),closeButton=root.querySelector('[data-q-ai-close]');
  let dockContext=normalizeDockContext(globalThis.__QELLY_CHAT_CONTEXT__||{route:currentRoute()});
  const renderDockContext=()=>{
    if(dockContext.route!==currentRoute())dockContext=normalizeDockContext({route:currentRoute()});
    root.dataset.contextType=dockContext.contextType;
    launcher.dataset.contextType=dockContext.contextType;
    const stateNode=launcher.querySelector('[data-q-ai-launch-state]'),titleNode=launcher.querySelector('[data-q-ai-launch-title]'),metaNode=launcher.querySelector('[data-q-ai-launch-meta]');
    if(stateNode)stateNode.textContent=dockContext.stateLabel;
    if(titleNode)titleNode.textContent=dockContext.actionLabel;
    if(metaNode)metaNode.textContent=dockContext.meta;
  };
  let chartClearance=false,clearanceFrame=null;
  const syncClearance=()=>{
    clearanceFrame=null;
    const box=launcher.getBoundingClientRect();
    const bottom=Number.parseFloat(getComputedStyle(launcher).bottom)||0;
    const dock={left:(innerWidth-box.width)/2,right:(innerWidth+box.width)/2,top:innerHeight-bottom-box.height,bottom:innerHeight-bottom};
    const controls=[...document.querySelectorAll('#main :is(button,a,input,select,textarea,label,summary),[role="dialog"]')].filter(node=>{
      const style=getComputedStyle(node);
      return style.visibility!=='hidden'&&style.display!=='none';
    }).map(node=>node.getBoundingClientRect());
    const plots=[...document.querySelectorAll('#main [data-qelly-chat-plot], #main .q-v6-market-tradingview')].filter(node=>{const style=getComputedStyle(node);return style.visibility!=='hidden'&&style.display!=='none';}).map(node=>node.getBoundingClientRect());
    const plotClearance=chartClearance||dockOverlapsControls(dock,plots);
    const evidenceTables=[...document.querySelectorAll('#main table, #main [role="table"], #main .q-v53-verify-grid dl, #main .q-dx-source, #main .q-dx-gate-map, #main .q-dx-brief, #main .q-dx-method dl, #main .q-dx-metrics, #main .q-fw-boundary, #main .q-dpg-view, #main .q-ec-boundary, #main .q-cl-boundary, #main .q-fe-boundary, #main .q-ec-snapshot, #main .q-cl-snapshot, #main .q-fe-snapshot, #main .q-ec-hero aside, #main .q-cl-hero aside, #main .q-fe-hero aside, #main .q-ai-receipt, #main .q-ai-ledger')].filter(node=>{const style=getComputedStyle(node);return style.visibility!=='hidden'&&style.display!=='none';}).map(node=>node.getBoundingClientRect());
    const contentClearance=dockOverlapsControls(dock,evidenceTables);
    const blocked=plotClearance||contentClearance||dockOverlapsControls(dock,controls);
    root.dataset.clearance=plotClearance?'chart':contentClearance?'content':blocked?'interactive':'clear';
    launcher.tabIndex=blocked?-1:0;
    launcher.setAttribute('aria-hidden',String(blocked));
  };
  const scheduleClearance=()=>{if(clearanceFrame===null)clearanceFrame=requestAnimationFrame(syncClearance);};
  const syncLauncherRoute=()=>{chartClearance=false;renderDockContext();scheduleClearance();};
  document.addEventListener('scroll',scheduleClearance,{passive:true,capture:true});
  window.addEventListener('resize',()=>{scheduleClearance();resizeComposer();},{passive:true});
  window.visualViewport?.addEventListener('resize',resizeComposer,{passive:true});
  document.addEventListener('focusin',scheduleClearance);
  const clearanceObserver=new MutationObserver(scheduleClearance);
  clearanceObserver.observe(document.getElementById('main')||document.body,{childList:true,subtree:true});
  const readinessObserver=new MutationObserver(scheduleClearance);
  readinessObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-app-ready','data-brand-ready','data-resolved-appearance']});
  const layoutObserver=new ResizeObserver(scheduleClearance);
  layoutObserver.observe(document.getElementById('main')||document.body);
  layoutObserver.observe(launcher);
  scheduleClearance();
  renderDockContext();
  const form=root.querySelector('[data-q-ai-form]'),input=form.querySelector('textarea'),send=root.querySelector('[data-q-ai-send]'),stop=root.querySelector('[data-q-ai-stop]');
  const thread=root.querySelector('[data-q-ai-thread]'),suggestionsNode=root.querySelector('[data-q-ai-suggestions]');
  const datasetButton=root.querySelector('[data-q-ai-datasets]'),datasetPanel=root.querySelector('[data-q-ai-dataset-panel]');
  const assetSelect=root.querySelector('[data-q-ai-asset]'),timeframeSelect=root.querySelector('[data-q-ai-timeframe]'),calculatorSelect=root.querySelector('[data-q-ai-calculator]'),calculatorField=root.querySelector('[data-q-ai-calculator-field]');
  let messages=restore(),sending=false,capability=null,mode='ask',asset='BTC',timeframe='15m',decisionContext=null,activeController=null;
  let dockPrefill='';

  const requestContext=()=>({mode,asset,timeframe,calculatorId:calculatorSelect.value,decisionContext:mode==='decision'?decisionContext:null});
  const applyContext=(context={})=>{
    mode=CHAT_MODES.some(item=>item.id===context.mode)?context.mode:mode;
    asset=CHAT_ASSETS.includes(context.asset)?context.asset:asset;
    timeframe=CHAT_TIMEFRAMES.includes(context.timeframe)?context.timeframe:timeframe;
    if(CHAT_CALCULATORS.some(([id])=>id===context.calculatorId))calculatorSelect.value=context.calculatorId;
    if(Object.hasOwn(context,'decisionContext'))decisionContext=normalizeDecisionContext(context.decisionContext);
    assetSelect.value=asset;timeframeSelect.value=timeframe;
    root.querySelectorAll('[data-q-ai-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.qAiMode===mode)));
    calculatorField.hidden=mode!=='calculate';
    input.placeholder=mode==='calculate'?'Describe the calculation, or enter a JSON input object for the selected calculator…':'Ask about markets, evidence, risk or QELLY tools…';
    renderSuggestions();
  };

  const retryFrom=(index)=>{
    for(let i=Number(index)-1;i>=0;i-=1){
      const candidate=messages[i];
      if(candidate?.role==='user'){const context=candidate.requestContext||{};applyContext(context);submit(candidate.content,{context});return;}
    }
  };

  const bindActions=()=>{
    thread.querySelectorAll('[data-q-ai-route]').forEach(button=>button.addEventListener('click',()=>{
      const route=button.dataset.qAiRoute;
      const message=messages[Number(button.dataset.qAiActionMessage)];
      if(route==='decision-provenance'&&message){
        storeDecisionContext({asset:message.asset||asset,timeframe:message.timeframe||timeframe,source:'qelly-chat'});
      }
      const contextualAsset=message?.asset&&message.asset!=='HYPE'&&['advanced-chart','comparison-lab','asset'].includes(route)?message.asset:null;
      navigate?.(route,contextualAsset);
      close();
    }));
    thread.querySelectorAll('[data-q-ai-copy]').forEach(button=>button.addEventListener('click',async()=>{const message=messages[Number(button.dataset.qAiCopy)];if(!message)return;try{await navigator.clipboard.writeText(message.content);toast?.('Qelly answer copied',{tone:'success'});}catch{toast?.('Copy is unavailable in this browser.',{tone:'danger'});}}));
    thread.querySelectorAll('[data-q-ai-copy-sources]').forEach(button=>button.addEventListener('click',async()=>{const message=messages[Number(button.dataset.qAiCopySources)];const text=(message?.sources||[]).filter(source=>safeUrl(source.url)!=='#').map((source,index)=>`[${index+1}] ${source.title} · ${source.truthState}${sourceObservationLabel(source)?` · ${sourceObservationLabel(source)}`:''}\n${safeUrl(source.url)}`).join('\n\n');if(!text)return;try{await navigator.clipboard.writeText(text);toast?.('Citation links copied',{tone:'success'});}catch{toast?.('Copy is unavailable in this browser.',{tone:'danger'});}}));
    thread.querySelectorAll('[data-q-ai-compact]').forEach(button=>button.addEventListener('click',()=>{const article=button.closest('.q-ai-message');const compact=article.classList.toggle('is-compact');button.textContent=compact?'Expand':'Compact';}));
    thread.querySelectorAll('[data-q-ai-verify]').forEach(button=>button.addEventListener('click',()=>{const message=messages[Number(button.dataset.qAiVerify)];try{sessionStorage.setItem('qelly.verify.chat-evidence.v1',JSON.stringify({createdAt:new Date().toISOString(),content:message?.content,sources:message?.sources||[],tools:message?.tools||[]}));}catch{}navigate?.('qelly-verify');close();}));
    thread.querySelectorAll('[data-q-ai-decision]').forEach(button=>button.addEventListener('click',()=>{
      const message=messages[Number(button.dataset.qAiDecision)];
      const createdAt=new Date().toISOString();
      let draftSaved=false;
      try{
        sessionStorage.setItem(DECISION_DRAFT_KEY,JSON.stringify({
          createdAt,thesis:message?.content||'',sources:message?.sources||[],
          tools:message?.tools||[],truthState:message?.truthState||null
        }));
        draftSaved=true;
      }catch{}
      const contextSaved=storeDecisionContext({
        asset:message?.asset||asset,timeframe:message?.timeframe||timeframe,source:'qelly-chat'
      });
      if(!contextSaved||!draftSaved)toast?.('Some decision context could not be saved. Verify the asset and evidence in the destination.',{tone:'warning'});
      navigate?.('decision-provenance');close();
    }));
    thread.querySelectorAll('[data-q-ai-retry]').forEach(button=>button.addEventListener('click',()=>retryFrom(button.dataset.qAiRetry)));
    thread.querySelectorAll('[data-q-ai-followup]').forEach(button=>button.addEventListener('click',()=>submit(button.dataset.qAiFollowup)));
  };

  const render=()=>{
    thread.innerHTML=messages.length?messages.map(messageMarkup).join(''):`<section class="q-ai-welcome"><span>Qelly flagship intelligence workspace</span><h2>Ask. Ground.<br>Verify. Decide.</h2><p>Qelly can research connected finance observations, call bounded read-only QELLY tools, run registered calculators and hand sourced evidence into Decision Intelligence.</p><div><b>GROUNDED</b> Current claims must map to connected evidence or tool receipts</div><div><b>GOVERNED</b> Missing, delayed and display-only coverage remains explicit</div><div><b>NON-EXECUTING</b> Research support never becomes a trading bot</div></section>`;
    suggestionsNode.hidden=messages.length>0;
    bindActions();
    requestAnimationFrame(()=>{thread.scrollTop=messages.length?thread.scrollHeight:0;});
  };
  function renderSuggestions(){
    suggestionsNode.innerHTML=suggestionsFor(mode).map(item=>`<button type="button" data-q-ai-suggestion="${esc(item)}">${esc(item)}</button>`).join('');
    suggestionsNode.querySelectorAll('[data-q-ai-suggestion]').forEach(button=>button.addEventListener('click',()=>submit(button.dataset.qAiSuggestion)));
  }

  const mobileChat=matchMedia('(max-width:640px)');
  const inertedByChat=new Set();
  let returnFocus=null,focusTimer=null;
  const focusChat=()=>{resizeComposer();(input.disabled?closeButton:input).focus();};
  const focusable=node=>node?.isConnected&&!node.closest('[inert],[hidden],[aria-hidden="true"]')&&!node.disabled&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden';
  const syncChatBoundary=()=>{
    const modal=!panel.hidden&&mobileChat.matches;
    panel.setAttribute('aria-modal',String(modal));
    document.documentElement.classList.toggle('q-ai-open',modal);
    if(modal){
      for(const sibling of document.body.children){
        if(sibling===root||sibling.contains(root)||sibling.inert)continue;
        sibling.inert=true;inertedByChat.add(sibling);
      }
      if(!panel.contains(document.activeElement))focusChat();
    }else{
      for(const sibling of inertedByChat)sibling.inert=false;
      inertedByChat.clear();
    }
  };
  mobileChat.addEventListener('change',syncChatBoundary);
  const boundaryObserver=new MutationObserver(()=>{if(!panel.hidden&&mobileChat.matches)syncChatBoundary();});
  boundaryObserver.observe(document.body,{childList:true});
  panel.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||panel.hidden||!mobileChat.matches)return;
    const nodes=[...panel.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(node=>focusable(node)&&node.tabIndex>=0);
    const first=nodes[0],last=nodes.at(-1),active=document.activeElement;
    if(!first){event.preventDefault();closeButton.focus();return;}
    if(!panel.contains(active)||(event.shiftKey&&active===first)||(!event.shiftKey&&active===last)){
      event.preventDefault();(event.shiftKey?last:first).focus();
    }
  });
  document.addEventListener('focusin',()=>{
    if(!panel.hidden&&mobileChat.matches&&!panel.contains(document.activeElement))focusChat();
  });
  const setOpen=(open)=>{
    if(open&&panel.hidden)returnFocus=document.activeElement;
    if(focusTimer!==null){clearTimeout(focusTimer);focusTimer=null;}
    panel.hidden=!open;launcher.setAttribute('aria-expanded',String(open));launcher.classList.toggle('is-hidden',open);
    syncChatBoundary();
    document.dispatchEvent(new CustomEvent('qelly:chat-open-state',{detail:{open}}));
    if(open)focusTimer=setTimeout(()=>{focusTimer=null;if(!panel.hidden)focusChat();},50);
    else{
      const target=focusable(returnFocus)?returnFocus:focusable(launcher)?launcher:document.getElementById('main');
      target?.focus();returnFocus=null;
    }
  };
  function resizeComposer(){
    if(panel.hidden)return;
    input.style.height='auto';
    const style=getComputedStyle(input),minimum=Number.parseFloat(style.minHeight)||52,styleMaximum=Number.parseFloat(style.maxHeight)||160;
    const maximum=Math.max(minimum,Math.min(styleMaximum,Math.floor((window.visualViewport?.height||innerHeight)*.2)));
    const border=(Number.parseFloat(style.borderTopWidth)||0)+(Number.parseFloat(style.borderBottomWidth)||0);
    input.style.height=(input.value?Math.min(maximum,Math.max(minimum,input.scrollHeight+border)):minimum)+'px';
    if(!input.value)input.scrollTop=0;
  }
  const seedDockPrefill=(prompt='')=>{
    const next=String(prompt||'').slice(0,2400);
    if(!next)return;
    if(!input.value||input.value===dockPrefill){input.value=next;dockPrefill=next;resizeComposer();input.setSelectionRange(0,0);input.scrollTop=0;}
  };
  const open=(prompt='',requestedMode='',expand=false,context={})=>{if(panel.hidden&&document.querySelector('dialog[open]'))return;setOpen(true);applyContext({...context,mode:requestedMode||context.mode||mode});seedDockPrefill(prompt);if(expand&&!matchMedia('(max-width:640px)').matches){panel.classList.add('is-expanded');const button=root.querySelector('[data-q-ai-expand]');button?.setAttribute('aria-pressed','true');if(button)button.textContent='Compact';}};
  const close=()=>setOpen(false);
  const setBusy=(value)=>{sending=value;send.disabled=value;input.disabled=value;assetSelect.disabled=value;timeframeSelect.disabled=value;calculatorSelect.disabled=value;send.hidden=value;stop.hidden=!value;panel.classList.toggle('is-thinking',value);};

  const loadCapability=async()=>{
    if(staticVisualPreview)throw new Error('Static preview');
    capability=await api('/api/v1/intelligence/chat');
    const assistant=capability.assistant||{};
    root.querySelector('[data-q-ai-status]').textContent=assistant.inferenceAvailable?'Workers AI · grounded tools':'Grounded tool + dataset mode';
    root.querySelector('[data-q-ai-status-dot]').dataset.state=assistant.inferenceAvailable?'live':'reference';
    const datasets=capability.datasets||{};
    root.querySelector('[data-q-ai-dataset-summary]').textContent=`${datasets.connected||0} connected · ${datasets.catalogued||0} governed entries`;
    root.querySelector('[data-q-ai-dataset-list]').innerHTML=(datasets.items||[]).slice(0,8).map(item=>`<article><span>${esc(item.category)}</span><strong>${esc(item.name)}</strong><em data-state="${item.access==='connected'?'live':'restricted'}">${esc(item.access.replaceAll('_',' '))}</em></article>`).join('');
  };

  async function submit(message,{context=null}={}){
    const value=String(message||'').trim();if(!value||sending)return;
    if(context)applyContext(context);
    const ctx=requestContext();
    let calculator=null;
    if(mode==='calculate'){
      let inputs=null;
      if(value.startsWith('{')){
        try{inputs=JSON.parse(value);if(!inputs||typeof inputs!=='object'||Array.isArray(inputs))throw new Error('Use a JSON object.');}
        catch(error){messages.push({role:'user',content:value,mode,asset,timeframe,requestContext:ctx,generatedAt:new Date().toISOString()},{role:'assistant',content:`Calculator input is not valid JSON: ${error.message}`,sources:[],tools:[],actions:[{route:'calculator-center',label:'Open calculators'}],followUps:['Show me the registered input schema.'],truthState:'grounded_calculator',mode,asset,timeframe,generatedAt:new Date().toISOString(),retryable:false});persist(messages);render();return;}
      }
      calculator={formulaId:ctx.calculatorId,inputs};
    }
    const history=messages.slice(-10).map(({role,content})=>({role,content}));
    messages.push({role:'user',content:value,mode,asset,timeframe,requestContext:ctx,generatedAt:new Date().toISOString()});persist(messages);render();input.value='';resizeComposer();
    const conversationalAnswer=conversationalReply(value);
    if(conversationalAnswer){
      messages.push({role:'assistant',content:conversationalAnswer,sources:[],tools:[],actions:[],followUps:suggestionsFor('ask'),truthState:'conversational',generatedAt:new Date().toISOString(),mode,asset,timeframe});
      persist(messages);render();input.focus();return;
    }
    activeController=new AbortController();setBusy(true);
    try{
      const result=await api('/api/v1/intelligence/chat',{method:'POST',signal:activeController.signal,body:JSON.stringify({message:value,history,mode,asset,timeframe,calculator,decisionContext:mode==='decision'?ctx.decisionContext:null})});
      messages.push({id:result.id,role:'assistant',content:result.content,sources:result.sources||[],actions:result.actions||[],truthState:result.truthState,generatedAt:result.generatedAt,evidence:result.evidence||{used:result.datasets?.used||0},inference:result.inference||null,mode:result.mode||mode,asset:result.asset||asset,timeframe:result.timeframe||timeframe,tools:result.tools||[],followUps:result.followUps||[],retryable:false});
      persist(messages);render();
    }catch(error){
      const cancelled=error?.name==='AbortError';
      messages.push({role:'assistant',content:cancelled?'Generation cancelled. No partial or unvalidated answer was accepted.':`Qelly could not complete that request. ${error.message||'Please retry.'}`,sources:[],tools:[],actions:[{route:'market',label:'Open market overview'}],followUps:cancelled?[]:['Retry the last question.','Inspect available evidence first.'],truthState:cancelled?'cancelled':'model_unavailable_fallback',generatedAt:new Date().toISOString(),mode,asset,timeframe,retryable:!cancelled});
      persist(messages);render();if(!cancelled)toast?.('Qelly Intelligence could not complete that request.',{tone:'danger'});
    }finally{activeController=null;setBusy(false);input.focus();}
  }

  launcher.addEventListener('click',()=>open(dockContext.prompt,dockContext.mode,false,{asset:dockContext.asset||asset,timeframe:dockContext.timeframe||timeframe,calculatorId:dockContext.calculatorId||undefined,decisionContext:dockContext.decisionContext}));closeButton.addEventListener('click',close);
  form.addEventListener('submit',event=>{event.preventDefault();submit(input.value);});
  stop.addEventListener('click',()=>activeController?.abort());
  input.addEventListener('input',()=>{if(input.value!==dockPrefill)dockPrefill='';resizeComposer();});
  input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();form.requestSubmit();}});
  root.querySelectorAll('[data-q-ai-mode]').forEach(button=>button.addEventListener('click',()=>applyContext({mode:button.dataset.qAiMode})));
  assetSelect.addEventListener('change',()=>{asset=assetSelect.value;});
  timeframeSelect.addEventListener('change',()=>{timeframe=timeframeSelect.value;});
  root.querySelector('[data-q-ai-new]').addEventListener('click',()=>{activeController?.abort();messages=[];persist(messages);mode='ask';asset='BTC';timeframe='15m';decisionContext=null;applyContext({mode,asset,timeframe,decisionContext:null});render();input.value='';dockPrefill='';resizeComposer();input.focus();});
  root.querySelector('[data-q-ai-expand]').addEventListener('click',event=>{const expanded=panel.classList.toggle('is-expanded');event.currentTarget.setAttribute('aria-pressed',String(expanded));event.currentTarget.textContent=expanded?'Compact':'Expand';resizeComposer();});
  root.querySelector('[data-q-ai-export]').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({schemaVersion:'qelly.chat.export/1.1.0',exportedAt:new Date().toISOString(),messages},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`qelly-chat-${new Date().toISOString().slice(0,10)}.json`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),500);toast?.('Qelly conversation exported',{tone:'success'});});
  root.querySelector('[data-q-ai-clear]').addEventListener('click',()=>{activeController?.abort();messages=[];persist(messages);render();input.focus();});
  datasetButton.addEventListener('click',()=>{const expanded=datasetButton.getAttribute('aria-expanded')!=='true';datasetButton.setAttribute('aria-expanded',String(expanded));datasetPanel.hidden=!expanded;});
  document.addEventListener('qelly:open-ai',event=>open(event.detail?.prompt||'',event.detail?.mode||'',event.detail?.expand===true,{asset:event.detail?.asset||asset,timeframe:event.detail?.timeframe||timeframe,decisionContext:event.detail?.decisionContext??null}));
  document.addEventListener('qelly:chat-context',event=>{dockContext=normalizeDockContext(event.detail||{});globalThis.__QELLY_CHAT_CONTEXT__=dockContext;renderDockContext();});
  document.addEventListener('qelly:chat-clearance',event=>{chartClearance=event.detail?.state==='chart';scheduleClearance();});
  window.addEventListener('keydown',event=>{if(document.querySelector('dialog[open]'))return;if((event.ctrlKey||event.metaKey)&&event.key==='/'){event.preventDefault();panel.hidden?open():close();}if(event.key==='Escape'&&!panel.hidden)close();});
  window.addEventListener('hashchange',syncLauncherRoute);
  renderSuggestions();applyContext({mode,asset,timeframe});render();
  loadCapability().catch(()=>{root.querySelector('[data-q-ai-status]').textContent=staticVisualPreview?'Static preview':'Dataset service reconnecting';root.querySelector('[data-q-ai-status-dot]').dataset.state='reference';});
}

export const __qellyChatTest=Object.freeze({currentRoute,safeDockText,normalizeDockContext,routeActionLabel,STORAGE_KEY,DECISION_DRAFT_KEY,MAX_MESSAGES,CHAT_MODES,CHAT_ASSETS,CHAT_TIMEFRAMES,CHAT_CALCULATORS,MODE_SUGGESTIONS,DECISION_HORIZONS,DECISION_RR,DECISION_SNAPSHOT_KEYS,truthLabel,safeUrl,conversationalReply,suggestionsFor,normalizeDecisionContext});
