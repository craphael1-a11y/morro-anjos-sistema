import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { authenticateUser, registerUser, generateToken } from "./_core/auth";

const COOKIE_NAME = "auth_token";

/**
 * Calcula as parcelas de comissão baseado na lógica de negócio:
 * - Comissão = 2% do valor total da venda
 * - Número de parcelas = número de parcelas da entrada do cliente
 * - Cada parcela tem vencimento mensal
 */
function calcularParcelas(
  valorTotal: number,
  taxaComissao: number,
  parcelasEntrada: number,
  dataVenda: Date
): Array<{ numeroParcela: number; valorParcela: number; dataVencimento: Date }> {
  const valorComissaoTotal = Math.round((valorTotal * taxaComissao) / 10000);
  const valorParcela = Math.round(valorComissaoTotal / parcelasEntrada);
  const diferenca = valorComissaoTotal - (valorParcela * parcelasEntrada);

  const parcelas = [];
  for (let i = 1; i <= parcelasEntrada; i++) {
    const dataVencimento = new Date(dataVenda);
    dataVencimento.setMonth(dataVencimento.getMonth() + i);

    // Adiciona a diferença de arredondamento na última parcela
    const valor = i === parcelasEntrada ? valorParcela + diferenca : valorParcela;

    parcelas.push({
      numeroParcela: i,
      valorParcela: valor,
      dataVencimento,
    });
  }

  return parcelas;
}

export const appRouter = router({
  system: systemRouter,
  
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    
    register: publicProcedure
      .input(z.object({
        username: z.string().min(3).max(50),
        password: z.string().min(6),
        name: z.string().min(1),
        email: z.string().email().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const user = await registerUser(input.username, input.password, input.name, input.email);
        
        const token = generateToken(user.id, user.username);
        
        ctx.res.cookie(COOKIE_NAME, token, {
          httpOnly: true,
          secure: ctx.req.protocol === "https",
          sameSite: ctx.req.protocol === "https" ? "none" : "lax",
          maxAge: 7 * 24 * 60 * 60 * 1000, // 7 dias
          path: "/",
        });

        return { success: true, user };
      }),

    login: publicProcedure
      .input(z.object({
        username: z.string(),
        password: z.string(),
      }))
      .mutation(async ({ input, ctx }) => {
        const user = await authenticateUser(input.username, input.password);
        
        if (!user) {
          throw new Error("Usuário ou senha inválidos");
        }

        const token = generateToken(user.id, user.username);
        
        ctx.res.cookie(COOKIE_NAME, token, {
          httpOnly: true,
          secure: ctx.req.protocol === "https",
          sameSite: ctx.req.protocol === "https" ? "none" : "lax",
          maxAge: 7 * 24 * 60 * 60 * 1000, // 7 dias
          path: "/",
        });

        return { success: true, user };
      }),

    logout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(COOKIE_NAME, {
        httpOnly: true,
        secure: ctx.req.protocol === "https",
        sameSite: ctx.req.protocol === "https" ? "none" : "lax",
        path: "/",
      });
      return { success: true } as const;
    }),
  }),

  vendas: router({
    list: protectedProcedure.query(async () => {
      return await db.getAllVendas();
    }),

    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return await db.getVendaById(input.id);
      }),

    create: protectedProcedure
      .input(z.object({
        codigo: z.string().min(1),
        clienteNome: z.string().optional(),
        valorTotal: z.number().positive(),
        percentualEntrada: z.number().min(1).max(100),
        parcelasEntrada: z.number().min(1).max(10),
        taxaComissao: z.number().default(200),
        dataVenda: z.date(),
        observacoes: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        // Calcula valor total da comissão
        const valorComissaoTotal = Math.round((input.valorTotal * input.taxaComissao) / 10000);

        // Cria a venda
        const vendaResult = await db.createVenda({
          codigo: input.codigo,
          clienteNome: input.clienteNome || null,
          valorTotal: input.valorTotal,
          percentualEntrada: input.percentualEntrada,
          parcelasEntrada: input.parcelasEntrada,
          taxaComissao: input.taxaComissao,
          valorComissaoTotal,
          status: "ativa",
          dataVenda: input.dataVenda,
          observacoes: input.observacoes || null,
          usuarioId: ctx.user.id,
        });

        const vendaId = Number((vendaResult as any)[0]?.insertId || vendaResult);

        // Calcula e cria as parcelas
        const parcelasCalculadas = calcularParcelas(
          input.valorTotal,
          input.taxaComissao,
          input.parcelasEntrada,
          input.dataVenda
        );

        for (const parcela of parcelasCalculadas) {
          await db.createParcela({
            vendaId,
            numeroParcela: parcela.numeroParcela,
            valorParcela: parcela.valorParcela,
            dataVencimento: parcela.dataVencimento,
            status: "pendente",
          });
        }

        return { vendaId, success: true };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        clienteNome: z.string().optional(),
        observacoes: z.string().optional(),
        status: z.enum(["ativa", "cancelada", "concluida"]).optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await db.updateVenda(id, data);
        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await db.deleteVenda(input.id);
        return { success: true };
      }),

    simular: protectedProcedure
      .input(z.object({
        valorTotal: z.number().positive(),
        percentualEntrada: z.number().min(1).max(100),
        parcelasEntrada: z.number().min(1).max(10),
        taxaComissao: z.number().default(200),
        dataVenda: z.date().optional(),
      }))
      .query(({ input }) => {
        const dataBase = input.dataVenda || new Date();
        const parcelas = calcularParcelas(
          input.valorTotal,
          input.taxaComissao,
          input.parcelasEntrada,
          dataBase
        );

        const valorComissaoTotal = parcelas.reduce((sum, p) => sum + p.valorParcela, 0);

        return {
          valorTotal: input.valorTotal,
          percentualEntrada: input.percentualEntrada,
          parcelasEntrada: input.parcelasEntrada,
          taxaComissao: input.taxaComissao,
          valorComissaoTotal,
          parcelas,
        };
      }),
  }),

  parcelas: router({
    getByVenda: protectedProcedure
      .input(z.object({ vendaId: z.number() }))
      .query(async ({ input }) => {
        return await db.getParcelasByVenda(input.vendaId);
      }),

    marcarRecebida: protectedProcedure
      .input(z.object({
        id: z.number(),
        dataRecebimento: z.date().optional(),
      }))
      .mutation(async ({ input }) => {
        const data = input.dataRecebimento || new Date();
        await db.marcarParcelaRecebida(input.id, data);
        return { success: true };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        status: z.enum(["pendente", "recebida", "atrasada"]).optional(),
        observacoes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await db.updateParcela(id, data);
        return { success: true };
      }),

    listPendentes: protectedProcedure.query(async () => {
      return await db.getParcelasPendentes();
    }),

    listPorPeriodo: protectedProcedure
      .input(z.object({
        dataInicio: z.date(),
        dataFim: z.date(),
      }))
      .query(async ({ input }) => {
        return await db.getParcelasPorPeriodo(input.dataInicio, input.dataFim);
      }),
  }),

  dashboard: router({
    estatisticas: protectedProcedure.query(async () => {
      const [estatisticasVendas, estatisticasParcelas] = await Promise.all([
        db.getEstatisticasGerais(),
        db.getEstatisticasParcelas(),
      ]);

      return {
        vendas: estatisticasVendas,
        parcelas: estatisticasParcelas,
      };
    }),
  }),
});

export type AppRouter = typeof appRouter;
