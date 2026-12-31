'use strict'

const {execFileSync} = require('node:child_process')
const {graph} = require('./model.js')

function list(resource) {
  const endpoint = `repos/Apregot/jef/${resource}?state=all&per_page=100`
  try {
    const data = execFileSync('gh', ['api', '--hostname', 'github.com', endpoint, '--paginate', '--slurp'], {
      encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 90000
    })
    return JSON.parse(data).flat()
  } catch {
    throw Error(`GitHub · не удалось загрузить ${resource}. Проверьте доступ gh к Apregot/jef.`)
  }
}

function check(value, context) {
  if (!value) throw Error('GitHub · проверьте ' + context)
}

function status(issue) {
  const {number, state, state_reason:reason} = issue
  const labels = new Set(issue.labels.map(l => l.name))
  if (state === 'closed') {
    if (reason !== 'completed') return {number, status:'skipped'}
    check(Number.isFinite(Date.parse(issue.closed_at)), 'дату закрытия #' + number)
    return {number, status:'done'}
  }
  check(state === 'open', 'состояние #' + number)
  const working = reason === 'reopened' || labels.has('status:doing') || labels.has('status:paused')
  const task = {number, status:labels.has('status:review') ? 'review' : working ? 'doing' : 'planned'}
  if (labels.has('status:paused')) task.pause = true
  return task
}

function snapshot(plan, bindings, issues, milestones) {
  const nodes = graph(plan)
  const tasks = new Map(plan.tasks.map(t => [t.id, t]))
  const issueByNumber = new Map(issues.filter(i => !i.pull_request).map(i => [i.number, i]))
  const milestoneByNumber = new Map(milestones.map(m => [m.number, m]))
  const out = {capturedAt:new Date().toISOString(), milestones:{}, issues:{}, approved:[]}
  const numberOf = id => bindings.issues[id]
  for (const [type, records] of [['issues', bindings.issues], ['milestones', bindings.milestones]]) {
    const numbers = Object.values(records)
    check(numbers.length === new Set(numbers).size, 'повторные номера ' + type)
    for (const [id, number] of Object.entries(records)) {
      check(Number.isSafeInteger(number) && number > 0, id)
      check(type === 'issues' ? tasks.has(id) : plan.milestones.some(m => m.id === id), id)
    }
  }
  for (const [id, number] of Object.entries(bindings.milestones)) {
    check(milestoneByNumber.has(number), id)
    out.milestones[id] = number
  }
  for (const task of plan.tasks) {
    const ms = out.milestones[task.lane]
    const number = numberOf(task.id)
    if (!ms && !number) continue
    const issue = issueByNumber.get(number)
    check(issue && issue.milestone?.number === ms, 'привязку ' + task.id)
    out.issues[task.id] = status(issue)
  }

  // A completion only covers inputs that were already valid at that time.
  // An unavailable or stale result propagates through the validated DAG.
  const validAt = new Map()
  function resolve(id) {
    if (validAt.has(id)) return validAt.get(id)
    const dependencies = nodes.get(id)
    for (const d of dependencies) resolve(d)
    const task = out.issues[id]
    let time = null
    if (task?.status === 'done') {
      const issue = issueByNumber.get(task.number)
      const closed = Date.parse(issue.closed_at)
      const stale = dependencies.find(d => validAt.get(d) === null || validAt.get(d) > closed)
      if (stale) task.recheck = stale
      else if (issue.labels.some(l => l.name === 'status:recheck')) task.recheck = id
      else time = closed
    } else if (out.milestones[id]) {
      const ms = milestoneByNumber.get(out.milestones[id])
      const record = bindings.acceptance[id]
      const at = Date.parse(record?.at)
      if (ms.state === 'closed' && record?.build?.trim() && record?.evidence?.trim() &&
          at <= Date.parse(ms.closed_at) &&
          dependencies.every(d => validAt.get(d) !== null && validAt.get(d) <= at)) {
        out.approved.push(id)
        time = at
      }
    }
    validAt.set(id, time)
    return time
  }
  for (const id of nodes.keys()) resolve(id)
  return out
}

function loadGithub(plan) {
  return snapshot(plan, require('./github.json'), list('issues'), list('milestones'))
}

module.exports = {loadGithub, snapshot}
