'use strict';
{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const CI={corte:'Cortes e barba',produto:'Venda de produtos',bar:'Bebidas e bar',plano:'Planos e assinaturas',outroin:'Outras entradas',troco:'Reforço de troco'};
const CO={comissao:'Comissão de barbeiro',material:'Produtos e material',aluguel:'Aluguel',contas:'Luz, água e internet',salario:'Salários e ajudantes',manut:'Manutenção e equipamento',limpeza:'Limpeza e alimentação',mkt:'Divulgação',imposto:'Impostos e taxas',dono:'Retirada do dono',outroout:'Outros gastos',deposito:'Depósito no banco ou cofre'};
const PI={dinheiro:'Dinheiro',pix:'Pix',debito:'Débito',credito:'Crédito'},PO={dinheiro:'Dinheiro',pix:'Pix ou transferência',cartao:'Cartão',boleto:'Boleto'};
const HINT={comissao:'Qual barbeiro recebeu?',material:'Qual fornecedor ou loja?',aluguel:'Para quem foi pago?',contas:'Qual conta ou empresa?',salario:'Quem recebeu?',dono:'Quem retirou?',deposito:'Para qual banco ou cofre?'};
// Troco e depósito só mudam o dinheiro de lugar: contam na gaveta, não como venda ou gasto.
const NEUTRAL={troco:1,deposito:1},DEF={warn:75,risk:90,owner:25,tol:1000};
const nf=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),fm=c=>nf.format((c||0)/100),R=c=>(c<0?'−':'')+'R$\u00a0'+fm(Math.abs(c||0)),R0=c=>(c<0?'−':'')+'R$\u00a0'+Math.round(Math.abs(c)/100).toLocaleString('pt-BR');
const cents=v=>+String(v).replace(/\D/g,'')||0;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),D=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c,12)};
const today=()=>iso(new Date()),add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d)},addM=(m,n)=>{const[a,b]=m.split('-').map(Number);return iso(new Date(a,b-1+n,1,12)).slice(0,7)};
const mEnd=m=>add(addM(m,1)+'-01',-1),dShort=s=>D(s).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}).replace('.',''),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const ls={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};

let sess='espera',user=null,modo='entrar';
let allAl=false,fxId='',fxEd='',db=null,dl=null,demo=false,loaded=false,shops={},days={},subs={},from='',S='',tab='dia',date=today(),month=date.slice(0,7),edit=null,kind='in';
const real={shops:{},days:{}};

/* ---------- contas ---------- */
const cfg=id=>({...DEF,limits:{},...(shops[id]?.cfg||{})}),day=(id,d)=>days[id]?.[d]||{};
const moves=o=>Object.entries(o.moves||{}).filter(([,m])=>m&&typeof m==='object').map(([id,m])=>({id,...m,v:+m.v||0})).sort((a,b)=>(a.at||0)-(b.at||0));
function sum(id,a,b){const r={in:0,out:0,cin:0,cout:0,cat:{},pay:{},dest:{},n:0,list:[]};
  for(const d of Object.keys(days[id]||{}))if(d>=a&&d<=b){const l=moves(days[id][d]);if(l.length)r.n++;
    for(const m of l){r.list.push({...m,d});const i=m.k==='in';if(m.p==='dinheiro')r[i?'cin':'cout']+=m.v;if(!m.v||NEUTRAL[m.c])continue;
      r[i?'in':'out']+=m.v;r.cat[m.c]=(r.cat[m.c]||0)+m.v;if(i)r.pay[m.p]=(r.pay[m.p]||0)+m.v;else{const k=(m.to||'').trim().toLowerCase();(r.dest[k]??={t:m.to,v:0,c:m.c}).v+=m.v}}}
  return r}
function opening(id,d){const o=day(id,d);if(o.close)return o.close.opening||0;if(o.opening!=null)return o.opening;
  const p=Object.keys(days[id]||{}).filter(x=>x<d&&days[id][x].close).sort().pop();return p&&days[id][p].close.gaveta!==false?days[id][p].close.leave||0:shops[id]?.float||0}
const expected=(id,d)=>{const s=sum(id,d,d);return opening(id,d)+s.cin-s.cout};
const pct=s=>s.in?s.out/s.in*100:s.out?999:0,pt=p=>p>=999?'sem entradas':Math.round(p)+'%';
function health(id,d){const s=sum(id,add(d,-29),d),c=cfg(id),p=pct(s);let lv=!s.in&&!s.out?'none':p>=c.risk?'risk':p>=c.warn?'warn':'ok';const few=s.n<5;if(few&&lv==='risk')lv='warn';return{s,p,lv,few}}
const gav=id=>shops[id]?.cfg?.gaveta??Object.values(days[id]||{}).some(o=>o.close?.counted!=null);
function alerts(id,d){const a=[],c=cfg(id),h=health(id,d),t=sum(id,d,d),w=sum(id,add(d,-6),d),m=d.slice(0,7),ms=sum(id,m+'-01',d),push=(lv,t,x,go,tab)=>a.push({lv,t,x,go,tab});
  if(h.lv==='risk'||h.lv==='warn'){const top=Object.entries(h.s.cat).filter(([k])=>CO[k]).sort((x,y)=>y[1]-x[1])[0];
    push(h.lv,h.s.out>h.s.in?`Saiu ${R(h.s.out-h.s.in)} a mais do que entrou em 30 dias`:`${pt(h.p)} do que entrou em 30 dias já saiu`,`O maior gasto é ${CO[top[0]].toLowerCase()}, com ${R(top[1])}.`+(h.few?' Ainda há poucos dias lançados, então acompanhe.':''))}
  const ex=expected(id,d);if(ex<0&&gav(id)&&!day(id,d).close)push('risk',`A gaveta está negativa em ${R(-ex)}`,'Saiu mais dinheiro vivo do que havia. Confira o valor inicial ou se alguma saída foi por Pix.');
  if(w.n>=3&&w.out>w.in)push('risk','Os últimos 7 dias fecharam no vermelho',`Entrou ${R(w.in)} e saiu ${R(w.out)}.`);
  if(t.out>t.in&&t.out){const b=t.list.filter(x=>x.k==='out'&&!NEUTRAL[x.c]).sort((x,y)=>y.v-x.v)[0];push('warn','Neste dia saiu mais do que entrou',`A maior saída foi ${R(b.v)}${b.to?` para ${b.to}`:''} (${CO[b.c].toLowerCase()}).`)}
  for(const[k,l]of Object.entries(c.limits)){const v=ms.cat[k]||0;if(!l||!CO[k])continue;if(v>l)push('risk',`${CO[k]} passou do limite do mês`,`Já foram ${R(v)} de um limite de ${R(l)}.`);else if(v>=l*.8)push('warn',`${CO[k]} está perto do limite do mês`,`Já foram ${R(v)}. Restam ${R(l-v)}.`)}
  const pm=addM(m,-1),pe=mEnd(pm),same=pm+d.slice(7),ps=sum(id,pm+'-01',same<pe?same:pe);
  Object.entries(ms.cat).filter(([k,v])=>CO[k]&&k!=='dono'&&ps.cat[k]&&v>ps.cat[k]*1.3&&v-ps.cat[k]>=10000).sort((x,y)=>y[1]-ps.cat[y[0]]-x[1]+ps.cat[x[0]]).slice(0,2).forEach(([k,v])=>push('warn',`${CO[k]} subiu ${Math.round((v/ps.cat[k]-1)*100)}% em relação ao mês passado`,`Foram ${R(v)} até este dia, contra ${R(ps.cat[k])} no mesmo período.`));
  const ow=h.s.cat.dono||0;if(!h.few&&h.s.in&&ow/h.s.in*100>c.owner)push('warn',`A retirada do dono chegou a ${Math.round(ow/h.s.in*100)}% do que entrou`,`Foram ${R(ow)} em 30 dias. O combinado é até ${c.owner}%.`);
  const cl=Object.keys(days[id]||{}).filter(x=>x<=d&&days[id][x].close).sort().slice(-7).map(x=>days[id][x].close.diff||0),bad=cl.filter(x=>x<-c.tol);if(gav(id)&&bad.length>1)push('risk',`Faltou dinheiro na gaveta em ${bad.length} dos últimos ${cl.length} fechamentos`,`Somando, faltaram ${R(-bad.reduce((x,y)=>x+y,0))}.`);
  const op=Object.keys(days[id]||{}).filter(x=>x<today()&&x!==d&&x>=add(today(),-30)&&!days[id][x].close&&moves(days[id][x]).length).sort();if(op.length)push('warn',op.length>1?`${op.length} dias ficaram sem fechar`:`O caixa de ${dShort(op[0])} ficou sem fechar`,gav(id)?'Feche para o troco do dia seguinte bater.':'Feche quando quiser, para deixar o mês em dia.',op[0]);
  if(d===today()){bills(id).filter(b=>!b.done&&b.due&&b.left<=3).forEach(b=>push(b.left<0?'risk':'warn',b.left<0?`${b.name} está em atraso`:`${b.name} vence ${b.left?`em ${b.left} dia${b.left>1?'s':''}`:'hoje'}`,`${b.v?R(b.v):'Valor não informado'}, com vencimento em ${dShort(b.due)}.`,null,'contas'));
    const F=forecast(id);if(F&&F.net<0)push('risk',`No ritmo atual, o mês fecha com falta de ${R0(-F.net)}`,`A previsão é entrar ${R0(F.in)} e sair ${R0(F.out)}.`)}
  return a.sort((x,y)=>(y.lv==='risk')-(x.lv==='risk'))}

