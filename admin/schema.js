const stickerNames={
  '/reactions/grin.jpg':'Unreasonably happy',
  '/reactions/pink.jpg':'Pink victory',
  '/reactions/smile.jpg':'Trying not to laugh',
  '/reactions/santa.jpg':'Christmas cat',
  '/reactions/stuck.jpg':'黑客已经束手无策',
  '/reactions/chaos.jpg':'给社会添乱',
  '/reactions/run.jpg':'跑路了兄弟',
  '/reactions/request.jpg':'学生离世申请 · manual',
  '/reactions/what.jpg':'Red · What',
  '/reactions/red.jpg':'Red · No way',
  '/reactions/excited.jpg':'Red · Excited',
  '/reactions/pixel.jpg':'Red · 144p',
  '/reactions/yum.jpg':'Delighted',
  '/reactions/pause.jpg':'Hold on · manual',
  '/reactions/glow.jpg':'Laser focus',
  '/reactions/cheer.gif':'Victory lap',
  '/reactions/sheep.jpg':'Angry sheep',
  '/reactions/dance.gif':'Island · Dance',
  '/reactions/seven.png':'Island · Seven',
  '/reactions/read.jpg':'Island · Study'
}
const g10EconUnits=[
  "1 Foundation of Economic Thinking",
  "2.1 Demand",
  "2.2 Supply",
  "2.3 Market Equilibrium",
  "2.4 Price Mechanism",
  "2.5 Price Elasticity of Demand",
  "2.6 Price Elasticity of Supply",
  "3.1 Price Controls",
  "3.2 Indirect Taxes",
  "3.3 Subsidies",
  "3.4 Externality"
]
const ibEconUnits=['Introduction','Microeconomics','Macroeconomics']
const seasonDefaults={
  christmas:{enabled:true,start:'2026-12-20T00:00',end:'2026-12-27T00:00'},
  newyear:{enabled:true,start:'2027-01-01T00:00',end:'2027-01-05T00:00'}
}
const featureDefaults=[{id:'finals-g10',kind:'finals',title:'Finals Sprint',body:'One topic at a time. You’ve got this!',action:'Choose a subject',url:'',enabled:true,start:'2026-12-17T00:00',end:'2027-01-08T00:00'}]
function lobbyDefaults(source='scene'){
  return {source,x:50,y:50,zoom:100,brightness:source==='paperart'?57:100}
}
function normalizeSite(site){
  site.invite??={...siteDefaults.invite}
  if(site.subjects[4]?.course==='IB SL / HL')site.subjects[4].course='G10 · IB SL · IB HL'
  site.lobby??=lobbyDefaults(site.scene?'custom':'scene')
  site.features??=structuredClone(featureDefaults)
  if(site.subjects[2]?.name==='English B')Object.assign(site.subjects[2],{name:'English',label:'英语',course:'Literature & writing'})
  for(const x of [...site.extras,...site.sprints])if(x.subject===3)x.subject=2
  return site
}
const siteDefaults={
  invite:{enabled:true,end:'2026-12-25T00:00',image:''},
  lobby:lobbyDefaults(),
  features:featureDefaults,
  seasons:seasonDefaults,
  title:'Folio — Study and review',link:'https://folio-review.github.io/',hero:'#ffe59a',ink:'#21211e',paper:'#fbfaf7',accent:'#ea562b',
  scene:'',banner:'',legacy:true,subjects:[],replacements:[],events:[],sprints:[],extras:[]
}
function isCardReview(item){
  return item.mode==='SA'||item.mode==='晨测'
}
function activeItem(item,time=Date.now()){
  return item.enabled&&(!item.start||Date.parse(item.start+':00+08:00')<=time)&&(!item.end||time<Date.parse(item.end+':00+08:00'))
}
function validateSite(site,bankIds){
  const text=(s,n=200,optional=false)=>typeof s==='string'&&s.length<=n&&(optional||s.trim().length>0)&&!s.includes('\0')
  const plain=s=>text(s,140)&&!/[<>"'`\\]/.test(s)
  const link=(s,img=false)=>{
    if(img&&typeof s==='string'&&s.length<=400000&&/^data:image\/(jpeg|webp|gif|png);base64,[a-zA-Z0-9+/]+=*$/.test(s))return true
    if(!text(s,1300)||!/^https:\/\//.test(s)||/[<>"'`\\\s]/.test(s))return false
    try{const u=new URL(s);return !u.username&&!u.password}catch{return false}
  }
  const list=(xs,max,valid)=>Array.isArray(xs)&&xs.length<=max&&xs.every(valid)
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===keys.split(' ').sort().join('|')
  const idSet=new Set()
  const id=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{1,47}$/.test(x)&&!idSet.has(x)&&!!idSet.add(x)
  const date=s=>s===''||typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)&&Number.isFinite(Date.parse(s+':00+08:00'))
  const subject=s=>Number.isInteger(s)&&s>=0&&s<site.subjects.length
  const scheduled=x=>typeof x.enabled==='boolean'&&id(x.id)&&text(x.title)&&text(x.body,5000,true)&&date(x.start)&&date(x.end)&&(!x.start||!x.end||x.start<x.end)
  if(site&&typeof site==='object'&&!Object.hasOwn(site,'seasons'))site={...site,seasons:seasonDefaults}
  if(site&&typeof site==='object'&&!Object.hasOwn(site,'features'))site={...site,features:featureDefaults}
  if(site&&typeof site==='object'&&!Object.hasOwn(site,'lobby'))site={...site,lobby:lobbyDefaults(site.scene?'custom':'scene')}
  if(site&&typeof site==='object'&&!Object.hasOwn(site,'invite'))site={...site,invite:siteDefaults.invite}
  if(!exact(site,Object.keys(siteDefaults).join(' ')))return 'Unexpected site fields.'
  const invite=site.invite
  if(!exact(invite,'enabled end image')||typeof invite.enabled!=='boolean'||!invite.end||!date(invite.end)||
    (invite.image!==''&&!link(invite.image,true)))return 'Check the WeChat QR image and closing time.'
  // Editors and writes supply bankIds. Student responses omit the image until the dialog opens.
  if(bankIds&&invite.enabled&&!invite.image&&invite.end>siteDefaults.invite.end)return 'Add a new group QR code before extending the invitation.'
  const view=site.lobby
  const range=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  if(!exact(view,'source x y zoom brightness')||!['scene','atlas','paperart','custom'].includes(view.source)||
    !range(view.x,0,100)||!range(view.y,0,100)||!range(view.zoom,100,180)||!range(view.brightness,30,125))return 'Check the Arknights background settings.'
  if(view.source==='custom'&&!site.scene)return 'Choose a custom image or switch to a built-in background.'
  if(!exact(site.seasons,'christmas newyear')||!Object.values(site.seasons).every(s=>exact(s,'enabled start end')&&typeof s.enabled==='boolean'&&s.start&&s.end&&date(s.start)&&date(s.end)&&s.start<s.end))return 'Check the start and end of both seasonal editions.'
  const {christmas,newyear}=site.seasons
  if(christmas.enabled&&newyear.enabled&&christmas.start<newyear.end&&newyear.start<christmas.end)return 'Seasonal themes overlap. Adjust their dates or pause one.'
  if(!text(site.title)||!link(site.link)||typeof site.legacy!=='boolean'||![site.scene,site.banner].every(s=>s===''||link(s,true)))return 'Check the site title, image and HTTPS share link.'
  if(!['hero','ink','paper','accent'].every(k=>typeof site[k]==='string'&&/^#[0-9a-f]{6}$/i.test(site[k])))return 'Invalid colour.'
  if(!list(site.subjects,128,s=>(exact(s,'name course label')||exact(s,'name course label track')&&['standard','both','HL','SL'].includes(s.track))&&[s.name,s.course,s.label].every(plain))||site.subjects.length<11)return 'Fill all subject labels. Use plain text without quotes or angle brackets.'
  if(new Set(site.subjects.map(s=>s.name.trim().toLowerCase())).size!==site.subjects.length)return 'Please choose a unique subject name.'
  if(!list(site.replacements,600,r=>exact(r,'from to kind')&&text(r.from,4000)&&text(r.to,4000)&&['text','link','image'].includes(r.kind)&&(r.kind==='text'||link(r.to,r.kind==='image'))))return 'Check edited text and HTTPS links.'
  if(!list(site.events,60,e=>exact(e,'id enabled title body start end trigger frequency keyword image action url')&&scheduled(e)&&['open','logo','search','round','perfect','wrong','streak','island','footer'].includes(e.trigger)&&['once','daily','always'].includes(e.frequency)&&text(e.keyword,80,e.trigger!=='search')&&text(e.action,90)&&(e.image===''||Object.hasOwn(stickerNames,e.image)||link(e.image,true))&&(e.url===''||link(e.url))))return 'Check pop-up titles, triggers, dates, images and HTTPS links.'
  if(!list(site.features,30,x=>exact(x,'id kind title body action url enabled start end')&&scheduled(x)&&['finals','rescue','glossary','mistakes','note','link','learn','mixed'].includes(x.kind)&&text(x.action,80,x.kind==='note')&&(x.kind==='link'?link(x.url):x.url==='')))return 'Check homepage features, button text, dates and HTTPS links.'
  if(!list(site.sprints,50,s=>exact(s,'id enabled title body start end subject foot questions picks mode excerpt')&&scheduled(s)&&['SA','晨测','Custom'].includes(s.mode)&&text(s.excerpt,8000,true)&&s.end&&subject(s.subject)&&text(s.foot,300,true)&&list(s.picks,100,v=>typeof v==='string'&&(!bankIds||bankIds.has(v)||Array.isArray(site.extras)&&site.extras.some(x=>x?.enabled&&v==='custom-'+x.id)))&&list(s.questions,100,q=>(exact(q,'group q a')||exact(q,'group q a hint')&&text(q.hint,500,true))&&text(q.group)&&text(q.q,2000)&&text(q.a,6000))&&(s.questions.length||s.picks.length)))return 'Each SA needs an end time, a title and at least one complete question. Check that the end follows the start.'
  if(!list(site.extras,500,c=>(exact(c,'id enabled subject title unit q a l source kind')||exact(c,'id enabled subject title unit q a l source kind level')&&(c.subject===1?['Core','Standard','Honors','shared']:c.subject===4?['G10','shared','HL','SL']:['shared','HL','SL']).includes(c.level))&&id(c.id)&&typeof c.enabled==='boolean'&&subject(c.subject)&&plain(c.title)&&plain(c.unit)&&text(c.q,2500)&&text(c.a,5000)&&text(c.l,5000)&&['Practice','Definition'].includes(c.kind)&&(c.source===''&&c.kind==='Practice'||link(c.source))))return 'New questions need a subject, title, unit, prompt, answer and explanation. Include an HTTPS source for definitions.'
  if(site.extras.some(c=>c.subject===4&&c.level==='G10'&&!g10EconUnits.includes(c.unit)))return 'Choose a G10 Economics unit.'
  return ''
}
