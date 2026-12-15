import { useEffect, useState } from "react";

/** True when the viewport is taller than it is wide (phone portrait). */
export function useIsPortrait(): boolean {
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window === "undefined" ? true : window.innerHeight > window.innerWidth,
  );

  useEffect(() => {
    const update = () =>
      setIsPortrait(window.innerHeight > window.innerWidth);
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return isPortrait;
}

export default useIsPortrait;
