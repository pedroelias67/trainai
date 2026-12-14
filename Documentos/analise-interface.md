# TrainAI — análise de interface e organização da informação

**14 de dezembro de 2026.** Análise feita sobre o código em produção: 33 páginas,
65 rotas de API, 17 cabeçalhos escritos à mão.

Não é uma lista de opiniões sobre estética. Cada ponto abaixo foi medido no
código e diz-se o que custa a quem usa a aplicação.

---

## As quatro coisas que valem mais do que todas as outras juntas

### 1. Metade da aplicação não existe no telemóvel

A barra inferior do telemóvel tem **cinco** destinos. O cabeçalho de computador
tem até **dez**. A diferença não está escondida atrás de um «mais» — simplesmente
não há caminho:

| Só existe em computador |
|---|
| Calendário |
| Fitness |
| Chat IA |
| Sapatilhas |
| Zonas |

Isto numa aplicação instalável como PWA, feita para ser usada do telemóvel, a
seguir a um treino. As **Zonas** são o caso mais grave: é a página que diz ao
atleta em que frequência cardíaca deve correr, e ele não lhe chega pelo
telemóvel.

**O que fazer:** uma barra inferior de cinco com um quinto item «Mais» que abre
uma folha com o resto, ou quatro fixos + «Mais». A escolha dos quatro depende do
que realmente se usa a seguir a um treino — e isso mede-se, não se adivinha.

**Esforço:** pequeno. Um componente novo, nenhuma alteração de dados.

---

### 2. Há oito menus diferentes para a mesma aplicação

O cabeçalho é copiado em **17 ficheiros**, e as listas divergiram:

| Página | Itens |
|---|---|
| Início | 10 |
| Zonas, Sapatilhas | 9 |
| Plano | 8 |
| Calendário, Fitness, Chat | 7 |
| Atividades, Perfil | 5 |
| Nutrição | 4 |
| Planos (histórico) | **nenhum cabeçalho** |

«Nutrição» aparece em seis páginas e desaparece noutras cinco. «Sapatilhas» e
«Zonas» só existem em três. O utilizador que chega às Zonas pelo Início e depois
vai ao Calendário perde o caminho de volta — a mesma aplicação deixou de ter
aquela página.

Isto não é descuido de quem escreveu: é o resultado inevitável de copiar o
cabeçalho dezassete vezes. Enquanto for copiado, voltará a divergir.

**O que fazer:** um único componente de cabeçalho, uma única lista de destinos,
partilhada com a barra do telemóvel. O `src/app/dashboard/layout.tsx` já existe e
é o sítio.

**Esforço:** médio pela repetição, mas mecânico. Elimina a causa, não o sintoma.

---

### 3. Duas páginas estão fora de alcance

| Página | Quem lhe liga |
|---|---|
| `/dashboard/plans` — histórico de planos | 2 ficheiros, nenhum menu |
| `/dashboard/race-plan/[eventId]` — plano de prova | **ninguém** |

O histórico de planos é onde se vê o que já se treinou — e acabámos de lhe dar
o estado «concluído» para distinguir um bloco cumprido de um abandonado. Essa
distinção é invisível se ninguém chega lá.

A página de plano de prova não tem uma única ligação em todo o código. Ou ganha
uma, a partir da prova A, ou deve ser apagada: código vivo que ninguém alcança é
o mesmo problema do `PAUSED` que esteve anos no esquema sem ser lido.

**Esforço:** mínimo. Uma ligação cada, ou uma remoção.

---

### 4. O Perfil é uma gaveta de tralha

Hoje, por esta ordem:

1. Cartão de identificação
2. Três números (estatísticas)
3. Dados do atleta
4. **Integrações** — Strava, Intervals.icu, Garmin, compatibilidade do relógio
5. **Provas**
6. Privacidade e dados — incluindo apagar a conta
7. Notificações
8. Aparência

As **provas** não são uma definição de conta. São a coisa à volta da qual todo o
treino é construído — é delas que nasce o plano, é a prova A que manda na
ordem de tudo. Estão arrumadas entre as credenciais do Strava e o botão de
apagar a conta.

