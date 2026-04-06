import { createRouter, createWebHistory } from '@ionic/vue-router';
import { RouteRecordRaw } from 'vue-router';

const routes: Array<RouteRecordRaw> = [
  {
    path: '',
    redirect: '/get-dni'
  },
  {
    name: 'get-dni',
    path: '/get-dni',
    component: () => import ('../views/DniPage.vue')
  },
  {
    name: 'register',
    path: '/register/:dni',
    component: () => import ('../views/RegisterPage.vue')
  },
  {
    name: 'terms',
    path: '/terms',
    component: () => import ('../views/TermsPage.vue')
  },
  {
    name: 'privacy-police',
    path: '/privacy-police',
    component: () => import ('../views/PrivacyPage.vue')
  },
  {
    name: 'unregister',
    path: '/unregister',
    component: () => import ('../views/UnregisterPage.vue')
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

const routeHistory:string[] = []; // Stack to store route history

// Global navigation guard to track history
router.beforeEach((to, from, next) => {
  if (from.fullPath) {
    routeHistory.push(from.fullPath); // Track where you're navigating from
  }
  next();
});

// Helper function to get the effective URL for router.back()
const getPreviousUrl = () => {
  if (routeHistory.length > 0) {
    return routeHistory[routeHistory.length - 1]; // The last route in the stack
  }
  return null; // No history available
};

const pushPreviousUrl = () => {
  const previousUrl = getPreviousUrl();
    if (previousUrl) {
        router.push(previousUrl);
    } else {
        router.push('/');
    }
}

Object.assign(router, { getPreviousUrl, pushPreviousUrl }); // Add the helper function to the router

export default router
