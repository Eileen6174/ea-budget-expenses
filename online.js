const backend='https://upshwbkhcdgdjrdjzimx.supabase.co'
const publishable='sb_publishable_ZxWwjYK-U-B_zdZXsuwgDQ_a9O0SBdC'
let cloud,session,refreshing
const cloudForm=byId('online')
const syncInfo=byId('syncInfo')
const statusText=t=>{byId('syncText').textContent=t}
const pack=buffer=>{
  const data=new Uint8Array(buffer)
  let out=''
  for(let i=0;i<data.length;i+=8192)out+=String.fromCharCode(...data.subarray(i,i+8192))
  return btoa(out)
}
const unpack=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0))
async function api(path,method='GET',body,token){
  const headers={apikey:publishable,'Content-Type':'application/json'}
  if(token){
    headers.Authorization='Bearer '+token
    if(method!=='GET')headers.Prefer='return=representation'
  }
  const response=await fetch(backend+path,{method,headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(30000)})
  const data=await response.json()
  if(!response.ok)throw Error(data.msg||data.error_description||data.message||'Online request failed.')
  return data
}
async function database(query,method,body){
  if(session.expires_at<Date.now()/1000+90){
    refreshing??=api('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token})
      .then(s=>session=s).finally(()=>refreshing=null)
    await refreshing
  }
  return api('/rest/v1/personal_apps_v1?owner_id=eq.'+session.user.id+query,method,body,session.access_token)
}
async function upload(values){
  const encrypted=await seal(values)
  const body={revision:cloud.rev+1,payload:pack(encrypted.iv)+'.'+pack(encrypted.data)}
  if(!cloud.rev)body.salt=cloud.salt
  const rows=await database('&select=revision'+(cloud.rev?'&revision=eq.'+cloud.rev:''),cloud.rev?'PATCH':'POST',body)
  if(!rows.length)throw Error('Another device saved changes first. Reload to see them.')
  cloud.rev=rows[0].revision
}
function syncCloud(){
  pending++
  statusText('Saving online…')
  const snapshot=structuredClone(cloud.values)
  queue=queue.catch(()=>{}).then(()=>upload(snapshot)).then(()=>{
    cloud.failed=false
    if(pending===1)statusText('Saved online')
  }).catch(err=>{
    cloud.failed=true
    statusText('Unsaved · '+err.message)
    throw err
  }).finally(()=>{
    pending--
    byId('retrySync').hidden=!cloud.failed
  })
  queue.catch(()=>{})
}
async function checkCloud(){
  if(byId("refreshPage").disabled||!cloud||pending||cloud.failed||document.hidden)return
  const current=cloud.rev
  try{
    const [row]=await database('&select=revision')
    if(byId("refreshPage").disabled||current!==cloud.rev||pending||cloud.failed)return
    if(row?.revision!==current){
      statusText('Updated on another device. Tap PA to refresh.')
      byId('modules').inert=byId('budget').inert=byId('church').inert=true
      for(const d of document.querySelectorAll('dialog[open]'))d.close()
    }else statusText('Synced · '+session.user.email)
  }catch{if(!pending&&!cloud.failed)statusText('Cannot check online changes. Check your connection.')}
}
byId('retrySync').onclick=syncCloud
byId('useLocal').onclick=()=>{cloudForm.hidden=true;login.hidden=false}
byId('useOnline').onclick=()=>{login.hidden=true;cloudForm.hidden=false}
cloudForm.onsubmit=async e=>{
  e.preventDefault()
  if(cloudForm.inert)return
  const output=cloudForm.querySelector('output')
  const f=new FormData(cloudForm)
  const email=f.get('email').trim(),password=f.get('password')
  cloudForm.inert=true
  output.value='Connecting…'
  try{
    if(e.submitter?.value==='signup'){
      await api('/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+location.pathname),'POST',{email,password})
      output.value='Check your email to confirm your account, then return here to sign in. Already registered? Sign in directly.'
      return
    }
    session=await api('/auth/v1/token?grant_type=password','POST',{email,password})
    const [row]=await database('&select=revision,payload,salt')
    const salt=row?.salt||pack(bytes(16))
    let values={budget:{incomes:[],expenses:[]},members:[],sessions:defaults(),schedules:{}}
    if(row){
      key=await profileKey(password,unpack(salt))
      const [iv,data]=row.payload.split('.').map(unpack)
      try{values=await openRecord({iv,data})}catch{throw Error('Cannot unlock your encrypted online data.')}
    }
    let importing=false
    if(f.has('import')){
      if(values.members.length||values.budget.incomes.length||values.budget.expenses.length||Object.keys(values.schedules).length||JSON.stringify(values.sessions)!==JSON.stringify(defaults()))
        throw Error('Online account already has data. Uncheck import to sign in. No records changed.')
      const local=f.get('local').trim().toLowerCase()
      if(!local||!f.get('localPassword'))throw Error('Enter your existing local profile name and password.')
      values=await localValues(local,f.get('localPassword'),false)
      if(!confirm('Copy budget, members and schedules from '+local+' to '+email+'? The local copy stays separate.'))throw Error('Import cancelled.')
      importing=true
    }
    key=await profileKey(password,unpack(salt))
    cloud={values,rev:row?.revision||0,salt}
    if(importing)await upload(values)
    launch(values)
    cloudForm.reset()
    cloudForm.hidden=true
    syncInfo.hidden=false
    statusText('Online · '+email)
    setInterval(checkCloud,20000)
    window.addEventListener('focus',checkCloud)
  }catch(err){
    cloud=null
    output.value=err.message
  }finally{cloudForm.inert=false}
}
