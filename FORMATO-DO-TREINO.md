# Formato do treino (JSON)

É assim que o Forja Timer guarda cada treino. O mesmo formato vai dentro do link
de compartilhamento, então o app **Forja Treino** pode gerar links que abrem o
treino prescrito direto no timer do aluno.

## Exemplo (o treino de 9 min 40 s)

```json
{
  "formato": "portela-timer",
  "versao": 1,
  "nome": "HIIT Pernas",
  "iniciar": 10,
  "blocos": [
    {
      "nome": "Bloco A",
      "passagens": 3,
      "descansoPassagens": 60,
      "descansoDepois": 60,
      "exercicios": [
        { "nome": "Agachamento", "execucao": 40, "transicao": 15 },
        { "nome": "Flexão",      "execucao": 40, "transicao": 15 },
        { "nome": "Burpee",      "execucao": 40, "transicao": 15 }
      ]
    }
  ]
}
```

Todos os tempos são em **segundos** (números inteiros, de 0 a 5999).

| Campo | O que é |
|---|---|
| `nome` | Nome do treino |
| `iniciar` | Contagem regressiva antes do 1º exercício (só no começo do treino) |
| `blocos[].nome` | Nome do bloco (ex.: "Tabata") |
| `blocos[].passagens` | Quantas vezes o circuito do bloco se repete (1 a 99) |
| `blocos[].descansoPassagens` | Descanso depois de cada passagem, menos a última |
| `blocos[].descansoDepois` | Descanso entre este bloco e o próximo (ignorado no último bloco) |
| `exercicios[].execucao` | Tempo de execução |
| `exercicios[].transicao` | Pausa até o próximo exercício (ignorada no último exercício da passagem, porque ali entra o descanso) |

Campos que faltarem recebem um valor padrão, e números fora dos limites são corrigidos.
O campo `id` existe no celular, mas não precisa ir no link.

## Como montar o link

```
https://ENDERECO-DO-TIMER/#t=<treino>
```

`<treino>` pode ser:

1. **O JSON em base64url** (é o que o timer gera ao compartilhar): JSON → UTF-8 → base64,
   trocando `+` por `-` e `/` por `_`, sem os `=` do final.
2. **O JSON puro, codificado para URL** (mais fácil de gerar em outro sistema):
   `#t=` + `encodeURIComponent(JSON.stringify(treino))`.

Quem abre o link vê "Treino recebido" com as opções **Treinar agora**, **Salvar em Meus treinos**
e **Abrir na montagem**. Nada é enviado para servidor nenhum: o treino viaja dentro do link.
