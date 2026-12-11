import { useState, useEffect } from 'react'
import { TrashBinTrashIcon as TrashIcon } from '@solar-icons/react/bold/trash-bin-trash'
import { CloseCircleIcon as CloseIcon } from '@solar-icons/react/bold/close-circle'
import { supabase } from '../../lib/supabase'
import { Modal, Button, SectionLabel } from '../ui'

function toISODate(d) {
  const p = n => n < 10 ? '0' + n : String(n)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/* Serve para criar e para editar um lembrete, o mesmo formulário com um
   `editing` a mais: sem ele é "Novo lembrete" (insert); com ele é "Editar
   lembrete", pré-preenchido, com "Guardar" (update) e "Remover" (delete).
   Antes só dava para criar, e clicar num lembrete já marcado não fazia
   nada, o Gustavo pediu as duas pontas. */
export default function AddReminderModal({ userId, initialDate, editing, onClose, onCreated, onSaved, onDeleted }) {
  const [title, setTitle] = useState(editing?.title || '')
  const [notes, setNotes] = useState(editing?.notes || '')
  const [time, setTime] = useState(editing?.reminder_time ? editing.reminder_time.slice(0, 5) : '')
  const [category, setCategory] = useState(editing?.category || '')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [err, setErr] = useState('')

  // Categorias próprias do utilizador: lista geridas à parte
  // (reminder_categories), não só texto escrito a cada lembrete. Pedido do
  // Gustavo 11/12: "tem de dar para selecionar, adicionar, eliminar
  // categorias", não só um campo de texto livre com sugestões.
  const [categories, setCategories] = useState([])
  const [loadingCats, setLoadingCats] = useState(true)
  const [addingCat, setAddingCat] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [catErr, setCatErr] = useState('')

  useEffect(() => {
    supabase.from('reminder_categories').select('id, name').eq('user_id', userId).order('name')
      .then(({ data }) => { setCategories(data || []); setLoadingCats(false) })
  }, [userId])

  async function handleAddCategory() {
    const name = newCatName.trim()
    if (!name) { setAddingCat(false); return }
    setCatErr('')
    const { data, error } = await supabase
      .from('reminder_categories').insert({ user_id: userId, name }).select().single()
    if (error) {
      // Nome repetido (unique por utilizador): já existe, só selecionar.
      if (error.code === '23505') { setCategory(name); setNewCatName(''); setAddingCat(false); return }
      setCatErr('Não foi possível criar a categoria.'); return
    }
    setCategories(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
    setCategory(data.name)
    setNewCatName(''); setAddingCat(false)
  }

  async function handleDeleteCategory(cat) {
    const { error } = await supabase.from('reminder_categories').delete().eq('id', cat.id).eq('user_id', userId)
    if (error) { setCatErr('Não foi possível eliminar.'); return }
    setCategories(prev => prev.filter(c => c.id !== cat.id))
    // Lembretes já marcados com este nome mantêm o texto (não é FK), só deixa
    // de aparecer na lista para escolher em lembretes novos. Se era a
    // categoria selecionada neste formulário, volta a "Sem categoria".
    if (category === cat.name) setCategory('')
  }

  // A data já vem escolhida de onde este modal é aberto (o "+" da grelha do
  // calendário ou um lembrete já marcado nessa data): não há mais um sítio
  // a abrir este modal sem já se saber o dia, por isso não é editável aqui.
  const date = editing ? editing.reminder_date : toISODate(initialDate || new Date())
  const dateLabel = new Date(date + 'T00:00:00')
    .toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })

  async function handleSubmit(e) {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true); setErr('')
    if (editing) {
      const { data, error } = await supabase
        .from('personal_reminders')
        .update({ title: title.trim(), notes: notes.trim() || null, reminder_time: time || null, category: category || null })
        .eq('id', editing.id).eq('user_id', userId)
        .select().single()
      setSaving(false)
      if (error) { setErr('Não foi possível guardar.'); return }
      onSaved?.(data); onClose()
      return
    }
    const { data, error } = await supabase
      .from('personal_reminders')
      .insert({ user_id: userId, title: title.trim(), reminder_date: date, notes: notes.trim() || null, reminder_time: time || null, category: category || null })
      .select().single()
    setSaving(false)
    if (error) { setErr('Não foi possível guardar.'); return }
    onCreated?.(data); onClose()
  }

  async function handleDelete() {
    if (!confirmDelete) { setConfirmDelete(true); return }
    setDeleting(true); setErr('')
    const { error } = await supabase.from('personal_reminders').delete().eq('id', editing.id).eq('user_id', userId)
    setDeleting(false)
    if (error) { setErr('Não foi possível remover.'); return }
    onDeleted?.(editing.id); onClose()
  }

  const inputStyle = {
    width: '100%', background: 'var(--color-input-bg)',
    border: '1px solid var(--color-input-border)',
    borderRadius: 'var(--radius-md)', padding: '10px 12px',
    color: 'var(--color-text)', fontSize: 'var(--text-base)',
    fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none',
  }

  return (
    <Modal onClose={onClose} title={editing ? 'Editar lembrete' : 'Novo lembrete'}
      subtitle={<span style={{ textTransform: 'capitalize' }}>{dateLabel}</span>}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
        <div>
          <SectionLabel>Título</SectionLabel>
          <input value={title} onChange={e => setTitle(e.target.value)} required autoFocus
            placeholder="Terminar a próxima secção do projeto" style={inputStyle} />
        </div>
        <div>
          <SectionLabel>Hora (opcional)</SectionLabel>
          <input type="time" value={time} onChange={e => setTime(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <SectionLabel>Categoria (opcional)</SectionLabel>
          {!loadingCats && (
            <select value={category} onChange={e => setCategory(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
              <option value="">Sem categoria</option>
              {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          )}
          {categories.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {categories.map(c => (
                <span key={c.id} style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  background: 'var(--color-bg-subtle)', borderRadius: 'var(--radius-full)',
                  padding: '3px 4px 3px 10px', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)',
                }}>
                  {c.name}
                  <button type="button" onClick={() => handleDeleteCategory(c)} aria-label={`Eliminar categoria ${c.name}`}
                    style={{ display: 'flex', border: 'none', background: 'none', padding: 4, cursor: 'pointer', color: 'var(--color-text-tertiary)' }}>
                    <TrashIcon size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          {addingCat ? (
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <input value={newCatName} onChange={e => setNewCatName(e.target.value)} autoFocus
                placeholder="Nome da categoria"
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCategory() } }}
                style={{ ...inputStyle, flex: 1 }} />
              <Button type="button" onClick={handleAddCategory}>Criar</Button>
              <button type="button" onClick={() => { setAddingCat(false); setNewCatName('') }}
                aria-label="Cancelar" style={{ display: 'flex', alignItems: 'center', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-text-tertiary)' }}>
                <CloseIcon size={20} />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setAddingCat(true)}
              style={{ marginTop: 8, border: 'none', background: 'none', color: 'var(--color-primary)', fontSize: 'var(--text-xs)', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
              + Nova categoria
            </button>
          )}
          {catErr && <p style={{ color: 'var(--color-error)', fontSize: 'var(--text-xs)', margin: '6px 0 0' }}>{catErr}</p>}
        </div>
        <div>
          <SectionLabel>Notas (opcional)</SectionLabel>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
            placeholder="O que falta fazer" style={{ ...inputStyle, resize: 'none', lineHeight: 1.5 }} />
        </div>
        {err && <p style={{ color: 'var(--color-error)', fontSize: 'var(--text-sm)', margin: 0 }}>{err}</p>}
        <Button type="submit" disabled={saving || !title.trim()} loading={saving} fullWidth>
          {saving ? 'A guardar…' : editing ? 'Guardar' : 'Adicionar'}
        </Button>
        {editing && (
          <Button type="button" variant="danger" fullWidth disabled={deleting} loading={deleting}
            onClick={handleDelete}>
            {confirmDelete ? 'Confirmar remoção' : 'Remover lembrete'}
          </Button>
        )}
      </form>
    </Modal>
  )
}
