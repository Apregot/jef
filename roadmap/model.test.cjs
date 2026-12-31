'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { graph, progress } = require('./model.js')
const base = require('./plan.json')

function example() {
  const plan = structuredClone(base)
  plan.approved = []
  for (const t of plan.tasks) t.status = t.lane === 'M1' ? 'done' : 'planned'
  return plan
}

test('В плане нет статусов примера. Каждая веха зависит от своих задач, следующая от приёмки', () => {
  const nodes = graph(base)
  for (const [i, m] of base.milestones.entries()) {
    const tasks = base.tasks.filter(t => t.lane === m.id)
    assert.deepEqual(nodes.get(m.id), tasks.map(t => t.id))
    for (const t of tasks) {
      assert.equal(t.status, undefined)
      if (i) assert.ok(nodes.get(t.id).includes(base.milestones[i-1].id))
    }
  }
})

test('Отклоняем ошибочные связи, включая цикл через приёмку и зависимость от побочной задачи', () => {
  for (const [id, error] of [['E07', /Цикл/], ['W01', /Цикл/], ['M1', /Цикл/],
                            ['Z99', /Неизвестная/], ['L01', /Основная/]]) {
    const plan = example()
    plan.tasks.find(t => t.id === 'E01').needs.push(id)
    assert.throws(() => graph(plan), error)
  }
})

test('Ошибка E06 сохраняет прямые и косвенные результаты. Повторный отказ затрагивает свою ветку', () => {
  const plan = example()
  const task = id => plan.tasks.find(t => t.id === id)
  const p = progress(plan)
  assert.ok(p.canAccept('M1'))
  assert.ok(p.returnForFix('E06'))
  assert.equal(p.returnForFix('E06'), false)
  assert.equal(task('E06').status, 'doing')
  const ids = ['E07','E08','E09','E17','E18','E26','E27','E29','E30']
  assert.deepEqual(plan.tasks.filter(t => t.recheck).map(t => t.id), ids)
  for (const id of ids) {
    assert.equal(task(id).status, 'done')
    assert.equal(p.approved(id), false)
  }
  assert.ok(p.approved('E01'))
  assert.equal(p.confirmAgain('E07'), false)
  assert.equal(p.returnForFix('E07'), false)
  task('E06').status = 'done'
  assert.equal(p.canAccept('M1'), false)
  assert.equal(p.confirmAgain('E09'), false)
  assert.ok(p.returnForFix('E07'))
  assert.equal(task('E17').recheck, 'E07')
  assert.equal(task('E08').recheck, 'E06')
  task('E07').status = 'done'
  for (const id of ids.slice(1)) assert.ok(p.confirmAgain(id), id)
  assert.equal(p.confirmAgain('E08'), false)
  assert.ok(p.canAccept('M1'))
  assert.deepEqual(p.missing('W01'), ['M1'])
  plan.approved.push('M1')
  assert.equal(p.returnForFix('E06'), false)
  assert.deepEqual(p.missing('W01'), [])
})

test('Выполненная побочная задача тоже требует проверки, но не задерживает веху', () => {
  const plan = example()
  const extra = plan.tasks.find(t => t.id === 'L01')
  extra.needs = ['E06']
  extra.status = 'done'
  const held = plan.tasks.find(t => t.id === 'D01')
  held.needs = ['E06']
  held.status = 'doing'
  held.pause = 'Ждём пример'
  const p = progress(plan)
  p.returnForFix('E06')
  assert.equal(extra.recheck, 'E06')
  assert.equal(held.pause, 'Ждём пример')
  assert.deepEqual(p.missing(held.id), ['E06'])
  assert.equal(p.confirmAgain(extra.id), false)
  plan.tasks.find(t => t.id === 'E06').status = 'done'
  for (const t of plan.tasks.filter(t => t.lane === 'M1' && t.recheck)) assert.ok(p.confirmAgain(t.id))
  assert.equal(extra.recheck, 'E06')
  assert.equal(held.status, 'doing')
  assert.ok(p.canAccept('M1'))
  assert.ok(p.confirmAgain(extra.id))
})

test('Каждую основную задачу можно вернуть и перепроверить без преждевременного перехода', () => {
  for (const [index, m] of base.milestones.entries()) {
    for (const id of base.tasks.filter(t => t.lane === m.id).map(t => t.id)) {
      const plan = example()
      plan.approved = base.milestones.slice(0, index).map(s => s.id)
      for (const t of plan.tasks) if (plan.approved.includes(t.lane) || t.lane === m.id) t.status = 'done'
      const p = progress(plan)
      assert.ok(p.canAccept(m.id))
      assert.ok(p.returnForFix(id))
      assert.equal(p.canAccept(m.id), false)
      plan.tasks.find(t => t.id === id).status = 'done'
      while (plan.tasks.some(t => t.recheck)) {
        assert.equal(p.canAccept(m.id), false)
        const next = plan.tasks.find(t => t.recheck && !p.missing(t.id).length)
        assert.ok(next, id)
        assert.ok(p.confirmAgain(next.id))
      }
      assert.ok(p.canAccept(m.id))
      assert.equal(p.approved(m.id), false)
    }
  }
})
