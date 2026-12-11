import { useMemo, useState } from 'react'
import { RefreshCircleIcon as CalendarSync } from '@solar-icons/react/bold/refresh-circle'
import { AltArrowLeftIcon as ChevronLeft } from '@solar-icons/react/bold/alt-arrow-left'
import { AltArrowRightIcon as ChevronRight } from '@solar-icons/react/bold/alt-arrow-right'
import MonthCalendar, { eventTypeColor, EVENT_TYPE_LABELS } from './MonthCalendar'

/* Versão "a sério" da Agenda, para a tab dedicada do dashboard (pedido do
   Gustavo, 11/12, depois de ver a 1ª versão a parecer só o widget pequeno
   maior, sem mais nada à volta). Três acréscimos ao MonthCalendar de
   sempre, sem duplicar a lógica dele:
     1. Alternar Mês/Semana — os eventos não têm hora (só data), por isso
        uma vista "semana" aqui é uma lista mais estreita dos mesmos 7
        dias, não uma grelha horária, que não faria sentido sem hora.
     2. Lista de "Próximos" ao lado, tipo Google Calendar, sempre visível
        em qualquer vista, para não ser preciso navegar o mês todo à
        procura do que vem a seguir.
     3. Legenda das cores por tipo de evento (defesa/tarefa/lembrete),
        que antes só existia como cor sem explicação nenhuma. */

const WEEKDAYS_FULL = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

function toISO(d) {
  const p = n => (n < 10 ? '0' + n : String(n))
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function startOfWeek(d) {
  const r = new Date(d)
  const dow = (r.getDay() + 6) % 7 // Monday-first
  r.setDate(r.getDate() - dow)
  r.setHours(0, 0, 0, 0)
  return r
}

function WeekView({ events, onEventClick, onAddReminder }) {
  const [cursor, setCursor] = useState(() => startOfWeek(new Date()))
  const todayISO = toISO(new Date())

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(cursor); d.setDate(d.getDate() + i)
    return d
  }), [cursor])

  const eventsByDay = useMemo(() => {
    const map = {}
    events.forEach(e => {
      if (!map[e.date]) map[e.date] = []
      map[e.date].push(e)
    })
    return map
  }, [events])

  return (
    <div className="agfull-week">
      <div className="agfull-week-nav">
        <button className="mcal-nav-btn" onClick={() => { const d = new Date(cursor); d.setDate(d.getDate() - 7); setCursor(d) }} aria-label="Semana anterior">
          <ChevronLeft size={15} />
        </button>
        <button className="agfull-week-today" onClick={() => setCursor(startOfWeek(new Date()))}>Hoje</button>
        <button className="mcal-nav-btn" onClick={() => { const d = new Date(cursor); d.setDate(d.getDate() + 7); setCursor(d) }} aria-label="Semana seguinte">
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="agfull-week-days">
        {days.map((d, i) => {
          const iso = toISO(d)
          const dayEvents = eventsByDay[iso] || []
          const isToday = iso === todayISO
          return (
            <div key={i} className={`agfull-week-day${isToday ? ' is-today' : ''}`}>
              <div className="agfull-week-day-head">
                <span className="agfull-week-day-name">{WEEKDAYS_FULL[i]}</span>
                <span className="agfull-week-day-num">{d.getDate()}</span>
              </div>
              {dayEvents.length > 0 ? (
                <div className="agfull-week-day-events">
                  {dayEvents.map((e, ei) => (
                    <button key={ei} className="agfull-week-event" onClick={() => onEventClick?.(e)}>
                      <span className="agfull-week-event-dot" style={{ background: eventTypeColor(e.type) }} />
                      {e.title}
                    </button>
                  ))}
                </div>
              ) : (
                <button className="agfull-week-add" onClick={() => onAddReminder?.(d)}>+ Lembrete</button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function AgendaFullPanel({ events = [], onAddReminder, onEventClick, onSync }) {
  const [view, setView] = useState('month')

  const upcoming = useMemo(() => {
    const todayISO = toISO(new Date())
    return [...events]
      .filter(e => e.date >= todayISO)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8)
  }, [events])

  return (
    <div className="agfull">
      <header className="agfull-head">
        <span className="sdb-eyebrow">Agenda</span>
        <div className="agfull-head-actions">
          <div className="agfull-view-toggle" role="radiogroup" aria-label="Vista">
            <button role="radio" aria-checked={view === 'month'} className={view === 'month' ? 'is-on' : ''} onClick={() => setView('month')}>Mês</button>
            <button role="radio" aria-checked={view === 'week'} className={view === 'week' ? 'is-on' : ''} onClick={() => setView('week')}>Semana</button>
          </div>
          <button className="sdb-sync-btn" onClick={onSync}>
            <CalendarSync size={14} /> Sincronizar
          </button>
        </div>
      </header>

      <div className="agfull-body">
        <div className="agfull-main">
          {view === 'month' ? (
            <MonthCalendar events={events} onAddReminder={onAddReminder} onEventClick={onEventClick} />
          ) : (
            <WeekView events={events} onEventClick={onEventClick} onAddReminder={onAddReminder} />
          )}

          <div className="agfull-legend">
            {EVENT_TYPE_LABELS.map(l => (
              <span key={l.type} className="agfull-legend-item">
                <span className="agfull-legend-dot" style={{ background: eventTypeColor(l.type) }} />
                {l.label}
              </span>
            ))}
          </div>
        </div>

        <aside className="agfull-upcoming">
          <span className="agfull-upcoming-title">Próximos</span>
          {upcoming.length === 0 ? (
            <p className="agfull-upcoming-empty">Nada marcado para os próximos dias.</p>
          ) : (
            <ul className="agfull-upcoming-list">
              {upcoming.map(e => (
                <li key={e.id}>
                  <button className="agfull-upcoming-item" onClick={() => onEventClick?.(e)}>
                    <span className="agfull-upcoming-dot" style={{ background: eventTypeColor(e.type) }} />
                    <span className="agfull-upcoming-text">
                      <span className="agfull-upcoming-date">
                        {new Date(e.date + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}
                      </span>
                      <span className="agfull-upcoming-item-title">{e.title}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}