/* ---------- contas fixas e previsão ---------- */
const low=x=>String(x||'').trim().toLowerCase();
const isFx=(f,m)=>m.k==='out'&&(m.fx===f.id||!m.fx&&m.c===f.c&&!!f.to&&low(m.to)===low(f.to));
function bills(id,m=today().slice(0,7)){const l=sum(id,m+'-01',mEnd(m)).list,t=today(),e=mEnd(m);return Object.entries(shops[id]?.fixed||{}).filter(([,f])=>f).map(([k,f])=>{const o={id:k,...f,v:+f.v||0,name:f.name||CO[f.c]||'Conta'},due=f.day?m+'-'+String(Math.min(f.day,+e.slice(8))).padStart(2,'0'):'',p=l.filter(x=>isFx(o,x));
  return{...o,due,paid:p.reduce((q,x)=>q+x.v,0),on:p[0]?.d,done:!!p.length||!!f.ok?.[m],left:due?Math.round((D(due)-D(t))/864e5):null}}).sort((a,b)=>a.done-b.done||((a.due||'z')<(b.due||'z')?-1:1))}
function forecast(id){const t=today(),m=t.slice(0,7),first=Object.keys(days[id]||{}).filter(d=>d<=t&&moves(days[id][d]).length).sort()[0];if(!first)return null;
  const n=Math.min(28,Math.round((D(t)-D(first))/864e5)+1);if(n<7)return null;const w=sum(id,add(t,1-n),t),s=sum(id,m+'-01',t),B=bills(id,m),rem=+mEnd(m).slice(8)-+t.slice(8);
  const fx=w.list.filter(x=>!NEUTRAL[x.c]&&B.some(f=>isFx(f,x))).reduce((q,x)=>q+x.v,0),due=B.filter(f=>!f.done).reduce((q,f)=>q+f.v,0),i=s.in+w.in/n*rem,o=s.out+(w.out-fx)/n*rem+due;return{in:i,out:o,net:i-o,due,n}}

/* ---------- gravação ---------- */
const queue={};
const merge=(o,p)=>{const r={...o};for(const k in p)r[k]=p[k]&&typeof p[k]==='object'&&!Array.isArray(p[k])?merge(r[k]&&typeof r[k]==='object'?r[k]:{},p[k]):p[k];return r};
const put=(path,patch)=>db.doc(path).update(patch);
async function save(path,patch){const[,id,,d]=path.split('/');
  if(demo){if(d)(days[id]??={})[d]=merge(days[id][d]||{},patch);else shops[id]=merge(shops[id]||{},patch);render();return true}
  if(!db){toast('Não foi salvo: sem conexão com os dados.');return false}
  const p=(queue[path]||Promise.resolve()).then(()=>put(path,patch));queue[path]=p.catch(()=>{});
  try{await p;return true}catch(e){toast(e?.code==='negado'?'Não foi salvo: este login não tem acesso a esta barbearia.':'Não foi salvo. Confira a conexão e tente de novo.');return false}}
const saveDay=(patch,d=date,id=S)=>save(`shops/${id}/days/${d}`,{date:d,...patch});
let tt;function toast(t,undo){const e=$('toast'),b=e.querySelector('button');e.firstElementChild.textContent=t;b.hidden=!undo;b.onclick=()=>{e.hidden=true;undo()};e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,undo?8000:4500)}

/* ---------- tela ---------- */
const row=(a,b,v,c,w,at='')=>`<li><${at?'button':'div'} class="row" ${at}><span><b>${a}</b><small>${b}</small></span><b class="num ${c}">${v}</b>${w==null?'':`<span class="bar ${c==='in'?'b':''}"><i style="width:${Math.min(100,w)}%"></i></span>`}</${at?'button':'div'}></li>`;
const PG='Pagamento não informado',vl=m=>m.v?(m.k==='in'?'+ ':'− ')+fm(m.v):'sem valor';
const mvRow=(m,tot,withDay)=>row(esc(m.k==='in'?CI[m.c]||'Entrada':m.to||'Sem destino'),[withDay&&dShort(m.d),m.k==='out'&&CO[m.c],(m.k==='in'?PI:PO)[m.p]||PG,m.n].filter(Boolean).map(esc).join(' · ')+(NEUTRAL[m.c]?' · só muda de lugar, não conta como '+(m.k==='in'?'venda':'gasto'):''),vl(m),m.v?m.k:'mut',tot&&!NEUTRAL[m.c]?m.v/tot*100:null,withDay?`data-go="${esc(m.d)}"`:`data-id="${esc(m.id)}"`);
const none=t=>`<li class="none">${t}</li>`;
function setVal(e,v){if(document.activeElement!==e&&!e.dataset.dirty)e.value=v}

function render(){
  const ids=Object.keys(shops).filter(i=>!shops[i].archived).sort((a,b)=>(shops[a].created||0)-(shops[b].created||0));
  if(!ids.includes(S))S=ids.includes(ls.get('caixa-shop'))?ls.get('caixa-shop'):ids[0]||'';
  const on=!!S&&sess!=='nova';$('start').hidden=on;document.querySelector('main').hidden=!on;$('tabs').hidden=!on;$('shopSel').hidden=!on;$('demoBar').hidden=!demo;$('sair').hidden=demo||sess!=='dentro';
  if(!on){rStart();return}
  const sel=$('shopSel');if(document.activeElement!==sel||sel.options.length!==ids.length)sel.innerHTML=ids.map(i=>`<option value="${esc(i)}">${esc(shops[i].name)}</option>`).join('');sel.value=S;
  for(const b of $('tabs').children)b.dataset.t===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');
  $('vDia').hidden=tab!=='dia';$('vMes').hidden=tab!=='mes';$('vCo').hidden=tab!=='contas';$('vGr').hidden=tab!=='graficos';$('vAj').hidden=tab!=='ajustes';
  const gv=gav(S);for(const e of document.querySelectorAll('[data-gv]'))e.hidden=!gv;$('fech').classList.toggle('sem',!gv);$('gOn').checked=gv;$('gSw').hidden=!!day(S,date).close;
  tab==='dia'?rDay():tab==='mes'?rMonth():tab==='contas'?rBills():tab==='graficos'?rGraf():rSet()}

function rStart(){const fora=sess==='fora'||sess==='nova',T=$('startT'),P=$('startP');$('af').hidden=!fora;$('startF').hidden=!(sess==='dentro'&&loaded&&db);$('demoOn').hidden=sess==='nova'||sess==='espera'||sess==='dentro'&&!loaded;
  if(sess==='dentro'){if(loaded){T.textContent='Cadastre a sua barbearia';P.textContent='Falta só o nome para abrir o primeiro caixa.'}else{T.textContent='Abrindo o caixa…';P.textContent='Buscando os lançamentos salvos.'}return}
  if(!fora)return;const M={entrar:['Entre na sua barbearia','Cada barbearia tem o próprio login e só vê os próprios dados.','Entrar','Criar conta da barbearia'],criar:['Crie a conta da barbearia','O e-mail e a senha serão o login desta barbearia.','Criar conta','Já tenho conta'],esqueci:['Recupere o acesso','Enviamos um link para criar uma senha nova.','Enviar o link','Voltar para entrar'],nova:['Crie uma senha nova','Use pelo menos 8 caracteres.','Salvar a senha','']}[modo];
  T.textContent=M[0];P.textContent=M[1];$('aGo').textContent=M[2];$('aTroca').textContent=M[3];$('aTroca').hidden=!M[3];$('aNomeL').hidden=modo!=='criar';$('aMailL').hidden=modo==='nova';$('aSenhaL').hidden=modo==='esqueci';$('aVer').parentElement.hidden=modo==='esqueci';$('aEsq').hidden=modo!=='entrar';$('aSenhaT').textContent=modo==='entrar'?'Senha':'Senha, com pelo menos 8 caracteres';$('aSenha').autocomplete=modo==='entrar'?'current-password':'new-password'}
function aviso(t,lv=''){const e=$('aMsg');e.hidden=!t;e.textContent=t||'';e.className=lv}
function setModo(m){modo=m;aviso('');rStart()}

