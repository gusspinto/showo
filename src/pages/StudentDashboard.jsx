import { useEffect, useState, useMemo, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Navbar } from '../components/Navbar'
import SkillsPicker from '../components/SkillsPicker'
import { calculatePotential, calculateScore } from '../lib/score'
import { joinClassByCode } from '../lib/joinClass'
import { RocketIcon as Rocket } from '@solar-icons/react/bold/rocket'
import { PlusIcon as Plus } from '../components/icons/PlusIcon'
import { UserIcon as User } from '@solar-icons/react/bold/user'
import { GlobeIcon as Globe } from '@solar-icons/react/bold/globe'
import { ChatRoundLineIcon as MessageSquare } from '@solar-icons/react/bold/chat-round-line'
import { StarIcon as Star } from '@solar-icons/react/bold/star'
import { CheckCircleIcon as Check } from '@solar-icons/react/bold/check-circle'
import { ArrowRightIcon as ArrowRight } from '@solar-icons/react/bold/arrow-right'
import { StarsIcon as Sparkles } from '@solar-icons/react/bold/stars'
import { Pen2Icon as Pencil } from '@solar-icons/react/bold/pen-2'
import { SquareArrowRightUpIcon as ExternalLink } from '@solar-icons/react/bold/square-arrow-right-up'
import { CopyIcon as Copy } from '@solar-icons/react/bold/copy'
import { ShareIcon as Share2 } from '@solar-icons/react/bold/share'
import { LinkIcon as Link } from '@solar-icons/react/bold/link'
import { TrashBinMinimalisticIcon as Trash2 } from '@solar-icons/react/bold/trash-bin-minimalistic'
import { ArrowRightUpIcon as ArrowUpRight } from '@solar-icons/react/bold/arrow-right-up'
import { CupStarIcon as Trophy } from '@solar-icons/react/bold/cup-star'
import { PinIcon as Pin } from '@solar-icons/react/bold/pin'
import { Book2Icon as BookOpen } from '@solar-icons/react/bold/book-2'
import { CloseIcon as X } from '@solar-icons/react/bold/close'
import { LayersIcon as Layers } from '@solar-icons/react/bold/layers'
import { CalendarIcon } from '@solar-icons/react/bold/calendar'
import { SquareAcademicCapIcon as GraduationCap } from '@solar-icons/react/bold/square-academic-cap'
import { UploadIcon as Upload } from '@solar-icons/react/bold/upload'
import { ClipboardTextIcon as ClipboardCheck } from '@solar-icons/react/bold/clipboard-text'
import { BookBookmarkIcon as BookMarked } from '@solar-icons/react/bold/book-bookmark'
import { FireIcon as Fire } from '@solar-icons/react/bold/fire'
import { Button, Card, SectionLabel, Modal, Select } from '../components/ui'
import { PlanGateModal } from '../components/PlanGate'
import { useAuth } from '../context/AuthContext'
import { featureUsed, getPlan } from '../lib/plans'
import ExportProjectsModal from '../components/ExportProjectsModal'
import { ShareStoryModal } from '../components/ShareStoryModal'
import FeaturedSpotlightModal from '../components/dashboard/FeaturedSpotlightModal'

// ProjectPulse removed — focus project now shown as auto-pinned card
import JournalComposer from '../components/dashboard/JournalComposer'
import JournalDrawer from '../components/dashboard/JournalDrawer'
import ReportPanel from '../components/dashboard/ReportPanel'
import AgendaPanel from '../components/dashboard/AgendaPanel'
import AgendaFullPanel from '../components/dashboard/AgendaFullPanel'
import { ActivityPanel } from '../components/dashboard/RhythmPanel'
import WeeklyRecap, { shouldShowRecap, RecapsPanel } from '../components/dashboard/WeeklyRecap'
import WeeklyPostCard from '../components/dashboard/WeeklyPostCard'
import WeeklyRecapTeaser from '../components/dashboard/WeeklyRecapTeaser'
import LimitNudgeBanner from '../components/dashboard/LimitNudgeBanner'
import GtaGiveawayCard from '../components/dashboard/GtaGiveawayCard'
import FeaturedWeekBanner from '../components/dashboard/FeaturedWeekBanner'
import SegmentedTabs from '../components/SegmentedTabs'
import WeeklyCheckin, { shouldShowCheckin } from '../components/dashboard/WeeklyCheckin'
import AddReminderModal from '../components/dashboard/AddReminderModal'
import CalendarSyncModal from '../components/dashboard/CalendarSyncModal'
import '../components/dashboard/MonthCalendar.css'
import {
  computeReportCoverage, computeWeekStreak, buildWeeklyActivity, computeEngagementSignal,
  timeAgoLabel, startOfDay,
} from '../lib/journal'
import { pickFocusProject, daysUntil } from '../lib/focusProject'
import './Dashboard.css'          // modais e toast partilhados (namespace dash-*)
import './StudentDashboard.css'

/* ══════════════════════════════════════════════════════════════════════════
   Helpers
   ══════════════════════════════════════════════════════════════════════════ */

function getScoreColor(score) {
  if (score == null) return 'var(--color-text-tertiary)'
  if (score >= 86) return 'var(--color-success)'
  if (score >= 71) return 'var(--color-primary)'
  if (score >= 51) return 'var(--color-info)'
  if (score >= 31) return 'var(--color-warning)'
  return 'var(--color-error)'
}

function getDisplayName(user) {
  const name = user?.user_metadata?.full_name
  if (name) return name.split(' ')[0]
  return user?.email?.split('@')[0] ?? ''
}


