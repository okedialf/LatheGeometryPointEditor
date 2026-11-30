import { defineConfig } from '#q-app'

export default defineConfig((ctx) => ({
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
    publicPath: ctx.dev ? '/' : '/LatheGeometryPointEditor/',
    vueRouterMode: 'hash',
    typescript: {
      strict: true,
      vueShim: true
    }
  },
  devServer: {
    open: false
  }
}))