function rDay(){const o=day(S,date),s=sum(S,date,date),h=health(S,date),c=cfg(S),t=today(),shut=!!o.close;
  $('dLab').textContent=(date===t?'Hoje, ':date===add(t,-1)?'Ontem, ':'')+dShort(date);$('dNow').hidden=date===t;$('dNext').disabled=date>=t;
  $('dSt').textContent=shut?'Caixa fechado':'Caixa aberto';$('dSt').className='pill'+(shut?' shut':'');
  $('fIn').textContent=R(s.in);$('fOut').textContent=R(s.out);$('fNet').textContent=R(Math.abs(s.in-s.out));$('fNetL').textContent=s.out>s.in?'Faltou no dia':'Sobrou no dia';$('fNet').className=s.out>s.in?'out':'';$('pole').classList.toggle('off',shut);$('dock').hidden=shut;$('addTot').hidden=shut;for(const b of document.querySelectorAll('[data-close]'))b.disabled=shut;
  const f=$('pole').querySelector('.fill');f.style.height=Math.min(100,h.p)+'%';$('mW').style.bottom=Math.min(100,c.warn)+'%';$('mR').style.bottom=Math.min(99,c.risk)+'%';
  $('pct').textContent=h.lv==='none'?'0%':h.p>=999?'100%+':pt(h.p);$('pole').setAttribute('aria-label',`Em 30 dias saiu ${pt(h.p)} do que entrou. Atenção em ${c.warn}%, risco em ${c.risk}%.`);
  $('say').innerHTML={none:'<b>Caixa novo</b>Comece pela primeira entrada do dia.',ok:'<b>Gasto tranquilo</b>',warn:'<b>Gasto pede atenção</b>',risk:'<b>Gasto em nível de risco</b>'}[h.lv]+(h.lv==='none'?'':h.p>=999?'Só há saídas lançadas nos últimos 30 dias.':`De cada R$\u00a0100 que entraram nos últimos 30 dias, R$\u00a0${Math.round(h.p)} saíram. No poste, as linhas marcam atenção (${c.warn}%) e risco (${c.risk}%).`);
  $('addIn').disabled=$('addOut').disabled=shut;
  const al=alerts(S,date),lim=allAl?99:3;$('alerts').innerHTML=al.length?al.slice(0,lim).map(a=>`<li class="${a.lv}"><b class="k">${a.lv==='risk'?'Risco':'Atenção'}</b><div><b>${esc(a.t)}</b><p>${esc(a.x)}</p></div>${a.go?`<button class="link" data-go="${esc(a.go)}">Abrir esse dia</button>`:a.tab?`<button class="link" data-tab="${a.tab}">Ver contas</button>`:''}</li>`).join(''):`<li class="ok"><div><b>${h.lv==='none'?'Os avisos aparecem aqui assim que houver lançamentos.':'Nenhum sinal de risco neste dia.'}</b></div></li>`;
  $('alMore').hidden=al.length<=3;$('alMore').textContent=allAl?'Mostrar menos':`Ver mais ${al.length-3} ${al.length===4?'aviso':'avisos'}`;
  const I=s.list.filter(m=>m.k==='in'),O=s.list.filter(m=>m.k==='out');
  $('lIn').innerHTML=I.map(m=>mvRow(m,s.in)).join('')||none('Nada lançado ainda. Lance cada venda em + Entrada ou toque em Lançar totais.');
  $('lOut').innerHTML=O.sort((a,b)=>b.v-a.v).map(m=>mvRow(m,s.out)).join('')||none('Nenhuma saída lançada neste dia.');
  const op=opening(S,date),ex=op+s.cin-s.cout;setVal($('opening'),fm(op));$('opening').disabled=shut;$('eIn').textContent=fm(s.cin);$('eOut').textContent=fm(s.cout);$('eExp').textContent=R(ex);
  $('cf').hidden=shut;$('doneBox').hidden=!shut;$('cfT').textContent=shut?'Caixa fechado':'Fechar o caixa';
  if(shut){const k=o.close,at=new Date(k.at||0);const semG=k.counted==null&&(k.gaveta===false||!gav(S));$('doneBox').innerHTML=`<div class="msg ${Math.abs(k.diff)>c.tol?'risk':''}"><b>${semG?`${s.out>s.in?'Faltaram':'Sobraram'} ${R(Math.abs(s.in-s.out))} no dia`:k.counted==null?'Fechado sem contar a gaveta':k.diff?(k.diff<0?'Faltaram ':'Sobraram ')+R(Math.abs(k.diff)):'A gaveta bateu certinho'}</b></div><dl>${semG?'':`<dt>Contado na gaveta</dt><dd>${k.counted==null?'Não informado':R(k.counted)}</dd><dt>Ficou de troco</dt><dd>${R(k.leave)}</dd><dt>Levado para</dt><dd>${k.sent?esc(k.sentTo||'Não informado')+', '+R(k.sent):'Nada retirado'}</dd>`}<dt>Fechado em</dt><dd>${at.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}${k.by?', por '+esc(k.by):''}</dd>${k.note?`<dt>Observação</dt><dd>${esc(k.note)}</dd>`:''}</dl><div class="foot"><button class="btn pri" id="copy">Copiar resumo para o WhatsApp</button><button class="btn" id="reopen">Reabrir para corrigir</button></div>`}
  else{setVal($('by'),ls.get('caixa-by')||'');cMsg()}}

function rBills(){const B=bills(S);$('cLeft').textContent=R(B.filter(b=>!b.done).reduce((q,b)=>q+b.v,0));$('cPaid').textContent=R(B.reduce((q,b)=>q+b.paid,0));const L=B.filter(b=>!b.done&&b.left<0).length;$('cLate').textContent=L;$('cLate').className=L?'out':'';
  $('bills').innerHTML=B.map(b=>`<li class="${b.done?'paid':b.left<0?'late':''}"><div class="bill"><div class="due">${b.due?`dia<b>${+b.due.slice(8)}</b>`:'sem<br>data'}</div><button class="t" data-fx="${esc(b.id)}" aria-label="Editar ${esc(b.name)}"><b>${esc(b.name)}</b><small>${b.done?(b.on?'Paga em '+dShort(b.on):'Marcada como paga'):!b.due?'Sem vencimento':b.left<0?`Atrasada há ${-b.left} dia${b.left<-1?'s':''}`:b.left?`Vence em ${b.left} dia${b.left>1?'s':''}`:'Vence hoje'}${b.to&&low(b.to)!==low(b.name)?' · '+esc(b.to):''}</small></button><b class="num">${b.paid||b.v?fm(b.paid||b.v):'sem valor'}</b>${b.done?(b.on?'':`<div class="foot"><button class="link" data-ok="${esc(b.id)}">Desmarcar</button></div>`):`<div class="foot"><button class="btn pri" data-pay="${esc(b.id)}">Pagar</button><button class="btn" data-ok="${esc(b.id)}">Já paguei</button></div>`}</div></li>`).join('')||none('Cadastre aluguel, energia, internet e outras contas que vencem todo mês. O app avisa antes do vencimento e melhora a previsão do mês.')}
const NT=[20000,10000,5000,2000,1000,500,200];$('nts').innerHTML=NT.map(v=>`<label>R$ ${v/100}<input id="nt-${v}" type="number" inputmode="numeric" min="0" max="9999" placeholder="0"></label>`).join('')+'<label>Moedas<input id="nt-m" class="money" inputmode="numeric" placeholder="0,00" autocomplete="off"></label>';
const optC=o=>Object.entries(o).filter(([k])=>!NEUTRAL[k]).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');$('t-cat').innerHTML=optC(CI);$('x-c').innerHTML=optC(CO);
function openTot(){for(const p in PI)$('t-'+p).value='';$('t-cat').value='corte';tMsg();$('dTot').showModal();$('t-dinheiro').focus()}
function tMsg(){const v=Object.keys(PI).reduce((q,p)=>q+cents($('t-'+p).value),0),j=sum(S,date,date).in;$('tMsg').className='msg'+(j?' warn':'');$('tMsg').textContent=(v?`Total a lançar: ${R(v)}. `:'')+(j?`Este dia já tem ${R(j)} em entradas, e os totais serão somados.`:v?'':'Total a lançar: R$ 0,00.');return v}
function openFx(id){fxEd=id||'';const f=id?shops[S].fixed[id]:{};$('xT').textContent=id?'Editar conta fixa':'Nova conta fixa';$('x-name').value=f.name||'';$('x-v').value=f.v?fm(f.v):'';$('x-day').value=f.day||'';$('x-c').value=f.c||'aluguel';$('x-to').value=f.to||'';$('xDel').hidden=!id;$('dFx').showModal();$('x-name').focus()}
const saveFx=(id,p)=>save('shops/'+S,{fixed:{[id]:p}});
function cMsg(){const e=$('counted'),m=$('cMsg'),n=cents(e.value),ex=expected(S,date),diff=n-ex,c=cfg(S),big=Math.abs(diff)>c.tol;
  if(!$('leave').dataset.dirty)$('leave').value=e.value?fm(Math.min(n,shops[S].float||0)):'';
  const lv=cents($('leave').value),sent=Math.max(0,n-lv),pra=$('sentTo').value?'vão para: '+$('sentTo').value:'saem da gaveta';m.className='msg'+(!e.value?'':big?' risk':diff?' warn':'');
  m.textContent=!e.value?`O esperado na gaveta é ${R(ex)}. Se preferir, feche sem contar.`:(diff?`${diff<0?'Faltam':'Sobram'} ${R(Math.abs(diff))}. `+(big?'Se quiser, anote o motivo na observação. ':''):'Bateu certinho. ')+(lv>n?`O troco de amanhã é ${R(lv-n)} maior do que o contado.`:sent?`${R(sent)} ${pra}.`:'Todo o valor fica na gaveta.')}

