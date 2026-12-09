import { useEffect, useRef, useState } from 'react'
import './VslWelcomeModal.css'

/*
 * Vídeo de boas-vindas pós-signup, em clipes curtos (passo 1, 2, 3...).
 * Skip só fica disponível depois do clipe acabar, mas vai enchendo durante
 * a reprodução, como um ad-skip, para a pessoa saber quanto falta sem poder
 * saltar antes do fim de cada clipe.
 *
 * Ainda não está ligado ao fluxo de signup real (ver docs/licoes-aprendidas.md
 * sobre não dar UI como pronta sem teste visual). Falta: os ficheiros de
 * vídeo (VSL por gravar) e decidir onde isto é disparado.
 *
 * Sem botão de fechar de propósito: o suposto é ver o vídeo até ao fim,
 * não há atalho dentro da UI. Decisão do Gustavo, 09/12.
 *
 * onError dispara se um clipe não carregar (404, ficheiro corrompido), para
 * quem usa a comporta deixar passar em silêncio em vez de bloquear toda a
 * gente por um ficheiro em falta.
 *
 * Uso: <VslWelcomeModal clips={[{src: '/vsl/passo-1.mp4'}, ...]} onComplete={fn} onError={fn} />
 */
export default function VslWelcomeModal({ clips, onComplete, onError }) {
  const [index, setIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [canSkip, setCanSkip] = useState(false)
  const videoRef = useRef(null)

  const clip = clips[index]
  const isLast = index === clips.length - 1

  useEffect(() => {
    setProgress(0)
    setCanSkip(false)
  }, [index])

  function advance() {
    if (isLast) {
      onComplete?.()
    } else {
      setIndex((i) => i + 1)
    }
  }

  function handleTimeUpdate() {
    const v = videoRef.current
    if (!v || !v.duration) return
    const pct = Math.min(100, (v.currentTime / v.duration) * 100)
    setProgress(pct)
    if (pct >= 100) setCanSkip(true)
  }

  function handleSkipClick() {
    if (!canSkip) return
    advance()
  }

  return (
    <div className="vsl-overlay" role="dialog" aria-modal="true">
      <div className="vsl-frame">
        <video
          key={clip.src}
          ref={videoRef}
          className="vsl-video"
          src={clip.src}
          poster={clip.poster}
          autoPlay
          playsInline
          onTimeUpdate={handleTimeUpdate}
          onEnded={() => { setCanSkip(true); advance() }}
          onError={onError}
        />

        <div className="vsl-steps">
          {clips.map((_, i) => (
            <span
              key={i}
              className={`vsl-step-dot ${i < index ? 'done' : i === index ? 'active' : ''}`}
            />
          ))}
        </div>

        <button
          type="button"
          className={`vsl-skip ${canSkip ? 'vsl-skip-ready' : ''}`}
          onClick={handleSkipClick}
          disabled={!canSkip}
          aria-label={canSkip ? (isLast ? 'Continuar' : 'Próximo passo') : 'Aguarda o fim deste passo'}
        >
          <span className="vsl-skip-fill" style={{ width: `${progress}%` }} />
          <span className="vsl-skip-label">
            {canSkip ? (isLast ? 'Continuar' : 'Próximo') : 'A carregar...'}
          </span>
        </button>
      </div>
    </div>
  )
}
