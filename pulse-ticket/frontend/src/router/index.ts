import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import PortalLayout from '@/layouts/PortalLayout.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/AuthView.vue')
    },
    {
      path: '/spots/:id/virtual-tour',
      name: 'virtual-tour',
      meta: { requiresAuth: true },
      component: () => import('@/views/portal/VirtualTourView.vue')
    },
    {
      path: '/',
      component: PortalLayout,
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('@/views/portal/HomeView.vue')
        },
        {
          path: 'spots/:id',
          name: 'spot-detail',
          component: () => import('@/views/portal/SpotDetailView.vue')
        },
        {
          path: 'cashier/:orderNo',
          name: 'cashier',
          meta: { requiresAuth: true },
          component: () => import('@/views/portal/CashierView.vue')
        },
        {
          path: 'orders',
          name: 'orders',
          meta: { requiresAuth: true },
          component: () => import('@/views/portal/OrdersView.vue')
        },
        {
          path: 'tickets',
          name: 'tickets',
          meta: { requiresAuth: true },
          component: () => import('@/views/portal/TicketsView.vue')
        },
        {
          path: 'visitors',
          name: 'visitors',
          meta: { requiresAuth: true },
          component: () => import('@/views/portal/VisitorsView.vue')
        }
      ]
    },
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAuth: true, roles: ['ADMIN', 'GATE_STAFF'] },
      children: [
        {
          path: '',
          name: 'admin-dashboard',
          component: () => import('@/views/admin/DashboardView.vue')
        },
        {
          path: 'spots',
          name: 'admin-spots',
          meta: { roles: ['ADMIN'] },
          component: () => import('@/views/admin/SpotScheduleView.vue')
        },
        {
          path: 'gate',
          name: 'admin-gate',
          meta: { roles: ['ADMIN', 'GATE_STAFF'] },
          component: () => import('@/views/admin/GateCheckInView.vue')
        },
        {
          path: 'monitor',
          name: 'admin-monitor',
          meta: { roles: ['ADMIN'] },
          component: () => import('@/views/admin/ReconcileMonitorView.vue')
        }
      ]
    }
  ]
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  const requiredRoles = to.meta.roles as string[] | undefined
  if (requiredRoles && requiredRoles.length > 0) {
    const role = auth.user?.role
    if (!role || !requiredRoles.includes(role)) {
      return { name: 'home' }
    }
  }
  return true
})

export default router
