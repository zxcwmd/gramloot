#!/usr/bin/env node
/**
 * Генератор собственных иллюстраций GramLOOT (без внешних ассетов и водяных знаков).
 * Каждый предмет — прозрачный SVG 256×256, кейсы — 512×512.
 */
import fs from 'node:fs';
import path from 'node:path';

const ITEM_DIR = 'public/art/items';
const CASE_DIR = 'public/art/cases';
fs.mkdirSync(ITEM_DIR, { recursive: true });
fs.mkdirSync(CASE_DIR, { recursive: true });

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const glow = (id, color, opacity = 0.55) => `
  <radialGradient id="${id}" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="${color}" stop-opacity="${opacity}"/>
    <stop offset="70%" stop-color="${color}" stop-opacity="0.08"/>
    <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
  </radialGradient>`;

const lin = (id, stops, angle = 135) => `
  <linearGradient id="${id}" gradientTransform="rotate(${angle} 0.5 0.5)">
    ${stops.map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')}
  </linearGradient>`;

function sparkles(seed, color, count = 7) {
  const random = rng(seed);
  let out = '';
  for (let i = 0; i < count; i += 1) {
    const x = 20 + random() * 216;
    const y = 16 + random() * 200;
    const r = 1.2 + random() * 2.4;
    const opacity = 0.25 + random() * 0.55;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" opacity="${opacity.toFixed(2)}"/>`;
  }
  return out;
}

function shadow(cx = 128, cy = 228, rx = 62, ry = 10) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#ground)"/>`;
}

function baseDefs(palette) {
  return `
    ${glow('aura', palette.glow ?? palette.primary, 0.5)}
    ${glow('ground', '#000000', 0.85)}
    ${lin('body', [[0, palette.light ?? '#ffffff'], [0.45, palette.primary], [1, palette.dark ?? '#000000']], 150)}
    ${lin('accent', [[0, palette.accentLight ?? palette.accent ?? '#ffffff'], [1, palette.accentDeep ?? palette.accent ?? '#666666']], 160)}
    ${lin('shine', [[0, '#ffffff', 0.85], [1, '#ffffff', 0]], 90)}
  `;
}