const barra=(v,m,l)=>v?`<i style="height:${Math.max(3,v*m)}px"></i><em style="${l}:${Math.max(3,v*m)}px">${Math.round(v/100).toLocaleString('pt-BR')}</em>`:'';
const calB=(d,at,x)=>{const t=today(),w=D(d).getDay();return`<button ${at} ${d>t?'disabled':''} class="${d===t?'now':''}">${x}<span class="${w?'':'sun'}"><b>${+d.slice(8)}</b>${['dom','seg','ter','qua','qui','sex','sáb'][w]}</span></button>`};
// Na tela estreita o gráfico rola: abre já no dia de hoje, e só volta para lá ao trocar de mês ou de barbearia.
function rola(e,k){if(e.dataset.k===k)return;const s=e.closest('.calS'),b=e.querySelector('.now,[aria-pressed=true]')||e.lastElementChild;if(!s.clientWidth||!b)return;e.dataset.k=k;s.scrollLeft=b.offsetLeft+b.offsetWidth*2.5-s.clientWidth}
function mTip(d){const x=d&&sum(S,d,d);$('mTip').innerHTML=x?`<b>${dShort(d)}:</b> entrou ${R(x.in)}, saiu ${R(x.out)}, ${x.out>x.in?'faltou':'sobrou'} ${R(Math.abs(x.in-x.out))}`:'<span class="mut">Valores em reais. Toque em um dia para abrir o caixa.<span class="drag"> Arraste para o lado para ver o mês todo.</span></span>'}
function rMonth(){const a=month+'-01',b=mEnd(month),t=today(),s=sum(S,a,b),cur=month===t.slice(0,7),pm=addM(month,-1),pe=mEnd(pm),cut=cur&&pm+t.slice(7)<pe?pm+t.slice(7):pe,p=sum(S,pm+'-01',cut);
  $('mLab').textContent=D(a).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}).replace(/^./,x=>x.toUpperCase());$('mNext').disabled=month>=t.slice(0,7);$('csv').hidden=!dl||!s.list.length;
  const vs=(x,y)=>y?`${x>=y?'+':'−'}${Math.abs(Math.round((x/y-1)*100))}% ${cur?'sobre o mesmo período do mês passado':'sobre o mês anterior'}`:'Sem mês anterior para comparar';
  $('mBig').innerHTML=[['Entrou',s.in,'in',vs(s.in,p.in)],['Saiu',s.out,'out',vs(s.out,p.out)],['Sobrou',s.in-s.out,'',s.in?`${Math.round((1-s.out/s.in)*100)}% do que entrou`:'']].map(([l,v,c,x])=>`<div>${l}<b class="${c}">${R(v)}</b><span class="mut">${x}</span></div>`).join('');
  const ds=[];for(let d=a;d<=b;d=add(d,1))ds.push([d,sum(S,d,d)]);const mi=Math.max(...ds.map(([,x])=>x.in)),mo=Math.max(...ds.map(([,x])=>x.out)),mx=Math.max(1,mi,mo),U=Math.max(mi,mx*.3),W=Math.max(mo,mx*.15),k=290/(U+W);
  // Entradas e saídas usam a mesma escala: cada metade recebe altura proporcional ao seu maior valor.
  const ch=$('chart');ch.style.setProperty('--n',ds.length);ch.style.setProperty('--u',U*k+24+'px');ch.style.setProperty('--d',W*k+24+'px');
  ch.innerHTML=ds.map(([d,x])=>calB(d,`data-go="${d}" aria-label="${dShort(d)}: entrou ${R(x.in)}, saiu ${R(x.out)}"`,`<div class="up">${barra(x.in,k,'bottom')}</div><div class="dw">${barra(x.out,k,'top')}</div>`)).join('');
  mTip();rola($('chart'),month+S);
  const F=cur&&forecast(S);$('fc').hidden=!cur;$('fc').className=F&&F.net<0?'bad':'';if(cur)$('fc').innerHTML=F?`<div><h3>${F.net<0?'No ritmo atual, vai faltar dinheiro no fim do mês':'Previsão para o fim do mês'}</h3><p class="mut">Deve entrar ${R0(F.in)} e sair ${R0(F.out)}${F.due?`, já contando ${R0(F.due)} de contas fixas a pagar`:''}. A conta usa a média dos últimos ${F.n} dias.</p></div><b class="num">${F.net<0?'Falta ':'Sobra '}${R0(Math.abs(F.net))}</b>`:'<div><h3>Previsão para o fim do mês</h3><p class="mut">Aparece depois de 7 dias de lançamentos.</p></div>';
  const all=Object.keys(shops).filter(i=>!shops[i].archived);$('cmp').hidden=all.length<2;
  $('cmpL').innerHTML=all.map(i=>[i,sum(i,a,b)]).sort((x,y)=>(y[1].in-y[1].out)-(x[1].in-x[1].out)).map(([i,x])=>row(esc(shops[i].name),`Entrou ${R(x.in)}, saiu ${R(x.out)}${x.in?` (${pt(pct(x))})`:''}`,'Sobrou '+R0(x.in-x.out),x.out>x.in?'out':'',x.in||x.out?Math.min(100,pct(x)):0,`data-shop="${esc(i)}"`)).join('');
  const lim=cfg(S).limits,E=(m,f)=>Object.entries(s.cat).filter(([k])=>m[k]).sort((x,y)=>y[1]-x[1]);
  $('mCat').innerHTML=E(CO).map(([k,v])=>row(CO[k],[`${Math.round(v/s.out*100)}% das saídas`,p.cat[k]&&`${R0(p.cat[k])} no mês passado`,lim[k]&&`limite ${R0(lim[k])}`].filter(Boolean).join(' · '),fm(v),'out',v/s.out*100)).join('')||none('Nenhuma saída neste mês.');
  $('mDest').innerHTML=Object.values(s.dest).sort((x,y)=>y.v-x.v).slice(0,8).map(x=>row(esc(x.t||'Sem destino'),CO[x.c]||'',fm(x.v),'out',x.v/s.out*100)).join('')||none('Nenhum destino neste mês.');
  $('mInc').innerHTML=E(CI).map(([k,v])=>row(CI[k],`${Math.round(v/s.in*100)}% das entradas`,fm(v),'in',v/s.in*100)).join('')||none('Nenhuma entrada neste mês.');
  $('mPay').innerHTML=Object.entries(s.pay).sort((x,y)=>y[1]-x[1]).map(([k,v])=>row(esc(PI[k]||'Não informado'),`${Math.round(v/s.in*100)}% das entradas`,fm(v),'in',v/s.in*100)).join('')||none('Nenhuma entrada neste mês.');
  const gm=gav(S);$('thG').textContent=gm?'Gaveta':'Caixa';$('thL').hidden=!gm;
  $('mTab').innerHTML=ds.filter(([d,x])=>x.n||day(S,d).close).reverse().map(([d,x])=>{const k=day(S,d).close,q=k?.diff||0;return[`<button class="link" data-go="${d}">${dShort(d)}</button>`,fm(x.in),fm(x.out),(x.in<x.out?'−':'')+fm(Math.abs(x.in-x.out)),...(gm?[k?(q?`<b class="${Math.abs(q)>cfg(S).tol?'out':''}">${q<0?'faltou':'sobrou'} ${fm(Math.abs(q))}</b>`:k.counted==null?'não contada':'certo'):'<b class="out">sem fechar</b>',k?(k.sent?esc(k.sentTo||'não informado')+' '+fm(k.sent):'ficou na gaveta'):'–']:[k?'fechado':'<b class="out">sem fechar</b>'])]}).map(r=>'<tr>'+r.map((x,i)=>`<td data-l="${['Dia','Entrou','Saiu','Sobrou',gm?'Gaveta':'Caixa','Levado para'][i]}">${x}</td>`).join('')+'</tr>').join('')||'<tr><td colspan="6" data-l="">Nenhum lançamento neste mês.</td></tr>';
  rFind(s)}
function rFind(s=sum(S,month+'-01',mEnd(month))){const nz=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),q=nz($('find').value.trim());if(!q){$('mFind').innerHTML='';return}
  const l=s.list.filter(m=>nz([m.to,m.n,CO[m.c],CI[m.c]].join(' ')).includes(q)).sort((a,b)=>b.d<a.d?-1:1),t=l.reduce((x,m)=>x+(m.k==='in'?m.v:-m.v),0);
  $('mFind').innerHTML=l.length?`<li class="none">${l.length} lançamento${l.length>1?'s':''} no mês, saldo de ${R(t)}${l.length>50?'. Mostrando os 50 mais recentes':''}</li>`+l.slice(0,50).map(m=>mvRow(m,0,1)).join(''):none('Nada encontrado neste mês.')}

