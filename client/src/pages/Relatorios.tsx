import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { TrendingUp } from "lucide-react";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value / 100);
}

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"];

export default function Relatorios() {
  const { user, loading } = useAuth();
  const { data: vendas, isLoading: vendLoading } = trpc.vendas.list.useQuery();
  const { data: parcelas, isLoading: parcelLoading } = trpc.parcelas.listPendentes.useQuery();

  if (loading || !user) {
    return <DashboardLayout><div>Carregando...</div></DashboardLayout>;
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
            </Card>
          ))}
        </div>
      </DashboardLayout>
    );
  }

  // Preparar dados para gráficos
  const vendasPorMes: Record<string, { mes: string; vendas: number; comissoes: number; quantidade: number }> = {};
  
  if (vendas) {
    vendas.forEach((venda) => {
      const data = new Date(venda.dataVenda);
      const mes = data.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      const chave = mes;

      if (!vendasPorMes[chave]) {
        vendasPorMes[chave] = { mes, vendas: 0, comissoes: 0, quantidade: 0 };
      }

      vendasPorMes[chave].vendas += venda.valorTotal;
      vendasPorMes[chave].comissoes += venda.valorComissaoTotal;
      vendasPorMes[chave].quantidade += 1;
    });
  }

  const dadosVendas = Object.values(vendasPorMes).sort((a, b) => {
    const [mesA, anoA] = a.mes.split(" ");
    const [mesB, anoB] = b.mes.split(" ");
    if (anoA !== anoB) return parseInt(anoA) - parseInt(anoB);
    const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    return meses.indexOf(mesA.toLowerCase()) - meses.indexOf(mesB.toLowerCase());
  });

  // Dados de status de parcelas
  const statusCount: Record<string, number> = {
    "Pendente": 0,
    "Recebida": 0,
    "Atrasada": 0,
    "Inadimplente": 0,
  };

  if (parcelas) {
    parcelas.forEach((p) => {
      if (p.status === "recebida") statusCount["Recebida"]++;
      else if (p.status === "atrasada") statusCount["Atrasada"]++;
      else if (p.status === "inadimplente") statusCount["Inadimplente"]++;
      else statusCount["Pendente"]++;
    });
  }

  const dadosParcelas = Object.entries(statusCount).map(([name, value]) => ({ name, value }));

  // Dados de cargo
  const cargoCount: Record<string, { quantidade: number; comissoes: number }> = {
    "Gerente": { quantidade: 0, comissoes: 0 },
    "Consultor": { quantidade: 0, comissoes: 0 },
    "Supervisor": { quantidade: 0, comissoes: 0 },
    "Promotor": { quantidade: 0, comissoes: 0 },
  };

  if (vendas) {
    vendas.forEach((venda) => {
      const cargoLabel = venda.cargo === "gerente" ? "Gerente" :
                        venda.cargo === "consultor" ? "Consultor" :
                        venda.cargo === "supervisor" ? "Supervisor" : "Promotor";
      cargoCount[cargoLabel].quantidade++;
      cargoCount[cargoLabel].comissoes += venda.valorComissaoTotal;
    });
  }

  const dadosCargo = Object.entries(cargoCount)
    .filter(([, data]) => data.quantidade > 0)
    .map(([name, data]) => ({ name, quantidade: data.quantidade, comissoes: data.comissoes }));

  // Totais
  const totalVendido = vendas?.reduce((sum, v) => sum + v.valorTotal, 0) || 0;
  const totalComissoes = vendas?.reduce((sum, v) => sum + v.valorComissaoTotal, 0) || 0;
  const totalParcelas = parcelas?.length || 0;
  const parcelasRecebidas = parcelas?.filter(p => p.status === "recebida").length || 0;

  return (
    <DashboardLayout>
      <div className="space-y-6 px-2 sm:px-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Relatórios</h1>
          <p className="text-muted-foreground mt-1 sm:mt-2 text-sm sm:text-base">
            Análises e gráficos de desempenho
          </p>
        </div>

        {/* Cards de Resumo */}
        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Vendido</CardTitle>
              <TrendingUp className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(totalVendido)}</div>
              <p className="text-xs text-muted-foreground mt-1">{vendas?.length || 0} vendas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Comissões Totais</CardTitle>
              <TrendingUp className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(totalComissoes)}</div>
              <p className="text-xs text-muted-foreground mt-1">Sobre vendas ativas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Parcelas Recebidas</CardTitle>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-600">{parcelasRecebidas}</div>
              <p className="text-xs text-muted-foreground mt-1">De {totalParcelas} parcelas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Taxa de Recebimento</CardTitle>
              <TrendingUp className="h-4 w-4 text-purple-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">
                {totalParcelas > 0 ? Math.round((parcelasRecebidas / totalParcelas) * 100) : 0}%
              </div>
              <p className="text-xs text-muted-foreground mt-1">Parcelas recebidas</p>
            </CardContent>
          </Card>
        </div>

        {/* Gráficos */}
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {/* Gráfico de Vendas e Comissões por Mês */}
          {dadosVendas.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Vendas e Comissões por Mês</CardTitle>
                <CardDescription>Evolução mensal de vendas e comissões</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dadosVendas}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="mes" />
                    <YAxis />
                    <Tooltip 
                      formatter={(value) => formatCurrency(value as number)}
                      contentStyle={{ backgroundColor: "#f3f4f6", border: "1px solid #e5e7eb" }}
                    />
                    <Legend />
                    <Bar dataKey="vendas" fill="#3b82f6" name="Vendas" />
                    <Bar dataKey="comissoes" fill="#10b981" name="Comissões" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Gráfico de Status de Parcelas */}
          {dadosParcelas.some(d => d.value > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>Status das Parcelas</CardTitle>
                <CardDescription>Distribuição de parcelas por status</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={dadosParcelas.filter(d => d.value > 0)}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, value }) => `${name}: ${value}`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {dadosParcelas.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => `${value} parcelas`} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Gráfico de Comissões por Cargo */}
        {dadosCargo.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Análise por Cargo</CardTitle>
              <CardDescription>Vendas e comissões por cargo do vendedor</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={dadosCargo}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <Tooltip 
                    formatter={(value) => {
                      if (typeof value === "number" && value > 100) {
                        return formatCurrency(value);
                      }
                      return value;
                    }}
                    contentStyle={{ backgroundColor: "#f3f4f6", border: "1px solid #e5e7eb" }}
                  />
                  <Legend />
                  <Bar yAxisId="left" dataKey="quantidade" fill="#f59e0b" name="Quantidade" />
                  <Bar yAxisId="right" dataKey="comissoes" fill="#8b5cf6" name="Comissões" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Tabela de Resumo Mensal */}
        {dadosVendas.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Resumo Mensal Detalhado</CardTitle>
              <CardDescription>Detalhes de vendas, comissões e quantidade por mês</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 px-4 font-semibold">Mês</th>
                      <th className="text-right py-2 px-4 font-semibold">Quantidade</th>
                      <th className="text-right py-2 px-4 font-semibold">Total Vendido</th>
                      <th className="text-right py-2 px-4 font-semibold">Comissões</th>
                      <th className="text-right py-2 px-4 font-semibold">Ticket Médio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dadosVendas.map((row, idx) => (
                      <tr key={idx} className="border-b hover:bg-muted/50">
                        <td className="py-2 px-4">{row.mes}</td>
                        <td className="text-right py-2 px-4">{row.quantidade}</td>
                        <td className="text-right py-2 px-4 font-medium">{formatCurrency(row.vendas)}</td>
                        <td className="text-right py-2 px-4 font-medium text-green-600">{formatCurrency(row.comissoes)}</td>
                        <td className="text-right py-2 px-4">{formatCurrency(row.vendas / row.quantidade)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {!dadosVendas.length && !dadosParcelas.some(d => d.value > 0) && (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <p className="text-muted-foreground">Nenhum dado disponível para exibir relatórios</p>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
