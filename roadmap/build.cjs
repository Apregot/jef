'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { Script } = require('node:vm')
const { graph } = require('./model.js')

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').trim()
const plan = JSON.parse(read('plan.json'))
const nodes = graph(plan)
const [out, option, ...extra] = process.argv.slice(2)
if (!out || out.startsWith('--') || (option && option !== '--github') || extra.length) {
  throw Error('node roadmap/build.cjs <новая папка> [--github]')
}
if (option === '--github') plan.github = require('./github.cjs').loadGithub(plan)
const data = JSON.stringify(plan, null, 2)

function markdown() {
  const guide = read('../ROADMAP.md')
  const start = guide.indexOf('## Как вести карту')
  if (start < 0) throw Error('В ROADMAP.md отсутствуют правила ведения карты')
  const rules = guide.slice(start)
    .replace('docs/design.md#приёмка', plan.source + '#приёмка')
    .replaceAll('(roadmap/github.json)', '(https://github.com/Apregot/jef/blob/main/roadmap/github.json)')
  const lines = [
    '# Дорожная карта JEF к версии 1.0',
    '',
    'Откройте [доску](index.html) в браузере. Нажмите на задачу и выберите «Карточка». Кнопка «Только связи» оставит ближайших соседей. Сведение и разведение пальцев меняет масштаб схемы. Обычная прокрутка перемещает поле.',
    '',
    'В режиме «Пример · Приёмка» нажмите «Проверить и принять веху», затем «Нашли ошибку». Выберите E06 и верните её в работу. Посмотрите, что изменилось у E07. Через фильтр «Перепроверить» видны все затронутые результаты.',
    '',
    plan.github ? 'Статусы получены из GitHub ' + plan.github.capturedAt + '.' : 'В этой сборке исходный план без статусов GitHub.',
    '',
    'Данные карты хранятся в [ROADMAP.json](ROADMAP.json). Оба режима примера используют условные данные. Перезагрузка сбрасывает изменения. Записи в GitHub нет.',
    '',
    rules, '',
    '## Задачи', ''
  ]
  const lanes = [...plan.milestones, ...plan.tracks]
  const tasks = id => plan.tasks.filter(t => t.lane === id)
  for (const lane of lanes) {
    lines.push(`- [${lane.name}](#${lane.id.toLowerCase()}) · ${tasks(lane.id).length}`)
  }
  for (const [i, lane] of lanes.entries()) {
    const title = i < plan.milestones.length ? (i + 1) + '. ' : 'Дополнительно · '
    lines.push('', `<a id="${lane.id.toLowerCase()}"></a>`, '', '## ' + title + lane.name, '', lane.goal, '')
    if (i < plan.milestones.length) {
      if (i) lines.push('Общее условие старта — приёмка ' + plan.milestones[i - 1].id + '.', '')
      lines.push(`**[Приёмка ${lane.id}](${plan.source}#L${lane.line})** — ${lane.test}`, '')
    }
    lines.push('| Код | Задача | Зависит от | Результат | Границы | Как принять |', '|---|---|---|---|---|---|')
    for (const t of tasks(lane.id)) {
      const number = plan.github?.issues[t.id]?.number
      const code = number ? `[${t.id}](https://github.com/Apregot/jef/issues/${number})` : t.id
      const row = [code, t.title, t.needs.join(', ') || '—', t.result, t.scope, t.check]
      lines.push('| ' + row.map(s => s.replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ') + ' |')
    }
  }
  return lines.join('\n')
}

function page() {
  const model = read('model.js')
  const script = read('app.js') + '\n' + read('board.js')
  new Script("'use strict'\n" + model + '\n' + script)
  const fragments = {
    STYLE: read('style.css'),
    PLAN: data.replaceAll('<', '\\u003c'),
    MODEL: model,
    SCRIPT: script
  }
  return read('layout.html').replace(/\/\*(STYLE|PLAN|MODEL|SCRIPT)\*\//g, (_, key) => fragments[key])
}

const files = {'index.html': page(), 'ROADMAP.md': markdown(), 'ROADMAP.json': data}
fs.mkdirSync(out)
for (const [name, content] of Object.entries(files)) {
  fs.writeFileSync(path.join(out, name), content + '\n', {flag: 'wx'})
}
console.log('Узлов', nodes.size, '· связей', [...nodes.values()].flat().length, '·', path.join(out, 'index.html'))
