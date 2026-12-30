import styles from './secretary-help.module.css';

// Passo a passo das tarefas mais comuns da secretaria, em português simples.
const guides: {
  title: string;
  intro?: string;
  steps: string[];
  note?: string;
}[] = [
  {
    title: 'Colocar uma turma nova no portal',
    intro:
      'A turma é criada pela planilha .xls exportada do sistema da escola. Cada aba da planilha é uma turma.',
    steps: [
      'Clique em Importar integrado ou Importar subsequente, conforme a turma.',
      'Arraste a planilha para a área do arquivo (ou clique em Escolher arquivo) e clique em Ler arquivo.',
      'Confira o código da turma, o curso, a série ou módulo e o ano de cada aba. Marque Conferi turma em cada uma.',
      'Clique em Gerar prévia e veja quem é novo, quem mudou e se há conflito.',
      'Clique em Aplicar importação e confirme.',
      'No resultado, use Confirmar matrículas e depois Liberar primeiro acesso em cada turma importada.',
    ],
    note: 'Se o código ou o ano da turma estiverem errados, corrija a exportação e leia o arquivo de novo: esses dados não são editados no portal.',
  },
  {
    title: 'Confirmar as matrículas de uma turma',
    intro:
      'Aluno importado ou cadastrado à mão entra como Matrícula a conferir e só consegue pedir declaração depois da conferência.',
    steps: [
      'Abra Alunos. As turmas com pendência mostram quantas matrículas estão a conferir.',
      'Clique em Confirmar matrículas no cartão da turma.',
      'Confira a lista de alunos, escreva o motivo e marque que conferiu a lista.',
      'Clique em Confirmar. Cada aluno recebe o próprio registro no histórico.',
    ],
    note: 'Se algum aluno ficar de fora, abra Ver aluno e bloqueios dele e use Conferir situação escolar.',
  },
  {
    title: 'Liberar o primeiro acesso dos alunos',
    intro:
      'Aluno importado ou cadastrado à mão só consegue criar a conta no portal depois que a secretaria libera o primeiro acesso.',
    steps: [
      'Abra Alunos. O cartão da turma mostra quantos alunos estão sem primeiro acesso.',
      'Clique em Liberar primeiro acesso no cartão da turma.',
      'Confira a lista de alunos, escreva o motivo e marque que conferiu a lista.',
      'Clique em Liberar. Cada aluno recebe o próprio registro no histórico.',
      'Para um aluno só, abra Ver aluno e bloqueios e clique em Liberar primeiro acesso.',
    ],
    note: 'Aluno sem filiação no cadastro faz o primeiro acesso só com matrícula e nascimento. A janela avisa quantos são antes de liberar.',
  },
  {
    title: 'Encontrar um aluno',
    steps: [
      'Na página inicial, digite o nome ou a matrícula em Buscar aluno.',
      'Ou abra Alunos e use a busca, ou clique em Ver alunos no cartão da turma.',
      'Clique em Ver aluno e bloqueios para abrir a ficha: matrículas, declarações e bloqueios.',
    ],
  },
  {
    title: 'Adicionar um aluno que não veio na planilha',
    steps: [
      'Abra Alunos e encontre o cartão da turma (ou use Cadastrar turma, com o código igual ao da planilha).',
      'Clique em Adicionar aluno e preencha nome, matrícula, nascimento e filiação.',
      'Clique em Conferir cadastro e depois em Confirmar cadastro.',
      'Confirme a matrícula e libere o primeiro acesso do aluno, como nos passos acima.',
    ],
  },
  {
    title: 'Colocar uma turma inteira de uma vez, sem a planilha do sistema',
    steps: [
      'Abra Alunos. Se a turma ainda não existe, clique em Cadastrar turma: informe o código, o curso, a série ou módulo e o ano. Em seguida, dê um nome e uma foto à turma, se quiser.',
      'No cartão da turma, clique em Importar lista de alunos.',
      'Na sua planilha (Excel ou Google Planilhas), selecione as colunas matrícula, nome, nascimento e, se tiver, pai ou mãe e outro responsável, nessa ordem. Copie e cole na caixa. A linha de títulos pode vir junto.',
      'Clique em Conferir lista. Nada é gravado nesse passo: o portal mostra o que acontece com cada aluno e aponta as linhas com problema.',
      'Clique em Incluir alunos na turma e depois confirme as matrículas e libere o primeiro acesso, como nos passos acima.',
    ],
    note: 'Até 80 alunos por vez. Se uma linha tiver problema, nenhum aluno é incluído: corrija e confira de novo.',
  },
  {
    title: 'Bloquear ou liberar um aluno',
    intro:
      'Bloquear o acesso desconecta o aluno do portal. Bloquear novas declarações mantém o acesso e os downloads antigos. Nenhum bloqueio cancela documento já emitido.',
    steps: [
      'Abra a ficha do aluno em Ver aluno e bloqueios.',
      'Clique em Bloquear acesso ou Bloquear novas declarações (ou Desbloquear).',
      'Escreva o motivo, marque a conferência e confirme.',
    ],
  },
  {
    title: 'Consultar ou cancelar uma declaração',
    steps: [
      'Abra Declarações e busque pelo nome ou pela matrícula (ou use Abrir no painel de declarações na ficha do aluno).',
      'Clique em Ver documentos de (nome do aluno) e depois em Ver declaração.',
      'Para cancelar, clique em Cancelar documento, escreva o motivo e confirme.',
    ],
    note: 'O documento cancelado e o motivo continuam no histórico. Uma nova emissão pelo aluno substitui a anterior automaticamente.',
  },
  {
    title: 'Corrigir nome, nascimento ou filiação',
    steps: [
      'Corrija os dados no sistema da escola e exporte a planilha da turma de novo.',
      'Importe a planilha. A prévia mostra o que vai mudar em cada aluno.',
      'Confira as mudanças de identidade e aplique a importação.',
    ],
    note: 'Matrícula, CPF e e-mail não são alterados pela secretaria no portal: a matrícula identifica o aluno, e CPF e e-mail são informados por ele no primeiro acesso. Aluno sem filiação no cadastro faz o primeiro acesso só com matrícula e nascimento; se ele tem filiação, confira se ela veio na planilha antes de liberar o acesso.',
  },
  {
    title: 'Mudar o site da escola e conferir antes de publicar',
    intro:
      'O que você muda fica num rascunho. O site só mostra depois de Publicar no site.',
    steps: [
      'Abra Site e escolha o que quer mudar: Identidade e conteúdo, Linha do tempo, Cursos do site, Projetos do site ou Imagens e vídeos do site.',
      'Edite os campos. Ao lado (ou em Prévia, no celular), a prévia mostra o bloco como ele vai aparecer no site.',
      'Clique em Salvar e abrir prévia para ver o site inteiro com o rascunho numa aba nova. A faixa amarela lembra que é só a prévia.',
      'Se estiver tudo certo, volte ao portal e clique em Publicar no site.',
    ],
    note: 'A prévia vale por uma hora e só enquanto você estiver no portal. Na biblioteca de imagens, Editar mostra como cada foto é recortada no site.',
  },
  {
    title: 'Saber quem fez uma alteração',
    steps: [
      'Abra Histórico.',
      'Use Hoje, Últimos 7 dias ou Últimos 30 dias, ou filtre por aluno, responsável e categoria.',
      'Cada registro mostra a data, a ação, o responsável e o motivo.',
    ],
  },
];

export default function SecretaryHelp() {
  return (
    <section className="document-page" aria-labelledby="help-title">
      <h1 id="help-title">Como fazer</h1>
      <p className="document-intro">
        Passo a passo das tarefas mais comuns da secretaria. Clique numa tarefa
        para ver os passos.
      </p>
      <div className={styles.guides}>
        {guides.map((guide, index) => (
          <details
            key={guide.title}
            className={styles.guide}
            open={index === 0}
          >
            <summary>{guide.title}</summary>
            {guide.intro && <p>{guide.intro}</p>}
            <ol>
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {guide.note && <p className={styles.note}>{guide.note}</p>}
          </details>
        ))}
      </div>
    </section>
  );
}
