import { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getClientes, getVeiculos, getMotoristas, getFornecedores, saveAgendaItem, getTiposServico, saveMotorista, saveFornecedor, saveVeiculo, saveCliente } from "@/data/cadastroStorage";
import { Passageiro, OutraDespesa } from "@/data/agendaData";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Plus, Trash2, UserPlus, ChevronDown } from "lucide-react";
import PassageirosInput from "./PassageirosInput";
import { TooltipProvider } from "@/components/ui/tooltip";

interface NovoServicoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  initialData?: import("@/data/agendaData").AgendaItem | null;
}

const computeHoraExtra = (horaIn?: string, horaFim?: string): string => {
  if (!horaIn || !horaFim) return "";
  const toMin = (t: string) => { const [h, m] = (t || "").split(":").map(Number); return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m); };
  let total = toMin(horaFim) - toMin(horaIn);
  if (total < 0) total += 24 * 60;
  const extra = total > 600 ? total - 600 : 0;
  if (extra <= 0) return "";
  return `${String(Math.floor(extra / 60)).padStart(2, "0")}:${String(extra % 60).padStart(2, "0")}`;
};

const NovoServicoDialog = ({ open, onOpenChange, onSaved, initialData }: NovoServicoDialogProps) => {
  const [clientes, setClientes] = useState<any[]>([]);
  const [veiculos, setVeiculos] = useState<any[]>([]);
  const [motoristas, setMotoristas] = useState<any[]>([]);
  const [fornecedores, setFornecedores] = useState<any[]>([]);
  const [tiposServico, setTiposServico] = useState<string[]>([]);

  const [form, setForm] = useState({
    data: "",
    hora: "",
    clienteId: "",
    pax: "",
    sht: "",
    cot: "",
    tipo: "",
    origem: "",
    destino: "",
    veiculoId: "",
    motoristaId: "",
    valor: "",
    fornecedorId: "",
    custo: "",
    observacoes: "",
    receptivo: "",
    kmIn: "",
    kmFim: "",
    kmExtra: "",
    valorKmExtra: "",
    horaIn: "",
    horaFim: "",
    estacionamento: "",
    horaExtra: "",
    valorHoraExtra: "",
    valorKmExtraFornecedor: "",
    valorHoraExtraFornecedor: "",
    estacionamentoFornecedor: "",
    kmInFornecedor: "",
    kmFimFornecedor: "",
    kmExtraFornecedor: "",
    horaInFornecedor: "",
    horaFimFornecedor: "",
    horaExtraFornecedor: "",
    formaContratacao: "",
    formaContratacaoFornecedor: "",
    placaReceptivoUrl: "",
    placaReceptivoUrls: [] as string[],
    comprovanteEstacionamentoUrls: [] as string[],
  });
  
  const [uploadingPlaca, setUploadingPlaca] = useState(false);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [outrosDespesas, setOutrosDespesas] = useState<OutraDespesa[]>([]);
  const isRentACar = /rent\s*a\s*car/i.test(form.tipo || "");
  const [motoristaDiariaMsg, setMotoristaDiariaMsg] = useState("");
  const [fechamentosOpen, setFechamentosOpen] = useState(false);

  // Check if selected motorista already has "diaria" on the same date
  useEffect(() => {
    const checkMotoristaDiaria = async () => {
      const motoristaObj = motoristas.find((m: any) => m.id === form.motoristaId);
      if (!motoristaObj || !form.data) {
        setMotoristaDiariaMsg("");
        return;
      }
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase
        .from("agenda_items")
        .select("id, forma_contratacao")
        .eq("data", form.data)
        .eq("motorista", motoristaObj.nome)
        .eq("forma_contratacao", "diaria")
        .limit(1);
      if (data && data.length > 0) {
        setMotoristaDiariaMsg(`Motorista ${motoristaObj.nome} já está em Diária nesta data`);
        update("formaContratacao", "diaria");
      } else {
        setMotoristaDiariaMsg("");
      }
    };
    checkMotoristaDiaria();
  }, [form.motoristaId, form.data, motoristas]);

  // Quick-add veiculo
  const [showNewVeiculo, setShowNewVeiculo] = useState(false);
  const [newVeiculo, setNewVeiculo] = useState({ placa: "", modelo: "", tipo: "", ano: "", capacidade: "" });

  // Quick-add motorista
  const [showNewMotorista, setShowNewMotorista] = useState(false);
  const [newMotorista, setNewMotorista] = useState({ nome: "", cnh: "", telefone: "", email: "", categoria: "", tipos: [] as string[] });

  // Quick-add fornecedor
  const [showNewFornecedor, setShowNewFornecedor] = useState(false);
  const [newFornecedor, setNewFornecedor] = useState({ razaoSocial: "", cnpj: "", contato: "", telefone: "", email: "", pix: "", tipos: [] as string[] });

  // Quick-add cliente
  const [showNewCliente, setShowNewCliente] = useState(false);
  const [newCliente, setNewCliente] = useState({ nome: "", cnpjCpf: "", telefone: "", email: "", endereco: "", cep: "", cidade: "", uf: "" });

  const handleSaveNewVeiculo = async () => {
    if (!newVeiculo.placa || !newVeiculo.modelo) { toast.error("Placa e modelo são obrigatórios"); return; }
    try {
      await saveVeiculo({ ...newVeiculo, ano: parseInt(newVeiculo.ano) || new Date().getFullYear(), capacidade: parseInt(newVeiculo.capacidade) || 0 });
      const updated = await getVeiculos();
      setVeiculos(updated);
      const created = updated.find((v) => v.placa === newVeiculo.placa);
      if (created) update("veiculoId", created.id);
      setNewVeiculo({ placa: "", modelo: "", tipo: "", ano: "", capacidade: "" });
      setShowNewVeiculo(false);
      toast.success("Veículo cadastrado!");
    } catch { toast.error("Erro ao cadastrar veículo"); }
  };

  const handleSaveNewMotorista = async () => {
    if (!newMotorista.nome) { toast.error("Nome do motorista é obrigatório"); return; }
    try {
      await saveMotorista(newMotorista);
      const updated = await getMotoristas();
      setMotoristas(updated);
      const created = updated.find((m) => m.nome === newMotorista.nome);
      if (created) update("motoristaId", created.id);
      setNewMotorista({ nome: "", cnh: "", telefone: "", email: "", categoria: "", tipos: [] as string[] });
      setShowNewMotorista(false);
      toast.success("Motorista cadastrado!");
    } catch { toast.error("Erro ao cadastrar motorista"); }
  };

  const handleSaveNewFornecedor = async () => {
    if (!newFornecedor.razaoSocial) { toast.error("Razão social é obrigatória"); return; }
    try {
      await saveFornecedor(newFornecedor);
      const updated = await getFornecedores();
      setFornecedores(updated);
      const created = updated.find((f) => f.razaoSocial === newFornecedor.razaoSocial);
      if (created) update("fornecedorId", created.id);
      setNewFornecedor({ razaoSocial: "", cnpj: "", contato: "", telefone: "", email: "", pix: "", tipos: [] as string[] });
      setShowNewFornecedor(false);
      toast.success("Fornecedor cadastrado!");
    } catch { toast.error("Erro ao cadastrar fornecedor"); }
  };

  const handleSaveNewCliente = async () => {
    if (!newCliente.nome) { toast.error("Nome do cliente é obrigatório"); return; }
    try {
      await saveCliente(newCliente);
      const updated = await getClientes();
      setClientes(updated);
      const created = updated.find((c) => c.nome === newCliente.nome);
      if (created) update("clienteId", created.id);
      setNewCliente({ nome: "", cnpjCpf: "", telefone: "", email: "", endereco: "", cep: "", cidade: "", uf: "" });
      setShowNewCliente(false);
      toast.success("Cliente cadastrado!");
    } catch { toast.error("Erro ao cadastrar cliente"); }
  };

  useEffect(() => {
    if (open) {
      (async () => {
        const [c, v, m, f, t] = await Promise.all([
          getClientes(),
          getVeiculos(),
          getMotoristas(),
          getFornecedores(),
          getTiposServico(),
        ]);
        setClientes(c);
        setVeiculos(v);
        setMotoristas(m);
        setFornecedores(f);
        setTiposServico(t);

        // Pre-fill form if initialData is provided (clone)
        if (initialData) {
          const clienteMatch = c.find((cl: any) => cl.nome === initialData.cliente);
          const veiculoMatch = v.find((ve: any) => ve.placa === initialData.placa);
          const motoristaMatch = m.find((mo: any) => mo.nome === initialData.motorista);
          const fornecedorMatch = f.find((fo: any) => fo.razaoSocial === initialData.fornecedor);

          setForm({
            data: initialData.data,
            hora: initialData.hora,
            clienteId: clienteMatch?.id || "",
            pax: String(initialData.pax || ""),
            sht: (initialData as any).sht || "",
            cot: initialData.cot,
            tipo: initialData.tipo,
            origem: initialData.origem,
            destino: initialData.destino,
            veiculoId: veiculoMatch?.id || "",
            motoristaId: motoristaMatch?.id || "",
            valor: String(initialData.valor || ""),
            fornecedorId: fornecedorMatch?.id || "",
            custo: (() => {
              const total = Number(initialData.custo) || 0;
              const kmEf = Number((initialData as any).kmExtraFornecedor) || Number(initialData.kmExtra) || 0;
              const kmTot = kmEf * (Number((initialData as any).valorKmExtraFornecedor) || 0);
              const heStr = (initialData as any).horaExtraFornecedor || initialData.horaExtra || "";
              const [hh, mm] = heStr.split(":").map((v: string) => parseInt(v) || 0);
              const horas = (hh || 0) + ((mm || 0) / 60);
              const horaTot = horas * (Number((initialData as any).valorHoraExtraFornecedor) || 0);
              const estac = Number((initialData as any).estacionamentoFornecedor) || 0;
              const base = total - kmTot - horaTot - estac;
              return base > 0 ? String(base) : String(total || "");
            })(),
            observacoes: initialData.observacoes || "",
            receptivo: initialData.receptivo || "",
            kmIn: String(initialData.kmIn || ""),
            kmFim: String(initialData.kmFim || ""),
            kmExtra: String(initialData.kmExtra || ""),
            valorKmExtra: String((initialData as any).valorKmExtra || ""),
            horaIn: initialData.horaIn || "",
            horaFim: initialData.horaFim || "",
            estacionamento: String(initialData.estacionamento || ""),
            horaExtra: initialData.horaExtra || "",
            valorHoraExtra: String((initialData as any).valorHoraExtra || ""),
            valorKmExtraFornecedor: String((initialData as any).valorKmExtraFornecedor || ""),
            valorHoraExtraFornecedor: String((initialData as any).valorHoraExtraFornecedor || ""),
            estacionamentoFornecedor: String((initialData as any).estacionamentoFornecedor || ""),
            kmInFornecedor: String((initialData as any).kmInFornecedor || ""),
            kmFimFornecedor: String((initialData as any).kmFimFornecedor || ""),
            kmExtraFornecedor: String((initialData as any).kmExtraFornecedor || ""),
            horaInFornecedor: (initialData as any).horaInFornecedor || "",
            horaFimFornecedor: (initialData as any).horaFimFornecedor || "",
            horaExtraFornecedor: (initialData as any).horaExtraFornecedor || "",
            formaContratacao: initialData.formaContratacao || "",
            formaContratacaoFornecedor: initialData.formaContratacaoFornecedor || "",
            placaReceptivoUrl: (initialData as any).placaReceptivoUrl || "",
            placaReceptivoUrls: ((initialData as any).placaReceptivoUrls || []) as string[],
            comprovanteEstacionamentoUrls: ((initialData as any).comprovanteEstacionamentoUrls || []) as string[],
          });
          setPassageiros(initialData.passageiros || []);
          setOutrosDespesas(initialData.outrosDespesas || []);
        }
      })();
    }
  }, [open, initialData]);

  // Auto-recalcula Hora Extra quando Hora Início/Fim mudam (mantém editável manualmente)
  useEffect(() => {
    const computed = computeHoraExtra(form.horaIn, form.horaFim);
    setForm((f) => (f.horaExtra === computed ? f : { ...f, horaExtra: computed }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.horaIn, form.horaFim]);

  const update = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const handleUploadPlaca = async (files: File[]) => {
    if (files.length === 0) return;
    setUploadingPlaca(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user) {
        console.error("[NovoUploadPlaca] auth error:", userError);
        throw new Error("Sessão expirada. Faça login novamente para anexar arquivos.");
      }
      const novos: string[] = [];
      for (const file of files) {
        const ext = (file.name.split(".").pop() || "bin").toLowerCase();
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("placas-receptivo")
          .upload(path, file, { upsert: false, contentType: file.type || undefined });
        if (upErr) { console.error("[NovoUploadPlaca] storage error:", upErr); throw upErr; }
        const { data } = supabase.storage.from("placas-receptivo").getPublicUrl(path);
        novos.push(data.publicUrl);
      }
      setForm((f) => {
        const lista = [...new Set([...(f.placaReceptivoUrl ? [f.placaReceptivoUrl] : []), ...(f.placaReceptivoUrls || []), ...novos].filter(Boolean))];
        return { ...f, placaReceptivoUrl: lista[0] || "", placaReceptivoUrls: lista };
      });
      toast.success(novos.length > 1 ? `${novos.length} arquivos prontos — clique em Salvar` : "Arquivo pronto — clique em Salvar");
    } catch (e: any) {
      console.error("[NovoUploadPlaca] falha:", e);
      toast.error("Erro ao enviar arquivo: " + (e?.message || JSON.stringify(e)), { duration: 8000 });
    } finally {
      setUploadingPlaca(false);
    }
  };

  const handleUploadEstacionamento = async (files: File[]) => {
    if (files.length === 0) return;
    setUploadingPlaca(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const novos: string[] = [];
      for (const file of files) {
        const ext = file.name.split(".").pop() || "bin";
        const path = `estac-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("placas-receptivo").upload(path, file, { upsert: false });
        if (upErr) throw upErr;
        const { data } = supabase.storage.from("placas-receptivo").getPublicUrl(path);
        novos.push(data.publicUrl);
      }
      setForm((f) => ({ ...f, comprovanteEstacionamentoUrls: [...(f.comprovanteEstacionamentoUrls || []), ...novos] }));
      toast.success(novos.length > 1 ? `${novos.length} arquivos enviados!` : "Comprovante enviado!");
    } catch (e: any) {
      toast.error("Erro ao enviar arquivo: " + (e?.message || ""));
    } finally {
      setUploadingPlaca(false);
    }
  };


  const handleSave = async () => {
    if (uploadingPlaca) {
      toast.warning("Aguarde o arquivo terminar de anexar antes de salvar.");
      return;
    }
    if (!form.data || !form.hora || !form.clienteId || !form.tipo || !form.origem || !form.destino) {
      toast.error("Preencha os campos obrigatórios: Data, Hora, Cliente, Tipo, Origem e Destino.");
      return;
    }

    const cliente = clientes.find((c) => c.id === form.clienteId);
    const veiculo = veiculos.find((v) => v.id === form.veiculoId);
    const motorista = isRentACar ? undefined : motoristas.find((m) => m.id === form.motoristaId);
    const fornecedor = fornecedores.find((f) => f.id === form.fornecedorId);

    const kmDiff = (parseFloat(form.kmFim) || 0) - (parseFloat(form.kmIn) || 0);
    if (kmDiff > 100) {
      toast.warning(`Atenção: foram rodados ${kmDiff.toFixed(0)} km (acima de 100 km).`);
    }
    if (form.horaIn && form.horaFim) {
      const [h1, m1] = form.horaIn.split(":").map(Number);
      const [h2, m2] = form.horaFim.split(":").map(Number);
      let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
      if (mins < 0) mins += 24 * 60;
      const horas = mins / 60;
      if (horas > 10) {
        toast.warning(`Atenção: jornada de ${horas.toFixed(1)}h (acima de 10h trabalhadas).`);
      }
    }

    try {
      await saveAgendaItem({
        data: form.data,
        hora: form.hora,
        cliente: cliente?.nome || "",
        pax: passageiros.length,
        passageiros: passageiros,
        cot: form.cot,
        sht: form.sht,
        tipo: form.tipo,
        origem: form.origem,
        destino: form.destino,
        placa: veiculo?.placa || "",
        veiculo: veiculo ? `${veiculo.modelo}` : "",
        motorista: isRentACar ? "Rent a Car" : (motorista?.nome || ""),
        telefone: isRentACar ? "Rent a Car" : (motorista?.telefone || ""),
        valor: parseFloat(form.valor) || 0,
        fornecedor: fornecedor?.razaoSocial || "",
        custo: (() => {
          if (fornecedor?.razaoSocial.toLowerCase().includes("executive")) return 0;
          const base = parseFloat(form.custo) || 0;
          const kmTot = (parseFloat(form.kmExtraFornecedor) || 0) * (parseFloat(form.valorKmExtraFornecedor) || 0);
          const [hh, mm] = (form.horaExtraFornecedor || "").split(":").map((v: string) => parseInt(v) || 0);
          const horas = (hh || 0) + ((mm || 0) / 60);
          const horaTot = horas * (parseFloat(form.valorHoraExtraFornecedor) || 0);
          const estac = parseFloat(form.estacionamentoFornecedor) || 0;
          return base + kmTot + horaTot + estac;
        })(),
        observacoes: form.observacoes,
        receptivo: form.receptivo,
        statusFaturamento: "",
        kmIn: parseFloat(form.kmIn) || 0,
        kmFim: parseFloat(form.kmFim) || 0,
        kmExtra: parseFloat(form.kmExtra) || 0,
        valorKmExtra: parseFloat(form.valorKmExtra) || 0,
        horaIn: form.horaIn || "",
        horaFim: form.horaFim || "",
        estacionamento: parseFloat(form.estacionamento) || 0,
        horaExtra: form.horaExtra || "",
        valorHoraExtra: parseFloat(form.valorHoraExtra) || 0,
        valorKmExtraFornecedor: parseFloat(form.valorKmExtraFornecedor) || 0,
        valorHoraExtraFornecedor: parseFloat(form.valorHoraExtraFornecedor) || 0,
        estacionamentoFornecedor: parseFloat(form.estacionamentoFornecedor) || 0,
        kmInFornecedor: parseFloat(form.kmInFornecedor) || 0,
        kmFimFornecedor: parseFloat(form.kmFimFornecedor) || 0,
        kmExtraFornecedor: parseFloat(form.kmExtraFornecedor) || 0,
        horaInFornecedor: form.horaInFornecedor || "",
        horaFimFornecedor: form.horaFimFornecedor || "",
        horaExtraFornecedor: form.horaExtraFornecedor || "",
        outrosDespesas: outrosDespesas,
        formaContratacao: form.formaContratacao || "",
        formaContratacaoFornecedor: form.formaContratacaoFornecedor || "",
        placaReceptivoUrl: form.placaReceptivoUrl || "",
        placaReceptivoUrls: form.placaReceptivoUrls || [],
        comprovanteEstacionamentoUrls: form.comprovanteEstacionamentoUrls || [],
      });

      toast.success("Serviço adicionado com sucesso!");
      setForm({
        data: "", hora: "", clienteId: "", pax: "", sht: "", cot: "", tipo: "",
        origem: "", destino: "", veiculoId: "", motoristaId: "", valor: "",
        fornecedorId: "", custo: "", observacoes: "", receptivo: "",
        kmIn: "", kmFim: "", kmExtra: "", valorKmExtra: "", horaIn: "", horaFim: "",
        estacionamento: "", horaExtra: "", valorHoraExtra: "",
        valorKmExtraFornecedor: "", valorHoraExtraFornecedor: "", estacionamentoFornecedor: "",
        kmInFornecedor: "", kmFimFornecedor: "", kmExtraFornecedor: "",
        horaInFornecedor: "", horaFimFornecedor: "", horaExtraFornecedor: "",
        formaContratacao: "", formaContratacaoFornecedor: "", placaReceptivoUrl: "", placaReceptivoUrls: [], comprovanteEstacionamentoUrls: [],
      });
      setPassageiros([]);
      setOutrosDespesas([]);
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error("Erro ao salvar serviço");
    }
  };

  return (
    <TooltipProvider>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              Novo Serviço
            </DialogTitle>
          </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
            <div className="space-y-1">
              <Label>Data *</Label>
              <Input type="date" value={form.data} onChange={(e) => update("data", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Hora *</Label>
              <Input type="time" value={form.hora} onChange={(e) => update("hora", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>SHT</Label>
              <Input value={form.sht} onChange={(e) => update("sht", e.target.value)} placeholder="SHT-000" />
            </div>
            <div className="space-y-1">
              <Label>O.S.</Label>
              <Input value={form.cot} onChange={(e) => update("cot", e.target.value)} placeholder="O.S.-000" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Cliente *</Label>
              <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 text-xs px-2" onClick={() => setShowNewCliente(!showNewCliente)}>
                <UserPlus className="h-3 w-3" /> Novo
              </Button>
            </div>
            {showNewCliente ? (
              <div className="space-y-2 rounded-md border border-border p-2 bg-muted/30">
                <Input value={newCliente.nome} onChange={(e) => setNewCliente({ ...newCliente, nome: e.target.value })} placeholder="Nome *" />
                <Input value={newCliente.cnpjCpf} onChange={(e) => setNewCliente({ ...newCliente, cnpjCpf: e.target.value })} placeholder="CNPJ/CPF" />
                <Input value={newCliente.telefone} onChange={(e) => setNewCliente({ ...newCliente, telefone: e.target.value })} placeholder="Telefone" />
                <Input value={newCliente.email} onChange={(e) => setNewCliente({ ...newCliente, email: e.target.value })} placeholder="Email" />
                <Input value={newCliente.endereco} onChange={(e) => setNewCliente({ ...newCliente, endereco: e.target.value })} placeholder="Endereço" />
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="h-7 text-xs" onClick={handleSaveNewCliente}>Salvar</Button>
                  <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setShowNewCliente(false)}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <Select value={form.clienteId} onValueChange={(v) => update("clienteId", v)}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {clientes.length === 0 && <SelectItem value="_none" disabled>Nenhum cadastrado</SelectItem>}
                  {clientes.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-1 sm:col-span-2">
            <PassageirosInput passageiros={passageiros} onChange={setPassageiros} />
          </div>

          <div className="space-y-1">
            <Label>Tipo *</Label>
            <Select value={form.tipo} onValueChange={(v) => update("tipo", v)}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {tiposServico.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <Label>Origem *</Label>
            <Input value={form.origem} onChange={(e) => update("origem", e.target.value)} placeholder="Local de origem" />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <Label>Destino *</Label>
            <Input value={form.destino} onChange={(e) => update("destino", e.target.value)} placeholder="Local de destino" />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Veículo</Label>
              <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 text-xs px-2" onClick={() => setShowNewVeiculo(!showNewVeiculo)}>
                <UserPlus className="h-3 w-3" /> Novo
              </Button>
            </div>
            {showNewVeiculo ? (
              <div className="space-y-2 rounded-md border border-border p-2 bg-muted/30">
                <Input value={newVeiculo.placa} onChange={(e) => setNewVeiculo({ ...newVeiculo, placa: e.target.value })} placeholder="Placa *" />
                <Input value={newVeiculo.modelo} onChange={(e) => setNewVeiculo({ ...newVeiculo, modelo: e.target.value })} placeholder="Modelo *" />
                <Input value={newVeiculo.tipo} onChange={(e) => setNewVeiculo({ ...newVeiculo, tipo: e.target.value })} placeholder="Tipo (ex: Sedan)" />
                <Input type="number" value={newVeiculo.ano} onChange={(e) => setNewVeiculo({ ...newVeiculo, ano: e.target.value })} placeholder="Ano" />
                <Input type="number" value={newVeiculo.capacidade} onChange={(e) => setNewVeiculo({ ...newVeiculo, capacidade: e.target.value })} placeholder="Capacidade" />
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="h-7 text-xs" onClick={handleSaveNewVeiculo}>Salvar</Button>
                  <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setShowNewVeiculo(false)}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <Select value={form.veiculoId} onValueChange={(v) => update("veiculoId", v)}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {veiculos.length === 0 && <SelectItem value="_none" disabled>Nenhum cadastrado</SelectItem>}
                  {veiculos.map((v) => <SelectItem key={v.id} value={v.id}>{v.placa} - {v.modelo}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          {!isRentACar && (<div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Motorista</Label>
              <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 text-xs px-2" onClick={() => setShowNewMotorista(!showNewMotorista)}>
                <UserPlus className="h-3 w-3" /> Novo
              </Button>
            </div>
            {showNewMotorista ? (
              <div className="space-y-2 rounded-md border border-border p-2 bg-muted/30">
                <Input value={newMotorista.nome} onChange={(e) => setNewMotorista({ ...newMotorista, nome: e.target.value })} placeholder="Nome *" />
                <Input value={newMotorista.telefone} onChange={(e) => setNewMotorista({ ...newMotorista, telefone: e.target.value })} placeholder="Telefone" />
                <Input value={newMotorista.cnh} onChange={(e) => setNewMotorista({ ...newMotorista, cnh: e.target.value })} placeholder="CNH" />
                <Input value={newMotorista.categoria} onChange={(e) => setNewMotorista({ ...newMotorista, categoria: e.target.value })} placeholder="Categoria" />
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="h-7 text-xs" onClick={handleSaveNewMotorista}>Salvar</Button>
                  <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setShowNewMotorista(false)}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <>
                <Select value={form.motoristaId || "_empty"} onValueChange={(v) => update("motoristaId", v === "_empty" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_empty">-- Sem motorista --</SelectItem>
                    {motoristas.map((m) => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
                {form.motoristaId && form.motoristaId !== "_empty" && (
                  <p className="text-xs text-muted-foreground">
                    {motoristas.find((m) => m.id === form.motoristaId)?.telefone || ""}
                  </p>
                )}
              </>
            )}
          </div>)}

          <div className="space-y-1">
            <Label>Valor (R$)</Label>
            <Input type="number" min={0} step="0.01" value={form.valor} onChange={(e) => update("valor", e.target.value)} placeholder="0,00" />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Fornecedor</Label>
              <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 text-xs px-2" onClick={() => setShowNewFornecedor(!showNewFornecedor)}>
                <UserPlus className="h-3 w-3" /> Novo
              </Button>
            </div>
            {showNewFornecedor ? (
              <div className="space-y-2 rounded-md border border-border p-2 bg-muted/30">
                <Input value={newFornecedor.razaoSocial} onChange={(e) => setNewFornecedor({ ...newFornecedor, razaoSocial: e.target.value })} placeholder="Razão Social *" />
                <Input value={newFornecedor.cnpj} onChange={(e) => setNewFornecedor({ ...newFornecedor, cnpj: e.target.value })} placeholder="CNPJ" />
                <Input value={newFornecedor.contato} onChange={(e) => setNewFornecedor({ ...newFornecedor, contato: e.target.value })} placeholder="Contato" />
                <Input value={newFornecedor.telefone} onChange={(e) => setNewFornecedor({ ...newFornecedor, telefone: e.target.value })} placeholder="Telefone" />
                <Input value={newFornecedor.pix} onChange={(e) => setNewFornecedor({ ...newFornecedor, pix: e.target.value })} placeholder="PIX" />
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="h-7 text-xs" onClick={handleSaveNewFornecedor}>Salvar</Button>
                  <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setShowNewFornecedor(false)}>Cancelar</Button>
                </div>
              </div>
            ) : (
              <Select value={form.fornecedorId} onValueChange={(v) => update("fornecedorId", v)}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {fornecedores.length === 0 && <SelectItem value="_none" disabled>Nenhum cadastrado</SelectItem>}
                  {fornecedores.map((f) => <SelectItem key={f.id} value={f.id}>{f.razaoSocial}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
           </div>

          <div className="space-y-1">
            <Label>Contratação pelo cliente</Label>
            {motoristaDiariaMsg ? (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
                {motoristaDiariaMsg}
              </div>
            ) : (
              <Select value={form.formaContratacao || "_empty"} onValueChange={(v) => update("formaContratacao", v === "_empty" ? "" : v)}>
                <SelectTrigger aria-label="Contratação pelo cliente"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_empty">-- Nenhuma --</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                  <SelectItem value="diaria">Diária</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-1">
            <Label>Contratação para o fornecedor</Label>
            <Select value={form.formaContratacaoFornecedor || "_empty"} onValueChange={(v) => update("formaContratacaoFornecedor", v === "_empty" ? "" : v)}>
              <SelectTrigger aria-label="Contratação para o fornecedor"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_empty">-- Nenhuma --</SelectItem>
                <SelectItem value="transfer">Transfer</SelectItem>
                <SelectItem value="diaria">Diária</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>Custo (R$)</Label>
            <Input type="number" min={0} step="0.01" value={form.custo} onChange={(e) => update("custo", e.target.value)} placeholder="0,00" />
          </div>

          <div className="space-y-1">
            <Label>Receptivo</Label>
            <Input value={form.receptivo} onChange={(e) => update("receptivo", e.target.value)} placeholder="Nome do receptivo" />
          </div>

          <div className="space-y-1">
            <Label>Arquivos da Placa de Receptivo</Label>
            <Input
              type="file"
              multiple
              accept="image/*,image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,.jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,.pptx"
              disabled={uploadingPlaca}
              onChange={(e) => {
                const files = Array.from(e.currentTarget.files || []);
                e.currentTarget.value = "";
                handleUploadPlaca(files);
              }}
            />
            {(() => {
              const lista = [
                ...(form.placaReceptivoUrl ? [form.placaReceptivoUrl] : []),
                ...(form.placaReceptivoUrls || []),
              ];
              if (lista.length === 0) return null;
              return (
                <div className="space-y-1">
                  {lista.map((url, i) => (
                    <div key={url + i} className="flex items-center gap-2 text-xs">
                      <a href={url} target="_blank" rel="noreferrer" className="text-primary underline truncate">
                        Arquivo {i + 1}
                      </a>
                      <button
                        type="button"
                        className="text-destructive hover:underline"
                        onClick={() => {
                          if (form.placaReceptivoUrl === url) update("placaReceptivoUrl", "");
                          setForm((f) => ({ ...f, placaReceptivoUrls: (f.placaReceptivoUrls || []).filter((u) => u !== url) }));
                        }}
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>


          <div className="space-y-1 sm:col-span-2">
            <Label>Observações</Label>
            <div className="flex flex-wrap gap-2 mb-1.5">
              {["Motorista Recepciona", "Terá Coordenador"].map((chip) => {
                const isActive = form.observacoes.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        update("observacoes", form.observacoes.replace(chip, "").replace(/\s{2,}/g, " ").replace(/^[\s,]+|[\s,]+$/g, "").trim());
                      } else {
                        update("observacoes", form.observacoes ? `${form.observacoes.trim()}, ${chip}` : chip);
                      }
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                      isActive
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted text-muted-foreground border-border hover:border-primary/40"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
            <Input value={form.observacoes} onChange={(e) => update("observacoes", e.target.value)} placeholder="Observações sobre o serviço" />
          </div>

          <div className="sm:col-span-2 border-t pt-3 mt-2">
            <button
              type="button"
              onClick={() => setFechamentosOpen(!fechamentosOpen)}
              className="w-full flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors py-2"
            >
              FECHAMENTOS
              <ChevronDown className={`h-4 w-4 transition-transform ${fechamentosOpen ? "rotate-180" : ""}`} />
            </button>
          </div>
          <div className={cn("sm:col-span-2 space-y-4", !fechamentosOpen && "hidden")}>
            <div className="space-y-4">
              <p className="text-sm font-semibold text-muted-foreground">Fechamento Cliente</p>

            {/* Quilometragem */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quilometragem</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label>KM Início</Label>
                  <Input type="number" min={0} value={form.kmIn} onChange={(e) => {
                    const kmIn = e.target.value;
                    const diff = (parseFloat(form.kmFim) || 0) - (parseFloat(kmIn) || 0);
                    const extra = diff > 100 ? diff - 100 : 0;
                    setForm({ ...form, kmIn, kmExtra: String(extra) });
                  }} placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label>KM Fim</Label>
                  <Input type="number" min={0} value={form.kmFim} onChange={(e) => {
                    const kmFim = e.target.value;
                    const diff = (parseFloat(kmFim) || 0) - (parseFloat(form.kmIn) || 0);
                    const extra = diff > 100 ? diff - 100 : 0;
                    setForm({ ...form, kmFim, kmExtra: String(extra) });
                  }} placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label>KM Extra</Label>
                  <Input type="number" min={0} value={form.kmExtra} readOnly className="bg-muted" placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label>R$ Km Extra</Label>
                  <Input type="number" min={0} step="0.01" value={form.valorKmExtra} onChange={(e) => update("valorKmExtra", e.target.value)} placeholder="0,00" />
                </div>
                <div className="space-y-1">
                  <Label>R$ Total Km Extra</Label>
                  <Input type="text" readOnly className="bg-muted" value={`R$ ${((parseFloat(form.kmExtra) || 0) * (parseFloat(form.valorKmExtra) || 0)).toFixed(2)}`} />
                </div>
              </div>
            </div>

            {/* Horas */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Horas</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label>Hora Início</Label>
                  <Input type="time" value={form.horaIn} onChange={(e) => {
                    const horaIn = e.target.value;
                    const toMin = (t: string) => { const [h,m] = (t||"").split(":").map(Number); return (isNaN(h)?0:h)*60+(isNaN(m)?0:m); };
                    const fmt = (mins: number) => `${String(Math.floor(mins/60)).padStart(2,"0")}:${String(mins%60).padStart(2,"0")}`;
                    let total = horaIn && form.horaFim ? toMin(form.horaFim) - toMin(horaIn) : 0;
                    if (total < 0) total += 24*60;
                    const extra = total > 600 ? total - 600 : 0;
                    setForm({ ...form, horaIn, horaExtra: extra > 0 ? fmt(extra) : "" });
                  }} />
                </div>
                <div className="space-y-1">
                  <Label>Hora Fim</Label>
                  <Input type="time" value={form.horaFim} onChange={(e) => {
                    const horaFim = e.target.value;
                    const toMin = (t: string) => { const [h,m] = (t||"").split(":").map(Number); return (isNaN(h)?0:h)*60+(isNaN(m)?0:m); };
                    const fmt = (mins: number) => `${String(Math.floor(mins/60)).padStart(2,"0")}:${String(mins%60).padStart(2,"0")}`;
                    let total = form.horaIn && horaFim ? toMin(horaFim) - toMin(form.horaIn) : 0;
                    if (total < 0) total += 24*60;
                    const extra = total > 600 ? total - 600 : 0;
                    setForm({ ...form, horaFim, horaExtra: extra > 0 ? fmt(extra) : "" });
                  }} />
                </div>
                <div className="space-y-1">
                  <Label>Hora Extra</Label>
                  <Input type="time" value={form.horaExtra} onChange={(e) => update("horaExtra", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>R$ Hora Extra</Label>
                  <Input type="number" min={0} step="0.01" value={form.valorHoraExtra} onChange={(e) => update("valorHoraExtra", e.target.value)} placeholder="0,00" />
                </div>
                <div className="space-y-1">
                  <Label>R$ Total Hora Extra</Label>
                  <Input type="text" readOnly className="bg-muted" value={(() => {
                    const [h,m] = (form.horaExtra||"").split(":").map(Number);
                    const horas = ((isNaN(h)?0:h) + (isNaN(m)?0:m)/60);
                    return `R$ ${(horas * (parseFloat(form.valorHoraExtra) || 0)).toFixed(2)}`;
                  })()} />
                </div>
              </div>
            </div>

            {/* Outros */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Outros</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Estacionamento (R$)</Label>
                  <Input type="number" min={0} step="0.01" value={form.estacionamento} onChange={(e) => update("estacionamento", e.target.value)} placeholder="0,00" />
                </div>
                <div className="space-y-1">
                  <Label>Comprovantes de Estacionamento</Label>
                  <Input
                    type="file"
                    multiple
                    accept="image/*,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,.pptx"
                    disabled={uploadingPlaca}
                    onChange={(e) => {
                      const files = Array.from(e.currentTarget.files || []);
                      e.currentTarget.value = "";
                      handleUploadEstacionamento(files);
                    }}
                  />
                  {(form.comprovanteEstacionamentoUrls || []).length > 0 && (
                    <div className="space-y-1">
                      {(form.comprovanteEstacionamentoUrls || []).map((url, i) => (
                        <div key={url + i} className="flex items-center gap-2 text-xs">
                          <a href={url} target="_blank" rel="noreferrer" className="text-primary underline truncate">Comprovante {i + 1}</a>
                          <button
                            type="button"
                            className="text-destructive hover:underline"
                            onClick={() => setForm((f) => ({ ...f, comprovanteEstacionamentoUrls: (f.comprovanteEstacionamentoUrls || []).filter((u) => u !== url) }))}
                          >Remover</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {/* Outras Despesas */}
              <div className="sm:col-span-4 space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Outras Despesas</Label>
                  <Button type="button" variant="outline" size="sm" onClick={() => setOutrosDespesas([...outrosDespesas, { descricao: "", valor: 0 }])} className="gap-1 h-7 text-xs">
                    <Plus className="h-3 w-3" /> Adicionar
                  </Button>
                </div>
                {outrosDespesas.map((d, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      value={d.descricao}
                      onChange={(e) => { const arr = [...outrosDespesas]; arr[idx] = { ...arr[idx], descricao: e.target.value }; setOutrosDespesas(arr); }}
                      placeholder="Descrição da despesa"
                      className="flex-1"
                    />
                    <Input
                      type="number" min={0} step="0.01"
                      value={d.valor || ""}
                      onChange={(e) => { const arr = [...outrosDespesas]; arr[idx] = { ...arr[idx], valor: parseFloat(e.target.value) || 0 }; setOutrosDespesas(arr); }}
                      placeholder="R$ 0,00"
                      className="w-28"
                    />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setOutrosDespesas(outrosDespesas.filter((_, i) => i !== idx))}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Fechamento Fornecedor */}
          <div className="sm:col-span-2 border-t pt-3 mt-2 space-y-4">
            <p className="text-sm font-semibold text-muted-foreground">Fechamento Fornecedor</p>

            {/* Custo Base */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Custo Base</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label>Custo (R$)</Label>
                  <Input type="number" min={0} step="0.01" value={form.custo} onChange={(e) => update("custo", e.target.value)} placeholder="0,00" />
                </div>
              </div>
            </div>

            {/* Quilometragem Fornecedor */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quilometragem</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label>KM Início</Label>
                  <Input type="number" min={0} value={form.kmInFornecedor} onChange={(e) => {
                    const v = e.target.value;
                    const diff = (parseFloat(form.kmFimFornecedor) || 0) - (parseFloat(v) || 0);
                    const extra = diff > 100 ? diff - 100 : 0;
                    setForm({ ...form, kmInFornecedor: v, kmExtraFornecedor: String(extra) });
                  }} placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label>KM Fim</Label>
                  <Input type="number" min={0} value={form.kmFimFornecedor} onChange={(e) => {
                    const v = e.target.value;
                    const diff = (parseFloat(v) || 0) - (parseFloat(form.kmInFornecedor) || 0);
                    const extra = diff > 100 ? diff - 100 : 0;
                    setForm({ ...form, kmFimFornecedor: v, kmExtraFornecedor: String(extra) });
                  }} placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label>KM Extra</Label>
                  <Input type="number" min={0} value={form.kmExtraFornecedor} onChange={(e) => update("kmExtraFornecedor", e.target.value)} placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label>R$ Km Extra</Label>
                  <Input type="number" min={0} step="0.01" value={form.valorKmExtraFornecedor} onChange={(e) => update("valorKmExtraFornecedor", e.target.value)} placeholder="0,00" />
                </div>
                <div className="space-y-1">
                  <Label>R$ Total Km Extra</Label>
                  <Input type="text" readOnly className="bg-muted" value={`R$ ${((parseFloat(form.kmExtraFornecedor) || 0) * (parseFloat(form.valorKmExtraFornecedor) || 0)).toFixed(2)}`} />
                </div>
              </div>
            </div>

            {/* Horas Fornecedor */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Horas</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label>Hora Início</Label>
                  <Input type="time" value={form.horaInFornecedor} onChange={(e) => {
                    const horaIn = e.target.value;
                    const toMin = (t: string) => { const [h,m] = (t||"").split(":").map(Number); return (isNaN(h)?0:h)*60+(isNaN(m)?0:m); };
                    const fmt = (mins: number) => `${String(Math.floor(mins/60)).padStart(2,"0")}:${String(mins%60).padStart(2,"0")}`;
                    let total = horaIn && form.horaFimFornecedor ? toMin(form.horaFimFornecedor) - toMin(horaIn) : 0;
                    if (total < 0) total += 24*60;
                    const extra = total > 600 ? total - 600 : 0;
                    setForm({ ...form, horaInFornecedor: horaIn, horaExtraFornecedor: extra > 0 ? fmt(extra) : "" });
                  }} />
                </div>
                <div className="space-y-1">
                  <Label>Hora Fim</Label>
                  <Input type="time" value={form.horaFimFornecedor} onChange={(e) => {
                    const horaFim = e.target.value;
                    const toMin = (t: string) => { const [h,m] = (t||"").split(":").map(Number); return (isNaN(h)?0:h)*60+(isNaN(m)?0:m); };
                    const fmt = (mins: number) => `${String(Math.floor(mins/60)).padStart(2,"0")}:${String(mins%60).padStart(2,"0")}`;
                    let total = form.horaInFornecedor && horaFim ? toMin(horaFim) - toMin(form.horaInFornecedor) : 0;
                    if (total < 0) total += 24*60;
                    const extra = total > 600 ? total - 600 : 0;
                    setForm({ ...form, horaFimFornecedor: horaFim, horaExtraFornecedor: extra > 0 ? fmt(extra) : "" });
                  }} />
                </div>
                <div className="space-y-1">
                  <Label>Hora Extra</Label>
                  <Input type="time" value={form.horaExtraFornecedor} onChange={(e) => update("horaExtraFornecedor", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>R$ Hora Extra</Label>
                  <Input type="number" min={0} step="0.01" value={form.valorHoraExtraFornecedor} onChange={(e) => update("valorHoraExtraFornecedor", e.target.value)} placeholder="0,00" />
                </div>
                <div className="space-y-1">
                  <Label>R$ Total Hora Extra</Label>
                  <Input type="text" readOnly className="bg-muted" value={(() => {
                    const [h,m] = (form.horaExtraFornecedor||"").split(":").map(Number);
                    const horas = ((isNaN(h)?0:h) + (isNaN(m)?0:m)/60);
                    return `R$ ${(horas * (parseFloat(form.valorHoraExtraFornecedor) || 0)).toFixed(2)}`;
                  })()} />
                </div>
              </div>
            </div>

            {/* Outros Fornecedor */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Outros</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <Label>Estacionamento (R$)</Label>
                  <Input type="number" min={0} step="0.01" value={form.estacionamentoFornecedor} onChange={(e) => update("estacionamentoFornecedor", e.target.value)} placeholder="0,00" />
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={uploadingPlaca}>
            {uploadingPlaca ? "Anexando..." : "Salvar Serviço"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </TooltipProvider>
  );
};

export default NovoServicoDialog;