const shapes = {
  star: (p) => `
    ${shadow()}
    <path d="M128 42 L153 101 L217 108 L169 151 L182 214 L128 182 L74 214 L87 151 L39 108 L103 101 Z"
      fill="url(#body)" stroke="${p.edge ?? '#ffffff'}" stroke-opacity="0.35" stroke-width="2.5"/>
    <path d="M128 62 L146 104 L192 109 L157 140 L166 186 L128 163 L90 186 L99 140 L64 109 L110 104 Z"
      fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.5"/>
    <ellipse cx="108" cy="96" rx="20" ry="13" fill="#ffffff" opacity="0.28" transform="rotate(-28 108 96)"/>
  `,
  plush: (p) => `
    ${shadow(128, 232, 58, 9)}
    <circle cx="78" cy="88" r="26" fill="${p.dark}"/><circle cx="178" cy="88" r="26" fill="${p.dark}"/>
    <circle cx="78" cy="88" r="15" fill="${p.accent}" opacity="0.85"/><circle cx="178" cy="88" r="15" fill="${p.accent}" opacity="0.85"/>
    <ellipse cx="128" cy="140" rx="72" ry="66" fill="url(#body)"/>
    <ellipse cx="128" cy="163" rx="38" ry="28" fill="${p.light}" opacity="0.55"/>
    <circle cx="103" cy="128" r="9" fill="#111827"/><circle cx="153" cy="128" r="9" fill="#111827"/>
    <circle cx="106" cy="125" r="3" fill="#ffffff" opacity="0.9"/><circle cx="156" cy="125" r="3" fill="#ffffff" opacity="0.9"/>
    <ellipse cx="128" cy="154" rx="9" ry="7" fill="#111827"/>
    <path d="M118 166 Q128 176 138 166" stroke="#111827" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="86" cy="160" r="9" fill="${p.accent}" opacity="0.4"/><circle cx="170" cy="160" r="9" fill="${p.accent}" opacity="0.4"/>
    <rect x="110" y="196" width="36" height="18" rx="6" fill="${p.accent}" opacity="0.75"/>
  `,
  globe: (p) => `
    ${shadow(128, 224, 64, 10)}
    <rect x="76" y="196" width="104" height="26" rx="12" fill="url(#accent)"/>
    <circle cx="128" cy="130" r="72" fill="url(#body)" opacity="0.32"/>
    <circle cx="128" cy="130" r="72" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="3"/>
    <path d="M70 168 Q128 186 186 168" stroke="#ffffff" stroke-opacity="0.25" stroke-width="4" fill="none"/>
    <path d="M96 148 L110 106 L128 130 L142 96 L160 150 Z" fill="${p.accent}" opacity="0.9"/>
    <circle cx="100" cy="104" r="4" fill="#ffffff" opacity="0.85"/>
    <circle cx="156" cy="112" r="3" fill="#ffffff" opacity="0.7"/>
    <circle cx="136" cy="76" r="2.6" fill="#ffffff" opacity="0.8"/>
    <ellipse cx="100" cy="98" rx="22" ry="12" fill="#ffffff" opacity="0.22" transform="rotate(-30 100 98)"/>
  `,
  heart: (p) => `
    ${shadow()}
    <path d="M128 214 C70 172 38 138 38 100 C38 68 62 48 90 48 C108 48 121 57 128 70 C135 57 148 48 166 48 C194 48 218 68 218 100 C218 138 186 172 128 214 Z"
      fill="url(#body)" stroke="${p.edge ?? '#ffffff'}" stroke-opacity="0.3" stroke-width="2.5"/>
    <path d="M128 190 C84 156 58 128 58 102 C58 82 72 68 92 68 C106 68 118 78 128 92 C138 78 150 68 164 68 C184 68 198 82 198 102 C198 128 172 156 128 190 Z"
      fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>
    <ellipse cx="86" cy="94" rx="20" ry="12" fill="#ffffff" opacity="0.35" transform="rotate(-32 86 94)"/>
    ${p.neon ? `<path d="M128 214 C70 172 38 138 38 100 C38 68 62 48 90 48 C108 48 121 57 128 70 C135 57 148 48 166 48 C194 48 218 68 218 100 C218 138 186 172 128 214" fill="none" stroke="${p.glow}" stroke-width="7" opacity="0.35"/>` : ''}
  `,
  clover: (p) => `
    ${shadow()}
    <path d="M128 128 C100 108 78 92 84 70 C90 50 118 48 128 74 C138 48 166 50 172 70 C178 92 156 108 128 128 Z" fill="url(#body)"/>
    <path d="M128 128 C156 108 178 92 172 70 C166 50 138 48 128 74 C118 48 90 50 84 70 C78 92 100 108 128 128 Z" fill="url(#body)" opacity="0.75"/>
    <path d="M128 128 C100 148 78 164 84 186 C90 206 118 208 128 182 C138 208 166 206 172 186 C178 164 156 148 128 128 Z" fill="url(#accent)"/>
    <path d="M128 130 L120 200" stroke="${p.dark}" stroke-width="6" stroke-linecap="round" opacity="0.65"/>
    <ellipse cx="108" cy="82" rx="14" ry="9" fill="#ffffff" opacity="0.35" transform="rotate(-30 108 82)"/>
  `,
  bunny: (p) => `
    ${shadow(128, 232, 54, 9)}
    <ellipse cx="98" cy="74" rx="16" ry="38" fill="url(#body)" transform="rotate(-12 98 74)"/>
    <ellipse cx="158" cy="74" rx="16" ry="38" fill="url(#body)" transform="rotate(12 158 74)"/>
    <ellipse cx="98" cy="76" rx="7" ry="24" fill="${p.accent}" opacity="0.55" transform="rotate(-12 98 76)"/>
    <ellipse cx="158" cy="76" rx="7" ry="24" fill="${p.accent}" opacity="0.55" transform="rotate(12 158 76)"/>
    <ellipse cx="128" cy="148" rx="66" ry="60" fill="url(#body)" opacity="0.92"/>
    <ellipse cx="128" cy="148" rx="66" ry="60" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>
    <circle cx="104" cy="138" r="8" fill="#111827"/><circle cx="152" cy="138" r="8" fill="#111827"/>
    <circle cx="107" cy="135" r="2.6" fill="#ffffff"/><circle cx="155" cy="135" r="2.6" fill="#ffffff"/>
    <ellipse cx="128" cy="162" rx="7" ry="5.5" fill="#111827"/>
    <path d="M120 172 Q128 180 136 172" stroke="#111827" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="92" cy="160" rx="9" ry="6" fill="#ffffff" opacity="0.35"/>
  `,
  cocktail: (p) => `
    ${shadow(128, 232, 48, 8)}
    <path d="M52 66 H204 L128 152 Z" fill="url(#body)" opacity="0.32" stroke="#ffffff" stroke-opacity="0.6" stroke-width="3"/>
    <path d="M70 82 H186 L128 142 Z" fill="url(#accent)" opacity="0.85"/>
    <rect x="124" y="150" width="8" height="56" rx="4" fill="#ffffff" opacity="0.6"/>
    <ellipse cx="128" cy="208" rx="38" ry="8" fill="#ffffff" opacity="0.35"/>
    <circle cx="170" cy="96" r="13" fill="${p.accentDeep}" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2"/>
    <path d="M170 62 L186 44" stroke="#ffffff" stroke-opacity="0.7" stroke-width="4" stroke-linecap="round"/>
    <circle cx="96" cy="92" r="3" fill="#ffffff" opacity="0.8"/>
  `,
  hat: (p) => `
    ${shadow()}
    <path d="M78 168 L92 58 Q96 40 128 40 Q160 40 164 58 L178 168 Z" fill="url(#body)"/>
    <ellipse cx="128" cy="170" rx="94" ry="26" fill="url(#accent)"/>
    <ellipse cx="128" cy="164" rx="94" ry="22" fill="${p.dark}" opacity="0.35"/>
    <path d="M83 138 H173 L176 158 H80 Z" fill="${p.accentDeep}" opacity="0.85"/>
    <ellipse cx="112" cy="72" rx="12" ry="20" fill="#ffffff" opacity="0.22" transform="rotate(10 112 72)"/>
    <rect x="120" y="142" width="16" height="12" rx="3" fill="${p.accentLight}" opacity="0.9"/>
  `,
  shard: (p) => `
    ${shadow()}
    <path d="M128 32 L176 120 L128 224 L80 120 Z" fill="url(#body)" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2.5"/>
    <path d="M128 32 L128 224 L80 120 Z" fill="#ffffff" opacity="0.12"/>
    <path d="M128 32 L176 120 L128 130 Z" fill="#ffffff" opacity="0.22"/>
    <path d="M128 60 L156 122 L128 196 L100 122 Z" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.5"/>
    <ellipse cx="110" cy="92" rx="10" ry="22" fill="#ffffff" opacity="0.35" transform="rotate(-18 110 92)"/>
    ${p.crystals ? `<path d="M74 168 L96 128 L112 176 L92 210 Z" fill="url(#accent)" opacity="0.8"/><path d="M182 160 L198 132 L206 178 L190 206 Z" fill="url(#accent)" opacity="0.65"/>` : ''}
  `,
  bracelet: (p) => `
    ${shadow(128, 224, 68, 10)}
    <ellipse cx="128" cy="128" rx="76" ry="70" fill="none" stroke="url(#body)" stroke-width="16"/>
    <ellipse cx="128" cy="128" rx="76" ry="70" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2"/>
    ${Array.from({ length: 10 })
      .map((_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        const x = 128 + Math.cos(angle) * 76;
        const y = 128 + Math.sin(angle) * 70;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="${index % 2 ? p.accentLight : p.accent}" stroke="#ffffff" stroke-opacity="0.35"/>`;
      })
      .join('')}
    <circle cx="128" cy="58" r="16" fill="url(#accent)" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2"/>
    <circle cx="122" cy="52" r="4" fill="#ffffff" opacity="0.7"/>
  `,
  bag: (p) => `
    ${shadow(128, 226, 60, 10)}
    <path d="M88 104 H168 L182 208 H74 Z" fill="url(#body)"/>
    <path d="M104 108 Q104 62 128 62 Q152 62 152 108" fill="none" stroke="${p.accentDeep}" stroke-width="9" stroke-linecap="round"/>
    <path d="M88 104 H168 L170 128 H86 Z" fill="${p.accent}" opacity="0.55"/>
    <rect x="112" y="140" width="32" height="8" rx="4" fill="#ffffff" opacity="0.55"/>
    <circle cx="128" cy="168" r="14" fill="${p.accentLight}" opacity="0.8"/>
    <path d="M124 168 l3 4 l6 -7" stroke="#111827" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  cigar: (p) => `
    ${shadow(128, 226, 62, 9)}
    <g transform="rotate(-18 128 128)">
      <rect x="46" y="112" width="164" height="36" rx="18" fill="url(#body)"/>
      <rect x="146" y="112" width="64" height="36" rx="18" fill="${p.accentDeep}" opacity="0.9"/>
      <rect x="46" y="118" width="164" height="6" fill="#ffffff" opacity="0.18"/>
      <rect x="98" y="108" width="26" height="44" rx="6" fill="${p.accent}" opacity="0.9"/>
      <rect x="104" y="112" width="14" height="36" rx="4" fill="${p.accentLight}" opacity="0.7"/>
      <path d="M54 112 q-16 4 0 8" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="3"/>
    </g>
    <path d="M60 92 q-16 -18 4 -30 q16 -10 4 -26" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="5" stroke-linecap="round"/>
    <path d="M84 84 q-12 -14 2 -24" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="4" stroke-linecap="round"/>
  `,
  potion: (p) => `
    ${shadow(128, 226, 52, 9)}
    <rect x="112" y="46" width="32" height="18" rx="6" fill="${p.accentDeep}"/>
    <path d="M106 64 H150 L166 100 Q182 128 168 164 Q152 200 128 200 Q104 200 88 164 Q74 128 90 100 Z" fill="url(#body)" opacity="0.32" stroke="#ffffff" stroke-opacity="0.4" stroke-width="3"/>
    <path d="M96 128 Q128 118 160 128 Q176 160 152 184 Q128 196 104 184 Q80 160 96 128 Z" fill="url(#accent)"/>
    <circle cx="116" cy="148" r="8" fill="#ffffff" opacity="0.5"/>
    <circle cx="140" cy="166" r="5" fill="#ffffff" opacity="0.4"/>
    <circle cx="134" cy="140" r="4" fill="#ffffff" opacity="0.5"/>
    <ellipse cx="110" cy="94" rx="12" ry="18" fill="#ffffff" opacity="0.25" transform="rotate(-16 110 94)"/>
  `,
  perfume: (p) => `
    ${shadow(128, 226, 46, 8)}
    <rect x="112" y="40" width="32" height="28" rx="8" fill="${p.accentDeep}"/>
    <rect x="106" y="62" width="44" height="14" rx="6" fill="${p.accentLight}" opacity="0.85"/>
    <path d="M82 94 Q82 76 100 76 H156 Q174 76 174 94 V186 Q174 206 154 206 H102 Q82 206 82 186 Z" fill="url(#body)" opacity="0.4" stroke="#ffffff" stroke-opacity="0.4" stroke-width="3"/>
    <path d="M94 120 Q128 108 162 120 V188 Q162 198 152 198 H102 Q94 198 94 188 Z" fill="url(#accent)" opacity="0.9"/>
    <rect x="112" y="132" width="32" height="34" rx="5" fill="#0B111B" opacity="0.45" stroke="#ffffff" stroke-opacity="0.35"/>
    <ellipse cx="104" cy="102" rx="10" ry="16" fill="#ffffff" opacity="0.3" transform="rotate(-12 104 102)"/>
  `,
  emblem: (p) => `
    ${shadow()}
    <circle cx="128" cy="128" r="86" fill="url(#body)" opacity="0.9"/>
    <circle cx="128" cy="128" r="86" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3"/>
    <circle cx="128" cy="128" r="70" fill="${p.dark}" opacity="0.5"/>
    <path d="M128 58 C152 86 160 116 152 152 L128 182 L104 152 C96 116 104 86 128 58 Z" fill="url(#accent)"/>
    <path d="M128 58 C140 84 146 112 140 144 L128 162 L116 144 C110 112 116 84 128 58 Z" fill="#ffffff" opacity="0.25"/>
    <circle cx="128" cy="120" r="14" fill="#0B111B" opacity="0.7" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2.5"/>
    <path d="M104 158 L84 180 L112 172 Z" fill="${p.accentLight}" opacity="0.9"/>
    <path d="M152 158 L172 180 L144 172 Z" fill="${p.accentDeep}" opacity="0.9"/>
    <path d="M104 156 q24 16 48 0" stroke="#ffffff" stroke-opacity="0.4" stroke-width="3" fill="none"/>
  `,
  cap: (p) => `
    ${shadow(128, 226, 56, 9)}
    <path d="M62 158 Q62 78 128 78 Q194 78 194 158 Z" fill="url(#body)"/>
    <path d="M176 152 Q226 158 232 182 Q196 194 168 174 Z" fill="url(#accent)"/>
    <path d="M62 158 Q128 168 194 158 L194 172 Q128 184 62 172 Z" fill="${p.dark}" opacity="0.6"/>
    <circle cx="128" cy="92" r="9" fill="${p.accentLight}"/>
    <path d="M128 92 L128 78" stroke="${p.dark}" stroke-width="4"/>
    <path d="M84 132 Q128 116 172 132" stroke="#ffffff" stroke-opacity="0.25" stroke-width="4" fill="none"/>
    <ellipse cx="96" cy="118" rx="14" ry="22" fill="#ffffff" opacity="0.18" transform="rotate(-18 96 118)"/>
  `,
  ring: (p) => `
    ${shadow(128, 226, 50, 8)}
    <circle cx="128" cy="152" r="56" fill="none" stroke="url(#body)" stroke-width="18"/>
    <circle cx="128" cy="152" r="56" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2"/>
    <path d="M128 62 L160 98 L128 128 L96 98 Z" fill="url(#accent)" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2"/>
    <path d="M128 62 L160 98 L128 110 Z" fill="#ffffff" opacity="0.35"/>
    <path d="M96 98 H160" stroke="#ffffff" stroke-opacity="0.4" stroke-width="1.5"/>
    <circle cx="100" cy="112" r="5" fill="#ffffff" opacity="0.6"/>
    <ellipse cx="104" cy="192" rx="12" ry="6" fill="#ffffff" opacity="0.2"/>
  `,
  ticket: (p) => `
    ${shadow(128, 220, 62, 9)}
    <g transform="rotate(-8 128 128)">
      <path d="M44 84 H212 V118 A14 14 0 0 0 212 146 V180 H44 V146 A14 14 0 0 0 44 118 Z" fill="url(#body)" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2"/>
      <path d="M44 84 H212 V118 A14 14 0 0 0 212 146 V180 H44 V146 A14 14 0 0 0 44 118 Z" fill="url(#accent)" opacity="0.25"/>
      <path d="M74 84 V180" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 6"/>
      <circle cx="146" cy="132" r="26" fill="none" stroke="${p.accentLight}" stroke-width="4" opacity="0.85"/>
      <path d="M136 132 l8 9 l14 -18" stroke="${p.accentLight}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="56" y="106" width="12" height="48" rx="4" fill="#ffffff" opacity="0.25"/>
    </g>
  `,
  crown: (p) => `
    ${shadow(128, 222, 60, 9)}
    <g>
      <path d="M64 92 L80 78 L96 92 L112 70 L128 92 L144 70 L160 92 L176 78 L192 92 L192 168 H64 Z" fill="url(#accent)"/>
      <path d="M64 148 H192 V168 H64 Z" fill="${p.accentDeep}"/>
      <g fill="url(#body)" opacity="0.95">
        ${Array.from({ length: 8 })
          .map((_, row) =>
            Array.from({ length: 10 })
              .map(
                (_, col) =>
                  `<rect x="${68 + col * 12.4}" y="${104 + row * 10}" width="10" height="8" rx="1.5" opacity="${0.25 + ((row * 10 + col) % 5) * 0.13}"/>`,
              )
              .join(''),
          )
          .join('')}
      </g>
      <circle cx="88" cy="152" r="7" fill="#F472B6" stroke="#ffffff" stroke-opacity="0.5"/>
      <circle cx="128" cy="152" r="7" fill="#38BDF8" stroke="#ffffff" stroke-opacity="0.5"/>
      <circle cx="168" cy="152" r="7" fill="#4ADE80" stroke="#ffffff" stroke-opacity="0.5"/>
      <circle cx="128" cy="72" r="7" fill="${p.accentLight}" stroke="#ffffff" stroke-opacity="0.6"/>
    </g>
  `,
  key: (p) => `
    ${shadow(128, 226, 54, 9)}
    <g transform="rotate(-24 128 128)">
      <circle cx="92" cy="128" r="42" fill="none" stroke="url(#body)" stroke-width="18"/>
      <circle cx="92" cy="128" r="42" fill="none" stroke="#ffffff" stroke-opacity="0.3" stroke-width="2"/>
      <rect x="128" y="118" width="94" height="20" rx="8" fill="url(#body)"/>
      <path d="M186 138 h18 v26 h-14 z" fill="url(#accent)"/>
      <path d="M160 138 h16 v20 h-14 z" fill="url(#accent)"/>
      <circle cx="80" cy="112" r="6" fill="#ffffff" opacity="0.55"/>
    </g>
    <circle cx="184" cy="76" r="14" fill="${p.accentLight}" opacity="0.25"/>
  `,
  coin: (p) => `
    ${shadow(128, 222, 56, 9)}
    <circle cx="128" cy="128" r="82" fill="url(#accent)" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3"/>
    <circle cx="128" cy="128" r="68" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3" stroke-dasharray="10 8"/>
    <circle cx="128" cy="128" r="54" fill="url(#body)" opacity="0.25"/>
    <path d="M128 84 L142 114 L174 128 L142 142 L128 172 L114 142 L82 128 L114 114 Z" fill="#ffffff" opacity="0.85"/>
    <ellipse cx="100" cy="98" rx="16" ry="9" fill="#ffffff" opacity="0.4" transform="rotate(-30 100 98)"/>
    ${p.letters ? `<text x="128" y="146" text-anchor="middle" font-family="Arial, sans-serif" font-size="46" font-weight="700" fill="#ffffff" opacity="0.9">G</text>` : ''}
  `,
  katana: (p) => `
    ${shadow(128, 228, 58, 8)}
    <g transform="rotate(-38 128 128)">
      <path d="M52 138 L176 104 Q198 98 206 76 Q210 108 188 124 L66 158 Z" fill="url(#body)" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>
      <path d="M60 140 L182 108" stroke="#ffffff" stroke-opacity="0.55" stroke-width="2.5"/>
      <rect x="34" y="126" width="30" height="30" rx="7" fill="${p.accentDeep}"/>
      <rect x="10" y="134" width="30" height="14" rx="7" fill="${p.dark}"/>
      <rect x="42" y="120" width="14" height="42" rx="5" fill="${p.accentLight}" opacity="0.85"/>
    </g>
    <path d="M196 58 l10 16 l-18 -4 z" fill="${p.accentLight}" opacity="0.65"/>
    <path d="M52 196 l8 14 l-16 -4 z" fill="${p.accentLight}" opacity="0.4"/>
  `,
  glove: (p) => `
    ${shadow(128, 226, 54, 9)}
    <path d="M74 208 V132 Q74 108 92 108 Q104 108 108 122 V96 Q108 74 128 74 Q148 74 148 96 V88 Q148 66 166 66 Q186 66 186 90 V140 Q186 208 128 208 Z" fill="url(#body)" stroke="#ffffff" stroke-opacity="0.3" stroke-width="2.5"/>
    <path d="M108 122 V150 M148 110 V150" stroke="#ffffff" stroke-opacity="0.25" stroke-width="3"/>
    <path d="M74 176 H186" stroke="${p.dark}" stroke-width="12" opacity="0.5"/>
    <rect x="88" y="176" width="84" height="18" rx="9" fill="url(#accent)"/>
    <ellipse cx="98" cy="140" rx="10" ry="24" fill="#ffffff" opacity="0.18"/>
    <circle cx="128" cy="186" r="6" fill="#ffffff" opacity="0.7"/>
  `,
  skull: (p) => `
    ${shadow(128, 226, 56, 9)}
    <path d="M128 36 C74 36 50 74 50 116 Q50 150 76 166 V196 Q76 212 94 212 H162 Q180 212 180 196 V166 Q206 150 206 116 C206 74 182 36 128 36 Z" fill="url(#body)" opacity="0.9" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2.5"/>
    <ellipse cx="98" cy="120" rx="22" ry="26" fill="#0B111B" opacity="0.85"/>
    <ellipse cx="158" cy="120" rx="22" ry="26" fill="#0B111B" opacity="0.85"/>
    <path d="M128 146 L116 166 H140 Z" fill="#0B111B" opacity="0.8"/>
    <path d="M94 186 V166 M112 186 V164 M128 186 V162 M144 186 V164 M162 186 V166" stroke="#0B111B" stroke-opacity="0.6" stroke-width="5" stroke-linecap="round"/>
    <path d="M76 84 Q104 62 128 66" stroke="#ffffff" stroke-opacity="0.35" stroke-width="4" fill="none"/>
    <circle cx="150" cy="90" r="6" fill="#ffffff" opacity="0.4"/>
  `,
};

