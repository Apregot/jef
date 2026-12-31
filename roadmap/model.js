function graph(plan) {
  const stages = plan.milestones, ids = new Set(), nodes = new Map(), owner = new Map()
  const checkId = id => {
    if (!/^[A-Z][0-9]+$/.test(id) || ids.has(id)) throw Error('Неверный или повторный код ' + id)
    ids.add(id)
  }
  for(const [index,lane] of [...stages,...plan.tracks].entries()){
    checkId(lane.id)
    if(!lane.name?.trim()) throw Error('Нет названия ' + lane.id)
    owner.set(lane.id, index < stages.length ? index : -1)
  }
  for (const task of plan.tasks) {
    checkId(task.id)
    if (!owner.has(task.lane)) throw Error('Неизвестная дорожка ' + task.lane)
    for (const field of ['title','result','scope','check']) if (!task[field]?.trim()) throw Error(task.id+' • нет поля '+field)
    const n = owner.get(task.lane)
    const deps = [...task.needs]
    if (n>0) deps.push(stages[n-1].id)
    if(new Set(deps).size!==deps.length) throw Error('Повтор связи ' + task.id)
    nodes.set(task.id, deps)
  }
  for (const m of stages) {
    const tasks = plan.tasks.filter(t => t.lane===m.id)
    if(!tasks.length) throw Error('Нет задач ' + m.id)
    nodes.set(m.id,tasks.map(t=>t.id))
  }
  const done = new Set(), branch = []
  function visit(id) {
    if(done.has(id)) return
    if(!nodes.has(id)) throw Error('Неизвестная зависимость '+[...branch,id].join(' → '))
    if(branch.includes(id)) throw Error('Цикл '+[...branch.slice(branch.indexOf(id)),id].join(' → '))
    branch.push(id)
    nodes.get(id).forEach(visit)
    branch.pop()
    done.add(id)
  }
  nodes.forEach((v,k)=>visit(k))
  const extra = new Set(plan.tasks.filter(t=>owner.get(t.lane)<0).map(t=>t.id))
  for (const task of plan.tasks) {
    if (!extra.has(task.id) && task.needs.some(id=>extra.has(id))) throw Error('Основная задача ждёт дополнительную • '+task.id)
  }
  return nodes
}

// A finished task keeps its result while a regression check is outstanding.
function progress(plan) {
  const nodes = graph(plan)
  const byId = new Map(plan.tasks.map(t => [t.id, t]))
  function approved(id) {
    const t = byId.get(id)
    return t ? t.status === 'done' && !t.recheck : plan.approved.includes(id)
  }
  const missing = id => nodes.get(id).filter(d => !approved(d))
  const canAccept = id => plan.milestones.some(m => m.id === id) &&
    !approved(id) && missing(id).length === 0

  function affected(id) {
    const seen = new Set([id])
    // Walk actual task dependencies. An unaccepted milestone already blocks
    // the next milestone, whose tasks have no results to check yet.
    for (const parent of seen) {
      for (const t of plan.tasks) {
        if (t.needs.includes(parent)) seen.add(t.id)
      }
    }
    seen.delete(id)
    return plan.tasks.filter(t => seen.has(t.id) && t.status === 'done')
  }

  function returnForFix(id) {
    const t = byId.get(id)
    if (!t || t.status !== 'done' || missing(id).length || approved(t.lane)) return false
    for (const other of affected(id)) other.recheck = id
    t.status = 'doing'
    delete t.recheck
    return true
  }

  function confirmAgain(id) {
    const t = byId.get(id)
    if (!t?.recheck || missing(id).length) return false
    delete t.recheck
    return true
  }
  return {nodes, approved, missing, canAccept, affected, returnForFix, confirmAgain}
}

function applySnapshot(plan) {
  plan.approved = [...(plan.github?.approved ?? [])]
  for (const task of plan.tasks) {
    task.status = 'planned'
    const linked = plan.github?.issues[task.id]
    if (linked) Object.assign(task, linked)
  }
}

if (typeof module !== 'undefined') module.exports = {graph, progress, applySnapshot}
