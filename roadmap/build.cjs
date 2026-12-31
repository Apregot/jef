'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { Script } = require('node:vm')
const { graph } = require('./model.js')

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').trim()
const data = read('plan.json')
const plan = JSON.parse(data)
const nodes = graph(plan)

function markdown() {
  const guide = read('../ROADMAP.md')
  const start = guide.indexOf('## Как вести карту')
  if (start < 0) throw Error('В ROADMAP.md отсутствуют правила ведения карты')
  const rules = guide.slice(start)
    .replace('docs/design.md#приёмка', plan.source + '#приёмка')
  const lines = [
    '# Дорожная карта JEF к версии 1.0',
    '',
    'Откройте [доску](index.html) в браузере. Нажмите на задачу и выберите «Карточка». Кнопка «Только связи» оставит ближайших соседей. Сведение и разведение пальцев меняет масштаб схемы. Обычная прокрутка перемещает поле.',
    '',
    'В режиме «Пример · Приёмка» нажмите «Проверить и принять веху», затем «Нашли ошибку». Выберите E06 и верните её в работу. Посмотрите, что изменилось у E07. Через фильтр «Перепроверить» видны все затронутые результаты.',
    '',
    'Исходный план хранится в [ROADMAP.json](ROADMAP.json). [Пример работы](index.html#demo/E04) и приёмка используют условные данные. Перезагрузка сбрасывает изменения. Записи в GitHub нет.',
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
      const row = [t.id, t.title, t.needs.join(', ') || '—', t.result, t.scope, t.check]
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

const out = process.argv[2]
if (!out) throw Error('Укажите новую папку для карты')
const files = {'index.html': page(), 'ROADMAP.md': markdown(), 'ROADMAP.json': data}
fs.mkdirSync(out)
for (const [name, content] of Object.entries(files)) {
  fs.writeFileSync(path.join(out, name), content + '\n', {flag: 'wx'})
}
console.log('Узлов', nodes.size, '· связей', [...nodes.values()].flat().length, '·', path.join(out, 'index.html'))