for(const ev of['mouseover','focusin'])$('chart').addEventListener(ev,e=>{const b=e.target.closest('[data-go]');if(b&&!b.disabled)mTip(b.dataset.go)});for(const ev of['mouseleave','focusout'])$('chart').addEventListener(ev,()=>mTip());

/* ---------- gráficos de faturamento (entradas, sem reforço de troco) ---------- */
let gSel='',G=null;
const fat=d=>sum(S,d,d).in,mNome=m=>D(m+'-01').toLocaleDateString('pt-BR',{month:'long'}),K=c=>c>=100000?(c/100000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil':Math.round(c/100).toLocaleString('pt-BR'),SEM=['segunda','terça','quarta','quinta','sexta','sábado','domingo'],dow=d=>(D(d).getDay()+6)%7;
const dif=(x,y)=>{const p=Math.round((x/y-1)*100);return p?`${Math.abs(p)}% ${p>0?'acima':'abaixo'}`:'igual'};
function rGraf(){const a=month+'-01',b=mEnd(month),t=today(),cur=month===t.slice(0,7),ref=cur?t:b,pm=addM(month,-1),pe=mEnd(pm),L=[];for(let d=a;d<=b;d=add(d,1))L.push([d,fat(d)]);
  // Hoje fica fora da média enquanto o caixa está aberto, para um dia pela metade não puxar o número para baixo.
  const v=L.filter(x=>x[1]),ch=v.filter(([d])=>d!==t||day(S,d).close),bs=ch.length?ch:v,tot=v.reduce((q,x)=>q+x[1],0),avg=bs.length?bs.reduce((q,x)=>q+x[1],0)/bs.length:0,best=v.reduce((q,x)=>x[1]>(q?.[1]||0)?x:q,null),mx=Math.max(1,best?.[1]||0),same=pm+ref.slice(7),cut=cur&&same<pe?same:pe,pt=sum(S,pm+'-01',cut).in;
  $('gLab').textContent=D(a).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}).replace(/^./,x=>x.toUpperCase());$('gNext').disabled=month>=t.slice(0,7);
  $('gTot').textContent=R(tot);$('gVs').textContent=pt?`${dif(tot,pt)==='igual'?'Praticamente igual a':dif(tot,pt)+' de'} ${mNome(pm)}${cur?' até o mesmo dia':''}, que teve ${R(pt)}.`:`Sem faturamento em ${mNome(pm)} para comparar.`;$('gAvg').textContent=R(Math.round(avg));$('gBest').textContent=best?R(best[1]):'–';$('gBestL').textContent=best?'Melhor dia: '+dShort(best[0]):'Melhor dia';
  if(!L.some(x=>x[0]===gSel&&x[1]))gSel=v.length?v[v.length-1][0]:'';G={avg,t};
  const gm=204/mx;$('gCols').style.setProperty('--n',L.length);$('gCols').innerHTML=L.map(([d,x])=>calB(d,`data-g="${d}" aria-pressed="${d===gSel}" aria-label="${dShort(d)}: ${R(x)}"`,`<div>${barra(x,gm,'bottom')}</div>`)).join('');
  $('gLine').hidden=!avg;$('gLine').style.top=230-avg*gm+'px';rola($('gCols'),month+S);$('gAvgK').hidden=!avg;$('gAvgK').lastElementChild.textContent='Média: '+R0(avg);gRead(gSel);
  const w0=add(ref,-dow(ref)),p0=add(w0,-7),W=SEM.map((n,i)=>[n,add(w0,i),fat(add(w0,i)),add(p0,i),fat(add(p0,i))]),wm=Math.max(1,...W.flatMap(x=>[x[2],x[4]])),n=dow(ref)+1,wa=W.slice(0,n).reduce((q,x)=>q+x[2],0),wb=W.slice(0,n).reduce((q,x)=>q+x[4],0);
  $('wT').textContent=cur?'Esta semana e a passada':'Última semana do mês e a anterior';const rg=d=>`${add(d,0).slice(8)}/${d.slice(5,7)} a ${add(d,6).slice(8)}/${add(d,6).slice(5,7)}`;$('wA').textContent=rg(w0)+' (número em cima)';$('wB').textContent=rg(p0);
  $('wS').textContent=wa||wb?`${cur&&n<7?`Até ${SEM[n-1]}`:'Na semana'}, entraram ${R(wa)}${!wb?'':wa===wb?', o mesmo da semana anterior':`, ${dif(wa,wb)==='igual'?'quase igual à':dif(wa,wb)+' da'} semana anterior`}.`:'Nenhuma venda nestas duas semanas.';
  $('wk').innerHTML=W.map(([nm,d,x,pd,y])=>`<button data-go="${d}" ${d>t?'disabled':''} aria-label="${nm}: ${R(x)} em ${dShort(d)}, ${R(y)} em ${dShort(pd)}" title="${nm}: ${R(x)}, antes ${R(y)}"><div><u><i style="height:${y/wm*86}%"></i></u><u class="n"><i style="height:${x/wm*86}%"></i></u>${x?`<em style="bottom:${Math.max(x,y)/wm*86+1}%">${K(x)}</em>`:''}</div><span>${nm.slice(0,3)}</span></button>`).join('');
  const Q=SEM.map(x=>({n:x,s:0,k:0}));for(let d=pm+'-01';d<=ref;d=add(d,1)){if(d===t&&!day(S,d).close)continue;const x=fat(d);if(x){Q[dow(d)].s+=x;Q[dow(d)].k++}}const q=Q.filter(x=>x.k).sort((x,y)=>y.s/y.k-x.s/x.k),qm=q[0]?q[0].s/q[0].k:1;
  $('wd').innerHTML=q.map(x=>row(x.n[0].toUpperCase()+x.n.slice(1),`${x.k} ${x.k>1?'dias':'dia'} com venda`,R0(x.s/x.k),'',x.s/x.k/qm*100)).join('')||none('Aparece depois do primeiro dia fechado.');
  const ac=(m,e)=>{let s=0;const o=[];for(let d=m+'-01';d<=e;d=add(d,1))o.push(s+=fat(d));return o};G.A=ac(month,ref);G.B=ac(pm,pe);G.pm=pm;$('aA').textContent=mNome(month);$('aB').textContent=mNome(pm);rAcc()}
function gRead(d){const x=d?fat(d):0,o=d&&add(d,-7),y=d?fat(o):0;$('gRead').innerHTML=d?`<div><b>${dShort(d)}: ${R(x)}</b><p class="mut">${d===G.t&&!day(S,d).close?'Dia ainda aberto':G.avg?(dif(x,G.avg)+' da média').replace('igual da','igual à'):''}${y?` · ${x===y?'igual à':R(Math.abs(x-y))+(x>y?' a mais que':' a menos que')} ${dShort(o)}`:''}</p></div><button class="btn" data-go="${d}">Abrir esse dia</button>`:'<p class="mut">Nenhuma venda lançada neste mês.</p>'}
function rAcc(i){const e=$('acc'),W=e.clientWidth;if(!W||!G?.A)return;const{A,B,pm}=G,n=Math.max(A.length,B.length,+mEnd(month).slice(8)),H=260,top=24,bot=26,raw=Math.max(1,...A,...B),st=[1,2,2.5,5,10].map(k=>k*10**Math.floor(Math.log10(raw/3))).find(k=>raw/k<=4)||raw,mx=Math.max(raw,1),x=k=>58+(W-74)*k/(n-1),y=v=>H-bot-(H-top-bot)*v/mx,ln=a=>a.map((v,k)=>(k?'L':'M')+x(k).toFixed(1)+' '+y(v).toFixed(1)).join('');
  let g='';if(raw>1)for(let v=0;v<=raw;v+=st)g+=`<line x1="58" x2="${W-16}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="50" y="${y(v)+5}" text-anchor="end">${K(v)}</text>`;
  for(let k=0;k<n;k+=5)g+=`<text x="${x(k)}" y="${H-5}" text-anchor="middle">${k+1}</text>`;const j=i==null?A.length-1:Math.max(0,Math.min(n-1,i)),av=A[j],bv=B[Math.min(j,B.length-1)];
  e.setAttribute('viewBox',`0 0 ${W} ${H}`);e.innerHTML=g+`<path d="${ln(B)}" fill="none" stroke="var(--g2)" stroke-width="2" stroke-dasharray="6 5"/><path d="${ln(A)}" fill="none" stroke="var(--g1)" stroke-width="3" stroke-linejoin="round"/>${i==null?'':`<line x1="${x(j)}" x2="${x(j)}" y1="${top-8}" y2="${H-bot}" stroke="var(--mut)"/>`}<circle cx="${x(Math.min(j,B.length-1))}" cy="${y(bv)}" r="4.5" fill="var(--g2)" stroke="var(--soft)" stroke-width="2"/>${av==null?'':`<circle cx="${x(j)}" cy="${y(av)}" r="5.5" fill="var(--g1)" stroke="var(--soft)" stroke-width="2"/>`}`;
  const dv=av==null?0:av-bv,tx=av==null?`Em ${mNome(pm)}, até o dia ${j+1}, tinham entrado ${R(bv)}.`:`Até o dia ${j+1} entraram ${R(av)}. ${bv?`Em ${mNome(pm)} eram ${R(bv)} no mesmo dia: ${dv?R(Math.abs(dv))+(dv>0?' a mais agora':' a menos agora'):'o mesmo valor'}.`:`Não há faturamento de ${mNome(pm)} para comparar.`}`;$('aS').textContent=tx;e.setAttribute('aria-label',tx)}
