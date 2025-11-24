import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

export default function Relatorios() {
  const { user, loading } = useAuth();

  if (loading || !user) {
    return <DashboardLayout><div>Carregando...</div></DashboardLayout>;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Relatórios</h1>
          <p className="text-muted-foreground mt-2">
            Análises e relatórios gerenciais do sistema
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Funcionalidade em Desenvolvimento</CardTitle>
            <CardDescription>
              Os relatórios avançados estarão disponíveis em breve
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Esta seção incluirá relatórios detalhados de fluxo de caixa, análises temporais,
              exportação de dados e gráficos interativos.
            </p>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
