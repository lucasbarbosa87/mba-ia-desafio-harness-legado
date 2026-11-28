// Regras de dependência: G4, G6, G7, G8 e G9.
// tsPreCompilationDeps: true faz o dependency-cruiser ver também `import type`,
// `export type ... from` e `import('x').Tipo`, que somem na compilação para JS.
const unresolved = (names) => `^(${names})(/|$)`
const pkg = (names) => `(^|/)node_modules/(@types/)?(${names})(/|$)`

module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'api/src/http não fala com o banco: nada de @prisma/client nem de api/src/repositories/.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: ['^api/src/repositories/', pkg('@prisma/client|\\.prisma/client'), unresolved('@prisma/client|\\.prisma/client')] },
    },
    {
      name: 'G6',
      comment: 'api/src/services não conhece HTTP: nada de express, multer nem api/src/http/ (inclusive import type).',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: ['^api/src/http/', pkg('express|multer'), unresolved('express|multer')] },
    },
    {
      name: 'G7',
      comment: 'O pacote openai só é importado em api/src/integrations/.',
      severity: 'error',
      from: { pathNot: '^api/src/integrations/' },
      to: { path: [pkg('openai'), unresolved('openai')] },
    },
    {
      name: 'G8',
      comment: 'O front não importa nada de api/ (inclusive import type).',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: ['^api/', '^(\\.\\./)+api/'] },
    },
    {
      name: 'G9',
      comment: 'Nenhum import circular.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    // Não use options.exclude com node_modules: ele apaga as arestas para pacotes e
    // desliga G4 (@prisma/client), G6 (express/multer) e G7 (openai) sem nenhum aviso.
    // doNotFollow basta para não entrar nos pacotes. Mexeu aqui? Rode o kit-gates.
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    combinedDependencies: false,
    enhancedResolveOptions: {
      extensions: ['.ts', '.tsx', '.d.ts', '.js', '.mjs', '.cjs', '.json'],
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['types', 'typings', 'main', 'module'],
    },
  },
}
