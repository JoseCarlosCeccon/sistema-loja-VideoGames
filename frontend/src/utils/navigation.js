const navigableSections = new Set([
  "dashboard",
  "clientes",
  "equipamentos",
  "produtos",
  "encomendas",
  "caixa",
  "relatorios"
]);

const standaloneSections = new Set([
  "clientes",
  "equipamentos",
  "produtos",
  "encomendas",
  "caixa",
  "relatorios"
]);

export function resolveMenuSection(section) {
  return navigableSections.has(section) ? section : null;
}

export function isStandaloneSection(section) {
  return standaloneSections.has(section);
}
