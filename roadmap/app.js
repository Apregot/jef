const $=id=>document.getElementById(id)
const base=JSON.parse($('data').textContent)
const github='https://github.com/Apregot/jef/'
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=id=>`<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`
const btn=(key,label,klass='',id='',attrs='')=>`<button type="button" class="${klass}" data-do="${key}" data-id="${id}" ${attrs}>${label}</button>`
const label={ready:'Доступно',wait:'Ждёт',doing:'В работе',review:'На проверке',recheck:'Перепроверить',done:'Принято',pause:'Пауза',skipped:'Не выполнено'}
const icons={ready:'open',wait:'lock',doing:'doing',review:'review',recheck:'review',done:'check',pause:'pause',skipped:'close'}
if(base.github){
  label.example='Пример'
  icons.example='branch'
}
const badge=(status,text=label[status])=>`<span class="pill ${status}">${icon(icons[status])}${text}</span>`
const section=s=>`<h3 class="section">${s}</h3>`
const plural=(n,a='задача',b='задачи',c='задач')=>n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c)
const stages=base.milestones
const sectionIcon=['ed','projects','git','tune']
const mobile=()=>window.matchMedia('(max-width:850px)').matches
const plans=new Map()
let plan, nodes, mode='plan', area='M1', filter='all', active='E01', view='list', timer
const list=lane=>plan.tasks.filter(t=>lane==='all'||t.lane===lane)
const task=id=>plan.tasks.find(t=>t.id===id)
const stage=id=>stages.find(m=>m.id===id)
const lane=id=>stage(id)||plan.tracks.find(m=>m.id===id)
let current
const approved=id=>current.approved(id)
const missing=id=>current.missing(id)
const canAccept=id=>current.canAccept(id)
function getStatus(t){
  if(plan.github && !t.number && lane(t.lane)?.example)return 'example'
  if(t.recheck)return 'recheck'
  if(t.pause)return 'pause'
  if(t.status!=='planned')return t.status
  return missing(t.id).length?'wait':'ready'
}
const doneCount=tasks=>tasks.filter(t=>t.status==='done').length
const recheckCount=tasks=>tasks.filter(t=>t.recheck).length
const gateState=id=>approved(id)?'done':canAccept(id)?'review':stages.find(m=>!approved(m.id))?.id===id?'ready':'wait'
function init(which) {
  board.focus=false;board.info=false
  mode=which
  $('mode').value=mode
  if(!plans.has(mode)){
    const p=structuredClone(base)
    if(mode!=='plan')delete p.github
    applySnapshot(p)
    if(mode==='play'){
      for(const t of p.tasks){
        if(['E01','E02','E03','E04','E05','E10'].includes(t.id))t.status='done'
        if(['E11','E15','E28'].includes(t.id))t.status='doing'
        if(t.id==='E06')t.status='review'
        if(t.id==='E28')t.pause='Для проверки установки нужна чистая система.'
      }
    }
    if(mode==='finish')p.tasks.filter(t=>t.lane==='M1').forEach(t=>t.status='done')
    if(!p.github){
      const initial=progress(p)
      for(const t of p.tasks)if(t.status!=='planned'&&initial.missing(t.id).length)throw Error('Проверьте статус '+t.id)
    }
    plans.set(mode,p)
  }
  plan=plans.get(mode)
  current=progress(plan)
  nodes=current.nodes
  resetFilter()
  area=stages.find(m=>!approved(m.id))?.id||'M4'
  active=area==='M1'&&mode==='play'?'E07':list(area)[0].id
  view='list'
}
function resetFilter(){filter='all';$('query').value=''}
function notice(text){clearTimeout(timer);$('notice').textContent=text;timer=setTimeout(()=>$('notice').textContent='',3500)}
function dep(id){
  const m=stage(id)
  const name=m?'Приёмка · '+m.name:task(id).title
  return btn(m?'gate':'open',`<span class="code">${id}</span><span>${esc(name)}</span>${m?badge(approved(id)?'done':'wait',approved(id)?'Принята':'Не принята'):badge(getStatus(task(id)))}`,'dep',id)
}
function renderHeader(){
  const main=plan.tasks.filter(t=>stage(t.lane))
  const checks=recheckCount(main)
  const source=plan.github?'GitHub · '+new Date(plan.github.capturedAt).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}):mode==='plan'?'План от '+base.date:'Условные данные'
  $('summary').innerHTML=`<b>${doneCount(main)} из ${main.length}</b> выполнено${checks?' · перепроверить '+checks:''} &nbsp;·&nbsp; ${esc(source)}`
  $('demo').hidden=mode==='plan'
  $('demo').innerHTML=`<span><b>Демонстрация.</b> ${mode==='finish'&&canAccept('M1')?'Все задачи редактора приняты. Проверьте веху, чтобы открыть следующую.':'Меняйте статусы в карточках. Пример сбросится при перезагрузке.'} В GitHub ничего не записывается.</span>${btn('reset','Сбросить пример')}`
  $('stages').innerHTML=stages.map((m,i)=>{
    const tasks=list(m.id),n=doneCount(tasks),checks=recheckCount(tasks)
    const state=checks?'recheck':gateState(m.id)
    const word={wait:'Закрыта',ready:'Открыта',review:'К приёмке',done:'Принята',recheck:'Перепроверить '+checks}[state]
    return btn('lane',`<span class="top"><span>Веха 0${i+1}</span><small class="${state}">${icon(icons[state])}${word}</small></span><span class="stageTitle">${icon(sectionIcon[i])}${m.name}</span><span class="line"><span class="rail"><i style="width:${100*n/tasks.length}%"></i></span>${n} / ${tasks.length}</span>`,'stage',m.id,`aria-pressed="${area===m.id}"`)
  }).join('')
  $('tracks').innerHTML=`<span>${icon('branch')} Побочные дорожки</span>`+plan.tracks.map(x=>btn('lane',`${esc(x.name)} <em>${doneCount(list(x.id))} / ${list(x.id).length}</em>`,'side',x.id,`aria-pressed="${area===x.id}"`)).join('')+(mode==='plan'?'':btn('add',icon('plus')+' Дорожка','side'))
  const m=lane(area)
  const intro=area==='all'?'Вся карта. В счётчик версии входят только задачи четырёх основных вех.':m.goal
  const prefix=stage(area)&&gateState(area)==='wait'?`<strong>Старт после приёмки вехи ${Number(area[1])-1}.</strong> `:''
  const cta=stage(area)?btn('gate',(canAccept(area)&&mode!=='plan'?'Проверить и принять веху':'Приёмка вехи')+icon('right'),canAccept(area)?'primary':'',area):area==='all'||mode==='plan'?'':btn('add',icon('plus')+'Задача','',area)
  $('goal').innerHTML=`<span>${prefix}${esc(intro)}</span>${cta}`
}
function renderList(){
  const q=$('query').value.trim().toLocaleLowerCase('ru')
  const rows=list(area).filter(t=>!q || [t.id,t.title,t.result,t.scope,t.check,lane(t.lane).name].some(s=>s.toLocaleLowerCase('ru').includes(q)))
  const shown=rows.filter(t=>filter==='all'||getStatus(t)===filter)
  const title=area==='all'?'Все дорожки':stage(area)?'Задачи вехи '+area[1]:'Задачи дорожки'
  $('title').innerHTML=`<h2>${title} <span>${shown.length}${rows.length===shown.length?'':' из '+rows.length}</span></h2>`
  const count=st=>rows.filter(t=>getStatus(t)===st).length
  $('shortcuts').innerHTML=btn('all','Вся карта','seg','',`aria-pressed="${area==='all'&&filter==='all'&&!q}"`)+btn('ready','Доступно сейчас <span>'+plan.tasks.filter(t=>getStatus(t)==='ready').length+'</span>','seg','',`aria-pressed="${area==='all'&&filter==='ready'&&!q}"`)
  $('state').innerHTML='<option value="all">Все статусы</option>'+Object.keys(label).map(st=>`<option value="${st}">${label[st]} · ${count(st)}</option>`).join('')
  $('state').value=filter
  if(!shown.some(t=>t.id===active))active=shown[0]?.id||''
  $('list').innerHTML=shown.map(t=>btn('open',`<span class="code">${t.id}</span><span>${esc(t.title)}</span>${badge(getStatus(t))}${icon('chev')}`,'row',t.id,`aria-current="${active===t.id}"`)).join('')||`<div class="empty">Подходящих задач нет.${btn('all','Сбросить фильтры')}</div>`
}
function actions(t){
  let s=''
  if(mode==='plan'){
    if(!t.number)return ''
    const link=`<a class="issueLink" href="${github}issues/${t.number}" target="_blank" rel="noopener noreferrer">Открыть Issue #${t.number} ${icon('go')}</a>`
    let note=''
    if(t.recheck)note='Результат сохранён. Повторите проверку по критериям задачи.'
    else if(t.status==='skipped')note='Задача закрыта без выполнения. Зависимость сохраняется.'
    else if(t.pause)note='Причина паузы указана в задаче на GitHub.'
    return link+(note?`<p class="tip warn">${note}</p>`:'')
  }
  if(t.recheck){
    const why=`<p class="tip warn">Результат сохранён. После исправления ${esc(t.recheck)} повторите проверку по критериям задачи.</p>`
    if(missing(t.id).length)return why
    return why+`<div class="actions">${btn('confirmAgain','Проверка пройдена','primary')}${btn('redo','На доработку','quiet')}</div>`
  }
  if(t.status!=='planned'&&missing(t.id).length)return '<p class="tip warn">Работа сохранена. Продолжить можно после проверки зависимостей.</p>'
  if(t.pause)return `<p class="tip warn">${esc(t.pause)}</p><div class="actions">${btn('resume','Продолжить','primary')}</div>`
  const state=getStatus(t)
  if(state==='ready')s=btn('start','Взять в работу','primary')
  if(state==='doing')s=btn('test','На проверку','primary')
  if(state==='review')s=btn('accept','Принять задачу','primary')+btn('back','На доработку','quiet')
  if(['doing','review'].includes(state))s+=btn('pause','Пауза','quiet')
  if(state==='done'&&stage(t.lane)&&canAccept(t.lane))s=btn('gate','К приёмке вехи '+icon('right'),'primary',t.lane)
  return s?`<div class="actions">${s}</div>`:''
}
function renderDetail(){
  const t=task(active)
  const card=$('detail')
  const back=board.on?btn('hideInfo','← К доске','leaveInfo'):btn('return','← К списку задач','back')
  if(!t){card.innerHTML=back+'<p>Измените запрос или выберите другую веху.</p>';return}
  const group=lane(t.lane)
  const next=plan.tasks.filter(x=>x.needs.includes(t.id))
  const deps=nodes.get(t.id)
  const waiting=missing(t.id)
  const cause=waiting.map(id=>stage(id)?'приёмку вехи '+id.slice(1):id).join(', ')
  let tip=waiting.length?`<p class="tip">Ждёт ${cause}. ${btn('path','Показать весь путь '+icon('right'),'',t.id)}</p>`:''
  if(getStatus(t)==='ready'&&mode==='plan')tip='<p class="tip">Можно уточнить постановку и взять задачу в работу.</p>'
  const after=stage(t.lane)?`<p class="tip">Входит в приёмку вехи ${t.lane.slice(1)}. ${btn('gate','Условия приёмки','',''+t.lane)}</p>`:'<p class="tip">Дополнительная задача. На приёмку версии 1.0 не влияет.</p>'
  card.innerHTML=`${back}<div class="tabbar"><span><span class="code">${t.id}</span> / ${esc(group.name)}</span>${badge(getStatus(t))}</div>
    <h2>${esc(t.title)}</h2>${actions(t)}${tip}
    ${section('Ожидаемый результат')}<p class="lead">${esc(t.result)}</p>
    ${section('Границы')}<p>${esc(t.scope)}</p>
    ${section('Критерии приёмки')}<p>${esc(t.check)}</p>
    <hr>${section('Зависит от')}${deps.length?deps.map(dep).join(''):'<p>Можно начать независимо.</p>'}
    ${next.length?section('Какие задачи зависят от этой')+next.map(x=>dep(x.id)).join(''):''}${after}`
  card.scrollTop=0
}
function writeHash(){
  const hash=active?'#'+(board.on?(board.focus?'links/':'board/'):'')+active:''
  board.lastHash=hash
  if(location.hash!==hash){
    try{history.replaceState(null,'',location.pathname+location.search+hash)}
    catch {location.hash=hash}
  }
}
function draw(){
  renderHeader();renderList();renderDetail()
  document.querySelector('.space').dataset.mobile=view
  renderBoard()
  writeHash()
}
function selectTask(id,focus=false,byLink=false){
  const t=task(id)
  if(!t){if(id)notice('В этом режиме такой задачи нет.');return}
  if(byLink||!document.querySelector('#list [data-id="'+id+'"]')){
    area=t.lane
    resetFilter()
  }
  active=id;view='card';draw()
  if(board.on){if(focus)centerOn(active);return}
  if(focus){
    const detail=$('detail')
    if(mobile()||detail.getBoundingClientRect().top>window.innerHeight*.55)detail.scrollIntoView({block:'start'})
    detail.focus({preventScroll:true})
  }
}
function switchArea(id){
  area=id;resetFilter();if(!board.on||id!=='all'||!task(active))active=list(id)[0]?.id
  board.focus=false;board.info=false
  view='list';draw()
}
function pathView(id){
  const depths=new Map()
  function depth(key){
    if(depths.has(key))return depths.get(key)
    const parents=stage(key)?[]:nodes.get(key)
    const n=parents.length?1+Math.max(...parents.map(depth)):0
    depths.set(key,n)
    return n
  }
  const last=depth(id)
  const rows=[]
  for(let n=0;n<=last;n++){
    const items=[...depths].filter(pair=>pair[1]===n).map(pair=>pair[0])
    rows.push(`<div class="chain">${section(n===last?'Цель':n===0?'Начало':'Шаг '+(n+1))}${items.map(k=>{
      const requirements=stage(k)?[]:nodes.get(k)
      return dep(k)+(requirements.length?`<div class="requirements">После ${requirements.join(' + ')}</div>`:'')
    }).join('')}</div>`)
  }
  popup('Путь к '+id,`<p>Задачи одного шага можно вести параллельно. Для каждой нужны только указанные под ней результаты. Прошлые вехи свёрнуты до приёмки.</p>${rows.join('')}`)
}
const dialog=$('modal')
function popup(title,body) {
  dialog.innerHTML=`<div class="top">${btn('close',icon('close'),'x','','aria-label="Закрыть"')}</div><h2 id="modalTitle">${esc(title)}</h2>${body}`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function showGate(id) {
  const m=stage(id)
  const pending=missing(id)
  const ready=canAccept(id)
  const last=id==='M4'
  const checks=recheckCount(list(id))
  const number=plan.github?.milestones[id]
  const link=number?`<p><a href="${github}milestone/${number}" target="_blank" rel="noopener noreferrer">Открыть веху на GitHub ${icon('go')}</a></p>`:''
  const note=approved(id)
    ? (mode==='plan'?'Владелец продукта принял веху.':'Веха принята в примере.')
    :ready
      ? (mode==='plan'?'Все задачи приняты. Осталась приёмка сборки владельцем продукта.':'Все задачи приняты. В этом примере вы в роли владельца продукта.')
      :checks?`Осталось принять или перепроверить ${plural(pending.length)}. Сохранённые результаты отмечены «Перепроверить».`
      :`До проверки осталось ${plural(pending.length)}. Нажмите на задачу, чтобы увидеть условия старта.`
  popup('Приёмка вехи '+id.slice(1)+' · '+m.name,`<p><b>${note}</b></p>${link}
  ${section('Сценарий')}<p>${m.test}</p>${section('Общие условия')}<p>${base.gate}</p>
  <p>Задачи можно принимать самостоятельно. Веху принимает только владелец продукта. ${last?'Выпуск 1.0 остаётся отдельным решением.':'После приёмки откроется веха '+(Number(id.slice(1))+1)+'.'} <a href="${base.source}#L${m.line}" target="_blank" rel="noopener noreferrer">Основание ${icon('go')}</a></p>
  ${mode!=='plan'&&ready?`<div class="actions">${btn('approve','Принять веху в примере','primary',id)}${btn('fail','Нашли ошибку','quiet',id)}</div>`:''}
  ${pending.length?section('Что ещё нужно проверить')+pending.map(dep).join(''):''}`)
}
function approval(id){
  if(mode==='plan'||!canAccept(id))return
  plan.approved.push(id)
  const i=stages.findIndex(m=>m.id===id)
  const next=stages[i+1]
  dialog.close()
  switchArea(next?.id||id)
  notice(next?'Открыта веха '+(i+2)+' · '+next.name:'Приняты четыре вехи. Решение о выпуске принимается отдельно.')
}
function showProblem(id){
  if(mode==='plan'||!canAccept(id))return
  popup('Вернуть задачу на доработку',`<p>В работу вернётся выбранная задача. У зависимых задач сохранятся результаты. До перепроверки веху принять нельзя.</p>
  <form id="problem"><label>Задача<select name="id">${list(id).map(t=>`<option value="${t.id}">${t.id} · ${esc(t.title)}</option>`).join('')}</select></label><p id="affected"></p><div class="actions"><button class="primary">Вернуть в работу</button>${btn('close','Отмена','quiet')}</div></form>`)
  const form=$('problem')
  const impacted=()=>{
    const rest=current.affected(form.elements.id.value).map(t=>t.id)
    $('affected').textContent=rest.length?'Перепроверить после исправления — '+rest.join(', ')+'.':'Зависимых результатов для перепроверки нет.'
  }
  form.onchange=impacted;impacted()
  form.onsubmit=e=>{
    e.preventDefault()
    const first=form.elements.id.value
    if(!canAccept(id)||task(first)?.lane!==id||!current.returnForFix(first))return
    board.info=board.on
    dialog.close();selectTask(first,true,true);notice(first+' снова в работе. Веха ждёт повторной проверки.')
  }
}
function explain(){
  popup('Как читать карту',`<p>Нажмите веху или дорожку, затем задачу. В карточке показаны прямые связи. Для старта нужны все условия, включая приёмку предыдущей вехи. Адрес выбранной задачи заканчивается её кодом, например <b>#E07</b>.</p>
  ${section('Доска')}<p>По умолчанию открывается доска. Стрелка идёт от условия к зависимой задаче. Выберите карточку, чтобы подсветить её входящие и исходящие связи. «Только связи» оставляет выбранную задачу и её соседей. «Карточка» открывает постановку и действия. Чтобы приблизить карточку, наведите на неё указатель и разведите пальцы на тачпаде. Сведите пальцы, чтобы отдалить. Для перемещения проведите двумя пальцами или перетащите фон мышью.</p>
  ${section('Движение на доске')}<p>По краю начатой задачи движется блик. Синий означает работу, фиолетовый — проверку, медленный янтарный — паузу. Принятые и будущие задачи неподвижны. Движение отключается кнопкой «Анимация» или системной настройкой уменьшения движения.</p>
  ${section('Статусы работы')}<p>Запланировано → В работе → На проверке → Принято. Проверяющий может вернуть работу. Пауза с причиной сохраняет этап. Слияние кода само по себе задачу не закрывает.</p>
  ${plan.github?section('Данные GitHub')+'<p>Под заголовком указано время получения статусов. Для последнего состояния откройте Issue в карточке. После новой сборки обновите страницу. Учебные примеры не входят в «Доступно сейчас».</p>':''}
  ${section('Что доступно')}<p>В плане задачи с открытыми зависимостями ждут. Нажмите «Показать весь путь», чтобы увидеть предыдущие шаги. «Доступно сейчас» собирает задачи, для которых выполнены все условия старта.</p>
  ${section('Как открыть следующую веху')}<p>Задачи можно принимать самостоятельно. После приёмки всех задач веху на одной сборке принимает владелец продукта. Дополнительные дорожки могут ждать задачу или приёмку вехи и не задерживают 1.0.</p>
  ${section('Если нашли ошибку')}<p>В работу возвращается задача с ошибкой. Выполненные зависимые задачи остаются в счётчике с отметкой «Перепроверить». Исправьте причину и повторите проверки в порядке зависимостей. Затем владелец снова проверит веху.</p>
  ${section('Как попробовать')}<p>Выберите «Пример · В работе» и примите E06, чтобы открыть E07. В «Пример · Приёмка» можно завершить веху или вернуть работу с ошибкой. Плюс добавляет пробную дорожку. У каждого примера своё состояние до перезагрузки. План всегда остаётся исходным.</p>
  <div class="actions">${btn('close','К карте','primary')}</div>`)
}
function pause(t) {
  if(mode==='plan'||!['doing','review'].includes(t.status))return
  popup('Поставить '+t.id+' на паузу','<form id="hold"><label>Что мешает продолжить?<textarea required maxlength="250" name="reason" autofocus></textarea></label><button class="primary">Сохранить в примере</button></form>')
  $('hold').onsubmit=e=>{
    e.preventDefault()
    const reason=e.target.elements.reason.value.trim()
    if(!reason)return
    t.pause=reason;dialog.close();draw()
  }
}
function addSide(side){
  if(mode==='plan')return
  const isNew=!side
  const field=(id,text)=>`<label>${text}<input type="text" name="${id}" required pattern=".*\\S.*" maxlength="${['name','title'].includes(id)?72:250}"></label>`
  const options=stages.map(m=>`<option value="${m.id}">После приёмки вехи ${m.id[1]} · ${m.name}</option>`).join('')+plan.tasks.map(t=>`<option value="${t.id}">После ${t.id} · ${esc(t.title)}</option>`).join('')
  popup(isNew?'Новая побочная дорожка':'Новая задача · '+lane(side).name,`<p>Только для примера. На приёмку основной линии не влияет.</p>
  <form id="newTask">${isNew?field('name','Название дорожки'):''}${field('title',isNew?'Первая задача':'Название задачи')}${field('result','Ожидаемый результат')}${field('scope','Границы')}${field('check','Как принять')}
    <label>Когда можно начинать<select name="needs"><option value="">Независимо</option>${options}</select></label>
    <p id="error" role="alert"></p><div class="actions"><button class="primary">Добавить в пример</button>${btn('close','Отмена','quiet')}</div>
  </form>`)
  $('newTask').onsubmit=e=>{
    e.preventDefault()
    const f=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]))
    const clone=structuredClone(plan)
    const laneId=side||'S'+(clone.tracks.length+1)
    if(isNew){
      if(plan.tracks.some(s=>s.name.toLowerCase()===f.name.toLowerCase())){$('error').textContent='Такое название уже есть. Откройте дорожку и добавьте задачу.';return}
      clone.tracks.push({id:laneId,name:f.name,goal:'Пробная дорожка. У каждой задачи свои условия старта.'})
    }
    const id='X'+String(clone.tasks.length-base.tasks.length+1).padStart(2,'0')
    clone.tasks.push({id,lane:laneId,title:f.title,result:f.result,scope:f.scope,check:f.check,needs:f.needs?[f.needs]:[],status:'planned'})
    try{current=progress(clone)}catch(err){$('error').textContent=err.message;return}
    nodes=current.nodes
    plan=clone;plans.set(mode,plan)
    dialog.close();selectTask(id,true,true);notice('Задача '+id+' добавлена в пример.')
  }
}
function change(action){
  const t=task(active)
  if(mode==='plan'||!t||missing(t.id).length)return
  const permitted={start:['ready','doing'],test:['doing','review'],accept:['review','done'],back:['review','doing']}
  if(action==='pause')return pause(t)
  if(action==='confirmAgain'){
    if(!current.confirmAgain(t.id))return
  }else if(action==='redo'){
    if(!t.recheck||!current.returnForFix(t.id))return
  }else if(action==='resume'){delete t.pause}
  else{
    const op=permitted[action]
    if(!op||getStatus(t)!==op[0])return
    t.status=op[1]
  }
  if(filter!=='all'&&getStatus(t)!==filter)filter='all'
  draw()
  const opened=plan.tasks.filter(d=>d.needs.includes(t.id)&&getStatus(d)==='ready').map(x=>x.id)
  notice(t.id+' · '+label[getStatus(t)]+(opened.length?' · Теперь доступны '+opened.join(', '):''))
}
function run(action,id){
  if(runBoard(action,id))return
  switch(action){
    case 'path':return pathView(id)
    case 'help':return explain()
    case 'close':return dialog.close()
    case 'lane':return switchArea(id)
    case 'all':return switchArea('all')
    case 'ready':board.focus=false;resetFilter();area='all';filter='ready';view='list';return draw()
    case 'gate':return showGate(id)
    case 'approve':return approval(id)
    case 'fail':return showProblem(id)
    case 'open':if(dialog.open)dialog.close();if(board.on)board.info=true;return selectTask(id,true)
    case 'return':view='list';draw();document.querySelector('.row[aria-current=true]')?.focus();return
    case 'reset':plans.delete(mode);init(mode);draw();return
    case 'add':return addSide(id)
    default:return change(action)
  }
}
function boot(){
  $('source').href=base.source
  if(base.github)$('mode').querySelector('[value=plan]').textContent='GitHub Issues'
  init('plan')
  bindBoard()
  const link=readLocation()
  if(link&&task(link)) selectTask(link,false,true)
  else {draw();if(link)notice('Задачи с таким кодом в плане нет.')}
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-do]')
    if(b)run(b.dataset.do,b.dataset.id)
  })
  $('mode').onchange=e=>{init(e.target.value);draw()}
  $('query').oninput=()=>{board.focus=false;area='all';filter='all';view='list';draw()}
  $('state').onchange=e=>{board.focus=false;filter=e.target.value;view='list';draw()}
  window.addEventListener('hashchange',()=>{
    if(location.hash===board.lastHash)return
    const id=readLocation()
    if(id&&task(id))selectTask(id,true,true);else draw()
  })
}
