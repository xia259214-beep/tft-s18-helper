/* 云顶助手 · 一键刷新数据（事务版）
   用法：
     node tools/update-all.mjs                 # 依次刷新统计 / 榜单 / 天赋 / 哈希，再抽取+校验+生成 SW
     node tools/update-all.mjs --only=stats    # 只跑某个生成器（stats|leader|augments|hash）
   任一步失败都会恢复本次涉及的生成文件，并将失败原因写入 release.json。 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASE_FILE = path.join(ROOT, 'release.json');
const HISTORY_FILE = path.join(ROOT, 'tools', 'update-history.json');
const LOCK_FILE = path.join(ROOT, 'tools', '.update-all.lock');
const onlyArg = process.argv.find(a => a.startsWith('--only='));
const only = onlyArg ? onlyArg.split('=')[1].split(',').map(s => s.trim()).filter(Boolean) : null;

const generators = [
  { key: 'stats', name: '分服分段统计', file: 'tools/genstats.mjs' },
  { key: 'leader', name: '王者榜', file: 'tools/genleader.mjs' },
  { key: 'augments', name: '天赋', file: 'tools/genaugments.mjs' },
  { key: 'hash', name: '阵容哈希', file: 'tools/genhash.mjs' }
];
const outputs = [
  'stats.js', 'leaderboard.js', 'augments.js', 'hashlib.js',
  'tools/leader-history.json', 'js/data/stats.generated.js',
  'js/data/augments.generated.js', 'sw.js'
];
const run = {
  id: new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14) + '-' + process.pid,
  scope: only ? only.join(',') : 'all',
  status: 'running',
  startedAt: new Date().toISOString(),
  steps: []
};
let lockFd = null;
let backups = null;
let started = false;

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function writeJson(file, value) {
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(temp, file);
}
function publish(status, error) {
  const previous = readJson(RELEASE_FILE, {});
  const release = {
    ...previous,
    schemaVersion: 1,
    status,
    lastRun: { ...run, finishedAt: run.finishedAt || null }
  };
  if (error) release.lastError = { message: error.message, at: new Date().toISOString() };
  else if (status === 'ready') delete release.lastError;
  writeJson(RELEASE_FILE, release);
}
function saveHistory() {
  const history = readJson(HISTORY_FILE, []);
  const entry = { ...run, finishedAt: run.finishedAt };
  writeJson(HISTORY_FILE, [entry, ...(Array.isArray(history) ? history : [])].slice(0, 20));
}
function acquireLock() {
  try {
    lockFd = fs.openSync(LOCK_FILE, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const old = readJson(LOCK_FILE, null);
    let running = true;
    if (old && Number.isInteger(old.pid)) {
      try { process.kill(old.pid, 0); }
      catch (probeError) { running = probeError.code === 'EPERM'; }
    } else running = false;
    if (running) throw new Error(`另一个更新进程正在运行${old?.pid ? '（PID ' + old.pid + '）' : ''}，本次未启动。`);
    fs.rmSync(LOCK_FILE, { force: true });
    lockFd = fs.openSync(LOCK_FILE, 'wx');
  }
  fs.writeFileSync(lockFd, JSON.stringify({ pid: process.pid, startedAt: run.startedAt }));
}
function snapshot() {
  backups = new Map(outputs.map(rel => {
    const file = path.join(ROOT, rel);
    return [rel, fs.existsSync(file) ? fs.readFileSync(file) : null];
  }));
}
function rollback() {
  const failed = [];
  for (const [rel, content] of backups) {
    try {
      const file = path.join(ROOT, rel);
      if (content === null) fs.rmSync(file, { force: true });
      else fs.writeFileSync(file, content);
    } catch (error) { failed.push(rel + ': ' + error.message); }
  }
  run.rolledBack = failed.length === 0;
  return failed;
}
function execute(key, name, file, args = []) {
  const step = { key, name, status: 'running', startedAt: new Date().toISOString() };
  run.steps.push(step);
  publish('running');
  console.log(`\n▶ ${name} …`);
  const result = spawnSync(process.execPath, [file, ...args], { cwd: ROOT, stdio: 'inherit' });
  step.finishedAt = new Date().toISOString();
  step.durationMs = new Date(step.finishedAt) - new Date(step.startedAt);
  if (result.error || result.status !== 0) {
    step.status = 'failed';
    step.exitCode = result.status;
    const error = result.error || new Error(`${name}失败（退出码 ${result.status ?? '未知'}）`);
    error.stepName = name;
    throw error;
  }
  step.status = 'success';
  console.log(`✓ ${name} 完成（${(step.durationMs / 1000).toFixed(1)}s）`);
}

try {
  acquireLock();
  snapshot();
  started = true;
  publish('running');
  for (const generator of generators) {
    if (only && !only.includes(generator.key)) continue;
    execute(generator.key, generator.name, generator.file);
  }
  if (only && !generators.some(g => only.includes(g.key))) {
    throw new Error('未知 --only 目标，可用：stats、leader、augments、hash');
  }
  if (!only) {
    execute('extract', '抽取统一数据', 'tools/extract-comps.mjs', ['--modules-only']);
    execute('validate', '数据校验', 'tools/validate-data.mjs', ['--strict']);
    execute('assets', '生成离线清单与发布状态', 'tools/build-assets.mjs');
  }
  run.status = 'success';
  run.finishedAt = new Date().toISOString();
  publish('ready');
  saveHistory();
  console.log(`\n全部完成，共 ${run.steps.length} 步。`);
} catch (error) {
  run.status = 'failed';
  run.finishedAt = new Date().toISOString();
  run.error = error.message;
  let rollbackErrors = [];
  if (backups) rollbackErrors = rollback();
  if (rollbackErrors.length) run.error += '；回滚异常：' + rollbackErrors.join('；');
  if (started) {
    publish('degraded', error);
    saveHistory();
  }
  console.error(`\n✗ 更新失败：${error.message}`);
  if (started) console.error(run.rolledBack ? '已恢复更新前文件；release.json 保留了本次失败记录。' : '未能完成自动回滚，请检查上述错误。');
  else console.error('更新未启动，现有文件未改动。');
  process.exitCode = 1;
} finally {
  if (lockFd !== null) {
    fs.closeSync(lockFd);
    fs.rmSync(LOCK_FILE, { force: true });
  }
}
