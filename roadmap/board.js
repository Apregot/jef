// The SVG uses the same dimensions and corner radius as the board card.
// All parts of one trail inherit a single dash offset and meet at the same tip.
const motionTime={doing:3000,review:4500,pause:9000}
function animatedState(t){
  if(!t||!['doing','review'].includes(t.status))return ''
  return getStatus(t)
}
function outline(t){
  const state=animatedState(t)
  if(!state)return ''
  const period=motionTime[state]
  const phase=(Number(t.id.slice(1))*.381966+((document.timeline.currentTime||0)/period))%1
  const shape=(length,width,alpha,stroke='currentColor')=>`<rect x="0" y="0" width="${W}" height="${H}" rx="12" pathLength="100" stroke="${stroke}" stroke-opacity="${alpha}" stroke-width="${width}" stroke-dasharray="0 ${100-length} ${length} 0"/>`
  const glow=shape(17,9,.08)+shape(12,6,.17)
  const tail=[26,23,20,17,14,11,8,5,2].map((n,i)=>shape(n,2.4+i*.13,.09+i*.049)).join('')
  const tip=shape(.18,8,.35)+shape(.16,5.6,1)+shape(.08,2.5,1,'white')
  return `<svg class="trace trace-${state}" aria-hidden="true" focusable="false" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round"><g style="animation-duration:${period}ms;animation-delay:-${Math.round(phase*period)}ms">${glow}${tail}${tip}</g></svg>`
}
function motionButton(){
  return btn('motion',icon('signal')+'<span>Анимация</span>','seg motion','','aria-label="Анимация по контуру задач" aria-pressed="'+!board.still+'" title="'+(board.still?'Включить анимацию':'Отключить анимацию')+'"')
}
// Pinch inside the graph keeps the same model point under the cursor.
function zoomBy(factor,x=vp.clientWidth/2,y=vp.clientHeight/2){
  if(!board.on||!board.model||!Number.isFinite(factor)||factor<0)return
  const old=board.scale
  const minimum=Math.min(.055,vp.clientWidth/board.model.w,vp.clientHeight/board.model.h)
  const next=factor===0?1:Math.max(minimum,Math.min(1.6,old*factor))
  if(Math.abs(old-next)<1e-8)return
  const canvas=$('canvas').getBoundingClientRect(),box=vp.getBoundingClientRect()
  const u=(box.left+x-canvas.left)/old,v=(box.top+y-canvas.top)/old
  board.auto=false
  board.scale=next
  plotScale({x:u*next-x,y:v*next-y})
}
function bindZoom(){
  let webkit=null
  const opts={passive:false}
  const map=$('boardmap')
  const overGraph=()=>board.on&&board.model&&!dialog.open
  function pointer(e,previous){
    const box=vp.getBoundingClientRect()
    if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&e.clientX>=box.left&&e.clientX<=box.right&&e.clientY>=box.top&&e.clientY<=box.bottom){
      return [e.clientX-box.left,e.clientY-box.top]
    }
    return previous||[vp.clientWidth/2,vp.clientHeight/2]
  }
  map.addEventListener('wheel',e=>{
    if(!overGraph()||!e.ctrlKey||e.defaultPrevented)return
    if(e.cancelable)e.preventDefault()
    if(webkit)return
    const unit=e.deltaMode===1?16:e.deltaMode===2?vp.clientHeight:1
    const delta=Math.max(-100,Math.min(100,e.deltaY*unit))
    zoomBy(Math.exp(-delta/100),...pointer(e))
  },opts)
  map.addEventListener('gesturestart',e=>{
    if(!overGraph())return
    if(e.cancelable)e.preventDefault()
    webkit={last:1,at:pointer(e)}
  },opts)
  map.addEventListener('gesturechange',e=>{
    if(!webkit||!overGraph())return
    if(e.cancelable)e.preventDefault()
    if(!(Number.isFinite(e.scale)&&e.scale>0))return
    webkit.at=pointer(e,webkit.at)
    zoomBy(e.scale/webkit.last,...webkit.at)
    webkit.last=e.scale
  },opts)
  const finish=e=>{
    if(!webkit)return
    if(e.type==='gestureend'&&e.cancelable&&map.contains(e.target))e.preventDefault()
    webkit=null
  }
  window.addEventListener('gestureend',finish,opts)
  window.addEventListener('blur',finish)
  document.addEventListener('visibilitychange',finish)
}
const board={on:false,still:false,focus:false,info:false,full:false,scale:1,auto:false,lastHash:'',model:null,signature:'',move:null}
const W=218,H=102,DX=302,GAP=22,MARGIN=42
const vp=$('viewport'),space=document.querySelector('.space')
function readLocation(){
  const parts=location.hash.slice(1).split('/')
  if(parts.length===2&&parts[0]==='demo'&&task(parts[1])){
    init('play')
    board.full=true
    board.scale=Math.min(1,Math.max(.7,(window.innerHeight-175)/731))
    parts[0]='board'
  }
  board.on=!location.hash||(parts.length===2&&['board','links'].includes(parts[0]))
  board.focus=board.on&&parts[0]==='links'
  board.info=false
  return parts[parts.length-1]
}
function graphForBoard(visible){
  const shown=new Set(visible)
  const ids=new Set(),paths=new Map()
  const add=(a,b)=>{
    ids.add(a);ids.add(b)
    paths.set(a+'-'+b,{a,b})
  }
  if(!active)return {ids,paths,shown}
  if(board.focus){
    ids.add(active)
    for(const id of nodes.get(active))add(id,active)
    for(const t of plan.tasks)if(t.needs.includes(active))add(active,t.id)
    return {ids,paths,shown}
  }
  const clipped=filter!=='all'||$('query').value.trim()
  for(const id of visible){
    ids.add(id)
    const t=task(id)
    for(const d of t.needs)if(shown.has(d)||!clipped||id===active)add(d,id)
    if(!clipped&&stage(t.lane)){
      const prev=stages[stages.findIndex(m=>m.id===t.lane)-1]
      // Shared gate conditions only need an arrow into each root and from each leaf.
      if(prev&&!t.needs.some(d=>task(d)?.lane===t.lane))add(prev.id,id)
      if(!list(t.lane).some(x=>x.needs.includes(id)))add(id,t.lane)
    }
  }
  if(clipped)for(const d of nodes.get(active))add(d,active)
  for(const t of plan.tasks)if(t.needs.includes(active))add(active,t.id)
  return {ids,paths,shown}
}
// Place intermediate points for long links in reserved gaps between the cards.
function arrange({ids,paths,shown}){
  const groups=[],positions=new Map(),edges=[],parent=new Map()
  for(const id of ids)parent.set(id,[])
  for(const e of paths.values())parent.get(e.b).push(e.a)
  function put(id,col,dummy=false){
    const row=groups[col]??(groups[col]=[])
    const pt={id,col,dummy,x:MARGIN+col*DX,prev:[],next:[],rank:row.length,h:dummy?6:H}
    positions.set(id,pt);row.push(pt);return pt
  }
  function rank(id){
    if(positions.has(id))return positions.get(id)
    const col=Math.max(0,...parent.get(id).map(d=>rank(d).col+1))
    return put(id,col)
  }
  ids.forEach(rank)
  for(const e of paths.values()){
    const src=rank(e.a),to=rank(e.b)
    const points=[src]
    for(let i=src.col+1;i<to.col;i++){
      const tag=e.a+'@'+i
      points.push(positions.get(tag)||put(tag,i,true))
    }
    points.push(to)
    for(let j=1;j<points.length;j++){
      const u=points[j-1],v=points[j]
      if(!u.next.includes(v)){u.next.push(v);v.prev.push(u)}
    }
    edges.push({...e,points})
  }
  const avg=(arr,key)=>arr.reduce((s,p)=>s+p[key],0)/arr.length
  // Alternate left and right neighbours to reduce crossings.
  for(let n=0;n<10;n++){
    const dir=n%2?'next':'prev'
    for(const row of n%2?[...groups].reverse():groups){
      for(const p of row)p.order=p[dir].length?avg(p[dir],'rank'):p.rank
      row.sort((p,q)=>p.order-q.order)
      row.forEach((p,i)=>p.rank=(i+.5)/row.length)
    }
  }
  let height=0
  for(const row of groups){
    let y=0
    for(const p of row){p.cy=y+p.h/2;y+=p.h+GAP}
    row.h=y-GAP;height=Math.max(height,row.h)
  }
  for(const row of groups)for(const p of row)p.cy+=(height-row.h)/2
  for(let i=0;!board.focus&&i<8;i++){
    const dir=i%2?'next':'prev'
    for(const row of i%2?[...groups].reverse():groups){
      let min=0
      for(const p of row){
        const aim=p[dir].length?avg(p[dir],'cy'):p.cy
        p.cy=Math.max(aim,min+p.h/2)
        min=p.cy+p.h/2+GAP
      }
      let max=height
      for(let j=row.length-1;j>=0;j--){
        const p=row[j]
        p.cy=Math.min(p.cy,max-p.h/2)
        max=p.cy-p.h/2-GAP
      }
    }
  }
  for(const p of positions.values())p.cy=Math.round(p.cy)+MARGIN
  return {ids,edges,positions,groups,shown,w:Math.max(1,(groups.length-1)*DX+W+MARGIN*2),h:height+2*MARGIN}
}
function drawGraph(model){
  const incoming=new Set(),outgoing=new Set()
  for(const {a,b} of model.edges){
    if(a===active)outgoing.add(b)
    if(b===active)incoming.add(a)
  }
  const role=id=>id===active?'chosen':incoming.has(id)?'before':outgoing.has(id)?'after':'other'
  const color={other:'#90a0bb',before:'#3758df',after:'#00816f'}
  const markers=Object.keys(color).map(x=>`<marker id="arrow${x}" viewBox="0 0 9 10" refX="8.7" refY="5" markerWidth="10" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path fill="${color[x]}" d="M0 0L9 5L0 10L2.5 5Z"/></marker>`).join('')
  const strokes=model.edges.map(e=>{
    const rel=e.a===active?'after':e.b===active?'before':'other'
    const from=e.points[0]
    let x=from.x+W,y=from.cy
    let d='M'+x+' '+y
    for(const v of e.points.slice(1)){
      const nextX=v.x-(v.dummy?0:3),mid=(x+nextX)*.5
      d+=` C${mid} ${y} ${mid} ${v.cy} ${nextX} ${v.cy}`
      if(v.dummy){x=v.x+W;y=v.cy;d+=' H'+x}
    }
    return {rel,line:`<path data-from="${e.a}" data-to="${e.b}" class="flow ${rel}" d="${d}" stroke="${color[rel]}" marker-end="url(#arrow${rel})"/>`}
  })
  const paths=strokes.sort((a,b)=>Number(a.rel!=='other')-Number(b.rel!=='other')).map(e=>e.line).join('')
  const cards=model.groups.flat().filter(p=>!p.dummy).map(p=>{
    const id=p.id,g=stage(id),t=task(id)
    const checks=g&&recheckCount(list(id))
    const status=checks?'recheck':g?(approved(id)?'done':canAccept(id)?'review':'wait'):getStatus(t)
    const text=g?'Приёмка · '+g.name:t.title
    const ready=checks?'Перепроверить '+checks:g?(approved(id)?'Принята':canAccept(id)?'К приёмке':doneCount(list(id))+' / '+list(id).length):label[status]
    const extra=t&&!stage(t.lane)
    const relationship=role(id)
    const descr=[id,text,ready,g?'Все задачи вехи':extra?'Побочная дорожка '+lane(t.lane).name:'',relationship==='before'?'Условие выбранной задачи':relationship==='after'?'Зависит от выбранной задачи':'',!model.shown.has(id)&&!g?'За пределами выборки':''].filter(Boolean).join(' · ')
    const subtitle=`<span class="code">${g?icon('check')+' ':extra?icon('branch')+' ':''}${id}</span>${badge(status,ready)}`
    return btn(g?'gate':'choose',`<span class="nodehead">${subtitle}</span><span class="nodetext">${esc(text)}</span>${outline(t)}`,
      'node '+relationship+(g?' milestone':'')+(extra?' optional':'')+(!model.shown.has(id)&&!g?' context':''),
      id,`aria-label="${esc(descr)}" title="${esc(descr)}" aria-current="${id===active}" style="left:${p.x}px;top:${p.cy-H/2}px;width:${W}px;height:${H}px"`)
  }).join('')
  $('canvas').innerHTML=`<svg class="edges" aria-hidden="true" width="${model.w}" height="${model.h}"><defs>${markers}</defs>${paths}</svg>`+cards
  $('canvas').style.width=model.w+'px';$('canvas').style.height=model.h+'px'
}
function plotScale(at=null){
  if(!board.model)return
  const {w,h}=board.model,scale=board.scale
  const world=$('world'),canvas=$('canvas')
  const width=vp.clientWidth,height=vp.clientHeight
  const sx=at?Math.max(0,Math.ceil(at.x)):0,sy=at?Math.max(0,Math.ceil(at.y)):0
  // Keep the fractional remainder in the canvas position. Native scroll offsets
  // are integral on some screens. Near an edge allow space around the graph.
  const left=at?sx-at.x:Math.max(0,(width-w*scale)/2)
  const top=at?sy-at.y:Math.max(0,(height-h*scale)/2)
  world.style.width=Math.max(sx+width,Math.ceil(left+w*scale))+'px'
  world.style.height=Math.max(sy+height,Math.ceil(top+h*scale))+'px'
  canvas.style.transform='scale('+scale+')'
  canvas.style.left=left+'px'
  canvas.style.top=top+'px'
  if(at)vp.scrollTo(sx,sy)
  $('zoomLabel').textContent=Math.round(100*scale)+'%'
  const mesh=Math.max(14,18*scale)
  vp.style.backgroundSize=mesh+'px '+mesh+'px'
}
function centerOn(id){
  const p=board.model?.positions.get(id)
  if(!board.on||!p)return
  vp.scrollTo((p.x+W/2)*board.scale-vp.clientWidth/2,p.cy*board.scale-vp.clientHeight/2)
}
function resizeGraph(){
  if(!board.on||!board.model||!active||!vp.clientWidth||!vp.clientHeight)return
  if(board.auto||board.focus){
    const {w,h}=board.model
    const fit=Math.min(vp.clientWidth/w,vp.clientHeight/h)
    board.scale=board.auto?Math.min(1,fit):Math.min(1,Math.max(.76,fit))
  }
  plotScale()
  centerOn(active)
}
function tool(key,symbol,title){
  return btn(key,icon(symbol),'tool','',`title="${title}" aria-label="${title}"`)
}
function renderBoard(){
  document.body.classList.toggle('isBoard',board.on)
  document.body.classList.toggle('wideBoard',board.on&&board.full)
  document.querySelectorAll('[data-do="layout"]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.id==='board')===board.on)))
  const show=board.on&&!!active
  if(!show){board.full=false;document.body.classList.remove('wideBoard')}
  $('list').hidden=show
  $('board').hidden=!show
  const detail=$('detail')
  const target=board.on?$('inspector'):space
  if(detail.parentElement!==target)target.appendChild(detail)
  if(!show){board.model=null;board.signature='';$('canvas').replaceChildren();return}
  const visible=Array.from($('list').querySelectorAll('.row'),b=>b.dataset.id)
  $('inspector').hidden=!board.info
  const signature=[area,active,board.focus,board.info,visible.join(','),mode,board.full].join('|')
  const layoutChanged=board.signature!==signature
  board.signature=signature
  board.model=arrange(graphForBoard(visible))
  const t=task(active)
  const key=board.focus?'К общей схеме':'Только связи '+active
  const options=btn('local',icon('network')+key,'seg','',`aria-pressed="${board.focus}"`)
  const motion=Array.from(board.model.ids).some(k=>animatedState(task(k)))?motionButton():''
  const full=tool('expand',board.full?'close':'full',board.full?'Свернуть доску':'Развернуть доску')
  $('boardbar').innerHTML=`<div class="legend">${board.full&&mode!=='plan'?'<b class="sim">Пример</b>':''}<span class="before">${icon('right')} Условия</span><span class="after">${icon('right')} Зависимые задачи</span>${Array.from(board.model.ids).some(k=>task(k)&&!board.model.shown.has(k))?'<span class="outside">Пунктиром — для контекста</span>':''}</div><div class="boardopts">${motion}${options}${full}</div>`
  $('boardfoot').innerHTML=`<div class="selection"><span class="code">${active}</span><b>${esc(t.title)}</b>${badge(getStatus(t))}</div>${btn('info',board.info?'Закрыть карточку':'Карточка '+icon('right'),'primary')}`
  $('maptools').innerHTML=tool('out','minus','Уменьшить')+'<button id="zoomLabel" data-do="normal" title="Вернуть 100%. Для масштаба сведите или разведите пальцы над графом.">100%</button>'+tool('in','plus','Увеличить')+tool('fit','fit','Вписать граф')+tool('center','target','К выбранной задаче')
  drawGraph(board.model)
  if(layoutChanged)resizeGraph()
  else $('zoomLabel').textContent=Math.round(100*board.scale)+'%'
}
function runBoard(action,id){
  switch(action){
    case 'motion':{
      board.still=!board.still
      $('board').classList.toggle('still',board.still)
      const control=$('boardbar').querySelector('[data-do="motion"]')
      control.setAttribute('aria-pressed',String(!board.still))
      control.title=board.still?'Включить анимацию':'Отключить анимацию'
      break
    }
    case 'layout':
      board.on=id==='board';board.focus=false;board.info=false;board.full=false
      board.scale=1;board.auto=false;view='list';draw()
      break
    case 'choose':{
      const same=id===active
      if(!document.querySelector('#list .row[data-id="'+id+'"]')){
        area=task(id).lane;resetFilter()
      }
      if(same)board.info=true
      active=id;board.auto=false
      if(board.scale<.6||board.focus)board.scale=1
      draw()
      if(!board.info||!mobile())$('canvas').querySelector('[data-id="'+id+'"]')?.focus({preventScroll:true})
      break
    }
    case 'local':
      if(board.focus&&(filter!=='all'||$('query').value.trim())){area=task(active).lane;resetFilter()}
      board.focus=!board.focus;board.auto=false;board.scale=1
      draw();break
    case 'hideInfo':case 'info':
      board.info=action==='info'&&!board.info;draw()
      if(board.info)$('detail').focus({preventScroll:true})
      else vp.focus({preventScroll:true})
      break
    case 'expand':board.full=!board.full;draw();break
    case 'fit':board.auto=true;resizeGraph();break
    case 'center':board.auto=false;board.scale=1;plotScale();centerOn(active);break
    case 'normal':zoomBy(0);break
    case 'in':zoomBy(1.24);break
    case 'out':zoomBy(1/1.24);break
    default:return false
  }
  return true
}
function bindBoard(){
  bindZoom()
  new ResizeObserver(()=>{if(board.on&&board.model)resizeGraph()}).observe(vp)
  vp.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||e.button!==0||e.target.closest('button'))return
    vp.setPointerCapture(e.pointerId)
    board.move={x:e.clientX+vp.scrollLeft,y:e.clientY+vp.scrollTop}
    vp.classList.add('grabbing')
  })
  vp.addEventListener('pointermove',e=>{
    if(board.move&&vp.hasPointerCapture(e.pointerId))vp.scrollTo(board.move.x-e.clientX,board.move.y-e.clientY)
  })
  vp.addEventListener('lostpointercapture',()=>{board.move=null;vp.classList.remove('grabbing')})
  vp.addEventListener('scroll',()=>{vp.style.backgroundPosition=(-vp.scrollLeft)+'px '+(-vp.scrollTop)+'px'})
  document.addEventListener('keydown',e=>{
    if(!board.on||dialog.open)return
    if(e.key==='Escape'){
      if(board.info)runBoard('hideInfo')
      else if(board.full)runBoard('expand')
      else if(board.focus)runBoard('local')
    }
    if(vp.contains(e.target)&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
      if(e.key==='+'||e.key==='=')zoomBy(1.24)
      if(e.key==='-')zoomBy(1/1.24)
    }
  })
}
