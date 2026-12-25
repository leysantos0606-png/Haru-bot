// Depois da Meia-Noite v2.2 — roleta personalizável + chat com fotos e áudios + chamada.
// Sala privada para 2 pessoas, sincronizada via PeerJS/WebRTC.
"use strict";
const PREFIXO = "dmn-meianoite-";
const MAX_FATIAS = 24;
const MAX_ATIVAS = 12;

function novaFatia(id, texto, ativa, ordem, actor, agora) {
  return { id, texto: texto || "", ativa: ativa !== false, apagada: false,
    ordem: ordem || 0, actor: actor || 0, criadoEm: agora || Date.now(),
    updatedAt: agora || Date.now(), revItem: 1 };
}
function estadoInicial(code, nomeHost, comFatias) {
  const agora = Date.now();
  return {
    v: 3, code, seq: 1, rev: [0, 0], updatedAt: agora, actor: 0,
    nomes: [nomeHost || "Jogador 1", ""],
    fatias: comFatias ? [0,1,2,3,4,5].map(i =>
      novaFatia("slot-" + code + "-" + i, "", true, i, 0, agora)) : [],
    chat: [], angulo: 0, giro: null, resultado: null,
    jogos: jogosIniciais()
  };
}
function fatiasVisiveis(state) {
  return (state.fatias || []).filter(f => f && !f.apagada)
    .sort((a,b) => (a.ordem-b.ordem) || (a.criadoEm-b.criadoEm) || String(a.id).localeCompare(String(b.id)));
}
function fatiasAtivas(state) {
  return fatiasVisiveis(state).filter(f => f.ativa && String(f.texto || "").trim());
}
function revDe(state) {
  return Array.isArray(state.rev) ? [state.rev[0]||0, state.rev[1]||0] : [state.seq||0,0];
}
function pontuacaoEstado(state) {
  if (!state) return -1;
  const r = revDe(state);
  return Math.max(state.seq||0, r[0]+r[1]);
}
function compararEstados(a,b) {
  if (!a) return -1; if (!b) return 1;
  const p = pontuacaoEstado(a)-pontuacaoEstado(b); if (p) return p>0?1:-1;
  const t = (a.updatedAt||0)-(b.updatedAt||0); if (t) return t>0?1:-1;
  return (a.actor||0)===(b.actor||0)?0:((a.actor||0)>(b.actor||0)?1:-1);
}
function revDomina(a,b) {
  const ra=revDe(a), rb=revDe(b);
  return ra[0]>=rb[0] && ra[1]>=rb[1] && (ra[0]>rb[0] || ra[1]>rb[1]);
}
function itemMaisNovo(a,b) {
  if (!a) return b; if (!b) return a;
  if ((a.updatedAt||0)!==(b.updatedAt||0)) return (a.updatedAt||0)>(b.updatedAt||0)?a:b;
  if ((a.revItem||0)!==(b.revItem||0)) return (a.revItem||0)>(b.revItem||0)?a:b;
  return (a.actor||0)>=(b.actor||0)?a:b;
}
function fotoValida(foto) {
  return typeof foto==="string" &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto);
}
// Áudio de voz: MP4/AAC primeiro (iPhone grava e Android toca), depois
// WebM/Opus (Android). Teto de tamanho pra caber na fila e no aparelho.
const MAX_AUDIO_CHARS = 950000; // ~700 KB de bytes ≈ 2 min a 48 kbps
const MAX_AUDIO_SEG = 120;
function audioValido(audio) {
  return typeof audio==="string" && audio.length<=MAX_AUDIO_CHARS &&
    /^data:audio\/(mp4|mpeg|aac|x-m4a|webm|ogg|wav);base64,[A-Za-z0-9+/=]+$/.test(audio);
}
function mimeAudioPreferido(suporta) {
  const candidatos=["audio/mp4;codecs=mp4a.40.2","audio/mp4","audio/aac",
    "audio/webm;codecs=opus","audio/webm","audio/ogg;codecs=opus","audio/ogg"];
  for (const m of candidatos) { try { if (suporta(m)) return m; } catch(e){} }
  return "";
}
function formatarTempoAudio(seg) {
  seg=Math.max(0,Math.round(seg||0));
  return Math.floor(seg/60)+":"+String(seg%60).padStart(2,"0");
}
function combinarMsg(atual,msg) {
  if (!atual) return msg;
  const comFoto=fotoValida(msg.foto)?msg:(fotoValida(atual.foto)?atual:msg);
  const comAudio=audioValido(msg.audio)?msg:(audioValido(atual.audio)?atual:msg);
  const entregue=atual.status==="entregue"||msg.status==="entregue";
  return Object.assign({},atual,msg,comFoto,comAudio,{
    foto:fotoValida(comFoto.foto)?comFoto.foto:null,
    temFoto:!!(atual.temFoto||msg.temFoto||fotoValida(atual.foto)||fotoValida(msg.foto)),
    audio:audioValido(comAudio.audio)?comAudio.audio:null,
    temAudio:!!(atual.temAudio||msg.temAudio||audioValido(atual.audio)||audioValido(msg.audio)),
    duracaoAudio:comAudio.duracaoAudio||atual.duracaoAudio||msg.duracaoAudio||0,
    status:entregue?"entregue":(msg.status||atual.status)
  });
}
function mesclarChat(a,b) {
  const m={};
  (a||[]).concat(b||[]).forEach(msg=>{
    const k=msg.id||(msg.ts+"|"+msg.de+"|"+msg.texto);
    m[k]=combinarMsg(m[k],msg);
  });
  return Object.values(m).sort((x,y)=>x.ts-y.ts).slice(-100);
}
// O estado sincronizado não carrega os bytes das fotos/áudios (senão cada
// giro/mensagem retransmitiria todos): a mídia viaja uma vez na fila do
// chat, com confirmação e reenvio; no estado vai só a marca temFoto/temAudio.
function estadoParaEnviar(state) {
  if (!state) return state;
  return Object.assign({},state,{chat:(state.chat||[]).map(m=>
    (m.foto||m.audio)?Object.assign({},m,{
      foto:null,temFoto:!!(m.temFoto||m.foto),
      audio:null,temAudio:!!(m.temAudio||m.audio)}):m)});
}
function dimensionarFoto(w,h,maxLado) {
  maxLado=maxLado||1440;
  if (!w||!h||Math.max(w,h)<=maxLado) return {w:w||0,h:h||0};
  const escala=maxLado/Math.max(w,h);
  return {w:Math.max(1,Math.round(w*escala)),h:Math.max(1,Math.round(h*escala))};
}
// Bitrate de vídeo adaptativo (bps): sobe com folga, corta com perda/atraso.
function proximoBitrate(atual,perda,rtt,disponivel) {
  atual=atual||1200000; perda=perda||0; rtt=rtt||0;
  let alvo=atual;
  if (perda>0.08||rtt>0.6) alvo=atual*0.55;
  else if (perda>0.03||rtt>0.35) alvo=atual*0.8;
  else if (perda<0.01&&rtt<0.25) alvo=atual*1.25;
  if (disponivel&&disponivel>0) alvo=Math.min(alvo,disponivel*0.9);
  return Math.round(Math.max(250000,Math.min(2500000,alvo)));
}
function pendentesChat(chat,me) {
  return (chat||[]).filter(m=>m.de===me && m.status!=="entregue");
}
function mesclarEstados(local, remoto) {
  const novo = compararEstados(remoto,local)>0 ? remoto : local;
  const velho = novo===remoto ? local : remoto;
  const rl=revDe(local), rr=revDe(remoto);
  const m=Object.assign({},velho,novo);
  m.rev=[Math.max(rl[0],rr[0]),Math.max(rl[1],rr[1])];
  m.seq=Math.max(local.seq||0,remoto.seq||0);
  m.updatedAt=Math.max(local.updatedAt||0,remoto.updatedAt||0);
  m.nomes=[0,1].map(i=>novo.nomes[i]||velho.nomes[i]||"");
  const porId={};
  (local.fatias||[]).concat(remoto.fatias||[]).forEach(f=>{
    porId[f.id]=itemMaisNovo(porId[f.id],f);
  });
  m.fatias=Object.values(porId);
  m.chat=mesclarChat(local.chat,remoto.chat);
  m.jogos=mesclarJogos(local.jogos,remoto.jogos);
  const giroNovo=(remoto.giro&&remoto.giro.inicio||0)>(local.giro&&local.giro.inicio||0)?remoto:local;
  m.giro=giroNovo.giro; m.angulo=giroNovo.angulo||0; m.resultado=giroNovo.resultado;
  return m;
}
function aplicarEstado(local, remoto) {
  if (!local || !remoto || remoto.v!==3 || remoto.code!==local.code) return local;
  if (revDomina(remoto,local)) return remoto;
  if (revDomina(local,remoto)) return local;
  if (JSON.stringify(revDe(local))===JSON.stringify(revDe(remoto)))
    return compararEstados(remoto,local)>0?remoto:local;
  return mesclarEstados(local,remoto);
}
function idLugarSala(code,lugar){ return PREFIXO+code+"-"+lugar; }
function atrasoReconexao(t){ return Math.min(10000,750*Math.pow(2,Math.min(4,Math.max(0,t||0)))); }
function normalizarCodigo(txt){ return String(txt||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
function codigoValido(txt){ return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(normalizarCodigo(txt)); }
function gerarCodigo(rnd){
  rnd=rnd||Math.random;
  const letras="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c="";
  for(let i=0;i<6;i++) c+=letras[Math.floor(rnd()*letras.length)];
  return c;
}
function sessaoValida(sessao,agora){
  if(!sessao||!codigoValido(sessao.code)||(sessao.me!==0&&sessao.me!==1)) return false;
  if(!sessao.state||sessao.state.v!==3||sessao.state.code!==sessao.code||!sessao.nome) return false;
  const idade=(agora||Date.now())-(sessao.updatedAt||0);
  return idade>=-300000 && idade<=24*60*60*1000;
}
function calcularGiro(state,me,agora,rnd){
  const fatias=fatiasAtivas(state);
  if(fatias.length<2||fatias.length>MAX_ATIVAS) return null;
  rnd=rnd||Math.random; agora=agora||Date.now();
  const idx=Math.floor(rnd()*fatias.length), passo=360/fatias.length;
  const atual=state.angulo||0;
  const alvo=atual+360*5+((360-(idx*passo+passo/2))-(atual%360)+360)%360;
  const duracao=4200;
  return { id:agora+"-"+me+"-"+Math.random().toString(36).slice(2,8),
    fatias:fatias.map(f=>({id:f.id,texto:f.texto})), idx, de:atual, para:alvo,
    inicio:agora, duracao, ate:agora+duracao, por:me, finalizado:false,
    resultado:{ fatiaId:fatias[idx].id, texto:fatias[idx].texto, por:me, ts:agora+duracao } };
}
function finalizarGiro(state,agora){
  const g=state&&state.giro;
  if(!g||g.finalizado||!g.resultado||(agora||Date.now())<g.ate) return false;
  g.finalizado=true; state.resultado=g.resultado; return true;
}
function textoConvite(code,url){
  let txt="Entra na minha sala do Depois da Meia-Noite 🌙\nCódigo da sala: "+code+
    "\nAbre o aplicativo, toca em Entrar na sala e digita esse código.";
  if(url) txt+="\n"+url;
  return txt;
}

// ---------- jogos sincronizados: pedra-papel-tesoura + jogo da velha ----------
// Placar derivado do histórico (união por rodada/partida no merge), então
// os dois celulares convergem sem contar ponto duas vezes.
function jogosIniciais() {
  return {
    ppt:{rodada:1,escolhas:[null,null],historico:[],updatedAt:0},
    velha:{partida:1,tabuleiro:[null,null,null,null,null,null,null,null,null],
      historico:[],updatedAt:0}
  };
}
function garantirJogos(state) {
  if (!state.jogos) state.jogos=jogosIniciais();
  if (!state.jogos.ppt) state.jogos.ppt=jogosIniciais().ppt;
  if (!state.jogos.velha) state.jogos.velha=jogosIniciais().velha;
  return state.jogos;
}
const PPT_GANHA_DE={pedra:"tesoura",papel:"pedra",tesoura:"papel"};
function vencedorPPT(a,b) {
  if (!PPT_GANHA_DE[a]||!PPT_GANHA_DE[b]) return null;
  if (a===b) return -1;
  return PPT_GANHA_DE[a]===b?0:1;
}
function placarDeHistorico(historico) {
  const p=[0,0];
  (historico||[]).forEach(h=>{if(h.vencedor===0||h.vencedor===1)p[h.vencedor]++;});
  return p;
}
function fecharRodadaPPT(ppt) {
  if (ppt.escolhas[0]&&ppt.escolhas[1]&&
      !ppt.historico.some(h=>h.rodada===ppt.rodada)) {
    ppt.historico.push({rodada:ppt.rodada,escolhas:ppt.escolhas.slice(),
      vencedor:vencedorPPT(ppt.escolhas[0],ppt.escolhas[1])});
    ppt.historico.sort((a,b)=>a.rodada-b.rodada);
    ppt.rodada++; ppt.escolhas=[null,null];
    return true;
  }
  return false;
}
function mesclarPPT(a,b) {
  a=a||jogosIniciais().ppt; b=b||jogosIniciais().ppt;
  const porRodada={};
  (a.historico||[]).concat(b.historico||[]).forEach(h=>{
    if (!porRodada[h.rodada]||
        JSON.stringify(h)<JSON.stringify(porRodada[h.rodada])) porRodada[h.rodada]=h;
  });
  const historico=Object.values(porRodada).sort((x,y)=>x.rodada-y.rodada);
  const rodada=Math.max(a.rodada||1,b.rodada||1,
    historico.length?historico[historico.length-1].rodada+1:1);
  const novo=(b.updatedAt||0)>(a.updatedAt||0)?b:a;
  const escolhas=[0,1].map(i=>{
    const va=(a.rodada===rodada)?a.escolhas[i]:null;
    const vb=(b.rodada===rodada)?b.escolhas[i]:null;
    if (va&&vb&&va!==vb) return novo.escolhas[i];
    return va||vb||null;
  });
  const ppt={rodada,escolhas,historico,
    updatedAt:Math.max(a.updatedAt||0,b.updatedAt||0)};
  fecharRodadaPPT(ppt);
  return ppt;
}
const VELHA_LINHAS=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function vencedorVelha(tabuleiro) {
  for (const linha of VELHA_LINHAS) {
    const v=tabuleiro[linha[0]];
    if (v!==null&&v!==undefined&&v===tabuleiro[linha[1]]&&v===tabuleiro[linha[2]])
      return {vencedor:v,linha:linha.slice()};
  }
  if (tabuleiro.every(c=>c!==null&&c!==undefined))
    return {vencedor:-1,linha:[]};
  return null;
}
function vezVelha(velha) {
  const starter=(velha.partida-1)%2;
  const cont=[0,0];
  velha.tabuleiro.forEach(c=>{if(c===0||c===1)cont[c]++;});
  return cont[starter]<=cont[1-starter]?starter:1-starter;
}
function fecharPartidaVelha(velha) {
  const fim=vencedorVelha(velha.tabuleiro);
  if (fim&&!velha.historico.some(h=>h.partida===velha.partida)) {
    velha.historico.push({partida:velha.partida,vencedor:fim.vencedor});
    velha.historico.sort((a,b)=>a.partida-b.partida);
    return true;
  }
  return false;
}
function mesclarVelha(a,b) {
  a=a||jogosIniciais().velha; b=b||jogosIniciais().velha;
  const porPartida={};
  (a.historico||[]).concat(b.historico||[]).forEach(h=>{
    if (!porPartida[h.partida]||
        JSON.stringify(h)<JSON.stringify(porPartida[h.partida])) porPartida[h.partida]=h;
  });
  const historico=Object.values(porPartida).sort((x,y)=>x.partida-y.partida);
  const partida=Math.max(a.partida||1,b.partida||1);
  const novo=(b.updatedAt||0)>(a.updatedAt||0)?b:a;
  const tabuleiro=[0,1,2,3,4,5,6,7,8].map(i=>{
    const va=(a.partida===partida)?a.tabuleiro[i]:null;
    const vb=(b.partida===partida)?b.tabuleiro[i]:null;
    if (va!==null&&va!==undefined&&vb!==null&&vb!==undefined&&va!==vb)
      return novo.tabuleiro[i];
    return (va!==null&&va!==undefined)?va:((vb!==null&&vb!==undefined)?vb:null);
  });
  const velha={partida,tabuleiro,historico,
    updatedAt:Math.max(a.updatedAt||0,b.updatedAt||0)};
  fecharPartidaVelha(velha);
  return velha;
}
function mesclarJogos(a,b) {
  a=a||jogosIniciais(); b=b||jogosIniciais();
  return {ppt:mesclarPPT(a.ppt,b.ppt),velha:mesclarVelha(a.velha,b.velha)};
}

if (typeof module!=="undefined" && typeof document==="undefined") {
  module.exports={MAX_FATIAS,MAX_ATIVAS,novaFatia,estadoInicial,fatiasVisiveis,fatiasAtivas,
    aplicarEstado,mesclarEstados,compararEstados,revDomina,idLugarSala,atrasoReconexao,
    normalizarCodigo,codigoValido,gerarCodigo,sessaoValida,calcularGiro,finalizarGiro,
    mesclarChat,pendentesChat,textoConvite,fotoValida,estadoParaEnviar,
    dimensionarFoto,proximoBitrate,audioValido,mimeAudioPreferido,
    formatarTempoAudio,MAX_AUDIO_SEG,jogosIniciais,garantirJogos,
    vencedorPPT,placarDeHistorico,fecharRodadaPPT,mesclarPPT,
    vencedorVelha,vezVelha,fecharPartidaVelha,mesclarVelha,mesclarJogos};
}

if (typeof document!=="undefined") {
const $=id=>document.getElementById(id);
function tocarVideo(el){try{const pr=el.play();if(pr&&pr.catch)pr.catch(()=>{});}catch(e){}}
let me=0, meuNome=localStorage.getItem("dmn-nome")||"", state=null;
let peer=null, conn=null, ultimoPing=0, tentativa=0, timerConexao=null;
let salaAtiva=false, parConhecido=false, geracaoConexao=0, timerReconectar=null;
let timerPendente=null, entradaNova=false, entradaInicio=0, lugarAlternativoTentado=false;
let wakeLockWeb=null, lugarJaAbriu=false, chatVisto=0, assinaturaEditor="";
let chamada=null, chamadaPendente=null, streamLocal=null, timerChamada=null;
let timerDuracaoChamada=null, inicioChamada=0, estadoVisualChamada="idle";
let chamadaEuLiguei=false, chamadaComCamera=false, timerQualidade=null;
let bitrateVideo=1500000, ultimaChamadaCaiuEm=0, tentativasReligar=0;
let timerReligar=null, statsAnterior=null;
const timersEdicao={};

if("serviceWorker" in navigator && location.protocol.startsWith("http"))
  navigator.serviceWorker.register("sw.js").catch(()=>{});
const ehIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
$("dicaInstalar").textContent=standalone?"":
  ehIOS?"No iPhone: toque em Compartilhar → Adicionar à Tela de Início pra instalar.":
  /android/i.test(navigator.userAgent)?"No Android: use o APK ou o menu do Chrome → Instalar aplicativo.":"";
$("nome").value=meuNome;
const salaUrl=new URLSearchParams(location.search).get("sala");
if(salaUrl) $("codigoEntrar").value=normalizarCodigo(salaUrl);

function esc(t){return String(t).replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function som(freq,dur){
  try{
    const ctx=som.ctx||(som.ctx=new (window.AudioContext||window.webkitAudioContext)());
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.frequency.value=freq;o.connect(g);g.connect(ctx.destination);
    g.gain.setValueAtTime(.1,ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+(dur||.25));
    o.start();o.stop(ctx.currentTime+(dur||.25));
  }catch(e){}
}
function mostrar(tela){
  ["tela18","telaSala","telaJogo"].forEach(t=>$(t).classList.toggle("escondido",t!==tela));
}
$("btn18").onclick=()=>{
  meuNome=$("nome").value.trim()||"Jogador";
  localStorage.setItem("dmn-nome",meuNome);
  mostrar("telaSala");
};
function presenca(txt,on){
  $("presenca").textContent=txt;
  $("presenca").classList.toggle("on",!!on);
}
function statusSala(txt){$("statusSala").textContent=txt||"";}
function travarBotoesSala(travar,rotulo){
  $("btnEntrar").disabled=!!travar; $("btnCriar").disabled=!!travar;
  $("btnEntrar").textContent=travar?(rotulo||"Conectando…"):"Entrar na sala";
}
function limparTimerConexao(){if(timerConexao){clearTimeout(timerConexao);timerConexao=null;}}
function manterSalaAndroid(ligar){
  try{
    if(window.AndroidKeepAlive){
      if(ligar)window.AndroidKeepAlive.startRoom(state?state.code:"");
      else window.AndroidKeepAlive.stopRoom();
    }
  }catch(e){}
}
async function manterTelaAcordada(){
  try{
    if(salaAtiva&&document.visibilityState==="visible"&&navigator.wakeLock&&!wakeLockWeb){
      wakeLockWeb=await navigator.wakeLock.request("screen");
      wakeLockWeb.addEventListener("release",()=>{wakeLockWeb=null;});
    }
  }catch(e){wakeLockWeb=null;}
}
function liberarTelaAcordada(){try{if(wakeLockWeb)wakeLockWeb.release();}catch(e){}wakeLockWeb=null;}
function estadoParaSalvar(manterMidias){
  // localStorage tem cota pequena: guarda os bytes só das mídias recentes
  // (fotos e áudios); as antigas ficam com a marca e podem ser pedidas
  // de novo ao par.
  let restantes=manterMidias;
  const chat=(state.chat||[]).slice().reverse().map(m=>{
    if((m.foto||m.audio)&&restantes>0){restantes--;return m;}
    return (m.foto||m.audio)?Object.assign({},m,{
      foto:null,temFoto:!!(m.temFoto||m.foto),
      audio:null,temAudio:!!(m.temAudio||m.audio)}):m;
  }).reverse();
  return Object.assign({},state,{chat});
}
function salvar(){
  if(!state)return;
  for(const manter of [15,6,0]){
    try{
      const copia=estadoParaSalvar(manter);
      localStorage.setItem("dmn-state-"+state.code,JSON.stringify(copia));
      if(salaAtiva)localStorage.setItem("dmn-session",JSON.stringify({
        code:state.code,me,nome:meuNome,state:copia,updatedAt:Date.now()}));
      return;
    }catch(e){/* cota cheia: tenta guardando menos fotos */}
  }
}
function restaurar(code){
  try{
    const s=JSON.parse(localStorage.getItem("dmn-state-"+code));
    return s&&s.v===3&&s.code===code?s:null;
  }catch(e){return null;}
}
function lerSessao(){
  try{
    const s=JSON.parse(localStorage.getItem("dmn-session"));
    return sessaoValida(s,Date.now())?s:null;
  }catch(e){return null;}
}
function enviar(msg){try{if(conn&&conn.open){conn.send(msg);return true;}}catch(e){}return false;}
function enviarEstado(){enviar({kind:"state",state:estadoParaEnviar(state)});salvar();}
function pedirFotosFaltantes(){
  const faltam=(state.chat||[]).filter(m=>m.de!==me&&
    ((m.temFoto&&!fotoValida(m.foto))||(m.temAudio&&!audioValido(m.audio))))
    .map(m=>m.id);
  if(faltam.length)enviar({kind:"pedirFotos",ids:faltam});
}
function reenviarPendentes(){
  if(!state||!(conn&&conn.open))return;
  const pend=pendentesChat(state.chat,me);
  if(pend.length)enviar({kind:"chatFila",msgs:pend});
  enviarEstado();
}
function mutar(fn){
  fn(state);
  if(!Array.isArray(state.rev))state.rev=[0,0];
  state.rev[me]=(state.rev[me]||0)+1;
  state.seq=Math.max(state.seq||0,pontuacaoEstado(state))+1;
  state.updatedAt=Date.now(); state.actor=me;
  enviarEstado(); render();
}
function receber(msg){
  if(!msg||!state)return;
  ultimoPing=Date.now();
  if(msg.kind==="ping"){presenca("par online ●",true);return;}
  if(msg.kind==="ausente"){presenca("par fora do app — sala guardada",false);return;}
  if(msg.kind==="voltou"){presenca("par online ●",true);enviarEstado();return;}
  if(msg.kind==="chamadaFim"){
    encerrarChamada(true);
    atualizarPalcoChamada("idle","Chamada encerrada","Seu par encerrou a chamada.");
    return;
  }
  if(msg.kind==="saiu"){
    parConhecido=false;presenca("par saiu da sala",false);
    $("statusConvite").textContent="Seu par saiu. A roleta continua salva aqui.";
    return;
  }
  if(msg.kind==="ola"){
    parConhecido=true;
    if((msg.me===0||msg.me===1)&&msg.me!==me&&state.nomes[msg.me]!==msg.nome)
      mutar(s=>{s.nomes[msg.me]=msg.nome;});
    return;
  }
  if(msg.kind==="pedirEstado"){enviarEstado();reenviarPendentes();return;}
  if(msg.kind==="pedirFotos"){
    const msgs=(state.chat||[]).filter(m=>(msg.ids||[]).includes(m.id)&&
      (fotoValida(m.foto)||audioValido(m.audio)));
    if(msgs.length)enviar({kind:"chatFila",msgs});
    return;
  }
  if(msg.kind==="chatAck"){
    let mudou=false;
    state.chat=state.chat.map(m=>{
      if((msg.ids||[]).includes(m.id)&&m.status!=="entregue"){
        mudou=true;return Object.assign({},m,{status:"entregue"});
      }return m;
    });
    if(mudou){salvar();render();}
    return;
  }
  if(msg.kind==="chatFila"){
    const msgs=(msg.msgs||[]).map(m=>Object.assign({},m,{status:"entregue",
      foto:fotoValida(m.foto)?m.foto:null,temFoto:!!(m.temFoto||fotoValida(m.foto)),
      audio:audioValido(m.audio)?m.audio:null,
      temAudio:!!(m.temAudio||audioValido(m.audio)),
      duracaoAudio:Math.min(MAX_AUDIO_SEG,Math.max(0,Number(m.duracaoAudio)||0))}));
    state.chat=mesclarChat(state.chat,msgs);salvar();render();
    enviar({kind:"chatAck",ids:msgs.map(m=>m.id)});enviarEstado();
    return;
  }
  if(msg.kind==="state"){
    if(!msg.state||msg.state.v!==3){
      presenca("par precisa atualizar o app",false);
      $("statusConvite").textContent="Seu par está numa versão antiga. Peça pra atualizar pra v2.2.0 e entrar de novo.";
      return;
    }
    const antes=state, aplicado=aplicarEstado(state,msg.state);
    // Só confirma entrega do que realmente chegou (mídia sem bytes não conta).
    const idsPar=(msg.state.chat||[]).filter(m=>m.de!==me&&m.id&&
      (!m.temFoto||fotoValida(m.foto)||
       (antes.chat||[]).some(x=>x.id===m.id&&fotoValida(x.foto)))&&
      (!m.temAudio||audioValido(m.audio)||
       (antes.chat||[]).some(x=>x.id===m.id&&audioValido(x.audio)))).map(m=>m.id);
    if(idsPar.length)enviar({kind:"chatAck",ids:idsPar});
    if(aplicado!==antes){
      state=aplicado;salvar();render();
      if(compararEstados(state,msg.state)!==0||
         JSON.stringify(state.rev)!==JSON.stringify(msg.state.rev))enviarEstado();
    }else if(compararEstados(state,msg.state)>0)enviarEstado();
    pedirFotosFaltantes();
  }
}
setInterval(()=>{
  if(!salaAtiva)return;
  enviar({kind:"ping"});
  if(conn&&conn.open&&pendentesChat(state.chat,me).length)reenviarPendentes();
  if(conn&&conn.open&&ultimoPing&&Date.now()-ultimoPing>30000){
    const velha=conn;conn=null;try{velha.close();}catch(e){}
    presenca("par sem sinal — reconectando…",false);agendarReconectar(true);
  }else if(conn&&conn.open&&ultimoPing&&Date.now()-ultimoPing>12000){
    presenca("par sem sinal…",false);
  }
},3000);

function novoPeer(id){
  return new Peer(id,{debug:0,config:{iceServers:[
    {urls:"stun:stun.l.google.com:19302"},
    {urls:"stun:stun1.l.google.com:19302"},
    {urls:["turn:eu-0.turn.peerjs.com:3478","turn:us-0.turn.peerjs.com:3478"],
      username:"peerjs",credential:"peerjsp"}
  ],sdpSemantics:"unified-plan"}});
}
function limparTimersConexao(){
  limparTimerConexao();
  if(timerReconectar){clearTimeout(timerReconectar);timerReconectar=null;}
  if(timerPendente){clearTimeout(timerPendente);timerPendente=null;}
}
function agendarReconectar(imediato){
  if(!salaAtiva||timerReconectar)return;
  const atraso=imediato?0:atrasoReconexao(tentativa++);
  timerReconectar=setTimeout(()=>{
    timerReconectar=null;
    if(!salaAtiva||(conn&&conn.open))return;
    if(!peer||peer.destroyed||peer.disconnected)criarPeerDoLugar();
    else conectarPar();
  },atraso);
}
function reconectarAgora(){
  if(!salaAtiva)return;
  tentativa=0;
  if(timerReconectar){clearTimeout(timerReconectar);timerReconectar=null;}
  if(conn&&conn.open){
    enviar({kind:"voltou"});enviar({kind:"ping"});
    presenca("par online ●",true);return;
  }
  presenca("voltando pra sala…",false);
  if(!peer||peer.destroyed)criarPeerDoLugar();
  else if(peer.disconnected){
    try{peer.reconnect();}catch(e){criarPeerDoLugar();return;}
    setTimeout(()=>{if(salaAtiva&&peer&&peer.disconnected)criarPeerDoLugar();},2500);
  }else conectarPar();
}
function conectarPar(){
  if(!salaAtiva||!parConhecido||!peer||peer.destroyed||peer.disconnected||!peer.open)return;
  if(conn&&(conn.open||conn._dmnPendente))return;
  presenca("reconectando com seu par…",false);
  ligarConexao(peer.connect(idLugarSala(state.code,1-me),{reliable:true}),"saida");
}
function ligarConexao(c,origem){
  if(!c)return;
  if(conn&&conn.open&&conn!==c){
    const antigaSemSinal=!ultimoPing||Date.now()-ultimoPing>8000;
    if(origem==="entrada"&&(me===1||antigaSemSinal))c._dmnCandidata=true;
    else{try{c.close();}catch(e){}return;}
  }
  if(conn&&conn._dmnPendente&&conn!==c){
    const manterAtual=me===0&&conn._dmnOrigem==="saida";
    if(manterAtual){try{c.close();}catch(e){}return;}
    const velha=conn;conn=null;try{velha.close();}catch(e){}
  }
  if(!c._dmnCandidata)conn=c;
  c._dmnPendente=true;c._dmnOrigem=origem;
  if(timerPendente)clearTimeout(timerPendente);
  timerPendente=setTimeout(()=>{
    if(c._dmnCandidata&&!c.open){try{c.close();}catch(e){}return;}
    if(conn===c&&!c.open){
      conn=null;try{c.close();}catch(e){}
      if(salaAtiva){presenca("aguardando seu par voltar…",false);agendarReconectar(false);}
    }
  },9000);
  c.on("open",()=>{
    if(c._dmnCandidata){
      const velha=conn;conn=c;c._dmnCandidata=false;
      if(velha&&velha!==c)try{velha.close();}catch(e){}
    }
    if(conn!==c){try{c.close();}catch(e){}return;}
    c._dmnPendente=false;limparTimersConexao();
    tentativa=0;entradaNova=false;travarBotoesSala(false);statusSala("");
    ultimoPing=Date.now();parConhecido=true;
    presenca("par online ●",true);mostrar("telaJogo");
    enviar({kind:"ola",nome:meuNome,me});
    enviarEstado();reenviarPendentes();enviar({kind:"pedirEstado"});pedirFotosFaltantes();
    salvar();render();
  });
  c.on("data",msg=>{if(conn===c)receber(msg);});
  const caiu=()=>{
    if(conn!==c)return;
    conn=null;if(!salaAtiva)return;
    presenca(parConhecido?"par fora — aguardando voltar…":"aguardando seu par…",false);
    agendarReconectar(false);
  };
  c.on("close",caiu);c.on("error",caiu);
  try{
    const pc=c.peerConnection;
    if(pc)pc.addEventListener("iceconnectionstatechange",()=>{
      if(conn!==c)return;
      if(pc.iceConnectionState==="failed")caiu();
      if(pc.iceConnectionState==="disconnected")setTimeout(()=>{
        if(conn===c&&pc.iceConnectionState==="disconnected")caiu();
      },6000);
    });
  }catch(e){}
}
function criarPeerDoLugar(){
  if(!salaAtiva||!state)return;
  const geracao=++geracaoConexao;
  if(conn&&!conn.open){try{conn.close();}catch(e){}conn=null;}
  if(peer)try{peer.destroy();}catch(e){}
  peer=novoPeer(idLugarSala(state.code,me));
  const meuPeer=peer;
  const atual=()=>salaAtiva&&geracao===geracaoConexao&&peer===meuPeer;
  limparTimerConexao();
  timerConexao=setTimeout(()=>{
    if(!atual()||meuPeer.open)return;
    presenca("reconectando ao servidor…",false);agendarReconectar(false);
  },12000);
  meuPeer.on("open",()=>{
    if(!atual())return;
    lugarJaAbriu=true;limparTimerConexao();travarBotoesSala(false);
    if(conn&&conn.open)presenca("par online ●",true);
    else if(parConhecido){presenca("voltando pra sala…",false);conectarPar();}
    else presenca("aguardando seu par…",false);
    render();
  });
  meuPeer.on("connection",c=>{if(atual())ligarConexao(c,"entrada");});
  meuPeer.on("call",call=>{if(atual())atenderChamada(call);});
  meuPeer.on("disconnected",()=>{
    if(!atual())return;
    presenca("reconectando ao servidor…",false);
    try{meuPeer.reconnect();}catch(e){agendarReconectar(false);return;}
    setTimeout(()=>{if(atual()&&meuPeer.disconnected)criarPeerDoLugar();},3000);
  });
  meuPeer.on("error",err=>{
    if(!atual())return;
    const tipo=err&&err.type;
    if(tipo==="unavailable-id"){
      if(entradaNova&&me===0&&!lugarJaAbriu&&!parConhecido){
        const novo=gerarCodigo();state.code=novo;
        state.fatias.forEach((f,i)=>{if(f.id.startsWith("slot-"))f.id="slot-"+novo+"-"+i;});
        statusSala("Esse código já estava em uso. Novo código da sala: "+novo);
        $("statusConvite").textContent="Novo código: "+novo+". Compartilhe esse convite.";
        salvar();render();
        setTimeout(()=>{if(salaAtiva)criarPeerDoLugar();},600);
        return;
      }
      if(entradaNova&&me===1&&!lugarAlternativoTentado&&Date.now()-entradaInicio>5000){
        lugarAlternativoTentado=true;me=0;
        statusSala("O outro lugar da sala estava ocupado. Retomando o lugar livre…");
        salvar();setTimeout(()=>{if(salaAtiva)criarPeerDoLugar();},600);
        return;
      }
      presenca("retomando seu lugar na sala…",false);
      setTimeout(()=>{if(atual())criarPeerDoLugar();},2000);
      return;
    }
    if(tipo==="peer-unavailable"){
      presenca("aguardando seu par voltar…",false);
      if(entradaNova&&Date.now()-entradaInicio>45000)
        statusSala("Ainda não achei seu par. Confira o código; continuo tentando enquanto esta tela estiver aberta. Toque em Sair pra cancelar.");
      agendarReconectar(false);return;
    }
    if(["network","socket-error","socket-closed","server-error"].includes(tipo)){
      presenca("reconectando ao servidor…",false);agendarReconectar(false);
    }
  });
}
function iniciarSala(code,lugar,retomando){
  me=lugar;salaAtiva=true;parConhecido=!!retomando||lugar===1;
  tentativa=0;entradaInicio=Date.now();lugarAlternativoTentado=false;lugarJaAbriu=false;
  mostrar("telaJogo");
  presenca(retomando?"voltando pra sala…":(lugar===0?"aguardando seu par…":"conectando…"),false);
  manterSalaAndroid(true);manterTelaAcordada();salvar();render();criarPeerDoLugar();
}
function sairDaSala(){
  enviar({kind:"saiu"});
  salaAtiva=false;parConhecido=false;entradaNova=false;geracaoConexao++;
  limparTimersConexao();
  try{if(conn)conn.close();}catch(e){}
  try{if(peer)peer.destroy();}catch(e){}
  conn=null;peer=null;encerrarChamada(true);
  manterSalaAndroid(false);liberarTelaAcordada();
  try{localStorage.removeItem("dmn-session");}catch(e){}
  presenca("desconectado",false);statusSala("Você saiu da sala.");mostrar("telaSala");
}
$("btnSair").onclick=()=>{
  if(confirm("Sair da sala? A roleta guardada neste celular será esquecida."))sairDaSala();
};
$("btnCriar").onclick=()=>{
  entradaNova=true;travarBotoesSala(true,"Criando sala…");
  const code=gerarCodigo();
  state=estadoInicial(code,meuNome,true);
  iniciarSala(code,0,false);
  statusSala("Sala "+code+" criada. Compartilhe o convite com seu par.");
  $("statusConvite").textContent="Sala criada. Toque em compartilhar convite e mande pra pessoa entrar.";
};
$("btnEntrar").onclick=()=>{
  const code=normalizarCodigo($("codigoEntrar").value);
  $("codigoEntrar").value=code;
  if(!codigoValido(code)){
    presenca("código inválido",false);
    statusSala("Código inválido: são 6 letras/números do convite (sem 0, 1, I ou O). Confira e toque em Entrar de novo.");
    return;
  }
  entradaNova=true;travarBotoesSala(true,"Conectando…");
  state=restaurar(code)||estadoInicial(code,"",false);
  state.code=code;
  iniciarSala(code,1,false);
  statusSala("Conectando na sala "+code+"…");
};
function aoEsconder(){if(!salaAtiva)return;enviar({kind:"ausente"});salvar();}
function aoVoltar(){
  if(!salaAtiva)return;
  manterSalaAndroid(true);manterTelaAcordada();reconectarAgora();render();
}
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden")aoEsconder();else aoVoltar();
});
window.addEventListener("pagehide",aoEsconder);
window.addEventListener("pageshow",aoVoltar);
window.addEventListener("online",aoVoltar);
window.addEventListener("focus",aoVoltar);
window.__dmnSaiu=aoEsconder;window.__dmnVoltou=aoVoltar;

// ---------- convite ----------
function urlConvite(){
  if(!location.protocol.startsWith("http"))return "";
  const u=new URL(location.href);u.search="";u.hash="";
  u.searchParams.set("sala",state.code);return u.toString();
}
async function copiarTexto(txt){
  try{await navigator.clipboard.writeText(txt);return true;}catch(e){}
  try{
    const ta=document.createElement("textarea");
    ta.value=txt;ta.style.position="fixed";ta.style.opacity="0";
    document.body.appendChild(ta);ta.select();
    const ok=document.execCommand("copy");ta.remove();return ok;
  }catch(e){return false;}
}
$("btnCopiar").onclick=async()=>{
  const ok=await copiarTexto(state.code);
  $("btnCopiar").textContent=ok?"copiado ✓":"código: "+state.code;
  $("statusConvite").textContent=ok?"Código copiado. Mande pra pessoa entrar na sala.":"Copie o código "+state.code+" e mande pra pessoa.";
  setTimeout(()=>$("btnCopiar").textContent="copiar código",2200);
};
$("btnCompartilhar").onclick=async()=>{
  const txt=textoConvite(state.code,urlConvite());
  try{
    if(window.AndroidKeepAlive&&window.AndroidKeepAlive.shareText){
      window.AndroidKeepAlive.shareText(txt);
      $("statusConvite").textContent="Escolha onde mandar o convite.";
      return;
    }
  }catch(e){}
  try{
    if(navigator.share){
      await navigator.share({title:"Depois da Meia-Noite",text:txt});
      $("statusConvite").textContent="Convite compartilhado.";
      return;
    }
  }catch(e){if(e&&e.name==="AbortError")return;}
  const ok=await copiarTexto(txt);
  $("statusConvite").textContent=ok?
    "Convite copiado. Cole na conversa com seu par.":
    "Mande este código pra pessoa: "+state.code;
};

// ---------- abas ----------
document.querySelectorAll(".aba").forEach(b=>b.onclick=()=>{
  document.querySelectorAll(".aba").forEach(x=>x.classList.toggle("ativa",x===b));
  ["roleta","jogos","chat","chamada"].forEach(a=>
    $("aba-"+a).classList.toggle("escondido",a!==b.dataset.aba));
  if(b.dataset.aba==="chat"&&state){chatVisto=state.chat.filter(m=>m.de!==me).length;render();}
});

// ---------- roleta personalizável ----------
function girando(){return !!(state&&state.giro&&Date.now()<state.giro.ate);}
function tocarFatia(id,fn){
  mutar(s=>{
    const f=s.fatias.find(x=>x.id===id);if(!f)return;
    fn(f);f.updatedAt=Date.now();f.actor=me;f.revItem=(f.revItem||1)+1;
  });
}
$("btnAdicionar").onclick=()=>{
  if(girando())return;
  const visiveis=fatiasVisiveis(state);
  if(visiveis.length>=MAX_FATIAS){alert("Máximo de "+MAX_FATIAS+" fatias.");return;}
  const ordem=visiveis.length?Math.max(...visiveis.map(f=>f.ordem||0))+1:0;
  const id="fatia-"+Date.now()+"-"+me+"-"+Math.random().toString(36).slice(2,8);
  mutar(s=>{s.fatias=s.fatias.concat(novaFatia(id,"",true,ordem,me,Date.now()));});
  setTimeout(()=>{
    const input=document.querySelector('[data-fatia-input="'+id+'"]');
    if(input){input.focus();input.scrollIntoView({behavior:"smooth",block:"center"});}
  },60);
};
$("btnGirar").onclick=()=>{
  if(girando())return;
  const giro=calcularGiro(state,me,Date.now());
  if(!giro){
    alert("Escrevam e marquem pelo menos 2 fatias (máximo "+MAX_ATIVAS+") pra girar.");
    return;
  }
  mutar(s=>{s.giro=giro;s.angulo=giro.para;s.resultado=null;});
  som(440,.6);
};
function tentarFinalizarGiro(){
  if(state&&state.giro&&!state.giro.finalizado&&Date.now()>=state.giro.ate){
    mutar(s=>{finalizarGiro(s,Date.now());});
    som(760,.35);
  }
}
setInterval(tentarFinalizarGiro,350);
function desenharRoleta(){
  const el=$("roleta");
  const emGiro=state.giro&&Date.now()<state.giro.ate;
  const fatias=emGiro?state.giro.fatias:fatiasAtivas(state);
  const rotulos=fatias.length?fatias.map(f=>f.texto):["Escrevam","as fatias"];
  const cores=["#8e1236","#4c1d95","#7c2d12","#581c87","#be123c","#312e81",
    "#9f1239","#6d28d9","#831843","#3b0764","#7f1d1d","#5b21b6"];
  const n=rotulos.length,passo=360/n;
  el.style.background="conic-gradient("+rotulos.map((_,i)=>
    cores[i%cores.length]+" "+(i*passo)+"deg "+((i+1)*passo)+"deg").join(",")+")";
  el.innerHTML=rotulos.map((r,i)=>{
    const centro=i*passo+passo/2;
    const virado=centro>90&&centro<270?" virado":"";
    const curto=String(r).length>42?String(r).slice(0,41).trim()+"…":String(r);
    return '<span class="fatiaRotulo'+virado+'" style="--a:'+centro+'deg">'+esc(curto)+"</span>";
  }).join("");
  el.style.transitionDuration=emGiro?
    (Math.max(0,state.giro.ate-Date.now())/1000)+"s":"4.2s";
  el.style.transform="rotate("+(state.angulo||0)+"deg)";
}
function renderEditor(){
  const visiveis=fatiasVisiveis(state), ativas=fatiasAtivas(state);
  $("contadorFatias").textContent=ativas.length+" na roleta";
  const assinatura=JSON.stringify(visiveis.map(f=>[f.id,f.texto,f.ativa]))+"|"+girando();
  const foco=document.activeElement;
  const editando=foco&&foco.dataset&&foco.dataset.fatiaInput;
  if(assinatura===assinaturaEditor||editando)return;
  assinaturaEditor=assinatura;
  const lista=$("listaFatias");lista.innerHTML="";
  if(!visiveis.length){
    lista.innerHTML='<p class="sub">Nenhuma fatia ainda. Adicionem a primeira.</p>';
  }
  visiveis.forEach((f,i)=>{
    const div=document.createElement("div");div.className="fatiaItem";
    const num=document.createElement("span");num.className="fatiaNum";
    num.textContent=String(i+1).padStart(2,"0");
    const input=document.createElement("input");
    input.value=f.texto;input.maxLength=120;
    input.placeholder="Escreva o texto desta fatia";
    input.dataset.fatiaInput=f.id;input.disabled=girando();
    input.setAttribute("aria-label","Texto da fatia "+(i+1));
    input.addEventListener("input",()=>{
      clearTimeout(timersEdicao[f.id]);
      timersEdicao[f.id]=setTimeout(()=>{
        tocarFatia(f.id,x=>{x.texto=input.value.trim();});
      },650);
    });
    input.addEventListener("blur",()=>{
      clearTimeout(timersEdicao[f.id]);
      const atual=state.fatias.find(x=>x.id===f.id);
      if(atual&&atual.texto!==input.value.trim())
        tocarFatia(f.id,x=>{x.texto=input.value.trim();});
      assinaturaEditor="";render();
    });
    const marcar=document.createElement("label");marcar.className="marcarFatia";
    const check=document.createElement("input");
    check.type="checkbox";check.checked=!!f.ativa;check.disabled=girando();
    check.setAttribute("aria-label","Usar fatia "+(i+1)+" na roleta");
    check.onchange=()=>{
      if(check.checked&&fatiasAtivas(state).length>=MAX_ATIVAS&&input.value.trim()){
        check.checked=false;
        alert("Máximo de "+MAX_ATIVAS+" fatias marcadas na roleta.");
        return;
      }
      tocarFatia(f.id,x=>{x.ativa=check.checked;});
    };
    const rotulo=document.createElement("span");rotulo.textContent="na roleta";
    marcar.appendChild(check);marcar.appendChild(rotulo);
    const apagar=document.createElement("button");
    apagar.className="apagarFatia";apagar.textContent="Apagar";apagar.disabled=girando();
    apagar.onclick=()=>{
      if(confirm("Apagar esta fatia pros dois?"))
        tocarFatia(f.id,x=>{x.apagada=true;x.ativa=false;});
    };
    div.appendChild(num);div.appendChild(input);
    div.appendChild(marcar);div.appendChild(apagar);
    lista.appendChild(div);
  });
  $("btnAdicionar").disabled=girando()||visiveis.length>=MAX_FATIAS;
}

// ---------- chat ----------
$("btnChat").onclick=enviarChat;
$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")enviarChat();});
function novaMsgChat(texto,foto,audio,duracaoAudio){
  return {id:Date.now()+"-"+me+"-"+Math.random().toString(36).slice(2,9),
    de:me,nome:meuNome,texto:texto||"",foto:foto||null,temFoto:!!foto,
    audio:audio||null,temAudio:!!audio,duracaoAudio:duracaoAudio||0,
    ts:Date.now(),status:"enviando"};
}
function enviarChat(){
  const texto=$("chatInput").value.trim();
  if(fotosPreview.length){enviarFotosPreview(texto);return;}
  if(!texto)return;
  $("chatInput").value="";
  const msg=novaMsgChat(texto,null);
  mutar(s=>{s.chat=s.chat.concat(msg).slice(-100);});
  if(!enviar({kind:"chatFila",msgs:[msg]}))
    presenca("mensagem guardada — envia ao reconectar",false);
}

// Fotos: galeria/câmera → compressão → preview → mesma fila do chat
// (confirmação ✓✓ e reenvio automático até o par receber).
let fotosPreview=[];
$("btnFotoGaleria").onclick=()=>$("fotoGaleria").click();
$("btnFotoCamera").onclick=()=>$("fotoCamera").click();
$("fotoGaleria").addEventListener("change",e=>{prepararFotos(e.target.files);e.target.value="";});
$("fotoCamera").addEventListener("change",e=>{prepararFotos(e.target.files);e.target.value="";});
$("btnFotoCancelar").onclick=()=>{fotosPreview=[];renderPreviewFoto();};
async function prepararFotos(arquivos){
  const lista=Array.from(arquivos||[]).filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name||"")).slice(0,6);
  if(!lista.length)return;
  $("statusFoto").textContent="Preparando foto…";
  for(const arquivo of lista){
    try{
      const foto=await comprimirFoto(arquivo);
      if(foto)fotosPreview.push(foto);
    }catch(e){
      $("statusFoto").textContent="Não consegui abrir essa foto neste aparelho. Tente outra ou uma captura de tela dela.";
    }
  }
  if(fotosPreview.length)$("statusFoto").textContent=
    fotosPreview.length===1?"Foto pronta. Escreva uma legenda se quiser e toque em Enviar foto.":
    fotosPreview.length+" fotos prontas. Toque em Enviar fotos.";
  renderPreviewFoto();
}
function carregarImagem(arquivo){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(arquivo);
    const img=new Image();
    img.onload=()=>{resolve({img,url});};
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("imagem"));};
    img.src=url;
  });
}
async function comprimirFoto(arquivo){
  const {img,url}=await carregarImagem(arquivo);
  try{
    let lado=1440;
    for(let tentativa=0;tentativa<4;tentativa++){
      const dim=dimensionarFoto(img.naturalWidth,img.naturalHeight,lado);
      const canvas=document.createElement("canvas");
      canvas.width=dim.w;canvas.height=dim.h;
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="#12061a";ctx.fillRect(0,0,dim.w,dim.h);
      ctx.drawImage(img,0,0,dim.w,dim.h);
      for(const qualidade of [0.85,0.78,0.7,0.62]){
        const dataUrl=canvas.toDataURL("image/jpeg",qualidade);
        // ~350 KB de bytes no máximo: rápido no 4G e cabe no aparelho.
        if(dataUrl.length<=470000||qualidade===0.62&&lado<=800)
          return {dataUrl,w:dim.w,h:dim.h};
      }
      lado=Math.round(lado*0.72);
    }
    return null;
  }finally{URL.revokeObjectURL(url);}
}
function renderPreviewFoto(){
  const caixa=$("fotoPreview");
  caixa.classList.toggle("escondido",!fotosPreview.length);
  $("fotoPreviewImgs").innerHTML=fotosPreview.map(f=>
    '<img src="'+f.dataUrl+'" alt="Foto escolhida">').join("");
  $("btnFotoEnviar").textContent=fotosPreview.length>1?
    "Enviar "+fotosPreview.length+" fotos":"Enviar foto";
}
$("btnFotoEnviar").onclick=()=>enviarChat();
function enviarFotosPreview(legenda){
  const fotos=fotosPreview;fotosPreview=[];renderPreviewFoto();
  $("chatInput").value="";$("statusFoto").textContent="";
  const msgs=fotos.map((f,i)=>novaMsgChat(i===0?legenda:"",f.dataUrl));
  mutar(s=>{s.chat=s.chat.concat(msgs).slice(-100);});
  if(!enviar({kind:"chatFila",msgs}))
    presenca("foto guardada — envia ao reconectar",false);
}
function abrirFoto(src){
  if(!fotoValida(src))return;
  $("visorFotoImg").src=src;
  $("visorFoto").classList.remove("escondido");
}
$("visorFoto").onclick=()=>{
  $("visorFoto").classList.add("escondido");
  $("visorFotoImg").removeAttribute("src");
};

