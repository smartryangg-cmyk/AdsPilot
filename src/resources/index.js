// Registro dos recursos: cada pasta src/resources/<id>/index.js exporta um recurso ou um array deles.
const modules = import.meta.glob('./*/index.js', { eager: true })
export const resources = Object.values(modules).flatMap((m) => (Array.isArray(m.default) ? m.default : [m.default])).filter(Boolean)
export const resourceById = Object.fromEntries(resources.map((r) => [r.id, r]))
export const tabsOf = (resource) => (resource.tabGroup ? resources.filter((r) => r.tabGroup === resource.tabGroup) : [])
