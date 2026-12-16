import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import logo from "@/assets/logo-executive-service.png";
import { DriverReportPayload, validateDriverReport } from "@/lib/driverLink";

interface ServicoMotorista {
  data: string;
  hora: string;
  cliente: string;
  pax: number;
  passageiros: { nome: string; voo: string; telefone: string }[];
  os: string;
  sht: string;
  origem: string;
  destino: string;
  placa: string;
  veiculo: string;
  motorista: string;
  observacoes: string;
  hora_in: string;
  hora_fim: string;
  km_in: number;
  km_fim: number;
  encerrado: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const chamar = async (body: Record<string, unknown>): Promise<ServicoMotorista> => {
  const { data, error } = await supabase.functions.invoke("driver-service", { body });
  if (error) {
    let mensagem = "Não foi possível concluir. Verifique a internet e tente novamente.";
    if (error instanceof FunctionsHttpError) {
      const detalhe = await error.context.json().catch(() => null);
      if (detalhe?.error) mensagem = detalhe.error;
    }
    throw new Error(mensagem);
  }
  return data.servico as ServicoMotorista;
};

const formatDia = (data: string) => {
  const [y, m, d] = (data || "").split("-");
  return y && m && d ? `${d}/${m}/${y}` : "—";
};

const Linha = ({ rotulo, valor }: { rotulo: string; valor?: string | number }) =>
  valor !== undefined && valor !== "" ? (
    <div className="flex gap-2 text-sm">
      <dt className="w-24 shrink-0 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 flex-1 whitespace-pre-line break-words font-medium text-foreground">{valor}</dd>
    </div>
  ) : null;

const MotoristaServico = () => {
  const { token = "" } = useParams();
  const tokenValido = UUID.test(token);
  const queryClient = useQueryClient();
  const queryKey = ["motorista-servico", token];

  const { data: servico, isLoading, error } = useQuery({
    queryKey,
    queryFn: () => chamar({ action: "consultar", token }),
    enabled: tokenValido,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const [form, setForm] = useState({ horaIn: "", horaFim: "", kmIn: "", kmFim: "" });
  const [erroForm, setErroForm] = useState("");
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    if (!servico) return;
    setForm({
      horaIn: servico.hora_in,
      horaFim: servico.hora_fim,
      kmIn: servico.km_in ? String(servico.km_in).replace(".", ",") : "",
      kmFim: servico.km_fim ? String(servico.km_fim).replace(".", ",") : "",
    });
  }, [servico]);

  const salvar = useMutation({
    mutationFn: (payload: DriverReportPayload) => chamar({ action: "salvar", token, ...payload }),
    onSuccess: (atualizado) => {
      queryClient.setQueryData(queryKey, atualizado);
      setSalvo(true);
    },
    onError: (e: Error) => setErroForm(e.message),
  });

  const alterar = (campo: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [campo]: e.target.value }));
    setSalvo(false);
    setErroForm("");
  };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    setSalvo(false);
    const resultado = validateDriverReport(form);
    if (resultado.ok === false) {
      setErroForm(resultado.error);
      return;
    }
    setErroForm("");
    salvar.mutate(resultado.payload);
  };

  return (
    <div className="min-h-screen bg-muted px-3 py-5">
      <div className="mx-auto max-w-md space-y-4">
        <img src={logo} alt="Executive Service" className="mx-auto h-14 object-contain" />

        {!tokenValido || error ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground" role="alert">
              {!tokenValido ? "Link inválido ou serviço cancelado." : (error as Error).message}
            </CardContent>
          </Card>
        ) : isLoading || !servico ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando atendimento...
          </div>
        ) : (
          <>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Dados do atendimento</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-1.5">
                  <Linha rotulo="Data" valor={formatDia(servico.data)} />
                  <Linha rotulo="Hora" valor={servico.hora} />
                  <Linha rotulo="Motorista" valor={servico.motorista} />
                  <Linha rotulo="Cliente" valor={servico.cliente} />
                  <Linha rotulo="O.S." valor={servico.os} />
                  <Linha rotulo="SHT" valor={servico.sht} />
                  <Linha rotulo="Origem" valor={servico.origem} />
                  <Linha rotulo="Destino" valor={servico.destino} />
                  <Linha rotulo="Veículo" valor={[servico.veiculo, servico.placa].filter(Boolean).join(" — ")} />
                  <Linha rotulo="PAX" valor={servico.pax} />
                  <Linha
                    rotulo="Passageiros"
                    valor={servico.passageiros
                      .filter((p) => p.nome)
                      .map((p) => [p.nome, p.voo && `Voo ${p.voo}`, p.telefone && `Tel ${p.telefone}`].filter(Boolean).join(" — "))
                      .join("\n")}
                  />
                  <Linha rotulo="Observações" valor={servico.observacoes} />
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Hora e km do serviço</CardTitle>
              </CardHeader>
              <CardContent>
                {servico.encerrado ? (
                  <p className="text-sm text-muted-foreground">
                    Este serviço já foi encerrado e não aceita mais alterações.
                    {(servico.hora_in || servico.hora_fim) && ` Horário informado: ${servico.hora_in || "—"} às ${servico.hora_fim || "—"}.`}
                    {(servico.km_in > 0 || servico.km_fim > 0) && ` Km informado: ${servico.km_in} a ${servico.km_fim}.`}
                  </p>
                ) : (
                  <form onSubmit={enviar} className="space-y-4" noValidate>
                    <p className="text-xs text-muted-foreground">
                      Informe a hora e o km ao iniciar e salve. Ao finalizar, abra este link de novo e complete.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="horaIn">Hora inicial</Label>
                        <Input id="horaIn" type="time" value={form.horaIn} onChange={alterar("horaIn")} className="h-11 text-base" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="kmIn">Km inicial</Label>
                        <Input id="kmIn" inputMode="decimal" maxLength={10} placeholder="0" value={form.kmIn} onChange={alterar("kmIn")} className="h-11 text-base" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="horaFim">Hora final</Label>
                        <Input id="horaFim" type="time" value={form.horaFim} onChange={alterar("horaFim")} className="h-11 text-base" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="kmFim">Km final</Label>
                        <Input id="kmFim" inputMode="decimal" maxLength={10} placeholder="0" value={form.kmFim} onChange={alterar("kmFim")} className="h-11 text-base" />
                      </div>
                    </div>
                    {erroForm && (
                      <p role="alert" className="text-sm font-medium text-destructive">{erroForm}</p>
                    )}
                    {salvo && (
                      <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> Dados enviados. Obrigado!
                      </p>
                    )}
                    <Button type="submit" className="h-11 w-full text-base" disabled={salvar.isPending}>
                      {salvar.isPending ? "Enviando..." : "Salvar"}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
};

export default MotoristaServico;