// Áudios de voz: gravar → ouvir → enviar pela mesma fila do chat
// (confirmação ✓✓ e reenvio automático até o par receber).
let gravador=null, streamGravacao=null, pedacosAudio=[], inicioGravacao=0;
let timerGravacao=null, audioPreview=null, cancelandoGravacao=false;
function barraAudio(modo,tempo,texto){
  $("audioBarra").classList.toggle("escondido",!modo);
  $("audioPonto").classList.toggle("gravando",modo==="gravando");
  $("audioTempo").textContent=formatarTempoAudio(tempo||0);
  $("audioBarraTexto").textContent=texto||"";
  $("btnAudioParar").classList.toggle("escondido",modo!=="gravando");
  $("btnAudioOuvir").classList.toggle("escondido",modo!=="preview");
  $("btnAudioEnviar").classList.toggle("escondido",modo!=="preview");
  $("btnAudioCancelar").textContent=modo==="preview"?"Apagar":"Cancelar";
  $("btnAudioGravar").disabled=!!modo;
}
function pararStreamGravacao(){
  if(streamGravacao)streamGravacao.getTracks().forEach(t=>{try{t.stop();}catch(e){}});
  streamGravacao=null;
  if(timerGravacao){clearInterval(timerGravacao);timerGravacao=null;}
}
$("btnAudioGravar").onclick=async()=>{
  if(chamada||chamadaPendente){
    $("statusFoto").textContent="Encerre a chamada pra gravar um áudio.";
    return;
  }
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||
     typeof MediaRecorder==="undefined"){
    // Aparelho sem gravador no navegador: escolher um áudio pronto.
    $("statusFoto").textContent="Este aparelho não grava aqui dentro. Escolha um áudio pronto:";
    $("audioArquivo").click();
    return;
  }
  try{
    streamGravacao=await navigator.mediaDevices.getUserMedia({audio:{
      echoCancellation:true,noiseSuppression:true,autoGainControl:true,
      channelCount:{ideal:1}}});
  }catch(e){
    $("statusFoto").textContent=
      "Microfone bloqueado. Permita o microfone nas configurações e toque em Áudio de novo.";
    return;
  }
  const mime=mimeAudioPreferido(m=>MediaRecorder.isTypeSupported(m));
  try{
    gravador=new MediaRecorder(streamGravacao,mime?
      {mimeType:mime,audioBitsPerSecond:48000}:{audioBitsPerSecond:48000});
  }catch(e){
    try{gravador=new MediaRecorder(streamGravacao);}
    catch(e2){pararStreamGravacao();
      $("statusFoto").textContent="Não consegui gravar neste aparelho. Escolha um áudio pronto:";
      $("audioArquivo").click();return;}
  }
  pedacosAudio=[];cancelandoGravacao=false;audioPreview=null;
  gravador.ondataavailable=e=>{if(e.data&&e.data.size)pedacosAudio.push(e.data);};
  gravador.onstop=aoPararGravacao;
  inicioGravacao=Date.now();
  $("statusFoto").textContent="";
  barraAudio("gravando",0,"Gravando… toque em Parar quando terminar.");
  timerGravacao=setInterval(()=>{
    const seg=(Date.now()-inicioGravacao)/1000;
    $("audioTempo").textContent=formatarTempoAudio(seg);
    if(seg>=MAX_AUDIO_SEG&&gravador&&gravador.state==="recording")gravador.stop();
  },250);
  try{gravador.start(250);}catch(e){
    pararStreamGravacao();barraAudio(null);
    $("statusFoto").textContent="Não consegui começar a gravação. Tente de novo.";
  }
};
$("btnAudioParar").onclick=()=>{
  if(gravador&&gravador.state==="recording")gravador.stop();
};
$("btnAudioCancelar").onclick=()=>{
  if(gravador&&gravador.state==="recording"){
    cancelandoGravacao=true;gravador.stop();return;
  }
  audioPreview=null;barraAudio(null);$("statusFoto").textContent="";
};
function blobParaDataUrl(blob,mimeBase){
  return new Promise((resolve,reject)=>{
    const leitor=new FileReader();
    leitor.onload=()=>{
      const resultado=String(leitor.result||"");
      const virgula=resultado.indexOf(",");
      if(virgula<0){reject(new Error("audio"));return;}
      resolve("data:"+mimeBase+";base64,"+resultado.slice(virgula+1));
    };
    leitor.onerror=()=>reject(new Error("audio"));
    leitor.readAsDataURL(blob);
  });
}
async function aoPararGravacao(){
  const duracao=Math.min(MAX_AUDIO_SEG,(Date.now()-inicioGravacao)/1000);
  const tipo=(gravador&&gravador.mimeType)||"audio/webm";
  pararStreamGravacao();gravador=null;
  if(cancelandoGravacao){cancelandoGravacao=false;barraAudio(null);return;}
  if(duracao<0.6||!pedacosAudio.length){
    barraAudio(null);
    $("statusFoto").textContent="Áudio muito curto. Toque em Áudio e grave de novo.";
    return;
  }
  const blob=new Blob(pedacosAudio,{type:tipo});pedacosAudio=[];
  const mimeBase=tipo.split(";")[0].trim().toLowerCase();
  try{
    const dataUrl=await blobParaDataUrl(blob,mimeBase);
    if(!audioValido(dataUrl))throw new Error("grande");
    audioPreview={dataUrl,duracao:Math.round(duracao)};
    barraAudio("preview",audioPreview.duracao,"Áudio pronto. Ouça e envie.");
  }catch(e){
    barraAudio(null);
    $("statusFoto").textContent="Esse áudio ficou grande demais. Grave um mais curto.";
  }
}
$("audioArquivo").addEventListener("change",async e=>{
  const arquivo=e.target.files&&e.target.files[0];e.target.value="";
  if(!arquivo)return;
  const mimeBase=(arquivo.type||"").split(";")[0].trim().toLowerCase();
  if(!/^audio\/(mp4|mpeg|aac|x-m4a|webm|ogg|wav)$/.test(mimeBase)){
    $("statusFoto").textContent="Esse arquivo não é um áudio que o aplicativo consiga tocar.";
    return;
  }
  try{
    const dataUrl=await blobParaDataUrl(arquivo,mimeBase);
    if(!audioValido(dataUrl))throw new Error("grande");
    const duracao=await duracaoDoAudio(dataUrl);
    audioPreview={dataUrl,duracao:Math.round(duracao||0)};
    barraAudio("preview",audioPreview.duracao,"Áudio pronto. Ouça e envie.");
  }catch(err){
    $("statusFoto").textContent="Esse áudio é grande demais (máximo de uns 2 minutos).";
  }
});
function duracaoDoAudio(src){
  return new Promise(resolve=>{
    const el=new Audio();let pronto=false;
    const fim=v=>{if(!pronto){pronto=true;resolve(v);}};
    el.preload="metadata";
    el.onloadedmetadata=()=>fim(isFinite(el.duration)?el.duration:0);
    el.onerror=()=>fim(0);
    setTimeout(()=>fim(0),4000);
    el.src=src;
  });
}
// Player único: render() pode redesenhar o chat sem cortar o áudio tocando.
const tocador=typeof Audio!=="undefined"?new Audio():
  {paused:true,src:"",currentTime:0,duration:0,play(){},pause(){},
   addEventListener(){}};
