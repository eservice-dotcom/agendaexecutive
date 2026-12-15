import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cadastrarTipoContratacao, listarTiposContratacao, tiposContratacaoQueryKey } from "@/lib/tiposContratacao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function CadastroTiposContratacao() {
  const [nome, setNome] = useState("");
  const { user } = useAuth();
  const client = useQueryClient();
  const queryKey = tiposContratacaoQueryKey(user?.id || null);
  const tipos = useQuery({ queryKey, queryFn: listarTiposContratacao, enabled: !!user });
  const cadastro = useMutation({
    mutationFn: cadastrarTipoContratacao,
    onSuccess: async () => {
      setNome("");
      toast.success("Tipo de contratação cadastrado!");
      await client.invalidateQueries({ queryKey });
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <section className="space-y-4" aria-labelledby="tipos-contratacao-title">
      <div>
        <h2 id="tipos-contratacao-title" className="text-lg font-semibold">Tipos de contratação — Cliente e fornecedor</h2>
        <p className="text-sm text-muted-foreground">Os tipos cadastrados ficam disponíveis nas duas listas de contratação dos serviços.</p>
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (user && !cadastro.isPending && nome.trim()) cadastro.mutate(nome);
      }}>
        <div className="w-full max-w-xs space-y-1">
          <Label htmlFor="novo-tipo-contratacao">Novo tipo de contratação</Label>
          <Input id="novo-tipo-contratacao" placeholder="Ex.: Diária 12h, Por km..." maxLength={120} value={nome} onChange={(event) => setNome(event.target.value)} disabled={cadastro.isPending} />
        </div>
        <Button type="submit" size="sm" className="gap-1" disabled={!user || cadastro.isPending || !nome.trim()}>
          <Plus className="h-4 w-4" /> {cadastro.isPending ? "Cadastrando..." : "Cadastrar tipo de contratação"}
        </Button>
      </form>
      {tipos.isError ? (
        <div className="text-sm text-destructive">Não foi possível carregar os tipos cadastrados. <Button variant="outline" size="sm" onClick={() => tipos.refetch()}>Tentar novamente</Button></div>
      ) : (
        <div className="rounded-md border border-border">
          <Table>
            <TableHeader><TableRow><TableHead>Tipo de contratação</TableHead></TableRow></TableHeader>
            <TableBody>
              <TableRow><TableCell>Transfer</TableCell></TableRow>
              <TableRow><TableCell>Diária</TableCell></TableRow>
              {tipos.isLoading && user ? <TableRow><TableCell>Carregando tipos cadastrados...</TableCell></TableRow> : (tipos.data || []).map((tipo) => <TableRow key={tipo}><TableCell>{tipo}</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}