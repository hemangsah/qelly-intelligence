export async function renderSecuritySetup(main,{pageHead}){
 main.innerHTML=`<section class="q-page q-governed-workspace-page q-account-assurance-page" data-capability-state="UNAVAILABLE" data-capability="mfa">
  ${pageHead('Account protection','Authenticator MFA','Authenticator verification and recovery codes are not available for your Qelly account.')}
  <section class="q-panel" data-provenance="canonical-capability-boundary">
   <div class="q-panel-head"><div><p class="q-eyebrow">Account protection</p><h2>Authenticator MFA is unavailable</h2><p>Use the sign-in methods shown on the sign-in page. This page cannot enable an authenticator or create recovery codes.</p></div><span class="q-status q-status--unavailable">UNAVAILABLE</span></div>
   <div class="q-panel-body q-stack">
    <div class="q-record-row"><span><strong>Sign-in options</strong><small>Use the methods currently offered on the Qelly sign-in page.</small></span><span class="q-status q-status--cached">AVAILABLE</span></div>
    <div class="q-record-row"><span><strong>Password recovery</strong><small>Request recovery from the sign-in page using your account email.</small></span><span class="q-status q-status--live">SUPPORTED</span></div>
    <div class="q-record-row"><span><strong>Authenticator setup</strong><small>You cannot add or confirm an authenticator here.</small></span><span class="q-status q-status--unavailable">UNAVAILABLE</span></div>
    <div class="q-record-row"><span><strong>Recovery codes</strong><small>You cannot create, use or replace recovery codes here.</small></span><span class="q-status q-status--unavailable">UNAVAILABLE</span></div>
    <div class="q-record-row"><span><strong>Trading and custody</strong><small>Signing in does not authorize trades, transfers or wallet actions.</small></span><span class="q-status q-status--cached">NONE</span></div>
    <div class="q-empty-state"><h3>No authenticator changes will be made</h3><p>Authenticator enrollment and recovery-code management remain unavailable.</p></div>
   </div>
  </section>
 </section>`;
}
