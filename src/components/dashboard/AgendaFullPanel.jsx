import { useMemo, useState } from 'react'
import { RefreshCircleIcon as CalendarSync } from '@solar-icons/react/bold/refresh-circle'
import { AddCircleIcon as PlusCircle } from '@solar-icons/react/bold/add-circle'
import { AltArrowLeftIcon as ChevronLeft } from '@solar-icons/react/bold/alt-arrow-left'
import { AltArrowRightIcon as ChevronRight } from '@solar-icons/react/bold/alt-arrow-right'
import MonthCalendar, { eventTypeColor, EVENT_TYPE_LABELS, EventTypeIcon, eventLabel, eventFilterKey } from './MonthCalendar'

/* Versão "a sério" da Agenda, para a tab dedicada do dashboard (pedido do
   Gustavo, 11/12, depois de ver a 1ª versão a parecer só o widget pequeno
   maior, sem mais nada à volta, e depois ainda mais completo numa 2ª
   ronda). Acrescenta ao MonthCalendar de sempre, sem duplicar a lógica
   dele:
     1. Mês / Semana / Lista — a semana e a lista são vistas em linha dos
        mesmos eventos (sem hora de verdade, salvo quando a pessoa a
        define no lembrete), não uma grelha horária, que não faria
        sentido fingir precisão que a maioria dos eventos não tem.
     2. Lista de "Próximos" ao lado, tipo Google Calendar.
     3. Legenda das cores por tipo, com ícone (antes só cor sem ícone).
     4. Filtro por tipo (chips), útil quando há muitos eventos misturados.
     5. Editar/apagar continua a ser clicar no evento (onEventClick), já
        existia para lembretes e defesas, agora chega também à Lista e
        à Semana com filtro aplicado. */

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

