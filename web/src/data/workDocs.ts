// 作品详情内容规范：每个作品一个 markdown 文件，放在 src/content/works/<slug>.md
//
// frontmatter（--- 之间）字段（均可选）：
//   title   标题（缺省回退列表里的作品名）
//   banner        顶部 banner 图路径（如 ./works/guqin/banner.jpg；缺省用渐变占位）
//   bannerMobile  可选的窄屏 banner 图路径（缺省继续使用 banner）
//   year    年份
//   role    角色 / 担当
//   tags    标签数组：[互动项目, 虎啸奖]
//   link    外链（“访问作品”按钮）
// 正文（frontmatter 之后）写 markdown。简单媒体可用 ![](...)；需要独立移动构图、
// 图注或 wide / inset / pair / sequence 布局时，使用 figure / picture 原始 HTML。
// 完整写作、证据标签和媒体规则见 ../../../docs/WORKS-STORYTELLING.md。
//
// 资源（图/视频）放到 public/works/ 下，用 ./works/... 相对构建路径引用。
// 列表（works.ts 的 item）通过 `slug` 关联到此处的 md；没有 slug 的 item 仍走占位详情。

export interface WorkDoc {
  slug: string
  title?: string
  banner?: string
  bannerMobile?: string
  year?: string
  role?: string
  tags?: string[]
  link?: string
  body: string
}

// 按需懒加载各作品 md，避免把全部 32 篇作品正文同步打入首屏入口 chunk
const loaders = import.meta.glob('../content/works/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>

const loaderBySlug: Record<string, () => Promise<string>> = {}
for (const path in loaders) {
  const slug = path.split('/').pop()!.replace(/\.md$/, '')
  loaderBySlug[slug] = loaders[path]
}

const docCache = new Map<string, WorkDoc>()
const pendingLoads = new Map<string, Promise<WorkDoc | null>>()

// 极简 frontmatter 解析（key: value，数组用 [a, b]）——避免引入依赖 Buffer 的库
function parseFrontmatter(raw: string): {
  data: Record<string, string | string[]>
  body: string
} {
  const m = /^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/.exec(raw)
  if (!m) return { data: {}, body: raw }
  const data: Record<string, string | string[]> = {}
  for (const line of m[1].split('\n')) {
    const mm = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line.trim())
    if (!mm) continue
    const rawVal = mm[2].trim()
    let val: string | string[]
    if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      val = rawVal
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    } else {
      val = rawVal.replace(/^['"]|['"]$/g, '')
    }
    data[mm[1]] = val
  }
  return { data, body: m[2].trim() }
}

export function hasWorkDoc(slug?: string): boolean {
  return Boolean(slug && loaderBySlug[slug])
}

export function getCachedWorkDoc(slug?: string): WorkDoc | null {
  return slug ? docCache.get(slug) ?? null : null
}

export function loadWorkDoc(slug?: string): Promise<WorkDoc | null> {
  if (!slug) return Promise.resolve(null)
  const cached = docCache.get(slug)
  if (cached) return Promise.resolve(cached)
  const loader = loaderBySlug[slug]
  if (!loader) return Promise.resolve(null)

  let pending = pendingLoads.get(slug)
  if (!pending) {
    pending = loader()
      .then((raw) => {
        const { data, body } = parseFrontmatter(raw)
        const doc = { slug, ...data, body } as WorkDoc
        docCache.set(slug, doc)
        return doc
      })
      .finally(() => {
        pendingLoads.delete(slug)
      })
    pendingLoads.set(slug, pending)
  }
  return pending
}

export function prefetchWorkDoc(slug?: string): void {
  if (!slug || docCache.has(slug) || !loaderBySlug[slug]) return
  void loadWorkDoc(slug)
}
