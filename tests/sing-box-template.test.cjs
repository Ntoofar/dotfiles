const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {parse, inspect} = require('./fixtures/jsonc.cjs');
const root = process.argv[2] || path.resolve(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'dot_config/private_sing-box/private_config.json.tmpl'), 'utf8');
const iosTemplate = fs.readFileSync(path.join(root, 'dot_config/private_sing-box/private_config.ios.json.tmpl'), 'utf8');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sing-box-template-'));
try {
  const config = path.join(dir, 'chezmoi.toml');
  fs.writeFileSync(config, '[bitwarden]\ncommand = ' + JSON.stringify(path.join(root, 'tests/fixtures/bw-mock.cjs')) + '\n', {mode:0o600});
  function run(testCase = '', input = template) {
    return spawnSync(process.env.CHEZMOI_BIN || path.join(os.homedir(), '.local/bin/chezmoi'),
      ['--config', config, '--source', dir, '--cache', path.join(dir, 'cache'),
        '--persistent-state', path.join(dir, 'state.boltdb'), 'execute-template'], {input, encoding:'utf8', timeout:15000,
        env:{...process.env, MOCK_BW_CASE:testCase}, maxBuffer:1024*1024});
  }
  const result = run();
  assert.equal(result.status, 0, 'mock template render failed: ' + result.stderr);
  const rendered = parse(result.stdout);
  assert.equal(rendered.outbounds.find(x => x.tag === 'R6-5|US').password, 'mock-yiyonex-password');
  for (const failure of ['missing', 'empty', 'invalid', 'duplicate', 'no-fields', 'wrong', 'deleted']) {
    const failed = run('yiyonex-' + failure);
    assert.notEqual(failed.status, 0, 'reject invalid Yiyonex credentials: ' + failure);
    assert.equal(failed.stdout, '', 'fail before outputting credentials');
    assert.match(failed.stderr, /(?:Yiyonex|proxy:yiyonex)/);
  }
  const escapedYiyonex = run('yiyonex-escape');
  assert.equal(escapedYiyonex.status, 0);
  assert.equal(parse(escapedYiyonex.stdout).outbounds.find(x => x.tag === 'R6-5|US').password, 'pass"\\word\n');
  const baselineText = fs.readFileSync(path.join(root, 'tests/fixtures/sing-box-v1.14.0.mock.jsonc'), 'utf8')
    .replaceAll('__MOCK_HOME__', os.homedir());
  assert.deepEqual(inspect(result.stdout).comments, inspect(baselineText).comments, 'preserve every original comment in order');
  assert.equal(result.stdout, baselineText, 'preserve JSONC formatting; replace credential values only');
  const sourceDir = path.join(dir, 'source');
  const destination = path.join(dir, 'home');
  fs.mkdirSync(path.join(sourceDir, 'dot_config/private_sing-box'), {recursive:true});
  fs.mkdirSync(destination);
  // Bootstrap creates ~/.config; sing-box itself must not exist before apply.
  fs.mkdirSync(path.join(destination, '.config'));
  assert.equal(fs.existsSync(path.join(destination, '.config/sing-box')), false);
  fs.writeFileSync(path.join(sourceDir, 'dot_config/private_sing-box/private_config.json.tmpl'), template);
  fs.writeFileSync(path.join(sourceDir, 'dot_config/private_sing-box/private_config.ios.json.tmpl'), iosTemplate);
  const applied = spawnSync(process.env.CHEZMOI_BIN || path.join(os.homedir(), '.local/bin/chezmoi'),
    ['--config', config, '--source', sourceDir, '--destination', destination,
      '--cache', path.join(dir, 'cache'), '--persistent-state', path.join(dir, 'state.boltdb'), 'apply', path.join(destination, '.config/sing-box')],
    {encoding:'utf8', timeout:15000, env:{...process.env, MOCK_BW_CASE:''}});
  assert.equal(applied.status, 0, 'mock apply failed: ' + applied.stderr);
  const nativeConfig = path.join(destination, '.config/sing-box/config.json');
  const nativeIosConfig = path.join(destination, '.config/sing-box/config.ios.json');
  assert.equal(fs.statSync(nativeConfig).mode & 0o777, 0o600);
  assert.equal(fs.statSync(nativeIosConfig).mode & 0o777, 0o600);
  assert.equal(fs.statSync(path.join(destination, '.config/sing-box')).mode & 0o777, 0o700);
  assert.deepEqual(parse(fs.readFileSync(nativeConfig, 'utf8')), rendered);
  const baseline = parse(baselineText);
  assert.deepEqual(rendered, baseline, 'preserve the v1.14.0 profile with mock vault values');
  assert.equal(rendered.log.output, '/var/log/sing-box.log');
  const tun = rendered.inbounds.find(x => x.type === 'tun');
  assert.equal(tun.auto_route, true, 'auto_redirect requires auto_route');
  assert.equal(tun.auto_redirect, true, 'enable Linux TUN auto redirect');
  const vlessOutbounds = rendered.outbounds.filter(x => x.type === 'vless');
  assert.equal(vlessOutbounds.length, 8);
  assert.equal(vlessOutbounds.filter(x => !x.detour).length, 4);
  assert.equal(vlessOutbounds.filter(x => x.detour === 'auto-all').length, 4);
  for (const x of vlessOutbounds) {
    assert.equal(x.uuid, '00000000-0000-4000-8000-000000000001');
    assert.equal(x.server, 'example.invalid');
    assert.equal(x.server_port, 39528);
  }
  const hy2Outbounds = rendered.outbounds.filter(x => x.type === 'hysteria2');
  assert.equal(hy2Outbounds.length, 8);
  assert.equal(hy2Outbounds.filter(x => !x.detour).length, 4);
  assert.equal(hy2Outbounds.filter(x => x.detour === 'auto-all').length, 4);
  for (const x of hy2Outbounds) {
    assert.equal(x.password, '00000000-0000-4000-8000-000000000001');
    assert.equal(x.server, 'example.invalid');
    assert.equal(x.server_port, 59528);
    assert.equal(x.tls.enabled, true);
    assert.equal(x.tls.server_name, 'www.bing.com');
    assert.equal(x.tls.insecure, true);
    assert.equal(x.multiplex, undefined);
    assert.equal(x.tls.utls, undefined);
  }
  const desktopSelector = rendered.outbounds.find(x => x.tag === 'res-select');
  for (const x of hy2Outbounds) {
    assert.ok(desktopSelector.outbounds.includes(x.tag), 'selector missing ' + x.tag);
  }
  const geoipCn = rendered.route.rule_set.find(x => x.tag === 'geoip-cn');
  assert.equal(geoipCn.initial_path, path.join(os.homedir(), '.config/sing-box/rule-set/geoip-cn.srs'));
  for (const testCase of ['missing', 'duplicate']) assert.notEqual(run(testCase).status, 0);
  const escaped = parse(run('escape').stdout);
  assert.equal(escaped.outbounds.find(x => x.type === 'vless').server, 'a"b\\c');
  assert.equal(escaped.outbounds.find(x => x.type === 'hysteria2').server, 'a"b\\c');
  // Engine check may initialize logs/state. Keep those paths temporary instead
  // of writing privileged runtime paths from the production-equivalent profile.
  const checkConfigPath = path.join(dir, 'check.json');
  const ruleSetPrefix = JSON.stringify(path.join(os.homedir(), '.config/sing-box/rule-set') + '/').slice(1, -1);
  const localRuleSetPrefix = JSON.stringify(path.join(root, 'dot_config/private_sing-box/private_rule-set') + '/').slice(1, -1);
  // Keep comments/trailing commas in native validation too; isolate runtime paths.
  const checkText = result.stdout
    .replace(JSON.stringify(rendered.log.output), JSON.stringify(path.join(dir, 'check.log')))
    .replace(JSON.stringify(rendered.experimental.cache_file.path), JSON.stringify(path.join(dir, 'cache.db')))
    .replace(JSON.stringify(rendered.experimental.clash_api.external_ui), JSON.stringify(path.join(dir, 'dashboard')))
    .replaceAll(ruleSetPrefix, localRuleSetPrefix);
  fs.writeFileSync(checkConfigPath, checkText, {mode:0o600});
  const singBoxBin = process.env.SING_BOX_BIN || '/opt/manual/sing-box/sing-box';
  const checked = spawnSync(singBoxBin, ['check', '-c', checkConfigPath], {encoding:'utf8', timeout:15000});
  assert.equal(checked.status, 0, 'native sing-box validation failed (output suppressed)');
  // Validate iOS client template as well.
  const iosResult = run('', iosTemplate);
  assert.equal(iosResult.status, 0, 'mock iOS template render failed: ' + iosResult.stderr);
  const iosRendered = parse(iosResult.stdout);
  assert.deepEqual(parse(fs.readFileSync(nativeIosConfig, 'utf8')), iosRendered);
  const iosVless = iosRendered.outbounds.filter(x => x.type === 'vless');
  assert.equal(iosVless.length, 4);
  assert.equal(iosVless.filter(x => !x.detour).length, 2);
  assert.equal(iosVless.filter(x => x.detour === 'auto-us').length, 2);
  for (const x of iosVless) {
    assert.equal(x.server_port, 39528);
  }
  const iosHy2 = iosRendered.outbounds.filter(x => x.type === 'hysteria2');
  assert.equal(iosHy2.length, 4);
  assert.equal(iosHy2.filter(x => !x.detour).length, 2);
  assert.equal(iosHy2.filter(x => x.detour === 'auto-us').length, 2);
  for (const x of iosHy2) {
    assert.equal(x.password, '00000000-0000-4000-8000-000000000001');
    assert.equal(x.server, 'example.invalid');
    assert.equal(x.server_port, 59528);
    assert.equal(x.tls.enabled, true);
    assert.equal(x.tls.server_name, 'www.bing.com');
    assert.equal(x.tls.insecure, true);
    assert.equal(x.multiplex, undefined);
    assert.equal(x.tls.utls, undefined);
  }
  const iosSelector = iosRendered.outbounds.find(x => x.tag === 'res-select');
  for (const x of iosHy2) {
    assert.ok(iosSelector.outbounds.includes(x.tag), 'iOS selector missing ' + x.tag);
  }
  const iosCheckPath = path.join(dir, 'check-ios.json');
  fs.writeFileSync(iosCheckPath, iosResult.stdout, {mode:0o600});
  const iosChecked = spawnSync(singBoxBin, ['check', '-c', iosCheckPath], {encoding:'utf8', timeout:15000});
  assert.equal(iosChecked.status, 0, 'native iOS sing-box validation failed (output suppressed)');
  console.log('Native Bitwarden template and sing-box validation passed (mock values only).');
} finally { fs.rmSync(dir, {recursive:true, force:true}); }
