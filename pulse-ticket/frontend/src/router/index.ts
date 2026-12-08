import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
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
        // Compatibility redirects for legacy routes
        {
          path: 'tickets',
          name: 'tickets',
          meta: { requiresAuth: true },
          redirect: { path: '/orders', query: { status: '1', expand: 'first' } }
        },
        {
          path: 'visitors',
          name: 'visitors',
          meta: { requiresAuth: true },
          redirect: { path: '/orders' }
        }
      ]
    },
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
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
          component: () => import('@/views/admin/SpotPassPoolView.vue')
        },
        // Compatibility redirects for removed legacy admin routes
        {
          path: 'monitor',
          name: 'admin-monitor',
          meta: { roles: ['ADMIN'] },
          redirect: { path: '/admin', hash: '#monitor' }
        },
        {
          path: 'gate',
          name: 'admin-gate',
          meta: { roles: ['ADMIN'] },
          redirect: { path: '/admin' }
        }
      ]
    }
  ]
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  const toast = useToastStore()
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  const requiredRoles = to.meta.roles as string[] | undefined
  if (requiredRoles && requiredRoles.length > 0) {
    const role = auth.user?.role
    if (!role || !requiredRoles.includes(role)) {
      toast.error('当前账号无权访问该页面')
      return { name: 'home' }
    }
  }
  return true
})

export default router
