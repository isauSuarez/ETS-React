import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // vite usa este plugin para procesar los componentes TSX de react y recargar mientras trabajas
  plugins: [react()],
})
