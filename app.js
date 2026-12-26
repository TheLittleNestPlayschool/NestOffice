(function(){
const root=document.getElementById('nestoffice');
const modules=[
{group:'Operations',name:'Franchises',icon:'building-2',desc:'Branch details, setup and franchise accounts.',add:'Add Franchise',ops:['Add Franchise','Edit Franchise','Manage Owners','Configure Programs & Fees','Manage Branch Settings','Close or Reactivate Franchise']},
{group:'Operations',name:'Feedback',icon:'message-square-heart',desc:'Parent, franchise and teacher feedback.',ops:[]},
{group:'Operations',name:'Communications',icon:'messages-square',desc:'Messages with teachers, franchisees and parents.',ops:[]},
{group:'Management',name:'Curriculum',icon:'book-open',desc:'Activities, session content and learning resources.',add:'Add Content',ops:['Add Content','Edit Session Content','Manage Learning Skills','Manage Resources','Manage Curriculum Calendar']},
{group:'Management',name:'Advertising & Sales',icon:'megaphone',desc:'Inquiries, trials, ad settings and Ads Journey.',add:'Add Inquiry',ops:['Add Inquiry','Edit Inquiry','Merge Inquiries','Correct Journey Stage','Manage Ad Settings','Manage Follow-up Rules']},
{group:'Management',name:'Finance',icon:'wallet',desc:'Fees, payments, royalties and adjustments.',add:'Record Payment',ops:['Record Payment','Correct Payment','Manage Packages & Fees','Manage Royalties','Manage Refunds']},
{group:'Management',name:'Training',icon:'presentation',desc:'Company training and rollout planning.',ops:['Training overview','Training materials']},
{group:'System',name:'Applications',icon:'layout-grid',desc:'Connected applications, accounts and settings.',ops:['NestGuide','NestHub','NestHome','Ads Journey','NestOffice','AI Settings']},
{group:'System',name:'Data Maintenance',icon:'database',desc:'Duplicate records, data corrections and imports.',ops:['Search records','Data Validation','Merge Duplicate Records','Find Missing Relationships','Import & Export','Archived Records']},
{group:'System',name:'Change History',icon:'history',desc:'Review administrative changes across the system.',ops:['View Audit History'] }
];
const icon=n=>'<i data-lucide="'+n+'" aria-hidden="true"></i>';
const nav=root.querySelector('nav'), content=root.querySelector('#no-content'), crumb=root.querySelector('#no-crumb');

const API_BASE = 'https://x58r-xped-p4y6.n7e.xano.io/api:IhWKdTMg';
const SESSION_MS = 8 * 60 * 60 * 1000;
let session = null;
let expiryTimer = null;

const shell = root.querySelector('.shell');
const profile = root.querySelector('.profile');
const status = root.querySelector('.status');
const loginScreen = document.createElement('section');
loginScreen.className = 'auth-screen';
loginScreen.innerHTML = `
  <div class="auth-card">
    <div class="auth-brand">
      <div class="brandmark"><i data-lucide="house" aria-hidden="true"></i></div>
      <div><div class="name">NestOffice</div><div class="tag">THE LITTLE NEST PLAYSCHOOL</div></div>
    </div>
    <h1>Head Office Sign In</h1>
    <form class="auth-form">
      <label class="auth-field">Email
        <input name="email" type="email" autocomplete="username" required>
      </label>
      <label class="auth-field">Password
        <input name="password" type="password" autocomplete="current-password" required>
      </label>
      <div class="auth-error" role="alert" hidden></div>
      <button type="submit" class="primary">Sign in</button>
    </form>
  </div>`;
root.prepend(loginScreen);
const loginForm = loginScreen.querySelector('form');
const loginEmail = loginForm.elements.namedItem('email');
const loginPassword = loginForm.elements.namedItem('password');
const loginButton = loginForm.querySelector('button');
const loginError = loginForm.querySelector('.auth-error');
shell.hidden = true;

const usage=(()=>{
let context={},pending='';
const ENDPOINT=API_BASE+'/no_usage_session';
const IDLE_MS=60000,CHECKPOINT_MS=30000,MAX_EVENTS=240,MAX_BODY=58000;
let current=null,timer=null;
const now=()=>Date.now();
const uuid=()=>crypto.randomUUID();
function tick(s,t=now()){
 if(!s||s.data.is_complete)return;
 t=Math.max(t,s.lastTick);
 if(s.visible)s.data.active_duration_ms+=Math.max(0,Math.min(t,s.lastInput+IDLE_MS)-s.lastTick);
 s.lastTick=t;
 s.data.total_duration_ms=Math.max(0,t-s.data.started_at);
 s.data.active_duration_ms=Math.min(s.data.active_duration_ms,s.data.total_duration_ms);
}
function append(s,name,details={}){
 const t=Math.max(now(),s.data.last_event_at);
 tick(s,t);
 s.data.events.push({event:name,timestamp:t,active_ms:s.data.active_duration_ms,...context,...details});
 s.data.event_count=s.data.events.length;
 s.data.last_event_at=t;
}
function safeDetails(details){
 const clean={};
 for(const k of ['page','tab','folder','kind','filter','operation','reason','outcome']){
  if(typeof details[k]==='string'&&/^[a-zA-Z0-9_ &-]{1,64}$/.test(details[k]))clean[k]=details[k];
 }
 if(Number.isInteger(details.status)&&details.status>=100&&details.status<=599)clean.status=details.status;
 return clean;
}
function payload(s){
 tick(s);
 s.data.viewport_width=window.innerWidth;
 s.data.viewport_height=window.innerHeight;
 return JSON.stringify({session_uuid:s.data.session_uuid,snapshot:s.data});
}
function transmit(s,body,keepalive=false){
 return fetch(ENDPOINT,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+s.token},body,keepalive:keepalive&&new Blob([body]).size<=MAX_BODY,cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined}).then(async response=>{
  if(!response.ok)throw new Error('HTTP '+response.status);
  const data=await response.json();
  if(data?.success!==true)throw new Error('Unconfirmed save');
 }).catch(()=>{if(!s.warned){s.warned=true;console.warn('NestOffice usage checkpoint unavailable')}});
}
function drain(s){
 if(s.sending||!s.pending)return;
 const next=s.pending;s.pending=null;
 s.sending=true;
 transmit(s,next.body,next.final).finally(()=>{s.sending=false;drain(s)});
}
function checkpoint(s=current,{final=false,unloading=false}={}){
 if(!s)return;
 const body=payload(s);
 // Regular checkpoints serialize; only the newest pending snapshot is needed.
 if(unloading){s.pending=null;void transmit(s,body,true);return}
 s.pending={body,final};drain(s);
}
function finish(reason,unloading=false){
 if(reason!=="event_limit")leave();
 const s=current;if(!s)return;
 append(s,'session_end',{reason});
 s.data.ended_at=s.data.last_event_at;s.data.end_reason=reason;s.data.is_complete=true;
 clearInterval(timer);timer=null;current=null;
 checkpoint(s,{final:true,unloading});
}
function startUsage(token,reason='app_open'){
 if(!token||current?.token===token)return;
 if(current)finish('account_change');
 const t=now(),ua=navigator.userAgent||'';
 const tablet=/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const mobile=!tablet&&/Mobile|Android|iPhone|iPod/i.test(ua);
 const device=tablet?'tablet':mobile?'mobile':'desktop';
 const platform=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)||tablet&&navigator.platform==='MacIntel'?'iOS':/Windows/i.test(ua)?'Windows':/Mac/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'other';
 const browser=/Edg|EdgiOS|EdgA/i.test(ua)?'Edge':/Firefox|FxiOS/i.test(ua)?'Firefox':/Chrome|CriOS/i.test(ua)?'Chrome':/Safari/i.test(ua)?'Safari':'other';
 try{
  current={token,lastTick:t,lastInput:t,visible:!document.hidden,pending:null,sending:false,data:{session_uuid:uuid(),schema_version:1,started_at:t,ended_at:null,last_event_at:t,total_duration_ms:0,active_duration_ms:0,event_count:0,end_reason:'',is_complete:false,app_version:'1',device_type:device,platform,browser,screen_width:screen.width,screen_height:screen.height,viewport_width:window.innerWidth,viewport_height:window.innerHeight,language:navigator.language||'',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'',online_at_start:navigator.onLine,session_context:{entry_reason:reason},events:[]}};
  append(current,'session_start',{reason});checkpoint();
  timer=setInterval(()=>{if(current&&!document.hidden&&now()-current.lastInput<120000)checkpoint()},CHECKPOINT_MS);
 }catch{current=null;}
}
function usageEvent(name,details={}){
 if(!current||typeof name!=='string'||!/^[a-z0-9_]{1,64}$/.test(name))return;
 if(current.data.events.length>=MAX_EVENTS-1){const token=current.token;finish('event_limit');startUsage(token,'event_limit')}
 if(current)append(current,name,safeDetails(details));
}
function endUsage(reason='logout'){finish(reason)}
function activity(){if(!current)return;tick(current);current.lastInput=now()}
for(const name of ['pointerdown','keydown','scroll','touchstart'])window.addEventListener(name,activity,{passive:true,capture:true});
document.addEventListener('visibilitychange',()=>{
 if(!current)return;tick(current);current.visible=!document.hidden;if(current.visible)current.lastInput=now();
 usageEvent(current.visible?'app_foreground':'app_background');checkpoint();
});
window.addEventListener('pagehide',e=>{if(e.persisted)checkpoint(current,{unloading:true});else finish('page_exit',true)});
window.addEventListener('pageshow',e=>{if(e.persisted&&current){tick(current);current.visible=!document.hidden;current.lastInput=now()}});
window.addEventListener('online',()=>checkpoint());

function leave(){
 if(pending)usageEvent('operation_abandoned',{operation:pending});
 pending='';
}
function view(page,id=null){
 if(!current||context.page===page&&context.franchise_id===id)return;
 leave();
 context={page,franchise_id:Number.isInteger(id)?id:null};
 usageEvent('screen_open');
 if(page==='Enrollment draft'||page==='Withdraw Student'){
  pending=page;usageEvent('operation_started',{operation:page});
 }
}
function done(operation){
 if(operation===pending||operation==='Link existing student')pending='';
 usageEvent('operation_completed',{operation});
}
function api(path){
 const owner=session,operation=path.split('?')[0],origin=context;
 if(!current||!/^no_[a-z_0-9]+$/.test(operation))return ()=>{};
 usageEvent('api_started',{operation});
 return (event,status)=>{
  if(owner!==session||!current)return;
  const active=context;context=origin;
  try{usageEvent(event,{operation,status})}finally{context=active}
 };
}
window.addEventListener('error',()=>usageEvent('script_error'));
window.addEventListener('unhandledrejection',()=>usageEvent('promise_error'));
return {start(token){context={};pending='';startUsage(token,'login')},end:endUsage,view,done,api,event:usageEvent};
})();
// Application confirmation dialogs use the native modal focus trap with NestOffice styling.
let activeConfirmation=null;
function officeConfirm(message,{title='Confirm action',confirmLabel='Confirm',cancelLabel='Cancel'}={}){
 if(activeConfirmation||!ensureSession())return Promise.resolve(false);
 const owner=session;
 const dialog=document.createElement('dialog');
 dialog.className='no-confirm-dialog';
 dialog.setAttribute('aria-labelledby','no-confirm-title');
 dialog.setAttribute('aria-describedby','no-confirm-message');
 dialog.innerHTML='<form method="dialog"><div class="no-confirm-title" id="no-confirm-title"></div><p id="no-confirm-message"></p><div class="no-confirm-actions"><button class="outline" value="cancel" autofocus></button><button class="primary" value="confirm"></button></div></form>';
 dialog.querySelector('#no-confirm-title').textContent=title;
 dialog.querySelector('#no-confirm-message').textContent=message;
 const buttons=dialog.querySelectorAll('button');
 buttons[0].textContent=cancelLabel;
 buttons[1].textContent=confirmLabel;
 const style=document.createElement('style');
 style.textContent=`
 #nestoffice .no-confirm-dialog{position:fixed;inset:0;margin:auto;width:min(460px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;box-sizing:border-box;border:1px solid var(--line,#d5ded9);border-radius:12px;padding:24px;background:var(--surface,#fff);color:inherit;box-shadow:0 20px 60px rgba(18,45,34,.2)}
 #nestoffice .no-confirm-dialog::backdrop{background:rgba(22,42,34,.44)}
 #nestoffice .no-confirm-title{font-size:19px;font-weight:700;line-height:1.35}
 #nestoffice #no-confirm-message{margin:12px 0 22px;font-size:14px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
 #nestoffice .no-confirm-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
 #nestoffice .no-confirm-actions button{min-height:38px;justify-content:center;padding:9px 15px}
 `;
 dialog.prepend(style);
 root.append(dialog);
 return new Promise(resolve=>{
  const finish=()=>{
   if(activeConfirmation!==dialog)return;
   const confirmed=dialog.returnValue==='confirm'&&session===owner;
   activeConfirmation=null;
   dialog.remove();
   resolve(confirmed);
  };
  activeConfirmation=dialog;
  dialog.addEventListener('close',finish,{once:true});
  try{dialog.showModal();}catch(e){finish();}
 });
}

function showLogin(message='') {
  if(activeConfirmation?.open)activeConfirmation.close('cancel');
  stopFeedbackCounter();
  stopCommAttention();
  usage.end(message?'session_expired':'logout');
  clearTimeout(expiryTimer);
  expiryTimer = null;
  session = null;
  franchiseDraft = null; drafts.clear(); directory=[]; directoryFilter="current";directorySearch=""; pfState={status:'pending',branch:'',page:1,branches:[],names:new Map()};
  shell.hidden = true;
  content.replaceChildren();
  profile.replaceChildren();
  loginScreen.hidden = false;
  loginForm.reset();
  loginError.textContent = message;
  loginError.hidden = !message;
  loginButton.disabled = false;
  loginButton.textContent = 'Sign in';
  icons();
  loginEmail.focus();
}

function ensureSession() {
  if (!session) return false;
  if (Date.now() >= session.expiresAt) {
    showLogin('Your session has expired. Please sign in again.');
    return false;
  }
  return true;
}

async function requestAPI(path, {method='GET', data, authenticated=true, trackUsage=true}={}) {
  const requestOwner=session;
  const headers = {Accept: 'application/json'};
  if (authenticated) {
    if (!ensureSession()) throw new Error('Please sign in again.');
    headers.Authorization = 'Bearer ' + session.token;
  }
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const report=trackUsage?usage.api(path):()=>{};
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(API_BASE + '/' + path, {
      method, headers, credentials: 'omit', signal: controller.signal,
      body: data === undefined ? undefined : JSON.stringify(data)
    });
    if (!response.ok) {
      if(response.status===401)report("api_failed",401);
      if (authenticated && response.status === 401 && session===requestOwner) showLogin('Please sign in again.');
      const error = new Error('API request failed');
      error.status = response.status;
      try {const body=await response.json();if(typeof body?.message==='string')error.detail=body.message;}catch(_){}
      throw error;
    }
    const result=path.startsWith('no_franchise_get?')?parseDetail(await response.text()):await response.json();
    report(result?.success===false?'api_failed':'api_returned',response.status);
    return result;
  } catch(error){
    if(error.status!==401)report('api_failed',error.status);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function showDashboard(result) {
  session = {token: result.authToken, user: result.user, expiresAt: Date.now() + SESSION_MS};
  clearTimeout(expiryTimer);
  expiryTimer = setTimeout(() => ensureSession(), SESSION_MS);
  loginForm.reset();
  loginScreen.hidden = true;
  shell.hidden = false;
  profile.innerHTML = '<span class="avatar"><i data-lucide="user-round" aria-hidden="true"></i></span><span class="profile-name"></span><button type="button" class="signout" data-action="signout"><i data-lucide="log-out" aria-hidden="true"></i>Sign out</button>';
  profile.querySelector('.profile-name').textContent = String(session.user.name || session.user.email || 'Head Office');
  status.textContent = 'Signed in';
  usage.start(session.token);
  startFeedbackCounter();
  startCommAttention();
  dashboard();
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (loginButton.disabled) return;
  loginError.hidden = true;
  loginButton.disabled = true;
  loginButton.textContent = 'Signing in…';
  try {
    const result = await requestAPI('no_login', {
      method: 'POST',
      data: {email: loginEmail.value.trim(), password: loginPassword.value},
      authenticated: false
    });
    if (typeof result?.authToken !== 'string' || !result.authToken || !result.user?.id) {
      throw new Error('Invalid login response');
    }
    showDashboard(result);
  } catch (error) {
    loginError.textContent = [400,401,403].includes(error.status)
      ? 'Invalid email or password.'
      : 'Unable to sign in. Please try again.';
    loginError.hidden = false;
    loginPassword.value = '';
    loginPassword.focus();
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = 'Sign in';
  }
});

document.addEventListener('visibilitychange', () => { if (session) ensureSession(); });


/* Franchise setup workspace — preview only until its data endpoints are connected. */
let franchiseDraft = null;
const field = (key,label,type='text',required=false,options=[]) => ({key,label,type,required,options});
const cards = [
  {key:'information',title:'Franchise Information',icon:'building-2',desc:'Branch name, business status and opening date.',fields:[field('name','Franchise name','text',true),field('status','Business status','select',true,['Planning','Under construction','Active','Inactive','Closed']),field('opening_date','Opening date','date',true),field('branch_name','Full branch name'),field('parent_visit_type','Parent visit type'),field('internal_notes','Internal notes','textarea')]},
  {key:'owners',title:'Owners & Contacts',icon:'contact-round',desc:'Franchise owners and contact details.',repeat:'Owner / contact',fields:[field('name','Full name','text',true),field('phone','Phone','tel',true),field('email','Email','email',true)]},
  {key:'location',title:'Location & Directions',icon:'map-pin',desc:'Address, landmarks and Google Maps.',fields:[field('address','Full address','textarea',true),field('landmark','Landmark / directions','textarea'),field('maps','Google Maps URL','url',true),field('google_shop_code','Google shop code')]},
  {key:'programs',title:'Programs & Tuition',icon:'book-open',desc:'Programs, pricing and session lengths.',repeat:'Program',fields:[field('program','Program','select',true,['Playschool','Childcare','Other']),field('tuition','Tuition (PHP)','number',true),field('sessions','Sessions per package','number'),field('duration','Session length (minutes)','number',true)]},
  {key:'financial',title:'Financial Settings',icon:'wallet',desc:'Royalties and maintenance fees.',fields:[field('royalty','Royalty (%)','number',true),field('maintenance','Monthly maintenance fee (PHP)','number',true)]},
  {key:'schedules',title:'Classroom Schedules',icon:'calendar-days',desc:'Time slots, actual classes and enrollment combinations.',repeat:'Time slot',fields:[field('start','Start time','time',true),field('end','End time','time',true),field('mwf_capacity','MWF capacity','number',true),field('tths_capacity','TThS capacity','number',true)]},
  {key:'teachers',title:'Teachers & Staff',icon:'contact',desc:'Teacher records and branch assignments.',repeat:'Teacher / staff',fields:[field('name','Name','text',true),field('position','Position','text',true),field('start_date','Start date','date')]},
  {key:'accounts',title:'Application Accounts',icon:'users-round',desc:'Staff and franchise application accounts.',repeat:'Account',fields:[field('application','Application','select',true,['NestGuide','NestHub','Ads Journey']),field('name','Account holder','text',true),field('email','Email / login identifier','text',true)]},
  {key:'families',title:'Students & Families',icon:'graduation-cap',desc:'Parent registration and enrollments.',repeat:'Family / enrollment',fields:[field('parent','Parent name','text',true),field('student','Student name','text',true),field('start_date','Enrollment start date','date'),field('schedule','Preferred enrollment schedule','text',true)]},
  {key:'curriculum',title:'Curriculum Setup',icon:'calendar-range',desc:'Branch starting session and anchor date.',fields:[field('starting_session','Starting curriculum session','text',true),field('calendar_start','Calendar start','date',true),field('current_session','Current curriculum session')]},
  {key:'advertising',title:'Facebook & Advertising',icon:'megaphone',desc:'Page details, connection and advertising configuration.',fields:[field('page_url','Facebook page URL','url',true),field('page_id','Facebook page ID','text',true),field('social_ig','Instagram'),field('social_li','LinkedIn'),field('social_tiktok','TikTok'),field('daily_budget','Daily advertising budget (PHP)','number'),field('notes','Advertising settings / notes','textarea')]},
  {key:'training',title:'Training',icon:'clipboard-check',desc:'Staff training progress and training mode.',fields:[field('admin_training','Head Office / admin training','select',true,['Not started','In progress','Complete']),field('teacher_training','Teacher training','select',true,['Not started','In progress','Complete']),field('training_mode','Training mode','checkbox'),field('notes','Training notes','textarea')]},
  {key:'validation',title:'System Validation',icon:'shield-check',desc:'Missing information and record inconsistencies.'},
  {key:'activation',title:'Activation',icon:'check-circle',desc:'Validate readiness and approve onboarding.'}
];
const validationChecks = [
  'Required franchise information','Invalid or duplicate classroom schedules','Missing enrollment combinations',
  'Students without valid parents','Incorrect franchise or session assignments','Inactive or missing session references',
  'Classroom capacity violations','Missing teacher accounts','Missing curriculum configuration','Outstanding training requirements'
];
const statusNames = {unstarted:'Not started',partial:'Partially complete',complete:'Complete',issue:'Issues'};
const safe = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const blankRow = card => Object.fromEntries(card.fields.map(x=>[x.key,x.type==='checkbox'?false:'']));

function parseDetail(text){
  return JSON.parse(text.replace(/("(?:google_shop_code|facebook_page_id)"\s*:\s*)(\d+)(?=\s*[,}])/g,'$1"$2"'));
}
function mapDetail(r){
 const owners=[1,2].map(n=>({name:r['owner_'+n+'_name'],phone:r['owner_'+n+'_phone'],email:r['owner_'+n+'_email']})).filter(row=>Object.values(row).some(Boolean));
 const duration=r.session_length==null||r.session_length===''?'':Number(r.session_length)*60;
 const programs=[];
 if(r.tuition_fee!=null||duration!=='')programs.push({program:'Playschool',tuition:r.tuition_fee,duration,sessions:''});
 if(r.tuition_fee_special!=null&&r.tuition_fee_special!=='')programs.push({program:'Special needs',tuition:r.tuition_fee_special,duration:'',sessions:''});
 return {
  information:{name:r.name,status:r.status,opening_date:r.opening_date,branch_name:r.branch_name,parent_visit_type:r.parent_visit_type,internal_notes:r.internal_notes},
  owners,programs,
  location:{address:r.address,landmark:r.landmarks,maps:r.google_maps_link,google_shop_code:r.google_shop_code},
  financial:{royalty:r.royalty_rate,maintenance:r.maint_fee},
  curriculum:{starting_session:r.curriculum_anchor_session,calendar_start:r.curriculum_anchor_date,current_session:r.current_session},
  advertising:{page_url:r.social_fb,page_id:r.facebook_page_id,social_ig:r.social_ig,social_li:r.social_li,social_tiktok:r.social_tiktok},
  training:{training_mode:r.training_mode}
 };
}
function detailNotes(key){
 const r=franchiseDraft.record;
 if(!r)return '';
 const info={
 owners:[['Franchise email',r.franchise_email],['Phone',r.phone_number],['Branch phone',r.branch_phone]],
 schedules:[['Schedule description',r.schedule_details],['Special needs schedule',r.special_needs_schedule],['Classroom records','Awaiting session API']],
 curriculum:[['Total hours',r.total_hours]],
 training:[['Training date',Number(r.training_datetime)>0?new Date(Number(r.training_datetime)).toLocaleString('en-PH',{timeZone:'Asia/Manila'}):'Not set']]
 }[key];
 return info?'<div class="franchise-notice">'+info.map(([label,v])=>'<div><strong>'+label+'</strong> · '+safe(v??'')+'</div>').join('')+'</div>':'';
}
async function openExisting(record,target){
 const current=session;
 const host=content.querySelector('#directory');
 const mode=content.querySelector('[data-tab="overview"][aria-current]')?'overview':'manage';
 const message=document.createElement('div');
 message.className='franchise-notice';
 message.setAttribute('role','status');
 message.textContent='Loading '+record.name+'…';
 host.replaceChildren(message);
 try{
  const data=await requestAPI('no_franchise_get?franchise_id='+encodeURIComponent(record.id));
  if(!host.isConnected||session!==current||!ensureSession())return;
  if(data?.franchise?.id!==record.id)throw Error('Mismatched franchise');
  selectDraft(data.franchise);
  franchiseDashboard();
  const opened=franchiseDraft;
  const requests=[loadStaff(opened),loadAccounts(opened),loadHomeAccounts(opened),loadFamilies(opened),loadSchedules(opened)];
  if(target?.key){
   const lock=opened.scheduleTicket;
   await Promise.all(requests);
   if(current===session&&opened===franchiseDraft&&opened.scheduleTicket===lock&&content.querySelector('#branch-picker'))showFoundRecord(target);
  }
 }catch(e){
  if(!host.isConnected||session!==current)return;
  message.textContent=e.status===404?'Franchise not found.':'Could not load this franchise.';
  const back=document.createElement('button');
  back.className='outline';back.textContent='Back to list';back.dataset.action='franchise-tab';back.dataset.tab=mode;
  host.append(back);
 }
}

