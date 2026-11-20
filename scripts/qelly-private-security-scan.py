"""Pinned, cloud-only scan collector. No network platform login or suppression."""
import collections, hashlib, json, os, pathlib, subprocess, sys
import yaml

BASELINE = '2f43f258e425dc18135332429f3f5bcff3af6bf2'
RULE_COMMIT = 'a5ad1714f00c9f7fde980cab0ea1d6dc6d414fd2'
ENGINE = '1.186.0'
ROOT = pathlib.Path.cwd().resolve()
OUT = ROOT / 'preview/private-security-qualification'
OUT.mkdir(parents=True, exist_ok=True)
def sha(data): return hashlib.sha256(data).hexdigest()
def git(root, *args): return subprocess.check_output(['git', *args], cwd=root, text=True).strip()
assert git(ROOT / '.security-baseline', 'rev-parse', 'HEAD') == BASELINE
assert git(ROOT / '.semgrep-rule-snapshot', 'rev-parse', 'HEAD') == RULE_COMMIT
SOURCE = os.environ.get('QELLY_SECURITY_SOURCE_SHA') or os.environ['GITHUB_SHA']
assert git(ROOT, 'rev-parse', 'HEAD') == SOURCE
assert os.environ.get('SEMGREP_SEND_METRICS') == 'off'
assert not os.environ.get('SEMGREP_APP_TOKEN')
rules, bindings, supplemental = [], [], []
rule_root = ROOT / '.semgrep-rule-snapshot'
for family in ['javascript', 'typescript', 'yaml/github-actions/security']:
    for p in sorted((rule_root / family).rglob('*')):
        if not p.is_file() or p.suffix not in ['.yaml', '.yml']: continue
        rel = p.relative_to(rule_root).as_posix()
        if '/security/' not in rel: continue
        if p.suffix == '.yml':
            extra_config = yaml.safe_load(p.read_text())
            if isinstance(extra_config, dict) and isinstance(extra_config.get('rules'), list):
                supplemental.append((rel, p))
            continue
        data = yaml.safe_load(p.read_text())
        if not isinstance(data, dict) or not isinstance(data.get('rules'), list): continue
        bindings.append({'path': rel, 'sha256': sha(p.read_bytes())})
        for rule in data['rules']:
            original = rule['id']
            rule['id'] = rel.removesuffix('.yaml').replace('/', '.') + '.' + original
            rule.setdefault('metadata', {})['qelly_original_rule_id'] = original
            rules.append(rule)
assert len(rules) == 195 and len({r['id'] for r in rules}) == 195
bundle = json.dumps({'rules': rules}).encode()
assert sha(bundle) == 'b99237534b4fc7cb85706c750966d3b8ac4c914b9e2df182a32b48c5e2a1706b'
expected_extra = {
 'typescript/aws-cdk/security/audit/awscdk-bucket-encryption.yml': '54f1567b1ab5c24b25c2e8eb238e7703de72a16c',
 'typescript/aws-cdk/security/audit/awscdk-bucket-enforcessl.yml': '0204da3c9af87f515a2b0ccda15d421b855d16c0',
 'typescript/aws-cdk/security/audit/awscdk-sqs-unencryptedqueue.yml': 'fd336478c4da071fd45ed50bedb7ceefcae4912f',
 'typescript/aws-cdk/security/awscdk-bucket-grantpublicaccessmethod.yml': '56867655700723384d281ac1458d8bb45bb610d3',
 'typescript/aws-cdk/security/awscdk-codebuild-project-public.yml': '61b50c383d51ea220b0ee1e27ff672e051d6dd7e',
 'yaml/github-actions/security/audit/third-party-action-not-pinned-to-commit-sha.yml': '1abb49ed0c8711ac7546a1902635b6e46fb2b983'
}
assert {rel for rel, _ in supplemental} == set(expected_extra)
for rel, p in supplemental:
    assert git(rule_root, 'hash-object', rel) == expected_extra[rel]
    data = yaml.safe_load(p.read_text())
    assert isinstance(data, dict) and len(data['rules']) == 1
    bindings.append({'path': rel, 'sha256': sha(p.read_bytes())})
    for rule in data['rules']:
        original = rule['id']
        rule['id'] = rel.removesuffix('.yml').replace('/', '.') + '.' + original
        rule.setdefault('metadata', {})['qelly_original_rule_id'] = original
        rules.append(rule)
assert len(rules) == 201 and len({r['id'] for r in rules}) == 201
bundle = json.dumps({'rules': rules}).encode()
assert sha(bundle) == '375ae28e447cfee33240430a0caeaafd95a7495baf3f6736b32584b7dd2dccb3'
print('QELLY_SECURITY_RULE_INVENTORY ' + json.dumps({'ruleCount': 201, 'ruleBundleSha256': sha(bundle), 'previous195RulesUnchanged': True, 'supplementalGitBlobs': expected_extra}), flush=True)
config = OUT / 'rules.json'
config.write_bytes(bundle)
(OUT / 'rule-bindings.json').write_text(json.dumps({'engine': ENGINE, 'ruleCommit': RULE_COMMIT, 'ruleCount': len(rules), 'ruleBundleSha256': sha(bundle), 'files': bindings, 'omittedYmlRules': 0, 'supplementalGitBlobs': expected_extra}))
command = ['semgrep', 'scan', '--oss-only', '--metrics=off', '--disable-version-check', '--strict', '--error', '--jobs=2', '--timeout=60', '--max-target-bytes=0', '--no-git-ignore', '--config', str(config)]
rule_ids = {rule['id'] for rule in rules}
def canonical_rule_id(raw):
    matches = [rule for rule in rule_ids if raw == rule or raw.endswith('.' + rule)]
    assert len(matches) == 1, 'Scanner rule ID is outside the immutable inventory'
    return matches[0]
