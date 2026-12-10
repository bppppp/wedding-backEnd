interface Item {
  id: string
  fields: Record<string, string>
  poses?: { id: string; image: string; line?: string }[]
}

interface PublishedInvitation {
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
const domainKey = new URLSearchParams(window.location.search).get('domain') ?? import.meta.env.VITE_INVITATION_DOMAIN
let published: PublishedInvitation | undefined

export async function loadInvitation() {
  if (!domainKey) return
  const response = await fetch(`${apiBase}/public/invitations/${encodeURIComponent(domainKey)}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(response.status === 404 ? '这封请柬暂不可用' : '暂时无法加载请柬')
  const { data } = await response.json() as { data: PublishedInvitation }
  published = data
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

export function isDomainInvitation() {
  return published !== undefined
}

const originalWedding = {
  groom: '姜健',
  bride: '易静',
  isoDate: '2027-06-12',
}

export function weddingDetails() {
  const isoDate = published ? published.weddingDate ?? '' : originalWedding.isoDate
  const [year, month, day] = isoDate.split('-')
  return {
    groom: sectionText('basics', 'groomDisplayName', published ? published.groomName ?? '' : originalWedding.groom),
    bride: sectionText('basics', 'brideDisplayName', published ? published.brideName ?? '' : originalWedding.bride),
    isoDate,
    date: isoDate ? `${year}年${Number(month)}月${Number(day)}日` : '',
    dateStamp: isoDate.replaceAll('-', '.'),
    venue: published?.venue ?? '',
  }
}

export function storyCards() {
  if (published) {
    return entries('stories').map(({ id, fields }) => ({
      id, image: imageUrl(fields.image), title: fields.title ?? '', text: fields.description,
      date: fields.date ?? '', location: fields.location ?? '', alt: fields.alt || fields.title || '',
    }))
  }
  return [
    { id: 'windmill', title: '风车旁的相遇', text: '沿着河边走，风把我们留在了这一刻。' },
    { id: 'ride', title: '一起骑向日落', text: '我们骑得很慢。' },
    { id: 'lighthouse', title: '向着灯塔走', text: '等天色暗下来，远处就亮起一盏灯。' },
  ].map(item => ({ ...item, image: art(item.id), date: '', location: '', alt: item.title }))
}

export function cityCards(): City[] {
  if (published) {
    return entries('cities').filter(({ fields }) => fields.name?.trim()).map(({ id, fields }) => ({
      id, image: imageUrl(fields.stamp), name: fields.name, title: fields.title ?? '', text: fields.description ?? '',
    }))
  }
  return [
    { id: 'chengdu', name: '成都', title: '一盏盖碗茶', text: '等茶淡一点，再多坐一会儿。' },
    { id: 'nanjing', name: '南京', title: '梧桐下走一走', text: '梧桐影子落下来，路就慢了。' },
    { id: 'liyang', name: '溧阳', title: '湖边有茶香', text: '湖风吹过茶山，满眼都是绿。' },
  ].map(item => ({ ...item, image: art(item.id) }))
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
  return `${import.meta.env.BASE_URL}invitation/${name}.webp`
}
