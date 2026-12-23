(function(){
const root=document.getElementById('nestoffice');
const modules=[
{group:'Operations',name:'Franchises',icon:'building-2',desc:'Branch details, setup and franchise accounts.',add:'Add Franchise',ops:['Add Franchise','Edit Franchise','Manage Owners','Configure Programs & Fees','Manage Branch Settings','Close or Reactivate Franchise']},
{group:'Operations',name:'Enrollments',icon:'clipboard-list',desc:'Enrollments, renewals, transfers and withdrawals.',add:'Add Enrollment',ops:['Add Enrollment','Edit Enrollment','Renew Enrollment','Change Sessions','Transfer Student','Pause or Withdraw Enrollment']},
{group:'Operations',name:'Students',icon:'graduation-cap',desc:'Student profiles, records and learning history.',add:'Add Student',ops:['Add Student','Edit Student','Manage Student Media','Correct Learning Records','Merge Duplicate Students']},
{group:'Operations',name:'Parents & Families',icon:'users-round',desc:'Family records, relationships and NestHome accounts.',add:'Add Parent',ops:['Add Parent','Edit Parent','Link Family Members','Manage NestHome Accounts','Merge Duplicate Families']},
{group:'Operations',name:'Teachers & Staff',icon:'contact-round',desc:'Staff profiles, branch assignments and accounts.',add:'Add Teacher',ops:['Add Teacher','Edit Teacher','Assign or Transfer Teacher','Manage NestGuide Accounts','Manage Staff Records']},
{group:'Operations',name:'Sessions & Schedules',icon:'calendar-days',desc:'Class times, capacities, calendars and holidays.',add:'Add Session',ops:['Add Session','Edit Session','Change Schedule','Manage Capacity','Manage Calendars & Holidays']},
{group:'Operations',name:'Attendance',icon:'calendar-check',desc:'Review attendance and correct missing records.',add:'Add Attendance',ops:['Add Attendance','Edit Attendance','Correct Trial Attendance','Manage Makeup Sessions']},
{group:'Management',name:'Curriculum',icon:'book-open',desc:'Activities, session content and learning resources.',add:'Add Content',ops:['Add Content','Edit Session Content','Manage Learning Skills','Manage Resources','Manage Curriculum Calendar']},
{group:'Management',name:'Advertising & Sales',icon:'megaphone',desc:'Inquiries, trials, ad settings and Ads Journey.',add:'Add Inquiry',ops:['Add Inquiry','Edit Inquiry','Merge Inquiries','Correct Journey Stage','Manage Ad Settings','Manage Follow-up Rules']},
{group:'Management',name:'Finance',icon:'wallet',desc:'Fees, payments, royalties and adjustments.',add:'Record Payment',ops:['Record Payment','Correct Payment','Manage Packages & Fees','Manage Royalties','Manage Refunds']},
{group:'System',name:'Applications',icon:'layout-grid',desc:'Connected applications, accounts and settings.',ops:['NestGuide','NestHub','NestHome','Ads Journey','NestOffice','AI Settings']},
{group:'System',name:'Data Maintenance',icon:'database',desc:'Duplicate records, data corrections and imports.',ops:['Data Validation','Merge Duplicate Records','Find Missing Relationships','Import & Export','Archived Records']},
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

function showLogin(message='') {
  clearTimeout(expiryTimer);
  expiryTimer = null;
  session = null;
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

async function requestAPI(path, {method='GET', data, authenticated=true}={}) {
  const headers = {Accept: 'application/json'};
  if (authenticated) {
    if (!ensureSession()) throw new Error('Please sign in again.');
    headers.Authorization = 'Bearer ' + session.token;
  }
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(API_BASE + '/' + path, {
      method, headers, credentials: 'omit', signal: controller.signal,
      body: data === undefined ? undefined : JSON.stringify(data)
    });
    if (!response.ok) {
      if (authenticated && response.status === 401) showLogin('Please sign in again.');
      const error = new Error('API request failed');
      error.status = response.status;
      throw error;
    }
    return await response.json();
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
  status.textContent = 'Signed in · Modules pending';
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

const steps=['Franchise information','Ownership & agreement','Programs & pricing','Sessions & capacity','Financial configuration','Teachers & staff','Application accounts','Facebook & advertising','Curriculum & calendar','Review & activate'];
function icons(){window.lucide?.createIcons({attrs:{width:16,height:16}})}
function navButton(label,ico){return '<button class="nav" data-page="'+label+'">'+icon(ico)+label+'</button>'}
nav.innerHTML=navButton('Dashboard','layout-dashboard')+['Operations','Management','System'].map(g=>'<div class="group">'+g+'</div>'+modules.filter(m=>m.group===g).map(m=>navButton(m.name,m.icon)).join('')).join('');
function tile(m){return '<div class="tile"><div class="tilehead"><div class="tileicon">'+icon(m.icon)+'</div><span class="tiletitle">'+m.name+'</span></div><div class="tileactions">'+(m.add?'<button class="link" data-op="'+m.add+'" data-module="'+m.name+'">'+icon('plus')+m.add+'</button>':'')+'<button class="link" data-page="'+m.name+'">'+(m.add?'Manage':'Open')+icon('chevron-right')+'</button></div></div>'}
function setPage(name){crumb.textContent=name;root.querySelectorAll('.nav').forEach(b=>{b.classList.toggle('active',b.dataset.page===name);if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});root.querySelector('aside').classList.remove('open')}
function dashboard(){setPage('Dashboard');content.innerHTML='<div class="dashboard-heading"><h1>Administration</h1></div><div class="dashboard-grid">'+modules.map(tile).join('')+'</div>';icons()}
function modulePage(name){const m=modules.find(x=>x.name===name);if(!m)return;setPage(name);content.innerHTML='<button class="back" data-page="Dashboard">← Dashboard</button><div class="heading"><div><h1>'+m.name+'</h1><p class="sub">'+m.desc+'</p></div>'+(m.add?'<button class="primary" data-op="'+m.add+'" data-module="'+m.name+'">'+icon('plus')+m.add+'</button>':'')+'</div><div class="panel"><h2>Available operations</h2>'+m.ops.map(op=>'<button class="op" data-op="'+op+'" data-module="'+m.name+'">'+op+icon('chevron-right')+'</button>').join('')+'</div><div class="note">API integration pending. No live records are loaded.</div>';icons()}
function operation(op,m){setPage(m);crumb.textContent=op;content.innerHTML='<button class="back" data-page="'+m+'">← '+m+'</button><div class="heading"><div><h1>'+op+'</h1><p class="sub">'+(op==='Add Franchise'?'Complete branch setup':'Management operation')+'</p></div></div>'+(op==='Add Franchise'?'<div class="panel"><h2>Franchise setup</h2>'+steps.map((x,i)=>'<div class="step"><span class="stepnum">'+(i+1)+'</span><span>'+x+'</span></div>').join('')+'</div>':'')+'<div class="note">This operation is not connected yet. No records can be created or changed until its API is implemented.</div>';icons()}
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.action==='signout'){showLogin();return;}if(!ensureSession())return;if(b.classList.contains('mobilemenu')){root.querySelector('aside').classList.toggle('open');return;}if(b.dataset.op)operation(b.dataset.op,b.dataset.module);else if(b.dataset.page==='Dashboard')dashboard();else if(b.dataset.page)modulePage(b.dataset.page)});
showLogin();
})();
