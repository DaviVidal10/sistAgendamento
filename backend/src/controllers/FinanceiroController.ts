import { Request, Response } from 'express';
import { QueryTypes } from 'sequelize';
import * as XLSX from 'xlsx';
import { sequelize } from '../models';
import {
  classificarLancamentoFinanceiro,
  FORMAS_PAGAMENTO_VALIDAS,
  FormaPagamentoValida,
  formatarDataSQL,
  obterConfiguracoesClinica,
} from '../utils/agendaHelpers';

interface LancamentoRow {
  agendamento_id: number;
  horario_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  presenca_status: string;
  pagamento_status: string;
  forma_pagamento: string | null;
  pago_em: string | null;
  cobranca_enviada_em?: string | null;
  recorrente: boolean;
  valor_cobrado_centavos: number;
  servico_id: number | null;
  servico_nome: string | null;
  cliente_id: number;
  cliente_nome: string;
  cliente_telefone: string | null;
}

class FinanceiroController {
  async atualizarPagamento(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { id } = req.params;
    const { pagamento_status, forma_pagamento, valor_cobrado_centavos } =
      req.body || {};

    try {
      const busca = await sequelize.query<{
        id: number;
        status: string;
        pagamento_status: string;
        forma_pagamento: string | null;
        valor_cobrado_centavos: number | null;
        cliente_valor_padrao_centavos: number | null;
        servico_valor_centavos: number | null;
      }>(
        `SELECT a.id, a.status, a.pagamento_status, a.forma_pagamento, a.valor_cobrado_centavos,
                u.valor_sessao_padrao_centavos AS cliente_valor_padrao_centavos,
                s.valor_centavos AS servico_valor_centavos
         FROM agendamentos a
         JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
         LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
         WHERE a.id = :id
           AND a.tenant_id = :tenantId`,
        {
          replacements: { id: Number(id), tenantId },
          type: QueryTypes.SELECT,
        }
      );

      const atual = busca[0];
      if (!atual) {
        return res.status(404).json({ message: 'Agendamento não encontrado.' });
      }

      if (atual.status !== 'aprovado') {
        return res.status(409).json({
          message: 'Apenas consultas aprovadas podem ter pagamento registrado.',
        });
      }

      const novoStatus =
        pagamento_status !== undefined
          ? pagamento_status
          : atual.pagamento_status;

      if (!['pendente', 'pago', 'isento'].includes(novoStatus)) {
        return res.status(400).json({
          message:
            "O status de pagamento deve ser 'pendente', 'pago' ou 'isento'.",
        });
      }

      let novaForma = atual.forma_pagamento;
      if (forma_pagamento !== undefined) {
        if (forma_pagamento === null || forma_pagamento === '') {
          novaForma = null;
        } else if (
          FORMAS_PAGAMENTO_VALIDAS.includes(
            forma_pagamento as FormaPagamentoValida
          )
        ) {
          novaForma = forma_pagamento;
        } else {
          return res
            .status(400)
            .json({ message: 'Forma de pagamento inválida.' });
        }
      }

      if (novoStatus !== 'pago') {
        novaForma = null;
      }

      let novoValor =
        atual.valor_cobrado_centavos !== null
          ? atual.valor_cobrado_centavos
          : atual.cliente_valor_padrao_centavos !== null
            ? atual.cliente_valor_padrao_centavos
            : atual.servico_valor_centavos ?? 0;

      if (
        valor_cobrado_centavos !== undefined &&
        valor_cobrado_centavos !== null
      ) {
        const valorNum = Number(valor_cobrado_centavos);
        if (
          !Number.isInteger(valorNum) ||
          valorNum < 0 ||
          valorNum > 100000000
        ) {
          return res.status(400).json({ message: 'Valor cobrado inválido.' });
        }
        novoValor = valorNum;
      }

      const atualizado = await sequelize.query(
        `UPDATE agendamentos
         SET pagamento_status = :novoStatus,
             forma_pagamento = :novaForma,
             valor_cobrado_centavos = :novoValor,
             pago_em = CASE
               WHEN :novoStatus::varchar = 'pago' THEN COALESCE(pago_em, NOW())
               ELSE NULL
             END,
             atualizado_em = NOW()
         WHERE id = :id
           AND tenant_id = :tenantId
         RETURNING id, pagamento_status, forma_pagamento, valor_cobrado_centavos, pago_em, atualizado_em`,
        {
          replacements: {
            novoStatus,
            novaForma,
            novoValor,
            id: Number(id),
            tenantId,
          },
          type: QueryTypes.SELECT,
        }
      );

      const textos: Record<string, string> = {
        pago: 'Pagamento registrado com sucesso.',
        pendente: 'Pagamento marcado como pendente.',
        isento: 'Sessão marcada como isenta.',
      };

      return res.status(200).json({
        message: textos[novoStatus],
        agendamento: atualizado[0],
      });
    } catch (error) {
      console.error('Erro ao atualizar pagamento da sessão:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao atualizar pagamento da sessão.' });
    }
  }

  async obterResumoMensal(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const agora = new Date();
    const mesPadrao = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
    const mesSolicitado =
      typeof req.query.mes === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.mes)
        ? req.query.mes
        : mesPadrao;

    const [anoStr, mesStr] = mesSolicitado.split('-');
    const inicioMes = `${anoStr}-${mesStr}-01`;
    const fimExclusivo = formatarDataSQL(
      new Date(Number(anoStr), Number(mesStr), 1)
    );

    try {
      const [config, rows] = await Promise.all([
        obterConfiguracoesClinica(tenantId),
        sequelize.query<LancamentoRow>(
          `SELECT
            a.id AS agendamento_id,
            a.horario_id,
            TO_CHAR(h.data, 'YYYY-MM-DD') AS data,
            h.hora_inicio,
            h.hora_fim,
            a.presenca_status,
            a.pagamento_status,
            a.forma_pagamento,
            a.pago_em,
            a.cobranca_enviada_em,
            a.recorrente,
            COALESCE(a.valor_cobrado_centavos, u.valor_sessao_padrao_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos,
            a.servico_id,
            s.nome AS servico_nome,
            u.id AS cliente_id,
            u.nome AS cliente_nome,
            u.telefone AS cliente_telefone
          FROM agendamentos a
          JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
          JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
          LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
          WHERE a.tenant_id = :tenantId
            AND a.status = 'aprovado'
            AND h.status != 'cancelado'
            AND h.data >= :inicioMes::date
            AND h.data < :fimExclusivo::date
          ORDER BY h.data ASC, h.hora_inicio ASC`,
          {
            replacements: { tenantId, inicioMes, fimExclusivo },
            type: QueryTypes.SELECT,
          }
        ),
      ]);

      let recebido_centavos = 0;
      let pendente_centavos = 0;
      let previsto_centavos = 0;
      let qtd_pagas = 0;
      let qtd_pendentes = 0;
      let qtd_previstas = 0;
      let qtd_isentas = 0;
      let qtd_sem_valor = 0;
      const por_forma: Record<FormaPagamentoValida, number> = {
        pix: 0,
        cartao: 0,
        outro: 0,
      };

      const mapaPacientes = new Map<number, any>();
      const lancamentos: any[] = [];

      for (const row of rows) {
        const valor = Number(row.valor_cobrado_centavos || 0);
        const classificacao = classificarLancamentoFinanceiro(row, config);

        const item = {
          ...row,
          situacao_financeira: classificacao.situacao,
          cobravel_agora: classificacao.cobravel_agora,
          sem_valor: classificacao.sem_valor,
        };
        lancamentos.push(item);

        if (classificacao.situacao === 'pago') {
          recebido_centavos += valor;
          previsto_centavos += valor;
          qtd_pagas++;
          const forma: FormaPagamentoValida =
            row.forma_pagamento &&
            FORMAS_PAGAMENTO_VALIDAS.includes(
              row.forma_pagamento as FormaPagamentoValida
            )
              ? (row.forma_pagamento as FormaPagamentoValida)
              : 'outro';
          por_forma[forma] += valor;
        } else if (classificacao.situacao === 'a_receber') {
          pendente_centavos += valor;
          previsto_centavos += valor;
          qtd_pendentes++;
        } else if (classificacao.situacao === 'previsto') {
          previsto_centavos += valor;
          qtd_previstas++;
        } else if (classificacao.situacao === 'isento') {
          qtd_isentas++;
        } else if (classificacao.situacao === 'sem_valor') {
          qtd_sem_valor++;
        }

        if (!mapaPacientes.has(row.cliente_id)) {
          mapaPacientes.set(row.cliente_id, {
            cliente_id: row.cliente_id,
            cliente_nome: row.cliente_nome,
            cliente_telefone: row.cliente_telefone,
            sessoes: [],
            datas_cobraveis: [],
            datas_todas: [],
            qtd_sessoes_mes: 0,
            qtd_concluidas: 0,
            qtd_faltas: 0,
            qtd_pagas: 0,
            qtd_a_receber: 0,
            qtd_previstas: 0,
            total_recebido_centavos: 0,
            total_a_receber_centavos: 0,
            total_previsto_centavos: 0,
            agendamentos_a_receber_ids: [],
            agendamentos_pendentes_mes_ids: [],
            ultima_confirmacao_pagamento_em: null as string | null,
            cobranca_enviada_em: null as string | null,
          });
        }

        const grupo = mapaPacientes.get(row.cliente_id);
        const [, mm, dd] = row.data.split('-');
        const dataCurta = `${dd}/${mm}`;

        grupo.sessoes.push({
          agendamento_id: row.agendamento_id,
          data: row.data,
          data_curta: dataCurta,
          hora_inicio: row.hora_inicio,
          servico_nome: row.servico_nome,
          presenca_status: row.presenca_status,
          pagamento_status: row.pagamento_status,
          forma_pagamento: row.forma_pagamento,
          pago_em: row.pago_em,
          cobranca_enviada_em: row.cobranca_enviada_em || null,
          valor_cobrado_centavos: valor,
          situacao_financeira: classificacao.situacao,
        });

        if (row.pago_em) {
          if (
            !grupo.ultima_confirmacao_pagamento_em ||
            new Date(row.pago_em).getTime() >
              new Date(grupo.ultima_confirmacao_pagamento_em).getTime()
          ) {
            grupo.ultima_confirmacao_pagamento_em = row.pago_em;
          }
        }

        if (row.cobranca_enviada_em && row.pagamento_status === 'pendente') {
          if (
            !grupo.cobranca_enviada_em ||
            new Date(row.cobranca_enviada_em).getTime() >
              new Date(grupo.cobranca_enviada_em).getTime()
          ) {
            grupo.cobranca_enviada_em = row.cobranca_enviada_em;
          }
        }

        grupo.qtd_sessoes_mes++;
        grupo.datas_todas.push(dataCurta);
        if (row.presenca_status === 'concluida') grupo.qtd_concluidas++;
        if (row.presenca_status === 'falta') grupo.qtd_faltas++;

        if (classificacao.situacao === 'pago') {
          grupo.qtd_pagas++;
          grupo.total_recebido_centavos += valor;
          grupo.total_previsto_centavos += valor;
          grupo.datas_cobraveis.push(dataCurta);
        } else if (classificacao.situacao === 'a_receber') {
          grupo.qtd_a_receber++;
          grupo.total_a_receber_centavos += valor;
          grupo.total_previsto_centavos += valor;
          grupo.datas_cobraveis.push(dataCurta);
          grupo.agendamentos_a_receber_ids.push(row.agendamento_id);
          grupo.agendamentos_pendentes_mes_ids.push(row.agendamento_id);
        } else if (classificacao.situacao === 'previsto') {
          grupo.qtd_previstas++;
          grupo.total_previsto_centavos += valor;
          grupo.agendamentos_pendentes_mes_ids.push(row.agendamento_id);
        }
      }

      const ordem: Record<string, number> = {
        aberto: 0,
        parcial: 1,
        previsto: 2,
        sem_valor: 3,
        quitado: 4,
      };

      const por_paciente = Array.from(mapaPacientes.values())
        .map((g) => {
          let status_mes = 'sem_valor';
          if (
            g.total_a_receber_centavos > 0 &&
            g.total_recebido_centavos > 0
          ) {
            status_mes = 'parcial';
          } else if (g.total_a_receber_centavos > 0) {
            status_mes = 'aberto';
          } else if (
            g.total_recebido_centavos > 0 &&
            g.qtd_previstas === 0
          ) {
            status_mes = 'quitado';
          } else if (g.total_recebido_centavos > 0 && g.qtd_previstas > 0) {
            status_mes = 'parcial';
          } else if (g.qtd_previstas > 0) {
            status_mes = 'previsto';
          }
          return { ...g, status_mes };
        })
        .sort((a, b) => {
          const diff = (ordem[a.status_mes] ?? 5) - (ordem[b.status_mes] ?? 5);
          if (diff !== 0) return diff;
          return a.cliente_nome.localeCompare(b.cliente_nome);
        });

      const qtd_faturaveis = qtd_pagas + qtd_pendentes + qtd_previstas;
      const ticket_medio_centavos =
        qtd_faturaveis > 0 ? Math.round(previsto_centavos / qtd_faturaveis) : 0;

      return res.status(200).json({
        mes: mesSolicitado,
        configuracoes: config,
        resumo: {
          recebido_centavos,
          pendente_centavos,
          previsto_centavos,
          ticket_medio_centavos,
          total_sessoes: lancamentos.length,
          qtd_pagas,
          qtd_pendentes,
          qtd_previstas,
          qtd_isentas,
          qtd_sem_valor,
          por_forma,
        },
        por_paciente,
        lancamentos,
      });
    } catch (error) {
      console.error('Erro ao carregar resumo financeiro:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao carregar resumo financeiro.' });
    }
  }

  async quitarMesPaciente(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { clienteId } = req.params;
    const {
      mes,
      forma_pagamento = 'pix',
      incluir_previstas = false,
    } = req.body || {};

    if (typeof mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
      return res
        .status(400)
        .json({ message: 'Informe o mês no formato YYYY-MM.' });
    }

    if (
      !FORMAS_PAGAMENTO_VALIDAS.includes(
        forma_pagamento as FormaPagamentoValida
      )
    ) {
      return res.status(400).json({ message: 'Forma de pagamento inválida.' });
    }

    const [anoStr, mesStr] = mes.split('-');
    const inicioMes = `${anoStr}-${mesStr}-01`;
    const fimExclusivo = formatarDataSQL(
      new Date(Number(anoStr), Number(mesStr), 1)
    );

    const transaction = await sequelize.transaction();
    try {
      const config = await obterConfiguracoesClinica(tenantId, transaction);

      const rows = await sequelize.query<{
        agendamento_id: number;
        presenca_status: string;
        pagamento_status: string;
        valor_cobrado_centavos: number;
      }>(
        `SELECT
          a.id AS agendamento_id,
          a.presenca_status,
          a.pagamento_status,
          COALESCE(a.valor_cobrado_centavos, u.valor_sessao_padrao_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos
        FROM agendamentos a
        JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
        JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
        LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
        WHERE a.tenant_id = :tenantId
          AND a.cliente_id = :clienteId
          AND a.status = 'aprovado'
          AND a.pagamento_status = 'pendente'
          AND h.status != 'cancelado'
          AND h.data >= :inicioMes::date
          AND h.data < :fimExclusivo::date
        FOR UPDATE OF a`,
        {
          replacements: {
            tenantId,
            clienteId: Number(clienteId),
            inicioMes,
            fimExclusivo,
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      const selecionados = rows.filter((row) => {
        const cls = classificarLancamentoFinanceiro(row, config);
        if (cls.situacao === 'a_receber') return true;
        if (incluir_previstas && cls.situacao === 'previsto') return true;
        return false;
      });

      if (selecionados.length === 0) {
        await transaction.rollback();
        return res.status(409).json({
          message:
            'Nenhuma sessão em aberto com valor definido para quitar neste mês.',
        });
      }

      const ids = selecionados.map((s) => s.agendamento_id);
      const totalCentavos = selecionados.reduce(
        (acc, s) => acc + Number(s.valor_cobrado_centavos || 0),
        0
      );

      await sequelize.query(
        `UPDATE agendamentos a
         SET pagamento_status = 'pago',
             forma_pagamento = :forma,
             valor_cobrado_centavos = COALESCE(a.valor_cobrado_centavos, s.valor_padrao_cliente, s.valor_centavos, 0),
             pago_em = COALESCE(a.pago_em, NOW()),
             atualizado_em = NOW()
         FROM (
           SELECT a2.id, u2.valor_sessao_padrao_centavos AS valor_padrao_cliente, s2.valor_centavos
           FROM agendamentos a2
           JOIN usuarios u2 ON u2.id = a2.cliente_id AND u2.tenant_id = :tenantId
           LEFT JOIN servicos s2 ON s2.id = a2.servico_id AND s2.tenant_id = :tenantId
           WHERE a2.id IN (:ids)
             AND a2.tenant_id = :tenantId
         ) s
         WHERE a.id = s.id
           AND a.tenant_id = :tenantId`,
        {
          replacements: { forma: forma_pagamento, ids, tenantId },
          transaction,
        }
      );

      await transaction.commit();

      return res.status(200).json({
        message: `${ids.length} sessão(ões) quitada(s) no fechamento do mês.`,
        quitadas: ids.length,
        total_centavos: totalCentavos,
      });
    } catch (error) {
      await transaction.rollback();
      console.error('Erro ao quitar fechamento mensal do paciente:', error);
      return res.status(500).json({
        message: 'Erro ao quitar fechamento mensal do paciente.',
      });
    }
  }

  async marcarCobrancaEnviadaMes(
    req: Request,
    res: Response
  ): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const { clienteId } = req.params;
    const { mes } = req.body || {};

    if (typeof mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
      return res
        .status(400)
        .json({ message: 'Informe o mês no formato YYYY-MM.' });
    }

    const clienteIdNum = Number(clienteId);
    if (!Number.isInteger(clienteIdNum) || clienteIdNum <= 0) {
      return res.status(400).json({ message: 'Paciente inválido.' });
    }

    const [anoStr, mesStr] = mes.split('-');
    const inicioMes = `${anoStr}-${mesStr}-01`;
    const fimExclusivo = formatarDataSQL(
      new Date(Number(anoStr), Number(mesStr), 1)
    );

    try {
      const atualizadas = await sequelize.query<{
        id: number;
        cobranca_enviada_em: string;
      }>(
        `UPDATE agendamentos a
         SET cobranca_enviada_em = NOW(),
             atualizado_em = NOW()
         FROM horarios_disponiveis h
         WHERE h.id = a.horario_id
           AND h.tenant_id = :tenantId
           AND a.tenant_id = :tenantId
           AND a.cliente_id = :clienteId
           AND a.status = 'aprovado'
           AND a.pagamento_status = 'pendente'
           AND h.status != 'cancelado'
           AND h.data >= :inicioMes::date
           AND h.data < :fimExclusivo::date
         RETURNING a.id, a.cobranca_enviada_em`,
        {
          replacements: {
            tenantId,
            clienteId: clienteIdNum,
            inicioMes,
            fimExclusivo,
          },
          type: QueryTypes.SELECT,
        }
      );

      return res.status(200).json({
        message:
          atualizadas.length > 0
            ? 'Envio de cobrança registrado.'
            : 'Nenhuma sessão pendente para marcar neste mês.',
        atualizadas: atualizadas.length,
        cobranca_enviada_em: atualizadas[0]?.cobranca_enviada_em || null,
      });
    } catch (error) {
      console.error('Erro ao registrar envio de cobrança mensal:', error);
      return res.status(500).json({
        message: 'Erro ao registrar envio de cobrança mensal.',
      });
    }
  }

  async exportarExcel(req: Request, res: Response): Promise<Response> {
    const tenantId = req.usuario!.tenant_id;
    const agora = new Date();
    const mesPadrao = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
    const mesSolicitado =
      typeof req.query.mes === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.mes)
        ? req.query.mes
        : mesPadrao;

    const [anoStr, mesStr] = mesSolicitado.split('-');
    const inicioMes = `${anoStr}-${mesStr}-01`;
    const fimExclusivo = formatarDataSQL(
      new Date(Number(anoStr), Number(mesStr), 1)
    );

    try {
      const rows = await sequelize.query<LancamentoRow>(
        `SELECT
          TO_CHAR(h.data, 'DD/MM/YYYY') AS data,
          TO_CHAR(h.hora_inicio, 'HH24:MI') AS hora_inicio,
          u.nome AS cliente_nome,
          COALESCE(s.nome, 'Atendimento padrão') AS servico_nome,
          a.presenca_status,
          a.pagamento_status,
          COALESCE(a.forma_pagamento, '-') AS forma_pagamento,
          TO_CHAR(a.pago_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') AS pago_em,
          COALESCE(a.valor_cobrado_centavos, u.valor_sessao_padrao_centavos, s.valor_centavos, 0)::int AS valor_cobrado_centavos
        FROM agendamentos a
        JOIN horarios_disponiveis h ON h.id = a.horario_id AND h.tenant_id = :tenantId
        JOIN usuarios u ON u.id = a.cliente_id AND u.tenant_id = :tenantId
        LEFT JOIN servicos s ON s.id = a.servico_id AND s.tenant_id = :tenantId
        WHERE a.tenant_id = :tenantId
          AND a.status = 'aprovado'
          AND h.status != 'cancelado'
          AND h.data >= :inicioMes::date
          AND h.data < :fimExclusivo::date
        ORDER BY h.data ASC, h.hora_inicio ASC`,
        {
          replacements: { tenantId, inicioMes, fimExclusivo },
          type: QueryTypes.SELECT,
        }
      );

      const dadosPlanilha = rows.map((r) => ({
        Data: r.data,
        Horário: r.hora_inicio,
        Paciente: r.cliente_nome,
        Serviço: r.servico_nome,
        Comparecimento: r.presenca_status,
        Pagamento: r.pagamento_status,
        Forma: r.forma_pagamento,
        'Pago em': r.pago_em || '-',
        'Valor (R$)': Number(
          (Number(r.valor_cobrado_centavos || 0) / 100).toFixed(2)
        ),
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(dadosPlanilha);
      XLSX.utils.book_append_sheet(wb, ws, `Financeiro ${mesSolicitado}`);
      const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader(
        'Content-Disposition',
        `attachment; filename="financeiro-${mesSolicitado}.xlsx"`
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      return res.status(200).send(buffer);
    } catch (error) {
      console.error('Erro ao exportar financeiro em Excel:', error);
      return res
        .status(500)
        .json({ message: 'Erro ao exportar relatório financeiro.' });
    }
  }
}

export default new FinanceiroController();