let tocandoId=null, tocandoPreview=false;
function atualizarPlayerUI(){
  document.querySelectorAll("[data-audio-play]").forEach(btn=>{
    const ativo=btn.dataset.audioPlay===tocandoId&&!tocador.paused;
    btn.textContent=ativo?"❚❚":"▶";
    btn.setAttribute("aria-label",ativo?"Pausar áudio":"Ouvir áudio");
  });
  $("btnAudioOuvir").textContent=tocandoPreview&&!tocador.paused?"❚❚ Pausar":"▶ Ouvir";
}
tocador.addEventListener("timeupdate",()=>{
  if(!tocandoId)return;
  const total=tocador.duration&&isFinite(tocador.duration)?tocador.duration:0;
  document.querySelectorAll('[data-audio-barra="'+tocandoId+'"]').forEach(el=>{
    el.style.width=(total?Math.min(100,tocador.currentTime/total*100):0)+"%";
  });
  document.querySelectorAll('[data-audio-tempo="'+tocandoId+'"]').forEach(el=>{
    el.textContent=formatarTempoAudio(tocador.currentTime)+" / "+
      formatarTempoAudio(total||Number(el.dataset.duracao)||0);
  });
});
tocador.addEventListener("ended",()=>{tocandoId=null;tocandoPreview=false;render();});
tocador.addEventListener("pause",atualizarPlayerUI);
tocador.addEventListener("play",atualizarPlayerUI);
tocador.addEventListener("error",()=>{
  if(tocandoId||tocandoPreview)
    $("statusFoto").textContent="Não consegui tocar esse áudio neste aparelho.";
  tocandoId=null;tocandoPreview=false;atualizarPlayerUI();
});
function tocarAudioMsg(id){
  const m=(state.chat||[]).find(x=>x.id===id);
  if(!m||!audioValido(m.audio))return;
  if(tocandoId===id&&!tocador.paused){tocador.pause();return;}
  if(tocandoId!==id){tocador.src=m.audio;tocandoId=id;}
  tocandoPreview=false;
  const pr=tocador.play();if(pr&&pr.catch)pr.catch(()=>{});
  atualizarPlayerUI();
}
$("btnAudioOuvir").onclick=()=>{
  if(!audioPreview)return;
  if(tocandoPreview&&!tocador.paused){tocador.pause();return;}
  if(!tocandoPreview||tocador.src!==audioPreview.dataUrl){
    tocador.src=audioPreview.dataUrl;tocandoId=null;
  }
  tocandoPreview=true;
  const pr=tocador.play();if(pr&&pr.catch)pr.catch(()=>{});
  atualizarPlayerUI();
};
$("btnAudioEnviar").onclick=()=>{
  if(!audioPreview)return;
  const legenda=$("chatInput").value.trim();
  const msg=novaMsgChat(legenda,null,audioPreview.dataUrl,audioPreview.duracao);
  audioPreview=null;$("chatInput").value="";$("statusFoto").textContent="";
  if(tocandoPreview){tocador.pause();tocandoPreview=false;}
  barraAudio(null);
  mutar(s=>{s.chat=s.chat.concat(msg).slice(-100);});
  if(!enviar({kind:"chatFila",msgs:[msg]}))
    presenca("áudio guardado — envia ao reconectar",false);
};

