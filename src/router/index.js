import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'list', component: () => import('../views/TaskList.vue'), meta: { title: '任务' } },
  { path: '/task/new', name: 'new', component: () => import('../views/TaskNew.vue'), meta: { title: '新建任务' } },
  { path: '/task/:id', name: 'detail', component: () => import('../views/TaskDetail.vue'), meta: { title: '任务详情' } },
  { path: '/report', name: 'report', component: () => import('../views/Report.vue'), meta: { title: '报告' } },
  { path: '/settings', name: 'settings', component: () => import('../views/Settings.vue'), meta: { title: '设置' } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

router.afterEach((to) => {
  document.title = to.meta?.title ? `${to.meta.title} · 拖延图谱` : '拖延图谱'
})

export default router