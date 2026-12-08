import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db.js';
import { verificarLogin, apenasAdmin } from '../middlewares/auth.js';

const router = Router();

// --- FUNÇÕES AUXILIARES DE DATA E HORA ---

// Converte "08:30" para minutos totais (510) para facilitar cálculos
function horaParaMinutos(horaStr) {
  const [h, m] = horaStr.split(':').map(Number);
  return h * 60 + m;
}

// Converte minutos totais (510) de volta para "08:30:00"
function minutosParaHora(totalMinutos) {
  const h = String(Math.floor(totalMinutos / 60)).padStart(2, '0');
  const m = String(totalMinutos % 60).padStart(2, '0');
  return `${h}:${m}:00`;
}

// Cria objeto Date sem sofrer deslocamento de fuso horário (UTC vs Local)
function criarDataLocal(dataStr) {
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatarDataSQL(dateObj) {
  const ano = dateObj.getFullYear();
  const mes = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dia = String(dateObj.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

// ============================================================================
// 1. GESTÃO DE CLIENTES / PACIENTES (Listagem, cadastro, edição e histórico)
// ============================================================================
router.get('/clientes', verificarLogin, apenasAdmin, async (req, res) => {
  try {
    const resultado = await pool.query(`
      SELECT
        u.id,
        u.nome,
        u.email,
        u.telefone,
        u.criado_em,
        COUNT(a.id) FILTER (WHERE a.status != 'recusado')::int AS total_agendamentos,
        MIN(TO_CHAR(h.data, 'YYYY-MM-DD') || ' ' || TO_CHAR(h.hora_inicio, 'HH24:MI'))
          FILTER (
            WHERE a.status IN ('aprovado', 'pendente')
              AND h.status != 'cancelado'
              AND h.data >= CURRENT_DATE
          ) AS proxima_consulta
      FROM usuarios u
      LEFT JOIN agendamentos a ON a.cliente_id = u.id
      LEFT JOIN horarios_disponiveis h ON h.id = a.horario_id
      WHERE u.tipo = 'cliente'
      GROUP BY u.id
      ORDER BY u.nome ASC
    `);
    return res.json(resultado.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao listar clientes.' });
  }
});

router.post('/clientes', verificarLogin, apenasAdmin, async (req, res) => {
  const { nome, email, telefone, senha } = req.body;

  if (!nome?.trim() || !email?.trim()) {
    return res.status(400).json({ erro: 'Informe nome e e-mail do paciente.' });
  }

  try {
    // Se o admin não informar senha, gera uma senha temporária segura
    const senhaBase = senha?.trim() || crypto.randomBytes(16).toString('hex');
    const senhaHash = await bcrypt.hash(senhaBase, 10);
    const telefoneLimpo = telefone ? String(telefone).trim() || null : null;

    const resultado = await pool.query(
      `INSERT INTO usuarios (nome, email, senha_hash, tipo, telefone)
       VALUES ($1, $2, $3, 'cliente', $4)
       RETURNING id, nome, email, telefone, tipo, criado_em`,
      [nome.trim(), email.toLowerCase().trim(), senhaHash, telefoneLimpo]
    );

    return res.status(201).json({
      mensagem: 'Paciente cadastrado com sucesso.',
      paciente: {
        ...resultado.rows[0],
        total_agendamentos: 0,
        proxima_consulta: null,
      },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    }
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao cadastrar paciente.' });
  }
});

router.patch('/clientes/:id', verificarLogin, apenasAdmin, async (req, res) => {
  const { id } = req.params;
  const { nome, email, telefone } = req.body;

  if (!nome?.trim() || !email?.trim()) {
    return res.status(400).json({ erro: 'Informe nome e e-mail do paciente.' });
  }

  try {
    const telefoneLimpo = telefone ? String(telefone).trim() || null : null;

    const resultado = await pool.query(
      `UPDATE usuarios
       SET nome = $1, email = $2, telefone = $3
       WHERE id = $4 AND tipo = 'cliente'
       RETURNING id, nome, email, telefone, tipo, criado_em`,
      [nome.trim(), email.toLowerCase().trim(), telefoneLimpo, id]
    );

    if (!resultado.rows[0]) {
      return res.status(404).json({ erro: 'Paciente não encontrado.' });
    }

    return res.json({
      mensagem: 'Dados do paciente atualizados com sucesso.',
      paciente: resultado.rows[0],
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Este e-mail já está em uso por outro usuário.' });
    }
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao atualizar paciente.' });
  }
});

router.get('/clientes/:id/agendamentos', verificarLogin, apenasAdmin, async (req, res) => {
  const { id } = req.params;

  try {
    const resPaciente = await pool.query(
      `SELECT id, nome, email, telefone, criado_em
       FROM usuarios
       WHERE id = $1 AND tipo = 'cliente'`,
      [id]
    );

    const paciente = resPaciente.rows[0];
    if (!paciente) {
      return res.status(404).json({ erro: 'Paciente não encontrado.' });
    }

    const resAgendamentos = await pool.query(
      `SELECT
        a.id,
        a.horario_id,
        a.status AS status_agendamento,
        a.confirmacao_status,
        a.mensagem_admin,
        a.recorrente,
        a.atualizado_em,
        TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
        h.hora_inicio,
        h.hora_fim,
        h.status AS status_horario
       FROM agendamentos a
       JOIN horarios_disponiveis h ON h.id = a.horario_id
       WHERE a.cliente_id = $1
       ORDER BY h.data DESC, h.hora_inicio DESC`,
      [id]
    );

    return res.json({
      paciente,
      agendamentos: resAgendamentos.rows,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao buscar histórico do paciente.' });
  }
});

// ============================================================================
// 2. ADMIN CADASTRA FAIXA DE DISPONIBILIDADE (Gera blocos automaticamente)
// ============================================================================
router.post('/disponibilidade', verificarLogin, apenasAdmin, async (req, res) => {
  const { data, hora_inicio, hora_fim, duracao_minutos } = req.body;

  if (!data || !hora_inicio || !hora_fim || !duracao_minutos) {
    return res.status(400).json({ erro: 'Preencha data, hora_inicio, hora_fim e duracao_minutos.' });
  }

  const inicioMin = horaParaMinutos(hora_inicio);
  const fimMin = horaParaMinutos(hora_fim);
  const duracao = Number(duracao_minutos);

  if (duracao <= 0 || inicioMin + duracao > fimMin) {
    return res.status(400).json({ erro: 'Faixa de horário ou duração inválida.' });
  }

  const blocosGerados = [];
  for (let atual = inicioMin; atual + duracao <= fimMin; atual += duracao) {
    blocosGerados.push({
      inicio: minutosParaHora(atual),
      fim: minutosParaHora(atual + duracao),
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const inseridos = [];
    let ignorados = 0;

    for (const bloco of blocosGerados) {
      // Verifica se já existe algum horário ativo (não cancelado) que se sobrepõe ao bloco
      const conflito = await client.query(
        `SELECT id
         FROM horarios_disponiveis
         WHERE data = $1
           AND status != 'cancelado'
           AND hora_inicio < $3::time
           AND hora_fim > $2::time
         LIMIT 1`,
        [data, bloco.inicio, bloco.fim]
      );

      if (conflito.rows.length > 0) {
        ignorados++;
        continue;
      }

      // Insere o novo bloco ou reativa um bloco idêntico que estava 'cancelado'
      const resInsert = await client.query(
        `INSERT INTO horarios_disponiveis (data, hora_inicio, hora_fim, status)
         VALUES ($1, $2, $3, 'livre')
         ON CONFLICT (data, hora_inicio, hora_fim)
         DO UPDATE SET status = 'livre', grupo_recorrencia_id = NULL
         WHERE horarios_disponiveis.status = 'cancelado'
         RETURNING *`,
        [data, bloco.inicio, bloco.fim]
      );

      if (resInsert.rows[0]) {
        inseridos.push(resInsert.rows[0]);
      } else {
        ignorados++;
      }
    }

    await client.query('COMMIT');

    if (inseridos.length === 0) {
      return res.status(409).json({
        erro: 'Todos os horários dessa faixa já existem ou conflitam com horários cadastrados neste dia.',
      });
    }

    const mensagem =
      ignorados > 0
        ? `${inseridos.length} horário(s) liberado(s). ${ignorados} ignorado(s) por conflito com horários já cadastrados.`
        : `${inseridos.length} horário(s) liberado(s) no calendário.`;

    return res.status(201).json({
      mensagem,
      horarios: inseridos,
      ignorados,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao gerar blocos de horários.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 2B. ADMIN GERA GRADE SEMANAL PADRÃO (VÁRIOS DIAS DA SEMANA DE UMA VEZ)
// ============================================================================
router.post('/disponibilidade-lote', verificarLogin, apenasAdmin, async (req, res) => {
  const {
    data_inicio,
    dias_semana,
    semanas = 4,
    hora_inicio,
    hora_fim,
    duracao_minutos,
  } = req.body;

  if (!data_inicio || !Array.isArray(dias_semana) || dias_semana.length === 0 || !hora_inicio || !hora_fim || !duracao_minutos) {
    return res.status(400).json({
      erro: 'Preencha data_inicio, dias_semana, hora_inicio, hora_fim e duracao_minutos.',
    });
  }

  const diasValidos = [...new Set(dias_semana.map(Number))].filter(
    (d) => Number.isInteger(d) && d >= 0 && d <= 6
  );
  if (diasValidos.length === 0) {
    return res.status(400).json({ erro: 'Selecione pelo menos um dia da semana válido.' });
  }

  const qtdSemanas = Number(semanas);
  if (!Number.isInteger(qtdSemanas) || qtdSemanas < 1 || qtdSemanas > 12) {
    return res.status(400).json({ erro: 'A quantidade de semanas deve estar entre 1 e 12.' });
  }

  const inicioMin = horaParaMinutos(hora_inicio);
  const fimMin = horaParaMinutos(hora_fim);
  const duracao = Number(duracao_minutos);

  if (duracao <= 0 || inicioMin + duracao > fimMin) {
    return res.status(400).json({ erro: 'Faixa de horário ou duração inválida.' });
  }

  const blocosGerados = [];
  for (let atual = inicioMin; atual + duracao <= fimMin; atual += duracao) {
    blocosGerados.push({
      inicio: minutosParaHora(atual),
      fim: minutosParaHora(atual + duracao),
    });
  }

  const datasAlvo = [];
  const cursor = criarDataLocal(data_inicio);
  const totalDias = qtdSemanas * 7;

  for (let i = 0; i < totalDias; i++) {
    if (diasValidos.includes(cursor.getDay())) {
      datasAlvo.push(formatarDataSQL(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  if (datasAlvo.length === 0) {
    return res.status(400).json({ erro: 'Nenhuma data corresponde aos dias selecionados.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let inseridos = 0;
    let ignorados = 0;
    const diasComInsercao = new Set();

    for (const data of datasAlvo) {
      for (const bloco of blocosGerados) {
        const conflito = await client.query(
          `SELECT id
           FROM horarios_disponiveis
           WHERE data = $1
             AND status != 'cancelado'
             AND hora_inicio < $3::time
             AND hora_fim > $2::time
           LIMIT 1`,
          [data, bloco.inicio, bloco.fim]
        );

        if (conflito.rows.length > 0) {
          ignorados++;
          continue;
        }

        const resInsert = await client.query(
          `INSERT INTO horarios_disponiveis (data, hora_inicio, hora_fim, status)
           VALUES ($1, $2, $3, 'livre')
           ON CONFLICT (data, hora_inicio, hora_fim)
           DO UPDATE SET status = 'livre', grupo_recorrencia_id = NULL
           WHERE horarios_disponiveis.status = 'cancelado'
           RETURNING id`,
          [data, bloco.inicio, bloco.fim]
        );

        if (resInsert.rows[0]) {
          inseridos++;
          diasComInsercao.add(data);
        } else {
          ignorados++;
        }
      }
    }

    await client.query('COMMIT');

    if (inseridos === 0) {
      return res.status(409).json({
        erro: 'Todos os horários dessa grade já existem ou conflitam com horários cadastrados.',
      });
    }

    const sufixoConflito =
      ignorados > 0 ? ` ${ignorados} ignorado(s) por conflito.` : '';

    return res.status(201).json({
      mensagem: `${inseridos} horário(s) liberado(s) em ${diasComInsercao.size} dia(s).${sufixoConflito}`,
      inseridos,
      ignorados,
      dias_afetados: diasComInsercao.size,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao gerar grade semanal de horários.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 3. LISTAR HORÁRIOS DO CALENDÁRIO (Visão geral para Admin e Cliente)
// ============================================================================
router.get('/horarios', verificarLogin, async (req, res) => {
  const ehAdmin = req.usuario.tipo === 'admin';

  try {
    if (ehAdmin) {
      const resultado = await pool.query(`
        SELECT 
          h.id,
          TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
          h.hora_inicio,
          h.hora_fim,
          h.status,
          h.grupo_recorrencia_id,
          a.id AS agendamento_id,
          a.status AS status_agendamento,
          a.confirmacao_status,
          a.token_confirmacao,
          a.mensagem_admin,
          a.recorrente,
          u.id AS cliente_id,
          u.nome AS cliente_nome,
          u.telefone AS cliente_telefone
        FROM horarios_disponiveis h
        LEFT JOIN agendamentos a ON a.horario_id = h.id AND a.status != 'recusado'
        LEFT JOIN usuarios u ON u.id = a.cliente_id
        WHERE h.status != 'cancelado'
        ORDER BY h.data ASC, h.hora_inicio ASC
      `);

      return res.json(resultado.rows);
    }

    // Para clientes, protege privacidade: só expõe dados pessoais dos próprios agendamentos
    const resultado = await pool.query(
      `SELECT
        h.id,
        TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
        h.hora_inicio,
        h.hora_fim,
        h.status,
        CASE WHEN a.cliente_id = $1 THEN a.id ELSE NULL END AS agendamento_id,
        CASE WHEN a.cliente_id = $1 THEN a.status ELSE NULL END AS status_agendamento,
        CASE WHEN a.cliente_id = $1 THEN a.confirmacao_status ELSE NULL END AS confirmacao_status,
        CASE WHEN a.cliente_id = $1 THEN a.mensagem_admin ELSE NULL END AS mensagem_admin,
        CASE WHEN a.cliente_id = $1 THEN a.recorrente ELSE NULL END AS recorrente,
        CASE WHEN a.cliente_id = $1 THEN u.id ELSE NULL END AS cliente_id,
        CASE WHEN a.cliente_id = $1 THEN u.nome ELSE NULL END AS cliente_nome
      FROM horarios_disponiveis h
      LEFT JOIN agendamentos a ON a.horario_id = h.id AND a.status != 'recusado'
      LEFT JOIN usuarios u ON u.id = a.cliente_id
      WHERE h.status != 'cancelado'
      ORDER BY h.data ASC, h.hora_inicio ASC`,
      [req.usuario.id]
    );

    return res.json(resultado.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao buscar horários do calendário.' });
  }
});

// ============================================================================
// 4. CLIENTE SOLICITA UM HORÁRIO DISPONÍVEL
// ============================================================================
router.post('/solicitar', verificarLogin, async (req, res) => {
  const { horario_id } = req.body;
  const cliente_id = req.usuario.id;

  if (!horario_id) {
    return res.status(400).json({ erro: 'Informe o horário desejado.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Trava a linha (FOR UPDATE) para impedir que dois clientes reservem no mesmo milissegundo
    const check = await client.query(
      `SELECT * FROM horarios_disponiveis WHERE id = $1 FOR UPDATE`,
      [horario_id]
    );

    const horario = check.rows[0];
    if (!horario) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Horário não encontrado.' });
    }

    if (horario.status !== 'livre') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Este horário já foi solicitado ou ocupado.' });
    }

    // Atualiza o bloco para 'pendente' e cria a solicitação
    await client.query(
      `UPDATE horarios_disponiveis SET status = 'pendente' WHERE id = $1`,
      [horario_id]
    );

    const agendamento = await client.query(
      `INSERT INTO agendamentos (horario_id, cliente_id, status)
       VALUES ($1, $2, 'pendente')
       RETURNING *`,
      [horario_id, cliente_id]
    );

    await client.query('COMMIT');
    return res.status(201).json(agendamento.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao solicitar agendamento.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 5. CLIENTE VISUALIZA SEUS PRÓPRIOS AGENDAMENTOS E MENSAGENS DO ADMIN
// ============================================================================
router.get('/meus-agendamentos', verificarLogin, async (req, res) => {
  try {
    const resultado = await pool.query(
      `SELECT 
        a.id,
        a.horario_id,
        a.status,
        a.confirmacao_status,
        a.token_confirmacao,
        a.mensagem_admin,
        a.recorrente,
        TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
        h.hora_inicio,
        h.hora_fim,
        h.status AS status_horario
       FROM agendamentos a
       JOIN horarios_disponiveis h ON h.id = a.horario_id
       WHERE a.cliente_id = $1
       ORDER BY h.data ASC, h.hora_inicio ASC`,
      [req.usuario.id]
    );
    return res.json(resultado.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao buscar seus agendamentos.' });
  }
});

// ============================================================================
// 5B. CONFIRMAÇÃO RÁPIDA DE PRESENÇA (PÚBLICA POR TOKEN E AUTENTICADA)
// ============================================================================
router.get('/confirmar/:token', async (req, res) => {
  const { token } = req.params;

  if (!UUID_REGEX.test(token)) {
    return res.status(404).json({ erro: 'Link de confirmação inválido ou expirado.' });
  }

  try {
    const resultado = await pool.query(
      `SELECT
        a.id,
        a.status AS status_agendamento,
        a.confirmacao_status,
        a.mensagem_admin,
        a.recorrente,
        TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
        h.hora_inicio,
        h.hora_fim,
        h.status AS status_horario,
        u.nome AS paciente_nome
       FROM agendamentos a
       JOIN horarios_disponiveis h ON h.id = a.horario_id
       JOIN usuarios u ON u.id = a.cliente_id
       WHERE a.token_confirmacao = $1`,
      [token]
    );

    if (!resultado.rows[0]) {
      return res.status(404).json({ erro: 'Link de confirmação inválido ou expirado.' });
    }

    return res.json(resultado.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao consultar dados da sessão.' });
  }
});

router.patch('/confirmar/:token', async (req, res) => {
  const { token } = req.params;
  const { acao } = req.body || {};

  if (!UUID_REGEX.test(token)) {
    return res.status(404).json({ erro: 'Link de confirmação inválido ou expirado.' });
  }

  if (!['confirmado', 'remarcar'].includes(acao)) {
    return res.status(400).json({ erro: "A ação deve ser 'confirmado' ou 'remarcar'." });
  }

  try {
    const busca = await pool.query(
      `SELECT a.id, a.status, h.status AS status_horario
       FROM agendamentos a
       JOIN horarios_disponiveis h ON h.id = a.horario_id
       WHERE a.token_confirmacao = $1`,
      [token]
    );

    const agendamento = busca.rows[0];
    if (!agendamento) {
      return res.status(404).json({ erro: 'Link de confirmação inválido ou expirado.' });
    }

    if (agendamento.status !== 'aprovado' || agendamento.status_horario !== 'ocupado') {
      return res.status(409).json({ erro: 'Este agendamento não está mais ativo.' });
    }

    const atualizado = await pool.query(
      `UPDATE agendamentos
       SET confirmacao_status = $1, atualizado_em = NOW()
       WHERE id = $2
       RETURNING id, status, confirmacao_status, atualizado_em`,
      [acao, agendamento.id]
    );

    return res.json({
      mensagem:
        acao === 'confirmado'
          ? 'Presença confirmada! Obrigado por avisar.'
          : 'Solicitação de remarcação registrada! O profissional foi avisado.',
      agendamento: atualizado.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao registrar confirmação.' });
  }
});

router.patch('/agendamentos/:id/confirmacao', verificarLogin, async (req, res) => {
  const { id } = req.params;
  const { confirmacao_status } = req.body || {};
  const ehAdmin = req.usuario.tipo === 'admin';

  const permitidos = ehAdmin
    ? ['aguardando', 'confirmado', 'remarcar']
    : ['confirmado', 'remarcar'];

  if (!permitidos.includes(confirmacao_status)) {
    return res.status(400).json({ erro: 'Status de confirmação inválido.' });
  }

  try {
    const busca = await pool.query(
      `SELECT a.id, a.cliente_id, a.status, h.status AS status_horario
       FROM agendamentos a
       JOIN horarios_disponiveis h ON h.id = a.horario_id
       WHERE a.id = $1`,
      [id]
    );

    const agendamento = busca.rows[0];
    if (!agendamento) {
      return res.status(404).json({ erro: 'Agendamento não encontrado.' });
    }

    if (!ehAdmin && agendamento.cliente_id !== req.usuario.id) {
      return res.status(403).json({ erro: 'Você não tem permissão para alterar este agendamento.' });
    }

    if (agendamento.status !== 'aprovado' || agendamento.status_horario !== 'ocupado') {
      return res.status(409).json({ erro: 'Apenas consultas aprovadas podem ter a confirmação alterada.' });
    }

    const atualizado = await pool.query(
      `UPDATE agendamentos
       SET confirmacao_status = $1, atualizado_em = NOW()
       WHERE id = $2
       RETURNING id, status, confirmacao_status, atualizado_em`,
      [confirmacao_status, id]
    );

    const textos = {
      confirmado: 'Presença marcada como confirmada.',
      remarcar: 'Solicitação de remarcação registrada.',
      aguardando: 'Status voltou para aguardando confirmação.',
    };

    return res.json({
      mensagem: textos[confirmacao_status],
      agendamento: atualizado.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao atualizar confirmação da consulta.' });
  }
});

// ============================================================================
// 6. ADMIN APROVA OU RECUSA UMA SOLICITAÇÃO DEIXANDO MENSAGEM
// ============================================================================
router.patch('/agendamentos/:id/responder', verificarLogin, apenasAdmin, async (req, res) => {
  const { id } = req.params;
  const { decisao, mensagem_admin } = req.body; // decisao: 'aprovado' ou 'recusado'

  if (!['aprovado', 'recusado'].includes(decisao)) {
    return res.status(400).json({ erro: "A decisão deve ser 'aprovado' ou 'recusado'." });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const mensagemLimpa =
      mensagem_admin && String(mensagem_admin).trim()
        ? String(mensagem_admin).trim()
        : null;

    const mensagemFinal =
      decisao === 'recusado'
        ? mensagemLimpa || 'Solicitação recusada pelo profissional.'
        : mensagemLimpa;

    const resAg = await client.query(
      `UPDATE agendamentos
       SET status = $1, mensagem_admin = $2, atualizado_em = NOW()
       WHERE id = $3
       RETURNING *`,
      [decisao, mensagemFinal, id]
    );

    const agendamento = resAg.rows[0];
    if (!agendamento) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Agendamento não encontrado.' });
    }

    // Se aprovado -> horário fica 'ocupado'. Se recusado -> horário volta a ficar 'livre'
    const novoStatusHorario = decisao === 'aprovado' ? 'ocupado' : 'livre';
    await client.query(
      `UPDATE horarios_disponiveis SET status = $1 WHERE id = $2`,
      [novoStatusHorario, agendamento.horario_id]
    );

    await client.query('COMMIT');
    return res.json({ mensagem: `Solicitação marcada como ${decisao}.`, agendamento });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao responder solicitação.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 7. ADMIN RESERVA UM HORÁRIO AVULSO PARA UM PACIENTE (ENCAIXE / DIRETO)
// ============================================================================
router.post('/reservar', verificarLogin, apenasAdmin, async (req, res) => {
  const { horario_id, cliente_id, mensagem_admin } = req.body;

  if (!horario_id || !cliente_id) {
    return res.status(400).json({ erro: 'Informe horario_id e cliente_id.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Valida se o paciente existe
    const resCliente = await client.query(
      `SELECT id, nome FROM usuarios WHERE id = $1 AND tipo = 'cliente'`,
      [cliente_id]
    );
    const cliente = resCliente.rows[0];
    if (!cliente) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Paciente não encontrado.' });
    }

    // Trava a linha do horário para evitar conflito simultâneo
    const resHorario = await client.query(
      `SELECT * FROM horarios_disponiveis WHERE id = $1 FOR UPDATE`,
      [horario_id]
    );
    const horario = resHorario.rows[0];
    if (!horario) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Horário não encontrado.' });
    }

    if (horario.status !== 'livre') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Este horário não está disponível para reserva.' });
    }

    // Marca o horário como 'ocupado' e registra o agendamento já 'aprovado'
    await client.query(
      `UPDATE horarios_disponiveis SET status = 'ocupado' WHERE id = $1`,
      [horario_id]
    );

    const observacao = mensagem_admin && String(mensagem_admin).trim()
      ? String(mensagem_admin).trim()
      : null;

    const resAgendamento = await client.query(
      `INSERT INTO agendamentos (horario_id, cliente_id, status, mensagem_admin, recorrente)
       VALUES ($1, $2, 'aprovado', $3, FALSE)
       RETURNING *`,
      [horario_id, cliente_id, observacao]
    );

    await client.query('COMMIT');
    return res.status(201).json({
      mensagem: `Horário reservado para ${cliente.nome}.`,
      agendamento: resAgendamento.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao reservar horário.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 8. ADMIN RESERVA HORÁRIO RECORRENTE (SEMANAL OU QUINZENAL, COM PROTEÇÃO)
// ============================================================================
router.post('/recorrencia', verificarLogin, apenasAdmin, async (req, res) => {
  const {
    cliente_id,
    data_inicio,
    hora_inicio,
    hora_fim,
    mensagem_admin,
    intervalo_dias = 7,
    quantidade_sessoes = null,
  } = req.body;

  if (!cliente_id || !data_inicio || !hora_inicio || !hora_fim) {
    return res.status(400).json({ erro: 'Informe cliente_id, data_inicio, hora_inicio e hora_fim.' });
  }

  const intervalo = Number(intervalo_dias);
  if (![7, 14].includes(intervalo)) {
    return res.status(400).json({ erro: 'O intervalo deve ser 7 (semanal) ou 14 (quinzenal) dias.' });
  }

  if (horaParaMinutos(hora_fim) <= horaParaMinutos(hora_inicio)) {
    return res.status(400).json({ erro: 'O horário final deve ser maior que o inicial.' });
  }

  const qtdSolicitada = quantidade_sessoes ? Number(quantidade_sessoes) : null;
  if (qtdSolicitada !== null && (!Number.isInteger(qtdSolicitada) || qtdSolicitada < 1 || qtdSolicitada > 60)) {
    return res.status(400).json({ erro: 'A quantidade de sessões deve estar entre 1 e 60.' });
  }

  const dataAtual = criarDataLocal(data_inicio);
  const anoAlvo = dataAtual.getFullYear();
  const ultimoDiaDoAno = new Date(anoAlvo, 11, 31);
  const datasAlvo = [];

  if (qtdSolicitada !== null) {
    for (let i = 0; i < qtdSolicitada; i++) {
      datasAlvo.push(formatarDataSQL(dataAtual));
      dataAtual.setDate(dataAtual.getDate() + intervalo);
    }
  } else {
    while (dataAtual <= ultimoDiaDoAno) {
      datasAlvo.push(formatarDataSQL(dataAtual));
      dataAtual.setDate(dataAtual.getDate() + intervalo);
    }
  }

  const grupoRecorrenciaId = uuidv4();
  const tipoLabel = intervalo === 14 ? 'quinzenal' : 'semanal';
  const obsPadrao =
    intervalo === 14
      ? 'Horário quinzenal reservado pelo administrador.'
      : 'Horário semanal fixo reservado pelo administrador.';
  const observacao =
    mensagem_admin && String(mensagem_admin).trim()
      ? String(mensagem_admin).trim()
      : obsPadrao;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const resCliente = await client.query(
      `SELECT id, nome FROM usuarios WHERE id = $1 AND tipo = 'cliente'`,
      [cliente_id]
    );
    if (!resCliente.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Paciente não encontrado.' });
    }

    let sessoesCriadas = 0;
    const datasConflito = [];

    for (const dataFormatada of datasAlvo) {
      // Verifica se há conflito com qualquer horário ativo diferente do bloco exato livre
      const conflito = await client.query(
        `SELECT id, status, hora_inicio, hora_fim
         FROM horarios_disponiveis
         WHERE data = $1
           AND status != 'cancelado'
           AND hora_inicio < $3::time
           AND hora_fim > $2::time`,
        [dataFormatada, hora_inicio, hora_fim]
      );

      const temConflitoReal = conflito.rows.some((row) => {
        const ehMesmoBlocoLivre =
          row.status === 'livre' &&
          row.hora_inicio.slice(0, 5) === hora_inicio.slice(0, 5) &&
          row.hora_fim.slice(0, 5) === hora_fim.slice(0, 5);
        return !ehMesmoBlocoLivre;
      });

      if (temConflitoReal) {
        datasConflito.push(dataFormatada);
        continue;
      }

      // Cria ou atualiza apenas se estiver 'livre' ou 'cancelado'
      const resHorario = await client.query(
        `INSERT INTO horarios_disponiveis (data, hora_inicio, hora_fim, status, grupo_recorrencia_id)
         VALUES ($1, $2, $3, 'ocupado', $4)
         ON CONFLICT (data, hora_inicio, hora_fim)
         DO UPDATE SET status = 'ocupado', grupo_recorrencia_id = $4
         WHERE horarios_disponiveis.status IN ('livre', 'cancelado')
         RETURNING id`,
        [dataFormatada, hora_inicio, hora_fim, grupoRecorrenciaId]
      );

      if (!resHorario.rows[0]) {
        datasConflito.push(dataFormatada);
        continue;
      }

      const horarioId = resHorario.rows[0].id;

      await client.query(
        `INSERT INTO agendamentos (horario_id, cliente_id, status, mensagem_admin, recorrente)
         VALUES ($1, $2, 'aprovado', $3, TRUE)`,
        [horarioId, cliente_id, observacao]
      );

      sessoesCriadas++;
    }

    if (sessoesCriadas === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        erro: 'Nenhuma sessão pôde ser criada porque todas as datas conflitam com horários já cadastrados ou ocupados.',
        datas_conflito: datasConflito,
      });
    }

    await client.query('COMMIT');

    const sufixoConflito =
      datasConflito.length > 0
        ? ` ${datasConflito.length} data(s) ignorada(s) por conflito.`
        : '';

    return res.status(201).json({
      mensagem: `Reserva ${tipoLabel} criada com sucesso (${sessoesCriadas} sessão(ões)).${sufixoConflito}`,
      grupo_recorrencia_id: grupoRecorrenciaId,
      sessoes_criadas: sessoesCriadas,
      datas_conflito: datasConflito,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao criar reserva recorrente.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 8B. ADMIN ENCERRA SÉRIE RECORRENTE A PARTIR DE UMA DATA ("ESTA E PRÓXIMAS")
// ============================================================================
router.patch('/recorrencia/:grupoId/encerrar', verificarLogin, apenasAdmin, async (req, res) => {
  const { grupoId } = req.params;
  const { a_partir_de, liberar_vagas = true, mensagem_admin } = req.body || {};

  if (!a_partir_de) {
    return res.status(400).json({ erro: 'Informe a data inicial (a_partir_de) para encerrar a recorrência.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const resHorarios = await client.query(
      `SELECT id
       FROM horarios_disponiveis
       WHERE grupo_recorrencia_id = $1
         AND data >= $2::date
         AND status != 'cancelado'
       FOR UPDATE`,
      [grupoId, a_partir_de]
    );

    const ids = resHorarios.rows.map((r) => r.id);
    if (ids.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        erro: 'Nenhuma ocorrência ativa encontrada para esta recorrência a partir desta data.',
      });
    }

    const observacao =
      mensagem_admin && String(mensagem_admin).trim()
        ? String(mensagem_admin).trim()
        : null;

    await client.query(
      `UPDATE agendamentos
       SET status = 'recusado',
           mensagem_admin = COALESCE($1, 'Série recorrente encerrada pelo administrador.'),
           atualizado_em = NOW()
       WHERE horario_id = ANY($2::int[])
         AND status != 'recusado'`,
      [observacao, ids]
    );

    if (liberar_vagas) {
      await client.query(
        `UPDATE horarios_disponiveis
         SET status = 'livre', grupo_recorrencia_id = NULL
         WHERE id = ANY($1::int[])`,
        [ids]
      );
    } else {
      await client.query(
        `UPDATE horarios_disponiveis
         SET status = 'cancelado'
         WHERE id = ANY($1::int[])`,
        [ids]
      );
    }

    await client.query('COMMIT');
    return res.json({
      mensagem: liberar_vagas
        ? `${ids.length} sessão(ões) da recorrência encerrada(s) e vaga(s) liberada(s).`
        : `${ids.length} sessão(ões) da recorrência removida(s) da agenda.`,
      afetados: ids.length,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao encerrar série recorrente.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 9. ADMIN DESMARCA CONSULTA E LIBERA A VAGA (MANTÉM O HORÁRIO COMO 'LIVRE')
// ============================================================================
router.patch('/horarios/:id/desmarcar', verificarLogin, apenasAdmin, async (req, res) => {
  const { id } = req.params;
  const { mensagem_admin } = req.body || {};

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const resHorario = await client.query(
      `SELECT id, status FROM horarios_disponiveis WHERE id = $1 FOR UPDATE`,
      [id]
    );

    const horario = resHorario.rows[0];
    if (!horario) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Horário não encontrado.' });
    }

    if (horario.status === 'livre') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Este horário já está livre.' });
    }

    if (horario.status === 'cancelado') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Este horário está cancelado.' });
    }

    const observacao = mensagem_admin && String(mensagem_admin).trim()
      ? String(mensagem_admin).trim()
      : null;

    await client.query(
      `UPDATE agendamentos
       SET status = 'recusado',
           mensagem_admin = COALESCE($1, 'Consulta desmarcada pelo administrador.'),
           atualizado_em = NOW()
       WHERE horario_id = $2
         AND status != 'recusado'`,
      [observacao, id]
    );

    await client.query(
      `UPDATE horarios_disponiveis
       SET status = 'livre', grupo_recorrencia_id = NULL
       WHERE id = $1`,
      [id]
    );

    await client.query('COMMIT');
    return res.json({
      mensagem: 'Consulta desmarcada e vaga liberada para novo agendamento.',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao desmarcar consulta.' });
  } finally {
    client.release();
  }
});

// ============================================================================
// 10. ADMIN EDITA OU CANCELA UMA OCORRÊNCIA ISOLADA (Sem estragar o resto do ano)
// ============================================================================
router.patch('/horarios/:id', verificarLogin, apenasAdmin, async (req, res) => {
  const { id } = req.params;
  const { nova_data, nova_hora_inicio, nova_hora_fim, cancelar, mensagem_admin } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (cancelar) {
      await client.query(
        `UPDATE horarios_disponiveis SET status = 'cancelado' WHERE id = $1`,
        [id]
      );
      await client.query(
        `UPDATE agendamentos 
         SET status = 'recusado', mensagem_admin = COALESCE($1, 'Horário cancelado pelo administrador.')
         WHERE horario_id = $2`,
        [mensagem_admin, id]
      );
    } else {
      await client.query(
        `UPDATE horarios_disponiveis
         SET data = COALESCE($1, data),
             hora_inicio = COALESCE($2, hora_inicio),
             hora_fim = COALESCE($3, hora_fim)
         WHERE id = $4`,
        [nova_data || null, nova_hora_inicio || null, nova_hora_fim || null, id]
      );

      if (mensagem_admin) {
        await client.query(
          `UPDATE agendamentos SET mensagem_admin = $1 WHERE horario_id = $2`,
          [mensagem_admin, id]
        );
      }
    }

    await client.query('COMMIT');
    return res.json({ mensagem: 'Horário atualizado com sucesso.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao alterar ocorrência do horário.' });
  } finally {
    client.release();
  }
});

export default router;