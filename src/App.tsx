import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Auth from "./pages/Auth";
import AuthGate from "./components/AuthGate";
import { queryClient, persistOptions, resumePendingWrites } from "@/data/sync";
// Registers every kind of change before the saved cache is restored, so queued changes can resume.
import "@/data/mutations";
import "@/data/departments";
import "@/data/recipes";
import "@/data/members";
import "@/data/inventory";

const App = () => (
  <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions} onSuccess={resumePendingWrites}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/" element={<AuthGate><Index /></AuthGate>} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </PersistQueryClientProvider>
);

export default App;
