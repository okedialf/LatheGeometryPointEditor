import { defineConfig } from '#q-app'

export default defineConfig(() => ({
  boot: [],
  css: ['app.scss'],
  extras: ['material-icons'],
  framework: {
    config: {
      dark: true
    },
    plugins: ['Notify']
  },
  build: {
    vueRouterMode: 'hash'
  },
  devServer: {
    open: false
  }
}))