const accI=e=>{const b=$('acc').getBoundingClientRect(),n=Math.max(G.A.length,G.B.length,+mEnd(month).slice(8));return Math.round((e.clientX-b.left-58)/(b.width-74)*(n-1))};
$('acc').addEventListener('pointermove',e=>rAcc(accI(e)));$('acc').addEventListener('pointerdown',e=>rAcc(accI(e)));$('acc').addEventListener('pointerleave',()=>rAcc());
const roA=new ResizeObserver(()=>rAcc());roA.observe($('acc'));
$('gCols').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b||b.disabled||!fat(b.dataset.g))return;gSel=b.dataset.g;for(const x of $('gCols').children)x.setAttribute('aria-pressed',x===b);gRead(gSel)});
$('gCols').addEventListener('mouseover',e=>{const b=e.target.closest('[data-g]');if(b&&!b.disabled)gRead(b.dataset.g)});$('gCols').addEventListener('mouseleave',()=>gRead(gSel));

$('sLim').innerHTML=Object.entries(CO).filter(([k])=>!NEUTRAL[k]).map(([k,v])=>`<label>${v}<input id="lim-${k}" class="money" inputmode="numeric" placeholder="Sem limite" autocomplete="off"></label>`).join('');
function rSet(){$('cMail').textContent=$('pMail').value=user?.email||'';$('pf').closest('section').hidden=demo;const c=cfg(S),x=shops[S];setVal($('sName'),x.name);setVal($('sFloat'),fm(x.float));setVal($('sWarn'),c.warn);setVal($('sRisk'),c.risk);setVal($('sOwner'),c.owner);setVal($('sTol'),fm(c.tol));
  for(const k in CO)if(!NEUTRAL[k])setVal($('lim-'+k),c.limits[k]?fm(c.limits[k]):'');
  $('archL').innerHTML=Object.keys(shops).filter(i=>shops[i].archived).map(i=>`<div><button class="link" data-un="${esc(i)}">Trazer de volta: ${esc(shops[i].name)}</button></div>`).join('')}
const clean=()=>document.querySelectorAll('[data-dirty]').forEach(e=>delete e.dataset.dirty);
function reset(){clean();for(const i of['counted','leave','cNote','nt-m',...NT.map(v=>'nt-'+v)])$(i).value='';$('ntBox').open=false;allAl=false;$('arch').textContent='Arquivar esta barbearia'}
function go(o){if(o.shop){S=o.shop;ls.set('caixa-shop',S)}if(o.date){date=o.date;month=date.slice(0,7)}if(o.month)month=o.month;if(o.tab){tab=o.tab;scrollTo(0,0)}reset();need();render()}

/* ---------- lançamento ---------- */
const pick=n=>document.querySelector(`#mf input[name=${n}]:checked`)?.value;
const chips=(o,n)=>Object.entries(o).map(([k,v])=>`<label><input type="radio" name="${n}" id="${n}-${k}" value="${k}"><span>${v}</span></label>`).join('');
function openDlg(k,m,pre){kind=k;edit=m||null;fxId=(m||pre)?.fx||'';const q=m||pre;const out=k==='out';$('mf').className=out?'o':'';$('mT').textContent=(m?'Editar ':'Nova ')+(out?'saída':'entrada');$('mCatL').textContent=out?'Com o que foi gasto?':'De onde veio?';$('mPayL').textContent=out?'De onde saiu o dinheiro?':'Como foi pago?';
  $('mCats').innerHTML=chips(Object.fromEntries(Object.entries(out?CO:CI).filter(([x])=>gav(S)||!NEUTRAL[x]||x===q?.c)),'cat');$('mPays').innerHTML=chips(out?PO:PI,'pay');$('mVal').value=q?.v?fm(q.v):'';$('mDst').value=q?.to||'';$('mNote').value=q?.n||'';
  if(q||!out)$('cat-'+(q?.c||'corte')).checked=true;const pg=q?q.p:out?'':'dinheiro';if(pg)$('pay-'+pg).checked=true;
  $('dests').innerHTML=[...new Set(sum(S,'0','9').list.map(x=>x.to).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('');
  $('mDestL').hidden=!out;$('mDel').hidden=!m;$('mMore').hidden=!!q;$('mSave').className='btn '+(out?'red':'pri');$('mMsg').dataset.err='';dMsg();if(!$('dlg').open)$('dlg').showModal();$('mVal').focus()}
function dMsg(err){const c=pick('cat'),e=$('mMsg');$('mPayF').hidden=!!NEUTRAL[c];$('mDestT').textContent=HINT[c]||'Para onde ou para quem foi?';let t=err||'',lv=err?'risk':'';
  const v=cents($('mVal').value);if(!err&&kind==='out'&&v&&c){const old=edit?.k==='out'&&!NEUTRAL[edit.c]?edit.v:0,cash=NEUTRAL[c]||pick('pay')==='dinheiro',has=expected(S,date)+(edit?.p==='dinheiro'?edit.v:0),f=cfg(S),lim=f.limits[c];
    if(gav(S)&&cash&&v>has){t=`A gaveta tem só ${R(Math.max(0,has))}. Confira se esta saída foi mesmo em dinheiro.`;lv='risk'}
    else if(!NEUTRAL[c]){const s=sum(S,add(date,-29),date),p=pct({in:s.in,out:s.out-old+v}),mc=(sum(S,date.slice(0,7)+'-01',date).cat[c]||0)-(edit?.c===c?edit.v:0)+v;
      if(lim&&mc>lim){t=`Com esta saída, ${CO[c].toLowerCase()} passa do limite do mês em ${R(mc-lim)}.`;lv='risk'}
      else if(s.in&&p>=f.warn){t=`Com esta saída, ${Math.round(p)}% do que entrou em 30 dias terá saído.`;lv=p>=f.risk?'risk':'warn'}}}
  e.hidden=!t;e.textContent=t;e.className='msg '+lv}
async function saveMove(more){const c=pick('cat')||(kind==='out'?'outroout':'outroin'),v=cents($('mVal').value),p=NEUTRAL[c]?'dinheiro':pick('pay')||'',to=$('mDst').value.trim();
  if(day(S,date).close){dMsg('Este caixa já foi fechado. Reabra o dia para lançar.');return}
  const id=edit?.id||uid(),m={k:kind,v,c,p,to:kind==='out'?to:'',n:$('mNote').value.trim(),at:edit?.at||Date.now(),...(fxId?{fx:fxId}:{})},d=date,sh=S,w=saveDay({moves:{[id]:m}},d,sh);
  if(more){const k=kind;$('mVal').value='';$('mDst').value='';$('mNote').value='';dMsg();$('mVal').focus()}else $('dlg').close();
  const novo=!edit,nm=m.k==='out'?'Saída':'Entrada';
  if(await w)v?toast(`${nm} de ${R(v)} salva.`):toast(`${nm} salva sem valor.`,novo?()=>saveDay({moves:{[id]:null}},d,sh):null);else if(!more&&!$('dlg').open){openDlg(m.k,{...m,id})}}

/* ---------- eventos ---------- */
document.addEventListener('input',e=>{const t=e.target;if(t.classList.contains('money')){const n=cents(t.value);t.value=n||/0/.test(t.value)?fm(Math.min(n,9999999999)):''}
  if(t.closest('#cf,#sf')||t.id==='opening')t.dataset.dirty=1;if(t.id.startsWith('nt-')){const n=NT.reduce((q,v)=>q+v*Math.max(0,Math.floor(+$('nt-'+v).value||0)),0)+cents($('nt-m').value);$('counted').value=n?fm(n):''}if(t.closest('#tf'))tMsg();if(t.closest('#cf'))cMsg();if(t.closest('#mf'))dMsg();if(t.id==='find')rFind()});
$('opening').addEventListener('change',async e=>{const v=cents(e.target.value);delete e.target.dataset.dirty;await saveDay({opening:v});render()});
$('gOn').onchange=async e=>{const on=e.target.checked;if(await save('shops/'+S,{cfg:{gaveta:on}}))toast(on?'Conferência da gaveta ligada.':'Conferência da gaveta desligada.');render()};
$('shopSel').onchange=e=>go({shop:e.target.value});$('tabs').onclick=e=>{const t=e.target.dataset.t;if(t){try{location.hash=t}catch{}go({tab:t})}};
addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(['dia','contas','mes','graficos','ajustes'].includes(t)&&t!==tab)go({tab:t})});
$('dPrev').onclick=()=>go({date:add(date,-1)});$('dNext').onclick=()=>go({date:add(date,1)});$('dNow').onclick=()=>go({date:today()});
$('gPrev').onclick=()=>go({month:addM(month,-1)});$('gNext').onclick=()=>go({month:addM(month,1)});$('mPrev').onclick=()=>go({month:addM(month,-1)});$('mNext').onclick=()=>go({month:addM(month,1)});
$('addIn').onclick=()=>openDlg('in');$('addOut').onclick=()=>openDlg('out');$('dkIn').onclick=()=>openDlg('in');$('dkOut').onclick=()=>openDlg('out');$('addTot').onclick=openTot;$('addFx').onclick=()=>openFx();$('alMore').onclick=()=>{allAl=!allAl;render()};
for(const b of document.querySelectorAll('[data-x]'))b.onclick=()=>b.closest('dialog').close();
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>{$('fech').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});$(gav(S)?'counted':'cGo').focus({preventScroll:true})};
$('mX').onclick=()=>$('dlg').close();$('dlg').onclick=e=>{if(e.target===$('dlg')&&!cents($('mVal').value))$('dlg').close()};
// Tocar de novo numa opção marcada desmarca.
let era=null;$('mf').addEventListener('pointerdown',e=>{const x=e.target.closest('.chips label')?.querySelector('input');era=x?.checked?x:null});$('mf').addEventListener('click',e=>{if(era&&e.target===era){era.checked=false;era=null;dMsg()}});
$('mf').onsubmit=e=>{e.preventDefault();saveMove()};$('mMore').onclick=()=>saveMove(true);
$('mDel').onclick=async()=>{const{id,...m}=edit,d=date,s=S;delete m.d;$('dlg').close();if(await saveDay({moves:{[id]:null}},d,s))toast('Lançamento excluído.',()=>saveDay({moves:{[id]:m}},d,s))};
document.querySelector('main').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.id){const m=sum(S,date,date).list.find(x=>x.id===b.dataset.id);if(day(S,date).close)toast('Caixa fechado. Reabra o dia para corrigir.');else if(m)openDlg(m.k,m)}
  if(b.dataset.go)go({date:b.dataset.go,tab:'dia'});if(b.dataset.shop)go({shop:b.dataset.shop});if(b.dataset.un)save('shops/'+b.dataset.un,{archived:false});
  if(b.id==='reopen'){const k=day(S,date).close,d=date,s=S;if(await saveDay({close:null}))toast('Caixa reaberto.',()=>saveDay({close:k},d,s))}
  if(b.id==='copy'){try{await navigator.clipboard.writeText(resumo());toast('Resumo copiado. É só colar na conversa.')}catch{toast('O navegador não deixou copiar.')}}});
