import type { ThemeMode } from '../types/tracker'
import { getSubjectAccent, getSubjectSurfaceTint } from '../lib/subject-colors'

interface SubjectArtwork3DProps {
  subjectId: string
  theme: ThemeMode
  play?: boolean
  className?: string
}

/**
 * Multi-layered interactive 3D SVG artwork for all 10 subjects.
 * Preserves the exact visual identity of the baseline SVGs while adding
 * Z-axis parallax layers and GPU-accelerated hover animations (rotating gears,
 * orbiting electrons, spinning windmill, pulsing nodes, drawing bell curve).
 */
export function SubjectArtwork3D({
  subjectId,
  theme,
  play = false,
  className,
}: SubjectArtwork3DProps) {
  const accent = getSubjectAccent(subjectId, theme)
  const bg = getSubjectSurfaceTint(subjectId, theme)
  const cardFill = theme === 'dark' ? '#1A2742' : '#FFFFFF'
  const softFill =
    theme === 'dark'
      ? `color-mix(in srgb, ${accent} 28%, #1A2742)`
      : `color-mix(in srgb, ${accent} 22%, #FFFFFF)`
  const softStroke =
    theme === 'dark'
      ? `color-mix(in srgb, ${accent} 55%, #1A2742)`
      : `color-mix(in srgb, ${accent} 44%, #FFFFFF)`

  return (
    <div
      className={`art-3d-stage relative h-full w-full overflow-hidden ${play ? 'art-play' : ''} ${className ?? ''}`}
      style={{ backgroundColor: bg }}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 360 220"
        fill="none"
        className="block h-full w-full"
        focusable="false"
      >
        {subjectId === 'data-structures' && (
          <>
            <g className="art-layer-back">
              <circle cx="308" cy="42" r="18" fill={softFill} />
              <path d="M180 147v22m-52 0h104m-104 0v13m104-13v13m-52-13v13" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            </g>
            <g className="art-layer-mid">
              <path d="M42 74h68v46H42zM146 74h68v46h-68zM250 74h68v46h-68z" fill={cardFill} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
              <path d="M110 97h30m-9-9 9 9-9 9m74-9h30m-9-9 9 9-9 9" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="svg-draw" />
              <path d="M74 108h24m78 0h24m78 0h24" stroke={softStroke} strokeWidth="3" strokeLinecap="round" />
            </g>
            <g className="art-layer-front">
              <circle cx="58" cy="97" r="8" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '58px 97px' }} />
              <circle cx="162" cy="97" r="8" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '162px 97px', animationDelay: '180ms' }} />
              <circle cx="266" cy="97" r="8" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '266px 97px', animationDelay: '360ms' }} />
              <circle cx="128" cy="194" r="12" fill={softFill} stroke={accent} strokeWidth="4" />
              <circle cx="180" cy="194" r="12" fill={softFill} stroke={accent} strokeWidth="4" />
              <circle cx="232" cy="194" r="12" fill={softFill} stroke={accent} strokeWidth="4" />
            </g>
          </>
        )}

        {subjectId === 'discrete-maths' && (
          <>
            <g className="art-layer-back">
              <circle cx="70" cy="42" r="10" fill={softFill} />
              <circle cx="310" cy="38" r="14" fill={softFill} />
            </g>
            <g className="art-layer-mid">
              <circle cx="113" cy="106" r="54" fill={softFill} fillOpacity="0.72" stroke={accent} strokeWidth="4" className="svg-venn-l" />
              <circle cx="163" cy="106" r="54" fill={softFill} fillOpacity="0.56" stroke={accent} strokeWidth="4" className="svg-venn-r" />
              <path d="M238 145 282 72l42 73h-86Z" fill={cardFill} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
              <path d="m238 145 84-1m-40-72-4 72" stroke={softStroke} strokeWidth="3" className="svg-draw" />
            </g>
            <g className="art-layer-front">
              <circle cx="238" cy="145" r="7.5" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '238px 145px' }} />
              <circle cx="282" cy="72" r="7.5" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '282px 72px', animationDelay: '160ms' }} />
              <circle cx="324" cy="144" r="7.5" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '324px 144px', animationDelay: '320ms' }} />
            </g>
          </>
        )}

        {subjectId === 'oopm' && (
          <>
            <g className="art-layer-back svg-layer-down">
              <rect x="116" y="142" width="128" height="42" rx="12" fill={softFill} stroke={accent} strokeWidth="4" />
              <path d="M138 163h34" stroke={accent} strokeWidth="5" strokeLinecap="round" />
              <path d="M184 163h36" stroke={softStroke} strokeWidth="5" strokeLinecap="round" />
              <circle cx="229" cy="163" r="6.5" fill={accent} />
            </g>
            <g className="art-layer-mid">
              <rect x="94" y="88" width="172" height="46" rx="12" fill={cardFill} stroke={accent} strokeWidth="4" />
              <path d="M118 110h42" stroke={accent} strokeWidth="5" strokeLinecap="round" />
              <path d="M174 110h60" stroke={softStroke} strokeWidth="5" strokeLinecap="round" />
              <circle cx="248" cy="110" r="7" fill={accent} />
            </g>
            <g className="art-layer-front svg-layer-up">
              <rect x="72" y="38" width="216" height="42" rx="12" fill={softFill} stroke={accent} strokeWidth="4" />
              <path d="M102 58h32" stroke={accent} strokeWidth="5" strokeLinecap="round" />
              <path d="M156 58h105" stroke={softStroke} strokeWidth="5" strokeLinecap="round" />
              <circle cx="272" cy="59" r="7" fill={accent} />
            </g>
          </>
        )}

        {subjectId === 'digital-system' && (
          <>
            <g className="art-layer-back">
              <path d="M187 45v15m26-15v15m26-15v15m26-15v15m-78 108v15m26-15v15m26-15v15m26-15v15M159 77h15m-15 27h15m-15 27h15m108-54h15m-15 27h15m-15 27h15" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            </g>
            <g className="art-layer-mid">
              <path d="M52 62h35c26 0 26 46 0 46H52V62Zm0 23h68m-68 55h35c26 0 26 46 0 46H52v-46Zm0 23h68" fill={cardFill} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
              <rect x="174" y="60" width="108" height="108" rx="18" fill={softFill} stroke={accent} strokeWidth="4" />
            </g>
            <g className="art-layer-front">
              <rect x="197" y="83" width="62" height="62" rx="10" fill={cardFill} stroke={accent} strokeWidth="4" />
              <path d="M210 114h36m-18-18v36" stroke={accent} strokeWidth="5" strokeLinecap="round" className="svg-node-pulse" style={{ transformOrigin: '228px 114px' }} />
            </g>
          </>
        )}

        {subjectId === 'eees' && (
          <>
            <g className="art-layer-back">
              <circle cx="66" cy="50" r="20" fill={softFill} className="svg-node-pulse" style={{ transformOrigin: '66px 50px' }} />
              <path d="M195 177V94" stroke={accent} strokeWidth="5" strokeLinecap="round" />
            </g>
            <g className="art-layer-mid">
              <path d="M40 150h103l-15 34H56l-16-34Z" fill={softFill} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
              <path d="m52 146 18-50 18 50m-29-25h22m-31 14h40" stroke={accent} strokeWidth="4" strokeLinejoin="round" />
              <g className="svg-leaf" style={{ transformOrigin: '268px 151px' }}>
                <path d="M268 151c-2-33 22-56 53-54-2 31-24 53-53 54Z" fill={theme === 'dark' ? '#1E4D3B' : '#CFE6D5'} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
                <path d="M264 178c11-24 24-42 47-60" stroke={accent} strokeWidth="4" strokeLinecap="round" />
              </g>
            </g>
            <g className="art-layer-front">
              <g className="svg-windmill" style={{ transformOrigin: '195px 94px' }}>
                <path d="M195 94 195 42" stroke={accent} strokeWidth="5" strokeLinecap="round" />
                <path d="M195 94 150 119" stroke={accent} strokeWidth="5" strokeLinecap="round" />
                <path d="M195 94 240 119" stroke={accent} strokeWidth="5" strokeLinecap="round" />
              </g>
              <circle cx="195" cy="94" r="10" fill={cardFill} stroke={accent} strokeWidth="4" />
            </g>
          </>
        )}

        {subjectId === 'bcem' && (
          <>
            <g className="art-layer-back">
              <path d="M54 181h252" stroke={softStroke} strokeWidth="4" strokeLinecap="round" />
              <path d="M70 72 92 164 114 72 136 164 158 72 180 164 202 72 224 164 246 72 268 164 290 72" stroke={softStroke} strokeWidth="4" strokeLinejoin="round" />
            </g>
            <g className="art-layer-mid">
              <path d="M44 164h272M70 164V72m220 92V72M70 72h220" stroke={accent} strokeWidth="6" strokeLinecap="round" />
              <path d="M70 72c36 72 74 92 110 92s74-20 110-92" stroke={accent} strokeWidth="5" strokeLinecap="round" className="svg-draw" />
            </g>
            <g className="art-layer-front">
              <circle cx="70" cy="72" r="9.5" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '70px 72px' }} />
              <circle cx="290" cy="72" r="9.5" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '290px 72px', animationDelay: '220ms' }} />
            </g>
          </>
        )}

        {subjectId === 'maths-2' && (
          <>
            <g className="art-layer-back">
              <path d="M63 171h242M78 182V43" stroke={softStroke} strokeWidth="3" strokeLinecap="round" />
              <path d="M82 158c28-4 37-12 52-34 15-23 24-55 46-61 20-6 31 20 41 46 10 27 22 46 56 49v13H82v-13Z" fill={softFill} fillOpacity="0.72" />
            </g>
            <g className="art-layer-mid">
              <path d="M82 158c28-4 37-12 52-34 15-23 24-55 46-61 20-6 31 20 41 46 10 27 22 46 56 49" stroke={accent} strokeWidth="5" strokeLinecap="round" className="svg-draw" />
              <path d="M150 166V95m0 0h98" stroke={accent} strokeWidth="3" strokeDasharray="6 7" />
            </g>
            <g className="art-layer-front">
              <circle cx="150" cy="95" r="6.5" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '150px 95px' }} />
              <path d="M263 76c8 0 13 5 13 12s-5 12-13 12c-4 0-7-1-9-4 2 8 9 14 18 14 11 0 20-9 20-20s-9-20-20-20c-5 0-9 2-13 6 1 0 2 0 4 0Z" fill={softStroke} />
            </g>
          </>
        )}

        {subjectId === 'engineering-physics' && (
          <>
            <g className="art-layer-back">
              <path d="M42 83h48m-48 38h48" stroke={softStroke} strokeWidth="4" strokeLinecap="round" />
              <circle cx="233" cy="110" r="63" stroke={softStroke} strokeWidth="3" />
            </g>
            <g className="art-layer-mid">
              <path d="M40 102h101" stroke={accent} strokeWidth="5" strokeLinecap="round" className="svg-draw" />
              <path d="m124 87 20 15-20 15" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              <ellipse cx="233" cy="110" rx="63" ry="24" stroke={accent} strokeWidth="4" transform="rotate(35 233 110)" className="svg-orbit" />
              <ellipse cx="233" cy="110" rx="63" ry="24" stroke={accent} strokeWidth="4" transform="rotate(-35 233 110)" className="svg-orbit" />
            </g>
            <g className="art-layer-front">
              <circle cx="233" cy="110" r="11" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '233px 110px' }} />
              <g className="svg-gear-cw" style={{ transformOrigin: '233px 110px' }}>
                <circle cx="281" cy="72" r="7.5" fill={softFill} stroke={accent} strokeWidth="2.5" />
                <circle cx="186" cy="143" r="6.5" fill={softFill} stroke={accent} strokeWidth="2.5" />
              </g>
            </g>
          </>
        )}

        {subjectId === 'bme' && (
          <>
            <g className="art-layer-mid">
              <g className="svg-gear-cw" style={{ transformOrigin: '174px 111px' }}>
                <path d="m117 48 13-12 15 10 17-2 9-16 17 3 5 17 15 8 17-7 12 12-7 17 7 15 17 7-2 18-18 6-8 15 6 17-13 12-16-9-16 4-8 17-18-1-6-18-15-9-17 5-11-14 9-16-5-16-17-8 2-17 18-5 9-15-5-17 14-11 15 9 16-4 8-17Z" fill={softFill} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
                <circle cx="174" cy="111" r="35" fill={cardFill} stroke={accent} strokeWidth="4" />
                <circle cx="174" cy="111" r="13" fill={softStroke} />
              </g>
            </g>
            <g className="art-layer-front">
              <g className="svg-gear-ccw" style={{ transformOrigin: '286px 126px' }}>
                <path d="m255 110 8-8 9 6 10-2 5-9 10 1 3 10 9 4 10-4 7 8-4 9 4 9 10 4-1 10-10 3-5 9 4 10-7 6-9-5-9 3-4 10-10-1-3-10-9-5-9 3-6-8 5-9-3-9-9-5 1-9 10-3 5-8-3-10 7-6 9 5 9-2 4-10Z" fill={softFill} stroke={accent} strokeWidth="3" strokeLinejoin="round" />
                <circle cx="286" cy="126" r="19" fill={cardFill} stroke={accent} strokeWidth="3" />
                <circle cx="286" cy="126" r="7" fill={softStroke} />
              </g>
            </g>
          </>
        )}

        {subjectId === 'bce' && (
          <>
            <g className="art-layer-back">
              <path d="M48 181h264l-16 17H64l-16-17Z" fill={softFill} stroke={accent} strokeWidth="4" strokeLinejoin="round" />
            </g>
            <g className="art-layer-mid">
              <rect x="69" y="38" width="222" height="134" rx="14" fill={cardFill} stroke={accent} strokeWidth="5" />
              <rect x="84" y="53" width="192" height="102" rx="7" fill={softFill} />
            </g>
            <g className="art-layer-front">
              <path d="M111 81h49l-28 26h37l-30 25h66m-65-51v51m50-51v51" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="svg-draw" />
              <circle cx="256" cy="68" r="6" fill={accent} className="svg-node-pulse" style={{ transformOrigin: '256px 68px' }} />
            </g>
          </>
        )}
      </svg>
    </div>
  )
}
