'use strict'
const $=selector=>document.querySelector(selector)
const elem=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
const api='/bank'
const local=false
$('#env').textContent=local?'Local only · no sync':'Live site'
let sessionKey=local?location.hash.slice(1):''
if(location.hash)history.replaceState(null,'',location.pathname)
$('#auth').hidden=!!sessionKey
for(const b of [$('#save'),$('#apply')])b.textContent=local?'Save locally':'Save to live site'
const form=$('#edit'),box=$('#fields')
let catalog,state,current,dirty=false,busy=false
const levelsFor=i=>i===4?{G10:'G10',shared:'IB SL + HL',SL:'IB SL only',HL:'IB HL only'}:i===1?{Core:'Core',Standard:'Standard',Honors:'Honors',shared:'Shared · all maths courses'}:{shared:'Shared · SL + HL',SL:'SL only',HL:'HL only'}
function bankRows(config=state.changes['@site']){
  return catalog.rows.concat((config?.extras||[]).map(x=>({id:'custom-'+x.id,custom:x.id,s:x.subject===3?2:x.subject,kind:x.kind,enabled:x.enabled,fields:{t:x.title,u:x.unit,l:x.l,q:x.q,a:x.a,level:x.level||'shared'}})))
}
const labels={t:'Title or term',u:'Unit',line:'原文选段',zh:'中文译文',credit:'作者',location:'篇目位置',url:'出处链接 · HTTPS',q:'Question',l:'Lesson',a:'Model answer',e:'Example',example:'Glossary example',passage:'Reading passage',audio:'Listening transcript',tags:'Key phrases · one per line'}
const parts=['Key terms','Diagram','Explanation','Conclusion']
function status(message,error=false){
  $('#status').classList.toggle('error',error)
  $('#status').textContent=message
}
function list(filterChanged=false){
  const query=$('#search').value.toLowerCase().trim(),kind=$('#kind').value,s=$('#subject').value
  for(const b of $('#subjects').children)b.setAttribute('aria-pressed',String(b.value===s))
  const target=$('#entries')
  let first,visible=false
  target.replaceChildren()
  const rows=bankRows()
  for(const r of rows){
    const patch=state.changes[r.id],fields={...r.fields,...patch}
    if(s!==''&&r.s!==Number(s))continue
    const term=r.kind==='Definition'||r.kind==='Glossary'||!!r.fields.example
    if(kind==='Edited'?!patch&&!r.custom:kind==='Terms'?!term:kind&&r.kind!==kind)continue
    if(![fields.t,r.alias,fields.u,r.mathRef,fields.level,r.id,fields.q,fields.a,fields.l].join(' ').toLowerCase().includes(query))continue
    first??=r
    if(r===current)visible=true
    const b=elem('button',fields.t)
    b.append(elem('small',[catalog.names[r.s],r.kind,r.s===1?fields.level:r.s===4?levelsFor(4)[fields.level]:'',r.custom?r.enabled?'Added':'Paused':patch?'Edited':''].filter(Boolean).join(' · ')))
    b.setAttribute('aria-current',String(r===current))
    b.onclick=()=>{
      if(busy)return
      if(r.custom){selected.extras=r.custom;switchTo('extras');return}
      if(current===r){form.hidden=false;return}
      if(!canLeaveCard())return
      render(r)
      if(innerWidth<=760)form.scrollIntoView({block:'start'})
    }
    target.append(b)
  }
  $('#count').textContent=target.childElementCount+' of '+rows.length+' entries'+(s===''&&!kind&&!query?' · '+(catalog.names.length-1)+' subjects':'')
  if(filterChanged&&!dirty&&!busy){
    form.hidden=!first||!!first.custom&&!visible
    if(!first)status('No matches. Try a shorter search or choose All types.')
    else if(!visible&&first.custom)status('Select an entry to open it in New questions.')
    else if(!visible)render(first)
    else status('')
  }
}
function addSource(parent,s={label:'',url:''}){
  const row=elem('div','')
  row.className='source'
  for(const name of ['label','url']){
    const input=document.createElement('input')
    input.placeholder=name==='url'?'https://…':'Source name'
    input.setAttribute('aria-label',input.placeholder)
    input.required=true
    input.type=name==='url'?'url':'text'
    input.maxLength=name==='url'?900:100
    input.value=s[name]
    row.append(input)
  }
  const remove=elem('button','×')
  remove.type='button'
  remove.setAttribute('aria-label','Remove reference')
  remove.onclick=()=>{row.remove();changed()}
  row.append(remove)
  parent.append(row)
}
function render(r,base=false,draft=null){
  current=r
  form.hidden=false
  status('')
  box.replaceChildren()
  $('#title').textContent=state.changes[r.id]?.t||r.t
  $('#category').textContent=[catalog.names[r.s],r.u,r.kind,r.mathRef,r.id].filter(Boolean).join('  /  ')
  $('#rev').textContent='Revision '+state.revision
  const values=draft||(base?r.fields:{...r.fields,...state.changes[r.id]})
  function refreshEconUnits(level,selected){
    const input=box.querySelector('select[name="u"]')
    input.replaceChildren()
    const units=level==='G10'?g10EconUnits:ibEconUnits
    for(const unit of units)input.add(new Option(unit,unit))
    if(units.includes(selected))input.value=selected
  }
  for(const [k,v] of Object.entries(values)){
    if(k==='u'&&r.s===4){
      const label=elem('label','Unit'),input=elem('select','')
      input.name=k;label.append(input);box.append(label)
      refreshEconUnits(values.level,v)
      continue
    }
    if(k==='level'){
      const label=elem('label','Level'),input=elem('select','')
      input.name=k
      for(const [key,title] of Object.entries(levelsFor(r.s)))input.add(new Option(title,key))
      input.value=v
      if(r.s===4)input.oninput=()=>refreshEconUnits(input.value,box.querySelector('select[name="u"]').value)
      label.append(input);box.append(label);continue
    }
    if(k==='sources'){
      const group=elem('div','References · HTTPS required'),rows=elem('div','')
      group.className='sources'
      v.forEach(s=>addSource(rows,s))
      const add=elem('button','+ Add reference')
      add.type='button'
      add.onclick=()=>{if(rows.childElementCount<5){addSource(rows);changed()}}
      group.append(rows,add)
      box.append(group)
      continue
    }
    const multi=k==='a'&&Array.isArray(v)
    const title=(r.kind==='Definition'&&k==='a'||(r.kind==='Glossary'||r.fields.example)&&k==='l')?'Definition':(r.s===2&&({line:'Original excerpt',credit:'Author',location:'Scene',url:'Original text · HTTPS'})[k])||labels[k]
    const items=multi?v:[k==='tags'?v.join('\n'):v]
    items.forEach((value,i)=>{
      const label=elem('label',multi?parts[i]:title)
      const text=document.createElement('textarea')
      text.name=k
      text.required=true
      text.value=value
      text.maxLength=4000
      text.rows=Math.min(10,Math.max(2,value.split('\n').length,Math.ceil(value.length/65)))
      label.append(text)
      box.append(label)
    })
    if(r.kind==='Definition'&&k==='a')box.append(elem('small','Used in lessons, glossary, model answers and the definition sprint.'))
  }
  dirty=base
  $('#save').disabled=!dirty
  $('#restore').disabled=!state.changes[r.id]&&!dirty
  list()
}
function collect(incomplete=false){
  const data=new FormData(form),fields={}
  for(const [k,v] of Object.entries(current.fields)){
    if(k==='sources'){
      fields.sources=[...box.querySelectorAll('.source')].map(row=>({label:row.children[0].value.trim(),url:row.children[1].value.trim()}))
      if(!incomplete&&!fields.sources.length)throw Error('Include at least one reference.')
    }else if(k==='tags')fields.tags=data.get(k).split('\n').map(t=>t.trim()).filter(Boolean)
    else fields[k]=Array.isArray(v)?data.getAll(k):data.get(k)
  }
  return fields
}
function changed(){
  dirty=true
  $('#save').disabled=busy
  $('#restore').disabled=busy
  const stored=stash(current.id,collect(true))
  status(stored?'Draft saved in this browser.':'Browser storage full. Keep this page open.',!stored)
}
box.oninput=changed
$('#restore').onclick=()=>{
  if(confirm('Replace this draft with the original entry? Save to apply it.')){render(current,true);changed()}
}
form.onsubmit=async event=>{
  event.preventDefault()
  if(!dirty||busy)return
  const token=sessionKey||$('#key').value.trim()
  if(!token){$('#key').focus();status('Enter the editor key to save.',true);return}
  try{
    const fields=collect()
    busy=true
    form.inert=true
    status('Saving…')
    const response=await folioRequest(api,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({id:current.id,fields,revision:state.revision})})
    const result=await response.json()
    if(!response.ok)throw Error(result.error||'Could not save.')
    clearDraft(current.id)
    state=result
    render(current)
    status(local?'Saved locally. Refresh the local student page to see the change.':'Saved. Students will see the change on refresh.')
  }catch(error){status(error.message,true)}
  finally{busy=false;form.inert=false}
}

