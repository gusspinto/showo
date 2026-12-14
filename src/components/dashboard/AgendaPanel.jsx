import { useState } from 'react'
import { RefreshCircleIcon as CalendarSync } from '@solar-icons/react/bold/refresh-circle'
import { MaximizeSquare3Icon as Expand } from '@solar-icons/react/bold/maximize-square-3'
import MonthCalendar from './MonthCalendar'
import AgendaFullPanel from './AgendaFullPanel'
import Modal from '../ui/Modal'

/* A Agenda já foi duas listas em paralelo: a grelha do mês (com o painel do
   dia selecionado por baixo) e uma lista "Próximos" com os próximos 30 dias
   agrupados. As duas mostravam o mesmo lembrete de hoje ao mesmo tempo, em
   dois estilos diferentes, o Gustavo apanhou isto. Ficou só a grelha: os
   pontos de cor em cada dia já dizem à distância onde há alguma coisa, e o
   painel do dia selecionado (dentro do MonthCalendar) mostra o detalhe.

   14/12: a versão completa (Mês/Semana/Lista, filtros, categorias) já
   tinha sido construída como separador próprio do dashboard, mas o
   Gustavo achou estranho ter uma pílula "Projetos/Agenda" a competir no
   topo. Fica só aqui: um botão para expandir este mesmo widget num
   painel maior, sem mexer na estrutura da página nem criar ecrã novo. */
export default function AgendaPanel({ events, onAddReminder, onSync, onEventClick, showDefense }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section className="sdb-panel sdb-agenda">
      <header className="sdb-panel-head">
        <span className="sdb-eyebrow">Agenda</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="sdb-sync-btn" onClick={() => setExpanded(true)} title="Ver agenda completa" aria-label="Ver agenda completa">
            <Expand size={14} />
          </button>
          <button className="sdb-sync-btn" onClick={onSync}>
            <CalendarSync size={14} /> Sincronizar
          </button>
        </div>
      </header>

      <MonthCalendar
        events={events}
        onAddReminder={onAddReminder}
        onEventClick={onEventClick}
      />

      {expanded && (
        <Modal onClose={() => setExpanded(false)} title="Agenda" width={1040}>
          <AgendaFullPanel
            events={events}
            onAddReminder={date => { setExpanded(false); onAddReminder?.(date instanceof Date ? date : new Date()) }}
            onSync={() => { setExpanded(false); onSync?.() }}
            onEventClick={event => { setExpanded(false); onEventClick?.(event) }}
            showDefense={showDefense}
          />
        </Modal>
      )}
    </section>
  )
}
