import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createHashRouter, Navigate, NavLink, Outlet, RouterProvider, useLocation, useNavigate } from 'react-router-dom'
import { useBackupDue, useSetting, useToday } from './hooks'
import Onboarding from './screens/onboarding/Onboarding'
import Today from './screens/Today'
import AddFood from './screens/food/AddFood'
import Diary from './screens/food/Diary'
import FoodForm from './screens/food/FoodForm'
import QuickAdd from './screens/food/QuickAdd'
import About from './screens/more/About'
import Account from './screens/more/Account'
import Profile from './screens/more/Profile'
import Targets from './screens/more/Targets'
import ExerciseLibrary from './screens/train/ExerciseLibrary'
import Session from './screens/train/Session'
import Summary from './screens/train/Summary'
import Train from './screens/train/Train'
import { seedBaseFoods } from './store/foods'
import { applyScheduledPlan } from './store/plans'
import { migrateNames, seedExercises } from './store/seed'
import { getSetting, setSetting } from './store/settings'
import { TabAccount, TabFood, TabHome, TabProgress, TabTrain } from './ui/icons'
import { cx, Spinner } from './ui/kit'
import { haptic } from './ui/motion'
import { Orb } from './ui/Orb'
import { unlockSpeech } from './ui/speech'
import { ToastProvider } from './ui/toast'

// Heavier screens load on first use: the barcode decoder, charts and zip handling.
const Scanner = lazy(() => import('./screens/food/Scanner'))
const Progress = lazy(() => import('./screens/progress/Progress'))
const Backup = lazy(() => import('./screens/more/Backup'))
const FoodList = lazy(() => import('./screens/more/FoodList'))
const DeviceCheck = lazy(() => import('./screens/more/DeviceCheck'))
const NewPlan = lazy(() => import('./screens/train/plan/NewPlan'))
const OwnPlan = lazy(() => import('./screens/train/plan/OwnPlan'))
const RecipeEditor = lazy(() => import('./screens/food/RecipeEditor'))
const AiSettings = lazy(() => import('./screens/more/AiSettings'))
const PhotoLog = lazy(() => import('./screens/food/PhotoLog'))
const PhotoCapture = lazy(() => import('./screens/progress/photos/PhotoCapture'))
const PhotoViewer = lazy(() => import('./screens/progress/photos/PhotoViewer'))
const PhotoCompare = lazy(() => import('./screens/progress/photos/PhotoCompare'))
const Photos = lazy(() => import('./screens/progress/photos/Photos'))
const Cardio = lazy(() => import('./screens/train/Cardio'))
const CardioForm = lazy(() => import('./screens/train/CardioForm'))
const PlanEditor = lazy(() => import('./screens/train/plan/PlanEditor'))
const VoiceLog = lazy(() => import('./screens/food/VoiceLog'))
const WeekReview = lazy(() => import('./screens/progress/WeekReview'))
const Assistant = lazy(() => import('./screens/Assistant'))

const TABS = [
  { to: '/today', label: 'Heute', Icon: TabHome },
  { to: '/food', label: 'Essen', Icon: TabFood },
  { to: '/train', label: 'Training', Icon: TabTrain },
  { to: '/progress', label: 'Fortschritt', Icon: TabProgress },
  { to: '/more', label: 'Account', Icon: TabAccount },
] as const

const TAB_ROOTS: string[] = TABS.map((t) => t.to)

