/**
 * O conteúdo da Ajuda, num sítio só.
 *
 * Isto é a origem única: a página /dashboard/ajuda lê daqui, e o manual em
 * Documentos/ é gerado daqui. Escrever a mesma explicação em dois sítios é a
 * forma certa de, daqui a seis meses, ter duas explicações diferentes — foi
 * exactamente o que aconteceu ao menu, copiado em dezassete páginas até cada
 * uma listar coisas diferentes.
 *
 * As perguntas não são inventadas. Quase todas são dúvidas que apareceram a
 * usar a aplicação a sério.
 */

export type Topico = {
  /** Âncora na página e no manual. */
  id: string;
  pergunta: string;
  /** Parágrafos. Markdown leve: **negrito** e `código`. */
  resposta: string[];
  /** Ids de tópicos relacionados. */
  ver?: string[];
};

export type Seccao = {
  id: string;
  titulo: string;
  intro: string;
  topicos: Topico[];
};

export const AJUDA: Seccao[] = [
  {
    id: "comecar",
    titulo: "Primeiros passos",
    intro: "O que fazer na primeira meia hora, pela ordem que faz diferença.",
    topicos: [
      {
        id: "o-que-e",
        pergunta: "O que é isto, em duas linhas?",
        resposta: [
          "Um treinador que te escreve um plano de treino para a prova que escolheste, " +
            "olha para o que realmente correste e ajusta o plano à medida que as semanas passam.",
          "Não é um diário de treinos nem um substituto do Strava. O Strava regista o que " +
            "fizeste; isto decide o que vais fazer a seguir, e porquê.",
        ],
        ver: ["ligar-strava", "criar-prova"],
      },
      {
        id: "ordem-das-coisas",
        pergunta: "Por que ordem devo fazer as coisas?",
        resposta: [
          "**1. Liga o Strava.** Sem ele a aplicação não sabe nada do que corres, e um plano " +
            "feito às cegas não se ajusta a ninguém.",
          "**2. Cria a tua prova.** A prova é o que dá sentido ao resto — é dela que sai a " +
            "duração do plano, o volume de cada semana e o alívio final.",
          "**3. Gera o plano.** Fica tudo escrito, semana a semana.",
          "**4. Liga o Intervals.icu**, se quiseres os treinos no relógio em vez de os leres no telemóvel.",
          "Os três primeiros passos levam uns minutos. O quarto é o que mais pessoas adiam e " +
            "o que mais muda o dia a dia.",
        ],
        ver: ["ligar-strava", "criar-prova", "gerar-plano", "intervals-para-que"],
      },
      {
        id: "ligar-strava",
        pergunta: "Como ligo o Strava?",
        resposta: [
          "**Perfil → Ligações → Strava**, e autorizas na página do próprio Strava.",
          "A partir daí, cada treino que registares aparece aqui sozinho, com ritmo, " +
            "frequência cardíaca e desnível. Não tens de carregar em nada.",
          "Os treinos que já tinhas registados antes de ligar também são trazidos, por isso " +
            "a aplicação começa já a saber alguma coisa sobre ti.",
        ],
        ver: ["strava-parou", "ligacoes-tres"],
      },
    ],
  },

  {
    id: "dia-a-dia",
    titulo: "O treino de cada dia",
    intro: "O que vês quando abres a aplicação de manhã, e o que fazer com isso.",
    topicos: [
      {
        id: "pagina-inicial",
        pergunta: "O que é o Início?",
        resposta: [
          "O treino de hoje em cima, o de amanhã a seguir, depois como vai a semana e a " +
            "pergunta diária sobre como te sentes. Mais abaixo, o que correste ultimamente " +
            "e a previsão para a tua prova.",
          "Está por esta ordem de propósito: primeiro o que tens para fazer, depois o que já " +
            "aconteceu, e no fim os números que mudam de mês a mês.",
        ],
      },
      {
        id: "sessao-ritmos",
        pergunta: "A sessão diz-me um ritmo. Tenho de o cumprir à risca?",
        resposta: [
          "O ritmo é um alvo, não uma obrigação. Serve para te dizer em que esforço a sessão " +
            "foi pensada — um fácil feito depressa demais deixa de ser fácil e estraga o " +
            "treino duro do dia seguinte.",
          "Quando a sessão tem um bloco principal (intervalos, por exemplo), o ritmo indicado " +
            "é **o do bloco**, não o do aquecimento nem o da recuperação. A sessão diz-te isso " +
            "quando é o caso.",
          "Em trilho o ritmo não é alvo nenhum. Numa subida de 12% o ritmo diz-te apenas que " +
            "há uma subida de 12%, por isso em percursos com desnível a aplicação deixa de " +
            "julgar o ritmo e olha para o esforço.",
        ],
        ver: ["zonas-o-que-sao", "trail-ritmo"],
      },
      {
        id: "falhei-treino",
        pergunta: "Falhei um treino. E agora?",
        resposta: [
          "Nada. Não tens de apagar nem de marcar nada: no domingo à noite a aplicação olha " +
            "para a semana e tem isso em conta na semana seguinte.",
          "Falhar um treino não desfaz o plano. Falhar três semanas seguidas é outra conversa, " +
            "e aí vale mais suspender o plano do que arrastá-lo.",
        ],
        ver: ["suspender-plano", "relatorio-semanal"],
      },
      {
        id: "trocar-dias",
        pergunta: "Posso trocar os dias dos treinos?",
        resposta: [
          "Podes, no **Calendário** — arrastas a sessão para outro dia.",
          "Há um cuidado que vale a pena: dois treinos duros seguidos custam mais do que a " +
            "soma dos dois. Se trocares o longo de domingo para sábado e tinhas intervalos no " +
            "sábado, passaste a ter o fim-de-semana todo pesado.",
        ],
      },
      {
        id: "analise-do-treino",
        pergunta: "Quem comenta cada treino que faço?",
        resposta: [
          "Assim que a corrida chega do Strava, o treinador compara-a com o que estava pedido " +
            "e escreve umas linhas sobre **essa** sessão: se cumpriste, onde te desviaste e o " +
            "que fazer no treino seguinte. Aparece na página da sessão, logo abaixo dos números, " +
            "em **Análise do treino**.",
          "Não confundas com a **nota do treinador**, mais abaixo na mesma página: essa é a dica " +
            "escrita *antes* de correres, sobre o erro mais comum naquele tipo de sessão — ou, " +
            "se a sessão tiver sido ajustada na adaptação de domingo, a razão desse ajuste.",
          "A análise usa as zonas de frequência cardíaca que a aplicação calcula para ti, as " +
            "mesmas da página das Zonas — não as que tiveres configuradas no Strava, que podem " +
            "ser diferentes. As barras de zonas que vês nos ecrãs são contadas da mesma " +
            "maneira, por isso o que lês nos números é o mesmo que o treinador leu.",
          "Se um treino não tiver análise, ou é anterior a esta funcionalidade, ou não ficou " +
            "ligado a nenhuma sessão do plano. A análise de domingo apanha-o à mesma.",
        ],
        ver: ["relatorio-semanal"],
      },
      {
        id: "relatorio-semanal",
        pergunta: "O que é o relatório semanal?",
        resposta: [
          "Ao domingo à noite a aplicação compara o que estava planeado com o que correste e " +
            "escreve-te uma análise da semana. Chega por email e fica guardada no plano.",
          "É também nesse momento que a semana seguinte é ajustada: se cumpriste tudo com " +
            "folga, sobe; se foi à rasca, alivia.",
          "É diferente da **análise do treino**, que é escrita treino a treino, à medida que " +
            "cada corrida chega. Esta olha para a semana inteira e é a que muda o plano.",
        ],
        ver: ["segunda-feira", "analise-do-treino"],
      },
      {
        id: "segunda-feira",
        pergunta: "O que acontece à segunda-feira?",
        resposta: [
          "Logo depois da meia-noite o plano avança uma semana e, se for preciso, escreve " +
            "mais semanas à frente.",
          "O plano é mantido com **oito semanas escritas à tua frente**, não o bloco todo de " +
            "uma vez. As semanas lá para o fim seriam reescritas pela adaptação semanal muito " +
            "antes de chegarem, por isso não vale a pena escrevê-las já.",
        ],
      },
    ],
  },

  {
    id: "provas",
    titulo: "As provas e o plano",
    intro: "Como se cria uma prova, o que significam os graus A, B e C, e como nasce o plano.",
    topicos: [
      {
        id: "criar-prova",
        pergunta: "Como crio uma prova?",
        resposta: [
          "Vais a **Plano** e, na caixa das provas lá em baixo, acrescentas a prova: nome, " +
            "data, distância e o que queres dela.",
          "A prova principal fica em destaque, no topo da lista. As outras aparecem a seguir, " +
            "por grau e por data.",
        ],
        ver: ["graus-abc", "gerar-plano", "objetivo-prova"],
      },
      {
        id: "graus-abc",
        pergunta: "O que querem dizer o A, o B e o C?",
        resposta: [
          "**A — prova principal.** É a prova para que o plano é construído. Tem alívio " +
            "completo antes (o chamado *taper*) e é dela que sai tudo o resto.",
          "**B — importante.** Queres ir bem, mas não é o objetivo da época. Os três dias " +
            "antes aliviam e o dia seguinte é leve. Se for longa, faz de treino longo dessa semana.",
          "**C — como treino.** Corre-se dentro do plano, sem aliviar nada. Ocupa o lugar do " +
            "treino duro dessa semana em vez de se somar a ele.",
          "A diferença não é de importância sentimental: é de quantos dias de treino se perdem " +
            "à volta dela.",
        ],
        ver: ["criar-prova", "varias-provas"],
      },
      {
        id: "varias-provas",
        pergunta: "Quero uma prova B no meio do plano. Por que ordem faço isso?",
        resposta: [
          "**Cria as duas provas primeiro** — a A e a B — e só depois geras o plano.",
          "O plano é escrito de uma vez com tudo o que já lá está. Se gerares o plano e só " +
            "depois criares a prova B, o plano não sabe dela e tens de o gerar outra vez.",
        ],
        ver: ["graus-abc", "gerar-plano"],
      },
      {
        id: "objetivo-prova",
        pergunta: "O objetivo que ponho na prova serve para alguma coisa?",
        resposta: [
          "Serve. Se puseres um tempo-alvo, é esse ritmo que aparece na sessão do dia da " +
            "prova — e não um ritmo inventado a partir do modelo.",
          "Vale para as provas B e C também, não só para a principal: uma prova B corrida a " +
            "sério prepara-se de maneira diferente de uma corrida só para acabar.",
        ],
      },
      {
        id: "gerar-plano",
        pergunta: "Como gero o plano?",
        resposta: [
          "Na página **Plano**, na própria prova, carregas em gerar. Não tens de ir a lado " +
            "nenhum buscar o botão.",
          "Demora um bocado — está a escrever semana a semana, com os treinos todos e as " +
            "notas do treinador.",
        ],
        ver: ["criar-prova", "plano-nao-aparece"],
      },
      {
        id: "plano-nao-aparece",
        pergunta: "Gerei um plano novo e ele não aparece como ativo.",
        resposta: [
          "Se tinhas um plano anterior que já terminou, ele continuava marcado como ativo e " +
            "tapava o novo. Isso está resolvido: o plano antigo passa a concluído no dia em " +
            "que a prova dele se corre, e o novo fica ativo.",
          "Se ainda vires os dois, o plano anterior ainda não chegou ao fim. Podes arquivá-lo " +
            "na página do plano.",
        ],
      },
      {
        id: "suspender-plano",
        pergunta: "Lesionei-me. Tenho de abandonar o plano?",
        resposta: [
          "Não. Na página **Plano** há **suspender**, e podes dizer porquê.",
          "Enquanto está suspenso não te são enviados treinos para o relógio nem te chateia " +
            "com sessões que não vais fazer. Quando voltares, retomas, e as semanas que " +
            "faltavam são empurradas para a frente em bloco — não perdes o plano, só o atrasas.",
          "Abandonar é diferente: arquiva o plano e não há volta atrás.",
        ],
        ver: ["falhei-treino"],
      },
      {
        id: "estrategia-prova",
        pergunta: "Há alguma ajuda para o dia da prova?",
        resposta: [
          "Há. Em cada prova futura tens **Estratégia para o dia da prova**: a que ritmo sair, " +
            "quando beber, o que fazer se correr mal. Podes imprimir ou guardar em PDF.",
          "É gerada a partir do teu perfil e dos teus treinos recentes, por isso vale mais " +
            "gerá-la perto da prova do que com meses de antecedência.",
        ],
      },
    ],
  },

  {
    id: "relogio",
    titulo: "O relógio e as ligações",
    intro: "Três serviços, e cada um serve para uma coisa diferente.",
    topicos: [
      {
        id: "ligacoes-tres",
        pergunta: "Strava, Intervals.icu, Garmin — para que serve cada um?",
        resposta: [
          "**Strava: o que entra.** Traz cada treino que registas, com ritmo, frequência " +
            "cardíaca e desnível. Sem isto a aplicação não sabe o que andas a fazer.",
          "**Intervals.icu: o que sai.** Leva os treinos da semana até ao calendário do " +
            "relógio, com os passos e as zonas. É a ponte para Garmin, COROS, Suunto e Wahoo.",
          "**Garmin: como estás.** Sono, variabilidade cardíaca e frequência em repouso — é " +
            "daqui que saem as tuas zonas de treino.",
          "Estão todos em **Perfil → Ligações**.",
        ],
        ver: ["intervals-para-que", "zonas-repouso"],
      },
      {
        id: "intervals-para-que",
        pergunta: "Porquê o Intervals.icu e não o Garmin diretamente?",
        resposta: [
          "Porque a Garmin não abre a porta: a API que permitiria escrever treinos no " +
            "calendário do relógio não está disponível para aplicações pequenas.",
          "O Intervals.icu faz essa ponte, é gratuito, e liga-se a praticamente todas as " +
            "marcas. Faz-se uma vez e esquece-se.",
        ],
        ver: ["treinos-nao-chegam"],
      },
      {
        id: "treinos-nao-chegam",
        pergunta: "Os treinos não aparecem no meu relógio.",
        resposta: [
          "A aplicação costuma dizer-te qual é o problema, numa faixa no topo do Início e do " +
            "Plano. Vale a pena ler o que lá está, porque as causas são diferentes:",
          "**Falta ligar o Intervals.icu.** O mais comum.",
          "**Os treinos param no Intervals.icu.** A chave está certa mas o relógio não está " +
            "autorizado a receber treinos planeados. Isso liga-se nas definições do próprio " +
            "Intervals.icu, no bloco da tua marca.",
          "**Chegam sem ritmos.** Falta o limiar configurado no Intervals.icu — o treino " +
            "aparece mas sem os alvos.",
        ],
        ver: ["intervals-para-que"],
      },
      {
        id: "strava-parou",
        pergunta: "Os meus treinos deixaram de aparecer na aplicação.",
        resposta: [
          "É a falha mais silenciosa que esta aplicação tem: nada dá erro, nenhuma página " +
            "fica estranha, a lista de atividades é que simplesmente pára de crescer.",
          "Agora a aplicação avisa-te. Se a ligação ao Strava foi removida ou está a falhar, " +
            "aparece uma faixa a dizê-lo, com o caminho para a voltar a ligar.",
          "Se passares mais de uma semana sem nada registado e tiveres um plano a correr, " +
            "também te pergunta — pode ser que tenhas estado parado, pode ser que a ligação " +
            "tenha caído, e vale a pena saberes qual.",
        ],
        ver: ["ligar-strava"],
      },
    ],
  },

  {
    id: "numeros",
    titulo: "Os números",
    intro: "Zonas, forma, fadiga e previsões — o que significam e em que acreditar.",
    topicos: [
      {
        id: "zonas-o-que-sao",
        pergunta: "O que são as zonas?",
        resposta: [
          "Cinco faixas de frequência cardíaca, da mais leve à mais dura. Quase todo o treino " +
            "acontece nas duas primeiras — correr devagar a sério é o que permite correr " +
            "depressa nos dias em que é para correr depressa.",
          "A página **Zonas** mostra-te as tuas, com os batimentos e o ritmo de cada uma. São " +
            "estas as zonas de toda a aplicação: é nelas que os treinos te são pedidos, é nelas " +
            "que o treinador julga cada sessão, e é nelas que se conta o tempo por zona das " +
            "tuas corridas.",
        ],
        ver: ["zonas-repouso", "zonas-strava", "sessao-ritmos"],
      },
      {
        id: "zonas-strava",
        pergunta: "O tempo por zona não bate certo com o do Strava.",
        resposta: [
          "Não tem de bater: são duas contas diferentes. O Strava mede contra a frequência " +
            "máxima que tiveres configurado **lá**; esta aplicação mede contra as tuas zonas, as " +
            "da página **Zonas**, que são as mesmas em que os treinos te são pedidos. A " +
            "diferença chega a ser de uma zona inteira — um longo a 143 de média pode ser Z3 " +
            "aqui e Z4 no Strava.",
          "Por baixo das barras há sempre uma linha a dizer qual das duas estás a ver. Quando " +
            "diz que são do Strava é por um de dois motivos: ou falta a tua FC máxima no perfil, " +
            "e sem ela não há zonas tuas para desenhar, ou aquela atividade não trouxe os " +
            "batimentos segundo a segundo — entrada manual, ou passadeira sem banda no peito.",
          "As corridas anteriores a esta mudança só passam às tuas zonas depois de uma " +
            "sincronização. As do último mês entram sozinhas na primeira que fizeres.",
        ],
        ver: ["zonas-o-que-sao", "analise-do-treino"],
      },
      {
        id: "zonas-repouso",
        pergunta: "As minhas zonas parecem erradas.",
        resposta: [
          "Provavelmente falta a frequência cardíaca em repouso. Sem ela as zonas são " +
            "calculadas só a partir da máxima, e saem bastante mais baixas do que deviam — a " +
            "Z1 pode começar nuns 89 batimentos, que não é zona de corrida nenhuma.",
          "Com o Garmin ligado, a aplicação lê a tua frequência em repouso sozinha, uma vez " +
            "por semana, a partir da mediana dos últimos 30 dias. Não tens de a estimar.",
          "A página avisa-te quando as zonas estão a ser calculadas sem ela.",
          "Quando as tuas zonas mudam — porque mediste a frequência em repouso, ou corrigiste " +
            "a máxima — o tempo por zona das corridas antigas muda com elas, porque é recontado " +
            "a partir dos batimentos. Já os treinos que o plano escreveu antes disso ficam com " +
            "os batimentos que tinham no dia em que foram escritos; as semanas que ainda não " +
            "foram detalhadas é que saem com as zonas novas. Se um treino já escrito te pedir " +
            "batimentos que não batem com a página das **Zonas**, é a página que está certa.",
        ],
        ver: ["ligacoes-tres", "zonas-strava"],
      },
      {
        id: "forma-fadiga",
        pergunta: "O que é a Forma e a Fadiga na página Fitness?",
        resposta: [
          "**Forma crónica** é a carga que foi entrando nas últimas seis semanas — é a tua " +
            "base, e sobe devagar.",
          "**Fadiga** é a carga da última semana — sobe e desce depressa.",
          "A diferença entre as duas diz-te se estás fresco ou cansado. Muito cansado durante " +
            "um bloco é normal; muito cansado na semana da prova é sinal de que o alívio não " +
            "foi suficiente.",
        ],
      },
      {
        id: "previsao-prova",
        pergunta: "A previsão para a minha prova está disparatada.",
        resposta: [
          "A previsão sai dos teus recordes pessoais, convertidos para a distância da prova. " +
            "Se um deles foi uma prova atípica — um dia mau, calor a mais, uma lesão a meio — " +
            "pode puxar tudo para o lado errado.",
          "A aplicação escolhe a referência com cuidado: prefere a distância mais próxima da " +
            "prova e não extrapola a partir de distâncias curtas de mais. Uma meia maratona " +
            "corrida mal deixou de ser a previsão para sempre.",
          "Se mesmo assim não bate certo, o caminho é teres uma prova recente boa — é o único " +
            "dado que corrige isto a sério.",
        ],
      },
      {
        id: "trail-ritmo",
        pergunta: "Porque é que em trilho não me aparece ritmo?",
        resposta: [
          "Porque em terreno com desnível o ritmo não diz nada. Correr a 7:00/km numa subida " +
            "de 12% pode ser um esforço enorme, e a 4:30/km numa descida pode ser passeio.",
          "O trilho aqui é **terreno**, não é uma modalidade à parte: é a mesma corrida, num " +
            "piso diferente. O que muda é que a aplicação deixa de julgar o ritmo e passa a " +
            "olhar para o esforço e para o desnível.",
        ],
        ver: ["sessao-ritmos"],
      },
    ],
  },

  {
    id: "problemas",
    titulo: "Quando algo não bate certo",
    intro: "As perguntas que aparecem quando alguma coisa parece estranha.",
    topicos: [
      {
        id: "onde-esta-tudo",
        pergunta: "Não encontro uma página que sei que existe.",
        resposta: [
          "Num computador, os quatro destinos principais estão no topo e o resto está em " +
            "**Mais**. Num telemóvel é igual: quatro na barra de baixo e **Mais** abre o resto.",
          "Lá dentro estão Fitness, Zonas, Nutrição, Sapatilhas, Histórico, Chat IA e Perfil, " +
            "cada um com uma linha a dizer o que lá está.",
        ],
      },
      {
        id: "telemovel",
        pergunta: "Posso usar isto no telemóvel como uma app?",
        resposta: [
          "Podes. Abre o site no telemóvel e instala-o no ecrã principal — fica com ícone " +
            "próprio e abre sem a barra do browser.",
          "Funciona offline para ver o treino do dia, o que é útil quando sais de casa sem " +
            "rede e queres confirmar o que tens para fazer.",
        ],
      },
      {
        id: "chat",
        pergunta: "O Chat IA sabe do meu treino?",
        resposta: [
          "Sabe. Tem acesso ao teu plano e às tuas atividades recentes, por isso podes " +
            "perguntar-lhe coisas concretas: se podes trocar o treino de amanhã, o que comer " +
            "antes do longo, o que fazer com uma dor.",
          "Não substitui um médico. Para dores que não passam, a resposta certa é sempre a " +
            "mesma e não é dada por um computador.",
        ],
      },
      {
        id: "apagar-conta",
        pergunta: "Como apago a minha conta e os meus dados?",
        resposta: [
          "**Perfil → Privacidade e Dados**. Apaga tudo: treinos, planos, provas e a conta.",
          "Não é reversível e não fica cópia tua nas cópias de segurança seguintes.",
        ],
      },
    ],
  },
];

/** Todos os tópicos, achatados — para a pesquisa e para os links entre eles. */
export const TODOS_OS_TOPICOS: (Topico & { seccao: string; seccaoId: string })[] =
  AJUDA.flatMap(s => s.topicos.map(t => ({ ...t, seccao: s.titulo, seccaoId: s.id })));

export function topicoPorId(id: string): Topico | undefined {
  return TODOS_OS_TOPICOS.find(t => t.id === id);
}

/**
 * Procura sem acentos e sem distinguir maiúsculas: quem escreve "zonas cardiacas"
 * à pressa no telemóvel deve encontrar o mesmo que quem escreve "cardíacas".
 */
export function semAcentos(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function procurar(termo: string): (Topico & { seccao: string; seccaoId: string })[] {
  const q = semAcentos(termo.trim());
  if (q.length < 2) return [];
  return TODOS_OS_TOPICOS.filter(t =>
    semAcentos(t.pergunta).includes(q) || t.resposta.some(p => semAcentos(p).includes(q)),
  );
}
