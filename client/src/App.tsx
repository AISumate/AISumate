import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import Home from "./pages/Home";
import ToolPage from "./pages/ToolPage";
import BlogPost from "./pages/BlogPost";
import BlogIndex from "./pages/BlogIndex";
import { DirectoryPage } from "./pages/DirectoryPage";
import { LegalPage } from "./pages/LegalPage";
import { InfoPage } from "./pages/InfoPage";
import { PRIVACY, TERMS } from "@shared/legalContent";
import { ABOUT, CONTACT } from "@shared/sitePages";
import { Analytics } from "@vercel/analytics/react";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      {/* Shareable per-listing pages; crawlers get static twins (vercel.json). */}
      <Route path={"/tool/:table/:id"} component={ToolPage} />
      {/* Blog posts by slug — /tool/aiMedia/:id still resolves, for old links. */}
      <Route path={"/blog"} component={BlogIndex} />
      <Route path={"/blog/:slug"} component={BlogPost} />
      <Route path={"/category/:slug"}>{() => <DirectoryPage kind="category" />}</Route>
      <Route path={"/best/:slug"}>{() => <DirectoryPage kind="best" />}</Route>
      <Route path={"/privacy"}>{() => <LegalPage doc={PRIVACY} />}</Route>
      <Route path={"/terms"}>{() => <LegalPage doc={TERMS} />}</Route>
      <Route path={"/about"}>{() => <InfoPage doc={ABOUT} />}</Route>
      <Route path={"/contact"}>{() => <InfoPage doc={CONTACT} />}</Route>
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark" switchable>
        <LanguageProvider>
          <TooltipProvider>
            <Toaster />
            <Router />
            <Analytics />
          </TooltipProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
