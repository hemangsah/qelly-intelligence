import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
const handoff=await readFile('.github/workflows/release-evidence-handoff.yml','utf8');
const browser=await readFile('.github/workflows/browser-e2e.yml','utf8');
test('handoff reuses the complete, already validated Browser E2E evidence corpus',()=>{
 assert.match(handoff,/qelly-complete-all-screens-\$sha\.zip/);
 assert.match(handoff,/ui-evidence-run-\$BROWSER_RUN_ID-attempt-\$BROWSER_RUN_ATTEMPT-\$\{sha:0:12\}-\$group/);
 assert.match(handoff,/actions\/runs\/\$BROWSER_RUN_ID\/attempts\/\$BROWSER_RUN_ATTEMPT\/jobs/);
 for(const job of ['capture-and-package','Verify published browser evidence in cloud','publish-independent-receipts'])assert.ok(handoff.includes(job),job);
 assert.match(handoff,/\.size > 1000000 and \.size < 2000000000/);
 assert.match(handoff,/independentReceiptCount:15/);
 assert.match(handoff,/storage:"private-release-assets"/);
 assert.match(handoff,/completeArchiveId:\$archiveId/);
 assert.match(handoff,/completeArchiveDigest:\$archiveDigest/);
 assert.match(handoff,/independentReceiptDigest:\$independentReceiptDigest/);
 assert.match(handoff,/noDuplicateScreenshotCapture:true/);
 assert.doesNotMatch(handoff,/actions\/runs\/\$BROWSER_RUN_ID\/artifacts|actions\/upload-artifact/);
 assert.doesNotMatch(handoff,/npm run browser:all|npm run a11y|playwright install|npm ci/);
});
test('source Browser E2E still enforces full route-derived, accessibility and archive contracts',()=>{
 assert.match(browser,/expectedRenders=expectedRoutes\*4/);
 assert.match(browser,/pngs\.length===expectedRenders/);
 assert.match(browser,/manifest\.routeCount===expectedRoutes/);
 assert.match(browser,/manifest\.status==='passed'/);
 assert.match(browser,/accessibility\.status==='passed'/);
 assert.match(browser,/archives\.length===1&&archives\[0\]===exactArchive&&archiveSize>0/);
});