function toISO(d) {
  const p = n => (n < 10 ? '0' + n : String(n))
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// daysUntil e pickFocusProject vivem em lib/focusProject.js, a Navbar
// precisa da mesma lógica para o atalho do Diário na sidebar, e as duas
// nunca podem escolher projetos em foco diferentes.

/* ── JoinTurmaStudentModal ─────────────────────────────────────────────── */
function JoinTurmaStudentModal({ onClose, onJoined }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleJoin() {
    if (!code.trim()) return
    setLoading(true)
    setError('')
    const res = await joinClassByCode(code)
    setLoading(false)
    if (!res.ok) { setError(res.error); return }
    onJoined(res.turma)
  }

  return (
    <Modal onClose={onClose} title="Entrar numa turma" subtitle="Pede o código de 6 letras ao teu professor">
      <input
        value={code}
        onChange={e => setCode(e.target.value.toUpperCase())}
        placeholder="Ex: ABC123"
        maxLength={6}
        style={{ width: '100%', fontSize: 22, letterSpacing: 6, textAlign: 'center', padding: '10px 0', background: 'transparent', border: 'none', borderBottom: '2px solid var(--color-border)', color: 'var(--color-text)', outline: 'none', fontFamily: 'monospace', boxSizing: 'border-box' }}
        onKeyDown={e => e.key === 'Enter' && handleJoin()}
        autoFocus
      />
      {error && <p style={{ color: 'var(--color-error)', fontSize: 13, marginTop: 8 }}>{error}</p>}
      <Button fullWidth onClick={handleJoin} loading={loading} style={{ marginTop: 16 }}>Entrar</Button>
    </Modal>
  )
}

/* ══════════════════════════════════════════════════════════════════════════
   StudentDashboard
   ══════════════════════════════════════════════════════════════════════════ */

// Mensagens do popup de upgrade quando aberto a partir do LimitNudgeBanner,
// uma por feature de IA que pode ficar quase esgotada no plano grátis.
const NUDGE_UPGRADE_MESSAGES = {
  coach: { title: 'Continua a falar com o Coach IA', body: 'O Coach ajuda a melhorar o projeto frase a frase. Com o Plus tens muito mais conversas por mês.' },
  createProject: { title: 'Cria mais projetos com IA', body: 'Com o Plus tens muito mais criações de projeto com IA por mês.' },
  defense: { title: 'Continua a preparar a defesa', body: 'Com o Plus tens muito mais perguntas de defesa por mês, geradas a partir do teu projeto real.' },
  narrative: { title: 'Continua a gerar a narrativa do projeto', body: 'Com o Plus tens muito mais narrativas por mês, para apresentares o projeto todo pronto.' },
  exportPptx: { title: 'Exporta mais vezes para PowerPoint', body: 'Com o Plus tens muito mais exportações por mês, prontas a apresentar.' },
}

export default function StudentDashboard({ user, profile }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { checkGate, isSchoolAccount, refreshProfile, aiUsage, planId, logFunnelEvent } = useAuth()
  /* ── Dados ── */
  const [projects, setProjects] = useState([])
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [projectOfMonth, setProjectOfMonth] = useState(null)
  const [focusFull, setFocusFull] = useState(null)      // linha completa do projeto em foco
  const [entries, setEntries] = useState([])
  // Atividade da PESSOA, em todos os projetos dela. O `entries` acima é só
  // do projeto em foco e serve o diário/cobertura; usá-lo para o streak
  // fazia o streak morrer sempre que se trabalhava noutro projeto.
  const [activityEntries, setActivityEntries] = useState([])
  const [loadingEntries, setLoadingEntries] = useState(true)
  const [collabProjects, setCollabProjects] = useState([])
  const [profNotifs, setProfNotifs] = useState([])
  const [pendingTasks, setPendingTasks] = useState([])
  const [completions, setCompletions] = useState([])
  const [reminders, setReminders] = useState([])
  const [reminderCats, setReminderCats] = useState([])
  const [myInterests, setMyInterests] = useState([])
  const [icsToken, setIcsToken] = useState(null)
  const [orgName, setOrgName] = useState(null)
  const [schoolClasses, setSchoolClasses] = useState([])
  const [showExportModal, setShowExportModal] = useState(false)
  const [shareProject, setShareProject] = useState(null)

  // Sinal de limite quase esgotado (>=70% usado), plano grátis. Dá a mesma
  // feature a dois sítios: o evento nudge_shown (funil do Admin, já existia)
  // e a faixa LimitNudgeBanner abaixo, que antes não existia, o evento
  // disparava mas não havia nenhum elemento na página a mostrar isto à
  // pessoa.
  const NUDGE_FEATURES = ['coach', 'createProject', 'defense', 'narrative', 'exportPptx']
  const nudgeSignal = useMemo(() => {
    if (planId !== 'free' || !aiUsage) return null
    for (const f of NUDGE_FEATURES) {
      const limit = getPlan(planId).ai[f]
      if (!(limit > 0)) continue
      // Sobre o que já foi usado, não sobre o que resta — com limites de 1x
      // (Defesa IA, Narrativa IA), "resta 1" é indistinguível de "nunca usou
      // nada", o que disparava o aviso "estás quase a esgotar" para quem
      // ainda não tinha tocado em nenhuma feature de IA.
      const used = featureUsed(f, aiUsage)
      if (used > 0 && used >= limit * 0.7) return { feature: f, used, limit }
    }
    return null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, aiUsage])

  useEffect(() => {
    if (!nudgeSignal) return
    const shownKey = `showo_nudge_shown_${user.id}_${new Date().toISOString().slice(0, 7)}`
    try {
      if (localStorage.getItem(shownKey)) return
      localStorage.setItem(shownKey, '1')
    } catch { /* ignore */ }
    logFunnelEvent('nudge_shown')
  }, [nudgeSignal, user.id, logFunnelEvent])

  // Uma vez por montagem (não por render): sinal de retenção mais básico
  // que temos, quem entra no dashboard a sério, não só quem fez login (um
  // login pode ser separador aberto sem fazer nada).
  useEffect(() => {
    logFunnelEvent('dashboard_viewed')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [nudgeBannerDismissed, setNudgeBannerDismissed] = useState(
    () => !!localStorage.getItem(`showo_nudge_banner_dismissed_${user.id}_${new Date().toISOString().slice(0, 7)}`)
  )

  /* ── UI ── */
  const [recapTeaserDismissed, setRecapTeaserDismissed] = useState(() => !!localStorage.getItem(`showo_recap_teaser_dismissed_${user.id}`))
  // "Em destaque" (spotlight do Explorar/Home, calculado por get_featured_projects):
  // featuredProjectIds alimenta o selo fixo na linha do projeto; o popup só
  // aparece uma vez na vida da conta, controlado por profiles.featured_popup_seen_at.
  const [featuredProjectIds, setFeaturedProjectIds] = useState(() => new Set())
  const [featuredPopupProject, setFeaturedPopupProject] = useState(null)
  // Notificação in-app recorrente (diferente do popup acima, que só dispara
  // uma vez na vida da conta): volta a aparecer em CADA semana nova de
  // destaque, comparando featured_weeks.week_start com profiles.featured_week_seen.
  const [featuredWeekNotice, setFeaturedWeekNotice] = useState(null)
  const [composerKind, setComposerKind] = useState(null)
  // A que projeto pertence o "Registar" que está aberto. Sem isto, o
  // composer ficava sempre agarrado a focusFull (o projeto em foco
  // automático) mesmo quando o clique vinha do cartão de outro projeto
  // fixado — escrevia sempre no sítio errado sem ninguém dar por isso.
  const [composerProject, setComposerProject] = useState(null)
  const [showJournal, setShowJournal] = useState(false)
  const [showJoinTurma, setShowJoinTurma] = useState(false)
  // Pílula Projetos/Turma só existe para contas de escola — no B2C não há
  // turma nenhuma para mostrar, por isso o dashboard fica como sempre foi.
  const [dashTab, setDashTab] = useState('projetos')
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [showAddReminder, setShowAddReminder] = useState(null)
  const [editingReminder, setEditingReminder] = useState(null)
  const [showCalendarSync, setShowCalendarSync] = useState(false)
  const [showRecap, setShowRecap] = useState(false)
  const [showCheckin, setShowCheckin] = useState(false)
  const [recaps, setRecaps] = useState([])
  const [toast, setToast] = useState('')
  const [copiedSlug, setCopiedSlug] = useState(null)
  const [justDone, setJustDone] = useState(null)

  const showToast = useCallback(msg => {
    setToast(msg); setTimeout(() => setToast(''), 3000)
  }, [])

  function copyProjectLink(slug) {
    navigator.clipboard.writeText(`${window.location.origin}/projeto/${slug}`).then(() => {
      setCopiedSlug(slug); setTimeout(() => setCopiedSlug(null), 2500)
    })
  }

  /* ── Projeto do Mês ── */
  useEffect(() => {
    const currentMonth = new Date().toISOString().slice(0, 7)
    supabase
      .from('project_of_month')
      .select('month, note, project:project_id (id, name, slug, area, ai_tagline, score, cover_url, preview_style, user_id, creator_name)')
      .eq('month', currentMonth)
      .maybeSingle()
      .then(({ data }) => {
        if (!data?.project) return
        supabase.from('profiles').select('full_name, avatar_url').eq('id', data.project.user_id).maybeSingle()
          .then(({ data: profile }) => setProjectOfMonth({ ...data, profile: profile || null }))
      })
  }, [])

  /* "O teu Potencial": tal como featured_popup_seen_at, o "visto" fica em
     profiles, não no localStorage (preso ao browser, reaparecia sempre
     que o utilizador mudava de dispositivo ou limpava dados do site). */
  async function dismissPotentialTutorial() {
    if (!user?.id || profile?.potential_popup_seen_at) return
    await supabase.from('profiles').update({ potential_popup_seen_at: new Date().toISOString() }).eq('id', user.id)
    refreshProfile?.()
  }

  /* ── Escola: nome da organização ── */
  useEffect(() => {
    if (!isSchoolAccount || !profile?.organization_id) return
    supabase.from('organizations').select('name').eq('id', profile.organization_id).maybeSingle()
      .then(({ data }) => { if (data?.name) setOrgName(data.name) })
  }, [isSchoolAccount, profile?.organization_id])

  /* ── Projetos ──
     entry_kind='library' fica de fora — esses são itens leves adicionados
     (ficheiro + nome + descrição breve), vivem na Biblioteca, não aqui. */
  useEffect(() => {
    async function load() {
      let { data, error } = await supabase
        .from('projects')
        .select('id, name, slug, score, area, created_at, ai_tagline, ai_highlights, creator_name, views, defense_date, cover_url, teacher_score, review_status, project_type, is_pap, featured, featured_order, dashboard_pinned, class_projects(class_id), collaborator_count:project_collaborators(count)')
        .eq('user_id', user.id)
        .eq('entry_kind', 'full')
        .order('created_at', { ascending: false })
      if (error) {
        const fallback = await supabase.from('projects')
          .select('id, name, slug, score, area, created_at, ai_tagline, ai_highlights, creator_name, views, defense_date, cover_url, teacher_score, project_type, is_pap, dashboard_pinned')
          .eq('user_id', user.id).eq('entry_kind', 'full').order('created_at', { ascending: false })
        data = fallback.data
      }
      setProjects((data || []).map(p => ({
        ...p,
        collaborator_count: Array.isArray(p.collaborator_count) ? (p.collaborator_count[0]?.count ?? 0) : (p.collaborator_count ?? 0),
      })))
      setLoadingProjects(false)
    }
    load()
  }, [user.id])

  /* ── "Em destaque": cruza o spotlight do Explorar/Home (get_featured_projects)
     com os projetos do próprio utilizador. Alimenta o selo fixo na linha do
     projeto; na primeira vez que algum projeto próprio aparece ali, e só
     nessa primeira vez na vida da conta (featured_popup_seen_at), mostra o
     popup de parabéns. */
  useEffect(() => {
    if (!projects.length) return
    supabase.rpc('get_featured_projects', { p_limit: 2, p_weeks: 12 }).then(({ data, error }) => {
      if (error || !data) return
      const myIds = new Set(projects.map(p => p.id))
      const mine = data.filter(d => myIds.has(d.id))
      setFeaturedProjectIds(new Set(mine.map(d => d.id)))
      if (mine.length && !profile?.featured_popup_seen_at) {
        setFeaturedPopupProject(mine[0])
      }
    })
  }, [projects, profile?.featured_popup_seen_at])

  // Pop-up de avaliação: movido para AuthContext.jsx (19/11), dispara agora
  // em várias páginas, não só aqui, ver comentário lá.

  useEffect(() => {
    if (!projects.length) return
    let cancelled = false
    async function load() {
      const { data, error } = await supabase
        .from('featured_weeks')
        .select('project_id, week_start')
        .order('week_start', { ascending: false })
        .limit(1)
      if (cancelled || error || !data?.length) return
      const latestWeek = data[0].week_start
      const { data: rows } = await supabase
        .from('featured_weeks')
        .select('project_id')
        .eq('week_start', latestWeek)
      if (cancelled || !rows) return
      const myIds = new Set(projects.map(p => p.id))
      const mine = rows.filter(r => myIds.has(r.project_id))
      if (mine.length && profile?.featured_week_seen !== latestWeek) {
        const proj = projects.find(p => p.id === mine[0].project_id)
        setFeaturedWeekNotice({ weekStart: latestWeek, projectName: proj?.name || 'projeto' })
      }
    }
    load()
    return () => { cancelled = true }
  }, [projects, profile?.featured_week_seen])

  async function markFeaturedWeekSeen() {
    if (!user?.id || !featuredWeekNotice) return
    const weekStart = featuredWeekNotice.weekStart
    setFeaturedWeekNotice(null)
    await supabase.from('profiles').update({ featured_week_seen: weekStart }).eq('id', user.id)
    refreshProfile?.()
  }

  async function markFeaturedPopupSeen() {
    if (!user?.id || profile?.featured_popup_seen_at) return
    await supabase.from('profiles').update({ featured_popup_seen_at: new Date().toISOString() }).eq('id', user.id)
    refreshProfile?.()
  }

  const focusProject = useMemo(() => pickFocusProject(projects), [projects])

  /* ── Projeto em foco: linha completa + diário ──
     Os campos longos só são precisos para este projeto, por isso não vale a
     pena arrastá-los na listagem toda. */
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    supabase.from('project_journal_entries')
      .select('created_at, kind')
      .eq('user_id', user.id)
      .then(({ data }) => { if (!cancelled && data) setActivityEntries(data) })
    return () => { cancelled = true }
  }, [user?.id, entries.length])

  useEffect(() => {
    if (!focusProject) { setFocusFull(null); setEntries([]); setLoadingEntries(false); return }
    let cancelled = false
    setLoadingEntries(true)
    async function load() {
      const [{ data: full }, { data: rows }] = await Promise.all([
        supabase.from('projects')
          .select('id, name, slug, area, project_type, is_pap, defense_date, score, creator_name, school, course, goal, problem, solution, target_audience, features, technologies, challenges, results, learnings, report_draft, report_updated_at, visibility')
          .eq('id', focusProject.id).maybeSingle(),
        supabase.from('project_journal_entries')
          .select('id, kind, content, created_at')
          .eq('project_id', focusProject.id)
          .order('created_at', { ascending: false }),
      ])
      if (cancelled) return
      setFocusFull(full || focusProject)
      setEntries(rows || [])
      setLoadingEntries(false)
      // Use oldest project's created_at to guard recap from appearing on day 1
      const oldestProjectDate = projects.length ? projects[projects.length - 1].created_at : null
      if (isSchoolAccount && checkGate('weeklyRecap').allowed && shouldShowRecap(user.id, oldestProjectDate)) setShowRecap(true)
      if (isSchoolAccount && shouldShowCheckin(user.id)) setShowCheckin(true)
    }
    load()
    return () => { cancelled = true }
  }, [focusProject?.id])

  /* ── Projetos partilhados comigo ── */
  useEffect(() => {
    async function load() {
      const { data: collabs } = await supabase.from('project_collaborators').select('project_id').eq('user_id', user.id).eq('status', 'accepted')
      if (!collabs?.length) return
      const { data: projs } = await supabase.from('projects').select('id, name, slug, score, area, ai_tagline, creator_name, created_at, views').in('id', collabs.map(c => c.project_id)).order('score', { ascending: false })
      setCollabProjects(projs || [])
    }
    load()
  }, [user.id])


  /* ── Tarefas de turma (pendentes + concluídas para o gráfico) ── */
  useEffect(() => {
    async function load() {
      const { data: memberships } = await supabase.from('class_members').select('class_id').eq('user_id', user.id)
      if (!memberships?.length) { setPendingTasks([]); setCompletions([]); setSchoolClasses([]); return }
      const classIds = [...new Set(memberships.map(m => m.class_id))]
      const [{ data: taskRows }, { data: classRows }] = await Promise.all([
        supabase.from('class_tasks').select('id, title, due_date, class_id, classes(name, teacher_id)').in('class_id', classIds),
        supabase.from('classes').select('id, name, subject, code, teacher_name').in('id', classIds),
      ])
      setSchoolClasses(classRows ?? [])
      if (!taskRows?.length) { setPendingTasks([]); setCompletions([]); return }
      const { data: myCompletions } = await supabase.from('class_task_completions')
        .select('task_id, completed_at').eq('user_id', user.id).in('task_id', taskRows.map(t => t.id))
      const doneIds = new Set((myCompletions || []).map(c => c.task_id))
      setCompletions(myCompletions || [])
      setPendingTasks(taskRows.filter(t => !doneIds.has(t.id))
        .sort((a, b) => ((a.due_date || '9999') < (b.due_date || '9999') ? -1 : 1)))
    }
    load()
  }, [user.id])

  async function completeTask(taskId) {
    const task = pendingTasks.find(t => t.id === taskId)
    setJustDone(taskId)
    setTimeout(() => {
      setPendingTasks(prev => prev.filter(t => t.id !== taskId))
      setJustDone(null)
    }, 420)
    setCompletions(prev => [...prev, { task_id: taskId, completed_at: new Date().toISOString() }])
    await supabase.from('class_task_completions').insert({ task_id: taskId, user_id: user.id })
    if (task?.classes?.teacher_id) {
      const studentName = profile?.full_name || user?.user_metadata?.full_name || 'Um aluno'
      supabase.rpc('create_notification', {
        p_user_id: task.classes.teacher_id, p_type: 'TASK_COMPLETED',
        p_message: `${studentName} concluiu a tarefa "${task.title}" em "${task.classes.name}".`,
      })
    }
  }

  /* ── Recaps semanais ── */
  useEffect(() => {
    supabase.from('weekly_recaps')
      .select('id, week_start, reflection, entry_count, kinds_used, engagement_signal')
      .eq('user_id', user.id)
      .order('week_start', { ascending: false })
      .limit(6)
      .then(({ data }) => { if (data) setRecaps(data) })
  }, [user.id])

  // Categorias próprias de lembrete (nome + cor escolhida), pedido do
  // Gustavo 11/12. Recarregada sempre que o modal cria/edita/elimina uma,
  // para o calendário mostrar sempre a cor atual, não só no momento em
  // que a página abriu.
  const loadReminderCats = useCallback(() => {
    supabase.from('reminder_categories').select('id, name, color').eq('user_id', user.id).order('name')
      .then(({ data }) => { if (data) setReminderCats(data) })
  }, [user.id])

  const reminderCatColors = useMemo(() => {
    const map = {}
    reminderCats.forEach(c => { map[c.name] = c.color })
    return map
  }, [reminderCats])

  /* ── Lembretes pessoais + token do feed ICS ── */
  useEffect(() => {
    supabase.from('personal_reminders')
      .select('id, title, reminder_date, reminder_time, notes, done, category')
      .eq('user_id', user.id).eq('done', false)
      .order('reminder_date', { ascending: true })
      .then(({ data }) => { if (data) setReminders(data) })

    loadReminderCats()

    supabase.rpc('get_my_ics_token')
      .then(({ data }) => { if (data) setIcsToken(data) })
  }, [user.id])

  /* ── Feedback do professor ── */
  useEffect(() => {
    supabase.from('notifications')
      .select('id, message, project_slug, created_at')
      .eq('user_id', user.id).eq('type', 'TEACHER_FEEDBACK').eq('read', false)
      .order('created_at', { ascending: false }).limit(5)
      .then(({ data }) => { if (data) setProfNotifs(data) })
  }, [user.id])

  async function openFeedback(notif) {
    setProfNotifs(prev => prev.filter(n => n.id !== notif.id))
    await supabase.from('notifications').update({ read: true }).eq('id', notif.id)
    if (notif.project_slug) navigate(`/projeto/${notif.project_slug}`)
  }

  /* ── Interesse de empresas ── */
  useEffect(() => {
    async function load() {
      const { data: myProjs } = await supabase.from('projects').select('id, name, slug').eq('user_id', user.id)
      if (!myProjs?.length) return
      const projMap = {}; myProjs.forEach(p => { projMap[p.id] = p })
      const { data: interests } = await supabase.from('recruiter_interests')
        .select('recruiter_id, project_id, created_at')
        .in('project_id', myProjs.map(p => p.id))
        .order('created_at', { ascending: false })
      if (!interests?.length) return
      const recruiterIds = [...new Set(interests.map(i => i.recruiter_id))]
      const { data: profs } = await supabase.from('profiles').select('id, full_name, username, avatar_url, company, role').in('id', recruiterIds)
      const profMap = {}; profs?.forEach(p => { profMap[p.id] = p })
      setMyInterests(interests
        .map(i => ({ ...i, recruiterProfile: profMap[i.recruiter_id], project: projMap[i.project_id] }))
        .filter(i => i.recruiterProfile && i.project))
    }
    load()
  }, [user.id])

  async function deleteProject(id) {
    await supabase.from('projects').delete().eq('id', id).eq('user_id', user.id)
    setProjects(prev => prev.filter(p => p.id !== id))
    showToast('Projeto eliminado.')
  }

  async function toggleFeatured(id) {
    const project = projects.find(p => p.id === id)
    if (!project) return
    const currentFeatured = projects.filter(p => p.featured)
    if (!project.featured && currentFeatured.length >= 3) {
      showToast('Podes destacar até 3 projetos.')
      return
    }
    const newFeatured = !project.featured
    const newOrder = newFeatured ? currentFeatured.length + 1 : null
    setProjects(prev => prev.map(p => p.id === id ? { ...p, featured: newFeatured, featured_order: newOrder } : p))
    await supabase.from('projects').update({ featured: newFeatured, featured_order: newOrder }).eq('id', id)
  }

  async function toggleDashboardPinned(id) {
    const project = projects.find(p => p.id === id)
    if (!project) return
    const currentPinned = projects.filter(p => p.dashboard_pinned)
    if (!project.dashboard_pinned && currentPinned.length >= 2) {
      showToast('Podes fixar até 2 projetos na dashboard.')
      return
    }
    const newVal = !project.dashboard_pinned
    setProjects(prev => prev.map(p => p.id === id ? { ...p, dashboard_pinned: newVal } : p))
    await supabase.from('projects').update({ dashboard_pinned: newVal }).eq('id', id)
  }

  /* ══════════════════════════════════════════════════════════════════════
     Derivados
     ══════════════════════════════════════════════════════════════════════ */

  const coverage = useMemo(
    () => computeReportCoverage(focusFull ?? focusProject ?? {}, entries),
    [focusFull, focusProject, entries],
  )

  const streak = useMemo(() => computeWeekStreak(activityEntries), [activityEntries])
  // O streak conta trabalho no projeto (entradas automáticas incluídas), mas
  // o aviso "ainda não escreveste hoje" tem de continuar a pedir escrita
  // real — uma marca gerada pela app não é a pessoa a escrever.
  // Semana começa à segunda, igual ao computeWeekStreak.
  const activeThisWeek = useMemo(() => {
    const monday = new Date(); monday.setHours(0, 0, 0, 0)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    return activityEntries.some(e => new Date(e.created_at) >= monday)
  }, [activityEntries])
  const daysLeftInWeek = useMemo(() => {
    const today = new Date()
    return 7 - ((today.getDay() + 6) % 7)
  }, [])

  const activityBuckets = useMemo(
    () => buildWeeklyActivity({ entries: activityEntries, completions, weeks: 12 }),
    [activityEntries, completions],
  )

  const calendarEvents = useMemo(() => {
    const list = []
    pendingTasks.forEach(t => {
      if (t.due_date) list.push({ id: `t-${t.id}`, date: t.due_date, type: 'task', title: t.title, subtitle: t.classes?.name })
    })
    reminders.forEach(r => {
      list.push({ id: `r-${r.id}`, date: r.reminder_date, type: 'reminder', title: r.title, subtitle: r.notes || null, time: r.reminder_time ? r.reminder_time.slice(0, 5) : null, category: r.category || null, categoryColor: r.category ? reminderCatColors[r.category] : null })
    })
    projects.forEach(p => {
      if (p.defense_date) list.push({ id: `d-${p.id}`, date: p.defense_date, type: 'defense', title: `Defesa — ${p.name}`, slug: p.slug })
    })
    // Dentro do mesmo dia, quem tem hora vem primeiro ordenado por hora, sem
    // hora fica no fim, para a hora opcional servir mesmo para organizar.
    list.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1
      return (a.time || '99:99').localeCompare(b.time || '99:99')
    })
    return list
  }, [pendingTasks, reminders, projects, reminderCatColors])

  /* Últimos 7 dias: houve trabalho registado? Não é uma pontuação, é um
     espelho — mostra ao aluno o padrão dele. */
  const last7 = useMemo(() => {
    const today = startOfDay(new Date())
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today); d.setDate(d.getDate() - (6 - i))
      const iso = toISO(d)
      const active =
        activityEntries.some(e => toISO(new Date(e.created_at)) === iso) ||
        completions.some(c => c.completed_at && toISO(new Date(c.completed_at)) === iso)
      return { iso, active, label: d.toLocaleDateString('pt-PT', { weekday: 'short' }).charAt(0).toUpperCase() }
    })
  }, [activityEntries, completions])

  const firstName = getDisplayName(user)
  const greeting = (() => {
    const h = new Date().getHours()
    if (h >= 5 && h < 12) return `Bom dia, ${firstName}`
    if (h >= 12 && h < 20) return `Boa tarde, ${firstName}`
    return `Boa noite, ${firstName}`
  })()

  const overdueTasks = pendingTasks.filter(t => t.due_date && new Date(t.due_date + 'T23:59:59') < new Date())
  const defenseDays = daysUntil(focusProject?.defense_date)
  const lastEntry = entries[0]
  const hasDraft = profile?.project_draft && Object.keys(profile.project_draft).length > 0

  /* Frase de contexto — construída só a partir do que existe mesmo. No máximo
     três sinais, do mais urgente para o menos. */
  const contextClauses = useMemo(() => {
    if (loadingProjects) return []
    const out = []
    if (myInterests.length > 0) {
      const rec = myInterests[0].recruiterProfile
      out.push(`${rec?.company || rec?.full_name || 'Uma empresa'} mostrou interesse no teu trabalho`)
    }
    if (profNotifs.length > 0) out.push('tens feedback novo do professor')
    if (defenseDays != null && defenseDays >= 0 && defenseDays <= 45) {
      out.push(defenseDays === 0 ? 'a defesa é hoje'
        : defenseDays === 1 ? 'a defesa é amanhã'
        : `faltam ${defenseDays} dias para a defesa`)
    }
    if (overdueTasks.length > 0) {
      out.push(`${overdueTasks.length} tarefa${overdueTasks.length > 1 ? 's' : ''} em atraso`)
    } else if (pendingTasks.length > 0) {
      out.push(`${pendingTasks.length} tarefa${pendingTasks.length > 1 ? 's' : ''} por fazer`)
    }
    if (focusProject) {
      out.push(lastEntry
        ? `último registo ${timeAgoLabel(lastEntry.created_at)}`
        : 'ainda não registaste nada no diário')
    }
    if (!focusProject && !hasDraft) out.push('está na hora de criar o teu primeiro projeto')
    if (hasDraft) out.push('tens um projeto por terminar')
    return out.slice(0, 3)
  }, [loadingProjects, myInterests, profNotifs, defenseDays, overdueTasks, pendingTasks, focusProject, lastEntry, hasDraft])

  /* Ação principal — a mesma pergunta do aluno ("o que faço agora?") com uma
     resposta só. */
  const primaryAction = useMemo(() => {
    if (myInterests.length > 0) {
      return { label: 'Responder à empresa', onClick: () => navigate(`/mensagens?to=${myInterests[0].recruiter_id}`) }
    }
    if (profNotifs.length > 0) {
      return { label: 'Ver feedback do professor', onClick: () => openFeedback(profNotifs[0]) }
    }
    if (hasDraft) return { label: 'Continuar rascunho', onClick: () => navigate('/novo') }
    if (!focusProject) return { label: 'Criar o meu projeto', onClick: () => navigate('/novo') }
    return { label: 'Registar progresso', onClick: () => { setComposerProject(focusFull); setComposerKind('progresso') } }
  }, [myInterests, profNotifs, hasDraft, focusProject, focusFull, navigate])

  const otherProjects = projects
  const engagement = useMemo(() => computeEngagementSignal(entries), [entries])
  const { potential } = profile ? calculatePotential({ projects, profile, engagement }) : { potential: 0 }
  const isEmptyState = !loadingProjects && projects.length === 0
  const showPotentialTutorial = !profile?.potential_popup_seen_at && !loadingProjects && projects.length >= 1

  function handleEventClick(e) {
    if (e.type === 'defense' && e.slug) navigate(`/projeto/${e.slug}`)
    // Clicar num lembrete já marcado não fazia nada, o Gustavo apontou isto.
    // O id do evento no calendário é "r-<id-real>" (calendarEvents), por
    // isso tira-se o prefixo para encontrar o lembrete completo em reminders.
    if (e.type === 'reminder') {
      const reminder = reminders.find(r => r.id === e.id.replace(/^r-/, ''))
      if (reminder) setEditingReminder(reminder)
    }
  }

  /* ── Painéis partilhados (reposicionados em empty state) ── */
  const potentialPanel = (() => {
    const r = 26
    const circ = 2 * Math.PI * r
    const filled = (potential / 100) * circ
    const scoreColor = getScoreColor(potential)
    // "Regista no diário" já não é o único caminho para subir isto — dá para
    // simplesmente adicionar um projeto já feito ao portfólio. As frases não
    // podem assumir que o aluno está a desenvolver um projeto do zero.
    const scoreLabel = potential >= 80 ? 'Portfólio forte' : potential >= 60 ? 'Bom caminho' : potential >= 40 ? 'A crescer' : 'Em início'
    const scoreHint = potential >= 80
      ? 'O teu portfólio está sólido. Continua a mantê-lo atualizado.'
      : potential >= 60
      ? 'Falta pouco. Mais um projeto completo ou o perfil mais preenchido chega.'
      : potential >= 40
      ? 'Completa o perfil e acrescenta mais projetos ao portfólio.'
      : 'Começa por completar o perfil e adicionar o teu primeiro projeto.'
    const slug = profile?.username
    return (
      <section className="sdb-panel sdb-o-potential">
        <header className="sdb-panel-head">
          <span className="sdb-eyebrow sdb-eyebrow--brand">Potencial</span>
        </header>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontSize: 36, fontWeight: 800, color: scoreColor, lineHeight: 1 }}>{potential}</span>
          <span style={{ fontSize: 13, color: 'var(--color-text-tertiary)' }}>/100</span>
        </div>
        {slug ? (
          <button className="sdb-profile-link" onClick={() => {
            navigator.clipboard.writeText(`${window.location.origin}/u/${slug}`)
              .then(() => showToast('Link do perfil copiado.'))
          }}>
            <Link size={11} /> showo.pt/u/{slug}
          </button>
        ) : (
          <button className="sdb-profile-link" onClick={() => navigate('/settings')}>
            <Link size={11} /> Completa o perfil para teres um link público
          </button>
        )}
      </section>
    )
  })()

  /* ══════════════════════════════════════════════════════════════════════
     Render
     ══════════════════════════════════════════════════════════════════════ */

  return (
    <div className="sdb-root">
      <Navbar />

<div className={`dash-toast${toast ? ' visible' : ''}`}>{toast}</div>

      {composerKind && composerProject && (
        <JournalComposer
          userId={user.id}
          project={composerProject}
          initialKind={composerKind}
          onClose={() => { setComposerKind(null); setComposerProject(null) }}
          onCreated={entry => {
            showToast('Registo guardado no diário.')
            // O composer só mantém o diário em memória (`entries`) e faz
            // sync otimista do score para o projeto em FOCO — é o único de
            // que a dashboard já tem as entradas todas carregadas. Registar
            // noutro projeto fixado grava na mesma (o project_id vem do
            // `composerProject` acima, não daqui), só o score dele fica por
            // atualizar até a página recarregar ou ele passar a foco.
            if (composerProject.id !== focusFull?.id) return
            const newEntries = [entry, ...entries]
            setEntries(newEntries)
            const { score: s } = calculateScore(focusFull, newEntries)
            if (s !== focusFull.score) {
              setProjects(prev => prev.map(p => p.id === focusFull.id ? { ...p, score: s } : p))
              // Sem tratar o erro aqui, uma falha na escrita nunca aparecia
              // em lado nenhum — o ecrã já mostrava o score novo (via
              // setProjects acima) e a base ficava presa no valor antigo
              // para sempre, até alguém voltar a abrir o projeto.
              supabase.from('projects').update({ score: s }).eq('id', focusFull.id)
                .then(({ error }) => { if (error) console.error('[score sync]', error.message) })
            }
          }}
        />
      )}
      {showJournal && focusFull && (
        <JournalDrawer
          project={focusFull}
          entries={entries}
          onClose={() => setShowJournal(false)}
          onLog={kind => { setShowJournal(false); setComposerProject(focusFull); setComposerKind(kind) }}
          onDeleted={id => setEntries(prev => prev.filter(e => e.id !== id))}
        />
      )}
      {showReport && focusFull && (
        <ReportPanel
          project={focusFull}
          entries={entries}
          coverage={coverage}
          onClose={() => setShowReport(false)}
          onDraftSaved={(draft, at) => setFocusFull(p => ({ ...p, report_draft: draft, report_updated_at: at }))}
        />
      )}
      {showAddReminder && (
        <AddReminderModal
          userId={user.id}
          initialDate={showAddReminder instanceof Date ? showAddReminder : new Date()}
          onClose={() => setShowAddReminder(null)}
          onCreated={r => setReminders(prev => [...prev, r].sort((a, b) => (a.reminder_date < b.reminder_date ? -1 : 1)))}
          onCategoriesChanged={loadReminderCats}
        />
      )}
      {editingReminder && (
        <AddReminderModal
          userId={user.id}
          editing={editingReminder}
          onClose={() => setEditingReminder(null)}
          onSaved={r => setReminders(prev => prev.map(x => x.id === r.id ? r : x))}
          onDeleted={id => setReminders(prev => prev.filter(x => x.id !== id))}
          onCategoriesChanged={loadReminderCats}
        />
      )}
      {showCalendarSync && (
        <CalendarSyncModal
          userId={user.id} icsToken={icsToken}
          onClose={() => setShowCalendarSync(false)}
          onTokenRotated={t => setIcsToken(t)}
        />
      )}
      {showJoinTurma && (
        <JoinTurmaStudentModal
          onClose={() => setShowJoinTurma(false)}
          onJoined={cls => {
            setSchoolClasses(prev => prev.find(c => c.id === cls.id) ? prev : [...prev, cls])
            setShowJoinTurma(false)
            showToast(`Entraste na turma ${cls.name}!`)
            // join_class promove a conta a 'school' no servidor; sem refrescar,
            // a TurmaPage vê account_type antigo e devolve ao dashboard.
            refreshProfile?.()
          }}
        />
      )}
      {showPotentialTutorial && (
        <PotentialTutorial potential={potential} onDismiss={dismissPotentialTutorial} />
      )}

      {showExportModal && (
        <ExportProjectsModal onClose={() => setShowExportModal(false)} />
      )}

      {showUpgradeModal && (
        <PlanGateModal
          message={
            showUpgradeModal === 'weeklyRecap'
              ? { title: 'O que recebes com o Plus', body: 'Um recap automático toda a segunda, gerado a partir do teu diário.', feature: 'weeklyRecap' }
              : NUDGE_UPGRADE_MESSAGES[showUpgradeModal]
                ? { ...NUDGE_UPGRADE_MESSAGES[showUpgradeModal], feature: showUpgradeModal }
                : { title: 'Experimenta o Plus', body: 'Mais análises de IA, mais defesa, mais espaço para o teu portefólio.', feature: 'genericUpgrade' }
          }
          onClose={() => setShowUpgradeModal(false)}
        />
      )}

      {shareProject && (
        <ShareStoryModal project={shareProject} onClose={() => setShareProject(null)} />
      )}

      {featuredPopupProject && (
        <FeaturedSpotlightModal
          project={featuredPopupProject}
          onClose={() => { setFeaturedPopupProject(null); markFeaturedPopupSeen() }}
        />
      )}

      {showRecap && (
        <WeeklyRecap
          userId={user.id}
          project={focusFull || focusProject}
          entries={entries}
          streak={streak}
          onClose={() => setShowRecap(false)}
          onSaved={recap => {
            showToast('Recap da semana guardado.')
            setRecaps(prev => {
              const without = prev.filter(r => r.week_start !== recap.week_start)
              return [{ ...recap, id: recap.id ?? `local-${Date.now()}` }, ...without].slice(0, 6)
            })
          }}
        />
      )}

      {showCheckin && focusProject && (
        <WeeklyCheckin
          userId={user.id}
          project={focusFull || focusProject}
          streak={streak}
          onClose={() => setShowCheckin(false)}
          onSaved={checkin => {
            showToast('Check-in da semana guardado.')
            // Refresh entries if journal entries were created
            if (focusFull) {
              supabase.from('project_journal_entries')
                .select('id, kind, content, created_at')
                .eq('project_id', focusFull.id)
                .order('created_at', { ascending: false })
                .then(({ data }) => { if (data) setEntries(data) })
            }
          }}
        />
      )}

      <div className={`sdb-page${isEmptyState ? ' sdb-page--empty' : ''}`}>

        {/* ══════════════ RECAP DO LINKEDIN (só mobile, acima de tudo) ══════════════
            Pedido do Gustavo: em ecrã estreito isto fica acima até da saudação,
            não só acima da Agenda. Em desktop continua só na coluna lateral
            (sdb-o-recap, mais abaixo), esta cópia fica escondida por CSS a
            partir de 900px (ver .sdb-recap-top). Mesmo componente, mesmo
            `recapTeaserDismissed`, por isso dispensar aqui também esconde a
            cópia de desktop. */}
        {!isSchoolAccount && planId === 'free' && !recapTeaserDismissed && (
          <div className="sdb-recap-top">
            <WeeklyRecapTeaser userId={user.id} onDismiss={() => setRecapTeaserDismissed(true)} onUpgrade={() => setShowUpgradeModal('weeklyRecap')} />
          </div>
        )}

        {/* ══════════════ CABEÇALHO DO DIA ══════════════ */}
        <header className="sdb-hero">
          <div className="sdb-hero-main">
            <span className="sdb-hero-date">
              {new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}
            </span>
            <h1 className="sdb-hero-greeting">{greeting}</h1>
          </div>
          {/* Em mobile a pílula fica ao lado da saudação, não numa linha
              própria lá em baixo — pedido do Gustavo. Em desktop continua
              centrada por cima da grelha (sdb-tabs-row mais abaixo). */}
          <div className="sdb-hero-tabs">
            <SegmentedTabs
              value={dashTab}
              onChange={setDashTab}
              options={[
                { id: 'projetos', label: 'Projetos', icon: <Layers size={14} /> },
                ...(isSchoolAccount ? [{ id: 'turma', label: 'Turma', icon: <GraduationCap size={14} /> }] : []),
                { id: 'agenda', label: 'Agenda', icon: <CalendarIcon size={14} /> },
              ]}
            />
          </div>
        </header>

        <GtaGiveawayCard userId={user?.id} profile={profile} projectCount={projects.length} />

        {/* ══════════════ CARTÃO DE UPGRADE (só mobile) ══════════════
            Em desktop o CTA vive na sidebar (Navbar.jsx, junto ao sino) —
            aqui é só mobile, onde a sidebar não aparece. Pedido do Gustavo,
            à imagem do cartão "Desbloquear Premium" do StudyFetch. Só para
            quem está no plano Grátis.
            Para quem também vê a faixa do LinkedIn (WeeklyRecapTeaser, mais
            abaixo) este cartão fica de fora enquanto ela estiver visível:
            as duas são o mesmo convite a pagar, ter as duas ao mesmo tempo
            no topo do mobile ficava repetitivo, apontado pelo Gustavo.
            Continua a aparecer para contas de escola (sem faixa do LinkedIn)
            e para quem já dispensou a faixa. */}
        {planId === 'free' && (isSchoolAccount || recapTeaserDismissed) && (
          <div className="sdb-upgrade-card sdb-panel sdb-panel--brand">
            <div>
              <p className="sdb-upgrade-card-title">Experimenta o Plus</p>
              <p className="sdb-upgrade-card-sub">Mais análises de IA, mais defesa, mais espaço para o teu portefólio.</p>
            </div>
            <button className="sdb-upgrade-card-btn" onClick={() => setShowUpgradeModal(true)}>Atualizar</button>
          </div>
        )}

        {/* ══════════════ BANNER ESCOLA ══════════════ */}
        {isSchoolAccount && (
          <div className="sdb-school-bar">
            <button className="sdb-school-action-btn" onClick={() => setShowJoinTurma(true)}>
              <GraduationCap size={14} /> Entrar numa turma
            </button>
            <button className="sdb-school-action-btn" onClick={() => setShowExportModal(true)}>
              <Upload size={14} /> Exportar projetos
            </button>
          </div>
        )}

        {/* ══════════════ PÍLULA PROJETOS / TURMA (desktop) ══════════════
            Versão de mobile vive no sdb-hero, ao lado da saudação — esta
            fica escondida por CSS abaixo de 900px (ver sdb-tabs-row). */}
        <div className="sdb-tabs-row">
          <SegmentedTabs
            value={dashTab}
            onChange={setDashTab}
            options={[
              { id: 'projetos', label: 'Projetos', icon: <Layers size={14} /> },
              ...(isSchoolAccount ? [{ id: 'turma', label: 'Turma', icon: <GraduationCap size={14} /> }] : []),
              { id: 'agenda', label: 'Agenda', icon: <CalendarIcon size={14} /> },
            ]}
          />
        </div>

        {/* ══════════════ PROJETO DO MÊS ══════════════ */}
        {projectOfMonth && (() => {
          const p = projectOfMonth.project
          const profile = projectOfMonth.profile
          const displayName = profile?.full_name || p.creator_name || 'Estudante'
          const monthLabel = (() => {
            const [y, m] = projectOfMonth.month.split('-')
            return new Date(+y, +m - 1, 1).toLocaleString('pt-PT', { month: 'long', year: 'numeric' })
          })()
          const isOwn = p.user_id === user.id
          return (
            <div
              className="sdb-pom"
              onClick={() => navigate(`/projeto/${p.slug}`)}
              style={{ cursor: 'pointer' }}
            >
              {/* Cover strip */}
              {p.cover_url && (
                <div className="sdb-pom-cover">
                  <img src={p.cover_url} alt="" />
                  <div className="sdb-pom-cover-overlay" />
                </div>
              )}
              <div className="sdb-pom-body" style={{ background: !p.cover_url ? 'linear-gradient(135deg, #0c1e38 0%, #060d1a 100%)' : undefined }}>
                <div className="sdb-pom-badge">
                  <Trophy size={11} /> Projeto do mês · {monthLabel}
                </div>
                <div className="sdb-pom-info">
                  <div>
                    <div className="sdb-pom-name">{p.name}</div>
                    {p.ai_tagline && <div className="sdb-pom-tagline">{p.ai_tagline}</div>}
                    <div className="sdb-pom-author">
                      {profile?.avatar_url
                        ? <img src={profile.avatar_url} alt="" className="sdb-pom-avatar" />
                        : <div className="sdb-pom-avatar sdb-pom-avatar-fb">{displayName[0]?.toUpperCase()}</div>
                      }
                      <span>{isOwn ? 'O teu projeto!' : displayName}</span>
                    </div>
                  </div>
                  {p.score != null && (
                    <div className="sdb-pom-score">
                      <span className="sdb-pom-score-num">{p.score}</span>
                      <span className="sdb-pom-score-lbl">pts</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })()}

        {/* ══════════════ GRELHA ══════════════ */}
        <div className={`sdb-grid${isEmptyState ? ' sdb-grid--empty' : ''}${dashTab === 'agenda' ? ' sdb-grid--agenda' : ''}`}>

          {/* ── Coluna principal ── */}
          <div className="sdb-col">

            {/* ── Painel escola ── */}
            {dashTab === 'turma' && isSchoolAccount && (schoolClasses.length > 0 || profNotifs.length > 0 || pendingTasks.length > 0) && (
              <section className="sdb-panel sdb-school-panel sdb-o-school">

                <header className="sdb-panel-head">
                  <span className="sdb-eyebrow"><GraduationCap size={11} /> Turmas</span>
                  <button className="sdb-linkbtn" style={{ fontSize: 11 }} onClick={() => setShowJoinTurma(true)}>
                    <Plus size={11} /> Entrar noutra
                  </button>
                </header>

                <div className="sdb-turma-list">
                  {schoolClasses.map(cls => (
                    <button key={cls.id} className="sdb-turma-card" onClick={() => navigate(`/turma/${cls.code}`)}>
                      <div className="sdb-turma-card-left">
                        <span className="sdb-turma-name">{cls.name}</span>
                        {cls.subject && <span className="sdb-turma-sub">{cls.subject}</span>}
                      </div>
                      {cls.teacher_name && <span className="sdb-turma-teacher">{cls.teacher_name}</span>}
                    </button>
                  ))}
                </div>

                {profNotifs.length > 0 && (
                  <div className={`sdb-school-section${schoolClasses.length > 0 ? ' sdb-school-section--sep' : ''}`}>
                    <span className="sdb-eyebrow">Feedback do professor</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                      {profNotifs.map(n => (
                        <button key={n.id} className="sdb-feedback-row" onClick={() => openFeedback(n)}>
                          <span className="sdb-feedback-msg">{n.message}</span>
                          <ArrowRight size={13} style={{ flexShrink: 0, color: 'var(--color-text-tertiary)' }} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {pendingTasks.length > 0 && (
                  <div className={`sdb-school-section${(schoolClasses.length > 0 || profNotifs.length > 0) ? ' sdb-school-section--sep' : ''}`}>
                    <header className="sdb-panel-head" style={{ marginBottom: 8 }}>
                      <span className="sdb-eyebrow">
                        <ClipboardCheck size={11} /> Tarefas <span className="sdb-count">{pendingTasks.length}</span>
                      </span>
                    </header>
                    <div className="sdb-task-list">
                      {pendingTasks.slice(0, 4).map(t => {
                        const isOverdue = t.due_date && new Date(t.due_date + 'T23:59:59') < new Date()
                        const isDone = justDone === t.id
                        return (
                          <div key={t.id} className={`sdb-task-row${isDone ? ' is-done' : ''}`}>
                            <button className="sdb-task-check" onClick={() => completeTask(t.id)} aria-label="Marcar como feita">
                              {isDone ? <Check size={12} color="var(--color-success)" /> : <span className="sdb-task-check-circle" />}
                            </button>
                            <div className="sdb-task-body">
                              <span className="sdb-task-title">{t.title}</span>
                              {t.classes?.name && <span className="sdb-task-class">{t.classes.name}</span>}
                            </div>
                            {t.due_date && (
                              <span className={`sdb-task-due${isOverdue ? ' is-late' : ''}`}>
                                {isOverdue ? 'Atrasada' : new Date(t.due_date + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}
                              </span>
                            )}
                          </div>
                        )
                      })}
                      {pendingTasks.length > 4 && (
                        <span className="sdb-task-more">+{pendingTasks.length - 4} mais</span>
                      )}
                    </div>
                  </div>
                )}

              </section>
            )}

            {dashTab === 'turma' && isSchoolAccount && focusProject && checkGate('weeklyRecap').allowed && (
              <RecapsPanel recaps={recaps} />
            )}

            {dashTab === 'turma' && isSchoolAccount && checkGate('weeklyRecap').allowed && (
              <WeeklyPostCard project={focusFull} entries={entries} streak={streak} />
            )}

            {/* Nada de turma para mostrar: nenhuma turma, feedback, tarefa
                nem recap — convida a entrar numa turma em vez de ficar vazio. */}
            {dashTab === 'turma' && isSchoolAccount
              && schoolClasses.length === 0 && profNotifs.length === 0 && pendingTasks.length === 0
              && !(checkGate('weeklyRecap').allowed && focusProject) && (
              <section className="sdb-panel" style={{ textAlign: 'center' }}>
                <span className="sdb-eyebrow"><GraduationCap size={11} /> Turma</span>
                <p style={{ margin: '10px 0 16px', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
                  Ainda não estás em nenhuma turma.
                </p>
                <Button size="sm" onClick={() => setShowJoinTurma(true)}>
                  <GraduationCap size={14} /> Entrar numa turma
                </Button>
              </section>
            )}

            {dashTab === 'projetos' && <>

            {/* WeeklyRecapTeaser já vive na coluna da Agenda (sdb-o-recap,
                mais abaixo), não aqui — manter as duas em sítios diferentes
                duplicava a faixa na mesma página. */}
            {!isSchoolAccount && planId === 'free' && recapTeaserDismissed && nudgeSignal && !nudgeBannerDismissed && (
              <LimitNudgeBanner
                userId={user.id}
                feature={nudgeSignal.feature}
                used={nudgeSignal.used}
                limit={nudgeSignal.limit}
                onDismiss={() => setNudgeBannerDismissed(true)}
                onUpgrade={() => {
                  logFunnelEvent('nudge_clicked', nudgeSignal.feature)
                  setShowUpgradeModal(nudgeSignal.feature)
                }}
              />
            )}

            {featuredWeekNotice && (
              <FeaturedWeekBanner
                projectName={featuredWeekNotice.projectName}
                onDismiss={markFeaturedWeekSeen}
              />
            )}

            {myInterests.length > 0 && (
              <section className="sdb-panel sdb-panel--tint sdb-o-recruiter sdb-opportunity">
                <header className="sdb-panel-head">
                  <span className="sdb-eyebrow sdb-eyebrow--brand"><Star size={11} /> Interesse de empresa</span>
                </header>
                <ul className="sdb-opportunity-list">
                  {myInterests.slice(0, 3).map(item => {
                    const rec = item.recruiterProfile
                    return (
                      <li key={`${rec.id}-${item.project.id}`}>
                        <div>
                          <strong>{rec.company || rec.full_name || rec.username}</strong>
                          <span> guardou “{item.project.name}”</span>
                        </div>
                        <Button size="sm" variant="secondary" icon={<MessageSquare size={12} />}
                          onClick={() => navigate(`/mensagens?to=${rec.id}`)}>
                          Responder
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <div className="sdb-o-pulse">
              {(() => {
                if (loadingProjects || (focusProject && loadingEntries)) {
                  return <div className="sdb-pinned-card" style={{ height: 160, display:'flex', alignItems:'center', justifyContent:'center' }}><div className="skel" style={{ width:'80%', height:20, borderRadius:6 }} /></div>
                }
                const manuallyPinned = projects.filter(p => p.dashboard_pinned === true)
                const focusExplicitlyUnpinned = focusFull?.dashboard_pinned === false
                const showAutoFocus = focusFull && manuallyPinned.length === 0 && !focusExplicitlyUnpinned
                const focusIsPap = focusFull && (focusFull.is_pap || focusFull.project_type === 'pap')
                return (
                  <>
                    {showAutoFocus && (
                      <PinnedProjectCard
                        project={{ ...focusFull, review_status: focusProject?.review_status, teacher_score: focusFull?.teacher_score ?? focusProject?.teacher_score }}
                        auto
                        coverage={focusIsPap ? coverage : null}
                        onOpenReport={focusIsPap ? () => setShowReport(true) : null}
                        onUnpin={() => {
                          setProjects(prev => prev.map(p => p.id === focusFull.id ? { ...p, dashboard_pinned: false } : p))
                          setFocusFull(p => ({ ...p, dashboard_pinned: false }))
                          supabase.from('projects').update({ dashboard_pinned: false }).eq('id', focusFull.id)
                            .then(({ error }) => { if (error) console.error('[unpin]', error.message) })
                        }}
                        onEdit={() => navigate(`/editar/${focusFull.slug}`)}
                        onDelete={() => deleteProject(focusFull.id)}
                        onOpen={() => navigate(`/projeto/${focusFull.slug}`)}
                        onOpenDiary={() => navigate(`/projeto/${focusFull.slug}/diario`)}
                        onLog={kind => { setComposerProject(focusFull); setComposerKind(kind) }}
                        onShare={() => setShareProject(focusFull)}
                        activeThisWeek={activeThisWeek} streak={streak} daysLeftInWeek={daysLeftInWeek}
                      />
                    )}
                    {manuallyPinned.map(pinned => {
                      const pinnedIsPap = pinned.is_pap || pinned.project_type === 'pap'
                      return (
                        <PinnedProjectCard
                          key={pinned.id}
                          project={pinned}
                          coverage={pinnedIsPap ? coverage : null}
                          onOpenReport={pinnedIsPap ? () => setShowReport(true) : null}
                          onUnpin={() => {
                            toggleDashboardPinned(pinned.id)
                            if (focusFull?.id === pinned.id) {
                              setFocusFull(p => p ? { ...p, dashboard_pinned: false } : p)
                            }
                          }}
                          onEdit={() => navigate(`/editar/${pinned.slug}`)}
                          onDelete={() => deleteProject(pinned.id)}
                          onOpen={() => navigate(`/projeto/${pinned.slug}`)}
                          onOpenDiary={() => navigate(`/projeto/${pinned.slug}/diario`)}
                          onLog={kind => { setComposerProject(pinned); setComposerKind(kind) }}
                          onShare={() => setShareProject(pinned)}
                          activeThisWeek={activeThisWeek} streak={streak} daysLeftInWeek={daysLeftInWeek}
                        />
                      )
                    })}
                  </>
                )
              })()}
            </div>

            {!isEmptyState && (
              <div className="sdb-mobile-stats">
                {isSchoolAccount && checkGate('weeklyRecap').allowed ? (
                  <div className="sdb-stat-tile">
                    <span className="sdb-eyebrow" style={{ color: 'var(--color-warning)' }}>Atividade</span>
                    <div className="sdb-stat-tile-num" style={{ color: 'var(--color-warning)' }}>{streak}</div>
                    <span className="sdb-stat-tile-label">
                      {streak === 1 ? 'semana' : 'semanas'} seguidas
                      {' · '}{activeThisWeek ? 'esta semana feita' : 'falta esta semana'}
                    </span>
                    <div className="sdb-daydots" style={{ marginTop: 'auto', paddingTop: 10 }}>
                      {last7.map(d => (
                        <span key={d.iso} className={`sdb-daydot${d.active ? ' is-active' : ''}`} />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="sdb-stat-tile">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 26 }}>
                      <span className="sdb-eyebrow">Projetos</span>
                      <Layers size={13} color="var(--color-text-tertiary)" />
                    </div>
                    <div className="sdb-stat-tile-num">{projects.length}</div>
                    <span className="sdb-stat-tile-label">{projects.length === 1 ? 'projeto criado' : 'projetos criados'}</span>
                  </div>
                )}
                <div className="sdb-stat-tile">
                  <span className="sdb-eyebrow sdb-eyebrow--brand">Potencial</span>
                  <div className="sdb-stat-tile-num" style={{ color: getScoreColor(potential) }}>{potential}</div>
                  <span className="sdb-stat-tile-label">/100</span>
                </div>
              </div>
            )}

            {isEmptyState && (
              <section className="sdb-first-project sdb-first-project--accent" onClick={() => navigate('/novo')}>
                {/* Terceira versão, experimental (o Gustavo ainda não
                    decidiu): fundo azul sólido, a mesma energia do cartão
                    "Experimenta o Plus" ao lado, com a moldura tracejada +
                    "+" centrada e maior em vez do ícone de folha pequeno
                    num badge, que achou "vazio a mais". */}
                <span className="sdb-first-project-mark">
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="4" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3.2 3.2" strokeLinecap="round" />
                    <path d="M12 9v6M9 12h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </span>
                <h2 className="sdb-first-project-title">Cria ou carrega o teu primeiro projeto</h2>
                <Button
                  iconRight={<ArrowRight size={15} />}
                  onClick={e => { e.stopPropagation(); navigate('/novo') }}
                  style={{ background: '#fff', color: 'var(--color-primary-deep)' }}
                >
                  Começar
                </Button>
              </section>
            )}

            {isEmptyState && (
              <section
                onClick={() => navigate('/aprende')}
                style={{
                  cursor: 'pointer',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 20,
                  padding: '24px 24px 20px',
                  display: 'flex', flexDirection: 'column', gap: 12,
                  transition: 'border-color 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--color-primary)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--color-border)'}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-heading)', letterSpacing: '-0.3px', color: 'var(--color-text)' }}>
                    Novo por aqui?
                  </span>
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                    Em menos de 5 minutos aprendes tudo o que precisas para tirar o máximo partido do Showo.
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--color-primary)', fontSize: 13, fontWeight: 600 }}>
                  Ver guia <ArrowRight size={13} />
                </div>
              </section>
            )}

            {focusProject && (
              <div className="sdb-duo sdb-o-rhythm">
                <ActivityPanel buckets={activityBuckets} streak={streak} />
              </div>
            )}

            {(otherProjects.length > 0 || collabProjects.length > 0) && (() => {
              const featuredCount = projects.filter(p => p.featured).length
              const canFeature = featuredCount < 3
              const sortedOther = [...otherProjects].sort((a, b) => {
                if (a.featured && !b.featured) return -1
                if (!a.featured && b.featured) return 1
                return (a.featured_order ?? 99) - (b.featured_order ?? 99)
              })
              return (
              <section className="sdb-panel sdb-panel--flush sdb-o-portfolio">
                <header className="sdb-panel-head sdb-panel-head--inset">
                  <span className="sdb-eyebrow">
                    Portfólio <span className="sdb-count">{otherProjects.length + collabProjects.length}</span>
                  </span>
                  <button className="sdb-linkbtn" onClick={() => navigate('/novo')}>
                    <Plus size={12} /> Novo projeto
                  </button>
                </header>
                <ul className="sdb-projlist">
                  {sortedOther.map(p => (
                    <ProjectRow key={p.id} project={p}
                      onOpen={() => navigate(`/projeto/${p.slug}`)}
                      onEdit={() => navigate(`/editar/${p.slug}`)}
                      onCopy={() => copyProjectLink(p.slug)}
                      copied={copiedSlug === p.slug}
                      onDelete={() => deleteProject(p.id)}
                      onToggleFeatured={toggleFeatured}
                      canFeature={canFeature}
                      onToggleDashboardPin={toggleDashboardPinned}
                      isSpotlighted={featuredProjectIds.has(p.id)}
                    />
                  ))}
                  {collabProjects.map(p => (
                    <ProjectRow key={p.id} project={p} shared
                      onOpen={() => navigate(`/projeto/${p.slug}`)}
                      onEdit={() => navigate(`/projeto/${p.slug}`)}
                      onCopy={() => copyProjectLink(p.slug)}
                      copied={copiedSlug === p.slug}
                      isSpotlighted={featuredProjectIds.has(p.id)}
                    />
                  ))}
                </ul>
              </section>
              )
            })()}

            </>}

            {/* Tab "Agenda" (pedido do Gustavo, 10-11/12): primeira versão
                só punha o widget pequeno maior, sem mais nada à volta,
                pareceu incompleto. Agora é o AgendaFullPanel: alterna
                Mês/Semana, lista de "Próximos" ao lado, legenda das
                cores — e a coluna de contexto fica escondida de todo
                nesta tab (ver mais abaixo), para o calendário ocupar o
                ecrã a sério, sem nada a competir com ele. */}
            {dashTab === 'agenda' && (
              <div className="sdb-agenda-full">
                <AgendaFullPanel
                  events={calendarEvents}
                  onAddReminder={date => setShowAddReminder(date instanceof Date ? date : new Date())}
                  onSync={() => setShowCalendarSync(true)}
                  onEventClick={handleEventClick}
                  showDefense={isSchoolAccount}
                />
              </div>
            )}

          </div>

          {/* ── Coluna de contexto ── */}
          {/* Escondida de todo na tab Agenda (Gustavo, 11/12): com o
              calendário a ecrã inteiro, o cartão de Potencial ao lado
              ficava a competir, parecia duas colunas desequilibradas em
              vez de um ecrã dedicado. */}
          {dashTab !== 'agenda' && (
          <div className="sdb-col">

            {/* Por cima da Agenda, não na coluna principal: o Gustavo não
                gostou do cartão largo ali, competia com o resto do
                dashboard. O WeeklyRecapTeaser já está desenhado para esta
                largura (empilhado), não é o mesmo componente adaptado à
                força. Mesma ordem em mobile, logo antes da Agenda
                (sdb-o-recap tem o mesmo `order`, 8, e vem antes dela no
                DOM, por isso aparece primeiro no empate). */}
            {!isSchoolAccount && planId === 'free' && !recapTeaserDismissed && (
              <div className="sdb-o-recap">
                <WeeklyRecapTeaser userId={user.id} onDismiss={() => setRecapTeaserDismissed(true)} onUpgrade={() => setShowUpgradeModal('weeklyRecap')} />
              </div>
            )}

            {/* Contas B2C: mostra este widget pequeno em todas as tabs
                menos "Agenda" (onde já está a versão a ecrã inteiro, ver
                acima, duplicar seria estranho). Contas de escola: continua
                só na tab Turma, como já era — tê-la sempre visível nas
                duas tornava a troca de tab inútil para metade do ecrã, o
                Gustavo notou isto. */}
            {((!isSchoolAccount && dashTab !== 'agenda') || dashTab === 'turma') && (
              <div className="sdb-o-agenda">
                <AgendaPanel
                  events={calendarEvents}
                  onAddReminder={date => setShowAddReminder(date instanceof Date ? date : new Date())}
                  onSync={() => setShowCalendarSync(true)}
                  onEventClick={handleEventClick}
                />
              </div>
            )}

            {!isEmptyState && potentialPanel}

          </div>
          )}
        </div>
      </div>
    </div>
  )
}


/* ── Missão única: próximo passo do utilizador novo ──────────────────────── */

/* ── Tutorial: Potencial ──────────────────────────────────────────────────── */

function PotentialTutorial({ potential, onDismiss }) {
  const [step, setStep] = useState(0)
  const color = potential >= 80 ? 'var(--color-success)'
    : potential >= 60 ? 'var(--color-primary)'
    : potential >= 40 ? 'var(--color-info)'
    : potential >= 20 ? 'var(--color-warning)'
    : 'var(--color-error)'

  return (
    <div className="ptut-backdrop" onClick={onDismiss}>
      <div className="ptut-card" onClick={e => e.stopPropagation()}>
        {step === 0 ? (
          <>
            <span className="sdb-eyebrow sdb-eyebrow--brand">O teu perfil</span>
            <h2 className="ptut-title">O teu Potencial</h2>
            <div className="ptut-score-row">
              <span className="ptut-score" style={{ color }}>{potential}</span>
              <span className="ptut-of">/100</span>
            </div>
            <div className="ptut-bar">
              <span className="ptut-bar-fill" style={{ width: `${potential}%`, background: color }} />
            </div>
            <p className="ptut-body">
              O Potencial sobe à medida que o teu portfólio cresce: mais projetos completos
              (criados ou adicionados), o perfil preenchido, e validação de professores e
              recrutadores. É o teu indicador de crescimento na plataforma e só tu o consegues ver.
            </p>
            <div className="ptut-actions">
              <button className="sdb-btn sdb-btn--solid" onClick={() => setStep(1)}>Continuar</button>
            </div>
          </>
        ) : (
          <>
            <span className="sdb-eyebrow sdb-eyebrow--brand">Antes de continuares</span>
            <h2 className="ptut-title">Sobre os scores dos projetos</h2>
            <p className="ptut-body">
              Os projetos têm um score gerado automaticamente pela IA com base no que
              preencheste. Serve para te dar uma ideia de onde podes melhorar antes de entregar.
            </p>
            <p className="ptut-body ptut-body--warn">
              Este score é completamente privado e não substitui a avaliação do teu professor.
              É uma ferramenta tua, não uma nota.
            </p>
            <div className="ptut-actions">
              <button className="sdb-btn sdb-btn--solid" onClick={onDismiss}>Percebi, vamos lá</button>
            </div>
          </>
        )}
        <div className="ptut-steps">
          <span className={`ptut-dot${step === 0 ? ' is-active' : ''}`} />
          <span className={`ptut-dot${step === 1 ? ' is-active' : ''}`} />
        </div>
      </div>
    </div>
  )
}

/* ── Linha de projeto (portfólio) ─────────────────────────────────────────── */

function ProjectRow({ project, shared, onOpen, onEdit, onCopy, copied, onDelete, onToggleFeatured, canFeature, onToggleDashboardPin, isSpotlighted }) {
  const [confirm, setConfirm] = useState(false)

  return (
    <li className={`sdb-projrow${project.featured ? ' sdb-projrow--featured' : ''}`}>
      <span className="sdb-projrow-score">
        <span className="sdb-projrow-num">{project.score ?? '—'}</span>
      </span>

      <button className="sdb-projrow-main" onClick={onOpen}>
        <span className="sdb-projrow-name">
          {project.name}
          {shared && <span className="sdb-projrow-tag">partilhado</span>}
          {isSpotlighted && <span className="sdb-projrow-spotlight"><Fire size={11} /> Em destaque</span>}
        </span>
        <span className="sdb-projrow-area">{project.area || 'Sem área definida'}</span>
      </button>

      <span className="sdb-projrow-actions">
        {confirm ? (
          <>
            <button className="sdb-projrow-danger" onClick={() => { onDelete(); setConfirm(false) }}>Apagar</button>
            <button className="sdb-linkbtn" onClick={() => setConfirm(false)}>Manter</button>
          </>
        ) : (
          <>
            {onToggleDashboardPin && !shared && (
              <button
                className={`sdb-icon-btn sdb-icon-btn--quiet sdb-icon-btn--pin${project.dashboard_pinned ? ' is-pinned' : ''}`}
                onClick={() => onToggleDashboardPin(project.id)}
                title={project.dashboard_pinned ? 'Remover da dashboard' : 'Fixar na dashboard'}
                aria-label="Fixar na dashboard"
              >
                <Pin size={13} />
              </button>
            )}
            <button className="sdb-icon-btn sdb-icon-btn--quiet" onClick={onEdit} title="Editar" aria-label="Editar projeto">
              <Pencil size={13} />
            </button>
            <button className="sdb-icon-btn sdb-icon-btn--quiet" onClick={onCopy}
              title={copied ? 'Copiado' : 'Copiar link'} aria-label="Copiar link do projeto">
              {copied ? <Check size={16} /> : <Link size={16} />}
            </button>
            {!shared && (
              <button className="sdb-icon-btn sdb-icon-btn--quiet sdb-icon-btn--danger"
                onClick={() => setConfirm(true)} title="Apagar" aria-label="Apagar projeto">
                <Trash2 size={13} />
              </button>
            )}
          </>
        )}
      </span>
    </li>
  )
}

/* ── Card de projecto fixado na dashboard ─────────────────────────────────── */
const TYPE_MAP = { pap: 'Projeto Final', internship: 'Estágio', group: 'Trabalho de grupo', personal: 'Projeto pessoal', competition: 'Competição', presentation: 'Apresentação' }

function PinnedProjectCard({ project, auto, coverage, onOpenReport, onUnpin, onEdit, onDelete, onOpen, onOpenDiary, onLog, onShare, activeThisWeek, streak, daysLeftInWeek }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const typeLabel = auto ? 'Em foco' : (project.is_pap ? 'Projeto Final' : (TYPE_MAP[project.project_type] || 'Projeto'))

  return (
    <section
      className="sdb-pinned-card"
      style={{ cursor: onOpen ? 'pointer' : undefined, ...(project.cover_url ? { '--cover-bg': `url(${project.cover_url})` } : {}) }}
      data-has-cover={!!project.cover_url}
      onClick={onOpen}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onKeyDown={onOpen ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() } }) : undefined}
    >
      <div
        className="sdb-pinned-head"
      >
        <div className="sdb-pinned-head-left">
          <span className="sdb-pinned-type">{typeLabel}</span>
        </div>
        {/* O cartão todo abre o projeto agora (pedido do Gustavo — no mobile
            só os botões eram clicáveis, o resto do cartão não fazia nada).
            Os botões aqui dentro continuam com a sua própria ação, por isso
            têm de parar a propagação antes de chegar ao onClick do cartão. */}
        <div className="sdb-pinned-head-right" onClick={e => e.stopPropagation()}>
          {confirmDelete ? (
            <>
              <button className="sdb-pulse-danger-confirm" onClick={() => { onDelete(); setConfirmDelete(false) }}>Apagar</button>
              <button className="sdb-icon-btn" onClick={() => setConfirmDelete(false)}>✕</button>
            </>
          ) : (
            <>
              {auto && (
                <button className="sdb-icon-btn sdb-icon-btn--quiet" onClick={onUnpin} title="Remover da dashboard">
                  ✕
                </button>
              )}
              {!auto && (
                <button className="sdb-icon-btn sdb-icon-btn--pin is-pinned" onClick={onUnpin} title="Desafixar da dashboard" aria-label="Desafixar da dashboard">
                  <Pin size={14} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="sdb-pinned-body">
        <div className="sdb-pinned-name-row">
          <h2 className="sdb-pinned-name" title={project.name}>{project.name}</h2>
          {project.score != null && <span className="sdb-pinned-score">{project.score}</span>}
        </div>
        <div className="sdb-pinned-meta">
          {project.area && <span>{project.area}</span>}
          {project.ai_tagline && <span className="sdb-pinned-tagline">"{project.ai_tagline}"</span>}
          {project.review_status === 'ready_for_defense' && (
            <span className="sdb-review-badge sdb-review-badge--ok">Pronto para defesa</span>
          )}
          {project.review_status === 'needs_revision' && (
            <span className="sdb-review-badge sdb-review-badge--warn">A rever</span>
          )}
          {project.teacher_score != null && (
            <span className="sdb-review-badge sdb-review-badge--score">Nota prof.: {project.teacher_score}</span>
          )}
          {project.defense_date && (() => {
            const today = new Date(); today.setHours(0,0,0,0)
            const target = new Date(project.defense_date + 'T00:00:00')
            const days = Math.ceil((target - today) / 86400000)
            if (days < 0) return null
            const label = days === 0 ? 'é hoje' : days === 1 ? 'é amanhã' : `faltam ${days} dias`
            return (
              <span className={`sdb-deadline${days <= 7 ? ' is-close' : ''}`} style={{ fontSize: 12 }}>
                {target.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })} — {label}
              </span>
            )
          })()}
        </div>

        {coverage && (
          <div className="sdb-pinned-pap">
            <div className="sdb-coverage-rail sdb-coverage-rail--plain" style={{ margin: '6px 0 4px' }}>
              {coverage.sections.map(s => (
                <span key={s.id} className={`sdb-coverage-seg${s.covered ? ' is-on' : ''}`} title={s.label} />
              ))}
            </div>
            <div className="sdb-pinned-pap-foot">
              <span>Projeto Final · {coverage.covered}/{coverage.total} secções</span>
              {onOpenReport && (
                <button className="sdb-linkbtn" onClick={e => { e.stopPropagation(); onOpenReport() }}>Ver rascunho</button>
              )}
            </div>
          </div>
        )}

        {!activeThisWeek && (
          <button className="sdb-diary-nudge" onClick={e => { e.stopPropagation(); onLog?.('update') }}>
            <Sparkles size={11} />
            {streak > 0
              ? `Ainda não registaste nada esta semana — ${daysLeftInWeek === 1 ? 'falta 1 dia' : `faltam ${daysLeftInWeek} dias`} para manteres a sequência`
              : 'Regista o teu progresso esta semana para começares uma sequência'}
          </button>
        )}
        <div className="sdb-pinned-foot" onClick={e => e.stopPropagation()}>
          <button className="sdb-btn sdb-btn--solid sdb-btn--sm" onClick={() => onLog?.('progresso')}>
            <Plus size={13} /> Registar
          </button>
          <button className="sdb-btn sdb-btn--quiet sdb-btn--sm" onClick={onOpenDiary}>
            <BookOpen size={13} /> Diário
          </button>
          <button className="sdb-btn sdb-btn--quiet sdb-btn--sm" onClick={onEdit}>
            <Pencil size={13} /> Editar
          </button>
          {onShare && (
            <button className="sdb-btn sdb-btn--quiet sdb-btn--sm sdb-pinned-share" onClick={onShare} title="Partilhar" aria-label="Partilhar">
              <Share2 size={13} />
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
