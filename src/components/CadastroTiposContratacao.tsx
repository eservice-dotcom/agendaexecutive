import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cadastrarTipoContratacao, editarTipoContratacao, excluirTipoContratacao, listarTiposContratacao, tiposContratacaoQueryKey } from "@/lib/tiposContratacao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function CadastroTiposContratacao() {
  const [nome, setNome] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [novoNome, setNovoNome] = useState("");
  const [excluindo, setExcluindo] = useState<string | null>(null);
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
  const edicao = useMutation({
    mutationFn: ({ original, nome }: { original: string; nome: string }) => editarTipoContratacao(original, nome),
    onSuccess: async () => { setEditando(null); toast.success("Tipo de contratação atualizado!"); await client.invalidateQueries({ queryKey }); },
    onError: (error) => toast.error(error.message),
  });
  const exclusao = useMutation({
    mutationFn: excluirTipoContratacao,
    onSuccess: async () => { setExcluindo(null); toast.success("Tipo de contratação excluído!"); await client.invalidateQueries({ queryKey }); },
    onError: (error) => toast.error(error.message),
  });
  const ocupado = cadastro.isPending || edicao.isPending || exclusao.isPending;

  return (
    <section className="space-y-4" aria-labelledby="tipos-contratacao-title">
      <div>
        <h2 id="tipos-contratacao-title" className="text-lg font-semibold">Tipos de contratação — Cliente e fornecedor</h2>
        <p className="text-sm text-muted-foreground">Os tipos cadastrados ficam disponíveis nas duas listas de contratação dos serviços.</p>
        <p className="text-sm text-muted-foreground">Editar ou excluir um tipo não altera as contratações dos serviços já salvos. Transfer e Diária são opções padrão.</p>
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
            <TableHeader><TableRow><TableHead>Tipo de contratação</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              <TableRow><TableCell>Transfer</TableCell><TableCell className="text-muted-foreground">Padrão</TableCell></TableRow>
              <TableRow><TableCell>Diária</TableCell><TableCell className="text-muted-foreground">Padrão</TableCell></TableRow>
              {tipos.isLoading && user ? <TableRow><TableCell colSpan={2}>Carregando tipos cadastrados...</TableCell></TableRow> : (tipos.data || []).map((tipo) => <TableRow key={tipo}>
                <TableCell>{editando === tipo ? <Input aria-label={`Novo nome de ${tipo}`} value={novoNome} maxLength={120} disabled={ocupado} onChange={(event) => setNovoNome(event.target.value)} /> : tipo}</TableCell>
                <TableCell>
                  {editando === tipo ? <div className="flex gap-2"><Button size="sm" disabled={ocupado || !novoNome.trim()} onClick={() => edicao.mutate({ original: tipo, nome: novoNome })}>Salvar alteração</Button><Button size="sm" variant="outline" disabled={ocupado} onClick={() => setEditando(null)}>Cancelar edição</Button></div>
                  : excluindo === tipo ? <div className="space-y-2"><p>Excluir este tipo da lista? Os serviços salvos serão preservados.</p><div className="flex gap-2"><Button size="sm" variant="destructive" disabled={ocupado} onClick={() => exclusao.mutate(tipo)}>Confirmar exclusão</Button><Button size="sm" variant="outline" disabled={ocupado} onClick={() => setExcluindo(null)}>Cancelar exclusão</Button></div></div>
                  : <div className="flex gap-2"><Button size="sm" variant="outline" aria-label={`Editar tipo ${tipo}`} disabled={ocupado || !user} onClick={() => { setEditando(tipo); setNovoNome(tipo); setExcluindo(null); }}><Pencil className="h-4 w-4" /> Editar</Button><Button size="sm" variant="outline" aria-label={`Excluir tipo ${tipo}`} disabled={ocupado || !user} onClick={() => { setExcluindo(tipo); setEditando(null); }}><Trash2 className="h-4 w-4" /> Excluir</Button></div>}
                </TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}