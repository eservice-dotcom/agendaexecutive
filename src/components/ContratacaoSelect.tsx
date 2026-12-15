import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ContratacaoSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export default function ContratacaoSelect({ label, value, onChange }: ContratacaoSelectProps) {
  const [manual, setManual] = useState(false);
  const custom = manual || (!!value && value !== "transfer" && value !== "diaria");

  return (
    <div className="space-y-1">
      <Select value={custom ? "_custom" : value || "_empty"} onValueChange={(next) => {
        setManual(next === "_custom");
        onChange(next === "_custom" || next === "_empty" ? "" : next);
      }}>
        <SelectTrigger aria-label={label}><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="_empty">-- Nenhuma --</SelectItem>
          <SelectItem value="transfer">Transfer</SelectItem>
          <SelectItem value="diaria">Diária</SelectItem>
          <SelectItem value="_custom">Outro tipo...</SelectItem>
        </SelectContent>
      </Select>
      {custom && (
        <Input aria-label={`Outro tipo de contratação — ${label}`} placeholder="Digite o tipo de contratação" value={value} onChange={(event) => {
          setManual(true);
          onChange(event.target.value);
        }} />
      )}
    </div>
  );
}