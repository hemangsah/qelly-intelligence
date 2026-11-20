export async function renderAccountRecovery(main,{pageHead}){
 main.innerHTML=`<section class="q-page q-boundary-page q-account-assurance-page" data-capability-state="UNAVAILABLE" data-capability="mfa-recovery">
  ${pageHead('Account protection','Account Recovery Controls','Password recovery is available through your account email. Authenticator recovery codes are unavailable.')}
  <div class="q-two-column">
   <section class="q-boundary-surface">
    <div class="q-boundary-head"><div><h2>Supported recovery path</h2><p>If you have forgotten your password, use password recovery from the sign-in page. You will need access to your account email.</p></div><span class="q-status q-status--live">AVAILABLE</span></div>
    <div class="q-boundary-body q-stack">
     <div class="q-record-row"><span><strong>Email recovery request</strong><small>Use the email address associated with your Qelly account.</small></span><span class="q-status q-status--live">SUPPORTED</span></div>
     <div class="q-record-row"><span><strong>Password reset</strong><small>Follow a valid recovery link to choose a new password.</small></span><span class="q-status q-status--live">SUPPORTED</span></div>
     <div class="q-record-row"><span><strong>Session revocation after reset</strong><small>Completed password recovery includes account-session revocation.</small></span><span class="q-status q-status--cached">INCLUDED</span></div>
    </div>
   </section>
   <section class="q-boundary-surface" data-provenance="canonical-capability-boundary">
    <div class="q-boundary-head"><div><h2>MFA recovery codes</h2><p>This page cannot accept, replace or display authenticator recovery codes.</p></div><span class="q-status q-status--unavailable">UNAVAILABLE</span></div>
    <div class="q-boundary-body q-stack">
     <div class="q-record-row"><span><strong>Use a recovery code</strong><small>Recovery-code verification is unavailable.</small></span><span class="q-status q-status--unavailable">UNAVAILABLE</span></div>
     <div class="q-record-row"><span><strong>Replace recovery codes</strong><small>Creating a new set of recovery codes is unavailable.</small></span><span class="q-status q-status--unavailable">UNAVAILABLE</span></div>
     <div class="q-boundary-empty"><h3>No recovery-code changes will be made</h3><p>Use the supported password-recovery path if you need to reset your password.</p></div>
    </div>
   </section>
  </div>
 </section>`;
}
