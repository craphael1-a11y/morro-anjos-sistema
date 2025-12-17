import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { BarChart3, TrendingUp, PieChart, Calendar, ArrowUp, ArrowDown } from "lucide-react";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value / 100);
}

// Componente de barra de progresso simples
function ProgressBar({ value, max, color }: { value: number; max: number; color: string }) {
  const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden">
      <div 
        className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}

// Componente de mini gráfico de barras
function MiniBarChart({ data, maxValue }: { data: { label: string; value: number; color: string }[]; maxValue: number }) {
  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <div key={idx} className="space-y-1">
          <div className="flex justify-between text-sm">
            <span className="font-medium">{item.label}</span>
            <span className="text-muted-foreground">{formatCurrency(item.value)}</span>
          </div>
          <ProgressBar value={item.value} max={maxValue} color={item.color} />
        </div>
      ))}
    </div>
  );
}

export default function Graficos() {
  const { user, loading } = useAuth();
  const { data: vendas, isLoading: vendLoading } = trpc.vendas.list.useQuery();
  const { data: parcelas, isLoading: parcelLoading } = trpc.parcelas.listPendentes.useQuery();

  if (loading || !user) {
    return <DashboardLayout><div className="flex items-center justify-center h-64">Carregando...</div></DashboardLayout>;
  }

  if (vendLoading || parcelLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <div className="h-6 w-48 bg-muted animate-pulse rounded" />
              </CardHeader>
              <CardContent>
                <div className="h-32 bg-muted animate-pulse rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      </DashboardLayout>
    );
  }

  // Preparar dados mensais
  const vendasPorMes: Record<string, { mes: string; mesNum: number; ano: number; vendas: number; comissoes: number; quantidade: number }> = {};
  
  if (vendas) {
    vendas.forEach((venda) => {
      const data = new Date(venda.dataVenda);
      const mes = data.toLocaleDateString("pt-BR", { month: "short" });
      const ano = data.getFullYear();
      const mesNum = data.getMonth();
      const chave = `${ano}-${mesNum}`;

      if (!vendasPorMes[chave]) {
        vendasPorMes[chave] = { mes, mesNum, ano, vendas: 0, comissoes: 0, quantidade: 0 };
      }

      vendasPorMes[chave].vendas += venda.valorTotal;
      vendasPorMes[chave].comissoes += venda.valorComissaoTotal;
      vendasPorMes[chave].quantidade += 1;
    });
  }

  const dadosVendas = Object.values(vendasPorMes).sort((a, b) => {
    if (a.ano !== b.ano) return a.ano - b.ano;
    return a.mesNum - b.mesNum;
  });

  // Projeção de recebimentos por mês
  const recebimentosPorMes: Record<string, { mes: string; mesNum: number; ano: number; valor: number; quantidade: number }> = {};
  
  if (parcelas) {
    parcelas.forEach((parcela) => {
      const data = new Date(parcela.dataVencimento);
      const mes = data.toLocaleDateString("pt-BR", { month: "short" });
      const ano = data.getFullYear();
      const mesNum = data.getMonth();
      const chave = `${ano}-${mesNum}`;

      if (!recebimentosPorMes[chave]) {
        recebimentosPorMes[chave] = { mes, mesNum, ano, valor: 0, quantidade: 0 };
      }

      if (parcela.status === "pendente") {
        recebimentosPorMes[chave].valor += parcela.valorParcela;
        recebimentosPorMes[chave].quantidade += 1;
      }
    });
  }

  const dadosProjecao = Object.values(recebimentosPorMes)
    .filter(d => d.valor > 0)
    .sort((a, b) => {
      if (a.ano !== b.ano) return a.ano - b.ano;
      return a.mesNum - b.mesNum;
    })
    .slice(0, 6); // Próximos 6 meses

  // Status das parcelas
  const statusCount = {
    pendente: 0,
    recebida: 0,
    atrasada: 0,
    inadimplente: 0,
  };

  let valorPendente = 0;
  let valorRecebido = 0;
  let valorAtrasado = 0;

  if (parcelas) {
    parcelas.forEach((p) => {
      if (p.status === "recebida") {
        statusCount.recebida++;
        valorRecebido += p.valorParcela;
      } else if (p.status === "atrasada") {
        statusCount.atrasada++;
        valorAtrasado += p.valorParcela;
      } else if (p.status === "inadimplente") {
        statusCount.inadimplente++;
        valorAtrasado += p.valorParcela;
      } else {
        statusCount.pendente++;
        valorPendente += p.valorParcela;
      }
    });
  }

  const totalParcelas = statusCount.pendente + statusCount.recebida + statusCount.atrasada + statusCount.inadimplente;

  // Totais
  const totalVendido = vendas?.reduce((sum, v) => sum + v.valorTotal, 0) || 0;
  const totalComissoes = vendas?.reduce((sum, v) => sum + v.valorComissaoTotal, 0) || 0;

  // Calcular tendência (comparar último mês com anterior)
  let tendencia = 0;
  if (dadosVendas.length >= 2) {
    const ultimo = dadosVendas[dadosVendas.length - 1].vendas;
    const anterior = dadosVendas[dadosVendas.length - 2].vendas;
    if (anterior > 0) {
      tendencia = ((ultimo - anterior) / anterior) * 100;
    }
  }

  // Maior valor para escala dos gráficos
  const maxVendaMensal = Math.max(...dadosVendas.map(d => d.vendas), 1);
  const maxProjecao = Math.max(...dadosProjecao.map(d => d.valor), 1);

  return (
    <DashboardLayout>
      <div className="space-y-6 px-2 sm:px-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="h-8 w-8 text-blue-600" />
            Gráficos e Análises
          </h1>
          <p className="text-muted-foreground mt-1 sm:mt-2 text-sm sm:text-base">
            Visualize seu desempenho e projeções de forma clara
          </p>
        </div>

        {/* Cards de Resumo Rápido */}
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-600 font-medium">Total Vendido</p>
                  <p className="text-xl sm:text-2xl font-bold text-blue-800">{formatCurrency(totalVendido)}</p>
                </div>
                <TrendingUp className="h-8 w-8 text-blue-500 opacity-50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-600 font-medium">Comissões</p>
                  <p className="text-xl sm:text-2xl font-bold text-green-800">{formatCurrency(totalComissoes)}</p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-500 opacity-50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-purple-600 font-medium">A Receber</p>
                  <p className="text-xl sm:text-2xl font-bold text-purple-800">{formatCurrency(valorPendente)}</p>
                </div>
                <Calendar className="h-8 w-8 text-purple-500 opacity-50" />
              </div>
            </CardContent>
          </Card>

          <Card className={`bg-gradient-to-br ${tendencia >= 0 ? 'from-emerald-50 to-emerald-100 border-emerald-200' : 'from-red-50 to-red-100 border-red-200'}`}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm font-medium ${tendencia >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>Tendência</p>
                  <p className={`text-xl sm:text-2xl font-bold ${tendencia >= 0 ? 'text-emerald-800' : 'text-red-800'}`}>
                    {tendencia >= 0 ? '+' : ''}{tendencia.toFixed(1)}%
                  </p>
                </div>
                {tendencia >= 0 ? (
                  <ArrowUp className="h-8 w-8 text-emerald-500 opacity-50" />
                ) : (
                  <ArrowDown className="h-8 w-8 text-red-500 opacity-50" />
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Gráfico de Evolução Mensal */}
        {dadosVendas.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-blue-600" />
                Evolução Mensal de Vendas
              </CardTitle>
              <CardDescription>Valor total vendido por mês</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dadosVendas.slice(-6).map((item, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium w-20">{item.mes}/{item.ano.toString().slice(-2)}</span>
                      <span className="text-sm text-muted-foreground">{item.quantidade} vendas</span>
                      <span className="text-sm font-bold text-blue-600 w-32 text-right">{formatCurrency(item.vendas)}</span>
                    </div>
                    <ProgressBar value={item.vendas} max={maxVendaMensal} color="bg-blue-500" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Gráfico de Projeção de Recebimentos */}
        {dadosProjecao.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-green-600" />
                Projeção de Recebimentos
              </CardTitle>
              <CardDescription>Parcelas pendentes a receber nos próximos meses</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dadosProjecao.map((item, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium w-20">{item.mes}/{item.ano.toString().slice(-2)}</span>
                      <span className="text-sm text-muted-foreground">{item.quantidade} parcelas</span>
                      <span className="text-sm font-bold text-green-600 w-32 text-right">{formatCurrency(item.valor)}</span>
                    </div>
                    <ProgressBar value={item.valor} max={maxProjecao} color="bg-green-500" />
                  </div>
                ))}
              </div>
              <div className="mt-6 pt-4 border-t">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">Total Projetado</span>
                  <span className="text-xl font-bold text-green-600">
                    {formatCurrency(dadosProjecao.reduce((sum, d) => sum + d.valor, 0))}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Status das Parcelas - Visual */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart className="h-5 w-5 text-purple-600" />
              Status das Parcelas
            </CardTitle>
            <CardDescription>Distribuição atual das suas parcelas</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              {/* Pendentes */}
              <div className="p-4 rounded-lg bg-yellow-50 border border-yellow-200">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-4 h-4 rounded-full bg-yellow-500"></div>
                  <span className="font-medium text-yellow-800">Pendentes</span>
                </div>
                <p className="text-2xl font-bold text-yellow-700">{statusCount.pendente}</p>
                <p className="text-sm text-yellow-600">{formatCurrency(valorPendente)}</p>
              </div>

              {/* Recebidas */}
              <div className="p-4 rounded-lg bg-green-50 border border-green-200">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-4 h-4 rounded-full bg-green-500"></div>
                  <span className="font-medium text-green-800">Recebidas</span>
                </div>
                <p className="text-2xl font-bold text-green-700">{statusCount.recebida}</p>
                <p className="text-sm text-green-600">{formatCurrency(valorRecebido)}</p>
              </div>

              {/* Atrasadas */}
              <div className="p-4 rounded-lg bg-red-50 border border-red-200">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-4 h-4 rounded-full bg-red-500"></div>
                  <span className="font-medium text-red-800">Atrasadas</span>
                </div>
                <p className="text-2xl font-bold text-red-700">{statusCount.atrasada}</p>
                <p className="text-sm text-red-600">Atenção!</p>
              </div>

              {/* Inadimplentes */}
              <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-4 h-4 rounded-full bg-gray-500"></div>
                  <span className="font-medium text-gray-800">Inadimplentes</span>
                </div>
                <p className="text-2xl font-bold text-gray-700">{statusCount.inadimplente}</p>
                <p className="text-sm text-gray-600">Perdidas</p>
              </div>
            </div>

            {/* Barra de progresso geral */}
            {totalParcelas > 0 && (
              <div className="mt-6 pt-4 border-t">
                <p className="text-sm text-muted-foreground mb-2">Taxa de Recebimento</p>
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <ProgressBar 
                      value={statusCount.recebida} 
                      max={totalParcelas} 
                      color="bg-green-500" 
                    />
                  </div>
                  <span className="text-lg font-bold text-green-600">
                    {Math.round((statusCount.recebida / totalParcelas) * 100)}%
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Mensagem se não houver dados */}
        {!dadosVendas.length && !dadosProjecao.length && (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <BarChart3 className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-center">
                Cadastre vendas para visualizar gráficos e análises
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
