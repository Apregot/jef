'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {progress} = require('./model.js')
const plan = require('./plan.json')

test('Без доступа к GitHub нельзя выдать исходный план за актуальную карту', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jef-board-'))
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}))
  const dir = path.join(temp, 'board')
  const result = spawnSync(process.execPath, [path.join(__dirname, 'build.cjs'), dir, '--github'], {
    env: {...process.env, PATH: temp}, encoding: 'utf8'
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /GitHub/)
  assert.equal(fs.existsSync(dir), false)
})

// Use non-consecutive GitHub numbers so neither ordering nor a title can match a task.
function example() {
  const bindings = {milestones: {M1: 4}, issues: {E06: 71, E07: 37, E17: 83}, acceptance: {}}
  const tasks = [
    {id:'E06', lane:'M1', needs:[]},
    {id:'E07', lane:'M1', needs:['E06']},
    {id:'E17', lane:'M1', needs:['E07']},
    {id:'W01', lane:'M2', needs:[]}
  ].map(t => ({...t, title:t.id, scope:'scope', result:'result', check:'check'}))
  const base = {tasks, tracks:[], milestones: plan.milestones.slice(0,2)}
  const done = (number, minute) => ({
    number, milestone:{number:4}, state:'closed', state_reason:'completed',
    closed_at:`2026-12-31T12:0${minute}:00Z`, labels:[], title:'Private text', body:'Private body'
  })
  const issues = [done(37, 2), done(83, 3), done(71, 1)]
  const milestone = {number:4, state:'open', closed_at:null}
  const load = () => {
    const {snapshot} = require('./github.cjs')
    const {applySnapshot} = require('./model.js')
    const p = structuredClone(base)
    p.github = snapshot(base, bindings, issues, [milestone])
    assert.doesNotMatch(JSON.stringify(p.github), /Private/)
    applySnapshot(p)
    return {p, state:progress(p)}
  }
  return {bindings, issues, milestone, load}
}

test('Открытая задача сохраняет этап на паузе, закрытие без выполнения блокирует зависимость', () => {
  const {issues, load} = example()
  Object.assign(issues[2], {state:'open',state_reason:null,closed_at:null,labels:[{name:'status:review'},{name:'status:paused'}]})
  const e06 = load().p.tasks[0]
  assert.equal(e06.status,'review')
  assert.ok(e06.pause)
  Object.assign(issues[2], {state:'closed',state_reason:'not_planned',closed_at:'2026-12-31T12:04:00Z'})
  const {p,state} = load()
  assert.equal(p.tasks[0].status,'skipped')
  assert.deepEqual(state.missing('E07'),['E06'])
  assert.equal(state.canAccept('M1'),false)
})

test('После возврата E06 проверки E07 и E17 остаются нужны до повторного подтверждения по порядку', () => {
  const {issues,load} = example()
  Object.assign(issues[2], {state:'open',state_reason:'reopened',closed_at:null})
  const {p,state} = load()
  assert.equal(p.tasks[0].status,'doing')
  assert.equal(p.tasks[1].status,'done')
  assert.equal(p.tasks[1].recheck,'E06')
  assert.ok(p.tasks[2].recheck)
  assert.equal(state.canAccept('M1'),false)
  Object.assign(issues[2], {state:'closed',state_reason:'completed',closed_at:'2026-12-31T12:04:00Z'})
  assert.equal(load().state.approved('E07'),false)
  issues[0].closed_at='2026-12-31T12:05:00Z'
  assert.equal(load().state.approved('E07'),true)
  assert.equal(load().state.approved('E17'),false)
  issues[1].closed_at='2026-12-31T12:06:00Z'
  assert.ok(load().state.canAccept('M1'))
  issues[1].labels=[{name:'status:recheck'}]
  assert.equal(load().state.canAccept('M1'),false)
})

test('Закрытые Issues и веха не заменяют решение владельца. Старое решение не покрывает новую проверку', () => {
  const {bindings, milestone, issues, load} = example()
  assert.deepEqual(load().state.missing('W01'),['M1'])
  Object.assign(milestone, {state:'closed',closed_at:'2026-12-31T12:07:00Z'})
  assert.deepEqual(load().state.missing('W01'),['M1'])
  bindings.acceptance.M1={build:'build-01', evidence:'docs/check.md', at:'2026-12-31T12:06:00Z'}
  assert.deepEqual(load().state.missing('W01'),[])
  bindings.acceptance.M1.at='2027-01-01T10:00:00Z'
  assert.deepEqual(load().state.missing('W01'),['M1'])
  bindings.acceptance.M1.at='2026-12-31T12:06:00Z'
  issues[1].closed_at='2026-12-31T12:08:00Z'
  assert.deepEqual(load().state.missing('W01'),['M1'])
  milestone.state='open'
  assert.deepEqual(load().state.missing('W01'),['M1'])
})

test('Потерянная связь, PR вместо задачи, дубль или другая веха останавливают обновление', () => {
  for (const change of [
    x=>x.issues.pop(),
    x=>x.issues[0].pull_request={},
    x=>x.bindings.issues.E06=37,
    x=>x.issues[0].milestone.number=99,
    x=>x.issues[0].state='unknown',
    x=>delete x.bindings.issues.E06,
  ]) {
    const x=example()
    change(x)
    assert.throws(x.load,/GitHub/)
  }
})
