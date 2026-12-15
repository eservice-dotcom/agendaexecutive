import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cadastrarTipoContratacao, listarTiposContratacao, tiposContratacaoQueryKey } from "@/lib/tiposContratacao";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

interface ContratacaoSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export default function ContratacaoSelect({ label, value, onChange }: ContratacaoSelectProps) {
  const [manual, setManual] = useState(false);
  const { user } = useAuth();
  const queryKey = tiposContratacaoQueryKey(user?.id || null);
  const queryClient = useQueryClient();
  const tipos = useQuery({ queryKey, queryFn: listarTiposContratacao, enabled: !!user });
  const nomes = tipos.data || [];
  const custom = manual || (!!value && value !== "transfer" && value !== "diaria" && !nomes.includes(value));
  const cadastro = useMutation({
    mutationFn: cadastrarTipoContratacao,
    onSuccess: async (nome) => {
      queryClient.setQueryData<string[]>(queryKey, (current = []) => [...new Set([...current, nome])].sort((a, b) => a.localeCompare(b, "pt-BR")));
      onChange(nome);
      setManual(false);
      toast.success("Tipo de contratação cadastrado!");
      await queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <div className="space-y-1">
      <Select disabled={cadastro.isPending} value={custom ? "_custom" : nomes.includes(value) ? `catalog:${value}` : value || "_empty"} onValueChange={(next) => {
        setManual(next === "_custom");
        onChange(next.startsWith("catalog:") ? next.slice(8) : next === "_custom" || next === "_empty" ? "" : next);
      }}>
        <SelectTrigger aria-label={label}><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="_empty">-- Nenhuma --</SelectItem>
          <SelectItem value="transfer">Transfer</SelectItem>
          <SelectItem value="diaria">Diária</SelectItem>
          {nomes.map((nome) => <SelectItem key={nome} value={`catalog:${nome}`}>{nome}</SelectItem>)}
          <SelectItem value="_custom">Outro tipo...</SelectItem>
        </SelectContent>
      </Select>
      {custom && (
        <div className="space-y-1">
        <Input disabled={cadastro.isPending} maxLength={120} aria-label={`Outro tipo de contratação — ${label}`} placeholder="Digite o tipo de contratação" value={value} onChange={(event) => {
          setManual(true);
          onChange(event.target.value);
        }} />
        <Button type="button" size="sm" disabled={!user || cadastro.isPending || !value.trim()} aria-label={`Cadastrar tipo — ${label}`} onClick={() => cadastro.mutate(value)}>
          {cadastro.isPending ? "Cadastrando..." : "Cadastrar tipo"}
        </Button>
        </div>
      )}
      {tipos.isError && <div className="text-xs text-destructive">Não foi possível carregar os tipos cadastrados. <button type="button" className="underline" onClick={() => tipos.refetch()}>Tentar novamente</button></div>}
    </div>
  );
}