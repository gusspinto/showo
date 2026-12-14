import { useEffect, useState, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { resolvePlanId, getPlan, AI_FEATURE_LABELS } from '../lib/plans'
import { Navbar } from '../components/Navbar'
import SegmentedTabs from '../components/SegmentedTabs'
import { DangerTriangleIcon as AlertTriangle } from '@solar-icons/react/bold/danger-triangle'
import { QuestionCircleIcon as HelpCircle } from '@solar-icons/react/bold/question-circle'
import { UserIcon as User } from '@solar-icons/react/bold/user'
import { FolderIcon as Folder } from '@solar-icons/react/bold/folder'
import { StarIcon as Star } from '@solar-icons/react/bold/star'
import { ShieldCheckIcon as Shield } from '@solar-icons/react/bold/shield-check'
import { Chart2Icon as BarChart2 } from '@solar-icons/react/bold/chart-2'
import { MapPointIcon as MapPin } from '@solar-icons/react/bold/map-point'
import { PhoneIcon as Phone } from '@solar-icons/react/bold/phone'
import { CalendarIcon as Calendar } from '@solar-icons/react/bold/calendar'
import { CheckCircleIcon as Check } from '@solar-icons/react/bold/check-circle'
import { CloseIcon as X } from '@solar-icons/react/bold/close'
import { MagnifierIcon as Search } from '../components/icons/MagnifierIcon'
import { KeyMinimalisticIcon as KeyRound } from '@solar-icons/react/bold/key-minimalistic'
import { PlusIcon as Plus } from '../components/icons/PlusIcon'
import { CopyIcon as Copy } from '@solar-icons/react/bold/copy'
import { VolumeLoudIcon as Megaphone } from '@solar-icons/react/bold/volume-loud'
import { PresentationGraphIcon as School } from '@solar-icons/react/bold/presentation-graph'
import { TrashBinMinimalisticIcon as Trash2 } from '@solar-icons/react/bold/trash-bin-minimalistic'
import { ArrowRightIcon as ArrowRight2 } from '@solar-icons/react/bold/arrow-right'
import { FireIcon as Fire } from '@solar-icons/react/bold/fire'
import { Select } from '../components/ui'

const C = {
  bg: 'var(--color-bg)',
  bgAlt: 'var(--color-bg-alt)',
  card: 'var(--color-surface)',
  cardHover: 'var(--color-surface-hover)',
  border: 'var(--color-border)',
  borderBright: 'var(--color-border-hover)',
  blue: 'var(--color-primary)',
  blueHover: 'var(--color-primary-hover)',
  blueSoft: 'var(--color-primary-subtle)',
  text: 'var(--color-text)',
  muted: 'var(--color-text-secondary)',
  subtle: 'var(--color-text-tertiary)',
  green: 'var(--color-success)',
  greenSoft: 'var(--color-success-subtle)',
  red: 'var(--color-error)',
  redSoft: 'var(--color-error-subtle)',
  redBorder: 'var(--color-error-subtle)',
  yellow: 'var(--color-warning)',
  yellowSoft: 'rgba(251,191,36,0.08)',
  purple: 'var(--color-accent)',
  purpleSoft: 'rgba(168,85,247,0.08)',
  orange: 'var(--color-warning)',
  glass: 'var(--color-glass)', glassBorder: 'var(--color-glass-border)',
  glassStyle: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' },
}

const FETCH_PAGE_SIZE = 1000

// O PostgREST tem um limite por omissão de 1000 linhas por pedido. Sem
// paginação, select().order() sem .range() corta silenciosamente nas 1000
// mais recentes assim que a tabela passa desse tamanho, todos os números
// do painel (utilizadores, score médio, retenção, funil) ficavam a excluir
// os utilizadores mais antigos sem erro nenhum a avisar. Confirmado ao vivo
// em produção com 1085 utilizadores: "Utilizadores" mostrava 1000 redondo.
async function fetchAllRows(baseQuery) {
  const rows = []
  let from = 0
  for (;;) {
    const { data, error } = await baseQuery.range(from, from + FETCH_PAGE_SIZE - 1)
    if (error) return { data: rows, error }
    rows.push(...(data || []))
    if (!data || data.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }
  return { data: rows, error: null }
}

// build/launch are legacy plan names still sitting in old profile rows —
// resolvePlanId() normalizes those to plus/pro, but these maps stay here as
// a fallback for any raw value that slips through un-resolved.
const PLAN_COLORS = { free: '#6b7280', school: '#8B5CF6', school_pro: '#6D28D9', plus: '#2B7EF5', pro: '#C49A20', build: '#2B7EF5', launch: '#C49A20' }
const PLAN_LABELS = { free: 'Free', school: 'Escola Plus', school_pro: 'Escola Pro', plus: 'Plus', pro: 'Pro', build: 'Plus', launch: 'Pro' }

function StatCard({ icon, label, value, color = C.blue, sub, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        ...C.glassStyle,
        background: C.glass, border: `1px solid ${C.glassBorder}`,
        borderRadius: 12, padding: '18px 20px', minHeight: 96,
        display: 'flex', alignItems: 'flex-start', gap: 14,
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <div style={{
        width: 40, height: 40, borderRadius: 9, flexShrink: 0,
        background: color + '18', border: `1px solid ${color}30`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 18,
      }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 24, fontWeight: 400, color, letterSpacing: '-0.5px', lineHeight: 1, fontFamily: 'var(--font-heading)' }}>{value}</div>
        <div style={{ fontSize: 12.5, color: onClick ? C.blue : C.muted, fontWeight: 500, marginTop: 4 }}>{label}{onClick ? ' →' : ''}</div>
        {sub && <div style={{ fontSize: 11, color: C.subtle, marginTop: 3, lineHeight: 1.35 }}>{sub}</div>}
      </div>
    </div>
  )
}

// Um funil é uma sequência a perder gente a cada passo — uma grelha de
// números soltos não mostra isso. Cada barra é proporcional ao primeiro
// passo, e a seta entre elas leva a taxa de passagem, que é a informação
// que realmente interessa (não o valor absoluto de cada etapa isolada).
//
// Os passos NÃO são um subconjunto estrito uns dos outros — "viram o nudge"
// conta eventos (avisos repetidos, antes de esgotar), "bateram num limite"
// conta utilizadores únicos que esgotaram mesmo. Por isso um passo pode ter
// mais eventos que o anterior (ex: 32 vs 1), o que dava percentagens tipo
// "3200%" sem sentido nenhum — mostra-se "+31" nesse caso, não uma % falsa.
function FunnelFlow({ steps }) {
  const max = Math.max(1, ...steps.map(s => s.value))
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: 0, flexWrap: 'wrap' }}>
      {steps.map((s, i) => {
        const pct = Math.round((s.value / max) * 100)
        const prev = i > 0 ? steps[i - 1].value : null
        const grew = prev != null && s.value > prev
        const dropPct = prev ? Math.round((s.value / prev) * 100) : null
        return (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', flex: '1 1 auto', minWidth: 140 }}>
            {i > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '0 10px', flexShrink: 0 }}>
                <ArrowRight2 size={13} color={C.subtle} />
                {prev === 0 ? (
                  <span style={{ fontSize: 10, fontWeight: 700, color: C.subtle }}>—</span>
                ) : grew ? (
                  <span style={{ fontSize: 10, fontWeight: 700, color: C.muted, whiteSpace: 'nowrap' }}>+{s.value - prev}</span>
                ) : (
                  <span style={{ fontSize: 10, fontWeight: 700, color: dropPct >= 50 ? C.green : dropPct >= 20 ? C.yellow : C.red, whiteSpace: 'nowrap' }}>{dropPct}%</span>
                )}
              </div>
            )}
            <div
              onClick={s.onClick}
              style={{ flex: 1, minWidth: 0, cursor: s.onClick ? 'pointer' : 'default', borderRadius: 8, padding: 4, margin: -4 }}
              onMouseEnter={e => { if (s.onClick) e.currentTarget.style.background = C.bgAlt }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <div style={{ fontSize: 20, fontWeight: 400, color: C.text, fontFamily: 'var(--font-heading)', lineHeight: 1 }}>{s.value}</div>
              <div style={{ fontSize: 11, color: s.onClick ? C.blue : C.muted, marginTop: 4, marginBottom: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {s.label}{s.onClick && s.value > 0 ? ' →' : ''}
              </div>
              <div style={{ height: 6, borderRadius: 99, background: C.bgAlt, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.max(pct, s.value > 0 ? 4 : 0)}%`, borderRadius: 99, background: 'var(--brand-gradient)' }} />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Badge({ children, color = C.blue }) {
  return (
    <span style={{ fontSize: 11, fontWeight: 700, color }}>{children}</span>
  )
}

function Avatar({ name, color = 'var(--color-primary)', size = 32 }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: color, display: 'flex', alignItems: 'center',
      justifyContent: 'center', fontSize: size * 0.4,
      fontWeight: 700, color: '#fff',
    }}>{(name || '?')[0].toUpperCase()}</div>
  )
}

function ConfirmModal({ title, body, onConfirm, onCancel, danger = true }) {
  // Portal direto para document.body: `.page-content` (ancestral desta
  // modal) tem uma animation com transform (page-in, em index.css) — e
  // qualquer transform diferente de none num antepassado, mesmo já
  // terminado, torna-se o "container" de posicionamento para filhos
  // position:fixed em vez do ecrã. Sem o portal, o fundo escuro aparecia
  // mas o cartão centrava-se a meio da caixa (alta) do .page-content,
  // bem fora da zona visível — dava a impressão de um blur "morto", sem
  // botões, sem nada clicável.
  return createPortal(
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}
      onClick={e => e.target === e.currentTarget && onCancel()}
    >
      <div style={{
        background: C.card, border: `1px solid ${danger ? C.redBorder : C.borderBright}`,
        borderRadius: 12, padding: '28px 32px', maxWidth: 420, width: '100%',
        boxShadow: 'none',
      }}>
        <div style={{ fontSize: 28, marginBottom: 12, textAlign: 'center', display: 'flex', justifyContent: 'center' }}>
          {danger ? <AlertTriangle size={28} color="var(--color-error)" /> : <HelpCircle size={28} color="var(--color-primary)" />}
        </div>
        <h3 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 400, fontFamily: 'var(--font-heading)', letterSpacing: '-0.3px', color: C.text, textAlign: 'center' }}>{title}</h3>
        <p style={{ margin: '0 0 24px', fontSize: 14, color: C.muted, textAlign: 'center', lineHeight: 1.6 }}>{body}</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={onCancel}
            style={{ flex: 1, background: 'transparent', border: `1px solid ${C.border}`, color: C.muted, borderRadius: 8, padding: '10px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
          >Cancelar</button>
          <button
            onClick={onConfirm}
            style={{ flex: 1, background: danger ? 'transparent' : C.blue, border: `1px solid ${danger ? C.redBorder : 'transparent'}`, color: danger ? C.red : '#fff', borderRadius: 8, padding: '10px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
          >{danger ? 'Eliminar' : 'Confirmar'}</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ─── HELPERS ────────────────────────────────────────────────
function timeAgoStr(dateStr) {
  if (!dateStr) return null
  const diffH = Math.floor((Date.now() - new Date(dateStr)) / 3600000)
  if (diffH < 1) return 'agora'
  if (diffH < 24) return `há ${diffH}h`
  if (diffH < 168) return `há ${Math.floor(diffH / 24)}d`
  return new Date(dateStr).toLocaleDateString('pt-PT')
}

function MiniBar({ label, value, total, color = C.blue }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 12, color: C.muted, width: 90, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: C.bgAlt }}>
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 3, background: color, minWidth: pct > 0 ? 4 : 0, transition: 'width 0.3s' }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color: C.text, width: 28, textAlign: 'right' }}>{value}</span>
    </div>
  )
}

// ─── CHART COMPONENTS ───────────────────────────────────────
function ChartTooltip({ x, y, children, containerRef }) {
  if (!children) return null
  const [pos, setPos] = useState({ left: 0, top: 0 })
  useEffect(() => {
    if (!containerRef?.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const svgW = containerRef.current.querySelector('svg')?.viewBox?.baseVal?.width || 300
    const scale = rect.width / svgW
    let left = x * scale
    const top = y * scale - 8
    if (left < 60) left = 60
    if (left > rect.width - 60) left = rect.width - 60
    setPos({ left, top })
  }, [x, y, containerRef])
  return (
    <div style={{
      position: 'absolute', left: pos.left, top: pos.top,
      transform: 'translate(-50%, -100%)',
      background: 'var(--color-surface)', border: `1px solid var(--color-border-hover)`,
      borderRadius: 8, padding: '6px 10px', fontSize: 11, color: C.text,
      fontWeight: 600, pointerEvents: 'none', zIndex: 10,
      boxShadow: '0 4px 12px rgba(0,0,0,0.3)', whiteSpace: 'nowrap',
    }}>{children}</div>
  )
}

function BarChart({ data, height = 140, color = C.blue, labelKey = 'label', valueKey = 'value', detailKey }) {
  const [hover, setHover] = useState(null)
  const ref = { current: null }
  if (!data.length) return null
  const max = Math.max(...data.map(d => d[valueKey]), 1)
  const W = 300
  const pad = 10
  const labelH = 20
  const topPad = 20
  const usable = W - pad * 2
  const gap = Math.max(6, Math.round(usable * 0.12 / data.length))
  const barW = Math.max(12, Math.floor((usable - gap * (data.length + 1)) / data.length))
  const totalBars = data.length * barW + (data.length + 1) * gap
  const offsetX = pad + (usable - totalBars) / 2
  const barArea = height - labelH - topPad
  return (
    <div ref={el => ref.current = el} style={{ width: '100%', height, position: 'relative' }}
      onMouseLeave={() => setHover(null)}>
      {hover !== null && (
        <ChartTooltip
          x={offsetX + gap + hover * (barW + gap) + barW / 2}
          y={topPad + barArea - Math.max(2, (data[hover][valueKey] / max) * barArea)}
          containerRef={ref}
        >
          {data[hover][labelKey]}: {data[hover][valueKey]} {detailKey && data[hover][detailKey] ? `· ${data[hover][detailKey]}` : ''}
        </ChartTooltip>
      )}
      <svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', cursor: 'pointer' }}>
        {data.map((d, i) => {
          const barH = Math.max(2, (d[valueKey] / max) * barArea)
          const x = offsetX + gap + i * (barW + gap)
          const y = topPad + barArea - barH
          const isHover = hover === i
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onClick={() => setHover(i === hover ? null : i)}>
              <rect x={x - 2} y={0} width={barW + 4} height={height} fill="transparent" />
              <rect x={x} y={y} width={barW} height={barH} rx={4}
                fill={isHover ? color : d.highlight ? color : `${color}80`}
                style={{ transition: 'all 0.15s' }}
              />
              {d[valueKey] > 0 && (
                <text x={x + barW / 2} y={y - 5} textAnchor="middle" fill={C.text} fontSize={10} fontWeight={700}
                  style={{ opacity: isHover ? 1 : 0.7 }}>{d[valueKey]}</text>
              )}
              <text x={x + barW / 2} y={height - 4} textAnchor="middle" fill={isHover ? C.text : 'var(--color-text-tertiary)'} fontSize={9} fontWeight={isHover ? 600 : 400}>{d[labelKey]}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function SparkLine({ data, labels, height = 80, color = C.blue }) {
  const [hover, setHover] = useState(null)
  const ref = { current: null }
  if (data.length < 2) return null
  const max = Math.max(...data, 1)
  const W = 300
  const pad = 14
  const topPad = 14
  const botPad = 8
  const usableW = W - pad * 2
  const usableH = height - topPad - botPad
  const pts = data.map((v, i) => {
    const x = pad + (i / (data.length - 1)) * usableW
    const y = topPad + usableH - (v / max) * usableH
    return { x, y, v }
  })
  const line = pts.map(p => `${p.x},${p.y}`).join(' ')
  const area = `${pad},${topPad + usableH} ${line} ${pad + usableW},${topPad + usableH}`
  const hitW = usableW / (data.length - 1)
  return (
    <div ref={el => ref.current = el} style={{ width: '100%', height, position: 'relative' }}
      onMouseLeave={() => setHover(null)}>
      {hover !== null && (
        <ChartTooltip x={pts[hover].x} y={pts[hover].y} containerRef={ref}>
          {labels?.[hover] || `Dia ${hover + 1}`}: {data[hover]} user{data[hover] !== 1 ? 's' : ''}
        </ChartTooltip>
      )}
      <svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', cursor: 'pointer' }}>
        <polygon points={area} fill={`${color}12`} />
        <polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => {
          const isHover = hover === i
          const isLast = i === pts.length - 1
          return (
            <g key={i}>
              <rect x={p.x - hitW / 2} y={0} width={hitW} height={height} fill="transparent"
                onMouseEnter={() => setHover(i)} onClick={() => setHover(i === hover ? null : i)} />
              {isHover && <line x1={p.x} y1={topPad} x2={p.x} y2={topPad + usableH} stroke={`${color}30`} strokeWidth={1} strokeDasharray="3,3" />}
              <circle cx={p.x} cy={p.y} r={isHover ? 5 : isLast ? 4 : 2}
                fill={isHover || isLast ? color : `${color}40`} stroke={color} strokeWidth={isHover ? 2 : 1.5}
                style={{ transition: 'r 0.1s' }}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ─── OVERVIEW TAB ───────────────────────────────────────────
const SORT_OPTIONS = [
  { id: 'usage', label: 'Quem mais usa' },
  { id: 'newest', label: 'Mais recente' },
  { id: 'oldest', label: 'Mais antigo' },
  { id: 'active', label: 'Última atividade' },
  { id: 'projects', label: 'Mais projetos' },
  { id: 'inactive', label: 'Sem projetos' },
]

const TIME_RANGES = [
  { id: '7d', label: '7 dias', days: 7 },
  { id: '30d', label: '30 dias', days: 30 },
  { id: '90d', label: '90 dias', days: 90 },
  { id: 'all', label: 'Tudo', days: null },
]

function generateMeetingSummary(users, projects, activityStats, range) {
  // Mesmo filtro do separador Projetos/Visão geral (fix de 18/11): ficheiros
  // soltos da Biblioteca (entry_kind 'library') não contam como "projetos".
  const fullProjectsOnly = projects.filter(p => p.entry_kind === 'full')
  const now = Date.now()
  const totalUsers = users.length
  const totalProjects = fullProjectsOnly.length
  const days = range.days || 365
  const cutoff = now - days * 86400000

  const newUsers = users.filter(u => new Date(u.created_at) > cutoff).length
  const newProjects = fullProjectsOnly.filter(p => new Date(p.created_at) > cutoff).length

  const uniqueActive = (activityStats?.active_range || []).length
  const totalSessions = activityStats?.sessions_range || 0

  const projectCountMap = {}
  fullProjectsOnly.forEach(p => { if (p.user_id) projectCountMap[p.user_id] = (projectCountMap[p.user_id] || 0) + 1 })
  const withProjects = users.filter(u => projectCountMap[u.id] > 0).length
  const scores = fullProjectsOnly.filter(p => p.score > 0).map(p => p.score)
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0

  const roleCounts = {}
  users.forEach(u => { const r = u.role || 'aluno'; roleCounts[r] = (roleCounts[r] || 0) + 1 })

  const date = new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' })

  let md = `# Showo — Resumo ${range.label} (${date})\n\n`
  md += `## Números gerais\n`
  md += `- **${totalUsers}** utilizadores registados (+${newUsers} no período)\n`
  md += `- **${totalProjects}** projetos (+${newProjects} no período)\n`
  md += `- **${uniqueActive}** utilizadores ativos no período\n`
  md += `- **${totalSessions}** sessões de login\n`
  md += `- **${withProjects}** users com pelo menos 1 projeto\n`
  md += `- Score médio: **${avgScore}**\n\n`
  md += `## Distribuição por role\n`
  Object.entries(roleCounts).sort((a, b) => b[1] - a[1]).forEach(([role, count]) => {
    md += `- ${role}: ${count}\n`
  })
  md += `\n## Retenção\n`
  md += `- ${uniqueActive}/${totalUsers} (${totalUsers > 0 ? Math.round((uniqueActive / totalUsers) * 100) : 0}%) voltaram no período\n`
  return md
}

function OverviewTab({ users, projects, aiUsageSummary, funnelSummary, billingSummary, realSubscriberIds }) {
  const navigate = useNavigate()
  const [userSearch, setUserSearch] = useState('')
  const [showLimitUsers, setShowLimitUsers] = useState(false)
  const [showSubscribers, setShowSubscribers] = useState(false)
  const [sort, setSort] = useState('usage')
  // Filtros por categoria — role já existia como etiqueta solta na lista,
  // mas não dava para filtrar por ele nem pelos outros eixos que já estão
  // na BD (occupation vem do onboarding: "Aluno", "Freelancer", "Developer"
  // etc; account_type distingue individual de conta de escola).
  const [filterRole, setFilterRole] = useState('all')
  const [filterOccupation, setFilterOccupation] = useState('all')
  const [filterAccountType, setFilterAccountType] = useState('all')
  const [range, setRange] = useState(TIME_RANGES[1])
  // Sub-separadores dentro do Overview: a página tinha 8 secções todas
  // empilhadas na vertical, obrigava a rolar imenso e misturava tudo. A
  // primeira divisão (por tipo de dado: "Funis & Engagement" vs "Gráficos")
  // ainda confundia, porque juntava coisas sem ligação real entre si.
  // Reorganizado por PERGUNTA que cada separador responde, não por tipo de
  // dado: cada gráfico/funil vive dentro do tema a que pertence (ex: o
  // funil de upgrade vai para Negócio, não para um bucket genérico de
  // "funis"). O período e os 5 KPIs hero ficam sempre visíveis.
  const [subTab, setSubTab] = useState('crescimento')
  const OVERVIEW_SUBTABS = [
    { id: 'crescimento', label: 'Crescimento' },
    { id: 'produto', label: 'Produto' },
    { id: 'negocio', label: 'Negócio' },
    { id: 'pessoas', label: 'Pessoas' },
  ]

  // Contagens de utilizadores ativos vêm agregadas do servidor (nunca linhas
  // cruas de activity_log) — fica correto para sempre, independente de
  // quantos eventos a tabela acumular. Ver admin_get_activity_stats.
  const [activityStats, setActivityStats] = useState(null)
  const [loadingActivity, setLoadingActivity] = useState(true)
  useEffect(() => {
    let cancelled = false
    setLoadingActivity(true)
    supabase.rpc('admin_get_activity_stats', { p_days: range.days || 9999 }).then(({ data }) => {
      if (!cancelled) { setActivityStats(data); setLoadingActivity(false) }
    })
    return () => { cancelled = true }
  }, [range.days])

  // Ativação (definição do CLAUDE.md: publicar 1 projeto com 3+ secções E
  // partilhar o link). A parte do "partilhar" só tem dados fiáveis desde
  // que project_shared foi para produção, por isso mostra-se só a parte
  // que já temos a sério (3+ secções).
  //
  // BUG encontrado nesta sessão: isto contava preview_blocks.length >= 3,
  // mas preview_blocks são blocos extra de canvas (notas, destaques) que a
  // pessoa adiciona manualmente por cima das secções normais, NÃO as
  // secções em si, essas (problema, solução, público-alvo, etc.) são
  // "orderedSections" em ProjectPageParts.jsx e aparecem sempre, preview_
  // blocks ou não. Por isso dava 11 de 1544 (0,7%): quase ninguém mexe
  // nesses blocos extra, mas 110 projetos (confirmado por SQL) têm 3+
  // campos reais preenchidos a sério. Corrigido para contar os campos de
  // conteúdo com 60+ caracteres (mesmo limiar de autoJournal.js), que é o
  // que realmente aparece ao visitante.
  const CONTENT_FIELDS = ['problem', 'solution', 'target_audience', 'features', 'technologies', 'challenges', 'results', 'learnings', 'goal']
  const filledFieldCount = (p) => CONTENT_FIELDS.filter(f => (p[f] || '').trim().length > 60).length
  // Mesmo filtro do separador Projetos (fix de 18/11): ficheiros soltos da
  // Biblioteca (entry_kind 'library') são linhas na mesma tabela projects,
  // mas não contam como "projetos" para nenhuma métrica aqui, senão a Visão
  // geral mostra um total diferente do separador Projetos (ex: 920 vs 915).
  const fullProjectsOnly = projects.filter(p => p.entry_kind === 'full')
  const activatedUserIds = new Set(
    fullProjectsOnly.filter(p => filledFieldCount(p) >= 3).map(p => p.user_id)
  )
  const activationRate = users.length > 0 ? Math.round((activatedUserIds.size / users.length) * 1000) / 10 : 0

  // Quantos projetos têm pelo menos uma entrada de diário. Um select direto
  // dava sempre 0: project_journal_entries tem RLS "read own or team", o
  // admin só via as próprias entradas, nunca o total real (mostrava "0%"
  // com 119 de 773 projetos a sério com diário). RPC com SECURITY DEFINER,
  // mesmo padrão das outras admin_get_*.
  const [projectsWithJournal, setProjectsWithJournal] = useState(null)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('admin_get_journal_coverage').then(({ data }) => {
      if (!cancelled) setProjectsWithJournal(data?.projects_with_journal ?? 0)
    })
    return () => { cancelled = true }
  }, [])
  const journalRate = projectsWithJournal !== null && fullProjectsOnly.length > 0
    ? Math.round((projectsWithJournal / fullProjectsOnly.length) * 1000) / 10
    : null

  // Retenção vinha de um cálculo ao vivo em cada render, com coortes
  // pequenas (ex: 140 pessoas na semanal), e qualquer minuto que passasse
  // deslocava quem entrava/saía da janela e o número mudava à frente dos
  // olhos, sem nada ter mudado a sério. Fixo agora como snapshot diário
  // (admin_compute_retention_snapshot, corrido por cron 1x/dia), o Admin só lê.
  const [retentionSnapshot, setRetentionSnapshot] = useState(null)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('admin_get_retention_snapshot').then(({ data }) => {
      if (!cancelled) setRetentionSnapshot(data)
    })
    return () => { cancelled = true }
  }, [])
  const retentionRate = retentionSnapshot?.month_prior_count > 0
    ? Math.round((retentionSnapshot.month_prior_returned / retentionSnapshot.month_prior_count) * 100)
    : 0
  const retentionRateWeek = retentionSnapshot?.week_cohort_count > 0
    ? Math.round((retentionSnapshot.week_cohort_returned / retentionSnapshot.week_cohort_count) * 100)
    : 0

  const now = Date.now()
  const totalUsers = users.length
  const totalProjects = fullProjectsOnly.length
  const days = range.days || 9999
  const weekAgo = now - 7 * 86400000
  const monthAgo = now - 30 * 86400000
  const newThisWeek = fullProjectsOnly.filter(p => new Date(p.created_at) > weekAgo).length
  const newUsersWeek = users.filter(u => new Date(u.created_at) > weekAgo).length
  const newUsersMonth = users.filter(u => new Date(u.created_at) > monthAgo).length
  const scores = fullProjectsOnly.filter(p => p.score > 0).map(p => p.score)
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0

  const activeWeekIds = new Set(activityStats?.active_week || [])
  const activeMonthIds = new Set(activityStats?.active_month || [])
  const activeThisWeek = activeWeekIds.size
  const activeThisMonth = activeMonthIds.size
  const neverActive = users.filter(u => !u.last_active_at).length

  const planCounts = { free: 0, school: 0, school_pro: 0, plus: 0, pro: 0 }
  users.forEach(u => { const p = resolvePlanId(u); planCounts[p] = (planCounts[p] || 0) + 1 })

  // resolvePlanId dá o nível de ACESSO de cada utilizador, não se estão a
  // pagar — um professor tem 'pro' por ser professor, não por ter cartão de
  // crédito no Stripe. Contar isso como receita paga inflaciona o MRR com
  // acessos oferecidos pela plataforma. stripe_customer_id sozinho NÃO prova
  // pagamento — é escrito em create-checkout assim que se cria o Customer no
  // Stripe, antes de qualquer pagamento, e fica lá mesmo que o checkout seja
  // abandonado. A única prova real é billing_events, escrito só pelo webhook
  // do Stripe quando a subscrição é mesmo confirmada (ver admin_get_real_subscriber_ids).
  const realSubscribers = users.filter(u => realSubscriberIds.has(u.id) && (resolvePlanId(u) === 'plus' || resolvePlanId(u) === 'pro'))
  const realPlusCount = realSubscribers.filter(u => resolvePlanId(u) === 'plus').length
  const realProCount = realSubscribers.filter(u => resolvePlanId(u) === 'pro').length
  const paidUsers = realSubscribers.length
  const grantedUsers = planCounts.plus + planCounts.pro - paidUsers

  // MRR a partir de quem realmente paga agora (preço de lista, sem promoções
  // aplicadas) — não é o valor exato faturado, mas dá o pulso do negócio sem
  // depender do Stripe estar acessível aqui. Lido de getPlan, não hardcoded:
  // estava fixo em 4,99/9,99 (preços antigos), desatualizado há pelo menos
  // uma subida de preço (real é 8,99/17,99, ver src/lib/plans.js), o que
  // subavaliava o MRR real em quase metade.
  const plusPrice = parseFloat(getPlan('plus').priceLabel.replace('€', '').replace(',', '.'))
  const proPrice = parseFloat(getPlan('pro').priceLabel.replace('€', '').replace(',', '.'))
  const mrrEstimate = realPlusCount * plusPrice + realProCount * proPrice

  // billingSummary/funnelSummary (props) vêm do Admin pai sempre fixos ao
  // mês atual, o que fazia o seletor de período aqui dentro não mudar nada
  // destes números (parecia partido). Com p_since aceite nas duas RPCs,
  // pedimos a versão escalada ao período escolhido, sem tocar no pai.
  const [rangeBilling, setRangeBilling] = useState(null)
  const [rangeFunnel, setRangeFunnel] = useState(null)
  const [projectShares, setProjectShares] = useState(null)
  const [showShares, setShowShares] = useState(false)
  // Detalhe por pessoa de quem iniciou checkout (admin_get_checkout_funnel,
  // migração 233), separado do "nudge" do Dashboard porque são dois
  // mecanismos diferentes, nunca deviam ter aparecido no mesmo funil.
  const [checkoutFunnel, setCheckoutFunnel] = useState(null)
  const [showCheckoutUsers, setShowCheckoutUsers] = useState(false)
  // Quem realmente chegou ao Stripe (migração 239), não só quem clicou no
  // botão: checkout_started dispara antes do pedido ao servidor, por isso
  // também apanha cliques que falharam a meio. checkout_redirected só
  // dispara depois do Stripe responder com uma sessão válida.
  const [checkoutRedirects, setCheckoutRedirects] = useState(null)
  // Custo de IA por utilizador este mês (migração 240), pedido depois de
  // discutir o pior caso teórico do Pro (esgotar todas as features de IA no
  // mesmo mês): dá para ver se isso é teórico ou já está a acontecer a sério,
  // sem depender de correr SQL à mão sempre que a dúvida voltar a aparecer.
  const [aiCostByUser, setAiCostByUser] = useState(null)
  const [showAiCostUsers, setShowAiCostUsers] = useState(false)
  // Onde cada pessoa gasta mais (migração 241), separado do total (240)
  // pelo mesmo motivo do funil de checkout: função nova em vez de mudar a
  // assinatura de uma já existente.
  const [aiCostBreakdown, setAiCostBreakdown] = useState(null)
  const [expandedAiCostUsers, setExpandedAiCostUsers] = useState(() => new Set())
  // Funil de ativação real (migração 244): registo -> 1º projeto -> 3+
  // secções preenchidas -> partilha do link. É a definição de "ativação"
  // já registada no CLAUDE.md. Pedido antes de otimizar conteúdo, paywall
  // ou retenção, porque sem este número qualquer coisa a jusante é às cegas.
  const [activationFunnel, setActivationFunnel] = useState(null)
  useEffect(() => {
    let cancelled = false
    const since = days >= 9999 ? new Date(2020, 0, 1).toISOString() : new Date(now - days * 86400000).toISOString()
    Promise.all([
      supabase.rpc('admin_get_billing_summary', { p_since: since }),
      supabase.rpc('admin_get_funnel_summary', { p_since: since }),
      supabase.rpc('admin_get_project_shares', { p_since: since }),
      supabase.rpc('admin_get_checkout_funnel', { p_since: since }),
      supabase.rpc('admin_get_checkout_redirects', { p_since: since }),
      supabase.rpc('admin_get_ai_cost_by_user', { p_since: since }),
      supabase.rpc('admin_get_ai_cost_breakdown', { p_since: since }),
      supabase.rpc('admin_get_activation_funnel', { p_since: since }),
    ]).then(([b, f, s, c, r, ac, acb, af]) => {
      if (cancelled) return
      setRangeBilling(b.data || [])
      setRangeFunnel(f.data || [])
      setProjectShares(s.data || [])
      setCheckoutFunnel(c.data || [])
      setAiCostByUser(ac.data || [])
      setAiCostBreakdown(acb.data || [])
      setCheckoutRedirects(r.data || [])
      setActivationFunnel(af.data || [])
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days])

  // Funil de ativação: conta em cada etapa e tempo mediano registo->ativação
  // (em horas), só entre quem já ativou (quem ainda não ativou não tem
  // duração para entrar na mediana, fica só a contar como "não chegou lá").
  const activationRows = activationFunnel || []
  const signedUp = activationRows.length
  const createdProject = activationRows.filter(r => r.first_project_at).length
  const activated = activationRows.filter(r => r.activated_at).length
  const sharedLink = activationRows.filter(r => r.shared_at).length
  const activationHours = activationRows
    .filter(r => r.activated_at)
    .map(r => (new Date(r.activated_at).getTime() - new Date(r.signup_at).getTime()) / 3600000)
    .sort((a, b) => a - b)
  const medianActivationHours = activationHours.length
    ? activationHours[Math.floor(activationHours.length / 2)]
    : null

  const billingMap = {}
  ;(rangeBilling ?? billingSummary ?? []).forEach(row => { billingMap[row.event] = row })
  const newSubsInRange = billingMap.subscription_started?.count || 0
  const churnedInRange = billingMap.subscription_churned?.count || 0
  const revenueInRange = (billingMap.payment_succeeded?.total_amount_cents || 0) / 100

  // Quem bateu mesmo num limite de IA este mês (dados reais de ai_usage, não
  // estimativa) — e o funil desde aí até ao início do checkout. Com uma base
  // pequena vale mais saber os nomes do que só o agregado, por isso guarda-se
  // a lista de features por utilizador, não só a contagem.
  const usersAtLimitMap = new Map() // user_id -> [feature, ...]
  const limitHitsByFeature = {}
  ;(aiUsageSummary || []).forEach(row => {
    const resolved = resolvePlanId(row)
    const limit = getPlan(resolved).ai[row.feature]
    if (limit > 0 && limit !== Infinity && row.used >= limit) {
      limitHitsByFeature[row.feature] = (limitHitsByFeature[row.feature] || 0) + 1
      const existing = usersAtLimitMap.get(row.user_id) || []
      usersAtLimitMap.set(row.user_id, [...existing, row.feature])
    }
  })
  const usersAtLimit = usersAtLimitMap.size
  const usersById = new Map(users.map(u => [u.id, u]))
  const usersAtLimitList = [...usersAtLimitMap.entries()].map(([id, features]) => ({
    id, features, user: usersById.get(id),
  }))

  const funnelSource = rangeFunnel ?? funnelSummary ?? []
  const funnelMap = {}
  ;(funnelSource).forEach(row => { funnelMap[row.event] = (funnelMap[row.event] || 0) + Number(row.count) })
  const nudgeShown = funnelMap.nudge_shown || 0
  const nudgeClicked = funnelMap.nudge_clicked || 0
  const checkoutStarted = funnelMap.checkout_started || 0
  // checkout_started é só o clique no botão de pagar (pode falhar a meio,
  // ex. Stripe fora do ar); checkout_redirected (migração 239) só conta
  // quando o pedido teve sucesso e a pessoa chegou mesmo à sessão do Stripe.
  const checkoutRedirected = funnelMap.checkout_redirected || 0
  // checkout_redirected só começou a ser registado a partir desta data
  // (migração 239, 2026-11-04). Linhas de checkout_started anteriores a
  // isto nunca vão ter par, não porque falharam, mas porque na altura não
  // havia este evento ainda, mostrar "não chegou" nessas seria enganador.
  const CHECKOUT_REDIRECT_TRACKING_SINCE = new Date('2026-11-04T00:00:00Z').getTime()
  // Para saber, pessoa a pessoa, quem chegou ao Stripe: casa cada linha de
  // checkout_started com um evento checkout_redirected da mesma pessoa e
  // feature, nos 5 min seguintes (tempo de sobra para a resposta do Stripe).
  const redirectsByUser = new Map() // user_id -> [{feature, created_at}]
  ;(checkoutRedirects || []).forEach(r => {
    const existing = redirectsByUser.get(r.user_id) || []
    redirectsByUser.set(r.user_id, [...existing, r])
  })
  function reachedStripe(row) {
    const candidates = redirectsByUser.get(row.user_id) || []
    const startedAt = new Date(row.created_at).getTime()
    return candidates.some(r => {
      const t = new Date(r.created_at).getTime()
      return r.feature === row.feature && t >= startedAt && t - startedAt <= 5 * 60 * 1000
    })
  }
  const novoViewed = funnelMap.novo_viewed || 0
  const novoStarted = (funnelMap.novo_manual_started || 0) + (funnelMap.novo_ai_generate_result || 0)
    + (funnelMap.novo_interview_started || 0) + (funnelMap.novo_analyze_files_started || 0)
  const projectCreated = funnelMap.project_created || 0

  // Sinais de retenção/engagement, não são um funil sequencial (cada um
  // é uma ação independente, não um passo depois do outro), por isso
  // mostram-se como tiles soltos (StatCard), não como FunnelFlow.
  const dashboardViewed = funnelMap.dashboard_viewed || 0
  const projectOpenedTotal = funnelMap.project_opened || 0
  const diaryEntryCreated = funnelMap.diary_entry_created || 0
  const coachMessageSent = funnelMap.coach_message_sent || 0
  const projectShared = funnelMap.project_shared || 0
  const shareRows = projectShares || []
  const uniqueSharers = new Set(shareRows.map(r => r.user_id)).size
  const uniqueSharedProjects = new Set(shareRows.filter(r => r.project_id).map(r => r.project_id)).size
  const SHARE_CONTEXT_LABELS = { copy_link: 'Botão de copiar', launch: 'Lançamento', milestone: 'Marco', post_tour: 'Tour inicial' }
  const sharesByContext = {}
  shareRows.forEach(r => { sharesByContext[r.context] = (sharesByContext[r.context] || 0) + 1 })
  const exploreViewed = funnelMap.explore_viewed || 0
  const projectOpenedByFeature = {}
  ;(funnelSource).forEach(row => {
    if (row.event === 'project_opened') projectOpenedByFeature[row.feature] = (projectOpenedByFeature[row.feature] || 0) + Number(row.count)
  })
  const projectOpenedOwn = projectOpenedByFeature.own || 0
  const projectOpenedOther = projectOpenedByFeature.other || 0

  // Registrations per week
  const numWeeks = Math.min(Math.ceil(days / 7), 12)
  const regWeeks = Array.from({ length: numWeeks }, (_, i) => {
    const weekStart = now - (numWeeks - 1 - i) * 7 * 86400000
    const weekEnd = weekStart + 7 * 86400000
    const count = users.filter(u => {
      const t = new Date(u.created_at).getTime()
      return t >= weekStart && t < weekEnd
    }).length
    const d = new Date(weekStart)
    return { label: `${d.getDate()}/${d.getMonth() + 1}`, value: count, highlight: i === numWeeks - 1 }
  })

  // Daily active users — vem pré-agregado por dia (admin_get_activity_stats
  // só olha para os últimos 31 dias no servidor, nunca linhas cruas).
  const numDays = Math.min(days, 30)
  const dailyMap = {}
  ;(activityStats?.daily || []).forEach(row => { dailyMap[row.day] = row.count })
  const dauLabels = []
  const dauData = Array.from({ length: numDays }, (_, i) => {
    const dayStart = now - (numDays - 1 - i) * 86400000
    const d = new Date(dayStart)
    dauLabels.push(`${d.getDate()}/${d.getMonth() + 1}`)
    const key = d.toISOString().slice(0, 10)
    return dailyMap[key] || 0
  })

  // Projects per week
  const projWeeks = Array.from({ length: numWeeks }, (_, i) => {
    const weekStart = now - (numWeeks - 1 - i) * 7 * 86400000
    const weekEnd = weekStart + 7 * 86400000
    const count = fullProjectsOnly.filter(p => {
      const t = new Date(p.created_at).getTime()
      return t >= weekStart && t < weekEnd
    }).length
    const d = new Date(weekStart)
    return { label: `${d.getDate()}/${d.getMonth() + 1}`, value: count, highlight: i === numWeeks - 1 }
  })

  // Project counts per user
  const projectCountMap = {}
  fullProjectsOnly.forEach(p => { if (p.user_id) projectCountMap[p.user_id] = (projectCountMap[p.user_id] || 0) + 1 })
  const usersWithProjects = users.filter(u => projectCountMap[u.id] > 0).length
  const usersWithoutProjects = totalUsers - usersWithProjects

  // Role distribution
  const roleCounts = {}
  users.forEach(u => { const r = u.role || 'aluno'; roleCounts[r] = (roleCounts[r] || 0) + 1 })

  // Country distribution
  const countryCounts = {}
  users.forEach(u => { if (u.signup_country) countryCounts[u.signup_country] = (countryCounts[u.signup_country] || 0) + 1 })
  const topCountries = Object.entries(countryCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)

  // Referrer distribution
  const refCounts = {}
  users.forEach(u => {
    if (u.signup_referrer) {
      const d = u.signup_referrer.replace(/^https?:\/\//, '').split('/')[0]
      refCounts[d] = (refCounts[d] || 0) + 1
    }
  })
  const topReferrers = Object.entries(refCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)

  // UTM source — só existe para quem se registou depois do first-touch
  // capture ficar a sério (App.jsx grava no localStorage à primeira
  // página, não só no momento do registo). Contas antigas ficam de fora.
  const utmCounts = {}
  users.forEach(u => { if (u.signup_utm_source) utmCounts[u.signup_utm_source] = (utmCounts[u.signup_utm_source] || 0) + 1 })
  const topUtmSources = Object.entries(utmCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)

  // Categorias disponíveis para filtrar — calculadas a partir dos dados
  // reais (não uma lista fixa), para nunca mostrar uma opção vazia nem
  // esconder uma categoria nova que apareça no onboarding.
  const occupationCounts = {}
  users.forEach(u => { const o = u.occupation || 'Não indicado'; occupationCounts[o] = (occupationCounts[o] || 0) + 1 })
  const occupationOptions = Object.entries(occupationCounts).sort((a, b) => b[1] - a[1])

  // "Quem mais usa" ordenava por total_xp, que só sobe com award_xp
  // ('mission_complete'), o único motivo chamado no frontend. Para quase
  // todos os users isso fica em 0, não refletia uso real nenhum. Pedido do
  // Gustavo depois da reunião com o mentor (perguntou se dava para ver quem
  // faz mais logins, para ligar aos mais ativos). admin_get_activity_stats
  // agora devolve login_counts (migração 202). O Gustavo reparou que os
  // números pareciam demasiado altos (21 "logins" em 3 dias para uma conta
  // nova). A causa era o AuthContext a gravar um login por carregamento de
  // página, não por sessão nova a sério (ver AuthContext.jsx, fetchProfile).
  // Corrigido lá para 1 por dia de calendário, por isso isto já é, na
  // prática, dias ativos no período, não "logins" literais.
  const loginCountMap = activityStats?.login_counts || {}

  // Sorted & filtered users
  const uq = userSearch.toLowerCase()
  const filteredUsers = [...users]
    .filter(u => !uq || (u.full_name || '').toLowerCase().includes(uq) || (u.email || '').toLowerCase().includes(uq) || (u.signup_country || '').toLowerCase().includes(uq) || (u.role || '').toLowerCase().includes(uq))
    .filter(u => filterRole === 'all' || (u.role || 'aluno') === filterRole)
    .filter(u => filterAccountType === 'all' || (u.account_type || 'individual') === filterAccountType)
    .filter(u => filterOccupation === 'all' || (u.occupation || 'Não indicado') === filterOccupation)
    .sort((a, b) => {
      if (sort === 'usage') return (loginCountMap[b.id] || 0) - (loginCountMap[a.id] || 0)
      if (sort === 'oldest') return new Date(a.created_at) - new Date(b.created_at)
      if (sort === 'active') return (b.last_active_at ? new Date(b.last_active_at) : 0) - (a.last_active_at ? new Date(a.last_active_at) : 0)
      if (sort === 'projects') return (projectCountMap[b.id] || 0) - (projectCountMap[a.id] || 0)
      if (sort === 'inactive') return (projectCountMap[a.id] || 0) - (projectCountMap[b.id] || 0)
      return new Date(b.created_at) - new Date(a.created_at)
    })
  const filteredUsersCount = filteredUsers.length
  const sortedUsers = filteredUsers.slice(0, 15)

  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 8)

  const handleExport = () => {
    const md = generateMeetingSummary(users, projects, activityStats, range)
    const blob = new Blob([md], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `showo-resumo-${range.id}-${new Date().toISOString().slice(0, 10)}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleCopySummary = () => {
    const md = generateMeetingSummary(users, projects, activityStats, range)
    navigator.clipboard.writeText(md)
  }

  // Uma frase só, usada em todos os títulos que dependem do período, para
  // o seletor do topo parecer mesmo ligado a tudo o que diz "no período":
  // antes cada bloco tinha a sua própria etiqueta fixa ("mês atual"),
  // nunca mudava com o seletor, e parecia partido.
  const periodLabel = range.id === 'all' ? 'em todo o histórico' : `nos últimos ${range.label}`

  return (
    <div>
      {/* Período: o ÚNICO seletor da página, controla tudo o que abaixo diz
          "no período": funis, engagement, negócio, gráficos e o resumo
          exportado. Só a secção "agora" (estado atual da conta) fica de
          fora, e diz isso explicitamente no seu próprio título. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Período</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {TIME_RANGES.map(r => (
              <button
                key={r.id}
                onClick={() => setRange(r)}
                style={{
                  padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                  fontFamily: 'inherit', cursor: 'pointer', border: 'none',
                  background: range.id === r.id ? C.blue : C.bgAlt,
                  color: range.id === r.id ? '#fff' : C.muted,
                  transition: 'all 0.15s',
                }}
              >{r.label}</button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={handleCopySummary} style={{ padding: '5px 12px', borderRadius: 'var(--radius-full)', fontSize: 11, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${C.border}`, background: 'transparent', color: C.muted }}>
            Copiar resumo
          </button>
          <button onClick={handleExport} style={{ padding: '5px 12px', borderRadius: 'var(--radius-full)', fontSize: 11, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${C.border}`, background: 'transparent', color: C.muted }}>
            Exportar .md
          </button>
        </div>
      </div>

      {/* Hero: os 5 números que respondem "como vai o negócio" sem teres
          de ler mais nada. Maiores que os restantes de propósito, para
          não competirem visualmente com dados secundários. Ativação vem
          primeiro de propósito: é o número mais importante e mais mau
          (0,7% confirmado contra a BD), não deve ficar escondido a meio
          de uma grelha de cards todos iguais. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 28 }}>
        {[
          { label: 'Ativação', value: `${activationRate}%`, color: activationRate >= 20 ? C.green : activationRate >= 5 ? C.yellow : C.red, sub: `${activatedUserIds.size} de ${totalUsers} publicaram 3+ secções` },
          { label: 'Utilizadores', value: totalUsers, color: C.blue, sub: `+${newUsersMonth} no último mês` },
          { label: `Ativos ${periodLabel}`, value: activityStats?.active_range?.length ?? activeThisMonth, color: C.green, sub: `${activityStats?.sessions_range ?? 0} sessões` },
          { label: 'MRR real', value: `€${mrrEstimate.toFixed(2)}`, color: mrrEstimate > 0 ? C.green : C.muted, sub: `${paidUsers} assinante${paidUsers === 1 ? '' : 's'} a pagar a sério` },
          { label: 'Retenção mensal', value: `${retentionRate}%`, color: retentionRate > 30 ? C.green : retentionRate > 10 ? C.yellow : C.red, sub: retentionSnapshot ? `${retentionSnapshot.month_prior_returned}/${retentionSnapshot.month_prior_count} · snapshot ${retentionSnapshot.snapshot_date}` : 'a calcular...' },
          { label: 'Retenção semanal', value: `${retentionRateWeek}%`, color: retentionRateWeek > 30 ? C.green : retentionRateWeek > 10 ? C.yellow : C.red, sub: retentionSnapshot ? `${retentionSnapshot.week_cohort_returned}/${retentionSnapshot.week_cohort_count} · snapshot ${retentionSnapshot.snapshot_date}` : 'a calcular...' },
        ].map(k => (
          <div key={k.label} style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 14, padding: '20px 22px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>{k.label}</div>
            <div style={{ fontSize: 34, fontWeight: 400, color: k.color, letterSpacing: '-0.5px', lineHeight: 1, fontFamily: 'var(--font-heading)' }}>{k.value}</div>
            <div style={{ fontSize: 12, color: C.subtle, marginTop: 6 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ marginBottom: 20 }}>
        <SegmentedTabs size="compact" value={subTab} onChange={setSubTab} options={OVERVIEW_SUBTABS} />
      </div>

      {/* As 3 secções seguintes (Crescimento, Produto, Negócio) ficam cada
          uma dentro de um painel com borda, como os funis/gráficos mais
          abaixo já tinham. Antes eram só título+legenda soltos a flutuar
          sobre o fundo, sem nenhum contentor visual, o que destoava do
          resto da página e dava sensação de "tudo à solta". */}
      {/* Reorganizado por PERGUNTA, não por tipo de dado: cada separador
          junta o estado atual + o gráfico + o funil + a repartição que
          respondem à MESMA pergunta, em vez de separar "gráficos" e
          "funis" num bucket genérico sem ligação entre si. */}
      {subTab === 'crescimento' && <>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 2px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Crescimento · agora</h3>
        <p style={{ margin: '0 0 14px', fontSize: 11, color: C.subtle }}>Estado atual da conta. Não muda com o período acima, é sempre "agora".</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 12 }}>
          <StatCard icon={<User size={20} />} label="Utilizadores" value={totalUsers} color={C.blue} sub={`+${newUsersWeek} semana · +${newUsersMonth} mês`} />
          <StatCard icon={<Folder size={20} />} label="Projetos" value={totalProjects} color={C.green} sub={`+${newThisWeek} semana · ${usersWithoutProjects} sem projeto`} />
          <StatCard icon={<Star size={20} />} label="Score médio" value={avgScore} color={C.yellow} sub={`${scores.length} com score`} />
          <StatCard icon={<School size={20} />} label="Alunos de escola" value={planCounts.school + planCounts.school_pro} color={C.purple} sub={`${planCounts.school} Escola Plus · ${planCounts.school_pro} Escola Pro`} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
          <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Registos por semana</h3>
          <p style={{ margin: '0 0 10px', fontSize: 11, color: C.subtle }}>Últimas {numWeeks} semanas</p>
          <BarChart data={regWeeks} color={C.blue} height={110} />
        </div>
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
          <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Projetos por semana</h3>
          <p style={{ margin: '0 0 10px', fontSize: 11, color: C.subtle }}>Últimas {numWeeks} semanas</p>
          <BarChart data={projWeeks} color={C.green} height={110} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Por role</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {Object.entries(roleCounts).sort((a, b) => b[1] - a[1]).map(([role, count]) => (
              <MiniBar key={role} label={role} value={count} total={totalUsers} color={role === 'professor' ? C.green : role === 'empresa' ? C.yellow : C.blue} />
            ))}
          </div>
        </div>
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Por país</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {topCountries.length > 0 ? topCountries.map(([country, count]) => (
              <MiniBar key={country} label={country} value={count} total={totalUsers} color={C.blue} />
            )) : <span style={{ fontSize: 12, color: C.subtle }}>Sem dados ainda</span>}
          </div>
        </div>
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Origem (referrer)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {topReferrers.length > 0 ? topReferrers.map(([ref, count]) => (
              <MiniBar key={ref} label={ref} value={count} total={totalUsers} color={C.purple} />
            )) : <span style={{ fontSize: 12, color: C.subtle }}>Sem dados ainda</span>}
          </div>
        </div>
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Por UTM source</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {topUtmSources.length > 0 ? topUtmSources.map(([utm, count]) => (
              <MiniBar key={utm} label={utm} value={count} total={totalUsers} color={C.orange} />
            )) : <span style={{ fontSize: 12, color: C.subtle }}>Sem dados ainda, só regista a partir de agora</span>}
          </div>
        </div>
      </div>
      </>}

      {subTab === 'produto' && <>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 2px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Produto · agora</h3>
        <p style={{ margin: '0 0 14px', fontSize: 11, color: C.subtle }}>Uso real do que já está construído, não só criação de conta.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 12 }}>
          <StatCard icon={<BarChart2 size={20} />} label="Ativos (semana)" value={activeThisWeek} color={activeThisWeek > 0 ? C.green : C.red} sub={`${activeThisMonth} mês · ${neverActive} nunca`} />
          <StatCard
            icon={<Calendar size={20} />}
            label="Projetos com diário"
            value={journalRate !== null ? `${journalRate}%` : '…'}
            color={journalRate === null ? C.muted : journalRate >= 50 ? C.green : journalRate >= 20 ? C.yellow : C.red}
            sub={projectsWithJournal !== null ? `${projectsWithJournal} de ${totalProjects} projetos` : 'a carregar…'}
          />
          <StatCard icon={<Folder size={20} />} label="Com 3+ secções" value={activatedUserIds.size} color={activatedUserIds.size > 0 ? C.green : C.muted} sub="definição de ativação do CLAUDE.md" />
          <StatCard icon={<User size={20} />} label="Sem projeto nenhum" value={usersWithoutProjects} color={usersWithoutProjects > totalUsers * 0.5 ? C.red : C.muted} sub={`${Math.round((usersWithoutProjects / (totalUsers || 1)) * 100)}% da base`} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 16, marginBottom: 24, alignItems: 'start' }}>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Funil até ao primeiro projeto {periodLabel}</h3>
        <p style={{ margin: '0 0 18px', fontSize: 11, color: C.subtle }}>Onde as pessoas desistem entre entrar em "Criar projeto" e teres mesmo um projeto criado.</p>
        <FunnelFlow steps={[
          { label: 'Viram "Criar projeto"', value: novoViewed, icon: <Folder size={14} />, color: C.yellow },
          { label: 'Começaram a preencher', value: novoStarted, icon: <ArrowRight2 size={14} />, color: C.blue },
          { label: 'Criaram o projeto', value: projectCreated, icon: <Check size={14} />, color: C.green },
        ]} />
      </div>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px', opacity: loadingActivity ? 0.5 : 1, transition: 'opacity 0.15s' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Atividade diária</h3>
        <p style={{ margin: '0 0 10px', fontSize: 11, color: C.subtle }}>Users ativos / dia ({numDays} dias)</p>
        <SparkLine data={dauData} labels={dauLabels} color={C.green} height={100} />
      </div>
      </div>

      {/* Engagement/retenção: ações reais depois do login, não só "entrou".
          Sem isto, alguém com o separador aberto sem fazer nada aparecia
          igual a alguém a usar a app a sério. */}
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px', marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Engagement {periodLabel}</h3>
        <p style={{ margin: '0 0 18px', fontSize: 11, color: C.subtle }}>Ações reais depois do login, não logins em si. Um separador aberto sem fazer nada não conta aqui.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 14 }}>
          <StatCard icon={<BarChart2 size={20} />} label="Abriram o dashboard" value={dashboardViewed} color={C.blue} />
          <StatCard icon={<Folder size={20} />} label="Abriram um projeto" value={projectOpenedTotal} color={C.green} sub={`${projectOpenedOwn} próprio · ${projectOpenedOther} de outros`} />
          <StatCard icon={<Calendar size={20} />} label="Escreveram no diário" value={diaryEntryCreated} color={C.yellow} />
          <StatCard icon={<HelpCircle size={20} />} label="Usaram o Coach IA" value={coachMessageSent} color={C.purple} />
          <StatCard icon={<Copy size={20} />} label="Partilharam o link" value={projectShared} color={projectShared > 0 ? C.green : C.muted} onClick={shareRows.length > 0 ? () => setShowShares(o => !o) : undefined} />
          <StatCard icon={<Search size={20} />} label="Navegaram o Explorar" value={exploreViewed} color={C.blue} />
        </div>
      </div>

      {showShares && shareRows.length > 0 && (
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Partilhas de projetos {periodLabel}</h3>
          <p style={{ margin: '0 0 14px', fontSize: 11, color: C.subtle }}>"Aberto depois" conta qualquer visita real ao projeto (mesmo sem conta) nos 30 dias a seguir à partilha. Não prova que foi a pessoa a quem o link foi enviado, só que o projeto teve uma visita real depois.</p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
            <StatCard icon={<Copy size={18} />} label="Partilhas" value={shareRows.length} color={C.green} />
            <StatCard icon={<User size={18} />} label="Pessoas diferentes" value={uniqueSharers} color={C.blue} />
            <StatCard icon={<Folder size={18} />} label="Projetos diferentes" value={uniqueSharedProjects} color={C.purple} />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
            {Object.entries(sharesByContext).sort((a, b) => b[1] - a[1]).map(([ctx, count]) => (
              <span key={ctx} style={{ fontSize: 11, fontWeight: 600, padding: '5px 10px', borderRadius: 100, background: C.glassBorder, color: C.subtle }}>
                {SHARE_CONTEXT_LABELS[ctx] || ctx}: <span style={{ color: C.text, fontWeight: 700 }}>{count}</span>
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto' }}>
            {shareRows.slice(0, 100).map((r, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, padding: '6px 4px', borderBottom: i < shareRows.length - 1 ? `1px solid ${C.glassBorder}` : 'none' }}>
                <Avatar name={r.full_name || r.username || '?'} size={22} />
                <span
                  style={{ fontWeight: 600, color: C.text, cursor: r.username ? 'pointer' : 'default' }}
                  onClick={() => r.username && navigate(`/u/${r.username}`)}
                >
                  {r.full_name || r.username || 'Utilizador removido'}
                </span>
                <span style={{ color: C.subtle }}>partilhou</span>
                {r.project_slug ? (
                  <span
                    style={{ fontWeight: 600, color: C.blue, cursor: 'pointer' }}
                    onClick={() => navigate(`/projeto/${r.project_slug}`)}
                  >
                    {r.project_name || 'projeto'}
                  </span>
                ) : (
                  <span style={{ color: C.muted, fontStyle: 'italic' }}>projeto (anterior ao tracking)</span>
                )}
                {r.project_id && (
                  <span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 100, background: r.opened_after ? `${C.green}22` : `${C.muted}22`, color: r.opened_after ? C.green : C.muted }}>
                    {r.opened_after ? 'Aberto depois' : 'Sem abertura detetada'}
                  </span>
                )}
                <span style={{ marginLeft: r.project_id ? 0 : 'auto', fontSize: 11, color: C.muted }}>{SHARE_CONTEXT_LABELS[r.context] || r.context}</span>
                <span style={{ fontSize: 11, color: C.subtle, minWidth: 90, textAlign: 'right' }}>{new Date(r.created_at).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      </>}

      {subTab === 'negocio' && <>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
      <h3 style={{ margin: '0 0 2px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Negócio {periodLabel}</h3>
      <p style={{ margin: '0 0 14px', fontSize: 11, color: C.subtle }}>Assinantes e MRR são sempre "agora" (quem paga neste preciso momento); as restantes seguem o período escolhido acima.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 12 }}>
        <StatCard icon={<Star size={20} />} label="Assinantes reais" value={paidUsers} color={paidUsers > 0 ? C.green : C.muted} sub={`${realPlusCount} Plus · ${realProCount} Pro · pagam a sério`} onClick={paidUsers > 0 ? () => setShowSubscribers(o => !o) : undefined} />
        <StatCard icon={<Star size={20} />} label="MRR real" value={`€${mrrEstimate.toFixed(2)}`} color={mrrEstimate > 0 ? C.green : C.muted} sub="Preço de lista, sem promoções" />
        <StatCard icon={<Star size={20} />} label="Acesso Plus/Pro oferecido" value={grantedUsers} color={C.purple} sub="Professores e ofertas manuais, sem pagamento real" />
        <StatCard icon={<Star size={20} />} label="Subscrições novas" value={newSubsInRange} color={newSubsInRange > 0 ? C.green : C.muted} sub={periodLabel} />
        <StatCard icon={<Star size={20} />} label="Cancelamentos" value={churnedInRange} color={churnedInRange > 0 ? C.red : C.muted} sub={periodLabel} />
        <StatCard icon={<Star size={20} />} label="Receita cobrada" value={`€${revenueInRange.toFixed(2)}`} color={revenueInRange > 0 ? C.green : C.muted} sub={`Faturas pagas ${periodLabel}`} />
      </div>
      </div>

      {showSubscribers && realSubscribers.length > 0 && (
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 20px', marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Quem paga, dados reais (Stripe + Whop)</h3>
          {realSubscribers.map(u => (
            <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
              <Avatar name={u.full_name || u.username || '?'} size={22} color={PLAN_COLORS[resolvePlanId(u)]} />
              <span style={{ fontWeight: 600, color: C.text }}>{u.full_name || u.username || 'Utilizador removido'}</span>
              {u.email && <span style={{ color: C.subtle }}>{u.email}</span>}
              <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 700, color: PLAN_COLORS[resolvePlanId(u)] }}>{PLAN_LABELS[resolvePlanId(u)]}</span>
            </div>
          ))}
        </div>
      )}

      {/* Funil de ativação real (registo -> 1º projeto -> 3+ secções
          preenchidas -> partilha do link), a própria definição de
          "ativação" do CLAUDE.md. Pedido antes de otimizar conteúdo,
          paywall ou retenção: sem saber onde as pessoas desistem, qualquer
          otimização a jusante é às cegas. */}
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Ativação {periodLabel}</h3>
        <p style={{ margin: '0 0 18px', fontSize: 11, color: C.subtle }}>Registo → 1º projeto → 3+ secções preenchidas → partilhou o link. {medianActivationHours !== null ? `Tempo mediano até ativar: ${medianActivationHours < 1 ? `${Math.round(medianActivationHours * 60)}min` : `${medianActivationHours.toFixed(1)}h`}.` : 'Ainda ninguém ativou neste período.'}</p>
        <FunnelFlow steps={[
          { label: 'Registaram-se', value: signedUp, icon: <Check size={14} />, color: C.blue },
          { label: 'Criaram projeto', value: createdProject, icon: <Check size={14} />, color: C.yellow },
          { label: '3+ secções', value: activated, icon: <Check size={14} />, color: C.green },
          { label: 'Partilharam o link', value: sharedLink, icon: <Check size={14} />, color: C.red },
        ]} />
      </div>

      {/* Dois blocos, não um "funil" só: "Viram/clicaram no nudge" (banner
          do Dashboard, LimitNudgeBanner) e "Bateram num limite → checkout"
          (PlanGateModal, disparado em qualquer feature) são dois mecanismos
          independentes. Mostrá-los lado a lado como passos 1→2→3→4 dava
          números sem ligação real entre si (ex: 0 cliques no nudge e 37
          checkouts no mesmo período), confuso, apontado pelo Gustavo. */}
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Nudge do Dashboard {periodLabel}</h3>
        <p style={{ margin: '0 0 18px', fontSize: 11, color: C.subtle }}>O banner leve que aparece no Dashboard a quem está perto do limite. A % é a taxa de passagem entre passos.</p>
        <FunnelFlow steps={[
          { label: 'Viram o nudge', value: nudgeShown, icon: <Megaphone size={14} />, color: C.yellow },
          { label: 'Clicaram no nudge', value: nudgeClicked, icon: <Check size={14} />, color: C.blue },
        ]} />
      </div>

      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Limite atingido → checkout {periodLabel}</h3>
        <p style={{ margin: '0 0 18px', fontSize: 11, color: C.subtle }}>Do limite atingido em qualquer feature ao clique em pagar (Pricing ou pop-up de upgrade). "Clicaram em pagar" conta o clique, mesmo que o pedido falhe a meio; "Chegaram ao checkout" só conta quem recebeu mesmo a sessão de pagamento (Stripe ou Whop). Dados reais, não estimativa.</p>
        <FunnelFlow steps={[
          { label: 'Bateram num limite', value: usersAtLimit, onClick: usersAtLimit > 0 ? () => setShowLimitUsers(o => !o) : undefined, icon: <AlertTriangle size={14} />, color: C.red },
          { label: 'Clicaram em pagar', value: checkoutStarted, onClick: checkoutStarted > 0 ? () => setShowCheckoutUsers(o => !o) : undefined, icon: <Star size={14} />, color: C.yellow },
          { label: 'Chegaram ao checkout', value: checkoutRedirected, icon: <Check size={14} />, color: C.green },
        ]} />
        {showLimitUsers && usersAtLimitList.length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {usersAtLimitList.map(({ id, features, user }) => (
              <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                <Avatar name={user?.full_name || user?.username || '?'} size={22} />
                <span style={{ fontWeight: 600, color: C.text }}>{user?.full_name || user?.username || 'Utilizador removido'}</span>
                {user?.email && <span style={{ color: C.subtle }}>{user.email}</span>}
                <span style={{ marginLeft: 'auto', color: C.muted, fontSize: 11 }}>
                  {features.map(f => AI_FEATURE_LABELS[f] || f).join(', ')}
                </span>
              </div>
            ))}
          </div>
        )}
        {Object.keys(limitHitsByFeature).length > 0 && (
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${C.border}`, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: C.subtle, textTransform: 'uppercase', letterSpacing: 0.5, marginRight: 4 }}>Por feature</span>
            {Object.entries(limitHitsByFeature).sort((a, b) => b[1] - a[1]).map(([f, n]) => (
              <span key={f} style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, background: C.bgAlt, color: C.muted }}>
                {AI_FEATURE_LABELS[f] || f}: {n}
              </span>
            ))}
          </div>
        )}
        {showCheckoutUsers && (checkoutFunnel || []).length > 0 && (
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: C.subtle, textTransform: 'uppercase', letterSpacing: 0.5 }}>Quem clicou em pagar</span>
            {checkoutFunnel.map((row, i) => {
              // admin_get_checkout_funnel só devolve o essencial (nome,
              // feature, data, se pagou), o resto vem do que a página já
              // carrega noutro sítio (users/projects), para não depender de
              // mudar a assinatura dessa função outra vez (ficou presa no
              // cache do PostgREST da última vez, 2026-11-04).
              const u = usersById.get(row.user_id)
              const ownProjects = projects.filter(p => p.user_id === row.user_id && p.entry_kind === 'full')
              const projectCount = ownProjects.length
              const bestScore = ownProjects.length ? Math.max(...ownProjects.map(p => p.score || 0)) : 0
              const daysOld = u?.created_at ? Math.floor((now - new Date(u.created_at).getTime()) / 86400000) : null
              const lastLogin = u?.auth_last_sign_in || u?.last_active_at
              const daysSinceLogin = lastLogin ? Math.floor((now - new Date(lastLogin).getTime()) / 86400000) : null
              const hasRealWork = projectCount > 0 && bestScore >= 30
              // "Vale a pena contactar": ainda ativo (entrou há <=14 dias) e
              // tem trabalho real feito (não só uma conta criada e nada mais).
              // Não é suposto substituir o julgamento, é só destacar quem tem
              // mais probabilidade de responder a um contacto direto.
              const worthContacting = !row.completed && daysSinceLogin !== null && daysSinceLogin <= 14 && hasRealWork
              const trackedForRedirect = new Date(row.created_at).getTime() >= CHECKOUT_REDIRECT_TRACKING_SINCE
              const reached = reachedStripe(row)
              return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '6px 0', borderBottom: i < checkoutFunnel.length - 1 ? `1px solid ${C.border}` : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                  <Avatar name={row.full_name || row.username || '?'} size={22} />
                  <span style={{ fontWeight: 600, color: C.text }}>{row.full_name || row.username || 'Utilizador removido'}</span>
                  <span style={{ color: C.subtle, fontSize: 11 }}>{AI_FEATURE_LABELS[row.feature] || row.feature || '—'}</span>
                  <span style={{ color: C.subtle, fontSize: 11 }}>{new Date(row.created_at).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}</span>
                  {worthContacting && (
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: 'var(--color-warning-subtle)', color: 'var(--color-warning)' }}>
                      Vale a pena contactar
                    </span>
                  )}
                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, padding: '3px 9px', borderRadius: 99,
                      background: !trackedForRedirect ? C.bgAlt : reached ? C.bgAlt : 'var(--color-warning-subtle)',
                      color: !trackedForRedirect ? C.subtle : reached ? C.muted : 'var(--color-warning)',
                    }}>
                      {!trackedForRedirect ? 'Sem dado (anterior a 4/11)' : reached ? 'Chegou ao checkout' : 'Não chegou ao checkout'}
                    </span>
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, padding: '3px 9px', borderRadius: 99,
                      background: row.completed ? 'var(--color-success-subtle, rgba(34,197,94,0.15))' : C.bgAlt,
                      color: row.completed ? 'var(--color-success, #22c55e)' : C.muted,
                    }}>
                      {row.completed ? 'Pagou' : 'Não completou'}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10.5, color: C.subtle, paddingLeft: 32, flexWrap: 'wrap' }}>
                  {u?.email && <span>{u.email}</span>}
                  {daysOld !== null && <span>conta há {daysOld === 0 ? 'hoje' : `${daysOld}d`}</span>}
                  <span>{daysSinceLogin === null ? 'nunca voltou a entrar' : daysSinceLogin === 0 ? 'entrou hoje' : `entrou há ${daysSinceLogin}d`}</span>
                  <span>{projectCount} projeto{projectCount === 1 ? '' : 's'}{bestScore ? ` (melhor: ${bestScore})` : ''}</span>
                  <span>plano atual: <strong style={{ color: C.text }}>{PLAN_LABELS[u?.plan] || u?.plan || 'free'}</strong></span>
                </div>
              </div>
              )
            })}
          </div>
        )}
      </div>

      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '18px 20px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Custo de IA por utilizador {periodLabel}</h3>
        <p style={{ margin: '0 0 14px', fontSize: 11, color: C.subtle }}>Quem gasta mais em IA este mês, custo real (dólares), não estimativa. Serve para ver se algum limite de plano está perto de dar prejuízo a sério, não só na teoria.</p>
        {(aiCostByUser || []).length === 0 ? (
          <p style={{ margin: 0, fontSize: 12, color: C.subtle }}>Sem custos registados neste período.</p>
        ) : (
          <>
            <div
              onClick={() => setShowAiCostUsers(o => !o)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12.5, color: C.text, fontWeight: 600 }}
            >
              Top {Math.min(20, aiCostByUser.length)} por custo total ($
              {aiCostByUser.reduce((s, r) => s + Number(r.total_usd || 0), 0).toFixed(2)} no total)
              <span style={{ color: C.subtle, fontWeight: 400 }}>{showAiCostUsers ? '▲' : '▼'}</span>
            </div>
            {showAiCostUsers && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {aiCostByUser.map((row, i) => {
                  const u = usersById.get(row.user_id)
                  const daysOld = u?.created_at ? Math.floor((now - new Date(u.created_at).getTime()) / 86400000) : null
                  const perFeature = (aiCostBreakdown || [])
                    .filter(b => b.user_id === row.user_id)
                    .sort((a, b) => Number(b.calls) - Number(a.calls))
                  const topFeature = perFeature[0]
                  const isOpen = expandedAiCostUsers.has(row.user_id)
                  return (
                  <div key={row.user_id || i} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 0', borderBottom: i < aiCostByUser.length - 1 ? `1px solid ${C.border}` : 'none' }}>
                    <div
                      onClick={() => setExpandedAiCostUsers(prev => {
                        const next = new Set(prev)
                        if (next.has(row.user_id)) next.delete(row.user_id); else next.add(row.user_id)
                        return next
                      })}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, cursor: 'pointer' }}
                    >
                      <Avatar name={row.full_name || row.username || '?'} size={20} />
                      <span style={{ fontWeight: 600, color: C.text }}>{row.full_name || row.username || 'Utilizador removido'}</span>
                      <span style={{ color: C.subtle, fontSize: 11 }}>{PLAN_LABELS[row.plan] || row.plan}</span>
                      {topFeature && (
                        <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 99, background: C.bgAlt, color: C.muted }}>
                          mais usado: {AI_FEATURE_LABELS[topFeature.feature] || topFeature.feature} ({topFeature.calls}x)
                        </span>
                      )}
                      <span style={{ marginLeft: 'auto', fontWeight: 700, color: C.text }}>${Number(row.total_usd).toFixed(3)}</span>
                      <span style={{ color: C.subtle, fontSize: 10 }}>{isOpen ? '▲' : '▼'}</span>
                    </div>
                    {isOpen && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingLeft: 30 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10.5, color: C.subtle, flexWrap: 'wrap' }}>
                          {u?.email && <span>{u.email}</span>}
                          {daysOld !== null && <span>conta há {daysOld === 0 ? 'hoje' : `${daysOld}d`}</span>}
                          <span>{row.calls} chamada{Number(row.calls) === 1 ? '' : 's'} no total</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {perFeature.map(f => (
                            <div key={f.feature} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: C.text }}>
                              <span style={{ flex: '0 0 160px' }}>{AI_FEATURE_LABELS[f.feature] || f.feature}</span>
                              <span style={{ color: C.subtle }}>{f.calls}x</span>
                              <span style={{ marginLeft: 'auto', color: C.subtle }}>${Number(f.total_usd).toFixed(3)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
      </>}

      {subTab === 'pessoas' && <>
      {/* Bottom row: projects + users */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 24 }}>
        {/* Recent projects */}
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '20px 22px' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 12, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Projetos recentes</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {recentProjects.map(p => (
              <div
                key={p.id}
                onClick={() => p.slug && navigate(`/projeto/${p.slug}`)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: p.slug ? 'pointer' : 'default', padding: 4, margin: -4, borderRadius: 8 }}
                onMouseEnter={e => { if (p.slug) e.currentTarget.style.background = C.bgAlt }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 8, background: C.bgAlt, border: `1px solid ${C.border}`, overflow: 'hidden', flexShrink: 0 }}>
                  {p.cover_url
                    ? <img src={p.cover_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Folder size={16} color={C.muted} /></div>
                  }
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: C.subtle }}>{p.creator_name || '—'}</div>
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.blue }}>{p.score || 0}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Users list with sort */}
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 12, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>
              Utilizadores <span style={{ color: C.subtle, fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>· a mostrar {sortedUsers.length} de {filteredUsersCount}</span>
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ position: 'relative' }}>
                <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: C.muted }} />
                <input
                  placeholder="Procurar…"
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  style={{
                    width: 120, padding: '5px 8px 5px 26px', borderRadius: 6,
                    border: `1px solid ${C.border}`, background: C.bgAlt,
                    color: C.text, fontSize: 11, fontFamily: 'inherit', outline: 'none',
                  }}
                />
              </div>
              <Select value={sort} onChange={setSort} options={SORT_OPTIONS.map(o => ({ value: o.id, label: o.label }))}
                inputStyle={{ padding: '5px 24px 5px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bgAlt, fontSize: 11 }} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            <Select value={filterRole} onChange={setFilterRole}
              options={[{ value: 'all', label: 'Todos os cargos' }, ...Object.keys(roleCounts).sort().map(r => ({ value: r, label: `${ROLE_LABELS[r] || r} (${roleCounts[r]})` }))]}
              inputStyle={{ padding: '5px 24px 5px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bgAlt, fontSize: 11, minWidth: 120 }} />
            <Select value={filterAccountType} onChange={setFilterAccountType}
              options={[{ value: 'all', label: 'Individual e escola' }, { value: 'individual', label: 'Individual' }, { value: 'school', label: 'Conta de escola' }]}
              inputStyle={{ padding: '5px 24px 5px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bgAlt, fontSize: 11, minWidth: 120 }} />
            <Select value={filterOccupation} onChange={setFilterOccupation}
              options={[{ value: 'all', label: 'Todas as categorias' }, ...occupationOptions.map(([o, n]) => ({ value: o, label: `${o} (${n})` }))]}
              inputStyle={{ padding: '5px 24px 5px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bgAlt, fontSize: 11, minWidth: 150 }} />
            {(filterRole !== 'all' || filterAccountType !== 'all' || filterOccupation !== 'all') && (
              <button
                onClick={() => { setFilterRole('all'); setFilterAccountType('all'); setFilterOccupation('all') }}
                style={{ padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: 'none', background: 'transparent', color: C.blue }}
              >Limpar filtros</button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {sortedUsers.map(u => {
              const regDate = new Date(u.created_at)
              const diffH = Math.floor((now - regDate) / 3600000)
              // "Online agora" com janela de 1h dizia isso de alguém que já
              // tinha saído há 55 minutos — 10 min é o que se espera de um
              // indicador "agora" a sério. lastSeenMin alimenta o rótulo em
              // minutos, não só horas, para essa primeira hora não ficar
              // tudo arredondado a "ativo há 0h".
              const lastSeenMin = u.last_active_at ? Math.floor((now - new Date(u.last_active_at)) / 60000) : null
              const lastSeenH = lastSeenMin !== null ? Math.floor(lastSeenMin / 60) : null
              const isOnline = lastSeenMin !== null && lastSeenMin < 10
              const referrerDomain = u.signup_referrer ? u.signup_referrer.replace(/^https?:\/\//, '').split('/')[0] : null
              const pc = projectCountMap[u.id] || 0

              const fmtDate = (d) => {
                if (!d) return null
                const dt = new Date(d)
                return dt.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' }) + ' ' + dt.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
              }

              const lastActiveLabel = u.last_active_at ? (() => {
                if (lastSeenMin < 10) return 'online agora'
                if (lastSeenMin < 60) return `ativo há ${lastSeenMin}min`
                if (lastSeenH < 24) return `ativo há ${lastSeenH}h`
                return fmtDate(u.last_active_at)
              })() : 'nunca entrou'

              const lastActiveColor = !u.last_active_at ? C.red : isOnline ? C.green : lastSeenH < 24 ? C.green : lastSeenH < 168 ? C.yellow : C.subtle

              return (
                <div
                  key={u.id}
                  onClick={() => u.username && navigate(`/u/${u.username}`)}
                  style={{
                    display: 'flex', alignItems: 'stretch', gap: 10, padding: '10px 12px',
                    background: C.card, border: `1px solid ${isOnline ? 'var(--color-success-subtle)' : diffH < 24 ? 'var(--color-primary-subtle)' : C.border}`,
                    borderRadius: 8, cursor: u.username ? 'pointer' : 'default',
                  }}
                >
                  <div style={{ position: 'relative', alignSelf: 'center' }}>
                    <Avatar name={u.full_name || u.username} color={u.is_admin ? 'var(--color-accent)' : 'var(--color-primary)'} size={36} />
                    {isOnline && <div style={{ position: 'absolute', bottom: 0, right: 0, width: 10, height: 10, borderRadius: '50%', background: C.green, border: '2px solid var(--color-surface)' }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{u.full_name || u.username || 'Sem nome'}</span>
                      {u.role && u.role !== 'aluno' && (
                        <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: u.role === 'professor' ? C.greenSoft : C.purpleSoft, color: u.role === 'professor' ? C.green : C.purple }}>{u.role}</span>
                      )}
                      {u.account_type === 'school' && <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: C.greenSoft, color: C.green }}>{u._orgName || 'escola'}</span>}
                      {u.occupation && <span style={{ fontSize: 9, fontWeight: 600, padding: '1px 5px', borderRadius: 4, background: C.bgAlt, color: C.subtle, border: `1px solid ${C.border}` }}>{u.occupation}</span>}
                      {diffH < 48 && <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: C.blueSoft, color: C.blue }}>novo</span>}
                      {u._orphan && <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: C.yellowSoft, color: C.yellow }}>sem perfil</span>}
                      {!u._orphan && pc === 0 && diffH > 48 && <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: C.redSoft, color: C.red }}>sem projeto</span>}
                    </div>
                    <div style={{ fontSize: 11, color: C.subtle, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.email || '—'}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, flexWrap: 'wrap' }}>
                      {u.signup_country && (
                        <span style={{ fontSize: 10, color: C.subtle, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                          <MapPin size={8} />{[u.signup_city, u.signup_country].filter(Boolean).join(', ')}
                        </span>
                      )}
                      {referrerDomain && <span style={{ fontSize: 10, color: C.subtle }}>via {referrerDomain}</span>}
                      {u.signup_utm_source && <span style={{ fontSize: 10, color: C.subtle }}>utm:{u.signup_utm_source}</span>}
                      {u.school && <span style={{ fontSize: 10, color: C.subtle }}>{u.school}</span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3, minWidth: 100 }}>
                    <span style={{ fontSize: 10, color: lastActiveColor, fontWeight: isOnline ? 700 : 500 }}>
                      {isOnline && '● '}{lastActiveLabel}
                    </span>
                    {pc > 0 && <span style={{ fontSize: 10, color: C.blue }}>{pc} projeto{pc > 1 ? 's' : ''}</span>}
                    {sort === 'usage' && loginCountMap[u.id] > 0 && <span style={{ fontSize: 10, color: C.yellow }}>{loginCountMap[u.id]} dia{loginCountMap[u.id] > 1 ? 's' : ''} ativo{loginCountMap[u.id] > 1 ? 's' : ''}</span>}
                    <span style={{ fontSize: 10, color: C.subtle }}>registado {fmtDate(u.created_at)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      </>}
    </div>
  )
}

// ─── USERS TAB ──────────────────────────────────────────────
const ROLE_LABELS = { aluno: 'Individual', professor: 'Professor', recrutador: 'Recrutador', empresa: 'Empresa' }

const USER_PLAN_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'free', label: 'Grátis' },
  { id: 'plus', label: 'Plus' },
  { id: 'pro', label: 'Pro' },
  { id: 'school', label: 'Escola' },
]

// Kebab de ações: um botão "Eliminar" sempre visível ao lado de "Reset
// password" dá-lhe o mesmo peso visual de uma ação de rotina — e numa lista
// com dezenas de linhas é um clique errado à espera de acontecer. Trancado
// atrás de um menu, continua a um clique de distância mas exige intenção.
function RowMenu({ items }) {
  const [open, setOpen] = useState(false)
  const ref = useCallback(node => {
    if (!node) return
    function onDocClick(e) { if (!node.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="Mais ações"
        style={{
          width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: open ? C.bgAlt : 'transparent', border: `1px solid ${open ? C.borderBright : C.border}`,
          borderRadius: 7, color: C.muted, cursor: 'pointer', fontSize: 16, fontWeight: 700, lineHeight: 1,
          fontFamily: 'inherit',
        }}
      >⋯</button>
      {open && (
        <div style={{
          position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 10,
          background: C.card, border: `1px solid ${C.borderBright}`, borderRadius: 10,
          padding: 4, minWidth: 168, boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
        }}>
          {items.map((it, i) => (
            <button
              key={i}
              onClick={() => { setOpen(false); it.onClick() }}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                background: 'transparent', border: 'none', borderRadius: 6,
                padding: '8px 10px', fontSize: 12.5, fontWeight: 600,
                color: it.danger ? C.red : C.text, cursor: 'pointer', fontFamily: 'inherit',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = it.danger ? C.redSoft : C.bgAlt }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

const usersTabCols = '38px minmax(180px,2fr) 90px 90px 130px 40px'

// Esta lista pode ter 1500+ utilizadores. Sem paginação, cada busca ou
// filtro renderizava a lista toda de uma vez (DOM gigante, scroll lento).
// Reposta a 50 sempre que o conjunto filtrado muda, não só ao montar.
const USERS_TAB_PAGE_SIZE = 50
const USERS_TAB_SORTS = [
  { id: 'newest', label: 'Mais recente' },
  { id: 'oldest', label: 'Mais antigo' },
  { id: 'projects', label: 'Mais projetos' },
  { id: 'noprojects', label: 'Sem projetos' },
  { id: 'name', label: 'Nome (A-Z)' },
  { id: 'active_days', label: 'Mais vindas à plataforma' },
  { id: 'streak', label: 'Maior streak semanal de diário' },
  { id: 'tracking', label: 'Mais semanas de acompanhamento' },
  { id: 'entries', label: 'Mais entradas escritas no diário' },
]

function UsersTab({ users, projects, onToggleAdmin, onDeleteUser, onChangeRole, onResetPassword }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [planFilter, setPlanFilter] = useState('all')
  const [sort, setSort] = useState('newest')
  const [visibleCount, setVisibleCount] = useState(USERS_TAB_PAGE_SIZE)
  const [confirm, setConfirm] = useState(null)

  // "Vindas à plataforma" = dias distintos com login (activity_log, 1 por
  // dia, já deduplicado a nível de BD desde 203). "Semanas de acompanhamento"
  // e entradas do diário vêm de admin_get_journal_stats (migração 261,
  // pedido do Gustavo 18/11), agregadas aqui por utilizador a partir dos
  // projetos próprios (fica o máximo de semanas entre os projetos, e a soma
  // das entradas de todos). RLS de project_journal_entries e activity_log
  // bloqueia o admin num select direto, daí as RPCs.
  //
  // "Maior streak semanal" usava profiles.weekly_checkin_streak, que não é
  // um streak de atividade: sobe a cada email de reativação ignorado e zera
  // quando a pessoa volta (send-weekly-checkin). Confirmado a 2/12 que os
  // utilizadores no topo desse ranking eram as contas mais mortas (meses
  // sem entrar), o oposto do que o nome dava a entender. admin_get_weekly_
  // activity_streak (migração 283) calcula o streak real: semanas
  // consecutivas com entrada no diário, mesmo critério do computeWeekStreak
  // usado no dashboard do próprio utilizador.
  const [activityStats, setActivityStats] = useState(null)
  const [journalStats, setJournalStats] = useState(null)
  const [weeklyStreakMap, setWeeklyStreakMap] = useState({})
  useEffect(() => {
    let cancelled = false
    supabase.rpc('admin_get_activity_stats', { p_days: 9999 }).then(({ data }) => {
      if (!cancelled) setActivityStats(data)
    })
    supabase.rpc('admin_get_journal_stats').then(({ data }) => {
      if (!cancelled) {
        const map = {}
        ;(data || []).forEach(r => { map[r.project_id] = r })
        setJournalStats(map)
      }
    })
    supabase.rpc('admin_get_weekly_activity_streak').then(({ data }) => {
      if (!cancelled) {
        const map = {}
        ;(data || []).forEach(r => { map[r.user_id] = r.streak_weeks })
        setWeeklyStreakMap(map)
      }
    })
    return () => { cancelled = true }
  }, [])
  const loginCountMap = activityStats?.login_counts || {}
  const journalMap = journalStats || {}

  // Só entry_kind === 'full' conta como projeto a sério (mesmo critério já
  // usado nas outras abas). Sem este filtro, ficheiros soltos da Biblioteca
  // (logótipos, marca, etc.) inflacionavam a contagem aqui, ao contrário do
  // separador "Projetos", que já filtrava certo (bug apanhado pelo
  // Gustavo, 14/12, ao comparar "Joy Pereira" nos dois sítios: 5 aqui, 1 lá).
  const projectCount = {}
  const userTracking = {} // semanas de acompanhamento, melhor projeto de cada
  const userEntries = {} // { total, user, ai } somado por todos os projetos
  projects.filter(p => p.entry_kind === 'full').forEach(p => {
    if (!p.user_id) return
    projectCount[p.user_id] = (projectCount[p.user_id] || 0) + 1
    const js = journalMap[p.id]
    if (!js) return
    userTracking[p.user_id] = Math.max(userTracking[p.user_id] || 0, js.active_weeks || 0)
    const prev = userEntries[p.user_id] || { total: 0, user: 0, ai: 0 }
    userEntries[p.user_id] = {
      total: prev.total + (js.entry_count || 0),
      user: prev.user + (js.user_count || 0),
      ai: prev.ai + (js.ai_count || 0),
    }
  })

  const filteredAll = users.filter(u => {
    const q = search.toLowerCase()
    const matchesSearch = !q || (
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    )
    const matchesPlan = planFilter === 'all' || resolvePlanId(u) === planFilter
    return matchesSearch && matchesPlan
  }).sort((a, b) => {
    if (sort === 'oldest') return new Date(a.created_at) - new Date(b.created_at)
    if (sort === 'projects') return (projectCount[b.id] || 0) - (projectCount[a.id] || 0)
    if (sort === 'noprojects') return (projectCount[a.id] || 0) - (projectCount[b.id] || 0)
    if (sort === 'name') return (a.full_name || a.username || '').localeCompare(b.full_name || b.username || '')
    if (sort === 'active_days') return (loginCountMap[b.id] || 0) - (loginCountMap[a.id] || 0)
    if (sort === 'streak') return (weeklyStreakMap[b.id] || 0) - (weeklyStreakMap[a.id] || 0)
    if (sort === 'tracking') return (userTracking[b.id] || 0) - (userTracking[a.id] || 0)
    if (sort === 'entries') return (userEntries[b.id]?.total || 0) - (userEntries[a.id]?.total || 0)
    return new Date(b.created_at) - new Date(a.created_at)
  })
  // users já vem ordenado por created_at desc do servidor. sort client-
  // side só reordena, nunca perde ninguém, nenhuma query nova.
  useEffect(() => { setVisibleCount(USERS_TAB_PAGE_SIZE) }, [search, planFilter, sort])
  const filtered = filteredAll.slice(0, visibleCount)

  return (
    <div>
      {confirm && (
        <ConfirmModal
          title={
            confirm.type === 'delete' ? 'Eliminar utilizador?' :
            confirm.type === 'makeAdmin' ? 'Tornar administrador?' :
            confirm.type === 'changeRole' ? 'Trocar cargo?' :
            confirm.type === 'resetPassword' ? 'Enviar reset de password?' :
            'Revogar administrador?'
          }
          body={
            confirm.type === 'delete'
            ? `Vais eliminar permanentemente a conta de "${confirm.user.full_name || confirm.user.username}". Esta ação não pode ser desfeita.`
            : confirm.type === 'makeAdmin'
            ? `"${confirm.user.full_name || confirm.user.username}" terá acesso total ao painel de administração.`
            : confirm.type === 'changeRole'
            ? `O cargo de "${confirm.user.full_name || confirm.user.username}" passa de ${ROLE_LABELS[confirm.user.role] || confirm.user.role} para ${ROLE_LABELS[confirm.newRole]}.`
            : confirm.type === 'resetPassword'
            ? `Vai ser enviado um email de reset de password para ${confirm.user.email}.`
            : `Revogar os privilégios de admin de "${confirm.user.full_name || confirm.user.username}"?`
          }
          danger={confirm.type === 'delete'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm.type === 'delete') onDeleteUser(confirm.user.id)
            else if (confirm.type === 'changeRole') onChangeRole(confirm.user.id, confirm.newRole)
            else if (confirm.type === 'resetPassword') onResetPassword(confirm.user.email)
            else onToggleAdmin(confirm.user.id, confirm.type === 'makeAdmin')
            setConfirm(null)
          }}
        />
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Pesquisar por nome, username ou email…"
          style={{
            flex: '1 1 260px', background: C.card, border: `1px solid ${C.border}`,
            borderRadius: 10, padding: '10px 14px', color: C.text, fontSize: 14,
            outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
          }}
        />
        <div style={{ display: 'flex', gap: 4, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 4 }}>
          {USER_PLAN_FILTERS.map(f => (
            <button
              key={f.id}
              onClick={() => setPlanFilter(f.id)}
              style={{
                background: planFilter === f.id ? C.blue : 'transparent',
                color: planFilter === f.id ? '#fff' : C.muted,
                border: 'none', borderRadius: 7, padding: '6px 12px', fontSize: 12, fontWeight: 600,
                cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
              }}
            >{f.label}</button>
          ))}
        </div>
        <Select value={sort} onChange={setSort} options={USERS_TAB_SORTS.map(o => ({ value: o.id, label: o.label }))}
          inputStyle={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '8px 26px 8px 10px', fontSize: 12 }} />
      </div>

      <div style={{ fontSize: 12, color: C.subtle, marginBottom: 10 }}>
        a mostrar {filtered.length} de {filteredAll.length}{planFilter !== 'all' || search ? ` (${users.length} no total)` : ''}
      </div>

      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, overflowX: 'auto', overflowY: 'hidden' }}>
        <div style={{ minWidth: 620 }}>
        <div style={{
          display: 'grid', gridTemplateColumns: usersTabCols, gap: 14, alignItems: 'center',
          padding: '10px 16px', borderBottom: `1px solid ${C.border}`,
          fontSize: 10, fontWeight: 700, color: C.subtle, textTransform: 'uppercase', letterSpacing: 0.5,
        }}>
          <span></span>
          <span>Utilizador</span>
          <span style={{ textAlign: 'center' }}>Projetos</span>
          <span>Registo</span>
          <span>Cargo</span>
          <span></span>
        </div>

        {filtered.length === 0 && (
          <div style={{ textAlign: 'center', color: C.muted, padding: '40px 0', fontSize: 14 }}>Nenhum utilizador encontrado</div>
        )}

        {filtered.map((u, i) => {
          const name = u.full_name || u.username || 'Sem nome'
          const pCount = projectCount[u.id] || 0
          const joined = u.created_at ? new Date(u.created_at).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
          const plan = resolvePlanId(u)
          return (
            <div key={u.id} style={{
              display: 'grid', gridTemplateColumns: usersTabCols, gap: 14, alignItems: 'center',
              padding: '11px 16px',
              background: u.banned_at ? C.redSoft : (i % 2 === 1 ? C.bgAlt : 'transparent'),
              borderBottom: i === filtered.length - 1 ? 'none' : `1px solid ${C.border}`,
            }}>
              <div
                onClick={() => u.username && navigate(`/u/${u.username}`)}
                style={{ cursor: u.username ? 'pointer' : 'default' }}
              >
                <Avatar name={name} color={u.is_admin ? 'var(--color-accent)' : 'var(--color-primary)'} size={30} />
              </div>

              <div
                onClick={() => u.username && navigate(`/u/${u.username}`)}
                style={{ minWidth: 0, cursor: u.username ? 'pointer' : 'default' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
                  {u.is_admin && <Shield size={12} color={C.purple} />}
                  {plan !== 'free' && <Badge color={PLAN_COLORS[plan] || C.blue}>{PLAN_LABELS[plan] || plan}</Badge>}
                  {u.banned_at && <Badge color={C.red}>Banido</Badge>}
                </div>
                <div style={{ fontSize: 11.5, color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.email || (u.username ? `@${u.username}` : '—')}</div>
                {sort === 'active_days' && loginCountMap[u.id] > 0 && (
                  <span style={{ fontSize: 10, color: C.yellow }}>{loginCountMap[u.id]} dia{loginCountMap[u.id] > 1 ? 's' : ''} ativo{loginCountMap[u.id] > 1 ? 's' : ''}</span>
                )}
                {sort === 'streak' && weeklyStreakMap[u.id] > 0 && (
                  <span style={{ fontSize: 10, color: C.yellow }}>streak de {weeklyStreakMap[u.id]} semana{weeklyStreakMap[u.id] > 1 ? 's' : ''} de diário</span>
                )}
                {sort === 'tracking' && userTracking[u.id] > 0 && (
                  <span style={{ fontSize: 10, color: C.yellow }}>{userTracking[u.id]} semana{userTracking[u.id] > 1 ? 's' : ''} de acompanhamento</span>
                )}
                {sort === 'entries' && userEntries[u.id]?.total > 0 && (
                  <span style={{ fontSize: 10, color: C.yellow }}>{userEntries[u.id].total} entrada{userEntries[u.id].total > 1 ? 's' : ''} ({userEntries[u.id].user} do utilizador, {userEntries[u.id].ai} da IA)</span>
                )}
              </div>

              <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, color: C.text }}>{pCount}</div>

              <div style={{ fontSize: 12, color: C.muted }}>{joined}</div>

              <Select value={u.role || 'aluno'} onChange={v => setConfirm({ type: 'changeRole', user: u, newRole: v })}
                options={Object.entries(ROLE_LABELS).map(([id, label]) => ({ value: id, label }))}
                inputStyle={{ background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 7, padding: '5px 22px 5px 8px', fontSize: 11.5, fontWeight: 600 }} />

              <RowMenu items={[
                { label: 'Reset password', onClick: () => setConfirm({ type: 'resetPassword', user: u }) },
                u.is_admin
                  ? { label: 'Revogar Admin', onClick: () => setConfirm({ type: 'revokeAdmin', user: u }) }
                  : { label: 'Tornar Admin', onClick: () => setConfirm({ type: 'makeAdmin', user: u }) },
                { label: 'Eliminar utilizador', danger: true, onClick: () => setConfirm({ type: 'delete', user: u }) },
              ]} />
            </div>
          )
        })}
        </div>
      </div>

      {visibleCount < filteredAll.length && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button
            onClick={() => setVisibleCount(v => v + USERS_TAB_PAGE_SIZE)}
            style={{ padding: '8px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${C.border}`, background: C.card, color: C.muted }}
          >Carregar mais ({filteredAll.length - visibleCount} restantes)</button>
        </div>
      )}
    </div>
  )
}


/* ══════════════════════════════════════════════════════════════════════════
   FINANÇAS
   ──────────────────────────────────────────────────────────────────────────
   Regra desta página: nada aqui é estimado. A receita vem de faturas
   realmente pagas (billing_events), o custo de IA vem dos tokens que a API
   devolveu em cada chamada (ai_costs), e os custos fixos são introduzidos à
   mão porque são faturas de terceiros que a base de dados não pode saber.

   Consequência honesta: o painel começa vazio. O registo de custos e de
   pagamentos só existe desde 8 de setembro de 2026 — não há forma de
   recuperar o que foi gasto antes disso.
   ══════════════════════════════════════════════════════════════════════════ */
function FinanceTab() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [costs, setCosts] = useState([])
  const [novoNome, setNovoNome] = useState('')
  const [novoValor, setNovoValor] = useState('')
  const [range, setRange] = useState('mes')

  const since = useMemo(() => {
    const d = new Date()
    if (range === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1).toISOString()
    if (range === '90') return new Date(Date.now() - 90 * 86400000).toISOString()
    return new Date(2020, 0, 1).toISOString()
  }, [range])

  const load = useCallback(async () => {
    setLoading(true)
    const [{ data: sum }, { data: fx }] = await Promise.all([
      supabase.rpc('admin_get_finance_summary', { p_since: since }),
      supabase.from('fixed_costs').select('*').eq('active', true).order('amount_eur', { ascending: false }),
    ])
    setData(sum || null)
    setCosts(fx || [])
    setLoading(false)
  }, [since])

  useEffect(() => { load() }, [load])

  async function addCost() {
    const valor = parseFloat(String(novoValor).replace(',', '.'))
    if (!novoNome.trim() || !Number.isFinite(valor)) return
    await supabase.from('fixed_costs').insert({ name: novoNome.trim(), amount_eur: valor })
    setNovoNome(''); setNovoValor('')
    load()
  }

  async function removeCost(id) {
    await supabase.from('fixed_costs').update({ active: false }).eq('id', id)
    load()
  }

  if (loading) return <p style={{ fontSize: 13, color: C.muted }}>A carregar…</p>
  if (!data) return <p style={{ fontSize: 13, color: C.red }}>Sem acesso aos dados financeiros.</p>

  // Conversão só para pôr receita (EUR) e custo de IA (USD) na mesma conta.
  const USD_EUR = 0.92
  const receita = Number(data.revenue_eur || 0)
  const custoIA = Number(data.ai_cost_usd || 0) * USD_EUR
  const custoFixo = Number(data.fixed_cost_eur || 0)
  const resultado = receita - custoIA - custoFixo
  // Mesmo bug do MRR do Overview: preços hardcoded (4,99/9,99) desatualizados
  // em relação aos reais (8,99/17,99, ver src/lib/plans.js). Lido de getPlan.
  const plusPrice = parseFloat(getPlan('plus').priceLabel.replace('€', '').replace(',', '.'))
  const proPrice = parseFloat(getPlan('pro').priceLabel.replace('€', '').replace(',', '.'))
  const mrr = Number(data.paying_plus || 0) * plusPrice + Number(data.paying_pro || 0) * proPrice
  const porFeature = Array.isArray(data.ai_by_feature) ? data.ai_by_feature : []

  return (
    <div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
        {[['mes', 'Este mês'], ['90', '90 dias'], ['tudo', 'Tudo']].map(([id, label]) => (
          <button key={id} onClick={() => setRange(id)} style={{
            padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 600, fontFamily: 'inherit',
            cursor: 'pointer', border: 'none',
            background: range === id ? C.blue : C.bgAlt, color: range === id ? '#fff' : C.muted,
          }}>{label}</button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 14, marginBottom: 24 }}>
        <StatCard icon={<Star size={20} />} label="Receita recebida" value={`€${receita.toFixed(2)}`} color={receita > 0 ? C.green : C.muted} sub={`${data.payments || 0} faturas pagas`} />
        <StatCard icon={<Star size={20} />} label="Custo de IA" value={`€${custoIA.toFixed(2)}`} color={C.yellow} sub={`${data.ai_calls || 0} chamadas reais`} />
        <StatCard icon={<Star size={20} />} label="Custos fixos" value={`€${custoFixo.toFixed(2)}`} color={C.purple} sub="Por mês, introduzidos à mão" />
        <StatCard icon={<Star size={20} />} label="Resultado" value={`€${resultado.toFixed(2)}`} color={resultado >= 0 ? C.green : C.red} sub="Receita − IA − fixos" />
        <StatCard icon={<Star size={20} />} label="MRR" value={`€${mrr.toFixed(2)}`} color={mrr > 0 ? C.green : C.muted} sub={`${data.paying_plus || 0} Plus · ${data.paying_pro || 0} Pro`} />
        <StatCard icon={<Star size={20} />} label="Movimento" value={`+${data.new_subs || 0} / −${data.churned || 0}`} color={C.blue} sub="Novas / cancelamentos" />
      </div>

      {Number(data.ai_calls || 0) === 0 && (
        <div style={{ background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 10, padding: '12px 16px', marginBottom: 24, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>
          Ainda não há custos de IA registados. O registo dos tokens reais começou a 8 de setembro de 2026 —
          o que foi gasto antes disso não é recuperável, e aparece aqui à medida que houver chamadas novas.
        </div>
      )}

      {Number(data.ai_calls_sem_preco || 0) > 0 && (
        <div style={{ background: 'rgba(251,191,36,0.08)', border: `1px solid ${C.yellow}44`, borderRadius: 10, padding: '12px 16px', marginBottom: 24, fontSize: 12.5, color: C.yellow, lineHeight: 1.5 }}>
          {data.ai_calls_sem_preco} chamadas usaram um modelo sem preço na tabela — os tokens estão guardados,
          mas o custo delas não entra no total acima. Adiciona o preço em <code>MODEL_PRICES</code> (rateLimit.ts).
        </div>
      )}

      {porFeature.length > 0 && (
        <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Custo por funcionalidade</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ color: C.subtle, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  <th style={{ textAlign: 'left', padding: '6px 8px' }}>Funcionalidade</th>
                  <th style={{ textAlign: 'right', padding: '6px 8px' }}>Chamadas</th>
                  <th style={{ textAlign: 'right', padding: '6px 8px' }}>Tokens entrada</th>
                  <th style={{ textAlign: 'right', padding: '6px 8px' }}>Tokens saída</th>
                  <th style={{ textAlign: 'right', padding: '6px 8px' }}>Custo</th>
                </tr>
              </thead>
              <tbody>
                {porFeature.map(f => (
                  <tr key={f.feature} style={{ borderTop: `1px solid ${C.border}` }}>
                    <td style={{ padding: '8px', color: C.text, fontWeight: 600 }}>{AI_FEATURE_LABELS[f.feature] || f.feature}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{f.calls}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{Number(f.input_tokens).toLocaleString('pt-PT')}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{Number(f.output_tokens).toLocaleString('pt-PT')}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: C.text, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>${Number(f.cost_usd).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '16px 18px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Custos fixos mensais</h3>
        <p style={{ margin: '0 0 14px', fontSize: 11, color: C.subtle }}>Supabase, Vercel, Resend, domínio… São faturas de terceiros, por isso têm de ser introduzidas à mão.</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
          {costs.length === 0 && <span style={{ fontSize: 12.5, color: C.subtle }}>Nenhum custo fixo registado.</span>}
          {costs.map(c => (
            <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: '9px 12px' }}>
              <span style={{ flex: 1, fontSize: 13, color: C.text, fontWeight: 600 }}>{c.name}</span>
              <span style={{ fontSize: 13, color: C.text, fontVariantNumeric: 'tabular-nums' }}>€{Number(c.amount_eur).toFixed(2)}</span>
              <button onClick={() => removeCost(c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.red, padding: 2, display: 'flex' }}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input value={novoNome} onChange={e => setNovoNome(e.target.value)} placeholder="Ex: Supabase Pro"
            style={{ flex: '1 1 160px', padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, fontFamily: 'inherit' }} />
          <input value={novoValor} onChange={e => setNovoValor(e.target.value)} placeholder="25.00" inputMode="decimal"
            style={{ width: 100, padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, fontFamily: 'inherit' }} />
          <button onClick={addCost} style={{ padding: '8px 18px', borderRadius: 'var(--radius-md)', background: C.blue, color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
            Adicionar
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── PROJECTS TAB ───────────────────────────────────────────
const PROJECTS_TAB_PAGE_SIZE = 50
const PROJECTS_TAB_SORTS = [
  { id: 'recent', label: 'Mais recente' },
  { id: 'score', label: 'Maior score' },
  { id: 'views', label: 'Mais vistos' },
  { id: 'tracking', label: 'Mais semanas de acompanhamento' },
  { id: 'entries', label: 'Mais entradas no diário' },
]

function ProjectsTab({ projects, users, onDeleteProject }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('recent')
  const [visibleCount, setVisibleCount] = useState(PROJECTS_TAB_PAGE_SIZE)
  const [confirm, setConfirm] = useState(null)

  // project_journal_entries tem RLS "read own or team", o admin não vê o
  // total real com um select direto (mesmo problema do admin_get_journal_
  // coverage). RPC própria (admin_get_journal_stats, migração 261), pedido
  // do Gustavo 18/11 para poder ordenar por "semanas de acompanhamento"
  // (active_weeks, mesmo cálculo do ProjectTimelineBadge) e por entradas do
  // diário, com o detalhe de quantas são do utilizador vs da IA (kind).
  const [journalStats, setJournalStats] = useState(null)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('admin_get_journal_stats').then(({ data }) => {
      if (!cancelled) {
        const map = {}
        ;(data || []).forEach(r => { map[r.project_id] = r })
        setJournalStats(map)
      }
    })
    return () => { cancelled = true }
  }, [])
  const journalMap = journalStats || {}

  const userMap = {}
  users.forEach(u => { userMap[u.id] = u })

  const filteredAll = projects.filter(p => {
    const q = search.toLowerCase()
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.creator_name || '').toLowerCase().includes(q) ||
      (p.area || '').toLowerCase().includes(q)
    )
  }).sort((a, b) => {
    if (sort === 'score') return (b.score || 0) - (a.score || 0)
    if (sort === 'views') return (b.views || 0) - (a.views || 0)
    if (sort === 'tracking') return (journalMap[b.id]?.active_weeks || 0) - (journalMap[a.id]?.active_weeks || 0)
    if (sort === 'entries') return (journalMap[b.id]?.entry_count || 0) - (journalMap[a.id]?.entry_count || 0)
    return new Date(b.created_at) - new Date(a.created_at)
  })
  // projects também pode passar das 700 linhas, mesma lição do Users tab,
  // paginar em vez de despejar tudo no DOM de uma vez.
  useEffect(() => { setVisibleCount(PROJECTS_TAB_PAGE_SIZE) }, [search, sort])
  const filtered = filteredAll.slice(0, visibleCount)

  const scoreColor = s => s >= 90 ? C.green : s >= 71 ? C.blue : s >= 40 ? C.yellow : s > 0 ? C.red : C.subtle

  return (
    <div>
      {confirm && (
        <ConfirmModal
          title="Eliminar projeto?"
          body={`Vais eliminar permanentemente o projeto "${confirm.name}". Esta ação não pode ser desfeita.`}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => { onDeleteProject(confirm.id); setConfirm(null) }}
        />
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Pesquisar por nome, criador ou área…"
          style={{
            flex: '1 1 260px', background: C.card, border: `1px solid ${C.border}`,
            borderRadius: 10, padding: '10px 14px', color: C.text, fontSize: 14,
            outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
          }}
        />
        <Select value={sort} onChange={setSort} options={PROJECTS_TAB_SORTS.map(o => ({ value: o.id, label: o.label }))}
          inputStyle={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '8px 26px 8px 10px', fontSize: 12 }} />
      </div>

      <div style={{ fontSize: 12, color: C.subtle, marginBottom: 10 }}>
        a mostrar {filtered.length} de {filteredAll.length}{search ? ` (${projects.length} no total)` : ''}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.length === 0 && (
          <div style={{ textAlign: 'center', color: C.muted, padding: '40px 0', fontSize: 14 }}>Nenhum projeto encontrado</div>
        )}
        {filtered.map(p => {
          const created = p.created_at ? new Date(p.created_at).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
          const creatorUser = userMap[p.user_id]
          const creator = p.creator_name || creatorUser?.full_name || creatorUser?.username || 'Anónimo'
          const isPrivate = p.visibility === 'private'
          return (
            <div key={p.id} style={{
              ...C.glassStyle,
              background: C.glass, border: `1px solid ${C.glassBorder}`,
              borderRadius: 12, padding: '12px 16px',
              display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
            }}>
              {/* Thumbnail */}
              <div style={{ width: 48, height: 36, borderRadius: 6, background: C.bgAlt, border: `1px solid ${C.border}`, overflow: 'hidden', flexShrink: 0 }}>
                {p.cover_url
                  ? <img src={p.cover_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Folder size={18} color={C.muted} /></div>
                }
              </div>
              {/* Info */}
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{p.name}</span>
                  {isPrivate && <Badge color={C.subtle}>Privado</Badge>}
                </div>
                <div style={{ fontSize: 12, color: C.subtle, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span
                    onClick={() => creatorUser?.username && navigate(`/u/${creatorUser.username}`)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: creatorUser?.username ? 'pointer' : 'default', color: creatorUser?.username ? C.blue : C.subtle }}
                  ><User size={12} /> {creator}</span>
                  {p.area && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={12} /> {p.area}</span>}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Calendar size={12} /> {created}</span>
                  {p.views > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><BarChart2 size={12} /> {p.views} vistas</span>}
                  {journalMap[p.id]?.active_weeks > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Fire size={12} /> {journalMap[p.id].active_weeks} semana{journalMap[p.id].active_weeks > 1 ? 's' : ''} de acompanhamento
                    </span>
                  )}
                  {journalMap[p.id]?.entry_count > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {journalMap[p.id].entry_count} entrada{journalMap[p.id].entry_count > 1 ? 's' : ''} ({journalMap[p.id].user_count} do utilizador, {journalMap[p.id].ai_count} da IA)
                    </span>
                  )}
                </div>
              </div>
              {/* Score */}
              <div style={{ textAlign: 'center', flexShrink: 0 }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: scoreColor(p.score || 0) }}>{p.score || 0}</div>
                <div style={{ fontSize: 10, color: C.subtle, textTransform: 'uppercase', letterSpacing: 0.5 }}>score</div>
              </div>
              {/* Actions */}
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <a
                  href={`/projeto/${p.slug}`} target="_blank" rel="noopener noreferrer"
                  style={{ background: 'transparent', border: `1px solid ${C.blue}40`, color: C.blue, borderRadius: 7, padding: '6px 12px', fontSize: 12, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                >Ver</a>
                <button
                  onClick={() => setConfirm({ id: p.id, name: p.name })}
                  style={{ background: 'transparent', border: `1px solid ${C.redBorder}`, color: C.red, borderRadius: 7, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
                >Eliminar</button>
              </div>
            </div>
          )
        })}
      </div>

      {visibleCount < filteredAll.length && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button
            onClick={() => setVisibleCount(v => v + PROJECTS_TAB_PAGE_SIZE)}
            style={{ padding: '8px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${C.border}`, background: C.card, color: C.muted }}
          >Carregar mais ({filteredAll.length - visibleCount} restantes)</button>
        </div>
      )}
    </div>
  )
}

// ─── SIGNUPS TAB ────────────────────────────────────────────
const HEARD_FROM_LABELS = { tiktok: 'TikTok', instagram: 'Instagram', boca_a_boca: 'Boca a boca', outro: 'Outro' }
const INTENT_LABELS = {
  pap: 'PAP / projeto final', trabalho_escola: 'Trabalhos', projetos_pessoais: 'Projetos pessoais', explorar: 'A explorar',
  organizar: 'Organizar trabalho', portfolio: 'Portefólio', freelance: 'Freelance',
}
const PAP_TIMING_LABELS = { este_ano: 'Este ano letivo', proximo_ano: 'Só para o ano', nao_sei: 'Ainda não sabe' }

function OnboardingSummary({ users }) {
  const withAnswers = users.filter(u => u.heard_from || u.occupation || (u.intended_use && u.intended_use.length))
  const total = withAnswers.length || 1

  const heardFromCounts = {}
  const occupationCounts = {}
  const papTimingCounts = {}
  withAnswers.forEach(u => {
    if (u.heard_from) heardFromCounts[u.heard_from] = (heardFromCounts[u.heard_from] || 0) + 1
    if (u.occupation) occupationCounts[u.occupation] = (occupationCounts[u.occupation] || 0) + 1
    if (u.pap_timing) papTimingCounts[u.pap_timing] = (papTimingCounts[u.pap_timing] || 0) + 1
  })

  const colors = [C.blue, C.green, C.purple, C.yellow, C.red]

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16,
      padding: 16, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 16,
    }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', marginBottom: 10 }}>Como ouviram falar</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(heardFromCounts).sort((a, b) => b[1] - a[1]).map(([k, v], i) => (
            <MiniBar key={k} label={HEARD_FROM_LABELS[k] || k} value={v} total={total} color={colors[i % colors.length]} />
          ))}
          {Object.keys(heardFromCounts).length === 0 && <span style={{ fontSize: 12, color: C.subtle }}>Sem respostas ainda</span>}
        </div>
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', marginBottom: 10 }}>Ocupação</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(occupationCounts).sort((a, b) => b[1] - a[1]).map(([k, v], i) => (
            <MiniBar key={k} label={k} value={v} total={total} color={colors[i % colors.length]} />
          ))}
          {Object.keys(occupationCounts).length === 0 && <span style={{ fontSize: 12, color: C.subtle }}>Sem respostas ainda</span>}
        </div>
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', marginBottom: 10 }}>Quando é a PAP</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(papTimingCounts).sort((a, b) => b[1] - a[1]).map(([k, v], i) => (
            <MiniBar key={k} label={PAP_TIMING_LABELS[k] || k} value={v} total={total} color={colors[i % colors.length]} />
          ))}
          {Object.keys(papTimingCounts).length === 0 && <span style={{ fontSize: 12, color: C.subtle }}>Sem respostas ainda</span>}
        </div>
      </div>
    </div>
  )
}

const SIGNUPS_TAB_PAGE_SIZE = 50

function SignupsTab({ signups, users }) {
  const navigate = useNavigate()
  const [filter, setFilter] = useState('')
  // Waitlist só tem o punhado de contas de antes do lançamento (sem rota
  // /waitlist ativa há muito, ninguém escreve lá), e "Registados" é que
  // tem gente de verdade. Abrir sempre em "waitlist" mostrava quase nada
  // por omissão, escondendo o separador que interessa a um clique.
  const [view, setView] = useState('registered')
  const [visibleCount, setVisibleCount] = useState(SIGNUPS_TAB_PAGE_SIZE)
  const q = filter.toLowerCase()

  const waitlistFiltered = signups.filter(s =>
    (s.email || '').toLowerCase().includes(q) ||
    (s.country || '').toLowerCase().includes(q) ||
    (s.city || '').toLowerCase().includes(q)
  )

  const registeredFilteredAll = users.filter(s =>
    (s.full_name || '').toLowerCase().includes(q) ||
    (s.email || '').toLowerCase().includes(q) ||
    (s.signup_country || '').toLowerCase().includes(q) ||
    (s.signup_city || '').toLowerCase().includes(q)
  )
  // Mesma lição das outras tabs: "Registados" pode ter 1500+ linhas,
  // "waitlist" tem sempre uma mão-cheia, só a primeira precisa de paginar.
  useEffect(() => { setVisibleCount(SIGNUPS_TAB_PAGE_SIZE) }, [q, view])
  const registeredFiltered = registeredFilteredAll.slice(0, visibleCount)

  const filteredAll = view === 'waitlist' ? waitlistFiltered : registeredFilteredAll
  const filtered = view === 'waitlist' ? waitlistFiltered : registeredFiltered

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: 320 }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: C.muted }} />
          <input
            placeholder="Procurar por nome, email, país…"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            style={{
              width: '100%', padding: '10px 12px 10px 34px', borderRadius: 8,
              border: `1px solid ${C.border}`, background: C.bgAlt,
              color: C.text, fontSize: 13, fontFamily: 'inherit', outline: 'none',
            }}
          />
        </div>
        <SegmentedTabs
          size="compact"
          value={view}
          onChange={setView}
          options={[
            { id: 'waitlist',   label: `Waitlist (${signups.length})` },
            { id: 'registered', label: `Registados (${users.length})` },
          ]}
        />
        <span style={{ fontSize: 12, color: C.muted }}>
          {view === 'registered' ? `a mostrar ${filtered.length} de ${filteredAll.length}` : `${filtered.length} resultado${filtered.length !== 1 ? 's' : ''}`}
        </span>
      </div>

      {view === 'registered' && <OnboardingSummary users={users} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {filtered.map((s, i) => {
          const date = new Date(s.created_at)
          const now = new Date()
          const diffH = Math.floor((now - date) / 3600000)
          const timeAgo = diffH < 1 ? 'agora' : diffH < 24 ? `há ${diffH}h` : diffH < 168 ? `há ${Math.floor(diffH / 24)}d` : date.toLocaleDateString('pt-PT')
          const isNew = diffH < 24
          const country = view === 'waitlist' ? s.country : s.signup_country
          const city = view === 'waitlist' ? s.city : s.signup_city
          const referrer = view === 'waitlist' ? s.referrer : s.signup_referrer
          const utm = view === 'waitlist' ? s.utm_source : s.signup_utm_source
          const name = s.full_name || s.email || '?'

          const linkable = view === 'registered' && s.username
          return (
            <div
              key={s.id || i}
              onClick={() => linkable && navigate(`/u/${s.username}`)}
              style={{
                display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
                background: C.card, border: `1px solid ${isNew ? 'var(--color-primary-subtle)' : C.border}`,
                borderRadius: 10, transition: 'border-color 0.15s', cursor: linkable ? 'pointer' : 'default',
              }}
            >
              <div style={{
                width: 38, height: 38, borderRadius: '50%',
                background: s.avatar_url ? 'none' : C.blueSoft,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                overflow: 'hidden', flexShrink: 0,
              }}>
                {s.avatar_url
                  ? <img src={s.avatar_url} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <span style={{ fontSize: 14, fontWeight: 700, color: C.blue }}>{name[0].toUpperCase()}</span>
                }
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{s.full_name || 'Sem nome'}</span>
                  {s.role && s.role !== 'aluno' && (
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: s.role === 'professor' ? C.greenSoft : C.purpleSoft, color: s.role === 'professor' ? C.green : C.purple }}>{s.role}</span>
                  )}
                  {isNew && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: C.blueSoft, color: C.blue }}>novo</span>}
                </div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{s.email}</div>
                {view === 'registered' && (s.heard_from || s.occupation || (s.intended_use && s.intended_use.length) || s.pap_timing) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {s.heard_from && (
                      <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6, background: C.blueSoft, color: C.blue }}>{HEARD_FROM_LABELS[s.heard_from] || s.heard_from}</span>
                    )}
                    {s.occupation && (
                      <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6, background: C.bgAlt, color: C.muted }}>{s.occupation}</span>
                    )}
                    {(s.intended_use || []).map(id => (
                      <span key={id} style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6, background: C.bgAlt, color: C.muted }}>{INTENT_LABELS[id] || id}</span>
                    ))}
                    {s.pap_timing && (
                      <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6, background: C.bgAlt, color: C.muted }}>{PAP_TIMING_LABELS[s.pap_timing] || s.pap_timing}</span>
                    )}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                {(country || city) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'flex-end', marginBottom: 2 }}>
                    <MapPin size={11} color={C.muted} />
                    <span style={{ fontSize: 12, color: C.muted }}>{[city, country].filter(Boolean).join(', ')}</span>
                  </div>
                )}
                {view === 'registered' && s.phone && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'flex-end', marginBottom: 2 }}>
                    <Phone size={11} color={C.muted} />
                    <span style={{ fontSize: 12, color: C.muted }}>{s.phone}</span>
                  </div>
                )}
                {referrer && (
                  <div style={{ fontSize: 11, color: C.subtle }}>via {referrer.replace(/^https?:\/\//, '').split('/')[0]}</div>
                )}
                {utm && (
                  <div style={{ fontSize: 11, color: C.subtle }}>utm: {utm}</div>
                )}
                <div style={{ fontSize: 11, color: C.subtle, marginTop: 2 }}>{timeAgo}</div>
              </div>
            </div>
          )
        })}
      </div>

      {view === 'registered' && visibleCount < filteredAll.length && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button
            onClick={() => setVisibleCount(v => v + SIGNUPS_TAB_PAGE_SIZE)}
            style={{ padding: '8px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${C.border}`, background: C.card, color: C.muted }}
          >Carregar mais ({filteredAll.length - visibleCount} restantes)</button>
        </div>
      )}
    </div>
  )
}

