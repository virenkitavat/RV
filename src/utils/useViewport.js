import { useEffect, useState } from 'react';

const isPortrait = () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth * 1.05;

export function useIsPortrait() {
  const [p, setP] = useState(isPortrait);
  useEffect(() => {
    const on = () => setP(isPortrait());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  return p;
}