function resumo(){const k=day(S,date).close,s=sum(S,date,date),o=s.list.filter(m=>m.k==='out').sort((a,b)=>b.v-a.v),al=alerts(S,date).filter(a=>!a.go);
  return[`*Fechamento ${shops[S].name}, ${dShort(date)}*`,`Entrou: ${R(s.in)}`,...Object.entries(s.pay).map(([p,v])=>`  ${PI[p]||'Pagamento não informado'}: ${R(v)}`),`Saiu: ${R(s.out)}`,...o.map(m=>`  ${m.to?`${m.to} (${CO[m.c]})`:CO[m.c]}: ${m.v?R(m.v):'sem valor'}`),`*Sobrou: ${R(s.in-s.out)}*`,k.counted==null&&(k.gaveta===false||!gav(S))?'':`Gaveta: ${k.counted==null?'não contada':k.diff?(k.diff<0?'faltaram ':'sobraram ')+R(Math.abs(k.diff)):'bateu certo'}`,k.sent?`${k.sentTo?'Levado para '+k.sentTo:'Retirado da gaveta'}: ${R(k.sent)}`:'',k.note?`Obs.: ${k.note}`:'',...al.map(a=>`${a.lv==='risk'?'RISCO':'Atenção'}: ${a.t}`)].filter(Boolean).join('\n')}
$('cf').onsubmit=async e=>{e.preventDefault();const ex=expected(S,date),g=gav(S),tem=g&&!!$('counted').value,temL=!!$('leave').value,n=tem?cents($('counted').value):null,note=$('cNote').value.trim(),s=sum(S,date,date);
  // Sem contagem, o app considera que a gaveta tem o valor esperado e não registra diferença.
  const base=tem?n:Math.max(0,ex),lv=!g?0:temL?cents($('leave').value):tem?0:base,diff=tem?n-ex:0;
  const by=$('by').value.trim();ls.set('caixa-by',by);const b=$('cGo');b.disabled=true;
  const ok=await saveDay({close:{at:Date.now(),counted:n,expected:ex,diff,leave:lv,sent:g?Math.max(0,base-lv):0,sentTo:g?$('sentTo').value:'',gaveta:g,note,by,opening:opening(S,date),in:s.in,out:s.out}});b.disabled=false;if(ok){reset();render();toast('Caixa fechado.')}};
$('sf').onsubmit=async e=>{e.preventDefault();const nu=(i,d)=>{const v=$(i).value.trim();return v===''||!(+v>=0)?d:+v},w=nu('sWarn',DEF.warn),r=nu('sRisk',DEF.risk);
  const limits={};for(const k in CO)if(!NEUTRAL[k])limits[k]=cents($('lim-'+k).value);
  if(await save('shops/'+S,{name:$('sName').value.trim()||shops[S].name,float:cents($('sFloat').value),cfg:{warn:w,risk:r,owner:nu('sOwner',DEF.owner),tol:$('sTol').value?cents($('sTol').value):DEF.tol,limits}})){clean();render();toast('Ajustes salvos.')}};
async function create(name,float,id=uid()){const qt=Object.keys(shops).length;name=name.trim()||(qt?`Barbearia ${qt+1}`:'Minha barbearia');if(await save('shops/'+id,{name,float,created:Date.now()})){tab='dia';date=today();S=id;ls.set('caixa-shop',id);if(!demo&&!shops[id])shops[id]={name,float,created:Date.now()};go({shop:id});toast('Barbearia criada.');return true}}
$('startF').onsubmit=async e=>{e.preventDefault();if(await create($('newShop').value,cents($('newFloat').value)))e.target.reset()};
$('addShop').onsubmit=async e=>{e.preventDefault();if(await create($('nName').value,shops[S].float||0))e.target.reset()};
$('arch').onclick=async e=>{const b=e.target;if(!/Confirmar/.test(b.textContent)){b.textContent='Confirmar: arquivar '+shops[S].name;return}const s=S;if(await save('shops/'+s,{archived:true})){tab='dia';reset();render();toast('Barbearia arquivada.',()=>save('shops/'+s,{archived:false}))}};
$('csv').onclick=async()=>{const q=x=>{x=String(x??'');if(/^[=+\-@\t]/.test(x))x="'"+x;return'"'+x.replace(/"/g,'""')+'"'},s=sum(S,month+'-01',mEnd(month));
  const L=[['Data','Movimento','Tipo','Para onde foi','Pagamento','Valor','Observação','Conta no resultado'].map(q).join(';'),...s.list.sort((a,b)=>a.d<b.d?-1:1).map(m=>[q(m.d.split('-').reverse().join('/')),q(m.k==='in'?'Entrada':'Saída'),q(CI[m.c]||CO[m.c]),q(m.to),q((m.k==='in'?PI:PO)[m.p]),m.v?(m.v/100).toFixed(2).replace('.',','):'',q(m.n),q(NEUTRAL[m.c]?'Não':'Sim')].join(';'))];
  try{await dl.save({filename:`caixa-${month}.csv`,data:'\ufeff'+L.join('\r\n')})}catch{toast('O arquivo não foi baixado.')}};

$('tf').onsubmit=async e=>{e.preventDefault();const v=tMsg();if(!v){$('dTot').close();toast('Nenhum total preenchido.');return}const mv={},at=Date.now();Object.keys(PI).forEach((p,i)=>{const x=cents($('t-'+p).value);if(x)mv[uid()+i]={k:'in',v:x,c:$('t-cat').value,p,to:'',n:'Total do dia',at:at+i}});
  if(await saveDay({moves:mv})){$('dTot').close();toast(`${R(v)} em entradas lançados.`)}};
$('xf').onsubmit=async e=>{e.preventDefault();const name=$('x-name').value.trim(),v=cents($('x-v').value),dd=Math.floor(+$('x-day').value||0);
  if(await saveFx(fxEd||uid(),{name,v,day:dd>0?Math.min(31,dd):null,c:$('x-c').value,to:$('x-to').value.trim()||name})){$('dFx').close();toast('Conta fixa salva.')}};
$('xDel').onclick=async()=>{const id=fxEd,f=shops[S].fixed[id],s=S;if(await saveFx(id,null)){$('dFx').close();toast('Conta fixa excluída.',()=>save('shops/'+s,{fixed:{[id]:f}}))}};
document.querySelector('main').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const m=today().slice(0,7);if(b.dataset.tab)go({tab:b.dataset.tab});if(b.dataset.fx)openFx(b.dataset.fx);
  if(b.dataset.ok){const id=b.dataset.ok;saveFx(id,{ok:{[m]:!shops[S].fixed[id].ok?.[m]}})}
  if(b.dataset.pay){const f=shops[S].fixed[b.dataset.pay];if(day(S,today()).close){toast('O caixa de hoje já foi fechado. Reabra o dia para pagar por aqui.');return}date=today();month=date.slice(0,7);openDlg('out',null,{v:f.v,c:f.c,to:f.to,fx:b.dataset.pay})}});

