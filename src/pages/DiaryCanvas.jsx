import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeftIcon as ArrowLeft } from '@solar-icons/react/bold/arrow-left'
import { NotebookMinimalisticIcon as StickyNote } from '@solar-icons/react/bold/notebook-minimalistic'
import { LightbulbIcon as Lightbulb } from '@solar-icons/react/bold/lightbulb'
import { StarIcon as Star } from '@solar-icons/react/bold/star'
import { TrashBinMinimalisticIcon as Trash2 } from '@solar-icons/react/bold/trash-bin-minimalistic'
import { MagnifierZoomInIcon as ZoomIn } from '@solar-icons/react/bold/magnifier-zoom-in'
import { MagnifierZoomOutIcon as ZoomOut } from '@solar-icons/react/bold/magnifier-zoom-out'
import { RestartIcon as RotateCcw } from '@solar-icons/react/bold/restart'
import { PlusIcon as Plus } from '../components/icons/PlusIcon'
import { UndoLeftIcon as Undo2 } from '@solar-icons/react/bold/undo-left'
import { RefreshIcon as Redo2 } from '@solar-icons/react/bold/refresh'
import { DisketteIcon as Save } from '@solar-icons/react/bold/diskette'
import { CheckCircleIcon as Check } from '@solar-icons/react/bold/check-circle'
import { AltArrowDownIcon as ChevronDown } from '@solar-icons/react/bold/alt-arrow-down'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { pickFocusProject } from '../lib/focusProject'
import './DiaryCanvas.css'

const CARD_TYPES = {
  note:      { label: 'Nota',     w: 220, h: 160, color: '#0f1623' },
  idea:      { label: 'Ideia',    w: 220, h: 160, color: '#0d1733' },
  highlight: { label: 'Destaque', w: 260, h: 120, color: '#1a1200' },
}

const KIND_LABELS = {
  progresso: 'Progresso', dificuldade: 'Dificuldade', decisao: 'Decisão',
  pesquisa: 'Pesquisa', ideia: 'Ideia', resultado: 'Resultado',
  nota: 'Nota', aprendizagem: 'Aprendizagem', conquista: 'Conquista',
  auto: 'Automático',
}

/* Map the key stored in previewStyle to the actual CSS font-family string */
const TITLE_FONT_MAP = {
  croogla:  { css: 'Croogla, sans-serif',            gfName: null },
  syne:     { css: 'Syne, sans-serif',               gfName: 'Syne' },
  playfair: { css: '"Playfair Display", serif',       gfName: 'Playfair+Display' },
  space:    { css: '"Space Grotesk", sans-serif',     gfName: 'Space+Grotesk' },
  fredoka:  { css: '"Fredoka One", cursive',          gfName: 'Fredoka+One' },
  inter:    { css: 'Inter, sans-serif',               gfName: null },
}

const MIN_SCALE = 0.12
const MAX_SCALE = 4
const ZOOM_F    = 0.12

