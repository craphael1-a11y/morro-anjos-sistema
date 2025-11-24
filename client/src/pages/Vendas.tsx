import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { Plus } from "lucide-react";
import { useLocation } from "wouter";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value / 100);
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("pt-BR");
}

export default function Vendas() {
  const { user, loading } = useAuth();
  const [, navigate] = useLocation();
  const { data: vendas, isLoading } = trpc.vendas.list.useQuery();

  if (loading || !user) {
    return <DashboardLayout><div>Carregando...</div></DashboardLayout>;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Vendas</h1>
            <p className="text-muted-foreground mt-2">
              Gerencie todas as vendas de timeshare
            </p>
          </div>
          <Button onClick={() => navigate("/vendas/nova")}>
            <Plus className="mr-2 h-4 w-4" />
            Nova Venda
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <div className="h-6 w-48 bg-muted animate-pulse rounded" />
                </CardHeader>
              </Card>
            ))}
          </div>
        ) : vendas && vendas.length > 0 ? (
          <div className="space-y-4">
            {vendas.map((venda) => (
              <Card
                key={venda.id}
                className="cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => navigate(`/vendas/${venda.id}`)}
              >
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-xl">{venda.codigo}</CardTitle>
                      {venda.clienteNome && (
                        <CardDescription className="mt-1">{venda.clienteNome}</CardDescription>
                      )}
                    </div>
                    <Badge
                      variant={
                        venda.status === "ativa"
                          ? "default"
                          : venda.status === "concluida"
                          ? "secondary"
                          : "destructive"
                      }
                    >
                      {venda.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Valor Total</p>
                      <p className="font-semibold">{formatCurrency(venda.valorTotal)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Comissão</p>
                      <p className="font-semibold">{formatCurrency(venda.valorComissaoTotal)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Parcelas</p>
                      <p className="font-semibold">{venda.parcelasEntrada}x</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Data da Venda</p>
                      <p className="font-semibold">{formatDate(venda.dataVenda)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <p className="text-muted-foreground mb-4">Nenhuma venda cadastrada ainda</p>
              <Button onClick={() => navigate("/vendas/nova")}>
                <Plus className="mr-2 h-4 w-4" />
                Cadastrar Primeira Venda
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