function newFranchiseDraft(record=null) {
  return {id:record?.id ?? null,record,sections:record?{information:{name:record.name??'',status:record.status??'',opening_date:record.opening_date??''}}:{},saved:new Set()};
}
function cardData(card) {
  if (franchiseDraft.sections[card.key] !== undefined) return franchiseDraft.sections[card.key];
  if(card.key==='training')return {...blankRow(card),training_mode:franchiseDraft.record?.training_mode===true};
  if(card.key==='schedules'&&franchiseDraft.id!==null)return [];
  if (card.key==='schedules') return [
    {start:'09:00',end:'10:30',mwf_capacity:'10',tths_capacity:'10'},
    {start:'11:00',end:'12:30',mwf_capacity:'10',tths_capacity:'10'},
    {start:'14:00',end:'15:30',mwf_capacity:'10',tths_capacity:'10'}
  ];
  return card.repeat ? [blankRow(card)] : blankRow(card);
}
function scheduleIssues(rows) {
  const errors=[];
  const times = new Set();
  for (const row of rows) {
    if (row.start && row.end && row.start >= row.end) errors.push('End time must be after start time.');
    if (row.start && times.has(row.start)) errors.push('Duplicate classroom start time.');
    if (row.start) times.add(row.start);
    for(const key of ['mwf_capacity','tths_capacity']) {
      if(row[key]!=='' && row[key]!=null && (!Number.isInteger(Number(row[key])) || Number(row[key])<=0)) errors.push('Classroom capacity must be a positive whole number.');
    }
  }
  const ordered=rows.filter(x=>x.start&&x.end&&x.start<x.end).slice().sort((a,b)=>a.start.localeCompare(b.start));
  for(let i=1;i<ordered.length;i++) if(ordered[i].start<ordered[i-1].end) errors.push('Classroom time slots overlap.');
  return [...new Set(errors)];
}

