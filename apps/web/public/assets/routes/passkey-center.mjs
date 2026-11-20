export async function renderPasskeyCenter(main,{pageHead,navigate}){
  main.innerHTML=`<section class="q-page q-governed-workspace-page q-account-assurance-page">
    ${pageHead('Account protection','Passkey Center','Passkey sign-in and management are not available in Qelly.')}
    <section class="q-panel">
      <div class="q-panel-head"><div><p class="q-eyebrow">Account protection</p><h2>Passkeys are unavailable</h2><p>Use the sign-in methods currently offered on the Qelly sign-in page.</p></div><span class="q-status q-status--unavailable">Unavailable</span></div>
      <div class="q-panel-body q-stack">
        <div class="q-empty-state"><h3>No passkey changes will be made</h3><p>This page cannot create, use, list or remove a passkey. Your device supporting passkeys does not enable passkey sign-in for Qelly.</p></div>
        <div class="q-actions"><button class="q-button q-button--primary" type="button" data-account>Return to account</button><button class="q-button q-button--ghost" type="button" data-market>Return to markets</button></div>
      </div>
    </section>
  </section>`;
  main.querySelector('[data-account]')?.addEventListener('click',()=>navigate('account-session'));
  main.querySelector('[data-market]')?.addEventListener('click',()=>navigate('market'));
}
