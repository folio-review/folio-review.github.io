'use strict'
const desk=$('#desk')
const deskTabs=['overview','calendar','drafts','history','feedback']
const draftPrefix='folio:admin:draft:2:'
const workingKeys=new Map()
let blockedDrafts=new Set()
function drafts(){
  try{
    return Object.keys(localStorage).filter(k=>k.startsWith(draftPrefix)).map(k=>{
      try{return {...JSON.parse(localStorage.getItem(k)),key:k}}catch{return null}
    }).filter(r=>r?.id&&r.fields).sort((a,b)=>b.at-a.at)
  }catch{return []}
}
function draftBadge(){
  const n=drafts().length
  $('#draft-tab').textContent='Drafts'+(n?' · '+n:'')
}
function stash(id,fields,tab='bank'){
  try{
    const key=workingKeys.get(id)||draftPrefix+crypto.randomUUID()
    const record={id,fields,tab,at:Date.now(),rev:state.revision,selected:tab==='bank'?{}:{...selected}}
    localStorage.setItem(key,JSON.stringify(record))
    workingKeys.set(id,key)
    blockedDrafts.delete(id)
    draftBadge()
    return true
  }catch{blockedDrafts.add(id);return false}
}
function clearDraft(id){
  const key=workingKeys.get(id)
  if(key)try{localStorage.removeItem(key)}catch{}
  workingKeys.delete(id);blockedDrafts.delete(id);draftBadge()
}
function canLeaveCard(){
  return !dirty||!blockedDrafts.has(current?.id)||confirm('Browser storage is full. Leave without a draft?')
}
window.addEventListener('beforeunload',e=>{if(blockedDrafts.size){e.preventDefault();e.returnValue=true}})
window.addEventListener('storage',draftBadge)
const formatTime=t=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Shanghai',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const dom=(tag,cls,txt='')=>Object.assign(elem(tag,txt),{className:cls})
async function adminRead(query){
  const res=await folioRequest(api+(local?'?local-editor&':'?editor&')+query,{cache:'no-store',headers:local?{}:{Authorization:'Bearer '+sessionKey}})
  if(!res.ok)throw Error('Could not load this view. Refresh the editor.')
  return res.json()
}
function heading(title,caption){
  const row=dom('div','desk-heading'),text=dom('div','')
  text.append(elem('h1',title),elem('small',caption))
  row.append(text);desk.replaceChildren(row)
  return row
}
function card(title,parent=desk){
  const box=dom('section','desk-card')
  if(title)box.append(elem('h3',title))
  parent.append(box)
  return box
}
function line(parent,title,subtitle){
  const row=dom('div','desk-row'),detail=dom('div','')
  detail.append(elem('b',title),elem('small',subtitle))
  row.append(detail);parent.append(row)
  return row
}
function showRetention(out,stats){
  const pair=dom('div','desk-pair retention')
  out.append(pair)
  const streak=card('Current study streaks',pair)
  const totals=dom('div','streak-totals')
  for(const n of [2,3,7]){
    const group=dom('div','')
    group.append(elem('strong',stats.streaks[n]?.toLocaleString()??'—'),elem('span',n+'+ days'))
    totals.append(group)
  }
  streak.append(totals,elem('small','Answer a card or finish a lesson each day. Streaks through yesterday still count today.'))
  const rate=card('Return rate',pair)
  const summary=dom('div','return-summary')
  const value=stats.rate===null?'—':stats.rate.toLocaleString('en-US',{style:'percent',maximumFractionDigits:1})
  const period=stats.available===7?'Last 7 days':stats.first?'Since '+stats.first:'Waiting for visits'
  summary.append(elem('strong',value),elem('span',period))
  const detail=stats.available<2?'Available after two days of tracking.':!stats.visitors?'No visits in this period.':
    stats.returning.toLocaleString()+' of '+stats.visitors.toLocaleString()+' visitors used Folio on at least two different days.'
  rate.append(summary,elem('small',detail))
  pair.append(dom('small','retention-note',(stats.first?'Tracking started '+stats.first+'. ':'')+
    'Estimates group visits by study profile or browser. Streak groups overlap. A dash means there is not enough data.'))
}
async function overview(){
  const head=heading('Overview',new Date().toLocaleDateString('en-US',{timeZone:'Asia/Shanghai',weekday:'long',month:'long',day:'numeric'})+' · Shanghai time'+(local?' · Local data only':''))
  const actions=dom('div','overview-actions')
  actions.append(button('Calendar',()=>switchTo('calendar')),button('+ New review',async()=>{
    await switchTo('sprints')
    if(area==='sprints')newItem('SA')
  },'accent-btn'))
  head.append(actions)
  actions.prepend(button('Refresh',()=>showDesk('overview')))
  const out=dom('div','');desk.append(out)
  out.textContent='Loading activity…'
  const {rows,first,updated,retention}=await adminRead('usage')
  if(!out.isConnected)return
  const today=rows.at(-1)
  out.replaceChildren()
  const metrics=dom('div','numbers');out.append(metrics)
  for(const [label,key,sub] of [['Page views','views','Opens and reloads'],['Visitors','browsers','Estimated browsers'],['Studying','active','Active browsers'],['Answers','answers','Practice and sprints']]){
    const metric=card('',metrics)
    metric.append(elem('span',label),elem('strong',today[key].toLocaleString()),elem('small',sub))
  }
  if(retention)showRetention(out,retention)
  const upcoming=['sprints','features','events'].flatMap(group=>site[group].map(x=>({...x,group})))
  for(const [id,s] of Object.entries(site.seasons))upcoming.push({...s,id,group:'design',title:id==='christmas'?'Christmas theme':'New Year theme'})
  const list=upcoming.filter(x=>x.enabled&&(!x.end||x.end>nowLocal())).sort((a,b)=>Number(activeItem(b))-Number(activeItem(a))||a.start.localeCompare(b.start))
  if(list.length){
    const agenda=card('Activity schedule',out)
    agenda.classList.add('agenda')
    if(pendingSite)agenda.append(elem('small','Includes unsaved schedule changes.'))
    for(const x of list.slice(0,4)){
      const active=activeItem(x)
      const date=active?x.end:x.start
      const note=date?(active?'Ends ':'Starts ')+formatTime(Date.parse(date+':00+08:00')):'No end date'
      const row=line(agenda,x.title||'Untitled',note)
      row.prepend(dom('span',active?'is-active':'is-next',active?'Active':'Scheduled'))
      row.append(button('Edit',()=>{selected[x.group]=x.id;switchTo(x.group)}))
    }
  }
  const pair=dom('div','desk-pair');out.append(pair)
  const chart=card('Last 7 days',pair)
  const switcher=dom('div','desk-filters'),bars=dom('div','bars')
  chart.append(switcher,bars)
  function plot(key){
    bars.replaceChildren()
    const max=Math.max(1,...rows.map(d=>d[key]))
    for(const day of rows){
      const recorded=first&&day.day>=first
      const unit=dom('div','bar-unit'),track=dom('div','bar-track'),fill=dom('div','bar-fill')
      fill.style.height=100*day[key]/max+'%'
      track.append(fill)
      unit.append(elem('b',recorded?day[key]:'–'),track,elem('small',day.day.slice(5).replace('-','/')))
      bars.append(unit)
    }
    for(const b of switcher.children)b.setAttribute('aria-pressed',String(b.value===key))
  }
  for(const [key,title] of Object.entries({views:'Views',active:'Studying',answers:'Answers'})){
    const b=button(title,()=>plot(key));b.value=key;switcher.append(b)
  }
  plot('views')
  chart.append(elem('small',updated?'Last activity · '+formatTime(updated)+' · – before first activity':'No visits recorded yet.'))
  const top=card('Popular subjects',pair)
  top.append(elem('small','Answers, completed lessons and review opens · 7 days'))
  const totals=catalog.names.map((name,i)=>({name,total:i===3?0:rows.reduce((sum,d)=>sum+(d.subjects[i]||0)+(i===2?d.subjects[3]||0:0),0)})).filter(x=>x.total).sort((a,b)=>b.total-a.total)
  if(!totals.length)top.append(dom('p','empty','Subject activity will appear after someone studies.'))
  for(const item of totals){
    const rank=line(top,item.name,'')
    rank.append(elem('strong',item.total))
    const meter=dom('div','meter');meter.style.width=(100*item.total/totals[0].total)+'%';top.append(meter)
  }
  const detail=card('Today · '+today.day,out)
  line(detail,today.lessons+' lessons completed  ·  '+today.reviews+' temporary review opens','Visitors are daily browser estimates, not logins. One person can use more than one device. Previews, offline sessions and opted-out browsers are excluded. Counts may take a few seconds to update.')
  detail.append(button('Activity calendar →',()=>switchTo('calendar'),'accent-btn'),button('Christmas preview ↗',()=>window.open('/?theme=christmas','_blank','noopener')),button('New Year preview ↗',()=>window.open('/?theme=newyear','_blank','noopener')))
}
let focusDate=nowLocal().slice(0,10)
function calendar(){
  const head=heading('Activity calendar','Shanghai time · includes your current site draft')
  head.append(button('Today',()=>{focusDate=nowLocal().slice(0,10);calendar()}),button('+ Add activity',()=>{
    const dialog=elem('dialog','')
    dialog.className='activity-picker'
    dialog.append(elem('h2','Add activity'),elem('p',focusDate+' · Shanghai time'))
    for(const [kind,title,tab] of [['finals','Finals Sprint','features'],['note','Homepage notice','features'],['晨测','语文晨测','sprints'],['SA','SA review','sprints'],['Custom','Custom review','sprints'],['open','Pop-up','events'],['logo','Easter egg','events']]){
      dialog.append(button(title,async()=>{
        dialog.close()
        await switchTo(tab)
        if(area===tab){newItem(kind,0,focusDate);window.scrollTo(0,0)}
      }))
    }
    dialog.append(button('Cancel',()=>dialog.close()))
    dialog.onclose=()=>dialog.remove()
    document.body.append(dialog);dialog.showModal()
  },'accent-btn'))
  const monthDate=new Date(focusDate.slice(0,7)+'-01T00:00:00Z')
  const items=[]
  for(const group of ['events','sprints','features'])for(const x of site[group])items.push({...x,group})
  for(const [key,s] of Object.entries(site.seasons||seasonDefaults))items.push({...s,id:key,title:key==='christmas'?'Christmas':'New Year',group:'design'})
  const tag=x=>x.group==='features'?featureKinds[x.kind]:x.group==='design'?'Theme':x.group==='sprints'?x.mode:triggers[x.trigger]
  const when=x=>(x.start?.replace('T',' ')||'Now')+' → '+(x.end?.replace('T',' ')||'No end date')
  const visible=(x,d)=>x.enabled&&(!x.start||x.start.slice(0,10)<=d)&&(!x.end||x.end>d+'T00:00')
  const conflicts=(x,y)=>x.enabled&&y.enabled&&x.group!=='features'&&x.group===y.group&&(x.group!=='events'||x.trigger===y.trigger&&x.keyword.trim().toLowerCase()===y.keyword.trim().toLowerCase())&&(!x.end||!y.start||x.end>y.start)&&(!y.end||!x.start||y.end>x.start)
  const pair=dom('div','desk-pair');desk.append(pair)
  const month=card('',pair),bar=dom('div','month-head')
  const move=n=>{monthDate.setUTCMonth(monthDate.getUTCMonth()+n);focusDate=monthDate.toISOString().slice(0,10);calendar()}
  bar.append(button('‹',()=>move(-1)),elem('h3',monthDate.toLocaleString('en-US',{timeZone:'UTC',month:'long',year:'numeric'})),button('›',()=>move(1)))
  const grid=dom('div','month-grid')
  month.append(bar,grid)
  for(const name of ['M','T','W','T','F','S','S'])grid.append(elem('small',name))
  for(let i=0;i<(monthDate.getUTCDay()+6)%7;i++)grid.append(elem('span',''))
  for(let i=1;i<=31;i++){
    const d=new Date(monthDate);d.setUTCDate(i)
    if(d.getUTCMonth()!==monthDate.getUTCMonth())break
    const day=d.toISOString().slice(0,10)
    const pick=button(i,()=>{focusDate=day;calendar()})
    pick.setAttribute('aria-pressed',String(day===focusDate))
    pick.setAttribute('aria-label',day)
    if(day===nowLocal().slice(0,10))pick.setAttribute('aria-current','date')
    const dots=dom('div','dots')
    for(const group of new Set(items.filter(x=>visible(x,day)).map(x=>x.group)))dots.append(dom('i',group))
    pick.append(dots);grid.append(pick)
  }
  const legend=dom('div','dots legend')
  for(const [k,v] of Object.entries({features:'Homepage',sprints:'Review',events:'Pop-up / egg',design:'Theme'}))legend.append(dom('i',k),elem('small',v))
  month.append(legend)
  const day=card(new Date(focusDate+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'short',day:'numeric'}),pair)
  async function jump(x){
    selected[x.group]=x.id
    await switchTo(x.group)
    window.scrollTo(0,0)
  }
  function show(parent,x){
    const row=line(parent,x.title||'Untitled',tag(x)+' · '+when(x))
    row.append(button('Edit',()=>jump(x)))
  }
  const chosen=items.filter(x=>visible(x,focusDate))
  if(!chosen.length)day.append(dom('p','empty','No activities on this day.'))
  for(const x of chosen)show(day,x)
  const warnings=[]
  for(const [i,x] of items.entries())for(const y of items.slice(i+1))if(conflicts(x,y))warnings.push([x,y])
  if(warnings.length){
    const alerts=card('Overlapping schedules',desk)
    for(const [x,y] of warnings)line(alerts,x.title+' + '+y.title,x.group==='events'?'First matching pop-up takes priority.':'Check the start and end times.').append(button('Edit',()=>jump(x)))
  }
  const all=card('All activities')
  for(const item of items.sort((a,b)=>a.start.localeCompare(b.start))){
    show(all,{...item,title:(!item.enabled?'Paused · ':item.end&&item.end<=nowLocal()?'Ended · ':'')+item.title})
  }
}
async function recover(record){
  const isSite=record.id==='@site'
  if(isSite&&pendingSite&&!confirm('Open this version instead? The current draft stays in Drafts.'))return
  if(record.key)workingKeys.set(record.id,record.key)
  else workingKeys.delete(record.id)
  if(isSite){
    site=normalizeSite(deep(record.fields||baseSite))
    selected=record.selected||{}
    await switchTo(record.tab||'design')
    message('Draft loaded. Saving replaces the website settings, new questions, pop-ups and temporary reviews together.')
  }else{
    const r=catalog.rows.find(x=>x.id===record.id)
    if(!r)throw Error('This entry is no longer available.')
    await switchTo('bank')
    $('#subject').value='';$('#kind').value='';$('#search').value=''
    render(r,false,{...r.fields,...record.fields})
    changed()
    status('Draft loaded. Check this entry before saving.')
  }
}
function showDrafts(){
  heading('Drafts','Stored in this browser only. Save changes in the editor to apply a draft.')
  const rows=drafts(),list=card('')
  if(!rows.length)list.append(dom('p','empty','No unsaved drafts on this browser.'))
  for(const d of rows){
    const title=d.id==='@site'?'Website · '+titles[d.tab]:d.fields.t||d.id
    const row=line(list,title,formatTime(d.at)+' · based on revision '+d.rev+(d.rev!==state.revision?' · newer edits may exist':''))
    row.append(button('Open',()=>recover(d),'accent-btn'),button('Discard',()=>{
      if(!confirm('Discard this browser draft?'))return
      if(workingKeys.get(d.id)===d.key){
        clearDraft(d.id)
        if(d.id==='@site'){site=normalizeSite(deep(state.changes['@site']||baseSite));pendingSite=false}
      }else localStorage.removeItem(d.key)
      draftBadge();showDrafts()
    }))
  }
}
async function versions(){
  heading('Version history','Up to 20 recent saves · restore into a draft first. Only Save changes applies it.')
  const list=card('')
  const {history}=await adminRead('history')
  if(!history.length)list.append(dom('p','empty','History starts with your next save.'))
  for(const entry of history){
    const r=catalog.rows.find(x=>x.id===entry.id)
    const fields=entry.fields.map(k=>titles[k]||labels[k]||k).join(', ')
    const row=line(list,'#'+entry.revision+' · '+(r?r.t:'Website'),formatTime(entry.at)+' · '+fields)
    row.append(button('Open previous version',async()=>{
      try{
        const prior=await adminRead('prior='+entry.revision)
        if(entry.id==='@site')prior.tab=entry.fields.find(k=>['features','events','extras','sprints','subjects'].includes(k))||'design'
        await recover(prior)
      }catch(e){row.append(elem('small',e.message))}
    }))
  }
}
async function showFeedback(){
  heading('Feedback','Latest 100 messages · student feedback is private')
  const list=card('')
  const res=await folioRequest('/feedback',{headers:{Authorization:'Bearer '+sessionKey},cache:'no-store'})
  if(!res.ok)throw Error('Could not load feedback.')
  const items=await res.json()
  if(!items.length)list.append(dom('p','empty','No messages yet.'))
  for(const item of items)line(list,formatTime(item.at)+(item.rating?' · '+item.rating+'/5':''),item.message||'Rating only')
}

async function showDesk(tab){
  try{await ({overview,calendar,drafts:showDrafts,history:versions,feedback:showFeedback})[tab]()}
  catch(e){if(area===tab)desk.append(elem('p',e.message))}
}
async function readyDesk(){
  draftBadge()
  await switchTo('overview')
}
if(state&&catalog&&current)readyDesk()

