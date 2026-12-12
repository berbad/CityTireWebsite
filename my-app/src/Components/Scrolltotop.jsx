import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const ScrollToTop = () => {
  const { pathname } = useLocation();
  const previous = useRef(pathname);

  useEffect(() => {
    // Preserve scrolling that happened before the homepage became interactive.
    if (previous.current !== pathname) window.scrollTo({ top: 0, behavior: "instant" });
    previous.current = pathname;
  }, [pathname]);

  return null;
};

export default ScrollToTop;
