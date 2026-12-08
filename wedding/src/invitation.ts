export const wedding = { groom: '姜健', bride: '易静', date: '2027年6月12日', dateStamp: '2027.06.12' }
export const stories = [
  { image: 'windmill', title: '风车旁的相遇', text: '沿着河边走，风把我们留在了这一刻。' },
  { image: 'ride', title: '一起骑向日落', text: '我们骑得很慢。' },
  { image: 'lighthouse', title: '向着灯塔走', text: '等天色暗下来，远处就亮起一盏灯。' },
]
export const cities = [
  { image: 'chengdu', name: '成都', title: '一盏盖碗茶', text: '等茶淡一点，再多坐一会儿。' },
  { image: 'nanjing', name: '南京', title: '梧桐下走一走', text: '梧桐影子落下来，路就慢了。' },
  { image: 'liyang', name: '溧阳', title: '湖边有茶香', text: '湖风吹过茶山，满眼都是绿。' },
]
export const dialogue = [
  { question: '婚礼是哪天？', answer: wedding.date + '。' },
  { question: '可以看看请柬吗？', answer: '当然，这封请柬是给你的。婚礼见！' },
]

export function cityForStamp(stamp: unknown) {
  return cities.find(city => city.image === stamp) ?? cities[0]
}

export function art(name: string) {
  return `${import.meta.env.BASE_URL}invitation/${name}.webp`
}
