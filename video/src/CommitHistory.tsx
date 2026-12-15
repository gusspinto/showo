import React from 'react';
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
  Easing,
} from 'remotion';

const COMMITS = [
  { hash: '7f3a9c2', msg: 'Criei o primeiro projeto. Deu vergonha.' },
  { hash: 'a81e40d', msg: 'Corrigi. Tentei outra vez.' },
  { hash: '2b9f701', msg: 'Aprendi uma coisa que ninguem me ensinou.' },
  { hash: 'e410ab3', msg: 'Pela primeira vez, fiquei orgulhoso do resultado.' },
];

const TERMINAL_START = 0;
const TERMINAL_DURATION = 60;
const COMMIT_STAGGER = 75;
const FIRST_COMMIT_START = TERMINAL_START + TERMINAL_DURATION;
const GRAPH_START = FIRST_COMMIT_START + COMMITS.length * COMMIT_STAGGER;
const GRAPH_DURATION = 90;
const CONTRAST_START = GRAPH_START + GRAPH_DURATION;
const CONTRAST_LINE_DURATION = 60;
const REVEAL_START = CONTRAST_START + CONTRAST_LINE_DURATION * 2;

const mono = {
  fontFamily:
    '"SF Mono", "Fira Code", "JetBrains Mono", ui-monospace, Menlo, monospace',
};

const TerminalIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const command = '$ git log --author="a tua vida"';
  const charsShown = Math.min(
    command.length,
    Math.floor(interpolate(frame, [5, TERMINAL_DURATION - 15], [0, command.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }))
  );
  const cursorOn = Math.floor(frame / 10) % 2 === 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#000000', justifyContent: 'center', padding: 80 }}>
      <div style={{ ...mono, color: '#22c55e', fontSize: 38 }}>
        {command.slice(0, charsShown)}
        <span style={{ opacity: cursorOn ? 1 : 0 }}>▋</span>
      </div>
    </AbsoluteFill>
  );
};

const CommitLog: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{ backgroundColor: '#000000', padding: '140px 80px' }}>
      {COMMITS.map((commit, i) => {
        const localStart = i * COMMIT_STAGGER;
        const entrance = spring({
          frame: frame - localStart,
          fps: 30,
          config: { damping: 18, mass: 0.6 },
        });
        const opacity = interpolate(entrance, [0, 1], [0, 1]);
        const translateY = interpolate(entrance, [0, 1], [24, 0]);

        return (
          <div
            key={commit.hash}
            style={{
              opacity,
              transform: `translateY(${translateY}px)`,
              marginBottom: 46,
            }}
          >
            <div style={{ ...mono, color: '#eab308', fontSize: 26 }}>
              commit {commit.hash}
            </div>
            <div style={{ ...mono, color: '#e5e7eb', fontSize: 30, marginTop: 6 }}>
              {commit.msg}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const GraphReveal: React.FC = () => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, GRAPH_DURATION], [0, 1], {
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  const nodeCount = COMMITS.length;
  const spacing = 170;
  const startY = 1920 / 2 + (nodeCount - 1) * spacing * 0.5 * (1 - progress) * 0 + 300;

  return (
    <AbsoluteFill style={{ backgroundColor: '#000000' }}>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920">
        <line
          x1={540}
          y1={1920 - 200}
          x2={540}
          y2={1920 - 200 - (nodeCount - 1) * spacing * progress}
          stroke="#334155"
          strokeWidth={4}
        />
        {COMMITS.map((commit, i) => {
          const y = 1920 - 200 - i * spacing;
          const localProgress = interpolate(
            progress,
            [i / nodeCount, (i + 1) / nodeCount],
            [0, 1],
            { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
          );
          const scale = interpolate(localProgress, [0, 1], [0, 1]);
          return (
            <g key={commit.hash} opacity={localProgress}>
              <circle cx={540} cy={y} r={14 * scale} fill="#3B82F6" />
              <text
                x={580}
                y={y + 8}
                fill="#e5e7eb"
                fontSize={24}
                style={mono}
              >
                {commit.msg.length > 34 ? commit.msg.slice(0, 34) + '…' : commit.msg}
              </text>
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

const ContrastLine: React.FC<{ text: string; dim?: boolean }> = ({ text, dim }) => {
  const frame = useCurrentFrame();
  const entrance = spring({ frame, fps: 30, config: { damping: 20 } });
  const opacity = interpolate(entrance, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#000000',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 100,
      }}
    >
      <div
        style={{
          opacity,
          color: dim ? '#64748b' : '#ffffff',
          fontSize: 56,
          fontWeight: 700,
          textAlign: 'center',
          lineHeight: 1.3,
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

const Reveal: React.FC = () => {
  const frame = useCurrentFrame();
  const logoEntrance = spring({ frame, fps: 30, config: { damping: 15 } });
  const taglineOpacity = interpolate(frame, [25, 45], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ctaOpacity = interpolate(frame, [55, 75], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#1C2333',
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'column',
        padding: 100,
      }}
    >
      <div
        style={{
          transform: `scale(${interpolate(logoEntrance, [0, 1], [0.7, 1])})`,
          opacity: interpolate(logoEntrance, [0, 1], [0, 1]),
          color: '#ffffff',
          fontSize: 72,
          fontWeight: 800,
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        Showo
      </div>
      <div
        style={{
          opacity: taglineOpacity,
          color: '#ffffff',
          fontSize: 40,
          fontWeight: 600,
          textAlign: 'center',
          marginTop: 28,
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        O historico de commits da tua vida.
        <br />
        Mostra-o.
      </div>
      <div
        style={{
          opacity: ctaOpacity,
          marginTop: 60,
          backgroundColor: '#3B82F6',
          color: '#ffffff',
          fontSize: 32,
          fontWeight: 700,
          padding: '20px 44px',
          borderRadius: 999,
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        Cria o teu em showo.pt
      </div>
    </AbsoluteFill>
  );
};

export const CommitHistory: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#000000' }}>
      <Sequence from={TERMINAL_START} durationInFrames={TERMINAL_DURATION + 10}>
        <TerminalIntro />
      </Sequence>
      <Sequence from={FIRST_COMMIT_START} durationInFrames={GRAPH_START - FIRST_COMMIT_START + 15}>
        <CommitLog />
      </Sequence>
      <Sequence from={GRAPH_START} durationInFrames={GRAPH_DURATION + 15}>
        <GraphReveal />
      </Sequence>
      <Sequence from={CONTRAST_START} durationInFrames={CONTRAST_LINE_DURATION}>
        <ContrastLine text="Um curriculo mostra o resultado." dim />
      </Sequence>
      <Sequence from={CONTRAST_START + CONTRAST_LINE_DURATION} durationInFrames={CONTRAST_LINE_DURATION}>
        <ContrastLine text="Isto mostra o processo todo." />
      </Sequence>
      <Sequence from={REVEAL_START}>
        <Reveal />
      </Sequence>
    </AbsoluteFill>
  );
};
