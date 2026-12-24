
const __cssVarCache = new Map();
function cssColor(name){let v=__cssVarCache.get(name);if(v===undefined){v=getComputedStyle(document.documentElement).getPropertyValue(name).trim();__cssVarCache.set(name,v)}return v}
{const m=document.querySelector('meta[name="theme-color"]')||document.head.appendChild(Object.assign(document.createElement('meta'),{name:'theme-color'}));m.content=cssColor('--background')}

const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const state={user:null,period:'all',dashboardPromise:null,statsPromise:null,statsPromisePeriod:null,statsLoadedPeriod:null,workoutsPromise:null,workoutsLoaded:false,settingsLoaded:false,daily:[],heatDaily:[],workouts:[],allWorkouts:null,heatWorkouts:[],selectedDate:null,view:'dashboard',settingsCategory:null,activeWorkout:null,workoutMetricKey:'steps',authMode:'login',invite:null,hm:'steps',woPeriod:'year',woSports:[],woSystems:[],woDay:null,woListLimit:50,woFiltersOpen:false,woSportMenuOpen:false,woSportQuery:'',woPeriodMenuOpen:false,woHeatScrollRight:true,xiaomi:null,xiaomiPoll:null,importOpen:null,dayHr:[],dayHrDate:null,imports:[],importsHidden:(()=>{try{return localStorage.getItem('ogd_imports_dismissed')==='1'}catch{return false}})(),importsPoll:null,importWatched:new Set(),recovery:null,recDayCache:{},recDayPending:new Set(),recDate:null,recMuscleFilter:'all',recSelectedMuscle:null,recAcwrMode:'acwr'};
const userTz=()=>state.user?.timezone||'Europe/Moscow';
const colors={blue:cssColor('--pink'),green:cssColor('--cyan'),amber:cssColor('--amber'),purple:cssColor('--purple'),red:cssColor('--red'),cyan:cssColor('--cyan'),muted:cssColor('--muted'),border:cssColor('--border')};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('ru-RU');
const isoDate=ts=>{const parts=new Intl.DateTimeFormat('en',{timeZone:userTz(),year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ts*1000));const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`};
const dateFmt=ts=>new Intl.DateTimeFormat('ru-RU',{timeZone:userTz(),day:'2-digit',month:'short',year:'numeric'}).format(new Date(ts*1000));
const timeFmt=ts=>new Intl.DateTimeFormat('ru-RU',{timeZone:userTz(),hour:'2-digit',minute:'2-digit'}).format(new Date(ts*1000));
const timeSecFmt=ts=>new Intl.DateTimeFormat('ru-RU',{timeZone:userTz(),hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(ts*1000));
function capFirst(s){
  const str=String(s||'').trim();
  return str.replace(/\p{L}/u,ch=>ch.toUpperCase());
}
function shortDur(sec){const s=Math.max(0,Math.round(Number(sec)||0));if(s<60)return `${s} с`;const m=Math.floor(s/60),r=s%60;if(m<60)return r?`${m} м ${String(r).padStart(2,'0')} с`:`${m} мин`;const h=Math.floor(m/60),mm=m%60;return `${h} ч ${String(mm).padStart(2,'0')} м`}
const duration=s=>`${Math.floor((s||0)/3600)} ч ${String(Math.floor(((s||0)%3600)/60)).padStart(2,'0')} мин`;
async function api(url,options={}){const r=await fetch(url,{credentials:'same-origin',...options});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.detail||data.error||`Ошибка ${r.status}`);return data}
function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2800)}
function notice(text,error=false){const el=$('#notice');el.textContent=text;el.hidden=!text;el.classList.toggle('error',error);if(text)setTimeout(()=>el.hidden=true,6000)}
function inviteFromUrl(){const match=location.pathname.match(/^\/join\/([A-Za-z0-9]+)\/?$/);return match?match[1].toUpperCase():(new URLSearchParams(location.search).get('invite')||'').toUpperCase()||null}
async function validateInvite(code){try{const result=await api(`/api/invites/${encodeURIComponent(code)}`);if(!result.valid){$('#authForm').hidden=true;$('#authError').textContent='Ссылка-приглашение недействительна, уже использована или истекла';return false}return true}catch(error){$('#authForm').hidden=true;$('#authError').textContent=error.message;return false}}
function openAuth(mode='login'){state.authMode=mode;const register=mode==='register';$('#auth').hidden=false;$('#app').hidden=true;$('#confirmField').hidden=!register;$('#authForm [name=confirm]').disabled=!register;$('#authForm [name=confirm]').required=register;$('#authSubmit').textContent=register?'Создать аккаунт':'Войти';$('#authForm [name=password]').setAttribute('autocomplete',register?'new-password':'current-password');$('#authSwitch').hidden=!register;$('#authForm').hidden=false;$('#authError').textContent=''}
const SWYRE_LOADER_MARKUP = '<div class="view-loader" role="status"><svg class="swyre-loader" viewBox="-6 -6 112 112" aria-hidden="true"><g fill="none" stroke="#f74f9e" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 52L29 29C47 11 57 43 76 16"/><path d="M10 72L32 50C51 31 60 67 81 37L88 27"/><path d="M25 83L38 70C55 53 66 88 85 60L95 45"/></g></svg><span>Загрузка…</span></div>';
function skeletonMarkup(view){
  const line=(w,h=12,extra='')=>`<span class="skel" style="display:block;width:${w};height:${h}px;${extra}"></span>`;
  const bar=(w='100%',h=10)=>line(w,h);
  const panel=(inner,cls='',style='')=>`<div class="panel ${cls}"${style?` style="${style}"`:''}>${inner}</div>`;
  const head=(w=300)=>`<div class="skel-head">${line(w,24)}${line(210,12)}</div>`;
  const listRow=(widths=['60%','34%'])=>`<div class="skel-row" style="min-height:44px"><span class="skel" style="width:36px;height:36px;border-radius:50%;flex:none"></span><div class="skel-body-lines">${line(widths[0],12)}${line(widths[1],10)}</div>${line(42,12,'flex:none')}</div>`;
  const smallStat=()=>`<div style="display:grid;gap:8px;min-width:0">${line('58%',10)}${line('78%',24)}${line('100%',8)}</div>`;
  const chartPanel=(h=220,cls='',style='')=>panel(`${line('36%',18)}${line('58%',11)}${line('100%',h,'margin-top:12px')}${line('100%',11,'margin-top:8px')}`,cls,style||`min-height:${h+118}px`);

  if(view==='dashboard'){
    const statSkel=()=>panel(`<div class="skel-row" style="justify-content:space-between">${line('52%',10)}${line('28%',10)}</div>${line('46%',26,'margin-top:4px')}<div class="skel-row" style="margin-top:auto;justify-content:space-between;align-items:flex-end">${line('40%',10)}${line(70,24)}</div>${line('100%',5)}`,'bento-stat','min-height:230px');
    const barSkel=(label='45%',val='12%')=>`<div style="display:grid;gap:5px"><div class="skel-row" style="justify-content:space-between">${line(label,10)}${line(val,10)}</div>${line('100%',5)}</div>`;
    const coachNext=()=>`<div class="skel-row"><span class="skel" style="width:32px;height:32px;border-radius:9px;flex:none"></span><div class="skel-body-lines">${line('58%',12)}${line('42%',10)}</div></div>`;
    const weekBars=()=>`<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;align-items:end;height:44px">${Array.from({length:7},(_,i)=>`<span class="skel" style="height:${[52,68,44,74,58,80,64][i]}%;border-radius:3px 3px 1px 1px"></span>`).join('')}</div>`;
    const workBlock=()=>`<div class="bento-wo-block">${`<div class="skel-row"><span class="skel" style="width:42px;height:42px;border-radius:12px;flex:none"></span><div class="skel-body-lines">${line('46%',12)}${line('32%',10)}</div>${line(52,11,'flex:none')}</div>`}<div class="skel-grid cols-3">${line('70%',10)}${line('70%',10)}${line('70%',10)}${line('70%',10)}${line('70%',10)}${line('70%',10)}</div><div style="display:flex;gap:8px">${line(54,18)}${line(74,18)}</div></div>`;
    return `<div class="toolbar daily-toolbar"><div style="display:grid;gap:8px">${line(250,24)}${line(210,12)}</div><div style="display:flex;gap:8px">${line(42,36)}${line(142,36)}${line(42,36)}</div></div><div class="bento-grid">
      ${panel(`<span class="skel" style="width:108px;height:108px;border-radius:50%"></span><div class="skel-body-lines"><div class="skel-row" style="justify-content:space-between">${line('108px',10)}${line(74,22)}</div>${line('58%',20)}${line('92%',10)}${line('74%',10)}<div style="display:grid;gap:8px;margin-top:2px">${barSkel('44%','12%')}${barSkel('52%','12%')}${barSkel('48%','12%')}</div></div>`,'bento-readiness','min-height:230px')}
      ${statSkel()+statSkel()+statSkel()+statSkel()}
      ${panel(`<div class="skel-head-row"><div class="skel-body-lines">${line('28%',18)}${line('62%',11)}</div>${line(120,24,'flex:none')}</div><div style="display:flex;gap:22px;margin-top:2px">${Array.from({length:3},()=>`<div style="display:grid;gap:6px">${line(58,10)}${line(74,20)}</div>`).join('')}</div>${line('100%',220,'margin-top:8px')}<div class="skel-row" style="justify-content:space-between">${line(54,20)}${line('34%',11)}</div>${line('100%',8,'margin-top:2px')}${line('66%',10)}`,'bento-hr','min-height:430px')}
      ${panel(`<div class="skel-head-row"><div class="skel-body-lines">${line('22%',18)}${line('62%',11)}</div>${line(92,24,'flex:none')}</div><div class="skel-row" style="justify-content:space-between;align-items:flex-end">${line(118,34)}${line(74,20)}</div>${line('100%',12)}<div style="display:grid;gap:7px">${Array.from({length:3},()=>`<div class="skel-row">${line(8,8,'border-radius:2px')}${line('36%',10)}${line(40,10,'margin-left:auto')}${line(26,10)}</div>`).join('')}</div><div class="skel-grid cols-2" style="gap:10px 16px;margin-top:2px">${Array.from({length:4},()=>`<div style="display:grid;gap:5px">${line('42%',10)}${line('58%',12)}</div>`).join('')}</div>${weekBars()}${line('100%',9,'margin-top:4px')}`,'bento-sleep','min-height:430px')}
      ${panel(`<div class="bento-coach-main"><div style="display:grid;gap:10px">${line('16%',10,'margin-top:4px')}${line('46%',22)}${line('88%',12)}${line('70%',12)}<div style="display:flex;gap:8px;margin-top:4px">${line(92,24)}${line(92,24)}${line(74,24)}</div></div></div><div class="bento-coach-side" style="display:grid;gap:12px;align-content:center">${line('26%',10)}${coachNext()}${coachNext()}${line('42%',11)}</div>`,'bento-coach','min-height:220px')}
      ${panel(`<div class="skel-head-row"><div class="skel-body-lines">${line('30%',18)}${line('54%',11)}</div><div style="display:flex;gap:10px">${line(48,10)}${line(58,10)}${line(52,10)}${line(58,10)}</div></div>${line('100%',205,'margin-top:10px')}<div class="grid-2" style="grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px">${smallStat()}${smallStat()}${smallStat()}</div>`,'bento-week','min-height:390px')}
      ${panel(`<div class="skel-head-row"><div class="skel-body-lines">${line('30%',18)}${line('54%',11)}</div>${line(78,24,'flex:none')}</div><div style="display:grid;gap:12px">${Array.from({length:4},()=>`<div style="display:grid;gap:6px"><div class="skel-row" style="justify-content:space-between">${line('34%',11)}${line('32%',10)}</div>${line('100%',6)}</div>`).join('')}</div><div style="display:grid;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid var(--border)"><div class="skel-row" style="justify-content:space-between">${line('30%',10)}${line(40,10)}</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">${Array.from({length:7},()=>line('100%',8,'border-radius:99px')).join('')}</div></div>${line('100%',42)}`,'bento-goals','min-height:390px')}
      ${panel(`<div class="skel-head-row"><div class="skel-body-lines">${line('28%',18)}${line('50%',11)}</div>${line(86,24,'flex:none')}</div><div style="display:grid;gap:10px;margin-top:8px">${Array.from({length:6},()=>`<div class="skel-row">${line('26%',11)}${line('18%',11)}${line('18%',11)}${line('18%',11)}${line('12%',11)}${line(72,22)}${line(78,20)}</div>`).join('')}</div>`,'bento-progression','min-height:330px')}
      ${panel(`<div class="skel-head-row"><div class="skel-body-lines">${line('24%',18)}${line('46%',11)}</div><div style="display:flex;gap:6px">${line(64,20)}${line(76,20)}</div></div><div class="bento-wo-grid">${workBlock()}${workBlock()}</div><div class="bento-wo-summary">${line('58%',11)}${line(80,11)}</div>`,'bento-workouts','min-height:330px')}
    </div>`;
  }
  if(view==='recovery') return `<div class="toolbar"><div style="display:grid;gap:8px">${line(360,24)}${line(260,12)}</div><div style="display:flex;gap:10px">${line(120,30)}${line(42,36)}${line(150,36)}${line(42,36)}</div></div><div class="rec-top-grid">${panel(`${line('42%',12)}${line('58%',24,'margin-top:12px')}${line('46%',44,'margin-top:20px')}<div style="display:grid;gap:10px;margin-top:12px">${line('100%',10)}${line('100%',10)}${line('100%',10)}</div>`,'rec-readiness-card','min-height:280px')}<div class="rec-kpi-grid">${Array.from({length:4},()=>`<div class="rec-kpi-tile" style="min-height:133px">${line('62%',11)}${line('48%',24,'margin-top:10px')}${line('100%',8,'margin-top:8px')}${line('78%',11,'margin-top:6px')}</div>`).join('')}</div>${panel(`${line('38%',10)}${line('55%',24)}<div style="display:grid;gap:10px;margin-top:8px">${Array.from({length:2},()=>`<div style="border-left:3px solid var(--border);padding:6px 0 6px 10px;display:grid;gap:6px">${line('58%',12)}${line('96%',10)}${line('82%',10)}</div>`).join('')}</div>`,'rec-hints-card','min-height:280px')}</div>${panel(`${line('26%',18)}${line('48%',11)}<div class="rec-muscle-layout" style="margin-top:14px"><span class="skel" style="display:block;width:100%;height:320px;border-radius:10px"></span><div class="skel-body-lines">${line('32%',12)}${listRow(['62%','38%'])}${listRow(['54%','32%'])}${line('100%',96,'margin-top:8px')}</div></div>`,'rec-muscle-panel','min-height:500px')}<div class="grid-2 rec-charts-grid">${chartPanel(215,'rec-chart-card','min-height:370px')}${chartPanel(215,'rec-chart-card','min-height:370px')}${chartPanel(215,'rec-chart-card','min-height:370px')}${chartPanel(215,'rec-chart-card','min-height:370px')}</div>`;

  if(view==='statistics') return `<div class="toolbar"><div style="display:grid;gap:8px">${line(220,24)}${line(180,12)}</div><div class="pills">${line(36,22)}${line(52,22)}${line(52,22)}${line(48,22)}${line(76,22)}</div></div><div class="kpis">${Array.from({length:5},()=>`<div class="kpi" style="min-height:112px">${line('58%',10)}${line('68%',24,'margin-top:8px')}${line('82%',10,'margin-top:8px')}</div>`).join('')}</div>${chartPanel(280,'','min-height:392px')}<div class="grid-2">${panel(`${line('34%',18)}${line('56%',11)}${line('100%',150,'margin-top:12px')}`,'','min-height:270px')}${panel(`${line('34%',18)}${line('56%',11)}${line('100%',126,'margin-top:12px')}`,'','min-height:270px')}</div><div class="grid-2">${panel(`${line('32%',18)}${line('54%',11)}<div style="display:grid;gap:12px;margin-top:12px">${Array.from({length:6},()=>`<div class="skel-row">${line('38%',12)}<span class="skel" style="display:block;flex:1;height:9px"></span>${line(46,12)}</div>`).join('')}</div>`,'','min-height:314px')}${panel(`${line('34%',18)}${line('56%',11)}${line('100%',150,'margin-top:12px')}`,'','min-height:314px')}</div>${panel(`${line('30%',18)}${line('52%',11)}${line('100%',150,'margin-top:12px')}`,'','min-height:314px')}<div class="grid-2">${chartPanel(180,'','min-height:314px')}${chartPanel(180,'','min-height:314px')}</div><div class="grid-2">${chartPanel(180,'','min-height:314px')}${chartPanel(180,'','min-height:314px')}</div><div class="grid-2">${chartPanel(180,'','min-height:314px')}${chartPanel(180,'','min-height:314px')}</div>${panel(`${line('26%',18)}<div class="rec-grid" style="margin-top:10px">${Array.from({length:4},()=>`<div class="rec" style="min-height:74px">${line('55%',10)}${line('45%',16,'margin-top:8px')}</div>`).join('')}</div>`,'','min-height:200px')}`;

  if(view==='workouts') return `<div class="toolbar"><div style="display:grid;gap:8px">${line(280,24)}${line(340,12)}</div>${line(108,38)}</div>${panel(`<div class="skel-row">${line('100%',40)}${line(88,34)}</div>`,'filter-panel','min-height:104px')}${panel(`${line('28%',18)}${line('46%',11)}${line('100%',132,'margin-top:12px')}`,'','min-height:248px')}${panel(`${line('22%',18)}${line('44%',11)}<div style="margin-top:10px">${Array.from({length:6},(_,i)=>`<div class="workout-row" style="cursor:default;border-top:${i?1:0}px solid var(--border)"><span class="skel" style="width:38px;height:38px;border-radius:10px"></span><div class="skel-body-lines">${line('46%',12)}${line('62%',10)}</div><div class="skel-body-lines">${line('60%',10)}${line('52%',12)}</div><div class="skel-body-lines">${line('60%',10)}${line('52%',12)}</div><span class="skel" style="width:86px;height:34px;border-radius:7px"></span></div>`).join('')}</div>`,'','min-height:520px')}`;

  if(view==='workout') return `<div class="wo-page"><div class="wo-top-nav">${line(178,36)}</div><div class="panel wo-hero"><div class="wo-hero-top"><div class="wo-hero-main"><span class="skel" style="width:48px;height:48px;border-radius:13px;flex:none"></span><div class="skel-body-lines">${line('26%',10)}${line('52%',28)}${line('68%',12)}</div></div></div></div><div class="wo-kpis">${Array.from({length:4},()=>`<div class="wo-kpi" style="min-height:112px">${line('48%',10)}${line('68%',24,'margin-top:10px')}${line('80%',10,'margin-top:8px')}</div>`).join('')}</div>${chartPanel(230,'','min-height:380px')}</div>`;

  if(view==='compare') return `<div class="toolbar"><div style="display:grid;gap:8px">${line(210,24)}${line(320,12)}</div></div><div class="consent panel" style="min-height:108px"><div class="skel-body-lines">${line('34%',14)}${line('88%',11)}${line('68%',11)}</div>${line(38,22,'flex:none;border-radius:99px')}</div><div class="compare-grid">${Array.from({length:3},()=>`<div class="compare-card" style="min-height:230px">${line('42%',16)}<div style="display:grid;gap:12px;margin-top:14px">${Array.from({length:5},()=>`<div class="skel-row">${line('48%',10)}${line(48,11,'margin-left:auto')}</div>`).join('')}</div></div>`).join('')}</div>`;

  if(view==='settings') return `<div class="wo-page settings-page"><div class="panel wo-hero"><div class="wo-hero-top"><div class="wo-hero-main"><span class="skel" style="width:48px;height:48px;border-radius:13px;flex:none"></span><div class="skel-body-lines">${line('24%',10)}${line('42%',28)}${line('56%',12)}</div></div></div></div><div class="settings-hub">${Array.from({length:6},()=>`<div class="settings-category" style="cursor:default"><span class="skel" style="width:40px;height:40px;border-radius:10px"></span><span class="skel-body-lines">${line('38%',14)}${line('72%',11)}</span><span class="skel" style="width:18px;height:18px;border-radius:50%"></span></div>`).join('')}</div></div>`;

  return `${head()}`;
}
function ensureViewSkeleton(view){
  const el=$(`#view-${view}`);if(!el)return null;
  let sk=el.querySelector(':scope > .view-skeleton');
  if(!sk){sk=document.createElement('div');sk.className='view-skeleton';sk.innerHTML=SWYRE_LOADER_MARKUP+skeletonMarkup(view);el.prepend(sk)}
  return el;
}
function setViewLoading(view,on){
  const el=$(`#view-${view}`);if(!el)return;
  if(on)ensureViewSkeleton(view);
  el.classList.toggle('is-loading',!!on);
  el.setAttribute('aria-busy',on?'true':'false');
  if(!on&&state.view===view)redrawActiveView();
}
async function boot(){const invite=inviteFromUrl();if(invite){state.invite=invite;openAuth('register');await validateInvite(invite);return}state.invite=null;try{state.user=await api('/api/me')}catch{openAuth('login');return}$('#auth').hidden=true;$('#userName').textContent=state.user.username;$('#avatar').textContent=state.user.username.slice(0,1).toUpperCase();$('#moreSheetUser').textContent=state.user.username;$('#adminPanel').hidden=!state.user.is_admin;$('#settingsAccessCategory').hidden=!state.user.is_admin;$('#shareToggle').checked=state.user.share_comparison;$('#mergeWindow').value=state.user.merge_window_minutes??60;$('#timezoneSelect').value=state.user.timezone||'Europe/Moscow';fillGoals(state.user.goals);fillPhysiology(state.user.physiology);const syncPromise=syncRoute(false);$('#app').hidden=false;await Promise.allSettled([syncPromise,loadDashboard()])}
async function loginForm(e){e.preventDefault();const form=new FormData(e.currentTarget),payload={username:form.get('username'),password:form.get('password')};if(state.authMode==='register'){const confirm=form.get('confirm');if(payload.password!==confirm){$('#authError').textContent='Пароли не совпадают';return}payload.confirm=confirm;payload.invite=state.invite}try{await api(state.authMode==='register'?'/api/register':'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(state.authMode==='register'){location.replace('/');return}await boot()}catch(err){$('#authError').textContent=err.message}}
async function loadDashboard(){
  if(state.dashboardPromise)return state.dashboardPromise;
  state.dashboardPromise=(async()=>{
    state.dayHrDate=null;
    try{
      state.recDayCache={};state.recDayPending.clear();
      const guess=state.view==='dashboard'?(state.selectedDate||state.user?.last_date||null):null;
      const recPromise=guess?loadDayRecovery(guess):Promise.resolve();
      const[data,wo,rec]=await Promise.all([api('/api/dashboard?period=month'),state.workoutsLoaded?Promise.resolve(null):api('/api/workouts?period=month'),recPromise]);
      state.heatDaily=data.daily||[];
      if(wo&&!state.workoutsLoaded){state.workouts=wo.workouts||[];state.heatWorkouts=state.workouts}
      if(!(state.view==='statistics'&&state.statsPromise))state.statsLoadedPeriod=null;
      const first=state.heatDaily[0]?.date,last=state.heatDaily.at(-1)?.date;
      if(state.view==='dashboard'){
        const rows=state.heatDaily;
        const available=rows.map(r=>r.date).filter(Boolean).sort();
        if(!state.selectedDate||!available.includes(state.selectedDate))state.selectedDate=available.at(-1)||isoDate(Math.floor(Date.now()/1000));
        const date=state.selectedDate;
        if(date&&available.includes(date))await loadDayRecovery(date);
        renderDailyDashboard();
      }
      if(state.view==='statistics'&&!state.statsPromise)loadStatistics(true);
    }catch(err){notice(err.message||'Не удалось загрузить данные',true)}
    finally{state.dashboardPromise=null;setViewLoading('dashboard',false)}
  })();
  return state.dashboardPromise;
}
async function loadStatistics(force=false){
  const period=state.period||'all';
  if(!force&&state.statsLoadedPeriod===period&&state.daily.length){
    if(!state.workoutsLoaded)await loadWorkouts();
    if(state.view==='statistics')renderAnalytics();
    return;
  }
  if(state.statsPromise&&state.statsPromisePeriod===period)return state.statsPromise;
  state.statsPromisePeriod=period;
  state.statsPromise=(async()=>{
    try{
      const needHeat=!['all','year'].includes(period);
      const woPromise=state.workoutsLoaded?Promise.resolve():loadWorkouts();
      const[data,heat]=await Promise.all([api(`/api/dashboard?period=${period}`),needHeat?api('/api/dashboard?period=year'):Promise.resolve(null),woPromise]);
      state.daily=data.daily||[];
      if(period==='all'||period==='year')state.heatDaily=state.daily;
      else if(heat)state.heatDaily=heat.daily||state.heatDaily;
      state.statsLoadedPeriod=period;
      const first=state.daily[0]?.date,last=state.daily.at(-1)?.date;
      $('#rangeCaption').textContent=first&&last?`${first} — ${last} · данные по Москве`:'Загрузите архив данных, чтобы увидеть аналитику';
      if(state.view==='statistics')renderAnalytics();
    }catch(err){notice(err.message||'Не удалось загрузить статистику',true)}
    finally{state.statsPromise=null;state.statsPromisePeriod=null;setViewLoading('statistics',false)}
  })();
  return state.statsPromise;
}

function palette(){
  return {c1:colors.blue,c2:colors.green,c3:colors.amber,c4:colors.purple,c5:colors.red,c6:cssColor('--lime'),border:colors.border,muted:colors.muted,fg:cssColor('--foreground')};
}

function renderKpis(rows,wos){
  const stepRows=rows.filter(r=>r.steps>0);
  const avgSteps=stepRows.length?Math.round(stepRows.reduce((s,r)=>s+r.steps,0)/stepRows.length):0;
  const goalPct=stepRows.length?Math.round(100*stepRows.filter(r=>r.steps>=10000).length/stepRows.length):0;
  const sleepRows=rows.filter(r=>r.sleep_min>0&&r.sleep_min<=960);
  const avgSleep=sleepRows.length?sleepRows.reduce((s,r)=>s+r.sleep_min,0)/sleepRows.length:0;
  const rhrRows=rows.filter(r=>r.rhr>0);
  const avgRhr=rhrRows.length?Math.round(rhrRows.reduce((s,r)=>s+r.rhr,0)/rhrRows.length):null;
  const woHours=wos.reduce((s,w)=>s+(w.duration_s||0),0)/3600;
  let weightRows=rows.filter(r=>r.weight!=null);
  if(!weightRows.length)weightRows=state.heatDaily.filter(r=>r.weight!=null);
  const latest=weightRows.at(-1),first=weightRows[0];
  const delta=latest&&first&&weightRows.length>1?latest.weight-first.weight:null;
  const items=[
    {label:'Шагов в день (ср.)',val:avgSteps?fmt(avgSteps):'—',note:`Цель выполнена: ${goalPct}% дн.`},
    {label:'Сон (ср.)',val:avgSleep?fmtMin(avgSleep):'—',note:`${sleepRows.length} ночей`},
    {label:'Пульс покоя (RHR)',val:avgRhr?`${avgRhr} уд/мин`:'—',note:`${rhrRows.length} дней замеров`},
    {label:'Тренировки',val:fmt(wos.length),note:`${woHours.toFixed(1)} ч`},
    {label:'Последний вес',val:latest?`${latest.weight.toFixed(1)} кг`:'—',note:latest?`${latest.date}${delta!=null?` (${delta>0?'+':''}${delta.toFixed(1)} кг)`:''}`:'нет измерений'},
  ];
  $('#kpis').innerHTML=items.map(k=>`<div class="kpi"><span class="kpi-label">${k.label}</span><b class="kpi-val">${k.val}</b><span class="kpi-note">${k.note}</span></div>`).join('');
}

function setupCanvas(id,customW){
  const canvas=$(`#${id}`);
  if(!canvas)return null;
  clearChartInteraction(canvas);
  const dpr=Math.min(devicePixelRatio||1,2);
  const w=customW||canvas.parentElement.clientWidth||640;
  const h=canvas.clientHeight||190;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  if(customW)canvas.style.width=w+'px';
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return{canvas,ctx,w,h};
}

function drawGrid(ctx,pad,w,h,maxY,minY,pal,fmtY){
  const plotH=h-pad.t-pad.b;
  ctx.strokeStyle=pal.border;ctx.fillStyle=pal.muted;ctx.font='10.5px ui-monospace,monospace';ctx.textAlign='right';ctx.textBaseline='middle';
  for(let i=0;i<=4;i++){
    const val=minY+(maxY-minY)*i/4,y=pad.t+plotH*(1-i/4);
    ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.lineWidth=1;ctx.stroke();
    ctx.fillText(fmtY(val),pad.l-6,y);
  }
}

function drawXLabels(ctx,pad,w,h,labels,pal){
  if(!labels.length)return;
  const plotW=w-pad.l-pad.r;
  ctx.fillStyle=pal.muted;ctx.font='10.5px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='top';
  const count=Math.max(1,Math.min(labels.length,Math.min(6,Math.floor(plotW/72))));
  for(let i=0;i<count;i++){
    const idx=count===1?0:Math.round(i*(labels.length-1)/(count-1));
    const x=pad.l+(labels.length===1?plotW/2:(idx/(labels.length-1))*plotW);
    ctx.fillText(labels[idx],x,h-pad.b+6);
  }
}

function drawEmpty(ctx,w,h,pal,msg='Нет данных за период'){
  ctx.fillStyle=pal.muted;ctx.font='12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(msg,w/2,h/2);
}

function fmtDate(iso){if(!iso)return'—';const[y,m,d]=iso.split('-');return`${d}.${m}.${y.slice(2)}`}
function fmtMin(m){if(m==null)return'—';const h=Math.floor(m/60),mm=Math.round(m%60);return`${h}ч ${String(mm).padStart(2,'0')}м`}
function fmtClock(v){if(v==null)return'—';const h=Math.floor(v)%24,m=Math.round((v-Math.floor(v))*60)%60;return`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`}
function shiftIso(iso,days){const d=new Date(`${iso}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
function dayRange(iso,days,offset=0){const end=shiftIso(iso,offset),start=shiftIso(end,-days+1);return Array.from({length:days},(_,i)=>shiftIso(start,i))}
function dailyClockMean(rows,key){const vals=rows.map(r=>r[key]).filter(v=>v!=null&&Number.isFinite(Number(v))).map(v=>Number(v)<12?Number(v)+24:Number(v));return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null}
function dailyDisplay(value,key){if(value==null)return'—';if(key==='sleep_min')return fmtMin(value);if(key==='rhr'||key==='sleep_hr')return`${Math.round(value)} уд/мин`;if(key==='sleep_bedtime'||key==='sleep_waketime')return fmtClock(value);if(key==='intensity')return`${Math.round(value)} мин`;if(key==='calories')return`${fmt(Math.round(value))} ккал`;return fmt(Math.round(value))}
const DAILY_TRENDS=[
  {key:'steps',label:'Шаги',color:cssColor('--lime'),unit:'шагов'},
  {key:'calories',label:'Активные калории',color:cssColor('--b-calories'),unit:'ккал'},
  {key:'intensity',label:'Активность',color:cssColor('--b-intensity'),unit:'мин'},
  {key:'rhr',label:'Пульс покоя',color:cssColor('--b-hr'),unit:'уд/мин',lower:true},
  {key:'sleep_min',label:'Основной сон',color:cssColor('--b-sleep'),unit:'мин'},
  {key:'sleep_bedtime',label:'Время отхода ко сну',color:cssColor('--b-sleep'),unit:'мин',clock:true,lower:true},
  {key:'sleep_waketime',label:'Время пробуждения',color:cssColor('--purple'),unit:'мин',clock:true},
];
function renderDailySnapshot(day,workouts){
  const goals=state.user?.goals||{};
  const goalProgress=(value,goal,label,color)=>{
    if(!goal||goal<=0||value==null)return{bar:'',note:null};
    const pct=Math.max(0,Math.round(value/goal*100));
    return{bar:`<div class="daily-goal"><i style="width:${Math.min(100,pct)}%;background:${color}"></i></div>`,note:`${pct}% от цели ${label}`};
  };
  const sleep=day?.sleep_min,deep=day?.sleep_deep,rem=day?.sleep_rem;
  const steps=goalProgress(day?.steps,goals.steps,`${fmt(goals.steps)} шагов`,'var(--pink)');
  const calories=goalProgress(day?.calories,goals.calories,`${fmt(goals.calories)} ккал`,'var(--amber)');
  const intensity=goalProgress(day?.intensity,goals.intensity_minutes,`${goals.intensity_minutes} мин`,'var(--cyan)');
  const sleepGoal=goalProgress(sleep,goals.sleep_minutes,fmtMin(goals.sleep_minutes),'var(--purple)');
  const cards=[
    ['Шаги',day?.steps==null?'—':fmt(day.steps),steps.note||(day?.steps!=null?'за день':'Нет данных'),steps.bar],
    ['Активные калории',dailyDisplay(day?.calories,'calories'),calories.note||(day?.calories!=null?'за день':'Нет данных'),calories.bar],
    ['Минуты активности',dailyDisplay(day?.intensity,'intensity'),intensity.note||(day?.intensity!=null?'по минутным отметкам Mi Fitness':'Нет данных'),intensity.bar],
    ['Пульс покоя',dailyDisplay(day?.rhr,'rhr'),day?.rhr!=null?'среднее за день':'Нет данных',''],
    ['Сон',dailyDisplay(sleep,'sleep_min'),sleep!=null?`${sleepGoal.note?`${sleepGoal.note} · `:''}Глубокий ${fmtMin(deep||0)} · REM ${fmtMin(rem||0)}`:'Нет данных',sleepGoal.bar],
    ['Тренировки',workouts.length?`${workouts.length}`:'0',workouts.length?`${fmtMin(workouts.reduce((s,w)=>s+(w.duration_s||0),0)/60)} суммарно`:'В этот день занятий нет',''],
  ];
  $('#dailySnapshot').innerHTML=cards.map(([label,value,note,bar])=>`<article class="daily-stat"><span>${label}</span><b>${value}</b>${bar}<small>${note}</small></article>`).join('');
}
function renderDailyTrendCard(meta,dates,rows){
  const values=dates.map(date=>{const row=rows.get(date);return row&&row[meta.key]!=null?Number(row[meta.key]):null});
  const previous=values.slice(0,7),recent=values.slice(7),oldAvg=meta.clock?dailyClockMean(previous.map(v=>v==null?{}:{[meta.key]:v}),meta.key):meanValue(previous),newAvg=meta.clock?dailyClockMean(recent.map(v=>v==null?{}:{[meta.key]:v}),meta.key):meanValue(recent);
  if(oldAvg==null&&newAvg==null)return'';
  const delta=oldAvg==null||newAvg==null?null:newAvg-oldAvg;
  const absDelta=delta==null?null:Math.abs(Math.round(delta*(meta.clock?60:1)));
  const change=delta==null?'Недостаточно данных':delta===0?'без изменений':meta.clock?`${delta<0?'раньше':'позже'} на ${absDelta} мин`:`${delta>0?'+':'−'}${dailyDisplay(Math.abs(delta),meta.key)}`;
  const max=Math.max(1,...values.filter(v=>v!=null));
  const bars=values.map((v,i)=>`<i title="${fmtDate(dates[i])}: ${dailyDisplay(v,meta.key)}" class="${i<7?'previous':'current'}" style="--bar:${v==null?2:Math.max(3,Math.round(v/max*100))}%;--bar-color:${meta.color}"></i>`).join('');
  return `<article class="daily-trend"><div class="daily-trend-head"><b>${meta.label}</b><span>${change}</span></div><div class="daily-trend-values"><span>${dailyDisplay(oldAvg,meta.key)}</span><span>${dailyDisplay(newAvg,meta.key)}</span></div><div class="daily-trend-bars">${bars}</div><div class="daily-trend-labels"><span>Предыдущие 7 дней</span><span>Выбранные 7 дней</span></div></article>`;
}
function meanValue(values){const valid=values.filter(v=>v!=null&&Number.isFinite(v));return valid.length?valid.reduce((a,b)=>a+b,0)/valid.length:null}

/* ---------- Бенто сводки дня ---------- */
const BENTO_ZONE_NAMES=['Разминка','Жиросжиг.','Аэробная','Анаэробная','Максимум'];
const BENTO_ZONE_COLORS=[cssColor('--lime'),cssColor('--cyan'),cssColor('--amber'),cssColor('--red'),cssColor('--purple')];
const HR_ZONE_BOUNDS=[114,133,152,171];
function hrZoneColor(bpm){
  const v=Number(bpm)||0;
  if(v<114)return BENTO_ZONE_COLORS[0];
  if(v<133)return BENTO_ZONE_COLORS[1];
  if(v<152)return BENTO_ZONE_COLORS[2];
  if(v<171)return BENTO_ZONE_COLORS[3];
  return BENTO_ZONE_COLORS[4];
}
function hrZoneGradient(id,yMin,yMax,yBot,yTop){
  const span=Math.max(1,yMax-yMin);
  const clamp01=v=>Math.max(0,Math.min(1,v));
  const stops=[`<stop offset="0%" stop-color="${hrZoneColor(yMin)}"/>`];
  HR_ZONE_BOUNDS.forEach((b,idx)=>{
    if(b<=yMin||b>=yMax)return;
    const pct=(clamp01((b-yMin)/span)*100).toFixed(2)+'%';
    stops.push(`<stop offset="${pct}" stop-color="${BENTO_ZONE_COLORS[idx]}"/>`);
    stops.push(`<stop offset="${pct}" stop-color="${BENTO_ZONE_COLORS[idx+1]}"/>`);
  });
  stops.push(`<stop offset="100%" stop-color="${hrZoneColor(yMax)}"/>`);
  return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${yBot}" x2="0" y2="${yTop}">${stops.join('')}</linearGradient></defs>`;
}
function bentoClamp(v,a,b){return Math.max(a,Math.min(b,v))}
function bentoNum(n,digits=0){return Number(n||0).toLocaleString('ru-RU',{maximumFractionDigits:digits,minimumFractionDigits:digits})}
function bentoWeekday(iso){return new Intl.DateTimeFormat('ru-RU',{weekday:'short',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`)).replace('.','')}
function bentoWeekdayLong(iso){return new Intl.DateTimeFormat('ru-RU',{weekday:'long',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`))}
function bentoDateLong(iso){return new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`))}
function bentoMinuteOfDay(ts){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:userTz(),hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(Number(ts)*1000));
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return (Number(p.hour)%24)*60+Number(p.minute);
}
function bentoAvg(rows,key){
  const vals=(rows||[]).map(r=>r&&r[key]!=null&&Number.isFinite(Number(r[key]))?Number(r[key]):null).filter(v=>v!=null);
  return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;
}
function bentoSum(rows,key){
  return (rows||[]).reduce((s,r)=>s+(r&&r[key]!=null&&Number.isFinite(Number(r[key]))?Number(r[key]):0),0);
}
function bentoPct(value,goal){return value==null||goal==null||Number(goal)<=0?null:Math.max(0,Math.round(Number(value)/Number(goal)*100))}
function bentoHours(min){
  if(min==null)return'—';
  return `${Math.floor(Number(min)/60)}<small> ч </small>${String(Math.round(Number(min)%60)).padStart(2,'0')}<small> м</small>`;
}
function bentoDeltaChip(value,o={}){
  if(value==null||!Number.isFinite(Number(value)))return'<span class="bento-delta flat">—</span>';
  const n=Number(value),lower=!!o.lower,tone=n===0?'flat':(lower?n<0:n>0)?'good':'bad';
  const u=o.unit&&o.unit!=='%'?`<span class="bento-delta-unit">${o.unit}</span>`:(o.unit||'');
  return `<span class="bento-delta ${tone}">${n>0?'↑':n<0?'↓':'→'} ${bentoNum(Math.abs(n),o.digits??0)}${u}</span>`;
}
function bentoStd(values){
  const nums=(values||[]).map(Number).filter(Number.isFinite);
  if(nums.length<2)return null;
  const mean=nums.reduce((a,b)=>a+b,0)/nums.length;
  return Math.sqrt(nums.reduce((s,v)=>s+(v-mean)**2,0)/nums.length);
}
function bentoBedStd(rows){
  const vals=(rows||[]).map(r=>r&&r.sleep_bedtime!=null&&Number.isFinite(Number(r.sleep_bedtime))?Number(r.sleep_bedtime):null).filter(v=>v!=null).map(v=>v<12?v+24:v);
  return bentoStd(vals);
}
function bentoSmoothPath(points){
  if(!points.length)return'';
  if(points.length<3)return points.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  let d=`M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for(let i=1;i<points.length-1;i++){
    const [x0,y0]=points[i],[x1,y1]=points[i+1];
    d+=` Q${x0.toFixed(1)},${y0.toFixed(1)} ${((x0+x1)/2).toFixed(1)},${((y0+y1)/2).toFixed(1)}`;
  }
  const last=points[points.length-1];
  return d+` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
}
function bentoSparkline(values,o={}){
  const W=o.w||92,H=o.h||27,p=4;
  const nums=(values||[]).map(v=>v==null?null:Number(v));
  const valid=nums.filter(v=>v!=null&&Number.isFinite(v));
  if(!valid.length)return'';
  let min=Math.min(...valid),max=Math.max(...valid);
  if(o.goal!=null)max=Math.max(max,Number(o.goal));
  if(max===min)max=min+1;
  const X=i=>p+(nums.length===1?W/2-4:i/Math.max(1,nums.length-1)*(W-p*2));
  const Y=v=>H-p-(v-min)/(max-min)*(H-p*2);
  const pts=[];nums.forEach((v,i)=>{if(v!=null&&Number.isFinite(v))pts.push([X(i),Y(v)])});
  let s='';
  if(o.goal!=null){
    const y=Y(Number(o.goal));
    s+=`<line x1="${p}" y1="${y}" x2="${W-p}" y2="${y}" stroke="${cssColor('--subtle')}" stroke-width="1" stroke-dasharray="2 3"/>`;
  }
  const pathD=bentoSmoothPath(pts);
  if(pts.length>1){
    const areaD=`${pathD} L${pts[pts.length-1][0].toFixed(1)},${H-p} L${pts[0][0].toFixed(1)},${H-p} Z`;
    s+=`<path d="${areaD}" fill="${o.color||cssColor('--lime')}" fill-opacity="0.12"/>`;
  }
  s+=`<path d="${pathD}" fill="none" stroke="${o.color||cssColor('--lime')}" stroke-width="1.75" stroke-linecap="round"/>`;
  const last=pts[pts.length-1];
  if(last)s+=`<circle cx="${last[0]}" cy="${last[1]}" r="2.4" fill="${o.color||cssColor('--lime')}"/>`;
  return `<svg class="bento-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}
function bentoRing(pct,o={}){
  const size=o.size||96,sw=o.stroke||8,r=(size-sw)/2,c=2*Math.PI*r,value=bentoClamp(Number(pct)||0,0,100);
  return `<svg class="bento-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${cssColor('--foreground')}12" stroke-width="${sw}"/>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${o.color||'var(--pink)'}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(c*value/100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size/2} ${size/2})"/>
    <text x="${size/2}" y="${size/2+(o.sub?-3:5)}" text-anchor="middle" class="bento-ring-value" fill="${cssColor('--foreground')}">${o.label??Math.round(value)}</text>
    ${o.sub?`<text x="${size/2}" y="${size/2+14}" text-anchor="middle" class="bento-ring-sub">${esc(o.sub)}</text>`:''}
  </svg>`;
}
function bentoZoneBar(zones){
  const total=(zones||[]).reduce((a,b)=>a+(Number(b)||0),0);
  if(!total)return'';
  return zones.map((m,i)=>m>0?`<i style="width:${(Number(m)/total*100).toFixed(2)}%;background:${BENTO_ZONE_COLORS[i]}"></i>`:'').join('');
}
function bentoZoneLegend(zones){
  if(!zones||!zones.some(z=>Number(z)>0))return'';
  return zones.map((m,i)=>`<span class="bento-zone-item"><i style="background:${BENTO_ZONE_COLORS[i]}"></i>${BENTO_ZONE_NAMES[i]} <b>${Math.round(Number(m)||0)}</b></span>`).join('');
}
function bentoEmpty(id,msg){
  const host=document.getElementById(id);if(host)host.innerHTML=`<div class="bento-empty">${esc(msg)}</div>`;
}
function bentoChartSvg(hostId,content,w,h){
  const host=document.getElementById(hostId);if(!host)return null;
  host.innerHTML=`<svg class="bento-chart-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">${content}</svg>`;
  return host.querySelector('svg');
}
function bentoBarsChart(hostId,data,o={}){
  const host=document.getElementById(hostId);if(!host)return;
  if(!data||!data.length){bentoEmpty(hostId,'Нет данных за период');return}
  const W=Math.max(260,host.clientWidth||600),H=o.height||200;
  const pad=Object.assign({l:38,r:12,t:16,b:24},o.pad||{});
  const pw=W-pad.l-pad.r,ph=H-pad.t-pad.b;
  const max=Math.max(1,...data.map(d=>Math.max(Number(d.value)||0,Number(d.prev)||0)),Number(o.goal)||0);
  const top=max*1.1;const Y=v=>pad.t+ph*(1-v/top),band=pw/data.length,bw=Math.min(o.barWidth||26,band*.52);
  let s='';
  for(let i=0;i<=4;i++){
    const val=top*i/4,y=Y(val);
    s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" class="b-grid"/>`;
    s+=`<text x="${pad.l-7}" y="${y+3.5}" text-anchor="end" class="b-axis">${o.yFmt?o.yFmt(val):bentoNum(Math.round(val))}</text>`;
  }
  if(o.goal!=null&&Number(o.goal)>0){
    const y=Y(Number(o.goal));
    s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" class="b-goal"/>`;
    s+=`<text x="${W-pad.r-2}" y="${y-5}" text-anchor="end" class="b-goal-label">${esc(o.goalLabel||'цель')}</text>`;
  }
  if(o.avg!=null){
    const y=Y(Number(o.avg));
    s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" class="b-avg"/>`;
  }
  data.forEach((d,i)=>{
    const cx=pad.l+band*(i+.5),value=Number(d.value)||0;
    if(d.prev!=null){
      const hp=Math.max(2,ph*(Number(d.prev)||0)/top);
      s+=`<rect x="${cx-bw*.54}" y="${pad.t+ph-hp}" width="${bw*.48}" height="${hp}" rx="3" fill="${cssColor('--border-strong')}"/>`;
    }
    const h=Math.max(value?3:1,ph*value/top);
    const color=d.color||(Number(o.goal)>0&&value>=Number(o.goal)?cssColor('--lime'):cssColor('--subtle'));
    const bx=d.prev!=null?cx+bw*.06:cx-bw/2;
    const bwCurr=d.prev!=null?bw*.48:bw;
    s+=`<rect x="${bx}" y="${pad.t+ph-h}" width="${bwCurr}" height="${h}" rx="4" fill="${color}"/>`;
    s+=`<text x="${cx}" y="${H-6}" text-anchor="middle" class="b-axis${d.today?' b-axis-today':''}">${esc(d.label||'')}</text>`;
    s+=`<rect x="${pad.l+band*i}" y="${pad.t}" width="${band}" height="${ph}" fill="transparent" class="b-hit" data-i="${i}"/>`;
  });
  const svg=bentoChartSvg(hostId,s,W,H);if(!svg)return;
  svg.querySelectorAll('.b-hit').forEach(hit=>{
    const item=data[Number(hit.dataset.i)];
    if(item&&item.date&&o.onSelect){
      hit.style.cursor='pointer';
      hit.setAttribute('tabindex','0');
      hit.setAttribute('role','button');
      hit.setAttribute('aria-label',`Открыть день ${fmtDate(item.date)}`);
      const choose=()=>o.onSelect(item.date);
      hit.addEventListener('click',choose);
      hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});
    }
    hit.addEventListener('pointermove',e=>{showTip(e.clientX,e.clientY,item?.tip||'')});
    hit.addEventListener('pointerleave',hideTip);
  });
}
function bentoLineChart(hostId,data,o={}){
  const host=document.getElementById(hostId);if(!host)return;
  if(!data||!data.length){bentoEmpty(hostId,o.empty||'Нет данных за день');return}
  const W=Math.max(260,host.clientWidth||600),H=o.height||210;
  const pad=Object.assign({l:36,r:14,t:14,b:22},o.pad||{});
  const pw=W-pad.l-pad.r,ph=H-pad.t-pad.b;
  const xMin=o.xMin??data[0].x,xMax=o.xMax??data[data.length-1].x;
  const ys=data.map(d=>d.y);
  const step=o.yStep||20;
  let yMin=o.yMin??Math.min(...ys),yMax=o.yMax??Math.max(...ys);
  yMin=Math.floor(yMin/step)*step;yMax=Math.ceil(yMax/step)*step;
  const X=x=>pad.l+(x-xMin)/(xMax-xMin||1)*pw,Y=y=>pad.t+ph*(1-(y-yMin)/(yMax-yMin||1));
  let s='';
  const gradId=o.zoneColoring?`hrz-${String(hostId).replace(/[^a-zA-Z0-9_-]/g,'_')}`:null;
  if(gradId)s+=hrZoneGradient(gradId,yMin,yMax,pad.t+ph,pad.t);
  for(let i=0;i<=4;i++){
    const val=yMin+(yMax-yMin)*i/4,y=Y(val);
    s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" class="b-grid"/>`;
    s+=`<text x="${pad.l-7}" y="${y+3.5}" text-anchor="end" class="b-axis">${Math.round(val)}</text>`;
  }
  if(o.zoneColoring){
    HR_ZONE_BOUNDS.forEach((b,idx)=>{
      if(b<=yMin||b>=yMax)return;
      const y=Y(b);
      s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" stroke="${BENTO_ZONE_COLORS[idx+1]}" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="3 4"/>`;
    });
  }
  (o.bands||[]).forEach(b=>{
    const x0=X(Math.max(xMin,b.x0)),x1=X(Math.min(xMax,b.x1));
    s+=`<rect x="${x0}" y="${pad.t}" width="${Math.max(2,x1-x0)}" height="${ph}" fill="${b.color||cssColor('--foreground')+'09'}" rx="4"/>`;
    if(b.label&&x1-x0>36)s+=`<text x="${(x0+x1)/2}" y="${pad.t+ph-6}" text-anchor="middle" class="b-marker-label" fill="${b.labelColor||cssColor('--muted')}">${esc(b.label)}</text>`;
  });
  (o.markers||[]).forEach(m=>{
    const x0=X(Math.max(xMin,m.x0)),x1=X(Math.min(xMax,m.x1));
    s+=`<rect x="${x0}" y="${pad.t}" width="${Math.max(2,x1-x0)}" height="${ph}" fill="${m.color}" fill-opacity=".12" rx="3"/>`;
    s+=`<rect x="${x0}" y="${pad.t}" width="${Math.max(2,x1-x0)}" height="2.5" fill="${m.color}" fill-opacity=".9" rx="1.2"/>`;
    if(m.label&&x1-x0>18)s+=`<text x="${(x0+x1)/2}" y="${pad.t+13}" text-anchor="middle" class="b-marker-label" fill="${m.color}">${esc(m.label)}</text>`;
  });
  const pts=data.map(d=>[X(d.x),Y(d.y)]);
  const stroke=gradId?`url(#${gradId})`:(o.color||cssColor('--b-hr'));
  if(pts.length>1){
    const dash=o.dashed?' stroke-dasharray="5 4"':'';
    s+=`<path d="${bentoSmoothPath(pts)}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
  }else{
    s+=`<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="4" fill="${o.zoneColoring?hrZoneColor(data[0].y):(o.color||cssColor('--b-hr'))}"/>`;
  }
  if(o.avg!=null){
    const y=Y(Number(o.avg));
    s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" class="b-avg"/>`;
    s+=`<text x="${W-pad.r-2}" y="${y+12}" text-anchor="end" class="b-avg-label">ср. ${esc(o.avgLabel||Math.round(o.avg))}</text>`;
  }
  (o.xTicks||[]).forEach(t=>{
    s+=`<line x1="${X(t.x)}" y1="${pad.t+ph}" x2="${X(t.x)}" y2="${pad.t+ph+4}" class="b-tick"/>`;
    s+=`<text x="${X(t.x)}" y="${H-4}" text-anchor="middle" class="b-axis">${esc(t.label)}</text>`;
  });
  s+=`<line id="bento-guide" x1="0" y1="${pad.t}" x2="0" y2="${pad.t+ph}" class="b-guide" style="opacity:0"/>`;
  s+=`<circle id="bento-dot" r="4" fill="${o.color||cssColor('--b-hr')}" stroke="${cssColor('--background')}" stroke-width="2" style="opacity:0"/>`;
  const svg=bentoChartSvg(hostId,s,W,H);if(!svg)return;
  const guide=svg.querySelector('#bento-guide'),dot=svg.querySelector('#bento-dot');
  svg.addEventListener('pointermove',e=>{
    const rect=svg.getBoundingClientRect(),px=e.clientX-rect.left,py=e.clientY-rect.top;
    if(px<pad.l-4||px>W-pad.r+4||py<0||py>H){guide.style.opacity=0;dot.style.opacity=0;hideTip();return}
    const xv=xMin+(px-pad.l)/pw*(xMax-xMin);
    let best=0,bestD=Infinity;
    data.forEach((d,i)=>{const dd=Math.abs(d.x-xv);if(dd<bestD){bestD=dd;best=i}});
    const p=data[best],x=X(p.x),y=Y(p.y);
    guide.setAttribute('x1',x);guide.setAttribute('x2',x);guide.style.opacity=1;
    dot.setAttribute('cx',x);dot.setAttribute('cy',y);
    if(o.zoneColoring)dot.setAttribute('fill',hrZoneColor(p.y));
    dot.style.opacity=1;
    showTip(e.clientX,e.clientY,p.tip||`${fmt(p.value||p.y)}`);
  });
  svg.addEventListener('pointerleave',()=>{guide.style.opacity=0;dot.style.opacity=0;hideTip()});
}
function bentoMetricIcon(kind){
  const paths={steps:'<path d="M8 20c-1.6 0-2.6-1.2-2.6-2.7V9.3C5.4 7.5 6.5 6 8.6 6c2.1 0 3.2 1.5 3.2 3.3v8c0 1.5-1 2.7-2.6 2.7Zm8-8c-1.6 0-2.6-1.2-2.6-2.7V4.7C13.4 2.9 14.5 2 16.6 2c2.1 0 3.2 1.5 3.2 3.3v6c0 1.5-1 2.7-2.6 2.7Z"/>',flame:'<path d="M12 22c4 0 6.5-2.6 6.5-6.2 0-4.6-4.4-6.1-4.4-10.3-2.6 1.4-4 3.4-4 5.6 0 1.4.5 2.3.5 3.1 0 1-.7 1.8-1.6 1.8-1 0-1.7-.8-1.7-2C5.9 16.4 8 22 12 22Z"/>',sleep:'<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',heart:'<path d="M12 20.5S4 15.4 4 9.9A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 8 2.9c0 5.5-8 10.6-8 10.6Z"/>'};
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind]||paths.steps}</svg>`;
}
function effectiveSleepNorm(goals,rec){
  const osd=Number(rec?.physiology?.osd_minutes);
  if(Number.isFinite(osd)&&osd>0)return osd;
  const phys=Number(state.user?.physiology?.sleep_need_minutes);
  if(Number.isFinite(phys)&&phys>0)return phys;
  const goal=Number(goals?.sleep_minutes);
  return Number.isFinite(goal)&&goal>0?goal:450;
}
function latestKnownDate(){
  const rows=state.heatDaily.length?state.heatDaily:state.daily;
  const available=rows.map(r=>r.date).filter(Boolean).sort();
  const today=isoDate(Math.floor(Date.now()/1000));
  if(available.includes(today))return today;
  return available.at(-1)||state.user?.last_date||today;
}
function selectDashboardDate(date){
  if(!date)return;
  const rows=state.heatDaily.length?state.heatDaily:state.daily;
  if(!rows.some(r=>r.date===date))return;
  state.selectedDate=date;
  if(state.view==='dashboard')renderDailyDashboard();
}
function renderDailyDashboard(){
  const rows=state.heatDaily.length?state.heatDaily:state.daily;
  const available=rows.map(r=>r.date).filter(Boolean).sort();
  const latest=available.at(-1),first=available[0];
  if(!state.selectedDate||!available.includes(state.selectedDate))state.selectedDate=latest||isoDate(Math.floor(Date.now()/1000));
  const date=state.selectedDate,byDay=new Map(rows.map(r=>[r.date,r])),day=byDay.get(date),all=state.allWorkouts??state.workouts;
  const workouts=all.filter(w=>isoDate(w.start_ts)===date).sort((a,b)=>a.start_ts-b.start_ts);
  const picker=$('#dayPicker');if(picker){picker.value=date;picker.min=first||date;picker.max=latest||date}
  $('#dayPrev').disabled=!first||date<=first;$('#dayNext').disabled=!latest||date>=latest;
  const todayIso=isoDate(Math.floor(Date.now()/1000)),currentDate=latestKnownDate(),todayBtn=$('#dayToday');
  if(todayBtn){todayBtn.disabled=date===currentDate;todayBtn.title=date===currentDate?'Вы на текущем дне':(todayIso===currentDate?'Вернуться к текущему дню':'Вернуться к последнему дню с данными')}
  $('#dailyCaption').textContent=day?bentoDateLong(date):'За эту дату данных нет';
  const goals=state.user?.goals||{};
  const weekDates=dayRange(date,7),prevDates=dayRange(date,7,-7);
  const weekRows=weekDates.map(d=>byDay.get(d)).filter(Boolean);
  const priorRows=dayRange(date,7,-1).map(d=>byDay.get(d)).filter(Boolean);
  const rec=state.recDayCache[date];
  const readiness=rec?.readiness||null;
  renderBentoReadiness(day,weekRows,goals,readiness);
  renderBentoStats(day,weekDates,priorRows,goals,readiness,rec);
  renderBentoSleep(day,weekDates,byDay,goals,rec);
  renderBentoCoach(day,workouts,weekRows,goals,readiness,rec);
  renderBentoWeek(weekDates,prevDates,byDay,date,goals);
  renderBentoGoals(weekDates,byDay,all,goals,rec);
  renderBentoProgression(day,weekDates,prevDates,byDay,all,goals,rec);
  renderBentoWorkouts(workouts,readiness);
  ensureDayRecovery(date,!!day);
  ensureBentoDayHr(date);
}
function renderBentoReadiness(day,weekRows,goals,r){
  const host=$('#bentoReadiness');if(!host)return;
  if(!day){host.innerHTML='<div class="bento-empty">Нет данных о готовности за этот день</div>';return}
  if(!r){
    host.innerHTML=`<div class="bento-ready-top"><span class="skel" style="width:110px;height:10px"></span><span class="skel" style="width:76px;height:22px"></span></div>
      <div class="bento-ready-ring"><span class="skel" style="width:108px;height:108px;border-radius:50%"></span></div>
      <div class="bento-ready-body">
        <span class="skel" style="width:58%;height:20px"></span>
        <span class="skel" style="width:92%;height:10px"></span>
        <div class="bento-ready-bars">
          <div class="bento-ready-bar"><span class="skel" style="width:45%;height:10px"></span><span class="skel" style="grid-column:1/-1;width:100%;height:5px"></span></div>
          <div class="bento-ready-bar"><span class="skel" style="width:52%;height:10px"></span><span class="skel" style="grid-column:1/-1;width:100%;height:5px"></span></div>
          <div class="bento-ready-bar"><span class="skel" style="width:48%;height:10px"></span><span class="skel" style="grid-column:1/-1;width:100%;height:5px"></span></div>
        </div>
      </div>`;
    return;
  }
  const score=r.score;
  const tone=score==null?['Нет данных','']:[r.label||'—',r.tone||''];
  const bars=[['Вегетатика',r.autonomic,'var(--cyan)'],['Сон и долг',r.sleep,'var(--purple)'],['Баланс нагрузки',r.load,'var(--pink)']].filter(([,v])=>v!=null);
  const advice=score==null?'Недостаточно данных для оценки.':score>=75?'Можно тренироваться.':score>=55?'Лучше без интенсивных нагрузок.':'Организму нужно восстановление.';
  host.innerHTML=`<div class="bento-ready-top"><span class="eyebrow">Индекс состояния</span><span class="bento-ready-tools">${tone[1]?`<span class="bento-badge ${tone[1]}">${esc(tone[0])}</span>`:''}${recInfoBtn('readiness')}</span></div>
    <div class="bento-ready-ring">${bentoRing(score??0,{size:108,stroke:9,sub:'из 100',color:'var(--pink)',label:score??'—'})}</div>
    <div class="bento-ready-body">
      <h3>Готовность ${score??'—'}</h3>
      <p class="bento-ready-note">Модель: вегетатика, сон и долг, баланс нагрузки. ${advice}</p>
      ${bars.length?`<div class="bento-ready-bars">${bars.map(([label,val,color])=>`<div class="bento-ready-bar"><span>${label}</span><b>${val}%</b><span class="bento-mini-track"><i style="width:${val}%;background:${color}"></i></span></div>`).join('')}</div>`:''}
    </div>`;
}
function renderBentoStats(day,weekDates,priorRows,goals,r,rec){
  const sleepNorm=effectiveSleepNorm(goals,rec);
  const priorAvg=key=>bentoAvg(priorRows,key);
  const weekVals=key=>weekDates.map(d=>{const row=state.heatDaily.find(x=>x.date===d)||state.daily.find(x=>x.date===d);return row?.[key]??null});
  const make=(id,cfg)=>{
    const host=document.getElementById(id);if(!host)return;
    const value=day?.[cfg.key]??null;
    const prior=priorAvg(cfg.key);
    const pct=bentoPct(value,cfg.goal);
    const delta=value!=null&&prior!=null?(cfg.absDelta?value-prior:(value-prior)/prior*100):null;
    const display=value==null?'—':cfg.display(value);
    const unit=value==null?'':cfg.unit||'';
    const goalText=pct!=null?`<b>${pct}%</b><span class="bento-goal-suffix"> от цели</span>`:(cfg.key==='rhr'&&prior!=null?`<span class="bento-goal-suffix">7 дней </span><b>${Math.round(prior)}</b>`:'');
    const barPct=cfg.key==='rhr'?(r?.autonomic??0):(pct??0);
    host.innerHTML=`<div class="bento-stat-top"><span class="bento-stat-label">${bentoMetricIcon(cfg.icon)}${cfg.label}</span>${delta==null?'':bentoDeltaChip(delta,{digits:cfg.absDelta?0:0,unit:cfg.absDelta?' уд/мин':'%',lower:cfg.lower})}</div>
      <div class="bento-stat-value">${display}${unit?`<small>${unit}</small>`:''}</div>
      <div class="bento-stat-spark"><span class="bento-stat-goal">${goalText||(value!=null?'за день':'нет данных')}</span>${bentoSparkline(weekVals(cfg.key),{color:cfg.color,goal:cfg.goal||(cfg.key==='rhr'&&prior!=null?Math.round(prior):undefined),w:88,h:27})}</div>
      <span class="bento-mini-track"><i style="width:${bentoClamp(barPct,0,100)}%;background:${cfg.color}"></i></span>`;
  };
  make('bentoStatSteps',{key:'steps',label:'Шаги',icon:'steps',color:'var(--lime)',goal:Number(goals.steps)||0,unit:'',display:v=>fmt(v)});
  make('bentoStatCalories',{key:'calories',label:'Калории',icon:'flame',color:'var(--b-calories)',goal:Number(goals.calories)||0,unit:'ккал',display:v=>fmt(v)});
  make('bentoStatSleep',{key:'sleep_min',label:'Сон',icon:'sleep',color:'var(--b-sleep)',goal:sleepNorm,unit:'',display:v=>bentoHours(v)});
  make('bentoStatRhr',{key:'rhr',label:'Пульс покоя',icon:'heart',color:'var(--red)',goal:0,unit:'уд/мин',lower:true,absDelta:true,display:v=>fmt(Math.round(v))});
}
function renderBentoSleep(day,weekDates,byDay,goals,rec){
  const value=$('#bentoSleepValue'),badge=$('#bentoSleepBadge'),delta=$('#bentoSleepDelta'),stages=$('#bentoSleepStages'),legend=$('#bentoSleepLegend');
  if(!day||day.sleep_min==null){
    if(value)value.textContent='—';if(badge)badge.textContent='нет данных';if(delta)delta.innerHTML='';if(stages)stages.innerHTML='';if(legend)legend.innerHTML='';['bentoBedtime','bentoWakeTime','bentoSleepDebt','bentoSleepConsistency'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent='—'});
    if($('#bentoSleepWeek'))$('#bentoSleepWeek').innerHTML='';if($('#bentoSleepWeekLabels'))$('#bentoSleepWeekLabels').innerHTML='';return;
  }
  const sleep=Number(day.sleep_min),deep=Number(day.sleep_deep)||0,rem=Number(day.sleep_rem)||0,light=Math.max(0,sleep-deep-rem),total=deep+rem+light||1;
  const sleepNorm=effectiveSleepNorm(goals,rec);
  const pct=bentoPct(sleep,sleepNorm);
  if(value)value.innerHTML=bentoHours(sleep);
  if(badge)badge.textContent=pct!=null?`${pct}% нормы`:'за день';
  if(delta)delta.innerHTML=`${bentoDeltaChip(pct!=null?sleep-sleepNorm:null,{unit:' мин'})}${pct!=null?`<div class="tiny muted" style="margin-top:3px">к норме OSD ${fmtMin(sleepNorm)}</div>`:''}`;
  if(stages)stages.innerHTML=deep+rem>0?[deep,rem,light].map((m,i)=>`<i style="width:${(m/total*100).toFixed(2)}%;background:${['var(--purple)','var(--b-rem)','var(--b-light)'][i]}"></i>`).join(''):`<i style="width:100%;background:var(--b-sleep)"></i>`;
  if(legend)legend.innerHTML=deep+rem>0?[['Глубокий',deep,'var(--purple)'],['REM',rem,'var(--b-rem)'],['Лёгкий',light,'var(--b-light)']].map(([n,m,c])=>`<div><i style="background:${c}"></i>${n}<b>${fmtMin(m)}</b><small>${Math.round(m/total*100)}%</small></div>`).join(''):`<div><i style="background:var(--b-sleep)"></i>Сон<b>${fmtMin(sleep)}</b></div>`;
  document.getElementById('bentoBedtime').textContent=fmtClock(day.sleep_bedtime);
  document.getElementById('bentoWakeTime').textContent=fmtClock(day.sleep_waketime);
  const debt=rec?.summary?.sleep_debt_min;
  const debtEl=document.getElementById('bentoSleepDebt');
  if(debtEl)debtEl.textContent=debt==null?'—':debt>0?`−${recFmtMin(debt)}`:'0';
  const midSd=rec?.summary?.midpoint_sd_min;
  document.getElementById('bentoSleepConsistency').textContent=midSd!=null?`±${Math.round(midSd)} мин`:'—';
  const minS=360,maxS=560;
  if($('#bentoSleepWeek'))$('#bentoSleepWeek').innerHTML=weekDates.map(d=>{const row=byDay.get(d),m=row?.sleep_min,i=m>0?bentoClamp((m-minS)/(maxS-minS)*100,12,100):4;return `<span class="${d===state.selectedDate?'today':''} ${m>=sleepNorm&&sleepNorm?'goal':''}" data-date="${d}" role="button" tabindex="0" aria-label="Открыть день ${esc(fmtDate(d))}" title="${esc(fmtDate(d))}${m>0?` · ${fmtMin(m)}`:''} · нажмите, чтобы открыть день"><i style="height:${i}%"></i></span>`}).join('');
  if($('#bentoSleepWeekLabels'))$('#bentoSleepWeekLabels').innerHTML=weekDates.map(d=>`<small class="${d===state.selectedDate?'today':''}" data-date="${d}" role="button" tabindex="0" aria-label="Открыть день ${esc(fmtDate(d))}">${bentoWeekday(d)}</small>`).join('');
}
function renderBentoCoach(day,workouts,weekRows,goals,r,rec){
  const host=$('#bentoCoach');if(!host)return;
  if(!day){
    host.innerHTML=`<div class="bento-coach-main"><span class="eyebrow">Разбор дня · тренер</span><h3>Нет данных за этот день</h3><p>Выберите дату с загруженными показателями, чтобы увидеть разбор.</p></div>`;
    return;
  }
  const sleepNorm=effectiveSleepNorm(goals,rec);
  const sleepPct=bentoPct(day.sleep_min,sleepNorm),stepsPct=bentoPct(day.steps,goals.steps);
  const rhrAvg=bentoAvg(weekRows,'rhr'),rhrDelta=day.rhr!=null&&rhrAvg!=null?day.rhr-rhrAvg:null;
  let title='Ровный день. Есть запас по активности.';
  if(stepsPct!=null&&stepsPct<100&&sleepPct!=null&&sleepPct>=90)title='Сильный день. Не хватило только шагов.';
  else if(sleepPct!=null&&sleepPct<80)title='Недосып. Лучше снизить нагрузку.';
  else if(stepsPct!=null&&stepsPct>=100&&sleepPct!=null&&sleepPct>=100)title='Сильный день. Цели закрыты.';
  const bits=[];
  if(day.sleep_min!=null)bits.push(`сон <b>${fmtMin(day.sleep_min)}</b>${sleepPct!=null?` — ${sleepPct}% нормы`:''}`);
  if(rhrDelta!=null)bits.push(`пульс покоя на <b>${bentoNum(Math.abs(rhrDelta),0)}</b> ${rhrDelta>=0?'выше':'ниже'} недельного среднего`);
  else if(day.rhr!=null)bits.push(`пульс покоя <b>${Math.round(day.rhr)}</b> уд/мин`);
  if(day.intensity!=null)bits.push(`активность <b>${Math.round(day.intensity)} мин</b>${goals.intensity_minutes?` при цели ${goals.intensity_minutes}`:''}`);
  if(stepsPct!=null)bits.push(`шаги — <b>${stepsPct}%</b> цели`);
  const advice=r?.score!=null&&r.score<55?'Сегодня лучше восстановиться и не добавлять интенсивность.':workouts.length>1?'Нагрузка за день заметная — следующая интенсивная тренировка не раньше следующего дня.':'Следующая интенсивная тренировка — после дня восстановления.';
  const text=bits.length?`${bits.join(', ')}. ${advice}`:advice;
  const tags=[];
  if(sleepPct!=null)tags.push(`<span class="bento-coach-tag ${sleepPct>=90?'good':sleepPct>=70?'':'warn'}"><b>${sleepPct}%</b> сон к норме</span>`);
  if(day.intensity!=null&&goals.intensity_minutes)tags.push(`<span class="bento-coach-tag ${day.intensity>=Number(goals.intensity_minutes)?'good':'warn'}"><b>${day.intensity-Number(goals.intensity_minutes)>0?'+':''}${Math.round(day.intensity-Number(goals.intensity_minutes))}</b> мин активности</span>`);
  if(stepsPct!=null)tags.push(`<span class="bento-coach-tag ${stepsPct>=100?'good':'warn'}"><b>${stepsPct}%</b> шаги к цели</span>`);
  const dayLoad=workouts.reduce((s,w)=>s+(Number(w.load??w.raw?.train_load??w.raw?.training_load)||0),0);
  if(dayLoad>0)tags.push(`<span class="bento-coach-tag"><b>${Math.round(dayLoad)}</b> TL нагрузки устройства</span>`);
  const light=r?.score!=null&&r.score<55;
  host.innerHTML=`<div class="bento-coach-main"><span class="eyebrow">Разбор дня · тренер</span><h3>${title}</h3><p>${text}</p>${tags.length?`<div class="bento-coach-tags">${tags.join('')}</div>`:''}</div>
    <div class="bento-coach-side"><span class="eyebrow">Следующий шаг</span>
      <div class="bento-next"><span class="bento-next-icon cat-${light?'walking':'running'}">${sportIcon(light?'walking':'running')}</span><div><b>${light?'Восстановление, 20–30 мин':'Лёгкое кардио, 30–40 мин'}</b><small>${light?'Пульс до 120 · сегодня':'Пульс 120–135 · следующий день'}</small></div></div>
      <div class="bento-next"><span class="bento-next-icon cat-strength">${sportIcon('strength')}</span><div><b>Силовая на верх тела</b><small>${light?'После нормального сна':'Через день после кардио'}</small></div></div>
      <button type="button" class="bento-coach-link" data-goto="workouts">История тренировок →</button>
    </div>`;
}
function renderBentoWeek(weekDates,prevDates,byDay,date,goals){
  const goal=Number(goals.steps)||0;
  const data=weekDates.map((d,i)=>{
    const row=byDay.get(d),prev=byDay.get(prevDates[i]);
    return{date:d,label:bentoWeekday(d),value:row?.steps??0,prev:prev?.steps??null,today:d===date,color:d===date?'var(--pink)':(goal>0&&(row?.steps??0)>=goal)?'var(--lime)':cssColor('--subtle'),tip:`${fmtDate(d)}\nШаги: ${row?.steps!=null?fmt(row.steps):'—'}${prev?.steps!=null?`\nПрошлая неделя: ${fmt(prev.steps)}`:''}\nНажмите, чтобы открыть день`};
  });
  const hasData=weekDates.some(d=>byDay.get(d)?.steps!=null);
  if(!hasData){bentoEmpty('bentoWeekChart','Нет шагов за эту неделю')}
  else bentoBarsChart('bentoWeekChart',data,{goal,goalLabel:goal>0?`${Math.round(goal/1000)}к`:'цель',height:208,yFmt:v=>`${Math.round(v/1000)}к`,onSelect:selectDashboardDate});
  const vals=weekDates.map(d=>byDay.get(d)?.steps).filter(v=>v!=null);
  const best=vals.length?weekDates.reduce((a,d)=>((byDay.get(d)?.steps??-1)>(byDay.get(a)?.steps??-1)?d:a),weekDates[0]):null;
  const avg=vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):null;
  const prevAvg=bentoAvg(prevDates.map(d=>byDay.get(d)).filter(Boolean),'steps');
  const goalDays=vals.filter(v=>goal>0&&v>=goal).length;
  $('#bentoWeekInsights').innerHTML=[
    `<div class="bento-week-insight"><span>Лучший день</span><b>${best?`${bentoWeekday(best)}, ${fmt(byDay.get(best).steps)}`:'—'}</b><small>шагов</small></div>`,
    `<div class="bento-week-insight"><span>Среднее за неделю</span><b>${avg!=null?fmt(avg):'—'}</b><small>${avg!=null&&prevAvg?`${avg>=prevAvg?'+':''}${Math.round((avg-prevAvg)/prevAvg*100)}% к прошлой`:'—'}</small></div>`,
    `<div class="bento-week-insight"><span>Цель выполнена</span><b>${goal>0?`${goalDays} из 7`:'—'}</b><small>${goal>0?'дней по '+fmt(goal):'цель отключена'}</small></div>`,
  ].join('');
}
function renderBentoGoals(weekDates,byDay,allWorkouts,goals,rec){
  const weeklySteps=goals.weekly_steps!=null?Number(goals.weekly_steps):(Number(goals.steps)||0)*7;
  const weeklyIntensity=goals.weekly_intensity_minutes!=null?Number(goals.weekly_intensity_minutes):(Number(goals.intensity_minutes)||0)*7;
  const weeklyWorkouts=goals.weekly_workouts!=null?Number(goals.weekly_workouts):4;
  const weekRows=weekDates.map(d=>byDay.get(d)).filter(Boolean);
  const steps=weekRows.reduce((s,r)=>s+(Number(r.steps)||0),0);
  const intensity=weekRows.reduce((s,r)=>s+(Number(r.intensity)||0),0);
  const workouts=allWorkouts.filter(w=>weekDates.includes(isoDate(w.start_ts)));
  const sleepAvg=bentoAvg(weekRows,'sleep_min');
  const rows=[
    {label:'Шаги за неделю',value:steps,goal:weeklySteps,format:v=>fmt(v),color:'var(--lime)'},
    {label:'Минуты активности',value:intensity,goal:weeklyIntensity,format:v=>`${fmt(v)} мин`,color:'var(--b-intensity)'},
    {label:'Тренировки',value:workouts.length,goal:weeklyWorkouts,format:v=>fmt(v),color:'var(--pink)'},
    {label:'Сон, средний',value:sleepAvg,goal:effectiveSleepNorm(goals,rec),format:fmtMin,color:'var(--b-sleep)'},
  ];
  let met=0,active=0;
  $('#bentoGoalRows').innerHTML=rows.map(r=>{
    if(!r.goal||r.goal<=0)return `<div class="bento-goal-row"><span class="name">${r.label}</span><span class="pct">—</span><span class="val">цель отключена</span></div>`;
    active++;
    const pct=Math.round((r.value||0)/r.goal*100);if(pct>=100)met++;
    const tone=pct>=100?'good':pct>=85?'warn':'bad';
    return `<div class="bento-goal-row ${tone}"><span class="name">${r.label}</span><span class="pct">${pct}%</span><span class="val">${r.value!=null?`${r.format(r.value)} / ${r.format(r.goal)}`:`— / ${r.format(r.goal)}`}</span><span class="bento-mini-track"><i style="width:${bentoClamp(pct,0,100)}%;background:${r.color}"></i></span></div>`;
  }).join('');
  $('#bentoGoalBadge').textContent=active?`${met} из ${active} целей`:'Нет целей';
  const workoutDays=new Set(workouts.map(w=>isoDate(w.start_ts)));
  $('#bentoStreakText').textContent=`${workoutDays.size} из 7 дней`;
  $('#bentoStreakDays').innerHTML=weekDates.map(d=>`<span class="bento-streak-day ${workoutDays.has(d)?'on':''}"><i></i><small>${bentoWeekday(d)}</small></span>`).join('');
  const remaining=weeklySteps>0?Math.max(0,weeklySteps-steps):null;
  $('#bentoGoalCallout').innerHTML=remaining!=null&&remaining>0
    ?`<span>●</span><div>До цели по шагам осталось <b>${fmt(remaining)}</b> шагов. Серия активных дней — <b>${workoutDays.size}</b>.</div>`
    :`<span>●</span><div>${active?`Все активные цели недели выполнены.`:'Цели недели отключены.'} Серия активных дней — <b>${workoutDays.size}</b>.</div>`;
}
function bentoLoadFor(date,workouts){return workouts.filter(w=>isoDate(w.start_ts)===date).reduce((s,w)=>s+(Number(w.load??w.raw?.train_load??w.raw?.training_load)||0),0)}
function renderBentoProgression(day,weekDates,prevDates,byDay,allWorkouts,goals,rec){
  const weekRows=weekDates.map(d=>byDay.get(d)).filter(Boolean),prevRows=prevDates.map(d=>byDay.get(d)).filter(Boolean);
  const dayLoad=bentoLoadFor(state.selectedDate,allWorkouts),weekLoad=weekDates.reduce((s,d)=>s+bentoLoadFor(d,allWorkouts),0),prevLoad=prevDates.reduce((s,d)=>s+bentoLoadFor(d,allWorkouts),0);
  const statusFor=(a,b,goal)=>{if(a==null)return['нет данных',''];if(goal>0&&a>=goal)return['в цели','good'];if(goal>0)return['ниже цели','warn'];return b==null?['—','']:a>=b?['растёт','good']:['ниже','warn']};
  const sleepGoal=effectiveSleepNorm(goals,rec),stepsGoal=Number(goals.steps)||0,calGoal=Number(goals.calories)||0,intGoal=Number(goals.intensity_minutes)||0;
  const rows=[
    {name:'Шаги, среднее',today:day?.steps,a:bentoAvg(weekRows,'steps'),b:bentoAvg(prevRows,'steps'),deltaPct:true,unit:'%',key:'steps',color:'var(--lime)',formatter:v=>fmt(Math.round(v)),goal:stepsGoal},
    {name:'Сон, среднее',today:day?.sleep_min,a:bentoAvg(weekRows,'sleep_min'),b:bentoAvg(prevRows,'sleep_min'),deltaAbs:true,unit:' мин',key:'sleep_min',color:'var(--b-sleep)',formatter:v=>fmtMin(v),goal:sleepGoal},
    {name:'Пульс покоя',today:day?.rhr,a:bentoAvg(weekRows,'rhr'),b:bentoAvg(prevRows,'rhr'),deltaAbs:true,unit:'',key:'rhr',color:'var(--red)',formatter:v=>`${Math.round(v)}`,lower:true,goal:0},
    {name:'Активность, среднее',today:day?.intensity,a:bentoAvg(weekRows,'intensity'),b:bentoAvg(prevRows,'intensity'),deltaPct:true,unit:'%',key:'intensity',color:'var(--b-intensity)',formatter:v=>`${Math.round(v)} мин`,goal:intGoal},
    {name:'Калории, среднее',today:day?.calories,a:bentoAvg(weekRows,'calories'),b:bentoAvg(prevRows,'calories'),deltaPct:true,unit:'%',key:'calories',color:'var(--b-calories)',formatter:v=>fmt(Math.round(v)),goal:calGoal},
    {name:'Нагрузка устройства, день',today:dayLoad,a:weekLoad/7,b:prevLoad/7,deltaPct:true,unit:'%',key:null,color:'var(--pink)',formatter:v=>`${fmt(Math.round(v))} TL`,goal:0},
  ];
  let good=0;
  const body=rows.map(r=>{
    const delta=r.a==null||r.b==null?null:r.deltaAbs?r.a-r.b:(r.a-r.b)/r.b*100;
    const status=r.goal>0?statusFor(r.a,r.b,r.goal):r.key==='rhr'?(r.a!=null&&r.b!=null?(r.a<r.b-0.5?['лучше','good']:r.a>r.b+0.5?['хуже','warn']:['стабильно','good']):['—','']):(r.a!=null&&r.b!=null?(r.a>r.b*1.05?['растёт','warn']:r.a<r.b*0.85?['ниже','warn']:['стабильно','good']):['—','']);
    if(status[1]==='good')good++;
    const sparkVals=r.key?weekDates.map(d=>byDay.get(d)?.[r.key]??null):weekDates.map(d=>bentoLoadFor(d,allWorkouts));
    return `<div class="bento-prog-row"><span class="bento-prog-name">${r.name}</span><span class="bento-prog-cell"><b>${r.today!=null?r.formatter(r.today):'—'}</b></span><span class="bento-prog-cell">${r.a!=null?r.formatter(r.a):'—'}</span><span class="bento-prog-cell">${r.b!=null?r.formatter(r.b):'—'}</span>${bentoDeltaChip(delta,{digits:r.deltaPct?0:1,unit:r.unit,lower:r.lower})}<span>${bentoSparkline(sparkVals,{color:r.color,w:88,h:24})}</span><span class="status"><span class="bento-badge ${status[1]}">${status[0]}</span></span></div>`;
  }).join('');
  $('#bentoProgBadge').textContent=`${good} из ${rows.length} в норме`;
  $('#bentoProgTable').innerHTML=`<div class="bento-prog-row bento-prog-head"><span>Показатель</span><span>Сегодня</span><span>Среднее 7 дн.</span><span>Пред. 7 дн.</span><span>Δ недели</span><span>Тренд</span><span>Статус</span></div>${body}`;
}
function bentoGymStats(w){
  const summary=w.gym?.summary;
  if(summary&&!w.gym?.detail){
    const sets=Number(summary.sets)||0,reps=Number(summary.reps)||0,vol=Number(summary.volume_kg)||0,count=Number(summary.exercises)||0;
    return{entries:[],sets,reps,vol,ex:Array.from({length:count},()=>({}))};
  }
  const entries=w.gym?.detail?.entries||[];
  let sets=0,reps=0,vol=0;const ex=[];
  entries.forEach(e=>{
    const ss=(e.sets||[]).filter(s=>s&&s.done!==false);
    const r=ss.reduce((n,s)=>n+(Number(s.r)||0),0);
    const v=ss.reduce((n,s)=>n+(Number(s.w)||0)*(Number(s.r)||0),0);
    sets+=ss.length;reps+=r;vol+=v;
    if(ss.length)ex.push({name:capFirst(e.exercise_name||e.name||e.id||'Упражнение'),sets:ss.length,reps:r,vol:v,maxWeight:Math.max(0,...ss.map(s=>Number(s.w)||0))});
  });
  return{entries,sets,reps,vol,ex};
}
function bentoWorkoutCard(w,primary){
  const gym=bentoGymStats(w);
  const end=w.end_ts||((w.start_ts||0)+(w.duration_s||0));
  const hrPts=workoutHrPoints(w),zones=workoutZonesMinutes(w,hrPts);
  const metrics=[];
  if(gym.ex.length){metrics.push(['Объём',fmt(Math.round(gym.vol)),' кг']);metrics.push(['Упражнений',gym.ex.length,''])}
  if(w.distance_m>0&&sportCat(w)!=='strength'){
    const swim=sportCat(w)==='swimming';
    metrics.push(['Дистанция',swim?Math.round(w.distance_m):w.distance_m>=1000?(w.distance_m/1000).toFixed(2).replace('.',','):Math.round(w.distance_m),swim?' м':w.distance_m>=1000?' км':' м']);
    const dd=w.distance_duration_s||w.duration_s,pace=fmtPace(w.raw?.avg_pace,w)||(dd>0?fmtPace(dd/Math.max(.001,w.distance_m/(sportCat(w)==='swimming'?100:1000)),w):null);
    if(pace)metrics.push(['Темп',pace,'']);
  }
  if(w.avg_hr)metrics.push(['Средний пульс',Math.round(w.avg_hr),' уд/мин']);
  if(w.max_hr)metrics.push(['Максимум',Math.round(w.max_hr),' уд/мин']);
  if(w.calories!=null)metrics.push(['Калории',Math.round(w.calories),' ккал']);
  const load=w.load??w.raw?.train_load??w.raw?.training_load;
  if(load!=null)metrics.push(['Нагрузка устройства',Math.round(load),' TL']);
  if(w.duration_s)metrics.push(['Время',Math.round(w.duration_s/60),' мин']);
  const shown=metrics.slice(0,6);
  const zoneTotal=zones?zones.reduce((a,b)=>a+Number(b),0):0;
  return `<div class="bento-wo-block ${primary?'primary':''}">
    <div class="bento-wo-head"><span class="bento-wo-icon cat-${sportIconCat(w.kind,w)}">${sportIcon(null,w)}</span><div class="bento-wo-head-text"><h4>${esc(workoutTitle(w))}</h4><p>${timeFmt(w.start_ts)}–${timeFmt(end)} · ${Math.round((w.duration_s||0)/60)} мин · ${esc(sportLabel(w))}</p></div><button type="button" class="bento-wo-open" data-id="${esc(w.id)}">Открыть →</button></div>
    <div class="bento-wo-metrics">${shown.map(([label,value,unit])=>`<div class="bento-wo-metric"><span>${label}</span><b>${value}${unit?`<small>${unit}</small>`:''}</b></div>`).join('')}</div>
    ${zones&&zoneTotal>0?`<div class="bento-wo-zones"><div class="bento-wo-zones-label"><span>Пульсовые зоны</span><b>${Math.round(zoneTotal)} мин</b></div><div class="bento-zone-bar">${bentoZoneBar(zones)}</div><div class="bento-zone-legend">${bentoZoneLegend(zones)}</div></div>`:''}
    <div class="source-tags">${sourceTags(w)}</div>
  </div>`;
}
function renderBentoWorkouts(workouts,readiness){
  const host=$('#bentoWoGrid');if(!host)return;
  const caption=$('#bentoWoCaption'),badge=$('#bentoWoBadge'),summary=$('#bentoWoSummary');
  if(!workouts.length){host.innerHTML='<div class="bento-empty">Нет тренировок за выбранный день</div>';host.classList.remove('single');if(caption)caption.textContent='0 тренировок';if(badge)badge.innerHTML='';if(summary)summary.innerHTML='';return}
  const minutes=workouts.reduce((s,w)=>s+(w.duration_s||0),0)/60,calories=workouts.reduce((s,w)=>s+(Number(w.calories)||0),0),distance=workouts.reduce((s,w)=>s+(Number(w.distance_m)||0),0),load=workouts.reduce((s,w)=>s+(Number(w.load??w.raw?.train_load??w.raw?.training_load)||0),0);
  const hasGym=workouts.some(w=>w.gym||w.kind==='opengym'||w.source==='opengym');
  const hasMi=workouts.some(w=>w.source==='import'||w.merged||w.mi_count);
  host.innerHTML=workouts.map((w,i)=>bentoWorkoutCard(w,i===0)).join('');
  host.classList.toggle('single',workouts.length===1);
  if(caption)caption.textContent=`${workouts.length} ${workouts.length===1?'тренировка':'тренировки'} · ${Math.round(minutes)} мин · ${fmt(Math.round(calories))} ккал${distance?` · ${(distance/1000).toFixed(2).replace('.',',')} км`:''} · нагрузка устройства ${Math.round(load)} TL`;
  if(badge)badge.innerHTML=`${hasGym?'<span class="gym-tag">Open Gym</span>':''}${hasMi||!hasGym?'<span class="gym-tag miband">Mi Fitness</span>':''}`;
  if(summary)summary.innerHTML=`<p><b>Коротко:</b> ${workouts.length} ${workouts.length===1?'тренировка':'тренировки'}, ${Math.round(minutes)} мин, ${fmt(Math.round(calories))} ккал${load?` и ${Math.round(load)} TL нагрузки устройства`:''}. ${readiness?.score!=null&&readiness.score<55?'Лучше восстановиться.':'Восстановление идёт по плану.'}</p><span class="bento-next-workout"><i></i>Следующая — ${readiness?.score!=null&&readiness.score<55?'лёгкая':'лёгкое кардио'}</span>`;
}
function refreshDashboardRecovery(date){
  if(state.selectedDate!==date||state.view!=='dashboard')return;
  const rows=state.heatDaily.length?state.heatDaily:state.daily;
  const byDay=new Map(rows.map(r=>[r.date,r])),day=byDay.get(date);if(!day)return;
  const goals=state.user?.goals||{};
  const weekDates=dayRange(date,7),prevDates=dayRange(date,7,-7);
  const weekRows=weekDates.map(d=>byDay.get(d)).filter(Boolean);
  const priorRows=dayRange(date,7,-1).map(d=>byDay.get(d)).filter(Boolean);
  const all=state.allWorkouts??state.workouts;
  const workouts=all.filter(w=>isoDate(w.start_ts)===date).sort((a,b)=>a.start_ts-b.start_ts);
  const rec=state.recDayCache[date],readiness=rec?.readiness||null;
  renderBentoReadiness(day,weekRows,goals,readiness);
  renderBentoStats(day,weekDates,priorRows,goals,readiness,rec);
  renderBentoSleep(day,weekDates,byDay,goals,rec);
  renderBentoCoach(day,workouts,weekRows,goals,readiness,rec);
  renderBentoGoals(weekDates,byDay,all,goals,rec);
  renderBentoProgression(day,weekDates,prevDates,byDay,all,goals,rec);
  renderBentoWorkouts(workouts,readiness);
}
async function loadDayRecovery(date){
  if(!date)return null;
  if(Object.prototype.hasOwnProperty.call(state.recDayCache,date))return state.recDayCache[date];
  try{
    const data=await api(`/api/recovery?day=${encodeURIComponent(date)}&window=30&light=1`);
    state.recDayCache[date]=data&&!data.empty?{readiness:data.readiness,summary:data.summary,physiology:data.physiology}:null;
  }catch{state.recDayCache[date]=null}
  return state.recDayCache[date];
}
async function ensureDayRecovery(date,hasDay){
  if(!hasDay||Object.prototype.hasOwnProperty.call(state.recDayCache,date)||state.recDayPending.has(date))return;
  state.recDayPending.add(date);
  try{await loadDayRecovery(date)}finally{state.recDayPending.delete(date)}
  refreshDashboardRecovery(date);
}
async function ensureBentoDayHr(date){
  if(state.dayHrDate===date){renderBentoHr(state.dayHr,date);return}
  state.dayHrDate=date;state.dayHr=[];renderBentoHr([],date);
  try{const data=await api(`/api/day/series?day=${encodeURIComponent(date)}`);if(state.selectedDate!==date)return;state.dayHr=data.heart_rate||[];renderBentoHr(state.dayHr,date)}catch{renderBentoHr([],date)}
}
function renderBentoHr(series,date){
  const all=state.allWorkouts??state.workouts;
  const workouts=all.filter(w=>isoDate(w.start_ts)===date).sort((a,b)=>a.start_ts-b.start_ts);
  const data=(series||[]).filter(p=>p&&p.value>0).map(p=>({x:bentoMinuteOfDay(p.ts),y:Number(p.value),tip:`${timeFmt(p.ts)} · ${Math.round(p.value)} уд/мин`,value:p.value}));
  if(!data.length){bentoEmpty('bentoHrChart','Нет пульса за этот день');['bentoHrBadge','bentoHrNote','bentoZonesTotal','bentoHrZones','bentoHrZoneLegend','bentoHrSports'].forEach(id=>{const el=document.getElementById(id);if(el)el.innerHTML=''});return}
  const vals=data.map(d=>d.y),min=Math.round(Math.min(...vals)),max=Math.round(Math.max(...vals)),avg=Math.round(vals.reduce((a,b)=>a+b,0)/vals.length);
  const peak=data.reduce((a,b)=>b.y>a.y?b:a);
  const markers=workouts.map(w=>{
    const start=bentoMinuteOfDay(w.start_ts),end=w.end_ts?bentoMinuteOfDay(w.end_ts):start+Math.max(5,(w.duration_s||0)/60);
    const cat=sportIconCat(w.kind,w),color=sportChartColor(cat);
    return{x0:start,x1:Math.max(start+2,end),color};
  });
  const sports=$('#bentoHrSports');
  if(sports){const seen=new Set();sports.innerHTML=workouts.map(w=>{
    const cat=sportIconCat(w.kind,w);if(seen.has(cat))return'';seen.add(cat);
    const color=sportChartColor(cat),label=SPORT_LABELS[sportCat(w)]||sportLabel(w);
    return `<span class="bento-hr-sport-item" title="${esc(workoutTitle(w))}"><span class="bento-hr-sport" style="color:${color};background:${color}22">${sportIcon(w.kind,w)}</span><span class="bento-hr-sport-label">${esc(label)}</span></span>`;
  }).join('')}
  bentoLineChart('bentoHrChart',data,{height:226,color:'var(--b-hr)',yMin:40,yMax:180,yStep:20,avg,markers,xTicks:[0,360,720,1080,1440].map(m=>({x:m,label:m===1440?'24':fmtClock(m/60)})),empty:'Нет пульса за этот день'});
  const badge=$('#bentoHrBadge');if(badge)badge.textContent=`${avg} уд/мин в среднем`;
  const stats=$('#bentoHrStats');if(stats)stats.innerHTML=[['Минимум',min],['Средний',avg],['Максимум',max]].map(([l,v])=>`<div class="bento-hr-stat"><span>${l}</span><b>${v}<small> уд/мин</small></b></div>`).join('');
  const note=$('#bentoHrNote');if(note)note.innerHTML=`Пик <b>${Math.round(peak.y)} уд/мин</b> в ${fmtClock(peak.x/60)}`;
  const zonesList=workouts.map(w=>workoutZonesMinutes(w,workoutHrPoints(w))).filter(z=>z&&z.some(v=>v>0));
  const zones=zonesList.length?Array.from({length:5},(_,i)=>Math.round(zonesList.reduce((s,z)=>s+(Number(z[i])||0),0)*10)/10):null;
  const total=zones?zones.reduce((a,b)=>a+b,0):0;
  const totalEl=$('#bentoZonesTotal');if(totalEl)totalEl.textContent=total?`${Math.round(total)} мин`:'—';
  const bar=$('#bentoHrZones');if(bar)bar.innerHTML=zones?bentoZoneBar(zones):'';
  const legend=$('#bentoHrZoneLegend');if(legend)legend.innerHTML=zones?bentoZoneLegend(zones):'<span class="muted tiny">Нет данных по зонам</span>';
}
function renderSleepDay(day){
  const box=$('#dashSleepDay'),caption=$('#dashSleepCaption');
  if(!box)return;
  if(!day||!day.sleep_min){box.innerHTML='<div class="sleep-empty">Нет данных о сне за этот день</div>';if(caption)caption.textContent='—';return}
  const deep=day.sleep_deep||0,rem=day.sleep_rem||0,light=Math.max(0,day.sleep_min-deep-rem),total=deep+rem+light||1;
  const part=(m,color)=>m>0?`<i style="width:${(m/total*100).toFixed(2)}%;background:${color}"></i>`:'';
  box.innerHTML=`<div class="sleep-bar">${part(deep,'var(--purple)')}${part(rem,cssColor('--lime'))}${part(light,'var(--pink)')}</div>`
    +`<div class="sleep-legend"><span><i style="background:var(--purple)"></i>Глубокий <b>${fmtMin(deep)}</b></span><span><i style="background:var(--lime)"></i>REM <b>${fmtMin(rem)}</b></span><span><i style="background:var(--pink)"></i>Лёгкий <b>${fmtMin(light)}</b></span></div>`;
  if(caption)caption.textContent=`${fmtMin(day.sleep_min)} · Отбой ${fmtClock(day.sleep_bedtime)} · Подъём ${fmtClock(day.sleep_waketime)}`;
}
async function ensureDayHr(date){
  if(state.dayHrDate===date){renderDayHr(state.dayHr,date);return}
  state.dayHrDate=date;state.dayHr=[];
  renderDayHr([],date);
  try{const data=await api(`/api/day/series?day=${encodeURIComponent(date)}`);if(state.selectedDate!==date)return;state.dayHr=data.heart_rate||[];renderDayHr(state.dayHr,date)}catch{}
}
function renderDayHr(series,date){
  const d=setupCanvas('dashHrChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:38,r:10,t:10,b:24};
  const data=(series||[]).filter(p=>p.value>0);
  if(!data.length){drawEmpty(ctx,w,h,pal,'Нет пульса за этот день');canvas.onmousemove=null;return}
  const vals=data.map(p=>p.value),minY=Math.max(30,Math.floor(Math.min(...vals)/10)*10-10),maxY=Math.ceil(Math.max(...vals)/10)*10+10;
  drawGrid(ctx,pad,w,h,maxY,minY,pal,v=>`${Math.round(v)}`);
  drawXLabels(ctx,pad,w,h,data.map(p=>timeFmt(p.ts)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,xOf=i=>pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW),yOf=v=>pad.t+plotH*(1-(v-minY)/(maxY-minY));
  ctx.strokeStyle=pal.c5;ctx.lineWidth=1.8;ctx.beginPath();data.forEach((p,i)=>{const x=xOf(i),y=yOf(p.value);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();
  if(data.length===1){ctx.fillStyle=pal.c5;ctx.beginPath();ctx.arc(xOf(0),yOf(data[0].value),2.5,0,Math.PI*2);ctx.fill()}
  attachHover(canvas,pad,data.length,i=>`${timeFmt(data[i].ts)} · ${Math.round(data[i].value)} уд/мин`);
}
function movingAvg(arr,win){
  return arr.map((_,i)=>{let sum=0,cnt=0;for(let j=Math.max(0,i-win+1);j<=i;j++){if(arr[j]!=null){sum+=arr[j];cnt++}}return cnt?sum/cnt:null});
}

const tipEl=$('#tip');
let activeChartCanvas=null;
function showTip(x,y,text,rich=false){
  tipEl.classList.toggle('rec-tip-mode',!!rich);
  if(rich)tipEl.innerHTML=text;else tipEl.textContent=text;
  tipEl.style.display='block';
  const r=tipEl.getBoundingClientRect();
  let left=x+12,top=y-r.height-10;
  if(left+r.width>window.innerWidth-8)left=x-r.width-12;
  if(top<8)top=y+14;
  left=Math.min(window.innerWidth-r.width-8,Math.max(8,left));
  tipEl.style.left=Math.max(8,left)+'px';tipEl.style.top=Math.max(8,top)+'px';
}
function hideTip(){tipEl.style.display='none'}
let pinnedRecTip=null;
function recTipPoint(btn){const r=btn.getBoundingClientRect();return[Math.min(window.innerWidth-20,Math.max(20,r.left+r.width/2)),r.top]}
function recTipHtml(key){
  const cfg=REC_TIPS[key];if(!cfg)return '';
  const rows=(cfg.variants||[]).map(v=>`<div class="rec-tip-item"><div class="rec-tip-head"><span class="rec-tip-badge ${esc(v.tone||'')}">${esc(v.label)}</span>${v.range?`<span class="rec-tip-range">${esc(v.range)}</span>`:''}</div>${v.text?`<p class="rec-tip-desc">${esc(v.text)}</p>`:''}</div>`).join('');
  return `<div class="rec-tip"><p class="rec-tip-intro">${esc(cfg.intro)}</p>${rows?`<p class="rec-tip-section">Возможные варианты</p><div class="rec-tip-list">${rows}</div>`:''}</div>`;
}
function showRecTip(btn,pin=false){
  const key=btn.dataset.recTip,text=recTipHtml(key);if(!text)return;
  const [x,y]=recTipPoint(btn);
  showTip(x,y,text,true);btn.setAttribute('aria-expanded','true');
  if(pin)pinnedRecTip=btn;
}
function closeRecTip(){document.querySelectorAll('.rec-info-btn[aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'));pinnedRecTip=null;hideTip()}
document.addEventListener('pointerover',e=>{const btn=e.target.closest?.('.rec-info-btn[data-rec-tip]');if(btn)showRecTip(btn)});
document.addEventListener('pointerout',e=>{const btn=e.target.closest?.('.rec-info-btn[data-rec-tip]');if(btn&&pinnedRecTip!==btn&&!btn.contains(e.relatedTarget))closeRecTip()});
document.addEventListener('focusin',e=>{const btn=e.target.closest?.('.rec-info-btn[data-rec-tip]');if(btn)showRecTip(btn)});
document.addEventListener('focusout',e=>{const btn=e.target.closest?.('.rec-info-btn[data-rec-tip]');if(btn&&pinnedRecTip!==btn)closeRecTip()});
document.addEventListener('click',e=>{const btn=e.target.closest?.('.rec-info-btn[data-rec-tip]');if(btn){if(pinnedRecTip===btn){closeRecTip()}else{closeRecTip();showRecTip(btn,true)}return}if(pinnedRecTip&&!e.target.closest?.('#tip'))closeRecTip()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pinnedRecTip)closeRecTip()});
window.addEventListener('scroll',()=>{if(pinnedRecTip)closeRecTip()},{passive:true});
function ensureGuides(canvas){
  const parent=canvas?.parentElement;if(!parent)return null;
  let v=parent.querySelector(':scope > .chart-guide-v');
  let h=parent.querySelector(':scope > .chart-guide-h');
  if(!v){v=document.createElement('div');v.className='chart-guide-v';parent.appendChild(v)}
  if(!h){h=document.createElement('div');h.className='chart-guide-h';parent.appendChild(h)}
  return{v,h,parent};
}
function hideGuide(canvas){
  const parent=canvas?.parentElement;if(!parent)return;
  const v=parent.querySelector(':scope > .chart-guide-v');
  const h=parent.querySelector(':scope > .chart-guide-h');
  if(v)v.style.display='none';
  if(h)h.style.display='none';
  if(activeChartCanvas===canvas)activeChartCanvas=null;
}
function showGuide(canvas,bounds,gx,gy){
  const g=ensureGuides(canvas);if(!g)return;
  const rect=canvas.getBoundingClientRect(),pRect=g.parent.getBoundingClientRect();
  const ox=rect.left-pRect.left,oy=rect.top-pRect.top;
  const l=bounds.l??0,r=bounds.r??0,t=bounds.t??0,b=bounds.b??0;
  const plotW=Math.max(0,rect.width-l-r),plotH=Math.max(0,rect.height-t-b);
  if(gx!=null&&plotH>0){
    const cx=Math.max(l,Math.min(rect.width-r,gx));
    g.v.style.left=(ox+cx)+'px';g.v.style.top=(oy+t)+'px';g.v.style.height=plotH+'px';g.v.style.display='block';
  }else g.v.style.display='none';
  if(gy!=null&&plotW>0){
    const cy=Math.max(t,Math.min(rect.height-b,gy));
    g.h.style.left=(ox+l)+'px';g.h.style.top=(oy+cy)+'px';g.h.style.width=plotW+'px';g.h.style.display='block';
  }else g.h.style.display='none';
  activeChartCanvas=canvas;
}
function clearChartInteraction(canvas){
  if(!canvas)return;
  hideGuide(canvas);
  canvas.onmousemove=null;canvas.onmouseleave=null;
  canvas.ontouchstart=null;canvas.ontouchmove=null;canvas.ontouchend=null;canvas.onclick=null;
}
function clearActiveChart(canvas=activeChartCanvas){
  if(canvas)hideGuide(canvas);
  hideTip();
}
function bindChartPointer(canvas,handlePoint,onSelect,onLeave){
  let touchState=null,lastTouchTs=0;
  canvas.onmousemove=e=>{
    if(Date.now()-lastTouchTs<450)return;
    handlePoint(e.clientX,e.clientY);
  };
  canvas.onmouseleave=()=>{clearActiveChart(canvas);if(onLeave)onLeave()};
  canvas.ontouchstart=e=>{
    if(e.touches.length!==1)return;
    const t=e.touches[0];
    touchState={x:t.clientX,y:t.clientY,moved:false};
  };
  canvas.ontouchmove=e=>{
    if(!touchState||e.touches.length!==1)return;
    const t=e.touches[0],dx=t.clientX-touchState.x,dy=t.clientY-touchState.y;
    if(Math.hypot(dx,dy)>8)touchState.moved=true;
    if(Math.abs(dx)>Math.abs(dy)*1.2&&Math.abs(dx)>6){
      lastTouchTs=Date.now();
      handlePoint(t.clientX,t.clientY);
    }
  };
  canvas.ontouchend=e=>{
    if(!touchState)return;
    lastTouchTs=Date.now();
    const t=e.changedTouches[0];
    if(!touchState.moved&&t){
      handlePoint(t.clientX,t.clientY);
      if(onSelect)onSelect(t.clientX,t.clientY);
    }
    touchState=null;
  };
  canvas.onclick=e=>{
    if(Date.now()-lastTouchTs<450)return;
    handlePoint(e.clientX,e.clientY);
    if(onSelect)onSelect(e.clientX,e.clientY);
  };
}
if(!window.__ogdGuideListeners){
  window.__ogdGuideListeners=true;
  document.addEventListener('pointerdown',e=>{
    if(activeChartCanvas&&!activeChartCanvas.contains(e.target))clearActiveChart(activeChartCanvas);
  },{passive:true});
  window.addEventListener('scroll',()=>{if(activeChartCanvas)clearActiveChart(activeChartCanvas)},{passive:true});
}

function attachHover(canvas,pad,n,onPoint){
  bindChartPointer(canvas,(clientX,clientY)=>{
    if(!n){clearActiveChart(canvas);return false}
    const rect=canvas.getBoundingClientRect(),rx=clientX-rect.left,ry=clientY-rect.top;
    const plotW=rect.width-pad.l-pad.r;
    if(rx<pad.l||rx>rect.width-pad.r||ry<pad.t||ry>rect.height-pad.b){clearActiveChart(canvas);return false}
    const idx=n===1?0:Math.max(0,Math.min(n-1,Math.round(((rx-pad.l)/plotW)*(n-1))));
    const txt=onPoint(idx);
    if(!txt){clearActiveChart(canvas);return false}
    const gx=pad.l+(n===1?plotW/2:(idx/(n-1))*plotW);
    showGuide(canvas,pad,gx,ry);
    showTip(clientX,clientY,txt);
    return true;
  });
}

function workoutsForPeriod(){
  const source=state.allWorkouts??state.workouts;
  if(state.period==='all'||!state.daily.length)return source;
  const first=state.daily[0].date,last=state.daily.at(-1).date;
  return source.filter(w=>{const date=isoDate(w.start_ts);return date>=first&&date<=last});
}

const SPORT_LABELS={swimming:'Плавание',tennis:'Теннис',snowboarding:'Сноуборд',running:'Бег',walking:'Ходьба',rope:'Скакалка',strength:'Силовая',cycling:'Велотренажёр',other:'Прочее'};
const SPORT_EXACT={
  outdoor_running:'Бег на улице',indoor_running:'Бег на дорожке',running:'Бег',treadmill:'Беговая дорожка',trail_running:'Трейлраннинг',
  outdoor_walking:'Ходьба на улице',indoor_walking:'Ходьба в помещении',walking:'Ходьба',hiking:'Пеший поход',
  pool_swimming:'Плавание в бассейне',open_water_swimming:'Плавание на открытой воде',swimming:'Плавание',
  outdoor_cycling:'Велосипед',indoor_cycling:'Велотренажёр',indoor_riding:'Велотренажёр',cycling:'Велоспорт',spinning:'Спиннинг',
  strength_training:'Силовая тренировка',free_training:'Свободная тренировка',core_training:'Тренировка кора',hiit:'Интервальная тренировка',
  physical_training:'ОФП',upper_limb_training:'Силовая тренировка',fitness:'Фитнес',stretching:'Растяжка',yoga:'Йога',pilates:'Пилатес',
  tennis:'Теннис',table_tennis:'Настольный теннис',badminton:'Бадминтон',snowboarding:'Сноуборд',skiing:'Лыжи',
  rope_skipping:'Скакалка',jump_rope:'Скакалка',elliptical:'Эллипс',rowing:'Гребля',stair_climber:'Степпер',
  sport:'Тренировка',other:'Прочее'
};
function sportCat(w){
  const s=`${w.kind||''} ${w.name||''}`.toLowerCase();
  if(/swim|плав/.test(s))return'swimming';
  if(/tennis|теннис/.test(s))return'tennis';
  if(/snow|сноуборд/.test(s))return'snowboarding';
  if(/run|бег/.test(s))return'running';
  if(/walk|ходьб/.test(s))return'walking';
  if(/rope|скакал/.test(s))return'rope';
  if(/strength|силов|core|офп|physical|gym|зал|free_training|hiit|fitness|upper_limb/.test(s))return'strength';
  if(/ride|cycl|вело|spin/.test(s))return'cycling';
  return'other';
}
function normSportKey(v){return String(v||'').trim().toLowerCase().replace(/[\s-]+/g,'_')}
function sportLabel(w){
  const k1=normSportKey(w.name),k2=normSportKey(w.kind);
  return SPORT_EXACT[k1]||SPORT_EXACT[k2]||SPORT_LABELS[sportCat(w)]||'Тренировка';
}
function workoutTitle(w){return (w.source==='opengym'||w.kind==='opengym')?(w.name||'Силовая тренировка'):sportLabel(w)}
function sourceTags(w){const tags=[];if(w.source==='opengym'||w.kind==='opengym')tags.push('<span class="gym-tag">Open Gym</span>');if(w.source==='import'||w.merged)tags.push(`<span class="gym-tag miband">Mi Fitness${w.mi_count>1?` ×${w.mi_count}`:''}</span>`);return tags.join('')}
function sportColor(cat,pal){return{swimming:pal.c1,tennis:pal.c2,snowboarding:pal.c6,running:pal.c3,walking:pal.c4,rope:pal.c4,strength:pal.c5,cycling:pal.c4,other:pal.c5}[cat]||pal.c5}
function sportChartColor(cat){return{swimming:cssColor('--cyan'),tennis:cssColor('--lime'),snowboarding:cssColor('--blue'),running:cssColor('--amber'),walking:cssColor('--purple'),rope:cssColor('--rope'),strength:cssColor('--pink'),cycling:cssColor('--cycling'),other:cssColor('--foreground')}[cat]||cssColor('--foreground')}
function monthKey(ts){return isoDate(ts).slice(0,7)}

function renderSteps(rows){
  const d=setupCanvas('activityChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:46,r:10,t:10,b:24};
  const data=rows.filter(r=>r.steps!=null);
  if(!data.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  const vals=data.map(r=>r.steps),avg=movingAvg(vals,14);
  const maxY=Math.max(10000,Math.ceil(Math.max(...vals,1000)/2000)*2000);
  drawGrid(ctx,pad,w,h,maxY,0,pal,v=>v>=1000?`${Math.round(v/1000)}k`:`${Math.round(v)}`);
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,barW=Math.min(28,Math.max(1.5,plotW/Math.max(1,data.length)*0.72));
  data.forEach((r,i)=>{
    const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW)-barW/2,bh=(r.steps/maxY)*plotH;
    ctx.fillStyle=r.steps>=10000?pal.c1:cssColor('--border-strong');ctx.globalAlpha=r.steps>=10000?0.65:0.9;ctx.fillRect(x,pad.t+plotH-bh,barW,bh);
  });
  ctx.globalAlpha=1;
  const gy=pad.t+plotH*(1-10000/maxY);
  ctx.save();ctx.setLineDash([4,4]);ctx.strokeStyle=pal.c2;ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(pad.l,gy);ctx.lineTo(w-pad.r,gy);ctx.stroke();ctx.restore();
  ctx.strokeStyle=pal.c3;ctx.lineWidth=2;ctx.beginPath();
  avg.forEach((v,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW),y=pad.t+plotH*(1-v/maxY);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
  ctx.stroke();
  attachHover(canvas,pad,data.length,i=>{const r=data[i];return`${fmtDate(r.date)}\nШаги: ${fmt(r.steps)} (цель 10 000)\nСр. 14 дн.: ${fmt(Math.round(avg[i]||0))}\nАктивные калории: ${r.calories!=null?fmt(r.calories)+' ккал':'—'}`});
}

function renderHeatmap(){
  const daily=state.heatDaily.length?state.heatDaily:state.daily;
  const wos=state.heatWorkouts.length?state.heatWorkouts:(state.allWorkouts??state.workouts);
  const lastIso=daily.at(-1)?.date||isoDate(Math.floor(Date.now()/1000));
  const end=new Date(lastIso+'T12:00:00Z');
  const start=new Date(end.getTime()-364*86400000);
  start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
  const cells=[];
  for(let dt=new Date(start);dt<=end;dt.setUTCDate(dt.getUTCDate()+1)){
    const iso=dt.toISOString().slice(0,10);
    cells.push({iso,col:Math.floor((dt-start)/(7*86400000)),row:(dt.getUTCDay()+6)%7,d:new Date(dt)});
  }
  const cols=(cells.length?cells[cells.length-1].col:52)+1;
  const gap=2,left=22,top=16;
  const avail=Math.max(240,($('#heatmapChart').parentElement.clientWidth||320)-4);
  const size=Math.max(3,Math.min(9.5,(avail-left)/Math.max(1,cols)-gap));
  const d=setupCanvas('heatmapChart');if(!d)return;
  const{ctx}=d,pal=palette();
  const labelSize=Math.max(7.5,Math.min(9.5,size));
  const byDay=new Map(daily.map(r=>[r.date,r])),woByDay=new Map();
  wos.forEach(w=>{const day=isoDate(w.start_ts);if(!woByDay.has(day))woByDay.set(day,[]);woByDay.get(day).push(w)});
  ctx.fillStyle=pal.muted;ctx.font=labelSize+'px sans-serif';
  ['Пн','','Ср','','Пт','','Вс'].forEach((lbl,r)=>{if(lbl)ctx.fillText(lbl,0,top+r*(size+gap)+8)});
  const MONTHS=['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
  let lastMonth=-1;
  cells.forEach(c=>{
    if(c.row===0&&c.d.getUTCMonth()!==lastMonth){lastMonth=c.d.getUTCMonth();ctx.fillStyle=pal.muted;ctx.fillText(MONTHS[lastMonth],left+c.col*(size+gap),10)}
    const x=left+c.col*(size+gap),y=top+c.row*(size+gap);
    let alpha=0.08,color=pal.muted;
    if(state.hm==='steps'){
      const s=byDay.get(c.iso)?.steps||0;
      if(s>0){color=pal.c2;alpha=s>=10000?1:s>=7500?0.72:s>=5000?0.45:0.22}
    }else{
      const ws=woByDay.get(c.iso)||[];
      if(ws.length){const mins=ws.reduce((a,b)=>a+(b.duration_s||0)/60,0);color=pal.c1;alpha=mins>=60?1:mins>=35?0.7:0.42}
    }
    ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(x,y,size,size,2);else ctx.rect(x,y,size,size);
    ctx.fill();
  });
  ctx.globalAlpha=1;
  const canvas=d.canvas;
  bindChartPointer(canvas,(clientX,clientY)=>{
    const rect=canvas.getBoundingClientRect(),rx=clientX-rect.left,ry=clientY-rect.top;
    const col=Math.floor((rx-left)/(size+gap)),row=Math.floor((ry-top)/(size+gap));
    const cell=cells.find(c=>c.col===col&&c.row===row);
    if(!cell){clearActiveChart(canvas);return false}
    const dr=byDay.get(cell.iso),ws=woByDay.get(cell.iso)||[];
    const lines=[fmtDate(cell.iso)];
    if(dr?.steps!=null)lines.push(`Шаги: ${fmt(dr.steps)}`);
    if(ws.length)lines.push('Тренировки: '+ws.map(w=>`${workoutTitle(w)} (${Math.round((w.duration_s||0)/60)} мин)`).join(', '));
    if(lines.length===1)lines.push('Нет данных');
    const gridW=cols*(size+gap)-gap,gridH=7*(size+gap)-gap;
    const gx=left+col*(size+gap)+size/2,gy=top+row*(size+gap)+size/2;
    showGuide(canvas,{l:left,r:Math.max(0,rect.width-left-gridW),t:top,b:Math.max(0,rect.height-top-gridH)},gx,gy);
    showTip(clientX,clientY,lines.join('\n'));
    return true;
  });
}

function renderWeekday(rows,wos){
  const d=setupCanvas('weekdayChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:34,r:26,t:10,b:22};
  const names=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const sSum=Array(7).fill(0),sCnt=Array(7).fill(0),wCnt=Array(7).fill(0);
  rows.forEach(r=>{if(r.steps>0){const idx=(new Date(r.date+'T12:00:00Z').getUTCDay()+6)%7;sSum[idx]+=r.steps;sCnt[idx]++}});
  wos.forEach(x=>{const idx=(new Date(isoDate(x.start_ts)+'T12:00:00Z').getUTCDay()+6)%7;wCnt[idx]++});
  const avgs=sSum.map((s,i)=>sCnt[i]?Math.round(s/sCnt[i]):0);
  const maxS=Math.max(8000,Math.ceil(Math.max(...avgs,1000)/2000)*2000),maxW=Math.max(4,Math.max(...wCnt));
  drawGrid(ctx,pad,w,h,maxS,0,pal,v=>`${Math.round(v/1000)}k`);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,step=plotW/7,bw=Math.min(22,step*0.42);
  names.forEach((n,i)=>{
    const cx=pad.l+i*step+step/2,h1=(avgs[i]/maxS)*plotH,h2=(wCnt[i]/maxW)*plotH;
    ctx.fillStyle=pal.c1;ctx.globalAlpha=0.72;ctx.fillRect(cx-bw-1,pad.t+plotH-h1,bw,h1);
    ctx.fillStyle=pal.c2;ctx.globalAlpha=0.85;ctx.fillRect(cx+1,pad.t+plotH-h2,bw*0.75,h2);
    ctx.globalAlpha=1;ctx.fillStyle=pal.muted;ctx.font='10.5px sans-serif';ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText(n,cx,h-pad.b+5);
  });
  bindChartPointer(canvas,(clientX,clientY)=>{
    const rect=canvas.getBoundingClientRect(),rx=clientX-rect.left,ry=clientY-rect.top;
    const idx=Math.floor((rx-pad.l)/step);
    if(idx<0||idx>6||ry<pad.t||ry>rect.height-pad.b){clearActiveChart(canvas);return false}
    showGuide(canvas,pad,pad.l+idx*step+step/2,ry);
    showTip(clientX,clientY,`${names[idx]}\nСр. шаги: ${fmt(avgs[idx])}\nТренировок: ${wCnt[idx]}`);
    return true;
  });
}

function renderSports(wos){
  const el=$('#sportBreakdown');if(!el)return;
  const sub=$('#sportSub');
  const groups=new Map();
  wos.forEach(w=>{
    const cat=sportCat(w);
    const known=cat!=='other';
    const key=known?cat:`other:${normSportKey(w.kind||w.name||'other')}`;
    const label=known?(SPORT_LABELS[cat]||'Прочее'):(sportLabel(w)||'Прочее');
    const g=groups.get(key)||{label,count:0,min:0};
    g.count++;g.min+=(w.duration_s||0)/60;groups.set(key,g);
  });
  const rows=[...groups.entries()].sort((a,b)=>b[1].count-a[1].count||b[1].min-a[1].min).slice(0,6);
  const totalMin=wos.reduce((s,w)=>s+(w.duration_s||0)/60,0);
  if(sub)sub.textContent=wos.length?`${wos.length} трен. · ${Math.round(totalMin/60)} ч`:'';
  if(!rows.length){el.innerHTML='<div class="empty">Нет тренировок за период</div>';return}
  const max=rows[0][1].count,pal=palette(),cols=[pal.c1,pal.c2,pal.c3,pal.c4,pal.c6,pal.c5];
  el.innerHTML=rows.map(([key,g],i)=>`<div class="sport-row"><span class="sport-name">${esc(g.label)}</span><div class="sport-track"><i style="width:${Math.max(4,g.count/max*100)}%;background:${cols[i%cols.length]}"></i></div><span class="sport-value">${g.count} · ${(g.min/60).toFixed(1)} ч</span></div>`).join('');
}

function renderMonthlyWorkouts(){
  const d=setupCanvas('monthlyWorkoutsChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:32,r:8,t:10,b:24};
  const wos=workoutsForPeriod();
  if(!wos.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  const latest=wos.reduce((a,x)=>Math.max(a,x.start_ts),0),anchor=monthKey(latest),[ay,am]=anchor.split('-').map(Number);
  const months=Array.from({length:12},(_,i)=>{const n=ay*12+(am-1)-(11-i),y=Math.floor(n/12),m=n%12+1;return`${y}-${String(m).padStart(2,'0')}`});
  const counts=months.map(m=>wos.filter(x=>monthKey(x.start_ts)===m).length);
  const maxY=Math.max(4,Math.ceil(Math.max(...counts)/4)*4);
  drawGrid(ctx,pad,w,h,maxY,0,pal,v=>`${Math.round(v)}`);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,step=plotW/12,bw=Math.min(26,Math.max(4,step*0.68));
  months.forEach((m,i)=>{
    const x=pad.l+i*step+(step-bw)/2,val=counts[i];
    if(val){const bh=(val/maxY)*plotH;ctx.fillStyle=pal.c1;ctx.globalAlpha=0.72;ctx.fillRect(x,pad.t+plotH-bh,bw,bh);ctx.globalAlpha=1}
    if(i%2===0){ctx.fillStyle=pal.muted;ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText(m.slice(5)+'.'+m.slice(2,4),x+bw/2,h-pad.b+5)}
  });
  bindChartPointer(canvas,(clientX,clientY)=>{
    const rect=canvas.getBoundingClientRect(),rx=clientX-rect.left,ry=clientY-rect.top;
    const idx=Math.floor((rx-pad.l)/step);
    if(idx<0||idx>=months.length||ry<pad.t||ry>rect.height-pad.b){clearActiveChart(canvas);return false}
    showGuide(canvas,pad,pad.l+idx*step+step/2,ry);
    showTip(clientX,clientY,`${months[idx]}\nТренировок: ${counts[idx]}`);
    return true;
  });
}

const SWIM_STYLES={0:'Смешанный',1:'Брасс',2:'Вольный',3:'На спине',4:'Баттерфляй',5:'Комплексный'};
function swimStyle(w){if(!w||sportCat(w)!=='swimming')return null;const p=w.main_posture??w.raw?.main_posture;if(p===null||p===undefined||p==='')return null;return SWIM_STYLES[Number(p)]||null}
function swimPaceSec(s){
  if(s.avg_pace>0)return s.avg_pace;
  if(s.distance_m>0&&s.duration_s>0)return s.duration_s/(s.distance_m/100);
  return null;
}
function fmtSwimPaceSec(sec){
  const n=Number(sec);if(!Number.isFinite(n)||n<=0)return'—';
  const m=Math.floor(n/60),ss=Math.round(n%60);
  return`${m}'${String(ss%60).padStart(2,'0')}"/100м`;
}
function renderZones(wos){
  const d=setupCanvas('zonesChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:36,r:8,t:10,b:24};
  const groups=new Map();
  wos.forEach(x=>{
    if(!x.zones||!x.zones.length)return;
    const total=x.zones.reduce((a,b)=>a+b,0);if(total<=0)return;
    const cat=sportCat(x),g=groups.get(cat)||[0,0,0,0];
    g[0]+=x.zones[0]/60;g[1]+=x.zones[1]/60;g[2]+=x.zones[2]/60;g[3]+=(x.zones[3]+x.zones[4])/60;groups.set(cat,g);
  });
  const keys=[...groups.keys()].filter(k=>groups.get(k).reduce((a,b)=>a+b,0)>0.05).sort((a,b)=>groups.get(b).reduce((s,v)=>s+v,0)-groups.get(a).reduce((s,v)=>s+v,0));
  if(!keys.length){drawEmpty(ctx,w,h,pal,'Нет данных о пульсовых зонах');canvas.onmousemove=null;return}
  const totals=keys.map(k=>groups.get(k).reduce((a,b)=>a+b,0)),maxY=Math.max(2,Math.ceil(Math.max(...totals)/2)*2);
  drawGrid(ctx,pad,w,h,maxY,0,pal,v=>`${v.toFixed(0)}ч`);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,step=plotW/keys.length,bw=Math.min(44,step*0.56),zCols=[pal.c6,pal.c2,pal.c3,pal.c5];
  keys.forEach((k,i)=>{
    const x=pad.l+i*step+(step-bw)/2;let y=pad.t+plotH;
    groups.get(k).forEach((val,zi)=>{if(!val)return;const bh=(val/maxY)*plotH;ctx.fillStyle=zCols[zi];ctx.fillRect(x,y-bh,bw,bh);y-=bh});
    ctx.fillStyle=pal.muted;ctx.font='10.5px sans-serif';ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText(SPORT_LABELS[k]||'Прочее',x+bw/2,h-pad.b+5);
  });
  bindChartPointer(canvas,(clientX,clientY)=>{
    const rect=canvas.getBoundingClientRect(),rx=clientX-rect.left,ry=clientY-rect.top;
    const idx=Math.floor((rx-pad.l)/step);
    if(idx<0||idx>=keys.length||ry<pad.t||ry>rect.height-pad.b){clearActiveChart(canvas);return false}
    const k=keys[idx],g=groups.get(k);
    showGuide(canvas,pad,pad.l+idx*step+step/2,ry);
    showTip(clientX,clientY,`${SPORT_LABELS[k]||'Прочее'}\nРазминка: ${g[0].toFixed(1)} ч\nЖиросжигание: ${g[1].toFixed(1)} ч\nАэробная: ${g[2].toFixed(1)} ч\nАнаэробная+: ${g[3].toFixed(1)} ч`);
    return true;
  });
}

function renderSleep(rows,id='sleepStagesChart'){
  const d=setupCanvas(id);if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:38,r:10,t:10,b:24};
  const data=rows.filter(r=>r.sleep_min>0&&r.sleep_min<=960);
  if(!data.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  const hrs=data.map(r=>r.sleep_min/60),avg=movingAvg(hrs,14),maxY=Math.max(8,Math.ceil(Math.max(...hrs)));
  drawGrid(ctx,pad,w,h,maxY,0,pal,v=>`${v.toFixed(0)}ч`);
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,barW=Math.min(28,Math.max(1.5,plotW/data.length*0.72));
  data.forEach((r,i)=>{
    const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW)-barW/2;let y=pad.t+plotH;
    const deep=(r.sleep_deep||0)/3600,rem=(r.sleep_rem||0)/3600,light=Math.max(0,r.sleep_min/60-deep-rem);
    [[deep,pal.c4],[rem,pal.c6],[light,pal.c1]].forEach(([m,col])=>{if(!m)return;const bh=(m/maxY)*plotH;ctx.fillStyle=col;ctx.globalAlpha=0.72;ctx.fillRect(x,y-bh,barW,bh);y-=bh});
  });
  ctx.globalAlpha=1;
  ctx.strokeStyle=pal.c3;ctx.lineWidth=2;ctx.beginPath();
  avg.forEach((v,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW),y=pad.t+plotH*(1-v/maxY);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
  ctx.stroke();
  attachHover(canvas,pad,data.length,i=>{const r=data[i];const deep=(r.sleep_deep||0)/60,rem=(r.sleep_rem||0)/60,light=Math.max(0,r.sleep_min-deep-rem);return`${fmtDate(r.date)} · Сон: ${fmtMin(r.sleep_min)}\nГлуб: ${fmtMin(deep)} · REM: ${fmtMin(rem)} · Лёгк: ${fmtMin(light)}`});
}

function bedHour(r){const h=r.sleep_bedtime;if(h==null)return null;return h<12?h+24:h}
function wakeHour(r){const h=r.sleep_waketime;if(h==null)return null;let wake=h<12?h+24:h;const bed=bedHour(r);if(bed!=null&&wake<=bed)wake+=24;return wake}

function renderSleepSchedule(rows){
  const d=setupCanvas('sleepScheduleChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:42,r:10,t:10,b:24};
  const data=rows.filter(r=>{const b=bedHour(r),w=wakeHour(r);return b!=null&&w!=null&&r.sleep_min>0&&r.sleep_min<=960&&w>b&&w-b<=16});
  if(!data.length){drawEmpty(ctx,w,h,pal,'Нет данных о режиме сна');canvas.onmousemove=null;return}
  const minY=21,maxY=37;
  drawGrid(ctx,pad,w,h,maxY,minY,pal,v=>fmtClock(v));
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,yOf=v=>pad.t+plotH*(1-Math.max(0,Math.min(1,(v-minY)/(maxY-minY))));
  ctx.strokeStyle=pal.border;ctx.lineWidth=1.4;
  data.forEach((r,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW);ctx.beginPath();ctx.moveTo(x,yOf(bedHour(r)));ctx.lineTo(x,yOf(wakeHour(r)));ctx.stroke()});
  const bedAvg=movingAvg(data.map(r=>bedHour(r)),14),wakeAvg=movingAvg(data.map(r=>wakeHour(r)),14);
  [[bedAvg,pal.c4],[wakeAvg,pal.c3]].forEach(([arr,col])=>{ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();arr.forEach((v,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW);if(i===0)ctx.moveTo(x,yOf(v));else ctx.lineTo(x,yOf(v))});ctx.stroke()});
  attachHover(canvas,pad,data.length,i=>{const r=data[i];return`${fmtDate(r.date)}\nОтбой: ${fmtClock(bedHour(r))} · Подъём: ${fmtClock(wakeHour(r))}`});
}

function renderHr(rows,id='hrChart'){
  const d=setupCanvas(id);if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:38,r:10,t:10,b:24};
  const data=rows.filter(r=>r.hr_avg>0||r.rhr>0);
  if(!data.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  const vals=data.flatMap(r=>[r.hr_min,r.hr_max,r.hr_avg,r.rhr].filter(v=>v>0));
  const minY=Math.max(35,Math.floor(Math.min(...vals)/10)*10-10),maxY=Math.ceil(Math.max(...vals)/10)*10+10;
  drawGrid(ctx,pad,w,h,maxY,minY,pal,v=>`${Math.round(v)}`);
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,yOf=v=>pad.t+plotH*(1-(v-minY)/(maxY-minY));
  ctx.strokeStyle=pal.border;ctx.lineWidth=1.2;
  data.forEach((r,i)=>{if(!r.hr_min||!r.hr_max)return;const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW);ctx.beginPath();ctx.moveTo(x,yOf(r.hr_min));ctx.lineTo(x,yOf(r.hr_max));ctx.stroke()});
  const avgPts=[],rhrPts=[];
  data.forEach((r,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW);if(r.hr_avg)avgPts.push([x,yOf(r.hr_avg)]);if(r.rhr)rhrPts.push([x,yOf(r.rhr)])});
  ctx.strokeStyle=pal.c5;ctx.lineWidth=1.8;ctx.beginPath();avgPts.forEach(([x,y],i)=>{if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();
  if(avgPts.length===1){ctx.fillStyle=pal.c5;ctx.beginPath();ctx.arc(avgPts[0][0],avgPts[0][1],2.5,0,Math.PI*2);ctx.fill()}
  ctx.strokeStyle=pal.c2;ctx.lineWidth=2;ctx.beginPath();rhrPts.forEach(([x,y],i)=>{if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();
  if(rhrPts.length===1){ctx.fillStyle=pal.c2;ctx.beginPath();ctx.arc(rhrPts[0][0],rhrPts[0][1],2.5,0,Math.PI*2);ctx.fill()}
  attachHover(canvas,pad,data.length,i=>{const r=data[i];return`${fmtDate(r.date)}\nСр. пульс: ${r.hr_avg?Math.round(r.hr_avg):'—'} (мин ${r.hr_min?Math.round(r.hr_min):'—'} / макс ${r.hr_max?Math.round(r.hr_max):'—'})`+(r.rhr?`\nПульс покоя (RHR): ${Math.round(r.rhr)}`:'')});
}

function renderStress(rows){
  const d=setupCanvas('stressChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:38,r:10,t:10,b:24};
  const data=rows.filter(r=>r.stress_avg>0||r.spo2_avg>0);
  if(!data.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  drawGrid(ctx,pad,w,h,100,0,pal,v=>`${Math.round(v)}`);
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,yOf=v=>pad.t+plotH*(1-v/100);
  [['stress_avg',pal.c3],['spo2_avg',pal.c6]].forEach(([key,col])=>{
    const pts=[];
    data.forEach((r,i)=>{if(!r[key])return;const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW);pts.push([x,yOf(r[key])])});
    ctx.strokeStyle=col;ctx.lineWidth=1.8;ctx.beginPath();pts.forEach(([x,y],i)=>{if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();
    if(pts.length===1){ctx.fillStyle=col;ctx.beginPath();ctx.arc(pts[0][0],pts[0][1],2.5,0,Math.PI*2);ctx.fill()}
  });
  attachHover(canvas,pad,data.length,i=>{const r=data[i];return`${fmtDate(r.date)}`+(r.stress_avg?`\nСтресс ср: ${Math.round(r.stress_avg)}`:'')+(r.spo2_avg?`\nSpO2 ср: ${r.spo2_avg.toFixed(1)}%`:'')});
}

function renderCal(rows,wos){
  const d=setupCanvas('calChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:42,r:32,t:10,b:24};
  const data=rows.filter(r=>r.calories!=null);
  if(!data.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  const loadByDay=new Map(),woCount=new Map();
  wos.forEach(w=>{const day=isoDate(w.start_ts);if(w.load!=null)loadByDay.set(day,(loadByDay.get(day)||0)+w.load);woCount.set(day,(woCount.get(day)||0)+1)});
  const cals=data.map(r=>r.calories||0),maxC=Math.max(500,Math.ceil(Math.max(...cals,100)/250)*250);
  drawGrid(ctx,pad,w,h,maxC,0,pal,v=>`${Math.round(v)}`);
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,barW=Math.min(28,Math.max(1.5,plotW/data.length*0.7));
  data.forEach((r,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW)-barW/2,bh=((r.calories||0)/maxC)*plotH;ctx.fillStyle=pal.c3;ctx.globalAlpha=0.55;ctx.fillRect(x,pad.t+plotH-bh,barW,bh)});
  ctx.globalAlpha=1;
  const loads=data.map(r=>loadByDay.get(r.date)||0),maxL=Math.max(...loads);
  if(maxL>0){
    ctx.fillStyle=pal.c1;ctx.font='10px ui-monospace,monospace';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(`${Math.round(maxL)}`,w-pad.r+4,pad.t+4);
    ctx.strokeStyle=pal.c1;ctx.lineWidth=1.6;ctx.beginPath();
    loads.forEach((v,i)=>{const x=pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW),y=pad.t+plotH*(1-v/maxL);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
    ctx.stroke();
  }
  attachHover(canvas,pad,data.length,i=>{const r=data[i];return`${fmtDate(r.date)}\nАктивные калории: ${fmt(r.calories||0)} ккал\nНагрузка устройства: ${Math.round(loads[i])} TL\nТренировок: ${woCount.get(r.date)||0}`});
}

function renderWeight(rows){
  const d=setupCanvas('weightChart');if(!d)return;
  const{canvas,ctx,w,h}=d,pal=palette(),pad={l:40,r:10,t:10,b:24};
  let data=rows.filter(r=>r.weight!=null);
  if(!data.length)data=state.heatDaily.filter(r=>r.weight!=null);
  if(!data.length){drawEmpty(ctx,w,h,pal);canvas.onmousemove=null;return}
  const ws=data.map(r=>r.weight),minW=Math.floor(Math.min(...ws)-1),maxW=Math.ceil(Math.max(...ws)+1);
  drawGrid(ctx,pad,w,h,maxW,minW,pal,v=>`${v.toFixed(0)}`);
  drawXLabels(ctx,pad,w,h,data.map(r=>fmtDate(r.date)),pal);
  const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b,xOf=i=>pad.l+(data.length===1?plotW/2:(i/(data.length-1))*plotW),yOf=v=>pad.t+plotH*(1-(v-minW)/(maxW-minW));
  ctx.strokeStyle=pal.c2;ctx.lineWidth=2;ctx.beginPath();data.forEach((r,i)=>{if(i===0)ctx.moveTo(xOf(i),yOf(r.weight));else ctx.lineTo(xOf(i),yOf(r.weight))});ctx.stroke();
  data.forEach((r,i)=>{ctx.fillStyle=pal.c2;ctx.beginPath();ctx.arc(xOf(i),yOf(r.weight),2.5,0,Math.PI*2);ctx.fill()});
  attachHover(canvas,pad,data.length,i=>`${fmtDate(data[i].date)}\nВес: ${data[i].weight.toFixed(1)} кг`);
}

function renderRecords(rows,wos){
  const el=$('#records');if(!el)return;
  const bestSteps=rows.filter(r=>r.steps>0).reduce((b,r)=>!b||r.steps>b.steps?r:b,null);
  const longest=wos.reduce((b,w)=>!b||w.duration_s>b.duration_s?w:b,null);
  const longestName=longest?workoutTitle(longest):'';
  const bestSleep=rows.filter(r=>r.sleep_min>0&&r.sleep_min<=960).reduce((b,r)=>!b||r.sleep_min>b.sleep_min?r:b,null);
  const lowRhr=rows.filter(r=>r.rhr>0).reduce((b,r)=>!b||r.rhr<b.rhr?r:b,null);
  const maxCal=rows.filter(r=>r.calories>0).reduce((b,r)=>!b||r.calories>b.calories?r:b,null);
  const cards=[
    bestSteps?{k:'Максимум шагов',v:fmt(bestSteps.steps),d:fmtDate(bestSteps.date)}:null,
    longest?{k:'Самая долгая трен.',v:`${Math.round((longest.duration_s||0)/60)} мин`,d:`${esc(longestName)} · ${fmtDate(isoDate(longest.start_ts))}`}:null,
    bestSleep?{k:'Самый долгий сон',v:fmtMin(bestSleep.sleep_min),d:fmtDate(bestSleep.date)}:null,
    lowRhr?{k:'Минимальный RHR',v:`${Math.round(lowRhr.rhr)} уд/мин`,d:fmtDate(lowRhr.date)}:null,
    maxCal?{k:'Максимум калорий',v:`${fmt(maxCal.calories)} ккал`,d:fmtDate(maxCal.date)}:null,
  ].filter(Boolean);
  el.innerHTML=cards.length?cards.map(c=>`<div class="rec"><div class="rec-k">${c.k}</div><div class="rec-v">${c.v}</div><div class="rec-d">${c.d}</div></div>`).join(''):'<div class="empty">Нет данных за период</div>';
}

let statsChartObserver=null,statsChartToken=0;
function renderAnalytics(){
  const rows=state.daily,wos=workoutsForPeriod();
  renderKpis(rows,wos);
  renderSports(wos);
  renderRecords(rows,wos);
  const jobs=[
    ['activityChart',()=>renderSteps(rows)],
    ['heatmapChart',()=>renderHeatmap()],
    ['weekdayChart',()=>renderWeekday(rows,wos)],
    ['monthlyWorkoutsChart',()=>renderMonthlyWorkouts()],
    ['zonesChart',()=>renderZones(wos)],
    ['sleepStagesChart',()=>renderSleep(rows)],
    ['sleepScheduleChart',()=>renderSleepSchedule(rows)],
    ['hrChart',()=>renderHr(rows)],
    ['stressChart',()=>renderStress(rows)],
    ['calChart',()=>renderCal(rows,wos)],
    ['weightChart',()=>renderWeight(rows)],
  ];
  if(statsChartObserver){statsChartObserver.disconnect();statsChartObserver=null}
  const token=++statsChartToken;
  if(!('IntersectionObserver' in window)){jobs.forEach(([,fn])=>fn());return}
  const pending=new Map();
  jobs.forEach(([id,fn])=>{const canvas=document.getElementById(id),host=canvas?.closest('.panel')||canvas;if(host)pending.set(host,fn)});
  const run=fn=>{if(token!==statsChartToken)return;requestAnimationFrame(()=>{if(token!==statsChartToken)return;try{fn()}catch(err){console.error(err)}})};
  statsChartObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      const fn=pending.get(entry.target);if(!fn)return;
      pending.delete(entry.target);statsChartObserver?.unobserve(entry.target);run(fn);
    });
  },{rootMargin:'180px 0px'});
  pending.forEach((fn,host)=>statsChartObserver.observe(host));
}

async function loadWorkouts(){
  if(state.workoutsPromise)return state.workoutsPromise;
  state.workoutsPromise=(async()=>{
    try{
      const data=await api('/api/workouts?period=all');
      state.allWorkouts=data.workouts||[];
      state.workouts=state.allWorkouts;
      state.heatWorkouts=state.allWorkouts;
      state.workoutsLoaded=true;
      state.woHeatScrollRight=true;
      if(state.view==='workouts')renderWorkoutHistory();
      if(state.view==='dashboard'&&state.heatDaily.length)renderDailyDashboard();
      if(state.view==='statistics'&&state.statsLoadedPeriod===state.period&&!state.statsPromise)renderAnalytics();
      if(state.view==='workout'&&state.activeWorkout)renderWorkoutPage(state.activeWorkout);
    }catch(err){notice(err.message||'Не удалось загрузить тренировки',true)}
    finally{state.workoutsPromise=null;setViewLoading('workouts',false)}
  })();
  return state.workoutsPromise;
}

const SPORT_SVGS={
  swimming:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="16" cy="6.5" r="2"/><path d="M4.5 13.5l4.5-3 4 2.5 3.5-2.8 3.5 1.8"/><path d="M3 17.2c1.5 1.1 3 1.1 4.5 0s3-1.1 4.5 0 3 1.1 4.5 0 3-1.1 4.5 0"/><path d="M3 20.4c1.5 1.1 3 1.1 4.5 0s3-1.1 4.5 0 3 1.1 4.5 0 3-1.1 4.5 0"/></svg>',
  tennis:'<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="14" cy="9" rx="5" ry="6" transform="rotate(45 14 9)"/><path d="M11 9h6M14 6v6M9.8 13.2L4.5 18.5M4 19l1.8-1.8"/><circle cx="19" cy="18.5" r="2.2"/></svg>',
  snowboarding:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="5.5" r="2"/><path d="M6.5 10.5l5-2 5 1M11.5 8.5l-1 4-2 4M10.5 12.5l3.5 2.5"/><path d="M5 17.8l13-3.8"/></svg>',
  running:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="14.5" cy="5" r="2"/><path d="M7.5 10.5l3-2 2.5.2 2.8 2.8 2.7-1M13 8.7l-2 4.3 3.5 2.5-1 4.5M11 13l-3.5 3-3 .5"/></svg>',
  walking:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 13.2c-1.4 0-2.3-1-2.3-2.9C5.2 7.8 6.4 6 7.8 6s2.3 1.8 2.3 4.3c0 1.9-.7 2.9-2.6 2.9zM6.3 15.3h2.6v1.2c0 .7-.6 1.3-1.3 1.3s-1.3-.6-1.3-1.3v-1.2z"/><path d="M16.2 16.5c-1.4 0-2.3-1-2.3-2.9 0-2.5 1.2-4.3 2.6-4.3s2.3 1.8 2.3 4.3c0 1.9-.7 2.9-2.6 2.9zM15 18.6h2.6v1.2c0 .7-.6 1.3-1.3 1.3s-1.3-.6-1.3-1.3v-1.2z"/></svg>',
  rope:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.2" r="1.8"/><path d="M12 7.5v5l-2.3 3.3M12 12.5l2.3 3.3M8.2 10.2h7.6"/><path d="M8.2 10.2C5.2 16.2 7.5 20.5 12 20.5s6.8-4.3 3.8-10.3"/></svg>',
  strength:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12h11"/><rect x="4" y="8" width="2.5" height="8" rx=".9"/><rect x="2" y="9.5" width="2" height="5" rx=".7"/><rect x="17.5" y="8" width="2.5" height="8" rx=".9"/><rect x="20" y="9.5" width="2" height="5" rx=".7"/></svg>',
  cycling:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="16.5" r="3.5"/><circle cx="18" cy="16.5" r="3.5"/><path d="M6 16.5h5.5l4-6h-5l-4.5 6M10.5 10.5l1 6M15.5 10.5l2.5 6M8.2 9.2h2.8M14.5 8.5h2.5l-1.5 2"/></svg>',
  other:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3.5l2.5-6 4 12 2.5-6H21"/></svg>'
};
function sportIconCat(kind,w){
  const cat=w?sportCat(w):'';
  if(cat&&cat!=='other')return cat;
  const k=String(kind||'').toLowerCase();
  if(k.includes('swim'))return'swimming';
  if(k.includes('tennis')||k.includes('badminton'))return'tennis';
  if(k.includes('snow')||k.includes('ski'))return'snowboarding';
  if(k.includes('run')||k.includes('treadmill'))return'running';
  if(k.includes('walk')||k.includes('hik'))return'walking';
  if(k.includes('rope'))return'rope';
  if(k.includes('strength')||k.includes('opengym')||k.includes('core')||k.includes('physical')||k.includes('upper_limb')||k.includes('fitness'))return'strength';
  if(k.includes('cycl')||k.includes('rid')||k.includes('spin'))return'cycling';
  return'other';
}
function sportIcon(kind,w){return SPORT_SVGS[sportIconCat(kind,w)]||SPORT_SVGS.other}
const WO_PERIODS=[['year','Год'],['3m','3 месяца'],['month','Месяц'],['week','Неделя'],['day','День'],['all','Весь период']];
const WO_FILTER_SPORTS=[['swimming','Плавание'],['tennis','Теннис'],['snowboarding','Сноуборд'],['running','Бег'],['walking','Ходьба'],['rope','Скакалка'],['strength','Силовая'],['cycling','Велосипед'],['other','Прочее']];
const WO_FILTER_SYSTEMS=[['opengym','Open Gym'],['xiaomi','Mi Fitness']];
function workoutSystems(w){
  const systems=[];
  if(w.source==='opengym'||w.kind==='opengym'||w.gym)systems.push('opengym');
  if(w.source==='import'||w.merged||w.mi_count)systems.push('xiaomi');
  return systems;
}
function allWorkoutHistory(){return state.allWorkouts??state.workouts??[]}
function filterBySportsSystems(rows){
  let out=rows;
  if(state.woSports.length)out=out.filter(w=>state.woSports.includes(sportCat(w)));
  if(state.woSystems.length)out=out.filter(w=>workoutSystems(w).some(s=>state.woSystems.includes(s)));
  return out;
}
function workoutPeriodStart(){
  const today=isoDate(Math.floor(Date.now()/1000));
  const days={day:1,week:7,month:30,'3m':90,year:365}[state.woPeriod];
  let startIso;
  if(days)startIso=shiftIso(today,-(days-1));
  else{
    const first=allWorkoutHistory().reduce((m,w)=>{const d=isoDate(w.start_ts);return !m||d<m?d:m},'');
    startIso=first||shiftIso(today,-89);
  }
  const grid=new Date(`${startIso}T12:00:00Z`);
  grid.setUTCDate(grid.getUTCDate()-((grid.getUTCDay()+6)%7));
  return{today,startIso,gridStartIso:grid.toISOString().slice(0,10)};
}
function workoutHistoryRows(){
  const all=allWorkoutHistory();
  let rows=filterBySportsSystems(all);
  const{startIso}=workoutPeriodStart();
  if(state.woPeriod!=='all')rows=rows.filter(w=>isoDate(w.start_ts)>=startIso);
  if(state.woDay)rows=rows.filter(w=>isoDate(w.start_ts)===state.woDay);
  return rows.slice().sort((a,b)=>(b.start_ts||0)-(a.start_ts||0));
}
function resetWorkoutFilters(){state.woPeriod='year';state.woSports=[];state.woSystems=[];state.woDay=null;state.woSportMenuOpen=false;state.woSportQuery='';state.woPeriodMenuOpen=false;state.woHeatScrollRight=true;renderWorkoutHistory()}
function renderSportOptions(){
  const el=$('#woSportOptions');if(!el)return;
  const q=state.woSportQuery.trim().toLowerCase();
  const list=WO_FILTER_SPORTS.filter(([key,label])=>!q||label.toLowerCase().includes(q)||key.includes(q));
  if(!list.length){el.innerHTML='<div class="empty" style="padding:14px 8px">Виды спорта не найдены</div>';return}
  el.innerHTML=list.map(([key,label])=>`<button type="button" class="sport-option${state.woSports.includes(key)?' active':''}" data-sport="${key}"><span class="sport-icon cat-${key}">${sportIcon(key)}</span><span class="sport-option-name">${esc(label)}</span><span class="sport-option-check">✓</span></button>`).join('');
}
function renderPeriodOptions(){
  const el=$('#woPeriodOptions');if(!el)return;
  el.innerHTML=WO_PERIODS.map(([key,label])=>`<button type="button" class="period-option${state.woPeriod===key?' active':''}" data-period="${key}"><span>${esc(label)}</span><span class="period-option-check">✓</span></button>`).join('');
}
function renderWorkoutFilters(){
  const summary=$('#woSportSummary');
  if(summary){
    const labels=state.woSports.map(key=>(WO_FILTER_SPORTS.find(([k])=>k===key)||[])[1]).filter(Boolean);
    summary.textContent=!labels.length?'Все виды спорта':labels.length<=2?labels.join(', '):`Выбрано: ${labels.length}`;
  }
  const sportToggle=$('#woSportToggle');if(sportToggle)sportToggle.setAttribute('aria-expanded',state.woSportMenuOpen?'true':'false');
  const sportMenu=$('#woSportMenu');if(sportMenu)sportMenu.hidden=!state.woSportMenuOpen;
  const sportSearch=$('#woSportSearch');if(sportSearch&&sportSearch.value!==state.woSportQuery)sportSearch.value=state.woSportQuery;
  if(state.woSportMenuOpen)renderSportOptions();
  const systemEl=$('#woSystemFilters');
  if(systemEl)systemEl.innerHTML=WO_FILTER_SYSTEMS.map(([key,label])=>`<button type="button" class="system-tag${state.woSystems.includes(key)?' active':''}" data-system="${key}">${label}</button>`).join('');
  const panel=$('#woFilterPanel');if(panel)panel.hidden=!state.woFiltersOpen;
  const toggle=$('#woFiltersToggle');
  if(toggle){toggle.classList.toggle('active',state.woFiltersOpen);toggle.setAttribute('aria-expanded',state.woFiltersOpen?'true':'false')}
  const periodSummary=$('#woPeriodSummary');
  if(periodSummary)periodSummary.textContent=(WO_PERIODS.find(([key])=>key===state.woPeriod)||[])[1]||'Год';
  const periodToggle=$('#woPeriodToggle');if(periodToggle)periodToggle.setAttribute('aria-expanded',state.woPeriodMenuOpen?'true':'false');
  const periodMenu=$('#woPeriodMenu');if(periodMenu)periodMenu.hidden=!state.woPeriodMenuOpen;
  if(state.woPeriodMenuOpen)renderPeriodOptions();
  const count=(state.woPeriod!=='year'?1:0)+state.woSports.length+state.woSystems.length+(state.woDay?1:0);
  const badge=$('#woFiltersCount');if(badge){badge.hidden=!count;badge.textContent=count}
  const chip=$('#woDayChip');if(chip){chip.hidden=!state.woDay;chip.textContent=state.woDay?`День: ${fmtDate(state.woDay)} ×`:''}
}
function renderWorkoutList(rows){
  const el=$('#workoutList');if(!el)return;
  const all=allWorkoutHistory().length,sub=$('#woListSub');
  if(sub)sub.textContent=rows.length===all?`${all} тренировок`:`${rows.length} из ${all} тренировок`;
  if(!rows.length){el.innerHTML=`<div class="empty">Нет тренировок по выбранным фильтрам.<div><button class="btn outline" type="button" id="woEmptyReset" style="margin-top:10px">Сбросить фильтры</button></div></div>`;const reset=$('#woEmptyReset',el);if(reset)reset.addEventListener('click',resetWorkoutFilters);return}
  const limit=Math.max(50,Number(state.woListLimit)||50),shown=rows.slice(0,limit),rest=rows.length-shown.length;
  el.innerHTML=shown.map(w=>`<div class="workout-row" data-id="${w.id}"><span class="sport-icon cat-${sportIconCat(w.kind,w)}">${sportIcon(w.kind,w)}</span><div><div class="workout-name">${esc(workoutTitle(w))}</div><div class="workout-sub">${dateFmt(w.start_ts)} · ${timeFmt(w.start_ts)} · ${duration(w.duration_s)}${swimStyle(w)?` · ${esc(swimStyle(w))}`:''}<div class="source-tags">${sourceTags(w)}</div></div></div><div class="workout-stat"><span>Активные калории</span><b>${w.calories!=null?`${fmt(Math.round(w.calories))} ккал`:'—'}</b></div><div class="workout-stat"><span>Пульс ср.</span><b>${w.avg_hr?`${Math.round(w.avg_hr)} уд/мин`:'—'}</b></div><button class="btn outline" type="button">Подробнее</button></div>`).join('')+(rest>0?`<div class="wo-more-wrap"><button class="btn outline" type="button" id="woMoreBtn">Показать ещё (${rest})</button></div>`:'');
  $$('.workout-row',el).forEach(row=>row.addEventListener('click',()=>openWorkout(row.dataset.id,true)));
  const more=$('#woMoreBtn',el);
  if(more)more.addEventListener('click',()=>{state.woListLimit=limit+50;renderWorkoutList(rows)});
}
function renderWorkoutHeatmap(){
  const rows=filterBySportsSystems(allWorkoutHistory());
  const byDay=new Map();
  rows.forEach(w=>{const day=isoDate(w.start_ts);if(!byDay.has(day))byDay.set(day,[]);byDay.get(day).push(w)});
  const{today,startIso,gridStartIso}=workoutPeriodStart();
  const end=new Date(`${today}T12:00:00Z`);
  const start=new Date(`${gridStartIso}T12:00:00Z`);
  const cells=[];
  for(let dt=new Date(start);dt<=end;dt.setUTCDate(dt.getUTCDate()+1)){
    const iso=dt.toISOString().slice(0,10);
    cells.push({iso,col:Math.floor((dt-start)/(7*86400000)),row:(dt.getUTCDay()+6)%7,d:new Date(dt)});
  }
  const cols=(cells.length?cells[cells.length-1].col:1)+1;
  const gap=2,left=22,top=20;
  const canvas=$('#workoutHeatmapChart');if(!canvas)return;
  const narrow=window.matchMedia('(max-width:960px)').matches;
  const fallbackW=Math.max(320,(document.documentElement?.clientWidth||1440)-(narrow?56:320));
  const containerW=Math.max(240,(canvas.parentElement.clientWidth||fallbackW)-4);
  const size=Math.max(narrow?16:14,Math.min(narrow?20:30,(containerW-left)/Math.max(1,cols)-gap));
  const gridW=left+cols*(size+gap)-gap;
  const canvasW=gridW>containerW?gridW+4:containerW;
  canvas.style.height=Math.round(top+7*(size+gap)+4)+'px';
  const d=setupCanvas('workoutHeatmapChart',canvasW);if(!d)return;
  const{ctx}=d,pal=palette(),monthSize=Math.max(9.5,Math.min(12.5,size*.7+3)),daySize=Math.max(7.5,Math.min(10,size*.55+2));
  const MONTHS=['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
  let hovered=null;
  const paint=()=>{
    ctx.clearRect(0,0,d.w,d.h);
    ctx.globalAlpha=1;ctx.fillStyle=cssColor('--foreground');ctx.font=daySize+'px sans-serif';
    ['Пн','','Ср','','Пт','','Вс'].forEach((lbl,row)=>{if(lbl)ctx.fillText(lbl,0,top+row*(size+gap)+8)});
    let lastMonth=-1;
    cells.forEach(c=>{
      if(c.row===0&&c.d.getUTCMonth()!==lastMonth){lastMonth=c.d.getUTCMonth();ctx.globalAlpha=1;ctx.fillStyle=cssColor('--foreground');ctx.font=monthSize+'px sans-serif';ctx.fillText(MONTHS[lastMonth],left+c.col*(size+gap),14)}
      const x=left+c.col*(size+gap),y=top+c.row*(size+gap),inRange=c.iso>=startIso&&c.iso<=today,ws=inRange?(byDay.get(c.iso)||[]):[];
      let alpha=.06,color=pal.muted;
      if(!inRange)alpha=.02;
      else if(ws.length){const mins=ws.reduce((sum,w)=>sum+(w.duration_s||0)/60,0);color=pal.c1;alpha=mins>=90?1:mins>=45?.72:mins>=20?.48:.30}
      if(hovered?.iso===c.iso)alpha=ws.length?Math.max(alpha,.9):.18;
      ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(x,y,size,size,2);else ctx.rect(x,y,size,size);
      ctx.fill();
      if(state.woDay===c.iso){ctx.globalAlpha=1;ctx.strokeStyle=cssColor('--foreground');ctx.lineWidth=1.6;ctx.strokeRect(x-1,y-1,size+2,size+2)}
      if(hovered?.iso===c.iso){ctx.globalAlpha=.95;ctx.strokeStyle=cssColor('--foreground');ctx.lineWidth=1.2;ctx.strokeRect(x-.5,y-.5,size+1,size+1)}
    });
    ctx.globalAlpha=1;
  };
  paint();
  const cellAt=(clientX,clientY)=>{
    const rect=canvas.getBoundingClientRect(),col=Math.floor((clientX-rect.left-left)/(size+gap)),row=Math.floor((clientY-rect.top-top)/(size+gap));
    const cell=cells.find(c=>c.col===col&&c.row===row);
    return cell&&cell.iso>=startIso&&cell.iso<=today?cell:null;
  };
  bindChartPointer(canvas,(clientX,clientY)=>{
    const cell=cellAt(clientX,clientY);
    if((hovered?.iso||'')!==(cell?.iso||'')){hovered=cell;paint()}
    if(!cell){hideTip();return false}
    const ws=byDay.get(cell.iso)||[],mins=Math.round(ws.reduce((sum,w)=>sum+(w.duration_s||0),0)/60);
    const names=[...new Set(ws.map(w=>workoutTitle(w)))];
    const lines=[fmtDate(cell.iso)];
    if(ws.length){lines.push(`Тренировок: ${ws.length} · ${mins} мин`);if(names.length)lines.push(names.join(', '))}else lines.push('Нет тренировок');
    lines.push(state.woDay===cell.iso?'Нажмите, чтобы сбросить день':'Нажмите, чтобы отфильтровать день');
    showTip(clientX,clientY,lines.join('\n'));
    return true;
  },(clientX,clientY)=>{
    const cell=cellAt(clientX,clientY);if(!cell)return;
    state.woDay=state.woDay===cell.iso?null:cell.iso;
    renderWorkoutHistory();
  },()=>{
    if(hovered){hovered=null;paint()}
  });
  const wrap=canvas.parentElement;
  if(state.woHeatScrollRight&&wrap){
    state.woHeatScrollRight=false;
    requestAnimationFrame(()=>{wrap.scrollLeft=wrap.scrollWidth});
  }
  const sub=$('#woHeatSub'),rangeCount=rows.filter(w=>{const d=isoDate(w.start_ts);return d>=startIso&&d<=today}).length;
  const label={day:'день',week:'неделю',month:'месяц','3m':'3 месяца',year:'год',all:'весь период'}[state.woPeriod]||'период';
  if(sub)sub.textContent=rangeCount?`${rangeCount} тренировок за ${label} · нажмите на день, чтобы отфильтровать`:'Нет тренировок за выбранный период';
}
function renderWorkoutHistory(){
  state.woListLimit=50;
  const rows=workoutHistoryRows();
  const showHeat=!['week','day'].includes(state.woPeriod);
  renderWorkoutFilters();
  const heatPanel=$('#woHeatPanel');if(heatPanel)heatPanel.hidden=!showHeat;
  renderWorkoutList(rows);
  if(showHeat)renderWorkoutHeatmap();
}
function elapsedFmt(sec){
  const s=Math.max(0,Math.round(sec||0));
  const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),ss=s%60;
  return h?`${h}:${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`:`${m}:${String(ss).padStart(2,'0')}`;
}
function fmtPace(v,w){
  const n=Number(v);if(!Number.isFinite(n)||n<=0)return null;
  const sec=n>30?n:n*60;
  const m=Math.floor(sec/60),ss=Math.round(sec%60);
  const unit=w&&sportCat(w)==='swimming'?'/100м':'/км';
  return `${m}'${String(ss%60).padStart(2,'0')}"${unit}`;
}
function fmtSpeed(v,w){
  const n=Number(v);if(!Number.isFinite(n)||n<=0)return null;
  let kmh=n;
  if(w?.distance_m>0&&w?.duration_s>0){
    const calc=(w.distance_m/w.duration_s)*3.6;
    if(Math.abs(n*3.6-calc)<Math.abs(n-calc))kmh=n*3.6;
  }else if(n<15&&sportCat(w)==='running')kmh=n*3.6;
  return `${kmh.toFixed(1)} км/ч`;
}
function extractRawSeries(raw,keys){
  if(!raw||typeof raw!=='object')return[];
  for(const k of keys){
    const arr=raw[k];
    if(Array.isArray(arr)&&arr.length>1){
      const nums=arr.map(x=>typeof x==='number'?x:Number(x?.value??x?.bpm??x?.hr??x?.v)).filter(Number.isFinite);
      if(nums.length>1)return nums;
    }
  }
  return[];
}
function workoutHrPoints(w){
  const pts=w.series?.heart_rate;
  if(Array.isArray(pts)&&pts.length){
    return pts.map(p=>({ts:Number(p.ts),offset:Math.max(0,Number(p.ts)-w.start_ts),value:Number(p.value)})).filter(p=>Number.isFinite(p.value)&&p.value>0);
  }
  const rawPts=extractRawSeries(w.raw,['hr_list','heart_rate_list','hrm_list','bpm_list']);
  if(rawPts.length>1){
    const dur=Math.max(60,w.duration_s||rawPts.length*60);
    return rawPts.map((v,idx)=>{
      const offset=Math.round((idx/(rawPts.length-1))*dur);
      return{ts:w.start_ts+offset,offset,value:v};
    }).filter(p=>p.value>0);
  }
  return[];
}
function workoutZonesMinutes(w,hrPts){
  if(Array.isArray(w.zones)&&w.zones.length>=5&&w.zones.some(z=>z>0))return w.zones.slice(0,5).map(Number);
  if(hrPts.length>=3){
    const counts=[0,0,0,0,0];
    hrPts.forEach(p=>{
      const v=p.value;
      if(v<114)counts[0]++;else if(v<133)counts[1]++;else if(v<152)counts[2]++;else if(v<171)counts[3]++;else counts[4]++;
    });
    const totalMin=Math.max(1,(w.duration_s||hrPts.length*60)/60);
    return counts.map(c=>Number(((c/hrPts.length)*totalMin).toFixed(1)));
  }
  return null;
}
function hrZoneLabel(bpm){
  if(bpm<114)return'Разминка';
  if(bpm<133)return'Жиросжигание';
  if(bpm<152)return'Аэробная';
  if(bpm<171)return'Анаэробная';
  return'Экстремальная';
}
const RAW_META={
  steps:['Шаги',v=>fmt(Math.round(v))],
  total_calories:['Общие калории',v=>`${fmt(Math.round(v))} ккал`],
  total_cal:['Общие калории',v=>`${fmt(Math.round(v))} ккал`],
  active_calories:['Активные калории',v=>`${fmt(Math.round(v))} ккал`],
  avg_pace:['Средний темп',(v,w)=>fmtPace(v,w)],
  max_pace:['Лучший темп',(v,w)=>fmtPace(v,w)],
  min_pace:['Мин. темп',(v,w)=>fmtPace(v,w)],
  avg_speed:['Средняя скорость',(v,w)=>fmtSpeed(v,w)],
  max_speed:['Макс. скорость',(v,w)=>fmtSpeed(v,w)],
  avg_cadence:['Средний каденс',v=>`${Math.round(v)} шаг/мин`],
  max_cadence:['Макс. каденс',v=>`${Math.round(v)} шаг/мин`],
  avg_stride:['Средняя длина шага',v=>`${Math.round(v)} см`],
  stride:['Длина шага',v=>`${Math.round(v)} см`],
  step_length:['Длина шага',v=>`${Math.round(v)} см`],
  vo2_max:['VO₂ max',v=>`${Math.round(v)}`],
  train_load:['Нагрузка устройства (TL)',v=>`${Math.round(v)} TL`],
  training_load:['Нагрузка устройства (TL)',v=>`${Math.round(v)} TL`],
  train_effect:['Аэробный эффект',v=>Number(v).toFixed(1)],
  aerobic_effect:['Аэробный эффект',v=>Number(v).toFixed(1)],
  anaerobic_effect:['Анаэробный эффект',v=>Number(v).toFixed(1)],
  anaerobic_train_effect:['Анаэробный эффект',v=>Number(v).toFixed(1)],
  vitality:['Индекс активности',v=>`${Math.round(v)}`],
  swolf:['SWOLF',v=>`${Math.round(v)}`],
  avg_swolf:['Средний SWOLF',v=>`${Math.round(v)}`],
  best_swolf:['Лучший SWOLF',v=>`${Math.round(v)}`],
  main_posture:['Стиль плавания',v=>SWIM_STYLES[Number(v)]||null],
  avg_stroke_rate:['Ср. частота гребков',v=>`${Math.round(v)} гр/мин`],
  avg_stroke_frequency:['Ср. частота гребков',v=>`${Math.round(v)} гр/мин`],
  max_stroke_freq:['Макс. частота гребков',v=>`${Math.round(v)} гр/мин`],
  strokes:['Гребки',v=>fmt(Math.round(v))],
  stroke_count:['Всего гребков',v=>fmt(Math.round(v))],
  laps:['Круги / бассейны',v=>fmt(Math.round(v))],
  turn_count:['Развороты / бассейны',v=>fmt(Math.round(v))],
  pool_length:['Длина бассейна',v=>`${Math.round(v)} м`],
  climb_height:['Набор высоты',v=>`${Math.round(v)} м`],
  ascent:['Набор высоты',v=>`${Math.round(v)} м`],
  descent:['Спуск',v=>`${Math.round(v)} м`],
  recovery_time:['Время восстановления',v=>`${Math.round(v>120?v/60:v)} ч`],
  recover_time:['Время восстановления',v=>`${Math.round(v>120?v/60:v)} ч`],
  spo2:['Кислород (SpO₂)',v=>`${Number(v).toFixed(1)}%`],
  avg_spo2:['Средний SpO₂',v=>`${Number(v).toFixed(1)}%`]
};
const METRIC_META={
  steps:{label:'Шаги',unit:'шаг',color:cssColor('--pink'),sum:true},
  calories:{label:'Активные калории',unit:'ккал',color:cssColor('--amber'),sum:true},
  intensity:{label:'Интенсивность',unit:'мин',color:cssColor('--lime'),sum:true},
  stress:{label:'Стресс',unit:'',color:cssColor('--purple'),sum:false},
  spo2:{label:'SpO₂',unit:'%',color:cssColor('--cyan'),sum:false}
};
function ringCard(label,sub,valText,pct,color){
  const r=23,c=2*Math.PI*r,dash=Math.max(0,Math.min(1,pct))*c;
  return `<div class="wo-gauge-card"><div class="wo-ring"><svg viewBox="0 0 58 58"><circle class="bg" cx="29" cy="29" r="${r}"/><circle cx="29" cy="29" r="${r}" stroke="${color}" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}"/></svg><span class="wo-ring-val">${esc(valText)}</span></div><div class="wo-gauge-info"><span class="wo-gauge-label">${esc(label)}</span><span class="wo-gauge-sub">${esc(sub)}</span></div></div>`;
}
function setMetricText(s){
  if(s.sec>0)return shortDur(s.sec);
  if(s.min>0)return `${fmt(s.min)} мин${s.speed>0?` · ${s.speed} км/ч`:''}`;
  const w=Number(s.w||0),r=Number(s.r||0);
  if(w>0)return `${esc(s.w)} кг × ${esc(s.r??'—')}`;
  if(r>0)return `${esc(s.r)} повт.`;
  return 'Выполнено';
}
const ICON_PLATE='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 5.2v5.6M12.8 5.2v5.6M1.8 6.5v3M14.2 6.5v3M3.2 8h9.6"/></svg>';
const ICON_REPS='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 5.2A4.8 4.8 0 0 0 4 4.7M3.5 10.8A4.8 4.8 0 0 0 12 11.3"/><path d="M3.6 2.5v2.4H6M12.4 13.5v-2.4H10"/></svg>';
const ICON_CLOCK='<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8.8" r="4.8"/><path d="M8 6.4v2.6l1.7 1M6.4 2.2h3.2"/></svg>';
function setMetricBadges(s){
  if(s.sec>0){
    return `<span class="wo-metric-chip time">${ICON_CLOCK}<b>${shortDur(s.sec)}</b></span>`;
  }
  if(s.min>0){
    const spd=s.speed>0?`<span class="wo-metric-chip reps"><b>${esc(s.speed)}</b><small>км/ч</small></span>`:'';
    return `<span class="wo-metric-chip time">${ICON_CLOCK}<b>${fmt(s.min)}</b><small>мин</small></span>${spd}`;
  }
  const w=Number(s.w||0),r=Number(s.r||0);
  if(w>0){
    return `<span class="wo-metric-pair"><span class="wo-metric-chip weight" title="Вес снаряда">${ICON_PLATE}<b>${esc(s.w)}</b><small>кг</small></span><span class="wo-metric-x">×</span><span class="wo-metric-chip reps" title="Количество повторений"><b>${esc(s.r??'—')}</b><small>повт.</small></span></span>`;
  }
  if(r>0){
    return `<span class="wo-metric-chip reps" title="Количество повторений">${ICON_REPS}<b>${esc(s.r)}</b><small>повт.</small></span>`;
  }
  return '<span class="wo-metric-chip done">Выполнено</span>';
}
function hrAtTs(hrPts,ts){
  if(!hrPts.length||ts==null)return null;
  if(ts<=hrPts[0].ts){
    const diff=hrPts[0].ts-ts;
    return{bpm:hrPts[0].value,exact:diff<=90,sparse:diff>150,prev:hrPts[0],next:hrPts[0],diff};
  }
  const last=hrPts[hrPts.length-1];
  if(ts>=last.ts){
    const diff=ts-last.ts;
    return{bpm:last.value,exact:diff<=90,sparse:diff>150,prev:last,next:last,diff};
  }
  for(let i=1;i<hrPts.length;i++){
    const a=hrPts[i-1],b=hrPts[i];
    if(ts<=b.ts){
      const span=Math.max(1,b.ts-a.ts);
      const t=(ts-a.ts)/span;
      const bpm=a.value+(b.value-a.value)*t;
      const diff=Math.min(ts-a.ts,b.ts-ts);
      return{bpm,exact:diff<=60,sparse:span>150,prev:a,next:b,diff};
    }
  }
  return null;
}
function setHrFromMi(hrPts,startSec,endSec,atSec){
  if(!hrPts.length||!atSec)return null;
  const inWin=hrPts.filter(p=>p.ts>=startSec-15&&p.ts<=endSec+15);
  if(inWin.length){
    const avg=Math.round(inWin.reduce((a,p)=>a+p.value,0)/inWin.length);
    const max=Math.round(Math.max(...inWin.map(p=>p.value)));
    return{bpm:avg,max,exact:true,ts:inWin[0].ts,diff:0,count:inWin.length};
  }
  const interp=hrAtTs(hrPts,atSec);
  if(!interp||interp.diff>900)return null;
  const bpm=Math.round(interp.bpm);
  return{bpm,max:bpm,exact:interp.exact,sparse:interp.sparse,ts:interp.diff===0?interp.prev.ts:atSec,prev:interp.prev,next:interp.next,diff:interp.diff,count:1};
}
function setStepsFromMi(stepPts,startSec,endSec,exName,rawSet){
  if(!stepPts?.length||startSec==null||endSec==null)return null;
  const dur=endSec-startSec;
  if(dur<60)return null;
  const isStepEx=Number(rawSet?.min)>0||Number(rawSet?.speed)>0||/ход|бег|walk|run|степ|эллипс|скакал|jump/i.test(exName||'');
  if(!isStepEx)return null;
  let total=0;
  for(let i=0;i<stepPts.length;i++){
    const p=stepPts[i];
    const bucketSec=i+1<stepPts.length?Math.max(60,Math.min(300,stepPts[i+1].ts-p.ts)):60;
    const ov=Math.min(endSec,p.ts+bucketSec)-Math.max(startSec,p.ts);
    if(ov>0)total+=(p.value||0)*(ov/bucketSec);
  }
  const steps=Math.round(total);
  if(steps<20)return null;
  return{steps,cadence:Math.round(steps/(dur/60))};
}
function enrichGymSets(exStats,gym,hrPts,stepPts=[]){
  const gymStartSec=gym?.start?Math.round(Number(gym.start)/1000):null;
  const ordered=[];
  exStats.forEach((ex,exIdx)=>{
    ex.setRows=ex.sets.map((s,setIdx)=>{
      const rawAt=Number(s.at||0);
      const atSec=rawAt>0?Math.round(rawAt/1000):null;
      let durSec=null,durSource=null;
      if(Number(s.sec)>0){
        durSec=Math.round(Number(s.sec));durSource='sec';
      }else if(Number(s.min)>0){
        durSec=Math.round(Number(s.min)*60);durSource='min';
      }
      const startSec=atSec!=null?(durSec!=null?atSec-durSec:atSec):null;
      const endSec=atSec;
      const item={raw:s,exIdx,setIdx,exName:ex.name,atSec,durSec,durSource,startSec,endSec,gapSec:null,gapIsRest:false,fromStartSec:null,hr:null,steps:null};
      if(atSec!=null)ordered.push(item);
      return item;
    });
  });
  ordered.sort((a,b)=>a.atSec-b.atSec);
  ordered.forEach((item,i)=>{
    if(i===0){
      if(gymStartSec&&item.startSec>gymStartSec)item.fromStartSec=item.startSec-gymStartSec;
    }else{
      const prev=ordered[i-1];
      item.gapSec=Math.max(0,item.startSec-prev.endSec);
      item.gapIsRest=item.durSec!=null;
    }
    item.hr=setHrFromMi(hrPts,item.startSec,item.endSec,item.atSec);
    item.steps=setStepsFromMi(stepPts,item.startSec,item.endSec,item.exName,item.raw);
  });
  const exTimed=[];
  exStats.forEach((ex,exIdx)=>{
    const timed=(ex.setRows||[]).filter(r=>r.atSec!=null);
    if(!timed.length)return;
    const firstStart=Math.min(...timed.map(r=>r.startSec));
    const lastEnd=Math.max(...timed.map(r=>r.endSec));
    ex.firstStart=firstStart;
    ex.lastEnd=lastEnd;
    ex.execSec=Math.max(0,lastEnd-firstStart);
    ex.timeRange=firstStart!==lastEnd?`${timeFmt(firstStart)}–${timeFmt(lastEnd)}`:timeFmt(lastEnd);
    ex.setsDurSec=timed.reduce((a,r)=>a+(r.durSec||0),0);
    ex.timedSetsCount=timed.filter(r=>r.durSec!=null).length;
    ex.entryGapSec=timed[0].gapSec;
    ex.fromStartSec=timed[0].fromStartSec;
    const intra=timed.slice(1).filter(r=>r.gapSec!=null);
    ex.intraGapCount=intra.length;
    ex.intraGapSum=intra.reduce((a,r)=>a+r.gapSec,0);
    ex.intraGapAllPure=intra.length>0&&intra.every(r=>r.gapIsRest);
    ex.intraGapAvg=intra.length?Math.round(ex.intraGapSum/intra.length):null;
    const stepRows=(ex.setRows||[]).filter(r=>r.steps);
    if(stepRows.length){
      const sTot=stepRows.reduce((a,r)=>a+r.steps.steps,0);
      const sDur=stepRows.reduce((a,r)=>a+Math.max(1,(r.endSec||0)-(r.startSec||0)),0);
      ex.stepsTotal=sTot;
      ex.stepsCadence=sDur>0?Math.round(sTot/(sDur/60)):null;
    }
    exTimed.push(ex);
  });
  exTimed.sort((a,b)=>a.lastEnd-b.lastEnd||a.firstStart-b.firstStart);
  let prevBoundary=gymStartSec;
  exTimed.forEach((ex,idx)=>{
    const startBound=(prevBoundary!=null&&prevBoundary<=ex.lastEnd)?prevBoundary:ex.firstStart;
    ex.fullSec=Math.max(ex.execSec||0,ex.lastEnd-startBound);
    prevBoundary=ex.lastEnd;
  });
  const gaps=ordered.map(x=>x.gapSec).filter(v=>v!=null&&v>0&&v<1800);
  const avgGapSec=gaps.length?Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length):null;
  const timedCount=ordered.filter(x=>x.durSec!=null).length;
  return{ordered,avgGapSec,timedCount};
}
const GYM_GROUP_ORDER=['Ноги','Жим','Тяга','Руки','Плечи','Другое'];
const GYM_GROUP_COLORS={'Ноги':cssColor('--pink'),'Жим':cssColor('--amber'),'Тяга':cssColor('--b-intensity'),'Руки':cssColor('--lime'),'Плечи':cssColor('--purple'),'Другое':cssColor('--muted')};
function gymExerciseGroup(name){
  const n=String(name||'').toLowerCase();
  if(/присед|румын|выпад|ног|икр|ягод|бедр|становая/.test(n))return'Ноги';
  if(/махи|плеч|дельт|разведени/.test(n))return'Плечи';
  if(/бицепс|трицепс|сгибан|разгибан/.test(n))return'Руки';
  if(/жим|груд|отжим/.test(n))return'Жим';
  if(/тяга|спин|подтяг/.test(n))return'Тяга';
  return'Другое';
}
function gymExerciseStats(w){
  const entries=w?.gym?.detail?.entries;
  if(!Array.isArray(entries))return[];
  const map=new Map();
  entries.forEach(e=>{
    const name=capFirst(e.exercise_name||e.name||e.id||'Упражнение');
    const key=String(e.id||e.exercise_name||e.name||name).trim().toLowerCase();
    if(!key)return;
    const sets=(e.sets||[]).filter(s=>s&&s.done!==false);
    const reps=sets.reduce((n,s)=>n+(Number(s.r)||0),0);
    const vol=sets.reduce((n,s)=>n+(Number(s.w)||0)*(Number(s.r)||0),0);
    const top=sets.reduce((best,s)=>{const tw=Number(s.w)||0,tr=Number(s.r)||0,score=tw*tr;return !best||score>best.score?{tw,tr,score}:best},null);
    const topW=top?.tw||0,topR=top?.tr||0;
    const e1rm=topW>0&&topR>0?Math.round(topW*(1+topR/30)*10)/10:null;
    if(!map.has(key))map.set(key,{key,name,group:gymExerciseGroup(name),sets:0,reps:0,vol:0,topW:0,topR:0,e1rm:null});
    const row=map.get(key);
    row.sets+=sets.length;row.reps+=reps;row.vol+=vol;
    if(topW>row.topW||(topW===row.topW&&topR>row.topR)){row.topW=topW;row.topR=topR;row.e1rm=e1rm}
  });
  return [...map.values()];
}
async function hydrateGymComparison(w){
  if(!w?.gym)return;
  const all=(state.allWorkouts??state.workouts??[]).filter(x=>x&&x.gym&&String(x.id)!==String(w.id));
  const program=w.gym?.name||w.name||workoutTitle(w);
  const same=all.filter(x=>(x.gym?.name||x.name)===program).sort((a,b)=>b.start_ts-a.start_ts);
  const pool=(same.length?same:all).sort((a,b)=>b.start_ts-a.start_ts);
  await Promise.all(pool.slice(0,4).filter(x=>!x.gym.detail).map(async x=>{
    try{
      const gid=x.gym.id??String(x.id).replace(/^gym:/,'');
      const full=await api(`/api/workouts/gym/${encodeURIComponent(gid)}`);
      if(full?.gym?.detail)x.gym.detail=full.gym.detail;
    }catch{}
  }));
}
function gymComparisonData(w){
  const all=(state.allWorkouts??state.workouts??[]).filter(x=>x&&x.gym&&String(x.id)!==String(w.id));
  const program=w.gym?.name||w.name||workoutTitle(w);
  const same=all.filter(x=>(x.gym?.name||x.name)===program).sort((a,b)=>b.start_ts-a.start_ts);
  const pool=(same.length?same:all).sort((a,b)=>b.start_ts-a.start_ts);
  const previousSessions=pool.slice(0,4).reverse().map(x=>({date:isoDate(x.start_ts),stats:gymExerciseStats(x)})).filter(s=>s.stats.length);
  const currentStats=gymExerciseStats(w);
  const sessions=[...previousSessions,{date:isoDate(w.start_ts),stats:currentStats,current:true}];
  const current=currentStats.map(e=>{
    const history=sessions.map(s=>{
      const hit=s.stats.find(x=>x.key===e.key);
      return hit?{date:s.date,volume:hit.vol,sets:hit.sets,reps:hit.reps,topW:hit.topW,topR:hit.topR,e1rm:hit.e1rm}:null;
    }).filter(Boolean);
    const previous=history.length>1?history[history.length-2]:null;
    const volumeDelta=previous?e.vol-previous.volume:null;
    const volumePct=previous&&previous.volume?volumeDelta/previous.volume*100:null;
    const e1rmDelta=previous&&e.e1rm!=null&&previous.e1rm!=null?Math.round((e.e1rm-previous.e1rm)*10)/10:null;
    const prior=history.slice(0,-1);
    const volumePr=prior.length?e.vol>Math.max(...prior.map(h=>h.volume)):false;
    const priorE1rm=prior.map(h=>h.e1rm).filter(v=>v!=null);
    const e1rmPr=priorE1rm.length&&e.e1rm!=null?e.e1rm>Math.max(...priorE1rm):false;
    return{...e,history,previous,volumeDelta,volumePct,e1rmDelta,volumePr,e1rmPr,trend:history.map(h=>h.volume),bestVolume:Math.max(...history.map(h=>h.volume),e.vol),bestE1rm:Math.max(...history.map(h=>h.e1rm||0),e.e1rm||0)};
  });
  const totals=sessions.map((s,i)=>({date:s.date,volume:s.stats.reduce((n,x)=>n+x.vol,0),sets:s.stats.reduce((n,x)=>n+x.sets,0),reps:s.stats.reduce((n,x)=>n+x.reps,0),current:i===sessions.length-1}));
  const curTotal=totals[totals.length-1]?.volume||0;
  const prevTotal=totals.length>1?totals[totals.length-2].volume:null;
  const totalDelta=prevTotal!=null?curTotal-prevTotal:null;
  const totalPct=prevTotal?totalDelta/prevTotal*100:null;
  const historyPct=totals.length>1&&totals[0].volume?(curTotal-totals[0].volume)/totals[0].volume*100:null;
  const groups=GYM_GROUP_ORDER.map(name=>{
    const list=current.filter(e=>e.group===name);
    const cur=list.reduce((n,e)=>n+e.vol,0);
    const prev=list.reduce((n,e)=>n+(e.previous?.volume||0),0);
    return{name,color:GYM_GROUP_COLORS[name],current:cur,previous:prev,delta:cur-prev,pct:prev?(cur-prev)/prev*100:null,count:list.length};
  }).filter(g=>g.count);
  const growth=current.filter(e=>e.volumePct!=null).sort((a,b)=>b.volumePct-a.volumePct);
  const drops=current.filter(e=>e.volumePct!=null).sort((a,b)=>a.volumePct-b.volumePct);
  return{program,current,totals,curTotal,prevTotal,totalDelta,totalPct,historyPct,groups,bestGrowth:growth[0]||null,biggestDrop:drops[0]||null,prCount:current.filter(e=>e.volumePr).length,e1rmPrCount:current.filter(e=>e.e1rmPr).length,previousDate:totals.length>1?totals[totals.length-2].date:null};
}
function gymSigned(n,digits=0,unit=''){return `${n>0?'+':n<0?'−':''}${bentoNum(Math.abs(n),digits)}${unit}`}
function gymPlural(n,one,few,many){const abs=Math.abs(Number(n)||0),tail=abs%100,last=tail%10;return tail>=11&&tail<=14?many:last===1?one:last>=2&&last<=4?few:many}
function gymComparisonDelta(value,o={}){
  if(value==null||!Number.isFinite(Number(value)))return'<span class="gym-cmp-delta flat">—</span>';
  const n=Number(value),lower=!!o.lower,tone=n===0?'flat':(lower?n<0:n>0)?'good':'bad';
  return `<span class="gym-cmp-delta ${tone}">${n>0?'↑':n<0?'↓':'→'} ${bentoNum(Math.abs(n),o.digits??0)}${o.unit||''}</span>`;
}
function gymComparisonStatus(e){
  if(e.previous==null)return['первый раз',''];
  if(e.volumePr&&e.e1rmPr)return['PR по объёму и 1ПМ','good'];
  if(e.volumePr)return['PR по объёму','good'];
  if(e.e1rmPr)return['PR по 1ПМ','good'];
  if(e.volumePct<=-5)return['ниже прошлого','bad'];
  if(e.volumePct<0)return['лёгкий спад','warn'];
  if(e.volumePct>=5)return['рост','good'];
  return['ровно',''];
}
function gymComparisonBars(e){
  const max=Math.max(e.vol,e.previous?.volume||0,1);
  const prev=e.previous?.volume||0;
  return `<span class="gym-cmp-bars"><span class="gym-cmp-bar-row"><i class="prev" style="width:${Math.max(prev?3:0,prev/max*100)}%"></i><small>прошлый</small></span><span class="gym-cmp-bar-row"><i class="cur" style="width:${Math.max(3,e.vol/max*100)}%;background:${e.groupColor||'var(--pink)'}"></i><small>сейчас</small></span></span>`;
}
function gymComparisonHtml(w){
  const h=gymComparisonData(w);
  if(!h.current.length)return'<div class="empty">Нет данных по упражнениям Open Gym</div>';
  const cur=h.totals[h.totals.length-1],prev=h.totals.length>1?h.totals[h.totals.length-2]:null;
  const heroChart=bentoSparkline(h.totals.map(t=>t.volume),{color:'var(--pink)',w:360,h:52});
  const cards=h.current.map(e=>{
    const st=gymComparisonStatus(e),prevVal=e.previous?fmt(e.previous.volume):null;
    e.groupColor=GYM_GROUP_COLORS[e.group];
    const top=e.topW>0?`${bentoNum(e.topW,e.topW%1?1:0)} × ${e.topR}`:'—';
    const e1rm=e.e1rm!=null?`${bentoNum(e.e1rm,1)} кг`:'—';
    const trendNote=`${e.history.length} ${gymPlural(e.history.length,'занятие','занятия','занятий')}${e.volumePct!=null?` · ${e.volumePct>0?'+':''}${bentoNum(e.volumePct,0)}%`:''}`;
    return `<article class="gym-cmp-card">
      <div class="gym-cmp-card-head"><div class="gym-cmp-card-title"><span class="gym-cmp-group"><i style="background:${e.groupColor}"></i>${e.group}</span><h4>${esc(e.name)}</h4></div><span class="gym-cmp-badge ${st[1]}">${esc(st[0])}</span></div>
      <div class="gym-cmp-card-body"><div class="gym-cmp-card-volume"><b>${fmt(e.vol)}<small> кг</small></b>${gymComparisonDelta(e.volumePct,{unit:'%',digits:1})}<span class="gym-cmp-prev">${e.previous?`прошлый раз ${prevVal} кг · ${fmtDate(e.previous.date)}`:'нет прошлой записи'}</span></div>${gymComparisonBars(e)}</div>
      <div class="gym-cmp-card-metrics"><div><span>Подходы</span><b>${e.sets}</b></div><div><span>Повторы</span><b>${e.reps}</b></div><div><span>Лучший подход</span><b>${top}</b></div><div><span>Оценка 1ПМ</span><b>${e1rm}</b></div></div>
      <div class="gym-cmp-card-trend">${bentoSparkline(e.trend,{color:e.groupColor,w:118,h:28})}<span>${trendNote}</span></div>
      <div class="gym-cmp-card-footer"><span>${e.volumePr&&e.e1rmPr?'★ PR по объёму и 1ПМ':e.volumePr?'★ PR по объёму':e.e1rmPr?'★ PR по 1ПМ':'без рекорда'}</span><span>лучший ${fmt(e.bestVolume)} кг</span></div>
    </article>`;
  }).join('');
  const groupRows=h.groups.map(g=>{
    const max=Math.max(...h.groups.map(x=>Math.max(x.current,x.previous)),1);
    return `<div class="gym-cmp-group-row"><span class="name"><i style="background:${g.color}"></i>${g.name}</span><div class="tracks"><i class="prev" style="width:${Math.max(g.previous?3:0,g.previous/max*100)}%"></i><i class="cur" style="width:${Math.max(g.current?3:0,g.current/max*100)}%;background:${g.color}"></i></div><span class="val">${fmt(g.current)} <small>/ ${fmt(g.previous)} кг</small></span>${g.pct!=null?gymComparisonDelta(g.pct,{unit:'%',digits:1}):''}</div>`;
  }).join('');
  const insightRows=[
    h.bestGrowth&&h.bestGrowth.volumePct>0?`<div class="gym-cmp-insight"><span>Лучший рост</span><b>${esc(h.bestGrowth.name)}</b><small>${gymSigned(h.bestGrowth.volumeDelta,0,' кг')} · ${h.bestGrowth.volumePct>0?'+':''}${bentoNum(h.bestGrowth.volumePct,1)}%</small></div>`:'',
    h.biggestDrop&&h.biggestDrop.volumePct<0?`<div class="gym-cmp-insight"><span>Просадка</span><b>${esc(h.biggestDrop.name)}</b><small>${gymSigned(h.biggestDrop.volumeDelta,0,' кг')} · ${bentoNum(h.biggestDrop.volumePct,1)}%</small></div>`:'',
    `<div class="gym-cmp-insight"><span>За ${h.totals.length} ${gymPlural(h.totals.length,'занятие','занятия','занятий')}</span><b>${h.historyPct!=null?`${h.historyPct>0?'+':''}${bentoNum(h.historyPct,1)}%`:'первое занятие'}</b><small>${h.totals.length>1?gymSigned(h.curTotal-h.totals[0].volume,0,' кг'):'история появится позже'}</small></div>`,
    `<div class="gym-cmp-insight"><span>Рекорды</span><b>${h.prCount} ${gymPlural(h.prCount,'упражнение','упражнения','упражнений')} по объёму</b><small>${h.e1rmPrCount} по оценке 1ПМ</small></div>`,
  ].filter(Boolean).join('');
  return `<div class="gym-cmp-hero">
    <div class="gym-cmp-hero-main"><span class="eyebrow">Тоннаж за тренировку</span><div class="gym-cmp-total">${fmt(h.curTotal)}<small> кг</small></div><div class="gym-cmp-hero-delta">${prev?`${gymComparisonDelta(h.totalPct,{unit:'%',digits:1})} · ${gymSigned(h.totalDelta,0,' кг')} к ${fmtDate(prev.date)}`:'первое занятие программы'}</div><div class="gym-cmp-hero-sub">${cur.sets} подходов · ${cur.reps} повторов · ${Math.round((w.duration_s||0)/60)} мин · ${h.prCount} ${gymPlural(h.prCount,'упражнение','упражнения','упражнений')} с PR</div></div>
    <div class="gym-cmp-hero-chart">${heroChart}<div class="gym-cmp-hero-dates">${h.totals.map(t=>`<span class="${t.current?'current':''}">${fmtDate(t.date)}</span>`).join('')}</div></div>
  </div>
  <div class="gym-cmp-grid">${cards}</div>
  <div class="gym-cmp-bottom">
    <div class="gym-cmp-section"><div class="gym-cmp-section-head"><b>Баланс по группам</b><span>прошлый / сейчас, кг</span></div><div class="gym-cmp-groups">${groupRows}</div><div class="gym-cmp-legend"><span><i style="background:var(--border-strong)"></i>прошлая тренировка</span><span><i style="background:var(--pink)"></i>текущая</span></div></div>
    <div class="gym-cmp-section"><div class="gym-cmp-section-head"><b>Итоги</b><span>к прошлым занятиям</span></div><div class="gym-cmp-insights">${insightRows}</div></div>
  </div>`;
}
function swimPreviousWorkout(w){
  const all=state.allWorkouts??state.workouts??[];
  return all.filter(x=>x&&sportCat(x)==='swimming'&&String(x.id)!==String(w.id)&&Number(x.start_ts)<Number(w.start_ts)&&(Number(x.distance_m)>0||Number(x.duration_s)>0)).sort((a,b)=>b.start_ts-a.start_ts)[0]||null;
}
function swimAverageMetrics(w){
  const raw=w?.raw||{};
  const distance=Number(w?.distance_m||raw.distance||0);
  const duration=Number(w?.duration_s||0);
  const turns=Number(raw.turn_count||w?.turn_count||0);
  const strokes=Number(raw.stroke_count||w?.stroke_count||0);
  const swolf=Number(w?.swolf||raw.avg_swolf||0);
  const pace=swimPaceSec(w);
  const pool=distance>0&&turns>0?distance/turns:null;
  const segment=duration>0&&turns>0?duration/turns:(pace&&pool?pace*pool/100:null);
  return{distance,duration,turns,strokes,swolf,pace,pool,segment,strokeLength:strokes>0?distance/strokes:null,strokesPerLength:strokes>0&&turns>0?strokes/turns:null,freq:Number(raw.avg_stroke_frequency||0),maxFreq:Number(raw.max_stroke_freq||0)};
}
function swimDelta(value,o={}){
  if(value==null||!Number.isFinite(Number(value)))return'';
  const n=Number(value),lower=!!o.lower,neutral=!!o.neutral,tone=neutral||n===0?'flat':(lower?n<0:n>0)?'good':'bad';
  const text=o.clock?elapsedFmt(Math.abs(n)):`${bentoNum(Math.abs(n),o.digits??0)}${o.unit||''}`;
  return `<span class="wo-swim-delta ${tone}">${n>0?'↑':n<0?'↓':'→'} ${text}</span>`;
}
function swimAveragesHtml(w){
  if(sportCat(w)!=='swimming')return'';
  const m=swimAverageMetrics(w),prev=swimPreviousWorkout(w),p=prev?swimAverageMetrics(prev):null;
  if(!m.distance&&!m.duration)return'';
  if(!m.turns){
    return `<div class="panel wo-swim-avg"><div class="panel-head"><div><h3>Средние по отрезкам</h3><p class="muted">В источнике нет числа отрезков для этого заплыва</p></div></div><div class="wo-swim-avg-metrics"><div><span>Дистанция</span><b>${m.distance?fmt(m.distance)+' м':'—'}</b></div><div><span>Средний темп</span><b>${m.pace?fmtSwimPaceSec(m.pace):'—'}</b></div><div><span>Гребков</span><b>${m.strokes?fmt(m.strokes):'—'}</b></div><div><span>SWOLF</span><b>${m.swolf?Math.round(m.swolf):'—'}</b></div></div></div>`;
  }
  const prevPool=prev?m.pool:null;
  const prevTurns=p&&prevPool?p.distance/prevPool:null;
  const prevSegment=p?p.pace&&m.pool?p.pace*m.pool/100:null:null;
  const prevStrokePerLength=p&&p.strokes&&prevTurns?p.strokes/prevTurns:null;
  const chips=prev?[
    `<span class="wo-swim-chip">${swimDelta(m.segment-prevSegment,{clock:true,lower:true})} отрезок</span>`,
    `<span class="wo-swim-chip">${swimDelta(m.swolf-p.swolf,{lower:true})} SWOLF</span>`,
    `<span class="wo-swim-chip">${swimDelta(m.pace-p.pace,{clock:true,lower:true})} темп</span>`,
    `<span class="wo-swim-chip">${swimDelta(m.strokesPerLength-prevStrokePerLength,{digits:1,lower:true})} гребков/25м</span>`,
  ].join(''):'';
  return `<div class="panel wo-swim-avg">
    <div class="panel-head">
      <div><h3>Средние по ${m.pool?Math.round(m.pool):'?'} м</h3><p class="muted">${m.turns} ${gymPlural(m.turns,'отрезок','отрезка','отрезков')} · расчёт по дистанции и числу отрезков; отдельных сплитов в источнике нет</p></div>
      <div class="wo-hr-badges">${swimStyle(w)?`<span class="wo-pill-stat">Стиль <b>${esc(swimStyle(w))}</b></span>`:''}<span class="wo-pill-stat">${m.turns} ${gymPlural(m.turns,'отрезок','отрезка','отрезков')}</span>${m.swolf?`<span class="wo-pill-stat">SWOLF <b>${Math.round(m.swolf)}</b></span>`:''}</div>
    </div>
    <div class="wo-swim-avg-hero">
      <div class="wo-swim-avg-big"><span>СРЕДНЕЕ НА ${m.pool?Math.round(m.pool):'?'} М</span><b>${m.segment?elapsedFmt(m.segment):'—'}</b><small>${m.pool?`${bentoNum(m.pool,0)} м · ${m.turns} ${gymPlural(m.turns,'отрезок','отрезка','отрезков')}`:'—'}</small></div>
      <div class="wo-swim-avg-metrics">
        <div><span>Гребков / отрезок</span><b>${m.strokesPerLength?bentoNum(m.strokesPerLength,1):'—'}</b></div>
        <div><span>Длина гребка</span><b>${m.strokeLength?`${bentoNum(m.strokeLength,2)} м`:'—'}</b></div>
        <div><span>SWOLF</span><b>${m.swolf?Math.round(m.swolf):'—'}</b></div>
        <div><span>Темп / 100 м</span><b>${m.pace?fmtSwimPaceSec(m.pace):'—'}</b></div>
      </div>
    </div>
    <div class="wo-swim-avg-row">
      <span>${m.distance?`<b>${fmt(m.distance)}</b> м дистанция`:''}</span>
      <span>${m.duration?`<b>${elapsedFmt(m.duration)}</b> время`:''}</span>
      <span>${m.strokes?`<b>${fmt(m.strokes)}</b> гребков`:''}</span>
      <span>${m.freq?`<b>${m.freq} / ${m.maxFreq||'—'}</b> гр/мин`:''}</span>
    </div>
    ${prev?`<div class="wo-swim-avg-compare"><span class="wo-swim-avg-prev">${fmtDate(isoDate(prev.start_ts))}: ${fmt(prev.distance_m||0)} м · ${p.pace?fmtSwimPaceSec(p.pace):'—'} · SWOLF ${p.swolf?Math.round(p.swolf):'—'}</span><div class="wo-swim-chips">${chips}</div></div>`:'<div class="wo-swim-avg-compare"><span class="wo-swim-avg-prev">Предыдущий заплыв не найден</span></div>'}
    <p class="wo-swim-avg-note">Это средние значения за заплыв, а не тайминги каждого отрезка. В источнике нет lap-разбивки.</p>
  </div>`;
}
function snowboardRuns(w){
  const pts=(w.series?.heart_rate||[]).filter(p=>p&&Number.isFinite(p.v)&&p.v>0).slice().sort((a,b)=>a.ts-b.ts);
  if(pts.length<6)return{pts,runs:[],avgRunS:null,avgRestS:null,threshold:null};
  const avg=w.avg_hr||pts.reduce((s,p)=>s+p.v,0)/pts.length;
  const threshold=Math.round(avg);
  const rawRuns=[];
  let cur=null;
  for(const p of pts){
    if(p.v>=threshold){
      if(!cur)cur={startTs:p.ts,endTs:p.ts,peak:p.v,count:1};
      else{cur.endTs=p.ts;cur.peak=Math.max(cur.peak,p.v);cur.count+=1}
    }else if(cur){
      rawRuns.push(cur);cur=null;
    }
  }
  if(cur)rawRuns.push(cur);
  // Merge short 1-point dips (<=90s) and ignore single-point noise.
  const merged=[];
  for(const r of rawRuns){
    const prev=merged.at(-1);
    if(prev&&r.startTs-prev.endTs<=90){
      prev.endTs=r.endTs;prev.peak=Math.max(prev.peak,r.peak);prev.count+=r.count;
    }else merged.push({...r});
  }
  const runs=merged.filter(r=>r.count>=2||r.endTs-r.startTs>=90);
  const avgRunS=runs.length?Math.round(runs.reduce((s,r)=>s+Math.max(60,r.endTs-r.startTs+60),0)/runs.length):null;
  const rests=[];
  for(let i=1;i<runs.length;i++)rests.push(Math.max(60,runs[i].startTs-runs[i-1].endTs));
  const avgRestS=rests.length?Math.round(rests.reduce((s,v)=>s+v,0)/rests.length):null;
  return{pts,runs,avgRunS,avgRestS,threshold};
}
function snowboardPreviousWorkout(w){
  const pool=(state.allWorkouts?.length?state.allWorkouts:state.workouts)||[];
  return pool.filter(x=>x&&String(x.id)!==String(w.id)&&sportCat(x)==='snowboarding'&&x.start_ts<w.start_ts).sort((a,b)=>b.start_ts-a.start_ts)[0]||null;
}
function snowboardPanelHtml(w){
  if(sportCat(w)!=='snowboarding')return'';
  const totalS=Math.max(0,(w.end_ts||0)-(w.start_ts||0));
  const activeS=Math.min(totalS||w.duration_s||0,w.duration_s||0);
  const pauseS=Math.max(0,totalS-activeS);
  const activePct=totalS>0?Math.round(activeS/totalS*100):100;
  const analysis=snowboardRuns(w);
  const prev=snowboardPreviousWorkout(w);
  const calPerHr=activeS>0&&w.calories!=null?Math.round(w.calories/(activeS/3600)):null;
  const prevCalPerHr=prev&&prev.duration_s>0&&prev.calories!=null?Math.round(prev.calories/(prev.duration_s/3600)):null;
  const chips=prev?[
    `<span class="wo-swim-chip">${swimDelta((activeS-(prev.duration_s||0))/60,{digits:0,unit:' мин'})} время</span>`,
    calPerHr!=null&&prevCalPerHr!=null?`<span class="wo-swim-chip">${swimDelta(calPerHr-prevCalPerHr,{digits:0,unit:' ккал/ч'})} темп</span>`:'',
    w.avg_hr&&prev.avg_hr?`<span class="wo-swim-chip">${swimDelta(w.avg_hr-prev.avg_hr,{digits:0,lower:true,unit:' уд/мин'})} пульс</span>`:'',
    w.load!=null&&prev.load!=null?`<span class="wo-swim-chip">${swimDelta(w.load-prev.load,{digits:0})} TL нагрузки устройства</span>`:'',
  ].filter(Boolean).join(''):'';
  return `<div class="panel wo-swim-avg wo-snow-avg">
    <div class="panel-head">
      <div><h3>Сноуборд · профиль сессии</h3><p class="muted">Активное катание, подъёмники и оценка спусков по волнам ЧСС</p></div>
      <div class="wo-hr-badges"><span class="wo-pill-stat">На склоне <b>${duration(totalS||activeS)}</b></span><span class="wo-pill-stat">Активно <b>${activePct}%</b></span></div>
    </div>
    <div class="wo-swim-avg-hero">
      <div class="wo-swim-avg-big"><span>ОЦЕНКА СПУСКОВ</span><b>${analysis.runs.length||'—'}</b><small>${analysis.threshold?`пики ЧСС ≥ ${analysis.threshold} уд/мин`:'недостаточно точек ЧСС'}</small></div>
      <div class="wo-swim-avg-metrics">
        <div><span>Активное катание</span><b>${duration(activeS)}</b></div>
        <div><span>Подъёмник и паузы</span><b>${pauseS>0?duration(pauseS):'—'}</b></div>
        <div><span>Ср. спуск / отдых</span><b>${analysis.avgRunS?`${Math.round(analysis.avgRunS/60)} / ${analysis.avgRestS?Math.round(analysis.avgRestS/60):'—'} мин`:'—'}</b></div>
        <div><span>Расход</span><b>${calPerHr!=null?`${fmt(calPerHr)} ккал/ч`:'—'}</b></div>
      </div>
    </div>
    ${totalS>0?`<div class="wo-snow-split"><div class="wo-snow-split-head"><span>Активное время: <b>${duration(activeS)}</b> (${activePct}%)</span><span>Паузы и подъёмники: <b>${duration(pauseS)}</b> (${100-activePct}%)</span></div><div class="wo-snow-split-bar"><div class="wo-snow-split-active" style="width:${activePct}%"></div><div class="wo-snow-split-pause" style="width:${100-activePct}%"></div></div></div>`:''}
    ${prev?`<div class="wo-swim-avg-compare"><span class="wo-swim-avg-prev">Прошлая сессия (${fmtDate(isoDate(prev.start_ts))}): ${duration(prev.duration_s||0)} · ${prev.avg_hr?Math.round(prev.avg_hr)+' уд/мин':'—'} · нагрузка устройства ${prev.load!=null?Math.round(prev.load):'—'} TL</span><div class="wo-swim-chips">${chips}</div></div>`:'<div class="wo-swim-avg-compare"><span class="wo-swim-avg-prev">Предыдущая сессия сноуборда не найдена</span></div>'}
  </div>`;
}
function renderWorkoutPage(w){
  const page=$('#workoutPage');if(!page)return;
  const raw=w.raw||{},gym=w.gym?.detail;
  const isGym=w.source==='opengym'||w.kind==='opengym'||!!w.gym;
  const eyebrow=w.merged?'OPEN GYM · MI FITNESS':isGym?'OPEN GYM':'ТРЕНИРОВКА MI FITNESS';
  const endTs=w.end_ts||((w.start_ts||0)+(w.duration_s||0));
  const hrPts=workoutHrPoints(w);
  const zones=workoutZonesMinutes(w,hrPts);
  const series=w.series||{};
  const stepSum=(series.steps||[]).reduce((a,p)=>a+(p.value||0),0);
  const stepsTotal=raw.steps>0?Math.round(raw.steps):Math.round(stepSum);
  const gymEntries=gym?.entries||[];
  let gymSets=0,gymReps=0,gymVol=0;
  const exStats=gymEntries.map(e=>{
    const sets=(e.sets||[]).filter(s=>s.done!==false);
    const reps=sets.reduce((n,s)=>n+(Number(s.r)||0),0);
    const vol=sets.reduce((n,s)=>n+(Number(s.w)||0)*(Number(s.r)||0),0);
    gymSets+=sets.length;gymReps+=reps;gymVol+=vol;
    return{
      name:capFirst(e.exercise_name||e.name||e.id||'Упражнение'),
      nameEn:e.exercise_name_en?capFirst(e.exercise_name_en):'',
      sets,reps,vol
    };
  });

  const kpis=[
    {label:'Длительность',val:duration(w.duration_s),note:`${timeFmt(w.start_ts)} — ${timeFmt(endTs)}`,dot:cssColor('--cyan')},
    {label:'Активные калории',val:w.calories!=null?`${fmt(Math.round(w.calories))} ккал`:'—',note:(raw.total_calories||raw.total_cal)?`Общие: ${fmt(Math.round(raw.total_calories||raw.total_cal))} ккал`:'За тренировку',dot:cssColor('--amber')},
    {label:'Средний пульс',val:w.avg_hr?`${Math.round(w.avg_hr)} уд/мин`:'—',note:(w.min_hr||w.max_hr)?`Мин ${w.min_hr?Math.round(w.min_hr):'—'} · Макс ${w.max_hr?Math.round(w.max_hr):'—'}`:'Нет замеров пульса',dot:cssColor('--red')}
  ];
  if(w.distance_m>0){
    const distDur=w.distance_duration_s||w.duration_s;
    const pace=fmtPace(raw.avg_pace,w)||((distDur>0)?fmtPace(distDur/(w.distance_m/(sportCat(w)==='swimming'?100:1000)),w):null);
    const spd=fmtSpeed(raw.avg_speed,w)||(distDur>0?`${((w.distance_m/distDur)*3.6).toFixed(1)} км/ч`:null);
    kpis.push({label:'Дистанция',val:w.distance_m>=1000?`${(w.distance_m/1000).toFixed(2)} км`:`${Math.round(w.distance_m)} м`,note:pace?`Темп: ${pace}`:(spd?`Скорость: ${spd}`:''),dot:cssColor('--pink')});
  }else if(exStats.length){
    kpis.push({label:'Тоннаж',val:`${fmt(Math.round(gymVol))} кг`,note:`${gymSets} подх. · ${gymReps} повт.`,dot:cssColor('--pink')});
  }
  if(stepsTotal>0){
    kpis.push({label:'Шаги за тренировку',val:fmt(stepsTotal),note:raw.avg_cadence?`Каденс: ${Math.round(raw.avg_cadence)} шаг/мин`:'За период занятия',dot:cssColor('--purple')});
  }

  const miParts=(w.mi_workouts||[]).length>1
    ?w.mi_workouts.map(m=>`${SPORT_EXACT[m.name]||SPORT_EXACT[m.kind]||m.name} (${duration(m.duration_s)}${m.calories!=null?`, ${Math.round(m.calories)} ккал`:''})`).join(' + ')
    :'';
  const mergeNote=w.merged
    ?(miParts
      ?`Open Gym — основная запись, объединено ${w.mi_workouts.length} зап. Mi Fitness: ${miParts}.`
      :`Open Gym — основная запись, данные Mi Fitness добавлены. Окно объединения: ±${w.merge_window_minutes??60} мин.`)
    :w.gym?'Тренировка из Open Gym.':(raw.avg_pace||w.swolf?'Данные импортированы из Mi Fitness.':'');

  const hrBadges=[
    w.min_hr!=null?`<span class="wo-pill-stat">Мин <b>${Math.round(w.min_hr)}</b></span>`:'',
    w.avg_hr!=null?`<span class="wo-pill-stat">Средн. <b>${Math.round(w.avg_hr)}</b></span>`:'',
    w.max_hr!=null?`<span class="wo-pill-stat">Макс <b>${Math.round(w.max_hr)}</b></span>`:''
  ].filter(Boolean).join('');

  let zonesHtml='<div class="bento-zones"><div class="bento-zones-label"><span>Время в пульсовых зонах</span><b>—</b></div><div class="bento-zone-legend"><span class="muted tiny">Нет данных по зонам</span></div></div>';
  if(zones){
    const zSum=zones.reduce((a,b)=>a+b,0);
    zonesHtml=`<div class="bento-zones"><div class="bento-zones-label"><span>Время в пульсовых зонах</span><b>${Math.round(zSum)} мин</b></div><div class="bento-zone-bar">${bentoZoneBar(zones)}</div><div class="bento-zone-legend">${bentoZoneLegend(zones)}</div></div>`;
  }

  const hasSummaryHr=w.avg_hr!=null||w.min_hr!=null||w.max_hr!=null;
  let hrBody='';
  if(hrPts.length||hasSummaryHr){
    hrBody=`<div id="woHrChart" class="bento-chart-host"></div>${zonesHtml}`;
  }else{
    hrBody=`<div class="empty">Нет данных пульса за период этой тренировки</div>${zonesHtml}`;
  }

  const availMetrics=Object.keys(METRIC_META).filter(k=>Array.isArray(series[k])&&series[k].length>0);
  if(availMetrics.length&&!availMetrics.includes(state.workoutMetricKey))state.workoutMetricKey=availMetrics[0];

  const gauges=[];
  const aerobic=raw.train_effect??raw.aerobic_effect;
  const anaerobic=raw.anaerobic_effect??raw.anaerobic_train_effect;
  const vo2=raw.vo2_max;
  const load=w.load??raw.train_load??raw.training_load;
  const vit=w.vit??raw.vitality;
  if(aerobic>0)gauges.push(ringCard('Аэробный эффект',aerobic>=4?'Отличный рост':aerobic>=3?'Улучшение':'Поддержание',Number(aerobic).toFixed(1),aerobic/5,cssColor('--cyan')));
  if(anaerobic>0)gauges.push(ringCard('Анаэробный эффект',anaerobic>=3?'Высокий стимул':'Базовый вклад',Number(anaerobic).toFixed(1),anaerobic/5,cssColor('--pink')));
  if(vo2>0)gauges.push(ringCard('VO₂ max','МПК / выносливость',String(Math.round(vo2)),vo2/70,cssColor('--lime')));
  if(load>0)gauges.push(ringCard('Нагрузка устройства',load>=100?'Высокая':load>=50?'Умеренная':'Лёгкая',String(Math.round(load)),Math.min(1,load/200),cssColor('--amber')));
  if(vit>0)gauges.push(ringCard('Активность','Баллы дня',String(Math.round(vit)),Math.min(1,vit/100),cssColor('--purple')));
  const swolfVal=w.swolf||raw.avg_swolf;if(swolfVal>0)gauges.push(ringCard('SWOLF','Эффективность гребка',String(Math.round(swolfVal)),Math.max(0.15,Math.min(1,1-(swolfVal-30)/120)),cssColor('--cyan')));

  const splitRaw=(Array.isArray(raw.km_split)?raw.km_split:Array.isArray(raw.splits)?raw.splits:null);
  let splitsHtml='';
  if(splitRaw&&splitRaw.length){
    const vals=splitRaw.map(x=>Number(typeof x==='number'?x:(x?.pace??x?.duration??x?.time))).filter(v=>Number.isFinite(v)&&v>0);
    if(vals.length){
      const best=Math.min(...vals),worst=Math.max(...vals,best+1);
      splitsHtml=`<div class="panel"><div class="panel-head"><div><h3>Отрезки по километрам</h3><p class="muted">Темп прохождения дистанции</p></div></div><div class="wo-splits">${vals.map((v,idx)=>{const p=fmtPace(v)||`${Math.round(v)} с`;const wPct=Math.max(25,Math.min(100,(v/worst)*100));return `<div class="wo-split-row${v===best?' best':''}"><span class="wo-split-km">${idx+1} км</span><div class="wo-split-track"><i style="width:${wPct.toFixed(1)}%"></i></div><span class="wo-split-val">${p}</span></div>`}).join('')}</div></div>`;
    }
  }

  const gymTiming=w.gym?enrichGymSets(exStats,gym,hrPts,series.steps||[]):{ordered:[],avgGapSec:null,timedCount:0};
  w._gymExStats=exStats;

  let gymHtml='';
  if(w.gym){
    const volEx=exStats.filter(e=>e.vol>0);
    const maxVol=Math.max(1,...volEx.map(e=>e.vol));
    const volBars=volEx.length?`<div class="wo-vol-head">Тоннаж по упражнениям (% от максимального за тренировку)</div><div class="wo-vol-bars">${volEx.slice(0,10).map(e=>{const pct=Math.round((e.vol/maxVol)*100);return `<div class="wo-vol-row"><span class="wo-vol-name" title="${esc(e.name)}">${esc(e.name)}</span><div class="wo-vol-track"><i style="width:${Math.max(3,pct)}%"></i></div><span class="wo-vol-val">${fmt(Math.round(e.vol))} кг · ${pct}%</span></div>`}).join('')}</div>`:'';
    const timeEx=exStats.filter(e=>e.fullSec!=null&&e.fullSec>0);
    const totalGymSec=timeEx.reduce((a,e)=>a+e.fullSec,0)||1;
    const maxTime=Math.max(1,...timeEx.map(e=>e.fullSec));
    const timeBars=timeEx.length?`<div class="wo-vol-head wo-time-head">Время по упражнениям (полное время с перерывом / время подходов)</div><div class="wo-vol-bars">${timeEx.slice(0,12).map(e=>{const wPct=Math.round((e.fullSec/maxTime)*100);const sharePct=Math.round((e.fullSec/totalGymSec)*100);const sub=e.execSec>0?` · подх. ${shortDur(e.execSec)}`:'';return `<div class="wo-vol-row"><span class="wo-vol-name" title="${esc(e.name)}">${esc(e.name)}</span><div class="wo-vol-track time"><i style="width:${Math.max(3,wPct)}%"></i></div><span class="wo-vol-val">${shortDur(e.fullSec)}${sub} · ${sharePct}%</span></div>`}).join('')}</div>`:'';
    const hrLo=hrPts.length?Math.min(...hrPts.map(p=>p.value)):60;
    const hrHi=hrPts.length?Math.max(hrLo+10,...hrPts.map(p=>p.value)):160;
    const renderSetRow=(row,idx)=>{
      const s=row.raw;
      const bits=[];
      if(row.durSec!=null){
        bits.push(`<span class="wo-set-tag dur" title="${row.durSource==='timer'?'Длительность по таймеру Open Gym':'Длительность подхода'}">Подход: ${shortDur(row.durSec)}</span>`);
      }
      if(row.gapSec!=null){
        const isFirstInEx=idx===0;
        const gLabel=row.gapIsRest
          ?(isFirstInEx?'Переход':'Перерыв')
          :(isFirstInEx?'Переход + подход':'Перерыв + подход');
        const gTip=row.gapIsRest
          ?'Чистый перерыв от конца предыдущего подхода до старта этого'
          :`Между завершением прошлого подхода и завершением этого прошло ${shortDur(row.gapSec)} (суммарно: перерыв и сам подход, так как время старта подхода не записано)`;
        bits.push(`<span class="wo-set-tag gap" title="${gTip}"><span class="wo-set-tag-label">${gLabel}: </span>${shortDur(row.gapSec)}</span>`);
      }else if(row.fromStartSec!=null){
        bits.push(`<span class="wo-set-tag gap" title="Время от начала тренировки до завершения 1-го подхода"><span class="wo-set-tag-label">От старта: </span>${shortDur(row.fromStartSec)}</span>`);
      }
      if(row.hr){
        const hrLabel=row.hr.exact?`♥ ${row.hr.bpm}`:`♥ ~${row.hr.bpm}`;
        const hrTip=row.hr.exact
          ?`Пульс Mi Fitness: ${row.hr.bpm} уд/мин (замер в ${timeSecFmt(row.hr.ts)})`
          :`Оценка пульса Mi Fitness: ~${row.hr.bpm} уд/мин (интерполяция между ${timeFmt(row.hr.prev.ts)} [${Math.round(row.hr.prev.value)}] и ${timeFmt(row.hr.next.ts)} [${Math.round(row.hr.next.value)}])`;
        const barPct=Math.max(12,Math.min(100,Math.round(((row.hr.bpm-hrLo)/(hrHi-hrLo))*100)));
        bits.push(`<span class="wo-set-tag hr${row.hr.exact?'':' approx'}" title="${hrTip}">${hrLabel}<i class="wo-hr-mini"><b style="width:${barPct}%"></b></i></span>`);
      }
      if(s.restHr?.avg||s.restHr?.max){
        const rVal=Math.round(s.restHr.max||s.restHr.avg);
        bits.push(`<span class="wo-set-tag rest-hr" title="Пульс отдыха из Open Gym">отдых ♥ ${rVal}</span>`);
      }
      return `<div class="wo-set-row"><div class="wo-set-main"><span class="wo-set-num">#${idx+1}</span>${setMetricBadges(s)}</div>${bits.length?`<div class="wo-set-meta">${bits.join('')}</div>`:''}</div>`;
    };
    const exCards=exStats.length?`<div class="wo-ex-grid">${exStats.map((e,exIdx)=>{
      const hasExChart=hrPts.length&&e.setRows?.some(r=>r.atSec);
      const showEn=e.nameEn&&e.nameEn.toLowerCase()!==e.name.toLowerCase();
      const timeTags=[];
      if(e.fullSec!=null&&e.fullSec>0)timeTags.push(`<span class="wo-set-tag" title="Полное время на упражнение (от завершения прошлого упражнения или старта тренировки до конца последнего подхода)">Полное время: ${shortDur(e.fullSec)}</span>`);
      if(e.execSec>0)timeTags.push(`<span class="wo-set-tag dur" title="Длительность самого упражнения (от первого до последнего подхода)">Упражнение: ${shortDur(e.execSec)}</span>`);
      if(e.setsDurSec>0)timeTags.push(`<span class="wo-set-tag dur" title="Суммарное время под нагрузкой по таймеру">Подходы: ${shortDur(e.setsDurSec)}</span>`);
      if(e.stepsTotal>0)timeTags.push(`<span class="wo-set-tag steps" title="Оценка шагов и среднего каденса за время упражнения по поминутным данным Mi Fitness">~${fmt(e.stepsTotal)} шаг.${e.stepsCadence?` · ${e.stepsCadence}/мин`:""}</span>`);
      if(e.intraGapCount>0){
        const gapTitle=e.intraGapAllPure?'Чистые перерывы между подходами этого упражнения':'Сумма и среднее интервалов между подходами (перерыв + сам подход, т.к. длительность подходов не замерена)';
        const gapPrefix=e.intraGapAllPure?'Перерывы':'Паузы между подх.';
        timeTags.push(`<span class="wo-set-tag gap" title="${gapTitle}">${gapPrefix}: ${shortDur(e.intraGapSum)} (ср. ${shortDur(e.intraGapAvg)})</span>`);
      }
      return `<div class="wo-ex-card"><div class="wo-ex-head"><div class="wo-ex-title">${esc(e.name)}${showEn?` <span class="wo-ex-en">(${esc(e.nameEn)})</span>`:''}</div>${e.vol?`<div class="wo-ex-vol">${fmt(Math.round(e.vol))} кг</div>`:''}</div><div class="wo-ex-meta">${e.sets.length} подх.${e.reps?` · ${e.reps} повт.`:''}${e.timeRange?` · ${e.timeRange}`:''}</div>${timeTags.length?`<div class="wo-ex-times">${timeTags.join('')}</div>`:''}${hasExChart?`<div id="woExHr-${exIdx}" class="wo-ex-chart-box"></div>`:''}${e.setRows?.length?`<div class="wo-set-list">${e.setRows.map(renderSetRow).join('')}</div>`:''}</div>`;
    }).join('')}</div>`:'<p class="muted">Нет подробностей по упражнениям.</p>';
    const timingNote=gymTiming.ordered.length
      ?(gymTiming.timedCount===0
        ?`Ср. интервал между отметками: ${gymTiming.avgGapSec!=null?shortDur(gymTiming.avgGapSec):'—'} · Для силовых подходов на повторения Open Gym фиксирует только момент отметки завершения — поэтому интервал между отметками включает и отдых, и сам подход.`
        :(gymTiming.timedCount<gymTiming.ordered.length
          ?`Ср. интервал: ${gymTiming.avgGapSec!=null?shortDur(gymTiming.avgGapSec):'—'} · для силовых подходов на повторения Open Gym фиксирует только момент завершения (длительность пишется только для упражнений на время / кардио).`
          :`Ср. перерыв между подходами: ${gymTiming.avgGapSec!=null?shortDur(gymTiming.avgGapSec):'—'}`))
      :'Время подходов, перерывы и график пульса Mi Fitness';
    gymHtml=`<div class="panel gym-cmp-panel"><div class="panel-head"><div><h3>Силовая программа · ${esc(w.gym.name||workoutTitle(w))}</h3><p class="muted">Статистика упражнений в сравнении с прошлыми тренировками</p></div><span class="unit">Open Gym</span></div>${gymComparisonHtml(w)}</div><div class="panel wo-ex-panel"><div class="panel-head"><div><h3>Упражнения и подходы</h3><p class="muted">${esc(timingNote)}</p></div><button type="button" class="wo-info-btn" id="woExInfoBtn" aria-expanded="false" aria-controls="woExInfoPop" aria-label="Справка по обозначениям" title="Что означают элементы"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10.5v6"/><circle cx="12" cy="7.5" r=".7" fill="currentColor" stroke="none"/></svg></button></div><div class="wo-info-pop" id="woExInfoPop" hidden>
      <div class="wo-info-pop-head"><span>Что означают элементы в карточках</span><button type="button" class="wo-info-close" id="woExInfoClose" aria-label="Закрыть">✕</button></div>
      <div class="wo-info-grid">
        <div class="wo-info-item"><span class="wo-set-tag">Полное время</span><span>От конца прошлого упражнения (или старта тренировки) до конца последнего подхода текущего, включая переходы и отдых.</span></div>
        <div class="wo-info-item"><span class="wo-set-tag dur">Упражнение</span><span>Время от 1-го до последнего подхода внутри упражнения.</span></div>
        <div class="wo-info-item"><span class="wo-set-tag dur">Подход / Подходы</span><span>Длительность под нагрузкой (пишется Open Gym для упражнений на время, например планки; для подходов на повторения Open Gym её не замеряет).</span></div>
        <div class="wo-info-item"><span class="wo-set-tag gap">От старта</span><span>Время от начала тренировки до завершения 1-го подхода.</span></div>
        <div class="wo-info-item"><span class="wo-set-tag gap">Переход + подход</span><span>Время от последнего подхода предыдущего упражнения до 1-го подхода этого (с учётом самого подхода, если его длительность не замерена).</span></div>
        <div class="wo-info-item"><span class="wo-set-tag gap">Перерыв + подход</span><span>Интервал между отметками подходов внутри упражнения (включает и отдых, и сам подход, если его длительность не замерена).</span></div>
        <div class="wo-info-item"><span class="wo-set-tag gap">Паузы / Перерывы</span><span>Суммарное и среднее время пауз между подходами упражнения.</span></div>
        <div class="wo-info-item"><span class="wo-set-tag steps">~2 382 шаг.</span><span>Оценка шагов и среднего каденса за время кардио-подхода по поминутным данным Mi Fitness.</span></div>
        <div class="wo-info-item"><span class="wo-info-tags"><span class="wo-set-tag hr">♥ 102</span><span class="wo-set-tag hr approx">♥ ~104</span></span><span>Пульс Mi Fitness в момент подхода: красный — точный замер, оранжевый со знаком ~ — оценка между редкими замерами; <span class="wo-set-tag rest-hr">отдых ♥ 69</span> — пульс отдыха из Open Gym.</span></div>
      </div>
    </div>${exCards}</div>`;
  }

  const rawRows=Object.entries(raw).map(([k,v])=>{
    const meta=RAW_META[k];if(!meta)return'';
    if(v===null||v===undefined||typeof v==='object')return'';
    const num=Number(v);if(Number.isFinite(num)&&num<=0&&k!=='main_posture')return'';
    const formatted=meta[1](v,w);if(!formatted)return'';
    return `<div class="compare-stat"><span>${esc(meta[0])}</span><b>${esc(formatted)}</b></div>`;
  }).filter(Boolean).join('');

  page.innerHTML=`<div class="wo-page">
    <div class="wo-top-nav">
      <button class="btn outline wo-back" type="button" id="woBackBtn">← Назад к тренировкам</button>
      <div class="source-tags">${sourceTags(w)}</div>
    </div>
    <div class="panel wo-hero">
      <div class="wo-hero-top">
        <div class="wo-hero-main">
          <div class="wo-hero-icon cat-${sportIconCat(w.kind,w)}">${sportIcon(w.kind,w)}</div>
          <div>
            <div class="eyebrow">${esc(eyebrow)}</div>
            <h2 class="wo-hero-title">${esc(workoutTitle(w))}</h2>
            <div class="wo-hero-meta"><span>${dateFmt(w.start_ts)}</span><span>${timeFmt(w.start_ts)} — ${timeFmt(endTs)}</span><span>${duration(w.duration_s)}</span>${swimStyle(w)?`<span>${esc(swimStyle(w))}</span>`:""}</div>
          </div>
        </div>
      </div>
      ${mergeNote?`<div class="wo-hero-note">${esc(mergeNote)}</div>`:''}
    </div>
    <div class="wo-kpis">${kpis.map(k=>`<div class="wo-kpi"><div class="wo-kpi-head"><span>${esc(k.label)}</span><span class="wo-kpi-dot" style="background:${k.dot}"></span></div><div class="wo-kpi-val">${esc(k.val)}</div><div class="wo-kpi-note">${esc(k.note)}</div></div>`).join('')}</div>
    <div class="panel"><div class="panel-head"><div><h3>Пульс за тренировку</h3><p class="muted">Динамика ЧСС по минутам занятия</p></div><div class="wo-hr-badges">${hrBadges}</div></div>${hrBody}</div>
    ${swimAveragesHtml(w)}
    ${snowboardPanelHtml(w)}
    ${gymHtml}
    ${availMetrics.length?`<div class="panel"><div class="panel-head"><div><h3>Показатели за период</h3><p class="muted">Детализация активности во время тренировки</p></div><div class="pills" id="woMetricPills">${availMetrics.map(k=>`<button type="button" data-wmetric="${k}" class="${k===state.workoutMetricKey?'active':''}">${esc(METRIC_META[k].label)}</button>`).join('')}</div></div><div class="chart-box"><canvas id="woMetricChart"></canvas></div></div>`:''}
    ${gauges.length?`<div class="panel"><div class="panel-head"><div><h3>Тренировочный эффект и форма</h3><p class="muted">Физиологические оценки занятия</p></div></div><div class="wo-gauges">${gauges.join('')}</div></div>`:''}
    ${splitsHtml}
    ${rawRows?`<div class="panel"><div class="panel-head"><div><h3>Дополнительные показатели</h3><p class="muted">Данные, зафиксированные устройством</p></div></div><div class="wo-raw-grid">${rawRows}</div></div>`:''}
  </div>`;

  const infoBtn=$('#woExInfoBtn'),infoPop=$('#woExInfoPop'),infoClose=$('#woExInfoClose');
  if(infoBtn&&infoPop){
    const setInfoOpen=open=>{infoPop.hidden=!open;infoBtn.setAttribute('aria-expanded',String(open));infoBtn.classList.toggle('active',open)};
    infoBtn.addEventListener('click',e=>{e.stopPropagation();setInfoOpen(infoPop.hidden)});
    if(infoClose)infoClose.addEventListener('click',()=>setInfoOpen(false));
  }
  const pills=$('#woMetricPills');
  if(pills){
    pills.addEventListener('click',e=>{
      const btn=e.target.closest('button[data-wmetric]');if(!btn)return;
      state.workoutMetricKey=btn.dataset.wmetric;
      $$('button',pills).forEach(b=>b.classList.toggle('active',b===btn));
      renderWorkoutMetricChart(w);
    });
  }
  renderWorkoutCharts(w);
}
function renderWorkoutCharts(w){
  renderWorkoutHrChart(w);
  renderWorkoutExCharts(w);
  renderWorkoutMetricChart(w);
  renderWorkoutSwimChart(w);
}
function renderWorkoutSwimChart(w){
  const canvasEl=$('#woSwimChart');if(!canvasEl)return;
  const d=setupCanvas('woSwimChart');if(!d)return;
  const{canvas,ctx,w:W,h:H}=d,pal=palette(),raw=w.raw||{};
  const avgP=raw.avg_pace>0?Number(raw.avg_pace):(w.distance_m>0&&w.duration_s>0?w.duration_s/(w.distance_m/100):null);
  const bestP=raw.max_pace>0?Number(raw.max_pace):null;
  const slowP=raw.min_pace>0?Number(raw.min_pace):null;
  const avgF=raw.avg_stroke_frequency>0?Number(raw.avg_stroke_frequency):null;
  const maxF=raw.max_stroke_freq>0?Number(raw.max_stroke_freq):null;
  const swolf=Number(w.swolf||raw.avg_swolf||0);
  const bestSwolf=raw.best_swolf>0?Number(raw.best_swolf):null;
  const sc=raw.stroke_count>0?Number(raw.stroke_count):null;
  const turns=raw.turn_count>0?Number(raw.turn_count):null;

  const rows=[];
  if(avgP){
    const lo=bestP&&bestP<avgP?bestP:Math.max(30,Math.floor(avgP*0.5/10)*10);
    const hi=slowP&&slowP>avgP?slowP:Math.ceil(avgP*1.5/10)*10;
    const pct=Math.max(0.06,Math.min(0.96,(avgP-lo)/Math.max(1,hi-lo)));
    rows.push({
      label:'Темп / 100м',
      val:fmtSwimPaceSec(avgP),
      pct,
      minLabel:fmtSwimPaceSec(lo).replace('/100м',''),
      maxLabel:fmtSwimPaceSec(hi).replace('/100м',''),
      color:pal.c3,
      tip:`Средний темп: ${fmtSwimPaceSec(avgP)}`+(bestP?`\nЛучший темп: ${fmtSwimPaceSec(bestP)}`:'')+(slowP?`\nМедленный темп: ${fmtSwimPaceSec(slowP)}`:'')
    });
  }
  if(avgF||maxF){
    const top=Math.max(30,Math.ceil((maxF||avgF||30)/10)*10);
    const pct=avgF?Math.max(0.05,Math.min(1,avgF/top)):1;
    rows.push({
      label:'Частота гребков',
      val:`${avgF??maxF} гр/мин`,
      pct,
      maxPct:maxF?Math.min(1,maxF/top):null,
      minLabel:'0',
      maxLabel:`${top} гр/мин`,
      color:pal.c1,
      tip:`Средняя частота: ${avgF??'—'} гр/мин`+(maxF?`\nПиковая частота: ${maxF} гр/мин`:'')
    });
  }
  if(swolf>0){
    const top=Math.max(100,Math.ceil(swolf*1.25/20)*20);
    const pct=Math.max(0.06,Math.min(1,swolf/top));
    rows.push({
      label:'SWOLF',
      val:String(Math.round(swolf)),
      pct,
      minLabel:'0',
      maxLabel:String(top),
      color:pal.c2,
      tip:`Средний SWOLF: ${Math.round(swolf)}`+(bestSwolf?`\nЛучший SWOLF: ${Math.round(bestSwolf)}`:'')+'\nЧем ниже SWOLF, тем эффективнее гребок'
    });
  }
  if(sc&&w.distance_m>0){
    const mPerStroke=w.distance_m/sc;
    const perPool=turns?(sc/turns):null;
    const top=Math.max(3,Math.ceil(mPerStroke*1.4));
    const pct=Math.max(0.06,Math.min(1,mPerStroke/top));
    rows.push({
      label:'Длина гребка',
      val:`${mPerStroke.toFixed(2)} м`,
      pct,
      minLabel:'0 м',
      maxLabel:`${top} м`,
      color:pal.c4,
      tip:`Дистанция за гребок: ${mPerStroke.toFixed(2)} м\nВсего гребков: ${fmt(Math.round(sc))}`+(perPool?`\nГребков на бассейн: ${perPool.toFixed(1)}`:'')
    });
  }
  if(!rows.length){drawEmpty(ctx,W,H,pal,'Нет показателей темпа и гребков');canvas.onmousemove=null;return}

  const compact=W<520;
  const padL=compact?116:146,padR=compact?96:116,padT=8,padB=6;
  const rowH=(H-padT-padB)/rows.length;
  const barH=Math.min(10,Math.max(7,rowH*0.26));
  const trackW=Math.max(60,W-padL-padR);

  rows.forEach((r,idx)=>{
    const cy=padT+rowH*idx+rowH*0.44;
    ctx.fillStyle=pal.fg;ctx.font='600 12px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText(r.label,4,cy);

    const tx=padL,ty=cy-barH/2;
    ctx.fillStyle=cssColor('--surface-hover');ctx.beginPath();ctx.roundRect(tx,ty,trackW,barH,barH/2);ctx.fill();
    if(r.maxPct!=null){
      ctx.fillStyle=r.color;ctx.globalAlpha=0.25;ctx.beginPath();ctx.roundRect(tx,ty,Math.max(barH,trackW*r.maxPct),barH,barH/2);ctx.fill();ctx.globalAlpha=1;
    }
    const fw=Math.max(barH,trackW*r.pct);
    ctx.fillStyle=r.color;ctx.beginPath();ctx.roundRect(tx,ty,fw,barH,barH/2);ctx.fill();

    ctx.fillStyle=pal.muted;ctx.font='10px ui-monospace,monospace';ctx.textBaseline='top';
    ctx.textAlign='left';ctx.fillText(r.minLabel,tx,ty+barH+3);
    ctx.textAlign='right';ctx.fillText(r.maxLabel,tx+trackW,ty+barH+3);

    ctx.fillStyle=r.color;ctx.font='700 12px ui-monospace,monospace';ctx.textAlign='right';ctx.textBaseline='middle';
    ctx.fillText(r.val,W-4,cy);
  });

  bindChartPointer(canvas,(clientX,clientY)=>{
    const rect=canvas.getBoundingClientRect(),rx=clientX-rect.left,y=clientY-rect.top;
    const idx=Math.floor((y-padT)/rowH);
    if(idx<0||idx>=rows.length){clearActiveChart(canvas);return false}
    const cy=padT+rowH*idx+rowH*0.44;
    showGuide(canvas,{l:padL,r:padR,t:padT,b:padB},rx>=padL&&rx<=rect.width-padR?rx:null,cy);
    showTip(clientX,clientY,rows[idx].tip);
    return true;
  });
}
function workoutHrMarkers(w,pts){
  const markers=[],bands=[];
  const cat=sportCat(w);
  const exStats=w._gymExStats||[];
  if(exStats.length){
    exStats.forEach(ex=>{
      const rows=(ex.setRows||[]).filter(r=>r.atSec);
      if(!rows.length)return;
      const e0=Math.min(...rows.map(r=>r.startSec)),e1=Math.max(...rows.map(r=>r.endSec));
      bands.push({x0:e0,x1:Math.max(e0+30,e1),color:'rgba(247,79,158,0.06)',kind:ex.name});
      rows.forEach((r,idx)=>{
        markers.push({x0:r.startSec,x1:Math.max(r.startSec+25,r.endSec),color:cssColor('--pink'),kind:`Подход #${idx+1} · ${ex.name}`});
      });
    });
    return{markers,bands};
  }
  if(cat==='snowboarding'){
    const{runs}=snowboardRuns(w);
    runs.forEach((r,idx)=>{
      markers.push({x0:r.startTs,x1:r.endTs+60,color:cssColor('--blue'),label:`#${idx+1}`,kind:`Спуск #${idx+1}`});
    });
    return{markers,bands};
  }
  if(cat==='tennis'){
    const{runs}=snowboardRuns(w);
    runs.forEach((r,idx)=>{
      markers.push({x0:r.startTs,x1:r.endTs+60,color:cssColor('--lime'),label:`#${idx+1}`,kind:`Активный гейм #${idx+1}`});
    });
    return{markers,bands};
  }
  // Steady-state / cardio sports: highlight sustained high-intensity intervals (>=133 bpm, >=2 min)
  let cur=null;
  const raw=[];
  for(const p of pts){
    if(p.value>=133){
      if(!cur)cur={x0:p.ts,x1:p.ts+60,count:1};
      else{cur.x1=p.ts+60;cur.count+=1}
    }else if(cur){raw.push(cur);cur=null}
  }
  if(cur)raw.push(cur);
  const col=sportChartColor(cat);
  raw.filter(r=>r.count>=2).forEach(r=>{
    markers.push({x0:r.x0,x1:r.x1,color:col,kind:'Интенсивный участок (Аэробная+)'});
  });
  return{markers,bands};
}
function renderWorkoutHrChart(w){
  const host=$('#woHrChart');if(!host)return;
  const pts=workoutHrPoints(w);
  const summaryOnly=!pts.length;
  const lo=Number(w.min_hr||w.avg_hr||60),avgVal=Number(w.avg_hr||lo),hi=Number(w.max_hr||avgVal);
  const endTs=Math.max((w.start_ts||0)+60,w.end_ts||(w.start_ts||0)+(w.duration_s||60));
  const plotPts=pts.length?pts:[
    {ts:w.start_ts,offset:0,value:lo,label:'Старт / мин'},
    {ts:Math.round(w.start_ts+(endTs-w.start_ts)*0.35),offset:Math.round((endTs-w.start_ts)*0.35),value:avgVal,label:'Средний'},
    {ts:Math.round(w.start_ts+(endTs-w.start_ts)*0.7),offset:Math.round((endTs-w.start_ts)*0.7),value:hi,label:'Пик / макс'},
    {ts:endTs,offset:endTs-w.start_ts,value:avgVal,label:'Финиш'},
  ];
  const vals=plotPts.map(p=>p.value);
  const yMin=Math.max(40,Math.floor(Math.min(...vals)/10)*10-5);
  const yMax=Math.max(yMin+20,Math.min(220,Math.ceil(Math.max(...vals)/10)*10+5));
  const avg=Math.round(Number(w.avg_hr||vals.reduce((a,b)=>a+b,0)/vals.length));
  const{markers,bands}=summaryOnly?{markers:[],bands:[]}:workoutHrMarkers(w,plotPts);
  const xMin=plotPts[0].ts,xMax=Math.max(xMin+60,plotPts.at(-1).ts);
  const tickCount=4;
  const xTicks=Array.from({length:tickCount+1},(_,i)=>{
    const ts=xMin+(xMax-xMin)*(i/tickCount);
    return{x:ts,label:timeFmt(ts)};
  });
  const data=plotPts.map(p=>{
    const bpm=Math.round(p.value);
    const m=markers.find(mk=>p.ts>=mk.x0&&p.ts<=mk.x1);
    const b=!m?bands.find(bk=>p.ts>=bk.x0&&p.ts<=bk.x1&&bk.kind):null;
    const note=summaryOnly?`${p.label} · нет поминутного ЧСС`:(m?m.kind:(b?b.kind:''));
    return{
      x:p.ts,y:p.value,value:p.value,
      tip:`${timeFmt(p.ts)} (+${elapsedFmt(p.offset)})\nПульс: ${bpm} уд/мин · ${hrZoneLabel(bpm)}${note?`\n${note}`:''}`
    };
  });
  bentoLineChart('woHrChart',data,{height:230,zoneColoring:true,dashed:summaryOnly,yMin,yMax,yStep:20,avg,markers,bands,xMin,xMax,xTicks,empty:'Нет данных пульса'});
}
function renderWorkoutExCharts(w){
  const exStats=w._gymExStats||[];if(!exStats.length)return;
  const hrPts=workoutHrPoints(w);if(!hrPts.length)return;
  const vals=hrPts.map(p=>p.value);
  const yMin=Math.max(40,Math.floor(Math.min(...vals)/10)*10-5);
  const yMax=Math.max(yMin+20,Math.min(220,Math.ceil(Math.max(...vals)/10)*10+5));
  exStats.forEach((ex,exIdx)=>{
    const hostId=`woExHr-${exIdx}`;
    const host=$(`#${hostId}`);if(!host)return;
    const rows=(ex.setRows||[]).filter(r=>r.atSec);
    if(!rows.length)return;
    const rawMin=Math.min(...rows.map(r=>r.startSec));
    const rawMax=Math.max(...rows.map(r=>r.endSec));
    const span=Math.max(60,rawMax-rawMin);
    const edgePad=Math.max(30,Math.round(span*0.18));
    const winStart=rawMin-edgePad,winEnd=rawMax+edgePad,winSpan=Math.max(1,winEnd-winStart);
    const samples=[];
    const steps=28;
    for(let i=0;i<=steps;i++){
      const ts=winStart+(winSpan*i)/steps;
      const h=hrAtTs(hrPts,ts);
      if(h)samples.push({ts,bpm:h.bpm,sparse:h.sparse});
    }
    if(!samples.length)return;
    const markers=rows.map((r,idx)=>({
      x0:r.startSec,x1:Math.max(r.startSec+12,r.endSec),
      color:r.durSec!=null?cssColor('--cyan'):cssColor('--pink'),
      label:`#${idx+1}`,
    }));
    const data=samples.map(s=>{
      const bpm=Math.round(s.bpm);
      let near=null,nearD=Infinity;
      rows.forEach((r,idx)=>{const dd=Math.abs(r.atSec-s.ts);if(dd<nearD){nearD=dd;near={r,idx}}});
      const setLine=near&&nearD<=Math.max(15,winSpan/14)?`\nПодход #${near.idx+1} · ${setMetricText(near.r.raw)}`:'';
      return{
        x:s.ts,y:s.bpm,value:s.bpm,
        tip:`${timeFmt(s.ts)}\nПульс: ${s.sparse?'~':''}${bpm} уд/мин · ${hrZoneLabel(bpm)}${setLine}`
      };
    });
    bentoLineChart(hostId,data,{
      height:96,pad:{l:32,r:10,t:10,b:18},zoneColoring:true,
      yMin,yMax,yStep:20,markers,xMin:winStart,xMax:winEnd,
      xTicks:[{x:winStart,label:timeFmt(winStart)},{x:winEnd,label:timeFmt(winEnd)}],
      empty:'Нет пульса'
    });
  });
}
function renderWorkoutMetricChart(w){
  const canvasEl=$('#woMetricChart');if(!canvasEl)return;
  const key=state.workoutMetricKey,meta=METRIC_META[key];if(!meta)return;
  const rawPts=w.series?.[key]||[];
  const d=setupCanvas('woMetricChart');if(!d)return;
  const{canvas,ctx,w:W,h:H}=d,pal=palette(),pad={l:42,r:12,t:12,b:24};
  const pts=rawPts.map(p=>({ts:Number(p.ts),offset:Math.max(0,Number(p.ts)-w.start_ts),value:Number(p.value)})).filter(p=>Number.isFinite(p.value));
  if(!pts.length){drawEmpty(ctx,W,H,pal,'Нет замеров за выбранный интервал');canvas.onmousemove=null;return}
  const vals=pts.map(p=>p.value);
  const minY=key==='spo2'?Math.max(70,Math.floor(Math.min(...vals)-2)):0;
  const maxY=key==='spo2'?100:Math.max(10,Math.ceil(Math.max(...vals)*1.15));
  drawGrid(ctx,pad,W,H,maxY,minY,pal,v=>key==='spo2'?`${Math.round(v)}%`:`${Math.round(v)}`);
  drawXLabels(ctx,pad,W,H,pts.map(p=>timeFmt(p.ts)),pal);
  const plotW=W-pad.l-pad.r,plotH=H-pad.t-pad.b;
  const xOf=i=>pad.l+(pts.length===1?plotW/2:(i/(pts.length-1))*plotW);
  const yOf=v=>pad.t+plotH*(1-Math.max(0,Math.min(1,(v-minY)/(maxY-minY))));

  if(meta.sum){
    const bw=Math.min(26,Math.max(2,(plotW/Math.max(1,pts.length))*0.72));
    ctx.fillStyle=meta.color;ctx.globalAlpha=0.78;
    pts.forEach((p,i)=>{const bh=Math.max(1,pad.t+plotH-yOf(p.value));ctx.fillRect(xOf(i)-bw/2,yOf(p.value),bw,bh)});
    ctx.globalAlpha=1;
  }else if(pts.length>1){
    const grad=ctx.createLinearGradient(0,pad.t,0,pad.t+plotH);
    grad.addColorStop(0,meta.color+'44');grad.addColorStop(1,meta.color+'05');
    ctx.fillStyle=grad;ctx.beginPath();
    pts.forEach((p,i)=>{const x=xOf(i),y=yOf(p.value);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
    ctx.lineTo(xOf(pts.length-1),pad.t+plotH);ctx.lineTo(xOf(0),pad.t+plotH);ctx.closePath();ctx.fill();
    ctx.strokeStyle=meta.color;ctx.lineWidth=2;ctx.beginPath();
    pts.forEach((p,i)=>{const x=xOf(i),y=yOf(p.value);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
    ctx.stroke();
  }else{
    ctx.fillStyle=meta.color;ctx.beginPath();ctx.arc(xOf(0),yOf(pts[0].value),4,0,Math.PI*2);ctx.fill();
  }
  attachHover(canvas,pad,pts.length,i=>{
    const p=pts[i];
    const v=key==='spo2'?`${p.value.toFixed(1)}%`:`${fmt(Math.round(p.value))}${meta.unit?' '+meta.unit:''}`;
    return `${timeFmt(p.ts)} (+${elapsedFmt(p.offset)})\n${meta.label}: ${v}`;
  });
}
function renderCompare(data){const people=data.people||[],el=$('#compareList');if(!people.length){el.innerHTML=`<div class="panel empty">${data.needs_consent?'Чтобы увидеть сравнение, сначала включите согласие на обмен сводными показателями.':'Пока другие участники не разрешили сравнение.'}</div>`;return}const me=people.find(p=>p.is_me);el.innerHTML=people.map(p=>{const delta=p.is_me?0:p.workouts-(me?.workouts||0);return `<article class="compare-card"><h3>${esc(p.username)} ${p.is_me?'<span class="unit">Вы</span>':''}</h3><div class="compare-stat"><span>Тренировки за период</span><b>${fmt(p.workouts)}${p.is_me?'':` · ${delta>0?'+':''}${fmt(delta)} к вам`}</b></div><div class="compare-stat"><span>${p.is_me?'Дней с тренировками':'Совпавшие дни тренировок'}</span><b>${fmt(p.common_workout_days)}</b></div><div class="compare-stat"><span>Шаги за 30 дней</span><b>${fmt(p.last_30_days.steps)}</b></div><div class="compare-stat"><span>Калории, ккал · 30 дней</span><b>${fmt(p.last_30_days.calories)}</b></div><div class="compare-stat"><span>Пульс, средний</span><b>${p.last_30_days.heart_rate?`${p.last_30_days.heart_rate} уд/мин`:'—'}</b></div><div class="compare-stat"><span>Сон, средний</span><b>${p.last_30_days.sleep_minutes?`${(p.last_30_days.sleep_minutes/60).toFixed(1)} ч`:'—'}</b></div></article>`}).join('')}
const SETTINGS_CATS={
  integrations:['Интеграции','Mi Fitness, Open Gym и импорт архива','M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1'],
  workouts:['Тренировки','Объединение записей Open Gym и Mi Fitness','M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11'],
  goals:['Цели','Дневные и недельные цели по активности и сну','M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  profile:['Профиль и расчёты','Физиология, пол, норма сна и модель нагрузки','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0'],
  region:['Регион и время','Часовой пояс для отображения и разбивки по дням','M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18'],
  access:['Доступ','Приглашения для новых пользователей','M16 19v-1.5a4.5 4.5 0 0 0-9 0V19M11.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 8v6M16 11h6']
};
function setSettingsCategory(cat){
  const valid=cat&&SETTINGS_CATS[cat]?cat:null;
  state.settingsCategory=valid;
  const hub=$('#settingsHub'),detail=$('#settingsDetail'),back=$('#settingsBack'),topNav=$('#settingsTopNav');
  if(hub)hub.hidden=!!valid;
  if(detail)detail.hidden=!valid;
  if(back)back.hidden=!valid;
  if(topNav)topNav.hidden=!valid;
  $$('[data-settings-panel]').forEach(p=>p.hidden=p.dataset.settingsPanel!==valid);
  const title=$('#settingsTitle'),sub=$('#settingsSub'),icon=$('#settingsHeroIconPath');
  if(title)title.textContent=valid?SETTINGS_CATS[valid][0]:'Настройки';
  if(sub)sub.textContent=valid?SETTINGS_CATS[valid][1]:'Выберите раздел настроек';
  if(icon)icon.setAttribute('d',valid?SETTINGS_CATS[valid][2]:'M4 6h5M13 6h7M4 12h11M19 12h1M4 18h3M11 18h9');
}
document.addEventListener('click',e=>{const cat=e.target.closest('[data-settings-cat]');if(cat){setSettingsCategory(cat.dataset.settingsCat);return}if(e.target.closest('#settingsBack'))setSettingsCategory(null)});
function viewUrl(view,workoutId=null){
  if(view==='workout'&&workoutId!=null){
    const raw=String(workoutId);
    return raw.startsWith('gym:')?`/workouts/gym/${encodeURIComponent(raw.slice(4))}`:`/workouts/${encodeURIComponent(raw)}`;
  }
  return{dashboard:'/',recovery:'/recovery',statistics:'/statistics',workouts:'/workouts',compare:'/compare',settings:'/settings'}[view]||'/';
}
function routeFromLocation(){
  const path=location.pathname.replace(/\/+$/,'')||'/';
  const gymMatch=path.match(/^\/workouts\/gym\/(\d+)$/);
  if(gymMatch)return{view:'workout',workoutId:`gym:${gymMatch[1]}`};
  const woMatch=path.match(/^\/workouts\/(\d+)$/);
  if(woMatch)return{view:'workout',workoutId:woMatch[1]};
  if(path==='/recovery')return{view:'recovery'};
  if(path==='/workouts')return{view:'workouts'};
  if(path==='/statistics')return{view:'statistics'};
  if(path==='/compare')return{view:'compare'};
  if(path==='/settings')return{view:'settings'};
  return{view:'dashboard'};
}
async function syncRoute(push=false){
  const route=routeFromLocation();
  if(route.view==='workout')await openWorkout(route.workoutId,push);
  else await changeView(route.view,{push});
}
async function changeView(view,opts={}){
  const push=opts.push!==false;
  closeMoreSheet();
  state.view=view;
  window.scrollTo({top:0,left:0,behavior:'instant'});
  if(view!=='workout')hideTip();
  $$('.view').forEach(el=>el.hidden=el.id!==`view-${view}`);
  const navKey=view==='workout'?'workouts':view;
  $$('.nav-item').forEach(el=>el.classList.toggle('active',el.id==='navMore'?['compare','settings'].includes(view):el.dataset.view===navKey));
  $('#pageTitle').textContent={dashboard:'Обзор',recovery:'Состояние',statistics:'Статистика',workouts:'Тренировки',workout:'Тренировка',compare:'Сравнение',settings:'Настройки'}[view]||'Обзор';
  if(push){
    const target=viewUrl(view,opts.workoutId??state.activeWorkout?.id);
    if(location.pathname!==target)history.pushState({view,workoutId:opts.workoutId??null},'',target);
  }
  if(view==='dashboard'){
    if(state.heatDaily.length)renderDailyDashboard();
    else{setViewLoading('dashboard',true);loadDashboard()}
  }
  if(view==='recovery'){
    if(state.recovery)await loadRecovery();
    else{setViewLoading('recovery',true);await loadRecovery()}
  }
  if(view==='statistics'){
    if(state.statsLoadedPeriod===state.period&&state.daily.length&&state.workoutsLoaded)renderAnalytics();
    else{setViewLoading('statistics',true);loadStatistics()}
  }
  if(view==='workouts'){
    state.woHeatScrollRight=true;
    if(state.workoutsLoaded)renderWorkoutHistory();
    else{setViewLoading('workouts',true);loadWorkouts()}
  }
  if(view==='compare'){
    setViewLoading('compare',true);
    try{const d=await api('/api/compare');renderCompare(d)}
    catch(err){notice(err.message||'Не удалось загрузить сравнение',true)}
    finally{setViewLoading('compare',false)}
  }
  if(view==='settings'){
    setSettingsCategory(null);
    const first=!state.settingsLoaded;
    if(first)setViewLoading('settings',true);
    try{
      await Promise.allSettled([loadGymStatus(),loadXiaomiStatus(),loadImports()]);
      $('#mergeWindow').value=state.user?.merge_window_minutes??60;$('#timezoneSelect').value=state.user?.timezone||'Europe/Moscow';
      fillGoals(state.user?.goals);fillPhysiology(state.user?.physiology);
      state.settingsLoaded=true;
    }finally{if(first)setViewLoading('settings',false)}
  }
}
async function openWorkout(id,push=true){
  const page=$('#workoutPage');
  if(!page)return;
  setViewLoading('workout',true);
  await changeView('workout',{push,workoutId:id});
  window.scrollTo({top:0,behavior:'instant'});
  try{
    const url=String(id).startsWith('gym:')?`/api/workouts/gym/${encodeURIComponent(String(id).slice(4))}`:`/api/workouts/${encodeURIComponent(id)}`;
    const w=await api(url);
    if(w.gym)await hydrateGymComparison(w);
    state.activeWorkout=w;
    renderWorkoutPage(w);
  }catch(e){
    state.activeWorkout=null;
    page.innerHTML=`<div class="wo-page"><div class="wo-top-nav"><button class="btn outline wo-back" type="button" id="woBackBtn">← Назад к тренировкам</button></div><div class="panel empty">${esc(e.message||'Не удалось загрузить тренировку')}</div></div>`;
  }finally{setViewLoading('workout',false)}
}
function openImport(){$('#importError').textContent='';$('#importDialog').showModal()}
function importTime(){return new Intl.DateTimeFormat('ru-RU',{timeZone:userTz(),day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date())}
function importMoment(value){const date=value?new Date(value):new Date();return Number.isNaN(date.getTime())?importTime():new Intl.DateTimeFormat('ru-RU',{timeZone:userTz(),day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(date)}
function importStatus(job){if(job.status==='uploading')return `Загрузка ${Number(job.progress)||0}%`;if(job.status==='processing'){const counts=(job.metrics||job.workouts)?` · ${fmt(job.metrics)} показ. / ${fmt(job.workouts)} трен.`:'';return 'Обработка архива…'+counts}if(job.status==='error')return job.error||'Ошибка импорта';const counts=(job.metrics||job.workouts)?` · ${fmt(job.metrics)} показ. / ${fmt(job.workouts)} трен.`:'';return job.duplicate?'Уже импортирован':`Готово${counts}`}
function importRow(job){const cls=job.status==='done'?'ok':job.status==='error'?'error':'';const progress=job.status==='done'?'done':job.status==='error'?'error':job.status==='processing'?'processing':'';const width=job.status==='uploading'?Math.min(99,Number(job.progress)||0):job.status==='done'||job.status==='error'?100:0;const text=importStatus(job);return `<tr><td>${esc(importMoment(job.created_at))}</td><td class="import-file" title="${esc(job.file_name)}">${esc(job.file_name)}</td><td><span class="import-state ${cls}" title="${esc(text)}">${esc(text)}</span></td><td><div class="import-progress ${progress}"><div class="import-progress-track"><div class="import-progress-bar"${width?` style="width:${width}%"`:''}></div></div></div></td></tr>`}
function renderImports(){const body=$('#importRows'),box=$('#importStatus'),showBtn=$('#importHistoryShow');if(!body||!box)return;body.innerHTML=state.imports.map(importRow).join('');box.hidden=!state.imports.length||state.importsHidden;if(showBtn)showBtn.hidden=!state.imports.length||!state.importsHidden}
function stopImportPolling(){if(state.importsPoll)clearInterval(state.importsPoll);state.importsPoll=null}
function startImportPolling(){if(state.importsPoll)return;state.importsPoll=setInterval(async()=>{if(!state.imports.some(job=>job.status==='processing')){stopImportPolling();return}await loadImports(true)},1500)}
async function loadImports(silent=false){try{const data=await api('/api/imports'),items=data.items||[],previous=new Map(state.imports.filter(job=>typeof job.id==='number').map(job=>[job.id,job.status])),local=state.imports.filter(job=>typeof job.id!=='number'&&!items.some(item=>item.file_name===job.file_name&&new Date(item.created_at).getTime()>=new Date(job.created_at).getTime()-5000));state.imports=[...local,...items];let reload=false;for(const job of state.imports){if(job.status==='processing')state.importWatched.add(job.id);const was=previous.get(job.id),watched=state.importWatched.has(job.id);if(was==='processing'||watched){if(job.status==='done'){state.importWatched.delete(job.id);toast(`Импорт завершён: ${fmt(job.metrics)} показ. / ${fmt(job.workouts)} трен.`);reload=true}else if(job.status==='error'){state.importWatched.delete(job.id);notice(job.error||'Импорт не завершён',true)}}}renderImports();if(reload){await loadDashboard();await loadWorkouts()}if(state.imports.some(job=>job.status==='processing'))startImportPolling();else stopImportPolling()}catch(err){if(!silent)notice(err.message,true)}}
function submitImport(e){
  e.preventDefault();
  const formEl=e.currentTarget,form=new FormData(formEl),file=form.get('file');
  const fileName=file instanceof File?file.name:'архив.zip';
  const local={id:`upload-${Date.now()}`,file_name:fileName,status:'uploading',progress:0,metrics:0,workouts:0,created_at:new Date().toISOString()};
  state.imports=[local,...state.imports];state.importsHidden=false;try{localStorage.removeItem('ogd_imports_dismissed')}catch{}renderImports();
  formEl.reset();
  $('#importDialog').close();
  const xhr=new XMLHttpRequest();
  xhr.open('POST','/api/import');
  xhr.withCredentials=true;
  xhr.upload.addEventListener('progress',event=>{if(!event.lengthComputable)return;local.progress=Math.min(99,Math.round(event.loaded/event.total*100));renderImports()});
  xhr.upload.addEventListener('load',()=>{local.status='processing';local.progress=0;renderImports()});
  xhr.addEventListener('load',async()=>{
    let data={};try{data=JSON.parse(xhr.responseText||'{}')}catch{}
    if(xhr.status>=200&&xhr.status<300){
      state.imports=[data,...state.imports.filter(job=>String(job.id)!==String(local.id)&&String(job.id)!==String(data.id))];
      if(data.status==='done'){renderImports();toast(data.duplicate?'Архив уже был импортирован':`Импорт завершён: ${fmt(data.metrics)} показ. / ${fmt(data.workouts)} трен.`);await loadDashboard();await loadWorkouts()}
      else if(data.status==='error'){renderImports();notice(data.error||'Импорт не завершён',true)}
      else{state.importWatched.add(data.id);renderImports();startImportPolling()}
    }else{
      local.status='error';local.error=data.detail||data.error||`Ошибка ${xhr.status}`;renderImports();notice(local.error,true);
    }
  });
  xhr.addEventListener('error',()=>{local.status='error';local.error='Связь с сервером прервана';renderImports();notice('Связь прервана. Проверяем статус импорта…',true);setTimeout(()=>loadImports(true),2500)});
  xhr.send(form);
}
async function loadGymStatus(){try{const s=await api('/api/opengym/status'),connected=s.connected;const gymSchedule=$('#gymSchedule');if(gymSchedule&&s.interval_hours!=null)gymSchedule.textContent=s.auto_sync===false?'Автообновление отключено':`Автообновление: ${syncEvery(s.interval_hours)} · вся история по токену`;$('#gymState').hidden=!connected;$('#gymActions').hidden=!connected;$('#gymForm').hidden=connected;if(connected){$('#gymServer').textContent=s.base_url||'';$('#gymWorkouts').textContent=fmt(s.workouts);$('#gymForm [name=base_url]').value=s.base_url||'';$('#gymForm [name=token]').value=''}else{$('#gymConnect').textContent='Подключить'}}catch(err){notice(err.message,true)}}
function xiaomiMoment(value){return value?new Intl.DateTimeFormat('ru-RU',{timeZone:userTz(),day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'—'}
function syncEvery(hours){const n=Math.max(1,Math.round(Number(hours)||1));if(n<24)return n===1?'раз в час':`раз в ${n} ч`;const d=Math.round(n/24);return d===1?'раз в сутки':`раз в ${d} сут`}
function stopXiaomiPoll(){if(state.xiaomiPoll)clearInterval(state.xiaomiPoll);state.xiaomiPoll=null}
function setImportSection(open){const body=$('#importSectionBody'),toggle=$('#importToggle');if(!body||!toggle)return;body.hidden=!open;toggle.setAttribute('aria-expanded',open?'true':'false')}
function renderXiaomi(s){
  state.xiaomi=s;
  const connected=!!s.connected,login=s.login;
  if(state.importOpen==null)setImportSection(!connected);
  $('#xiaomiConnected').hidden=!connected;
  $('#xiaomiDisconnected').hidden=connected||!!(login&&login.state==='waiting');
  $('#xiaomiLogin').hidden=!(login&&login.state==='waiting');
  $('#xiaomiRegion').textContent=s.region||'—';
  $('#xiaomiLastSync').textContent=s.last_sync_at?xiaomiMoment(s.last_sync_at):'ещё не было';
  $('#xiaomiCounts').textContent=`${fmt(s.metrics)} показ. · ${fmt(s.workouts)} трен.`;
  const xiaomiSchedule=$('#xiaomiSchedule');
  const winDays=Number(s.window_days||3);
  if(xiaomiSchedule&&s.interval_hours!=null)xiaomiSchedule.textContent=s.auto_sync===false?'Автообновление отключено':`Автообновление: ${syncEvery(s.interval_hours)} · последние ${winDays} дн.`;
  const badge=$('#xiaomiWindowBadge');if(badge)badge.textContent=`${winDays} дн.`;
  const pills=$('#xiaomiDaysPills');
  if(pills){
    const presets=new Set([3,7,14,30,90,365]);
    const isCustom=!presets.has(winDays);
    $$('button[data-days]',pills).forEach(b=>{
      const d=b.dataset.days;
      b.classList.toggle('active',d==='custom'?isCustom:Number(d)===winDays);
    });
  }
  const syncDaysInput=$('#xiaomiSyncDays');
  if(syncDaysInput&&document.activeElement!==syncDaysInput)syncDaysInput.value=winDays;
  const error=$('#xiaomiError'),message=s.last_error||(login&&login.state==='error'?login.error:'');
  error.hidden=!message;error.textContent=message||'';
  if(login&&login.state==='waiting'){const link=$('#xiaomiLoginLink');if(link)link.href=login.login_url||'#'}
  $('#xiaomiSync').disabled=!!s.syncing;$('#xiaomiSync').textContent=s.syncing?'Синхронизация…':'Синхронизировать';
}
async function loadXiaomiStatus(silent=true){try{const s=await api('/api/xiaomi/status');renderXiaomi(s);if(s.syncing||(s.login&&s.login.state==='waiting'))startXiaomiPoll();return s}catch(err){if(!silent)notice(err.message,true);return null}}
function startXiaomiPoll(){if(state.xiaomiPoll)return;state.xiaomiPoll=setInterval(async()=>{try{const s=await api('/api/xiaomi/status');renderXiaomi(s);const login=s.login;if(login&&login.state==='waiting')return;if(s.syncing)return;stopXiaomiPoll();if(login&&login.state==='error'){notice(login.error||'Не удалось подключить Mi Fitness',true);return}if(login&&login.state==='connected')toast('Mi Fitness подключён');await loadDashboard();await loadWorkouts();await loadXiaomiStatus()}catch{stopXiaomiPoll()}},2000)}
async function startXiaomiLogin(){try{const s=await api('/api/xiaomi/login',{method:'POST'});renderXiaomi({...(state.xiaomi||{}),login:s});startXiaomiPoll()}catch(err){notice(err.message,true)}}
async function syncXiaomi(){try{await api('/api/xiaomi/sync',{method:'POST'});toast('Синхронизация Mi Fitness запущена');await loadXiaomiStatus(false);startXiaomiPoll()}catch(err){notice(err.message,true)}}
async function updateXiaomiSyncDays(days){try{const result=await api('/api/xiaomi/sync-days',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({days})});if(state.xiaomi)state.xiaomi.window_days=result.window_days;renderXiaomi(state.xiaomi||{connected:true,window_days:result.window_days});toast(`Глубина синхронизации: ${result.window_days} дн.`)}catch(err){notice(err.message,true)}}
async function saveXiaomiSyncDays(e){e.preventDefault();const days=Number(new FormData(e.currentTarget).get('days'));await updateXiaomiSyncDays(days);const form=$('#xiaomiSyncDaysForm');if(form)form.hidden=true}
async function disconnectXiaomi(){try{await api('/api/xiaomi/connect',{method:'DELETE'});stopXiaomiPoll();toast('Mi Fitness отключён');await loadXiaomiStatus(false);await loadDashboard();await loadWorkouts()}catch(err){notice(err.message,true)}}
async function submitGym(e){e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));try{const result=await api('/api/opengym/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});toast(`Подключён профиль ${result.profile}`);e.currentTarget.reset();e.currentTarget.base_url.value=data.base_url;await loadGymStatus();await syncGym()}catch(err){notice(err.message,true)}}
async function syncGym(){try{const result=await api('/api/opengym/sync',{method:'POST'});toast(`Синхронизировано тренировок Open Gym: ${result.workouts}`);await loadWorkouts();await loadGymStatus()}catch(err){notice(err.message,true)}}
async function saveMergeWindow(e){e.preventDefault();const minutes=Number(new FormData(e.currentTarget).get('minutes'));try{const result=await api('/api/preferences/merge-window',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({minutes})});state.user.merge_window_minutes=result.merge_window_minutes;toast(`Окно объединения: ${result.merge_window_minutes} мин`);await loadWorkouts()}catch(err){notice(err.message,true)}}
async function saveTimezone(e){e.preventDefault();const timezone=new FormData(e.currentTarget).get('timezone');try{const result=await api('/api/preferences/timezone',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({timezone})});state.user.timezone=result.timezone;toast(`Часовой пояс: ${result.timezone}`);await loadDashboard();await loadWorkouts();if(state.view==='workout'&&state.activeWorkout)await openWorkout(state.activeWorkout.id,false)}catch(err){notice(err.message,true)}}
function fillGoals(goals){
  const form=$('#goalsForm');if(!form||!goals)return;
  const values={steps:goals.steps??10000,calories:goals.calories??500,intensity_minutes:goals.intensity_minutes??30,weekly_steps:goals.weekly_steps??((goals.steps??10000)*7),weekly_intensity_minutes:goals.weekly_intensity_minutes??((goals.intensity_minutes??30)*7),weekly_workouts:goals.weekly_workouts??4};
  for(const key of Object.keys(values)){if(form[key])form[key].value=values[key]}
  if(form.sleep_hours)form.sleep_hours.value=Math.round((goals.sleep_minutes||0)/6)/10;
}
async function saveGoals(e){
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.currentTarget));
  const payload={steps:Number(data.steps),calories:Number(data.calories),sleep_minutes:Math.round(Number(data.sleep_hours)*60),intensity_minutes:Number(data.intensity_minutes),weekly_steps:Number(data.weekly_steps),weekly_intensity_minutes:Number(data.weekly_intensity_minutes),weekly_workouts:Number(data.weekly_workouts)};
  try{
    const result=await api('/api/preferences/goals',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    state.user.goals=result.goals;state.recDayCache={};state.recDayPending.clear();toast('Цели сохранены');if(state.view==='dashboard')renderDailyDashboard();if(state.view==='recovery')await loadRecovery();
  }catch(err){notice(err.message,true)}
}
function fillPhysiology(phys){
  const form=$('#physiologyForm');if(!form||!phys)return;
  if(form.age)form.age.value=phys.age??'';
  if(form.sex)form.sex.value=phys.sex||'male';
  if(form.weight_kg)form.weight_kg.value=phys.weight_kg??'';
  if(form.height_cm)form.height_cm.value=phys.height_cm??'';
  if(form.sleep_need_hours)form.sleep_need_hours.value=phys.sleep_need_minutes?Math.round(phys.sleep_need_minutes/6)/10:'';
  if(form.hr_max)form.hr_max.value=phys.hr_max??'';
  if(form.training_level)form.training_level.value=phys.training_level||'intermediate';
  if(form.include_sport_fatigue)form.include_sport_fatigue.checked=phys.include_sport_fatigue!==false;
  const derived=$('#physioDerived');
  if(derived){
    const hrMax=phys.hr_max||(phys.age?Math.round(208-0.7*phys.age):190);
    const bw=phys.effective_weight_kg?`${phys.effective_weight_kg} кг${phys.measured_weight_kg?' (Mi Fitness)':''}`:'75 кг (база)';
    const trimp=(phys.sex==='female')?'y=0.86 · k=1.67':'y=0.64 · k=1.92';
    derived.textContent=`Расчёт: HRmax ≈ ${hrMax} уд/мин (Tanaka) · вес для bodyweight: ${bw} · TRIMP ${trimp}.`;
  }
}
async function savePhysiology(e){
  e.preventDefault();
  const f=e.currentTarget;
  const numOrNull=v=>{const s=String(v??'').trim();if(!s)return null;const n=Number(s);return Number.isFinite(n)?n:null};
  const sleepH=numOrNull(f.sleep_need_hours?.value);
  const payload={
    age:numOrNull(f.age?.value)!=null?Math.round(Number(f.age.value)):null,
    sex:f.sex?.value||'male',
    height_cm:numOrNull(f.height_cm?.value),
    weight_kg:numOrNull(f.weight_kg?.value),
    hr_max:numOrNull(f.hr_max?.value)!=null?Math.round(Number(f.hr_max.value)):null,
    sleep_need_minutes:sleepH!=null?Math.round(sleepH*60):null,
    training_level:f.training_level?.value||'intermediate',
    include_sport_fatigue:!!f.include_sport_fatigue?.checked,
  };
  try{
    const result=await api('/api/preferences/physiology',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    state.user.physiology=result.physiology;
    fillPhysiology(result.physiology);
    toast('Профиль физиологии сохранён');
    state.recovery=null;state.recDayCache={};state.recDayPending.clear();
  }catch(err){notice(err.message,true)}
}

const REC_MUSCLES=[
  'trapezius','front-delts','side-delts','rear-delts','chest','lats','upper-back','serratus',
  'biceps','triceps','forearm','abs','obliques','lower-back',
  'gluteal','quadriceps','hamstring','adductors','hip-flexors','calves','tibialis'
];
const REC_INERT=['head','hair','neck','hands','feet','knees','ankles'];
function recMuscleLevel(v){if(v>=0.55)return 4;if(v>=0.40)return 3;if(v>=0.25)return 2;if(v>=0.15)return 1;return 0}
function recFmtMin(m){if(m==null)return'—';const v=Math.round(Math.abs(Number(m)));const h=Math.floor(v/60),mm=v%60;return h?`${h}ч ${String(mm).padStart(2,'0')}м`:`${mm} мин`}

const REC_TIPS={
  "readiness": {
    "intro": "Готовность организма — интегральный индекс 0–100: 35% вегетатика (RHR, ночной dip, стресс, SpO₂), 35% сон (длительность к OSD, долг, регулярность), 30% баланс нагрузки (ACWR, TSB, монотонность).",
    "variants": [
      {
        "label": "В форме",
        "tone": "good",
        "range": "75–100",
        "text": "Можно тренироваться, включая интенсивные сессии"
      },
      {
        "label": "Умеренно",
        "tone": "warn",
        "range": "55–74",
        "text": "Лучше без интенсивных нагрузок; подойдёт Z2 или среднее кардио"
      },
      {
        "label": "Восстановление",
        "tone": "bad",
        "range": "0–54",
        "text": "Нужен отдых или лёгкая активность"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Недостаточно замеров для расчёта"
      }
    ]
  },
  "acwr": {
    "intro": "ACWR (EWMA 7/28) — отношение острой нагрузки за 7 дней к хронической за 28 дней со сглаживанием.",
    "variants": [
      {
        "label": "Недостаточно",
        "tone": "warn",
        "range": "<0.8",
        "text": "Нагрузка ниже базы, форма может снижаться"
      },
      {
        "label": "Оптимум",
        "tone": "good",
        "range": "0.8–1.3",
        "text": "Безопасный коридор, можно держать план"
      },
      {
        "label": "Внимание",
        "tone": "warn",
        "range": "1.3–1.5",
        "text": "Нагрузка растёт быстрее базы, не увеличивать объём"
      },
      {
        "label": "Риск перегрузки",
        "tone": "bad",
        "range": ">1.5",
        "text": "Резкий скачок (Gabbett), нужны разгрузочные дни"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Недостаточно истории нагрузки"
      }
    ]
  },
  "monotony": {
    "intro": "Монотонность (Foster, 1998) — средняя дневная нагрузка за 7 дней, делённая на её стандартное отклонение; Strain = недельная нагрузка × монотонность.",
    "variants": [
      {
        "label": "Разнообразно",
        "tone": "good",
        "range": "<1.5",
        "text": "Достаточно контраста нагрузок и отдыха"
      },
      {
        "label": "Норма",
        "tone": "good",
        "range": "1.5–2.0",
        "text": "Допустимый микроцикл"
      },
      {
        "label": "Перегрузка",
        "tone": "warn",
        "range": ">2.0",
        "text": "Слишком ровная нагрузка без разгрузочных дней, риск перетренированности"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Недостаточно дней с нагрузкой"
      }
    ]
  },
  "sleepDebt": {
    "intro": "Кумулятивный долг сна (Kitamura, 2016) — накопленный недосып относительно нормы OSD; около 4 дней на компенсацию каждого часа.",
    "variants": [
      {
        "label": "Норма",
        "tone": "good",
        "range": "0–59 мин",
        "text": "Долг небольшой, режим сбалансирован"
      },
      {
        "label": "Умеренный долг",
        "tone": "warn",
        "range": "60–119 мин",
        "text": "Добавьте +25–30 мин сна сегодня"
      },
      {
        "label": "Высокий долг",
        "tone": "bad",
        "range": "≥120 мин",
        "text": "Хронический недосып: приоритет — сон и разгрузка"
      },
      {
        "label": "SJL норма",
        "tone": "good",
        "range": "<30 мин",
        "text": "Стабильный режим сна"
      },
      {
        "label": "SJL умеренный",
        "tone": "warn",
        "range": "30–60 мин",
        "text": "Умеренный сдвиг середины сна"
      },
      {
        "label": "SJL выраженный",
        "tone": "bad",
        "range": ">60 мин",
        "text": "Выраженный социальный джетлаг"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Нет сведений о сне/норме OSD"
      }
    ]
  },
  "nocturnalDip": {
    "intro": "Ночной провал ЧСС (%) = (утренний RHR − минимальный пульс во сне) / утренний RHR × 100.",
    "variants": [
      {
        "label": "Норма",
        "tone": "good",
        "range": "10–20%",
        "text": "Здоровый вегетативный провал"
      },
      {
        "label": "Глубокий",
        "tone": "good",
        "range": ">20%",
        "text": "Обычно при хорошем восстановлении; ориентируйтесь на самочувствие"
      },
      {
        "label": "Сглажен",
        "tone": "bad",
        "range": "<10%",
        "text": "Признак перегрузки, недовосстановления или начинающегося ОРВИ"
      },
      {
        "label": "Нет данных",
        "tone": "",
        "range": "—",
        "text": "Нет ночного пульса"
      }
    ]
  },
  "hints": {
    "intro": "Рекомендации собираются по научным порогам: вегетатика (Buchheit, 2014), ACWR (Gabbett), монотонность (Foster, 1998), долг сна (Kitamura, 2016) и остаточная усталость мышц.",
    "variants": [
      {
        "label": "Зелёная",
        "tone": "good",
        "range": "норма",
        "text": "Всё в пределах нормы: оптимальное окно для нагрузки, ровный фон восстановления или локальная усталость <50%"
      },
      {
        "label": "Жёлтая",
        "tone": "warn",
        "range": "предупреждение",
        "text": "Монотонность >2.0, долг сна ≥60 мин или усталость мышц ≥50%"
      },
      {
        "label": "Красная",
        "tone": "bad",
        "range": "снизить нагрузку",
        "text": "Вегетативный перегруз (dip <10%, SleepHR z >1.5, SpO₂ <94%) или скачок ACWR >1.5"
      }
    ]
  },
  "muscle": {
    "intro": "Остаточная усталость мышц: силовые Open Gym (RIR/%1ПМ) + плавание, сноуборд, бег, теннис из Mi Fitness; спад экспоненциальный, t½ 24–48 ч.",
    "variants": [
      {
        "label": "Готова",
        "tone": "good",
        "range": "<25%",
        "text": "Можно нагружать мышцу"
      },
      {
        "label": "Восстанавливается",
        "tone": "warn",
        "range": "25–50%",
        "text": "Умеренная нагрузка и щадящий объём"
      },
      {
        "label": "Утомлена",
        "tone": "bad",
        "range": ">50%",
        "text": "Тренируйте другие группы или дайте отдых"
      }
    ]
  },
  "pmcChart": {
    "intro": "Модель Banister / Coggan PMC: CTL (фитнес) — 42 дня, ATL (усталость) — 7 дней, TSB (форма) = CTL − ATL. Модельная нагрузка = TRIMP по пульсу + силовой INOL, не TL устройства.",
    "variants": [
      {
        "label": "Свежая форма",
        "tone": "good",
        "range": ">+15",
        "text": "При простое возможна потеря фитнеса"
      },
      {
        "label": "Оптимально",
        "tone": "good",
        "range": "+5…+15",
        "text": "Окно для высокой нагрузки"
      },
      {
        "label": "Нейтрально",
        "tone": "",
        "range": "−5…+5",
        "text": "Плановый тренировочный режим"
      },
      {
        "label": "Усталость",
        "tone": "warn",
        "range": "−15…−5",
        "text": "Снизить интенсивность"
      },
      {
        "label": "Перегрузка",
        "tone": "bad",
        "range": "<−15",
        "text": "Высокая усталость, нужен отдых"
      }
    ]
  },
  "acwrChart": {
    "intro": "EWMA ACWR (Williams и др., 2017): острая нагрузка 7 дней против хронической 28 дней; переключатель «Монотонность» — критерий Foster (1998).",
    "variants": [
      {
        "label": "Недостаточно",
        "tone": "warn",
        "range": "ACWR <0.8",
        "text": "Нагрузка ниже базы"
      },
      {
        "label": "Оптимум",
        "tone": "good",
        "range": "0.8–1.3",
        "text": "Зелёный безопасный коридор"
      },
      {
        "label": "Внимание",
        "tone": "warn",
        "range": "1.3–1.5",
        "text": "Не увеличивать объём"
      },
      {
        "label": "Риск",
        "tone": "bad",
        "range": ">1.5",
        "text": "Резкий скачок, снизить нагрузку"
      },
      {
        "label": "Разнообразно",
        "tone": "good",
        "range": "Монотонность <1.5",
        "text": "Достаточно контраста"
      },
      {
        "label": "Норма",
        "tone": "good",
        "range": "1.5–2.0",
        "text": "Допустимый микроцикл"
      },
      {
        "label": "Перегрузка",
        "tone": "warn",
        "range": ">2.0",
        "text": "Слишком ровная нагрузка"
      }
    ]
  },
  "sleepChart": {
    "intro": "Столбцы — часы сна за ночь; зелёная пунктирная линия — норма OSD; оранжевая — накопленный долг сна (Kitamura, 2016): ~4 дня на компенсацию 1 часа.",
    "variants": [
      {
        "label": "Сон ≥ OSD",
        "tone": "good",
        "range": "норма",
        "text": "Долг не растёт"
      },
      {
        "label": "Сон < OSD",
        "tone": "warn",
        "range": "дефицит",
        "text": "Долг растёт; ~4 дня на компенсацию 1 часа"
      },
      {
        "label": "Долг норма",
        "tone": "good",
        "range": "0–59 мин",
        "text": "Небольшой долг"
      },
      {
        "label": "Долг умеренный",
        "tone": "warn",
        "range": "60–119 мин",
        "text": "Стоит добавить сон"
      },
      {
        "label": "Долг высокий",
        "tone": "bad",
        "range": "≥120 мин",
        "text": "Хронический недосып"
      },
      {
        "label": "SJL норма",
        "tone": "good",
        "range": "<30 мин",
        "text": "Стабильный режим"
      },
      {
        "label": "SJL умеренный",
        "tone": "warn",
        "range": "30–60 мин",
        "text": "Умеренный сдвиг"
      },
      {
        "label": "SJL выраженный",
        "tone": "bad",
        "range": ">60 мин",
        "text": "Выраженный джетлаг"
      },
      {
        "label": "Режим стабилен",
        "tone": "good",
        "range": "SD <30 мин",
        "text": "Регулярный сон"
      },
      {
        "label": "Режим нерегулярен",
        "tone": "bad",
        "range": "SD >60 мин",
        "text": "Большой разброс времени сна"
      }
    ]
  },
  "autonomicChart": {
    "intro": "Вегетативный коридор (Buchheit, 2014): утренний RHR и пульс во сне на фоне 28-дневной нормы μ ± 1 SD.",
    "variants": [
      {
        "label": "Норма",
        "tone": "good",
        "range": "Z-score −1…+1",
        "text": "RHR в личном коридоре"
      },
      {
        "label": "Внимание",
        "tone": "warn",
        "range": "Z-score +1…+1.5",
        "text": "Отклонение выше обычного"
      },
      {
        "label": "Стресс/перегрузка",
        "tone": "bad",
        "range": "Z-score >+1.5",
        "text": "Признак недовосстановления или ОРВИ"
      },
      {
        "label": "Dip норма",
        "tone": "good",
        "range": "10–20%",
        "text": "Здоровый ночной провал"
      },
      {
        "label": "Dip сглажен",
        "tone": "warn",
        "range": "<10%",
        "text": "Вегетативная перегрузка"
      },
      {
        "label": "Dip глубокий",
        "tone": "good",
        "range": ">20%",
        "text": "Хорошее восстановление"
      },
      {
        "label": "SpO₂ норма",
        "tone": "good",
        "range": "≥94%",
        "text": "Нормальное насыщение"
      },
      {
        "label": "SpO₂ низкая",
        "tone": "bad",
        "range": "<94%",
        "text": "Повод снизить нагрузку"
      }
    ]
  }
};
function recInfoBtn(key){return `<button type="button" class="rec-info-btn" data-rec-tip="${key}" aria-label="Информационная подсказка" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10.5v6"/><circle cx="12" cy="7.5" r=".7" fill="currentColor" stroke="none"/></svg></button>`}

async function loadRecovery(){
  const params=new URLSearchParams({window:'30'});
  if(state.recDate)params.set('day',state.recDate);
  try{
    const data=await api(`/api/recovery?${params.toString()}`);
    state.recovery=data;
    if(data&&!data.empty&&data.date){state.recDate=data.date;state.recDayCache[data.date]={readiness:data.readiness,summary:data.summary,physiology:data.physiology}}
    renderRecovery();
  }catch(err){notice(err.message||'Не удалось загрузить состояние организма',true)}
  finally{setViewLoading('recovery',false)}
}

function renderRecovery(){
  const d=state.recovery;
  const cap=$('#recCaption'),picker=$('#recDayPicker');
  if(!d||d.empty){
    if(cap)cap.textContent='Нет данных для расчёта';
    const rc=$('#recReadinessCard');if(rc)rc.innerHTML='<div class="empty">Подключите Mi Fitness или Open Gym и синхронизируйте данные.</div>';
    ['#recKpiGrid','#recHintsCard','#recMuscleBodyMap','#recMuscleEtas','#recMuscleInspector','#recChartPmc','#recChartAcwr','#recChartSleep','#recChartAutonomic'].forEach(sel=>{const el=$(sel);if(el)el.innerHTML=''});
    return;
  }
  if(cap)cap.textContent=`${fmtDate(d.date)} · HRmax ${d.physiology?.hr_max??'—'} · OSD ${recFmtMin(d.physiology?.osd_minutes)} · вес ${d.physiology?.weight_kg??'—'} кг`;
  if(picker)picker.value=d.date;
  const recToday=$('#recDayToday');if(recToday){const target=latestKnownDate();recToday.disabled=d.date===target;recToday.title=d.date===target?'Вы на текущем дне':(isoDate(Math.floor(Date.now()/1000))===target?'Вернуться к текущему дню':'Вернуться к последнему дню с данными')}
  $$('#recMuscleSourcePills button').forEach(b=>b.classList.toggle('active',b.dataset.mfilter===state.recMuscleFilter));
  $$('#recAcwrModePills button').forEach(b=>b.classList.toggle('active',b.dataset.acwrmode===state.recAcwrMode));

  const r=d.readiness||{},s=d.summary||{};
  const rc=$('#recReadinessCard');
  if(rc){
    rc.innerHTML=`<div class="panel-head" style="margin-bottom:0"><div><span class="eyebrow">ИНДЕКС СОСТОЯНИЯ</span><h3 style="margin-top:4px">Готовность организма</h3></div><div class="rec-head-tools"><span class="rec-badge ${esc(r.tone||'')}">${esc(r.label||'—')}</span>${recInfoBtn('readiness')}</div></div>
      <div class="rec-score-row"><div class="rec-score-big"><b>${r.score??'—'}</b><span>/ 100</span></div><span class="tiny muted">Buchheit + Kitamura + PMC</span></div>
      <div class="rec-bars">
        <div class="rec-bar-item"><div class="rec-bar-head"><span>Вегетатика (35%)</span><b>${r.autonomic!=null?r.autonomic+'%':'—'}</b></div><div class="rec-track"><i style="width:${r.autonomic??0}%;background:var(--cyan)"></i></div><div class="rec-bar-sub">RHR ${s.rhr!=null?Math.round(s.rhr):'—'}${s.z_rhr!=null?` (z ${s.z_rhr>=0?'+':''}${s.z_rhr})`:''} · Dip ${s.dip_pct!=null?s.dip_pct+'%':'—'} · Стресс ${s.stress_avg!=null?Math.round(s.stress_avg):'—'}</div></div>
        <div class="rec-bar-item"><div class="rec-bar-head"><span>Сон и долг (35%)</span><b>${r.sleep!=null?r.sleep+'%':'—'}</b></div><div class="rec-track"><i style="width:${r.sleep??0}%;background:var(--purple)"></i></div><div class="rec-bar-sub">${s.sleep_min!=null?recFmtMin(s.sleep_min):'—'} сегодня · Долг ${s.sleep_debt_min>0?'−'+recFmtMin(s.sleep_debt_min):'0'} · SJL ${s.sjl_min!=null?s.sjl_min+' мин':'—'}</div></div>
        <div class="rec-bar-item"><div class="rec-bar-head"><span>Баланс нагрузки (30%)</span><b>${r.load!=null?r.load+'%':'—'}</b></div><div class="rec-track"><i style="width:${r.load??0}%;background:var(--pink)"></i></div><div class="rec-bar-sub">TSB ${s.tsb!=null?(s.tsb>=0?'+':'')+Math.round(s.tsb):'—'} · ACWR ${s.acwr??'—'} · Монотонность ${s.monotony??'—'}</div></div>
      </div>`;
  }

  const kg=$('#recKpiGrid');
  if(kg){
    const acwr=s.acwr,acwrTone=acwr==null?'':acwr>1.5?'bad':(acwr>=0.8&&acwr<=1.3)?'good':'warn';
    const acwrLabel=acwr==null?'—':acwr>1.5?'Скачок':(acwr>=0.8&&acwr<=1.3)?'Оптимум':acwr<0.8?'Низкая':'Повышена';
    const acwrPin=acwr!=null?Math.max(4,Math.min(96,(acwr-0.4)/1.4*100)):50;
    const mono=s.monotony,monoTone=mono==null?'':mono>2?'bad':'good';
    const debt=s.sleep_debt_min||0,debtTone=debt>90?'bad':debt>30?'warn':'good';
    const dip=s.dip_pct,dipTone=dip==null?'':dip<10?'warn':'good';
    kg.innerHTML=`
      <div class="rec-kpi-tile"><div class="rec-kpi-top"><span>ACWR (EWMA 7/28)</span><span class="rec-kpi-tools"><span class="rec-badge ${acwrTone}">${acwrLabel}</span>${recInfoBtn('acwr')}</span></div><div class="rec-kpi-val">${acwr??'—'}</div><div class="rec-corridor"><div class="rec-corridor-ok" style="left:28.6%;width:35.7%"></div><span class="rec-corridor-pin" style="left:${acwrPin}%;background:${acwrTone==='bad'?'var(--red)':acwrTone==='warn'?'var(--amber)':'var(--cyan)'}"></span></div><div class="rec-kpi-note">Коридор 0.8–1.3 · скачок &gt; 1.5</div></div>
      <div class="rec-kpi-tile"><div class="rec-kpi-top"><span>Монотонность / Strain</span><span class="rec-kpi-tools"><span class="rec-badge ${monoTone}">${mono==null?'—':mono>2?'Высокая':'Норма'}</span>${recInfoBtn('monotony')}</span></div><div class="rec-kpi-val">${mono??'—'}<small>/ ${s.strain!=null?Math.round(s.strain):'—'}</small></div><div class="rec-track"><i style="width:${mono!=null?Math.min(100,mono/2.5*100):0}%;background:${mono>2?'var(--red)':'var(--purple)'}"></i></div><div class="rec-kpi-note">Foster 1998 · порог &gt; 2.0</div></div>
      <div class="rec-kpi-tile"><div class="rec-kpi-top"><span>Долг сна (Kitamura)</span><span class="rec-kpi-tools"><span class="rec-badge ${debtTone}">${debt>0?'−'+debt+' мин':'Нет'}</span>${recInfoBtn('sleepDebt')}</span></div><div class="rec-kpi-val">${debt>0?'−'+debt:'0'}<small>мин</small></div><div class="rec-track"><i style="width:${Math.min(100,debt/180*100)}%;background:${debt>90?'var(--red)':debt>30?'var(--amber)':'var(--cyan)'}"></i></div><div class="rec-kpi-note">${debt>0?`~${s.sleep_debt_recovery_days} дн. до погашения`:'Режим в норме'}${s.midpoint_sd_min!=null?` · сдвиг ±${s.midpoint_sd_min}м`:''}</div></div>
      <div class="rec-kpi-tile"><div class="rec-kpi-top"><span>Ночной провал ЧСС</span><span class="rec-kpi-tools"><span class="rec-badge ${dipTone}">${dip!=null?dip+'%':'—'}</span>${recInfoBtn('nocturnalDip')}</span></div><div class="rec-kpi-val">${s.sleep_min_hr!=null?Math.round(s.sleep_min_hr):'—'}<small>уд/мин мин.</small></div><div class="rec-track"><i style="width:${dip!=null?Math.min(100,Math.max(10,dip/22*100)):0}%;background:${dip!=null&&dip<10?'var(--amber)':'var(--cyan)'}"></i></div><div class="rec-kpi-note">Ср. сон ${s.sleep_hr!=null?Math.round(s.sleep_hr):'—'} · SpO₂ ${s.spo2_avg!=null?s.spo2_avg.toFixed(1)+'%':'—'}</div></div>`;
  }

  const hc=$('#recHintsCard');
  if(hc){
    const hints=d.hints||[];
    hc.innerHTML=`<div class="panel-head" style="margin-bottom:0"><div><span class="eyebrow">РЕКОМЕНДАЦИИ</span><h3 style="margin-top:4px">Научные подсказки на сегодня</h3></div><div class="rec-head-tools"><span class="rec-badge info">${hints.length}</span>${recInfoBtn('hints')}</div></div>
      <div class="rec-hint-list">${hints.map(h=>`<div class="rec-hint-row ${esc(h.tone||'')}"><div class="rec-hint-top"><span>${esc(h.title)}</span><span class="rec-hint-tag">${esc(h.tag||'')}</span></div><p class="rec-hint-body">${esc(h.body)}</p></div>`).join('')}</div>`;
  }

  renderRecoveryMuscles();
  renderRecoveryCharts();
}

function renderRecoveryMuscles(){
  const d=state.recovery;if(!d||!d.muscles)return;
  const host=$('#recMuscleBodyMap'),etasHost=$('#recMuscleEtas'),inspHost=$('#recMuscleInspector');
  if(!host)return;
  const channel=d.muscles[state.recMuscleFilter]||d.muscles.all;
  const values=channel.values||{},etas=channel.etas||[],details=channel.details||{};
  const names=d.muscles.muscles_meta?.names||{};
  const bodyKey=d.physiology?.sex||state.user?.physiology?.sex||'male';
  const geom=window.OGD_BODY_GEOMETRY?.[bodyKey]||window.OGD_BODY_GEOMETRY?.male;

  if(state.recSelectedMuscle&&!details[state.recSelectedMuscle])state.recSelectedMuscle=null;
  const sel=state.recSelectedMuscle;

  if(geom){
    const drawView=view=>{
      const inert=REC_INERT.map(k=>(view.p[k]||[]).map(p=>`<path class="bm-sil" d="${p}"/>`).join('')).join('');
      const muscles=REC_MUSCLES.map(slug=>{
        const own=recMuscleLevel(values[slug]||0);
        const blend=view.blend?.[slug];
        const lv=blend?Math.max(own,...blend.map(m=>recMuscleLevel(values[m]||0))):own;
        return (view.p[slug]||[]).map(p=>`<path class="bm-m l${lv}${sel===slug?' sel':''}" data-rmuscle="${slug}" d="${p}"><title>${esc(names[slug]||slug)}: ${Math.round((values[slug]||0)*100)}%</title></path>`).join('');
      }).join('');
      return `<svg class="bm-v" viewBox="${view.vb}" role="group" aria-label="Карта усталости мышц">${inert}${muscles}</svg>`;
    };
    host.innerHTML=drawView(geom.front)+drawView(geom.back);
  }else{
    host.innerHTML='<div class="empty">Геометрия силуэта загружается…</div>';
  }

  if(etasHost){
    etasHost.innerHTML=etas.length?etas.map(e=>`<button type="button" class="rec-eta${sel===e.slug?' on':''}" data-rmuscle="${esc(e.slug)}"><span class="rec-dot ${esc(e.state)}"></span><span class="rec-name-wrap"><span class="rec-name">${esc(e.name)}</span><span class="rec-src">${esc(e.sources_label)}</span></span><span class="rec-dur">${esc(e.eta_short||'')}</span><span class="rec-at">${esc(e.ready_clock||'')}</span></button>`).join(''):'<div class="tiny muted" style="padding:10px 4px">Все мышцы восстановлены для выбранного фильтра.</div>';
  }

  if(inspHost){
    if(!sel){
      const loaded=REC_MUSCLES.map(slug=>({slug,val:Number(values[slug]||0)})).sort((a,b)=>b.val-a.val);
      const fatigued=loaded.filter(x=>x.val>0.5),recovering=loaded.filter(x=>x.val>=0.25&&x.val<=0.5);
      const readyCount=REC_MUSCLES.length-fatigued.length-recovering.length;
      const top=loaded.filter(x=>x.val>=0.25).slice(0,3);
      inspHost.innerHTML=`<div class="rec-mi-head"><div><b>Общая сводка</b> <span class="tiny muted">· выберите мышцу</span></div><span class="rec-badge info">${fatigued.length+recovering.length} из ${REC_MUSCLES.length} нагружены</span></div>
        <div class="rec-mi-summary">
          <div class="rec-mi-summary-row"><span>Утомлены (&gt;50%)</span><b>${fatigued.length}</b></div>
          <div class="rec-mi-summary-row"><span>Восстанавливаются (25–50%)</span><b>${recovering.length}</b></div>
          <div class="rec-mi-summary-row"><span>Готовы (&lt;25%)</span><b>${readyCount} из ${REC_MUSCLES.length}</b></div>
        </div>
        ${top.length?`<div class="rec-mi-top-names"><span class="tiny muted">Сильнее всего нагружены: </span>${top.map(x=>`<b>${esc(names[x.slug]||x.slug)} ${Math.round(x.val*100)}%</b>`).join(', ')}</div>`:''}
        <div class="rec-mi-sources"><p class="rec-mi-hint">Нажмите на мышцу на силуэте или в списке «Снова готово», чтобы увидеть источники нагрузки, полураспад и прогноз готовности.</p></div>`;
      return;
    }
    const info=details[sel];
    if(!info){inspHost.innerHTML='';return}
    const tone=info.state==='fatigued'?'bad':info.state==='recovering'?'warn':'good';
    const label=info.state==='fatigued'?'Утомлена':info.state==='recovering'?'Восстанавливается':'Готова';
    const sources=info.sources||[];
    inspHost.innerHTML=`<div class="rec-mi-head"><div><b>${esc(info.name)}</b> <span class="tiny muted">· t½ = ${info.half_life_h} ч</span></div><span class="rec-badge ${tone}">${label} · ${info.pct}%</span></div>
      <div class="rec-mi-bar-wrap"><div class="rec-mi-bar"><span></span><span></span><span></span></div><span class="rec-mi-knob" style="left:${Math.min(98,Math.max(2,info.pct))}%"></span></div>
      <div class="rec-mi-sources">${sources.length?sources.map(src=>`<div class="rec-mi-src-row"><span><span class="rec-sport-pill ${esc(src.kind)}">${esc(src.badge)}</span>${esc(dateFmt(src.ts))} · ${esc(src.title)} (${esc(src.meta)})</span><b>+${src.dose} подх.</b></div>`).join(''):'<div class="tiny muted">Нет нагрузок на эту мышцу за последние 10 дней.</div>'}</div>`;
  }
}

function recSvgChart(hostId,cfg){
  const host=document.getElementById(hostId);if(!host)return;
  const rows=cfg.labels||[];if(!rows.length){host.innerHTML='<div class="empty">Нет данных</div>';return}
  const W=560,H=205,pad={t:14,r:38,b:24,l:38},pw=W-pad.l-pad.r,ph=H-pad.t-pad.b,n=rows.length;
  const X=i=>pad.l+(n>1?i/(n-1)*pw:pw/2);
  const Y=(v,min,max)=>pad.t+(1-(v-min)/((max-min)||1))*ph;
  let s='';
  for(let k=0;k<=4;k++){
    const y=pad.t+(ph/4)*k,val=cfg.yMax-(cfg.yMax-cfg.yMin)*(k/4);
    s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" stroke="${cssColor('--border')}" stroke-width="1"/>`;
    s+=`<text x="${pad.l-6}" y="${y+3}" text-anchor="end" fill="${cssColor('--muted')}" font-size="10">${cfg.yFmt?cfg.yFmt(val):Math.round(val)}</text>`;
  }
  (cfg.bands||[]).forEach(b=>{const y1=Y(b.to,cfg.yMin,cfg.yMax),y2=Y(b.from,cfg.yMin,cfg.yMax);s+=`<rect x="${pad.l}" y="${Math.min(y1,y2)}" width="${pw}" height="${Math.abs(y2-y1)}" fill="${b.fill}"/>`});
  (cfg.hLines||[]).forEach(l=>{const y=Y(l.val,cfg.yMin,cfg.yMax);s+=`<line x1="${pad.l}" y1="${y}" x2="${W-pad.r}" y2="${y}" stroke="${l.color}" stroke-width="1.2" stroke-dasharray="${l.dash||'4 4'}"/>`;if(l.label)s+=`<text x="${W-pad.r+4}" y="${y+3}" fill="${l.color}" font-size="9.5" font-weight="600">${esc(l.label)}</text>`});
  (cfg.bars||[]).forEach(b=>{
    const bw=Math.max(3,Math.min(18,pw/n*0.56));
    b.data.forEach((v,i)=>{if(v==null)return;const y0=Y(b.zero??cfg.yMin,cfg.yMin,cfg.yMax),yv=Y(v,cfg.yMin,cfg.yMax),col=typeof b.color==='function'?b.color(v,i):b.color;s+=`<rect x="${X(i)-bw/2}" y="${Math.min(y0,yv)}" width="${bw}" height="${Math.max(1.5,Math.abs(yv-y0))}" rx="2" fill="${col}"/>`});
  });
  (cfg.lines||[]).forEach(ln=>{
    const min=ln.yMin??cfg.yMin,max=ln.yMax??cfg.yMax;
    const pts=ln.data.map((v,i)=>v==null?null:`${X(i).toFixed(1)},${Y(v,min,max).toFixed(1)}`).filter(Boolean);
    if(pts.length>1)s+=`<polyline fill="none" stroke="${ln.color}" stroke-width="${ln.width||2}" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(' ')}"/>`;
    if(ln.dots)ln.data.forEach((v,i)=>{if(v==null)return;const col=typeof ln.dotColor==='function'?ln.dotColor(v,i):ln.color;s+=`<circle cx="${X(i)}" cy="${Y(v,min,max)}" r="2.4" fill="${col}"/>`});
  });
  if(cfg.rMin!=null&&cfg.rMax!=null){
    for(let k=0;k<=2;k++){const y=pad.t+(ph/2)*k,val=cfg.rMax-(cfg.rMax-cfg.rMin)*(k/2);s+=`<text x="${W-pad.r+5}" y="${y+3}" fill="${cfg.rColor||cssColor('--muted')}" font-size="9.5">${cfg.rFmt?cfg.rFmt(val):Math.round(val)}</text>`}
  }
  const step=Math.max(1,Math.floor(n/6));
  rows.forEach((lbl,i)=>{if(i%step===0||i===n-1)s+=`<text x="${X(i)}" y="${H-5}" text-anchor="middle" fill="${cssColor('--muted')}" font-size="10">${esc(lbl)}</text>`});
  s+=`<line class="rec-guide" x1="0" y1="${pad.t}" x2="0" y2="${pad.t+ph}" stroke="${cssColor('--foreground')}33" stroke-width="1" style="opacity:0"/>`;
  host.innerHTML=`<svg viewBox="0 0 ${W} ${H}">${s}</svg>`;
  const svg=host.querySelector('svg'),guide=svg?.querySelector('.rec-guide');
  if(svg&&cfg.tips){
    svg.addEventListener('pointermove',e=>{
      const rect=svg.getBoundingClientRect(),px=(e.clientX-rect.left)/rect.width*W;
      const idx=Math.max(0,Math.min(n-1,Math.round((px-pad.l)/pw*(n-1))));
      if(guide){guide.setAttribute('x1',X(idx));guide.setAttribute('x2',X(idx));guide.style.opacity=1}
      showTip(e.clientX,e.clientY,cfg.tips(idx));
    });
    svg.addEventListener('pointerleave',()=>{if(guide)guide.style.opacity=0;hideTip()});
  }
}

function renderRecoveryCharts(){
  const d=state.recovery;if(!d||!d.series?.length)return;
  const rows=d.series,labels=rows.map(r=>r.date.slice(5).replace('-','.'));
  const s=d.summary||{};

  const pmcVals=rows.flatMap(r=>[r.ctl,r.atl,r.tsb]).filter(v=>v!=null);
  const pmcMin=Math.min(-15,...pmcVals)-5,pmcMax=Math.max(40,...pmcVals)+8;
  recSvgChart('recChartPmc',{
    labels,yMin:pmcMin,yMax:pmcMax,
    hLines:[{val:0,color:cssColor('--border-strong'),dash:'2 3'}],
    bars:[{data:rows.map(r=>r.tsb),zero:0,color:v=>v>=0?cssColor('--cyan')+'38':cssColor('--red')+'38'}],
    lines:[{data:rows.map(r=>r.ctl),color:cssColor('--cyan'),width:2.2},{data:rows.map(r=>r.atl),color:cssColor('--pink'),width:2.2}],
    tips:i=>`${rows[i].date}\nCTL: ${rows[i].ctl} · ATL: ${rows[i].atl}\nTSB: ${rows[i].tsb>=0?'+':''}${rows[i].tsb}\nМодельная нагрузка: ${rows[i].load} AU`
  });
  const pf=$('#recChartPmcFoot');if(pf)pf.innerHTML=`<span>CTL (фитнес): <b>${s.ctl??'—'}</b></span><span>ATL (усталость): <b>${s.atl??'—'}</b></span><span>TSB (форма): <b style="color:${(s.tsb??0)>=0?'var(--cyan)':'var(--amber)'}">${s.tsb!=null?(s.tsb>=0?'+':'')+s.tsb:'—'}</b></span>`;

  if(state.recAcwrMode==='acwr'){
    recSvgChart('recChartAcwr',{
      labels,yMin:0.3,yMax:Math.max(1.8,...rows.map(r=>r.acwr||0))+0.1,yFmt:v=>v.toFixed(1),
      bands:[{from:0.8,to:1.3,fill:cssColor('--cyan')+'14'}],
      hLines:[{val:1.5,color:cssColor('--red'),dash:'4 3',label:'1.5'},{val:0.8,color:cssColor('--cyan'),dash:'3 3',label:'0.8'}],
      lines:[{data:rows.map(r=>r.acwr),color:cssColor('--amber'),width:2.2,dots:true,dotColor:v=>v>1.5?cssColor('--red'):v>=0.8&&v<=1.3?cssColor('--cyan'):cssColor('--amber')}],
      tips:i=>`${rows[i].date}\nACWR: ${rows[i].acwr??'—'}\nМонотонность: ${rows[i].monotony??'—'}`
    });
  }else{
    recSvgChart('recChartAcwr',{
      labels,yMin:0.4,yMax:Math.max(2.4,...rows.map(r=>r.monotony||0))+0.2,yFmt:v=>v.toFixed(1),
      hLines:[{val:2.0,color:cssColor('--red'),dash:'4 3',label:'2.0'}],
      lines:[{data:rows.map(r=>r.monotony),color:cssColor('--purple'),width:2.2,dots:true,dotColor:v=>v>2?cssColor('--red'):cssColor('--purple')}],
      tips:i=>`${rows[i].date}\nМонотонность: ${rows[i].monotony??'—'}\nStrain: ${rows[i].strain??'—'}`
    });
  }
  const af=$('#recChartAcwrFoot');if(af)af.innerHTML=`<span>EWMA ACWR: <b>${s.acwr??'—'}</b></span><span>Монотонность (7д): <b>${s.monotony??'—'}</b></span><span>Strain: <b>${s.strain!=null?Math.round(s.strain):'—'} AU</b></span>`;

  const osdH=(d.physiology?.osd_minutes||450)/60;
  const maxDebt=Math.max(120,...rows.map(r=>r.sleep_debt_min||0));
  recSvgChart('recChartSleep',{
    labels,yMin:0,yMax:10.5,yFmt:v=>`${Math.round(v)}ч`,rMin:0,rMax:maxDebt,rColor:cssColor('--amber'),rFmt:v=>`${Math.round(v)}м`,
    hLines:[{val:osdH,color:cssColor('--cyan'),dash:'4 4',label:'OSD'}],
    bars:[{data:rows.map(r=>r.sleep_min!=null?r.sleep_min/60:null),zero:0,color:v=>v<osdH-0.5?cssColor('--purple')+'66':cssColor('--purple')+'cc'}],
    lines:[{data:rows.map(r=>r.sleep_debt_min),yMin:0,yMax:maxDebt,color:cssColor('--amber'),width:2.1,dots:true}],
    tips:i=>`${rows[i].date}\nСон: ${rows[i].sleep_min!=null?recFmtMin(rows[i].sleep_min):'—'}\nДолг сна: ${Math.round(rows[i].sleep_debt_min||0)} мин`
  });
  const sf=$('#recChartSleepFoot');if(sf)sf.innerHTML=`<span>Норма OSD: <b>${recFmtMin(d.physiology?.osd_minutes)}</b></span><span>Долг сна: <b style="color:${(s.sleep_debt_min||0)>60?'var(--amber)':'var(--cyan)'}">${s.sleep_debt_min||0} мин</b></span><span>Соц. джетлаг: <b>${s.sjl_min!=null?s.sjl_min+' мин':'—'}</b></span>`;

  const hrVals=rows.flatMap(r=>[r.rhr,r.sleep_hr]).filter(v=>v!=null);
  const hrMin=hrVals.length?Math.floor(Math.min(...hrVals)-4):42,hrMax=hrVals.length?Math.ceil(Math.max(...hrVals)+4):68;
  const rhrMu=s.rhr_mu,rhrSd=rows.at(-1)?.rhr_sd||1.8;
  recSvgChart('recChartAutonomic',{
    labels,yMin:hrMin,yMax:hrMax,
    bands:rhrMu!=null?[{from:rhrMu-rhrSd,to:rhrMu+rhrSd,fill:cssColor('--foreground')+'0d'}]:[],
    hLines:rhrMu!=null?[{val:rhrMu,color:cssColor('--subtle'),dash:'2 3',label:'μ'}]:[],
    lines:[
      {data:rows.map(r=>r.rhr),color:cssColor('--red'),width:2.1,dots:true,dotColor:(v,i)=>(rows[i].z_rhr??0)>1.2?cssColor('--red'):cssColor('--cyan')},
      {data:rows.map(r=>r.sleep_hr),color:cssColor('--purple'),width:2.0,dots:true}
    ],
    tips:i=>`${rows[i].date}\nRHR: ${rows[i].rhr??'—'}${rows[i].z_rhr!=null?` (z ${rows[i].z_rhr>=0?'+':''}${rows[i].z_rhr})`:''}\nСон ЧСС: ${rows[i].sleep_hr??'—'}\nDip: ${rows[i].dip_pct!=null?rows[i].dip_pct+'%':'—'}`
  });
  const auf=$('#recChartAutonomicFoot');if(auf)auf.innerHTML=`<span>RHR: <b>${s.rhr!=null?Math.round(s.rhr):'—'}</b> (μ ${s.rhr_mu??'—'})</span><span>Z-score: <b>${s.z_rhr!=null?(s.z_rhr>=0?'+':'')+s.z_rhr:'—'}</b></span><span>Ночной Dip: <b>${s.dip_pct!=null?s.dip_pct+'%':'—'}</b></span>`;
}
document.addEventListener('click',async e=>{if(e.target.closest('#woBackBtn'))return changeView('workouts');const dailyWorkout=e.target.closest('.daily-workout');if(dailyWorkout)return openWorkout(dailyWorkout.dataset.id,true);if(e.target.closest('#dayPrev')){state.selectedDate=shiftIso(state.selectedDate,-1);return renderDailyDashboard()}if(e.target.closest('#dayNext')){state.selectedDate=shiftIso(state.selectedDate,1);return renderDailyDashboard()}const nav=e.target.closest('[data-view]');if(nav){const sheetCat=nav.dataset.sheetCat;if(sheetCat)return changeView(nav.dataset.view).then(()=>setSettingsCategory(sheetCat));return changeView(nav.dataset.view)}const brand=e.target.closest('.brand,.topbar-brand');if(brand){e.preventDefault();return changeView('dashboard')}const goto=e.target.closest('[data-goto]');if(goto)return changeView(goto.dataset.goto);const period=e.target.closest('#periods [data-period]');if(period){state.period=period.dataset.period;$$('#periods button').forEach(b=>b.classList.toggle('active',b===period));if(state.view==='statistics'){setViewLoading('statistics',true);return loadStatistics(true)}return loadDashboard()}if(e.target.closest('#importOpen,#importOpen2'))return openImport();if(e.target.closest('[data-close]'))return e.target.closest('dialog').close();if(e.target.closest('#importStatusClose')){state.importsHidden=true;try{localStorage.setItem('ogd_imports_dismissed','1')}catch{}renderImports();return}if(e.target.closest('#importHistoryShow')){state.importsHidden=false;try{localStorage.removeItem('ogd_imports_dismissed')}catch{}renderImports();return}if(e.target.closest('#gymSync'))return syncGym();if(e.target.closest('#gymReplace')){$('#gymForm').hidden=false;$('#gymState').hidden=true;$('#gymActions').hidden=true;$('#gymForm [name=token]').value='';$('#gymConnect').textContent='Сохранить токен';$('#gymForm [name=token]').focus();return}if(e.target.closest('#gymDisconnect')){try{await api('/api/opengym/connect',{method:'DELETE'});toast('Open Gym отключён');await loadWorkouts();await loadGymStatus()}catch(err){notice(err.message,true)}}if(e.target.closest('#xiaomiConnect,#xiaomiRelogin'))return startXiaomiLogin();if(e.target.closest('#xiaomiSync'))return syncXiaomi();if(e.target.closest('#xiaomiDisconnect'))return disconnectXiaomi();if(e.target.closest('#xiaomiCancel')){stopXiaomiPoll();$('#xiaomiLogin').hidden=true;return}if(e.target.closest('#importToggle')){state.importOpen=$('#importSectionBody').hidden;setImportSection(state.importOpen);return}if(e.target.closest('#inviteCreate')){try{const d=await api('/api/invites',{method:'POST'}),link=$('#newInvite'),meta=$('#inviteMeta');link.href=d.url;link.textContent=d.url;link.hidden=false;meta.textContent=`Ссылка действует до ${new Date(d.expires_at).toLocaleString('ru-RU',{timeZone:userTz()})}`;meta.hidden=false;try{await navigator.clipboard?.writeText(d.url);toast('Ссылка скопирована')}catch{toast('Ссылка создана')}}catch(err){notice(err.message,true)}}if(e.target.closest('#logout,#logoutMobile')){await api('/api/logout',{method:'POST'});location.reload()}});
$('#authForm').addEventListener('submit',loginForm);$('#importForm').addEventListener('submit',submitImport);$('#gymForm').addEventListener('submit',submitGym);$('#mergeForm').addEventListener('submit',saveMergeWindow);$('#xiaomiSyncDaysForm')?.addEventListener('submit',saveXiaomiSyncDays);$('#xiaomiDaysPills')?.addEventListener('click',e=>{const btn=e.target.closest('button[data-days]');if(!btn)return;const v=btn.dataset.days,form=$('#xiaomiSyncDaysForm');if(v==='custom'){if(form){form.hidden=!form.hidden;if(!form.hidden)$('#xiaomiSyncDays')?.focus()}return}if(form)form.hidden=true;updateXiaomiSyncDays(Number(v))});$('#timezoneForm').addEventListener('submit',saveTimezone);$('#goalsForm').addEventListener('submit',saveGoals);$('#physiologyForm')?.addEventListener('submit',savePhysiology);$('#recDayPrev')?.addEventListener('click',()=>{if(!state.recDate)return;state.recDate=shiftIso(state.recDate,-1);loadRecovery()});$('#recDayNext')?.addEventListener('click',()=>{if(!state.recDate)return;state.recDate=shiftIso(state.recDate,1);loadRecovery()});$('#recDayPicker')?.addEventListener('change',e=>{if(e.target.value){state.recDate=e.target.value;loadRecovery()}});$('#recDayToday')?.addEventListener('click',()=>{const target=latestKnownDate();if(!target)return;state.recDate=target;loadRecovery()});$('#recMuscleSourcePills')?.addEventListener('click',e=>{const btn=e.target.closest('button[data-mfilter]');if(!btn)return;state.recMuscleFilter=btn.dataset.mfilter;$$('#recMuscleSourcePills button').forEach(b=>b.classList.toggle('active',b===btn));renderRecoveryMuscles()});$('#recAcwrModePills')?.addEventListener('click',e=>{const btn=e.target.closest('button[data-acwrmode]');if(!btn)return;state.recAcwrMode=btn.dataset.acwrmode;$$('#recAcwrModePills button').forEach(b=>b.classList.toggle('active',b===btn));renderRecoveryCharts()});document.addEventListener('click',e=>{const m=e.target.closest('[data-rmuscle]');if(m&&state.view==='recovery'){state.recSelectedMuscle=state.recSelectedMuscle===m.dataset.rmuscle?null:m.dataset.rmuscle;renderRecoveryMuscles()}});$('#woPeriodToggle').addEventListener('click',()=>{state.woPeriodMenuOpen=!state.woPeriodMenuOpen;if(state.woPeriodMenuOpen)state.woSportMenuOpen=false;renderWorkoutFilters()});$('#woPeriodOptions').addEventListener('click',e=>{const btn=e.target.closest('button[data-period]');if(!btn)return;state.woPeriod=btn.dataset.period;state.woPeriodMenuOpen=false;state.woDay=null;state.woHeatScrollRight=true;renderWorkoutHistory()});$('#woFiltersToggle').addEventListener('click',()=>{state.woFiltersOpen=!state.woFiltersOpen;if(!state.woFiltersOpen){state.woSportMenuOpen=false;state.woPeriodMenuOpen=false}renderWorkoutFilters()});$('#woSportToggle').addEventListener('click',()=>{state.woSportMenuOpen=!state.woSportMenuOpen;if(state.woSportMenuOpen)state.woPeriodMenuOpen=false;renderWorkoutFilters();if(state.woSportMenuOpen)setTimeout(()=>$('#woSportSearch')?.focus(),0)});$('#woSportSearch').addEventListener('input',e=>{state.woSportQuery=e.target.value;renderSportOptions()});$('#woSportOptions').addEventListener('click',e=>{const btn=e.target.closest('button[data-sport]');if(!btn)return;const key=btn.dataset.sport;state.woSports=state.woSports.includes(key)?state.woSports.filter(x=>x!==key):[...state.woSports,key];renderWorkoutHistory()});$('#woSystemFilters').addEventListener('click',e=>{const btn=e.target.closest('button[data-system]');if(!btn)return;const key=btn.dataset.system;state.woSystems=state.woSystems.includes(key)?state.woSystems.filter(x=>x!==key):[...state.woSystems,key];renderWorkoutHistory()});$('#woFiltersReset').addEventListener('click',resetWorkoutFilters);$('#woDayChip').addEventListener('click',()=>{state.woDay=null;renderWorkoutHistory()});$('#dayPicker').addEventListener('change',e=>{if(e.target.value){state.selectedDate=e.target.value;renderDailyDashboard()}});$('#shareToggle').addEventListener('change',async e=>{try{await api('/api/preferences/sharing',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:e.target.checked})});state.user.share_comparison=e.target.checked;toast(e.target.checked?'Согласие на сравнение включено':'Согласие отозвано');if(state.view==='compare')renderCompare(await api('/api/compare'))}catch(err){e.target.checked=!e.target.checked;notice(err.message,true)}});window.addEventListener('popstate',()=>{if(state.user)syncRoute(false)});let viewRedrawTimer=null;
function redrawActiveView(){if($('#app').hidden)return;if(state.view==='dashboard')renderDailyDashboard();else if(state.view==='statistics')renderAnalytics();else if(state.view==='workout'&&state.activeWorkout)renderWorkoutCharts(state.activeWorkout);else if(state.view==='workouts'&&!['week','day'].includes(state.woPeriod))renderWorkoutHeatmap()}
function scheduleViewRedraw(delay=150){clearTimeout(viewRedrawTimer);viewRedrawTimer=setTimeout(redrawActiveView,delay)}
window.addEventListener('resize',()=>scheduleViewRedraw(150));window.addEventListener('orientationchange',()=>scheduleViewRedraw(220));$('#hmPills').addEventListener('click',e=>{const btn=e.target.closest('button[data-hm]');if(!btn)return;state.hm=btn.dataset.hm;$$('#hmPills button').forEach(b=>b.classList.toggle('active',b===btn));renderHeatmap()});
document.addEventListener('click',e=>{let changed=false;if(state.woSportMenuOpen&&!e.target.closest('#woSportSelect')){state.woSportMenuOpen=false;changed=true}if(state.woPeriodMenuOpen&&!e.target.closest('#woPeriodSelect')){state.woPeriodMenuOpen=false;changed=true}if(changed)renderWorkoutFilters()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(state.woSportMenuOpen||state.woPeriodMenuOpen)){state.woSportMenuOpen=false;state.woPeriodMenuOpen=false;renderWorkoutFilters()}});
document.addEventListener('click',e=>{const open=e.target.closest('.bento-wo-open');if(open){e.preventDefault();openWorkout(open.dataset.id,true)}});
if(typeof ResizeObserver==='function'){const hp=$('#woHeatPanel');let lastW=hp?hp.clientWidth:0;if(hp)new ResizeObserver(()=>{if(state.view==='workouts'&&!['week','day'].includes(state.woPeriod)&&hp.clientWidth>0&&hp.clientWidth!==lastW){lastW=hp.clientWidth;renderWorkoutHeatmap()}}).observe(hp)}
function openMoreSheet(){const sheet=$('#moreSheet'),bd=$('#moreBackdrop'),btn=$('#navMore');if(!sheet)return;sheet.hidden=false;if(bd)bd.hidden=false;btn?.classList.add('is-open');btn?.setAttribute('aria-expanded','true')}
function closeMoreSheet(){const sheet=$('#moreSheet'),bd=$('#moreBackdrop'),btn=$('#navMore');if(!sheet||sheet.hidden)return;sheet.hidden=true;if(bd)bd.hidden=true;btn?.classList.remove('is-open');btn?.setAttribute('aria-expanded','false')}
$('#navMore')?.addEventListener('click',()=>{const sheet=$('#moreSheet');if(sheet&&sheet.hidden)openMoreSheet();else closeMoreSheet()});
$('#moreBackdrop')?.addEventListener('click',closeMoreSheet);
$('#moreSheetClose')?.addEventListener('click',closeMoreSheet);
$('#dayToday')?.addEventListener('click',()=>selectDashboardDate(latestKnownDate()));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#moreSheet')?.hidden)closeMoreSheet()});
window.addEventListener('resize',()=>{if(window.innerWidth>960)closeMoreSheet()});
const bindDateTargets=sel=>{const host=$(sel);if(!host)return;host.addEventListener('click',e=>{const t=e.target.closest('[data-date]');if(t)selectDashboardDate(t.dataset.date)});host.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const t=e.target.closest('[data-date]');if(!t)return;e.preventDefault();selectDashboardDate(t.dataset.date)})};
bindDateTargets('#bentoSleepWeek');bindDateTargets('#bentoSleepWeekLabels');
boot();
