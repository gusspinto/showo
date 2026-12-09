import './HomeStats.css'

// ══ HomeStats — prova social entre o hero e "Problemas que resolvemos" ══
// Números reais (SQL confirmado a 25/11: 1805 utilizadores, 955 projetos
// full; e a 09/12: 1887 utilizadores, 1021 projetos (passou de 1000), 98
// escolas distintas com pelo menos 1 aluno com projeto publicado),
// apresentados arredondados
// para baixo com "+", nunca inflados. Rótulo diz só "escolas", nunca
// "escolas profissionais": o Showo é B2C puro (decisão 26/10), e o
// "profissionais" sugeria que isto é só para alunos do ensino profissional.
// Pedido do Gustavo: o público vem muito de redes sociais e conhecidos
// (colegas, ex-professores), por isso mesmo um número pequeno em termos
// absolutos tem peso social quando é alguém que conhecem a usar.
// 25/11 (3ª ronda): voltou à versão simples (sem cartão/ícone), com linhas
// a emoldurar a secção para lhe dar presença. "1.800" com ponto de milhar
// em vez de "1800": lê-se como um número real medido, não um valor redondo
// inventado.
export default function HomeStats() {
  const stats = [
    { value: '1.800+', label: 'pessoas já usam o Showo' },
    { value: '1.000+', label: 'projetos partilhados' },
    { value: '95+', label: 'escolas diferentes' },
  ]

  return (
    <div className="hs-section">
      <div className="hs-inner">
        {stats.map((s) => (
          <div className="hs-stat" key={s.label}>
            <span className="hs-value">{s.value}</span>
            <span className="hs-label">{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