const ITEMS = [
  ['star-fragment', 'star', { primary: '#38BDF8', dark: '#1D4ED8', accent: '#A5F3FC', accentDeep: '#0EA5E9', glow: '#22D3EE' }],
  ['toy-bear', 'plush', { primary: '#C08457', dark: '#8B5E3C', accent: '#F2C6A0', light: '#F7DCC4', glow: '#F2C6A0', accentDeep: '#8B5E3C' }],
  ['snow-globe', 'globe', { primary: '#93C5FD', dark: '#1E3A8A', accent: '#F8FAFC', accentDeep: '#38BDF8', glow: '#BAE6FD' }],
  ['neon-heart', 'heart', { primary: '#F472B6', dark: '#9D174D', accent: '#FBCFE8', glow: '#F472B6', neon: true, edge: '#FBCFE8' }],
  ['lucky-clover', 'clover', { primary: '#4ADE80', dark: '#14532D', accent: '#22C55E', accentDeep: '#166534', glow: '#4ADE80' }],
  ['jelly-bunny', 'bunny', { primary: '#A78BFA', dark: '#5B21B6', accent: '#DDD6FE', accentDeep: '#7C3AED', glow: '#C4B5FD' }],
  ['martini-glass', 'cocktail', { primary: '#38BDF8', dark: '#0C4A6E', accent: '#7DD3FC', accentDeep: '#22C55E', glow: '#38BDF8' }],
  ['top-hat', 'hat', { primary: '#475569', dark: '#0F172A', accent: '#94A3B8', accentDeep: '#1E293B', accentLight: '#E2E8F0', glow: '#94A3B8' }],
  ['astral-shard', 'shard', { primary: '#818CF8', dark: '#312E81', accent: '#C7D2FE', accentDeep: '#4338CA', glow: '#818CF8', crystals: true }],
  ['nail-bracelet', 'bracelet', { primary: '#CBD5E1', dark: '#334155', accent: '#94A3B8', accentDeep: '#475569', accentLight: '#E2E8F0', glow: '#CBD5E1' }],
  ['swag-bag', 'bag', { primary: '#38BDF8', dark: '#075985', accent: '#7DD3FC', accentDeep: '#0369A1', accentLight: '#E0F2FE', glow: '#38BDF8' }],
  ['vintage-cigar', 'cigar', { primary: '#A16207', dark: '#451A03', accent: '#F59E0B', accentDeep: '#7C2D12', accentLight: '#FDE68A', glow: '#F59E0B' }],
  ['magic-potion', 'potion', { primary: '#A855F7', dark: '#4C1D95', accent: '#D8B4FE', accentDeep: '#7E22CE', glow: '#C084FC' }],
  ['midnight-perfume', 'perfume', { primary: '#6366F1', dark: '#1E1B4B', accent: '#A5B4FC', accentDeep: '#312E81', glow: '#818CF8' }],
  ['rocket-emblem', 'emblem', { primary: '#229ED9', dark: '#0B3B5A', accent: '#7DD3FC', accentDeep: '#0369A1', accentLight: '#BAE6FD', glow: '#38BDF8' }],
  ['lunar-crystal', 'shard', { primary: '#7DD3FC', dark: '#1E3A8A', accent: '#E0F2FE', accentDeep: '#0EA5E9', glow: '#BAE6FD', crystals: true }],
  ['moon-stone', 'shard', { primary: '#E2E8F0', dark: '#475569', accent: '#F8FAFC', accentDeep: '#94A3B8', glow: '#F1F5F9' }],
  ['durovs-cap', 'cap', { primary: '#229ED9', dark: '#0C4A6E', accent: '#38BDF8', accentDeep: '#075985', accentLight: '#E0F2FE', glow: '#38BDF8' }],
  ['heart-locket', 'heart', { primary: '#FBBF24', dark: '#92400E', accent: '#FDE68A', accentDeep: '#B45309', glow: '#FBBF24', edge: '#FDE68A' }],
  ['bonded-ring', 'ring', { primary: '#FDE68A', dark: '#B45309', accent: '#FBBF24', accentDeep: '#92400E', glow: '#FDE68A' }],
  ['golden-ticket', 'ticket', { primary: '#F5B544', dark: '#7C2D12', accent: '#FDE68A', accentLight: '#FFFBEB', glow: '#FBBF24' }],
  ['pixel-crown', 'crown', { primary: '#FBBF24', dark: '#78350F', accent: '#FDE68A', accentDeep: '#B45309', accentLight: '#FFFBEB', glow: '#FBBF24' }],
  ['golden-key', 'key', { primary: '#FBBF24', dark: '#92400E', accent: '#FDE68A', accentDeep: '#B45309', accentLight: '#FFFBEB', glow: '#FCD34D' }],
  ['gram-coin', 'coin', { primary: '#38BDF8', dark: '#075985', accent: '#7DD3FC', accentDeep: '#0EA5E9', glow: '#38BDF8', letters: true }],
  ['plush-pepe', 'plush', { primary: '#4ADE80', dark: '#166534', accent: '#BBF7D0', light: '#DCFCE7', glow: '#4ADE80', accentDeep: '#15803D' }],
  ['durovs-glove', 'glove', { primary: '#229ED9', dark: '#0C4A6E', accent: '#38BDF8', accentDeep: '#0369A1', glow: '#38BDF8' }],
  ['cyber-katana', 'katana', { primary: '#38BDF8', dark: '#0F172A', accent: '#22D3EE', accentLight: '#A5F3FC', accentDeep: '#1E293B', glow: '#22D3EE' }],
  ['crystal-skull', 'skull', { primary: '#7DD3FC', dark: '#0C4A6E', accent: '#E0F2FE', accentDeep: '#0369A1', glow: '#BAE6FD' }],
];

