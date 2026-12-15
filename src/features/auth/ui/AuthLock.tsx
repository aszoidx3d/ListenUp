import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import AppFrame from "@/features/navigation/ui/AppFrame";

// Listen Up is account-free: browsing, playback, local imports, playlists
// and offline downloads all work without a session. Any stale login route is
// redirected home so no sign-in screen can be reached.
export function AuthLock({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const initialize = useAuthStore((state) => state.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (pathname === "/login") navigate("/", { replace: true });
  }, [navigate, pathname]);

  return <AppFrame>{children}</AppFrame>;
}

export default AuthLock;
