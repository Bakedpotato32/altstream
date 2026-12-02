export interface DynamicAmbientTint {
  key: 'sky' | 'emerald' | 'amber' | 'coral';
  washColors: [string, string, string];
  orbTopColor: string;
  orbMidColor: string;
  backdropFade: [string, string, string];
  accent: string;
  accentSoft: string;
  accentDeep: string;
  glowShadow: string;
}

const AMBIENT_PALETTES: Record<DynamicAmbientTint['key'], DynamicAmbientTint> = {
  sky: {
    key: 'sky',
    washColors: ['#E0F2FE', '#F8FAFC', '#ECFDF5'],
    orbTopColor: 'rgba(14, 165, 233, 0.18)',
    orbMidColor: 'rgba(224, 242, 254, 0.85)',
    backdropFade: ['rgba(15, 23, 42, 0.14)', 'rgba(224, 242, 254, 0.34)', 'rgba(248, 250, 252, 0.96)'],
    accent: '#0EA5E9',
    accentSoft: '#E0F2FE',
    accentDeep: '#0369A1',
    glowShadow: 'rgba(14, 165, 233, 0.24)',
  },
  emerald: {
    key: 'emerald',
    washColors: ['#D1FAE5', '#F8FAFC', '#E0F2FE'],
    orbTopColor: 'rgba(16, 185, 129, 0.18)',
    orbMidColor: 'rgba(209, 250, 229, 0.86)',
    backdropFade: ['rgba(15, 23, 42, 0.14)', 'rgba(209, 250, 229, 0.34)', 'rgba(248, 250, 252, 0.96)'],
    accent: '#10B981',
    accentSoft: '#D1FAE5',
    accentDeep: '#047857',
    glowShadow: 'rgba(16, 185, 129, 0.24)',
  },
  amber: {
    key: 'amber',
    washColors: ['#FEF3C7', '#F8FAFC', '#E0F2FE'],
    orbTopColor: 'rgba(245, 158, 11, 0.20)',
    orbMidColor: 'rgba(254, 243, 199, 0.86)',
    backdropFade: ['rgba(15, 23, 42, 0.14)', 'rgba(254, 243, 199, 0.36)', 'rgba(248, 250, 252, 0.96)'],
    accent: '#F59E0B',
    accentSoft: '#FEF3C7',
    accentDeep: '#B45309',
    glowShadow: 'rgba(245, 158, 11, 0.24)',
  },
  coral: {
    key: 'coral',
    washColors: ['#FFE4E6', '#F8FAFC', '#FEF3C7'],
    orbTopColor: 'rgba(244, 63, 94, 0.16)',
    orbMidColor: 'rgba(255, 228, 230, 0.86)',
    backdropFade: ['rgba(15, 23, 42, 0.14)', 'rgba(255, 228, 230, 0.34)', 'rgba(248, 250, 252, 0.96)'],
    accent: '#F43F5E',
    accentSoft: '#FFE4E6',
    accentDeep: '#BE123C',
    glowShadow: 'rgba(244, 63, 94, 0.22)',
  },
};

export function deriveAmbientTint(seed: {
  title?: string;
  genres?: string[];
  mediaType?: string;
}): DynamicAmbientTint {
  const joinedGenres = (seed.genres ?? []).join(' ').toLowerCase();
  if (/horror|romance|crime|drama|thriller/.test(joinedGenres)) {
    return /thriller/.test(joinedGenres) && !/horror|romance/.test(joinedGenres)
      ? AMBIENT_PALETTES.sky
      : AMBIENT_PALETTES.coral;
  }
  if (/comedy|animation|music|western|family/.test(joinedGenres)) {
    return AMBIENT_PALETTES.amber;
  }
  if (/adventure|documentary|fantasy|history/.test(joinedGenres)) {
    return AMBIENT_PALETTES.emerald;
  }
  if (/action|sci-fi|science fiction|mystery/.test(joinedGenres)) {
    return AMBIENT_PALETTES.sky;
  }

  const text = `${seed.title || ''}:${seed.mediaType || ''}`;
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  const keys: DynamicAmbientTint['key'][] = ['sky', 'emerald', 'amber', 'coral'];
  return AMBIENT_PALETTES[keys[hash % keys.length]];
}