let count = 0;
for (const [slug, kind, palette] of ITEMS) {
  const draw = shapes[kind];
  if (!draw) {
    console.warn('no shape for', kind);
    continue;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="${slug}">
  <defs>${baseDefs(palette)}</defs>
  <ellipse cx="128" cy="128" rx="120" ry="120" fill="url(#aura)" opacity="0.5"/>
  ${draw(palette)}
  ${sparkles(slug.length * 977 + kind.length * 131, palette.glow ?? palette.accent ?? '#ffffff')}
</svg>
`;
  fs.writeFileSync(path.join(ITEM_DIR, `${slug}.svg`), svg);
  count += 1;
}

const CASES = [
  ['starter', '#229ED9'],
  ['spark', '#38BDF8'],
  ['neon', '#A855F7'],
  ['royal', '#F5B544'],
  ['cosmic', '#4ADE80'],
];

for (const [slug, accent] of CASES) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="${slug} case">
  <defs>
    ${glow('case-aura', accent, 0.55)}
    ${lin('case-body', [[0, '#334155'], [0.4, '#1E293B'], [1, '#0B1220']], 160)}
    ${lin('case-accent', [[0, accent], [1, '#0B111B']], 140)}
    ${lin('case-lid', [[0, '#475569'], [1, '#151F2E']], 120)}
    ${glow('case-inner', accent, 0.95)}
  </defs>
  <ellipse cx="256" cy="256" rx="250" ry="250" fill="url(#case-aura)" opacity="0.7"/>
  <ellipse cx="256" cy="438" rx="150" ry="24" fill="#000000" opacity="0.5"/>
  <g>
    <path d="M148 214 L364 214 L392 424 Q394 442 374 442 L138 442 Q118 442 120 424 Z" fill="url(#case-body)" stroke="${accent}" stroke-opacity="0.4" stroke-width="3"/>
    <path d="M148 214 L364 214 L364 246 L148 246 Z" fill="url(#case-accent)" opacity="0.5"/>
    <rect x="228" y="252" width="56" height="72" rx="14" fill="${accent}" opacity="0.9"/>
    <rect x="240" y="268" width="32" height="40" rx="8" fill="#0B111B" opacity="0.55"/>
    <path d="M144 206 L120 116 Q118 96 138 92 L374 92 Q394 96 392 116 L368 206 Z" fill="url(#case-lid)" stroke="${accent}" stroke-opacity="0.45" stroke-width="3"/>
    <path d="M150 186 L362 186 L366 204 L146 204 Z" fill="${accent}" opacity="0.55"/>
    <ellipse cx="256" cy="150" rx="74" ry="22" fill="url(#case-inner)" opacity="0.55"/>
    <path d="M256 128 L268 156 L298 160 L276 180 L282 210 L256 194 L230 210 L236 180 L214 160 L244 156 Z" fill="#FFFFFF" opacity="0.9"/>
    <circle cx="196" cy="136" r="7" fill="${accent}" opacity="0.9"/>
    <circle cx="320" cy="128" r="5" fill="#FFFFFF" opacity="0.7"/>
    <circle cx="334" cy="168" r="4" fill="${accent}" opacity="0.8"/>
    <circle cx="174" cy="166" r="4" fill="#FFFFFF" opacity="0.5"/>
    <path d="M164 250 L176 250 L176 430 L164 430 Z" fill="#FFFFFF" opacity="0.06"/>
  </g>
  ${sparkles(slug.length * 613 + 7, accent, 12)}
</svg>
`;
  fs.writeFileSync(path.join(CASE_DIR, `${slug}.svg`), svg);
  count += 1;
}

console.log(`[art] сгенерировано файлов: ${count}`);