E as **integrações** são três cartões diferentes para a mesma pergunta — «o meu
relógio está ligado?» — que o atleta só faz quando alguma coisa falhou.

**O que fazer:** as provas saem para junto do plano, que é onde se pensa nelas.
As integrações juntam-se numa página só, «Ligações», com um estado por serviço.
O que sobra no perfil é o que é mesmo perfil: quem sou, como quero ser avisado,
e como apago isto.

**Esforço:** médio. Move componentes que já existem; não escreve lógica nova.

---

## Melhorias de segunda ordem

### 5. Três coisas chamam-se quase o mesmo

`Plano` (o bloco em curso), `Planos` (o histórico) e `Plano → Editar` (as
preferências de treino: dias da semana, dia do longo, horas). O terceiro é o
mais enganador: não edita o plano, edita as **preferências a partir das quais os
planos são gerados** — e foi exactamente por isso que perguntaste onde é que se
definiam os dias de treino.

**Sugestão:** `Plano` · `Histórico` · e as preferências passam a `Preferências de
treino`, dentro do perfil ou visíveis no momento de gerar.

### 6. A página inicial não começa pelo que é urgente

Ordem actual: aviso do relógio → Hoje e Amanhã → previsão de prova → atividades
recentes → **esta semana** → bem-estar → dois gráficos.

«Esta semana» aparece **depois** das atividades recentes, o que obriga a saltar
para trás para perceber se a semana está em dia. E a previsão de prova — um
número que muda de mês a mês — está acima do que aconteceu ontem.

**Sugestão:** o que exige acção primeiro (hoje, amanhã, esta semana), o que
informa a seguir (atividades, bem-estar), o que é contexto no fim (previsão,
gráficos).

### 7. O estado de cada ligação só se vê indo lá

Se o Strava deixar de sincronizar, nada no Início o diz — descobre-se ao notar
que faltam treinos. Existe já o `WatchNoticeBanner` para o relógio; o mesmo
mecanismo serve para o Strava.

### 8. Grau A/B/C sem explicação

Resolvemos metade ontem: a prova principal diz agora «A · prova principal». As
provas B e C continuam a ser uma letra. Um atleta novo não sabe que B significa
«alivio três dias antes» e C significa «corro como treino».

**Sugestão:** B → «importante», C → «como treino», com a letra em segundo plano.

### 9. Não há caminho de volta das páginas de detalhe

`session/[id]`, `activity/[id]` e `plans/[id]` são onde o atleta passa mais
tempo, e nenhuma tem navegação própria — só o botão do browser.

---

## O que eu não recomendo mexer

**O vocabulário dos treinos.** EASY, TEMPO, INTERVALS, LONG são a linguagem do
atleta e estão certos. O problema nunca foi o vocabulário de treino — foi o
vocabulário da aplicação sobre si própria («bloco», «arquivado», «A»).

**Os gráficos.** Carga semanal e evolução de ritmo fazem o que devem.

**A estética.** Os cartões, o contraste e o modo escuro estão coerentes. O
problema desta aplicação não é o aspecto: é saber onde estão as coisas.

---

## Por onde começar

| | Melhoria | Impacto | Esforço |
|---|---|---|---|
| 1 | Barra inferior com acesso a tudo | **Alto** | Pequeno |
| 2 | Cabeçalho único partilhado | **Alto** | Médio |
| 3 | Ligar o histórico; decidir o plano de prova | Médio | Mínimo |
| 4 | Provas saem do perfil; integrações juntas | **Alto** | Médio |
| 5 | Renomear Plano/Histórico/Preferências | Médio | Pequeno |
| 6 | Reordenar a página inicial | Médio | Pequeno |
| 7 | Aviso de sincronização parada | Médio | Pequeno |
| 8 | Explicar B e C | Baixo | Mínimo |
| 9 | Navegação nas páginas de detalhe | Médio | Pequeno |

**A 2 antes da 1.** Fazer a barra do telemóvel enquanto o cabeçalho está copiado
em dezassete sítios cria uma nona lista de destinos para divergir das outras
oito. Unificado primeiro, a barra do telemóvel passa a ler a mesma lista e o
problema não volta.