async function read(url){
  const r=await fetch(url,{cache:'no-store'})
  if(!r.ok)throw Error('Bank unavailable. Reload to try again.')
  return r.json()
}
function syncSubjects(){
  const rows=bankRows(),select=$('#subject'),chosen=select.value
  catalog.names=state.changes['@site']?.subjects.map(s=>s.name)||catalog.initialNames
  if(catalog.names[2]==='English B')catalog.names[2]='English'
  select.replaceChildren(new Option('All subjects',''))
  $('#subjects').replaceChildren()
  catalog.names.forEach((name,i)=>i!==3&&$('#subject').add(new Option(name,i)))
  for(const [index,name] of ['All subjects',...catalog.names].entries()){
    if(index===4)continue
    const b=elem('button',name)
    b.value=index===0?'':String(index-1)
    b.append(elem('span',index===0?rows.length:rows.filter(r=>r.s===index-1).length))
    b.onclick=()=>{
      $('#subject').value=b.value
      $('#kind').value=''
      $('#search').value=''
      list(true)
    }
    $('#subjects').append(b)
  }
  if(Number(chosen)<catalog.names.length)select.value=chosen
}
async function init(){
  const res=await folioRequest(api+(local?'?local-editor':'?editor'),{cache:'no-store',headers:local?{}:{Authorization:'Bearer '+sessionKey}})
  if(!res.ok)throw Object.assign(Error(res.status===401?'Enter a valid editor key.':'Editor unavailable. Check your connection or configuration.'),{status:res.status})
  ;[catalog,state]=await Promise.all([read('/catalog.json'),res.json()])
  catalog.initialNames=catalog.names.slice()
  syncSubjects()
  for(const selector of ['#search','#kind','#subject'])$(selector).oninput=()=>{
    if(selector==='#subject'&&$('#subject').value!=='4'&&($('#kind').value==='10 marks'||($('#kind').value==='Terms'&&Number($('#subject').value)>=8)))$('#kind').value=''
    list(true)
  }
  render(catalog.rows[0])
  if(window.readyDesk)await readyDesk()
}
if(local)init().catch(e=>{status(e.message,true);$('#count').textContent='Could not connect'})
else if(typeof startEditorSession==='function')startEditorSession()
else{
  const gate=document.createElement('dialog'),gateForm=document.createElement('form')
  const input=document.createElement('input')
  input.type='password';input.autocomplete='off';input.placeholder='Editor key';input.required=true
  const info=elem('p','Only the site editor can make changes.')
  gateForm.append(elem('h2','Folio editor'),info,input,elem('button','Unlock'))
  gate.append(gateForm);document.body.append(gate);gate.showModal()
  gate.oncancel=e=>e.preventDefault()
  gateForm.onsubmit=async e=>{
    e.preventDefault();sessionKey=input.value.trim()
    try{await init();gate.remove();$('#auth').hidden=true}
    catch(error){info.textContent=error.message}
  }
}

