'use strict'
const panel=$('#controls'),frame=$('#preview'),saveSite=$('#apply'),areas=$('#areas')
let site,baseSite,area='bank',pendingSite=false,undoStack=[],selected={},lastPreview,selectedEdit
const deep=x=>structuredClone(x)
const stamp=()=>crypto.randomUUID().slice(0,12)
const nowLocal=(days=0)=>new Date(Date.now()+28800000+days*86400000).toISOString().slice(0,16)
const cleanSite=()=>JSON.stringify(site)===JSON.stringify(normalizeSite(deep(state.changes['@site']||baseSite)))
const authGroup=$('#auth'),authHome=authGroup.parentElement
const cardIds=()=>new Set(catalog.rows.filter(r=>r.fields.q).map(r=>r.id))
const featureKinds={finals:'Finals Sprint',note:'Notice',rescue:'Exam Rescue',mixed:'Quick 5',learn:'Lessons',glossary:'Glossary',mistakes:'Mistakes',link:'External link'}
const titles={features:'Feature studio',subjects:'Subjects',sprints:'Temporary review',events:'Pop-ups & eggs',extras:'New questions',design:'Website'}
const triggers={open:'When Folio opens',logo:'Tap the logo 3 times',search:'Search a secret word',round:'Finish a round',perfect:'Perfect round',wrong:'Miss a question',streak:'Open day streak',footer:'Tap footer credit',island:'Enter Island'}
function message(value,bad=false){
  $('#message').textContent=value
  $('#message').classList.toggle('error',bad)
}
function markSite(){
  pendingSite=!cleanSite()
  saveSite.disabled=!pendingSite
  $('#undo').disabled=!pendingSite&&!undoStack.length
  if(pendingSite){
    const ok=stash('@site',site,area)
    message(ok?'Draft saved in this browser.':'Browser storage full. Keep this page open.',!ok)
  }else message('')
}
function button(title,fn,cls=''){
  const b=elem('button',title)
  b.type='button';b.onclick=fn;b.className=cls
  return b
}
function part(title){
  const section=elem('div','')
  section.className='group'
  section.append(elem('h3',title))
  panel.append(section)
  return section
}
function field(parent,obj,key,title,kind='text',options=null,update=null){
  const label=elem('label',title)
  const x=document.createElement(options?'select':kind==='long'?'textarea':'input')
  const check=kind==='checkbox'
  if(options)for(const [k,v] of Object.entries(options))x.add(new Option(v,k))
  else if(kind==='long')x.rows=3
  else x.type=kind
  if(check){x.checked=obj[key];label.className='toggle'}
  else x.value=obj[key]??''
  x.oninput=()=>{
    obj[key]=check?x.checked:typeof obj[key]==='number'?Number(x.value):x.value
    markSite()
    if(update)update(obj[key])
  }
  if(check)label.prepend(x);else label.append(x)
  parent.append(label)
  return x
}
function picture(target,obj,key,title,updated=null){
  const input=field(target,obj,key,title+' · HTTPS URL or file')
  if(updated)input.onchange=()=>updated(obj[key])
  if(obj[key].startsWith('data:')){input.value='';input.placeholder='Image attached · replace or remove'}
  const upload=document.createElement('input')
  upload.type='file';upload.accept='image/png,image/jpeg,image/gif,image/webp'
  upload.onchange=()=>{
    const file=upload.files[0]
    if(!file)return
    if(file.size>290000){message('Use a PNG, JPG, GIF or WebP under 290 KB, or enter an HTTPS URL.',true);return}
    const reader=new FileReader()
    reader.onload=()=>{obj[key]=reader.result;if(updated)updated(obj[key]);else{markSite();draw()}}
    reader.readAsDataURL(file)
  }
  target.append(upload)
  if(obj[key])target.append(button('Remove image',()=>{obj[key]='';if(updated)updated('');else{markSite();draw()}}))
}
function reviewTemplate(kind){
  const chinese=kind==='晨测'
  return {subject:chinese?0:4,title:chinese?'语文晨测':kind==='SA'?'Economics SA review':'Quick review',foot:chinese?'仅供参考':'For reference only.'}
}
function deliveryMode(target,item){
  const initial=item.mode
  field(target,item,'mode','投放类型','',{SA:'SA 限时突击',晨测:'晨测'},mode=>{
    // Only switch the starter template on a blank review. Keep authored material intact.
    const before=reviewTemplate(initial)
    if(!item.picks.length&&!item.questions.length&&!item.body&&!item.excerpt&&
      Object.keys(before).every(key=>item[key]===before[key]))Object.assign(item,reviewTemplate(mode))
    markSite()
    draw()
  })
  target.append(elem('small','普通版和联动版同步显示。活动重叠时合并为一个入口，点击后按截止时间选择。语数英面向全员，其他科目按选课显示。'))
}
function newItem(kind,subject=0,day=''){
  const id=stamp()
  let obj={id,enabled:true,start:'',end:'',title:'',body:''}
  if(area==='features')Object.assign(obj,{kind,title:featureKinds[kind],action:kind==='note'?'':kind==='finals'?'Choose a subject':'Open',url:''})
  if(area==='events')Object.assign(obj,{trigger:kind,frequency:kind==='open'?'once':'always',keyword:'',image:'',action:'Got it',url:'',title:kind==='open'?'What’s new':'You found a secret!'})
  if(area==='sprints'){
    Object.assign(obj,reviewTemplate(kind),{mode:kind,end:nowLocal(1),excerpt:'',picks:[],questions:[]})
  }
  if(area==='extras')obj={id,subject,level:subject===1?'Standard':subject===4?'G10':'shared',title:'',unit:'',enabled:true,q:'',a:'',l:'',kind,source:''}
  if(day){
    obj.start=day+'T00:00'
    obj.end=new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,16)
  }
  site[area].unshift(obj)
  selected[area]=id
  markSite();draw()
}
function dates(target,item){
  field(target,item,'enabled','Show on site','checkbox')
  field(target,item,'title','Title')
  field(target,item,'body','Message or instructions','long')
  target.append(elem('small','Shanghai time · leave the start empty for immediate access.'))
  const range=elem('div','');range.className='times';target.append(range)
  field(range,item,'start','Starts','datetime-local')
  field(range,item,'end',area==='sprints'?'Ends · required':'Ends · optional','datetime-local')
}
function menu(){
  const section=part('Create')
  if(area==='features'){
    section.append(elem('p','Add a homepage feature. Set its dates below, then preview it even before it goes live.'))
    for(const [tab,kind,label] of [['events','open','Pop-up'],['events','logo','Easter egg'],['sprints','SA','Temporary review']]){
      section.append(button('+ '+label,async()=>{await switchTo(tab);if(area===tab)newItem(kind)},'small-action'))
    }
  }
  const options=area==='features'?Object.fromEntries(Object.entries(featureKinds).map(([k,v])=>[k,'+ '+v])):area==='events'?{open:'+ New pop-up',logo:'+ New Easter egg'}:area==='sprints'?{晨测:'+ 语文晨测',SA:'+ SA',Custom:'+ Custom'}:{Practice:'+ Practice',Definition:'+ Definition'}
  for(const [value,label] of Object.entries(options))section.append(button(label,()=>newItem(value),'small-action'))
  const all=site[area]
  if(!all.length){
    section.append(elem('p',area==='events'?'Choose a trigger, set how often it appears, and preview before saving. The original arrest pop-up stays available.':area==='sprints'?'Create a timed review with a direct link and QR code. After it ends, the link returns to the homepage.':area==='features'?'No homepage features yet.':'Add a new entry to the student bank. You can pause or edit it here at any time.'))
    return
  }
  const item=all.find(x=>x.id===selected[area])||all[0]
  selected[area]=item.id
  const choose=elem('select','')
  choose.setAttribute('aria-label','Choose an item')
  all.forEach(x=>choose.add(new Option((!x.enabled?'Paused':activeItem(x)?'Active':x.start&&x.start>nowLocal()?'Scheduled':'Ended')+' · '+(area==='sprints'?x.mode+' · ':'')+(x.title||'Untitled'),x.id)))
  choose.value=item.id
  choose.onchange=()=>{selected[area]=choose.value;draw();preview(all.find(x=>x.id===choose.value))}
  section.append(choose)
  const target=part(area==='events'?(item.trigger==='open'?'Pop-up':'Easter egg'):area==='sprints'?item.mode:area==='features'?featureKinds[item.kind]:item.kind)
  if(area==='sprints'&&isCardReview(item))deliveryMode(target,item)
  if(area!=='extras')dates(target,item)
  if(area==='features'){
    if(item.kind!=='note')field(target,item,'action','Button text')
    if(item.kind==='link')field(target,item,'url','Destination · HTTPS')
    if(item.kind==='finals')target.append(elem('small','Includes all school subjects and follows each student’s course level. The end time is exclusive.'))
  }else if(area==='events'){
    field(target,item,'trigger','Trigger','',triggers,draw)
    if(item.trigger==='search')field(target,item,'keyword','Secret glossary word')
    field(target,item,'frequency','Show','',{once:'Once per browser',daily:'Once a day',always:'Every trigger'})
    const tray=elem('div','')
    tray.className='sticker-tray'
    for(const [path,name] of Object.entries(stickerNames)){
      const pick=button('',()=>{item.image=item.image===path?'':path;markSite();draw()})
      pick.title=name
      if(name.startsWith('Island'))pick.className='island-choice'
      pick.setAttribute('aria-label',name)
      pick.setAttribute('aria-pressed',String(item.image===path))
      const img=document.createElement('img')
      img.alt='';img.src=path;img.loading='lazy'
      pick.append(img);tray.append(pick)
    }
    target.append(elem('small','Choose a sticker · Island images only appear in that edition.'),tray)
    if(item.image in stickerNames)target.append(elem('small',stickerNames[item.image]+' · select again to remove.'))
    else picture(target,item,'image','Image')
    field(target,item,'action','Button text')
    field(target,item,'url','Button link · optional HTTPS')
    target.append(elem('small','The first eligible pop-up wins. Use Move to top to give one priority.'))
  }else{
    field(target,item,'subject','Subject','',Object.fromEntries(site.subjects.flatMap((s,i)=>i===3?[]:[[i,s.name]])),()=>{
      if(area==='extras'&&!Object.hasOwn(levelsFor(item.subject),item.level))item.level=item.subject===1?'Standard':'shared'
      markSite();draw()
    })
    if(area==='sprints')review(item)
    else{
      field(target,item,'enabled','Show in bank','checkbox')
      const level=field(target,item,'level','Level','',levelsFor(item.subject),item.subject===4?()=>draw():null)
      level.value=item.level||'shared'
      field(target,item,'title','Title or term')
      const units=item.level==='G10'?g10EconUnits:ibEconUnits
      if(item.subject===4&&!units.includes(item.unit))item.unit=units[0]
      field(target,item,'unit','Unit','',item.subject===4?Object.fromEntries(units.map(u=>[u,u])):null)
      field(target,item,'q','Question','long')
      field(target,item,'a',item.kind==='Definition'?'Definition':'Answer','long')
      field(target,item,'l',item.kind==='Definition'?'Example':'Lesson','long')
      field(target,item,'source','HTTPS source'+(item.kind==='Definition'?' · required':' · optional'))
    }
  }
  const end=part('Manage')
  end.append(button('Preview',()=>preview(item),'small-action'),button('Duplicate',()=>{
    const copy={...deep(item),id:stamp(),enabled:false,title:item.title+' (copy)'}
    all.unshift(copy);selected[area]=copy.id;markSite();draw()
  }),button('Move to top',()=>{all.splice(all.indexOf(item),1);all.unshift(item);markSite();draw()}),button('Remove',()=>{
    if(!confirm('Remove this item from the draft?'))return
    all.splice(all.indexOf(item),1);markSite();draw()
  },'danger'))
}
function review(item){
  const cn=item.subject===0
  const deck=isCardReview(item)
  const section=part(cn?'复习内容':'Study material')
  if(deck)section.append(elem('p',cn?'手写题和题库选题会自动生成复习卡片。':'Each prompt and bank selection becomes a review card.'))
  field(section,item,'excerpt',cn?'原文选段（可选）':'Passage or notes · optional','long')
  field(section,item,'foot',cn?'底部说明':'Footer')
  const bank=part((cn?'从题库选题 · ':'Pick from the bank · ')+item.picks.length)
  const search=document.createElement('input')
  search.type='search';search.placeholder=cn?'搜索课文或题目':'Search title or question'
  const list=elem('div','');list.className='pick-list'
  function load(){
    list.replaceChildren()
    for(const row of bankRows(site)){
      if(row.custom&&!row.enabled&&!item.picks.includes(row.id))continue
      const data={...row.fields,...state.changes[row.id]}
      if(!data.q||row.s!==item.subject&&!item.picks.includes(row.id)||![data.t,data.q,data.u].join(' ').toLowerCase().includes(search.value.toLowerCase()))continue
      const label=elem('label',data.t+' · '+data.q.slice(0,68)),input=document.createElement('input')
      input.type='checkbox';input.checked=item.picks.includes(row.id)
      input.onchange=()=>{
        item.picks=input.checked?[...item.picks,row.id]:item.picks.filter(id=>id!==row.id)
        markSite()
        bank.querySelector('h3').textContent=(cn?'从题库选题 · ':'Pick from the bank · ')+item.picks.length
      }
      label.prepend(input);list.append(label)
    }
  }
  search.oninput=load;bank.append(search,list);load()
  const listBox=part((deck?(cn?'自编卡片':'Custom cards'):(cn?'临时题':'Review questions'))+' · '+item.questions.length)
  listBox.classList.add('review-list')
  const find=elem('input','')
  find.type='search'
  find.placeholder=cn?'搜索题型、题目或答案':'Find a section, question or answer'
  find.setAttribute('aria-label',find.placeholder)
  listBox.append(find)
  const none=elem('p',cn?'没有匹配的题目':'No matching questions.')
  none.hidden=true
  find.oninput=()=>{
    const search=find.value.toLowerCase().trim()
    let matches=0
    Array.from(listBox.querySelectorAll('details')).forEach((d,i)=>{
      const q=item.questions[i]
      d.hidden=![q.group,q.q,q.a].join(' ').toLowerCase().includes(search)
      if(!d.hidden)matches++
    })
    none.hidden=matches>0
  }
  listBox.append(none)
  item.questions.forEach((q,i)=>{
    const group=elem('details',''), summary=elem('summary','')
    const label=elem('small',''),question=elem('span','')
    summary.append(label,question)
    const caption=()=>{
      label.textContent=(i+1)+' · '+q.group
      question.textContent=q.q.split('\n')[0]||(cn?'填写题目':'New question')
    }
    caption()
    group.append(summary)
    group.open=!q.q
    listBox.append(group)
    field(group,q,'group',cn?'题型':'Section','text',null,caption)
    field(group,q,'q',cn?'题目':'Prompt','long',null,caption)
    if(deck)field(group,q,'hint',cn?'提示（可选）':'Hint · optional')
    field(group,q,'a',cn?'参考答案':'Answer or framework','long')
    group.append(button(cn?'移除':'Remove',()=>{item.questions.splice(i,1);markSite();draw()}))
  })
  const buttons=part(deck?(cn?'添加卡片':'New review card'):(cn?'添加临时题':'New review-only question'))
  listBox.before(buttons)
  for(const group of cn?['默写填空','字词解释','简答题','自定义']:['Definition','Short answer','10-mark outline','Custom']){
    buttons.append(button('+ '+group,()=>{
      item.questions.push({group,q:'',a:''});markSite();draw()
      const inputs=panel.querySelectorAll('.review-list details:last-child textarea')
      inputs[inputs.length-2].focus()
    },'small-action'))
  }
  const share=part(cn?'直达链接和二维码':'Direct link & QR')
  bank.before(share)
  let link
  try{link=new URL(site.link)}catch{share.append(elem('p','Set an HTTPS homepage in Website.'));return}
  link.hash='sa-'+item.id
  const address=link.href
  const input=document.createElement('input')
  input.value=address;input.readOnly=true;input.onclick=()=>input.select()
  share.append(input)
  share.append(elem('small',local?'Local preview only. The public link and QR will work after this review is saved on the live site.':'The link works during the active review window after saving.'))
  if(address.length>900)return
  const qr=qrcode(0,'M')
  qr.addData(address);qr.make()
  const n=qr.getModuleCount(),scale=Math.ceil(860/(n+8))
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=(n+8)*scale
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#13191a'
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)
  const a=elem('a',cn?'下载二维码 PNG':'Download QR · PNG')
  a.download='Folio-'+item.id+'.png';a.href=canvas.toDataURL()
  share.append(canvas,a,button(cn?'复制链接':'Copy link',async()=>{try{await navigator.clipboard.writeText(address);message('Link copied')}catch{input.select()}}))
}
function lobbyEditor(){
  const group=part('Arknights · Lobby background')
  group.id='lobby-settings'
  group.append(elem('p','Choose a fixed background for the crossover homepage. Only saved changes reach students.'))
  const choices=elem('div','')
  choices.className='lobby-choices'
  const actions=elem('div','')
  function showLobby(focus=false){
    const issue=validateSite(site,cardIds())
    if(issue){message(issue,true);return}
    const api=frame.contentWindow?.folioPreview
    if(!focus&&$('#view').value==='enterIsland'&&api?.paintLobby&&frame.contentDocument.querySelector('#deck.lobby:not([hidden])')){
      api.paintLobby(site.lobby,site.scene)
    }else{
      $('#view').value='enterIsland'
      preview(null,focus)
    }
  }
  function choose(source){
    site.lobby=lobbyDefaults(source)
    markSite()
    draw()
    showLobby()
  }
  for(const [key,title] of [['scene','Ruins'],['atlas','Atlas'],['paperart','Artwork'],['custom','Custom']]){
    const b=button(title,()=>choose(key))
    b.dataset.art=key
    b.disabled=key==='custom'&&!site.scene
    b.setAttribute('aria-pressed',String(site.lobby.source===key))
    choices.append(b)
  }
  group.append(choices)
  fillLobbyThumbnails()
  const file=elem('details','')
  file.append(elem('summary','Custom image'))
  file.open=site.lobby.source==='custom'
  picture(file,site,'scene','Background',value=>choose(value?'custom':'scene'))
  file.append(elem('small','JPG, PNG, WebP or GIF up to 290 KB. A landscape image works best.'))
  group.append(file)
  for(const [key,name,min,max] of [['x','Horizontal',0,100],['y','Vertical',0,100],['zoom','Zoom',100,180],['brightness','Brightness',30,125]]){
    const label=elem('label',name),out=elem('output',site.lobby[key]+'%'),input=document.createElement('input')
    label.className='lobby-range'
    Object.assign(input,{type:'range',min,max,value:site.lobby[key]})
    input.setAttribute('aria-label',name)
    input.oninput=()=>{
      site.lobby[key]=input.valueAsNumber
      out.textContent=input.value+'%'
      markSite()
      showLobby()
    }
    label.append(input,out);group.append(label)
  }
  actions.append(button('Preview lobby',()=>showLobby(true),'small-action'),button('Restore original',()=>choose('scene')))
  group.append(actions)
}
function fillLobbyThumbnails(){
  const win=frame.contentWindow
  if(!win?.folioPreview)return
  const vars=win.getComputedStyle(win.document.documentElement)
  for(const b of panel.querySelectorAll('.lobby-choices button')){
    if(b.querySelector('canvas'))continue
    const key=b.dataset.art
    const src=key==='custom'?site.scene:vars.getPropertyValue('--'+key)
    const data=src.match(/data:(image\/(?:jpeg|png|gif|webp));base64,([a-zA-Z0-9+/=]+)/)
    if(!data){
      if(key==='custom'&&site.scene)b.classList.add('has-link')
      continue
    }
    const canvas=document.createElement('canvas')
    canvas.setAttribute('aria-hidden','true')
    canvas.width=400;canvas.height=170
    b.prepend(canvas)
    const bytes=Uint8Array.from(atob(data[2]),c=>c.charCodeAt(0))
    createImageBitmap(new Blob([bytes],{type:data[1]})).then(img=>{
      const scale=Math.max(canvas.width/img.width,canvas.height/img.height)
      const w=img.width*scale,h=img.height*scale
      canvas.getContext('2d').drawImage(img,(canvas.width-w)/2,(canvas.height-h)/2,w,h)
      img.close()
    }).catch(()=>canvas.remove())
  }
}
function design(){
  lobbyEditor()
  const holiday=part('Seasonal editions')
  holiday.append(elem('small','Shanghai time · ends at the time shown. Preview works outside the scheduled dates.'))
  site.seasons??=deep(seasonDefaults)
  for(const [id,title] of [['christmas','Christmas'],['newyear','New Year']]){
    const schedule=site.seasons[id]
    field(holiday,schedule,'enabled',title,'checkbox')
    const range=elem('div','');range.className='times';holiday.append(range)
    field(range,schedule,'start','Starts','datetime-local')
    field(range,schedule,'end','Ends','datetime-local')
    holiday.append(button('Preview '+title,()=>{$('#view').value=id;preview()},'small-action'))
  }
  const group=part('Site settings')
  field(group,site,'title','Browser title')
  field(group,site,'link','Public homepage · share & QR links')
  field(group,site,'legacy','Keep the original arrest pop-up on first visit','checkbox')
  const invite=part('WeChat beta group')
  field(invite,site.invite,'enabled','Show Join us beside Folio ID in the footer','checkbox')
  field(invite,site.invite,'end','Hide at · Shanghai time','datetime-local')
  picture(invite,site.invite,'image','Replacement group QR code')
  invite.append(elem('small','The original code expires on 24 Dec 2026. Upload a new QR image (up to 290 KB) and update the closing time to renew it.'))
  const theme=part('Theme')
  for(const [k,label] of Object.entries({hero:'Review banner',paper:'Page',ink:'Text',accent:'Accent'}))field(theme,site,k,label,'color')
  picture(theme,site,'banner','Review banner artwork')
  const copy=part('Edit on the page')
  copy.append(elem('p','Turn on click editing, then select a label or image in the preview. Text edits apply to matching labels across the site. Turn it off to navigate.'))
  const order=site.replacements.slice().reverse()
  for(const r of order){
    const card=elem('div','');card.className='copy-row'
    field(card,r,'to',r.kind+' · '+r.from.slice(0,85),r.kind==='text'?'long':'text')
    card.append(button('Reset',()=>{site.replacements.splice(site.replacements.indexOf(r),1);markSite();draw()}))
    copy.append(card)
    if(r===selectedEdit)queueMicrotask(()=>{card.querySelector('input,textarea').focus();selectedEdit=null})
  }
}
function manageSubjects(){
  const sub=part('Subjects & courses')
  const add=button('+ Add subject',()=>{
    const index=site.subjects.length
    selected.subjects=index
    site.subjects.push({name:'New subject '+(index+1),course:'IB',label:'New subject',track:'both'})
    markSite();draw()
    const name=panel.querySelector('details[open] input')
    name.focus();name.select()
  },'small-action')
  add.disabled=site.subjects.length>=128
  sub.append(add,elem('p','Choose SL + HL for a level switch. Shared questions appear in both levels. No levels shows every question.'))
  site.subjects.forEach((s,i)=>{
    if(i===3)return
    const d=elem('details',''),title=elem('summary',s.name)
    d.open=selected.subjects===i
    d.append(title)
    field(d,s,'name','Name','text',null,v=>{title.textContent=v||'Untitled'})
    field(d,s,'course','Course')
    field(d,s,'label','Island label')
    if(i===1)d.append(elem('p','G10 Mathematics · Core / Standard / Honors. Set the course on each question.'))
    else if(i===4)d.append(elem('p','G10 / IB SL / IB HL. Shared IB questions stay in the two IB courses.'))
    else{
    const track=field(d,s,'track','Levels','',{standard:'No levels',both:'SL + HL',SL:'SL only',HL:'HL only'})
    track.value=s.track||(i===4?'both':'standard')
    }
    for(const kind of ['Practice','Definition'])d.append(button('+ '+kind,async()=>{
      selected.subjects=i
      await switchTo('extras')
      if(area==='extras')newItem(kind,i)
    },'small-action'))
    if(i>=11&&i===site.subjects.length-1&&i>=(state.changes['@site']?.subjects.length||11)){
      d.append(button('Remove new subject',()=>{
        if([...site.extras,...site.sprints].some(x=>x.subject===i)){message('Move this subject’s questions and reviews first.',true);return}
        site.subjects.pop();delete selected.subjects;markSite();draw()
      },'danger'))
    }
    sub.append(d)
  })
}
window.folioSelect=(kind,from)=>{
  if(!from||from.length>4000){message('Select a shorter text label or image.',true);return}
  let pair=site.replacements.find(x=>x.kind===kind&&x.from===from)
  if(!pair){pair={kind,from,to:kind==='image'?'':from};site.replacements.push(pair)}
  selectedEdit=pair
  markSite();draw()
}
function draw(){
  panel.replaceChildren()
  if(area==='subjects')manageSubjects()
  else if(area==='design')design()
  else menu()
  panel.append(authGroup)
}
function preview(item,focus=true){
  const error=validateSite(site,cardIds())
  if(error){message(error,true);return}
  lastPreview=item
  window.folioDraft=()=>deep({...state,changes:{...state.changes,'@site':site}})
  const featureId=area==='features'?(item?.id||selected.features):null
  window.folioFeature=()=>featureId
  window.folioSeason=()=>$('#view').value
  frame.onload=()=>{
    const child=frame.contentWindow,api=child.folioPreview
    if(!api){message('Preview not ready. Reload the editor.',true);return}
    if(area==='design')fillLobbyThumbnails()
    if(item&&area==='events')api.showEvent(item)
    else if(item&&area==='sprints')api.sprint(item)
    else if(item&&area==='extras'&&item.enabled)child.lesson('custom-'+item.id)
    else if($('#view').value!=='home')api[$('#view').value]?.()
  }
  frame.src='/?editor'
  if(innerWidth<=900 && focus)$('#canvas').scrollIntoView({block:'start'})
}
async function switchTo(tab){
  if(busy||!catalog||!state||tab===area)return
  if(!canLeaveCard())return
  if(dirty)render(current)
  if(!baseSite)baseSite={...siteDefaults,subjects:await read('/admin/subjects.json')}
  if(!site)site=normalizeSite(deep(state.changes['@site']||baseSite))
  area=tab
  for(const b of areas.children){
    const on=b.dataset.tab===area
    b.classList.toggle('chosen',on)
    if(on)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  }
  window.scrollTo(0,0)
  desk.hidden=!deskTabs.includes(area)
  $('#studio').hidden=area==='bank'||!desk.hidden
  $('#subjects').hidden=$('main').hidden=area!=='bank'
  $('#picker').hidden=area!=='design'
  $('#pick-copy').checked=false
  if(!desk.hidden){await showDesk(area);return}
  if(area==='bank'){
    authHome.insertBefore(authGroup,$('.actions'))
    return
  }
  $('#studio-name').textContent=titles[area]
  $('#view').value='home'
  markSite();draw()
  const error=validateSite(site,cardIds())
  if(!error)preview(null,false)
  else if(!frame.src)message(error,true)
}
const menuToggle=$('#nav-toggle')
function toggleAreas(open){
  areas.classList.toggle('expanded',open)
  menuToggle.setAttribute('aria-expanded',String(open))
}
menuToggle.onclick=()=>toggleAreas(!areas.classList.contains('expanded'))
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&areas.classList.contains('expanded')){
    toggleAreas(false)
    menuToggle.focus()
  }
})
document.addEventListener('click',event=>{
  if(!areas.contains(event.target)&&!menuToggle.contains(event.target))toggleAreas(false)
})
for(const b of areas.children)b.onclick=()=>{
  toggleAreas(false)
  switchTo(b.dataset.tab)
}
$('#jump-preview').onclick=()=>$('#render').click()
$('#render').onclick=()=>preview(['subjects','design'].includes(area)?null:site[area].find(x=>x.id===selected[area]))
$('#view').onchange=()=>preview()
$('#mobile').onclick=()=>{
  frame.classList.toggle('narrow')
  $('#mobile').textContent=frame.classList.contains('narrow')?'Wide':'Mobile'
}
$('#undo').onclick=()=>{
  if(busy)return
  if(pendingSite){
    if(!confirm('Discard all unsaved website changes?'))return
    clearDraft('@site')
    site=normalizeSite(deep(state.changes['@site']||baseSite))
  }else if(undoStack.length)site=normalizeSite(undoStack.pop())
  draw();markSite();preview()
}
saveSite.onclick=async()=>{
  if(busy||!pendingSite)return
  const error=validateSite(site,cardIds())
  if(error){message(error,true);return}
  const token=sessionKey||$('#key').value.trim()
  if(!token){$('#key').focus();message('Enter your editor key below.',true);return}
  busy=true;$('#studio').inert=true;message('Saving…')
  try{
    const res=await folioRequest(api,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({id:'@site',fields:site,revision:state.revision})})
    const next=await res.json()
    if(!res.ok)throw Error(next.error||'Could not save.')
    undoStack.push(deep(state.changes['@site']||baseSite))
    if(undoStack.length>10)undoStack.shift()
    clearDraft('@site');state=next;syncSubjects();render(current);list(true);draw();markSite()
    message(local?'Saved locally · refresh Student view':'Saved · refresh Student view')
  }catch(e){message(e.message,true)}
  finally{busy=false;$('#studio').inert=false}
}

