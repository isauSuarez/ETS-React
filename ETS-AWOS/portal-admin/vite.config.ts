import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // el admin usa el 5174 para que puedas abrirlo junto al portal cliente y express ya permita ese origen
  server: { port: 5174, strictPort: true }
});
