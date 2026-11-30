import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    component: () => import('../pages/IndexPage.vue')
  }
]

export default function () {
  return createRouter({
    history: createWebHashHistory(),
    routes
  })
}
