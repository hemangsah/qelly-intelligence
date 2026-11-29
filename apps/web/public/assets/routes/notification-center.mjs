import {ensureRouteStylesheet} from '../route-stylesheet-readiness.mjs';
function ensureStyles(signal){return ensureRouteStylesheet(new URL('./notification-triage-v2.css?v=20260901-notify2',import.meta.url).href,{attribute:'data-qelly-notification-triage-v2-ready',value:'active',signal});}
const status=(value)=>String(value||'blocked').toUpperCase().replaceAll('-',' ');
const localTime=(value)=>value?String(value).slice(0,16):'';

export async function renderNotificationCenter(main,deps){
  const {api,escapeHtml,navigate,toast}=deps;
  const safe=(value)=>escapeHtml(String(value??''));
  const endpoint=(params='')=>`/api/v1/discovery/notification-triage${params?`?${params}`:''}`;
  let data;
  try{[data]=await Promise.all([api(endpoint()),ensureStyles(deps.signal)]);}catch(error){main.innerHTML=`<section class="q-nt-page"><div class="q-nt-error"><p class="q-eyebrow">Triage contract unavailable</p><h1>The notification review workspace could not be loaded.</h1><p>${safe(error.message)}</p><button data-nt-retry>Retry</button></div></section>`;main.querySelector('[data-nt-retry]')?.addEventListener('click',()=>renderNotificationCenter(main,deps));return;}

  const paint=(model)=>{
    data=model;const {type,severity,channel,sourceRoute,declaration,triage,receipt,readiness,coverage}=model;
    main.innerHTML=`<section class="q-nt-page q-v53-final-workspace" data-notification-experience="notification-triage-v2" data-triage-state="${safe(receipt.state)}" data-lane="${safe(triage.state)}">
      <section class="q-nt-hero"><div><p class="q-eyebrow">Qelly · Notifications</p><h1>Know what deserves a response.</h1><p>${safe(model.job)}</p><div class="q-nt-actions"><button type="button" data-nt-start>Triage a receipt</button><button type="button" data-nt-alerts>Design an alert rule</button></div></div><aside><span>Review workflow</span><strong>Delivered is not reviewed. Reviewed is not decided.</strong><p>Alert Rules defines when attention should open. Schedules defines when a digest is due. Notifications qualifies what arrived, how urgent it is, who owns it and where the human response belongs.</p></aside></section>
      <section class="q-nt-boundary"><span></span><div><strong>No connected inbox · receipt review remains available</strong><p>${safe(coverage.reason)}</p></div><button type="button" data-nt-alerts>Design an alert rule</button></section>
      <section class="q-nt-snapshot q-nt-summary-rail" role="list" aria-label="Notification triage summary"><article><span>Connected inbox</span><strong>${coverage.connectedInbox?'Yes':'No'}</strong><small>No fixture messages</small></article><article><span>Persisted items</span><strong>${coverage.persistedNotifications}</strong><small>No public read state</small></article><article><span>Response policy</span><strong>${severity.slaMinutes}m</strong><small>${safe(severity.lane)}</small></article><article><span>Readiness gates</span><strong>${readiness.readyGates} / ${readiness.totalGates}</strong><small>${safe(readiness.state)}</small></article></section>
      <section class="q-nt-inbox-boundary" aria-label="Inbox availability">
        <div class="q-nt-inbox-row"><span>Connected inbox</span><strong>${coverage.connectedInbox?'Yes':'No'}</strong><p>No public inbox is connected, so no message list is shown.</p></div>
        <div class="q-nt-inbox-row"><span>Persisted notifications</span><strong>${coverage.persistedNotifications}</strong><p>Nothing is saved to an account in this public triage workspace.</p></div>
        <div class="q-nt-inbox-row"><span>Unread notifications</span><strong>${coverage.unreadNotifications}</strong><p>No read state is inferred or mutated.</p></div>
        <div class="q-nt-inbox-row"><span>Verified delivery receipts</span><strong>${coverage.deliveryReceiptsVerified}</strong><p>Declared channel receipts are not treated as verified transmission.</p></div>
      </section>
      <section class="q-nt-workbench" data-nt-workbench><header><div><p class="q-eyebrow">Step 01 · qualify one delivery</p><h2>Turn an arrival into a review contract.</h2><p>Qelly checks declaration completeness, calculates elapsed time and policy state, groups duplicates, then issues a deterministic triage receipt. It never marks an item read or sends a message.</p></div><button type="button" data-nt-reset>Clear declaration</button></header><div class="q-nt-grid">
        <form data-nt-form>
          <section class="q-nt-group"><header><span>01</span><div><h3>Delivery identity</h3><p>Name the item, origin and declared transmission receipt.</p></div></header><div>
            <label><span>Notification ID</span><input name="notificationId" maxlength="100" value="${safe(declaration.notificationId)}" placeholder="notif-aapl-breakout-001"></label>
            <label><span>Notification type</span><select name="type">${model.types.map((item)=>`<option value="${safe(item.id)}" ${item.id===type.id?'selected':''}>${safe(item.label)}</option>`).join('')}</select></label>
            <label class="q-nt-wide"><span>Title</span><input name="title" maxlength="140" value="${safe(declaration.title)}" placeholder="AAPL breakout requires review"></label>
            <label><span>Originating workflow</span><select name="sourceRoute">${model.sourceRoutes.map((item)=>`<option value="${safe(item.id)}" ${item.id===sourceRoute.id?'selected':''}>${safe(item.label)}</option>`).join('')}</select></label>
            <label><span>Declared channel</span><select name="channel">${model.channels.map((item)=>`<option value="${safe(item.id)}" ${item.id===channel.id?'selected':''}>${safe(item.label)}</option>`).join('')}</select></label>
            <label class="q-nt-wide"><span>Delivery receipt</span><input name="deliveryReceipt" maxlength="140" value="${safe(declaration.deliveryReceipt)}" placeholder="inapp-receipt-20260901-001"><small>User-declared; Qelly does not verify provider transmission here.</small></label>
          </div></section>
          <section class="q-nt-group"><header><span>02</span><div><h3>Timing and noise</h3><p>Apply response policy and make repeated delivery visible.</p></div></header><div>
            <label><span>Severity</span><select name="severity">${model.severities.map((item)=>`<option value="${safe(item.id)}" ${item.id===severity.id?'selected':''}>${safe(item.label)} · ${item.slaMinutes}m</option>`).join('')}</select></label>
            <label><span>Delivered at · UTC</span><input type="datetime-local" name="createdAt" value="${safe(localTime(declaration.createdAt))}"></label>
            <label><span>Reviewed at · UTC</span><input type="datetime-local" name="reviewedAt" value="${safe(localTime(declaration.reviewedAt))}"></label>
            <label><span>Duplicate count</span><input type="number" min="0" max="999" name="duplicateCount" value="${declaration.duplicateCount}"></label>
            <label class="q-nt-wide"><span>Deduplication key</span><input name="dedupeKey" maxlength="140" value="${safe(declaration.dedupeKey)}" placeholder="AAPL:price:crosses-above:220"></label>
          </div></section>
          <section class="q-nt-group"><header><span>03</span><div><h3>Human response</h3><p>State what changed, who owns review and what acknowledgement means.</p></div></header><div>
            <label><span>Queue owner</span><input name="owner" maxlength="100" value="${safe(declaration.owner)}" placeholder="Research operations"></label>
            <label><span>Human reviewer</span><input name="reviewer" maxlength="100" value="${safe(declaration.reviewer)}" placeholder="Portfolio risk lead"></label>
            <label class="q-nt-wide"><span>What arrived?</span><textarea name="summary" rows="3" maxlength="500" placeholder="Describe the delivered evidence and why it changed.">${safe(declaration.summary)}</textarea></label>
            <label class="q-nt-wide"><span>Review question</span><textarea name="reviewQuestion" rows="3" maxlength="420" placeholder="What exact question must a human answer?">${safe(declaration.reviewQuestion)}</textarea></label>
            <label class="q-nt-wide"><span>Response plan</span><textarea name="responsePlan" rows="3" maxlength="420" placeholder="What should the reviewer inspect or update?">${safe(declaration.responsePlan)}</textarea></label>
            <label class="q-nt-wide"><span>Escalation condition</span><textarea name="escalationCondition" rows="3" maxlength="420" placeholder="When must this leave the normal queue?">${safe(declaration.escalationCondition)}</textarea></label>
            <label class="q-nt-wide"><span>Acknowledgement note</span><textarea name="acknowledgementNote" rows="3" maxlength="420" placeholder="Record what acknowledgement represents; this does not mutate read state.">${safe(declaration.acknowledgementNote)}</textarea></label>
          </div></section>
          <button class="q-nt-run" type="submit">Validate receipt and calculate triage</button>
        </form>
        <aside class="q-nt-receipt q-v53-final-inspector"><div class="q-nt-receipt-head"><div><span>Triage receipt</span><strong>${safe(declaration.title||'Incomplete notification')}</strong></div><b data-state="${safe(receipt.state)}">${status(receipt.state)}</b></div>
          <section class="q-nt-result" data-lane="${safe(triage.state)}"><span>Calculated queue state</span><strong>${status(triage.state)}</strong><p>${triage.state==='blocked'?'Complete every evidence and response gate before triage.':triage.overdue?'The declared review time exceeds policy. Escalate according to the response contract.':triage.duplicateCount>=3?'Review the duplicate cluster once and retain every receipt reference.':'The declared receipt is within policy and ready for the named reviewer.'}</p></section>
          <div class="q-nt-receipt-grid"><article><span>Triage ID</span><strong>${safe(receipt.triageId||'Pending')}</strong></article><article><span>Integrity</span><strong>${safe(receipt.fingerprint)}</strong></article><article><span>Elapsed</span><strong>${triage.ageMinutes==null?'Pending':`${triage.ageMinutes}m`}</strong></article><article><span>SLA</span><strong>${triage.slaMinutes}m</strong></article><article><span>Duplicates</span><strong>${triage.duplicateCount}</strong></article><article><span>Automatic action</span><strong>${triage.automaticActionTaken?'Yes':'None'}</strong></article></div>
          <section class="q-nt-trace"><h3>Review trace</h3><ol><li><span>Origin</span><strong>${safe(sourceRoute.label)}</strong></li><li><span>Channel claim</span><strong>${safe(channel.label)}</strong></li><li><span>Delivery proof</span><strong>${receipt.deliveryVerified?'Verified':'Declared only'}</strong></li><li><span>Priority lane</span><strong>${safe(severity.lane)}</strong></li><li><span>Read state</span><strong>${receipt.readStateMutated?'Changed':'Unchanged'}</strong></li></ol><p>Inbox state does not imply push, email or webhook delivery. Delivery evidence must be verified separately; external delivery is not inferred.</p></section>
        </aside>
      </div></section>
      <section class="q-nt-gates"><header><div><p class="q-eyebrow">Eight review gates</p><h2>A notification becomes useful only when its response is inspectable.</h2><p>Each gate answers a different review question; readiness is never inferred from a badge or source claim.</p></div><strong>${readiness.readyGates}/${readiness.totalGates}</strong></header><div>${model.gates.map((gate,index)=>`<article data-gate-state="${safe(gate.state)}"><span>${String(index+1).padStart(2,'0')}</span><div><small>${status(gate.state)}</small><h3>${safe(gate.label)}</h3><p>${safe(gate.purpose)}</p><b>${safe(gate.detail)}</b></div></article>`).join('')}</div></section>
      <section class="q-nt-anatomy"><div><p class="q-eyebrow">Priority anatomy</p><h2>Severity sets policy. Evidence sets confidence. Humans set the response.</h2><p>Qelly calculates one queue state from the declared severity, elapsed time and duplicate count. It does not infer urgency from market direction or auto-approve an action.</p></div><div class="q-nt-lanes">${model.severities.map((item)=>`<article><span>${safe(item.label)}</span><strong>${item.slaMinutes} minutes</strong><p>${safe(item.lane)}</p></article>`).join('')}</div><div class="q-nt-origin"><span>Selected origin</span><strong>${safe(sourceRoute.label)}</strong><p>${safe(sourceRoute.job)}</p><small>${safe(type.purpose)}</small></div></section>
      <section class="q-nt-protocol"><header><p class="q-eyebrow">Human review protocol</p><h2>Receive, prove, prioritize, deduplicate, acknowledge, escalate.</h2></header><ol>${model.protocol.map((item)=>`<li><span>${safe(item.step)}</span><div><strong>${safe(item.label)}</strong><p>${safe(item.job)}</p></div></li>`).join('')}</ol></section>
      <section class="q-nt-handoffs"><header><div><p class="q-eyebrow">Specialist handoffs</p><h2>Keep every adjacent feature in its own lane.</h2><p>Alert Rules defines the condition, Schedules defines timing, delivery evidence proves transmission, and Decision Intelligence records the human outcome.</p></div></header><div>${model.handoffs.map((item)=>`<button type="button" data-nt-route="${safe(item.route)}"><strong>${safe(item.label)}</strong><i>Open →</i><span>${safe(item.job)}</span></button>`).join('')}</div></section>
      <footer class="q-nt-footer"><strong>What this does not do</strong><span>No fixture inbox</span><span>Nothing saved to an account</span><span>No read-state mutation</span><span>No verified delivery</span><span>No automatic decision or execution</span></footer>
    </section>`;
    main.querySelector('[data-nt-start]')?.addEventListener('click',()=>main.querySelector('[data-nt-workbench]')?.scrollIntoView({behavior:'smooth',block:'start'}));
    main.querySelector('[data-nt-alerts]')?.addEventListener('click',()=>navigate('alert-center'));
    main.querySelector('[data-nt-reset]')?.addEventListener('click',()=>renderNotificationCenter(main,deps));
    main.querySelectorAll('[data-nt-route]').forEach((button)=>button.addEventListener('click',()=>navigate(button.dataset.ntRoute)));
    const form=main.querySelector('[data-nt-form]');
    form.addEventListener('submit',async(event)=>{event.preventDefault();const submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent='Validating triage…';const params=new URLSearchParams(new FormData(form));for(const name of ['createdAt','reviewedAt']){const value=params.get(name);if(value&&!/[zZ]|[+-]\d\d:\d\d$/.test(value))params.set(name,`${value}:00.000Z`);}try{const next=await api(endpoint(params.toString()));paint(next);toast?.(next.receipt.state==='ready'?`Triage receipt ready · ${status(next.triage.state)}`:'Review updated; blocked checks remain.');}catch(error){submit.disabled=false;submit.textContent='Validate receipt and calculate triage';toast?.(`Notification triage unavailable: ${error.message}`);}});
  };
  paint(data);
}

export async function render(main,deps){return renderNotificationCenter(main,deps);}