/* ---------- exemplo (só na memória) ---------- */
function makeDemo(){let x=7;const rnd=()=>(x=x*16807%2147483647)/2147483647,rr=(a,b)=>Math.round((a+rnd()*(b-a))/500)*500,t=today(),sh={},dy={};
  [['a','Barbearia Navalha',1,.8],['b','Barbearia do Centro',.82,1.35]].forEach(([id,name,f,g],z)=>{sh[id]={name,float:15000,created:z,cfg:{limits:{material:180000}},fixed:{f1:{name:'Aluguel do ponto',v:280000,day:5,c:'aluguel',to:'Imobiliária Central'},f2:{name:'Salário da recepção',v:160000,day:5,c:'salario',to:'Carla (recepção)'},f3:{name:'Energia',v:62000,day:10,c:'contas',to:'Companhia de energia'},f4:{name:'Simples Nacional',v:38000,day:20,c:'imposto',to:'Simples Nacional'},f5:{name:'Internet',v:12990,day:29,c:'contas',to:'Provedor de internet'}}};dy[id]={};let open=15000,wk=0,n=0;
    for(let i=70;i>=0;i--){const d=add(t,-i),w=D(d).getDay(),dd=+d.slice(8);if(w===0&&i)continue;const mv={},A=(k,v,c,p,to='',nn='')=>mv['m'+n++]={k,v:Math.round(v),c,p,to,n:nn,at:n},b=(w>4?1.5:1)*f;
      const vs=[A('in',rr(20000,34000)*b,'corte','dinheiro'),A('in',rr(34000,52000)*b,'corte','pix'),A('in',rr(12000,22000)*b,'corte','debito'),A('in',rr(14000,26000)*b,'corte','credito'),A('in',rr(4000,12000)*b,'produto','pix')];wk+=vs.reduce((q,m)=>q+m.v,0);
      if(w===6||!i){['Rafael','Bruno','Diego'].forEach((nm,j)=>A('out',wk*[.17,.14,.11][j],'comissao','pix',nm));wk=0}
      if(w===2)A('out',rr(28000,46000)*(i<28?1.4:1),'material','pix','Distribuidora Barber');if(w===4)A('out',rr(60000,80000)*g,'dono','pix','Marcos');if(w===1||w===3)A('out',rr(3000,6000),'limpeza','dinheiro','Mercado da esquina');
      if(dd===5){A('out',280000,'aluguel','boleto','Imobiliária Central');A('out',160000,'salario','pix','Carla (recepção)')}if(dd===10)A('out',62000,'contas','boleto','Companhia de energia');if(dd===20)A('out',38000,'imposto','boleto','Simples Nacional');
      if(!i)A('out',4500,'limpeza','dinheiro','Padaria do Zé','Lanche da equipe');
      const o={date:d,moves:mv};if(i){const l=Object.values(mv).filter(m=>m.p==='dinheiro'),ex=open+l.reduce((q,m)=>q+(m.k==='in'?m.v:-m.v),0),df=i===3||i===6?-2500:0,c=ex+df;o.close={at:D(d).getTime()+8*36e5,counted:c,expected:ex,diff:df,leave:15000,sent:c-15000,sentTo:'Banco',note:df?'Troco errado':'',by:'Carla',opening:open};open=15000}dy[id][d]=o}});return[sh,dy]}
$('demoOn').onclick=()=>{real.shops=shops;real.days=days;demo=true;[shops,days]=makeDemo();S='a';tab='dia';date=today();month=date.slice(0,7);reset();render();scrollTo(0,0)};
$('demoOff').onclick=()=>{demo=false;shops=real.shops;days=real.days;real.shops={};real.days={};S='';tab='dia';reset();need();render();scrollTo(0,0)};

/* ---------- dados ---------- */
const DB=()=>demo?real:{shops,days};
function need(){if(!db||demo)return;const m=[month,today().slice(0,7),date.slice(0,7)].sort()[0],f=addM(m,-1)+'-01';if(!from||f<from){from=f;for(const k in subs)subs[k]();subs={}}
  for(const id in shops)if(!subs[id])subs[id]=db.collection(`shops/${id}/days`).where('date','>=',from).onSnapshot(q=>{const o={};q.docs.forEach(x=>o[x.id]=x.data());DB().days[id]=o;if(!demo)render()},()=>toast('A conexão com os dados caiu. Recarregue a página.'))}
const T=location.hash.slice(1);if(['contas','mes','graficos','ajustes'].includes(T))tab=T;
function limpar(){for(const k in subs)subs[k]();for(const k in queue)delete queue[k];subs={};from='';shops={};days={};real.shops={};real.days={};db=null;loaded=false;S='';tab='dia';date=today();month=date.slice(0,7);document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('find').value='';reset()}
function falhou(e){const falta=/PGRST205|42P01/.test(e?.code||'');$('startT').textContent=falta?'Falta criar o banco':'Os dados não abriram';$('startP').textContent=falta?'Rode o arquivo supabase/schema.sql no SQL Editor do Supabase e recarregue a página.':'Confira a internet e recarregue a página.';toast('Não consegui buscar os dados.')}
const entrou=(d,u)=>{demo=false;limpar();db=d;user=u;sess='dentro';render();const timer=setTimeout(()=>{if(!loaded)falhou()},10000);let primeira=true;
  db.collection('shops').onSnapshot(q=>{if(db!==d)return;const o={};q.docs.forEach(x=>o[x.id]=x.data());DB().shops=o;clearTimeout(timer);loaded=true;if(demo)return;shops=o;need();
    const nome=u.user_metadata?.barbearia;if(primeira&&!q.size&&typeof nome==='string'&&nome.trim()){primeira=false;create(nome.slice(0,50),0,u.id).then(ok=>{if(!ok)render()});return}primeira=false;render()},e=>{clearTimeout(timer);if(db===d)falhou(e)})};
const saiu=m=>{demo=false;limpar();user=null;sess='fora';modo='entrar';try{localStorage.removeItem('caixa-by');localStorage.removeItem('caixa-shop')}catch{}clean();$('aSenha').value='';$('by').value='';render();aviso(m==='sem-config'?'O site ainda não está ligado ao Supabase. Falta preencher o config.js.':m==='expirou'?'Este link expirou. Peça outro em Esqueci a senha.':'',m?'risk':'')};
const novaSenha=()=>{sess='nova';modo='nova';S='';$('aSenha').value='';render();aviso('')};
$('aTroca').onclick=()=>setModo(modo==='entrar'?'criar':'entrar');$('aEsq').onclick=()=>setModo('esqueci');$('aVer').onchange=e=>$('aSenha').type=e.target.checked?'text':'password';
$('af').onsubmit=async e=>{e.preventDefault();const b=$('aGo'),mail=$('aMail').value.trim(),senha=$('aSenha').value,nome=$('aNome').value.trim();
  const er=modo!=='nova'&&!/^\S+@\S+\.\S+$/.test(mail)?['Confira o e-mail digitado.','aMail']:modo!=='esqueci'&&!senha?['Informe a senha.','aSenha']:(modo==='criar'||modo==='nova')&&senha.length<8?['A senha precisa ter pelo menos 8 caracteres.','aSenha']:null;
  if(er){aviso(er[0],'risk');$(er[1]).focus();return}if(!Conta.ligado){aviso('O site ainda não está ligado ao Supabase.','risk');return}
  b.disabled=true;aviso('');try{if(modo==='entrar')await Conta.entrar(mail,senha);
    else if(modo==='criar'){if(!await Conta.criar(mail,senha,nome||'Minha barbearia')){setModo('entrar');aviso('Conta criada. Abra o e-mail que enviamos e toque no link para confirmar.')}}
    else if(modo==='esqueci'){await Conta.esqueci(mail);aviso('Se este e-mail tiver conta, o link chega em alguns minutos.')}
    else{await Conta.trocarSenha(senha);sess='dentro';render();toast('Senha nova salva.')}$('aSenha').value=''}catch(x){aviso(Conta.erro(x),'risk')}finally{b.disabled=false}};
$('sair').onclick=()=>Conta.sair();
$('pf').onsubmit=async e=>{e.preventDefault();const v=$('pNova').value;if(v.length<8){toast('A senha precisa ter pelo menos 8 caracteres.');return}try{await Conta.trocarSenha(v);$('pNova').value='';toast('Senha trocada.')}catch(x){toast(Conta.erro(x))}};
dl={save:async({filename,data})=>{const u=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}};
render();Conta.iniciar({entrou,saiu,novaSenha});
}
