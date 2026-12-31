// Depois da Meia-Noite v2.3 — roleta + chat + chamada + jogos.
// Sala privada para 2 pessoas ou 4 pessoas (2 casais), malha PeerJS/WebRTC.
"use strict";
const PREFIXO = "dmn-meianoite-";
const MAX_FATIAS = 24;
const MAX_ATIVAS = 12;

function novaFatia(id, texto, ativa, ordem, actor, agora) {
  return { id, texto: texto || "", ativa: ativa !== false, apagada: false,
    ordem: ordem || 0, actor: actor || 0, criadoEm: agora || Date.now(),
    updatedAt: agora || Date.now(), revItem: 1 };
}
function capacidadeValida(c){return c===2||c===4?c:2;}
function estadoInicial(code, nomeHost, comFatias, capacidade) {
  const agora = Date.now();
  return {
    v: 4, code, seq: 1, rev: [0, 0, 0, 0], updatedAt: agora, actor: 0,
    capacidade: capacidadeValida(capacidade||2),
    capacidadeDefinida: !!capacidade,
    nomes: [nomeHost==null?"Jogador 1":nomeHost, "", "", ""],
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
  const r=Array.isArray(state.rev)?state.rev:[state.seq||0];
  return [r[0]||0,r[1]||0,r[2]||0,r[3]||0];
}
function migrarEstado(state){
  if(!state)return state;
  if(state.v===3){
    state=Object.assign({},state,{v:4,capacidade:2,capacidadeDefinida:true,
      rev:revDe(state),nomes:[0,1,2,3].map(i=>(state.nomes||[])[i]||"")});
  }
  if(state.v===4){
    state.capacidade=capacidadeValida(state.capacidade);
    state.rev=revDe(state);
    state.nomes=[0,1,2,3].map(i=>(state.nomes||[])[i]||"");
  }
  return state;
}
function pontuacaoEstado(state) {
  if (!state) return -1;
  const r = revDe(state);
  return Math.max(state.seq||0, r[0]+r[1]+r[2]+r[3]);
}
function compararEstados(a,b) {
  if (!a) return -1; if (!b) return 1;
  const p = pontuacaoEstado(a)-pontuacaoEstado(b); if (p) return p>0?1:-1;
  const t = (a.updatedAt||0)-(b.updatedAt||0); if (t) return t>0?1:-1;
  return (a.actor||0)===(b.actor||0)?0:((a.actor||0)>(b.actor||0)?1:-1);
}
function revDomina(a,b) {
  const ra=revDe(a), rb=revDe(b);
  return ra.every((v,i)=>v>=rb[i]) && ra.some((v,i)=>v>rb[i]);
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
  m.rev=[0,1,2,3].map(i=>Math.max(rl[i],rr[i]));
  m.capacidadeDefinida=!!(local.capacidadeDefinida||remoto.capacidadeDefinida);
  m.capacidade=m.capacidadeDefinida?
    Math.min(capacidadeValida(local.capacidade),capacidadeValida(remoto.capacidade)):
    capacidadeValida(novo.capacidade);
  m.seq=Math.max(local.seq||0,remoto.seq||0);
  m.updatedAt=Math.max(local.updatedAt||0,remoto.updatedAt||0);
  m.nomes=[0,1,2,3].map(i=>novo.nomes[i]||velho.nomes[i]||"");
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
  local=migrarEstado(local); remoto=migrarEstado(remoto);
  if (!local || !remoto || remoto.v!==4 || remoto.code!==local.code) return local;
  // Provisório (quem entrou sem saber o tamanho) nunca vence o definido.
  if (!!local.capacidadeDefinida!==!!remoto.capacidadeDefinida)
    return mesclarEstados(local,remoto);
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
  if(!sessao||!codigoValido(sessao.code)||![0,1,2,3].includes(sessao.me)) return false;
  if(!sessao.state||![3,4].includes(sessao.state.v)||sessao.state.code!==sessao.code||!sessao.nome) return false;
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
  let txt="Entra na minha sala do Depois da Meia-Noite 🌙 (2 ou 4 pessoas)\nCódigo da sala: "+code+
    "\nAbre o aplicativo, toca em Entrar na sala e digita esse código.";
  if(url) txt+="\n"+url;
  return txt;
}

// ---------- jogos sincronizados: pedra-papel-tesoura + jogo da velha ----------
// Placar derivado do histórico (união por rodada/partida no merge), então
// os dois celulares convergem sem contar ponto duas vezes.
function jogosIniciais() {
  return {
    ppt:{rodada:1,escolhas:[null,null,null,null],participantes:[],historico:[],updatedAt:0},
    velha:{partida:1,tabuleiro:[null,null,null,null,null,null,null,null,null],
      historico:[],updatedAt:0},
    memoria:memoriaInicial(),
    moeda:moedaInicial(),
    bombas:bombasInicial()
  };
}
function garantirJogos(state) {
  if (!state.jogos) state.jogos=jogosIniciais();
  if (!state.jogos.ppt) state.jogos.ppt=jogosIniciais().ppt;
  if (!state.jogos.velha) state.jogos.velha=jogosIniciais().velha;
  if (!state.jogos.memoria) state.jogos.memoria=memoriaInicial();
  if (!state.jogos.moeda) state.jogos.moeda=moedaInicial();
  if (!state.jogos.bombas) state.jogos.bombas=bombasInicial();
  const mem=state.jogos.memoria;
  if(!Array.isArray(mem.cartas))mem.cartas=[];
  if(!mem.pares||typeof mem.pares!=="object")mem.pares={};
  if(!Array.isArray(mem.viradas))mem.viradas=[];
  if(!Array.isArray(mem.participantes))mem.participantes=[];
  if(!Array.isArray(mem.historico))mem.historico=[];
  if(!Array.isArray(state.jogos.moeda.historico))state.jogos.moeda.historico=[];
  const bom=state.jogos.bombas;
  if(!Array.isArray(bom.colocacoes))bom.colocacoes=[{},{}];
  bom.colocacoes=[0,1].map(t=>(bom.colocacoes[t]&&typeof bom.colocacoes[t]==="object")?bom.colocacoes[t]:{});
  if(!Array.isArray(bom.reveladas))bom.reveladas=[[],[]];
  bom.reveladas=[0,1].map(t=>Array.isArray(bom.reveladas[t])?bom.reveladas[t]:[]);
  if(!Array.isArray(bom.historico))bom.historico=[];
  const ppt=state.jogos.ppt;
  ppt.escolhas=[0,1,2,3].map(i=>(ppt.escolhas||[])[i]||null);
  if(!Array.isArray(ppt.participantes))ppt.participantes=[];
  return state.jogos;
}
const PPT_GANHA_DE={pedra:"tesoura",papel:"pedra",tesoura:"papel"};
function vencedorPPT(a,b) {
  if (!PPT_GANHA_DE[a]||!PPT_GANHA_DE[b]) return null;
  if (a===b) return -1;
  return PPT_GANHA_DE[a]===b?0:1;
}
function placarDeHistorico(historico) {
  const p=[0,0,0,0];
  (historico||[]).forEach(h=>{
    const vs=Array.isArray(h.vencedores)?h.vencedores:
      (h.vencedor>=0?[h.vencedor]:[]);
    vs.forEach(v=>{if(v>=0&&v<4)p[v]++;});
  });
  return p;
}
function vencedoresPPT(escolhas,participantes){
  const tipos=[...new Set(participantes.map(i=>escolhas[i]).filter(Boolean))];
  if(tipos.length!==2)return [];
  const ganhador=PPT_GANHA_DE[tipos[0]]===tipos[1]?tipos[0]:tipos[1];
  return participantes.filter(i=>escolhas[i]===ganhador);
}
function fecharRodadaPPT(ppt) {
  ppt.escolhas=[0,1,2,3].map(i=>(ppt.escolhas||[])[i]||null);
  let participantes=(ppt.participantes&&ppt.participantes.length)?
    ppt.participantes.filter(i=>i>=0&&i<4):[0,1];
  if (participantes.length>=2&&participantes.every(i=>ppt.escolhas[i])&&
      !ppt.historico.some(h=>h.rodada===ppt.rodada)) {
    const vencedores=vencedoresPPT(ppt.escolhas,participantes);
    ppt.historico.push({rodada:ppt.rodada,escolhas:ppt.escolhas.slice(),
      participantes:participantes.slice(),vencedores,
      vencedor:vencedores.length===1?vencedores[0]:-1});
    ppt.historico.sort((a,b)=>a.rodada-b.rodada);
    ppt.rodada++; ppt.escolhas=[null,null,null,null]; ppt.participantes=[];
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
  const escolhas=[0,1,2,3].map(i=>{
    const va=(a.rodada===rodada)?a.escolhas[i]:null;
    const vb=(b.rodada===rodada)?b.escolhas[i]:null;
    if (va&&vb&&va!==vb) return novo.escolhas[i];
    return va||vb||null;
  });
  const participantes=[...new Set([]
    .concat(a.rodada===rodada?(a.participantes||[]):[])
    .concat(b.rodada===rodada?(b.participantes||[]):[])
    .concat(escolhas.map((e,i)=>e?i:-1).filter(i=>i>=0)))].sort();
  const ppt={rodada,escolhas,participantes,historico,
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
function uniaoHistorico(a,b,chave) {
  const por={};
  (a||[]).concat(b||[]).forEach(h=>{
    if (!por[h[chave]]||JSON.stringify(h)<JSON.stringify(por[h[chave]])) por[h[chave]]=h;
  });
  return Object.values(por).sort((x,y)=>x[chave]-y[chave]);
}

// ---------- memória: pares de cartas, turno de cada um ----------
const MEMORIA_SIMBOLOS=["🌙","⭐","💜","🔥","🌹","🍓","🎧","🦋"];
function embaralharMemoria(rnd) {
  rnd=rnd||Math.random;
  const cartas=MEMORIA_SIMBOLOS.concat(MEMORIA_SIMBOLOS);
  for (let i=cartas.length-1;i>0;i--) {
    const j=Math.floor(rnd()*(i+1));
    const t=cartas[i]; cartas[i]=cartas[j]; cartas[j]=t;
  }
  return cartas;
}
function memoriaInicial() {
  return {partida:0,cartas:[],pares:{},viradas:[],resolveEm:0,vez:0,
    participantes:[],historico:[],updatedAt:0};
}
function placarMemoria(mem) {
  const p=[0,0,0,0];
  Object.values(mem.pares||{}).forEach(d=>{if(d>=0&&d<4)p[d]++;});
  return p.map(n=>n/2); // pares guarda as 2 cartas de cada par
}
function fecharPartidaMemoria(mem) {
  if (!mem.partida||Object.keys(mem.pares||{}).length<16) return false;
  if (mem.historico.some(h=>h.partida===mem.partida)) return false;
  const placar=placarMemoria(mem), maior=Math.max.apply(null,placar);
  mem.historico.push({partida:mem.partida,placar,
    vencedores:placar.map((n,i)=>n===maior&&n>0?i:-1).filter(i=>i>=0)});
  mem.historico.sort((a,b)=>a.partida-b.partida);
  return true;
}
function mesclarMemoria(a,b) {
  a=a||memoriaInicial(); b=b||memoriaInicial();
  const historico=uniaoHistorico(a.historico,b.historico,"partida");
  const partida=Math.max(a.partida||0,b.partida||0);
  const novo=(b.updatedAt||0)>(a.updatedAt||0)?b:a;
  const base=novo.partida===partida?novo:(a.partida===partida?a:b);
  const pares={};
  [a,b].forEach(m=>{
    if (m.partida===partida)
      Object.entries(m.pares||{}).forEach(([k,v])=>{if(!(k in pares))pares[k]=v;});
  });
  const mem={partida,cartas:(base.cartas||[]).slice(),pares,
    viradas:(base.viradas||[]).slice(),resolveEm:base.resolveEm||0,
    vez:base.vez||0,participantes:(base.participantes||[]).slice(),
    historico,updatedAt:Math.max(a.updatedAt||0,b.updatedAt||0)};
  fecharPartidaMemoria(mem);
  return mem;
}

// ---------- cara ou coroa: mesma moeda girando pra todo mundo ----------
function moedaInicial() { return {rodada:1,giro:null,historico:[],updatedAt:0}; }
function fecharMoeda(moeda,agora) {
  const g=moeda.giro;
  if (!g||(agora||Date.now())<g.inicio+g.duracao) return false;
  if (moeda.historico.some(h=>h.rodada===g.rodada)) return false;
  moeda.historico.push({rodada:g.rodada,resultado:g.resultado,por:g.por});
  moeda.historico.sort((a,b)=>a.rodada-b.rodada);
  return true;
}
function placarMoeda(historico) {
  const p={cara:0,coroa:0};
  (historico||[]).forEach(h=>{if(p[h.resultado]!==undefined)p[h.resultado]++;});
  return p;
}
function mesclarMoeda(a,b) {
  a=a||moedaInicial(); b=b||moedaInicial();
  const historico=uniaoHistorico(a.historico,b.historico,"rodada");
  const giro=[a.giro,b.giro].filter(Boolean)
    .sort((x,y)=>y.inicio-x.inicio)[0]||null;
  const moeda={rodada:Math.max(a.rodada||1,b.rodada||1,giro?giro.rodada:1),
    giro,historico,updatedAt:Math.max(a.updatedAt||0,b.updatedAt||0)};
  fecharMoeda(moeda);
  return moeda;
}

// ---------- bombas: 3 escondidas por equipe; clicou nas 3 do outro, perdeu ----------
// A 2, cada pessoa é uma equipe; a 4, casal contra casal (igual à velha).
const BOMBAS_CASAS=16, BOMBAS_POR_EQUIPE=3;
function bombasInicial() {
  return {partida:1,colocacoes:[{},{}],reveladas:[[],[]],historico:[],updatedAt:0};
}
function bombasDe(jogo,equipe) {
  const col=(jogo.colocacoes||[])[equipe]||{};
  return Object.keys(col).filter(k=>col[k]&&col[k].bomba)
    .sort((x,y)=>(col[x].em||0)-(col[y].em||0))
    .slice(0,BOMBAS_POR_EQUIPE).map(Number);
}
function bombasProntas(jogo) {
  return bombasDe(jogo,0).length>=BOMBAS_POR_EQUIPE&&
    bombasDe(jogo,1).length>=BOMBAS_POR_EQUIPE;
}
function bombasAchadas(jogo,tabuleiro) {
  const bombas=bombasDe(jogo,tabuleiro);
  return (jogo.reveladas[tabuleiro]||[]).filter(i=>bombas.includes(i)).length;
}
function vencedorBombas(jogo) {
  // Quem clicou nas 3 bombas do tabuleiro do outro perde: vence o dono dele.
  if (bombasAchadas(jogo,0)>=BOMBAS_POR_EQUIPE) return 0;
  if (bombasAchadas(jogo,1)>=BOMBAS_POR_EQUIPE) return 1;
  return null;
}
function vezBombas(jogo) {
  const starter=((jogo.partida||1)-1)%2;
  const cliques=(jogo.reveladas[0]||[]).length+(jogo.reveladas[1]||[]).length;
  return (starter+cliques)%2;
}
function fecharPartidaBombas(jogo) {
  const v=vencedorBombas(jogo);
  if (v===null||jogo.historico.some(h=>h.partida===jogo.partida)) return false;
  jogo.historico.push({partida:jogo.partida,vencedor:v});
  jogo.historico.sort((a,b)=>a.partida-b.partida);
  return true;
}
function mesclarBombas(a,b) {
  a=a||bombasInicial(); b=b||bombasInicial();
  const historico=uniaoHistorico(a.historico,b.historico,"partida");
  const partida=Math.max(a.partida||1,b.partida||1);
  const colocacoes=[0,1].map(equipe=>{
    const col={};
    [a,b].forEach(jogo=>{
      if (jogo.partida!==partida) return;
      Object.entries((jogo.colocacoes||[])[equipe]||{}).forEach(([k,v])=>{
        if (!col[k]||(v.em||0)>(col[k].em||0)||
            ((v.em||0)===(col[k].em||0)&&JSON.stringify(v)>JSON.stringify(col[k])))
          col[k]=v;
      });
    });
    return col;
  });
  const reveladas=[0,1].map(t=>[...new Set([]
    .concat(a.partida===partida?(a.reveladas[t]||[]):[])
    .concat(b.partida===partida?(b.reveladas[t]||[]):[]))]
    .sort((x,y)=>x-y).slice(0,BOMBAS_CASAS));
  const jogo={partida,colocacoes,reveladas,historico,
    updatedAt:Math.max(a.updatedAt||0,b.updatedAt||0)};
  fecharPartidaBombas(jogo);
  return jogo;
}
function mesclarJogos(a,b) {
  a=a||jogosIniciais(); b=b||jogosIniciais();
  return {ppt:mesclarPPT(a.ppt,b.ppt),velha:mesclarVelha(a.velha,b.velha),
    memoria:mesclarMemoria(a.memoria,b.memoria),
    moeda:mesclarMoeda(a.moeda,b.moeda),
    bombas:mesclarBombas(a.bombas,b.bombas)};
}

if (typeof module!=="undefined" && typeof document==="undefined") {
  module.exports={MAX_FATIAS,MAX_ATIVAS,novaFatia,estadoInicial,fatiasVisiveis,fatiasAtivas,
    aplicarEstado,mesclarEstados,compararEstados,revDomina,idLugarSala,atrasoReconexao,
    normalizarCodigo,codigoValido,gerarCodigo,sessaoValida,calcularGiro,finalizarGiro,
    mesclarChat,pendentesChat,textoConvite,migrarEstado,capacidadeValida,vencedoresPPT,fotoValida,estadoParaEnviar,
    dimensionarFoto,proximoBitrate,audioValido,mimeAudioPreferido,
    formatarTempoAudio,MAX_AUDIO_SEG,jogosIniciais,garantirJogos,
    vencedorPPT,placarDeHistorico,fecharRodadaPPT,mesclarPPT,
    vencedorVelha,vezVelha,fecharPartidaVelha,mesclarVelha,mesclarJogos,
    MEMORIA_SIMBOLOS,embaralharMemoria,memoriaInicial,placarMemoria,
    fecharPartidaMemoria,mesclarMemoria,moedaInicial,fecharMoeda,placarMoeda,
    mesclarMoeda,BOMBAS_CASAS,BOMBAS_POR_EQUIPE,bombasInicial,bombasDe,
    bombasProntas,bombasAchadas,vencedorBombas,vezBombas,fecharPartidaBombas,
    mesclarBombas};
}

if (typeof document!=="undefined") {
const $=id=>document.getElementById(id);
function tocarVideo(el){try{const pr=el.play();if(pr&&pr.catch)pr.catch(()=>{});}catch(e){}}
let me=0, meuNome=localStorage.getItem("dmn-nome")||"", state=null;
let peer=null, tentativa=0, timerConexao=null;
let salaAtiva=false, geracaoConexao=0, timerReconectar=null;
let timerPendente=null, entradaNova=false, entradaInicio=0;
let wakeLockWeb=null, lugarJaAbriu=false, chatVisto=0, assinaturaEditor="";
let streamLocal=null, timerChamada=null;
let timerDuracaoChamada=null, inicioChamada=0, estadoVisualChamada="idle";
let chamadaEuLiguei=false, chamadaComCamera=false, timerQualidade=null;
let bitrateVideo=1500000, statsAnterior=null;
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
  verificarServidor();
};
function presenca(txt,on){
  $("presenca").textContent=txt;
  $("presenca").classList.toggle("on",!!on);
}
let verificacaoServidor=0;
function verificarServidor(){
  if(salaAtiva)return;
  const minha=++verificacaoServidor;
  if(typeof fetch!=="function"){presenca("pronto pra conectar",true);return;}
  presenca("verificando conexão…",false);
  const ctrl=("AbortController" in window)?new AbortController():null;
  const limite=ctrl?setTimeout(()=>ctrl.abort(),8000):null;
  fetch("https://0.peerjs.com/peerjs/id",{cache:"no-store",
    signal:ctrl?ctrl.signal:undefined})
    .then(r=>{
      if(limite)clearTimeout(limite);
      if(salaAtiva||minha!==verificacaoServidor)return;
      if(r.ok)presenca("servidor online ●",true);
      else presenca("servidor fora do ar — tente de novo",false);
    })
    .catch(()=>{
      if(limite)clearTimeout(limite);
      if(salaAtiva||minha!==verificacaoServidor)return;
      presenca("sem conexão — confira a internet",false);
    });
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
    return s&&[3,4].includes(s.v)&&s.code===code?migrarEstado(s):null;
  }catch(e){return null;}
}
function lerSessao(){
  try{
    const s=JSON.parse(localStorage.getItem("dmn-session"));
    return sessaoValida(s,Date.now())?s:null;
  }catch(e){return null;}
}
const conns=new Map(); // lugar -> DataConnection (malha: todos com todos)
const ultimoPingPorLugar={};
const ultimaTentativaPorLugar={};
function lugaresSala(){
  const cap=state&&state.capacidadeDefinida?capacidadeValida(state.capacidade):4;
  return [0,1,2,3].filter(i=>i<cap&&i!==me);
}
function onlineLugares(){
  return [...conns.entries()].filter(([,c])=>c&&c.open).map(([i])=>i);
}
function algumOnline(){return onlineLugares().length>0;}
function atualizarPresenca(){
  if(!salaAtiva)return;
  const cap=state&&state.capacidadeDefinida?capacidadeValida(state.capacidade):4;
  const online=1+onlineLugares().length;
  presenca(online+" de "+cap+" online"+(online>1?" ●":" — aguardando…"),online>1);
}
function lugarDoPeerId(id){
  const m=String(id||"").match(/-(\d)$/);
  return m?Number(m[1]):-1;
}
function enviarPara(lugar,msg){
  try{const c=conns.get(lugar);if(c&&c.open){c.send(msg);return true;}}catch(e){}
  return false;
}
function enviar(msg){
  let ok=false;
  for(const lugar of onlineLugares())ok=enviarPara(lugar,msg)||ok;
  return ok;
}
function enviarEstado(){enviar({kind:"state",state:estadoParaEnviar(state)});salvar();}
function pedirFotosFaltantes(){
  const faltam=(state.chat||[]).filter(m=>m.de!==me&&
    ((m.temFoto&&!fotoValida(m.foto))||(m.temAudio&&!audioValido(m.audio))))
    .map(m=>m.id);
  if(faltam.length)enviar({kind:"pedirFotos",ids:faltam});
}
function reenviarPendentes(){
  if(!state||!algumOnline())return;
  const pend=pendentesChat(state.chat,me);
  if(pend.length)enviar({kind:"chatFila",msgs:pend});
  enviarEstado();
}
function mutar(fn){
  fn(state);
  if(!Array.isArray(state.rev))state.rev=[0,0,0,0];
  state.rev[me]=(state.rev[me]||0)+1;
  state.seq=Math.max(state.seq||0,pontuacaoEstado(state))+1;
  state.updatedAt=Date.now(); state.actor=me;
  enviarEstado(); render();
}
function receber(msg,de){
  if(!msg||!state)return;
  if(de>=0)ultimoPingPorLugar[de]=Date.now();
  if(msg.kind==="ping"){atualizarPresenca();return;}
  if(msg.kind==="ausente"){atualizarPresenca();return;}
  if(msg.kind==="voltou"){atualizarPresenca();enviarEstado();return;}
  if(msg.kind==="salaCheia"){
    const cap=capacidadeValida(msg.capacidade);
    sairDaSala("Sala cheia: essa sala é pra "+cap+" pessoas. Peça um convite de uma sala de 4.");
    return;
  }
  if(msg.kind==="chamadaEntrando"){aoEntrarNaChamada(de,msg);return;}
  if(msg.kind==="chamadaRecusada"){aoRecusaremChamada(de);return;}
  if(msg.kind==="chamadaFim"){aoSairDaChamada(de);return;}
  if(msg.kind==="saiu"){
    atualizarPresenca();
    $("statusConvite").textContent=((state.nomes[de]||"Alguém"))+
      " saiu da sala. A roleta continua salva aqui.";
    return;
  }
  if(msg.kind==="ola"){
    if(de>=0&&de<4&&msg.nome&&state.nomes[de]!==msg.nome)
      mutar(s=>{s.nomes[de]=msg.nome;});
    atualizarPresenca();
    return;
  }
  if(msg.kind==="pedirEstado"){enviarEstado();reenviarPendentes();return;}
  if(msg.kind==="pedirFotos"){
    const msgs=(state.chat||[]).filter(m=>(msg.ids||[]).includes(m.id)&&
      (fotoValida(m.foto)||audioValido(m.audio)));
    if(msgs.length)enviarPara(de,{kind:"chatFila",msgs});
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
    enviarPara(de,{kind:"chatAck",ids:msgs.map(m=>m.id)});enviarEstado();
    return;
  }
  if(msg.kind==="state"){
    if(!msg.state||![3,4].includes(msg.state.v)){
      presenca("alguém precisa atualizar o app",false);
      $("statusConvite").textContent="Alguém está numa versão antiga. Peça pra atualizar pra v2.3.3 e entrar de novo.";
      return;
    }
    const antes=state, aplicado=aplicarEstado(state,msg.state);
    const idsPar=(msg.state.chat||[]).filter(m=>m.de!==me&&m.id&&
      (!m.temFoto||fotoValida(m.foto)||
       (antes.chat||[]).some(x=>x.id===m.id&&fotoValida(x.foto)))&&
      (!m.temAudio||audioValido(m.audio)||
       (antes.chat||[]).some(x=>x.id===m.id&&audioValido(x.audio)))).map(m=>m.id);
    if(idsPar.length)enviarPara(de,{kind:"chatAck",ids:idsPar});
    if(aplicado!==antes){
      state=aplicado;salvar();render();
      if(compararEstados(state,msg.state)!==0||
         JSON.stringify(state.rev)!==JSON.stringify(revDe(msg.state)))enviarEstado();
    }else if(compararEstados(state,msg.state)>0)enviarEstado();
    // Se a sala é de 2 e eu peguei lugar 3/4 provisório, saio.
    if(state.capacidadeDefinida&&me>=capacidadeValida(state.capacidade)){
      sairDaSala("Sala cheia: essa sala é pra "+capacidadeValida(state.capacidade)+" pessoas.");
      return;
    }
    atualizarPresenca();
    pedirFotosFaltantes();
  }
}
setInterval(()=>{
  if(!salaAtiva||!state)return;
  enviar({kind:"ping"});
  if(algumOnline()&&pendentesChat(state.chat,me).length)reenviarPendentes();
  // Fecha conexões sem sinal e tenta completar a malha.
  for(const [lugar,c] of [...conns.entries()]){
    if(c&&c.open&&ultimoPingPorLugar[lugar]&&
       Date.now()-ultimoPingPorLugar[lugar]>30000){
      conns.delete(lugar);try{c.close();}catch(e){}
    }
  }
  atualizarPresenca();
  conectarTodos();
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
    if(!salaAtiva)return;
    if(!peer||peer.destroyed||peer.disconnected||!peer.open)criarPeerDoLugar();
    else conectarTodos();
  },atraso);
}
function reconectarAgora(){
  if(!salaAtiva)return;
  tentativa=0;
  if(timerReconectar){clearTimeout(timerReconectar);timerReconectar=null;}
  if(algumOnline()){
    enviar({kind:"voltou"});enviar({kind:"ping"});
    atualizarPresenca();conectarTodos();return;
  }
  presenca("voltando pra sala…",false);
  if(!peer||peer.destroyed)criarPeerDoLugar();
  else if(peer.disconnected){
    try{peer.reconnect();}catch(e){criarPeerDoLugar();return;}
    setTimeout(()=>{if(salaAtiva&&peer&&peer.disconnected)criarPeerDoLugar();},2500);
  }else if(!peer.open)criarPeerDoLugar();
  else conectarTodos();
}
function conectarTodos(){
  if(!salaAtiva||!peer||peer.destroyed||peer.disconnected||!peer.open)return;
  for(const lugar of lugaresSala()){
    const atual=conns.get(lugar);
    if(atual&&(atual.open||atual._dmnPendente))continue;
    // Só o lugar menor chama o maior: evita conexão duplicada na malha.
    // Quem entra depois é chamado por quem já está (tentativa periódica).
    if(lugar<me&&entradaNova&&Date.now()-entradaInicio>20000&&!algumOnline()){
      // Entrada nova sem ninguém: eu chamo os lugares menores pra achar a sala.
    }else if(lugar<me)continue;
    const agora=Date.now();
    if(ultimaTentativaPorLugar[lugar]&&agora-ultimaTentativaPorLugar[lugar]<6000)continue;
    ultimaTentativaPorLugar[lugar]=agora;
    ligarConexao(peer.connect(idLugarSala(state.code,lugar),{reliable:true}),"saida");
  }
}
function conectarPar(){conectarTodos();}
function ligarConexao(c,origem){
  if(!c)return;
  const de=lugarDoPeerId(c.peer);
  if(de<0||de===me){try{c.close();}catch(e){}return;}
  // Sala de 2: lugar 3/4 não entra (avisa e fecha).
  if(state.capacidadeDefinida&&de>=capacidadeValida(state.capacidade)){
    c.on("open",()=>{
      try{c.send({kind:"salaCheia",capacidade:capacidadeValida(state.capacidade)});}catch(e){}
      setTimeout(()=>{try{c.close();}catch(e){}},400);
    });
    return;
  }
  const existente=conns.get(de);
  if(existente&&existente!==c){
    // Conexão nova vinda do lugar menor = ele reiniciou/reconectou:
    // substitui a antiga (que pode estar morta sem avisar).
    if(existente.open&&origem==="entrada"&&de<me){
      try{existente.close();}catch(e){}
    }else if(existente.open){try{c.close();}catch(e){}return;}
    // Pendente antiga perde pra nova, exceto a minha de saída se sou menor.
    if(me<de&&existente._dmnOrigem==="saida"&&origem==="entrada"){
      try{c.close();}catch(e){}return;
    }
    try{existente.close();}catch(e){}
  }
  conns.set(de,c);
  c._dmnPendente=true;c._dmnOrigem=origem;
  setTimeout(()=>{
    if(conns.get(de)===c&&!c.open){
      conns.delete(de);try{c.close();}catch(e){}
      atualizarPresenca();
    }
  },9000);
  c.on("open",()=>{
    if(conns.get(de)!==c){try{c.close();}catch(e){}return;}
    c._dmnPendente=false;tentativa=0;entradaNova=false;
    travarBotoesSala(false);statusSala("");
    ultimoPingPorLugar[de]=Date.now();
    mostrar("telaJogo");atualizarPresenca();
    enviarPara(de,{kind:"ola",nome:meuNome,me});
    enviarEstado();reenviarPendentes();
    enviarPara(de,{kind:"pedirEstado"});pedirFotosFaltantes();
    salvar();render();conectarTodos();
  });
  c.on("data",msg=>{if(conns.get(de)===c)receber(msg,de);});
  const caiu=()=>{
    if(conns.get(de)!==c)return;
    conns.delete(de);
    if(salaAtiva)atualizarPresenca();
  };
  c.on("close",caiu);c.on("error",caiu);
  try{
    const pc=c.peerConnection;
    if(pc)pc.addEventListener("iceconnectionstatechange",()=>{
      if(conns.get(de)!==c)return;
      if(pc.iceConnectionState==="failed")caiu();
      if(pc.iceConnectionState==="disconnected")setTimeout(()=>{
        if(conns.get(de)===c&&pc.iceConnectionState==="disconnected")caiu();
      },6000);
    });
  }catch(e){}
}
function criarPeerDoLugar(){
  if(!salaAtiva||!state)return;
  const geracao=++geracaoConexao;
  for(const [lugar,c] of [...conns.entries()])
    if(!c.open){try{c.close();}catch(e){}conns.delete(lugar);}
  if(peer)try{peer.destroy();}catch(e){}
  try{
    peer=novoPeer(idLugarSala(state.code,me));
  }catch(e){
    peer=null;travarBotoesSala(false);
    presenca("reconectando ao servidor…",false);
    statusSala("Não consegui abrir a conexão. Confira a internet; continuo tentando.");
    agendarReconectar(false);
    return;
  }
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
    atualizarPresenca();conectarTodos();render();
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
      if(entradaNova&&me===0&&!lugarJaAbriu){
        const novo=gerarCodigo();state.code=novo;
        state.fatias.forEach((f,i)=>{if(f.id.startsWith("slot-"))f.id="slot-"+novo+"-"+i;});
        statusSala("Esse código já estava em uso. Novo código da sala: "+novo);
        $("statusConvite").textContent="Novo código: "+novo+". Compartilhe esse convite.";
        salvar();render();
        setTimeout(()=>{if(salaAtiva)criarPeerDoLugar();},600);
        return;
      }
      // Entrando: lugar ocupado = tenta o próximo lugar livre (2, 3, 4).
      if(entradaNova&&me>=1&&me<3){
        me++;
        statusSala("Lugar ocupado. Tentando o próximo lugar da sala ("+(me+1)+" de 4)…");
        salvar();render();
        setTimeout(()=>{if(salaAtiva)criarPeerDoLugar();},600);
        return;
      }
      if(entradaNova&&me>=3){
        sairDaSala("Sala cheia: os 4 lugares já estão ocupados.");
        return;
      }
      presenca("retomando seu lugar na sala…",false);
      setTimeout(()=>{if(atual())criarPeerDoLugar();},2000);
      return;
    }
    if(tipo==="peer-unavailable"){
      atualizarPresenca();
      if(entradaNova&&Date.now()-entradaInicio>45000&&!algumOnline())
        statusSala("Ainda não achei ninguém nessa sala. Confira o código; continuo tentando enquanto esta tela estiver aberta. Toque em Sair pra cancelar.");
      return;
    }
    if(["network","socket-error","socket-closed","server-error"].includes(tipo)){
      presenca("reconectando ao servidor…",false);agendarReconectar(false);
    }
  });
}
function iniciarSala(code,lugar,retomando){
  me=lugar;salaAtiva=true;
  tentativa=0;entradaInicio=Date.now();lugarJaAbriu=false;
  state=migrarEstado(state);
  mostrar("telaJogo");
  presenca(retomando?"voltando pra sala…":"aguardando a sala…",false);
  manterSalaAndroid(true);manterTelaAcordada();salvar();render();criarPeerDoLugar();
}
function sairDaSala(mensagem){
  enviar({kind:"saiu"});
  salaAtiva=false;entradaNova=false;geracaoConexao++;
  limparTimersConexao();
  for(const c of conns.values())try{c.close();}catch(e){}
  conns.clear();
  try{if(peer)peer.destroy();}catch(e){}
  peer=null;encerrarChamada(true);
  manterSalaAndroid(false);liberarTelaAcordada();
  try{localStorage.removeItem("dmn-session");}catch(e){}
  statusSala(mensagem||"Você saiu da sala.");
  verificarServidor();
  travarBotoesSala(false);
  mostrar("telaSala");
}
$("btnSair").onclick=()=>{
  if(confirm("Sair da sala? A roleta guardada neste celular será esquecida."))sairDaSala();
};
let capacidadeEscolhida=2;
document.querySelectorAll("[data-capacidade]").forEach(btn=>{
  btn.onclick=()=>{
    capacidadeEscolhida=Number(btn.dataset.capacidade)===4?4:2;
    document.querySelectorAll("[data-capacidade]").forEach(x=>
      x.classList.toggle("ativa",x===btn));
  };
});
$("btnCriar").onclick=()=>{
  entradaNova=true;travarBotoesSala(true,"Criando sala…");
  const code=gerarCodigo();
  state=estadoInicial(code,meuNome,true,capacidadeEscolhida);
  state.nomes[0]=meuNome;
  iniciarSala(code,0,false);
  statusSala("Sala "+code+" criada pra "+capacidadeEscolhida+" pessoas. Compartilhe o convite.");
  $("statusConvite").textContent=capacidadeEscolhida===4?
    "Sala de 4 criada (2 casais). Compartilhe o convite com as outras 3 pessoas.":
    "Sala criada. Toque em compartilhar convite e mande pra pessoa entrar.";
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
  state=migrarEstado(restaurar(code))||estadoInicial(code,"",false,4);
  state.code=code;
  if(!state.capacidadeDefinida)state.capacidade=4;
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
window.addEventListener("online",()=>{aoVoltar();verificarServidor();});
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
  if(emChamada||chamadaPendente){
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

// ---------- chamada em grupo (2 ou 4 pessoas, malha) ----------
const chamadas=new Map(); // lugar -> MediaConnection
let emChamada=false, chamadaPendente=null, chamadaPendenteDe=-1;
function nomeDoPar(){return nomesOutros()[0]||"Seu par";}
function nomesOutros(){
  return lugaresSala().map(i=>state.nomes[i]).filter(Boolean);
}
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
  const ocupada=emChamada||!!chamadaPendente;
  $("inicioChamada").classList.toggle("escondido",ocupada);
  $("controlesChamada").classList.toggle("escondido",!emChamada);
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
  const temVideo=[...document.querySelectorAll("#gradeChamada video")]
    .some(v=>v.srcObject&&v.srcObject.getVideoTracks().length);
  palco.className="palcoChamada estado-"+estado+(temVideo&&estado==="ativa"?" comVideoRemoto":"");
  const nomes=nomesOutros();
  $("nomeParChamada").textContent=nomes.length?nomes.join(" · "):"Aguardando a sala";
  $("avatarPar").textContent=((nomes[0]||"☾").trim()[0]||"☾").toUpperCase();
  $("rotuloChamada").textContent=rotulo;
  if(status)$("statusChamada").textContent=status;
  atualizarBotoesChamada();
}
function tileChamada(lugar){
  let tile=document.querySelector('[data-tile="'+lugar+'"]');
  if(!tile){
    tile=document.createElement("div");
    tile.className="tileChamada";tile.dataset.tile=lugar;
    tile.innerHTML='<video autoplay playsinline webkit-playsinline></video>'+
      '<span class="tileNome"></span>';
    $("gradeChamada").appendChild(tile);
  }
  tile.querySelector(".tileNome").textContent=state.nomes[lugar]||("Pessoa "+(lugar+1));
  $("gradeChamada").classList.toggle("escondido",false);
  return tile;
}
function removerTile(lugar){
  const tile=document.querySelector('[data-tile="'+lugar+'"]');
  if(tile){const v=tile.querySelector("video");if(v)v.srcObject=null;tile.remove();}
  if(!document.querySelector("#gradeChamada .tileChamada"))
    $("gradeChamada").classList.add("escondido");
}
const AUDIO_CHAMADA={echoCancellation:true,noiseSuppression:true,
  autoGainControl:true,channelCount:{ideal:1},sampleRate:{ideal:48000}};
async function pegarStream(comCamera){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)
    throw new Error("sem-media");
  if(streamLocal)streamLocal.getTracks().forEach(t=>t.stop());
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
    try{streamLocal=await navigator.mediaDevices.getUserMedia(constraints);break;}
    catch(e){ultimoErro=e;
      if(e&&(e.name==="NotAllowedError"||e.name==="SecurityError"))throw e;}
  }
  if(!streamLocal)throw ultimoErro||new Error("sem-media");
  streamLocal.getAudioTracks().forEach(t=>{try{t.contentHint="speech";}catch(e){}});
  streamLocal.getVideoTracks().forEach(t=>{try{t.contentHint="motion";}catch(e){}});
  $("videoLocal").srcObject=streamLocal;tocarVideo($("videoLocal"));
  atualizarBotoesChamada();
  if(streamLocal.getVideoTracks().length)await aplicarEfeitoCamera();
  return streamLocal;
}
async function aplicarBitrate(pc){
  if(!pc||!pc.getSenders)return;
  for(const sender of pc.getSenders()){
    if(!sender.track)continue;
    try{
      const params=sender.getParameters();
      if(!params.encodings||!params.encodings.length)params.encodings=[{}];
      if(sender.track.kind==="video"){
        // Em grupo divide o bitrate entre os pares.
        const pares=Math.max(1,chamadas.size);
        params.encodings[0].maxBitrate=Math.round(bitrateVideo/pares);
        params.encodings[0].maxFramerate=30;
        params.encodings[0].scaleResolutionDownBy=
          bitrateVideo<450000?2:bitrateVideo<800000?1.5:1;
        params.degradationPreference="balanced";
      }else if(sender.track.kind==="audio"){
        params.encodings[0].maxBitrate=64000;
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
  if(timerQualidade)return;
  bitrateVideo=1500000;mostrarQualidade();
  timerQualidade=setInterval(async()=>{
    if(!chamadas.size){pararMonitorQualidade();return;}
    for(const call of chamadas.values())
      try{await aplicarBitrate(call.peerConnection);}catch(e){}
  },3000);
}
function erroMidia(e){
  atualizarPalcoChamada("erro","Não foi possível abrir",
    e&&e.name==="NotAllowedError"?
    "Permissão negada: libere microfone/câmera nas configurações do app/navegador.":
    "Não consegui abrir microfone/câmera neste aparelho.");
}
function streamParaEnviar(){
  if(streamEfeito&&streamLocal)
    return new MediaStream(streamLocal.getAudioTracks()
      .concat(streamEfeito.getVideoTracks()));
  return streamLocal;
}
function ligarPara(lugar){
  if(!emChamada||!streamLocal||!peer||peer.destroyed||peer.disconnected)return;
  if(chamadas.has(lugar))return;
  const call=peer.call(idLugarSala(state.code,lugar),streamParaEnviar(),
    {metadata:{comCamera:chamadaComCamera,de:me}});
  registrarChamada(lugar,call);
}
async function ligar(comCamera){
  if(!peer||peer.destroyed||peer.disconnected||!peer.open){
    atualizarPalcoChamada("idle","Aguardando conexão",
      "Sala ainda reconectando. Espere alguém ficar online e tente de novo.");
    return;
  }
  if(emChamada||chamadaPendente)return;
  atualizarPalcoChamada("conectando","Preparando",
    comCamera?"Abrindo a câmera…":"Abrindo o microfone…");
  try{
    await pegarStream(comCamera);
    emChamada=true;chamadaComCamera=!!comCamera;chamadaEuLiguei=true;
    enviar({kind:"chamadaEntrando",comCamera});
    const alvos=onlineLugares();
    alvos.forEach(ligarPara);
    atualizarPalcoChamada("chamando",
      comCamera?"Chamando com câmera":"Chamando por voz",
      alvos.length?"Chamando "+alvos.map(i=>state.nomes[i]||"pessoa").join(", ")+"…":
      "Você entrou na chamada. Quem entrar na sala pode atender.");
    clearTimeout(timerChamada);
    timerChamada=setTimeout(()=>{
      if(emChamada&&!chamadas.size){
        encerrarChamada(false);
        atualizarPalcoChamada("idle","Sem resposta",
          "Ninguém atendeu. Roleta e chat seguem na sala.");
      }
    },45000);
  }catch(e){emChamada=false;erroMidia(e);}
}
$("btnLigar").onclick=()=>ligar(false);
$("btnLigarCam").onclick=()=>ligar(true);
function atenderChamada(call){
  const de=lugarDoPeerId(call.peer);
  if(de<0||de===me){try{call.close();}catch(e){}return;}
  if(chamadas.has(de)){try{call.close();}catch(e){}return;}
  // Já estou na chamada em grupo: atende direto e entra na malha.
  if(emChamada&&streamLocal){
    registrarChamada(de,call);
    try{call.answer(streamParaEnviar());}catch(e){}
    return;
  }
  if(chamadaPendente){try{call.close();}catch(e){}return;}
  chamadaPendente=call;chamadaPendenteDe=de;
  document.querySelector('[data-aba="chamada"]').click();
  $("chamadaRecebida").classList.remove("escondido");
  const comCamera=!!(call.metadata&&call.metadata.comCamera);
  atualizarPalcoChamada("recebida",comCamera?"Ligando com câmera":"Ligando por voz",
    (state.nomes[de]||"Alguém")+" está chamando pra chamada da sala.");
  som(720,.5);
  clearTimeout(timerChamada);
  timerChamada=setTimeout(()=>{
    if(chamadaPendente===call){
      chamadaPendente=null;chamadaPendenteDe=-1;
      $("chamadaRecebida").classList.add("escondido");
      try{call.close();}catch(e){}
      atualizarPalcoChamada("idle","Chamada perdida","Você não atendeu a tempo.");
    }
  },45000);
  call.on("close",()=>{
    if(chamadaPendente===call){
      chamadaPendente=null;chamadaPendenteDe=-1;
      $("chamadaRecebida").classList.add("escondido");
      atualizarPalcoChamada("idle","Chamada encerrada","Quem chamou desistiu.");
    }
  });
}
async function aceitarChamada(comCamera){
  const call=chamadaPendente;if(!call)return;
  const de=chamadaPendenteDe;
  ["btnAtenderVoz","btnAtenderCam","btnRecusar"].forEach(id=>{$(id).disabled=true;});
  atualizarPalcoChamada("conectando","Conectando",
    comCamera?"Abrindo a câmera…":"Abrindo o microfone…");
  try{
    await pegarStream(comCamera);
    chamadaPendente=null;chamadaPendenteDe=-1;
    emChamada=true;chamadaComCamera=!!comCamera;chamadaEuLiguei=false;
    $("chamadaRecebida").classList.add("escondido");
    registrarChamada(de,call);
    call.answer(streamParaEnviar());
    // Avisa a sala: quem já está na chamada me chama e completa a malha.
    enviar({kind:"chamadaEntrando",comCamera});
    atualizarPalcoChamada("conectando","Conectando","Entrando na chamada da sala…");
  }catch(e){erroMidia(e);}
  finally{
    ["btnAtenderVoz","btnAtenderCam","btnRecusar"].forEach(id=>{$(id).disabled=false;});
    atualizarBotoesChamada();
  }
}
$("btnAtenderVoz").onclick=()=>aceitarChamada(false);
$("btnAtenderCam").onclick=()=>aceitarChamada(true);
$("btnRecusar").onclick=()=>{
  const de=chamadaPendenteDe;
  if(chamadaPendente)try{chamadaPendente.close();}catch(e){}
  chamadaPendente=null;chamadaPendenteDe=-1;
  $("chamadaRecebida").classList.add("escondido");
  if(de>=0)enviarPara(de,{kind:"chamadaRecusada"});
  atualizarPalcoChamada("idle","Chamada recusada",
    "Você recusou. Pode ligar de volta quando quiser.");
};
function aoEntrarNaChamada(de){
  if(emChamada&&de>=0&&!chamadas.has(de))ligarPara(de);
}
function aoRecusaremChamada(de){
  if(chamadas.has(de)){try{chamadas.get(de).close();}catch(e){}chamadas.delete(de);removerTile(de);}
  if(emChamada)
    atualizarPalcoChamada(chamadas.size?"ativa":"chamando",
      chamadas.size?"Em chamada":"Chamando",
      (state.nomes[de]||"Alguém")+" recusou a chamada.");
}
function aoSairDaChamada(de){
  if(chamadas.has(de)){try{chamadas.get(de).close();}catch(e){}chamadas.delete(de);}
  removerTile(de);
  if(emChamada)
    atualizarPalcoChamada(chamadas.size?"ativa":"idle",
      chamadas.size?"Em chamada":"Chamada encerrada",
      (state.nomes[de]||"Alguém")+" saiu da chamada."+
      (chamadas.size?" Vocês continuam conectados.":""));
}
function registrarChamada(lugar,call){
  chamadas.set(lugar,call);
  call.on("stream",remoto=>{
    if(chamadas.get(lugar)!==call)return;
    clearTimeout(timerChamada);
    const tile=tileChamada(lugar);
    const video=tile.querySelector("video");
    video.srcObject=remoto;tocarVideo(video);
    tile.classList.toggle("semVideo",!remoto.getVideoTracks().length);
    iniciarDuracaoChamada();monitorarQualidade();
    const n=chamadas.size+1;
    atualizarPalcoChamada("ativa","Em chamada · "+n+" pessoas",
      "Vocês estão conectados. Nada está sendo gravado.");
  });
  const caiu=()=>{
    if(chamadas.get(lugar)!==call)return;
    chamadas.delete(lugar);removerTile(lugar);
    if(emChamada&&!chamadas.size)
      atualizarPalcoChamada("idle","Chamada encerrada","A chamada terminou.");
    else if(emChamada)atualizarPalcoChamada("ativa","Em chamada","Uma pessoa caiu da chamada.");
  };
  call.on("close",caiu);
  call.on("error",caiu);
  try{
    const pc=call.peerConnection;
    if(pc)pc.addEventListener("iceconnectionstatechange",()=>{
      if(chamadas.get(lugar)!==call)return;
      if(pc.iceConnectionState==="failed")caiu();
      if(pc.iceConnectionState==="disconnected")setTimeout(()=>{
        if(chamadas.get(lugar)===call&&pc.iceConnectionState==="disconnected")caiu();
      },7000);
    });
  }catch(e){}
}
function encerrarChamada(silencioso){
  clearTimeout(timerChamada);
  pararDuracaoChamada();pararMonitorQualidade();
  if(emChamada&&!silencioso)enviar({kind:"chamadaFim"});
  emChamada=false;chamadaEuLiguei=false;
  for(const call of chamadas.values())try{call.close();}catch(e){}
  chamadas.clear();
  if(chamadaPendente)try{chamadaPendente.close();}catch(e){}
  chamadaPendente=null;chamadaPendenteDe=-1;
  pararEfeitoCamera();
  if(streamLocal)streamLocal.getTracks().forEach(t=>t.stop());
  streamLocal=null;
  if($("videoLocal"))$("videoLocal").srcObject=null;
  if($("gradeChamada")){$("gradeChamada").innerHTML="";$("gradeChamada").classList.add("escondido");}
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

// ---------- efeitos de câmera (vídeo enviado, não só preview) ----------
const EFEITOS_CAMERA=[
  {id:"normal",nome:"Normal",filtro:"none"},
  {id:"suave",nome:"Suave",filtro:"brightness(1.12) contrast(.94) saturate(1.15) blur(.6px)"},
  {id:"rosa",nome:"Rosa",filtro:"sepia(.35) hue-rotate(-18deg) saturate(1.5) brightness(1.08)"},
  {id:"neon",nome:"Neon roxo",filtro:"hue-rotate(38deg) saturate(1.9) contrast(1.15)"},
  {id:"pb",nome:"Preto e branco",filtro:"grayscale(1) contrast(1.12)"},
  {id:"vintage",nome:"Vintage",filtro:"sepia(.65) contrast(1.05) brightness(.96) saturate(.85)"},
  {id:"coracoes",nome:"Corações",filtro:"brightness(1.08) saturate(1.3)",overlay:"coracoes"},
  {id:"brilho",nome:"Brilho",filtro:"brightness(1.15) saturate(1.35) contrast(1.05)",overlay:"brilho"}
];
let efeitoCamera=localStorage.getItem("dmn-efeito")||"normal";
if(!EFEITOS_CAMERA.some(e=>e.id===efeitoCamera))efeitoCamera="normal";
let canvasEfeito=null,videoFonteEfeito=null,streamEfeito=null,rafEfeito=null;
function efeitoAtual(){return EFEITOS_CAMERA.find(e=>e.id===efeitoCamera)||EFEITOS_CAMERA[0];}
function desenharOverlay(ctx,tipo,w,h,agora){
  ctx.save();
  for(let i=0;i<14;i++){
    const velocidade=0.018+(i%5)*0.006;
    const x=((i*97+((agora*velocidade*(i%2?1:-1))%w)+w)%w);
    const y=h-((agora*(0.02+(i%4)*0.008)+i*61)%(h+60))+30;
    const tam=10+(i%4)*6;
    ctx.globalAlpha=0.55+0.35*Math.sin(agora/300+i);
    if(tipo==="coracoes"){
      ctx.fillStyle=i%2?"#f9a8c9":"#e11d48";
      ctx.font=tam*1.7+"px serif";
      ctx.fillText("♥",x,y);
    }else{
      ctx.fillStyle=i%2?"#fde68a":"#fff";
      ctx.beginPath();
      ctx.moveTo(x,y-tam);ctx.lineTo(x+tam*.28,y-tam*.28);
      ctx.lineTo(x+tam,y);ctx.lineTo(x+tam*.28,y+tam*.28);
      ctx.lineTo(x,y+tam);ctx.lineTo(x-tam*.28,y+tam*.28);
      ctx.lineTo(x-tam,y);ctx.lineTo(x-tam*.28,y-tam*.28);
      ctx.closePath();ctx.fill();
    }
  }
  ctx.restore();
}
function pararEfeitoCamera(){
  if(rafEfeito)cancelAnimationFrame(rafEfeito);
  rafEfeito=null;
  if(streamEfeito)streamEfeito.getTracks().forEach(t=>{try{t.stop();}catch(e){}});
  streamEfeito=null;
  if(videoFonteEfeito)videoFonteEfeito.srcObject=null;
}
async function aplicarEfeitoCamera(){
  document.querySelectorAll("[data-efeito]").forEach(b=>
    b.classList.toggle("ativa",b.dataset.efeito===efeitoCamera));
  const faixaCrua=streamLocal&&streamLocal.getVideoTracks()[0];
  if(!faixaCrua){
    pararEfeitoCamera();
    return;
  }
  let faixaEnviar=faixaCrua;
  if(efeitoCamera!=="normal"){
    try{
      if(!canvasEfeito){
        canvasEfeito=document.createElement("canvas");
        videoFonteEfeito=document.createElement("video");
        videoFonteEfeito.muted=true;videoFonteEfeito.playsInline=true;
      }
      const conf=faixaCrua.getSettings?faixaCrua.getSettings():{};
      const largura=Math.min(854,conf.width||640);
      const altura=Math.round(largura*((conf.height||480)/(conf.width||640)));
      canvasEfeito.width=largura;canvasEfeito.height=altura;
      videoFonteEfeito.srcObject=new MediaStream([faixaCrua]);
      tocarVideo(videoFonteEfeito);
      if(streamEfeito)streamEfeito.getTracks().forEach(t=>{try{t.stop();}catch(e){}});
      streamEfeito=canvasEfeito.captureStream(24);
      faixaEnviar=streamEfeito.getVideoTracks()[0];
      const ctx=canvasEfeito.getContext("2d");
      if(rafEfeito)cancelAnimationFrame(rafEfeito);
      const desenhar=()=>{
        if(!streamEfeito)return;
        const efeito=efeitoAtual();
        ctx.save();
        // Espelho de selfie, igual ao preview que a pessoa espera.
        ctx.translate(largura,0);ctx.scale(-1,1);
        ctx.filter=efeito.filtro;
        if(faixaCrua.enabled&&videoFonteEfeito.readyState>=2)
          ctx.drawImage(videoFonteEfeito,0,0,largura,altura);
        else{ctx.fillStyle="#16081f";ctx.fillRect(0,0,largura,altura);}
        ctx.restore();
        if(efeito.overlay)desenharOverlay(ctx,efeito.overlay,largura,altura,Date.now());
        rafEfeito=requestAnimationFrame(desenhar);
      };
      desenhar();
    }catch(e){
      pararEfeitoCamera();faixaEnviar=faixaCrua;
      $("statusChamada").textContent="Este aparelho não aguentou o efeito; câmera normal ligada.";
    }
  }else pararEfeitoCamera();
  // Troca a faixa em todas as chamadas da malha e no preview local.
  for(const call of chamadas.values()){
    try{
      const pc=call.peerConnection;
      const sender=pc&&pc.getSenders().find(s=>s.track&&s.track.kind==="video");
      if(sender&&sender.track!==faixaEnviar)await sender.replaceTrack(faixaEnviar);
    }catch(e){}
  }
  const preview=new MediaStream(streamLocal.getAudioTracks().concat([faixaEnviar]));
  $("videoLocal").srcObject=preview;tocarVideo($("videoLocal"));
  atualizarBotoesChamada();
}
document.querySelectorAll("[data-efeito]").forEach(btn=>{
  btn.onclick=async()=>{
    efeitoCamera=btn.dataset.efeito;
    try{localStorage.setItem("dmn-efeito",efeitoCamera);}catch(e){}
    if(!streamLocal||!streamLocal.getVideoTracks().length){
      document.querySelectorAll("[data-efeito]").forEach(b=>
        b.classList.toggle("ativa",b.dataset.efeito===efeitoCamera));
      $("statusChamada").textContent=
        "Efeito "+efeitoAtual().nome+" escolhido. Ligue com câmera pra ver.";
      return;
    }
    await aplicarEfeitoCamera();
    $("statusChamada").textContent="Efeito de câmera: "+efeitoAtual().nome+".";
  };
});

// ---------- jogos sincronizados ----------
const PPT_NOME={pedra:"✊ Pedra",papel:"✋ Papel",tesoura:"✌️ Tesoura"};
document.querySelectorAll("[data-ppt]").forEach(btn=>{
  btn.onclick=()=>{
    const jogos=garantirJogos(state);
    if(jogos.ppt.escolhas[me])return; // já escolheu nesta rodada
    mutar(s=>{
      const j=garantirJogos(s);
      if(!j.ppt.participantes.length)
        j.ppt.participantes=[0,1,2,3].filter(i=>
          i<capacidadeValida(s.capacidade)&&s.nomes[i]);
      if(!j.ppt.participantes.includes(me))j.ppt.participantes.push(me);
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
function minhaEquipe(){return capacidadeValida(state.capacidade)===2?me:(me<2?0:1);}
function jogarVelha(i){
  const jogos=garantirJogos(state);
  if(vencedorVelha(jogos.velha.tabuleiro))return;
  if(jogos.velha.tabuleiro[i]!==null&&jogos.velha.tabuleiro[i]!==undefined)return;
  if(vezVelha(jogos.velha)!==minhaEquipe())return;
  mutar(s=>{
    const j=garantirJogos(s);
    if(vencedorVelha(j.velha.tabuleiro)||vezVelha(j.velha)!==minhaEquipe())return;
    if(j.velha.tabuleiro[i]!==null&&j.velha.tabuleiro[i]!==undefined)return;
    j.velha.tabuleiro[i]=minhaEquipe();
    j.velha.updatedAt=Date.now();
    fecharPartidaVelha(j.velha);
  });
  som(620,.15);
}

// Memória: virar 2 cartas na sua vez; par fica e joga de novo, erro passa a vez.
let timerMemoria=null, chaveTimerMemoria="";
$("btnMemoriaNova").onclick=()=>{
  mutar(s=>{
    const j=garantirJogos(s);
    fecharPartidaMemoria(j.memoria);
    const participantes=[0,1,2,3].filter(i=>
      i<capacidadeValida(s.capacidade)&&s.nomes[i]);
    const partida=(j.memoria.partida||0)+1;
    j.memoria={partida,cartas:embaralharMemoria(),pares:{},viradas:[],
      resolveEm:0,
      vez:participantes.length?participantes[(partida-1)%participantes.length]:me,
      participantes:participantes.length?participantes:[me],
      historico:j.memoria.historico,updatedAt:Date.now()};
  });
  som(440,.18);
};
function virarCarta(i){
  const mem=garantirJogos(state).memoria;
  if(!mem.partida||mem.vez!==me||mem.pares[i]!==undefined||
     mem.viradas.includes(i)||mem.viradas.length>=2)return;
  let achouPar=false;
  mutar(s=>{
    const m=garantirJogos(s).memoria;
    if(m.vez!==me||m.pares[i]!==undefined||m.viradas.includes(i)||
       m.viradas.length>=2)return;
    m.viradas.push(i);
    m.updatedAt=Date.now();
    if(m.viradas.length===2){
      const x=m.viradas[0], y=m.viradas[1];
      if(m.cartas[x]===m.cartas[y]){
        m.pares[x]=me; m.pares[y]=me; m.viradas=[]; m.resolveEm=0;
        achouPar=true;
        fecharPartidaMemoria(m);
      }else m.resolveEm=Date.now()+1400;
    }
  });
  som(achouPar?880:600,.15);
}
function agendarResolverMemoria(mem){
  if(mem.viradas.length!==2||!mem.resolveEm)return;
  const chave=mem.partida+"|"+mem.viradas.join(",")+"|"+mem.resolveEm;
  if(chaveTimerMemoria===chave)return;
  chaveTimerMemoria=chave;
  clearTimeout(timerMemoria);
  timerMemoria=setTimeout(()=>{
    const atual=garantirJogos(state).memoria;
    if(atual.partida!==mem.partida||atual.viradas.length!==2||
       Date.now()<atual.resolveEm)return;
    mutar(s=>{
      const m=garantirJogos(s).memoria;
      if(m.partida!==mem.partida||m.viradas.length!==2||
         Date.now()<m.resolveEm)return;
      m.viradas=[]; m.resolveEm=0;
      const lista=m.participantes.length?m.participantes:[me];
      const pos=lista.indexOf(m.vez);
      m.vez=lista[(pos+1)%lista.length];
      m.updatedAt=Date.now();
    });
  },Math.max(0,mem.resolveEm-Date.now())+30);
}

// Cara ou coroa: qualquer pessoa joga, todo mundo vê a mesma moeda.
let timerMoeda=null, chaveTimerMoeda="";
$("btnMoeda").onclick=()=>{
  const moeda=garantirJogos(state).moeda;
  if(moeda.giro&&Date.now()<moeda.giro.inicio+moeda.giro.duracao)return;
  mutar(s=>{
    const m=garantirJogos(s).moeda;
    fecharMoeda(m);
    m.giro={rodada:m.rodada,
      resultado:Math.random()<.5?"cara":"coroa",
      inicio:Date.now(),duracao:2400,por:me};
    m.rodada++;
    m.updatedAt=Date.now();
  });
  som(700,.15);
};
function agendarFecharMoeda(moeda){
  const g=moeda.giro;
  if(!g||moeda.historico.some(h=>h.rodada===g.rodada))return;
  const chave=g.rodada+"|"+g.inicio;
  if(chaveTimerMoeda===chave)return;
  chaveTimerMoeda=chave;
  clearTimeout(timerMoeda);
  timerMoeda=setTimeout(()=>{
    const atual=garantirJogos(state).moeda;
    if(!atual.giro||atual.giro.rodada!==g.rodada||
       Date.now()<atual.giro.inicio+atual.giro.duracao)return;
    mutar(s=>{
      const m=garantirJogos(s).moeda;
      if(fecharMoeda(m))m.updatedAt=Date.now();
    });
    som(880,.2);
  },Math.max(0,g.inicio+g.duracao-Date.now())+30);
}

// Bombas: cada equipe esconde 3 no próprio tabuleiro e clica no do outro.
$("btnBombasNova").onclick=()=>{
  mutar(s=>{
    const j=garantirJogos(s);
    fecharPartidaBombas(j.bombas);
    j.bombas={partida:(j.bombas.partida||1)+1,colocacoes:[{},{}],
      reveladas:[[],[]],historico:j.bombas.historico,updatedAt:Date.now()};
  });
  som(440,.18);
};
function clicarBombas(tabuleiro,i){
  const jogo=garantirJogos(state).bombas;
  const equipe=minhaEquipe();
  if(vencedorBombas(jogo)!==null)return;
  if(tabuleiro===equipe){
    if(bombasProntas(jogo))return; // já começou: bomba escondida não muda
    const tem=bombasDe(jogo,equipe).includes(i);
    if(!tem&&bombasDe(jogo,equipe).length>=BOMBAS_POR_EQUIPE)return;
    mutar(s=>{
      const b=garantirJogos(s).bombas;
      if(bombasProntas(b)||vencedorBombas(b)!==null)return;
      const temAgora=bombasDe(b,equipe).includes(i);
      if(!temAgora&&bombasDe(b,equipe).length>=BOMBAS_POR_EQUIPE)return;
      b.colocacoes[equipe][i]={bomba:!temAgora,em:Date.now()};
      b.updatedAt=Date.now();
    });
    som(520,.15);
    return;
  }
  if(!bombasProntas(jogo)||vezBombas(jogo)!==equipe||
     jogo.reveladas[tabuleiro].includes(i))return;
  let explodiu=false;
  mutar(s=>{
    const b=garantirJogos(s).bombas;
    if(!bombasProntas(b)||vezBombas(b)!==equipe||
       vencedorBombas(b)!==null||b.reveladas[tabuleiro].includes(i))return;
    b.reveladas[tabuleiro].push(i);
    b.updatedAt=Date.now();
    explodiu=bombasDe(b,tabuleiro).includes(i);
    fecharPartidaBombas(b);
  });
  som(explodiu?180:620,.2);
}
function nomeJogador(i){return (state.nomes&&state.nomes[i])||(i===me?"Você":"Pessoa "+(i+1));}
function nomeEquipe(e){
  const cap=capacidadeValida(state.capacidade);
  const membros=(cap===2?[e]:(e===0?[0,1]:[2,3])).filter(i=>
    i<cap&&state.nomes[i]);
  return membros.length?membros.map(nomeJogador).join(" + "):
    (e===0?"Casal 1":"Casal 2");
}
function renderJogos(){
  const jogos=garantirJogos(state);
  const cap=capacidadeValida(state.capacidade);
  // Pedra-papel-tesoura: escolhas escondidas até todos da rodada jogarem.
  const ppt=jogos.ppt, placarPPT=placarDeHistorico(ppt.historico);
  $("pptPlacar").textContent=[0,1,2,3].filter(i=>i<cap&&state.nomes[i])
    .map(i=>nomeJogador(i)+" "+placarPPT[i]).join(" · ")||"0 × 0";
  const participantes=ppt.participantes.length?ppt.participantes:
    [0,1,2,3].filter(i=>i<cap&&state.nomes[i]);
  const minha=ppt.escolhas[me];
  const faltam=participantes.filter(i=>!ppt.escolhas[i]);
  $("pptStatus").textContent=!minha?
    "Rodada "+ppt.rodada+" ("+participantes.length+" jogadores): escolha a sua."+
    (participantes.some(i=>i!==me&&ppt.escolhas[i])?" Alguém já escolheu 👀":""):
    "Você escolheu "+PPT_NOME[minha]+". "+
    (faltam.length?"Aguardando "+faltam.map(nomeJogador).join(", ")+"…":"Revelando…");
  document.querySelectorAll("[data-ppt]").forEach(btn=>{
    btn.disabled=!!minha;
    btn.classList.toggle("escolhido",btn.dataset.ppt===minha);
  });
  const ultimo=ppt.historico[ppt.historico.length-1];
  $("pptUltimo").textContent=ultimo?
    "Rodada "+ultimo.rodada+": "+
    (ultimo.participantes||[0,1]).map(i=>
      nomeJogador(i)+" "+PPT_NOME[ultimo.escolhas[i]]).join(" × ")+" — "+
    ((ultimo.vencedores&&ultimo.vencedores.length)?
      ultimo.vencedores.map(nomeJogador).join(" e ")+" venceu 🎉":"empate!"):"";
  // Jogo da velha em equipes: casal 1 (✕) × casal 2 (○); a 2, cada um é uma equipe.
  const velha=jogos.velha, placarVelha=placarDeHistorico(velha.historico);
  $("velhaPlacar").textContent=nomeEquipe(0)+" "+placarVelha[0]+" × "+
    placarVelha[1]+" "+nomeEquipe(1);
  const fim=vencedorVelha(velha.tabuleiro);
  const equipe=minhaEquipe();
  const meuSimbolo=equipe===0?"✕":"○";
  $("velhaStatus").textContent=fim?
    (fim.vencedor===-1?"Empate! Toque em Nova partida.":
     fim.vencedor===equipe?"Sua equipe venceu 🎉 Toque em Nova partida.":
     nomeEquipe(fim.vencedor)+" venceu. Toque em Nova partida."):
    vezVelha(velha)===equipe?
      "Vez da sua equipe ("+meuSimbolo+"). Toque numa casa vazia.":
      "Vez de "+nomeEquipe(1-equipe)+"…";
  const grade=$("velhaGrade");grade.innerHTML="";
  velha.tabuleiro.forEach((casa,i)=>{
    const btn=document.createElement("button");
    btn.className="velhaCasa"+(casa===0?" x":casa===1?" o":"")+
      (fim&&fim.linha.includes(i)?" venceu":"");
    btn.textContent=casa===0?"✕":casa===1?"○":"";
    btn.disabled=!!fim||casa!==null&&casa!==undefined||vezVelha(velha)!==equipe;
    btn.setAttribute("aria-label","Casa "+(i+1)+
      (casa===0?", X":casa===1?", O":", vazia"));
    btn.onclick=()=>jogarVelha(i);
    grade.appendChild(btn);
  });
  $("btnVelhaNova").textContent=fim?"Nova partida":"Reiniciar partida";

  // Memória: pares, turno de cada um, placar da partida e de vitórias.
  const mem=jogos.memoria, placarMem=placarMemoria(mem);
  const vitoriasMem=placarDeHistorico(mem.historico);
  $("memoriaPlacar").textContent=[0,1,2,3]
    .filter(i=>i<cap&&state.nomes[i])
    .map(i=>nomeJogador(i)+" "+placarMem[i]+" par(es) · "+vitoriasMem[i]+" vit.")
    .join("  ·  ")||"0 × 0";
  const memFim=mem.partida>0&&Object.keys(mem.pares).length>=16;
  $("memoriaStatus").textContent=!mem.partida?
    "Toque em Começar: 8 pares escondidos, cada um vira 2 cartas na sua vez.":
    memFim?
      "Fim da partida "+mem.partida+": "+
      (mem.historico.filter(h=>h.partida===mem.partida)[0]||{vencedores:[]})
        .vencedores.map(nomeJogador).join(" e ")+" venceu 🎉 Toque em Nova partida.":
    mem.vez===me?
      (mem.viradas.length===1?"Sua vez: vire mais uma carta.":
       mem.viradas.length===2?"Não foi par… a vez passa.":
       "Sua vez: vire 2 cartas. Achou par, joga de novo."):
      "Vez de "+nomeJogador(mem.vez)+"…";
  const gradeMem=$("memoriaGrade"); gradeMem.innerHTML="";
  (mem.partida?mem.cartas:[]).forEach((simbolo,i)=>{
    const btn=document.createElement("button");
    const par=mem.pares[i]!==undefined, virada=par||mem.viradas.includes(i);
    btn.className="memoriaCasa"+(par?" par":virada?" virada":"");
    btn.textContent=virada?simbolo:"🌙";
    btn.disabled=memFim||par||mem.viradas.includes(i)||
      mem.vez!==me||mem.viradas.length>=2;
    btn.setAttribute("aria-label","Carta "+(i+1)+
      (par?", par de "+nomeJogador(mem.pares[i]):
       virada?", "+simbolo:", virada pra baixo"));
    btn.onclick=()=>virarCarta(i);
    gradeMem.appendChild(btn);
  });
  gradeMem.classList.toggle("escondido",!mem.partida);
  $("btnMemoriaNova").textContent=!mem.partida?"Começar a memória":
    memFim?"Nova partida":"Reiniciar partida";
  agendarResolverMemoria(mem);

  // Cara ou coroa: mesma moeda, mesmo resultado, pra sala toda.
  const moeda=jogos.moeda, placarMo=placarMoeda(moeda.historico);
  $("moedaPlacar").textContent="🌙 Cara "+placarMo.cara+
    " × "+placarMo.coroa+" Coroa 👑";
  const giroMoeda=moeda.giro;
  const moedaGirando=!!giroMoeda&&
    Date.now()<giroMoeda.inicio+giroMoeda.duracao;
  const elMoeda=$("moeda");
  const chaveAnimMoeda=giroMoeda?
    giroMoeda.rodada+"|"+giroMoeda.inicio+"|"+(moedaGirando?"g":"p"):"";
  if(elMoeda.dataset.anim!==chaveAnimMoeda){
    elMoeda.dataset.anim=chaveAnimMoeda;
    elMoeda.className="moeda"+(giroMoeda?
      (moedaGirando?" girando-"+giroMoeda.resultado:
       " parada-"+giroMoeda.resultado):"");
    if(moedaGirando){
      elMoeda.style.animationDuration=giroMoeda.duracao+"ms";
      elMoeda.style.animationDelay=
        (-(Date.now()-giroMoeda.inicio))+"ms";
    }else{
      elMoeda.style.animationDuration="";
      elMoeda.style.animationDelay="";
    }
  }
  $("moedaStatus").textContent=moedaGirando?
    nomeJogador(giroMoeda.por)+" jogou a moeda… todo mundo vendo a mesma. 🎲":
    giroMoeda?
      "Deu "+(giroMoeda.resultado==="cara"?"CARA 🌙":"COROA 👑")+
      " (jogada de "+nomeJogador(giroMoeda.por)+"). Qualquer pessoa pode jogar de novo.":
      "Qualquer pessoa joga a moeda e todo mundo vê o mesmo resultado.";
  $("btnMoeda").disabled=moedaGirando;
  $("btnMoeda").textContent=moedaGirando?"Moeda no ar…":"Jogar a moeda";
  agendarFecharMoeda(moeda);

  // Bombas: 3 escondidas por equipe; clicou nas 3 do outro, perdeu.
  const bombas=jogos.bombas, placarBom=placarDeHistorico(bombas.historico);
  const prontas=bombasProntas(bombas), vencedorBom=vencedorBombas(bombas);
  const outraEquipe=1-equipe;
  $("bombasPlacar").textContent=nomeEquipe(0)+" "+placarBom[0]+" × "+
    placarBom[1]+" "+nomeEquipe(1);
  $("bombasStatus").textContent=vencedorBom!==null?
    (vencedorBom===equipe?
      nomeEquipe(outraEquipe)+" clicou nas suas 3 bombas e perdeu. Sua equipe venceu 🎉":
      "Sua equipe clicou nas 3 bombas de "+nomeEquipe(outraEquipe)+
      " e perdeu. "+nomeEquipe(outraEquipe)+" venceu.")+
    " Toque em Nova partida.":
    !prontas?
      "Esconda suas 3 bombas no seu tabuleiro ("+
      bombasDe(bombas,equipe).length+"/3). "+
      nomeEquipe(outraEquipe)+" já escondeu "+
      bombasDe(bombas,outraEquipe).length+"/3 — você não vê onde.":
    vezBombas(bombas)===equipe?
      "Sua vez: clique numa casa do tabuleiro de "+nomeEquipe(outraEquipe)+
      ". Já achou "+bombasAchadas(bombas,outraEquipe)+
      " bomba(s) — se clicar nas 3, perde!":
      "Vez de "+nomeEquipe(outraEquipe)+" clicar no seu tabuleiro… "+
      "já achou "+bombasAchadas(bombas,equipe)+" das suas bombas.";
  $("bombasMeuTitulo").textContent="Seu tabuleiro · "+nomeEquipe(equipe);
  $("bombasOutroTitulo").textContent="Tabuleiro de "+nomeEquipe(outraEquipe);
  [[equipe,$("bombasMeuGrade")],[outraEquipe,$("bombasOutroGrade")]]
  .forEach(([tabuleiro,grade])=>{
    grade.innerHTML="";
    const minhas=bombasDe(bombas,tabuleiro);
    for(let i=0;i<BOMBAS_CASAS;i++){
      const btn=document.createElement("button");
      const revelada=bombas.reveladas[tabuleiro].includes(i);
      const ehBomba=minhas.includes(i);
      const mostrarBomba=tabuleiro===equipe||vencedorBom!==null;
      btn.className="bombaCasa"+
        (revelada?(ehBomba?" explodiu":" segura"):
         mostrarBomba&&ehBomba?" bomba":"");
      btn.textContent=revelada?(ehBomba?"💥":"✓"):
        mostrarBomba&&ehBomba?"💣":"";
      btn.disabled=vencedorBom!==null||
        (tabuleiro===equipe?prontas:
          !prontas||vezBombas(bombas)!==equipe||revelada);
      btn.setAttribute("aria-label","Casa "+(i+1)+" do tabuleiro de "+
        nomeEquipe(tabuleiro)+
        (revelada?(ehBomba?", bomba encontrada":", casa segura"):
         mostrarBomba&&ehBomba?", sua bomba escondida":", escondida"));
      btn.onclick=()=>clicarBombas(tabuleiro,i);
      grade.appendChild(btn);
    }
  });
  $("btnBombasNova").textContent=vencedorBom!==null?
    "Nova partida":"Reiniciar partida";
}

// ---------- render ----------
function render(){
  if(!state)return;
  $("codigoSala").textContent=state.code;
  const cap=capacidadeValida(state.capacidade);
  $("nomesSala").textContent=[0,1,2,3].filter(i=>i<cap).map(i=>
    state.nomes[i]||("aguardando pessoa "+(i+1)+"…")).join("  ·  ")+
    (cap===4?"  (2 casais)":"");
  if(!emChamada&&!chamadaPendente)
    atualizarPalcoChamada(estadoVisualChamada==="erro"?"erro":"idle",
      estadoVisualChamada==="erro"?$("rotuloChamada").textContent:"Pronto para ligar",
      $("statusChamada").textContent||"Escolha voz ou câmera.");
  desenharRoleta();renderEditor();renderJogos();
  const ativas=fatiasAtivas(state), emGiro=girando();
  $("btnGirar").disabled=emGiro||ativas.length<2||ativas.length>MAX_ATIVAS;
  $("btnGirar").textContent=emGiro?"Roleta girando…":"Girar a roleta";
  $("statusRoleta").textContent=emGiro?
    (state.giro.por===me?"Você girou. Todo mundo está vendo a mesma roleta.":
      (state.nomes[state.giro.por]||"Alguém")+" girou. Você está vendo a mesma roleta."):
    ativas.length<2?"Escrevam e marquem pelo menos 2 fatias pra girar.":
    ativas.length+" fatias prontas. Qualquer pessoa da sala pode girar.";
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
  state=migrarEstado(sessao.state);entradaNova=false;
  iniciarSala(sessao.code,sessao.me,true);
})();
if(!salaAtiva)verificarServidor();
}
