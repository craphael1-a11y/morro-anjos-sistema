import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value / 100);
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("pt-BR");
}

export default function Comissoes() {
  const { user, loading } = useAuth();
  const { data: parcelas, isLoading } = trpc.parcelas.listPendentes.useQuery();

  if (loading || !user) {
    return <DashboardLayout><div>Carregando...</div></DashboardLayout>;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Comissões</h1>
          <p className="text-muted-foreground mt-2">
            Acompanhe todas as parcelas de comissão pendentes
          </p>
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
        ) : parcelas && parcelas.length > 0 ? (
          <div className="space-y-4">
            {parcelas.map((parcela) => (
              <Card key={parcela.id}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">
                        Parcela {parcela.numeroParcela}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        Venda ID: {parcela.vendaId}
                      </CardDescription>
                    </div>
                    <Badge variant={parcela.status === "atrasada" ? "destructive" : "secondary"}>
                      {parcela.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Valor</p>
                      <p className="font-semibold">{formatCurrency(parcela.valorParcela)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Vencimento</p>
                      <p className="font-semibold">{formatDate(parcela.dataVencimento)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <p className="text-muted-foreground">Nenhuma parcela pendente</p>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