// ---------- chamada ----------
function nomeDoPar(){return (state&&state.nomes&&state.nomes[1-me])||"Seu par";}
function formatarDuracao(seg){
  return String(Math.floor(seg/60)).padStart(2,"0")+":"+String(seg%60).padStart(2,"0");
}
function pararDuracaoChamada(){
  clearInterval(timerDuracaoChamada);timerDuracaoChamada=null;inicioChamada=0;
  if($("duracaoChamada"))$("duracaoChamada").textContent="00:00";
}
function iniciarDuracaoChamada(){
  if(timerDuracaoChamada)return;
  inicioChamada=Date.now();
  const tick=()=>{$("duracaoChamada").textContent=
    formatarDuracao(Math.floor((Date.now()-inicioChamada)/1000));};
  tick();timerDuracaoChamada=setInterval(tick,1000);
}
function atualizarBotoesChamada(){
  const ocupada=!!(chamada||chamadaPendente);
  $("inicioChamada").classList.toggle("escondido",ocupada);
  $("controlesChamada").classList.toggle("escondido",!ocupada||!!chamadaPendente);
  const audio=streamLocal&&streamLocal.getAudioTracks()[0];
  const video=streamLocal&&streamLocal.getVideoTracks()[0];
  $("btnMudo").classList.toggle("desligado",!!(audio&&!audio.enabled));
  $("btnMudo").setAttribute("aria-pressed",audio&&!audio.enabled?"true":"false");
  $("rotuloMudo").textContent=audio&&!audio.enabled?"Desmutar":"Mutar";
  $("btnCamera").classList.toggle("desligado",!video||!video.enabled);
  $("btnCamera").setAttribute("aria-pressed",!video||!video.enabled?"true":"false");
  $("rotuloCamera").textContent=!video?"Sem câmera":video.enabled?"Câmera ligada":"Câmera desligada";
  $("miniLocal").classList.toggle("escondido",!(video&&video.enabled));
}
function atualizarPalcoChamada(estado,rotulo,status){
  estadoVisualChamada=estado;
  const palco=$("palcoChamada");
  palco.className="palcoChamada estado-"+estado+
    (palco.classList.contains("comVideoRemoto")&&estado==="ativa"?" comVideoRemoto":"");
  const nome=nomeDoPar();
  $("nomeParChamada").textContent=nome;
  $("avatarPar").textContent=(nome.trim()[0]||"☾").toUpperCase();
  $("rotuloChamada").textContent=rotulo;
  if(status)$("statusChamada").textContent=status;
  atualizarBotoesChamada();
}
const AUDIO_CHAMADA={echoCancellation:true,noiseSuppression:true,
  autoGainControl:true,channelCount:{ideal:1},sampleRate:{ideal:48000}};