/** Full-screen flows hide the tab bar. */
const NO_TABS = [/^\/welcome/, /^\/food\/scan/, /^\/train\/session\//, /^\/train\/plan\/(new|own)/, /^\/food\/recipe\//, /^\/train\/cardio\/./, /^\/progress\/photos\/new/, /^\/food\/photo/, /^\/food\/voice/, /^\/progress\/review/, /^\/more\/targets/, /^\/assistant/]

/**
 * Symbols only, on a bar of Liquid Glass: the page shows through, bends at the rim, and a
 * brighter lens glides to the open tab, stretching on the way (index.css: .lg).
 */
function TabBar() {
  const backupDue = useBackupDue()
  const { pathname } = useLocation()
  const index = Math.max(0, TABS.findIndex((t) => pathname.startsWith(t.to)))
  // The lens stretches only when it moves, not when the bar appears.
  const last = useRef(index)
  const [moves, setMoves] = useState(0)
  useEffect(() => {
    if (last.current === index) return
    last.current = index
    setMoves((n) => n + 1)
  }, [index])
  return (
    <nav aria-label="Hauptmenü" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-5 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <div className="lg pointer-events-auto mx-auto flex max-w-sm p-1">
        <span aria-hidden className="lg-body" />
        <span aria-hidden className="lg-rim" />
        <span aria-hidden className="lg-lens-track" style={{ width: `calc((100% - 8px) / ${TABS.length})`, transform: `translateX(${index * 100}%)` }}>
          <span key={moves} className={cx('lg-lens', moves > 0 && 'lg-lens-move')} />
        </span>
        {TABS.map(({ to, label, Icon }, i) => {
          const active = i === index
          const due = to === '/more' && backupDue
          return (
            <NavLink
              key={to}
              to={to}
              aria-label={due ? `${label}, Backup fällig` : label}
              onClick={() => haptic()}
              className={cx('press relative flex min-h-14 flex-1 items-center justify-center rounded-full text-ink')}
            >
              <span className="relative">
                <Icon size={27} filled={active} className={cx('transition-opacity duration-300', active ? moves > 0 && 'animate-tab' : 'opacity-65')} />
                {due && <span aria-hidden className="absolute -right-1 -top-0.5 size-2.5 rounded-full bg-danger shadow-[0_0_0_2px_var(--surface)]" />}
              </span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}

/** The assistant's glowing dot, floating above the tab bar; not on Account, where it would cover the settings. */
function AssistantButton() {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      aria-label="Assistent"
      onClick={() => {
        haptic()
        // iOS lets the page speak later only if speaking began inside a tap: this one.
        unlockSpeech()
        navigate('/assistant')
      }}
      className="press orb-halo animate-pop fixed right-5 z-30 rounded-full bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+5rem)]"
    >
      <Orb size={56} />
    </button>
  )
}

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-muted">
      <Spinner />
    </div>
  )
}

function Root() {
  const onboardingDone = useSetting('onboardingDone')
  const { pathname } = useLocation()

  useEffect(() => {
    void (async () => {
      // earlier versions put a number on the app icon; nothing would take it off again
      void (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.()?.catch(() => undefined)
      if (!(await getSetting('firstRunAt'))) await setSetting('firstRunAt', new Date().toISOString())
      await seedExercises()
      await migrateNames()
      await seedBaseFoods()
    })()
  }, [])

  // A week's plan built ahead takes over once its Monday has come.
  const today = useToday()
  useEffect(() => {
    void applyScheduledPlan(today)
  }, [today])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // The stored setting is the only thing that routes between onboarding and the app:
  // onboarding just saves it, and this redirect follows once the saved value is read
  // back, so a stale value can never bounce a finished onboarding back to its start.
  if (onboardingDone === undefined) return <Splash />
  const onWelcome = pathname.startsWith('/welcome')
  if (!onboardingDone && !onWelcome) return <Navigate to="/welcome" replace />
  // The preview build keeps the welcome screens reachable (Account → Onboarding ansehen).
  if (onboardingDone && onWelcome && import.meta.env.VITE_DEMO !== '1') return <Navigate to="/today" replace />
  const showTabs = onboardingDone && !NO_TABS.some((r) => r.test(pathname))
  return (
    <>
      <Suspense fallback={<Splash />}>
        {/* a quick fade on each page change; opacity only, so fixed elements inside stay put */}
        <div key={pathname} className="animate-page">
          <Outlet />
        </div>
      </Suspense>
      {showTabs && <TabBar />}
      {showTabs && pathname !== '/more' && TAB_ROOTS.includes(pathname) && <AssistantButton />}
    </>
  )
}

const router = createHashRouter([
  {
    path: '/',
    element: <Root />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      { path: 'welcome', element: <Onboarding /> },
      { path: 'today', element: <Today /> },
      { path: 'food', element: <Diary /> },
      { path: 'food/add', element: <AddFood /> },
      { path: 'food/scan', element: <Scanner /> },
      { path: 'food/quick', element: <QuickAdd /> },
      { path: 'food/new', element: <FoodForm /> },
      { path: 'food/edit/:foodId', element: <FoodForm /> },
      { path: 'food/photo', element: <PhotoLog /> },
      { path: 'food/recipe/new', element: <RecipeEditor /> },
      { path: 'food/recipe/:id', element: <RecipeEditor /> },
      { path: 'food/voice', element: <VoiceLog /> },
      { path: 'train', element: <Train /> },
      { path: 'train/session/:id', element: <Session /> },
      { path: 'train/summary/:id', element: <Summary /> },
      { path: 'train/exercises', element: <ExerciseLibrary /> },
      { path: 'train/plan', element: <PlanEditor /> },
      { path: 'train/plan/new', element: <NewPlan /> },
      { path: 'train/plan/own', element: <OwnPlan /> },
      { path: 'train/cardio', element: <Cardio /> },
      { path: 'train/cardio/new', element: <CardioForm /> },
      { path: 'train/cardio/:id', element: <CardioForm /> },
      { path: 'progress', element: <Progress /> },
      { path: 'progress/review', element: <WeekReview /> },
      { path: 'progress/photos', element: <Photos /> },
      { path: 'progress/photos/new', element: <PhotoCapture /> },
      { path: 'progress/photos/compare', element: <PhotoCompare /> },
      { path: 'progress/photos/:id', element: <PhotoViewer /> },
      { path: 'more', element: <Account /> },
      { path: 'more/profile', element: <Profile /> },
      { path: 'more/targets', element: <Targets /> },
      { path: 'more/backup', element: <Backup /> },
      { path: 'more/foods', element: <FoodList /> },
      { path: 'more/device-check', element: <DeviceCheck /> },
      { path: 'more/about', element: <About /> },
      { path: 'more/ai', element: <AiSettings /> },
      { path: 'assistant', element: <Assistant /> },
      { path: '*', element: <Navigate to="/today" replace /> },
    ],
  },
])

export default function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  )
}
