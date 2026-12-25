import type { NewsEvent, ConflictEvent, Filters } from '@/types';

export function matchesKeywords(query: string, ...fields: unknown[]) {
  const text = fields.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}

export function matchesRecord(r: NewsEvent | ConflictEvent, filters: Filters, hours: number, now: number) {
  if (filters.region && filters.region !== r.country) return false;
  const news = 'headline' in r;
  const time = Date.parse((news ? r.published_at : r.event_date) || r.timestamp);
  if (!Number.isFinite(time) || time > now || time < now - hours * 3600000) return false;
  return news ? matchesKeywords(filters.keyword, r.country, r.source, r.headline, r.summary)
    : (!filters.severity || r.severity === filters.severity) &&
      matchesKeywords(filters.keyword, r.country, r.source, r.location, r.event_type, r.description);
}

// 标识报道主题，不据此创建独立事件或推测严重程度。
export function combatReport(r: NewsEvent) {
  return /空袭|炮击|炮轰|轰炸|交火|交战|激战|武装冲突|遇袭|遭袭|袭击|导弹打击|无人机攻击|军事打击/.test(r.headline);
}