function lastWork(t){
 return t.last_day_of_work && t.last_day_of_work!=='1111-11-11'?t.last_day_of_work:'';
}
function staffSummary(rows,today=new Date(Date.now()+28800000).toISOString().slice(0,10)){
 const active=rows.filter(t=>t.is_active);
 const conflicts=active.filter(t=>lastWork(t)&&lastWork(t)<today);
 return {active:active.length,inactive:rows.length-active.length,conflicts};
}
function accountLinks(teachers,users,branch){
 const checked=Array.isArray(users)&&users.every(u=>u&&u.franchise_id===branch&&Number.isInteger(u.id)&&typeof u.is_active==='boolean');
 return teachers.map(t=>{
  const linked=checked?users.filter(u=>u.teacher_id===t.id):[];
  const active=linked.filter(u=>u.is_active);
  const required=t.is_active&&t.admin_type_id===4;
  let label='Account check pending';
  if(checked){
   if(active.length>1)label='Multiple active accounts: '+active.map(u=>'#'+u.id).join(', ');
   else if(active.length===1)label='Active NestGuide account #'+active[0].id;
   else label=linked.length?'Inactive NestGuide account':'No account linked at this branch';
  }
  return {...t,accountLabel:label,accountChecked:checked,accountIssue:checked&&required&&active.length!==1};
 });
}
function staffState(rows){
 if(!rows?.length)return 'unstarted';
 if(staffSummary(rows).conflicts.length||rows.some(t=>t.accountIssue))return 'issue';
 const teachers=rows.filter(t=>t.is_active&&t.admin_type_id===4);
 return teachers.length&&teachers.every(t=>t.accountChecked)?'complete':'partial';
}
function staffLabel(d){
 if(d.staffError)return 'Roster unavailable · Open to retry';
 if(!d.staff)return 'Loading roster…';
 const a=staffSummary(d.staff);
 return a.active+' active · '+a.inactive+' inactive'+(a.conflicts.length?' · '+a.conflicts.length+' employment status to review':'');
}
function rosterHTML(d){
 const refresh='<button class="outline" data-action="staff-refresh">Refresh roster</button>';
 const notice=d.staffNotice?'<p class="franchise-notice" role="status">'+safe(d.staffNotice)+'</p>':'';
 if(d.staffError)return notice+'<p role="alert">Could not load this franchise’s teachers.</p>'+refresh;
 if(!d.staff)return notice+'<p role="status">Loading roster…</p>';
 const a=staffSummary(d.staff);
 const summary='<div class="franchise-top"><strong>'+safe(d.record.name)+' · '+staffLabel(d)+'</strong>'+refresh+'</div>';
 if(!d.staff.length)return summary+notice+'<p>No teacher records for this branch.</p>';
 const value=v=>safe(v==null||v===''?'—':v);
 const rows=d.staff.slice().sort((x,y)=>Number(y.is_active)-Number(x.is_active)||String(x.last_name).localeCompare(String(y.last_name)));
 return summary+notice+'<div class="franchise-list" style="overflow:auto"><table><thead><tr><th>Teacher</th><th>Status</th><th>Contact</th><th>Start date</th><th>NestGuide account</th><th>Action</th></tr></thead><tbody>'+
 rows.map(t=>{
 const name=[t.first_name,t.last_name].filter(Boolean).join(' '),issue=a.conflicts.includes(t),id=Number(t.id);
 return '<tr data-record="teacher-'+id+'"><td><strong>'+value(name)+'</strong><div class="sub">Teacher #'+value(t.id)+'</div></td><td>'+(t.is_active?'Active':'Inactive')+(issue?'<br><span class="setup-state issue">Review employment status</span>':'')+'</td><td>'+value(t.phone)+'<br>'+value(t.email)+'</td><td>'+value(t.start_date)+'</td><td>'+safe(t.accountLabel)+'</td><td><button class="outline" data-action="staff-edit" data-id="'+id+'">'+icon('pencil')+' Edit</button></td></tr>';
 }).join('')+'</tbody></table></div>';
}
function staffEdit(d,id){
 const host=content.querySelector('#staff-roster'),owner=session,t=d?.staff?.find(x=>Number(x.id)===id);
 if(!host||!t||d!==franchiseDraft||!ensureSession()||host.querySelector('dialog')||!Number.isSafeInteger(id)||id<=0)return;
 const addressFields=['address','brgy','city'];
 const addressAvailable=addressFields.every(key=>Object.prototype.hasOwnProperty.call(t,key));
 const coreFields=['first_name','last_name','phone','email','start_date'];
 if(!coreFields.every(key=>Object.prototype.hasOwnProperty.call(t,key))){
  d.staffNotice='This teacher record is incomplete. Refresh the roster before editing.';openFranchiseCard('teachers');return;
 }
 const name=[t.first_name,t.last_name].filter(Boolean).join(' ');
 const input=(key,label,type='text',required=false,wide=false,max=150)=>{
  const v=type==='date'?String(t[key]??'').slice(0,10):String(t[key]??'');
  return '<label class="staff-edit-field'+(wide?' staff-edit-wide':'')+'">'+safe(label)+'<input name="'+key+'" type="'+type+'" value="'+safe(v)+'" '+(required?'required ':'')+(type==='date'?'':'maxlength="'+max+'"')+'></label>';
 };
 const dialog=document.createElement('dialog');
 dialog.className='staff-edit-dialog';dialog.setAttribute('aria-labelledby','staff-edit-title');
 dialog.innerHTML='<style>'+
 '#nestoffice .staff-edit-dialog{position:fixed;inset:0;margin:auto;width:min(620px,calc(100% - 32px));max-height:calc(100dvh - 32px);padding:0;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);box-shadow:0 16px 70px #0c292755;overflow:auto;box-sizing:border-box}#nestoffice .staff-edit-dialog::backdrop{background:#132b29a8}'+
 '#nestoffice .staff-edit-form{padding:20px;display:grid;gap:12px}#nestoffice .staff-edit-form h2{margin:0;font-size:20px}#nestoffice .staff-edit-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}#nestoffice .staff-edit-field{display:grid;gap:4px;font-size:13px;font-weight:650;min-width:0}#nestoffice .staff-edit-field input{width:100%;box-sizing:border-box;min-width:0;padding:8px;border-radius:6px;border:1px solid var(--control-line,var(--line));background:var(--surface);color:var(--ink);font:inherit;font-weight:400}#nestoffice .staff-edit-wide{grid-column:1/-1}#nestoffice .staff-edit-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}#nestoffice .staff-edit-error{color:#A12A22;font-size:13px;margin:0}#nestoffice .staff-edit-context{padding:9px 11px;border-radius:6px;background:var(--bg);font-size:13px;color:var(--sub)}@media(max-width:520px){#nestoffice .staff-edit-form{padding:15px}#nestoffice .staff-edit-grid{grid-template-columns:1fr}}'+
 '</style><form class="staff-edit-form"><div><h2 id="staff-edit-title">Edit teacher</h2><div class="sub">'+safe(d.record.name)+' · Teacher #'+id+'</div></div>'+
 '<div class="staff-edit-context">'+safe(t.is_active?'Active':'Inactive')+' · '+safe(t.accountLabel)+'</div>'+
 '<div class="staff-edit-grid">'+input('first_name','First name','text',true)+input('last_name','Last name','text',true)+input('phone','Mobile number','tel',false,false,40)+input('email','Email','email',false,false,200)+input('start_date','Start date','date')+
 (addressAvailable?input('address','Street address','text',false,true,250)+input('brgy','Barangay','text',false,false,150)+input('city','City / municipality','text',false,false,150):'')+'</div>'+
 '<p id="staff-edit-error" class="staff-edit-error" role="alert" hidden></p><div class="staff-edit-actions"><button type="button" class="outline" id="staff-edit-cancel">Cancel</button><button type="submit" class="primary" id="staff-edit-save">Save changes</button></div></form>';
 host.append(dialog);
 const form=dialog.querySelector('form'),error=dialog.querySelector('#staff-edit-error'),save=dialog.querySelector('#staff-edit-save'),cancel=dialog.querySelector('#staff-edit-cancel');
 let saving=false;
 const live=()=>host.isConnected&&dialog.isConnected&&session===owner&&franchiseDraft===d&&ensureSession();
 const text=key=>String(form.elements.namedItem(key)?.value??'').trim();
 cancel.onclick=()=>{if(!saving)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 form.onsubmit=async e=>{
  e.preventDefault();if(saving||!live())return;
  error.hidden=true;
  const payload={franchise_id:d.id,teacher_id:id,first_name:text('first_name'),last_name:text('last_name'),phone:text('phone'),email:text('email')||null,start_date:text('start_date')||null,update_address:addressAvailable};
  if(addressAvailable)for(const key of addressFields)payload[key]=text(key);
  if(!payload.first_name||!payload.last_name){error.textContent='Enter the teacher’s first and last name.';error.hidden=false;return;}
  saving=true;save.disabled=true;cancel.disabled=true;save.textContent='Saving…';
  for(const el of form.querySelectorAll('input'))el.disabled=true;
  try{
   const result=await requestAPI('no_franchise_teacher_update',{method:'POST',data:payload});
   if(result?.success!==true||Number(result.teacher_id)!==id||Number(result.franchise_id)!==d.id)throw Error('Save not confirmed');
   if(session===owner)usage.done('Edit teacher');
   if(!live())return;
   d.staffNotice=payload.first_name+' '+payload.last_name+' saved.';
   dialog.close();void loadStaff(d);
  }catch(err){if(live()){error.textContent=err.status===404?'Teacher editing API is not published yet.':err.detail||'Could not confirm the save. Refresh the roster before retrying.';error.hidden=false;}}
  finally{if(live()){saving=false;save.disabled=false;cancel.disabled=false;save.textContent='Save changes';for(const el of form.querySelectorAll('input'))el.disabled=false;}}
 };
 dialog.showModal();form.elements.namedItem('first_name')?.focus();
}
function auditAccounts(rows){
 return rows.map(({account:a,teacher:t})=>{
  const issues=[];
  if(a.is_active){
   if(!t||!a.teacher_id||a.teacher_id!==t.id)issues.push('Missing or invalid teacher link');
   else{
    if(!t.is_active)issues.push('Inactive staff record');
    if(t.franchise_id!==a.franchise_id)issues.push('Branch mismatch');
    if(t.admin_type_id!==a.admin_type_id)issues.push('Admin type mismatch');
   }
   if(a.teacher_id&&rows.filter(r=>r.account.is_active&&r.account.teacher_id===a.teacher_id).length>1)issues.push('Multiple active accounts');
  }
  return {a,t,issues};
 });
}
function accountsLabel(d){
 if(d.accountsError)return 'Accounts unavailable · Open to retry';
 if(!d.accounts)return 'Loading accounts…';
 return d.accounts.filter(r=>r.a.is_active).length+' active · '+d.accounts.filter(r=>r.issues.length).length+' to review';
}
function accountsHTML(d){
 const head='<div class="franchise-top"><strong>'+safe(d.record.name)+' · NestGuide · '+accountsLabel(d)+'</strong><button class="outline" data-action="accounts-refresh">Refresh accounts</button></div>';
 if(!d.accounts?.length)return head+(d.accounts?'<p>No NestGuide accounts at this branch.</p>':'');
 return head+'<div class="franchise-list" style="overflow:auto"><table><thead><tr><th>Account</th><th>Status</th><th>Staff record</th><th>Branch ID (account / staff)</th><th>Admin type (account / staff)</th><th>Review</th></tr></thead><tbody>'+
 d.accounts.map(({a,t,issues})=>'<tr data-record="user-'+safe(a.id)+'"><td><strong>'+safe(a.name)+' #'+safe(a.id)+'</strong><br>'+safe(a.email)+'</td><td>'+(a.is_active?'Active':'Inactive')+'</td><td>'+safe(t?t.first_name+' '+t.last_name:'Missing')+' #'+safe(a.teacher_id??'—')+'</td><td>'+safe(a.franchise_id)+' / '+safe(t?.franchise_id??'—')+'</td><td>'+safe(a.admin_type_id)+' / '+safe(t?.admin_type_id??'—')+'</td><td>'+(issues.length?issues.join('<br>'):a.is_active?'Linked':'—')+'</td></tr>').join('')+
 '</tbody></table></div><p>Read only. Checks active NestGuide accounts at this branch. See Teachers & Staff for missing accounts.</p>';
}
function familyParentName(p){
 return String(p.full_name||'').trim()||[p.first_name,p.last_name].map(n=>String(n||'').trim()).filter(Boolean).join(' ')||'Unnamed parent #'+p.id;
}
function auditFamilies({franchise,parents,students,sessions}){
 for(const rows of [parents,students,sessions]){
  if(!Array.isArray(rows)||rows.some(r=>r?.franchise_id!==franchise.id||!Number.isInteger(r.id)||typeof r.is_active!=='boolean')||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid branch response');
 }
 const groups=new Map(parents.map(p=>[p.id,{p,kids:[]}]));
 const byId=new Map(sessions.map(r=>[r.id,r])),slots=new Map(),errors=[],warnings=[],orphans=[];
 const clock=v=>/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(v)?v.slice(0,5):'';
 function range(r){
  const a=clock(r.start_time_slot),b=clock(r.end_time_slot);
  return a&&b&&a<b?a+'–'+b:'';
 }
 function days(r){
  const a=r.scheduled_days;
  return Array.isArray(a)&&a.length>0&&a.length<=3&&new Set(a).size===a.length&&a.every(x=>weekdays.includes(x))?a:[];
 }
 for(const r of sessions.filter(r=>r.is_active&&r.display===true)){
  const k=range(r);
  if(!k||!days(r).length||!Number.isInteger(r.max_students)||r.max_students<1){errors.push('Invalid classroom #'+r.id);continue;}
  if(!slots.has(k))slots.set(k,new Map());
  const slot=slots.get(k);
  for(const day of days(r)){
   if(slot.has(day)){errors.push(k+' '+day+' · multiple classrooms');slot.set(day,null);}
   else slot.set(day,{limit:r.max_students,count:0});
  }
 }
 for(const child of students){
  const group=groups.get(child.parent_id),r=byId.get(child.session_enrolled);
  const who=(child.name||'Student')+' #'+child.id+' · ';
  (group?group.kids:orphans).push({child,r});
  if(!child.is_active)continue;
  if(!group)errors.push(who+'Parent '+(child.parent_id?'#'+child.parent_id+' missing at this branch':'not assigned'));
  else if(!group.p.is_active)errors.push(who+'Inactive parent #'+group.p.id);
  if(!child.enrolled_date||!child.start_date)warnings.push(who+'Missing '+[!child.enrolled_date?'enrollment date':'',!child.start_date?'start date':''].filter(Boolean).join(' and '));
  if(!r){errors.push(who+(child.session_enrolled?'Session #'+child.session_enrolled+' missing at this branch':'No session assigned'));continue;}
  if(!r.is_active){errors.push(who+'Inactive session #'+r.id);continue;}
  if(!days(r).length||!range(r)){errors.push(who+'Invalid schedule #'+r.id);continue;}
  for(const day of days(r)){
   const cell=slots.get(range(r))?.get(day);
   if(cell)cell.count++;
   else errors.push(who+'No unique classroom for '+day+' '+range(r));
  }
 }
 for(const [k,slot] of slots)for(const [day,c] of slot)if(c&&c.count>c.limit)errors.push(k+' '+day+' · over capacity '+c.count+'/'+c.limit);
 for(const {p,kids} of groups.values()){
  if(!p.is_active)continue;
  if(!kids.some(x=>x.child.is_active))warnings.push(familyParentName(p)+(kids.length?' · all children inactive':' · no children linked at this branch'));
  if(!String(p.phone||'').trim()&&!String(p.email||'').trim())warnings.push(familyParentName(p)+' · no phone or email');
 }
 const active=students.filter(x=>x.is_active).length;
 return {groups:[...groups.values()].sort((a,b)=>Number(b.p.is_active)-Number(a.p.is_active)),orphans,slots,errors,warnings,active,total:students.length,parents:parents.filter(p=>p.is_active).length};
}
function familyLabel(d){
 const f=d.families;
 return d.familiesError?'Families unavailable · Open to retry':!f?'Loading families…':f.active+' active students · '+f.errors.length+' issues · '+f.warnings.length+' reminders';
}
function familyView(d){
 const f=d.families;
 const top='<div class="franchise-top"><strong>'+safe(d.record.name)+' · '+familyLabel(d)+'</strong><button class="outline" data-action="families-refresh">Refresh families</button></div>';
 if(!f)return top;
 const table=(labels,rows)=>'<div class="franchise-list" style="overflow:auto"><table><thead><tr>'+labels.map(l=>'<th>'+l+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
 const checks=(label,items,open)=>items.length?'<details '+(open?'open':'')+'><summary style="cursor:pointer;padding:8px 0">'+label+' ('+items.length+')</summary><ul>'+items.map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul></details>':'';
 const grid=table(['Time',...weekdays.map(x=>x.slice(0,3))],[...f.slots.keys()].sort().map(k=>'<tr><td>'+safe(k)+'</td>'+weekdays.map(day=>{
  const c=f.slots.get(k).get(day);
  return '<td>'+(c?(c.count>c.limit?'<strong style="color:#ac2525">Over '+c.count+'/'+c.limit+'</strong>':c.count+'/'+c.limit):'—')+'</td>';
 }).join('')+'</tr>'));
 const children=kids=>kids.length?table(['Student','Status','Session','Enrolled','Start'],kids.map(({child:c,r})=>'<tr data-record="student-'+c.id+'">'+[(c.name||c.preferred_name||'Student')+' #'+c.id,c.is_active?'Active':'Inactive',r?'#'+r.id+' · '+(Array.isArray(r.scheduled_days)?r.scheduled_days:[]).join(', ')+' · '+r.start_time_slot+'–'+r.end_time_slot+(r.is_active?'':' (inactive)'):c.session_enrolled?'Unmatched #'+c.session_enrolled:'Unassigned',c.enrolled_date||'—',c.start_date||'—'].map(x=>'<td>'+safe(x)+'</td>').join('')+'</tr>')):'<p>No children at this branch.</p>';
 const contact=(label,...fields)=>fields.some(Boolean)?'<div>'+label+' · '+fields.filter(Boolean).map(safe).join(' · ')+'</div>':'';
 return top+'<p>'+f.parents+' active parents · '+(f.groups.length-f.parents)+' inactive parents · '+(f.total-f.active)+' inactive students</p>'+checks('Needs correction',f.errors,true)+checks('Reminders',f.warnings,false)+
 '<h3>Daily occupancy</h3><p>Active enrollments / classroom limit. Unmatched days are excluded. This shows scheduled seats, not attendance.</p>'+(f.slots.size?grid:'No active classrooms.')+
 '<h3>Families · '+f.groups.length+'</h3>'+(f.orphans.length?'<h4>Unmatched parent records</h4>'+children(f.orphans):'')+
 f.groups.map(({p,kids})=>'<details data-record="parent-'+p.id+'" style="border-bottom:1px solid #ddd;padding:9px 0"><summary style="cursor:pointer"><strong>'+safe(p.full_name||[p.first_name,p.last_name].filter(Boolean).join(' ')||'Parent')+' #'+p.id+'</strong> · '+(p.is_active?'Active':'Inactive')+' · '+(kids.map(x=>safe(x.child.name||'#'+x.child.id)+(x.child.is_active?'':' (inactive)')).join(', ')||'No children')+'</summary>'+
 contact('Primary',p.phone,p.email)+contact('Second parent',p.second_parent_full_name,p.second_parent_relationship,p.second_parent_phone_number,p.second_parent_email_address)+[1,2].map(i=>contact('Emergency '+i,p['emergency_contact_'+i+'_name'],p['emergency_contact_'+i+'_relationship'],p['emergency_contact_'+i+'_phone_number'])).join('')+children(kids)+'</details>').join('')+'<p>Read only · Parent and student records</p>';
}
async function loadFamilies(d){
 const current=session, ticket=Symbol();
 d.familiesTicket=ticket; d.families=null; d.familiesError=false;
 function update(){
  if(franchiseDraft!==d||session!==current||d.familiesTicket!==ticket)return;
  if(content.querySelector('#families-roster'))openFranchiseCard('families');
  else if(content.querySelector('[data-card="families"].setup-card'))franchiseDashboard();
 }
 update();
 try{
  const data=await requestAPI('no_franchise_families?franchise_id='+encodeURIComponent(d.id));
  if(session!==current||ticket!==d.familiesTicket||!ensureSession())return;
  if(data?.franchise?.id!==d.id)throw Error('Branch mismatch');
  d.families=auditFamilies(data);
 }catch(e){if(session!==current||ticket!==d.familiesTicket)return;d.familiesError=true;}
 update();
}
function homeAudit(data,id){
 if(data?.franchise?.id!==id||!Array.isArray(data.families)||!Array.isArray(data.students))throw Error('Invalid family list');
 const kids=new Map(),seen=new Set(),rows=[];
 for(const c of data.students){
  if(typeof c?.is_active!=='boolean')throw Error('Invalid child');
  if(!c.is_active)continue;
  if(!kids.has(c.parent_id))kids.set(c.parent_id,[]);
  kids.get(c.parent_id).push(c.name||'Student #'+c.id);
 }
 for(const {parent:p,accounts:list} of data.families){
  if(p?.franchise_id!==id||!Number.isInteger(p.id)||seen.has(p.id)||typeof p.is_active!=='boolean'||!Array.isArray(list)||list.some(a=>a?.parent_id!==p.id||typeof a.is_active!=='boolean'))throw Error('Invalid parent link');
  seen.add(p.id);
  const children=kids.get(p.id)||[],active=list.filter(a=>a.is_active),issues=[];
  if(!list.length&&!children.length)continue;
  if(list.length>1)issues.push('Multiple accounts');
  if(!p.is_active&&(active.length||children.length))issues.push('Inactive parent');
  if(children.length&&list.length&&!active.length)issues.push('Account inactive');
  const missing=p.is_active&&children.length>0&&!list.length;
  rows.push({name:familyParentName(p),children,list,issues,missing});
 }
 for(const [key,children] of kids)if(!seen.has(key))rows.push({name:key?'Unmatched parent #'+key:'No parent assigned',children,list:[],issues:['Check parent link at this branch'],missing:false});
 return {rows:rows.sort((a,b)=>Number(!!b.issues.length)-Number(!!a.issues.length)||Number(b.missing)-Number(a.missing)||a.name.localeCompare(b.name)),issues:rows.filter(r=>r.issues.length).length,missing:rows.filter(r=>r.missing).length,active:rows.reduce((n,r)=>n+r.list.filter(a=>a.is_active).length,0)};
}
function homeLabel(d){
 return d.homeError?'NestHome unavailable':!d.home?'Loading NestHome…':'NestHome · '+d.home.active+' active · '+d.home.missing+' missing · '+d.home.issues+' to review';
}
function homeHTML(d){
 const head='<div class="franchise-top"><strong>'+homeLabel(d)+'</strong><button class="outline" data-action="home-refresh">Refresh NestHome</button></div>';
 if(!d.home)return head;
 if(!d.home.rows.length)return head+'<p>No active students or linked parent accounts.</p>';
 const date=v=>{
  if(!v||v==='0')return '—';
  const t=new Date(/^\d+$/.test(String(v))?Number(v):v);
  return Number.isNaN(t.getTime())?'—':t.toLocaleDateString('en-GB',{timeZone:'Asia/Manila',day:'numeric',month:'short',year:'numeric'});
 };
 return head+'<p>Missing logins are rollout reminders for active parents with active children.</p><div class="franchise-list" style="overflow:auto"><table><thead><tr><th>Parent</th><th>Active children</th><th>NestHome login</th><th>Last login</th><th>Password change</th><th>Review</th></tr></thead><tbody>'+
 d.home.rows.map(r=>(r.list.length?r.list:[null]).map(a=>'<tr data-record="parent_user-'+safe(a?.id)+'">'+[r.name,r.children.join(', ')||'—',a?(a.user_id||'#'+a.id)+(a.is_active?' · Active':' · Inactive'):'Missing',date(a?.last_login_at),a?.must_change_password===true?'Required':a?.must_change_password===false?'No':'—',r.issues.join(' · ')||(r.missing?'Reminder':'Linked')].map(x=>'<td>'+safe(x)+'</td>').join('')+'</tr>').join('')).join('')+'</tbody></table></div>';
}
async function loadHomeAccounts(d){
 const current=session, ticket=Symbol();
 d.homeTicket=ticket; d.home=null; d.homeError=false;
 function update(){
  if(franchiseDraft!==d||session!==current||d.homeTicket!==ticket)return;
  if(content.querySelector('#accounts-roster'))openFranchiseCard('accounts');
  else if(content.querySelector('[data-card="accounts"].setup-card'))franchiseDashboard();
 }
 update();
 try{
  const data=await requestAPI('no_franchise_parent_accounts?franchise_id='+encodeURIComponent(d.id));
  if(session!==current||ticket!==d.homeTicket||!ensureSession())return;
  d.home=homeAudit(data,d.id);
 }catch(e){if(session!==current||ticket!==d.homeTicket)return;d.homeError=true;}
 update();
}
async function loadAccounts(d){
 const current=session, ticket=Symbol();
 d.accountsTicket=ticket; d.accounts=null; d.accountsError=false;
 function update(){
  if(franchiseDraft!==d||session!==current||d.accountsTicket!==ticket)return;
  if(content.querySelector('#accounts-roster'))openFranchiseCard('accounts');
  else if(content.querySelector('[data-card="accounts"].setup-card'))franchiseDashboard();
 }
 update();
 try{
  const data=await requestAPI('no_franchise_accounts?franchise_id='+encodeURIComponent(d.id));
  if(session!==current||ticket!==d.accountsTicket||!ensureSession())return;
  if(data?.franchise?.id!==d.id||!Array.isArray(data.accounts)||data.accounts.some(t=>t?.account?.franchise_id!==d.id||typeof t.account.is_active!=='boolean'))throw Error('Roster mismatch');
  d.accounts=auditAccounts(data.accounts);
 }catch(e){if(session!==current||ticket!==d.accountsTicket)return;d.accountsError=true;}
 update();
}
async function loadStaff(d){
 const current=session, ticket=Symbol();
 d.staffTicket=ticket; d.staff=null; d.staffError=false;
 function update(){
  if(franchiseDraft!==d||session!==current||d.staffTicket!==ticket)return;
  if(content.querySelector('#staff-roster'))openFranchiseCard('teachers');
  else if(content.querySelector('[data-card="teachers"].setup-card'))franchiseDashboard();
 }
 update();
 try{
  const data=await requestAPI('no_franchise_teachers?franchise_id='+encodeURIComponent(d.id));
  if(session!==current||ticket!==d.staffTicket||!ensureSession())return;
  if(data?.franchise?.id!==d.id||!Array.isArray(data.teachers)||data.teachers.some(t=>t?.franchise_id!==d.id||typeof t.is_active!=='boolean'))throw Error('Roster mismatch');
  d.staff=accountLinks(data.teachers,data.users,d.id);
 }catch(e){if(session!==current||ticket!==d.staffTicket)return;d.staffError=true;}
 update();
}

const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const patterns=Array.from({length:63},(_,i)=>weekdays.map((_,j)=>j).filter(j=>(i+1)&(1<<j)).join('')).filter(k=>k.length<=3).sort((a,b)=>a.length-b.length||a.localeCompare(b));
const classroom=k=>k==='024'||k==='135';
const dayLabel=k=>k.split('').map(i=>weekdays[i].slice(0,3)).join(' / ');
function scheduleReport(records,hours){
 const slots=new Map(),issues=[],seen=new Set();
 const time=v=>/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(v)?v.slice(0,5):'';
 const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3));
 for(const r of records){
  const start=time(r.start_time_slot),end=time(r.end_time_slot);
  const days=Array.isArray(r.scheduled_days)?r.scheduled_days.map(x=>weekdays.findIndex(w=>w.toLowerCase()===String(x).trim().toLowerCase())).sort():[];
  const key=days.join(''),id='#'+r.id;
  if(seen.has(r.id)){issues.push(id+' repeated in response');continue;}
  seen.add(r.id);
  if(!start||!end||end<=start||!patterns.includes(key)){issues.push(id+' invalid time or unsupported days');continue;}
  if(typeof r.is_active!=='boolean'||typeof r.display!=='boolean')issues.push(id+' missing active or display flag');
  if(r.display===true&&!classroom(key))issues.push(id+' unexpected displayed day combination');
  if(r.display===true&&r.is_active===false)issues.push(id+' inactive but displayed');
  const range=start+'–'+end;
  if(!slots.has(range))slots.set(range,{range,start,end,groups:new Map(),active:0,visible:0});
  const slot=slots.get(range);
  if(!slot.groups.has(key))slot.groups.set(key,[]);
  slot.groups.get(key).push(r);
  if(r.is_active===true){slot.active++;if(r.display===true)slot.visible++;}
 }
 const list=[...slots.values()].sort((a,b)=>a.range.localeCompare(b.range));
 for(const slot of list){
  slot.plan=patterns.map(k=>{
   const matches=slot.groups.get(k)||[],active=matches.filter(r=>r.is_active===true);
   const ids=matches.map(r=>'#'+r.id).join(', ');
   let action='Ready';
   if(!matches.length)action='Missing';
   else if(active.length>1||matches.some(r=>typeof r.is_active!=='boolean'))action='Review conflict';
   else if(!active.length)action='Review inactive';
   else if(active[0].display!==classroom(k))action='Review display';
   else if(classroom(k)&&(!Number.isInteger(+active[0].max_students)||+active[0].max_students<=0))action='Review capacity';
   if(active.length>1)issues.push(slot.range+' '+dayLabel(k)+' · '+active.map(r=>'#'+r.id).join(', ')+' · duplicate active records');
   return {k,ids,action,capacity:active.length===1?active[0].max_students:null};
  });
  if(slot.active&&Number(hours)>0&&minutes(slot.end)-minutes(slot.start)!==Math.round(hours*60))issues.push(slot.range+' differs from the branch session length');
  for(const other of list){
   if(other===slot)break;
   if(slot.active&&other.active&&slot.start<other.end)issues.push(other.range+' overlaps '+slot.range);
  }
 }
 return {list,issues,records};
}
function sessionLabel(d){
 if(d.scheduleError)return 'Sessions unavailable · Retry';
 if(!d.report)return 'Loading sessions…';
 const rows=d.report.records;
 return rows.filter(r=>r.is_active===true&&r.display===true).length+' classrooms · '+rows.filter(r=>r.is_active===true&&r.display===false).length+' active hidden · '+rows.filter(r=>r.is_active===false).length+' inactive';
}
function previewPlan(report,selected){
 const slots=report.list.filter((_,i)=>selected.includes(i));
 if(!slots.length)return '<p class="franchise-notice">Select a time range to preview combinations.</p>';
 const plan=slots.flatMap(s=>s.plan.map(p=>({...p,range:s.range})));
 const missing=plan.filter(p=>p.action==='Missing').length;
 const ready=plan.filter(p=>p.action==='Ready').length;
 const review=plan.length-ready-missing;
 const summary=plan.length+' expected · '+slots.length*2+' displayed · '+slots.length*39+' hidden';
 const head='<div class="schedule-preview"><strong>'+summary+'</strong><br>'+ready+' ready · '+missing+' missing · '+review+' require review</div>';
 return head+slots.map(s=>'<details><summary style="cursor:pointer;padding:7px 0">'+s.range+' · '+s.plan.filter(p=>p.action==='Missing').length+' missing · '+s.plan.filter(p=>p.action.startsWith('Review')).length+' to review</summary>'+sessionTable(['Days','Expected','Existing IDs','Preview'],s.plan.map(p=>[dayLabel(p.k),classroom(p.k)?'Displayed':'Hidden',p.ids||'—',p.action]))+'</details>').join('');
}
function sessionTable(labels,rows){
 return '<div class="franchise-list" style="overflow:auto"><table><thead><tr>'+labels.map(v=>'<th>'+safe(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+safe(v??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function sessionView(d){
 const refresh='<button class="outline" data-action="sessions-refresh">Refresh sessions</button>';
 if(d.scheduleError)return '<p role="alert">Could not load sessions for this franchise.</p>'+refresh;
 if(!d.report)return '<p role="status">Loading sessions…</p>';
 const {list,issues,records}=d.report;
 const summary='<div class="franchise-top"><strong>'+safe(d.record.name)+' · '+sessionLabel(d)+'</strong>'+refresh+'</div>';
 const classrooms=list.flatMap(s=>s.plan.filter(p=>classroom(p.k)).map(p=>[s.range,dayLabel(p.k),p.ids||'—',p.action==='Ready'?p.capacity:'—',p.action]));
 const raw=records.slice().sort((a,b)=>a.id-b.id).map(r=>[r.id,r.name,r.start_time_slot,r.end_time_slot,Array.isArray(r.scheduled_days)?r.scheduled_days.join(', '):'—',r.max_students,r.is_active===true?'Active':r.is_active===false?'Inactive':'Unknown',r.display===true?'Displayed':r.display===false?'Hidden':'Unknown']);
 return summary+(classrooms.length?sessionTable(['Time','Classroom days','Matching IDs','Active seats','Status'],classrooms):'<p>No valid time ranges found.</p>')+
 (issues.length?'<details open><summary style="cursor:pointer;margin:10px 0">Checks to review ('+issues.length+')</summary><ul>'+issues.map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul></details>':'')+
 '<div class="panel" style="margin-top:12px"><h2>Generation preview</h2><p class="sub">Select the actual branch time slots. Only ranges with active displayed records are preselected. Inactive matches need review before reuse. Preview in Xano before confirming creation.</p>'+
 '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:10px">'+list.map((s,i)=>'<label><input type="checkbox" data-range="'+i+'" '+(s.visible?'checked':'')+'> '+s.range+(s.visible?'':' (unconfirmed)')+'</label>').join('')+'</div><div id="generation-plan"></div></div>'+
 '<details><summary style="cursor:pointer">All session records ('+records.length+')</summary>'+sessionTable(['ID','Name','Start','End','Days','Limit','Status','Visibility'],raw)+'</details>';
}
function drawPlan(){
 const target=content.querySelector('#generation-plan'),d=franchiseDraft;
 if(!target||!d?.report)return;
 const selected=[...content.querySelectorAll('[data-range]:checked')].map(el=>Number(el.dataset.range));
 target.innerHTML=previewPlan(d.report,selected)+'<div id="check-plan"></div>';
 const box=target.querySelector('#check-plan');
 if(!selected.length)return;
 const ranges=selected.map(i=>d.report.list[i].range);
 const current=session;
 function button(label,fn){
  const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=label;b.onclick=fn;box.appendChild(b);
 }
 const valid=()=>box.isConnected&&d===franchiseDraft&&current===session;
 async function check(previous){
  if(!valid())return;
  if(previous&&!await officeConfirm('Create '+previous.missing+' hidden enrollment combinations for '+d.record.name+'? Existing sessions will be preserved.',{title:'Create enrollment combinations',confirmLabel:'Create combinations'}))return;
  if(!valid()||!ensureSession())return;
  box.textContent=previous?'Creating combinations…':'Checking live sessions…';
  try{
   const data=await requestAPI('no_franchise_sessions_generate',{method:'POST',data:{franchise_id:d.id,ranges,apply_changes:!!previous,preview_signature:previous?.signature||''}});
   if(!valid())return;
   const p=data.plan;
   if(data.franchise?.id!==d.id||!Array.isArray(p?.issues)||!Array.isArray(p.rows)||p.rows.length!==p.missing||!p.signature)throw Error();
   if(p.issues.length){box.textContent=p.issues.join(' · ');return;}
   if(previous){
    if(p.write&&p.signature===previous.signature){usage.done('Generate sessions');await loadSchedules(d);if(d===franchiseDraft&&current===session&&content.querySelector('#generation-plan'))content.querySelector('#generation-plan').insertAdjacentHTML('afterbegin','<p role="status">Created '+Number(p.missing)+' hidden combinations.</p>');}
    else box.textContent='Plan changed. Refresh sessions and preview again.';
    return;
   }
   if(!p.missing){box.textContent='No missing combinations for these times.';return;}
   box.innerHTML='<details><summary>Review '+p.missing+' proposed hidden sessions</summary><ul>'+p.rows.map(r=>'<li>'+safe(r.start_time_slot)+'–'+safe(r.end_time_slot)+' · '+safe(r.name)+' · limit '+safe(r.max_students)+'</li>').join('')+'</ul></details>';
   button('Create '+p.missing+' hidden combinations',()=>check(p));
  }catch(e){if(valid())box.textContent=previous?'Could not confirm the result. Refresh sessions before retrying.':'Preview unavailable. Check that the generation endpoint is published, then refresh sessions.';}
 }
 button('Preview in Xano',()=>check(null));
}
content.addEventListener('change',e=>{if(e.target.matches('[data-range]'))drawPlan();});
async function loadSchedules(d){
 const current=session,ticket=Symbol();
 d.scheduleTicket=ticket;d.report=null;d.scheduleError=false;
 function update(){
  if(franchiseDraft!==d||session!==current||d.scheduleTicket!==ticket)return;
  if(content.querySelector('#session-directory'))openFranchiseCard('schedules');
  else if(content.querySelector('[data-card="schedules"].setup-card'))franchiseDashboard();
 }
 update();
 try{
  const data=await requestAPI('no_franchise_sessions?franchise_id='+encodeURIComponent(d.id));
  if(session!==current||ticket!==d.scheduleTicket||!ensureSession())return;
  if(data?.franchise?.id!==d.id||!Array.isArray(data.sessions)||data.sessions.some(r=>r?.franchise_id!==d.id))throw Error('Session mismatch');
  d.report=scheduleReport(data.sessions,data.franchise.session_length);
 }catch(e){if(session!==current||ticket!==d.scheduleTicket)return;d.scheduleError=true;}
 update();
}
function sectionStatus(card) {
  if(card.key==='schedules'&&franchiseDraft.id!==null){
    const {report,scheduleError}=franchiseDraft;
    if(scheduleError)return 'issue';
    if(!report||!report.records.length)return 'unstarted';
    if(report.issues.length||!report.list.some(s=>s.visible)||report.list.some(s=>s.active&&s.plan.some(p=>p.action.startsWith('Review'))))return 'issue';
    return report.list.every(s=>s.plan.every(p=>p.action==='Ready'))?'complete':'partial';
  }
  if(card.key==='families'&&franchiseDraft.id!==null){
    const f=franchiseDraft.families;
    if(franchiseDraft.familiesError||f?.errors.length)return 'issue';
    if(!f||(!f.total&&!f.groups.length))return 'unstarted';
    return f.active&&!f.warnings.length?'complete':'partial';
  }
  if(card.key==='accounts'&&franchiseDraft.id!==null){
    const d=franchiseDraft;
    if(d.homeError||d.home?.issues||d.accountsError||d.accounts?.some(r=>r.issues.length))return 'issue';
    if(!d.accounts?.length)return d.home?.rows.length?'partial':'unstarted';
    if(!d.home||d.home.missing)return 'partial';
    return d.accounts.some(r=>r.a.is_active)?'complete':'partial';
  }
  if(card.key==='teachers'&&franchiseDraft.id!==null){
    if(franchiseDraft.staffError)return 'issue';
    if(!franchiseDraft.staff?.length)return 'unstarted';
    return staffState(franchiseDraft.staff);
  }
  if (!franchiseDraft?.saved.has(card.key)){
    const source=franchiseDraft.sections[card.key];
    if(!source||card.key==='training')return 'unstarted';
    const values=(Array.isArray(source)?source:[source]).flatMap(row=>Object.values(row));
    if(!values.some(v=>v!=null&&String(v).trim()!==''))return 'unstarted';
  }
  const data=cardData(card);
  const rows=card.repeat?data:[data];
  if(card.key==='schedules' && scheduleIssues(rows).length) return 'issue';
  if(card.key==='training') {
    if(data.admin_training==='Complete'&&data.teacher_training==='Complete') return 'complete';
    return 'partial';
  }
  const ready=rows.length>0&&rows.every(r=>card.fields.filter(x=>x.required).every(x=>String(r[x.key]??'').trim()!==''));
  return ready?'complete':'partial';
}
function stateChip(state){return '<span class="setup-state '+state+'">'+statusNames[state]+'</span>'}
function businessLabel(status){
 return String(status||'Unknown').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase());
}
function franchiseTop(title,active) {
 setPage('Franchises',title);crumb.textContent=title;
 return '<button class="back" data-page="Franchises">← Franchises</button><div class="franchise-top"><h1>'+safe(title)+'</h1></div>';
}
const branchTools=[
 {key:'enroll',title:'Enrollments',icon:'clipboard-list',desc:'Register students, review trials and manage enrollment.'},
 {key:'attendance',title:'Attendance',icon:'calendar-check',desc:'Review attendance and correct records.',pending:true},
 {key:'makeups',title:'Makeup Sessions',icon:'calendar-plus',desc:'Book and manage makeup visits.',pending:true},
 {key:'calendar',title:'Calendar',icon:'calendar-days',desc:'Teaching dates, holidays and closures.',fields:[field('holiday_notes','Holidays and closures · draft notes','textarea')]},
 {key:'usage',title:'Application Usage',icon:'activity',desc:'Teacher and franchisee activity.',pending:true}
];
const branchGroups=[
 ['Franchise Setup',['information','owners','location','programs','financial','advertising']],
 ['Operations',['enroll','families','teachers','schedules','attendance','makeups','calendar']],
 ['Applications',['accounts','usage']],
 ['Onboarding',['curriculum','training','validation','activation']]
];
function branchBack(){
 return '<button class="back" data-action="franchise-back">← '+safe(franchiseDraft.record?.name||'Franchise dashboard')+'</button>';
}
function branchPicker(id){
 return '<select aria-label="Switch franchise" class="franchise-filter" style="max-width:100%;width:100%;margin:4px 0" id="branch-picker">'+directory.map(r=>pfOption(r.id,r.name+(r.training_mode?' · Training':''),id)).join('')+'</select>';
}
function switchBranch(record,target){
 if(!record)return;
 content.innerHTML=franchiseTop('Opening franchise','manage')+'<section id="directory"></section>';
 void openExisting(record,target);
}
content.addEventListener('change',e=>{
 if(e.target.id==='branch-picker'&&ensureSession())switchBranch(directory.find(r=>r.id===Number(e.target.value)));
});
function branchTool(key){
 const tool=branchTools.find(t=>t.key===key);
 if(!tool||!franchiseDraft)return;
 if(key==='enroll'&&franchiseDraft.id!==null){enrollmentMenu();return;}
 if(key==='calendar'){openFranchiseCard(key);return;}
 setPage('Franchises',tool.title,franchiseDraft.id);crumb.textContent=tool.title;
 content.innerHTML=branchBack()+'<h1>'+tool.title+'</h1><p class="note">'+(franchiseDraft.id===null?'Create the franchise record first.':'This feature is not connected yet.')+'</p>';
}
function franchiseDashboard(record=null,notice='') {
 if(!franchiseDraft || (record&&franchiseDraft.id!==record.id)) franchiseDraft=newFranchiseDraft(record);
 const d=franchiseDraft,existing=d.id!==null,info=d.sections.information??{};
 const training=d.sections.training??{};
 const complete=cards.filter(c=>sectionStatus(c)==='complete').length;
 const issues=cards.filter(c=>sectionStatus(c)==='issue').length;
 const progress=Math.round(complete/cards.length*100),outstanding=cards.length-complete;
 const title=existing?(d.record?.name||info.name||'Franchise'):'Add Franchise';
 setPage('Franchises',existing?'Manage Franchise':'Add Franchise',d.id);
 crumb.textContent=title;
 function row(key){
  const c=[...cards,...branchTools].find(c=>c.key===key),tool=branchTools.includes(c);
  const desc=key==='families'&&existing?familyLabel(d):key==='accounts'&&existing?'NestGuide · '+accountsLabel(d)+' · '+homeLabel(d):key==='teachers'&&existing?staffLabel(d):key==='schedules'&&existing?sessionLabel(d):c.desc;
  const label=tool?'<span class="sub">'+(c.pending?'Not connected':key==='calendar'?'Draft notes':'')+'</span>':stateChip(sectionStatus(c));
  return '<button type="button" class="setup-card branch-row" data-action="'+(tool?'branch-tool':'franchise-card')+'" data-card="'+key+'"><span class="branch-row-icon">'+icon(c.icon)+'</span><span class="branch-row-text"><strong>'+safe(c.title)+'</strong><span class="sub">'+safe(desc)+'</span></span><span class="branch-row-state">'+label+'</span>'+icon('chevron-right')+'</button>';
 }
 function group(index,title){
  return '<section class="branch-panel"><h2>'+title+'</h2><div class="branch-rows">'+branchGroups[index][1].map(row).join('')+'</div></section>';
 }
 content.innerHTML='<button class="back" data-page="Franchises">← Franchises</button>'+
 '<div class="branch-heading"><div><h1>'+safe(title)+'</h1><div class="branch-meta">'+(existing?'<span class="sub">#'+safe(d.id)+'</span><span class="branch-tag">'+safe(businessLabel(info.status))+'</span><span class="branch-tag '+(d.record?.is_onboarded===true?'branch-tag-ready':'')+'">'+(d.record?.is_onboarded===true?'Onboarded':'Not onboarded')+'</span>'+((training.training_mode??d.record?.training_mode)?'<span class="branch-tag">Training mode</span>':''):'<span class="sub">'+safe(info.name||'New franchise draft')+'</span>')+'</div></div>'+(existing?'<label class="branch-switch"><span class="sub">Switch franchise</span>'+branchPicker(d.id)+'</label>':'')+'</div>'+
 '<div class="branch-progress"><div><strong>Setup '+progress+'%</strong><span class="sub"> · '+outstanding+' outstanding · '+issues+' with issues</span></div><div class="progress-track" role="progressbar" aria-label="Setup completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+progress+'"><div class="progress-fill" style="width:'+progress+'%"></div></div><div class="franchise-legend">'+['complete','partial','unstarted','issue'].map(stateChip).join('')+'</div></div>'+
 '<div class="branch-workspace"><div class="branch-column">'+(existing?group(1,'Daily operations')+group(2,'Application accounts & usage'):group(0,'Franchise details')+group(3,'Onboarding & readiness'))+'</div><div class="branch-column">'+(existing?group(0,'Franchise details')+group(3,'Onboarding & readiness'):group(1,'Daily operations')+group(2,'Application accounts & usage'))+'</div></div>'+
 '<div role="status" class="franchise-notice '+(notice?'saved':'')+'">'+safe(notice||'Setup progress reflects available fields. Draft changes remain in this session until their save APIs are connected.')+'</div>';
 icons();
}
const drafts=new Map();
let directory=[];
let directoryFilter="current",directorySearch="";
function selectDraft(r=null){
 const id=r?.id??null;
 if(!drafts.has(id))drafts.set(id,newFranchiseDraft(r));
 franchiseDraft=drafts.get(id);
 if(r){
   franchiseDraft.record=r;
   for(const [key,value] of Object.entries(mapDetail(r))){
     if(!franchiseDraft.saved.has(key))franchiseDraft.sections[key]=value;
   }
 }
}
function locationGroup(record){
 if(record.training_mode)return 'training';
 if(record.status==='closed')return 'closed';
 if(record.status==='active')return record.is_onboarded?'onboarded':'waiting';
 return 'opening';
}
const locationGroups=[
 ['onboarded','Active · onboarded'],['waiting','Active · awaiting onboarding'],
 ['opening','Opening / on hold / other'],['training','Training locations'],['closed','Closed locations']
];
function locationMatchesFilter(r,filter){
 const group=locationGroup(r);
 return filter==='all'||(filter==='current'?['onboarded','waiting','opening'].includes(group):group===filter);
}
function locationRows(rows){
 return locationGroups.map(([key,title])=>{
  const group=rows.filter(r=>locationGroup(r)===key);
  if(!group.length)return '';
  return '<section class="location-group"><h2>'+safe(title)+' <span class="location-count">'+group.length+'</span></h2><div class="location-grid">'+group.map(r=>'<button class="location-row" type="button" data-action="open-existing" data-id="'+r.id+'" aria-label="Open '+safe(r.name)+'"><span class="location-name">'+safe(r.name||'Unnamed franchise')+'</span><span class="location-meta">'+(key==='opening'||key==='training'?safe(businessLabel(r.status))+' · ':'')+(key==='closed'||key==='opening'||key==='training'?(r.is_onboarded?'Onboarded · ':'Not onboarded · '):'')+'#'+r.id+'</span>'+icon('chevron-right')+'</button>').join('')+'</div></section>';
 }).join('')||'<div class="franchise-notice">No matching franchises.</div>';
}
async function franchiseList(mode='manage'){
 if(mode==='overview'){directoryFilter='waiting';directorySearch='';}
 setPage('Franchises','Franchises');crumb.textContent='Franchises';
 content.innerHTML='<div class="location-header"><div><h1>Franchises</h1></div><div class="location-actions"><button class="outline" data-op="Search records" data-module="Data Maintenance">'+icon('search')+'Find student, parent or staff</button><button class="primary" data-action="franchise-tab" data-tab="add">'+icon('plus')+'Add franchise</button></div></div><section id="directory">Loading franchises…</section>';
 icons();
 const host=content.querySelector('#directory'),current=session;
 directory=[];
 try{
  const data=await requestAPI('no_franchise_list');
  if(!host.isConnected||session!==current||!ensureSession())return;
  if(!Array.isArray(data?.franchises)||data.franchises.some(r=>!Number.isInteger(r?.id)||typeof r.training_mode!=='boolean'||typeof r.is_onboarded!=='boolean'))throw Error('Unexpected response');
  directory=data.franchises.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name))||a.id-b.id);
 }catch(e){
  if(host.isConnected&&session===current)host.innerHTML='<p role="alert">Could not load franchises.</p><button class="outline" data-action="franchise-tab" data-tab="'+mode+'">Retry</button>';
  return;
 }
 const filters=[['current','Current locations'],['onboarded','Onboarded'],['waiting','Onboarding queue'],['opening','Opening / on hold'],['training','Training'],['closed','Closed'],['all','All']];
 host.innerHTML='<div class="location-toolbar"><label class="location-search"><span class="sub">Find a franchise</span><div>'+icon('search')+'<input type="search" class="franchise-filter" placeholder="Name or branch ID" aria-label="Find franchise"></div></label><button class="outline" type="button" data-refresh-locations>'+icon('refresh-cw')+'Refresh</button><span class="sub" id="count" aria-live="polite"></span></div><div class="location-filters" aria-label="Filter franchises">'+filters.map(([key,label])=>'<button type="button" data-location-filter="'+key+'">'+safe(label)+' <span>'+directory.filter(r=>locationMatchesFilter(r,key)).length+'</span></button>').join('')+'</div><div id="location-results"></div>'+
 (drafts.has(null)?'<button class="link" data-action="franchise-tab" data-tab="add">Continue new franchise draft</button>':'');
 const search=host.querySelector('input');
 search.value=directorySearch;
 function render(){
  const q=search.value.trim().toLowerCase(),rows=directory.filter(r=>(String(r.name).toLowerCase().includes(q)||String(r.id)===q)&&locationMatchesFilter(r,directoryFilter));
  host.querySelector('#count').textContent=rows.length+' of '+directory.length+' locations';
  host.querySelectorAll('[data-location-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.locationFilter===directoryFilter)));
  host.querySelector('#location-results').innerHTML=locationRows(rows);
  icons();
 }
 search.oninput=()=>{directorySearch=search.value;directoryFilter=search.value.trim()?'all':'current';render()};
 host.querySelectorAll('[data-location-filter]').forEach(b=>b.onclick=()=>{directoryFilter=b.dataset.locationFilter;render()});
 host.querySelector('[data-refresh-locations]').onclick=()=>franchiseList('manage');
 render();
}
function fieldHtml(f,index,value) {
  const name='f_'+index+'_'+f.key;
  const val=safe(value);
  const attr='name="'+name+'"';
  const label=safe(f.label);
  if(f.type==='checkbox')return '<label class="field wide check-field"><span><input type="checkbox" '+attr+' '+(value===true?'checked':'')+'> '+label+'</span></label>';
  let el='';
  if(f.type==='select')el='<select '+attr+'><option value="">Select…</option>'+(value&&!f.options.some(o=>o.toLowerCase()===String(value).toLowerCase())?[value,...f.options]:f.options).map(o=>'<option value="'+safe(o)+'" '+(String(o).toLowerCase()===String(value??'').toLowerCase()?'selected':'')+'>'+safe(o)+'</option>').join('')+'</select>';
  else if(f.type==='textarea')el='<textarea '+attr+'>'+val+'</textarea>';
  else el='<input '+attr+' type="'+f.type+'" value="'+val+'" '+(f.type==='number'?'min="0" step="any"':'')+'>';
  return '<label class="field '+(f.type==='textarea'?'wide':'')+'">'+label+el+'</label>';
}
function readFranchiseForm(card) {
  const form=content.querySelector('.franchise-form');
  if(!form)return cardData(card);
  const count=card.repeat?form.querySelectorAll('.repeat-row').length:1;
  const rows=Array.from({length:count},(_,i)=>Object.fromEntries(card.fields.map(f=>{
    const input=form.elements.namedItem('f_'+i+'_'+f.key);
    return [f.key,f.type==='checkbox'?!!input?.checked:String(input?.value??'').trim()];
  })));
  return card.repeat?rows:rows[0];
}
function schedulePreview(rows) {
  if(!rows.length&&franchiseDraft?.id!=null)return '';
  const n=rows.filter(r=>r.start&&r.end).length;
  const problems=scheduleIssues(rows);
  return '<div class="schedule-preview"><strong>Combination preview:</strong> '+(n*2)+' displayed classroom schedules · '+(n*39)+' hidden combinations · '+(n*41)+' total unique session records. Only displayed classroom schedules count toward physical capacity.'+(problems.length?'<br><strong>Issues:</strong> '+problems.map(safe).join(' '):'')+'<br>Generation and existing-session reconciliation will be handled by a separate preview/apply API.</div>';
}
function editorHeader(card) {
  setPage('Franchises',card.title,franchiseDraft.id);crumb.textContent=card.title;
  return branchBack()+'<div class="franchise-top"><div><h1>'+safe(card.title)+'</h1><p class="sub">'+safe(card.desc)+'</p></div>'+stateChip(sectionStatus(card))+'</div>';
}
function openFranchiseCard(key,working) {
  const card=[...cards,...branchTools].find(c=>c.key===key);
  if(!card || !franchiseDraft) return;
  if(key==='schedules'&&franchiseDraft.id!==null){
    content.innerHTML=editorHeader(card)+'<section id="session-directory">'+sessionView(franchiseDraft)+'</section>';
    drawPlan();void classroomEditor(franchiseDraft);icons();return;
  }
  if(key==='families'&&franchiseDraft.id!==null){
    content.innerHTML=editorHeader(card)+'<div class="entry-row" style="margin-bottom:10px"><button class="outline" data-op="Withdraw Student" data-module="Students">Withdraw Student</button></div><section id="families-roster">'+familyView(franchiseDraft)+'</section>';
    icons();return;
  }
  if(key==='accounts'&&franchiseDraft.id!==null){
    content.innerHTML=editorHeader(card)+'<section id="accounts-roster">'+accountsHTML(franchiseDraft)+'<hr>'+homeHTML(franchiseDraft)+'</section>';
    icons();return;
  }
  if(key==='teachers'&&franchiseDraft.id!==null){
    content.innerHTML=editorHeader(card)+'<section id="staff-roster">'+rosterHTML(franchiseDraft)+'</section>';
    icons();return;
  }
  let html=editorHeader(card)+detailNotes(key);
  if(key==='validation'){
    html+='<div class="franchise-form"><div class="validation-list">'+validationChecks.map(label=>'<div class="validation-row">'+icon('circle')+'<span>'+safe(label)+'</span><span class="setup-state">Not checked</span></div>').join('')+'</div><div class="form-actions"><button class="primary" disabled>Run validation</button></div></div><div class="franchise-notice">The validation API must check existing Xano records before activation.</div>';
  } else if(key==='activation'){
    html+='<div class="franchise-form"><div class="validation-list"><div class="validation-row">Business status<span class="setup-state">'+safe(franchiseDraft.sections.information?.status||'Not set')+'</span></div><div class="validation-row">Software onboarding<span class="setup-state">'+(franchiseDraft.record?.is_onboarded?'Onboarded':'Not onboarded')+'</span></div><div class="validation-row">System validation<span class="setup-state">Not checked</span></div><div class="validation-row">Training requirements<span class="setup-state">Not checked</span></div></div><div class="form-actions"><button class="primary" disabled>Approve onboarding</button></div></div><div class="franchise-notice">Activation will update onboarding independently from business status after server-side validation.</div>';
  } else {
    const data=working??cardData(card);
    const rows=card.repeat?data:[data];
    html+='<form class="franchise-form" data-franchise-editor="'+key+'">'+
      rows.map((row,i)=>(card.repeat?'<div class="repeat-row"><div class="repeat-head">'+safe(card.repeat)+' '+(i+1)+'<button type="button" class="remove-row" data-action="remove-franchise-row" data-card="'+key+'" data-index="'+i+'">Remove</button></div>':'')+
        '<div class="form-fields">'+card.fields.map(f=>fieldHtml(f,i,row[f.key])).join('')+'</div>'+(card.repeat?'</div>':'')).join('')+
      (card.repeat?'<button type="button" class="outline" data-action="add-franchise-row" data-card="'+key+'">'+icon('plus')+' Add '+safe(card.repeat)+'</button>':'')+
      (key==='schedules'?'<div class="schedule-preview-wrap">'+schedulePreview(rows)+'</div>':'')+
      '<div class="form-actions"><button type="submit" class="primary">Save draft</button><button type="button" class="outline" data-action="franchise-back">Cancel</button></div></form><div class="franchise-notice">Save draft keeps changes in this session only. Xano remains unchanged.</div>';
  }
  content.innerHTML=html;
  icons();
}
function franchiseAction(button) {
  const action=button.dataset.action;
  if(action==='branch-tool'){branchTool(button.dataset.card);return true;}
  if(action==='sessions-refresh'){void loadSchedules(franchiseDraft);return true;}
  if(action==='families-refresh'){void loadFamilies(franchiseDraft);return true;}
  if(action==='home-refresh'){void loadHomeAccounts(franchiseDraft);return true;}
  if(action==='accounts-refresh'){void loadAccounts(franchiseDraft);return true;}
  if(action==='staff-refresh'){if(franchiseDraft)franchiseDraft.staffNotice='';void loadStaff(franchiseDraft);return true;}
  if(action==='staff-edit'){staffEdit(franchiseDraft,Number(button.dataset.id));return true;}
  if(action==='open-existing'){
    const record=directory.find(r=>r.id===Number(button.dataset.id));
    if(record){openExisting(record);}
    return true;
  }
  if(action==='franchise-tab'){
    if(button.dataset.tab==='add'){
      selectDraft();
      franchiseDashboard();
    }else franchiseList(button.dataset.tab);
    return true;
  }
  if(action==='franchise-back'){franchiseDashboard();return true;}
  if(action==='franchise-card'){openFranchiseCard(button.dataset.card);return true;}
  if(action==='add-franchise-row'||action==='remove-franchise-row'){
    const card=cards.find(c=>c.key===button.dataset.card);
    if(!card?.repeat)return true;
    const rows=readFranchiseForm(card);
    if(action==='add-franchise-row')rows.push(blankRow(card));
    else rows.splice(Number(button.dataset.index),1);
    openFranchiseCard(card.key,rows);
    return true;
  }
  return false;
}
content.addEventListener('submit',event=>{
  const form=event.target;
  const key=form.dataset.franchiseEditor;
  if(!key)return;
  event.preventDefault();
  if(!ensureSession()||!franchiseDraft)return;
  const card=[...cards,...branchTools].find(c=>c.key===key);
  if(!card?.fields)return;
  franchiseDraft.sections[key]=readFranchiseForm(card);
  franchiseDraft.saved.add(key);
  usage.event('draft_saved');franchiseDashboard(null,card.title+' draft saved for this session only. No database changes.');
});
content.addEventListener('input',event=>{
  if(event.target.closest('[data-franchise-editor="schedules"]')){
    const wrap=content.querySelector('.schedule-preview-wrap');
    if(wrap)wrap.innerHTML=schedulePreview(readFranchiseForm(cards.find(c=>c.key==='schedules')));
  }
});


/* Parent follow-ups — authenticated NestOffice APIs, using the existing office session. */
const pfStatuses={pending:'Pending',reviewing:'Reviewing',contact_scheduled:'Contact scheduled',contacted:'Contacted',survey_sent:'Survey sent',survey_completed:'Survey completed',closed:'Closed',no_contact_required:'No contact required'};
const pfLang={en:'English',tl:'Tagalog',ceb:'Bisaya'};
const pfArray=v=>Array.isArray(v)?v:[];
const pfStatus=v=>pfStatuses[v]||String(v||'').replaceAll('_',' ');
const pfDate=(v,withTime=false)=>{
 if(!v||v==='0')return '—';
 if(/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return String(v);
 const d=new Date(/^\d+$/.test(String(v))?Number(v):v);
 return Number.isNaN(+d)?'—':d.toLocaleString('en-PH',{timeZone:'Asia/Manila',year:'numeric',month:'short',day:'numeric',...(withTime?{hour:'numeric',minute:'2-digit'}:{})});
};
const pfText=v=>v==null||v===''?'—':typeof v==='object'?JSON.stringify(v):String(v);
const pfPair=(label,v)=>'<div class="validation-row"><strong>'+safe(label)+'</strong><span style="margin-left:auto;text-align:right;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0">'+safe(pfText(v))+'</span></div>';
const pfPanel=(title,body)=>'<section class="panel" style="margin-bottom:14px;padding:16px;overflow-wrap:anywhere"><h2>'+safe(title)+'</h2>'+body+'</section>';
const pfTable=(labels,rows)=>'<div class="franchise-list" style="overflow:auto"><table><thead><tr>'+labels.map(x=>'<th>'+safe(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const pfRow=cols=>'<tr>'+cols.map(x=>'<td>'+safe(pfText(x))+'</td>').join('')+'</tr>';
const pfOption=(value,label,selected)=>'<option value="'+safe(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+safe(label)+'</option>';
const pfSurveyStatus=s=>s.status==='completed'?'Completed':s.status==='in_progress'?'In progress':s.status==='sent'?(s.opened_at?'Opened':'Sent'):s.status==='created'?'Not sent':pfStatus(s.status);
function pfHead(title){return '<button type="button" class="back" data-pf="list">← Withdrawal feedback</button><div class="heading"><div><h1>'+safe(title)+'</h1><p class="sub">Feedback / Parent feedback / Withdrawal feedback</p></div></div>'}
let pfState={status:'pending',branch:'',page:1,branches:[],names:new Map()};
let feedbackPending=null,feedbackTimer=null,feedbackFlight=null,feedbackOwner=null;
function feedbackBadge(){
 return '<span class="branch-tag" data-feedback-count style="margin-left:auto;font-variant-numeric:tabular-nums" hidden></span>';
}
function renderFeedbackCount(){
 root.querySelectorAll('[data-feedback-count]').forEach(b=>{
  b.hidden=feedbackPending===null;
  if(feedbackPending===null)return;
  b.textContent=String(feedbackPending);
  b.classList.toggle('branch-tag-ready',feedbackPending>0);
  b.title=feedbackPending+' pending withdrawal feedback '+(feedbackPending===1?'case':'cases');
  b.setAttribute('aria-label',b.title);
 });
}
function stopFeedbackCounter(){
 clearInterval(feedbackTimer);feedbackTimer=null;feedbackPending=null;feedbackFlight=null;feedbackOwner=null;renderFeedbackCount();
}
function startFeedbackCounter(){
 stopFeedbackCounter();
 void refreshFeedbackCount();
 feedbackTimer=setInterval(()=>{if(!document.hidden)void refreshFeedbackCount()},60000);
}
async function refreshFeedbackCount(){
 if(!session||document.hidden||!ensureSession())return;
 if(feedbackFlight&&feedbackOwner===session)return feedbackFlight;
 const owner=session;feedbackOwner=owner;
 const flight=(async()=>{
  try{
   const result=await requestAPI('no_parent_followups_get?status=pending&page=1&per_page=25',{trackUsage:false});
   if(owner!==session)return;
   const f=result?.followups;
   if(!result?.success||!Array.isArray(f?.items))throw Error('Count unavailable');
   const n=f.itemsTotal;
   if(Number.isInteger(n)&&n>=0)feedbackPending=n;
   else if(f.nextPage==null&&(!f.pageTotal||f.pageTotal===1))feedbackPending=f.items.length;
   else feedbackPending=null;
   renderFeedbackCount();
  }catch(e){
   if(owner===session){feedbackPending=null;renderFeedbackCount()}
  }
 })();
 feedbackFlight=flight;
 try{await flight}finally{if(feedbackFlight===flight){feedbackFlight=null;feedbackOwner=null}}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session)void refreshFeedbackCount()});
function feedbackHeader(section='parent',kind='withdrawal'){
 const tab=(value,label,active,badge=false)=>'<button type="button" data-pf="'+value+'" '+(active?'aria-current="page"':'')+'>'+label+(badge?feedbackBadge():'')+'</button>';
 return '<div class="heading"><h1>Feedback</h1></div><div class="franchise-tabs" aria-label="Feedback groups">'+tab('parent','Parent feedback',section==='parent',true)+tab('franchise','Franchise feedback',section==='franchise')+tab('teacher','Teacher feedback',section==='teacher')+'</div>'+
 (section==='parent'?'<div class="franchise-tabs" aria-label="Parent feedback categories">'+tab('regular','Regular feedback',kind==='regular')+tab('withdrawal','Withdrawal feedback',kind==='withdrawal',true)+'</div>':'');
}
function feedbackPage(section='parent',kind='withdrawal'){
 if(section==='parent'&&kind==='withdrawal'){pfList(1);return;}
 setPage('Feedback',section==='parent'?'Regular parent feedback':section==='franchise'?'Franchise feedback':'Teacher feedback');
 content.innerHTML=feedbackHeader(section,kind)+'<div class="franchise-form"><p><strong>'+ (section==='parent'?'Regular parent feedback':section==='franchise'?'Franchise feedback':'Teacher feedback')+'</strong></p><p class="sub">'+(section==='parent'?'NestHome feedback is collected already. The reporting screen will be connected here.':'This feedback section will be developed later.')+'</p></div>';
 renderFeedbackCount();icons();void refreshFeedbackCount();
}
function pfLive(host,current){return host.isConnected&&session===current&&ensureSession()}
function pfError(e){return e.status===401?'Please sign in again.':e.detail||'Unable to complete the request. Please try again.'}
async function pfGet(path,params={}){const q=new URLSearchParams(params).toString();const r=await requestAPI(path+(q?'?'+q:''));if(!r?.success)throw Error('Unexpected response');return r}
async function pfPost(path,data){const r=await requestAPI(path,{method:'POST',data});if(!r?.success)throw Error('Unexpected response');if(data.apply!==false){if(path!=='no_student_withdraw')usage.done(path);void refreshFeedbackCount();}return r}
async function pfBranches(host,current){
 if(pfState.branches.length)return pfState.branches;
 const r=await requestAPI('no_franchise_list');
 if(!pfLive(host,current))return [];
 if(!Array.isArray(r?.franchises))throw Error('Invalid franchise list');
 pfState.branches=r.franchises.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 return pfState.branches;
}
function pfBranchName(id){return pfState.branches.find(x=>Number(x.id)===Number(id))?.name||'Branch #'+id}
async function pfList(page=1){
 setPage('Feedback','Withdrawal feedback');pfState.page=page;
 content.innerHTML=feedbackHeader('parent','withdrawal')+'<div id="pf-list"><div class="franchise-top" style="justify-content:flex-start;align-items:flex-end"><label style="min-width:160px">Status <select class="franchise-filter" data-pf-filter="status">'+Object.entries(pfStatuses).map(([v,l])=>pfOption(v,l,pfState.status)).join('')+'</select></label><label style="min-width:210px">Franchise <select class="franchise-filter" data-pf-filter="branch">'+pfOption('','All franchises',pfState.branch)+pfState.branches.map(b=>pfOption(b.id,b.name,pfState.branch)).join('')+'</select></label><button class="outline" data-pf="refresh">Refresh</button><button class="primary" data-pf="create">Add inactive family</button></div><div id="pf-rows" role="status">Loading follow-ups…</div></div>';renderFeedbackCount();icons();void refreshFeedbackCount();
 const host=content.querySelector('#pf-list'),current=session,rows=host.querySelector('#pf-rows');
 host.querySelector('[data-pf-filter="status"]').onchange=e=>{pfState.status=e.target.value;pfList(1)};
 host.querySelector('[data-pf-filter="branch"]').onchange=e=>{pfState.branch=e.target.value;pfList(1)};
 const params={status:pfState.status,page,per_page:25};if(pfState.branch)params.franchise_id=pfState.branch;
 try{
  const [r]=await Promise.all([pfGet('no_parent_followups_get',params),pfBranches(host,current).catch(()=>[])]);
  if(!pfLive(host,current))return;
  const branchSelect=host.querySelector('[data-pf-filter="branch"]');branchSelect.innerHTML=pfOption('','All franchises',pfState.branch)+pfState.branches.map(b=>pfOption(b.id,b.name,pfState.branch)).join('');
  const f=r.followups;if(!Array.isArray(f?.items))throw Error('Invalid follow-ups');
  if(params.status==='pending'&&!params.franchise_id&&Number.isInteger(f.itemsTotal)&&f.itemsTotal>=0){feedbackPending=f.itemsTotal;renderFeedbackCount()}
  rows.innerHTML='<p class="sub" style="margin-bottom:10px">'+safe(f.itemsTotal??f.items.length)+' matching cases</p>'+pfTable(['Franchise','Family','Inactive since','Sessions','Status','Next contact',''],f.items.length?f.items.map(x=>{
    const n=pfState.names.get(Number(x.parent_id));
    return '<tr>'+[pfBranchName(x.franchise_id),n||'Parent #'+x.parent_id+' · Student #'+x.student_id,pfDate(x.inactivated_at),x.total_sessions_attended??'—',pfStatus(x.status),pfDate(x.followup_date)].map(v=>'<td>'+safe(v)+'</td>').join('')+'<td><button class="link" data-pf="detail" data-id="'+safe(x.id)+'">Open '+icon('chevron-right')+'</button></td></tr>'
  }):['<tr><td colspan="7" class="empty-state">No follow-ups in this status.</td></tr>'])+'<div class="franchise-top" style="margin-top:12px"><button class="outline" data-pf="page" data-page-number="'+safe(f.prevPage??'')+'" '+(f.prevPage?'':'disabled')+'>Previous</button><span class="sub">Page '+safe(f.curPage??page)+' of '+safe(Math.max(1,f.pageTotal??1))+'</span><button class="outline" data-pf="page" data-page-number="'+safe(f.nextPage??'')+'" '+(f.nextPage?'':'disabled')+'>Next</button></div>';icons();
 }catch(e){if(pfLive(host,current))rows.innerHTML='<div class="franchise-notice" role="alert">'+safe(pfError(e))+'</div><button class="outline" data-pf="refresh">Retry</button>'}
}
function pfAnswer(r){
 const a=r.response||{},opts=pfArray(r.response_options_snapshot);
 const label=v=>opts.find(o=>String(o.value)===String(v))?.label??v;
 if(r.status==='skipped')return 'Not answered';
 if(a.text!=null)return a.text;
 if(Array.isArray(a.values))return a.values.map(label).join(', ');
 if(Array.isArray(a.labels))return a.labels.join(', ');
 if(a.label!=null)return a.label;
 if(a.value!=null)return label(a.value);
 return pfText(a);
}
function pfSnapshot(f){
 const a=f.attendance_snapshot||{},u=f.usage_snapshot||{},fb=f.feedback_snapshot||{};
 const feedback=pfArray(fb.responses);
 return pfPanel('Attendance & NestHome usage',
 pfPair('Attended sessions',f.total_sessions_attended??a.present)+pfPair('Last attendance',pfDate(f.last_attendance_date??a.last_attendance_date))+pfPair('NestHome sessions before leaving',u.sessions_started)+pfPair('Last recorded NestHome activity',pfDate(u.last_activity_at,true))+pfPair('Recorded active time',u.recorded_active_duration_ms==null?null:Math.round(u.recorded_active_duration_ms/60000)+' minutes')+pfPair('Previous feedback answers',fb.answered??feedback.length))+
 pfPanel('Previous parent feedback',feedback.length?pfTable(['Question','Answer','Comments'],feedback.map(r=>pfRow([r.question_snapshot||r.question_code,pfAnswer(r),r.comments]))):'<p class="sub">No recorded answers in this snapshot.</p>');
}
async function pfDetail(id,notice=''){
 setPage('Feedback','Follow-up case');content.innerHTML=pfHead('Follow-up case')+'<div id="pf-detail" role="region">Loading case…</div>';const host=content.querySelector('#pf-detail'),current=session;
 try{
  const r=await pfGet('no_parent_followup_detail',{followup_id:id});if(!pfLive(host,current))return;
  const f=r.followup,p=r.parent||{},children=pfArray(r.children),surveys=pfArray(r.surveys);
  if(Number(f?.id)!==Number(id))throw Error('Invalid case');
  if(p.full_name)pfState.names.set(Number(f.parent_id),p.full_name);
  const selected=surveys.find(x=>['created','sent','in_progress','completed'].includes(x.status))||surveys[0];
  const closed=['closed','no_contact_required'].includes(f.status),eligible=!closed&&p.is_active===false&&f.status!=='survey_completed'&&!f.survey_declined;
  const canSend=eligible&&(!selected||selected.status==='created'||selected.status==='revoked');
  const survey=selected?pfPair('Status',pfSurveyStatus(selected))+pfPair('Language',pfLang[selected.language]||selected.language)+pfPair('Sent',pfDate(selected.sent_at,true))+pfPair('Invitation shown',pfDate(selected.prompted_at,true))+pfPair('Opened',pfDate(selected.opened_at,true))+pfPair('Completed',pfDate(selected.completed_at,true)):'<p class="sub">No survey has been sent.</p>';
  host.innerHTML=(notice?'<div class="franchise-notice saved" role="status">'+safe(notice)+'</div>':'')+
   '<div class="franchise-top"><div><h2 style="margin:0">'+safe(p.full_name||'Parent #'+f.parent_id)+'</h2><p class="sub">'+safe(r.franchise?.name||pfBranchName(f.franchise_id))+' · Case #'+safe(f.id)+'</p></div><span class="setup-state '+(closed?'complete':'partial')+'">'+safe(pfStatus(f.status))+'</span><button class="outline" data-pf="detail" data-id="'+safe(id)+'">Refresh</button></div>'+
   pfPanel('Family details',pfPair('Email',p.email)+pfPair('Phone',p.phone)+pfPair('Inactivated',pfDate(f.inactivated_at,true))+pfPair('Reported reason',f.reported_reason)+pfPair('Reported comments',f.reported_comments)+pfPair('Confirmed reason',f.confirmed_reason)+pfPair('Children',children.map(c=>(c.preferred_name||'Student #'+c.id)+' · '+(c.is_active?'Active':'Inactive')).join('\n')))+
   pfPanel('Exit survey',survey+(canSend?'<form class="franchise-form" id="pf-send" style="margin-top:12px"><div class="form-fields"><label class="field">Survey language<select name="language" '+(selected?.status==='created'?'disabled':'')+'>'+Object.entries(pfLang).map(([v,l])=>pfOption(v,l,selected?.language||'en')).join('')+'</select></label></div><div class="form-actions"><button class="primary" type="submit">Send through NestHome</button></div><p class="sub">Sends a notification and makes the survey available in NestHome.</p></form>':''))+
   surveys.map(s=>{const group=pfArray(r.survey_responses).find(g=>Number(g.survey_id)===Number(s.id));const answers=pfArray(group?.responses);return pfPanel('Survey #'+s.id+' · '+pfSurveyStatus(s),answers.length?pfTable(['Question','Answer','Comments'],answers.map(a=>pfRow([a.question_snapshot||a.question_code,pfAnswer(a),a.comments]))):'<p class="sub">No answers yet.</p>')}).join('')+
   pfSnapshot(f)+
   pfPanel('Follow-up actions',pfPair('Assigned to',f.assigned_to?'Staff #'+f.assigned_to:'Unassigned')+pfPair('Next contact',pfDate(f.followup_date))+pfPair('Last contact',pfDate(f.contacted_at,true))+pfPair('Contact method',f.contact_method)+pfPair('Outcome',f.outcome)+
   '<form id="pf-action" class="franchise-form"><div class="form-fields"><label class="field">Action<select name="action">'+(closed?[]:[['assign','Assign to me'],...(['pending','reviewing'].includes(f.status)?[['review','Mark under review']]:[]),['schedule_contact','Schedule contact'],['record_contact','Record contact'],['close','Close case'],['no_contact_required','No contact required']]).concat([['add_note','Add note']]).map(([v,l])=>pfOption(v,l,'add_note')).join('')+'</select></label><div id="pf-action-fields" class="field wide"></div><label class="field wide">Note<textarea name="note"></textarea></label></div><div class="form-actions"><button class="primary" type="submit">Save action</button></div></form>')+
   pfPanel('Internal notes','<p style="white-space:pre-wrap">'+safe(f.internal_notes||'No notes recorded.')+'</p>')+'<div id="pf-message" class="franchise-notice" role="status" hidden></div>';
  const msg=host.querySelector('#pf-message');
  const run=async(form,fn)=>{const b=form.querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;msg.hidden=true;try{await fn()}catch(e){if(pfLive(host,current)){msg.hidden=false;msg.textContent=pfError(e);msg.scrollIntoView({block:'nearest'})}}finally{b.disabled=false}};
  const send=host.querySelector('#pf-send');if(send)send.onsubmit=async e=>{e.preventDefault();if(!await officeConfirm('Send this exit survey to '+(p.full_name||'this family')+' through NestHome?',{title:'Send exit survey',confirmLabel:'Send survey'}))return;if(!pfLive(host,current)||!send.isConnected)return;run(send,async()=>{
    const created=await pfPost('no_exit_survey_create',{followup_id:Number(id),language:selected?.status==='created'?selected.language:send.elements.language.value});
    if(created.status==='created')await pfPost('no_exit_survey_mark_sent',{survey_id:created.survey_id});
    if(pfLive(host,current))pfDetail(id,'Exit survey available in NestHome.');
  })};
  const form=host.querySelector('#pf-action'),action=form.elements.action,fields=form.querySelector('#pf-action-fields');
  const show=()=>{fields.innerHTML=action.value==='schedule_contact'?'<label class="field">Follow-up date<input type="date" name="followup_date" required></label>':action.value==='record_contact'?'<label class="field">Contact method<select name="contact_method" required><option value="phone">Phone</option><option value="messenger">Messenger</option><option value="email">Email</option><option value="in_person">In person</option><option value="other">Other</option></select></label><label class="field">Confirmed reason<input name="confirmed_reason"></label><label class="field">Outcome<textarea name="outcome"></textarea></label>':['close','no_contact_required'].includes(action.value)?'<label class="field">Outcome / reason for closure<textarea name="outcome" required></textarea></label>':'';form.elements.note.required=action.value==='add_note'};
  action.onchange=show;show();
  form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;run(form,async()=>{const data={followup_id:Number(id),action:action.value};for(const k of ['note','followup_date','contact_method','confirmed_reason','outcome']){const v=form.elements.namedItem(k)?.value?.trim();if(v)data[k]=v}if(action.value==='assign')data.assigned_to=Number(current.user.id);await pfPost('no_parent_followup_update',data);if(pfLive(host,current))pfDetail(id,'Follow-up saved.')})};
  icons();
 }catch(e){if(pfLive(host,current))host.innerHTML='<p role="alert">'+safe(pfError(e))+'</p><button class="outline" data-pf="detail" data-id="'+safe(id)+'">Retry</button>'}
}
async function pfCreate(){
 setPage('Feedback','Add inactive family');content.innerHTML=pfHead('Add inactive family')+'<div id="pf-create" class="franchise-form"><p role="status">Loading franchises…</p></div>';const host=content.querySelector('#pf-create'),current=session;
 try{
  const branches=await pfBranches(host,current);if(!pfLive(host,current))return;
  host.innerHTML='<form id="pf-create-form"><div class="form-fields"><label class="field">Franchise<select name="branch" required>'+pfOption('','Select franchise','')+branches.map(x=>pfOption(x.id,x.name,pfState.branch)).join('')+'</select></label><label class="field">Inactive family<select name="parent" required disabled><option value="">Select franchise first</option></select></label><label class="field">Child<select name="student" required disabled><option value="">Select family first</option></select></label><label class="field">Inactivation date and time (Philippines)<input type="datetime-local" name="inactivated_at" required step="1"></label><label class="field wide">Reported reason (optional)<input name="reported_reason"></label><label class="field wide">Reported comments (optional)<textarea name="reported_comments"></textarea></label></div><div class="form-actions"><button type="submit" class="primary">Preview case</button></div></form><div id="pf-preview" role="status"></div><p class="sub" style="margin-top:10px">Only already-inactive families can be added. This does not change enrollment or account status or send a survey.</p>';
  const form=host.querySelector('form'),branch=form.elements.branch,parent=form.elements.parent,student=form.elements.student,at=form.elements.inactivated_at,preview=host.querySelector('#pf-preview');let list=[],ticket=0,previewRev=0;
  const invalidate=()=>{previewRev++;preview.replaceChildren()};
  const chooseParent=()=>{invalidate();const f=list.find(x=>String(x.p.id)===parent.value);student.innerHTML=pfOption('','Select child','')+(f?f.kids.map(c=>pfOption(c.id,(c.preferred_name||c.name||'Student')+' #'+c.id,'')).join(''):'');student.disabled=!f;if(f?.kids.length===1)student.value=String(f.kids[0].id);at.value='';const v=f?.p.inactivated_at;if(v&&Number(v)>0){const d=new Date(Number(v)+8*3600000);if(!Number.isNaN(+d))at.value=d.toISOString().slice(0,19)}};
  const load=async()=>{const t=++ticket;invalidate();list=[];parent.disabled=student.disabled=true;parent.innerHTML=pfOption('','Loading inactive families…','');student.innerHTML=pfOption('','Select family first','');if(!branch.value){parent.innerHTML=pfOption('','Select franchise first','');return}
   try{const r=await requestAPI('no_franchise_families?franchise_id='+encodeURIComponent(branch.value));if(t!==ticket||!pfLive(host,current))return;if(!Array.isArray(r.parents)||!Array.isArray(r.students)||Number(r.franchise?.id)!==Number(branch.value))throw Error('Invalid family list');
    list=r.parents.filter(p=>p.is_active===false).map(p=>({p,kids:r.students.filter(c=>c.parent_id===p.id)})).filter(x=>x.kids.length&&x.kids.every(c=>c.is_active===false));list.forEach(x=>pfState.names.set(Number(x.p.id),x.p.full_name||'Parent #'+x.p.id));
    parent.innerHTML=pfOption('',list.length?'Select inactive family':'No eligible inactive families','')+list.map(x=>pfOption(x.p.id,(x.p.full_name||'Parent')+' #'+x.p.id,'')).join('');parent.disabled=!list.length;
   }catch(e){if(t===ticket&&pfLive(host,current)){parent.innerHTML=pfOption('','Unable to load families','');preview.textContent=pfError(e)}}
  };
  branch.onchange=load;parent.onchange=chooseParent;form.oninput=invalidate;if(branch.value)load();
  form.onsubmit=async e=>{e.preventDefault();if(!form.reportValidity()||!parent.value||!student.value)return;invalidate();
    const timestamp=Date.parse(at.value+'+08:00');if(!Number.isFinite(timestamp)||timestamp>Date.now()){preview.textContent='Enter a valid past inactivation date and time.';return}
    const data={parent_id:Number(parent.value),student_id:Number(student.value),inactivated_at:timestamp,reported_reason:form.elements.reported_reason.value.trim(),reported_comments:form.elements.reported_comments.value.trim()};
    const b=form.querySelector('button[type=submit]');b.disabled=true;const requestId=++previewRev;preview.textContent='Checking case…';
    try{const r=await pfPost('no_parent_followup_create',{...data,apply:false});if(!pfLive(host,current)||requestId!==previewRev)return;
      if(r.already_exists&&r.followup_id){pfDetail(r.followup_id);return}
      const snap=r.snapshot||{};preview.innerHTML='<div class="franchise-notice">'+pfPair('Attended sessions',snap.attendance_snapshot?.present)+pfPair('Last attended',pfDate(snap.attendance_snapshot?.last_attendance_date))+pfPair('Prior feedback answers',snap.feedback_snapshot?.answered)+pfPair('NestHome sessions',snap.usage_snapshot?.sessions_started)+'<button type="button" class="primary" id="pf-confirm">Create follow-up case</button></div>';
      const confirm=preview.querySelector('button');confirm.onclick=async()=>{if(confirm.disabled)return;confirm.disabled=true;try{const out=await pfPost('no_parent_followup_create',{...data,apply:true});if(pfLive(host,current)&&out.followup_id)pfDetail(out.followup_id,'Follow-up case created. No survey has been sent.')}catch(e){if(pfLive(host,current)){preview.textContent=pfError(e)}}};
    }catch(e){if(pfLive(host,current)&&requestId===previewRev)preview.textContent=pfError(e)}finally{b.disabled=false}
  };
 }catch(e){if(pfLive(host,current))host.textContent=pfError(e)}
}
function pfAction(b){const a=b.dataset.pf;if(!a)return false;switch(a){case 'parent':case 'withdrawal':pfList(1);break;case 'regular':feedbackPage('parent','regular');break;case 'franchise':feedbackPage('franchise');break;case 'teacher':feedbackPage('teacher');break;case 'list':pfList(pfState.page);break;case 'refresh':pfList(pfState.page);break;case 'page':if(Number(b.dataset.pageNumber)>0)pfList(Number(b.dataset.pageNumber));break;case 'detail':pfDetail(Number(b.dataset.id));break;case 'create':pfCreate();break}return true}


/* Confirmed student withdrawals. The Xano task creates follow-up cases separately. */
async function openStudentWithdrawal(){
 if(!franchiseDraft?.record)return franchiseList('manage');
 const selectedBranch=franchiseDraft.record;
 setPage('Franchises','Withdraw Student',franchiseDraft.id);crumb.textContent='Withdraw Student';
 content.innerHTML=branchBack()+'<div class="heading"><div><h1>Withdraw Student</h1><p class="sub">Record a confirmed departure. Temporary absences should not be recorded here.</p></div></div><section class="franchise-form" id="withdraw-workspace"><p role="status">Loading franchises…</p></section>';
 const host=content.querySelector('#withdraw-workspace'),current=session;icons();
 try{
  host.innerHTML='<form id="withdraw-form"><div class="form-fields"><label class="field">Franchise<input name="franchise_id" type="hidden" value="'+selectedBranch.id+'"><strong>'+safe(selectedBranch.name)+'</strong></label><label class="field">Student<select name="student_id" required disabled><option value="">Select franchise first</option></select></label><label class="field wide">Reason for withdrawal<textarea name="withdrawal_reason" required maxlength="4000" placeholder="Record the reason reported by the family."></textarea></label></div><div id="withdraw-student-info" class="franchise-notice" hidden></div><div class="form-actions"><button class="primary" type="submit" disabled>Preview withdrawal</button></div></form><div id="withdraw-result" role="status" style="margin-top:14px"></div>';
  const form=host.querySelector('form'),branch=form.elements.franchise_id,student=form.elements.student_id,reason=form.elements.withdrawal_reason,preview=form.querySelector('button[type=submit]'),info=host.querySelector('#withdraw-student-info'),result=host.querySelector('#withdraw-result');
  let students=[],parents=[],generation=0,revision=0,committing=false;
  const currentStudent=()=>students.find(x=>String(x.id)===student.value);
  function refreshButton(){preview.disabled=committing||!currentStudent()||!reason.value.trim()}
  function invalidate(){revision++;result.replaceChildren();refreshButton()}
  function choose(){
   invalidate();const child=currentStudent(),p=parents.find(x=>x.id===child?.parent_id);
   info.hidden=!child;
   if(child){info.replaceChildren();info.innerHTML=pfPair('Student',child.name||child.preferred_name||'Student #'+child.id)+pfPair('Parent',p?.full_name||'Parent #'+child.parent_id)+pfPair('Franchise',selectedBranch.name);}
  }
  async function load(){
   const ticket=++generation;students=[];parents=[];student.disabled=true;student.innerHTML=pfOption('','Loading students…','');info.hidden=true;invalidate();
   if(!branch.value){student.innerHTML=pfOption('','Select franchise first','');return}
   try{
    const r=await requestAPI('no_franchise_families?franchise_id='+encodeURIComponent(branch.value));
    if(ticket!==generation||!pfLive(host,current))return;
    if(Number(r?.franchise?.id)!==Number(branch.value)||!Array.isArray(r.students)||!Array.isArray(r.parents))throw Error('Invalid franchise records');
    parents=r.parents;students=r.students.filter(x=>x.is_active===true&&Number(x.franchise_id)===Number(branch.value)&&Number.isInteger(x.id)).sort((a,b)=>String(a.name||a.preferred_name||a.id).localeCompare(String(b.name||b.preferred_name||b.id)));
    student.innerHTML=pfOption('',students.length?'Select active student':'No active students','')+students.map(x=>pfOption(x.id,(x.name||x.preferred_name||'Student')+' #'+x.id,'')).join('');student.disabled=!students.length;refreshButton();
   }catch(e){if(ticket===generation&&pfLive(host,current)){student.innerHTML=pfOption('','Unable to load students','');result.textContent=pfError(e)}}
  }
  student.onchange=choose;reason.oninput=invalidate;void load();
  form.onsubmit=async e=>{
   e.preventDefault();if(committing||!form.reportValidity())return;
   const child=currentStudent();if(!child)return;
   const data={student_id:child.id,withdrawal_reason:reason.value.trim()},ticket=++revision;
   preview.disabled=true;result.textContent='Checking withdrawal…';
   try{
    const r=await pfPost('no_student_withdraw',{...data,apply:false});
    if(ticket!==revision||!pfLive(host,current))return;
    if(Number(r.student_id)!==child.id||r.apply!==false||typeof r.would_inactivate_parent!=='boolean'||!Number.isInteger(r.remaining_active_children))throw Error('Invalid withdrawal preview');
    const parent=parents.find(x=>x.id===child.parent_id);
    result.innerHTML='<div class="franchise-notice"><strong>Withdrawal preview</strong>'+pfPair('Student',child.name||child.preferred_name||'Student #'+child.id)+pfPair('Parent',parent?.full_name||'Parent #'+r.parent_id)+pfPair('Remaining active children',r.remaining_active_children)+pfPair('Reason',data.withdrawal_reason)+'<p style="margin:10px 0">'+(r.would_inactivate_parent?'The parent will be marked inactive and queued for head office follow-up.':'The parent will remain active because another child is still enrolled.')+' NestHome access will remain enabled. No survey will be sent automatically.</p><div class="form-actions"><button type="button" class="primary" id="withdraw-confirm">Confirm withdrawal</button><button type="button" class="outline" id="withdraw-cancel">Cancel</button></div></div>';
    result.querySelector('#withdraw-cancel').onclick=invalidate;
    const confirm=result.querySelector('#withdraw-confirm');
    confirm.onclick=async()=>{
     if(committing||ticket!==revision||!pfLive(host,current))return;
     committing=true;
     const controls=[branch,student,reason,preview,confirm,result.querySelector('#withdraw-cancel')];controls.forEach(x=>x.disabled=true);
     confirm.textContent='Recording withdrawal…';
     try{
      const out=await pfPost('no_student_withdraw',{...data,apply:true});
      if(!pfLive(host,current))return;
      if(out.apply!==true||out.student_withdrawn!==true||Number(out.student_id)!==child.id)throw Error('Withdrawal not confirmed');
      usage.done('Withdraw Student');const draft=drafts.get(selectedBranch.id);if(draft){void loadFamilies(draft);void loadHomeAccounts(draft);}
      host.innerHTML='<div class="franchise-notice saved" role="status"><strong>Withdrawal recorded.</strong><p>'+safe(child.name||child.preferred_name||'Student #'+child.id)+' is now inactive.</p><p>'+(out.followup_queued?'Parent follow-up queued. The scheduled task will create the case in Feedback → Withdrawal feedback.':'The parent remains active. No family exit survey is queued.')+'</p></div><div class="form-actions"><button class="primary" data-op="Withdraw Student" data-module="Students">Record another withdrawal</button><button class="outline" data-page="Feedback">Withdrawal feedback</button></div>';
      icons();
     }catch(err){
      if(pfLive(host,current)){const errorMessage=pfError(err)+' Student list refreshed. Verify the current status before retrying.';committing=false;branch.disabled=false;reason.disabled=false;student.disabled=false;await load();if(pfLive(host,current))result.textContent=errorMessage}
     }
    };
   }catch(err){if(ticket===revision&&pfLive(host,current))result.textContent=pfError(err)}
   finally{if(ticket===revision&&pfLive(host,current))refreshButton()}
  };
 }catch(e){if(pfLive(host,current))host.innerHTML='<p role="alert">'+safe(pfError(e))+'</p><button class="outline" data-op="Withdraw Student" data-module="Students">Retry</button>'}
}

function icons(){window.lucide?.createIcons({attrs:{width:16,height:16}})}
function navButton(label,ico){return '<button class="nav" data-page="'+label+'">'+icon(ico)+label+(label==='Feedback'?feedbackBadge():label==='Communications'?commAttentionBadge():'')+'</button>'}
nav.innerHTML=navButton('Franchises','building-2')+['Operations','Management','System'].map(g=>'<div class="group">'+g+'</div>'+modules.filter(m=>m.group===g&&m.name!=='Franchises').map(m=>navButton(m.name,m.icon)).join('')).join('');
function tile(m){return '<div class="tile"><div class="tilehead"><div class="tileicon">'+icon(m.icon)+'</div><span class="tiletitle">'+m.name+'</span></div><div class="tileactions">'+(m.add?'<button class="link" data-op="'+m.add+'" data-module="'+m.name+'">'+icon('plus')+m.add+'</button>':'')+'<button class="link" data-page="'+m.name+'">'+(m.add?'Manage':'Open')+icon('chevron-right')+'</button></div></div>'}
function setPage(name,screen=name,id=null){if(name!=='Communications')commAttentionChanged=null;usage.view(screen,id);crumb.textContent=name;root.querySelectorAll('.nav').forEach(b=>{b.classList.toggle('active',b.dataset.page===name);if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});root.querySelector('aside').classList.remove('open')}
function dashboard(){void franchiseList('manage')}
function enrollmentMenu(){
 if(!franchiseDraft?.record)return franchiseList('manage');
 const m={ops:['Add Enrollment','Edit Enrollment','Renew Enrollment','Change Sessions','Transfer Student','Withdraw Student']};
 const symbols=['clipboard-list','pencil','refresh-cw','calendar-days','arrow-right-left','circle-pause'];
 setPage('Franchises','Enrollments',franchiseDraft.id);crumb.textContent='Enrollments';
 content.innerHTML=branchBack()+'<div class="heading"><h1>Enrollments · '+safe(franchiseDraft.record.name)+'</h1></div>'+
 '<div class="setup-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));max-width:1140px">'+m.ops.map((op,i)=>
 '<button type="button" class="setup-card" style="min-height:0" data-module="Enrollments" data-op="'+safe(op)+'"><span class="tilehead"><span class="tileicon">'+icon(symbols[i])+'</span><span class="tiletitle">'+safe(op)+'</span><span style="margin-left:auto;color:var(--accent)">'+icon('chevron-right')+'</span></span></button>').join('')+'</div>';
 icons();
}
async function recordSearch(){
 setPage('Data Maintenance','Search records');crumb.textContent='Search records';
 const types={student:['Students','families'],parent:['Parents','families'],teacher:['Teachers & staff','teachers'],franchise:['Franchises',''],user:['NestGuide accounts','accounts'],parent_user:['NestHome accounts','accounts']};
 content.innerHTML='<button class="back" data-page="Data Maintenance">← Data Maintenance</button><div class="heading"><h1>Search records</h1></div><form class="franchise-form" id="find-record"><div class="form-fields"><label class="field">Across all franchises<select name="category">'+Object.entries(types).map(([key,[label]])=>pfOption(key,label)).join('')+'</select></label><label class="field">Name, login or record ID<input name="search" required maxlength="100" autocomplete="off"></label></div><div class="form-actions"><button class="primary">Search</button></div></form><section id="record-results" style="margin-top:12px" role="status"></section>';
 const form=content.querySelector('#find-record'),results=content.querySelector('#record-results'),current=session;
 let serial=0;
 form.oninput=()=>{serial++;results.replaceChildren();};
 form.onsubmit=async e=>{
  e.preventDefault();
  const search=form.elements.search.value.trim(),category=form.elements.category.value,n=++serial;
  if(search.length<2&&!/^\d+$/.test(search)){results.textContent='Use at least two letters or a record ID.';return;}
  results.textContent='Searching…';
  try{
   const [r,d]=await Promise.all([requestAPI('no_record_search',{method:'POST',data:{category,search}}),requestAPI('no_franchise_list')]);
   if(!pfLive(results,current)||n!==serial)return;
   if(!Array.isArray(r.matches)||!Array.isArray(d.franchises))throw Error();
   const branches=d.franchises.slice().sort((a,b)=>a.name.localeCompare(b.name));
   results.textContent=!r.matches.length?'No matching records.':r.matches.length>50?'Showing the first 50 results. Refine your search to see others.':'';
   for(const record of r.matches.slice(0,50)){
    const branch=branches.find(b=>b.id===record.franchise_id);
    const btn=document.createElement('button');btn.className='op';btn.disabled=!branch;
    btn.textContent=record.name+' #'+record.id+' · '+(branch?branch.name+' →':'No matching franchise');
    btn.onclick=()=>{if(!pfLive(results,current)||n!==serial)return;directory=branches;switchBranch(branch,{key:types[category][1],category,id:record.id});};
    results.append(btn);
   }
  }catch(err){if(pfLive(results,current)&&n===serial)results.textContent='Search unavailable. Check the no_record_search endpoint and retry.';}
 };
}
function showFoundRecord(target){
 if(!target.key)return;
 openFranchiseCard(target.key);
 const row=content.querySelector('[data-record="'+target.category+'-'+Number(target.id)+'"]');
 if(!row){content.insertAdjacentHTML('afterbegin','<p class="franchise-notice">Record unavailable in this branch view. Refresh the records and check the assignment.</p>');return;}
 const details=row.closest('details');if(details)details.open=true;
 row.style.background='var(--soft)';row.style.outline='2px solid var(--accent)';
 row.scrollIntoView({block:'center'});
}
let commAttention=null,commAttentionUnavailable=false,commAttentionTimer=null,commAttentionFlight=null,commAttentionChanged=null;
function commAttentionBadge(){
 return '<span class="branch-tag" data-comm-attention-count style="margin-left:auto;font-variant-numeric:tabular-nums;flex:none" hidden></span>';
}
function renderCommAttention(){
 root.querySelectorAll('[data-comm-attention-count]').forEach(b=>{
  const n=commAttention?.size;
  b.hidden=n===undefined&&!commAttentionUnavailable;
  b.textContent=n===undefined?'?':String(n);
  b.style.background=n>0?'#FBBF24':'';
  b.style.color=n>0?'#422006':'';
  b.style.borderColor=n>0?'#FBBF24':'';
  b.title=n===undefined?'Message reply count unavailable':n+' conversation'+(n===1?'':'s')+' awaiting a Head Office reply';
  b.setAttribute('aria-label',b.title);
 });
}
function stopCommAttention(){
 clearInterval(commAttentionTimer);commAttentionTimer=null;commAttentionFlight=null;commAttention=null;commAttentionUnavailable=false;commAttentionChanged=null;renderCommAttention();
}
function startCommAttention(){
 stopCommAttention();
 void refreshCommAttention();
 commAttentionTimer=setInterval(()=>{if(!document.hidden)void refreshCommAttention()},30000);
}
function parseCommAttention(result){
 if(!Array.isArray(result?.items))throw Error('Invalid reply queue');
 const pending=new Map();
 for(const row of result.items){
  const id=Number(row.conversation_id),message=Number(row.message_id),received=Number(row.received_at);
  if(!Number.isSafeInteger(id)||id<=0||!Number.isSafeInteger(message)||message<=0||!Number.isFinite(received)||received<=0||!['owner','teacher','parent'].includes(row.sender_type))throw Error('Invalid reply queue item');
  const previous=pending.get(id);
  if(!previous||received>previous.received_at||(received===previous.received_at&&message>previous.message_id))pending.set(id,{conversation_id:id,message_id:message,received_at:received,sender_type:row.sender_type});
 }
 return pending;
}
function commAttentionKey(value){
 return value===null?'unavailable':[...value.values()].sort((a,b)=>a.conversation_id-b.conversation_id).map(x=>x.conversation_id+':'+x.message_id+':'+x.received_at).join(',');
}
async function refreshCommAttention(afterCurrent=false){
 if(!session||document.hidden||!ensureSession())return;
 const owner=session;
 if(commAttentionFlight){
  if(!afterCurrent)return commAttentionFlight;
  await commAttentionFlight;
  if(owner!==session)return;
  return refreshCommAttention();
 }
 const flight=(async()=>{
  const previous=commAttention,wasUnavailable=commAttentionUnavailable;
  try{
   const result=await requestAPI('no_comm_attention',{trackUsage:false});
   if(owner!==session)return;
   commAttention=parseCommAttention(result);commAttentionUnavailable=false;
  }catch(e){
   if(owner!==session)return;
   commAttention=null;commAttentionUnavailable=true;
  }
  renderCommAttention();
  if(commAttentionKey(previous)!==commAttentionKey(commAttention)||wasUnavailable!==commAttentionUnavailable)commAttentionChanged?.(previous);
 })();
 commAttentionFlight=flight;
 try{await flight}finally{if(commAttentionFlight===flight)commAttentionFlight=null;}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session)void refreshCommAttention()});
const commRoles={teacher:'Teacher',owner:'Franchisee',parent:'Parent',admin:'Head Office',system:'System'};
const commTime=value=>{
 if(!value)return '';
 const d=new Date(typeof value==='string'&&/^\d+$/.test(value)?Number(value):value);
 return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'}).format(d);
};
function commAudience(row){return [...new Set((Array.isArray(row.participants)?row.participants:[]).filter(p=>p.is_active!==false).map(p=>String(p.participant_type||'').toLowerCase()).concat(String(row.created_by_type||'').toLowerCase()).filter(t=>['teacher','owner','parent'].includes(t)))];}
function commNames(row){return [...new Set((Array.isArray(row.participants)?row.participants:[]).filter(p=>p.is_active!==false&&['teacher','owner','parent'].includes(p.participant_type)).map(p=>p.name||p.participant_name||p.full_name||'').filter(Boolean))].join(', ');}
function commViewersHtml(row){
 const viewers=[{name:'Head Office administrators',detail:'All active Head Office accounts',icon:'headset'}];
 if(Number(row.franchise_id)>0){
  if(Array.isArray(row.owner_viewers)){
   const owners=new Set();
   for(const o of row.owner_viewers){
    const id=Number(o.id);
    if(!Number.isSafeInteger(id)||id<=0||owners.has(id)||o.is_active!==true||Number(o.franchise_id)!==Number(row.franchise_id))continue;
    owners.add(id);
    viewers.push({name:String(o.name||'').trim()||'Unnamed owner account',detail:'Franchisee · '+(row.franchise_name||'This franchise'),icon:'building-2'});
   }
   if(!owners.size)viewers.push({name:'No active franchise-owner accounts',detail:row.franchise_name||'This franchise',icon:'building-2'});
  }else viewers.push({name:'Franchise-owner names unavailable',detail:'Active accounts at this franchise can view',icon:'building-2'});
 }
 const seen=new Set();
 for(const p of (Array.isArray(row.participants)?row.participants:[])){
  if(p.is_active!==true||!['teacher','parent'].includes(p.participant_type))continue;
  const key=p.participant_type+':'+String(p.participant_id??p.id);
  if(seen.has(key))continue;
  seen.add(key);
  viewers.push({name:p.name||p.participant_name||p.full_name||commRoles[p.participant_type],detail:commRoles[p.participant_type]+' · Conversation participant',icon:'user-round'});
 }
 return '<div class="comm-viewers"><div class="comm-detail-heading">Who can view</div>'+viewers.map(v=>'<div class="comm-viewer"><span class="comm-person-icon">'+icon(v.icon)+'</span><div><strong>'+safe(v.name)+'</strong><span class="sub">'+safe(v.detail)+'</span></div></div>').join('')+'</div>';
}
function commDetailHtml(row,mayReply){
 const participants=Array.isArray(row.participants)?row.participants:[];
 const audience=participants.some(p=>p.participant_type==='admin'&&p.is_active===true);
 const access=mayReply?'Head Office can reply':audience?'Replies unavailable':'Read-only conversation';
 return '<div class="comm-detail-heading">Conversation details</div>'+
 '<div class="comm-detail-fields"><div><span class="sub">Franchise</span><strong>'+safe(row.franchise_name||'Not specified')+'</strong></div><div><span class="sub">Access</span><strong class="'+(mayReply?'comm-access-enabled':'')+'">'+safe(access)+'</strong></div></div>'+
 '<div class="comm-detail-heading">Participants</div>'+
 (participants.length?participants.map(p=>{
 const role=commRoles[p.participant_type]||'Participant',name=p.name||p.participant_name||p.full_name||role;
 const detail=[p.participant_type==='admin'?'Head Office · shared inbox':role,p.is_active===false?'Inactive':''].filter(Boolean).join(' · ');
 return '<div class="comm-person"><span class="comm-person-icon">'+icon(p.participant_type==='owner'?'building-2':p.participant_type==='admin'?'headset':'user-round')+'</span><div><strong>'+safe(name)+'</strong><span class="sub">'+safe(detail)+'</span></div></div>';
 }).join(''):'<p class="sub">No participants found.</p>')+commViewersHtml(row);
}
function communicationsPage(){
 setPage('Communications');
 content.innerHTML='<div class="heading comm-page-heading"><h1>Communications</h1><button class="outline" id="comm-refresh">'+icon('refresh-cw')+' Refresh</button></div>'+
 '<section id="comm-workspace"><style>'+
 '#nestoffice #comm-workspace{display:grid;grid-template-columns:minmax(260px,320px) minmax(0,1fr);width:100%;height:calc(100dvh - 136px);min-height:440px;background:var(--surface);border:1px solid var(--line);border-radius:9px;overflow:hidden}'+
 '#nestoffice #comm-workspace.comm-open{grid-template-columns:minmax(260px,320px) minmax(0,1fr) minmax(230px,300px)}#nestoffice .comm-sidebar,#nestoffice .comm-thread{display:flex;flex-direction:column;min-height:0;min-width:0}'+
 '#nestoffice .comm-sidebar{border-right:1px solid var(--line)}'+
 '#nestoffice .comm-controls{display:grid;gap:7px;padding:10px;border-bottom:1px solid var(--line)}'+
 '#nestoffice .comm-categories{display:flex;gap:2px;flex-wrap:wrap}'+
 '#nestoffice .comm-categories button{font-size:13px;padding:6px 8px;border-radius:5px;font-weight:600;color:var(--sub)}'+
 '#nestoffice .comm-categories button[aria-pressed=true]{background:var(--soft);color:var(--accent)}'+
 '#nestoffice .comm-controls input,#nestoffice .comm-controls select,#nestoffice .comm-compose textarea{width:100%;min-width:0;background:var(--surface);color:var(--ink);border:1px solid var(--control-line,var(--line));border-radius:6px;padding:8px;font:inherit}'+
 '#nestoffice .comm-list,#nestoffice .comm-messages{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}'+
 '#nestoffice button.comm-row{display:block;width:100%;padding:10px 12px;text-align:left;border-bottom:1px solid var(--line);border-left:3px solid transparent}'+
 '#nestoffice button.comm-row:hover{background:var(--bg)}#nestoffice button.comm-row[aria-pressed=true]{background:var(--soft);border-left-color:var(--accent)}'+
 '#nestoffice .comm-rowtop{display:flex;justify-content:space-between;gap:8px;align-items:center}'+
 '#nestoffice .comm-rowtop strong,#nestoffice .comm-preview{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}'+
 '#nestoffice .comm-preview{display:block;font-size:13px;color:var(--sub);margin-top:4px}'+
 '#nestoffice .comm-unread{border-radius:20px;background:#246f52;color:#fff;padding:2px 7px;font-size:11px;flex:none}'+
 '#nestoffice .comm-attention-filter{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid var(--control-line,var(--line));border-radius:6px;padding:7px 9px;font-size:13px;font-weight:650;text-align:left}#nestoffice .comm-attention-filter[aria-pressed=true]{background:#FFF4D1;border-color:#C99731;color:#704600}#nestoffice .comm-attention-filter:disabled{opacity:.65}'+
 '#nestoffice .comm-reply-tag{display:inline-block;background:#FFF4D1;border:1px solid #E7C77B;color:#704600;border-radius:5px;padding:2px 6px;font-weight:650;font-size:12px;margin-top:5px}#nestoffice button.comm-row.comm-needs-reply:not([aria-pressed=true]){border-left-color:#D89925}#nestoffice .comm-attention-hint{color:#805000;font-size:13px;font-weight:650;margin:4px 0 0}'+
 '#nestoffice .comm-head{padding:12px max(16px,calc((100% - 740px)/2));border-bottom:1px solid var(--line);min-height:57px}'+
 '#nestoffice .comm-head strong{display:block;font-size:17px;overflow-wrap:anywhere}'+
 '#nestoffice .comm-empty{padding:20px;color:var(--sub);text-align:center}'+
 '#nestoffice .comm-messages{padding:14px max(18px,calc((100% - 740px)/2));background:var(--bg);display:flex;flex-direction:column;gap:9px}'+
 '#nestoffice .comm-msg{max-width:min(82%,48ch);align-self:flex-start;min-width:0;font-size:15px}'+
 '#nestoffice .comm-msg.admin{align-self:flex-end}'+
 '#nestoffice .comm-bubble{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}'+
 '#nestoffice .comm-msg.admin .comm-bubble{background:var(--soft)}'+
 '#nestoffice .comm-meta{font-size:13px;color:var(--sub);margin:0 2px 4px;overflow-wrap:anywhere}'+
 '#nestoffice .comm-msg.admin .comm-meta{text-align:right}'+
 '#nestoffice .comm-compose{display:grid;gap:6px;border-top:1px solid var(--line);padding:9px max(12px,calc((100% - 740px)/2))}'+
 '#nestoffice .comm-compose textarea{min-height:58px;max-height:150px;resize:vertical}'+
 '#nestoffice .comm-compose-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}#nestoffice .comm-compose-buttons{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-left:auto;flex-wrap:wrap}'+
 '#nestoffice #comm-mobile-back{display:none}'+
 '#nestoffice .comm-details{display:none;min-width:0;min-height:0;overflow:auto;border-left:1px solid var(--line);padding:16px;background:var(--surface)}'+
 '#nestoffice #comm-workspace.comm-open .comm-details{display:block}'+
 '#nestoffice .comm-detail-heading{font-size:17px;font-weight:700;margin:0 0 12px}'+
 '#nestoffice .comm-detail-fields{display:grid;gap:12px;padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid var(--line)}'+
 '#nestoffice .comm-detail-fields .sub,#nestoffice .comm-person .sub{display:block;font-size:13px}'+
 '#nestoffice .comm-detail-fields strong,#nestoffice .comm-person strong{display:block;overflow-wrap:anywhere;font-size:14px;font-weight:650}'+
 '#nestoffice .comm-access-enabled{color:var(--accent)}'+
 '#nestoffice .comm-person{display:flex;align-items:center;gap:9px;padding:9px 0;border-bottom:1px solid var(--line)}'+
 '#nestoffice .comm-person>div{flex:1;min-width:0}'+
 '#nestoffice .comm-person-icon{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--soft);color:var(--accent);flex:none}'+
 '#nestoffice .comm-viewers{margin-top:20px}'+
 '#nestoffice .comm-viewer{display:flex;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid var(--line)}'+
 '#nestoffice .comm-viewer>div{flex:1;min-width:0}'+
 '#nestoffice .comm-viewer strong{display:block;font-weight:650;font-size:14px;overflow-wrap:anywhere}'+
 '#nestoffice .comm-viewer .sub{display:block;font-size:13px}'+
 '@media(max-width:1280px){#nestoffice #comm-workspace.comm-open{grid-template-columns:minmax(260px,320px) minmax(0,1fr)}#nestoffice #comm-workspace.comm-open .comm-details{display:none}}'+
 '@media(max-width:900px){#nestoffice .comm-msg{max-width:min(88%,48ch)}#nestoffice #comm-workspace,#nestoffice #comm-workspace.comm-open{grid-template-columns:minmax(0,1fr);height:calc(100dvh - 118px);min-height:380px}#nestoffice .comm-sidebar{border-right:0}#nestoffice #comm-workspace:not(.comm-open) .comm-thread,#nestoffice #comm-workspace.comm-open .comm-sidebar{display:none}#nestoffice #comm-mobile-back{display:inline-flex;margin-bottom:4px}}'+
 '</style><div class="comm-sidebar"><div class="comm-controls"><div class="comm-categories" aria-label="Conversation type">'+[['all','All'],['teacher','Teachers'],['owner','Franchisees'],['parent','Parents']].map(([id,label])=>'<button type="button" data-comm-role="'+id+'" aria-pressed="'+(id==='all')+'">'+label+'</button>').join('')+'</div><button type="button" id="comm-attention-filter" class="comm-attention-filter" aria-pressed="false" disabled><span>Needs reply</span><span id="comm-attention-total">…</span></button><input id="comm-search" type="search" placeholder="Search conversations" aria-label="Search conversations" autocomplete="off"><select id="comm-branch" aria-label="Filter by franchise"><option value="">All franchises</option></select><p class="sub" id="comm-count" role="status">Loading conversations…</p></div><div id="comm-list" class="comm-list"></div></div>'+
 '<section class="comm-thread" aria-label="Conversation"><div class="comm-head"><button class="link" id="comm-mobile-back" type="button">← Conversations</button><strong id="comm-title">Messages</strong><p class="sub" id="comm-subtitle"></p><p class="comm-attention-hint" id="comm-attention-hint" role="status" hidden></p></div><div id="comm-messages" class="comm-messages"><p class="comm-empty">Select a conversation.</p></div><form id="comm-compose" class="comm-compose" hidden style="display:none"><textarea id="comm-draft" name="message" aria-label="Reply message" placeholder="Write a reply…" required maxlength="8000"></textarea><div class="comm-compose-actions"><p id="comm-send-status" class="sub" role="status"></p><div class="comm-compose-buttons"><button class="outline" id="comm-handle" type="button" hidden style="display:none">'+icon('check-circle-2')+' Mark handled</button><button class="primary" type="submit">'+icon('send')+' Send</button></div></div></form></section><section class="comm-details" id="comm-details" aria-label="Conversation details"></section></section>';
 const host=content.querySelector('#comm-workspace'),owner=session,find=id=>host.querySelector('#comm-'+id);
 const list=find('list'),search=find('search'),branch=find('branch'),count=find('count'),messages=find('messages'),title=find('title'),subtitle=find('subtitle'),compose=find('compose'),draft=find('draft'),sendStatus=find('send-status'),send=compose.querySelector('button[type="submit"]'),handle=find('handle'),details=find('details');
 const live=()=>pfLive(host,owner);
 const attentionFilter=find('attention-filter'),attentionTotal=find('attention-total'),attentionHint=find('attention-hint');
 let role='all',needsOnly=false,items=[],selected=null,canReply=false,loading=true,sending=false,handling=false,listTicket=0,threadTicket=0,ready=false,loadedMessageIds=new Set(),latestLoadedHumanId=null;
 function renderAttentionHint(){
  const pending=commAttention?.get(selected);
  attentionHint.hidden=!pending;
  attentionHint.textContent=pending?(loadedMessageIds.has(pending.message_id)?'Needs reply':'New message waiting · Refresh to view'):'';
  const available=canReply&&!!pending&&latestLoadedHumanId===pending.message_id;
  handle.hidden=!available;handle.style.display=available?'inline-flex':'none';handle.disabled=!available||sending||handling;
 }
 function showComposer(show){compose.hidden=!show;compose.style.display=show?'grid':'none';send.disabled=!show||sending||handling;renderAttentionHint();}
 function renderList(){
  const q=search.value.trim().toLowerCase(),pending=c=>commAttention?.get(Number(c.id));
  attentionFilter.disabled=commAttention===null;
  attentionFilter.setAttribute('aria-pressed',String(needsOnly&&commAttention!==null));
  attentionFilter.title=commAttentionUnavailable?'Reply count unavailable. Try Refresh.':'Show only conversations waiting for Head Office';
  attentionTotal.textContent=commAttention===null?(commAttentionUnavailable?'?':'…'):String(commAttention.size);
  attentionTotal.className=commAttention?.size?'comm-reply-tag':'sub';
  attentionTotal.style.marginTop='0';
  const visible=items.filter(c=>(!needsOnly||commAttention===null||pending(c))&&(role==='all'||commAudience(c).includes(role))&&(!branch.value||String(c.franchise_id)===branch.value)&&(!q||[c.subject,c.title,c.franchise_name,commNames(c),c.last_message_text].join(' ').toLowerCase().includes(q))).sort((a,b)=>Number(!!pending(b))-Number(!!pending(a))||(pending(a)&&pending(b)?pending(a).received_at-pending(b).received_at:0));
  if(ready)count.textContent=visible.length+' conversation'+(visible.length===1?'':'s')+(loading?' · Refreshing…':'')+(commAttentionUnavailable?' · Reply count unavailable':'');
  renderAttentionHint();
  list.innerHTML=visible.map(c=>{
   const name=commNames(c),subject=c.subject||c.title||'Conversation',unread=Math.max(0,Number(c.unread_count)||0),waiting=pending(c);
   return '<button type="button" class="comm-row'+(waiting?' comm-needs-reply':'')+'" data-comm-id="'+Number(c.id)+'" aria-pressed="'+(Number(c.id)===selected)+'"><span class="comm-rowtop"><strong>'+safe(name||subject)+'</strong>'+(unread?'<span class="comm-unread">'+safe(unread)+'</span>':'')+'</span><span class="comm-preview">'+safe([c.franchise_name,commAudience(c).map(x=>commRoles[x]).join(' / '),commTime(waiting?.received_at||c.last_message_at)].filter(Boolean).join(' · '))+'</span>'+(name||c.last_message_text?'<span class="comm-preview">'+safe([name?subject:'',c.last_message_text].filter(Boolean).join(' · '))+'</span>':'')+(waiting?'<span class="comm-reply-tag">Needs reply</span>':'')+'</button>';
  }).join('')||(ready?'<p class="comm-empty">'+(needsOnly&&commAttention!==null?'No matching conversations need a reply.':'No matching conversations.')+'</p>':'');
 }
 function clearThread(){
  ++threadTicket;selected=null;canReply=false;loadedMessageIds.clear();latestLoadedHumanId=null;host.classList.remove('comm-open');title.textContent='Messages';subtitle.textContent='';details.replaceChildren();draft.value='';sendStatus.textContent='';messages.innerHTML='<p class="comm-empty">Select a conversation.</p>';showComposer(false);renderList();
 }
 async function refresh(){
  const ticket=++listTicket;loading=true;if(!ready)count.textContent='Loading conversations…';
  try {
   const r=await requestAPI('no_comm_inbox');
   if(!live()||ticket!==listTicket)return;
   if(!Array.isArray(r?.items))throw new Error('Invalid inbox response');
   items=r.items.filter(c=>Number.isSafeInteger(Number(c.id))&&Number(c.id)>0).sort((a,b)=>(Number(b.last_message_at)||0)-(Number(a.last_message_at)||0));
   ready=true;loading=false;
   const oldBranch=branch.value,branches=new Map(items.filter(c=>c.franchise_id&&c.franchise_name).map(c=>[String(c.franchise_id),c.franchise_name]));
   branch.innerHTML=pfOption('','All franchises',oldBranch)+[...branches].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,n])=>pfOption(id,n,oldBranch)).join('');
   if(selected&&!items.some(c=>Number(c.id)===selected))clearThread();
   renderList();
  }catch(e){if(live()&&ticket===listTicket){loading=false;ready=false;items=[];clearThread();count.textContent='Inbox unavailable';list.innerHTML='<p class="comm-empty">'+safe(e.status===404?'Messaging connection not yet configured.':'Unable to load conversations. Refresh to try again.')+'</p>';}}
 }
 async function openThread(id,preserveDraft=false){
  if(sending||handling)return;
  const row=items.find(x=>Number(x.id)===id);if(!row)return;
  if(id!==selected){loadedMessageIds.clear();latestLoadedHumanId=null;if(!preserveDraft)draft.value='';}
  selected=id;canReply=false;showComposer(false);sendStatus.textContent='';host.classList.add('comm-open');renderList();
  title.textContent=row.subject||row.title||commNames(row)||'Conversation';subtitle.textContent=[...new Set([row.franchise_name,commNames(row)].filter(Boolean))].join(' · ');details.innerHTML='<p class="sub">Loading conversation details…</p>';messages.innerHTML='<p class="comm-empty">Loading messages…</p>';
  const ticket=++threadTicket;
  try{
   const r=await requestAPI('no_comm_thread?conversation_id='+id);
   if(!live()||ticket!==threadTicket||selected!==id)return;
   if(!Array.isArray(r?.messages)||Number(r.conversation_id)!==id)throw Error('Invalid thread');
   const thread={...row,participants:r.participants||row.participants,owner_viewers:r.owner_viewers};
   subtitle.textContent=[...new Set([row.franchise_name,commNames(thread)].filter(Boolean))].join(' · ');
   const records=r.messages.filter(m=>!m.deleted_at).slice().sort((a,b)=>(Number(a.created_at)||0)-(Number(b.created_at)||0)||Number(a.id)-Number(b.id));
   loadedMessageIds=new Set(records.map(m=>Number(m.id)));latestLoadedHumanId=Number(records.filter(m=>!m.is_system_message&&['admin','owner','teacher','parent'].includes(m.sender_type)).at(-1)?.id)||null;renderAttentionHint();
   messages.innerHTML=records.map(m=>'<article class="comm-msg'+(m.sender_type==='admin'?' admin':'')+'"><div class="comm-meta">'+safe([m.sender_name||commRoles[m.sender_type]||'Sender',commTime(m.created_at)].filter(Boolean).join(' · '))+'</div><div class="comm-bubble">'+safe(m.message_text||'['+(m.message_type||'Message')+']')+'</div></article>').join('')||'<p class="comm-empty">No messages yet.</p>';
   messages.scrollTop=messages.scrollHeight;
   canReply=r.can_reply===true;showComposer(canReply);details.innerHTML=commDetailHtml(thread,canReply);icons();
   if(!canReply)subtitle.textContent+=(subtitle.textContent?' · ':'')+'Read only';
  }catch(e){if(live()&&ticket===threadTicket){messages.innerHTML='<p class="comm-empty">Unable to load this conversation. Select it again to retry.</p>';details.innerHTML='<p class="sub">Conversation details unavailable.</p>';}}
 }
 host.querySelector('.comm-categories').onclick=e=>{const b=e.target.closest('[data-comm-role]');if(!b)return;role=b.dataset.commRole;host.querySelectorAll('[data-comm-role]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderList();};
 attentionFilter.onclick=()=>{if(commAttention!==null){needsOnly=!needsOnly;renderList();}};
 commAttentionChanged=previous=>{
  if(!live())return;
  renderList();
  if(ready&&!loading&&!sending&&!handling&&commAttention!==null&&commAttentionKey(previous)!==commAttentionKey(commAttention))void refresh();
 };
 search.oninput=renderList;branch.onchange=renderList;
 list.onclick=e=>{const b=e.target.closest('[data-comm-id]');if(b&&!sending&&!handling)void openThread(Number(b.dataset.commId),Number(b.dataset.commId)===selected);};
 find('mobile-back').onclick=()=>{host.classList.remove('comm-open');};
 content.querySelector('#comm-refresh').onclick=async()=>{if(sending||handling)return;await Promise.all([refresh(),refreshCommAttention(true)]);if(live()&&selected)void openThread(selected,true);};
 handle.onclick=async()=>{
  const id=selected,pending=commAttention?.get(id);
  if(!id||!pending||latestLoadedHumanId!==pending.message_id||!canReply||sending||handling||!live())return;
  handling=true;handle.disabled=true;send.disabled=true;
  const messageId=pending.message_id;
  try{
   const confirmed=await officeConfirm('Clear the reply alert for this conversation without sending a message? All Head Office users will see it as handled.',{title:'Mark handled',confirmLabel:'Mark handled'});
   if(!confirmed||!live()||selected!==id)return;
   if(!canReply||commAttention?.get(id)?.message_id!==messageId||latestLoadedHumanId!==messageId){sendStatus.textContent='The conversation changed. Refresh before marking it handled.';return;}
   sendStatus.textContent='Marking handled…';
   const result=await requestAPI('no_comm_mark_handled',{method:'POST',data:{conversation_id:id,message_id:messageId}});
   if(result?.success!==true||Number(result.conversation_id)!==id||Number(result.message_id)!==messageId)throw Error('Unconfirmed handle');
   if(owner===session){usage.done('Mark conversation handled');await refreshCommAttention(true);}
   if(!live()||selected!==id)return;
   const waiting=commAttention?.get(id);
   sendStatus.textContent=commAttention===null?'Marked handled. Reply count unavailable.':waiting&&waiting.message_id!==messageId?'Marked handled. A newer message needs a reply.':waiting?'Marked handled. Refresh to verify the reply count.':'Marked handled.';
  }catch(e){
   if(owner===session)await refreshCommAttention(true);
   if(live()&&selected===id){
    const waiting=commAttention?.get(id);
    sendStatus.textContent=commAttention!==null&&!waiting?'This conversation no longer needs a reply.':waiting&&waiting.message_id!==messageId?'A newer message needs a reply. Refresh to view it.':'Unable to confirm. Refresh the conversation before trying again.';
   }
  }finally{
   if(live()){handling=false;send.disabled=!canReply||sending;renderAttentionHint();}
  }
 };
 compose.onsubmit=async e=>{
  e.preventDefault();const text=draft.value.trim(),id=selected;
  if(!text||!canReply||!id||sending||handling||!live())return;
  sending=true;send.disabled=true;draft.disabled=true;renderAttentionHint();sendStatus.textContent='Sending…';
  try{
   const r=await requestAPI('no_comm_send',{method:'POST',data:{conversation_id:id,message_text:text,reply_to_message_id:0}});
   if(r?.success!==true||Number(r.conversation_id)!==id)throw Error('Unconfirmed send');
   if(owner===session)void refreshCommAttention(true);
   if(!live())return;
   draft.value='';sending=false;draft.disabled=false;await refresh();if(live()&&selected===id)void openThread(id,true);
  }catch(e){if(live()){sendStatus.textContent='Send not confirmed. Refresh the conversation before trying again.';canReply=false;send.disabled=true;}}
  finally{if(live()){sending=false;draft.disabled=false;send.disabled=!canReply||handling;renderAttentionHint();}}
 };
 icons();renderList();void refresh();void refreshCommAttention();
}

function modulePage(name){if(name==='Communications'){communicationsPage();return;}if(name==='Enrollments'){enrollmentMenu();return;}if(name==='Feedback'||name==='Parent Follow-ups'){feedbackPage();return;}if(name==='Franchises'){franchiseList('manage');return;}const m=modules.find(x=>x.name===name);if(!m)return;setPage(name);content.innerHTML='<button class="back" data-page="Franchises">← Franchises</button><div class="heading"><div><h1>'+m.name+'</h1><p class="sub">'+m.desc+'</p></div>'+(m.add?'<button class="primary" data-op="'+m.add+'" data-module="'+m.name+'">'+icon('plus')+m.add+'</button>':'')+'</div><div class="panel"><h2>Available operations</h2>'+m.ops.map(op=>'<button class="op" data-op="'+op+'" data-module="'+m.name+'">'+op+icon('chevron-right')+'</button>').join('')+'</div>'+(name==='Data Maintenance'?'':'<div class="note">API integration pending. No live records are loaded.</div>');icons()}
function enrollmentWords(value){
 return String(value||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function possibleEnrollment(row,a){
 const same=(x,y)=>{
  const left=enrollmentWords(x),right=enrollmentWords(y);
  if(!left||!right)return false;
  const one=left.split(' '),two=right.split(' ');
  return left===right||(one.length>1&&two.length>1&&one[0]===two[0]&&one.at(-1)===two.at(-1));
 };
 return same(row.student,a.child_name)||(row.parentId&&same(row.parent,a.parent_name));
}
function enrollmentSearch(rows,value){
 const words=enrollmentWords(value).split(' ').filter(Boolean);
 return rows.filter(r=>{
  const text=enrollmentWords([r.student,r.parent,r.id].join(' '));
  return words.every(w=>text.includes(w));
 });
}
function enrollmentCandidates(data){
 const parents=new Map(data.parents.map(p=>[p.id,familyParentName(p)]));
 const sessions=new Map(data.sessions.map(r=>[r.id,r]));
 return data.students.map(c=>{
  const r=sessions.get(c.session_enrolled);
  return {student:c.name,id:c.id,parentId:c.parent_id,active:c.is_active,parent:parents.get(c.parent_id)||'Parent unavailable',schedule:r&&Array.isArray(r.scheduled_days)?r.scheduled_days.join(', ')+' · '+r.start_time_slot+'–'+r.end_time_slot:'Schedule unavailable'};
 });
}
function enrollmentEvidence(a,records){
 const candidates=records?.filter(r=>possibleEnrollment(r,a))||null;
 const row=records?.find(r=>r.id===a.student_id);
 const checked=a.student_id>0&&row&&a.parent_id>0&&row.parentId===a.parent_id;
 if(!records)return {label:'Check unavailable',candidates:null};
 if(a.student_id>0){
  const status=checked&&row.active===true&&a.student_status==='active'?'Verified enrolled':checked&&row.active===false&&a.student_status==='inactive'?'Inactive student':'Check student link';
  return {label:status,candidates:row?[row]:candidates,linked:true};
 }
 const active=candidates.filter(r=>r.active).length;
 const label=active?'Possible active match · Review':candidates.length?'Possible inactive match · Review':a.reported?'Reported only · No match':'No match found';
 return {label,candidates};
}
const programNames={regular:'Regular',special_needs:'Special needs'};
function mergeClassrooms(data,branch,records){
 if(data?.franchise?.id!==branch||!Array.isArray(data.classrooms))throw Error('Invalid branch');
 const rooms=new Map(data.classrooms.map(r=>[r.id,r]));
 const displayed=records.filter(r=>r.display&&r.is_active);
 if(displayed.length!==rooms.size||rooms.size!==data.classrooms.length)throw Error('Refresh schedules');
 const key=r=>[r.start_time_slot,r.end_time_slot,...r.scheduled_days.slice().sort()].join('|');
 for(const r of displayed){
  const room=rooms.get(r.id);
  if(room?.franchise_id!==branch||key(room)!==key(r))throw Error('Refresh schedules');
  r.program_type=room.program_type||'unassigned';
 }
 return displayed;
}
function classroomPrograms(branch,change={}){
 return requestAPI('no_classroom_programs',{method:'POST',data:{franchise_id:branch,apply_changes:false,...change}});
}
async function classroomEditor(d){
 const host=content.querySelector('#session-directory'),table=host?.querySelector('table'),current=session;
 if(!table||!d.report)return;
 const valid=()=>host.isConnected&&session===current&&franchiseDraft===d;
 const note=document.createElement('p');note.className='sub';note.setAttribute('role','status');note.textContent='Loading classroom programs…';
 table.parentElement.after(note);
 const header=document.createElement('th');header.textContent='Program';table.tHead.rows[0].append(header);
 const plans=d.report.list.flatMap(s=>s.plan.filter(p=>classroom(p.k)).map(p=>({p,s})));
 function draw(data){
  mergeClassrooms(data,d.id,d.report.records);
  plans.forEach(({p,s},i)=>{
   const tr=table.tBodies[0].rows[i],cell=tr.cells[5]||tr.insertCell();
   const room=s.groups.get(p.k)?.find(r=>r.is_active&&r.display);
   cell.textContent='—';
   if(!room||p.action!=='Ready')return;
   const label=s.range+' · '+dayLabel(p.k);
   const sel=document.createElement('select');sel.className='franchise-filter';sel.setAttribute('aria-label','Program for '+label);
   sel.innerHTML='<option disabled value="unassigned">Choose program</option>'+Object.entries(programNames).map(([v,n])=>pfOption(v,n)).join('');
   sel.value=room.program_type;
   const save=document.createElement('button');save.className='outline';save.type='button';save.textContent='Save';save.hidden=true;
   sel.onchange=()=>{save.hidden=sel.value===room.program_type;};
   save.onclick=async()=>{
    const value=sel.value;
    if(!valid()||!await officeConfirm('Save '+programNames[value]+' for '+d.record.name+' · '+label+'? This affects future schedule choices. Existing student assignments stay unchanged.',{title:'Change classroom program',confirmLabel:'Save program'}))return;
    if(!valid()||!ensureSession()||sel.value!==value)return;
    sel.disabled=save.disabled=true;
    try{
     const result=await classroomPrograms(d.id,{session_id:room.id,program_type:value,expected_program:room.program_type,apply_changes:true});
     if(!valid())return;
     if(result?.franchise?.id!==d.id||!result.classrooms?.some(r=>r.id===room.id&&r.program_type===value))throw Error();
     room.program_type=value;save.hidden=true;note.textContent=label+' · '+programNames[value]+' saved.';
    }catch(e){if(valid())note.textContent=e.detail||'Save unconfirmed. Refresh sessions to check the program.';}
    finally{sel.disabled=save.disabled=false;}
   };
   cell.replaceChildren(sel,save);
  });
 }
 try{
  const data=await classroomPrograms(d.id);if(!valid())return;
  draw(data);note.textContent='Save each classroom separately. Enrollment combinations use the program assigned to each day.';
 }catch(e){if(valid())note.textContent='Programs unavailable. Check the classroom programs API and refresh sessions.';}
}
function programForDays(slot,indices){
 const types=indices.map(i=>{
  const key='024'.includes(i)?'024':'135';
  if(slot.plan.find(p=>p.k===key)?.action!=='Ready')return null;
  return slot.groups.get(key)?.find(r=>r.is_active&&r.display)?.program_type;
 });
 return types.every(t=>t===types[0])?types[0]:null;
}
function standardTuition(detail,program,slot){
 if(!slot.standard)return '';
 const fee=program==='special_needs'?detail.tuition_fee_special:detail.tuition_fee;
 return fee==null||fee===''||!Number.isFinite(Number(fee))||Number(fee)<0?'':String(fee);
}
function entrySlots(data,audit,program){
 const report=scheduleReport(data.sessions,null),result=[];
 for(const slot of report.list){
  const seats=audit.slots.get(slot.range);
  if(!seats)continue;
  for(const plan of slot.plan){
   if(plan.action!=='Ready')continue;
   const indices=plan.k.split('');
   if(programForDays(slot,indices)!==program)continue;
   const cells=indices.map(i=>seats.get(weekdays[i]));
   if(cells.some(c=>!c))continue;
   const row=slot.groups.get(plan.k).find(r=>r.is_active);
   result.push({id:row.id,standard:row.display,count:indices.length,label:dayLabel(plan.k)+' · '+slot.range,free:Math.min(...cells.map(c=>c.limit-c.count))});
  }
 }
 return result;
}
function entryMatches(audit,v){
 const phone=x=>String(x||'').replace(/\D/g,'').slice(-10);
 return audit.groups.filter(({p,kids})=>enrollmentWords(familyParentName(p))===enrollmentWords(v.parent_name)||
  (v.email&&v.email.toLowerCase()===String(p.email||'').trim().toLowerCase())||
  (phone(v.phone).length>=7&&phone(v.phone)===phone(p.phone))||
  kids.some(({child})=>enrollmentWords(child.name)===enrollmentWords(v.child_name)));
}
async function enrollmentStart(){
 async function reviewLink(a,c,b){
  if(a?.linked||!a?.reported||!c?.active||!c.parentId||!b.isConnected||!live())return;
  const box=host.querySelector('#en-match'),n=++ticket;
  const payload={franchise_id:branch.id,journey_id:a.journey_id,event_id:a.event_id,student_id:c.id,parent_id:c.parentId};
  const valid=()=>live()&&ticket===n&&box.isConnected&&b.isConnected;
  const note=box.querySelector('[role=status]');
  let saving=false;
  b.disabled=true;
  note.textContent='Checking enrollment…';
  try{
   const preview=await requestAPI('no_enrollment_link',{method:'POST',data:{...payload,apply_changes:false}});
   if(!valid())return;
   if(preview.student?.is_active!==true||preview.student?.franchise_id!==branch.id||preview.applied!==false||preview.journey?.id!==a.journey_id||preview.journey.franchise_id!==branch.id||!preview.journey.enrolled||preview.student?.id!==c.id||preview.parent?.id!==c.parentId||preview.student.parent_id!==c.parentId||preview.event_id!==a.event_id)throw Error();
   const question=['Link reported enrollment at '+branch.name+'?',a.kind+' · '+date(a.scheduled_for)+' · Journey #'+a.journey_id,'Appointment: '+a.child_name+' / '+(a.parent_name||'Parent unavailable'),'Student: '+preview.student.name+' #'+c.id,'Parent: '+familyParentName(preview.parent)+' #'+c.parentId,'Only the existing journey’s student and parent links will be saved.'].join('\n');
   if(!await officeConfirm(question,{title:'Link existing enrollment',confirmLabel:'Link enrollment'})){note.textContent='No changes made.';return;}
   if(!valid())return;
   saving=true;
   note.textContent='Saving link…';
   const result=await requestAPI('no_enrollment_link',{method:'POST',data:{...payload,apply_changes:true}});
   if(!valid())return;
   const j=result.journey;
   if(!result.applied||j?.id!==a.journey_id||j.franchise_id!==branch.id||j.student_id!==c.id||j.parent_id!==c.parentId||!j.enrolled)throw Error();
   usage.done('Link existing student');
   const target=host.querySelector('#en-results');
   const message=document.createElement('p');
   message.setAttribute('role','status');
   message.textContent='Linked '+c.student+' to Journey #'+a.journey_id+'.';
   void refresh();
   target.prepend(message);
  }catch(e){
   if(valid())note.textContent=saving?'Could not confirm the link. Refresh before retrying.':e.detail||'Could not verify this match. Check that the link endpoint is published.';
  }finally{if(b.isConnected)b.disabled=false;}
 }

 if(!franchiseDraft?.record)return franchiseList('manage');
 const branch=franchiseDraft.record;
 setPage('Franchises','Add Enrollment',franchiseDraft.id);crumb.textContent='Add Enrollment';
 content.innerHTML='<button class="back" data-page="Enrollments">← Enrollments</button><div class="heading"><h1>New enrollment · '+safe(branch.name)+'</h1></div><section id="enroll-start">Loading franchises…</section>';
 const host=content.querySelector('#enroll-start'),current=session;
 const live=()=>host.isConnected&&session===current&&ensureSession();
 const button=(key,label,primary=false)=>'<button type="button" class="'+(primary?'primary':'outline')+'" data-en="'+key+'">'+label+'</button>';
 const table=(heads,body)=>'<div class="franchise-list" style="overflow:auto"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
 const date=t=>new Date(Number(t)).toLocaleString('en-GB',{timeZone:'Asia/Manila',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true});
 let days=3,items=[],ticket=0,source=null;
 function list(){
  source=null;
  usage.view('Add Enrollment',branch.id);
  host.innerHTML='<div class="franchise-form" style="max-width:none"><div class="form-fields" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));max-width:740px"><label class="field">Appointments<select id="en-days">'+pfOption(3,'Last 3 days including today',days)+pfOption(30,'Last 30 days including today',days)+'</select></label></div></div><div id="en-results" style="margin-top:12px"></div>';
  host.querySelector('#en-days').onchange=e=>{days=Number(e.target.value);refresh();};
  refresh();
 }
 async function refresh(){
  const n=++ticket,box=host.querySelector('#en-results');
  items=[];
  if(!branch){box.innerHTML='';return;}
  box.innerHTML='<div class="panel"><div class="franchise-top" style="align-items:center"><h2 style="margin:0">Free trials &amp; visits</h2>'+button('new','Start without appointment')+'</div><div role="status">Loading appointments…</div></div>';
  const status=box.querySelector('[role=status]');
  try{
   const data=await requestAPI('no_enrollment_appointments?franchise_id='+branch.id+'&days='+days);
   if(!live()||n!==ticket||!status.isConnected)return;
   if(data.franchise?.id!==branch.id||!Array.isArray(data.appointments)||data.appointments.some(a=>!a.event_id||!a.journey_id||!(a.scheduled_for>0)))throw Error();
   if(!data.appointments.length){status.textContent='No eligible appointments in this period.';return;}
   status.textContent='Checking existing students…';
   let roster=null;
   try{
    const r=await requestAPI('no_franchise_families?franchise_id='+branch.id);
    if(r.franchise?.id===branch.id){auditFamilies(r);roster=r;}
   }catch(e){}
   if(!live()||n!==ticket||!status.isConnected)return;
   const records=roster?enrollmentCandidates(roster):null;
   items=data.appointments.map(a=>({...a,records,...enrollmentEvidence(a,records)}));
   status.innerHTML=(!roster?'<p role="alert">Roster unavailable. Check existing families before registering. '+button('refresh','Retry')+'</p>':'')+table(['Child','Parent','Scheduled · Manila','Type','Student enrollment',''],items.map((a,i)=>{
    const label=!a.records?'Retry check':a.linked?'View record':a.candidates.length?'Review match':a.reported?'Review enrollment':'Enroll';
    return '<tr><td><strong>'+safe(a.child_name||'Name unavailable')+'</strong></td><td>'+safe(a.parent_name||'—')+'</td><td>'+safe(date(a.scheduled_for))+'</td><td>'+safe(a.kind)+'</td><td>'+safe(a.label)+'</td><td>'+button(i,label)+'</td></tr>';
   }).join(''))+'<div id="en-match"></div>';
  }catch(e){if(live()&&n===ticket&&status.isConnected)status.innerHTML='Appointments unavailable. '+button('refresh','Retry')+' You can still start a new enrollment.';}
 }
 function begin(a){
  ++ticket;source=a;usage.view('Enrollment draft',branch.id);usage.event('enrollment_draft',{kind:a?'appointment':'manual'});
  const today=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const field=(key,label,type='text',required=true,wide=false,value=a?.[key]??'',extra='')=>'<label class="field'+(wide?' wide':'')+'">'+label+(!required?' (optional)':'')+'<input type="'+type+'" name="'+key+'" value="'+safe(value)+'" '+(required?'required ':'')+extra+'></label>';
  const choice=(key,label,options,blank='Select…')=>'<label class="field">'+label+'<select name="'+key+'" required>'+pfOption('',blank)+options.map(v=>pfOption(v,v)).join('')+'</select></label>';
  const check=(key,label)=>'<label class="check-field"><input type="checkbox" name="'+key+'"> '+label+'</label>';
  const grid=html=>'<div class="entry-fields">'+html+'</div>';
  const sec=(n,title,html)=>'<section class="entry-section entry-section-'+n+'"><h2>'+title+'</h2>'+html+'</section>';
  const person=(key,title)=>grid(field(key+'_name',title,'text',true,true)+field(key+'_relationship','Relationship')+field(key+'_phone','Phone','tel'));
  const optional=(key,title,body)=>'<div>'+check(key,title)+'<div data-optional="'+key+'" hidden>'+body+'</div></div>';
  const health=[['allergies','Known allergies or dietary restrictions?'],['medical','Medical conditions or medication needs?'],['care','Special care or accommodations?']];
  const optionalGuardian=optional('second','Add second parent or guardian',person('second_parent','Full name')+grid(field('second_parent_email','Email','email',false)+field('second_parent_address','Different address','text',false)));
  const parent=sec(1,'Parent or guardian',grid(field('parent_name','Full name','text',true,true)+field('relationship','Relationship to child')+field('phone','Mobile number','tel')+field('email','Email','email',false)+field('parent_language','Preferred language')+field('address','Home address','text',false,true))+optionalGuardian);
  const child=sec(2,'Student',grid(field('child_name','Full name','text',true,true)+field('preferred_name','Preferred name')+field('date_of_birth','Date of birth','date',true,false,'','max="'+today+'"')+field('gender','Gender','text',false)+field('primary_language','Primary language')+field('nationality','Nationality','text',false,true))+optional('different_address','Child lives at another address',field('home_address','Child’s home address')));
  const emergency=sec(3,'Emergency contacts','<p class="sub">Use a contact other than the parents.</p>'+person('emergency_1','Full name')+optional('extra_contact','Add second emergency contact',person('emergency_2','Full name')));
  const people=[['parent','Primary guardian'],['second_parent','Second guardian'],['emergency_1','Emergency contact 1'],['emergency_2','Emergency contact 2']];
  const pickups=sec(4,'Authorized pickups','<p class="sub">Select only those authorized on the signed form.</p>'+people.map(([k])=>'<label class="check-field"><input type="checkbox" name="pickup_'+k+'"><span data-person="'+k+'"></span></label>').join('')+'<div class="entry-stack" id="pickup-list"></div><button type="button" class="outline" data-add-pickup>Add another person</button>');
  const safety=sec(5,'Health &amp; safety','<div class="entry-health-grid">'+health.map(([key,q])=>'<div class="entry-health-item">'+choice(key,q,['No','Yes'])+'<label class="field" hidden>Details and care instructions<textarea name="'+key+'_details" required disabled></textarea></label></div>').join('')+'</div>');
  const program=sec(6,'Program &amp; schedule','<div class="entry-stack">'+grid('<label class="field">Program<select name="program" required><option value="">Loading…</option></select></label>'+field('start_date','First attendance','date'))+'<div id="slot-list" class="entry-stack"></div><div id="slot-selected" role="status"></div></div>');
  const billing=sec(7,'Tuition &amp; billing',grid(field('enrolled_date','Enrollment date','date',true,false,today)+field('tuition','Tuition (₱)','number',true,false,'','min="0" step="0.01"')+field('billing_cycle_start','Billing cycle starts','date')+field('next_bill_date','Next billing date','date')));
  const signed=sec(8,'Signed paper form',check('signed','Signed enrollment form is on file at the franchise')+field('signed_date','Date signed','date',true,false,'','max="'+today+'"'));
  const pair=(l,r,cls='')=>'<div class="entry-pair '+cls+'">'+l+r+'</div>';
  host.innerHTML='<form class="franchise-form entry-sheet" autocomplete="off"><div class="franchise-top"><div><p class="sub">'+(a?safe(a.kind+' · '+date(a.scheduled_for)+' · Journey #'+a.journey_id+(a.age_years!=null?' · Age at booking '+a.age_years+'y '+(a.age_months||0)+'m':'')):'No appointment selected')+' · Unsaved until confirmed.</p></div>'+button('back','← Start over')+'</div>'+'<div class="entry-top-grid"><div class="entry-family">'+pair(parent,child)+'<div class="entry-row entry-family-check"><button class="outline" type="button" data-lookup>Check existing families</button><span class="sub" id="ready-note">Loading branch records…</span></div><div id="existing"></div></div>'+pair(emergency,pickups,'entry-contact-stack')+'</div>'+safety+'<div class="entry-bottom-grid">'+program+pair(billing,signed,'entry-billing-stack')+'</div>'+'<div class="entry-row"><button class="primary" type="submit">Review enrollment</button><span class="sub">Review the details before saving.</span></div><div id="entry-result" class="entry-summary" role="status"></div></form>';
  const form=host.querySelector('form'),find=q=>form.querySelector(q),el=k=>form.elements.namedItem(k);
  const result=find('#entry-result'),existing=find('#existing'),ready=find('#ready-note');
  const values=()=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
  let data,audit,detail,slots=[],selected=null,serial=0;
  el('signed').required=true;
  function sync(){
   for(const block of form.querySelectorAll('[data-optional]')){
    block.hidden=!el(block.dataset.optional).checked;
    for(const input of block.querySelectorAll('input'))input.disabled=block.hidden;
   }
   for(const [key,title] of people){
    const name=el(key+'_name'),pick=el('pickup_'+key);
    pick.disabled=name.disabled||!name.value.trim();
    if(pick.disabled)pick.checked=false;
    pick.parentElement.hidden=name.disabled;
    find('[data-person="'+key+'"]').textContent=title+(name.value.trim()?' · '+name.value.trim():'');
   }
   for(const [key] of health){
    const note=el(key+'_details');
    note.parentElement.hidden=note.disabled=el(key).value!=='Yes';
   }
  }
  sync();
  let saving=false;
  const clearReview=()=>{if(!saving)result.textContent='';};
  form.oninput=e=>{
   if(result.contains(e.target))return;
   clearReview();sync();
   if(['parent_name','child_name','email','phone'].includes(e.target.name))existing.textContent='';
  };
  find('[data-add-pickup]').onclick=()=>{
   clearReview();
   const key='other_'+(++serial),box=document.createElement('div');
   box.className='repeat-row';box.dataset.pick=key;
   box.innerHTML=person(key,'Full name')+'<button class="link" type="button">Remove</button>';
   box.querySelector('button').onclick=()=>{box.remove();clearReview();};
   find('#pickup-list').append(box);box.querySelector('input').focus();
  };
  function lookup(){
   if(!audit){existing.textContent='Branch records unavailable.';return [];}
   const v=values();
   if(!v.parent_name||!v.child_name){existing.textContent='Enter both names to check this branch.';return [];}
   const hits=entryMatches(audit,v);
   existing.innerHTML=hits.length?'<p class="entry-warning">Possible existing families · Review before registering.</p>'+table(['Parent','Children'],hits.map(({p,kids})=>'<tr><td>'+safe(familyParentName(p))+'</td><td>'+kids.map(({child})=>safe(child.name)+(child.is_active?'':' (inactive)')).join(', ')+'</td></tr>').join('')):'No matching family found at this branch.';
   return hits;
  }
  find('[data-lookup]').onclick=lookup;
  let manualFee='';
  el('tuition').oninput=()=>{if(!el('tuition').readOnly)manualFee=el('tuition').value;};
  function renderSlots(){
   selected=null;clearReview();
   el('tuition').value=manualFee;el('tuition').readOnly=false;
   find('#slot-selected').textContent='';
   slots=entrySlots(data,audit,el('program').value,detail);
   const choices=rows=>'<div class="entry-picks">'+rows.map(s=>'<button class="slot-choice" type="button" data-slot="'+s.id+'" aria-pressed="false" '+(s.free<1?'disabled':'')+'><strong>'+safe(s.label)+'</strong><span>'+(s.free>0?s.free+' open':'Full')+'</span></button>').join('')+'</div>';
   const regular=slots.filter(s=>s.standard),alternatives=slots.filter(s=>!s.standard);
   find('#slot-list').innerHTML=
    '<strong>Standard schedules</strong><p class="sub">Open seats use current active enrollments. Future changes and reserved spaces are excluded from this estimate.</p>'+
    (regular.length?choices(regular):'<p>No matching standard schedules.</p>')+
    (alternatives.length?'<details><summary>Alternative schedules</summary>'+[3,2,1].map(n=>{
     const group=alternatives.filter(s=>s.count===n);
     return group.length?'<details><summary>'+n+(n===1?' day':' days')+' per week</summary>'+choices(group)+'</details>':'';
    }).join('')+'</details>':'');
  }
  el('program').onchange=renderSlots;
  find('#slot-list').onclick=e=>{
   const b=e.target.closest('[data-slot]');if(!b||b.disabled)return;
   const next=slots.find(s=>s.id===Number(b.dataset.slot));
   if(!next||next.free<1||next===selected)return;
   clearReview();selected=next;
   const fee=standardTuition(detail,el('program').value,next);
   el('tuition').readOnly=fee!=='';
   el('tuition').value=fee||manualFee;
   for(const item of form.querySelectorAll('[data-slot]'))item.setAttribute('aria-pressed',String(item===b));
   find('#slot-selected').textContent='Selected · '+selected.label;
  };
  async function load(){
   ready.textContent='Loading branch records…';
   try{
    const [families,info]=await Promise.all([requestAPI('no_franchise_families?franchise_id='+branch.id),classroomPrograms(branch.id).catch(()=>null)]);
    if(!live()||!form.isConnected)return;
    if(families.franchise?.id!==branch.id)throw Error();
    data=families;audit=auditFamilies(data);
    if(!info){ready.textContent='Family records loaded';find('#slot-list').textContent='Classroom programs unavailable. Publish API 12 and reopen enrollment.';el('program').innerHTML=pfOption('','Unavailable');return;}
    detail=info.franchise;
    const rooms=mergeClassrooms(info,branch.id,data.sessions);
    const programs=Object.keys(programNames).filter(k=>rooms.some(r=>r.program_type===k));
    el('program').innerHTML=programs.map(p=>pfOption(p,programNames[p])).join('')||pfOption('','No programs assigned');
    renderSlots();
    ready.textContent=rooms.some(r=>r.program_type==='unassigned')?'Assign missing programs in Classroom Schedules.':'Branch records loaded';
    if(a?.parent_name&&a.child_name)lookup();
   }catch(e){
    if(!live()||!form.isConnected)return;
    audit=null;ready.innerHTML='Could not load branch records. <button type="button" class="link">Retry</button>';
    ready.querySelector('button').onclick=load;
   }
  }
  void load();
  form.onsubmit=e=>{
   e.preventDefault();if(!live())return;
   const v=values();
   const warn=msg=>{result.innerHTML='<p class="entry-warning">'+safe(msg)+'</p>';};
   if(!audit)return warn('Load branch records before review.');
   for(const input of form.querySelectorAll('[required]:enabled'))if(!input.value.trim()){warn('Complete all required fields.');input.focus();return;}
   const contacts=people.filter(([k])=>v['pickup_'+k]).map(([k])=>v[k+'_name']+' · '+v[k==='parent'?'relationship':k+'_relationship']+' · '+v[k==='parent'?'phone':k+'_phone']);
   for(const box of form.querySelectorAll('[data-pick]')){
    const k=box.dataset.pick;contacts.push([v[k+'_name'],v[k+'_relationship'],v[k+'_phone']].join(' · '));
   }
   if(!contacts.length)return warn('Select at least one authorized pickup person.');
   if(!selected||selected.free<1)return warn('Select an available schedule.');
   if(v.date_of_birth>v.start_date)return warn('Check the birth date and start date.');
   if(v.next_bill_date<v.billing_cycle_start)return warn('Next billing date precedes the start of the billing cycle.');
   if(saving)return;
   const hits=lookup();
   const row=data.sessions.find(x=>x.id===selected.id);
   if(!row)return warn('Reload the schedule.');
   const line=(label,...parts)=>'<p><strong>'+safe(label)+'</strong> · '+parts.filter(Boolean).map(safe).join(' · ')+'</p>';
   const personLine=(label,k)=>line(label,v[k+'_name'],v[k+'_relationship'],v[k+'_phone'],v[k+'_email'],v[k+'_address']);
   result.innerHTML='<section><h2>Enrollment review · '+safe(branch.name)+'</h2>'+
    (hits.length?'<p class="entry-warning">Possible existing family. Review the matches above to prevent duplicate registration.</p>':'')+
    (source?line('Appointment',source.kind,date(source.scheduled_for),'Journey #'+source.journey_id):'')+
    line('Parent',v.parent_name,v.relationship,v.phone,v.email,v.parent_language,v.address)+
    (v.second?personLine('Second guardian','second_parent'):'')+
    line('Child',v.child_name,v.preferred_name,v.date_of_birth,v.gender,v.primary_language,v.nationality,v.home_address||v.address)+
    personLine('Emergency contact','emergency_1')+(v.extra_contact?personLine('Emergency contact 2','emergency_2'):'')+
    contacts.map(x=>line('Authorized pickup',x)).join('')+health.map(([k,q])=>line(q,v[k],v[k+'_details'])).join('')+
    line('Program',programNames[v.program],selected.label,'Session #'+selected.id)+line('Enrollment',v.enrolled_date,'Starts '+v.start_date)+
    line('Tuition','₱'+Number(v.tuition).toLocaleString('en-PH'),'Cycle starts '+v.billing_cycle_start,'Next bill '+v.next_bill_date)+
    line('Signed form on file',v.signed_date)+
    (hits.length?'<label class="field">Parent record<select data-guardian><option value="">Choose the correct family…</option>'+hits.filter(h=>h.p.is_active).map(({p})=>pfOption(p.id,familyParentName(p)+' #'+p.id)).join('')+'<option value="0">New parent with different contact details</option></select></label><p class="sub">An existing parent’s contact details will stay unchanged. The signed details are kept with this registration.</p>':'')+
    '<p role="status" data-save-note></p><div class="entry-row"><button type="button" class="outline">Return to form</button><button type="button" class="primary" data-save-registration>Save enrollment</button></div></section>';
   const edit=result.querySelector('button'),save=result.querySelector('[data-save-registration]'),note=result.querySelector('[data-save-note]'),guardian=result.querySelector('[data-guardian]');
   edit.onclick=()=>{clearReview();form.scrollIntoView({block:'start'});};
   let payload;
   save.onclick=async()=>{
    if(saving||!live()||!save.isConnected)return;
    if(guardian&&guardian.value===''){note.textContent='Choose a parent record first.';return;}
    if(!payload){
     if(!await officeConfirm([v.child_name,branch.name,selected.label,'Tuition: ₱'+Number(v.tuition).toLocaleString('en-PH',{maximumFractionDigits:2}),'Save this enrollment?'].join('\n'),{title:'Confirm enrollment',confirmLabel:'Save enrollment'}))return;
     if(saving||!live()||!save.isConnected)return;
     const fields={...v};
     for(const key of ["email","address","second_parent_name","second_parent_relationship","second_parent_phone","second_parent_email","second_parent_address","emergency_2_name","emergency_2_relationship","emergency_2_phone","gender","nationality","home_address"])fields[key]??='';
     fields.home_address||=fields.address;
     payload={request_key:crypto.randomUUID(),franchise_id:branch.id,session_id:row.id,parent_id:Number(guardian?.value||0),journey_id:a?.journey_id||0,event_id:a?.event_id||0,form:fields,
      schedule:[row.start_time_slot,row.end_time_slot,row.scheduled_days.slice().sort().join(','),row.display].join('|')};
    }
    saving=true;
    const controls=[...form.querySelectorAll('input:enabled,select:enabled,textarea:enabled,button:enabled')];
    controls.forEach(c=>c.disabled=true);
    note.textContent='Saving enrollment…';
    const owner=session;
    try{
     const r=await requestAPI('no_enrollment_save',{method:'POST',data:payload});
     if(r?.success!==true||r.request_key!==payload.request_key||r.franchise_id!==branch.id||!(r.student_id>0&&r.parent_id>0))throw Error();
     if(owner!==session)return;
     const d=drafts.get(branch.id);
     if(d){void loadFamilies(d);void loadHomeAccounts(d);}
     if(!live()||!save.isConnected)return;
     usage.done('Enrollment draft');
     crumb.textContent='Enrollment saved';
     content.querySelector('h1').textContent='Enrollment saved · '+branch.name;
     host.innerHTML='<div class="franchise-form enrollment-saved" role="status"><div><strong>'+safe(v.child_name)+'</strong><p class="sub">Student #'+Number(r.student_id)+' · Parent #'+Number(r.parent_id)+'</p><p>'+safe(selected.label)+' · ₱'+Number(v.tuition).toLocaleString('en-PH')+'</p>'+(a?'<p class="sub">Linked to Journey #'+Number(a.journey_id)+'.</p>':'')+'</div><button class="primary" type="button" data-page="Enrollments">← Back to enrollments</button></div>';
    }catch(error){
     if(!live()||!save.isConnected)return;
     saving=false;
     if(error.status===400||error.status===422){
      controls.forEach(c=>c.disabled=false);payload=null;
      note.textContent=error.detail||'Check the details and review again.';
     }else{
      save.disabled=false;save.textContent='Retry same enrollment';
      note.textContent='Save unconfirmed. Retry here with the same reference or check Students & Families before starting over.';
     }
    }
   };
   result.scrollIntoView({block:'start'});
  };
 }
 host.onclick=async e=>{
  const b=e.target.closest('[data-en]');if(!b||!live())return;
  const k=b.dataset.en;
  if(k==='back'){if(await officeConfirm('Discard this draft and return to appointments?',{title:'Discard enrollment draft',confirmLabel:'Discard draft'})&&live()&&b.isConnected)list();}
  else if(k==='refresh')refresh();
  else if(k==='new')begin(null);
  else if(k.startsWith('link-')){
   const [,i,j]=k.split('-');const a=items[i];
   void reviewLink(a,a?.records?.[j],b);
  }
  else if(k.startsWith('different-')){
   const a=items[Number(k.slice(10))];
   if(a)begin(a);
  }else if(items[Number(k)]){
   ++ticket;
   const a=items[Number(k)];
   if(!a.records){void refresh();return;}
   if(!a.linked&&!a.reported&&!a.candidates.length){begin(a);return;}
   const box=host.querySelector('#en-match');
   box.innerHTML='<div class="franchise-form" style="margin-top:14px;max-width:none"><div class="franchise-top"><div><h2>Find existing student</h2><p class="sub">'+safe(a.child_name||'Child name unavailable')+' · '+safe(a.parent_name||'Parent name unavailable')+' · Journey #'+safe(a.journey_id)+'</p></div>'+(a.linked?'':button('different-'+k,'Start a new draft'))+'</div>'+
    '<label class="field" '+(a.linked?'hidden style="display:none"':'style="max-width:460px"')+'>Search this franchise<input type="search" placeholder="Student name, parent name or student ID" autocomplete="off"></label>'+
    '<div id="en-hits" style="margin-top:12px"></div><p role="status"></p></div>';
   const input=box.querySelector('input'),hits=box.querySelector('#en-hits');
   const render=()=>{
    ++ticket;
    box.querySelector('[role=status]').textContent='';
    const search=!!enrollmentWords(input.value);
    const rows=search?enrollmentSearch(a.records,input.value):a.candidates;
    if(a.linked&&!a.records.some(r=>r.id===a.student_id)){hits.textContent='Linked student missing at this branch. Review the journey before registering.';return;}
    hits.innerHTML=rows.length?'<p class="sub">'+(a.linked?a.label:search?'Search results':'Possible matches')+' · '+rows.length+(a.linked?'':' · Check the parent and schedule before linking.')+'</p>'+
     table(['Student','Parent on file','Status','Schedule',''],rows.map(c=>'<tr><td>'+safe(c.student)+' #'+safe(c.id)+'</td><td>'+safe(c.parent)+'</td><td>'+(c.active?'Active':'Inactive')+'</td><td>'+safe(c.schedule)+'</td><td>'+(!a.linked&&a.reported&&c.active&&c.parentId?button('link-'+k+'-'+a.records.indexOf(c),'Review & link',true):'—')+'</td></tr>').join('')):search?'No matching students. Try a shorter name.':'No suggested match. Search for an existing student before starting a new draft.';
   };
   input.oninput=render;
   render();
   box.scrollIntoView({block:'nearest'});
  }
 };
 list();
}
function operation(op,m){if(m==='Data Maintenance'&&op==='Search records'){recordSearch();return;}if(m==='Enrollments'&&op==='Add Enrollment'){void enrollmentStart();return;}if(op==='Withdraw Student'&&(m==='Students'||m==='Enrollments')){openStudentWithdrawal();return;}if(op==='Add Franchise'&&m==='Franchises'){selectDraft();franchiseDashboard();return;}setPage(m==='Enrollments'?'Franchises':m,op,m==='Enrollments'?franchiseDraft?.id:null);crumb.textContent=op;content.innerHTML='<button class="back" data-page="'+m+'">← '+m+'</button><div class="heading"><div><h1>'+op+'</h1><p class="sub">Management operation</p></div></div><div class="note">This operation is not connected yet. No records can be created or changed until its API is implemented.</div>';icons()}
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.action==='signout'){showLogin();return;}if(!ensureSession())return;if(pfAction(b))return;if(franchiseAction(b))return;if(b.classList.contains('mobilemenu')){root.querySelector('aside').classList.toggle('open');return;}if(b.dataset.op)operation(b.dataset.op,b.dataset.module);else if(b.dataset.page==='Dashboard')dashboard();else if(b.dataset.page)modulePage(b.dataset.page)});
showLogin();
})();