// Only the Pages editor uses remembered devices. Keep the master key out of storage.
async function startEditorSession(){
  const gate=document.createElement('dialog'),panel=document.createElement('form')
  const input=document.createElement('input'),info=elem('p','Checking this browser…')
  const unlock=elem('button','Unlock'),logout=elem('button','Sign out')
  input.type='password';input.autocomplete='off';input.placeholder='Editor key';input.required=true
  input.setAttribute('aria-label','Editor key')
  info.setAttribute('role','status')
  gate.id='editor-login'
  panel.append(elem('h2','Folio editor'),info,input,unlock)
  gate.append(panel);document.body.append(gate)
  gate.oncancel=e=>e.preventDefault()
  input.hidden=unlock.hidden=true
  gate.showModal()
  let db,device,checking=false
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('folio-editor-signout'):null
  function openStore(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('folio-editor-devices',1)
      req.onupgradeneeded=()=>req.result.createObjectStore('keys')
      req.onsuccess=()=>resolve(req.result)
      req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'))
    })
  }
  function store(action,key){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('keys',action==='get'?'readonly':'readwrite')
      const keys=tx.objectStore('keys')
      const req=action==='put'?keys.put(key,'current'):keys[action]('current')
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=tx.onerror=()=>reject(Error('Storage unavailable'))
    })
  }
  // Only a non-exportable CryptoKey is persisted. Derive the device proof in memory.
  async function proof(key){
    const msg=new TextEncoder().encode('Folio editor v1 '+location.origin)
    const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,msg))
    return 'device.'+Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
  }
  function promptKey(message){
    info.textContent=message||(db?'Stay signed in on this browser until you sign out.':'Browser storage unavailable. Sign in for this visit.')
    input.hidden=unlock.hidden=false
    input.focus()
  }
  async function revoke(token){
    const res=await folioRequest(api+'?logout',{method:'POST',headers:{Authorization:'Bearer '+token}})
    if(!res.ok)throw Error('Sign out failed')
  }
  function ready(){
    gate.close();gate.remove();$('#auth').hidden=true
    logout.id='editor-signout'
    $('header').append(logout)
  }
  function clearPage(){
    sessionKey=''
    document.body.replaceChildren()
    location.reload()
  }
  if(channel)channel.onmessage=()=>{if(sessionKey)clearPage()}
  window.addEventListener('pageshow',e=>{if(e.persisted)clearPage()})
  logout.onclick=async()=>{
    if(busy||logout.disabled)return
    if((dirty||pendingSite)&&!confirm('Sign out with unsaved changes?'))return
    logout.disabled=true
    try{
      if(sessionKey.startsWith('device.'))await revoke(sessionKey)
    }catch{
      logout.disabled=false
      alert('Still signed in. Check your connection and try signing out again.')
      return
    }
    if(db)await store('delete').catch(()=>{})
    channel?.postMessage('logout')
    clearPage()
  }
  panel.onsubmit=async e=>{
    e.preventDefault()
    if(checking||!input.value.trim())return
    checking=true;unlock.disabled=true
    let key=input.value.trim()
    input.value='';info.textContent='Signing in…'
    try{
      if(db){
        device=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign'])
        const token=await proof(device)
        const res=await folioRequest(api+'?login',{method:'POST',headers:{Authorization:'Bearer '+key,'X-Folio-Device':token}})
        key=''
        if(res.status===401){promptKey('Enter a valid editor key.');return}
        if(res.status!==204)throw Error('Login unavailable')
        sessionKey=token
        try{await store('put',device)}
        catch{$('#env').textContent='This visit only'}
      }else sessionKey=key
      await init()
      ready()
    }catch(error){
      sessionKey=''
      promptKey(error.status===401?'Enter a valid editor key.':'Unable to connect. Refresh to retry or sign in again.')
    }finally{checking=false;unlock.disabled=false}
  }
  try{
    db=await openStore()
    device=await store('get')
    if(device)sessionKey=await proof(device)
  }catch{db=null}
  if(!sessionKey){promptKey();return}
  try{await init();ready()}
  catch(error){
    sessionKey=''
    if(error.status===401){
      await store('delete').catch(()=>{})
      promptKey('Please sign in again.')
    }else promptKey('Unable to restore your session. Refresh to retry or sign in again.')
  }
}