async function pegarStream(comCamera){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)
    throw new Error("sem-media");
  if(streamLocal)streamLocal.getTracks().forEach(t=>t.stop());
  // HD primeiro; se o aparelho/rede não aguentar, desce um degrau por vez
  // em vez de falhar a chamada inteira.
  const tentativas=comCamera?[
    {audio:AUDIO_CHAMADA,video:{facingMode:{ideal:"user"},
      width:{ideal:1280,max:1920},height:{ideal:720,max:1080},
      frameRate:{ideal:30,max:30}}},
    {audio:AUDIO_CHAMADA,video:{facingMode:{ideal:"user"},
      width:{ideal:854},height:{ideal:480},frameRate:{ideal:24,max:30}}},
    {audio:AUDIO_CHAMADA,video:{facingMode:{ideal:"user"}}},
    {audio:true,video:true}
  ]:[{audio:AUDIO_CHAMADA,video:false},{audio:true,video:false}];
  let ultimoErro=null;
  for(const constraints of tentativas){
    try{
      streamLocal=await navigator.mediaDevices.getUserMedia(constraints);
      break;
    }catch(e){
      ultimoErro=e;
      if(e&&(e.name==="NotAllowedError"||e.name==="SecurityError"))throw e;
    }
  }
  if(!streamLocal)throw ultimoErro||new Error("sem-media");
  streamLocal.getAudioTracks().forEach(t=>{try{t.contentHint="speech";}catch(e){}});
  streamLocal.getVideoTracks().forEach(t=>{try{t.contentHint="motion";}catch(e){}});
  $("videoLocal").srcObject=streamLocal;tocarVideo($("videoLocal"));
  atualizarBotoesChamada();
  return streamLocal;
}
function pcChamada(){
  try{return chamada&&chamada.peerConnection;}catch(e){return null;}
}
async function aplicarBitrate(pc){
  if(!pc||!pc.getSenders)return;
  for(const sender of pc.getSenders()){
    if(!sender.track)continue;
    try{
      const params=sender.getParameters();
      if(!params.encodings||!params.encodings.length)params.encodings=[{}];
      if(sender.track.kind==="video"){
        params.encodings[0].maxBitrate=bitrateVideo;
        params.encodings[0].maxFramerate=30;
        params.encodings[0].scaleResolutionDownBy=
          bitrateVideo<450000?2:bitrateVideo<800000?1.5:1;
        params.degradationPreference="balanced";
      }else if(sender.track.kind==="audio"){
        params.encodings[0].maxBitrate=64000; // Opus limpo, sem estourar o 4G
      }
      await sender.setParameters(params);
    }catch(e){}
  }
}
function rotuloQualidade(){
  if(!chamadaComCamera)return "Voz HD";
  if(bitrateVideo>=1100000)return "HD";
  if(bitrateVideo>=600000)return "Boa";
  return "Econômica";
}
function mostrarQualidade(){
  const el=$("qualidadeChamada");
  if(el)el.textContent=rotuloQualidade();
}
function pararMonitorQualidade(){
  clearInterval(timerQualidade);timerQualidade=null;statsAnterior=null;
}
function monitorarQualidade(){
  pararMonitorQualidade();
  bitrateVideo=1500000;mostrarQualidade();
  timerQualidade=setInterval(async()=>{
    const pc=pcChamada();
    if(!pc||!chamada){pararMonitorQualidade();return;}
    await aplicarBitrate(pc);
    try{
      const stats=await pc.getStats();
      let perda=0,rtt=0,disponivel=0;
      stats.forEach(r=>{
        if(r.type==="remote-inbound-rtp"&&r.kind==="video"){
          rtt=r.roundTripTime||rtt;
          if(statsAnterior&&statsAnterior.id===r.id){
            const enviados=(r.packetsReceived||0)-(statsAnterior.recebidos||0);
            const perdidos=(r.packetsLost||0)-(statsAnterior.perdidos||0);
            if(enviados+perdidos>20)perda=Math.max(0,perdidos)/(enviados+perdidos);
          }
          statsAnterior={id:r.id,recebidos:r.packetsReceived||0,perdidos:r.packetsLost||0};
        }
        if(r.type==="candidate-pair"&&r.state==="succeeded"){
          rtt=r.currentRoundTripTime||rtt;
          disponivel=r.availableOutgoingBitrate||disponivel;
        }
      });
      const novo=proximoBitrate(bitrateVideo,perda,rtt,disponivel);
      if(Math.abs(novo-bitrateVideo)>60000){
        bitrateVideo=novo;await aplicarBitrate(pc);mostrarQualidade();
      }
    }catch(e){}
  },3000);
}
function erroMidia(e){
  atualizarPalcoChamada("erro","Não foi possível abrir",
    e&&e.name==="NotAllowedError"?
    "Permissão negada: libere microfone/câmera nas configurações do app/navegador.":
    "Não consegui abrir microfone/câmera neste aparelho.");
}
async function ligar(comCamera,religando){
  if(!peer||peer.destroyed||peer.disconnected||!peer.open){
    atualizarPalcoChamada("idle","Aguardando conexão",
      "Sala ainda reconectando. Espere o par ficar online e tente de novo.");
    return;
  }
  if(chamada||chamadaPendente){
    atualizarPalcoChamada(estadoVisualChamada,"Chamada em andamento",
      "Já existe uma chamada em andamento.");
    return;
  }
  atualizarPalcoChamada("conectando",religando?"Reconectando":"Preparando",
    religando?"A conexão caiu. Ligando de novo pra "+nomeDoPar()+"…":
    comCamera?"Abrindo a câmera…":"Abrindo o microfone…");
  try{
    // Na re-chamada reaproveita o microfone/câmera já abertos.
    const stream=religando&&streamLocal&&streamLocal.active?
      streamLocal:await pegarStream(comCamera);
    chamadaEuLiguei=true;chamadaComCamera=!!comCamera;
    if(!religando)tentativasReligar=0;
    chamada=peer.call(idLugarSala(state.code,1-me),stream,
      {metadata:{comCamera,reconexao:!!religando}});
    ligarEventosChamada();
    atualizarPalcoChamada("chamando",
      religando?"Reconectando a chamada":
      comCamera?"Chamando com câmera":"Chamando por voz",
      religando?"Aguardando "+nomeDoPar()+" voltar…":
      "Aguardando "+nomeDoPar()+" atender…");
    clearTimeout(timerChamada);
    timerChamada=setTimeout(()=>{
      if(chamada&&!$("videoRemoto").srcObject){
        encerrarChamada(true);
        atualizarPalcoChamada("idle","Sem resposta",
          "Seu par não atendeu. Roleta e chat seguem na sala.");
      }
    },45000);
  }catch(e){erroMidia(e);}
}
$("btnLigar").onclick=()=>ligar(false);
$("btnLigarCam").onclick=()=>ligar(true);
function atenderChamada(call){
  if(chamada||chamadaPendente){try{call.close();}catch(e){}return;}
  chamadaPendente=call;
  // Re-chamada automática depois de uma queda: atende direto, sem tocar.
  if(call.metadata&&call.metadata.reconexao&&
     Date.now()-ultimaChamadaCaiuEm<60000){
    document.querySelector('[data-aba="chamada"]').click();
    aceitarChamada(chamadaComCamera);
    return;
  }
  document.querySelector('[data-aba="chamada"]').click();
  $("chamadaRecebida").classList.remove("escondido");
  const comCamera=!!(call.metadata&&call.metadata.comCamera);
  atualizarPalcoChamada("recebida",comCamera?"Ligando com câmera":"Ligando por voz",
    nomeDoPar()+" está chamando você.");
  som(720,.5);
  clearTimeout(timerChamada);
  timerChamada=setTimeout(()=>{
    if(chamadaPendente===call){
      chamadaPendente=null;
      $("chamadaRecebida").classList.add("escondido");
      try{call.close();}catch(e){}
      atualizarPalcoChamada("idle","Chamada perdida","Você não atendeu a tempo.");
    }
  },45000);
  call.on("close",()=>{
    if(chamadaPendente===call){
      chamadaPendente=null;
      $("chamadaRecebida").classList.add("escondido");
      atualizarPalcoChamada("idle","Chamada encerrada","Seu par desistiu da chamada.");
    }
  });
}
async function aceitarChamada(comCamera){
  const call=chamadaPendente;if(!call)return;
  ["btnAtenderVoz","btnAtenderCam","btnRecusar"].forEach(id=>{$(id).disabled=true;});
  atualizarPalcoChamada("conectando","Conectando",
    comCamera?"Abrindo a câmera…":"Abrindo o microfone…");
  try{
    const temVideo=streamLocal&&streamLocal.getVideoTracks().length>0;
    const stream=streamLocal&&streamLocal.active&&temVideo===!!comCamera?
      streamLocal:await pegarStream(comCamera);
    chamadaPendente=null;chamadaEuLiguei=false;chamadaComCamera=!!comCamera;
    $("chamadaRecebida").classList.add("escondido");
    chamada=call;call.answer(stream);ligarEventosChamada();
    atualizarPalcoChamada("conectando","Conectando",
      "Entrando na chamada com "+nomeDoPar()+"…");
  }catch(e){erroMidia(e);}
  finally{
    ["btnAtenderVoz","btnAtenderCam","btnRecusar"].forEach(id=>{$(id).disabled=false;});
    atualizarBotoesChamada();
  }
}
$("btnAtenderVoz").onclick=()=>aceitarChamada(false);
$("btnAtenderCam").onclick=()=>aceitarChamada(true);
$("btnRecusar").onclick=()=>{
  if(chamadaPendente)try{chamadaPendente.close();}catch(e){}
  chamadaPendente=null;
  $("chamadaRecebida").classList.add("escondido");
  enviar({kind:"chamadaFim"});
  atualizarPalcoChamada("idle","Chamada recusada",
    "Você recusou. Pode ligar de volta quando quiser.");
};
function ligarEventosChamada(){
  if(!chamada)return;
  const atual=chamada;
  atual.on("stream",remoto=>{
    if(chamada!==atual)return;
    clearTimeout(timerChamada);tentativasReligar=0;
    $("videoRemoto").srcObject=remoto;tocarVideo($("videoRemoto"));
    $("palcoChamada").classList.toggle("comVideoRemoto",remoto.getVideoTracks().length>0);
    iniciarDuracaoChamada();monitorarQualidade();
    atualizarPalcoChamada("ativa",
      remoto.getVideoTracks().length?"Em chamada com câmera":"Em chamada de voz",
      "Vocês estão conectados. Nada está sendo gravado.");
  });
  atual.on("close",()=>{
    if(chamada===atual){
      encerrarChamada(true);
      atualizarPalcoChamada("idle","Chamada encerrada","A chamada terminou.");
    }
  });
  atual.on("error",()=>{
    if(chamada===atual)quedaChamada(atual);
  });
  // ICE: primeiro tenta restartIce; se não voltar, quem ligou re-liga
  // sozinho (e o par atende a re-chamada automaticamente).
  try{
    const pc=atual.peerConnection;
    if(pc){
      let timerIce=null;
      pc.addEventListener("iceconnectionstatechange",()=>{
        if(chamada!==atual)return;
        const estado=pc.iceConnectionState;
        if(estado==="connected"||estado==="completed"){
          clearTimeout(timerIce);timerIce=null;return;
        }
        if(estado==="disconnected"){
          atualizarPalcoChamada("conectando","Conexão instável",
            "Tentando segurar a chamada…");
          try{if(pc.restartIce)pc.restartIce();}catch(e){}
          clearTimeout(timerIce);
          timerIce=setTimeout(()=>{
            if(chamada===atual&&pc.iceConnectionState!=="connected"&&
               pc.iceConnectionState!=="completed")quedaChamada(atual);
          },7000);
        }
        if(estado==="failed")quedaChamada(atual);
      });
    }
  }catch(e){}
}
function quedaChamada(atual){
  if(chamada!==atual)return;
  ultimaChamadaCaiuEm=Date.now();
  const euLiguei=chamadaEuLiguei, comCamera=chamadaComCamera;
  pararMonitorQualidade();clearTimeout(timerChamada);
  try{atual.close();}catch(e){}
  chamada=null;
  $("videoRemoto").srcObject=null;
  $("palcoChamada").classList.remove("comVideoRemoto");
  if(euLiguei&&tentativasReligar<3&&salaAtiva){
    tentativasReligar++;
    atualizarPalcoChamada("conectando","Reconectando a chamada",
      "A conexão caiu. Ligando de novo… ("+tentativasReligar+" de 3)");
    clearTimeout(timerReligar);
    timerReligar=setTimeout(()=>{
      if(!chamada&&!chamadaPendente)ligar(comCamera,true);
    },1200*tentativasReligar);
  }else{
    pararDuracaoChamada();
    if(streamLocal)streamLocal.getTracks().forEach(t=>t.stop());
    streamLocal=null;$("videoLocal").srcObject=null;
    atualizarPalcoChamada("erro","Chamada caiu",
      euLiguei?"Não consegui reconectar. Tente ligar de novo — roleta e chat seguem.":
      "A conexão caiu. Aguarde a re-chamada ou ligue de volta.");
  }
}
function encerrarChamada(silencioso){
  clearTimeout(timerChamada);clearTimeout(timerReligar);
  pararDuracaoChamada();pararMonitorQualidade();
  tentativasReligar=0;chamadaEuLiguei=false;
  if(chamada)ultimaChamadaCaiuEm=Date.now();
  if(!silencioso)enviar({kind:"chamadaFim"});
  if(chamada)try{chamada.close();}catch(e){}
  if(chamadaPendente)try{chamadaPendente.close();}catch(e){}
  chamada=null;chamadaPendente=null;
  if(streamLocal)streamLocal.getTracks().forEach(t=>t.stop());
  streamLocal=null;
  if($("videoRemoto"))$("videoRemoto").srcObject=null;
  if($("videoLocal"))$("videoLocal").srcObject=null;
  if($("palcoChamada"))$("palcoChamada").classList.remove("comVideoRemoto");
  if($("chamadaRecebida"))$("chamadaRecebida").classList.add("escondido");
  if($("palcoChamada"))atualizarPalcoChamada("idle","Pronto para ligar",
    silencioso?"Escolha voz ou câmera.":"Chamada encerrada.");
}
$("btnDesligar").onclick=()=>encerrarChamada(false);
$("btnMudo").onclick=()=>{
  if(!streamLocal){$("statusChamada").textContent="Nenhuma chamada ativa pra mutar.";return;}
  const faixa=streamLocal.getAudioTracks()[0];
  if(faixa){
    faixa.enabled=!faixa.enabled;
    $("statusChamada").textContent=faixa.enabled?"Microfone ligado.":"Você está mudo.";
    atualizarBotoesChamada();
  }
};
$("btnCamera").onclick=()=>{
  if(!streamLocal||!streamLocal.getVideoTracks().length){
    $("statusChamada").textContent=
      "Esta chamada está só em voz. Desligue e ligue com câmera se quiser vídeo.";
    return;
  }
  const faixa=streamLocal.getVideoTracks()[0];
  faixa.enabled=!faixa.enabled;
  $("statusChamada").textContent=faixa.enabled?"Câmera ligada.":"Câmera desligada. A voz continua.";
  atualizarBotoesChamada();
};