export default function DiaryCanvas() {
  const { slug } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [project,    setProject]    = useState(null)
  const [items,      setItems]      = useState([])
  const [loading,    setLoading]    = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [showAddMenu, setShowAddMenu] = useState(false)

  // Seletor de projeto (rota /diario, sem slug): lista dos projetos do
  // utilizador, projeto ativo (null = diário geral, sem projeto), e o
  // dropdown, tal como no Coach IA.
  const [myProjects, setMyProjects] = useState([])
  const [activeProjectId, setActiveProjectId] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)

  const containerRef = useRef(null)
  const worldRef     = useRef(null)
  const transform    = useRef({ x: 0, y: 0, scale: 1 })
  const itemsRef     = useRef([])
  const pinchRef     = useRef(null)
  const activePtrs   = useRef(new Map())
  const saveTimers   = useRef({})
  const histTimers   = useRef({})
  const zoomLabelRef = useRef(null)
  const dirtyRef     = useRef(new Set())
  const historyRef   = useRef([])   // [{id,x,y,w,h}[]]
  const histIdxRef   = useRef(-1)
  const [histIdx, setHistIdx] = useState(-1) // mirror for button enable/disable
  const [saveState, setSaveState] = useState('idle') // 'idle'|'saving'|'saved'|'error'

  // font size state: { [itemId]: 'sm'|'md'|'lg' }
  const [fontSizes, setFontSizes] = useState({})

  useEffect(() => { itemsRef.current = items }, [items])

  // Centre view on content after initial load
  useEffect(() => {
    if (loading || !containerRef.current) return
    const its = itemsRef.current
    if (its.length === 0) return
    const minX = Math.min(...its.map(r => r.x))
    const minY = Math.min(...its.map(r => r.y))
    const maxX = Math.max(...its.map(r => r.x + r.w))
    const maxY = Math.max(...its.map(r => r.y + r.h))
    const cW = maxX - minX, cH = maxY - minY
    const rect = containerRef.current.getBoundingClientRect()
    const scale = Math.min(1, Math.min((rect.width - 80) / cW, (rect.height - 80) / cH))
    transform.current = {
      scale,
      x: (rect.width  - cW * scale) / 2 - minX * scale,
      y: (rect.height - cH * scale) / 2 - minY * scale,
    }
    applyTransform()
  }, [loading])

  // ── Transform helpers ────────────────────────────────────────────────────
  function applyTransform() {
    const { x, y, scale } = transform.current
    if (worldRef.current)
      worldRef.current.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
    // Achado pelo Pedro (reunião 09-11): o fundo de pontos (CSS, fixo no
    // contentor) não acompanhava o pan/zoom do conteúdo (transform do
    // worldRef), por isso ao arrastar as notas mexiam mas os pontos
    // ficavam parados, parecendo que o drag "não estava a mexer a sério".
    // Sincronizar position/size do fundo com o mesmo x/y/scale resolve a
    // ilusão sem mudar nada na lógica de notas/histórico.
    if (containerRef.current) {
      const dotSize = 28 * scale
      containerRef.current.style.backgroundSize = `${dotSize}px ${dotSize}px`
      containerRef.current.style.backgroundPosition = `${x}px ${y}px`
    }
    if (zoomLabelRef.current)
      zoomLabelRef.current.textContent = `${Math.round(scale * 100)}%`
  }

  function s2c(sx, sy) {
    const rect = containerRef.current.getBoundingClientRect()
    const { x, y, scale } = transform.current
    return { x: (sx - rect.left - x) / scale, y: (sy - rect.top - y) / scale }
  }

  function zoomAt(cx, cy, factor) {
    const t = transform.current
    const ns = Math.min(MAX_SCALE, Math.max(MIN_SCALE, t.scale * factor))
    if (ns === t.scale) return
    const rect = containerRef.current.getBoundingClientRect()
    const px = cx - rect.left, py = cy - rect.top
    const wx = (px - t.x) / t.scale, wy = (py - t.y) / t.scale
    transform.current = { scale: ns, x: px - wx * ns, y: py - wy * ns }
    applyTransform()
  }

  function resetZoom() {
    transform.current = { x: 0, y: 0, scale: 1 }
    applyTransform()
  }

  // ── Load: contexto (projeto da rota /projeto/:slug/diario, ou, na rota
  // /diario sem slug, a lista de projetos do utilizador + projeto em foco
  // por omissão, como no Coach IA) ────────────────────────────────────────
  useEffect(() => {
    if (!user) return
    let cancelled = false

    ;(async () => {
      if (slug) {
        const { data: proj } = await supabase
          .from('projects').select('id, name, preview_style, user_id')
          .eq('slug', slug).single()

        if (cancelled || !proj) { setLoading(false); return }
        if (proj.user_id !== user.id) {
          navigate(`/projeto/${slug}`, { replace: true }); return
        }

        setProject(proj)
        setActiveProjectId(proj.id)
        return
      }

      const { data: projs } = await supabase
        .from('projects').select('id, name, is_pap, project_type, defense_date, created_at')
        .eq('user_id', user.id).eq('entry_kind', 'full')

      if (cancelled) return
      setMyProjects(projs || [])
      const focus = pickFocusProject(projs || [])
      setProject(focus || null)
      setActiveProjectId(focus?.id ?? null)
    })()

    return () => { cancelled = true }
  }, [slug, user])

  // ── Load: itens do contexto ativo (projeto específico, ou gerais quando
  // activeProjectId é null) ────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return
    if (slug && !project) return // rota /projeto/:slug/diario ainda a carregar o projeto

    let cancelled = false
    ;(async () => {
      const base = supabase.from('diary_canvas_items').select('*').eq('user_id', user.id)
      const { data: rows } = activeProjectId
        ? await base.eq('project_id', activeProjectId).order('created_at', { ascending: true })
        : await base.is('project_id', null).order('created_at', { ascending: true })

      if (!cancelled) {
        setItems(rows || [])
        setLoading(false)
        // Histórico é por contexto (projeto ou geral): ao trocar de projeto
        // no seletor, o undo/redo de um projeto não deve aplicar-se a outro.
        // Ponto de partida: o estado tal como veio da BD.
        historyRef.current = [snapshotFields(rows || [])]
        histIdxRef.current = 0
        setHistIdx(0)
      }
    })()

    return () => { cancelled = true }
  }, [activeProjectId, user, slug, project])

  function selectDiaryProject(p) {
    setPickerOpen(false)
    if (p?.id === activeProjectId) return
    setLoading(true)
    setProject(p || null)
    setActiveProjectId(p?.id ?? null)
  }

  // Load title font from Google Fonts
  useEffect(() => {
    const key = project?.preview_style?.titleFont
    if (!key) return
    const font = TITLE_FONT_MAP[key]
    if (!font?.gfName) return
    const id = `gf-${key}`
    if (document.getElementById(id)) return
    const link = document.createElement('link')
    link.id = id; link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?family=${font.gfName}:wght@400;700;900&display=swap`
    document.head.appendChild(link)
  }, [project])

  // Auto-save all dirty items on unmount / page unload
  useEffect(() => {
    function flushAll() {
      Object.keys(saveTimers.current).forEach(id => clearTimeout(saveTimers.current[id]))
      dirtyRef.current.forEach(id => {
        const item = itemsRef.current.find(it => it.id === id)
        if (!item) return
        supabase.from('diary_canvas_items').update({
          x: item.x, y: item.y, w: item.w, h: item.h, content: item.content,
        }).eq('id', id).then(({ error }) => { if (error) console.error('[diary-canvas] flush', error.message) })
      })
    }
    window.addEventListener('beforeunload', flushAll)
    return () => { flushAll(); window.removeEventListener('beforeunload', flushAll) }
  }, [])

  // ── History helpers ─────────────────────────────────────────────────────
  // Guarda sempre o estado DEPOIS da edição (não antes): historyRef[0] é o
  // ponto de partida (carregado do load effect), e cada edição completa
  // (mover, redimensionar, escrever, criar, apagar) soma uma entrada nova
  // com o array INTEIRO de itens nesse momento. Undo/redo andam para trás/
  // frente nesta linha do tempo. Guardar o array inteiro (não só x/y/w/h) é
  // o que permite que apagar e criar cartões também sejam desfeitos, não só
  // mover/redimensionar.
  function snapshotFields(arr) {
    return arr.map(({ id, type, x, y, w, h, content, color, pinned }) => ({ id, type, x, y, w, h, content, color, pinned }))
  }

  function pushHistory(nextItems) {
    const snap = snapshotFields(nextItems)
    historyRef.current = historyRef.current.slice(0, histIdxRef.current + 1)
    historyRef.current.push(snap)
    if (historyRef.current.length > 60) historyRef.current.shift()
    histIdxRef.current = historyRef.current.length - 1
    setHistIdx(histIdxRef.current)
  }

  function applyHistorySnap(snap) {
    const snapIds = new Set(snap.map(s => s.id))
    const curItems = itemsRef.current
    const curIds = new Set(curItems.map(it => it.id))

    // Itens que saem de cena neste ponto da história (undo de um "criar",
    // ou redo de um "apagar") vs itens que voltam a existir (redo de um
    // "criar", undo de um "apagar"). Sem isto, undo/redo só mexiam em
    // posição/tamanho de cartões que já existiam dos dois lados.
    const toDelete = curItems.filter(it => !snapIds.has(it.id))
    const toInsert = snap.filter(s => !curIds.has(s.id))

    setItems(snap.map(s => {
      const cur = curItems.find(it => it.id === s.id)
      return cur ? { ...cur, ...s } : { ...s, project_id: activeProjectId, user_id: user.id, pinned: s.pinned ?? false, created_at: new Date().toISOString() }
    }))

    toDelete.forEach(it => {
      supabase.from('diary_canvas_items').delete().eq('id', it.id)
        .then(({ error }) => { if (error) console.error('[diary-canvas] undo delete', error.message) })
      dirtyRef.current.delete(it.id)
    })
    toInsert.forEach(s => {
      supabase.from('diary_canvas_items')
        .insert({ id: s.id, project_id: activeProjectId, user_id: user.id, type: s.type, x: s.x, y: s.y, w: s.w, h: s.h, content: s.content, color: s.color, pinned: s.pinned ?? false })
        .then(({ error }) => { if (error) console.error('[diary-canvas] undo insert', error.message) })
    })
    snap.filter(s => curIds.has(s.id)).forEach(s => scheduleSave(s.id))
    snap.forEach(s => {
      const el = worldRef.current?.querySelector(`[data-card-id="${s.id}"]`)
      if (el) { el.style.left = `${s.x}px`; el.style.top = `${s.y}px`; el.style.width = `${s.w}px`; el.style.height = `${s.h}px` }
    })
    setHistIdx(histIdxRef.current)
  }

  function doUndo() {
    if (histIdxRef.current <= 0) return
    histIdxRef.current--
    applyHistorySnap(historyRef.current[histIdxRef.current])
  }

  function doRedo() {
    if (histIdxRef.current >= historyRef.current.length - 1) return
    histIdxRef.current++
    applyHistorySnap(historyRef.current[histIdxRef.current])
  }

  // ── Manual save ───────────────────────────────────────────────────────────
  async function saveAll() {
    setSaveState('saving')
    Object.keys(saveTimers.current).forEach(id => clearTimeout(saveTimers.current[id]))
    const results = await Promise.all(
      itemsRef.current.map(item =>
        supabase.from('diary_canvas_items').update({
          x: item.x, y: item.y, w: item.w, h: item.h, content: item.content,
        }).eq('id', item.id)
      )
    )
    // Antes assumia sempre sucesso — "Guardado" aparecia mesmo quando uma
    // escrita tinha falhado, e o item continuava "dirty" só que já ninguém
    // ia tentar guardá-lo outra vez.
    const failed = results.filter(r => r.error)
    if (failed.length) {
      console.error('[diary-canvas] saveAll', failed.length, 'falhas', failed[0].error?.message)
      setSaveState('error')
      setTimeout(() => setSaveState('idle'), 3000)
      return
    }
    dirtyRef.current.clear()
    setSaveState('saved')
    setTimeout(() => setSaveState('idle'), 2000)
  }

  // ── Keyboard: undo/redo + deselect ───────────────────────────────────────
  useEffect(() => {
    if (loading) return
    function onKey(e) {
      const z = e.key === 'z' || e.key === 'Z'
      const y = e.key === 'y' || e.key === 'Y'
      if ((e.ctrlKey || e.metaKey) && z && !e.shiftKey) {
        e.preventDefault(); doUndo()
      }
      if ((e.ctrlKey || e.metaKey) && (y || (z && e.shiftKey))) {
        e.preventDefault(); doRedo()
      }
      if (e.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loading])

  // ── Wheel: scroll = pan, Ctrl+scroll = zoom ───────────────────────────────
  useEffect(() => {
    if (loading) return
    const el = containerRef.current
    if (!el) return
    const onWheel = e => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1 + ZOOM_F : 1 / (1 + ZOOM_F))
      } else {
        transform.current = {
          ...transform.current,
          x: transform.current.x - (e.shiftKey ? e.deltaY : e.deltaX),
          y: transform.current.y - (e.shiftKey ? 0 : e.deltaY),
        }
        applyTransform()
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    // Block Chrome browser zoom globally while diary is mounted
    const blockBrowserZoom = e => { if (e.ctrlKey || e.metaKey) e.preventDefault() }
    window.addEventListener('wheel', blockBrowserZoom, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('wheel', blockBrowserZoom)
    }
  }, [loading])

  // ── Card drag ─────────────────────────────────────────────────────────────
  function startCardDrag(e, item) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    e.stopPropagation()
    setSelectedId(item.id)
    const pos = s2c(e.clientX, e.clientY)
    const ox = pos.x - item.x
    const oy = pos.y - item.y
    const id = item.id

    function onMove(mv) {
      const p = s2c(mv.clientX, mv.clientY)
      const el = worldRef.current?.querySelector(`[data-card-id="${id}"]`)
      if (el) { el.style.left = `${p.x - ox}px`; el.style.top = `${p.y - oy}px` }
    }
    function onUp(uv) {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      const p = s2c(uv.clientX, uv.clientY)
      const nx = p.x - ox, ny = p.y - oy
      setItems(prev => prev.map(it => it.id === id ? { ...it, x: nx, y: ny } : it))
      scheduleSave(id)
      pushHistory(itemsRef.current.map(it => it.id === id ? { ...it, x: nx, y: ny } : it))
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // ── Resize ────────────────────────────────────────────────────────────────
  function startResize(e, item) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    e.stopPropagation()
    const pos = s2c(e.clientX, e.clientY)
    const startX = pos.x, startY = pos.y
    const origW = item.w, origH = item.h
    const id = item.id

    function onMove(mv) {
      const p = s2c(mv.clientX, mv.clientY)
      const nw = Math.max(140, origW + p.x - startX)
      const nh = Math.max(80,  origH + p.y - startY)
      const el = worldRef.current?.querySelector(`[data-card-id="${id}"]`)
      if (el) { el.style.width = `${nw}px`; el.style.height = `${nh}px` }
    }
    function onUp(uv) {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      const p = s2c(uv.clientX, uv.clientY)
      const nw = Math.max(140, origW + p.x - startX)
      const nh = Math.max(80,  origH + p.y - startY)
      setItems(prev => prev.map(it => it.id === id ? { ...it, w: nw, h: nh } : it))
      scheduleSave(id)
      pushHistory(itemsRef.current.map(it => it.id === id ? { ...it, w: nw, h: nh } : it))
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // ── Font size ─────────────────────────────────────────────────────────────
  const FONT_SIZES = { sm: 11, md: 13, lg: 16 }
  const FONT_CYCLE = ['sm', 'md', 'lg']
  function cycleFontSize(id) {
    setFontSizes(prev => {
      const cur = prev[id] || 'md'
      const next = FONT_CYCLE[(FONT_CYCLE.indexOf(cur) + 1) % FONT_CYCLE.length]
      return { ...prev, [id]: next }
    })
  }

  // ── Canvas pan + pinch ───────────────────────────────────────────────────
  function onContainerPointerDown(e) {
    if (e.target.closest('[data-card-id]') || e.target.closest('button')) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    setSelectedId(null)
    setShowAddMenu(false)

    activePtrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (activePtrs.current.size >= 2) {
      const pts = [...activePtrs.current.values()]
      const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      pinchRef.current = {
        startDist: d, startScale: transform.current.scale,
        startTx: transform.current.x, startTy: transform.current.y,
        midX: (pts[0].x + pts[1].x) / 2, midY: (pts[0].y + pts[1].y) / 2,
      }
      return
    }

    // Delta-based pan: track last position so pinch→single-finger doesn't jump
    let lastX = e.clientX, lastY = e.clientY

    function onMove(mv) {
      activePtrs.current.set(mv.pointerId, { x: mv.clientX, y: mv.clientY })

      if (pinchRef.current && activePtrs.current.size >= 2) {
        const pts = [...activePtrs.current.values()]
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        const el = containerRef.current
        const ns = Math.min(MAX_SCALE, Math.max(MIN_SCALE,
          pinchRef.current.startScale * d / pinchRef.current.startDist))
        const px = pinchRef.current.midX - (el?.getBoundingClientRect().left ?? 0)
        const py = pinchRef.current.midY - (el?.getBoundingClientRect().top  ?? 0)
        const wx = (px - pinchRef.current.startTx) / pinchRef.current.startScale
        const wy = (py - pinchRef.current.startTy) / pinchRef.current.startScale
        transform.current = { scale: ns, x: px - wx * ns, y: py - wy * ns }
        applyTransform()
        lastX = mv.clientX; lastY = mv.clientY
        return
      }

      transform.current = {
        ...transform.current,
        x: transform.current.x + mv.clientX - lastX,
        y: transform.current.y + mv.clientY - lastY,
      }
      lastX = mv.clientX; lastY = mv.clientY
      applyTransform()
    }

    function onUp(uv) {
      activePtrs.current.delete(uv.pointerId)
      if (activePtrs.current.size < 2) pinchRef.current = null
      // When dropping from 2→1 finger, reset lastX/Y to remaining pointer
      // so next move doesn't compute a wrong delta
      if (activePtrs.current.size === 1) {
        const rem = [...activePtrs.current.values()][0]
        lastX = rem.x; lastY = rem.y
      }
      if (activePtrs.current.size === 0) {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // ── CRUD ─────────────────────────────────────────────────────────────────
  async function addItem(type) {
    if (!user) return
    setShowAddMenu(false)
    const def = CARD_TYPES[type]
    const rect = containerRef.current.getBoundingClientRect()
    const pos = s2c(rect.left + rect.width / 2, rect.top + rect.height / 2)
    const x = pos.x - def.w / 2 + (Math.random() - 0.5) * 60
    const y = pos.y - def.h / 2 + (Math.random() - 0.5) * 60

    const { data } = await supabase
      .from('diary_canvas_items')
      .insert({ project_id: activeProjectId, user_id: user.id, type, x, y, w: def.w, h: def.h, content: '', color: def.color, pinned: false })
      .select().single()

    if (data) {
      setItems(prev => [...prev, data])
      setSelectedId(data.id)
      pushHistory([...itemsRef.current, data])
    }
  }

  async function deleteItem(id) {
    await supabase.from('diary_canvas_items').delete().eq('id', id)
    setItems(prev => prev.filter(it => it.id !== id))
    if (selectedId === id) setSelectedId(null)
    dirtyRef.current.delete(id)
    pushHistory(itemsRef.current.filter(it => it.id !== id))
  }

  function updateContent(id, content) {
    setItems(prev => prev.map(it => it.id === id ? { ...it, content } : it))
    scheduleSave(id)
    // Debounce próprio, separado do scheduleSave (que só trata de
    // persistência): cada tecla não pode virar um passo de undo, senão
    // desfazer uma frase inteira seria letra a letra. Junta o texto todo
    // escrito de seguida num único passo, só quando a pessoa pára de
    // escrever.
    clearTimeout(histTimers.current[id])
    histTimers.current[id] = setTimeout(() => {
      pushHistory(itemsRef.current.map(it => it.id === id ? { ...it, content } : it))
    }, 800)
  }

  function scheduleSave(id) {
    dirtyRef.current.add(id)
    clearTimeout(saveTimers.current[id])
    saveTimers.current[id] = setTimeout(() => {
      const item = itemsRef.current.find(it => it.id === id)
      if (!item) return
      supabase.from('diary_canvas_items').update({
        x: item.x, y: item.y, w: item.w, h: item.h, content: item.content,
      }).eq('id', id).then(({ error }) => {
        // Antes limpava o "dirty" mesmo quando a escrita falhava — o
        // supabase-js resolve a promise com { error }, nunca rejeita, por
        // isso o .then() disparava na mesma. O item ficava marcado como
        // guardado sem estar, e a alteração perdia-se para sempre: nem o
        // flushAll (que só olha para o que ainda está "dirty") a apanhava.
        if (error) { console.error('[diary-canvas] autosave', error.message); return }
        dirtyRef.current.delete(id)
      })
    }, 800)
  }

  // ── Render ───────────────────────────────────────────────────────────────
  if (loading) return <div className="dc-loading"><div className="dc-loading-spin" /></div>
  if (slug && !project) return null

  const fontKey = project?.preview_style?.titleFont
  const titleFontCss = fontKey ? (TITLE_FONT_MAP[fontKey]?.css || 'var(--font-heading)') : 'var(--font-heading)'

  const picker = !slug && myProjects.length > 0 && (
    <div style={{ position: 'relative', pointerEvents: 'auto' }}>
      <button
        onClick={() => setPickerOpen(v => !v)}
        className="dc-tb-action-btn"
        style={{ display: 'flex', alignItems: 'center', gap: 6, width: 'auto', padding: '0 10px', fontSize: 13, fontWeight: 600 }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 }}>
          {project ? project.name : 'Geral'}
        </span>
        <ChevronDown size={14} style={{ flexShrink: 0 }} />
      </button>
      {pickerOpen && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, width: 240, background: 'var(--color-bg-overlay)', border: '1px solid var(--color-border)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.3)', zIndex: 20, maxHeight: 320, overflowY: 'auto', padding: '6px 0' }}>
          <button
            onClick={() => selectDiaryProject(null)}
            style={{ display: 'block', width: '100%', textAlign: 'left', background: !activeProjectId ? 'var(--color-primary-subtle)' : 'none', border: 'none', padding: '9px 14px', fontSize: 13, fontWeight: 600, color: !activeProjectId ? 'var(--color-primary)' : 'var(--color-text)', cursor: 'pointer', fontFamily: 'inherit' }}
          >Geral (sem projeto)</button>
          <div style={{ padding: '10px 14px 7px', fontSize: 11, fontWeight: 700, color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Diário de um projeto</div>
          {myProjects.map(p => (
            <button
              key={p.id}
              onClick={() => selectDiaryProject(p)}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: activeProjectId === p.id ? 'var(--color-primary-subtle)' : 'none', border: 'none', padding: '9px 14px', fontSize: 13, color: activeProjectId === p.id ? 'var(--color-primary)' : 'var(--color-text)', fontWeight: activeProjectId === p.id ? 600 : 400, cursor: 'pointer', fontFamily: 'inherit', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >{p.name}</button>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <div className="dc-root">
      {/* Toolbar */}
      <div className="dc-toolbar">
        {/* Left: back */}
        <button className="dc-tb-back" onClick={() => navigate(slug ? `/projeto/${slug}` : '/dashboard')} title={slug ? 'Voltar ao projeto' : 'Voltar ao dashboard'}>
          <ArrowLeft size={15} />
          <span>Voltar</span>
        </button>

        {/* Center: logo + project name (ou seletor, na rota /diario) */}
        <div className="dc-tb-center">
          <img src="/icon.png" alt="Showo" className="dc-logo" />
          {slug ? (
            <div className="dc-tb-title" style={{ fontFamily: titleFontCss }}>
              <span className="dc-tb-project-name">{project.name}</span>
            </div>
          ) : picker}
        </div>

        {/* Right: undo/redo + save */}
        <div className="dc-tb-spacer" />
        <div className="dc-tb-actions">
          <button
            className="dc-tb-action-btn"
            onClick={doUndo}
            disabled={histIdx <= 0}
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            className="dc-tb-action-btn"
            onClick={doRedo}
            disabled={histIdx >= historyRef.current.length - 1}
            title="Refazer (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>
          <div className="dc-tb-divider" />
          <button
            className={`dc-tb-save-btn${saveState === 'saved' ? ' is-saved' : ''}`}
            onClick={saveAll}
            disabled={saveState === 'saving'}
            title={saveState === 'error' ? 'Falhou a guardar — tenta outra vez' : 'Guardar'}
            style={saveState === 'error' ? { background: 'var(--color-error)', color: '#fff' } : undefined}
          >
            {saveState === 'saved' ? <Check size={15} /> : <Save size={15} />}
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="dc-container"
        style={{ touchAction: 'none' }}
        onPointerDown={onContainerPointerDown}
      >
        <div ref={worldRef} className="dc-world">
          {items.map(item => {
            const def = CARD_TYPES[item.type] || CARD_TYPES.note
            const sel = selectedId === item.id
            return (
              <div
                key={item.id}
                data-card-id={item.id}
                className={`dc-card dc-card--${item.type}${sel ? ' dc-card--sel' : ''}`}
                style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
                onClick={() => setSelectedId(item.id)}
              >
                <div
                  className="dc-card-header"
                  onPointerDown={e => startCardDrag(e, item)}
                >
                  <span className="dc-card-type-label">{(item.source_kind && KIND_LABELS[item.source_kind]) || def.label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <button
                      className="dc-card-del"
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => { e.stopPropagation(); cycleFontSize(item.id) }}
                      title="Tamanho do texto"
                      style={{ fontSize: 9, fontWeight: 700, width: 'auto', padding: '0 4px', letterSpacing: 0 }}
                    >
                      {(fontSizes[item.id] || 'md').toUpperCase()}
                    </button>
                    <button
                      className="dc-card-del"
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => { e.stopPropagation(); deleteItem(item.id) }}
                      title="Eliminar card"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
                <textarea
                  className="dc-card-body"
                  value={item.content}
                  placeholder="Escreve aqui..."
                  onChange={e => updateContent(item.id, e.target.value)}
                  onPointerDown={e => e.stopPropagation()}
                  style={{ fontSize: FONT_SIZES[fontSizes[item.id] || 'md'] }}
                />
                <div
                  className="dc-resize"
                  onPointerDown={e => startResize(e, item)}
                  title="Redimensionar"
                />
              </div>
            )
          })}
        </div>
      </div>

      {/* Empty state hint */}
      {items.length === 0 && !loading && (
        <div className="dc-empty">
          <Plus size={24} strokeWidth={1.5} />
          <p>Canvas em branco. Adiciona uma nota, ideia ou destaque.</p>
        </div>
      )}

      {/* Floating add buttons — bottom center */}
      <div className="dc-float-add">
        {showAddMenu && (
          <div className="dc-float-add-menu">
            <button className="dc-add dc-add--note" onClick={() => addItem('note')}>
              <StickyNote size={13} /><span>Nota</span>
            </button>
            <button className="dc-add dc-add--idea" onClick={() => addItem('idea')}>
              <Lightbulb size={13} /><span>Ideia</span>
            </button>
            <button className="dc-add dc-add--highlight" onClick={() => addItem('highlight')}>
              <Star size={13} /><span>Destaque</span>
            </button>
          </div>
        )}
        <button
          className={`dc-float-add-btn${showAddMenu ? ' is-open' : ''}`}
          onClick={() => setShowAddMenu(v => !v)}
          title="Adicionar"
        >
          <Plus size={20} />
        </button>
      </div>

      {/* Floating zoom — bottom right */}
      <div className="dc-float-zoom">
        <button className="dc-zoom-btn" title="Reduzir"
          onClick={() => zoomAt(window.innerWidth / 2, window.innerHeight / 2, 1 / (1 + ZOOM_F))}>
          <ZoomOut size={14} />
        </button>
        <span ref={zoomLabelRef} className="dc-zoom-label">100%</span>
        <button className="dc-zoom-btn" title="Aumentar"
          onClick={() => zoomAt(window.innerWidth / 2, window.innerHeight / 2, 1 + ZOOM_F)}>
          <ZoomIn size={14} />
        </button>
        <button className="dc-zoom-btn" title="Repor zoom" onClick={resetZoom}>
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  )
}
