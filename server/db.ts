import { eq, desc, and, gte, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, vendas, parcelas, InsertVenda, InsertParcela } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============ VENDAS ============

export async function createVenda(venda: InsertVenda) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(vendas).values(venda);
  return result;
}

export async function getVendaById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(vendas).where(eq(vendas.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getVendasByUsuario(usuarioId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(vendas)
    .where(eq(vendas.usuarioId, usuarioId))
    .orderBy(desc(vendas.dataVenda));
}

export async function getAllVendas() {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(vendas).orderBy(desc(vendas.dataVenda));
}

export async function updateVenda(id: number, data: Partial<InsertVenda>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(vendas).set(data).where(eq(vendas.id, id));
}

export async function deleteVenda(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(vendas).where(eq(vendas.id, id));
}

// ============ PARCELAS ============

export async function createParcela(parcela: InsertParcela) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(parcelas).values(parcela);
  return result;
}

export async function getParcelasByVenda(vendaId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(parcelas)
    .where(eq(parcelas.vendaId, vendaId))
    .orderBy(parcelas.numeroParcela);
}

export async function updateParcela(id: number, data: Partial<InsertParcela>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(parcelas).set(data).where(eq(parcelas.id, id));
}

export async function marcarParcelaRecebida(id: number, dataRecebimento: Date) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(parcelas).set({
    status: "recebida",
    dataRecebimento: dataRecebimento,
  }).where(eq(parcelas.id, id));
}

export async function getParcelasPendentes() {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(parcelas)
    .where(eq(parcelas.status, "pendente"))
    .orderBy(parcelas.dataVencimento);
}

export async function getParcelasPorPeriodo(dataInicio: Date, dataFim: Date) {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(parcelas)
    .where(
      and(
        gte(parcelas.dataVencimento, dataInicio),
        lte(parcelas.dataVencimento, dataFim)
      )
    )
    .orderBy(parcelas.dataVencimento);
}

// ============ ESTATÍSTICAS ============

export async function getEstatisticasGerais() {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select({
    totalVendas: sql<number>`COUNT(*)`,
    valorTotalVendido: sql<number>`SUM(${vendas.valorTotal})`,
    valorTotalComissoes: sql<number>`SUM(${vendas.valorComissaoTotal})`,
  }).from(vendas).where(eq(vendas.status, "ativa"));

  return result[0] || null;
}

export async function getEstatisticasParcelas() {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select({
    totalParcelas: sql<number>`COUNT(*)`,
    parcelasPendentes: sql<number>`SUM(CASE WHEN ${parcelas.status} = 'pendente' THEN 1 ELSE 0 END)`,
    parcelasRecebidas: sql<number>`SUM(CASE WHEN ${parcelas.status} = 'recebida' THEN 1 ELSE 0 END)`,
    parcelasAtrasadas: sql<number>`SUM(CASE WHEN ${parcelas.status} = 'atrasada' THEN 1 ELSE 0 END)`,
    valorPendente: sql<number>`SUM(CASE WHEN ${parcelas.status} = 'pendente' THEN ${parcelas.valorParcela} ELSE 0 END)`,
    valorRecebido: sql<number>`SUM(CASE WHEN ${parcelas.status} = 'recebida' THEN ${parcelas.valorParcela} ELSE 0 END)`,
  }).from(parcelas);

  return result[0] || null;
}