// ─── ORGS TAB (school organizations) ────────────────────
function OrgsTab({ users }) {
  const [orgs, setOrgs] = useState([])
  const [loadingOrgs, setLoadingOrgs] = useState(true)
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [plan, setPlan] = useState('plus')
  const [creating, setCreating] = useState(false)
  const [createMsg, setCreateMsg] = useState(null)
  const [editing, setEditing] = useState(null)
  const [editName, setEditName] = useState('')
  const [editDomain, setEditDomain] = useState('')
  const [editPlan, setEditPlan] = useState('plus')
  const [saving, setSaving] = useState(false)

  const fieldStyle = {
    background: 'var(--color-bg)', border: '1px solid var(--color-border)',
    borderRadius: 8, padding: '9px 12px', fontSize: 13, color: 'var(--color-text)',
    outline: 'none', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box',
  }

  // "Quantos alunos tem esta escola" não existia em lado nenhum aqui, a
  // pergunta mais óbvia ao gerir escolas. users já vem carregado no
  // Admin (users prop), por isso é só contar, sem query nova nenhuma.
  const studentCountByOrg = {}
  ;(users || []).forEach(u => { if (u.organization_id) studentCountByOrg[u.organization_id] = (studentCountByOrg[u.organization_id] || 0) + 1 })

  useEffect(() => {
    supabase.from('organizations').select('*').order('created_at', { ascending: false }).then(({ data }) => {
      setOrgs(data ?? [])
      setLoadingOrgs(false)
    })
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    setCreateMsg(null)
    if (!name.trim()) { setCreateMsg({ ok: false, text: 'Preenche o nome da escola.' }); return }
    setCreating(true)
    const { data, error } = await supabase.rpc('admin_create_organization', {
      p_name: name.trim(),
      p_email_domain: domain.trim() ? domain.trim().toLowerCase().replace(/^@/, '') : null,
      p_plan: plan,
    })
    setCreating(false)
    if (error) { setCreateMsg({ ok: false, text: error.message }); return }
    setCreateMsg({ ok: true, text: `Escola criada com ID ${data}` })
    setName(''); setDomain('')
    const { data: fresh } = await supabase.from('organizations').select('*').order('created_at', { ascending: false })
    if (fresh) setOrgs(fresh)
  }

  async function refreshOrgs() {
    const { data: fresh } = await supabase.from('organizations').select('*').order('created_at', { ascending: false })
    if (fresh) setOrgs(fresh)
  }

  function startEdit(o) {
    setEditing(o.id)
    setEditName(o.name)
    setEditDomain(o.email_domain || '')
    setEditPlan(o.plan)
  }

  async function saveEdit() {
    if (!editName.trim()) return
    setSaving(true)
    const { error } = await supabase.rpc('admin_update_organization', {
      p_id: editing,
      p_name: editName.trim(),
      p_email_domain: editDomain.trim() ? editDomain.trim().toLowerCase().replace(/^@/, '') : null,
      p_plan: editPlan,
    })
    setSaving(false)
    if (error) { setCreateMsg({ ok: false, text: 'Erro ao guardar: ' + error.message }); return }
    setEditing(null)
    refreshOrgs()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '20px 22px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: C.text }}>Registar escola</h3>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: C.muted }}>
          O domínio é opcional — se preenchido, alunos com esse email entram automaticamente. Sem domínio, os alunos entram pelo código de turma do professor. O plano define os limites de IA de todos os alunos desta escola (Escola Pro tem o dobro ou mais em cada feature).
        </p>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.muted, display: 'block', marginBottom: 5 }}>Nome da escola</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: ESMAD" style={fieldStyle} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.muted, display: 'block', marginBottom: 5 }}>Domínio de email</label>
              <input value={domain} onChange={e => setDomain(e.target.value)} placeholder="Opcional (ex: esmad.ipp.pt)" style={fieldStyle} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.muted, display: 'block', marginBottom: 5 }}>Plano</label>
              <select value={plan} onChange={e => setPlan(e.target.value)} style={{ ...fieldStyle, width: 'auto', paddingRight: 28 }}>
                <option value="plus">Escola Plus</option>
                <option value="pro">Escola Pro</option>
              </select>
            </div>
            <button type="submit" disabled={creating} style={{
              background: creating ? C.border : C.blue, color: '#fff', border: 'none',
              borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 600,
              cursor: creating ? 'not-allowed' : 'pointer', fontFamily: 'inherit', alignSelf: 'flex-end',
            }}>{creating ? 'A criar…' : 'Criar escola'}</button>
          </div>
          {createMsg && (
            <div style={{ fontSize: 13, padding: '8px 12px', borderRadius: 8, fontWeight: 600,
              background: createMsg.ok ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
              color: createMsg.ok ? C.green : C.red,
              border: `1px solid ${createMsg.ok ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`,
            }}>{createMsg.text}</div>
          )}
        </form>
      </div>

      <div>
        <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: C.muted }}>
          Escolas registadas ({orgs.length})
        </h3>
        {loadingOrgs ? (
          <p style={{ fontSize: 13, color: C.muted }}>A carregar…</p>
        ) : orgs.length === 0 ? (
          <p style={{ fontSize: 13, color: C.muted }}>Nenhuma escola registada ainda.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {orgs.map(o => editing === o.id ? (
              <div key={o.id} style={{
                background: C.card, border: `1px solid ${C.blue}`, borderRadius: 10,
                padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10,
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <input value={editName} onChange={e => setEditName(e.target.value)} placeholder="Nome" style={fieldStyle} />
                  <input value={editDomain} onChange={e => setEditDomain(e.target.value)} placeholder="Domínio (opcional)" style={fieldStyle} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <select value={editPlan} onChange={e => setEditPlan(e.target.value)} style={{ ...fieldStyle, width: 'auto', paddingRight: 28 }}>
                    <option value="plus">Escola Plus</option>
                    <option value="pro">Escola Pro</option>
                  </select>
                  <button onClick={saveEdit} disabled={saving} style={{ background: C.blue, color: '#fff', border: 'none', borderRadius: 'var(--radius-md)', padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                    {saving ? 'A guardar…' : 'Guardar'}
                  </button>
                  <button onClick={() => setEditing(null)} style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 12, fontFamily: 'inherit' }}>Cancelar</button>
                </div>
              </div>
            ) : (
              <div key={o.id} style={{
                background: C.card, border: `1px solid ${C.border}`, borderRadius: 10,
                padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{o.name}</div>
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{o.email_domain ? `@${o.email_domain}` : 'Sem domínio · entrada por código de turma'}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12, color: studentCountByOrg[o.id] ? C.text : C.subtle, fontWeight: studentCountByOrg[o.id] ? 700 : 500 }}>
                    {studentCountByOrg[o.id] || 0} aluno{studentCountByOrg[o.id] === 1 ? '' : 's'}
                  </span>
                  <span style={{
                    padding: '3px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700,
                    background: PLAN_COLORS[o.plan] + '22', color: PLAN_COLORS[o.plan],
                    border: `1px solid ${PLAN_COLORS[o.plan]}44`,
                  }}>{PLAN_LABELS[o.plan] ?? o.plan}</span>
                  <button onClick={() => startEdit(o)} style={{ background: 'none', border: 'none', color: C.blue, cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'inherit' }}>Editar</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── INVITES TAB (professor access codes) ────────────────────
function InvitesTab({ codes, loading, onGenerate, generating, onToggleActive }) {
  const navigate = useNavigate()
  const [label, setLabel] = useState('')
  const [maxUses, setMaxUses] = useState('') // empty = ilimitado
  const [orgId, setOrgId] = useState('')
  const [orgs, setOrgs] = useState([])
  const [justCreated, setJustCreated] = useState(null)
  const [copied, setCopied] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [togglingId, setTogglingId] = useState(null)

  useEffect(() => {
    supabase.from('organizations').select('id, name').order('name').then(({ data }) => setOrgs(data ?? []))
  }, [])

  async function handleToggle(c) {
    setTogglingId(c.id)
    await onToggleActive(c.id, !!c.revoked_at)
    setTogglingId(null)
  }

  async function handleGenerate() {
    const code = await onGenerate(label, maxUses.trim() ? parseInt(maxUses, 10) : null, orgId || null)
    if (code) { setJustCreated(code); setLabel(''); setMaxUses(''); setOrgId('') }
  }

  function copy(code) {
    navigator.clipboard.writeText(code)
    setCopied(code)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <div>
      <div style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 12, padding: '20px 22px', marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: C.text }}>Gerar código de acesso de Professor</h3>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: C.muted }}>
          Por defeito, o código é reutilizável. Dá para partilhar um único código com uma escola inteira e cada professor regista-se com ele.
          Define um limite de usos só se quiseres um código para uma pessoa em concreto.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            value={label} onChange={e => setLabel(e.target.value)}
            placeholder="Nota (ex: Escola Secundária de...)"
            style={{ flex: 1, minWidth: 180, background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 14px', color: C.text, fontSize: 13, fontFamily: 'inherit', outline: 'none' }}
          />
          <select
            value={orgId} onChange={e => setOrgId(e.target.value)}
            style={{ width: 200, background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 14px', color: C.text, fontSize: 13, fontFamily: 'inherit', outline: 'none', cursor: 'pointer' }}
          >
            <option value="">Sem escola</option>
            {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <input
            value={maxUses} onChange={e => setMaxUses(e.target.value.replace(/\D/g, ''))}
            placeholder="Nº máx. usos (vazio = ilimitado)"
            inputMode="numeric"
            style={{ width: 200, background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 14px', color: C.text, fontSize: 13, fontFamily: 'inherit', outline: 'none' }}
          />
          <button
            onClick={handleGenerate} disabled={generating}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.blue, border: 'none', borderRadius: 8, padding: '10px 18px', color: '#fff', fontSize: 13, fontWeight: 700, cursor: generating ? 'default' : 'pointer', fontFamily: 'inherit', opacity: generating ? 0.6 : 1, whiteSpace: 'nowrap' }}
          >
            <Plus size={14} /> {generating ? 'A gerar…' : 'Gerar código'}
          </button>
        </div>
        {justCreated && (
          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, background: C.greenSoft, border: '1px solid var(--color-success-subtle)', borderRadius: 8, padding: '10px 14px' }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: C.green, letterSpacing: 2, fontFamily: 'monospace' }}>{justCreated}</span>
            <button onClick={() => copy(justCreated)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: C.green, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontFamily: 'inherit' }}>
              {copied === justCreated ? <Check size={13} /> : <Copy size={13} />} {copied === justCreated ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: C.muted, fontSize: 13 }}>A carregar códigos…</div>
      ) : codes.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: C.muted, fontSize: 13 }}>Ainda não geraste nenhum código.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {codes.map(c => {
            const revoked = !!c.revoked_at
            const expired = c.expires_at && new Date(c.expires_at) < new Date()
            const exhausted = c.max_uses != null && c.use_count >= c.max_uses
            const inactive = revoked || expired || exhausted
            const isExpanded = expanded === c.id
            return (
              <div key={c.id} style={{ ...C.glassStyle, background: C.glass, border: `1px solid ${C.glassBorder}`, borderRadius: 10, padding: '12px 16px', opacity: revoked ? 0.6 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: C.text, letterSpacing: 1.5, fontFamily: 'monospace', flexShrink: 0 }}>{c.code}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {c.label && <div style={{ fontSize: 12, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</div>}
                    <div style={{ fontSize: 11, color: C.subtle }}>
                      Criado {new Date(c.created_at).toLocaleDateString('pt-PT')} · {c.max_uses == null ? 'ilimitado' : `limite de ${c.max_uses}`}
                      {c.organizations?.name && <> · <span style={{ color: C.blue }}>🏫 {c.organizations.name}</span></>}
                    </div>
                  </div>
                  <button onClick={() => copy(c.code)} title="Copiar" style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', display: 'flex', flexShrink: 0 }}>
                    {copied === c.code ? <Check size={14} color={C.green} /> : <Copy size={14} />}
                  </button>
                  <button
                    onClick={() => setExpanded(isExpanded ? null : c.id)}
                    disabled={c.use_count === 0}
                    style={{ background: 'none', border: 'none', color: C.blue, cursor: c.use_count ? 'pointer' : 'default', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', flexShrink: 0 }}
                  >
                    {c.use_count} uso{c.use_count !== 1 ? 's' : ''}
                  </button>
                  <Badge color={inactive ? C.muted : C.green}>{revoked ? 'Desativado' : expired ? 'Expirado' : exhausted ? 'Esgotado' : 'Ativo'}</Badge>
                  <button
                    onClick={() => handleToggle(c)}
                    disabled={togglingId === c.id}
                    style={{
                      background: 'none', border: `1px solid ${revoked ? 'var(--color-success-subtle)' : 'var(--color-error-subtle)'}`,
                      color: revoked ? C.green : C.red, borderRadius: 6, padding: '4px 10px',
                      fontSize: 11, fontWeight: 700, cursor: togglingId === c.id ? 'default' : 'pointer',
                      fontFamily: 'inherit', flexShrink: 0, opacity: togglingId === c.id ? 0.6 : 1,
                    }}
                  >
                    {togglingId === c.id ? '…' : revoked ? 'Reativar' : 'Desativar'}
                  </button>
                </div>
                {isExpanded && c.redeemers?.length > 0 && (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {c.redeemers.map(r => (
                      <div key={r.user_id} style={{ fontSize: 12, color: C.muted, display: 'flex', justifyContent: 'space-between' }}>
                        <span
                          onClick={() => r.username && navigate(`/u/${r.username}`)}
                          style={{ cursor: r.username ? 'pointer' : 'default', color: r.username ? C.blue : C.muted }}
                        >{r.name}</span>
                        <span style={{ color: C.subtle }}>{new Date(r.redeemed_at).toLocaleDateString('pt-PT')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── MAIN COMPONENT ─────────────────────────────────────────
export default function Admin() {
  const navigate = useNavigate()
  const { user, isAdmin, loading: authLoading } = useAuth()
  const [tab, setTab] = useState('overview')
  const [users, setUsers] = useState([])
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [signups, setSignups] = useState([])
  const [aiUsageSummary, setAiUsageSummary] = useState([])
  const [funnelSummary, setFunnelSummary] = useState([])
  const [billingSummary, setBillingSummary] = useState([])
  const [realSubscriberIds, setRealSubscriberIds] = useState(new Set())
  const [codes, setCodes] = useState([])
  const [codesLoading, setCodesLoading] = useState(false)
  const [codesLoaded, setCodesLoaded] = useState(false)
  const [generatingCode, setGeneratingCode] = useState(false)
  const [ambassadors, setAmbassadors] = useState([])
  const [ambassadorsLoaded, setAmbassadorsLoaded] = useState(false)
  const [gtaEntries, setGtaEntries] = useState([])
  const [gtaLoaded, setGtaLoaded] = useState(false)
  const [grantingBonusId, setGrantingBonusId] = useState(null)
  const [newAmbCode, setNewAmbCode] = useState('')
  const [newAmbUser, setNewAmbUser] = useState('')
  const [newAmbRate, setNewAmbRate] = useState('0.20')
  const [creatingAmb, setCreatingAmb] = useState(false)
  const [provisioningAmbId, setProvisioningAmbId] = useState(null)

  // Guard
  useEffect(() => {
    if (!authLoading && !isAdmin) navigate('/', { replace: true })
  }, [authLoading, isAdmin, navigate])

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [profilesRes, projectsRes, emailsRes, signupsRes, aiUsageRes, funnelRes] = await Promise.all([
        // 2026-12-09: select direto à tabela usava os mesmos GRANTs amplos de
        // authenticated que a correção de segurança do profiles fechou —
        // qualquer conta não-admin conseguia pedir os mesmos campos (phone,
        // is_admin, plan, stripe_customer_id, etc.) de QUALQUER utilizador,
        // só por ter sessão iniciada. admin_get_all_profiles() é is_admin()-gated.
        fetchAllRows(supabase.rpc('admin_get_all_profiles').order('created_at', { ascending: false })),
        fetchAllRows(supabase.from('projects').select('*').order('created_at', { ascending: false })),
        fetchAllRows(supabase.rpc('admin_get_users')),
        supabase.from('waitlist_signups').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.rpc('admin_get_ai_usage_summary'),
        supabase.rpc('admin_get_funnel_summary'),
      ])
      setAiUsageSummary(aiUsageRes.data || [])
      setFunnelSummary(funnelRes.data || [])
      supabase.rpc('admin_get_billing_summary').then(({ data }) => setBillingSummary(data || []))
      supabase.rpc('admin_get_real_subscriber_ids').then(({ data }) => setRealSubscriberIds(new Set((data || []).map(r => r.user_id))))
      if (profilesRes.error) showToast('Erro ao carregar utilizadores: ' + profilesRes.error.message)
      if (projectsRes.error) showToast('Erro ao carregar projetos: ' + projectsRes.error.message)

      const authMap = {}
      const profileIds = new Set()
      if (emailsRes.data) {
        emailsRes.data.forEach(e => { authMap[e.id] = e })
      }
      const enrichedProfiles = (profilesRes.data || []).map(p => {
        profileIds.add(p.id)
        const auth = authMap[p.id] || {}
        return {
          ...p,
          email: auth.email || p.email || null,
          last_active_at: p.last_active_at || auth.last_sign_in_at || null,
          auth_last_sign_in: auth.last_sign_in_at || null,
          confirmed_at: auth.confirmed_at || null,
        }
      })

      const orphanUsers = (emailsRes.data || [])
        .filter(e => !profileIds.has(e.id))
        .map(e => ({
          id: e.id,
          full_name: e.full_name || null,
          username: null,
          email: e.email,
          role: null,
          avatar_url: e.avatar_url || null,
          created_at: e.created_at,
          last_active_at: e.last_sign_in_at || null,
          auth_last_sign_in: e.last_sign_in_at || null,
          confirmed_at: e.confirmed_at || null,
          is_admin: false,
          _orphan: true,
        }))

      // Map org name + plan to users — organization_plan é o que resolvePlanId
      // usa para distinguir Escola Plus de Escola Pro, sem isto todas as
      // contas escolares apareciam como Escola Plus independentemente do que
      // a escola realmente contratou.
      const orgIds = [...new Set(enrichedProfiles.map(p => p.organization_id).filter(Boolean))]
      let orgMap = {}
      if (orgIds.length) {
        const { data: orgs } = await supabase.from('organizations').select('id, name, plan').in('id', orgIds)
        if (orgs) orgs.forEach(o => { orgMap[o.id] = o })
      }
      const withOrg = enrichedProfiles.map(p => ({ ...p, _orgName: orgMap[p.organization_id]?.name || null, organization_plan: orgMap[p.organization_id]?.plan || null }))

      setUsers([...withOrg, ...orphanUsers])
      setProjects(projectsRes.data || [])
      setSignups(signupsRes.data || [])
    } catch (err) {
      console.error('Admin load error', err)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (isAdmin) loadData()
  }, [isAdmin, loadData])

  const loadCodes = useCallback(async () => {
    setCodesLoading(true)
    const [codesRes, redemptionsRes] = await Promise.all([
      supabase.from('professor_invite_codes').select('*, organizations(name)').order('created_at', { ascending: false }),
      supabase.from('professor_invite_redemptions').select('code_id, user_id, redeemed_at').order('redeemed_at', { ascending: false }),
    ])
    if (codesRes.error) showToast('Erro ao carregar códigos: ' + codesRes.error.message)
    const rows = codesRes.data || []
    const redemptions = redemptionsRes.data || []

    const userIds = [...new Set(redemptions.map(r => r.user_id))]
    let nameMap = {}
    let usernameMap = {}
    if (userIds.length) {
      const { data: profs } = await supabase.from('profiles').select('id, full_name, username').in('id', userIds)
      ;(profs || []).forEach(p => { nameMap[p.id] = p.full_name || p.username || 'Utilizador'; usernameMap[p.id] = p.username })
    }

    setCodes(rows.map(c => ({
      ...c,
      redeemers: redemptions
        .filter(r => r.code_id === c.id)
        .map(r => ({ user_id: r.user_id, redeemed_at: r.redeemed_at, name: nameMap[r.user_id], username: usernameMap[r.user_id] })),
    })))
    setCodesLoading(false)
    setCodesLoaded(true)
  }, [])

  // codesLoaded (not codes.length) gates the auto-load — an empty or failed
  // fetch still counts as "loaded", otherwise a persistent error retries in
  // an infinite loop (setCodesLoading(false) satisfies the old condition
  // again immediately, re-triggering the effect on every failed attempt).
  useEffect(() => {
    if (isAdmin && tab === 'invites' && !codesLoaded && !codesLoading) loadCodes()
  }, [isAdmin, tab, codesLoaded, codesLoading, loadCodes])

  async function handleGenerateCode(label, maxUses, orgId) {
    setGeneratingCode(true)
    const { data, error } = await supabase.rpc('create_professor_invite_code', { p_label: label || null, p_max_uses: maxUses, p_org_id: orgId || null })
    setGeneratingCode(false)
    if (error) { showToast('Erro ao gerar código: ' + error.message); return null }
    loadCodes()
    return data
  }

  async function handleToggleCodeActive(codeId, currentlyRevoked) {
    const { error } = await supabase.rpc('set_professor_invite_code_active', { p_code_id: codeId, p_active: currentlyRevoked })
    if (error) { showToast('Erro ao atualizar código: ' + error.message); return }
    showToast(currentlyRevoked ? 'Código reativado' : 'Código desativado')
    loadCodes()
  }

  const loadAmbassadors = useCallback(async () => {
    const { data } = await supabase.from('ambassadors').select('*, profiles!ambassadors_user_id_fkey(username, full_name)').order('created_at', { ascending: false })
    setAmbassadors(data || [])
    setAmbassadorsLoaded(true)
  }, [])

  useEffect(() => {
    if (isAdmin && tab === 'ambassadors' && !ambassadorsLoaded) loadAmbassadors()
  }, [isAdmin, tab, ambassadorsLoaded, loadAmbassadors])

  const loadGtaEntries = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_get_gta_entries')
    if (!error) setGtaEntries(data || [])
    setGtaLoaded(true)
  }, [])

  useEffect(() => {
    if (isAdmin && tab === 'gta' && !gtaLoaded) loadGtaEntries()
  }, [isAdmin, tab, gtaLoaded, loadGtaEntries])

  async function handleGrantGtaBonus(entryId) {
    setGrantingBonusId(entryId)
    const { error } = await supabase.rpc('admin_mark_gta_bonus_granted', { p_entry_id: entryId })
    setGrantingBonusId(null)
    if (error) { showToast('Erro: ' + error.message); return }
    setGtaEntries(prev => prev.map(e => e.entry_id === entryId ? { ...e, bonus_granted_at: new Date().toISOString() } : e))
  }

  async function handleCreateAmbassador() {
    if (!newAmbUser.trim() || !newAmbCode.trim()) { showToast('Preenche nome/username e código'); return }
    setCreatingAmb(true)
    const q = newAmbUser.trim()
    let target = null
    const { data: byUsername } = await supabase.from('profiles').select('id').eq('username', q).single()
    if (byUsername) { target = byUsername }
    else {
      const { data: byName } = await supabase.from('profiles').select('id').ilike('full_name', `%${q}%`).limit(1).single()
      target = byName
    }
    if (!target) { showToast('Utilizador não encontrado'); setCreatingAmb(false); return }
    const { error } = await supabase.rpc('admin_create_ambassador', {
      target_user_id: target.id,
      code: newAmbCode.trim().toLowerCase(),
      rate: parseFloat(newAmbRate) || 0.20,
    })
    setCreatingAmb(false)
    if (error) { showToast('Erro: ' + error.message); return }
    showToast('Embaixador criado!')
    setNewAmbUser(''); setNewAmbCode(''); setNewAmbRate('0.20')
    loadAmbassadors()
  }

  async function handleToggleAmbassador(id, active) {
    await supabase.from('ambassadors').update({ active: !active }).eq('id', id)
    loadAmbassadors()
  }

  async function handleProvisionStripeCode(id) {
    setProvisioningAmbId(id)
    const { data, error } = await supabase.functions.invoke('admin-provision-ambassador-code', {
      body: { ambassador_id: id, percent_off: 10 },
    })
    setProvisioningAmbId(null)
    if (error || data?.error) { showToast('Erro: ' + (data?.error || error.message)); return }
    showToast(`Código Stripe criado: ${data.promotion_code}`)
    loadAmbassadors()
  }

  async function handleToggleAdmin(userId, makeAdmin) {
    const { error } = await supabase
      .from('profiles')
      .update({ is_admin: makeAdmin })
      .eq('id', userId)
    if (error) { showToast('Erro ao atualizar permissões'); return }
    showToast(makeAdmin ? 'Utilizador é agora administrador' : 'Privilégios revogados')
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_admin: makeAdmin } : u))
  }

  async function handleChangeRole(userId, newRole) {
    const { error } = await supabase.rpc('admin_set_user_role', { target_user_id: userId, new_role: newRole })
    if (error) { showToast('Erro ao trocar cargo: ' + error.message); return }
    showToast('Cargo atualizado')
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u))
  }

  async function handleResetPassword(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    })
    if (error) { showToast('Erro ao enviar reset: ' + error.message); return }
    showToast('Email de reset enviado')
  }

  async function handleDeleteUser(userId) {
    const { error } = await supabase.rpc('admin_delete_user', { target_user_id: userId })
    if (error) { showToast('Erro ao eliminar utilizador: ' + error.message); return }
    showToast('Utilizador eliminado')
    setUsers(prev => prev.filter(u => u.id !== userId))
    setProjects(prev => prev.filter(p => p.user_id !== userId))
  }

  async function handleDeleteProject(projectId) {
    const { error } = await supabase.rpc('admin_delete_project', { p_project_id: projectId })
    if (error) { showToast('Erro ao eliminar projeto: ' + error.message); return }
    showToast('Projeto eliminado')
    setProjects(prev => prev.filter(p => p.id !== projectId))
  }

  if (authLoading || (!isAdmin && !authLoading)) return null

  // Ficheiros soltos da Biblioteca (entry_kind 'library', ex: IMG_8021.jpg)
  // são linhas na mesma tabela projects, mas não são projetos para este
  // separador, que é feito para gerir/eliminar portefólios reais.
  const fullProjects = projects.filter(p => p.entry_kind === 'full')

  const tabs = [
    { id: 'overview', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><BarChart2 size={14} /> Visão geral</span> },
    { id: 'users',    label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><User size={14} /> Utilizadores ({users.length})</span> },
    { id: 'projects', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Folder size={14} /> Projetos ({fullProjects.length})</span> },
    { id: 'signups',  label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Star size={14} /> Signups ({signups.length})</span> },
    { id: 'invites',  label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><KeyRound size={14} /> Convites Professor</span> },
    /* Duas coisas diferentes que calhavam com o mesmo nome ("Escolas") em
       cada lado do merge — não é o mesmo separador reescrito duas vezes, é
       "orgs" (organizações com plano, já existia) e "schools" (domínios de
       email para validar registo institucional, novo no main). Ficam os
       dois, com nomes que dizem o que cada um faz. */
    { id: 'orgs',     label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Shield size={14} /> Organizações</span> },
    { id: 'ambassadors', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Megaphone size={14} /> Embaixadores</span> },
    { id: 'gta', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Star size={14} /> GTA VI ({gtaEntries.length})</span> },
    { id: 'financas', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Star size={14} /> Finanças</span> },
  ]

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: 'inherit' }}>
      <Navbar>
        <div style={{ fontSize: 12, color: C.purple, fontWeight: 700 }}>
          <Shield size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />Admin
        </div>
      </Navbar>

      {/* Toast */}
      <div style={{
        position: 'fixed', bottom: 28, left: '50%', transform: `translateX(-50%) translateY(${toast ? 0 : 80}px)`,
        opacity: toast ? 1 : 0, transition: 'all 0.35s cubic-bezier(0.34,1.56,0.64,1)',
        background: 'var(--color-bg-alt)', border: `1px solid ${C.borderBright}`, borderRadius: 10,
        padding: '12px 24px', fontSize: 14, fontWeight: 600, color: C.text,
        zIndex: 3000, pointerEvents: 'none', whiteSpace: 'nowrap',
        boxShadow: 'none',
      }}>{toast}</div>

      <div className="page-content">
        {/* Header */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 10,
              background: C.purple,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: 'none',
            }}><Shield size={22} color="#fff" /></div>
            <div>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 400, fontFamily: 'var(--font-heading)', letterSpacing: '-0.5px' }}>Painel de Administração</h1>
              <p style={{ margin: 0, fontSize: 13, color: C.muted }}>Gestão completa de utilizadores e projetos</p>
            </div>
            <button
              onClick={() => navigate('/admin/credibilidade')}
              style={{ marginLeft: 'auto', padding: '8px 16px', borderRadius: 'var(--radius-full)', fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: `1px solid ${C.border}`, background: 'transparent', color: C.blue }}
            >
              Página de credibilidade →
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ marginBottom: 24 }}>
          <SegmentedTabs
            size="compact"
            value={tab}
            onChange={setTab}
            options={tabs.map(t => ({ id: t.id, label: t.label }))}
          />
        </div>

        {/* Content */}
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 16 }}>
            <style>{`@keyframes ad-sh{0%{background-position:-400px 0}100%{background-position:400px 0}} @keyframes ad-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}`}</style>
            {Array.from({length: 8}).map((_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--color-surface)', border: `1px solid ${C.border}`, borderRadius: 10, animation: `ad-in 0.25s ease-out ${i*60}ms both` }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0, background: 'linear-gradient(90deg,var(--color-bg-alt) 25%,var(--color-surface-hover) 50%,var(--color-bg-alt) 75%)', backgroundSize: '400px 100%', animation: `ad-sh 1.5s ease-in-out infinite` }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ height: 10, width: `${40+i*5}%`, borderRadius: 4, background: 'linear-gradient(90deg,var(--color-bg-alt) 25%,var(--color-surface-hover) 50%,var(--color-bg-alt) 75%)', backgroundSize: '400px 100%', animation: `ad-sh 1.5s ease-in-out infinite` }} />
                  <div style={{ height: 8, width: '25%', borderRadius: 4, background: 'linear-gradient(90deg,var(--color-bg-alt) 25%,var(--color-surface-hover) 50%,var(--color-bg-alt) 75%)', backgroundSize: '400px 100%', animation: `ad-sh 1.5s ease-in-out infinite 0.2s` }} />
                </div>
                <div style={{ width: 60, height: 22, borderRadius: 99, background: 'linear-gradient(90deg,var(--color-bg-alt) 25%,var(--color-surface-hover) 50%,var(--color-bg-alt) 75%)', backgroundSize: '400px 100%', animation: `ad-sh 1.5s ease-in-out infinite 0.1s` }} />
              </div>
            ))}
          </div>
        ) : (
          <>
            {tab === 'overview' && <OverviewTab users={users} projects={projects} aiUsageSummary={aiUsageSummary} funnelSummary={funnelSummary} billingSummary={billingSummary} realSubscriberIds={realSubscriberIds} />}
            {tab === 'users' && (
              <UsersTab
                users={users}
                projects={projects}
                onToggleAdmin={handleToggleAdmin}
                onDeleteUser={handleDeleteUser}
                onChangeRole={handleChangeRole}
                onResetPassword={handleResetPassword}
              />
            )}
            {tab === 'projects' && (
              <ProjectsTab
                projects={fullProjects}
                users={users}
                onDeleteProject={handleDeleteProject}
              />
            )}
            {tab === 'signups' && <SignupsTab signups={signups} users={users} />}
            {tab === 'orgs' && <OrgsTab users={users} />}
            {tab === 'invites' && (
              <InvitesTab
                codes={codes}
                loading={codesLoading}
                generating={generatingCode}
                onGenerate={handleGenerateCode}
                onToggleActive={handleToggleCodeActive}
              />
            )}
            {tab === 'financas' && <FinanceTab />}
            {tab === 'ambassadors' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div style={{ background: 'var(--color-bg-alt)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 20 }}>
                  <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700 }}>Criar embaixador</h3>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div>
                      <label style={{ fontSize: 12, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Username</label>
                      <input value={newAmbUser} onChange={e => setNewAmbUser(e.target.value)} placeholder="username" style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, width: 160 }} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Código</label>
                      <input value={newAmbCode} onChange={e => setNewAmbCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="rafa10" style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, width: 120 }} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, color: 'var(--color-text-secondary)', display: 'block', marginBottom: 4 }}>Comissão</label>
                      <input value={newAmbRate} onChange={e => setNewAmbRate(e.target.value)} placeholder="0.20" style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, width: 80 }} />
                    </div>
                    <button disabled={creatingAmb} onClick={handleCreateAmbassador} style={{ padding: '8px 18px', borderRadius: 'var(--radius-md)', background: 'var(--color-primary)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: creatingAmb ? 0.6 : 1 }}>
                      {creatingAmb ? '...' : 'Criar'}
                    </button>
                  </div>
                </div>

                <div style={{ background: 'var(--color-bg-alt)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                        {['Utilizador', 'Código', 'Código Stripe', 'Comissão', 'Connect', 'Estado', ''].map(h => (
                          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 600 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ambassadors.map(a => (
                        <tr key={a.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td
                            onClick={() => a.profiles?.username && navigate(`/u/${a.profiles.username}`)}
                            style={{ padding: '10px 14px', cursor: a.profiles?.username ? 'pointer' : 'default', color: a.profiles?.username ? 'var(--color-primary)' : 'inherit' }}
                          >{a.profiles?.username || a.profiles?.full_name || a.user_id.slice(0, 8)}</td>
                          <td style={{ padding: '10px 14px', fontFamily: 'monospace' }}>{a.referral_code}</td>
                          <td style={{ padding: '10px 14px' }}>
                            {a.stripe_coupon_id ? (
                              <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--color-success)' }}>{a.referral_code.toUpperCase()}</span>
                            ) : (
                              <button
                                disabled={provisioningAmbId === a.id}
                                onClick={() => handleProvisionStripeCode(a.id)}
                                title="Cria um código Stripe (10% desconto) com este referral_code, para a pessoa usar diretamente no checkout"
                                style={{ fontSize: 12, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                {provisioningAmbId === a.id ? 'A criar...' : 'Criar código Stripe'}
                              </button>
                            )}
                          </td>
                          <td style={{ padding: '10px 14px' }}>{Math.round(a.commission_rate * 100)}%</td>
                          <td style={{ padding: '10px 14px' }}>{a.stripe_connect_onboarded ? <Check size={14} style={{ color: 'var(--color-success)' }} /> : <X size={14} style={{ color: 'var(--color-text-tertiary)' }} />}</td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: a.active ? 'var(--color-success)' : 'var(--color-error)' }}>{a.active ? 'Ativo' : 'Inativo'}</span>
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <button onClick={() => handleToggleAmbassador(a.id, a.active)} style={{ fontSize: 12, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
                              {a.active ? 'Desativar' : 'Ativar'}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {ambassadors.length === 0 && (
                        <tr><td colSpan={7} style={{ padding: 20, textAlign: 'center', color: 'var(--color-text-secondary)' }}>Nenhum embaixador criado</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'gta' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div style={{ background: 'var(--color-bg-alt)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                        {['Utilizador', 'Plano ao confirmar', 'Plano atual', 'Confirmado em', 'Mês grátis'].map(h => (
                          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 600 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {gtaEntries.map(e => (
                        <tr key={e.entry_id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td
                            onClick={() => e.username && navigate(`/u/${e.username}`)}
                            style={{ padding: '10px 14px', cursor: e.username ? 'pointer' : 'default', color: e.username ? 'var(--color-primary)' : 'inherit' }}
                          >{e.full_name || e.username || e.user_id.slice(0, 8)}</td>
                          <td style={{ padding: '10px 14px' }}>{e.plan_at_entry || 'N/D'}</td>
                          <td style={{ padding: '10px 14px' }}>{e.plan_now || 'N/D'}</td>
                          <td style={{ padding: '10px 14px' }}>{e.confirmed_at ? new Date(e.confirmed_at).toLocaleString('pt-PT') : 'N/D'}</td>
                          <td style={{ padding: '10px 14px' }}>
                            {e.bonus_granted_at ? (
                              <span style={{ fontSize: 12, color: 'var(--color-success)' }}>Dado em {new Date(e.bonus_granted_at).toLocaleDateString('pt-PT')}</span>
                            ) : (e.plan_now === 'plus' || e.plan_now === 'pro') ? (
                              <button
                                disabled={grantingBonusId === e.entry_id}
                                onClick={() => handleGrantGtaBonus(e.entry_id)}
                                style={{ fontSize: 12, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                {grantingBonusId === e.entry_id ? 'A marcar...' : 'Marcar como dado'}
                              </button>
                            ) : (
                              <span style={{ fontSize: 12, color: 'var(--color-text-tertiary)' }}>Plano Grátis</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {gtaEntries.length === 0 && (
                        <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: 'var(--color-text-secondary)' }}>Ninguém confirmou participação ainda</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