// ---------- jogos sincronizados ----------
const PPT_NOME={pedra:"✊ Pedra",papel:"✋ Papel",tesoura:"✌️ Tesoura"};
document.querySelectorAll("[data-ppt]").forEach(btn=>{
  btn.onclick=()=>{
    const jogos=garantirJogos(state);
    if(jogos.ppt.escolhas[me])return; // já escolheu nesta rodada
    mutar(s=>{
      const j=garantirJogos(s);
      j.ppt.escolhas[me]=btn.dataset.ppt;
      j.ppt.updatedAt=Date.now();
      fecharRodadaPPT(j.ppt);
    });
    som(520,.18);
  };
});
$("btnVelhaNova").onclick=()=>{
  mutar(s=>{
    const j=garantirJogos(s);
    j.velha.partida++;
    j.velha.tabuleiro=[null,null,null,null,null,null,null,null,null];
    j.velha.updatedAt=Date.now();
  });
  som(440,.18);
};
function jogarVelha(i){
  const jogos=garantirJogos(state);
  if(vencedorVelha(jogos.velha.tabuleiro))return;
  if(jogos.velha.tabuleiro[i]!==null&&jogos.velha.tabuleiro[i]!==undefined)return;
  if(vezVelha(jogos.velha)!==me)return;
  mutar(s=>{
    const j=garantirJogos(s);
    if(vencedorVelha(j.velha.tabuleiro)||vezVelha(j.velha)!==me)return;
    if(j.velha.tabuleiro[i]!==null&&j.velha.tabuleiro[i]!==undefined)return;
    j.velha.tabuleiro[i]=me;
    j.velha.updatedAt=Date.now();
    fecharPartidaVelha(j.velha);
  });
  som(620,.15);
}
function nomeJogador(i){return (state.nomes&&state.nomes[i])||(i===me?"Você":"Seu par");}
function renderJogos(){
  const jogos=garantirJogos(state);
  // Pedra-papel-tesoura: a escolha do par fica escondida até os dois jogarem.
  const ppt=jogos.ppt, placarPPT=placarDeHistorico(ppt.historico);
  $("pptPlacar").textContent=nomeJogador(0)+" "+placarPPT[0]+" × "+placarPPT[1]+" "+nomeJogador(1);
  const minha=ppt.escolhas[me], dele=ppt.escolhas[1-me];
  $("pptStatus").textContent=!minha?
    "Rodada "+ppt.rodada+": escolha a sua. "+(dele?"Seu par já escolheu 👀":"Seu par ainda não escolheu."):
    "Você escolheu "+PPT_NOME[minha]+". "+
    (dele?"Revelando…":"Aguardando seu par escolher…");
  document.querySelectorAll("[data-ppt]").forEach(btn=>{
    btn.disabled=!!minha;
    btn.classList.toggle("escolhido",btn.dataset.ppt===minha);
  });
  const ultimo=ppt.historico[ppt.historico.length-1];
  $("pptUltimo").textContent=ultimo?
    "Rodada "+ultimo.rodada+": "+nomeJogador(0)+" "+PPT_NOME[ultimo.escolhas[0]]+
    " × "+PPT_NOME[ultimo.escolhas[1]]+" "+nomeJogador(1)+" — "+
    (ultimo.vencedor===-1?"empate!":nomeJogador(ultimo.vencedor)+" venceu 🎉"):"";
  // Jogo da velha
  const velha=jogos.velha, placarVelha=placarDeHistorico(velha.historico);
  $("velhaPlacar").textContent=nomeJogador(0)+" "+placarVelha[0]+" × "+placarVelha[1]+" "+nomeJogador(1);
  const fim=vencedorVelha(velha.tabuleiro);
  const meuSimbolo=me===0?"✕":"○", simboloPar=me===0?"○":"✕";
  $("velhaStatus").textContent=fim?
    (fim.vencedor===-1?"Empate! Toque em Nova partida.":
     fim.vencedor===me?"Você venceu 🎉 Toque em Nova partida.":
     nomeJogador(fim.vencedor)+" venceu. Toque em Nova partida."):
    vezVelha(velha)===me?
      "Sua vez ("+meuSimbolo+"). Toque numa casa vazia.":
      "Vez de "+nomeJogador(1-me)+" ("+simboloPar+")…";
  const grade=$("velhaGrade");grade.innerHTML="";
  velha.tabuleiro.forEach((casa,i)=>{
    const btn=document.createElement("button");
    btn.className="velhaCasa"+(casa===0?" x":casa===1?" o":"")+
      (fim&&fim.linha.includes(i)?" venceu":"");
    btn.textContent=casa===0?"✕":casa===1?"○":"";
    btn.disabled=!!fim||casa!==null&&casa!==undefined||vezVelha(velha)!==me;
    btn.setAttribute("aria-label","Casa "+(i+1)+
      (casa===0?", X":casa===1?", O":", vazia"));
    btn.onclick=()=>jogarVelha(i);
    grade.appendChild(btn);
  });
  $("btnVelhaNova").textContent=fim?"Nova partida":"Reiniciar partida";
}

