import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './Layout';
import { LogFood } from './screens/LogFood';
import { AICoach } from './screens/AICoach';
import { Progress } from './screens/Progress';
import { MealPlanner } from './screens/MealPlanner';
import { Settings } from './screens/Settings';
import { Login } from './screens/Login';
import { Register } from './screens/Register';
import { ForgotPassword } from './screens/ForgotPassword';
import { ResetPassword } from './screens/ResetPassword';
import { Onboarding } from './screens/Onboarding';
import { PrivacyPolicy } from './screens/PrivacyPolicy';
import { EULA } from './screens/EULA';
import { CookiePolicy } from './screens/CookiePolicy';
import { TermsAndConditions } from './screens/TermsAndConditions';
import { Community } from './screens/Community';
import { Profile } from './screens/Profile';
import { ProfileHealthMockup } from './screens/ProfileHealthMockup';
import { MetricsMockup } from './screens/MetricsMockup';
import { Metrics } from './screens/Metrics';
import { UserSearch } from './screens/UserSearch';
import { Resubscribe } from './screens/Resubscribe';
import { ProtectedRoute } from './components/ProtectedRoute';
import { SubscriptionGuard } from './components/SubscriptionGuard';

function LegacyRecipesRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);

  // "tab" on the legacy page referred to old recipes sub-tabs (e.g. "my"),
  // while profile "tab" chooses the profile section.
  params.delete('tab');
  params.set('tab', 'recipes');

  const target = `/profile?${params.toString()}`;
  return <Navigate to={target} replace />;
}

function LegacyWorkoutsRedirect() {
  return <Navigate to="/ai" replace />;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    Component: Login,
  },
  {
    path: '/register',
    Component: Register,
  },
  {
    path: '/forgot-password',
    Component: ForgotPassword,
  },
  {
    path: '/reset-password',
    Component: ResetPassword,
  },
  {
    path: '/privacy',
    Component: PrivacyPolicy,
  },
  {
    path: '/eula',
    Component: EULA,
  },
  {
    path: '/cookies',
    Component: CookiePolicy,
  },
  {
    path: '/terms',
    Component: TermsAndConditions,
  },
  {
    path: '/onboarding',
    element: (
      <ProtectedRoute>
        <SubscriptionGuard>
          <Onboarding />
        </SubscriptionGuard>
      </ProtectedRoute>
    ),
  },
  {
    // Shown to logged-in users whose subscription has expired/cancelled.
    // Not guarded by subscription check (obviously — that's why they're here).
    path: '/resubscribe',
    element: (
      <ProtectedRoute>
        <Resubscribe />
      </ProtectedRoute>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <SubscriptionGuard>
          <Layout />
        </SubscriptionGuard>
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/profile" replace /> },
      { path: 'log', Component: LogFood },
      { path: 'recipes', Component: LegacyRecipesRedirect },
      { path: 'meal-planner', Component: MealPlanner },
      { path: 'ai', Component: AICoach },
      { path: 'progress', Component: Progress },
      { path: 'settings', Component: Settings },
      { path: 'workouts', Component: LegacyWorkoutsRedirect },
      { path: 'community', Component: Community },
      { path: 'profile', Component: Profile },
      { path: 'profile/:username', Component: Profile },
      { path: 'health-preview', Component: ProfileHealthMockup },
      { path: 'metrics-preview', Component: MetricsMockup },
      { path: 'metrics', Component: Metrics },
      { path: 'people/search', Component: UserSearch },
    ],
  },
]);
