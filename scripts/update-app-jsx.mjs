import fs from 'node:fs';

let content = fs.readFileSync('frontend/src/App.jsx', 'utf8');

content = content.replace(
  'const TecnicoPage = lazy(() => import("./pages/Tecnico"));',
  'const TecnicoPage = lazy(() => import("./pages/Tecnico"));\nconst EncomendasPage = lazy(() => import("./pages/Encomendas"));'
);

content = content.replace(
  '{ id: "produtos", label: "Estoque", icon: <SvgIcon src={packageIcon} size={14} /> },',
  '{ id: "produtos", label: "Estoque", icon: <SvgIcon src={packageIcon} size={14} /> },\n  { id: "encomendas", label: "Pedidos / Mural", icon: <SvgIcon src={fileTextIcon} size={14} /> },'
);

content = content.replace(
  '{activeSection === "relatorios" ? (',
  '{activeSection === "encomendas" ? (\n            <EncomendasPage />\n          ) : null}\n\n          {activeSection === "relatorios" ? ('
);

fs.writeFileSync('frontend/src/App.jsx', content, 'utf8');
console.log('App.jsx atualizado com sucesso!');
