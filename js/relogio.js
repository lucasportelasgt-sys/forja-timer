/*
 * relogio.js — o relógio do treino.
 *
 * Regra de ouro: o tempo é calculado pela HORA DO CELULAR, nunca somando
 * segundos. Guardamos "quando começou a contar" e "quanto já tinha contado
 * antes da última pausa". Assim:
 *  - pausar 1 minuto e retomar não ganha nem perde nada;
 *  - se a tela bloquear e o navegador "dormir", ao voltar o tempo está certo.
 *
 * `agora` pode ser trocado nos testes por um relógio de mentira.
 */
(function () {
  'use strict';

  function Cronometro(fases, agora) {
    this.fases = fases;
    this.agora = agora || function () { return Date.now(); };
    this.inicios = [];          // em que milissegundo cada fase começa
    let t = 0;
    for (const f of fases) { this.inicios.push(t); t += f.duracao * 1000; }
    this.total = t;             // duração total em ms
    this.acumulado = 0;         // ms contados até a última pausa
    this.marco = null;          // hora em que começou/retomou (null = parado)
    this.comecouEm = null;      // hora real do início (para o resumo)
    this.terminouEm = null;
  }

  Cronometro.prototype.rodando = function () { return this.marco !== null; };

  Cronometro.prototype.decorrido = function () {
    const d = this.acumulado + (this.marco !== null ? this.agora() - this.marco : 0);
    return Math.min(this.total, Math.max(0, d));
  };

  Cronometro.prototype.iniciar = function () {
    if (this.marco !== null) return;
    if (this.comecouEm === null) this.comecouEm = this.agora();
    this.marco = this.agora();
  };

  Cronometro.prototype.pausar = function () {
    if (this.marco === null) return;
    const d = this.decorrido();
    this.fecharTrecho();
    this.acumulado = d;
    this.marco = null;
  };

  // Pula para um ponto exato (em ms), mantendo rodando se estava rodando
  Cronometro.prototype.irPara = function (ms) {
    if (this.marco !== null) { this.fecharTrecho(); this.marco = this.agora(); }
    this.acumulado = Math.min(this.total, Math.max(0, ms));
  };

  // Tempo realmente treinado (sem pausas e sem o que foi pulado).
  // Cada "trecho" vai de quando começou a rodar até agora (ou até o fim do treino).
  Cronometro.prototype.trechoAtual = function () {
    if (this.marco === null) return 0;
    const fimDoTreino = this.marco + (this.total - this.acumulado);
    return Math.max(0, Math.min(this.agora(), fimDoTreino) - this.marco);
  };
  Cronometro.prototype.fecharTrecho = function () {
    this.treinado = (this.treinado || 0) + this.trechoAtual();
  };
  Cronometro.prototype.tempoTreinado = function () {
    return (this.treinado || 0) + this.trechoAtual();
  };

  Cronometro.prototype.indiceEm = function (ms) {
    if (ms >= this.total) return this.fases.length; // acabou
    let i = 0;
    while (i + 1 < this.inicios.length && this.inicios[i + 1] <= ms) i++;
    return i;
  };

  // Pular: vai para o começo da próxima fase
  Cronometro.prototype.pular = function () {
    const i = this.indiceEm(this.decorrido());
    if (i >= this.fases.length) return;
    this.irPara(i + 1 < this.fases.length ? this.inicios[i + 1] : this.total);
  };

  // Voltar: se já passou de 2 s na fase, volta ao começo dela;
  // senão, vai para o começo da fase anterior.
  Cronometro.prototype.voltar = function () {
    const d = this.decorrido();
    let i = Math.min(this.indiceEm(d), this.fases.length - 1);
    if (d - this.inicios[i] < 2000 && i > 0) i--;
    this.irPara(this.inicios[i]);
  };

  Cronometro.prototype.estado = function () {
    const d = this.decorrido();
    const i = this.indiceEm(d);
    const fim = i >= this.fases.length;
    if (fim && this.terminouEm === null) this.terminouEm = this.agora();
    const fase = fim ? null : this.fases[i];
    const restanteFase = fim ? 0 : this.inicios[i] + fase.duracao * 1000 - d;
    return {
      indice: i,
      fase: fase,
      concluido: fim,
      decorrido: d,
      restanteFase: restanteFase,
      // número mostrado na tela: 3, 2, 1 (arredonda para cima)
      segundoTela: Math.ceil(restanteFase / 1000),
      restanteTotal: this.total - d,
      progresso: this.total ? d / this.total : 1
    };
  };

  // Quantas passagens de cada bloco foram completadas até agora
  Cronometro.prototype.passagensConcluidas = function (treino) {
    const d = this.decorrido();
    const cont = treino.blocos.map(function () { return 0; });
    this.fases.forEach(function (f, i) {
      const ultimoEx = f.tipo === 'execucao' && f.exercicio === treino.blocos[f.bloco].exercicios.length - 1;
      if (ultimoEx && this.inicios[i] + f.duracao * 1000 <= d) cont[f.bloco]++;
    }, this);
    return cont;
  };

  window.Cronometro = Cronometro;
})();
