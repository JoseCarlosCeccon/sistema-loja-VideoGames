import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// Browser e API usam a mesma origem. O telefone nunca precisa acessar localhost:8080.
const proxy={ '/api': {target:process.env.API_PROXY_TARGET || 'http://127.0.0.1:8080',changeOrigin:false} };
export default defineConfig({plugins:[react()],server:{host:'0.0.0.0',proxy},preview:{host:'0.0.0.0',proxy}});
