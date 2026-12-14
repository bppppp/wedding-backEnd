interface Item {
  id: string
  fields: Record<string, string>
  poses?: { id: string; image: string; line?: string }[]
}

interface PublishedInvitation {
  artBase: string
  groomName?: string
  brideName?: string
  weddingDate?: string
  venue?: string
  config: {
    sections: Record<string, Record<string, string | boolean>>
    lists: Record<string, Item[]>
  }
}

export interface City {
  id: string
  image: string
  name: string
  title: string
  text: string
}

const apiBase = (import.meta.env.VITE_INVITATION_API_BASE || '/api').replace(/\/$/, '')
const domainKey = new URLSearchParams(window.location.search).get('domain') ?? import.meta.env.VITE_INVITATION_DOMAIN ?? 'demo-wedding'
let published: PublishedInvitation | undefined

export async function loadInvitation() {
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(domainKey)) throw new Error('这封请柬暂不可用')
  const response = await fetch(`${apiBase}/public/invitations/${encodeURIComponent(domainKey)}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(response.status === 404 ? '这封请柬暂不可用' : '暂时无法加载请柬')
  const { data } = await response.json() as { data: PublishedInvitation }
  published = data
  for (const key of ['paper-grain', 'story-flyleaf', 'story-card-frame']) {
    document.documentElement.style.setProperty('--' + key, 'url("' + art(key) + '")')
  }
  const font = new FontFace('Wedding Letterpress', 'url("' + imageUrl(data.artBase) + 'wedding-letterpress.woff2")', { display: 'swap' })
  document.fonts.add(font)
  const pageTitle = sectionText('basics', 'pageTitle', '我们的婚礼')
  setMetadata('og:title', sectionText('basics', 'shareTitle', pageTitle))
  setMetadata('og:description', sectionText('basics', 'shareDescription'))
  setMetadata('og:image', sectionImage('basics', 'shareImage'))
}

function setMetadata(property: string, value: string) {
  if (!value) return
  const tag = document.createElement('meta')
  tag.setAttribute('property', property)
  tag.content = property === 'og:image' ? new URL(value, window.location.href).href : value
  document.head.append(tag)
}

export function sectionText(section: string, key: string, fallback = '') {
  const value = published?.config.sections[section]?.[key]
  return typeof value === 'string' && value.trim() ? value : fallback
}

export function imageUrl(value = '') {
  return value.startsWith('/api/public/invitations/') ? apiBase + value.slice(4) : value
}

export function sectionImage(section: string, key: string, fallback = '') {
  return imageUrl(sectionText(section, key, fallback))
}

export function entries(list: string) {
  return published?.config.lists[list] ?? []
}

export function sectionFlag(section: string, key: string, fallback: boolean) {
  const value = published?.config.sections[section]?.[key]
  return typeof value === 'boolean' ? value : fallback
}

export function weddingDetails() {
  const isoDate = published?.weddingDate ?? ''
  const [year, month, day] = isoDate.split('-')
  return {
    groom: sectionText('basics', 'groomDisplayName', published?.groomName ?? ''),
    bride: sectionText('basics', 'brideDisplayName', published?.brideName ?? ''),
    isoDate,
    date: isoDate ? `${year}年${Number(month)}月${Number(day)}日` : '',
    dateStamp: isoDate.replaceAll('-', '.'),
    venue: sectionFlag('basics', 'showVenue', true) ? published?.venue ?? '' : '',
  }
}

export function storyCards() {
  return entries('stories').map(({ id, fields }) => ({
    id, image: imageUrl(fields.image), title: fields.title ?? '', text: fields.description,
    date: fields.date ?? '', location: fields.location ?? '', alt: fields.alt || fields.title || '',
  }))
}

export function cityCards(): City[] {
  return entries('cities').filter(({ fields }) => fields.name?.trim()).map(({ id, fields }) => ({
    id, image: imageUrl(fields.stamp), name: fields.name, title: fields.title ?? '', text: fields.description ?? '',
  }))
}

export function conversation() {
  const date = weddingDetails().date
  const replies = entries('replies').filter(({ fields }) => fields.question?.trim() && fields.answer?.trim())
  if (replies.length) return replies.map(({ id, fields }) => ({ id, question: fields.question, answer: fields.answer }))
  return [
    ...(date ? [{ id: 'date', question: '婚礼是哪天？', answer: date + '。' }] : []),
    { id: 'letter', question: '可以看看请柬吗？', answer: sectionText('chat', 'handoff', '当然，这封请柬是给你的。婚礼见！') },
  ]
}

export function cityForStamp(stamp: unknown) {
  const cities = cityCards()
  return cities.find(city => city.id === stamp) ?? cities[0]
}

type Chapter = 'cover' | 'story' | 'post' | 'chat' | 'letter' | 'egg'
const chapters: Chapter[] = ['cover', 'story', 'post', 'chat', 'letter', 'egg']

export function chapterEnabled(chapter: Chapter) {
  if (chapter === 'story' && !storyCards().length) return false
  if (chapter === 'post' && !cityCards().length) return false
  return published?.config.sections[chapter === 'egg' ? 'back' : chapter]?.enabled !== false
}

export function adjacentChapter(chapter: Chapter, direction: 1 | -1) {
  let index = chapters.indexOf(chapter) + direction
  while (chapters[index] && !chapterEnabled(chapters[index])) index += direction
  return chapters[index] ?? 'cover'
}

export function art(name: string) {
  if (!published) throw new Error('请柬尚未加载')
  return imageUrl(published.artBase) + name + '.webp'
}