if os.environ.get('QELLY_SECURITY_FAST_NEW_FILES') == 'true':
    paths = ['scripts/qelly-private-security-comparator.mjs', 'scripts/qelly-private-security-qualification.mjs', 'scripts/qelly-private-security-review-bundle.mjs', 'tests/qelly-private-security-comparator.test.mjs', '.github/workflows/uiux-production-baseline.yml', 'scripts/qelly-feature-drawer-state-e2e.mjs']
    output = OUT / 'new-file-triage.json'
    subprocess.run(command + ['--json-output', str(output)] + paths, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    report = json.loads(output.read_text())
    for r in report.get('results', []):
        print('QELLY_SECURITY_NEW_FILE_ALERT ' + json.dumps({'rule': canonical_rule_id(r['check_id']), 'path': r['path'], 'line': r['start']['line'], 'severity': r['extra']['severity'], 'message': r['extra']['message']}), flush=True)
    print('QELLY_SECURITY_NEW_FILE_TRIAGE ' + json.dumps({'files': len(report.get('paths', {}).get('scanned', [])), 'alerts': len(report.get('results', [])), 'errors': len(report.get('errors', [])), 'notFullSecurityAcceptance': True}), flush=True)
    sys.exit(0)
scope = ['apps', 'functions', 'src', 'scripts', 'packages', 'supabase', 'tests', '.github']
arms = {}
for arm, root in [('baseline', ROOT / '.security-baseline'), ('candidate', ROOT)]:
    output = OUT / (arm + '-raw.json')
    with (OUT / (arm + '-console.log')).open('w') as log:
        run = subprocess.run(command + ['--json-output', str(output)] + scope, cwd=root, stdout=log, stderr=subprocess.STDOUT)
    assert run.returncode in [0, 1, 3], 'Unexpected scanner exit'
    report = json.loads(output.read_text())
    findings, errors = [], []
    for r in report.get('results', []):
        file = (root / r['path']).resolve()
        assert root in file.parents
        data = file.read_bytes()
        a, b = r['start']['offset'], r['end']['offset']
        assert 0 <= a <= b <= len(data)
        rule_id = canonical_rule_id(r['check_id'])
        key = sha(json.dumps([rule_id, r['path'], sha(data[a:b])], sort_keys=True).encode())
        findings.append({'key': key, 'rule': rule_id, 'path': r['path'], 'line': r['start']['line'], 'severity': r['extra']['severity'], 'message': r['extra']['message']})
    for e in report.get('errors', []):
        path = e.get('path', '')
        file = (root / path).resolve()
        assert root in file.parents and file.is_file(), 'Unbound scanner error'
        spans = e.get('spans') or []
        line = spans[0].get('start', {}).get('line', 1) if spans else 1
        lines = file.read_text().splitlines()
        source = lines[line - 1].strip() if line <= len(lines) else e.get('message', '')
        kind = e.get('type')
        kind = kind[0] if isinstance(kind, list) else kind
        key = sha(json.dumps([kind, path, source], sort_keys=True).encode())
        errors.append({'key': key, 'path': path, 'type': kind, 'code': e.get('code'), 'sourceFileSha256': sha(file.read_bytes())})
    arms[arm] = {'source': git(root, 'rev-parse', 'HEAD'), 'exitCode': run.returncode, 'scannedPaths': report.get('paths', {}).get('scanned', []), 'findings': findings, 'errors': errors, 'resultSha256': sha(output.read_bytes()), 'ruleBundleSha256': sha(bundle)}
    (OUT / (arm + '-normalized.json')).write_text(json.dumps(arms[arm]))
    print('QELLY_SECURITY_ARM ' + json.dumps({'arm': arm, 'source': arms[arm]['source'], 'files': len(arms[arm]['scannedPaths']), 'alerts': len(findings), 'scanGaps': len(errors), 'rawSha256': arms[arm]['resultSha256']}), flush=True)

# Real-engine negative controls run outside both source trees and never ship.
negative_root = pathlib.Path(os.environ['RUNNER_TEMP']) / 'qelly-security-negative-controls'
negative_root.mkdir(exist_ok=False)
(negative_root / 'new-alert.js').write_text('function renderUntrusted(value) { document.querySelector("#target").innerHTML = value; }\n')
(negative_root / 'new-parser-gap.js').write_text('function broken( { @@@\n')
negative_output = OUT / 'negative-controls-raw.json'
negative = subprocess.run(command + ['--json-output', str(negative_output), str(negative_root)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
nr = json.loads(negative_output.read_text())
assert negative.returncode in [1, 3]
assert any('new-alert.js' in r['path'] for r in nr.get('results', [])), 'Real engine failed to detect injected DOM sink'
assert any('new-parser-gap.js' in e.get('path', '') for e in nr.get('errors', [])), 'Real engine failed to retain injected parser gap'
negative_receipt = {'newAlertDetected': True, 'newScanGapDetected': True, 'sourceTreesModified': False, 'findings': len(nr['results']), 'scanGaps': len(nr['errors']), 'resultSha256': sha(negative_output.read_bytes())}
(OUT / 'negative-controls.json').write_text(json.dumps(negative_receipt))
print('QELLY_SECURITY_REAL_NEGATIVES ' + json.dumps(negative_receipt), flush=True)