// ---------- render ----------
function render(){
  if(!state)return;
  $("codigoSala").textContent=state.code;
  const n0=state.nomes[0]||"Jogador 1",n1=state.nomes[1]||"aguardando par…";
  $("nomesSala").textContent=n0+"  ·  "+n1;
  if(!chamada&&!chamadaPendente)
    atualizarPalcoChamada(estadoVisualChamada==="erro"?"erro":"idle",
      estadoVisualChamada==="erro"?$("rotuloChamada").textContent:"Pronto para ligar",
      $("statusChamada").textContent||"Escolha voz ou câmera.");
  desenharRoleta();renderEditor();renderJogos();
  const ativas=fatiasAtivas(state), emGiro=girando();
  $("btnGirar").disabled=emGiro||ativas.length<2||ativas.length>MAX_ATIVAS;
  $("btnGirar").textContent=emGiro?"Roleta girando…":"Girar a roleta";
  $("statusRoleta").textContent=emGiro?
    (state.giro.por===me?"Você girou. Seu par está vendo a mesma roleta.":
      (state.nomes[state.giro.por]||"Seu par")+" girou. Você está vendo a mesma roleta."):
    ativas.length<2?"Escrevam e marquem pelo menos 2 fatias pra girar.":
    ativas.length+" fatias prontas. Qualquer um dos dois pode girar.";
  if(state.resultado&&!emGiro){
    $("resultado").classList.remove("escondido");
    $("resultadoTexto").textContent=state.resultado.texto;
    $("resultadoPor").textContent="Giro de "+(state.nomes[state.resultado.por]||"jogador");
  }else $("resultado").classList.add("escondido");

  const recebidas=state.chat.filter(m=>m.de!==me).length;
  const naoVistas=Math.max(0,recebidas-chatVisto);
  $("chatBadge").textContent=naoVistas;
  $("chatBadge").classList.toggle("escondido",
    !naoVistas||!$("aba-chat").classList.contains("escondido"));
  if(!$("aba-chat").classList.contains("escondido"))chatVisto=recebidas;
  $("chatMsgs").innerHTML=state.chat.length?state.chat.map(m=>
    '<div class="msg'+(m.de===me?" eu":"")+(fotoValida(m.foto)?" comFoto":"")+'"><small>'+esc(m.nome)+"</small>"+
    (fotoValida(m.foto)?
      '<img class="fotoChat" src="'+m.foto+'" alt="Foto enviada" data-foto-id="'+esc(m.id)+'">':
      m.temFoto?'<span class="fotoAguardando">Foto aguardando sincronizar…</span>':"")+
    (audioValido(m.audio)?
      '<span class="audioMsg"><button class="audioPlay" data-audio-play="'+esc(m.id)+
      '" aria-label="Ouvir áudio">'+(tocandoId===m.id&&!tocador.paused?"❚❚":"▶")+
      '</button><span class="audioOnda"><span class="audioProgresso" data-audio-barra="'+
      esc(m.id)+'"></span></span><span class="audioDuracao" data-audio-tempo="'+esc(m.id)+
      '" data-duracao="'+(Number(m.duracaoAudio)||0)+'">'+
      formatarTempoAudio(m.duracaoAudio)+"</span></span>":
      m.temAudio?'<span class="fotoAguardando">Áudio aguardando sincronizar…</span>':"")+
    (m.texto?'<span class="msgTexto">'+esc(m.texto)+"</span>":"")+
    (m.de===me?'<span class="msgStatus">'+
    (m.status==="entregue"?"✓✓ entregue":"◷ enviando")+"</span>":"")+"</div>"
  ).join(""):'<p class="sub chatVazio">Nenhuma mensagem ainda.</p>';
  ($("chatMsgs").querySelectorAll?$("chatMsgs").querySelectorAll("[data-foto-id]"):[]).forEach(img=>{
    img.onclick=()=>{
      const m=state.chat.find(x=>x.id===img.dataset.fotoId);
      if(m)abrirFoto(m.foto);
    };
  });
  ($("chatMsgs").querySelectorAll?$("chatMsgs").querySelectorAll("[data-audio-play]"):[]).forEach(btn=>{
    btn.onclick=()=>tocarAudioMsg(btn.dataset.audioPlay);
  });
  $("chatMsgs").scrollTop=$("chatMsgs").scrollHeight;
}

(function retomarSessao(){
  const sessao=lerSessao();if(!sessao)return;
  if(salaUrl&&normalizarCodigo(salaUrl)!==sessao.code)return;
  meuNome=sessao.nome;$("nome").value=meuNome;
  state=sessao.state;entradaNova=false;
  iniciarSala(sessao.code,sessao.me,true);
})();
}
