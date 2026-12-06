import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { Landing } from "./pages/Landing";
import { ImportPage } from "./pages/Import";
import { RequireReport, Workspace } from "./pages/Workspace";
import "./App.css";
import "./features/dashboard/dashboard.css";
const Overview = lazy(() => import("./features/dashboard/pages/Overview"));
const Participants = lazy(
  () => import("./features/dashboard/pages/Participants"),
);
const ActivityPage = lazy(() => import("./features/dashboard/pages/Activity"));
const Words = lazy(() => import("./features/dashboard/pages/Words"));
const Media = lazy(() => import("./features/dashboard/pages/Media"));
import "./features/celebrate/celebrate.css";
const YapAI = lazy(() => import("./features/ai/YapAI"));
const Awards = lazy(() => import("./features/celebrate/pages/Awards"));
const Wrapped = lazy(() => import("./features/celebrate/pages/Wrapped"));
const Cards = lazy(() => import("./features/celebrate/pages/Cards"));
const Dynamics = lazy(() => import("./features/dashboard/pages/Dynamics"));
function AnalyticsLoading({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="analytics-empty" role="status">
          Opening your local analytics…
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

function RouteEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
    if (pathname === "/")
      document.title = "yapstats. — You yap. We do the math.";
    else if (pathname === "/import")
      document.title = "Bring the conversation — yapstats.";
  }, [pathname, hash]);
  return null;
}
export function AppRoutes() {
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <RouteEffects />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/import" element={<ImportPage />} />
        <Route element={<RequireReport />}>
          <Route path="/app" element={<Workspace />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route
              path="dashboard"
              element={
                <AnalyticsLoading>
                  <Overview />
                </AnalyticsLoading>
              }
            />
            <Route
              path="participants"
              element={
                <AnalyticsLoading>
                  <Participants />
                </AnalyticsLoading>
              }
            />
            <Route
              path="activity"
              element={
                <AnalyticsLoading>
                  <ActivityPage />
                </AnalyticsLoading>
              }
            />
            <Route
              path="words"
              element={
                <AnalyticsLoading>
                  <Words />
                </AnalyticsLoading>
              }
            />
            <Route
              path="media"
              element={
                <AnalyticsLoading>
                  <Media />
                </AnalyticsLoading>
              }
            />
            <Route
              path="dynamics"
              element={
                <AnalyticsLoading>
                  <Dynamics />
                </AnalyticsLoading>
              }
            />
            {[
              { path: "awards", Component: Awards },
              { path: "wrapped", Component: Wrapped },
              { path: "cards", Component: Cards },
            ].map(({ path, Component }) => (
              <Route
                key={path}
                path={path}
                element={
                  <AnalyticsLoading>
                    <Component />
                  </AnalyticsLoading>
                }
              />
            ))}
            {["ai"].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <AnalyticsLoading>
                    <YapAI />
                  </AnalyticsLoading>
                }
              />
            ))}
          </Route>
        </Route>
        <Route
          path="*"
          element={
            <main id="main" className="not-found">
              <p className="eyebrow lime">WRONG CHAT?</p>
              <h1>Nothing to yap about here.</h1>
              <Link className="button primary" to="/">
                Back to home
              </Link>
            </main>
          }
        />
      </Routes>
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#1c1c1c",
            borderColor: "#303030",
            color: "#f5f5f5",
          },
        }}
      />
    </MotionConfig>
  );
}
export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
