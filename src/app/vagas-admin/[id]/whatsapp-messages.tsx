"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/components/ui/copy-button";
import type { ApplicationStatus } from "@/lib/ats/pipeline";
import { WHATSAPP_TEMPLATES, fillTemplate, whatsAppLink } from "@/lib/ats/whatsapp-messages";

/**
 * Mensagens prontas de WhatsApp no card: escolhe, ajusta os colchetes que
 * faltam e copia (ou abre o WhatsApp já com o texto). Envio sempre manual.
 */
export function WhatsAppMessages({
  name,
  phone,
  status,
  jobTitle,
  city,
}: {
  name: string;
  phone: string | null;
  status: ApplicationStatus;
  jobTitle: string;
  city: string | null;
}) {
  const suggested = WHATSAPP_TEMPLATES.find((t) => t.stages.includes(status)) ?? WHATSAPP_TEMPLATES[0];
  const [templateId, setTemplateId] = useState(suggested.id);
  const [text, setText] = useState(() => fillTemplate(suggested.text, { name, jobTitle, city }));

  function choose(id: string) {
    const t = WHATSAPP_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setTemplateId(id);
    setText(fillTemplate(t.text, { name, jobTitle, city }));
  }

  const pending = text.match(/\[[A-ZÀ-Ú ]+\]/g);
  const link = whatsAppLink(phone, text);

  return (
    <div className="mt-6">
      <h3 className="font-display text-heading-sm font-semibold text-fg">Mensagem de WhatsApp</h3>
      <Select
        value={templateId}
        onChange={(e) => choose(e.target.value)}
        className="mt-2"
        aria-label="Mensagem pronta"
      >
        {WHATSAPP_TEMPLATES.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </Select>
      <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="mt-2" aria-label="Texto da mensagem" />
      {pending && (
        <p className="mt-1 text-caption text-fg-muted">
          Complete antes de enviar: {Array.from(new Set(pending)).join(", ")}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <CopyButton text={text} label="Copiar mensagem" />
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-body-sm text-fg hover:bg-bg-surface"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Abrir no WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