function EventRow({ e, onClick }) {
  return (
    <button className="agfull-row" onClick={() => onClick?.(e)} style={{ borderLeftColor: eventTypeColor(e) }}>
      <span className="agfull-row-icon" style={{ color: eventTypeColor(e) }}><EventTypeIcon type={e.type} size={14} /></span>
      <span className="agfull-row-main">
        <span className="agfull-row-title">{e.title}</span>
        {e.category && <span className="agfull-row-cat" style={{ color: eventTypeColor(e) }}>{e.category}</span>}
      </span>
      {e.time && <span className="agfull-row-time">{e.time}</span>}
    </button>
  )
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
                  {dayEvents.map((e, ei) => <EventRow key={ei} e={e} onClick={onEventClick} />)}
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

const MONTHS_LONG = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

function ListView({ events, onEventClick }) {
  const groups = useMemo(() => {
    const todayISO = toISO(new Date())
    const future = events.filter(e => e.date >= todayISO)
    const map = new Map()
    future.forEach(e => {
      const d = new Date(e.date + 'T00:00:00')
      const key = `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(e)
    })
    return Array.from(map.entries())
  }, [events])

  if (groups.length === 0) {
    return <p className="agfull-list-empty">Nada marcado daqui para a frente.</p>
  }

  return (
    <div className="agfull-list">
      {groups.map(([month, items]) => (
        <div key={month} className="agfull-list-group">
          <span className="agfull-list-month">{month}</span>
          <div className="agfull-list-rows">
            {items.map((e, i) => (
              <button key={i} className="agfull-row agfull-row--list" onClick={() => onEventClick?.(e)} style={{ borderLeftColor: eventTypeColor(e) }}>
                <span className="agfull-row-icon" style={{ color: eventTypeColor(e) }}><EventTypeIcon type={e.type} size={14} /></span>
                <span className="agfull-row-date">
                  {new Date(e.date + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', weekday: 'short' })}
                </span>
                <span className="agfull-row-main">
                  <span className="agfull-row-title">{e.title}</span>
                  {e.category && <span className="agfull-row-cat" style={{ color: eventTypeColor(e) }}>{e.category}</span>}
                </span>
                {e.time && <span className="agfull-row-time">{e.time}</span>}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function AgendaFullPanel({ events = [], onAddReminder, onEventClick, onSync, showDefense = true }) {
  const handleAdd = () => onAddReminder?.(new Date())

  const [view, setView] = useState('month')
  const [filter, setFilter] = useState('all')

  // Filtros vêm dos eventos reais, não de uma lista fixa: "Defesa" só
  // aparece para quem tem esse dado (conta de escola), e cada categoria
  // própria que o utilizador já tiver usado num lembrete (ex: "Cliente X")
  // ganha o seu próprio chip, ao lado de "Tarefa"/"Lembrete". Pedido do
  // Gustavo 11/12: freelancers não fazem sentido com "Defesa" fixo, e
  // devem poder nomear as próprias categorias em vez de ficarem presas a
  // 3 tipos rígidos.
  const filters = useMemo(() => {
    const base = EVENT_TYPE_LABELS.filter(l => l.type !== 'defense' || showDefense)
    const seen = new Set(base.map(l => l.type))
    const extra = []
    events.forEach(e => {
      const key = eventFilterKey(e)
      if (!seen.has(key)) { seen.add(key); extra.push({ type: key, label: eventLabel(e), color: eventTypeColor(e) }) }
    })
    return [{ type: 'all', label: 'Todos' }, ...base, ...extra]
  }, [events, showDefense])

  const filteredEvents = useMemo(() => (
    filter === 'all' ? events : events.filter(e => eventFilterKey(e) === filter)
  ), [events, filter])

  const upcoming = useMemo(() => {
    const todayISO = toISO(new Date())
    return filteredEvents
      .filter(e => e.date >= todayISO)
      .slice(0, 8)
  }, [filteredEvents])

  return (
    <div className="agfull">
      <header className="agfull-head">
        <span className="sdb-eyebrow">Agenda</span>
        <div className="agfull-head-actions">
          <div className="agfull-view-toggle" role="radiogroup" aria-label="Vista">
            <button role="radio" aria-checked={view === 'month'} className={view === 'month' ? 'is-on' : ''} onClick={() => setView('month')}>Mês</button>
            <button role="radio" aria-checked={view === 'week'} className={view === 'week' ? 'is-on' : ''} onClick={() => setView('week')}>Semana</button>
            <button role="radio" aria-checked={view === 'list'} className={view === 'list' ? 'is-on' : ''} onClick={() => setView('list')}>Lista</button>
          </div>
          <button className="sdb-sync-btn" onClick={onSync}>
            <CalendarSync size={14} /> Sincronizar
          </button>
          <button className="agfull-add-btn" onClick={handleAdd}>
            <PlusCircle size={15} /> Novo
          </button>
        </div>
      </header>

      <div className="agfull-filters" role="group" aria-label="Filtrar por tipo">
        {filters.map(f => (
          <button
            key={f.type}
            className={`agfull-filter-chip${filter === f.type ? ' is-on' : ''}`}
            onClick={() => setFilter(f.type)}
          >
            {f.type !== 'all' && (
              f.color
                ? <span className="agfull-filter-icon" style={{ color: f.color }}><EventTypeIcon type="reminder" size={13} /></span>
                : <span className="agfull-filter-icon" style={{ color: eventTypeColor(f.type) }}><EventTypeIcon type={f.type} size={13} /></span>
            )}
            {f.label}
          </button>
        ))}
      </div>

      <div className="agfull-body">
        <div className="agfull-main">
          {view === 'month' && <MonthCalendar events={filteredEvents} onAddReminder={onAddReminder} onEventClick={onEventClick} />}
          {view === 'week' && <WeekView events={filteredEvents} onEventClick={onEventClick} onAddReminder={onAddReminder} />}
          {view === 'list' && <ListView events={filteredEvents} onEventClick={onEventClick} />}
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
                    <span className="agfull-upcoming-dot" style={{ background: eventTypeColor(e) }} />
                    <span className="agfull-upcoming-text">
                      <span className="agfull-upcoming-date">
                        {new Date(e.date + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}
                        {e.time && ` · ${e.time}`}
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
