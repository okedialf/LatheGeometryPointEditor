import { defineConfig } from '#q-app'

export default defineConfig(() => ({
  boot: [],
  css: ['app.scss'],
  extras: ['material-icons'],
  framework: {
    config: {
      dark: true
    },
    plugins: ['Dialog', 'Notify']
  },
  build: {
    vueRouterMode: 'hash'
  },
  devServer: {
    open: false
  }
}))
